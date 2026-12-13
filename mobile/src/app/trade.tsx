import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Avatar, Card, Divider, Empty, Heading, Kicker, Loading, Note, Page, Pill, PlayerImage, T } from '@/components/ui';
import { f1, managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { analyzeLeague, AVAIL_LABEL, type TeamAnalysis } from '@/lib/needs';
import { evaluateTrade, type Side } from '@/lib/trade';
import { Space, useColors } from '@/lib/theme';

const signed = (n: number) => `${n >= 0 ? '+' : '−'}${f1(Math.abs(n))}`;
const ids = (s?: string) => (s ? s.split(',').map(Number).filter(Boolean) : []);

function TeamPicker({
  label,
  teams,
  value,
  exclude,
  onChange,
}: {
  label: string;
  teams: TeamAnalysis[];
  value: number;
  exclude?: number;
  onChange: (id: number) => void;
}) {
  const { managers } = useLeague();
  return (
    <View style={{ gap: 8 }}>
      <T kind="kicker" muted>
        {label}
      </T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -Space.xl }} contentContainerStyle={{ paddingHorizontal: Space.xl, gap: 10 }}>
        {teams
          .filter((t) => t.team.espnId !== exclude)
          .map((t) => {
            const on = t.team.espnId === value;
            return (
              <Pressable key={t.team.espnId} onPress={() => onChange(t.team.espnId)} style={{ alignItems: 'center', gap: 4, opacity: on ? 1 : 0.5 }}>
                <Avatar id={t.team.manager} size={40} />
                <T kind="small" style={{ fontWeight: on ? '700' : '500' }}>
                  {managerName(managers, t.team.manager, t.team.owner)}
                </T>
              </Pressable>
            );
          })}
      </ScrollView>
    </View>
  );
}

// A roster to pick from: tap players to put them in the trade.
function RosterPick({ t, picked, onToggle }: { t: TeamAnalysis; picked: number[]; onToggle: (id: number) => void }) {
  const c = useColors();
  const starters = new Set(t.spots.map((s) => s.player?.id));
  const players = [...t.players].sort((a, b) => b.q - a.q);
  return (
    <Card style={{ gap: 0, paddingVertical: Space.xs }}>
      {players.map((p, i) => {
        const on = picked.includes(p.id);
        return (
          <Pressable
            key={p.id}
            onPress={() => onToggle(p.id)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: Space.md,
              paddingVertical: 8,
              borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
              borderTopColor: c.line,
              backgroundColor: on ? c.accentSoft : 'transparent',
              marginHorizontal: -Space.lg,
              paddingHorizontal: Space.lg,
            }}>
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                borderWidth: 2,
                borderColor: on ? c.accent : c.line,
                backgroundColor: on ? c.accent : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              {on ? (
                <T color="#fff" style={{ fontSize: 13, fontWeight: '800', lineHeight: 15 }}>
                  ✓
                </T>
              ) : null}
            </View>
            <PlayerImage p={p} size={30} />
            <View style={{ flex: 1 }}>
              <T style={{ fontWeight: '600' }} numberOfLines={1}>
                {p.name}
              </T>
              <T kind="small" muted numberOfLines={1}>
                {p.pos} · {p.nfl}
                {starters.has(p.id) ? ' · starter' : ''}
                {p.avail !== 'ok' ? ` · ${AVAIL_LABEL[p.avail]}` : ''}
                {p.byeThisWeek ? ' · bye' : ''}
              </T>
            </View>
            <T kind="num" style={{ fontSize: 15 }}>
              {f1(p.q)}
            </T>
          </Pressable>
        );
      })}
    </Card>
  );
}

