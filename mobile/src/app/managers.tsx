import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SiteHeader } from '@/components/site-header';
import { Heading, Page, T, YardLines } from '@/components/ui';
import { SITE_URL } from '@/lib/config';
import { initials, rec } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { allTimeRows } from '@/lib/stats';
import { fontFor, Palette, Radius, Space, useColors } from '@/lib/theme';

// The site's manager cards: a navy tile with big initials, a red rule, then name, team and records.
function ManagerCard({ id }: { id: string }) {
  const { managers, season, history } = useLeague();
  const c = useColors();
  const P = Palette.dark;
  const m = managers[id];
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
          aspectRatio: 1.1,
          backgroundColor: P.turf,
          backgroundImage: `linear-gradient(180deg, ${P.turf}, ${P.turfDeep})`,
          alignItems: 'center',
          justifyContent: 'center',
          borderBottomWidth: 3,
          borderBottomColor: P.accent,
        }}>
        <YardLines spacing={40} />
        <Text style={{ fontFamily: fontFor('display', 900), fontSize: 64, color: P.onTurf }}>{initials(m.full || m.name)}</Text>
        {m.photo ? <Image source={{ uri: `${SITE_URL}${m.photo}` }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      </View>
      <View style={{ padding: Space.md, gap: 2 }}>
        <T kind="display" style={{ fontSize: 24, lineHeight: 26 }}>
          {m.name}
        </T>
        {m.role ? (
          <T kind="kicker" color={c.accentText} style={{ fontSize: 10.5 }}>
            {m.role}
          </T>
        ) : null}
        {team ? (
          <T kind="small" muted numberOfLines={2}>
            {team}
          </T>
        ) : null}
        {stats ? (
          <T kind="small" style={{ fontWeight: '700', marginTop: 6 }}>
            {stats.w}-{stats.l} career {'🏆'.repeat(stats.titles)}
          </T>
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
    <Page header={<SiteHeader active="managers" />} footnote>
      <Heading big title="Managers" lede="Current team names, career records and titles. Pick a manager for their full history." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.md }}>
        {active.map((id) => (
          <ManagerCard key={id} id={id} />
        ))}
      </View>
      {former.length ? (
        <>
          <Heading title="Former managers" lede="Their seasons still count in the all-time stats." />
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
