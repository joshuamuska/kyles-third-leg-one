import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { artOf, trophyHeight, TrophyPicture } from '@/components/trophy';
import { T } from '@/components/ui';
import { managerColor } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Radius, Space, useColors, useScheme } from '@/lib/theme';
import { useCases } from '@/lib/trophies';

const PER_SHELF = 3;

// A manager's trophies on glass shelves, the best ones first. Tapping one opens it in the trophy room.
export function Cabinet({ id }: { id: string }) {
  const { managers } = useLeague();
  const c = useColors();
  const dark = useScheme() === 'dark';
  const [width, setWidth] = useState(0);
  const won = useCases().flatMap(({ t, wins }) => wins.filter((w) => w.id === id).map((w) => ({ t, year: w.year })));
  const shelves = Array.from({ length: Math.max(1, Math.ceil(won.length / PER_SHELF)) }, (_, i) => won.slice(i * PER_SHELF, (i + 1) * PER_SHELF));
  const color = managerColor(managers, id, c);
  const each = Math.floor((width - Space.md * 2) / PER_SHELF);
  const size = Math.min(128, each - 6);
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ borderRadius: Radius.lg, borderWidth: 1, borderColor: c.edge, backgroundColor: c.surface, backgroundImage: `linear-gradient(180deg, ${color}${dark ? '66' : '3D'}, ${color}${dark ? '1A' : '12'})`, overflow: 'hidden', paddingTop: Space.md, paddingBottom: Space.sm }}>
      {width ? (
        shelves.map((shelf, i) => (
          <View key={i} style={{ marginTop: i ? Space.lg : 0 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', minHeight: won.length ? undefined : 96 }}>
              {shelf.map(({ t, year }) => (
                <Pressable
                  key={`${t.id}${year}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${t.name}, ${year}`}
                  onPress={() => router.push({ pathname: '/trophies', params: { trophy: t.id, year: String(year) } })}
                  // The picture has a little empty space under the base: pull it down so it stands on the shelf.
                  style={({ pressed }) => ({ width: each, alignItems: 'center', marginBottom: -trophyHeight(size) * 0.022, opacity: pressed ? 0.7 : 1 })}>
                  <TrophyPicture art={artOf(t.art)} width={size} />
                </Pressable>
              ))}
              {won.length ? null : (
                <T muted style={{ marginBottom: Space.lg }}>
                  Nothing in here yet
                </T>
              )}
            </View>
            {/* The shelf */}
            <View style={{ height: 9, borderTopWidth: 1, borderBottomWidth: 1, borderColor: dark ? '#8E8E8E' : '#FFFFFF', borderBottomColor: dark ? '#1A1A1A' : '#9C9C9C', backgroundImage: dark ? 'linear-gradient(180deg, #6A6A6A, #3A3A3A)' : 'linear-gradient(180deg, #F4F4F4, #C9C9C9)' }} />
            <View style={{ flexDirection: 'row', justifyContent: 'center', paddingTop: 7 }}>
              {shelf.map(({ t, year }) => (
                <View key={`${t.id}${year}`} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: each, alignItems: 'center', paddingHorizontal: 2 }}>
                  <T style={{ fontSize: 15, fontWeight: '700', lineHeight: 19 }}>{year}</T>
                  <T muted style={{ fontSize: 11, lineHeight: 15, textAlign: 'center' }}>
                    {t.name}
                  </T>
                </View>
              ))}
            </View>
          </View>
        ))
      ) : null}
    </View>
  );
}
