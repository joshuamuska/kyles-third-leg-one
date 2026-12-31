// Plays the league through the moments that only come once a year, and checks the app's screens.
// Run with: npm test
const React = require('react');
const assert = require('node:assert/strict');
const { readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { mock, test } = require('node:test');
const { draw, hook, open, screen } = require('./app.cjs');
const { drafted, files, finished, midseason, renewed } = require('./league.cjs');
const { gameTime, kickoffs, toSnapshot } = require('@/lib/league');
const { useAllHistory } = require('@/lib/history');
const { allTimeRows } = require('@/lib/stats');
const { buildBracket } = require('@/lib/bracket');
const { useCases } = require('@/lib/trophies');
const { withLive } = require('@/lib/live');

// [what's on the website, the date it's looked at]. The better seed wins every simulated playoff game,
// so Keith (1) beats Cody (2) in the final and Kyle (3) beats Josh (4) for third.
const moments = {
  'during the playoffs': [() => [midseason()], '2026-12-20T19:00:00Z'],
  'after the final': [() => [finished()], '2027-01-05T17:00:00Z'],
  'renewed in ESPN, no draft yet': [() => [renewed(), finished()], '2027-07-20T17:00:00Z'],
  'after the next draft': [() => [drafted(), finished()], '2027-08-30T17:00:00Z'],
};
const at = (name, check) => {
  const [seasons, date] = moments[name];
  mock.timers.enable({ apis: ['Date'], now: new Date(date) });
  try {
    check(open(...seasons()));
  } finally {
    mock.timers.reset();
  }
};
const row = (data, id) => allTimeRows(data.managers, hook(data, useAllHistory), data.season).find((r) => r.id === id);

// ---- Every screen, at every moment ----

const pages = path.join(__dirname, '../src/app');
const names = readdirSync(pages, { recursive: true }).filter((f) => f.endsWith('.tsx') && !f.includes('_layout')).map((f) => f.slice(0, -4));
const redirects = ['week/[week]']; // sends you to another page, so it draws nothing
const waits = ['pickem', 'thread/[id]']; // empty until its data arrives from Supabase

for (const moment of Object.keys(moments)) {
  test(`every screen opens ${moment}`, () => {
    at(moment, (data) => {
      const game = data.season.weeks.at(-1).matchups[0];
      const ids = { manager: 'josh', player: String(game.home.starters[0].id) };
      for (const name of names) {
        const params = { id: ids[name.split('/')[0]] ?? 'josh', key: game.key, week: '14', year: '2026' };
        for (const id of ['josh', null]) {
          let text;
          assert.doesNotThrow(() => (text = screen(data, name, { id, params })), `${name} crashed (${id ? 'signed in' : 'signed out'})`);
          if (![...redirects, ...waits].includes(name)) assert.ok(text, `${name} is blank`);
          assert.doesNotMatch(text, /\b(NaN|undefined|Infinity|Invalid Date)\b|\[object/, `${name} shows broken text`);
        }
      }
    });
  });
}

// ---- The season ends ----

test('a finished season stays in the all-time standings', () => {
  const during = open(midseason());
  for (const next of [[finished()], [renewed(), finished()], [drafted(), finished()]]) {
    const data = open(...next);
    for (const t of midseason().teams) {
      const before = row(during, t.manager);
      const after = row(data, t.manager);
      assert.deepEqual([after.w, after.l], [before.w, before.l], `${t.manager}'s all-time record changed`);
      assert.equal(after.avg != null, true, `${t.manager} has no average finish`);
    }
    assert.equal(row(data, 'keith').titles, row(during, 'keith').titles + 1);
  }
});

test('all-time standings and Managers show the same record before and after the season ends', () => {
  at('after the final', (data) => {
    assert.match(screen(data, '(tabs)/league'), /Keith 6 57-29/);
    assert.match(screen(data, 'managers'), /Keith Taylor Swift 57-29 career/);
  });
});

test('the champion is the same everywhere', () => {
  at('after the final', (data) => {
    assert.equal(buildBracket(data.season).champion.team.manager, 'keith');
    assert.match(screen(data, '(tabs)/index'), /Keith wins it all 2026 champion/);
    assert.match(screen(data, '(tabs)/league'), /Reigning champ Keith/);
    assert.match(screen(data, 'bracket'), /2026 champion Keith/);
    const won = Object.fromEntries(hook(data, useCases).map((x) => [x.t.name, `${x.wins[0].id} ${x.wins[0].year}`]));
    assert.deepEqual(Object.values(won).sort(), ['brad 2026', 'brandon 2026', 'cody 2026', 'keith 2026', 'kyle 2026']);
  });
});

test('My team turns into a season review', () => {
  at('after the final', (data) => assert.match(screen(data, '(tabs)/team'), /4th 2026 season 8-6 Record/));
});

// ---- The next season starts ----

test('the finished season stays on screen until the next draft', () => {
  const pick = (...s) => {
    const snap = toSnapshot(files(...s));
    return [snap.season.season, snap.nextSeason?.season ?? null];
  };
  assert.deepEqual(pick(renewed(), finished()), [2026, 2027]);
  assert.deepEqual(pick(drafted(), finished()), [2027, null]);
});

test('the countdown goes from the preseason to the draft', () => {
  at('after the final', (data) => assert.match(screen(data, '(tabs)/index'), /212 days Countdown to preseason/));
  at('renewed in ESPN, no draft yet', (data) => assert.match(screen(data, '(tabs)/index'), /39 days Countdown to the draft/));
});

test('last season can still be opened after the next draft', () => {
  at('after the next draft', (data) => {
    assert.deepEqual(data.seasons.map((s) => s.season), [2027, 2026]);
    assert.match(screen(data, 'seasons', { params: { year: '2026' } }), /2026 champion Keith/);
    assert.match(screen(data, 'review', { params: { id: 'josh', year: '2026' } }), /4th 2026 season/);
    assert.match(screen({ ...data, viewYear: 2026 }, '(tabs)/live'), /2026 · Final/);
    assert.match(screen({ ...data, viewYear: 2026 }, 'articles'), /Week 14 Keith Claims No\. 1 Seed/);
  });
});

test('the new season starts at 0-0', () => {
  at('after the next draft', (data) => {
    assert.match(screen(data, '(tabs)/index'), /Your game · Week 1/);
    assert.match(screen(data, '(tabs)/live'), /2027 · Week 1/);
    assert.equal(row(data, 'keith').seasons, row(open(finished()), 'keith').seasons + 1);
  });
});

test('nobody has a bye before the first week is final', () => {
  const tagged = (data) => (screen(data, '(tabs)/live').match(/\bBye\b/g) ?? []).length;
  at('after the next draft', (data) => assert.equal(tagged(data), 0));
  at('during the playoffs', (data) => assert.equal(tagged(data), 2));
});

// ---- Game days ----

test('live scores run on every game day, holidays included', () => {
  const on = (times, now) => gameTime(times, new Date(now));
  const christmas = ['2026-12-25T18:00:00Z', '2026-12-25T21:30:00Z', '2026-12-26T01:15:00Z', '2026-12-27T18:00:00Z']; // a Friday
  assert.equal(on(christmas, '2026-12-25T17:59:00Z'), false, 'on before kickoff');
  assert.equal(on(christmas, '2026-12-25T18:00:00Z'), true, 'off at the Christmas kickoff');
  assert.equal(on(christmas, '2026-12-26T04:30:00Z'), true, 'off during the Christmas night game');
  assert.equal(on(christmas, '2026-12-26T18:00:00Z'), false, 'on the day after, with no games');
  assert.equal(on(['2026-11-26T18:00:00Z'], '2026-11-26T19:00:00Z'), true, 'off on Thanksgiving');
  assert.equal(on(['2026-10-11T13:30:00Z'], '2026-10-11T14:00:00Z'), true, 'off for a London morning game');
  assert.equal(on(['2026-12-23T01:15:00Z'], '2026-12-23T02:00:00Z'), true, 'off for a Tuesday night game');
  assert.equal(on(['2026-12-20T18:00:00Z'], '2026-12-20T22:00:00Z'), false, 'still on 4 hours after kickoff');
  // With no kickoff times, the usual days still work.
  assert.equal(on(undefined, '2026-12-20T19:00:00Z'), true, 'off on a Sunday');
  assert.equal(on(undefined, '2026-12-23T19:00:00Z'), false, 'on on a Wednesday');
});

test('the app reads kickoff times from the current week', () => {
  assert.ok(kickoffs(midseason()).length > 1);
  assert.equal(kickoffs(finished()), undefined);
});

test('live scores only go over the games still being played', () => {
  const season = midseason();
  const m = season.weeks.at(-1).matchups[0];
  const row = (more) => ({ season: 2026, week: 15, updated: '2026-12-21T22:00:00Z', games: [{ key: m.key, home: { espnId: m.home.espnId, score: 199.9, pts: {} }, away: { espnId: m.away.espnId, score: 1, pts: {} } }], ...more });
  const score = (s) => s.weeks.at(-1).matchups[0].home.score;
  assert.equal(score(withLive(season, row())), 199.9);
  assert.equal(score(withLive(season, row({ updated: '2026-12-21T20:00:00Z' }))), m.home.score, 'older scores were used');
  assert.equal(score(withLive(season, row({ season: 2025 }))), m.home.score, "another season's scores were used");
  const over = finished();
  const last = over.weeks.at(-1).matchups[0];
  const late = row({ week: 17, updated: '2027-01-06T00:00:00Z', games: [{ key: last.key, home: { espnId: last.home.espnId, score: 0, pts: {} }, away: { espnId: last.away.espnId, score: 0, pts: {} } }] });
  assert.equal(score(withLive(over, late)), 120.5, "a finished game's score changed");
});

// ---- Chat is for members ----

test('Chat asks you to sign in, and reading it sends your passcode and PIN', async () => {
  const { loadThreads } = require('@/lib/supabase');
  at('during the playoffs', (data) => {
    for (const name of ['(tabs)/forum', 'thread/[id]']) assert.match(screen(data, name, { id: null, params: { id: '1' } }), /Sign in to see Chat/, name);
  });
  const post = (id, parent_id, last) => ({ id, parent_id, author: 'josh', body: 'Hi', created_at: '2026-12-20T00:00:00Z', last_activity: last });
  const calls = [];
  const fetchBefore = globalThis.fetch;
  globalThis.fetch = async (url, init) => (calls.push([url, init]), { ok: true, json: async () => [post(1, null, '2026-12-20T00:00:00Z'), post(2, null, '2026-12-21T00:00:00Z'), post(3, 1, '2026-12-20T00:00:00Z')] });
  try {
    const threads = await loadThreads('pass#123456');
    assert.deepEqual(threads.map((x) => [x.id, x.replies.length]), [[2, 0], [1, 1]]);
    assert.equal(calls.length, 1);
    assert.match(calls[0][0], /rpc\/forum_read$/);
    assert.equal(JSON.parse(calls[0][1].body).p_cred, 'pass#123456');
    // A wrong PIN must never fall back to the open way of reading.
    globalThis.fetch = async (url) => (calls.push([url]), { ok: false, status: 400, json: async () => ({ message: 'Wrong passcode or PIN.' }) });
    await assert.rejects(loadThreads('pass#000000'), /Wrong passcode/);
    assert.equal(calls.length, 2);
  } finally {
    globalThis.fetch = fetchBefore;
  }
});

const chatFor = (more) => ({ on: true, problem: '', ready: true, blocked: [], reported: [], moderators: ['josh'], waiting: 0, shown: [], show() {}, async refresh() {}, async block() {}, async report() {}, async remove() {}, ...more });

test('holding a post offers Delete on your own and Report and Block on anyone else\'s', () => {
  const { actionsFor, ReportSheet } = require('@/components/chat-post');
  const p = (author) => ({ id: 5, parent_id: null, author, body: 'Hi', created_at: '2026-12-20T00:00:00Z' });
  assert.deepEqual(actionsFor(p('josh'), 'josh', chatFor(), true), ['reply', 'copy', 'delete']);
  assert.deepEqual(actionsFor(p('keith'), 'josh', chatFor(), true), ['reply', 'copy', 'report', 'block']);
  assert.deepEqual(actionsFor(p('keith'), 'josh', chatFor({ on: false }), false), ['copy'], 'before chat-tools.sql has been run');
  at('during the playoffs', (data) => {
    const sheet = (author, name) => draw(data, React.createElement(ReportSheet, { p: p(author), name, close() {} }), { chat: chatFor() });
    assert.match(sheet('keith', 'Keith'), /Goes to Josh\. Keith isn’t told/);
    assert.doesNotMatch(sheet('josh', 'Josh'), /told/);
  });
});

test('blocked and reported posts are hidden until you tap Show, and only the right people see Reports', () => {
  const { hiddenAs } = require('@/lib/chat');
  const p = { id: 5, parent_id: 1, author: 'keith' };
  assert.equal(hiddenAs(chatFor(), p), null);
  assert.equal(hiddenAs(chatFor({ blocked: ['keith'] }), p), 'Blocked reply');
  assert.equal(hiddenAs(chatFor({ reported: [5] }), { ...p, parent_id: null }), 'You reported this post');
  assert.equal(hiddenAs(chatFor({ blocked: ['keith'], shown: [5] }), p), null);
  at('during the playoffs', (data) => {
    const chat = chatFor({ blocked: ['keith'], waiting: 2 });
    assert.match(screen(data, 'settings', { chat }), /Reports 2 waiting.*Blocked words.*Chat rules.*Keith.*Unblock.*Contact kyles3rdlegleague@gmail.com.*Delete my info/);
    assert.doesNotMatch(screen(data, 'settings', { chat, id: 'kyle' }), /Reports|Blocked words/);
    assert.match(screen(data, 'blocked-words', { chat, id: 'kyle' }), /can’t see blocked words/);
    assert.match(screen(data, 'reports', { chat, id: 'kyle' }), /can’t see reports/);
  });
});

test('signing in shows what you agree to, and the bank has no payment links', () => {
  at('during the playoffs', (data) => {
    for (const name of ['welcome', 'settings']) {
      assert.match(screen(data, name, { id: null }), /By signing in, you agree to the Chat rules and Privacy policy ?, and to league data being sent to Anthropic’s AI/, name);
    }
    assert.doesNotMatch(screen(data, 'settings'), /By signing in/);
    // Already signed in when the agreement arrived: asked once. Signed out or agreed: never.
    const ask = (more) => draw(data, React.createElement(require('@/components/agreement').AgreeOnce), more);
    assert.match(ask({ agreed: false }), /Chat rules.*Privacy policy.*Anthropic’s AI.*I agree.*Sign out/);
    assert.equal(ask({ agreed: true }), '');
    assert.equal(ask({ id: null, agreed: false }), '');
  });
  assert.doesNotMatch(readFileSync(path.join(pages, 'bank.tsx'), 'utf8'), /venmo|cash\.app|Linking/i);
});

// Runs before every update from main, so the launch can't go out with the date still blank.
test('the privacy policy has its date filled in on main', { skip: process.env.GITHUB_REF_NAME !== 'main' }, () => {
  assert.doesNotMatch(readFileSync(path.join(__dirname, '../../privacy.html'), 'utf8'), /LAUNCH DATE/, 'put the launch date in privacy.html');
});
