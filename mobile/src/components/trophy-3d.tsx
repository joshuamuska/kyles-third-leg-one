import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';

import type { Art } from '@/components/trophy';
import { TROPHY_3D } from '@/lib/trophy-3d-page';

// The trophy in real 3D, drawn live by a small page inside the app (no internet needed). It handles its own
// dragging, so it turns with the finger at any speed. It's made from images/trophies/app3d.js on the website's
// main branch. Until it reports a trophy as shown (or if the phone can't draw it), the still picture stays up.
export const ROOM = 0.06; // space on every side, so a turned base isn't cut off
export type Shown = { id: string; art: Art; name: string; year: number; intro?: boolean; still?: boolean };

export function Trophy3D({ trophy, onShown }: { trophy: Shown; onShown: (id: string | null) => void }) {
  const web = useRef<ComponentRef<typeof WebView>>(null);
  const frame = useRef<HTMLIFrameElement>(null); // the browser preview
  const [ready, setReady] = useState(false);
  const last = useRef<Shown | null>(null);

  const call = useCallback((fn: 'show' | 'engrave', args: unknown[]) => {
    if (Platform.OS === 'web') frame.current?.contentWindow?.postMessage(JSON.stringify({ call: fn, args }), '*');
    else web.current?.injectJavaScript(`window.${fn}(...${JSON.stringify(args)});true;`);
  }, []);
  const hear = useCallback(
    (data: string) => {
      try {
        const m = JSON.parse(data) as { t?: string; id?: string };
        if (m.t === 'ready') setReady(true);
        else if (m.t === 'shown' && m.id) onShown(m.id);
        else if (m.t === 'failed') onShown(null);
      } catch {}
    },
    [onShown],
  );

  const { id, art, name, year, intro, still } = trophy;
  useEffect(() => {
    if (!ready) return;
    if (last.current?.id === id) {
      if (last.current.name !== name || last.current.year !== year) call('engrave', [name, year]);
    } else call('show', [{ id, art, name, year, intro, still }]);
    last.current = { id, art, name, year };
  }, [ready, id, art, name, year, intro, still, call]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const on = (e: MessageEvent) => typeof e.data === 'string' && hear(e.data);
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, [hear]);

  if (Platform.OS === 'web') return <iframe ref={frame} srcDoc={TROPHY_3D} title="Trophy" style={{ border: 0, width: '100%', height: '100%', background: 'transparent' }} />;
  return (
    <View style={{ flex: 1 }}>
      <WebView
        ref={web}
        source={{ html: TROPHY_3D }}
        originWhitelist={['*']}
        style={{ flex: 1, backgroundColor: 'transparent' }}
        onMessage={(e) => hear(e.nativeEvent.data)}
        // iOS can shut the page down to save memory: show the still picture and start it again.
        onContentProcessDidTerminate={() => {
          onShown(null);
          last.current = null;
          setReady(false);
          web.current?.reload();
        }}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        allowsLinkPreview={false}
        textInteractionEnabled={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
      />
    </View>
  );
}
