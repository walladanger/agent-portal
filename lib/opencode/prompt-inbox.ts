import type { FilePartInput, TextPartInput } from './message-types';

export type PromptAttachment = { uri: string; mime?: string; filename?: string };
export type PromptDelivery = 'steer' | 'queue';
export type PromptInput = { sessionID: string; parts: (TextPartInput | FilePartInput)[]; agent?: string; model?: { providerID: string; modelID: string }; system?: string; variant?: string };
export type PendingPrompt = {
  id: string;
  sessionId: string;
  createdAt: number;
  text: string;
  attachments: PromptAttachment[];
  delivery: PromptDelivery;
  state: 'sending' | 'waiting';
};

export type PromptInboxApi = {
  submit: (input: PromptInput, delivery: PromptDelivery) => Promise<PendingPrompt>;
  list: (sessionId: string) => Promise<PendingPrompt[]>;
  cancel: (sessionId: string, promptId: string) => Promise<void>;
};

// Moves one id within an ordered list, returning the same reference when the
// move is out of range or a no-op.
export function movePromptId(ids: string[], from: number, to: number): string[] {
  if (from < 0 || to < 0 || from >= ids.length || to >= ids.length || from === to) {
    return ids;
  }
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

// The native inbox has no reorder endpoint; a waiting prompt rebuilt for
// cancel + resubmit keeps its text, attachment bytes/URIs and delivery mode.
export function promptInputFromPending(prompt: PendingPrompt): PromptInput {
  const parts: (TextPartInput | FilePartInput)[] = [];
  if (prompt.text) parts.push({ type: 'text', text: prompt.text });
  for (const attachment of prompt.attachments) {
    parts.push({
      type: 'file',
      mime: attachment.mime ?? 'application/octet-stream',
      filename: attachment.filename,
      url: attachment.uri,
    });
  }
  return { sessionID: prompt.sessionId, parts };
}
