"""Saves a copy of what only Supabase has (chat, picks, the League bank, reports, colors) to backups/.

Keeps the newest four weekly copies, so a deleted post is gone from the backups within 30 days, as the
privacy policy promises. If a table suddenly has far fewer rows than last week, it stops and keeps the
old copies: that's the moment a backup is for.
"""
import datetime
import json
import os
import pathlib
import sys
import urllib.request

KEEP = 4
DIR = pathlib.Path(__file__).resolve().parent / "backups"


def fetch():
    url, key = os.environ["SUPABASE_URL"].rstrip("/"), os.environ["SUPABASE_SERVICE_KEY"].strip()
    headers = {"apikey": key, "Content-Type": "application/json"}
    if key.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {key}"
    req = urllib.request.Request(f"{url}/rest/v1/rpc/backup_all", data=b"{}", headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def problem(new, old):
    """Why this copy shouldn't push out an older one, or None."""
    if not new.get("public.forum_posts"):
        return "there are no chat posts in it"
    for table, rows in old.items():
        now = len(new.get(table, []))
        if len(rows) >= 10 and now < len(rows) / 2:
            return f"{table} went from {len(rows)} rows to {now}"
    return None


def save(data, today, folder=DIR, force=False):
    folder.mkdir(exist_ok=True)
    have = sorted(folder.glob("*.json"))
    why = problem(data, json.loads(have[-1].read_text()) if have else {})
    if why and not force:
        sys.exit(f"::error::Not saved: {why}. The older backups are untouched. If that's expected, run it again with force on.")
    (folder / f"{today}.json").write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n")
    for old in sorted(folder.glob("*.json"))[:-KEEP]:
        old.unlink()
    print("Saved:", ", ".join(f"{t.split('.')[1]} {len(r)}" for t, r in data.items()))


if __name__ == "__main__":
    save(fetch(), datetime.date.today().isoformat(), force=os.environ.get("FORCE") == "true")
