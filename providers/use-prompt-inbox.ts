import { useCallback, useRef, useState } from 'react';

import type { ScopedOpencodeClient } from '@/lib/opencode/client';
import type { SessionMessageRecord } from '@/lib/opencode/format';
import { promptInputFromPending, type PendingPrompt, type PromptDelivery, type PromptInput } from '@/lib/opencode/prompt-inbox';
import type { TranscriptRefreshMode } from '@/providers/opencode-provider-types';
import { getSessionInbox } from '@/providers/services/session-service';

const EMPTY_PROMPTS: Record<string, PendingPrompt[]> = {};

export function usePromptInbox({ client, isCurrentClient, refreshMessages: readMessages }: {
  client: ScopedOpencodeClient;
  isCurrentClient: (candidate: object) => boolean;
  refreshMessages: (sessionId: string, silent?: boolean, options?: { mode?: TranscriptRefreshMode }) => Promise<SessionMessageRecord[]>;
}) {
  const [snapshot, setSnapshot] = useState<{ client: object; prompts: Record<string, PendingPrompt[]> }>({ client, prompts: {} });
  const revisions = useRef<Record<string, number>>({});
  const reordering = useRef<Record<string, boolean>>({});
  const counter = useRef(0);
  const pendingPromptsBySession = snapshot.client === client ? snapshot.prompts : EMPTY_PROMPTS;

  const update = useCallback((sessionId: string, change: (previous: PendingPrompt[]) => PendingPrompt[]) => {
    if (!isCurrentClient(client)) return;
    setSnapshot((current) => {
      const prompts = current.client === client ? current.prompts : {};
      return { client, prompts: { ...prompts, [sessionId]: change(prompts[sessionId] ?? []) } };
    });
  }, [client, isCurrentClient]);

  const refreshMessages = useCallback(async (sessionId: string, silent = false, options?: { mode?: TranscriptRefreshMode }) => {
    if (!client.promptInbox) return readMessages(sessionId, silent, options);
    const revision = (revisions.current[sessionId] ?? 0) + 1;
    revisions.current[sessionId] = revision;
    // Read the inbox first: a delivery committed between reads will already be
    // in the following transcript snapshot. Failed inbox reads retain the stack.
    const pending = await getSessionInbox(client, sessionId).catch(() => undefined);
    const records = await readMessages(sessionId, silent, options);
    if (pending && revisions.current[sessionId] === revision && !reordering.current[sessionId]) {
      const delivered = new Set(records.map((record) => record.info.id));
      update(sessionId, (previous) => [
        ...previous.filter((prompt) => prompt.state === 'sending'),
        ...pending.filter((prompt) => !delivered.has(prompt.id)),
      ].sort((a, b) => a.createdAt - b.createdAt));
    }
    return records;
  }, [client, readMessages, update]);

  const submitPrompt = useCallback(async (input: PromptInput, delivery: PromptDelivery) => {
    if (!client.promptInbox) {
      if (!client.compatibility) throw new Error('Prompt admission is unavailable.');
      await client.compatibility.session.promptAsync(input);
      return;
    }
    const sessionId = input.sessionID;
    const id = `sending-${++counter.current}`;
    const prompt: PendingPrompt = {
      id, sessionId, createdAt: Date.now(), delivery, state: 'sending',
      text: (input.parts ?? []).filter((part) => part.type === 'text').map((part) => part.text).join('\n\n'),
      attachments: (input.parts ?? []).filter((part) => part.type === 'file').map((part) => ({ uri: part.url, mime: part.mime, filename: part.filename })),
    };
    update(sessionId, (previous) => [...previous, prompt]);
    try {
      const admitted = await client.promptInbox.submit(input, delivery);
      revisions.current[sessionId] = (revisions.current[sessionId] ?? 0) + 1;
      update(sessionId, (previous) => [...previous.filter((item) => item.id !== id && item.id !== admitted.id), admitted]);
    } catch (error) {
      update(sessionId, (previous) => previous.filter((item) => item.id !== id));
      throw error;
    }
  }, [client, update]);

  const cancelPrompt = useCallback(async (sessionId: string, promptId: string) => {
    if (!client.promptInbox) {
      throw new Error('Prompt cancellation is unavailable.');
    }
    await client.promptInbox.cancel(sessionId, promptId);
    if (!isCurrentClient(client)) return;
    update(sessionId, (previous) => previous.filter((prompt) => prompt.id !== promptId));
  }, [client, isCurrentClient, update]);

  // Native inboxes are FIFO without a reorder operation. Re-admitting a
  // canceled prompt appends it to the tail, so move the waiting suffix from
  // the first changed position through the end; untouched prefix prompts keep
  // their server admission state.
  const reorderPrompts = useCallback(async (sessionId: string, orderedIds: string[]) => {
    if (!client.promptInbox) {
      throw new Error('Prompt reordering is unavailable.');
    }
    if (reordering.current[sessionId]) return;
    const inbox = client.promptInbox;
    const current = pendingPromptsBySession[sessionId] ?? [];
    const waiting = current.filter((prompt) => prompt.state === 'waiting');
    if (!waiting.length || !orderedIds.length) return;
    const wanted = new Set(orderedIds);
    const waitingById = new Map(waiting.map((prompt) => [prompt.id, prompt]));
    const orderedWaiting = [
      ...orderedIds.map((id) => waitingById.get(id)).filter((prompt): prompt is PendingPrompt => Boolean(prompt)),
      ...waiting.filter((prompt) => !wanted.has(prompt.id)),
    ];
    let start = 0;
    while (start < waiting.length && waiting[start].id === orderedWaiting[start].id) start += 1;
    if (start === waiting.length) return;
    const affected = waiting.slice(start);
    const replacement = orderedWaiting.slice(start);

    let waitingIndex = 0;
    const optimistic = current.map((prompt) => {
      if (prompt.state !== 'waiting') return prompt;
      const next = orderedWaiting[waitingIndex] ?? prompt;
      waitingIndex += 1;
      return next;
    });
    reordering.current[sessionId] = true;
    revisions.current[sessionId] = (revisions.current[sessionId] ?? 0) + 1;
    update(sessionId, () => optimistic);

    const reconcile = async () => {
      const pending = await getSessionInbox(client, sessionId).catch(() => undefined);
      if (!pending || !isCurrentClient(client)) return;
      revisions.current[sessionId] = (revisions.current[sessionId] ?? 0) + 1;
      update(sessionId, (previous) => [
        ...previous.filter((prompt) => prompt.state === 'sending'),
        ...pending,
      ].sort((a, b) => a.createdAt - b.createdAt));
    };

    const admitted: PendingPrompt[] = [];
    try {
      for (const prompt of affected) {
        await inbox.cancel(sessionId, prompt.id);
      }
      for (const prompt of replacement) {
        admitted.push(await inbox.submit(promptInputFromPending(prompt), prompt.delivery));
      }
    } catch (error) {
      // Best effort: remove any replacement accepted before the failure and the
      // remaining originals, then re-admit the original suffix in order.
      for (const prompt of affected) {
        await inbox.cancel(sessionId, prompt.id).catch(() => undefined);
      }
      for (const prompt of admitted) {
        await inbox.cancel(sessionId, prompt.id).catch(() => undefined);
      }
      for (const prompt of affected) {
        await inbox.submit(promptInputFromPending(prompt), prompt.delivery).catch(() => undefined);
      }
      reordering.current[sessionId] = false;
      revisions.current[sessionId] = (revisions.current[sessionId] ?? 0) + 1;
      update(sessionId, () => current);
      await reconcile();
      throw error;
    }

    const admittedByOriginal = new Map(replacement.map((prompt, index) => [prompt.id, admitted[index]]));
    reordering.current[sessionId] = false;
    revisions.current[sessionId] = (revisions.current[sessionId] ?? 0) + 1;
    update(sessionId, (previous) => previous.map((prompt) => admittedByOriginal.get(prompt.id) ?? prompt));
  }, [client, isCurrentClient, pendingPromptsBySession, update]);

  return { pendingPromptsBySession, refreshMessages, submitPrompt, cancelPrompt, reorderPrompts };
}