function SideCard({ s }: { s: Side }) {
  const { managers } = useLeague();
  const c = useColors();
  const tone = s.perGame > 0.5 ? c.up : s.perGame < -0.5 ? c.down : c.muted;
  return (
    <Card style={{ gap: Space.md, padding: Space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
        <Avatar id={s.team.team.manager} size={44} />
        <View style={{ flex: 1 }}>
          <T kind="display" style={{ fontSize: 24, lineHeight: 26 }}>
            {managerName(managers, s.team.team.manager, s.team.team.owner)}
          </T>
          <T kind="small" muted>
            Gets {s.gets.map((p) => p.name).join(', ') || 'nothing'}
          </T>
        </View>
        <View style={{ alignItems: 'center' }}>
          <T kind="display" color={tone} style={{ fontSize: 40, lineHeight: 40, fontWeight: '900' }}>
            {s.grade}
          </T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <View>
          <T kind="num" color={tone}>
            {signed(s.perGame)}
          </T>
          <T muted style={{ fontSize: 11.5 }}>
            Per game
          </T>
        </View>
        <View>
          <T kind="num" color={tone}>
            {signed(s.restOfSeason)}
          </T>
          <T muted style={{ fontSize: 11.5 }}>
            Rest of season
          </T>
        </View>
        <View>
          <T kind="num" color={s.thisWeek > 0.5 ? c.up : s.thisWeek < -0.5 ? c.down : c.muted}>
            {signed(s.thisWeek)}
          </T>
          <T muted style={{ fontSize: 11.5 }}>
            This week
          </T>
        </View>
      </View>
      <Divider />
      <View style={{ gap: 6 }}>
        {s.reasons.map((r, i) => (
          <T key={i} style={{ fontSize: 15, lineHeight: 21 }}>
            • {r}
          </T>
        ))}
      </View>
    </Card>
  );
}

export default function TradeCalculator() {
  const { season, managers } = useLeague();
  const me = useMe();
  const c = useColors();
  const params = useLocalSearchParams<{ a?: string; b?: string; give?: string; get?: string }>();
  const league = useMemo(() => analyzeLeague(season), [season]);
  const byMgr = (m?: string | null) => league.teams.find((t) => t.team.manager === m)?.team.espnId;
  const first = league.teams[0]?.team.espnId ?? 0;
  const [teamA, setTeamA] = useState<number | null>(null);
  const [teamB, setTeamB] = useState<number | null>(null);
  const [aGives, setAGives] = useState<number[] | null>(null);
  const [bGives, setBGives] = useState<number[] | null>(null);

  const A = teamA ?? byMgr(params.a) ?? byMgr(me.id) ?? first;
  const other = league.teams.find((t) => t.team.espnId !== A)?.team.espnId ?? first;
  const wantB = teamB ?? byMgr(params.b) ?? other;
  const B = wantB === A ? other : wantB;
  const give = aGives ?? ids(params.give);
  const get = bGives ?? ids(params.get);
  const nameOf = (t: TeamAnalysis) => managerName(managers, t.team.manager, t.team.owner);
  const giveKey = give.join(',');
  const getKey = get.join(',');
  const result = useMemo(
    () =>
      season && league.ready
        ? evaluateTrade(season, league, (t) => managerName(managers, t.team.manager, t.team.owner), A, ids(giveKey), B, ids(getKey))
        : null,
    [season, league, managers, A, B, giveKey, getKey],
  );
  const [now] = useState(() => Date.now());

  if (!season) {
    return (
      <Page>
        <Loading />
      </Page>
    );
  }
  if (!league.ready) {
    return (
      <Page>
        <Empty title="Not enough data yet" body="Rosters load with the ESPN update." />
      </Page>
    );
  }

  const tA = league.teams.find((t) => t.team.espnId === A)!;
  const tB = league.teams.find((t) => t.team.espnId === B)!;
  const toggle = (list: number[], set: (v: number[]) => void, id: number) =>
    set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const dl = season.settings?.tradeDeadline ? new Date(season.settings.tradeDeadline) : null;

  return (
    <Page footnote={false}>
      <Stack.Screen options={{ title: 'Trade calculator' }} />
      <Heading
        big
        kicker="Trade calculator"
        title="Who wins the deal?"
        lede="Pick two teams and tap players on each side. It checks both full lineups before and after, the rest of the season, the waiver wire, roster limits and injuries."
      />
      {dl && now > dl.getTime() && !season.seasonOver ? (
        <Note tone="warn">
          The {season.season} trade deadline passed on {dl.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}. You can
          still run the numbers, but no trade can go through until next season.
        </Note>
      ) : null}

      <TeamPicker
        label="Your side"
        teams={league.teams}
        value={A}
        onChange={(id) => {
          setTeamA(id);
          setAGives([]);
          if (id === B) {
            setTeamB(league.teams.find((t) => t.team.espnId !== id)!.team.espnId);
            setBGives([]);
          }
        }}
      />
      <TeamPicker
        label="Trading with"
        teams={league.teams}
        value={B}
        exclude={A}
        onChange={(id) => {
          setTeamB(id);
          setBGives([]);
        }}
      />

      {result ? (
        <View style={{ gap: Space.md }}>
          <Heading title="Verdict" />
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md }}>
            <Pill
              label={result.fairness.label.toUpperCase()}
              color={result.fairness.lopsided ? c.accent : c.turf}
            />
            <T kind="small" style={{ flex: 1 }}>
              {result.fairness.detail}
            </T>
          </Card>
          <SideCard s={result.a} />
          <SideCard s={result.b} />
          {result.notes.map((n, i) => (
            <T key={i} kind="small" muted>
              {n}
            </T>
          ))}
        </View>
      ) : (
        <Card>
          <T muted>Tap players below to build a trade. The verdict shows up here.</T>
        </Card>
      )}

      <View style={{ gap: Space.md }}>
        <Kicker label={`${nameOf(tA)} sends`} />
        <RosterPick t={tA} picked={give} onToggle={(id) => toggle(give, setAGives, id)} />
      </View>
      <View style={{ gap: Space.md }}>
        <Kicker label={`${nameOf(tB)} sends`} />
        <RosterPick t={tB} picked={get} onToggle={(id) => toggle(get, setBGives, id)} />
      </View>

      <Note>
        Numbers are expected points per game (the same ones Team needs uses). Grades come from how much each team’s best
        full-strength lineup changes. Fairness compares what each side gives up above the best free agent at that position on this
        league’s waiver wire. Uneven trades drop the least useful player from the team over the 16-man limit, or use the open spot on
        the best free agent.
      </Note>
    </Page>
  );
}

