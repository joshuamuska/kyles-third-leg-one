# Kyle's 3rd Leg: notes for Claude

The website for Josh's 10-team fantasy league (ESPN league 1870538635, private). It's hosted on GitHub Pages. `README.md` describes every file in detail; this file covers what to keep in mind when changing things.

## How it fits together
- `index.html` is the whole site: markup, styles, script, and the hand-entered 2021–2025 history.
- `next/index.html` is a preview of the redesigned site, at `/next/`. It reads the same data, and it replaces `index.html` when Josh launches it with the app redesign. Until then, make site design changes there. Adding `?offseason` to its address shows the offseason Home early.
- `images/trophies/` has the five trophy pictures the new site uses, rendered from `source.html` (three.js; `?k=gold`, `silver`, `bronze`, `toilet` or `last`). Winners' names are text on top, so a new season needs no new pictures. `app3d.js` is the same models drawn live for the app's trophy room; `build-app3d.py` turns it into `mobile/src/lib/trophy-3d-page.ts`. Change a model in both `source.html` and `app3d.js`.
- `scripts/update.py` runs every hour, and every 10 minutes around any NFL kickoff (`scripts/game_time.py` decides), through `.github/workflows/update.yml`. It pulls the season from ESPN and writes `data/<season>.json` and `data/articles/<season>.json`, and Claude writes the recaps through the API.
- **Never lose data.** Josh started this project to keep everything year to year. `scripts/archive.py` (`.github/workflows/archive.yml`, Wednesdays) saves ESPN's full raw data, a complete copy of each week and score timelines to `data/archive/<season>/`. Nothing there is ever deleted. If a page stops showing something, it still has to be reachable somewhere. The repo is public, so account ids, trade offers and pending claims stay out.
- During games, `scripts/live.py` (`.github/workflows/live.yml`) also saves scores from ESPN to Supabase once a minute for the app.
- `setup/update.yml` is a copy of the workflow. Keep the two identical.
- `mobile/` is the iPhone app (Expo). It reads the same published JSON as the site, so changing a data file's shape in `update.py` can break the app: check `mobile/src/lib/types.ts`. Its own notes are in `mobile/AGENTS.md` and `mobile/README.md`. Any push to `main` that touches `mobile/` goes straight to everyone's phone as an over-the-air update (`.github/workflows/app.yml`), so run `npx tsc --noEmit` and `npx expo lint` in `mobile/` before pushing.
- Editable content lives in `managers.json`, `league.json`, `rules.json` and `ledger/*.json`. One stray comma or quote stops that file from loading, so check JSON after editing (`python3 -m json.tool FILE`).

## Rules
- **Never hand-edit `data/`.** The league bot overwrites it every run. To change how something is written, change `update.py`.
- **Prompt edits cost money.** Changing `RECAP_STYLE`, `ARTICLE_STYLE` or `DRAFT_STYLE` changes its style ID, so the next run rewrites every saved recap, article or draft blurb. Tell Josh before changing a prompt. For recaps, adding the old style ID to `KEEP_RECAP_STYLES` leaves the saved ones alone and uses the new prompt only from then on. `KEEP_ARTICLE_STYLES` does the same for roundups. `SOUND_HUMAN` is the shared natural-writing rules (from the humanizer skill) inside the preview, roundup, rankings and draft prompts; editing it changes all of their style IDs.
- **2021–2025 history is final.** It came from the limited records ESPN showed after it absorbed NFL.com: final standings only (team name, record, place, playoffs). There is no other source. Never estimate, infer or fill in missing history; pre-2026 points, games, head-to-head and drafts stay marked as unavailable.
- **Manager IDs** are the lowercase first names in `managers.json` (`josh`, `brett`, `kyle`, `brandon`, `keith`, `brad`, `reis`, `noah`, `tyler`, `cody`; former: `dylan`, `twan`). Josh's team is OMM. Brett is the commissioner.
- **Secrets stay out of the repo:** ESPN cookies, the Anthropic key, the Supabase service role key and the forum passcode. The forum's publishable key in `index.html` is fine.

## Writing style for recaps, weekly articles and blurbs
- These rules cover what `update.py` asks Claude to write. The hand-written manager bios (`managers.json`) and rivalry descriptions (`ledger/rivalries.json`) keep their light roast tone on purpose; leave it alone.
- Cover the league the way ESPN or The Athletic covers the NFL: real recaps with the score, key performers, the deciding lineup call, and standings impact. A dry, witty line is fine. Roasts are not.
- Treat every manager the same. No one gets singled out for extra heat.
- Team names are only names. Don't use them as material for jokes.
- Never blame a manager for benching a player who was on bye, injured, suspended or inactive. Each player's `status` field (`bye`, `out`, or an ESPN injury tag) exists for this. Only call a lineup decision bad when the benched player was available and outscored the starter.
- Use only facts in the data. No invented injuries, trades, quotes or history.

## Checking changes
- App: `npm test` in `mobile/` draws every screen during the playoffs, after the final, before the next draft and after it, and checks live scores on holidays. `app.yml` runs it before every update and build, and a failure stops the send. When a bug gets fixed, add a test that would have caught it. If a test fails because a screen's wording changed on purpose, update the wording in `mobile/test/season.test.cjs`.
- Python: `python3 -m py_compile scripts/update.py`. The script needs ESPN secrets to really run, so test prompt changes by calling the helpers with sample data and a stubbed `ask_claude`.
- After a change goes live, Josh can run it right away from Actions > Daily ESPN update > Run workflow.
- If the update fails with an ESPN error, the cookies have probably expired. Josh copies fresh `espn_s2` and `SWID` values into the repository secrets.
- Commit straight to `main` once Josh has approved the change.
