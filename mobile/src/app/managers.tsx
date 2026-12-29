import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Trophy } from '@/components/trophy';
import { Heading, Page, T } from '@/components/ui';
import { initials, managerColor, managerPhoto, rec } from '@/lib/format';
import { useAllHistory } from '@/lib/history';
import { useLeague } from '@/lib/league';
import { allTimeRows } from '@/lib/stats';
import { fontFor, Radius, textOn, Space, useColors } from '@/lib/theme';

// A tile in the manager's color with big initials, then name, team and records.
function ManagerCard({ id }: { id: string }) {
  const { managers, season } = useLeague();
  const history = useAllHistory();
  const c = useColors();
  const bg = managerColor(managers, id, c);
  const m = managers[id];
  const photo = managerPhoto(m);
  const stats = allTimeRows(managers, history, season).find((s) => s.id === id);
  const live = season && !season.seasonOver ? season.teams.find((t) => t.manager === id) : undefined;
  const latest = history.filter((r) => r.id === id).sort((a, b) => b.year - a.year)[0];
  const team = live?.name.trim() ?? (m.status === 'former' ? m.left || 'Former manager' : latest?.team);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/manager/[id]', params: { id } })}
      style={({ pressed }) => ({
        width: '48%',
        flexGrow: 1,
        borderRadius: Radius.lg,
        borderWidth: 1,
        borderColor: c.line,
        backgroundColor: c.surface,
        overflow: 'hidden',
        opacity: pressed ? 0.8 : 1,
      })}>
      <View
        style={{
          aspectRatio: 1.35,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Text style={{ fontFamily: fontFor('display', 700), fontSize: 50, color: textOn(bg) }}>{initials(m.full || m.name)}</Text>
        {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      </View>
      <View style={{ padding: Space.md, gap: 2 }}>
        <T kind="name">
          {m.name}
        </T>
        {m.role ? (
          <T kind="kicker">
            {m.role}
          </T>
        ) : null}
        {team ? (
          <T kind="small" muted numberOfLines={2}>
            {team}
          </T>
        ) : null}
        {stats ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 }}>
            <T kind="small" style={{ fontWeight: '700' }}>
              {stats.w}-{stats.l} career
            </T>
            {Array.from({ length: stats.titles }, (_, i) => (
              <Trophy key={i} size={15} color={c.goldLine} />
            ))}
          </View>
        ) : null}
        {live ? (
          <T kind="small" muted>
            {season!.season}: {rec(live)}
            {live.seed ? `, seed ${live.seed}` : ''}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}

export default function Managers() {
  const { managers } = useLeague();
  const ids = Object.keys(managers);
  const active = ids.filter((id) => managers[id].status !== 'former');
  const former = ids.filter((id) => managers[id].status === 'former');
  return (
    <Page footnote>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.md }}>
        {active.map((id) => (
          <ManagerCard key={id} id={id} />
        ))}
      </View>
      {former.length ? (
        <>
          <Heading title="Former managers" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.md }}>
            {former.map((id) => (
              <ManagerCard key={id} id={id} />
            ))}
          </View>
        </>
      ) : null}
    </Page>
  );
}
