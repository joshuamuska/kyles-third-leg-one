import { View } from 'react-native';

import { Avatar, T } from '@/components/ui';
import { ago, managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';
import { Space } from '@/lib/theme';
import type { ForumPost } from '@/lib/types';

export function PostView({ p, small }: { p: ForumPost; small?: boolean }) {
  const { managers } = useLeague();
  return (
    <View style={{ flexDirection: 'row', gap: Space.md }}>
      <Avatar id={p.author} size={small ? 26 : 34} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', gap: Space.sm, alignItems: 'baseline' }}>
          <T kind="h3" style={small ? { fontSize: 15 } : undefined}>
            {managerName(managers, p.author, p.author)}
          </T>
          <T kind="small" muted>
            {ago(p.created_at)}
          </T>
        </View>
        <T style={small ? { fontSize: 15, lineHeight: 21 } : undefined}>{p.body}</T>
      </View>
    </View>
  );
}
