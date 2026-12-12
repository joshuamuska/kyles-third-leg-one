// Shapes of the JSON files the website publishes. Only the fields the app uses are listed.

export type Manager = {
  color: string;
  name: string;
  full: string;
  nickname?: string;
  role?: string;
  photo?: string;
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
};

export type Side = {
  espnId: number;
  manager: string | null;
  name: string;
  score: number;
  starters: Player[];
  bench?: Player[];
};

export type Matchup = {
  key: string;
  home: Side;
  away: Side | null;
  playoff: boolean;
  type: string;
  final: boolean;
  recap: string | null;
};

export type AwardKey = 'high' | 'low' | 'blowout' | 'close' | 'lucky' | 'unlucky' | 'over' | 'under' | 'best' | 'worst';

export type Week = {
  week: number;
  final: boolean;
  playoff: boolean;
  matchups: Matchup[];
  awards?: Partial<Record<AwardKey, number[]>>;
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
};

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
};
