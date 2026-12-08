import type { GatewayErrorCode } from '@/lib/local-ai/types';

export type LocalAiConnectionPhase =
  | 'unpaired'
  | 'connecting'
  | 'live'
  | 'stale'
  | 'reconnecting'
  | 'revoked'
  | 'auth_error'
  | 'offline';

export const LOCAL_AI_POLL_INTERVAL_MS = 10_000;
export const LOCAL_AI_STALE_AFTER_MS = 30_000;
export const LOCAL_AI_BACKOFF_STEPS_MS = [2_000, 5_000, 12_000, 25_000, 45_000] as const;

export type LocalAiLifecycleState = {
  phase: LocalAiConnectionPhase;
  consecutiveFailures: number;
  lastSuccessAt?: number;
  lastAttemptAt?: number;
  lastErrorCode?: GatewayErrorCode;
  lastErrorMessage?: string;
  nextRetryDelayMs?: number;
};

export function createInitialLifecycleState(paired: boolean): LocalAiLifecycleState {
  return {
    phase: paired ? 'connecting' : 'unpaired',
    consecutiveFailures: 0,
  };
}

/** Computes bounded exponential backoff delay (ms); returns undefined for non-retryable auth/revocation errors. */
export function computeReconnectBackoffMs(failureCount: number, errorCode?: GatewayErrorCode): number | undefined {
  if (
    errorCode === 'unauthorized' ||
    errorCode === 'forbidden_scope' ||
    errorCode === 'revoked' ||
    errorCode === 'access_blocked' ||
    errorCode === 'tls'
  ) {
    return undefined;
  }
  const index = Math.max(0, Math.min(LOCAL_AI_BACKOFF_STEPS_MS.length - 1, failureCount - 1));
  return LOCAL_AI_BACKOFF_STEPS_MS[index];
}

export function reducePollSuccess(prev: LocalAiLifecycleState, nowMs: number): LocalAiLifecycleState {
  return {
    phase: 'live',
    consecutiveFailures: 0,
    lastSuccessAt: nowMs,
    lastAttemptAt: nowMs,
    lastErrorCode: undefined,
    lastErrorMessage: undefined,
    nextRetryDelayMs: undefined,
  };
}

export function reducePollFailure(
  prev: LocalAiLifecycleState,
  errorCode: GatewayErrorCode,
  errorMessage: string,
  nowMs: number,
): LocalAiLifecycleState {
  const failures = prev.consecutiveFailures + 1;
  const nextRetryDelayMs = computeReconnectBackoffMs(failures, errorCode);

  if (errorCode === 'revoked') {
    return {
      ...prev,
      phase: 'revoked',
      consecutiveFailures: failures,
      lastAttemptAt: nowMs,
      lastErrorCode: errorCode,
      lastErrorMessage: errorMessage,
      nextRetryDelayMs: undefined,
    };
  }

  if (errorCode === 'unauthorized' || errorCode === 'forbidden_scope' || errorCode === 'access_blocked') {
    return {
      ...prev,
      phase: 'auth_error',
      consecutiveFailures: failures,
      lastAttemptAt: nowMs,
      lastErrorCode: errorCode,
      lastErrorMessage: errorMessage,
      nextRetryDelayMs: undefined,
    };
  }

  const hasRecentSnapshot =
    prev.lastSuccessAt !== undefined && nowMs - prev.lastSuccessAt < LOCAL_AI_STALE_AFTER_MS * 2;
  return {
    ...prev,
    phase: hasRecentSnapshot ? 'reconnecting' : 'offline',
    consecutiveFailures: failures,
    lastAttemptAt: nowMs,
    lastErrorCode: errorCode,
    lastErrorMessage: errorMessage,
    nextRetryDelayMs,
  };
}

/** Marks a live snapshot as stale when age exceeds threshold without fabricating fresh data. */
export function evaluateStaleness(state: LocalAiLifecycleState, nowMs: number): LocalAiLifecycleState {
  if (state.phase === 'live' && state.lastSuccessAt !== undefined && nowMs - state.lastSuccessAt >= LOCAL_AI_STALE_AFTER_MS) {
    return { ...state, phase: 'stale' };
  }
  return state;
}

/** Only the current authenticated connection may use its most recent live snapshot. */
export function isCurrentLiveSnapshot(snapshotKey: string, connectionKey: string, phase: LocalAiConnectionPhase): boolean {
  return Boolean(snapshotKey && snapshotKey === connectionKey && phase === 'live');
}

export function hasCurrentScope(snapshotKey: string, connectionKey: string, phase: LocalAiConnectionPhase, scopes: string[], required: string): boolean {
  return isCurrentLiveSnapshot(snapshotKey, connectionKey, phase) && scopes.includes(required);
}

/** A connection change invalidates outstanding reads, even when the same host is selected again. */
export function createPollGate() {
  let pending: symbol | undefined;
  return {
    begin() {
      if (pending) return undefined;
      pending = Symbol();
      return pending;
    },
    owns(ticket: symbol) { return pending === ticket; },
    release(ticket: symbol) { if (pending === ticket) pending = undefined; },
    invalidate() { pending = undefined; },
  };
}
