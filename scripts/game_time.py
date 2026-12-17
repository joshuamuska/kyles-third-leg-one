"""Decides whether a scheduled run of the ESPN update should go ahead.

The workflow wakes up every 10 minutes. It runs the full update:
  - on the hourly schedule (rosters, free agents and waivers stay current), and
  - every time from 2.5 hours before any NFL kickoff this week until 4 hours after it, so live
    scores and lineup alerts (inactives come out about 90 minutes before kickoff) keep up with
    whatever the schedule holds: Thursday, Sunday and Monday nights, Saturdays, Thanksgiving,
    Black Friday, Christmas, London games.
Kickoff times come from the season file (each current week's "gameTimes", saved by update.py).
Prints run=true or run=false for GitHub Actions. A run started by hand always goes ahead.
"""

import datetime
import json
import os
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
BEFORE = datetime.timedelta(hours=2.5)
AFTER = datetime.timedelta(hours=4)


def game_times():
    try:
        season = json.loads((ROOT / "league.json").read_text())["season"]
        data = json.loads((ROOT / f"data/{season}.json").read_text())
    except (OSError, KeyError, json.JSONDecodeError):
        return []
    out = []
    for w in data.get("weeks", []):
        if w.get("week") == data.get("currentWeek"):
            for t in w.get("gameTimes", []):
                out.append(datetime.datetime.fromisoformat(t.replace("Z", "+00:00")))
    return out


HOURLY = "17 * * * *"  # the hourly run Supabase's timer starts (supabase/timer.sql)
BACKUP = "47 */3 * * *"  # GitHub's own backup schedule in update.yml


def should_run(now, event, schedule=""):
    if event != "schedule":
        return True, "started by hand"
    if schedule.strip() in (HOURLY, BACKUP):
        return True, "hourly update" if schedule.strip() == HOURLY else "backup update"
    for k in game_times():
        if k - BEFORE <= now <= k + AFTER:
            return True, f"NFL game at {k:%a %H:%M} UTC"
    return False, "no NFL game near now"


if __name__ == "__main__":
    run, why = should_run(datetime.datetime.now(datetime.timezone.utc), os.environ.get("EVENT", "schedule"),
                          os.environ.get("SCHEDULE", ""))
    print(f"game_time: {'running' if run else 'skipping'} ({why})")
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a") as f:
            f.write(f"run={'true' if run else 'false'}\n")
