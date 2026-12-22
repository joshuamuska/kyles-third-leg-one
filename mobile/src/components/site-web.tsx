import { useState } from 'react';
import { ActivityIndicator, Linking, Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { openPlayer } from '@/components/player-link';
import { T } from '@/components/ui';
import { SITE_URL } from '@/lib/config';
import { initials, managerColor } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { findPlayer } from '@/lib/players';
import { siteSetup } from '@/lib/site-style';
import { textOn, useColors, useScheme } from '@/lib/theme';

// A page of the league website shown inside the app, for the pages without their own screen yet
// (the Ledger, rosters). The site's own header and footer are hidden so it sits under the app's,
// and it follows the app's light or dark setting. Links that leave the site open in Safari.
export function SiteWeb({ path }: { path: string }) {
  const c = useColors();
  const scheme = useScheme();
  const { managers, season } = useLeague();
  const [loading, setLoading] = useState(true);
  // A fresh query string each time the page opens, so the phone never shows a saved older copy of the site.
  const [stamp] = useState(() => Date.now());
  const uri = `${SITE_URL}?t=${stamp}${path ? `#/${path}` : ''}`;
  // The site's avatars only show initials, so those are what its manager colors are looked up by.
  const colors = Object.fromEntries(
    Object.entries(managers).map(([id, m]) => {
      const bg = managerColor(managers, id, c);
      return [initials(m.full || m.name), [bg, textOn(bg)] as [string, string]];
    }),
  );
  const setup = siteSetup(c, scheme, colors);

  if (Platform.OS === 'web') {
    return (
      <View style={{ flex: 1, padding: 24 }}>
        <T muted>This page opens from the league website inside the iPhone app.</T>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <WebView
        key={scheme}
        source={{ uri }}
        style={{ flex: 1, backgroundColor: c.bg, opacity: loading ? 0 : 1 }}
        injectedJavaScriptBeforeContentLoaded={setup}
        onLoadEnd={() => setLoading(false)}
        onMessage={(e) => {
          if (!season || !e.nativeEvent.url.startsWith(SITE_URL)) return;
          try {
            const m = JSON.parse(e.nativeEvent.data) as { player?: string; id?: number | null };
            openPlayer(findPlayer(season, m.player ?? '', m.id));
          } catch {}
        }}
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
