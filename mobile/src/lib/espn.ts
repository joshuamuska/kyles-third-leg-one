import { Linking } from 'react-native';

// Links into ESPN Fantasy for the things only ESPN can do (lineups, adds and drops, trades).
// fantasy.espn.com links open the ESPN Fantasy app when it's installed, Safari otherwise.
export const LEAGUE_ID = 1870538635; // league.json's leagueId
const BASE = 'https://fantasy.espn.com/football';

export const espnLinks = {
  // Your team page: set the lineup, drop players.
  team: (teamId: number, season: number) => `${BASE}/team?leagueId=${LEAGUE_ID}&teamId=${teamId}&seasonId=${season}`,
  // Free agents and waivers, to add a player.
  addPlayers: () => `${BASE}/players/add?leagueId=${LEAGUE_ID}`,
  // Another team's page, where ESPN has "Propose trade".
  otherTeam: (teamId: number, season: number) => `${BASE}/team?leagueId=${LEAGUE_ID}&teamId=${teamId}&seasonId=${season}`,
};

export const openEspn = (url: string) => Linking.openURL(url).catch(() => {});
