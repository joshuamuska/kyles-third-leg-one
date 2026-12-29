import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { T } from '@/components/ui';

// The trophy icon. The browser preview has no iOS symbols, so it draws one.
export function Trophy({ size, color }: { size: number; color: string }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${color}"><path d="M7 3h10v2h4v3a4 4 0 0 1-4.3 4A5 5 0 0 1 13 14.900V18h3v3H8v-3h3v-3.100A5 5 0 0 1 7.300 12 4 4 0 0 1 3 8V5h4zm0 4H5v1a2 2 0 0 0 2 2zm10 0v3a2 2 0 0 0 2-2V7z"/></svg>`;
  return <SymbolView name="trophy.fill" size={size} tintColor={color} fallback={<Image source={{ uri: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` }} style={{ width: size, height: size }} />} />;
}

// The five trophies: the same pictures the website uses (images/trophies/). The trophy room swaps in a live
// 3D one (trophy-3d.tsx) that looks the same from the front.
export type Art = 'gold' | 'silver' | 'bronze' | 'toilet' | 'last';
const STILL = {
  gold: require('../../assets/images/trophies/gold.webp'),
  silver: require('../../assets/images/trophies/silver.webp'),
  bronze: require('../../assets/images/trophies/bronze.webp'),
  toilet: require('../../assets/images/trophies/toilet.webp'),
  last: require('../../assets/images/trophies/last.webp'),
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
