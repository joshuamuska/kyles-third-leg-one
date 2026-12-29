"""Turns a backup into SQL that puts it back: python restore.py backups/2027-01-06.json > restore.sql
Then paste restore.sql into Supabase's SQL editor and run it. It only adds rows that are missing.
It never changes or deletes one that's there. The tables have to exist first (the files in supabase/).
"""
import json
import sys

data = json.load(open(sys.argv[1], encoding="utf-8"))
quote = lambda x: "'" + json.dumps(x, ensure_ascii=False).replace("'", "''") + "'"
print("begin;")
print("set local session_replication_role = replica;  -- no notifications or word filter for old posts")
for table, rows in data.items():
    if not rows:
        continue
    cols = ", ".join(f'"{c}"' for c in rows[0])
    print(f"insert into {table} ({cols}) overriding system value\n  select {cols} from jsonb_populate_recordset(null::{table}, {quote(rows)})\n  on conflict do nothing;")
    if "id" in rows[0]:
        print(f"select setval(pg_get_serial_sequence('{table}', 'id'), (select max(id) from {table}));")
print("commit;")
