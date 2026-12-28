import { useState } from 'react';
import { View, type TextStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { T } from '@/components/ui';
import { f2 } from '@/lib/format';
import { EASE_MOVE } from '@/lib/motion';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const ROLL = 700;

// One digit: a strip of 0 to 9 behind a window one digit tall. A new digit slides the strip.
function Digit({ d, color, style }: { d: number; color?: string; style: TextStyle }) {
  const [h, setH] = useState(0);
  return (
    <View style={{ overflow: 'hidden' }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
      {/* The plain digit sizes the window, and shows until the strip knows its height. */}
      <T kind="display" color={color} maxFontSizeMultiplier={1.2} style={[style, { opacity: h ? 0 : 1 }]}>
        {d}
      </T>
      {h ? (
        <Animated.View
          style={{ position: 'absolute', top: 0, left: 0, right: 0, transform: [{ translateY: -d * h }], transitionProperty: 'transform', transitionDuration: ROLL, transitionTimingFunction: EASE_MOVE }}>
          {DIGITS.map((n) => (
            <View key={n} style={{ height: h }}>
              <T kind="display" color={color} maxFontSizeMultiplier={1.2} style={style}>
                {n}
              </T>
            </View>
          ))}
        </Animated.View>
      ) : null}
    </View>
  );
}

// A score that rolls to its new total while games are on. Otherwise, and with Reduce Motion, it's plain text.
export function RollingScore({ value, live, color, size }: { value: number; live: boolean; color?: string; size: number }) {
  const reduce = useReducedMotion();
  const style: TextStyle = { fontSize: size, fontVariant: ['tabular-nums'] };
  const text = f2(value);
  if (!live || reduce)
    return (
      <T kind="display" numberOfLines={1} adjustsFontSizeToFit color={color} style={style}>
        {text}
      </T>
    );
  // Keyed from the right, so the ones stay the ones when a score reaches 100.
  return (
    <View accessible accessibilityLabel={text} style={{ flexDirection: 'row' }}>
      {[...text].map((ch, i) =>
        /\d/.test(ch) ? (
          <Digit key={text.length - i} d={Number(ch)} color={color} style={style} />
        ) : (
          <T key={text.length - i} kind="display" color={color} maxFontSizeMultiplier={1.2} style={style}>
            {ch}
          </T>
        ),
      )}
    </View>
  );
}

// The two-color bar under a game. Its split slides when the numbers move.
export function SplitBar({ a, b, colors, empty }: { a: number; b: number; colors: [string, string]; empty: string }) {
  const reduce = useReducedMotion();
  const share = a + b > 0 ? (a / (a + b)) * 100 : 0;
  return (
    <View style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: a + b > 0 ? colors[1] : empty }}>
      <Animated.View
        style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${share}%`, backgroundColor: colors[0], transitionProperty: 'width', transitionDuration: reduce ? 0 : ROLL, transitionTimingFunction: EASE_MOVE }}
      />
    </View>
  );
}
