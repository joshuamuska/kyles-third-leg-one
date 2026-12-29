# Kyle's 3rd Leg: iPhone app

A native iPhone app for the league, built with Expo (the same setup as Stride). It reads the same JSON files the website publishes on GitHub Pages, so the daily ESPN workflow keeps the app current with no extra work.

## What's in it
- **This Week**: every matchup (yours first), the latest roundup, and last week's awards.
- **Standings**: standings with the playoff line, plus power rankings with each team's blurb.
- **News**: weekly roundups and every game recap, week by week.
- **Matchup pages**: score, recap, both lineups side by side with projections, and both benches.
- **Player pages** (`src/app/player/[id].tsx`): season points, projections, how often he goes over or under, a week-by-week chart, game log, draft and moves. Open one with `PlayerPress` or `PlayerName` from `src/components/player-link.tsx`.
  NFL stats and weeks off a roster come from `data/players/<season>.json` (`src/lib/player-stats.ts`), downloaded only when a player page opens.
- **Analytics** (`src/app/analytics.tsx`): team, player, usage (targets, touches, touchdowns; `src/lib/usage.ts`) and projection charts. Numbers come from `src/lib/analytics.ts` and `src/lib/players.ts`; charts are plain views in `src/components/charts.tsx`, so they need no new build.
- **Forum**: read, post and reply. Uses the same Supabase forum and passcode as the website.
- **League**: manager pages (bio, career numbers, this season's games, season by season), league history and champions, rules and payouts, and the Ledger pages (head-to-head, rivalries, trophies, records, brackets, draft recap, rosters, transactions) shown from the website.
- **Push notifications**: a new weekly roundup, a finished week's recaps, the season's champion, and forum posts. Each person picks which ones they want.
- Works offline with the last data it loaded; pull down on any screen to refresh.

## One-time setup

### 1. Supabase (works from a phone browser)
1. Supabase dashboard > project `uppbazlahrfbjjxpfuzl` > SQL Editor > New query.
2. Paste all of `supabase/push.sql` and Run. It adds the device list, passcode check and forum alerts.
3. Project Settings > API Keys: copy the **secret** key (`sb_secret_…`, or the legacy `service_role` key).
4. GitHub > this repo > Settings > Secrets and variables > Actions > New repository secret: name `SUPABASE_SERVICE_KEY`, value the key from step 3. The daily workflow uses it to send recap alerts.

### 2. First build (needs a computer with Node 20+; Mac or Windows both work, since EAS builds in the cloud)
```bash
cd mobile
npm install
npx eas-cli@latest login            # your Expo account (joshuamuska)
npx eas-cli@latest init             # creates the EAS project and adds its ID to app.json; commit that change
npx eas-cli@latest build -p ios --profile production
```
When the build asks, sign in with your Apple Developer account and let it create the certificate, provisioning profile and **push notification key**.

### 3. TestFlight
```bash
npx eas-cli@latest submit -p ios --latest
```
Then in App Store Connect > the app > TestFlight:
1. Add a group under **External Testing** and add the other managers' Apple ID emails.
2. Add the build to that group. The first build goes through a short beta review.
3. Everyone gets an email, installs TestFlight, and installs the app from there.

Builds expire after 90 days, so ship a new one at least that often (`build` then `submit` again).

## Updating the app
- **Data** (scores, recaps, managers, rules): nothing to do. The app reads the website's files.
- **Code changes** (screens, layout, wording): push to `main`. The **iPhone app** workflow (`.github/workflows/app.yml`) sends an over-the-air update, and phones load it the next time the app is opened. No new build, no Apple review. Needs the `EXPO_TOKEN` repository secret (an Expo access token).
- **Josh's test version (the `redesign` branch)**: the black and white redesign, version 1.2.0, on its own `redesign` update channel. Pushing `mobile/` changes to that branch updates only his test build. For a new test build: Actions > iPhone app > Run workflow, pick the `redesign` branch, then `build`. Don't add that build to the league's External Testing group until he approves. To launch: merge into `main`, then run `build` on `main` (version 1.2.0 on the `production` channel) and add that build to the group. Phones still on 1.0.0 keep the old app until they install it.
- **New TestFlight build**: needed after adding a package with native code, changing `app.json`, or every 90 days before builds expire. GitHub > Actions > iPhone app > Run workflow > `build`. It builds and submits to TestFlight on its own; check progress on expo.dev. Version numbers go up on their own.
- Over-the-air updates only reach builds with the same app `version` (`1.0.0` in `app.json`). Bump it only together with a new build.

## Later: a normal App Store download
Once it's stable, submit it for App Review with a note that it's for **unlisted distribution**, then request unlisted distribution at developer.apple.com/contact/request/unlisted-app. After approval, the league installs it from a private App Store link, and builds no longer expire. Apple needs a way to review the app: give the reviewer the forum passcode in the review notes.

## Working on it
```bash
npm start                    # Expo dev server
npx tsc --noEmit             # type check
npx expo lint                # lint
npm test                     # plays a season forward and opens every screen (test/)
EXPO_PUBLIC_SITE_URL=http://localhost:8000/ npm run web   # preview against a local copy of the site
```
- Wording: as few words as possible. No captions that repeat the title, no sentences where a number does the job, no page title when the header already has it. Methods go in `HowItWorks`, in a line or two.
- Fonts: Bricolage Grotesque for the league's name, page titles, section headings (always capitals) and big numbers; Inter for everything else. Use `T` with a `kind` (listed in `src/components/ui.tsx`) and never a bare `Text`.
- Code lives in `src/`: screens in `src/app/` (Expo Router), shared pieces in `src/components/` and `src/lib/`.
- `src/lib/config.ts` has the website URL and the Supabase project.
- `src/data/history.json` is the hand-entered 2021–2025 history, copied from `index.html` by `node scripts/sync-history.mjs`. That history is final; never estimate or fill it in.
- Push notifications: `src/lib/push.ts` (the app), `scripts/notify.py` (recap alerts from the daily workflow) and `supabase/push.sql` (devices and forum alerts).
- Notifications only work in real builds on a real iPhone, not in the simulator or Expo Go.
