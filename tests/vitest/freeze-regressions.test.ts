import { describe, expect, it, vi } from 'vitest';
import { deferred, hookRuntime, loadTs } from '../helpers/runtime.mjs';

// issue #35 regressions: Android chat freezes and delayed replies.
//
// The prompt lifecycle must treat admission as the user-visible send boundary:
// the composer and the submission lock were held until every post-admission
// read (sessions, transcript, diff, todos, title) settled, so one slow or
// stalled read made an admitted prompt look like a frozen app. The realtime
// reconcile guard must not be stranded by a single non-settling refresh, or
// every later safety poll and the queued full rebuild waits on the stuck pass
// and the finished turn surfaces minutes late.

async function mountPromptLifecycle() {
  const runtime = hookRuntime();
  const notifications = {
    clearPendingTaskFinishedNotification: vi.fn(async () => true),
    listPendingTaskFinishedNotifications: async () => [],
    notifyTaskFinished: vi.fn(),
    trackPendingTaskFinishedNotification: vi.fn(async () => {}),
  };
  const preferences = await loadTs('providers/opencode-preferences.ts');
  const models = await loadTs('providers/opencode-model-selection.ts', { '@/providers/opencode-preferences': preferences });
  const failover = await loadTs('providers/model-failover.ts');
  const scopes = await loadTs('lib/connection-scope.ts', { 'base-64': { encode: (value: string) => Buffer.from(value, 'binary').toString('base64') } });
  const { usePromptLifecycle } = await loadTs('providers/use-prompt-lifecycle.ts', {
    react: runtime.react,
    '@/providers/services/session-service': { interruptSession: async () => {}, readSessionSettlement: async () => ({ state: 'finished' }) },
    '@/lib/notification-pending': { pendingNotificationKey: (scope: string, id: string) => `${scope}:${id}` },
    '@/lib/notifications': notifications,
    '@/providers/opencode-preferences': preferences,
    '@/providers/opencode-model-selection': models,
    '@/providers/model-failover': failover,
    '@/lib/connection-scope': scopes,
  });
  const client = {};
  const currentClient = { current: client };
  const submission = { current: { active: false } };
  const settings = { serverUrl: 'http://server', username: '' };
  const input = {
    client,
    isCurrentClient: (candidate: object) => candidate === currentClient.current,
    activeProjectPath: '/repo',
    connectionScope: scopes.getConnectionScope(settings),
    sessions: [{ id: 's', title: 'Health check' }],
    sessionStatuses: {},
    availableModels: [],
    chatPreferences: preferences.defaultChatPreferences,
    settingsRef: { current: settings },
    busyNotificationsRef: { current: new Set() },
    promptSubmissionRef: submission,
    setSelectedDiffMessageBySession: vi.fn(),
    fetchSessions: vi.fn(async () => []),
    refreshSessions: vi.fn(async () => []),
    refreshMessages: vi.fn(async () => []),
    refreshSessionDiff: vi.fn(async () => []),
    refreshSessionTodos: vi.fn(async () => []),
    scheduleSessionRefresh: vi.fn(),
    summarizeSessionTitle: vi.fn(),
    submitPrompt: vi.fn(async () => {}),
    updateChatPreferences: vi.fn(),
  };
  runtime.mount(usePromptLifecycle, input);
  return { runtime, input, submission, currentClient };
}

describe('post-admission composer release (issue #35)', () => {
  it('releases the composer and submission lock at admission while the post-admission reads stay pending', async () => {
    const { runtime, input, submission } = await mountPromptLifecycle();
    const admission = deferred();
    const sessions = deferred();
    const messages = deferred();
    const diff = deferred();
    const todos = deferred();
    const summarize = deferred();
    input.submitPrompt = vi.fn(() => admission.promise);
    input.fetchSessions = vi.fn(() => sessions.promise);
    input.refreshMessages = vi.fn(() => messages.promise);
    input.refreshSessionDiff = vi.fn(() => diff.promise);
    input.refreshSessionTodos = vi.fn(() => todos.promise);
    input.summarizeSessionTitle = vi.fn(() => summarize.promise);
    runtime.update(input);

    const send = runtime.value.sendPrompt('s', 'Health check prompt');
    await runtime.settle();
    expect(runtime.value.sendingState.active).toBe(true);

    // Admission resolves; every post-admission read is still pending. The send
    // must complete (the prompt was accepted) and the UI must be released
    // instead of waiting on the reads.
    admission.resolve();
    expect(await send).toBe(true);
    await runtime.settle();
    expect(runtime.value.sendingState.active).toBe(false);
    expect(submission.current.active).toBe(false);
    expect(runtime.value.promptError).toBeUndefined();

    // The reads still land and a failed one must not resurface as a prompt
    // failure or re-lock the composer.
    sessions.resolve([]);
    messages.resolve([]);
    diff.resolve([]);
    todos.resolve([]);
    summarize.resolve(undefined);
    await runtime.settle();
    expect(input.fetchSessions).toHaveBeenCalled();
    expect(input.refreshMessages).toHaveBeenCalled();
    expect(input.refreshSessionDiff).toHaveBeenCalled();
    expect(input.refreshSessionTodos).toHaveBeenCalled();
    expect(runtime.value.promptError).toBeUndefined();
    expect(runtime.value.sendingState.active).toBe(false);
    runtime.unmount();
  });

  it('keeps a failed post-admission refresh out of the prompt result and re-schedules the safety refresh', async () => {
    const { runtime, input } = await mountPromptLifecycle();
    input.fetchSessions = async () => {
      throw new Error('tunnel dropped mid-read');
    };
    input.summarizeSessionTitle = vi.fn(async () => undefined);
    runtime.update(input);

    const send = runtime.value.sendPrompt('s', 'Health check prompt');
    await runtime.settle();
    expect(await send).toBe(true);
    await runtime.settle();
    expect(runtime.value.promptError).toBeUndefined();
    expect(runtime.value.sendingState.active).toBe(false);
    expect(input.summarizeSessionTitle).not.toHaveBeenCalled();
    // Admission scheduled the 5s safety refresh; the failed read re-schedules
    // the 1s fallback instead of surfacing the error.
    expect(input.scheduleSessionRefresh).toHaveBeenCalledWith('s', expect.objectContaining({ delayMs: 5000 }));
    expect(input.scheduleSessionRefresh).toHaveBeenCalledWith('s', expect.objectContaining({ delayMs: 1000 }));
    runtime.unmount();
  });
});

