// Trade calculator. Judges a trade the way the better redraft analyzers do, using this league's
// own rosters, waiver wire and rules instead of generic rankings:
//  - Lineup impact, not points in a vacuum: each team's best full-strength lineup before and after,
//    in expected points per game (the same numbers as Team needs), plus this week's lineup.
//  - Rest of season: the per-game change times the weeks left, playoffs included.
//  - Value over replacement: what each player is worth above the best free agent at his position
//    on this league's actual waiver wire, the "fair value" view a value chart gives.
//  - Roster spots: an uneven trade forces the team getting more players to drop its least useful
//    one(s), and lets the other team pick up the best free agent with the open spot.
//  - Injuries: out and doubtful players count at full strength but not this week; IR and
//    suspended players don't count until they're back.
//  - League rules: the trade deadline, the review period, and how lopsided the deal looks to a
//    league that votes on trades.
import {
  analyzeLeague,
  AVAIL_LABEL,
  bestLineup,
  fullStrength,
  fullTotal,
  healthy,
  longTermOut,
  nowTotal,
  type LeagueNeeds,
  type Rated,
  type TeamAnalysis,
} from '@/lib/needs';
import type { Season } from '@/lib/types';

const ACTIVE_ROSTER = 16; // 10 starters + 6 bench; IR spots are separate (from the league settings)

export type Side = {
  team: TeamAnalysis;
  gets: Rated[];
  gives: Rated[];
  drops: Rated[]; // forced by the roster limit
  pickup: Rated | null; // best free agent for an opened roster spot
  perGame: number; // change in full-strength expected points per game
  thisWeek: number; // change in this week's lineup
  restOfSeason: number; // perGame × weeks left
  vorIn: number; // value over replacement received, per game
  vorOut: number; // value over replacement sent, per game
  groupsBefore: Record<string, number>; // position group ranks
  groupsAfter: Record<string, number>;
  grade: string;
  reasons: string[];
};

export type TradeResult = {
  a: Side;
  b: Side;
  weeksLeft: number;
  deadlinePassed: boolean;
  deadline: Date | null;
  fairness: { label: string; detail: string; lopsided: boolean };
  notes: string[];
};

// Weeks still to play this season, playoffs included.
export function weeksLeft(season: Season): number {
  const rounds = Math.ceil(Math.log2(Math.max(2, season.playoffTeams || 6)));
  const last = season.regularSeasonWeeks + rounds * (season.settings?.playoffRoundWeeks || 1);
  const cur = season.weeks.find((w) => w.week === season.currentWeek);
  const from = cur?.final ? season.currentWeek + 1 : season.currentWeek;
  return season.seasonOver ? 0 : Math.max(0, last - from + 1);
}

// Replacement level: the best healthy free agent at each position.
function replacement(league: LeagueNeeds): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of league.freeAgents) if (healthy(p)) out[p.pos] = Math.max(out[p.pos] ?? 0, p.q);
  return out;
}

const active = (ps: Rated[]) => ps.filter((p) => p.slot !== 'IR');

// After a trade: drop extras past the roster limit (least useful first), or use an opened spot on
// the free agent who helps most. Returns the new roster plus what was dropped or picked up.
function settleRoster(players: Rated[], league: LeagueNeeds, startSize: number) {
  let roster = [...players];
  const drops: Rated[] = [];
  let pickup: Rated | null = null;
  const limit = Math.max(ACTIVE_ROSTER, startSize);
  while (active(roster).length > limit) {
    // Drop whoever costs the full-strength lineup the least (IR players aren't using a spot).
    const candidates = active(roster);
    let worst = candidates[0];
    let worstLoss = Infinity;
    for (const p of candidates) {
      const loss = fullTotal(roster, league.plan) - fullTotal(roster.filter((x) => x.id !== p.id), league.plan);
      if (loss < worstLoss || (loss === worstLoss && p.q < worst.q)) {
        worst = p;
        worstLoss = loss;
      }
    }
    drops.push(worst);
    roster = roster.filter((x) => x.id !== worst.id);
  }
  if (active(roster).length < startSize) {
    let best: Rated | null = null;
    let bestGain = 0.2;
    for (const f of league.freeAgents) {
      if (!healthy(f)) continue;
      const gain = fullTotal([...roster, f], league.plan) - fullTotal(roster, league.plan);
      if (gain > bestGain) {
        best = f;
        bestGain = gain;
      }
    }
    if (best) {
      pickup = best;
      roster = [...roster, best];
    }
  }
  return { roster, drops, pickup };
}

