import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deferred, hookRuntime, loadTs } from '../helpers/runtime.mjs';

async function mountActions(options: { currentSessionId?: string } = {}) {
  const runtime = hookRuntime();
  const cancel = vi.fn(async () => undefined);
  const reorder = vi.fn(async () => undefined);
  const updateChatPreferences = vi.fn();
  const setStringAsync = vi.fn(async () => true);
  const setters = {
    setAttachments: vi.fn(),
    setCopiedMessageId: vi.fn(),
    setDraft: vi.fn(),
    setSendFeedback: vi.fn(),
    t: vi.fn((key: string) => key),
  };
  const { usePendingPromptActions } = await loadTs('components/chat/use-pending-prompt-actions.ts', {
    react: runtime.react,
    'expo-clipboard': { setStringAsync },
    '@/providers/opencode-contexts': {
      useChat: () => ({ pendingPromptActions: { cancel, reorder } }),
      usePreferences: () => ({ updateChatPreferences }),
    },
  }, runtime.globals);
  runtime.mount(usePendingPromptActions, { currentSessionId: 's1', ...setters });
  return { runtime, cancel, reorder, updateChatPreferences, setStringAsync, ...setters };
}

const prompt = {
  id: 'p1',
  sessionId: 's1',
  text: 'edit me',
  createdAt: 1,
  attachments: [{ uri: 'file:///notes.txt', mime: 'text/plain', filename: 'notes.txt' }],
  delivery: 'queue' as const,
  state: 'waiting' as const,
};

describe('pending prompt actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('cancels and restores a pending prompt into the current composer', async () => {
    const gate = deferred();
    const mounted = await mountActions();
    mounted.cancel.mockReturnValueOnce(gate.promise as Promise<undefined>);
    const editing = mounted.runtime.value.editPendingPrompt(prompt);
    await Promise.resolve();
    expect(mounted.cancel).toHaveBeenCalledWith('s1', 'p1');
    expect(mounted.setDraft).not.toHaveBeenCalled();
    gate.resolve();
    await editing;
    expect(mounted.setDraft).toHaveBeenCalledWith('edit me');
    expect(mounted.setAttachments).toHaveBeenCalledWith(prompt.attachments);
  });

  it('does not restore text after the session changed or cancellation failed', async () => {
    const gate = deferred();
    const mounted = await mountActions();
    mounted.cancel.mockReturnValueOnce(gate.promise as Promise<undefined>);
    const editing = mounted.runtime.value.editPendingPrompt(prompt);
    mounted.runtime.update({ currentSessionId: 's2' });
    gate.resolve();
    await editing;
    expect(mounted.setDraft).not.toHaveBeenCalled();
    expect(mounted.setAttachments).not.toHaveBeenCalled();

    mounted.cancel.mockRejectedValueOnce(new Error('cancel failed'));
    await expect(mounted.runtime.value.editPendingPrompt(prompt)).rejects.toThrow('cancel failed');
    expect(mounted.setDraft).not.toHaveBeenCalled();
  });

  it('copies a pending prompt and marks the copied notice', async () => {
    const mounted = await mountActions();
    await mounted.runtime.value.copyPendingPrompt(prompt);
    expect(mounted.setStringAsync).toHaveBeenCalledWith('edit me');
    expect(mounted.setCopiedMessageId).toHaveBeenCalledWith('__pending__');
  });

  it('reorders pending prompts and reports failures', async () => {
    const mounted = await mountActions();
    await mounted.runtime.value.reorderPrompts('s1', ['p2', 'p1']);
    expect(mounted.reorder).toHaveBeenCalledWith('s1', ['p2', 'p1']);
    expect(mounted.setSendFeedback).not.toHaveBeenCalled();

    mounted.reorder.mockRejectedValueOnce(new Error('reorder failed'));
    await mounted.runtime.value.reorderPrompts('s1', ['p2', 'p1']);
    expect(mounted.setSendFeedback).toHaveBeenCalledWith('reorder failed');

    mounted.reorder.mockRejectedValueOnce('offline');
    await mounted.runtime.value.reorderPrompts('s1', ['p1', 'p2']);
    expect(mounted.setSendFeedback).toHaveBeenLastCalledWith('chat:view.couldNotReorderPending');
  });

  it('restores user message text and file attachments for editing', async () => {
    const mounted = await mountActions();
    const entry = {
      id: 'm1',
      role: 'user',
      text: 'hello there',
      createdAt: 1,
      details: [
        { id: 'd1', kind: 'file', label: 'Fallback name', body: '', mime: 'text/plain' },
        { id: 'd2', kind: 'file', label: 'Result', body: '', uri: 'file:///result.png', mime: 'image/png', filename: 'result.png' },
        { id: 'd3', kind: 'patch', label: 'diff', body: '' },
      ],
    };
    mounted.runtime.value.editMessage(entry);
    expect(mounted.setDraft).toHaveBeenCalledWith('hello there');
    expect(mounted.setAttachments).toHaveBeenCalledWith([
      { uri: '', mime: 'text/plain', filename: 'Fallback name' },
      { uri: 'file:///result.png', mime: 'image/png', filename: 'result.png' },
    ]);

    mounted.setDraft.mockClear();
    mounted.setAttachments.mockClear();
    mounted.runtime.value.editMessage({ ...entry, role: 'assistant' });
    expect(mounted.setDraft).not.toHaveBeenCalled();
    expect(mounted.setAttachments).not.toHaveBeenCalled();
  });

  it('turns off queueing by switching the prompt delivery preference to steer', async () => {
    const mounted = await mountActions();
    mounted.runtime.value.turnOffQueueing();
    expect(mounted.updateChatPreferences).toHaveBeenCalledWith({ promptDelivery: 'steer' });
  });
});
