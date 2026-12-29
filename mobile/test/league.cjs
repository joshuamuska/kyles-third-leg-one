// The league at different points in its year. It starts from a copy of the real 2026 season taken in
// Week 15 (test/fixtures) and plays it forward, so the tests don't change when the live data does.
const { readFileSync } = require('node:fs');
const path = require('node:path');

const read = (file) => JSON.parse(readFileSync(path.join(__dirname, file), 'utf8'));
const copy = (x) => structuredClone(x);

const midseason = () => read('fixtures/2026.json');

// Plays out Weeks 15 to 17. The better seed wins every game, so the final places are known.
function finished() {
  const s = midseason();
  const teams = [...s.teams].sort((a, b) => a.seed - b.seed);
  const model = s.weeks.at(-1).matchups[0];
  const game = (week, a, b, type) => {
    const side = (t, from, score) => ({ ...copy(from), espnId: t.espnId, manager: t.manager, name: t.name, score, projLive: undefined });
    return { ...copy(model), key: `2026-${week}-${Math.min(a.espnId, b.espnId)}-${Math.max(a.espnId, b.espnId)}`, home: side(a, model.home, 120.5), away: side(b, model.away, 99.25), playoff: true, type, final: true, recap: 'Recap.', preview: null };
  };
  const week = (n, pairs) => ({ week: n, final: true, playoff: true, matchups: pairs.map(([a, b, type = 'WINNERS_BRACKET']) => game(n, teams[a - 1], teams[b - 1], type)) });
  s.weeks = [
    ...s.weeks.filter((w) => w.week <= s.regularSeasonWeeks),
    week(15, [[3, 6], [4, 5], [7, 8, 'LOSERS_CONSOLATION_LADDER'], [9, 10, 'LOSERS_CONSOLATION_LADDER']]),
    week(16, [[1, 4], [2, 3], [5, 6, 'WINNERS_CONSOLATION_LADDER'], [7, 9, 'LOSERS_CONSOLATION_LADDER'], [8, 10, 'LOSERS_CONSOLATION_LADDER']]),
    week(17, [[1, 2], [3, 4, 'WINNERS_CONSOLATION_LADDER'], [5, 6, 'WINNERS_CONSOLATION_LADDER'], [7, 8, 'LOSERS_CONSOLATION_LADDER'], [9, 10, 'LOSERS_CONSOLATION_LADDER']]),
  ];
  teams.forEach((t, i) => (t.final = i + 1));
  s.currentWeek = 17;
  s.seasonOver = true;
  s.upcoming = [];
  s.updated = '2027-01-05T15:00+00:00';
  return s;
}

// 2027 as ESPN shows it after the league is renewed: teams and settings, no draft, no games.
function renewed(draftDate = Date.UTC(2027, 7, 28, 23)) {
  const s = midseason();
  return {
    season: 2027,
    updated: '2027-07-20T15:00+00:00',
    regularSeasonWeeks: s.regularSeasonWeeks,
    playoffTeams: s.playoffTeams,
    currentWeek: 1,
    seasonOver: false,
    teams: s.teams.map((t) => ({ ...t, w: 0, l: 0, t: 0, pf: 0, pa: 0, seed: 0, final: 0 })),
    weeks: [],
    upcoming: [],
    settings: { ...s.settings, draftDate, tradeDeadline: Date.UTC(2027, 11, 1, 17) },
    draft: null,
  };
}

// 2027 right after the draft: rosters and a Week 1 schedule, nobody has played.
function drafted() {
  const s = midseason();
  const n = renewed();
  const zero = (side) => ({ ...copy(side), score: 0, starters: side.starters.map((p) => ({ ...p, pts: 0 })), bench: (side.bench ?? []).map((p) => ({ ...p, pts: 0 })) });
  const picks = s.draft.picks.map((p) => ({ ...p, pts: 0, posFinish: undefined, value: undefined }));
  return {
    ...n,
    updated: '2027-08-29T15:00+00:00',
    draft: { ...copy(s.draft), picks, values: [], busts: [], roasts: undefined },
    rosters: copy(s.rosters),
    draftRosters: copy(s.draftRosters),
    freeAgents: copy(s.freeAgents),
    transactions: [],
    upcoming: s.weeks.slice(1, s.regularSeasonWeeks).flatMap((w) => w.matchups.map((m) => ({ week: w.week, home: m.home.espnId, away: m.away.espnId, playoff: false }))),
    weeks: [{ week: 1, final: false, playoff: false, kickoff: '2027-09-10T00:20:00Z', gameTimes: ['2027-09-10T00:20:00Z'], matchups: s.weeks[0].matchups.map((m) => ({ ...m, key: m.key.replace('2026', '2027'), final: false, recap: null, preview: null, home: zero(m.home), away: zero(m.away) })) }],
  };
}

// The website's files, the way the app holds them once they're downloaded.
function files(...seasons) {
  const out = {
    'managers.json': read('../../managers.json'),
    'rules.json': read('../../rules.json'),
    'ledger/trophies.json': read('../../ledger/trophies.json'),
    'data/index.json': { seasons: seasons.map((s) => s.season) },
  };
  for (const s of seasons) out[`data/${s.season}.json`] = s;
  if (seasons.some((s) => s.season === 2026)) out['data/articles/2026.json'] = read('fixtures/articles-2026.json');
  return Object.fromEntries(Object.entries(out).map(([k, data]) => [k, { text: JSON.stringify(data), data }]));
}

module.exports = { midseason, finished, renewed, drafted, files };
