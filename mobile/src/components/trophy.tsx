import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { View } from 'react-native';

import { T } from '@/components/ui';

// The trophy icon. The browser preview has no iOS symbols, so it draws one.
export function Trophy({ size, color }: { size: number; color: string }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${color}"><path d="M7 3h10v2h4v3a4 4 0 0 1-4.3 4A5 5 0 0 1 13 14.900V18h3v3H8v-3h3v-3.100A5 5 0 0 1 7.300 12 4 4 0 0 1 3 8V5h4zm0 4H5v1a2 2 0 0 0 2 2zm10 0v3a2 2 0 0 0 2-2V7z"/></svg>`;
  return <SymbolView name="trophy.fill" size={size} tintColor={color} fallback={<Image source={{ uri: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` }} style={{ width: size, height: size }} />} />;
}

// The Third Leg, the champ's trophy: the same picture the website uses. With a name and year, they go on its base.
export function ThirdLeg({ width, name, year }: { width: number; name?: string; year?: number }) {
  return (
    <View accessible={false} style={{ width, height: (width * 11) / 9 }}>
      <Image source={require('../../assets/images/trophies/gold.webp')} style={{ width: '100%', height: '100%' }} contentFit="contain" />
      {name ? (
        <View style={{ position: 'absolute', left: '17%', right: '16.5%', top: '79.3%', height: '11.6%', alignItems: 'center', justifyContent: 'center' }}>
          <T kind="display" color="#F0C04A" maxFontSizeMultiplier={1} numberOfLines={1} style={{ fontSize: width * 0.064, lineHeight: width * 0.072, textTransform: 'uppercase', letterSpacing: 0.6 }}>
            {name}
          </T>
          <T color="#F0C04A" maxFontSizeMultiplier={1} style={{ fontSize: width * 0.04, lineHeight: width * 0.05, fontWeight: '600', letterSpacing: 0.6 }}>
            {year}
          </T>
        </View>
      ) : null}
    </View>
  );
}
