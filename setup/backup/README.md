# Kyle's 3rd Leg backup

Weekly copy of what only Supabase has: chat, pick'em picks, the League bank, reports, blocks, blocked words and manager colors. **Keep this repo private.**

- **Runs** every Wednesday, or from Actions > Weekly backup > Run workflow.
- **Keeps** the newest four copies in `backups/`. Older ones are erased, history included, so deleted posts really go away.
- **Stops** if a table suddenly has less than half of last week's rows, and keeps the old copies.
- **Doesn't include** PINs, the passcode or notification codes. If those are ever lost, run `pins.sql` for new PINs, and everyone signs in again.
- **To restore:** `python restore.py backups/DATE.json > restore.sql`, then run `restore.sql` in Supabase's SQL editor. It only adds what's missing.
- **Setup:** the `SUPABASE_SERVICE_KEY` secret here, and `supabase/backup.sql` (league repo) run once in Supabase.
