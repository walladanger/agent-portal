import type { Message, Part } from '@/lib/opencode/types';

export type SessionMessageRecord = {
  info: Message;
  parts: Part[];
};

export type TranscriptDetail =
  | { id: string; kind: 'reasoning'; label: string; body: string }
  | { id: string; kind: 'tool'; tool: string; command?: string; label: string; body: string; status: string }
  | { id: string; kind: 'patch'; label: string; body: string }
  | { id: string; kind: 'file'; label: string; body: string; uri?: string; mime?: string; filename?: string }
  | { id: string; kind: 'retry'; label: string; body: string }
  | { id: string; kind: 'compaction'; label: string; body: string };

// Generation stats for a completed assistant turn, derived from the message
// timestamps and step token counts. Duration covers prefill too, so the rate is
// throughput for the whole call rather than pure decode speed.
export type TranscriptGeneration = {
  outputTokens: number;
  reasoningTokens: number;
  durationMs: number;
  tokensPerSecond: number;
};

export type TranscriptEntry = {
  id: string;
  role: Message['role'];
  createdAt: number;
  text: string;
  details: TranscriptDetail[];
  error?: string;
  generation?: TranscriptGeneration;
};
