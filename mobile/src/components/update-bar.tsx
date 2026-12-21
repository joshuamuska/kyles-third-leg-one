import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState, Platform, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from '@/components/ui';
import { Space, useColors } from '@/lib/theme';

// When a new version of the app has downloaded (they ship over the air from every push), a bar
// appears above the tabs: one tap restarts into it, instead of closing and reopening the app twice.
function UpdateBarNative() {
  const { isUpdatePending } = Updates.useUpdates();
  const insets = useSafeAreaInsets();
  const c = useColors();

  useEffect(() => {
    if (!Updates.isEnabled || __DEV__) return;
    const check = () =>
      Updates.checkForUpdateAsync()
        .then((r) => (r.isAvailable ? Updates.fetchUpdateAsync() : null))
        .catch(() => {});
    check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check();
    });
    return () => sub.remove();
  }, []);

  if (!isUpdatePending) return null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => Updates.reloadAsync().catch(() => {})}
      style={({ pressed }) => ({
        position: 'absolute',
        left: Space.xl,
        right: Space.xl,
        bottom: insets.bottom + 100,
        backgroundColor: c.ink,
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: Space.lg,
        alignItems: 'center',
        opacity: pressed ? 0.8 : 1,
        shadowColor: '#000',
        shadowOpacity: 0.3,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
      })}>
      <T color={c.onInk} style={{ fontWeight: '700' }}>
        New version ready · Tap to update
      </T>
    </Pressable>
  );
}

export const UpdateBar = Platform.OS === 'web' ? () => null : UpdateBarNative;
