import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Platform, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { SITE_URL } from '@/lib/config';
import { useColors, useScheme } from '@/lib/theme';

const TITLES: Record<string, string> = {
  versus: 'Versus',
  rivalries: 'Rivalries',
  trophies: 'Trophies',
  records: 'Records',
  brackets: 'Brackets',
  draft: 'Draft Recap',
  articles: 'Weekly roundups',
  rankings: 'Power rankings',
  live: 'Season',
  rosters: 'Rosters',
  rules: 'League settings',
  forum: 'Chat',
};

// A link tapped on a website page opens on top of it, so back returns to where it was tapped.
// Managers and seasons have their own screens in the app; the rest open as another website page.
function openSitePage(path: string) {
  const [page, id] = path.split('/');
  if (page === 'managers') router.push(id ? { pathname: '/manager/[id]', params: { id } } : '/managers');
  else if (page === 'seasons') router.push({ pathname: '/seasons', params: { year: id } });
  else router.push({ pathname: '/site', params: { path, title: TITLES[page === 'ledger' ? id || 'versus' : page] ?? 'League website' } });
}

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
  const setup = `
    (function(){
      // Which page a link belongs to. Links within one page (another season or week, series or career)
      // switch in place. Any other link opens as its own screen, so the back button returns here.
      function pageOf(hash) {
        var p = hash.replace(/^#\\/?/, '').split('/');
        if (p[0] === 'ledger') return p[1] && p[1] !== 'versus' ? 'ledger/' + p[1] : ['ledger/versus', p[2] || '', p[3] || ''].join('/');
        return p[0] === 'articles' && p[2] ? 'article' : p[0];
      }
      document.addEventListener('click', function (e) {
        var a = e.target.closest('a[href^="#/"]');
        if (!a || !window.ReactNativeWebView) return;
        var to = a.getAttribute('href');
        if (pageOf(to) === pageOf(location.hash)) return;
        e.preventDefault();
        window.ReactNativeWebView.postMessage(JSON.stringify({ open: to.slice(2) }));
      });
      document.documentElement.setAttribute('data-theme', ${JSON.stringify(scheme)});
      var s = document.createElement('style');
      s.textContent = 'body > header, body > footer, #foot { display: none !important; } main { padding-top: 6px; } a.back { display: none !important; }';
      (document.head || document.documentElement).appendChild(s);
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
        onMessage={(e) => {
          if (!e.nativeEvent.url.startsWith(SITE_URL)) return;
          try {
            const m = JSON.parse(e.nativeEvent.data) as { open?: string };
            if (m.open != null) openSitePage(m.open);
          } catch {}
        }}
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
