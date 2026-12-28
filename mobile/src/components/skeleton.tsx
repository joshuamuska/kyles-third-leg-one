import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Radius, Space, useColors } from '@/lib/theme';

const pulse = { from: { opacity: 1 }, to: { opacity: 0.45 } };

// Faint outlines of a page while it loads: a heading over a list of names.
export function Skeleton({ rows = 6 }: { rows?: number }) {
  const c = useColors();
  const reduce = useReducedMotion();
  const bar = (width: number | `${number}%`, height: number) => <View style={{ width, height, borderRadius: height / 2, backgroundColor: c.row }} />;
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading" style={{ gap: Space.md }}>
      <Animated.View
        style={[
          { gap: Space.md },
          reduce ? null : { animationName: pulse, animationDuration: 900, animationIterationCount: 'infinite', animationDirection: 'alternate', animationTimingFunction: 'ease-in-out' },
        ]}>
        {bar(150, 18)}
        <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: Radius.lg, overflow: 'hidden' }}>
          {Array.from({ length: rows }, (_, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: Space.lg, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.row }} />
              <View style={{ flex: 1, gap: 8 }}>
                {bar(i % 2 ? '45%' : '60%', 12)}
                {bar(i % 2 ? '70%' : '35%', 9)}
              </View>
              {bar(44, 14)}
            </View>
          ))}
        </View>
      </Animated.View>
    </View>
  );
}
