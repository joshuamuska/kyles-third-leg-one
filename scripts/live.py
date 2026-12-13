"""Near-live scores for the iPhone app.

Run by .github/workflows/live.yml while NFL games are on. It stays running and, once a minute,
pulls this week's league games from ESPN (scores, ESPN's live projected totals, each player's
points) and saves one small JSON row to Supabase's live_scores table (see supabase/live.sql).
The app reads that row every 30 seconds during games and lays it over the hourly season file.
Each minute it also checks lineups and sends a lineup alert as soon as a starter is ruled out or
inactive before his game (each player once a week, shared with notify.py's alerts).

It stops when no game is near any more (scripts/game_time.py's window) or after about 5.75
hours, GitHub's limit being 6; the next scheduled run picks up from there.
Needs ESPN_S2, ESPN_SWID and SUPABASE_SERVICE_KEY. Without the Supabase key it prints and stops.
"""

import datetime
import json
import os
import pathlib
import sys
import time
import urllib.error
import urllib.request

from espn_api.football import League

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import game_time  # noqa: E402
import notify  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
INJURY_OK = {None, "", "ACTIVE", "NORMAL"}  # same as update.py
BENCH = {"BE", "IR"}
CFG = json.loads((ROOT / "league.json").read_text())
SUPABASE_URL = os.environ.get("SUPABASE_URL", "https://uppbazlahrfbjjxpfuzl.supabase.co")
EVERY = 60  # seconds between ESPN pulls
MAX_RUN = datetime.timedelta(hours=5, minutes=45)
UPDATE_EVERY = datetime.timedelta(minutes=10)
# GitHub's own schedule drops runs when it's busy, so while games are on this job keeps the regular
# update going itself, and hands off to a fresh copy of itself before GitHub's 6-hour limit.
REPO = os.environ.get("GITHUB_REPOSITORY", "joshuamuska/kyles-third-leg-one")


