"""Push notifications for the iPhone app, sent by the daily ESPN workflow right after update.py.

It compares the files update.py just wrote with the last committed copies and sends an alert for:
  - a new weekly roundup (power rankings article)      -> opens /article/<week>
  - a week whose games are all final and recapped      -> opens /week/<week>
  - the season ending, with the champion                -> opens the app's home screen
  - a lineup alert, to that manager only: a starter in this week's lineup who is newly out,
    doubtful, on IR, suspended or on bye, with the best healthy bench player for the spot
                                                        -> opens My team
Everything except lineup alerts waits for morning: recaps are usually written around 3 AM Eastern, so
league-wide alerts from 10 PM on are kept in data/held_alerts.json and sent by the first run after 9 AM.
Phones are listed in Supabase's push_devices table (see supabase/push.sql), read with the
SUPABASE_SERVICE_KEY repository secret. Without that secret this script does nothing.
It never fails the workflow: any problem is printed and skipped.
"""

import datetime
import json
import os
import pathlib
import subprocess
import sys
import urllib.error
import urllib.request
import zoneinfo

ROOT = pathlib.Path(__file__).resolve().parent.parent
SUPABASE_URL = os.environ.get("SUPABASE_URL", "https://uppbazlahrfbjjxpfuzl.supabase.co")
EXPO_PUSH = "https://exp.host/--/api/v2/push/send"
HELD = "data/held_alerts.json"
QUIET_FROM, QUIET_UNTIL = 22, 9  # hours, Eastern


def committed(path):
    """The file as of the last commit, or None if it wasn't committed yet."""
    try:
        out = subprocess.run(["git", "show", f"HEAD:{path}"], cwd=ROOT, capture_output=True, check=True)
        return json.loads(out.stdout)
    except (subprocess.CalledProcessError, json.JSONDecodeError):
        return None


def current(path):
    try:
        return json.loads((ROOT / path).read_text())
    except (OSError, json.JSONDecodeError):
        return None


def name_of(managers, side):
    mid = side.get("manager")
    return (managers.get(mid) or {}).get("name") or side.get("name", "").strip() or "Someone"


def week_done(w):
    return bool(w.get("final")) and bool(w.get("matchups")) and all(m.get("recap") for m in w["matchups"])


def quiet_hours(now=None):
    h = (now or datetime.datetime.now(datetime.timezone.utc)).astimezone(zoneinfo.ZoneInfo("America/New_York")).hour
    return h >= QUIET_FROM or h < QUIET_UNTIL


def build_alerts(old_season, new_season, old_articles, new_articles, managers):
    alerts = []

    old_heads = {a["week"] for a in (old_articles or {}).get("weeks", []) if a.get("headline")}
    for a in (new_articles or {}).get("weeks", []):
        if a.get("headline") and a["week"] not in old_heads:
            alerts.append({
                "claim": f"{new_season['season'] if new_season else ''}-{a['week']}-roundup",
                "title": f"Week {a['week']} roundup",
                "body": a["headline"],
                "url": f"/article/{a['week']}",
            })

    old_done = {w["week"] for w in (old_season or {}).get("weeks", []) if week_done(w)}
    for w in (new_season or {}).get("weeks", []):
        if not week_done(w) or w["week"] in old_done:
            continue
        sides = [s for m in w["matchups"] for s in (m["home"], m.get("away")) if s]
        top = max(sides, key=lambda s: s.get("score", 0))
        label = "Playoff" if w.get("playoff") else f"Week {w['week']}"
        alerts.append({
            "claim": f"{new_season['season']}-{w['week']}-recaps",
            "title": f"{label} recaps are in",
            "body": f"High score: {name_of(managers, top)} with {top['score']:.2f}. Tap for every game.",
            "url": f"/week/{w['week']}",
        })

    if new_season and new_season.get("seasonOver") and not (old_season or {}).get("seasonOver"):
        champ = next((t for t in new_season.get("teams", []) if t.get("final") == 1), None)
        if champ:
            alerts.append({
                "claim": f"{new_season['season']}-champion",
                "title": f"{new_season['season']} champion",
                "body": f"{name_of(managers, champ)} wins Kyle's 3rd Leg with {champ['name'].strip()}.",
                "url": "/",
            })
    return alerts


