"""Keeps a permanent copy of everything, once a week (.github/workflows/archive.yml).

ESPN has thrown out this league's old details before (2021-2025 are final standings only), so this
saves far more than the site uses. It only ever adds to or refreshes data/archive/<season>/:

  raw/        what ESPN sends, whole: settings, teams, standings, draft, every week's box scores and
              transactions (failed waiver claims and lineup changes too), and every player's full stats
  weeks/      data/<season>.json exactly as it stood at the end of each week (rosters, free agents,
              playoff odds, draft blurbs that were later rewritten), read back out of git's history
  timeline.json   each game's score as it changed through the weekend, from the same history
  manifest.json   the list of files, for the site's archive page

A failed request is reported and skipped, and never replaces a file that's already saved.
The repo is public, so ESPN account ids are replaced with a short code, and usernames, email
addresses, invitations, watch lists, trade offers and pending claims are left out. ESPN's league chat isn't saved.
"""

import gzip
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
CFG = json.loads((ROOT / "league.json").read_text())
GUID = re.compile(r"\{?[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}\}")
PRIVATE = re.compile(r"email|displayname|username|invit|notification|passcode|password|cookie|phone|watchlist|pending|draftstrategy", re.I)
LEAGUE_VIEWS = ["mSettings", "mTeam", "mStandings", "mMatchup", "mMatchupScore", "mDraftDetail", "mRoster",
                "mStatus", "mPositionalRatings", "mNav", "mLiveScoring"]


def scrub(x):
    if isinstance(x, dict):
        return {scrub(k): scrub(v) for k, v in x.items() if not PRIVATE.search(k)}
    if isinstance(x, list):
        return [scrub(v) for v in x]
    if isinstance(x, str):  # account ids are the ones in braces; transaction ids aren't
        return GUID.sub(lambda m: "member-" + hashlib.sha256(m[0].strip("{}").upper().encode()).hexdigest()[:10], x)
    return x


def write(path, data):
    """Saves gzipped JSON. The same data always gives the same bytes, so nothing changes needlessly."""
    body = gzip.compress(json.dumps(data, separators=(",", ":")).encode(), 9, mtime=0)
    if path.exists() and path.read_bytes() == body:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(body)
    print(f"archive: {path.relative_to(ROOT)} {len(body) // 1024} KB")


def attempt(what, fn, path, enough=bool):
    try:
        data = fn()
        if not enough(data):
            print(f"archive: {what}: ESPN sent nothing")
            return
        write(path, scrub(data))
    except Exception as e:
        print(f"::warning::archive: {what} failed ({type(e).__name__}: {str(e)[:200]})")


def settled(rows):
    """A finished week's transactions, without trade offers or anything still pending: those are private."""
    return [t for t in rows or [] if t.get("status") != "PENDING"
            and not re.search(r"PROPOSAL|DECLINE|VETO|UPHOLD", str(t.get("type")))]


def player_pool(req, week, last, year, size=100, most=1500):
    """Every player worth keeping, most-rostered first, with his full weekly stats and projections."""
    out = []
    for offset in range(0, most, size):
        filters = {"players": {
            "filterStatus": {"value": ["FREEAGENT", "WAIVERS", "ONTEAM"]}, "limit": size, "offset": offset,
            "sortPercOwned": {"sortPriority": 1, "sortAsc": False},
            "filterStatsForTopScoringPeriodIds": {
                "value": last, "additionalValue": [f"00{year}", f"10{year}"] + [f"11{year}{w}" for w in range(1, last + 1)]}}}
        batch = req.league_get(params={"view": "kona_player_info", "scoringPeriodId": week},
                               headers={"x-fantasy-filter": json.dumps(filters)}).get("players") or []
        out += [p for p in batch if (p.get("player") or {}).get("stats")]
        if len(batch) < size:
            break
    return out


