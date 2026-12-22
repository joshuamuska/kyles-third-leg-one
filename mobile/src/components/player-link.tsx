import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';

import { T } from '@/components/ui';

// Opens a player's page. Used everywhere a player is listed.
export const openPlayer = (id: number | null | undefined) => {
  if (id != null) router.push({ pathname: '/player/[id]', params: { id: String(id) } });
};

// A whole row or cell that opens a player.
export function PlayerPress({ id, name, style, children }: { id: number | null | undefined; name: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityHint="Opens player stats"
      disabled={id == null}
      onPress={() => openPlayer(id)}
      style={({ pressed }) => [style, pressed && { opacity: 0.55 }]}>
      {children}
    </Pressable>
  );
}

// A player's name inside a sentence. It takes the sentence's own size unless told otherwise.
export function PlayerName({ id, children, small, bold = true }: { id: number | null | undefined; children: ReactNode; small?: boolean; bold?: boolean }) {
  return (
    <T
      kind={small ? 'small' : 'body'}
      suppressHighlighting
      accessibilityRole="link"
      onPress={() => openPlayer(id)}
      style={{ fontWeight: bold ? '700' : '600', ...(small ? null : { fontSize: 15, lineHeight: 21 }) }}>
      {children}
    </T>
  );
}