# Statuses (from update.py) that mean a starter won't play. Questionable players are left alone.
UNAVAILABLE = ("out", "bye", "doubtful", "injury reserve", "suspension", "suspended")
FLEX = {"RB/WR/TE": {"RB", "WR", "TE"}, "FLEX": {"RB", "WR", "TE"}, "WR/TE": {"WR", "TE"}, "OP": {"QB", "RB", "WR", "TE"}}


def unavailable(p):
    st = (p.get("status") or "").lower()
    return any(st.startswith(u) for u in UNAVAILABLE)


def current_week(season):
    wk = (season or {}).get("currentWeek")
    return next((w for w in (season or {}).get("weeks", []) if w["week"] == wk), None)


def lineup_alerts(old_season, new_season):
    """Starters in this week's lineup who can't play, the first run they show up that way.
    Only before their game: a starter who already has points isn't flagged."""
    new_w = current_week(new_season)
    if not new_w or new_w.get("final"):
        return []
    old_w = current_week(old_season)
    old_flags = set()
    if old_w and old_w["week"] == new_w["week"]:
        for m in old_w["matchups"]:
            for s in (m["home"], m.get("away")):
                for p in (s or {}).get("starters", []):
                    if unavailable(p):
                        old_flags.add((s["espnId"], p["id"], p.get("status")))
    alerts = []
    for m in new_w["matchups"]:
        for s in (m["home"], m.get("away")):
            if not s or not s.get("manager"):
                continue
            for p in s.get("starters", []):
                if not unavailable(p) or p.get("pts") or (s["espnId"], p["id"], p.get("status")) in old_flags:
                    continue
                fits = FLEX.get(p.get("slot"), {p.get("pos")})
                bench = [b for b in s.get("bench", []) if b.get("pos") in fits and b.get("slot") != "IR" and not unavailable(b)]
                best = max(bench, key=lambda b: b.get("proj") or 0, default=None)
                st = p.get("status")
                why = "on bye" if st == "bye" else f"listed {st}" if st != "out" else "out"
                tip = (f"Best bench option: {best['name']} ({best.get('proj', 0):.1f} projected)."
                       if best and best.get("proj") else "Nobody on your bench fits that spot; check waivers.")
                alerts.append({
                    "manager": s["manager"],
                    "claim": f"{new_season['season']}-{new_w['week']}-{s['espnId']}-{p['id']}",
                    "title": f"Lineup alert: {p['name']} is {why}",
                    "body": f"He's in your week {new_w['week']} lineup. {tip} Lineups are set in the ESPN app.",
                    "url": "/team",
                })
    return alerts


