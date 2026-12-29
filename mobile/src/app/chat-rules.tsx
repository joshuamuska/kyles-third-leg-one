import { names } from '@/components/chat-post';
import { Card, Page, T } from '@/components/ui';
import { useChat } from '@/lib/chat';
import { CHAT_RULES } from '@/lib/config';
import { managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';

export default function ChatRules() {
  const { moderators } = useChat();
  const { managers } = useLeague();
  const who = names((moderators.length ? moderators : ['josh']).map((m) => managerName(managers, m, m)));
  return (
    <Page refresh={false}>
      <Card>
        {CHAT_RULES.map((r) => (
          <T key={r}>• {r}</T>
        ))}
      </Card>
      <T muted>Hold a post to report it. {who} can remove posts.</T>
    </Page>
  );
}
