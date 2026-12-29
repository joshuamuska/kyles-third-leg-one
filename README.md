# Kyle's 3rd Leg

The league website. `index.html` is the site, and `scripts/update.py` pulls the current season from ESPN every hour (every 10 minutes during NFL games) through GitHub Actions: standings, scores, recaps, rosters and transactions. Recaps already written are reused, so the runs only call Claude for games that just finished or had a stat correction.

## Files
- `CLAUDE.md`: notes for Claude on how the site works and the writing style for recaps.
- `index.html`: the site, including all 2021–2025 history.
- `managers.json`: each manager's name, full name, nickname, photo, bio and active/former status. Edit this instead of `index.html` to change a profile. Check commas and quotes after editing; a typo here stops the site from loading and says so on the page.
- `images/managers/`: manager photos, named by manager ID (`josh.jpg`). Square, 600 × 600 JPG. Anyone without one gets an initials placeholder.
- `league.json`: ESPN league ID, the season to pull, and optional team-to-manager fixes.
- `data/articles/<season>.json`: each finished week's power rankings and Claude's roundup article, with a one-line power-rankings blurb per team (saved under `roasts`). Written once per week by the update and redone only when the article prompt in `update.py` changes, so reruns don't spend API credits. To have a week rewritten, delete its entry from this file (deleting its `headline` keeps the rankings and rewrites only the article). Without `ANTHROPIC_API_KEY`, rankings still appear and the article waits for a run that has the key.
- `data/archive/<season>/`: the permanent copy of everything, saved by `scripts/archive.py` (`.github/workflows/archive.yml`, every Wednesday; run it by hand from Actions > Season archive). `raw/` is what ESPN sends, whole and gzipped; `weeks/` is `data/<season>.json` as it stood at the end of each week; `timeline.json` is each game's score as it changed. `archive/index.html` is the page that lists and downloads them, from `data/archive/manifest.json`.
- `data/players/<season>.json`: every league player's weeks for the app's player pages, on a team or not: points (`pts`), ESPN's projection (`proj`), NFL opponent (`opp`) and the week's NFL stats (`stats`; the short names are listed above `player_week_stats` in `update.py`). Covers rosters, listed free agents, draft picks and anyone added, dropped or in a lineup this season. If ESPN doesn't answer, the last saved copy stays.
- Power rankings: 40% all-play record (each week's score against every other team's), 35% points per week, 25% average over the last three weeks.
- `ledger/`: the editable parts of the Ledger menu (Versus, Rivalries, Trophies, Records). Each file has a `_help` line explaining its fields. Same comma-and-quote rule as `managers.json`; a file with a typo is skipped and the page says so.
  - `trophies.json`: which place earns which trophy, plus each trophy's name and one-liner. `place` is a number, `"last"`, or `"consolation"` (best finisher who missed the playoffs); `historicPlace` overrides it for 2021–2025. `hardware: true` counts toward the Most trophies record.
  - `rivalries.json`: named rivalries (two manager IDs and a description), shown as featured cards.
  - `money.json`: optional buy-ins and payouts per season. Leave `seasons` empty to hide the money records.
