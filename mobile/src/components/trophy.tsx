import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { T } from '@/components/ui';

// The trophy icon. The browser preview has no iOS symbols, so it draws one.
export function Trophy({ size, color }: { size: number; color: string }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${color}"><path d="M7 3h10v2h4v3a4 4 0 0 1-4.3 4A5 5 0 0 1 13 14.900V18h3v3H8v-3h3v-3.100A5 5 0 0 1 7.300 12 4 4 0 0 1 3 8V5h4zm0 4H5v1a2 2 0 0 0 2 2zm10 0v3a2 2 0 0 0 2-2V7z"/></svg>`;
  return <SymbolView name="trophy.fill" size={size} tintColor={color} fallback={<Image source={{ uri: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` }} style={{ width: size, height: size }} />} />;
}

// The five trophies: the same pictures the website uses (images/trophies/), and each one from 36 sides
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

const SIDES = 36;
const COLS = 6;
const ROOM = 0.06; // extra space on every side of each picture, so a turned base isn't cut off

// A trophy you can turn by dragging sideways. Let go and it coasts back around to the front, where the
// sharp picture and the name are. `live` loads the 36 sides (one big picture, so only for the trophy on
// screen); `intro` turns it once when it arrives, to show that it turns.
export function SpinTrophy({ art, width, name, year, live, intro }: { art: Art; width: number; name: string; year: number; live: boolean; intro?: boolean }) {
  const height = trophyHeight(width);
  const cellW = width * (1 + 2 * ROOM);
  const cellH = height * (1 + 2 * ROOM);
  const reduce = useReducedMotion();
  const turn = useSharedValue(0); // in sides: 36 is one full turn
  const from = useSharedValue(0);
  const loaded = useSharedValue(false);
  const perPoint = SIDES / (width * 1.5);

  const side = useDerivedValue(() => {
    const n = Math.round(turn.get()) % SIDES;
    return n < 0 ? n + SIDES : n;
  });
  const sheet = useAnimatedStyle(() => ({
    transform: [{ translateX: -(side.get() % COLS) * cellW }, { translateY: -Math.floor(side.get() / COLS) * cellH }],
  }));
  const turned = useAnimatedStyle(() => ({ opacity: loaded.get() && side.get() !== 0 ? 1 : 0 }));
  const front = useAnimatedStyle(() => ({ opacity: loaded.get() && side.get() !== 0 ? 0 : 1 }));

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
      const end = Math.round((turn.get() + speed * 0.35) / SIDES) * SIDES;
      turn.set(reduce ? withTiming(end, { duration: 250 }) : withSpring(end, { velocity: speed, dampingRatio: 1, duration: 1400 }));
    },
  });

  const onLoad = () => {
    loaded.set(true);
    if (intro && !reduce) {
      turn.set(-SIDES);
      turn.set(withTiming(0, { duration: 1700, easing: Easing.bezier(0.23, 1, 0.32, 1) }));
    }
  };

  return (
    <GestureDetector gesture={pan}>
      <View accessible accessibilityRole="image" accessibilityLabel={`Trophy, ${name} ${year}`} style={{ width, height }}>
        {live ? (
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -width * ROOM, top: -height * ROOM, width: cellW, height: cellH, overflow: 'hidden' }, turned]}>
            <Animated.View style={[{ width: cellW * COLS, height: (cellH * SIDES) / COLS }, sheet]}>
              <Image source={SPIN[art]} style={fill} contentFit="fill" onLoad={onLoad} />
            </Animated.View>
          </Animated.View>
        ) : null}
        <Animated.View pointerEvents="none" style={[fill, front]}>
          <TrophyPicture art={art} width={width} name={name} year={year} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
