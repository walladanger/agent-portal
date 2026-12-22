import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from 'react';

import type { TranscriptEntry } from '@/lib/opencode/format';
import type { PendingPrompt, PromptAttachment } from '@/lib/opencode/prompt-inbox';
import { useChat, usePreferences } from '@/providers/opencode-contexts';

type PendingPromptActionsInput = {
  currentSessionId?: string;
  setAttachments: Dispatch<SetStateAction<PromptAttachment[]>>;
  setCopiedMessageId: Dispatch<SetStateAction<string | undefined>>;
  setDraft: Dispatch<SetStateAction<string>>;
  setSendFeedback: Dispatch<SetStateAction<string | undefined>>;
  t: (key: string) => string;
};

// Pending-card and message-menu actions keep their ownership checks together:
// a slow cancel must never move text into another session's composer.
export function usePendingPromptActions({
  currentSessionId,
  setAttachments,
  setCopiedMessageId,
  setDraft,
  setSendFeedback,
  t,
}: PendingPromptActionsInput) {
  const { pendingPromptActions } = useChat();
  const { updateChatPreferences } = usePreferences();
  const currentSessionIdRef = useRef(currentSessionId);

  useEffect(() => {
    currentSessionIdRef.current = currentSessionId;
  }, [currentSessionId]);

  const editPendingPrompt = useCallback(async (prompt: PendingPrompt) => {
    await pendingPromptActions.cancel(prompt.sessionId, prompt.id);
    if (currentSessionIdRef.current !== prompt.sessionId) return;
    setDraft(prompt.text);
    setAttachments(prompt.attachments);
  }, [pendingPromptActions, setAttachments, setDraft]);

  const copyPendingPrompt = useCallback(async (prompt: PendingPrompt) => {
    await Clipboard.setStringAsync(prompt.text);
    setCopiedMessageId('__pending__');
  }, [setCopiedMessageId]);

  const reorderPrompts = useCallback(async (sessionId: string, orderedIds: string[]) => {
    try {
      await pendingPromptActions.reorder(sessionId, orderedIds);
    } catch (error) {
      const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' ? error.message : undefined;
      setSendFeedback(message || t('chat:view.couldNotReorderPending'));
    }
  }, [pendingPromptActions, setSendFeedback, t]);

  const editMessage = useCallback((entry: TranscriptEntry) => {
    if (entry.role !== 'user') return;
    setDraft(entry.text);
    setAttachments(entry.details
      .filter((detail) => detail.kind === 'file')
      .map((detail) => ({ uri: detail.uri || '', mime: detail.mime, filename: detail.filename || detail.label })));
  }, [setAttachments, setDraft]);

  const turnOffQueueing = useCallback(() => {
    updateChatPreferences({ promptDelivery: 'steer' });
  }, [updateChatPreferences]);

  return useMemo(
    () => ({ copyPendingPrompt, editMessage, editPendingPrompt, reorderPrompts, turnOffQueueing }),
    [copyPendingPrompt, editMessage, editPendingPrompt, reorderPrompts, turnOffQueueing],
  );
}