function ranks(league: LeagueNeeds, team: TeamAnalysis, roster: Rated[]): Record<string, number> {
  // Re-rank this team's position groups against everyone else's unchanged lineups.
  const mine = bestLineup(roster, league.plan, fullStrength).spots;
  const avg = new Map(team.spots.map((s) => [s.slot, s.leagueAvg]));
  const gapOf = (spots: { slot: string; group: string; player: Rated | null }[], g: string) =>
    spots.filter((s) => s.group === g).reduce((a, s) => a + (s.player?.q ?? 0) - (avg.get(s.slot) ?? 0), 0);
  const out: Record<string, number> = {};
  for (const g of new Set(mine.map((s) => s.group))) {
    const my = gapOf(mine, g);
    out[g] = 1 + league.teams.filter((o) => o.team.espnId !== team.team.espnId && gapOf(o.spots, g) > my + 1e-9).length;
  }
  return out;
}

function grade(perGame: number): string {
  if (perGame >= 4) return 'A';
  if (perGame >= 2) return 'B+';
  if (perGame >= 0.75) return 'B';
  if (perGame > -0.75) return 'C';
  if (perGame > -2) return 'D';
  return 'F';
}

const f1 = (n: number) => Math.abs(n).toFixed(1);
const names = (ps: Rated[]) => ps.map((p) => p.name).join(' and ');
const ord = (n: number) => n + (['th', 'st', 'nd', 'rd'][((n % 100) - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

function side(
  league: LeagueNeeds,
  team: TeamAnalysis,
  gets: Rated[],
  gives: Rated[],
  repl: Record<string, number>,
  weeks: number,
): Side {
  const giveIds = new Set(gives.map((p) => p.id));
  const raw = [...team.players.filter((p) => !giveIds.has(p.id)), ...gets];
  const { roster, drops, pickup } = settleRoster(raw, league, active(team.players).length);
  const perGame = fullTotal(roster, league.plan) - team.total;
  const thisWeek = nowTotal(roster, league.plan) - team.nowTotal;
  const vor = (ps: Rated[]) => ps.reduce((a, p) => a + (longTermOut(p) ? 0 : Math.max(0, p.q - (repl[p.pos] ?? 0))), 0);
  const groupsBefore = Object.fromEntries(team.groups.map((g) => [g.group, g.rank]));
  const groupsAfter = ranks(league, team, roster);

  // Plain-language reasons, most important first.
  const reasons: string[] = [];
  const before = bestLineup(team.players, league.plan, fullStrength).spots;
  const after = bestLineup(roster, league.plan, fullStrength).spots;
  const gotStarting = gets.filter((p) => after.some((s) => s.player?.id === p.id));
  const lostStarters = gives.filter((p) => before.some((s) => s.player?.id === p.id));
  if (Math.abs(perGame) < 0.5) reasons.push(`Barely moves your lineup (${perGame >= 0 ? '+' : '−'}${f1(perGame)} a game).`);
  else
    reasons.push(
      `Your best lineup ${perGame > 0 ? 'gains' : 'loses'} ${f1(perGame)} expected points a game${
        weeks ? `, about ${f1(perGame * weeks)} over the ${weeks} week${weeks === 1 ? '' : 's'} left` : ''
      }.`,
    );
  if (gotStarting.length)
    reasons.push(
      `${names(gotStarting)} would start for you${gotStarting.length === 1 ? ` at ${after.find((s) => s.player?.id === gotStarting[0].id)?.slot}` : ''}.`,
    );
  const benchGets = gets.filter((p) => !gotStarting.includes(p) && !drops.includes(p));
  if (benchGets.length) reasons.push(`${names(benchGets)} wouldn't crack your lineup, so ${benchGets.length === 1 ? 'he’s' : 'they’re'} depth only.`);
  if (lostStarters.length && perGame > 0) reasons.push(`You can absorb losing ${names(lostStarters)}: the lineup still comes out ahead.`);
  else if (lostStarters.length) reasons.push(`Losing ${names(lostStarters)} from your lineup hurts more than what comes back.`);
  for (const g of Object.keys(groupsAfter)) {
    const b = groupsBefore[g];
    const a = groupsAfter[g];
    if (b && a && Math.abs(a - b) >= 2) reasons.push(`${g} goes from ${ord(b)} in the league to ${ord(a)}.`);
  }
  if (drops.length) reasons.push(`Roster limit: you’d have to drop ${names(drops)}.`);
  if (pickup) reasons.push(`The open roster spot could go to ${pickup.name} (${pickup.pos}) off waivers.`);
  else if (gives.length > gets.length) reasons.push('It frees a roster spot, though nobody on waivers right now would improve your lineup.');
  const hurt = gets.filter((p) => p.avail !== 'ok');
  for (const p of hurt)
    reasons.push(
      longTermOut(p)
        ? `${p.name} is ${AVAIL_LABEL[p.avail].toLowerCase() === 'ir' ? 'on IR' : AVAIL_LABEL[p.avail].toLowerCase()}, so he adds nothing until he’s back.`
        : `${p.name} is ${AVAIL_LABEL[p.avail].toLowerCase()} right now; the rest-of-season math assumes he returns.`,
    );
  if (Math.abs(thisWeek - perGame) >= 2)
    reasons.push(
      thisWeek < perGame
        ? `This week is worse (${thisWeek >= 0 ? '+' : '−'}${f1(thisWeek)}) because of injuries or byes.`
        : `It helps more this week (${thisWeek >= 0 ? '+' : '−'}${f1(thisWeek)}) than over the rest of the season.`,
    );

  return {
    team,
    gets,
    gives,
    drops,
    pickup,
    perGame,
    thisWeek,
    restOfSeason: perGame * weeks,
    vorIn: vor(gets),
    vorOut: vor(gives),
    groupsBefore,
    groupsAfter,
    grade: grade(perGame),
    reasons,
  };
}

export function evaluateTrade(
  season: Season,
  league: LeagueNeeds,
  nameOf: (t: TeamAnalysis) => string,
  teamA: number,
  aGives: number[],
  teamB: number,
  bGives: number[],
): TradeResult | null {
  const A = league.teams.find((t) => t.team.espnId === teamA);
  const B = league.teams.find((t) => t.team.espnId === teamB);
  if (!A || !B || (!aGives.length && !bGives.length)) return null;
  const pick = (t: TeamAnalysis, ids: number[]) => t.players.filter((p) => ids.includes(p.id));
  const fromA = pick(A, aGives);
  const fromB = pick(B, bGives);
  const repl = replacement(league);
  const weeks = weeksLeft(season);
  const a = side(league, A, fromB, fromA, repl, weeks);
  const b = side(league, B, fromA, fromB, repl, weeks);

  // How it looks to the rest of the league (trades here are approved by league vote).
  const valueA = a.vorIn - a.vorOut;
  const total = a.vorIn + a.vorOut || 1;
  const skew = Math.abs(valueA) / total;
  const winner = valueA > 0 ? a : b;
  const lopsided = skew > 0.35 && Math.abs(valueA) > 3;
  const fairness = lopsided
    ? {
        label: 'Lopsided',
        detail: `${nameOf(winner.team)} gets far more value over a waiver pickup (${f1(Math.max(a.vorIn, a.vorOut))} vs ${f1(
          Math.min(a.vorIn, a.vorOut),
        )} a game). In a league that votes on trades, this could draw veto votes.`,
        lopsided,
      }
    : skew > 0.15
      ? {
          label: 'Uneven but defensible',
          detail: `${nameOf(winner.team)} gets a bit more value over a waiver pickup (${f1(Math.max(a.vorIn, a.vorOut))} vs ${f1(
            Math.min(a.vorIn, a.vorOut),
          )} a game), close enough that roster fit can justify it.`,
          lopsided,
        }
      : { label: 'Fair', detail: `Value over a waiver pickup is close: ${f1(a.vorIn)} vs ${f1(a.vorOut)} a game each way.`, lopsided };

  const dl = season.settings?.tradeDeadline;
  const deadline = dl ? new Date(dl) : null;
  const deadlinePassed = !!deadline && Date.now() > deadline.getTime();
  const notes: string[] = [];
  if (season.seasonOver) notes.push('The season is over, so this only shows how the rosters stack up.');
  else if (deadlinePassed)
    notes.push(
      `The trade deadline passed on ${deadline!.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}, so this can't happen this season.`,
    );
  if (season.settings?.tradeReviewHours)
    notes.push(
      `Trades sit in review for ${season.settings.tradeReviewHours} hours${
        season.settings.vetoVotes ? ` and ${season.settings.vetoVotes} veto votes cancel one` : ''
      }.`,
    );
  if (a.perGame > 0.5 && b.perGame > 0.5) notes.push('Both lineups get better: the kind of deal that gets accepted.');
  else if (a.perGame > 0.5 && b.perGame < -0.5) notes.push('Good for one side only; expect a no unless the other manager sees it differently.');

  return { a, b, weeksLeft: weeks, deadlinePassed, deadline, fairness, notes };
}



// Suggested trades for one team: deals where both lineups get better, found by trying every
// 1-for-1, 2-for-1 and 1-for-2 swap with every other team, then checking the best ones with the
// full calculator (roster limits, waiver pickups, fairness). Kickers, defenses and anyone hurt are
// left out: those get streamed or wait, they aren't traded for.
export type Suggestion = { result: TradeResult; partner: TeamAnalysis; score: number };

export function suggestTrades(
  season: Season,
  league: LeagueNeeds,
  nameOf: (t: TeamAnalysis) => string,
  teamA: number,
  max = 5,
  partner?: number, // only deals with this team
): Suggestion[] {
  const me = league.teams.find((t) => t.team.espnId === teamA);
  if (!me) return [];
  const tradable = (p: Rated) => healthy(p) && p.pos !== 'K' && p.pos !== 'D/ST';
  const pairs = <T,>(xs: T[]) => xs.flatMap((x, i) => xs.slice(i + 1).map((y) => [x, y]));
  const without = (ps: Rated[], out: Rated[]) => ps.filter((p) => !out.some((o) => o.id === p.id));
  const mine = me.players.filter(tradable);

  type Cand = { partner: TeamAnalysis; give: Rated[]; get: Rated[]; quick: number };
  const cands: Cand[] = [];
  for (const other of league.teams) {
    if (other.team.espnId === teamA || (partner && other.team.espnId !== partner)) continue;
    const theirs = other.players.filter(tradable);
    // Only bother with their players who'd actually improve my lineup on their own.
    const wanted = theirs.filter((p) => fullTotal([...me.players, p], league.plan) - me.total > 0.5);
    if (!wanted.length) continue;
    const tryDeal = (give: Rated[], get: Rated[]) => {
      const myGain = fullTotal([...without(me.players, give), ...get], league.plan) - me.total;
      if (myGain <= 1) return;
      const theirGain = fullTotal([...without(other.players, get), ...give], league.plan) - other.total;
      if (theirGain <= 0.3) return;
      cands.push({ partner: other, give, get, quick: Math.min(myGain, theirGain) });
    };
    for (const p of wanted) {
      for (const g of mine) tryDeal([g], [p]);
      for (const gg of pairs(mine)) tryDeal(gg, [p]);
    }
    for (const [p, q] of pairs(theirs)) {
      if (!wanted.includes(p) && !wanted.includes(q)) continue;
      for (const g of mine) tryDeal([g], [p, q]);
    }
  }

  cands.sort((x, y) => y.quick - x.quick);
  const out: Suggestion[] = [];
  const perTeam = new Map<number, number>();
  const usedGet = new Set<number>();
  const usedGive = new Map<number, number>();
  for (const c of cands.slice(0, 80)) {
    if (out.length >= max) break;
    const pid = c.partner.team.espnId;
    if (!partner && (perTeam.get(pid) ?? 0) >= 2) continue;
    if (c.get.some((p) => usedGet.has(p.id))) continue;
    if (c.give.some((p) => (usedGive.get(p.id) ?? 0) >= 2)) continue;
    const r = evaluateTrade(season, league, nameOf, teamA, c.give.map((p) => p.id), pid, c.get.map((p) => p.id));
    if (!r || r.a.perGame <= 1 || r.b.perGame <= 0.3 || r.fairness.lopsided) continue;
    out.push({ result: r, partner: c.partner, score: Math.min(r.a.perGame, r.b.perGame) });
    perTeam.set(pid, (perTeam.get(pid) ?? 0) + 1);
    c.get.forEach((p) => usedGet.add(p.id));
    c.give.forEach((p) => usedGive.set(p.id, (usedGive.get(p.id) ?? 0) + 1));
  }
  return out;
}
export { analyzeLeague };
