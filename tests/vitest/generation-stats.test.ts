import { describe, expect, it, vi } from 'vitest';

import { formatRate } from '@/components/chat/use-generation-rate';
import { toTranscriptEntry } from '@/lib/opencode/format';

vi.mock('@/lib/i18n', () => ({ getFormatLocale: () => 'en' }));

// Generation rate (completed turns): derived from step-finish token counts and
// part start/end times, falling back to the message created/completed span.
// Live streaming estimates live in use-generation-rate.ts; this pins the wire
// derivation that feeds them.

function record(info: Record<string, unknown>, parts: unknown[]) {
  return { info, parts } as never;
}

const assistantInfo = (time: Record<string, number>) => ({ id: 'm1', role: 'assistant', sessionID: 's1', time });

describe('generation stats', () => {
  it('derives tokens and throughput from step-finish counts and the part window', () => {
    const entry = toTranscriptEntry(record(
      assistantInfo({ created: 1000, completed: 9000 }),
      [
        { id: 't1', type: 'text', text: 'hello', time: { start: 2000, end: 5000 } },
        { id: 'f1', type: 'step-finish', tokens: { output: 40, reasoning: 10 } },
      ],
    ));

    expect(entry.generation).toEqual({
      durationMs: 3000,
      outputTokens: 40,
      reasoningTokens: 10,
      tokensPerSecond: 50 / 3,
    });
  });

  it('falls back to the message created/completed span when parts carry no timing', () => {
    const entry = toTranscriptEntry(record(
      assistantInfo({ created: 1000, completed: 5000 }),
      [
        { id: 't1', type: 'text', text: 'hi' },
        { id: 'f1', type: 'step-finish', tokens: { output: 20, reasoning: 0 } },
      ],
    ));

    expect(entry.generation).toMatchObject({ durationMs: 4000, outputTokens: 20, tokensPerSecond: 5 });
  });

  it('omits generation when no tokens or no measurable duration exist', () => {
    expect(toTranscriptEntry(record(assistantInfo({ created: 1000, completed: 5000 }), [
      { id: 't1', type: 'text', text: 'no usage' },
    ])).generation).toBeUndefined();

    expect(toTranscriptEntry(record(assistantInfo({ created: 1000 }), [
      { id: 't1', type: 'text', text: 'still running' },
      { id: 'f1', type: 'step-finish', tokens: { output: 5, reasoning: 0 } },
    ])).generation).toBeUndefined();

    expect(toTranscriptEntry(record({ id: 'u1', role: 'user', sessionID: 's1', time: { created: 1 } }, [
      { id: 't1', type: 'text', text: 'user text' },
    ])).generation).toBeUndefined();
  });

  it('formats rates for the bubble label', () => {
    expect(formatRate(0)).toBeNull();
    expect(formatRate(Number.NaN)).toBeNull();
    expect(formatRate(27.777)).toBe('27.8');
    expect(formatRate(123.4)).toBe('123');
  });
});
