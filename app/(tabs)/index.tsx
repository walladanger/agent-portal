import { useEffect } from 'react';

import { ChatView } from '@/components/chat/chat-view';
import { useChat, useConnection, useCurrentSession, useOnboarding, useProjects } from '@/providers/opencode-contexts';

/**
 * Startup lands on the chat screen with all of its tools (composer, + options,
 * model and agent chips, chats list and the navigation icons) whether or not a
 * server or project is ready. The empty chat panel explains what is missing and
 * opens the connected computer's files (see components/chat/start-panel.tsx).
 */
export default function ChatLandingScreen() {
  const { activeProject } = useProjects();
  const { connection } = useConnection();
  const { currentSessionId, ensureActiveSession } = useCurrentSession();
  const { isBootstrappingChat } = useChat();
  const { isHydrated } = useOnboarding();

  useEffect(() => {
    if (!isHydrated || !activeProject || connection.status !== 'connected' || isBootstrappingChat || currentSessionId) {
      return;
    }

    void ensureActiveSession();
  }, [activeProject, connection.status, currentSessionId, ensureActiveSession, isBootstrappingChat, isHydrated]);

  return <ChatView />;
}