function openEventStream() {
  const queue: unknown[] = [];
  let wake: (() => void) | undefined;
  const iterable = (async function* () {
    for (;;) {
      while (queue.length > 0) {
        yield queue.shift();
      }
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
    }
  })();
  return {
    iterable,
    push(envelope: unknown) {
      queue.push(envelope);
      wake?.();
      wake = undefined;
    },
  };
}

async function mountRealtime(timing: Record<string, unknown>) {
  const runtime = hookRuntime();
  const appStateListeners: ((state: string) => void)[] = [];
  const stream = openEventStream();
  const subscribe = vi.fn(() => stream.iterable);
  const { useOpencodeRealtime, boundRefresh } = await loadTs('providers/use-opencode-realtime.ts', {
    react: runtime.react,
    'react-native': {
      AppState: {
        currentState: 'active',
        addEventListener: (_name: string, listener: (state: string) => void) => {
          appStateListeners.push(listener);
          return { remove() {} };
        },
      },
    },
    '@/providers/realtime-timing': timing,
    '@/lib/opencode/events': { subscribeEvents: vi.fn() },
    '@/lib/opencode/client/errors': { classifyConnectionFailure: () => 'other', isAuthConnectionFailure: () => false },
  });
  return { runtime, appStateListeners, stream, subscribe, useOpencodeRealtime, boundRefresh };
}

describe('realtime reconcile guard (issue #35)', () => {
  it('bounds a stuck refresh, keeps its late settlement, and fails fast refreshes through', async () => {
    const timing = await loadTs('providers/realtime-timing.ts', {}, { process: { env: { EXPO_PUBLIC_E2E_MODE: '1' } } });
    const { boundRefresh } = await mountRealtime(timing);
    const stuck = deferred();
    let settled = false;
    const started = Date.now();
    const raced = await boundRefresh(stuck.promise.then(() => {
      settled = true;
    }), 100);
    expect(raced).toBeUndefined();
    expect(Date.now() - started).toBeLessThan(2_000);
    expect(settled).toBe(false);
    stuck.resolve();
    await Promise.resolve();
    expect(settled).toBe(true);

    expect(await boundRefresh(Promise.resolve('done'), 10_000)).toBe('done');
    await expect(boundRefresh(Promise.reject(new Error('refresh failed')), 10_000)).rejects.toThrow('refresh failed');
    expect(await boundRefresh(undefined, 10_000)).toBeUndefined();
  });

  it('releases the in-flight guard when one refresh stays stuck so a later safety pass still runs', async () => {
    const timing = await loadTs('providers/realtime-timing.ts', {}, { process: { env: { EXPO_PUBLIC_E2E_MODE: '1' } } });
    const { runtime, appStateListeners, stream, useOpencodeRealtime } = await mountRealtime(timing);
    const boundMs = (timing as { RECONCILE_REFRESH_BOUND_MS: number }).RECONCILE_REFRESH_BOUND_MS;
    const diffStuck = deferred();
    let lateSettlement = false;
    const refreshSessions = vi.fn(async () => {});
    const input = {
      catalogClient: {},
      activeProjectPath: '/repo',
      connected: true,
      busy: true,
      currentSessionId: 's',
      subscribe: vi.fn(() => stream.iterable),
      onEvent: vi.fn(),
      refreshSessions,
      refreshPendingInteractions: vi.fn(async () => {}),
      refreshMessages: vi.fn(async () => []),
      refreshSessionDiff: () => diffStuck.promise.then(() => {
        lateSettlement = true;
      }),
      refreshSessionTodos: vi.fn(async () => []),
    };
    runtime.mount(useOpencodeRealtime, input);

    // The first envelope starts the authoritative pass; it stalls on the diff read.
    stream.push({ type: 'message.updated' });
    await runtime.settle();
    expect(refreshSessions).toHaveBeenCalledTimes(1);

    // While the pass is in flight a foreground re-assert coalesces into it.
    appStateListeners.at(-1)?.('active');
    await runtime.settle();
    expect(refreshSessions).toHaveBeenCalledTimes(1);

    // The pass bound expires; the guard must release even though the diff read
    // is still pending, so the next safety pass can actually run.
    await new Promise((resolve) => setTimeout(resolve, boundMs + 300));
    appStateListeners.at(-1)?.('active');
    await runtime.settle();
    expect(refreshSessions).toHaveBeenCalledTimes(2);
    expect(refreshSessions).toHaveBeenLastCalledWith(true);

    // The stuck read still settles late and keeps its state update.
    diffStuck.resolve();
    await runtime.settle();
    expect(lateSettlement).toBe(true);
    runtime.unmount();
  });
});
