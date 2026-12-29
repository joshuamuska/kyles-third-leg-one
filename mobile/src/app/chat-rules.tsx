import { useChat } from '@/lib/chat';
import { names } from '@/components/chat-post';
import { Card, Page, T } from '@/components/ui';
import { managerName } from '@/lib/format';
import { useLeague } from '@/lib/league';

export default function ChatRules() {
  const { moderators } = useChat();
  const { managers } = useLeague();
  const who = names((moderators.length ? moderators : ['josh']).map((m) => managerName(managers, m, m)));
  return (
    <Page refresh={false}>
      <Card>
        <T>• No threats or harassment</T>
        <T>• No slurs or hate speech</T>
        <T>• No sexual content</T>
        <T>• No spam</T>
      </Card>
      <T muted>Hold a post to report it. {who} can remove posts.</T>
    </Page>
  );
}
