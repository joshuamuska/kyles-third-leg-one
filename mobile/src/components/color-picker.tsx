import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, Heading, Note, T } from '@/components/ui';
import { initials, managerName, SWATCHES, swatchOf } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { useMe } from '@/lib/me';
import { setColor } from '@/lib/supabase';
import { Palette, Space, textOn, useColors } from '@/lib/theme';

// Pick your own color. One a leaguemate has shows his initials and can't be tapped.
// Hidden until supabase/colors.sql has been run.
export function ColorPicker() {
  const me = useMe();
  const c = useColors();
  const { managers, colorsOn, refreshColors } = useLeague();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  if (!me.id || !colorsOn) return null;

  const mine = swatchOf(managers, me.id);
  const owner: Record<string, string> = {};
  for (const [id, m] of Object.entries(managers)) if (m.status !== 'former' && id !== me.id) owner[swatchOf(managers, id)] = id;

  const choose = async (key: string) => {
    setBusy(key);
    setMsg('');
    try {
      await setColor(key, me.passcode);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Couldn’t save.');
    }
    // Also after a failure: someone else may have just taken it.
    await refreshColors().catch(() => {});
    setBusy(null);
  };

  return (
    <View style={{ gap: Space.md }}>
      <Heading title="Your color" />
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
        {Object.entries(SWATCHES).map(([key, [name, light, dark]]) => {
          const bg = c === Palette.dark ? dark : light;
          const by = owner[key];
          const on = key === (busy ?? mine);
          return (
            <View key={key} style={{ width: '16.6%', alignItems: 'center' }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={by ? `${name}, taken by ${managerName(managers, by)}` : name}
                accessibilityState={{ selected: on, disabled: !!by || !!busy }}
                disabled={!!by || !!busy || on}
                onPress={() => choose(key)}
                style={({ pressed }) => ({
                  padding: 3,
                  borderRadius: 24,
                  borderWidth: 2,
                  borderColor: on ? c.text : 'transparent',
                  opacity: by ? 0.35 : pressed ? 0.6 : 1,
                })}>
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
                  {by || on ? (
                    <T color={textOn(bg)} style={{ fontWeight: '700', fontSize: 13 }}>{on ? '✓' : initials(managers[by].full || managers[by].name)}</T>
                  ) : null}
                </View>
              </Pressable>
            </View>
          );
        })}
        </View>
      </Card>
      {msg ? <Note tone="warn">{msg}</Note> : null}
    </View>
  );
}