def http(url, method="GET", body=None, headers=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    if data is not None:
        req.add_header("Content-Type", "application/json")
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read()
        return json.loads(raw) if raw else None


def supabase_headers(key):
    h = {"apikey": key}
    if key.startswith("eyJ"):  # legacy JWT service_role key
        h["Authorization"] = f"Bearer {key}"
    return h


def claim(alerts, key):
    """Keep only alerts nobody has sent yet. Each carries a "claim" key; the first script to record
    it in lineup_alerts_sent (supabase/live.sql) sends it.
    If the table isn't there yet, everything goes out as before."""
    keyed = [a for a in alerts if a.get("claim")]
    if not keyed:
        return alerts
    h = supabase_headers(key)
    h["Prefer"] = "resolution=ignore-duplicates,return=representation"
    try:
        rows = http(f"{SUPABASE_URL}/rest/v1/lineup_alerts_sent?on_conflict=key", "POST",
                    [{"key": a["claim"]} for a in keyed], h) or []
    except urllib.error.HTTPError as e:
        print(f"notify: couldn't check sent lineup alerts ({e.code}); sending anyway")
        return alerts
    new = {r["key"] for r in rows}
    return [a for a in alerts if not a.get("claim") or a["claim"] in new]


def send(alerts, key):
    alerts = claim(alerts, key)
    if not alerts:
        return
    devices = http(f"{SUPABASE_URL}/rest/v1/push_devices?select=token,manager&recaps=is.true", headers=supabase_headers(key))
    devices = devices or []
    print(f"notify: {len(alerts)} alert(s) for {len(devices)} phone(s)")
    if not devices:
        return
    # League-wide alerts go to everyone; lineup alerts only to that manager's phones.
    messages = [
        {"to": d["token"], "title": a["title"], "body": a["body"], "sound": "default", "data": {"url": a["url"]}}
        for a in alerts for d in devices if not a.get("manager") or a["manager"] == d.get("manager")
    ]
    if not messages:
        return
    dead = set()
    for i in range(0, len(messages), 100):  # Expo takes up to 100 per request
        chunk = messages[i:i + 100]
        res = http(EXPO_PUSH, "POST", chunk, {"Accept": "application/json"})
        for msg, ticket in zip(chunk, (res or {}).get("data", [])):
            if ticket.get("status") == "error":
                print(f"notify: Expo error: {ticket.get('message')}")
                if (ticket.get("details") or {}).get("error") == "DeviceNotRegistered":
                    dead.add(msg["to"])
    for t in dead:  # the app was deleted from that phone
        http(f"{SUPABASE_URL}/rest/v1/push_devices?token=eq.{urllib.request.quote(t)}", "DELETE",
             headers=supabase_headers(key))
        print("notify: removed a phone that no longer has the app")


def send_league(alerts, key):
    """Send the league-wide alerts, or hold them until morning. The held file is saved with the
    run's other data, so the next run picks it up."""
    held = current(HELD) or []
    known = {a["claim"] for a in held}
    waiting = held + [a for a in alerts if a["claim"] not in known]
    if not waiting:
        return
    if quiet_hours():
        print(f"notify: holding {len(waiting)} alert(s) until {QUIET_UNTIL} AM Eastern")
    else:
        try:
            send(waiting, key)
            waiting = []
        except (urllib.error.URLError, OSError, ValueError) as e:
            # Undo the claims so the next run can try again.
            print(f"notify: couldn't send ({e}); trying again next run")
            keys = ",".join(f'"{a["claim"]}"' for a in waiting)
            try:
                http(f"{SUPABASE_URL}/rest/v1/lineup_alerts_sent?key=in.({urllib.request.quote(keys)})", "DELETE", headers=supabase_headers(key))
            except (urllib.error.URLError, OSError):
                pass
    if waiting != held:
        (ROOT / HELD).write_text(json.dumps(waiting, indent=1) + "\n")


def save_pickem_lock(season, key):
    """Pick'em closes at the week's first kickoff (update.py saves it as the week's "kickoff")."""
    w = current_week(season)
    if not w or w.get("final") or not w.get("kickoff"):
        return
    # A week that's already under way when pick'em first sees it never opens (nobody could pick).
    kick = datetime.datetime.fromisoformat(w["kickoff"].replace("Z", "+00:00"))
    if kick <= datetime.datetime.now(datetime.timezone.utc):
        return
    body = {"season": season["season"], "week": w["week"], "lock_at": w["kickoff"]}
    h = supabase_headers(key)
    h["Prefer"] = "resolution=merge-duplicates"
    try:
        http(f"{SUPABASE_URL}/rest/v1/pickem_locks", "POST", body, h)
        print(f"notify: pick'em week {w['week']} locks at {w['kickoff']}")
    except urllib.error.HTTPError as e:
        print(f"notify: couldn't save the pick'em lock ({e.code}); has supabase/pickem.sql been run?")


def main():
    league = current("league.json") or {}
    season = league.get("season")
    if not season:
        print("notify: no season in league.json, skipping")
        return
    paths = (f"data/{season}.json", f"data/articles/{season}.json")
    old_season, old_articles = (committed(p) for p in paths)
    new_season, new_articles = (current(p) for p in paths)
    if old_season is None:
        print("notify: no earlier copy of this season to compare with, skipping")
        return
    key = os.environ.get("SUPABASE_SERVICE_KEY", "").strip()
    if key and new_season:
        save_pickem_lock(new_season, key)
    alerts = build_alerts(old_season, new_season, old_articles, new_articles, current("managers.json") or {})
    lineups = lineup_alerts(old_season, new_season)
    for a in alerts + lineups:
        print(f"notify: {('to ' + a['manager'] + ': ') if a.get('manager') else ''}{a['title']}: {a['body']}")
    if not key:
        if alerts or lineups:
            print("notify: SUPABASE_SERVICE_KEY isn't set, so nothing was sent")
        return
    send_league(alerts, key)
    send(lineups, key)


if __name__ == "__main__":
    try:
        main()
    except (urllib.error.URLError, OSError, ValueError, KeyError) as e:
        print(f"notify: skipped after an error: {e}")
    sys.exit(0)
