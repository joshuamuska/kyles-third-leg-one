"""Near-live scores for the iPhone app.

Run by .github/workflows/live.yml while NFL games are on. It stays running and, once a minute,
pulls this week's league games from ESPN (scores, ESPN's live projected totals, each player's
points) and saves one small JSON row to Supabase's live_scores table (see supabase/live.sql).
The app reads that row every 30 seconds during games and lays it over the hourly season file.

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

ROOT = pathlib.Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "league.json").read_text())
SUPABASE_URL = os.environ.get("SUPABASE_URL", "https://uppbazlahrfbjjxpfuzl.supabase.co")
EVERY = 60  # seconds between ESPN pulls
MAX_RUN = datetime.timedelta(hours=5, minutes=45)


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
    started = datetime.datetime.now(datetime.timezone.utc)
    fails = 0
    while True:
        now = datetime.datetime.now(datetime.timezone.utc)
        near, why = game_time.should_run(now, "schedule", "")
        if not near:
            print(f"live: stopping ({why})")
            return
        if now - started > MAX_RUN:
            print("live: stopping before GitHub's 6-hour limit; the next run takes over")
            return
        try:
            row = snapshot(league, season, week)
            save(row, key)
            fails = 0
            print(f"live: {row['updated']} saved {len(row['games'])} games")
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
