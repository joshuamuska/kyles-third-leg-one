import { View } from 'react-native';

import { SiteHeader } from '@/components/site-header';
import { SiteWeb } from '@/components/site-web';
import { useColors } from '@/lib/theme';

// Rosters and the transaction log, straight from the website under the app's header.
export default function Rosters() {
  const c = useColors();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SiteHeader active="rosters" />
      <SiteWeb path="rosters" />
    </View>
  );
}
