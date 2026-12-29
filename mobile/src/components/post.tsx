import { View } from 'react-native';

import { Avatar, T } from '@/components/ui';
import { isGone } from '@/lib/chat';
import { ago, managerColor, managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Space, useColors, useScheme } from '@/lib/theme';
import type { ForumPost } from '@/lib/types';

// A post or reply, on a tint of the manager's own color.
export function PostView({ p, small, lines }: { p: Pick<ForumPost, 'author' | 'body' | 'created_at'>; small?: boolean; lines?: number }) {
  const { managers } = useLeague();
  const c = useColors();
  const tint = managerColor(managers, p.author, c) + (useScheme() === 'dark' ? '38' : '1A');
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Avatar id={p.author} size={small ? 30 : 40} />
      <View style={{ flexShrink: 1, gap: 2, backgroundColor: tint, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 }}>
        <View style={{ flexDirection: 'row', gap: Space.sm, alignItems: 'baseline' }}>
          <T style={{ fontWeight: '700' }}>{managerName(managers, p.author, p.author)}</T>
          <T kind="small" style={{ opacity: 0.8 }}>
            {ago(p.created_at)}
          </T>
        </View>
        <T muted={isGone(p.body)} numberOfLines={lines}>
          {p.body}
        </T>
      </View>
    </View>
  );
}