def dispatch(workflow):
    """Start a workflow run (needs GITHUB_TOKEN with actions: write)."""
    token = os.environ.get("GITHUB_TOKEN")
    if not token:
        return
    req = urllib.request.Request(
        f"https://api.github.com/repos/{REPO}/actions/workflows/{workflow}/dispatches",
        data=json.dumps({"ref": "main"}).encode(), method="POST",
        headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"})
    try:
        with urllib.request.urlopen(req, timeout=20):
            print(f"live: started {workflow}")
    except urllib.error.URLError as e:
        print(f"live: couldn't start {workflow} ({e})")


def side(team, score, projected, lineup):
    tid = getattr(team, "team_id", team)
    return {
        "espnId": tid,
        "score": round(score or 0, 2),
        "projLive": round(projected, 2) if projected and projected > 0 else None,
        # Every rostered player's points so far, by ESPN player id.
        "pts": {str(p.playerId): round(p.points or 0, 2) for p in lineup},
    }


def snapshot(league, season, week):
    games = []
    for b in league.box_scores(week):
        if not b.home_team or not b.away_team:
            continue
        h = side(b.home_team, b.home_score, getattr(b, "home_projected", -1), b.home_lineup)
        a = side(b.away_team, b.away_score, getattr(b, "away_projected", -1), b.away_lineup)
        ids = sorted([h["espnId"], a["espnId"]])
        # Same key update.py gives each matchup, so the app can match them up.
        games.append({"key": f"{season}-{week}-{ids[0]}-{ids[1]}", "home": h, "away": a})
    return {
        "season": season,
        "week": week,
        "updated": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "games": games,
    }


def status(p):
    """bye, or ESPN's injury tag in update.py's words ("out", "doubtful", "injury reserve"...)."""
    if getattr(p, "on_bye_week", False):
        return "bye"
    tag = getattr(p, "injuryStatus", None)
    return None if tag in INJURY_OK else str(tag).replace("_", " ").lower()


def not_started(p, now):
    gd = getattr(p, "game_date", None)
    return gd is not None and gd.astimezone(datetime.timezone.utc) > now


def lineup_alerts(league, season, week, managers, now):
    """Starters who are out, doubtful, on IR, suspended or on bye before their game starts, checked
    every minute so a late inactive reaches the manager while there's still time to swap.
    The best bench option has to be healthy and not have played yet."""
    alerts = []
    for b in league.box_scores(week):
        for team, lineup in ((b.home_team, b.home_lineup), (b.away_team, b.away_lineup)):
            tid = getattr(team, "team_id", team)
            manager = managers.get(tid)
            if not team or not manager:
                continue
            for p in lineup:
                st = status(p)
                if p.slot_position in BENCH or not st or not any(st.startswith(u) for u in notify.UNAVAILABLE):
                    continue
                if st != "bye" and not not_started(p, now):
                    continue  # his game has started; nothing to do now
                fits = notify.FLEX.get(p.slot_position, {p.position})
                bench = [x for x in lineup if x.slot_position == "BE" and x.position in fits and not_started(x, now)
                         and not any((status(x) or "").startswith(u) for u in notify.UNAVAILABLE)]
                best = max(bench, key=lambda x: x.projected_points or 0, default=None)
                why = "on bye" if st == "bye" else "out" if st == "out" else f"listed {st}"
                tip = (f"Best bench option: {best.name} ({best.projected_points or 0:.1f} projected)."
                       if best and best.projected_points else "Nobody on your bench who hasn't played fits that spot; check waivers.")
                alerts.append({
                    "manager": manager,
                    "claim": f"{season}-{week}-{tid}-{p.playerId}",
                    "title": f"Lineup alert: {p.name} is {why}",
                    "body": f"He's in your week {week} lineup. {tip} Lineups are set in the ESPN app.",
                    "url": "/team",
                })
    return alerts


def save(row, key):
    headers = {"apikey": key, "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates"}
    if key.startswith("eyJ"):  # legacy JWT service_role key
        headers["Authorization"] = f"Bearer {key}"
    body = json.dumps({"id": 1, "data": row, "updated_at": row["updated"]}).encode()
    req = urllib.request.Request(f"{SUPABASE_URL}/rest/v1/live_scores", data=body, method="POST", headers=headers)
    with urllib.request.urlopen(req, timeout=20):
        pass


def main():
    s2, swid = os.environ.get("ESPN_S2"), os.environ.get("ESPN_SWID")
    key = os.environ.get("SUPABASE_SERVICE_KEY", "").strip()
    if not (s2 and swid and key):
        print("live: needs ESPN_S2, ESPN_SWID and SUPABASE_SERVICE_KEY; stopping")
        return
    season = int(CFG["season"])
    league = League(league_id=int(CFG["leagueId"]), year=season, espn_s2=s2, swid=swid)
    week = league.current_week
    try:
        teams = json.loads((ROOT / f"data/{season}.json").read_text())["teams"]
        managers = {t["espnId"]: t.get("manager") for t in teams}
    except (OSError, KeyError, json.JSONDecodeError):
        managers = {}
    started = datetime.datetime.now(datetime.timezone.utc)
    last_update = started - UPDATE_EVERY  # start one right away
    fails = 0
    while True:
        now = datetime.datetime.now(datetime.timezone.utc)
        near, why = game_time.should_run(now, "schedule", "")
        if not near:
            print(f"live: stopping ({why})")
            return
        if now - started > MAX_RUN:
            print("live: stopping before GitHub's 6-hour limit; handing off to a fresh run")
            dispatch("live.yml")
            return
        if now - last_update >= UPDATE_EVERY:
            dispatch("update.yml")  # the full update (recaps, rosters, alerts) every 10 minutes
            last_update = now
        try:
            row = snapshot(league, season, week)
            save(row, key)
            fails = 0
            print(f"live: {row['updated']} saved {len(row['games'])} games")
            alerts = lineup_alerts(league, season, week, managers, now)
            if alerts:
                notify.send(alerts, key)  # skips any already sent (lineup_alerts_sent)
        except urllib.error.HTTPError as e:
            fails += 1
            print(f"live: Supabase said {e.code} ({e.read()[:200]!r}); has supabase/live.sql been run?")
        except Exception as e:  # ESPN hiccups: keep going, but give up after a run of failures
            fails += 1
            print(f"live: {type(e).__name__}: {e}")
        if fails >= 10:
            print("live: 10 failures in a row; stopping")
            return
        time.sleep(EVERY)


if __name__ == "__main__":
    main()