def raw(folder, season):
    from espn_api.football import League
    cookies = {"espn_s2": os.environ["ESPN_S2"], "swid": os.environ["ESPN_SWID"]}
    league = League(league_id=int(CFG["leagueId"]), year=season, **cookies)
    req, last = league.espn_request, min(league.current_week, league.finalScoringPeriod)
    over = all(t.final_standing for t in league.teams)
    if over and (folder / "players-full-season.json.gz").exists():
        print("archive: the season is over and saved; leaving it alone")
        return
    for v in LEAGUE_VIEWS:
        attempt(v, lambda: req.league_get(params={"view": v}), folder / f"{v}.json.gz")
    attempt("NFL schedule", req.get_pro_schedule, folder / "nfl-schedule.json.gz")
    import update  # its activity reader pages through every move of the season
    attempt("activity", lambda: update.fetch_activity(league), folder / "activity.json.gz")

    for wk in range(1, last + 1):
        name = f"week-{wk:02d}"
        # Finished weeks are settled after ESPN's stat corrections, so only the last few are asked for again.
        if wk == last and not over:
            continue  # still being played, and its waiver claims are private until it's done
        if wk < last - 2 and (folder / f"{name}-boxscores.json.gz").exists():
            continue
        attempt(f"week {wk} box scores", lambda: req.league_get(
            params={"view": ["mMatchup", "mMatchupScore", "mBoxscore", "mRoster"], "scoringPeriodId": wk, "matchupPeriodId": wk}),
            folder / f"{name}-boxscores.json.gz", lambda d: d.get("schedule"))
        attempt(f"week {wk} transactions", lambda: settled(req.league_get(
            params={"view": "mTransactions2", "scoringPeriodId": wk}).get("transactions")),
            folder / f"{name}-transactions.json.gz")

    # Big (a few MB), so once a month in season and again when it ends.
    done = folder / f"players-through-week-{last:02d}.json.gz"
    if over:
        done = folder / "players-full-season.json.gz"
    if not done.exists() and (over or last % 4 == 0):
        attempt("players", lambda: player_pool(req, last, last, season), done)

    # Whatever ESPN still has for the seasons before this one. Asked for once.
    for year in range(2021, season):
        path = ROOT / "data" / "archive" / str(year) / "raw"
        if (path / "league.json.gz").exists() or (ROOT / "data" / f"{year}.json").exists():
            continue

        def old_season():
            import requests
            base = req.LEAGUE_ENDPOINT.split("/seasons/")[0]
            params = {"view": LEAGUE_VIEWS}
            for url in (f"{base}/seasons/{year}/segments/0/leagues/{CFG['leagueId']}", f"{base}/leagueHistory/{CFG['leagueId']}?seasonId={year}"):
                r = requests.get(url, params=params, cookies=cookies, timeout=60)
                if r.status_code == 200 and r.json():
                    return r.json()
            raise ValueError(f"HTTP {r.status_code}")
        attempt(f"{year}", old_season, path / "league.json.gz")


def git(*args):
    return subprocess.run(["git", *args], capture_output=True, text=True, cwd=ROOT, check=True).stdout


def versions(path):
    """Every saved version of a file, oldest first: (when, contents)."""
    log = [x.split(" ") for x in git("log", "--reverse", "--format=%H %cI", "--", path).splitlines()]
    p = subprocess.Popen(["git", "cat-file", "--batch"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, cwd=ROOT)
    for commit, when in log:
        p.stdin.write(f"{commit}:{path}\n".encode())
        p.stdin.flush()
        head = p.stdout.readline().split()
        if head[-1] == b"missing":
            continue
        body = p.stdout.read(int(head[2]))
        p.stdout.read(1)
        try:
            yield when, json.loads(body)
        except ValueError:
            continue
    p.stdin.close()
    p.wait()


def history(folder, season):
    """The week-by-week copies and the score timeline, rebuilt from git. Finished weeks only."""
    path, ends, line = f"data/{season}.json", {}, {}
    if git("rev-parse", "--is-shallow-repository").strip() == "true":
        sys.exit("archive: needs the full git history (fetch-depth: 0)")
    for when, d in versions(path):
        wk = d.get("currentWeek")
        if not d.get("seasonOver"):
            ends[wk] = d
            for m in next((w["matchups"] for w in d["weeks"] if w["week"] == wk), []):
                row, seen = [when, m["home"]["score"], m["away"]["score"]], line.setdefault(m["key"], [])
                if not seen or seen[-1][1:] != row[1:]:
                    seen.append(row)
        else:
            ends["final"] = d
        latest = d
    for wk, d in ends.items():
        if wk == "final" or wk < latest["currentWeek"] or latest.get("seasonOver"):
            f = folder / "weeks" / ("final.json.gz" if wk == "final" else f"week-{wk:02d}.json.gz")
            if wk == "final" or not f.exists():
                write(f, d)
    out = folder / "timeline.json"
    old = json.loads(out.read_text()) if out.exists() else {}
    new = {**old, **{k: v for k, v in line.items() if len(v) >= len(old.get(k, []))}}
    if new != old:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text("{\n" + ",\n".join(f"{json.dumps(k)}:{json.dumps(v, separators=(',', ':'))}" for k, v in sorted(new.items())) + "\n}\n")


def manifest():
    base, out = ROOT / "data", {}
    for f in sorted([*base.glob("archive/*/*/*.gz"), *base.glob("archive/*/timeline.json"), *base.glob("*.json"),
                     *base.glob("articles/*.json"), *base.glob("players/*.json")]):
        rel = f.relative_to(base)
        year = rel.parts[1] if rel.parts[0] == "archive" else f.stem
        if year.isdigit():
            out.setdefault(year, []).append([str(rel), f.stat().st_size])
    (base / "archive" / "manifest.json").write_text(json.dumps(out, indent=0) + "\n")


def main():
    season = int(CFG["season"])
    folder = ROOT / "data" / "archive" / str(season)
    history(folder, season)
    if os.environ.get("ESPN_S2") and os.environ.get("ESPN_SWID"):
        try:
            raw(folder / "raw", season)
        except Exception as e:
            print(f"::warning::archive: ESPN refused the request ({e}); the saved copies stay.")
    else:
        print("archive: no ESPN secrets, so only the week-by-week copies were made")
    manifest()


if __name__ == "__main__":
    main()
