import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { openPlayer } from '@/components/player-link';
import { Skeleton } from '@/components/skeleton';
import { T } from '@/components/ui';
import { SITE_URL } from '@/lib/config';
import { initials, managerColor, managerPhoto } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { findPlayer } from '@/lib/players';
import { siteSetup } from '@/lib/site-style';
import { Space, textOn, useColors, useScheme } from '@/lib/theme';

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
  const { managers, season } = useLeague();
  const [loading, setLoading] = useState(true);
  // A fresh query string each time the page opens, so the phone never shows a saved older copy of the site.
  const [stamp] = useState(() => Date.now());
  const uri = `${SITE_URL}?t=${stamp}${path ? `#/${path}` : ''}`;
  // The site's avatars only show initials, so those are what its manager colors are looked up by.
  const colors = Object.fromEntries(
    Object.entries(managers).map(([id, m]) => {
      const bg = managerColor(managers, id, c);
      return [initials(m.full || m.name), [bg, textOn(bg), managerPhoto(m) ?? ''] as [string, string, string]];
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
          if (!e.nativeEvent.url.startsWith(SITE_URL)) return;
          try {
            const m = JSON.parse(e.nativeEvent.data) as { open?: string; player?: string; id?: number | null };
            if (m.open != null) openSitePage(m.open);
            else if (season) openPlayer(findPlayer(season, m.player ?? '', m.id));
          } catch {}
        }}
        pullToRefreshEnabled
        onShouldStartLoadWithRequest={(req) => {
          if (req.url.startsWith(SITE_URL) || req.url === 'about:blank') return true;
          Linking.openURL(req.url);
          return false;
        }}
      />
      {loading ? (
        <View style={{ position: 'absolute', top: Space.lg, left: Space.lg, right: Space.lg }}>
          <Skeleton />
        </View>
      ) : null}
    </View>
  );
}
