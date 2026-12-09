import { useEffect, useState } from 'react';

import type { TranscriptEntry } from '@/lib/opencode/format';

export type GenerationRate = {
  outputTokens: number;
  tokensPerSecond: number;
  /** True while the reply is still streaming and the rate is an estimate. */
  live: boolean;
};

// Rough English/code mix; only used for the in-flight estimate. Completed turns
// switch to the exact token count reported by the server.
const CHARS_PER_TOKEN = 4;
// Ignore windows this short: a couple of deltas would produce a wild rate.
const MIN_WINDOW_MS = 500;
const LIVE_TICK_MS = 1000;

type Track = {
  id: string;
  /** Observed time of the first streamed delta (0 = not seen yet). */
  firstAt: number;
  /** Observed time of the newest streamed delta. */
  lastAt: number;
  lastLength: number;
  /** Text length the first time this card saw the message. */
  mountedLength: number;
};

export function formatRate(value: number) {
  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value >= 100 ? String(Math.round(value)) : value.toFixed(1);
}

function deriveRate(entry: TranscriptEntry, track: Track | null): GenerationRate | undefined {
  const state = track && track.id === entry.id ? track : null;

  if (entry.generation) {
    // Only use the observed window when this card watched the reply from the
    // start; otherwise fall back to the server-derived window.
    if (state && state.mountedLength === 0 && state.firstAt > 0) {
      const windowMs = state.lastAt - state.firstAt;
      if (windowMs >= MIN_WINDOW_MS) {
        return { live: false, outputTokens: entry.generation.outputTokens, tokensPerSecond: entry.generation.outputTokens / (windowMs / 1000) };
      }
    }
    return { live: false, outputTokens: entry.generation.outputTokens, tokensPerSecond: entry.generation.tokensPerSecond };
  }

  if (entry.role !== 'assistant' || entry.text.length === 0) {
    return undefined;
  }

  const windowMs = state ? state.lastAt - state.firstAt : 0;
  const estimatedTokens = Math.round(entry.text.length / CHARS_PER_TOKEN);
  if (!state || state.firstAt <= 0 || windowMs < MIN_WINDOW_MS || estimatedTokens <= 0) {
    return undefined;
  }
  return { live: true, outputTokens: estimatedTokens, tokensPerSecond: estimatedTokens / (windowMs / 1000) };
}

/**
 * Measures decode throughput from the deltas this device actually saw. The
 * window runs from the first streamed delta to the last one, so prompt prefill
 * is excluded. Until the server reports exact tokens (`entry.generation`) the
 * rate is estimated from text length and flagged `live`.
 */
export function useGenerationRate(entry: TranscriptEntry): GenerationRate | undefined {
  const [track, setTrack] = useState<Track | null>(null);
  const [, setTick] = useState(0);
  const streaming = entry.role === 'assistant' && !entry.generation && entry.text.length > 0;

  useEffect(() => {
    const now = Date.now();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the window has to be observed from streamed deltas; there is no render-time equivalent.
    setTrack((prev) => {
      if (!prev || prev.id !== entry.id) {
        return {
          id: entry.id,
          // An empty message mounts before the first delta; start the window when
          // one actually arrives so prefill latency is excluded.
          firstAt: entry.generation || entry.text.length === 0 ? 0 : now,
          lastAt: now,
          lastLength: entry.text.length,
          mountedLength: entry.text.length,
        };
      }
      if (entry.text.length > prev.lastLength) {
        return { ...prev, firstAt: prev.firstAt || now, lastAt: now, lastLength: entry.text.length };
      }
      if (entry.text.length < prev.lastLength) {
        // Compaction or a replayed fetch rewrote the text; stop trusting the window.
        return { ...prev, firstAt: 0, lastLength: entry.text.length, mountedLength: entry.text.length };
      }
      return prev;
    });
  }, [entry.generation, entry.id, entry.text]);

  // Keep the live figure advancing while deltas are sparse.
  useEffect(() => {
    if (!streaming) {
      return undefined;
    }
    const timer = setInterval(() => setTick((value) => value + 1), LIVE_TICK_MS);
    return () => clearInterval(timer);
  }, [streaming]);

  return deriveRate(entry, track);
}
