// Shapes of the JSON files the website publishes. Only the fields the app uses are listed.

export type Manager = {
  color: string;
  name: string;
  full: string;
  nickname?: string;
  role?: string;
  photo?: string;
  logo?: string; // his ESPN Fantasy picture (from the season file)
  pick?: string; // the color he picked in the app (from Supabase)
  status: 'active' | 'former';
  left?: string;
  bio?: string;
};
export type Managers = Record<string, Manager>;

export type Team = {
  espnId: number;
  manager: string | null;
  owner: string;
  name: string;
  w: number;
  l: number;
  t: number;
  pf: number;
  pa: number;
  seed: number;
  final: number;
  logo?: string; // the ESPN picture, when it isn't ESPN's stock one
};

export type Player = {
  id: number | null;
  name: string;
  pos: string;
  nfl: string;
  slot: string;
  pts: number;
  proj: number;
  status?: string;
  tag?: string; // his injury tag that week (kept from December 2026 on)
};

export type Side = {
  espnId: number;
  manager: string | null;
  name: string;
  score: number;
  starters: Player[];
  bench?: Player[];
  projLive?: number; // ESPN-style live projection (points so far + what's left), for games not final
};

export type Matchup = {
  key: string;
  home: Side;
  away: Side | null;
  playoff: boolean;
  type: string;
  final: boolean;
  recap: string | null;
  /** Written before the week's first kickoff; the recap takes its place once the game is final. */
  preview?: string | null;
};

export type AwardKey = 'high' | 'low' | 'blowout' | 'close' | 'lucky' | 'unlucky' | 'over' | 'under' | 'best' | 'worst';

export type Week = {
  week: number;
  final: boolean;
  playoff: boolean;
  matchups: Matchup[];
  kickoff?: string; // UTC ISO time of the week's first NFL game among league lineups (pick'em locks then)
  gameTimes?: string[]; // every NFL kickoff that week (UTC), until the week is final
  awards?: Partial<Record<AwardKey, number[]>>;
};

export type DraftPick = {
  overall: number;
  round: number;
  pick: number;
  espnId: number;
  manager: string | null;
  player: string;
  playerId: number;
  pos: string;
  nfl: string;
  pts: number;
  kept: boolean;
  keeper?: boolean; // kept from last season in this round's slot, not drafted
  posDraft?: number; // drafted as the Nth player at his position
  posFinish?: number; // ranks Nth at his position in points
  value?: number;
};

export type Draft = {
  rounds: number;
  picks: DraftPick[];
  teams: { espnId: number; manager: string | null; rank: number; total: number; grade: string; best: number; worst: number; keepers?: number[] }[];
  values: number[]; // overall pick numbers
  busts: number[];
  roasts?: Record<string, string>; // per-team write-up (by ESPN team id)
};

export type Season = {
  season: number;
  updated: string;
  regularSeasonWeeks: number;
  playoffTeams: number;
  currentWeek: number;
  seasonOver: boolean;
  teams: Team[];
  weeks: Week[];
  // Games ESPN has scheduled after the current week (ESPN team ids). Playoff games appear once seeded.
  upcoming?: { week: number; home: number; away: number; playoff: boolean }[];
  transactions?: Transaction[];
  rosters?: Roster[];
  freeAgents?: FreeAgent[];
  draftRosters?: { espnId: number; players: DraftedPlayer[] }[]; // right after the draft
  finalRosters?: { espnId: number; players: FinalPlayer[] }[]; // how the season ended
  draft?: Draft | null;
  // ESPN's own playoff simulation by ESPN team id: chance to make it, and clinched / eliminated.
  espnOdds?: Record<string, { playoffPct: number; clinch: string; projRank?: number }>;
  liveUpdated?: string; // set in the app when near-live scores (Supabase) are newer than this file
  settings?: {
    slots?: { slot: string; count: number }[];
    scoring?: { id: number; points: number }[]; // ESPN stat ids
    tradeDeadline?: number | null; // ms since epoch
    tradeReviewHours?: number;
    vetoVotes?: number;
    playoffRoundWeeks?: number;
    playoffSeeding?: string;
    draftDate?: number | null; // ms since epoch, from ESPN
  };
};

// Current rosters. avg / projAvg / gp / projWeek arrived with the team-needs tool, so older data lacks them.
export type RosterPlayer = {
  id: number;
  name: string;
  pos: string;
  slot: string;
  nfl: string;
  injury: string | null;
  pts: number;
  avg?: number; // season points per game
  projAvg?: number; // ESPN's rest-of-season projected points per game
  gp?: number; // games played
  projWeek?: number | null; // this week's projection (0 for a healthy player usually means a bye)
};
export type FinalPlayer = RosterPlayer & { how?: 'draft' | 'waiver' | 'fa' | 'trade' | null; round?: number; pick?: number };
export type DraftedPlayer = { id: number; name: string; pos: string; nfl: string; slot?: string; round?: number; pick?: number };
export type Roster = { espnId: number; players: RosterPlayer[] };
export type FreeAgent = Omit<RosterPlayer, 'slot'> & { owned?: number | null; bye?: boolean };

export type Move = {
  player: number;
  action: 'add' | 'drop' | 'trade' | string;
  team?: number; // adds and drops
  name: string;
  pos: string;
  nfl: string;
  since?: number; // for drops: points the player has scored since
  from?: number; // trades
  to?: number; // trades
};
export type Transaction = { id: string; date: number; types: string[]; moves: Move[] };

export type Ranking = {
  espnId: number;
  manager: string | null;
  name: string;
  w: number;
  l: number;
  t: number;
  pf: number;
  ppg: number;
  last3: number;
  allPlay: [number, number, number];
  rank: number;
  prev: number | null;
  score?: number;
};

export type Article = {
  week: number;
  rankings: Ranking[];
  headline?: string;
  subtitle?: string;
  paragraphs?: string[];
  roasts?: Record<string, string>; // one-line power-rankings blurb per ESPN team id
  written?: string;
};
export type Articles = { season: number; weeks: Article[] };

export type HistoryRow = { year: number; id: string; team: string; w: number; l: number; place: number; po: boolean };

export type RuleItem = { title: string; text: string | string[] };
export type Rules = {
  updated?: string;
  buyIn?: { amount: string; due?: string };
  bank?: { payTo?: string; venmo?: string; cashApp?: string }; // the app's League bank page
  payouts?: { place: string; amount: string }[];
  lastPlace?: { title: string; text: string };
  rules?: RuleItem[];
};

export type ForumPost = {
  id: number;
  parent_id: number | null;
  author: string;
  body: string;
  created_at: string;
  last_activity: string;
};

// One trophy from ledger/trophies.json. historicPlace is used instead of place for the 2021-2025 seasons.
export type TrophyDef = {
  id: string;
  name: string;
  place: number | 'last' | 'consolation';
  historicPlace?: number;
  art: string;
  line?: string;
};
