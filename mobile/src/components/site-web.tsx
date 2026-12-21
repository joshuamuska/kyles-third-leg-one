import { useState } from 'react';
import { ActivityIndicator, Linking, Platform, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { SITE_URL } from '@/lib/config';
import { useColors, useScheme } from '@/lib/theme';

// A page of the league website shown inside the app, for the pages without their own screen yet
// (the Ledger, rosters). The site's own header and footer are hidden so it sits under the app's,
// and it follows the app's light or dark setting. Links that leave the site open in Safari.
export function SiteWeb({ path }: { path: string }) {
  const c = useColors();
  const scheme = useScheme();
  const [loading, setLoading] = useState(true);
  // A fresh query string each time the page opens, so the phone never shows a saved older copy of the site.
  const [stamp] = useState(() => Date.now());
  const uri = `${SITE_URL}?t=${stamp}${path ? `#/${path}` : ''}`;
  // The site keeps its own colors for now, so its palette and fonts are swapped here to match the app.
  const v = scheme === 'dark'
    ? '--bar-a:#F2F2F2;--gold:#8E8E8E;--btn:#3A3A3A'
    : '--bar-a:#111111;--gold:#8A8A8A;--btn:#111111';
  const vars = `--bg:${c.bg};--surface:${c.surface};--text:${c.text};--muted:${c.muted};--line:${c.line};--row:${c.row};--turf:${c.turf};--turf-deep:${c.turf};--on-turf:${c.onTurf};--gold-text:${c.text};--gold-soft:${c.row};--champ:${c.champ};--field:${c.surface};--up:${c.up};--shadow:none;${v}`;
  const css =
    `body > header, body > footer, #foot { display: none !important; } main { padding-top: 6px; }` +
    `:root:root:root { ${vars} }` +
    `body { font-family: Inter, system-ui, sans-serif; }` +
    `h1, h2, h3, .display { font-family: Oswald, Impact, sans-serif !important; }`;
  const setup = `
    (function(){
      document.documentElement.setAttribute('data-theme', ${JSON.stringify(scheme)});
      var root = document.head || document.documentElement;
      var l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap';
      root.appendChild(l);
      var s = document.createElement('style');
      s.textContent = ${JSON.stringify(css)};
      root.appendChild(s);
    })(); true;`;

  if (Platform.OS === 'web') {
    return (
      <View style={{ flex: 1, padding: 24 }}>
        <Text style={{ color: c.muted }}>This page opens from the league website inside the iPhone app.</Text>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <WebView
        key={scheme}
        source={{ uri }}
        style={{ flex: 1, backgroundColor: c.bg }}
        injectedJavaScriptBeforeContentLoaded={setup}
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
