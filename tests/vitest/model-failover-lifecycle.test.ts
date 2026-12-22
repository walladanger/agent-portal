import { describe, expect, it, vi } from 'vitest';
import { hookRuntime, loadTs } from '../helpers/runtime.mjs';

// The prompt lifecycle retries a rejected submission on the configured backup
// model, but only for provider/usage failures that another model can survive
// and only before the server accepts the prompt.

async function mount(overrides: { preferences?: Record<string, unknown>; submitPrompt?: ReturnType<typeof vi.fn> } = {}) {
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
  const settings = { serverUrl: 'http://server', username: '' };
  const availableModels = [
    { id: 'openai/gpt-4.1-mini', providerID: 'openai', modelID: 'gpt-4.1-mini', label: 'GPT', providerLabel: 'OpenAI', supportsAttachments: true, supportsReasoning: false, variants: [] },
    { id: 'anthropic/claude-sonnet', providerID: 'anthropic', modelID: 'claude-sonnet', label: 'Claude', providerLabel: 'Anthropic', supportsAttachments: true, supportsReasoning: false, variants: [] },
  ];
  const submitPrompt = overrides.submitPrompt ?? vi.fn(async () => {});
  const updateChatPreferences = vi.fn();
  const input = {
    client,
    isCurrentClient: (candidate: object) => candidate === client,
    activeProjectPath: '/repo',
    connectionScope: scopes.getConnectionScope(settings),
    sessions: [{ id: 's', title: 'Health check' }],
    sessionStatuses: {},
    availableModels,
    chatPreferences: {
      ...preferences.defaultChatPreferences,
      providerId: 'openai',
      modelId: 'openai/gpt-4.1-mini',
      backupModelIds: ['anthropic/claude-sonnet'],
      ...overrides.preferences,
    },
    updateChatPreferences,
    settingsRef: { current: settings },
    busyNotificationsRef: { current: new Set() },
    promptSubmissionRef: { current: { active: false } },
    setSelectedDiffMessageBySession: vi.fn(),
    fetchSessions: vi.fn(async () => []),
    refreshSessions: vi.fn(async () => []),
    refreshMessages: vi.fn(async () => []),
    refreshSessionDiff: vi.fn(async () => []),
    refreshSessionTodos: vi.fn(async () => []),
    scheduleSessionRefresh: vi.fn(),
    summarizeSessionTitle: vi.fn(),
    submitPrompt,
  };
  runtime.mount(usePromptLifecycle, input);
  return { runtime, input, submitPrompt, updateChatPreferences };
}

describe('prompt model failover', () => {
  it('retries a usage-limit rejection on the first backup and stores the switch', async () => {
    const submitPrompt = vi.fn()
      .mockRejectedValueOnce(new Error('429 usage limit reached for this model'))
      .mockResolvedValueOnce(undefined);
    const { runtime, updateChatPreferences } = await mount({ submitPrompt });

    expect(await runtime.value.sendPrompt('s', 'Continue the review')).toBe(true);
    expect(submitPrompt).toHaveBeenCalledTimes(2);
    expect(submitPrompt.mock.calls[1][0].model).toEqual({ providerID: 'anthropic', modelID: 'claude-sonnet' });
    expect(updateChatPreferences).toHaveBeenCalledWith({ providerId: 'anthropic', modelId: 'anthropic/claude-sonnet' });
    expect(runtime.value.promptError).toBeUndefined();
  });

  it('does not switch when the user asked to be prompted first', async () => {
    const submitPrompt = vi.fn().mockRejectedValue(new Error('usage limit reached'));
    const { runtime, updateChatPreferences } = await mount({ submitPrompt, preferences: { askBeforeModelSwitch: true } });

    await expect(runtime.value.sendPrompt('s', 'Continue the review')).rejects.toThrow('usage limit');
    await runtime.settle();
    expect(submitPrompt).toHaveBeenCalledTimes(1);
    expect(updateChatPreferences).not.toHaveBeenCalled();
    expect(runtime.value.promptError).toBeDefined();
  });

  it('does not replay a generic network failure on a backup', async () => {
    const submitPrompt = vi.fn().mockRejectedValue(new Error('Network request failed'));
    const { runtime, updateChatPreferences } = await mount({ submitPrompt });

    await expect(runtime.value.sendPrompt('s', 'Continue the review')).rejects.toThrow('Network request failed');
    expect(submitPrompt).toHaveBeenCalledTimes(1);
    expect(updateChatPreferences).not.toHaveBeenCalled();
  });
});