- Head-to-head, points and streak stats start with the 2026 ESPN season, since 2021–2025 only kept final standings.
- Manager pages (open from the Managers page, or the arrow next to Managers in the nav): a hero with titles, career numbers, the current season (it moves to the new season by itself), a trophy shelf from `ledger/trophies.json`, weekly accolades, and a season history whose rows open to show how each roster started and ended. The update saves what these need in `data/<season>.json`:
  - `weeks[].awards`: each finished week's awards by ESPN team id: `high`/`low` score, `blowout`/`close` (winner of the biggest and smallest margin), `lucky` (won while scoring below the league median), `unlucky` (lost while scoring above it), `over`/`under` (furthest above and below the starters' projection), `best`/`worst` (highest and lowest share of the best lineup the team could have started from its roster). Ties share an award.
  - `draftRosters`: each team's roster straight out of the draft, with round and pick (starters filled in draft order). Saved once the draft is complete and never redone.
  - `rosters`: each team's current roster with season points and, for the app's team-needs tool, `avg` (points per game), `projAvg` (ESPN's rest-of-season projection per game), `gp` and `projWeek` (this week's projection).
  - each week's `kickoff`: the first NFL game among league lineups, in UTC (pick'em locks then).
  - each unfinished game's `preview`: a short preview Claude writes when the week opens, using each player's NFL matchup, scoring trend and earlier games against the same team (this season, plus the last three from ESPN's public NFL game logs). A second Claude call fact-checks it before it's saved. It's rewritten only if `PREVIEW_STYLE` changes or a player it mentions (`previewNames`) is ruled out or leaves, and it locks at the week's first kickoff. The recap replaces it once the game is final.
  - `upcoming`: games ESPN has scheduled after the current week (`week`, `home` and `away` ESPN team ids, `playoff`). Playoff games show up once ESPN seeds them.
  - `freeAgents`: the top 15 available players at each position with the same numbers plus `owned` (% rostered across ESPN) and `bye`.
  - `finalRosters`: the current roster with how each player got there (`draft`, `waiver`, `fa`, `trade`). It stops changing when the season ends, so it becomes the final-week roster.
- Player headshots and D/ST team logos load straight from ESPN using each player's ESPN id (nothing is stored here). A neutral silhouette shows when ESPN has no image.
- Brackets (in the Ledger): before the playoffs, the playoff picture from the current seeds; once they start, the playoff and consolation brackets fill in from ESPN's games. 2021–2025 show final places only.
- Draft Recap (in the Ledger): a draft board (one column per team in first-round order, colored with each manager's `color` from `managers.json`; one row per round, with ESPN headshots), then steals and busts (draft spot at his position vs. his points rank there now), and a letter grade per team from its drafted players' total points. Claude writes a one-line analysis per team, saved in `data/<season>.json` and rewritten at most once per NFL week. Without `ANTHROPIC_API_KEY` the grades still show, just without the blurbs. A season picker appears once more than one season has a draft; the 2021–2025 drafts weren't saved.
- `rules.json`: the house rules (buy-in, payouts, last-place punishment, anything else) shown at the top of the Rules page, above the league settings the update pulls from ESPN. Anything still starting with "Fill in" shows as a placeholder. Same comma-and-quote rule as `managers.json`.
- `scripts/update.py`: the ESPN update script.
- `requirements.txt`: what the script needs installed.
- `setup/update.yml`: the update schedule. Its contents go in `.github/workflows/update.yml` (see setup).
- `supabase/forum.sql`: the forum's database setup, run once in the Supabase SQL Editor.
- `supabase/push.sql`: push notifications for the iPhone app (device list and forum alerts), run once after `forum.sql`.
- `supabase/live.sql`: the one-row table the near-live scores go in.
- `supabase/bank.sql`: the app's League bank (dues, pots, payouts; bookkeeping only, no money moves through the app). Run once after `push.sql`. Who collects, and the Venmo or Cash App handles for the Pay buttons, go under `bank` in `rules.json`.
- `supabase/pins.sql`: personal 6-digit PINs. Signing in takes the league passcode plus your PIN (sent as `passcode#PIN`), and the forum, pick'em, bank and notification functions check that the PIN belongs to that manager. Run it after the other files (and again after re-running any of them); it shows new PINs once.
- `supabase/chat-private.sql`: lets signed-in managers read Chat with their passcode and PIN. Run once, after `pins.sql`. `supabase/chat-private-launch.sql` then closes Chat to everyone else: run it on launch day only, once the new app and website are live, and again any time `forum.sql` is re-run.
- `supabase/chat-tools.sql`: Chat reports, blocking, deleting your own posts and the word filter. Run once, after `chat-private.sql` (and again if `push.sql` is ever re-run). The top of the file says how to add someone who gets reports. Those same people edit the blocked words in the app.
- `supabase/backup.sql`: lets the private backup repo copy chat, picks, the League bank and reports once a week. Run once. `setup/backup/` is a copy of that repo's files; its README covers restoring.
- `supabase/timer.sql`: Supabase's pg_cron starts the GitHub workflows (hourly, and every 10 minutes for the game-day check) because GitHub's own schedule drops runs. Needs a fine-grained GitHub token with Actions read/write on this repo, pasted into the file in the SQL editor only.
- `supabase/pickem.sql`: the app's pick'em (picks, and when each week locks), run once after `push.sql`. `scripts/notify.py` writes each week's lock time from the week's `kickoff` in the season file.
- `scripts/live.py` and `.github/workflows/live.yml`: near-live scores for the app. During NFL games one run stays going and saves the league's scores from ESPN to Supabase's `live_scores` table once a minute (needs `supabase/live.sql`, run once, and the `SUPABASE_SERVICE_KEY` secret). The app reads it every 30 seconds during games.
- `scripts/game_time.py`: run by the workflow every 10 minutes to decide whether to update: yes on the hourly schedule, and from 2.5 hours before to 4 hours after any NFL kickoff in the current week (the week's `gameTimes`, saved by `update.py`).
- `scripts/notify.py`: sends the app's recap and roundup notifications, run by the daily workflow after the update. Recap, roundup and champion alerts that come up between 10 PM and 9 AM Eastern wait in `data/held_alerts.json` and go out on the first run after 9 AM. Lineup alerts go out right away.
- `mobile/`: the iPhone app. See `mobile/README.md` for setup, builds and TestFlight.

## Forum
Posts are stored in Supabase (project `uppbazlahrfbjjxpfuzl`). The publishable key in `FORUM` near the bottom of `index.html` is safe to be public. Never put the service role key or the passcode in this repo.
- **Change the passcode:** in the Supabase SQL Editor, run the query below with the new passcode, then delete that query from the editor's snippet list.
  ```sql
  insert into private.forum_secret (id, passcode_hash)
  values (true, extensions.crypt('NEW PASSCODE HERE', extensions.gen_salt('bf', 10)))
  on conflict (id) do update set passcode_hash = excluded.passcode_hash;
  ```
- **Delete a post:** Table Editor > `forum_posts` > tick the row > Delete. Deleting a thread also deletes its replies.
- **Manager changes:** edit the name list in `forum_post` in `supabase/forum.sql` and run the whole file again. The list uses the lowercase IDs from `index.html`.
- **Free plan pause:** Supabase pauses free projects after a week with no activity. If the forum says it can't load, open the project in the dashboard and choose Restore.

## Secrets (Settings > Secrets and variables > Actions)
- `ESPN_S2` and `ESPN_SWID`: required, because the league is private.
- `ANTHROPIC_API_KEY`: optional. With it, Claude writes the weekly recaps. Without it, the script writes shorter recaps itself.
- `EXPO_TOKEN`: optional. An Expo access token, so pushes to `mobile/` update the iPhone app and the app workflow can make TestFlight builds.
- `SUPABASE_SERVICE_KEY`: optional. The Supabase secret key, so the workflow can send the app's notifications. Without it nothing is sent.

## Things to know
- **Running it by hand:** Actions tab > Daily ESPN update > Run workflow.
- **If the update fails** with an ESPN error, the cookies have probably expired. Copy fresh `espn_s2` and `SWID` values into the secrets.
- **If a team shows an ESPN name instead of a manager**, the script couldn't match the owner's name. The workflow log shows the ESPN team number. Add it to `managers` in `league.json`, for example `"managers": {"7": "cody"}`.
- **New season:** change `season` in `league.json` (for example to 2027). Finished seasons are added to the all-time history automatically.
- **Offseason:** GitHub pauses scheduled workflows after 60 days with no repository activity. If that happens, re-enable it from the Actions tab.
