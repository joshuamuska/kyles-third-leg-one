import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { T } from '@/components/ui';

// The trophy icon. The browser preview has no iOS symbols, so it draws one.
export function Trophy({ size, color }: { size: number; color: string }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${color}"><path d="M7 3h10v2h4v3a4 4 0 0 1-4.3 4A5 5 0 0 1 13 14.900V18h3v3H8v-3h3v-3.100A5 5 0 0 1 7.300 12 4 4 0 0 1 3 8V5h4zm0 4H5v1a2 2 0 0 0 2 2zm10 0v3a2 2 0 0 0 2-2V7z"/></svg>`;
  return <SymbolView name="trophy.fill" size={size} tintColor={color} fallback={<Image source={{ uri: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` }} style={{ width: size, height: size }} />} />;
}

// The five trophies: the same pictures the website uses (images/trophies/), and each one from 88 sides
// for the trophy room (made with images/trophies/source.html on the website's branch).
export type Art = 'gold' | 'silver' | 'bronze' | 'toilet' | 'last';
const STILL = {
  gold: require('../../assets/images/trophies/gold.webp'),
  silver: require('../../assets/images/trophies/silver.webp'),
  bronze: require('../../assets/images/trophies/bronze.webp'),
  toilet: require('../../assets/images/trophies/toilet.webp'),
  last: require('../../assets/images/trophies/last.webp'),
};
const SPIN = {
  gold: require('../../assets/images/trophies/spin-gold.webp'),
  silver: require('../../assets/images/trophies/spin-silver.webp'),
  bronze: require('../../assets/images/trophies/spin-bronze.webp'),
  toilet: require('../../assets/images/trophies/spin-toilet.webp'),
  last: require('../../assets/images/trophies/spin-last.webp'),
};
const ENGRAVING = { gold: '#F0C04A', silver: '#D5D9DE', bronze: '#E09A62', toilet: '#F0C04A', last: '#B9B2AB' };
export const artOf = (s: string): Art => (s in STILL ? (s as Art) : 'last');
export const trophyHeight = (width: number) => (width * 11) / 9;
const fill = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' } as const;
const fadeIn = { from: { opacity: 0 }, to: { opacity: 1 } };

// The winner's name and year on the base.
function Plate({ art, width, name, year }: { art: Art; width: number; name: string; year?: number }) {
  const color = ENGRAVING[art];
  return (
    <Animated.View
      key={`${name}${year}`}
      style={{ position: 'absolute', left: '17%', right: '16.5%', top: '79.3%', height: '11.6%', alignItems: 'center', justifyContent: 'center', animationName: fadeIn, animationDuration: 350 }}>
      <T kind="display" color={color} maxFontSizeMultiplier={1} numberOfLines={1} style={{ fontSize: width * 0.064, lineHeight: width * 0.072, textTransform: 'uppercase', letterSpacing: 0.6 }}>
        {name}
      </T>
      <T color={color} maxFontSizeMultiplier={1} style={{ fontSize: width * 0.04, lineHeight: width * 0.05, fontWeight: '600', letterSpacing: 0.6 }}>
        {year}
      </T>
    </Animated.View>
  );
}

export function TrophyPicture({ art, width, name, year }: { art: Art; width: number; name?: string; year?: number }) {
  return (
    <View accessible={false} style={{ width, height: trophyHeight(width) }}>
      <Image source={STILL[art]} style={fill} contentFit="contain" />
      {name ? <Plate art={art} width={width} name={name} year={year} /> : null}
    </View>
  );
}

// The spin sheets: 88 sides in rows of 11, closer together near the front, where a turn slows down and
// steps would show. Every 1.5 degrees up to 12, every 3 up to 30, then every 5 around the back.
const SIDES = 88;
const COLS = 11;
const ROWS = 8;
const ROOM = 0.06; // extra space on every side of each picture, so a turned base isn't cut off

const signed = (deg: number) => {
  'worklet';
  const a = ((deg % 360) + 360) % 360;
  return a > 180 ? a - 360 : a;
};
// Where an angle falls on the sheet. In between two sides it's a fraction, and the two are blended.
const sideAt = (deg: number) => {
  'worklet';
  const a = signed(deg);
  const m = Math.abs(a);
  const n = m <= 12 ? m / 1.5 : m <= 30 ? 8 + (m - 12) / 3 : 14 + (m - 30) / 5;
  return a < 0 ? (SIDES - n) % SIDES : n;
};

// A trophy you can turn by dragging sideways. Let go and it coasts around to the front, where the sharp
// picture is. The name turns with the base. `live` loads the sheet (one big picture, so only for the
// trophy on screen); `intro` turns it once when it arrives, to show that it turns.
export function SpinTrophy({ art, width, name, year, live, intro }: { art: Art; width: number; name: string; year: number; live: boolean; intro?: boolean }) {
  const height = trophyHeight(width);
  const cellW = width * (1 + 2 * ROOM);
  const cellH = height * (1 + 2 * ROOM);
  const reduce = useReducedMotion();
  const turn = useSharedValue(0); // degrees
  const from = useSharedValue(0);
  const loaded = useSharedValue(false);
  const perPoint = 360 / (width * 1.5);

  const at = useDerivedValue(() => sideAt(turn.get()));
  const cell = (n: number) => {
    'worklet';
    return [{ translateX: -(n % COLS) * cellW }, { translateY: -Math.floor(n / COLS) * cellH }];
  };
  const sheetA = useAnimatedStyle(() => ({ transform: cell(Math.floor(at.get()) % SIDES) }));
  const sheetB = useAnimatedStyle(() => ({ transform: cell((Math.floor(at.get()) + 1) % SIDES) }));
  // Near the front the two sides are close enough to blend all the way across. Around the back that would
  // show as a double image, so there it switches over quickly instead.
  const blend = useAnimatedStyle(() => {
    const f = at.get() % 1;
    return { opacity: Math.abs(signed(turn.get())) <= 30 ? f : Math.max(0, Math.min(1, (f - 0.4) * 5)) };
  });
  const sides = useAnimatedStyle(() => ({ opacity: loaded.get() && Math.abs(signed(turn.get())) > 0.05 ? 1 : 0 }));
  // The sharp front picture fades in over the last degree and a half.
  const front = useAnimatedStyle(() => ({ opacity: loaded.get() ? Math.max(0, 1 - Math.abs(signed(turn.get())) / 1.5) : 1 }));
  // The name sits on the base's front face: it slides and narrows with it, and is gone once that face is edge-on.
  const plate = useAnimatedStyle(() => {
    const a = (signed(turn.get()) * Math.PI) / 180;
    const facing = Math.cos(a);
    return {
      opacity: Math.max(0, Math.min(1, (facing - 0.2) / 0.35)),
      transform: [{ translateX: width * 0.232 * Math.sin(a) }, { skewY: `${-Math.atan(0.237 * Math.tan(facing > 0.2 ? a : 0))}rad` }, { scaleX: Math.max(0.01, facing) }],
    };
  });

  const pan = usePanGesture({
    enabled: live,
    activeOffsetX: [-5, 5],
    failOffsetY: [-14, 14],
    onActivate: () => {
      'worklet';
      cancelAnimation(turn);
      from.set(turn.get());
    },
    onUpdate: (e) => {
      'worklet';
      turn.set(from.get() + e.translationX * perPoint);
    },
    onDeactivate: (e) => {
      'worklet';
      const speed = e.velocityX * perPoint;
      const end = Math.round((turn.get() + speed * 0.35) / 360) * 360;
      const way = end - turn.get();
      if (reduce) turn.set(withTiming(end, { duration: 250 }));
      // Still moving toward the front: slow down evenly from the speed it was let go at, like a real one.
      else if (way * speed > 0 && Math.abs(speed) > 120) turn.set(withTiming(end, { duration: Math.max(450, Math.min(1700, (2000 * way) / speed)), easing: Easing.out(Easing.quad) }));
      else turn.set(withTiming(end, { duration: 450 + Math.abs(way) * 3, easing: Easing.inOut(Easing.quad) }));
    },
  });

  const onLoad = () => {
    loaded.set(true);
    if (intro && !reduce) {
      turn.set(-360);
      turn.set(withTiming(0, { duration: 1600, easing: Easing.out(Easing.quad) }));
    }
  };
  // Each sheet takes a lot of memory, so let go of it when another trophy (or screen) takes over.
  useEffect(() => {
    if (!live) return;
    return () => {
      loaded.set(false);
      turn.set(0);
      Image.clearMemoryCache().catch(() => {});
    };
  }, [live, loaded, turn]);
  const sheetSize = { width: cellW * COLS, height: cellH * ROWS };

  return (
    <GestureDetector gesture={pan}>
      <View accessible accessibilityRole="image" accessibilityLabel={`Trophy, ${name} ${year}`} style={{ width, height }}>
        {live ? (
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -width * ROOM, top: -height * ROOM, width: cellW, height: cellH, overflow: 'hidden' }, sides]}>
            <Animated.View style={[{ position: 'absolute' }, sheetSize, sheetA]}>
              <Image source={SPIN[art]} style={fill} contentFit="fill" onLoad={onLoad} />
            </Animated.View>
            <Animated.View style={[fill, blend]}>
              <Animated.View style={[sheetSize, sheetB]}>
                <Image source={SPIN[art]} style={fill} contentFit="fill" />
              </Animated.View>
            </Animated.View>
          </Animated.View>
        ) : null}
        <Animated.View pointerEvents="none" style={[fill, front]}>
          <TrophyPicture art={art} width={width} />
        </Animated.View>
        <Animated.View pointerEvents="none" style={[fill, plate]}>
          <Plate art={art} width={width} name={name} year={year} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
