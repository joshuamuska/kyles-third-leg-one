import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { SITE_URL } from '@/lib/config';
import { useColors } from '@/lib/theme';

// A page of the league website inside the app, for the Ledger pages that don't have a native screen yet.
// Links that leave the site open in Safari instead.
export default function SiteScreen() {
  const { path = '', title } = useLocalSearchParams<{ path?: string; title?: string }>();
  const c = useColors();
  const [loading, setLoading] = useState(true);
  const uri = `${SITE_URL}${path ? `#/${path}` : ''}`;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: title || 'Full website' }} />
      <WebView
        source={{ uri }}
        style={{ flex: 1, backgroundColor: c.bg }}
        onLoadEnd={() => setLoading(false)}
        pullToRefreshEnabled
        allowsBackForwardNavigationGestures
        onShouldStartLoadWithRequest={(req) => {
          if (req.url.startsWith(SITE_URL) || req.url === 'about:blank') return true;
          Linking.openURL(req.url);
          return false;
        }}
      />
      {loading ? (
        <View style={{ position: 'absolute', top: 40, left: 0, right: 0, alignItems: 'center' }}>
          <ActivityIndicator color={c.muted} />
        </View>
      ) : null}
    </View>
  );
}
