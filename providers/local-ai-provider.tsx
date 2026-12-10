import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { getConnectionScope } from '@/lib/connection-scope';
import { createActionGate } from '@/lib/local-ai/action-gate';
import { LocalAiGatewayClient, resolveGatewayBaseUrl } from '@/lib/local-ai/client';
import { inspectGatewayEndpoint, redactSecretsInText, type EndpointSecuritySummary } from '@/lib/local-ai/redact';
import { getLocalAiGatewayToken, revokeLocalAiGatewayToken, saveLocalAiGatewayToken } from '@/lib/local-ai/secrets';
import {
  DEFAULT_LOCAL_AI_PREFERENCES,
  LocalAiGatewayError,
  type AssignAgentModelRequest,
  type GatewayReceipt,
  type LocalAiConnectionPreferences,
  type LocalAiProviderId,
  type ModelLifecycleRequest,
  type SubmitAgentTaskRequest,
} from '@/lib/local-ai/types';
import { deriveLocalAiDashboard, initialConnectionReadings, type LocalAiDashboardViewModel } from '@/providers/local-ai-dashboard';
import {
  createInitialLifecycleState,
  createPollGate,
  evaluateStaleness,
  isCurrentLiveSnapshot,
  hasCurrentScope,
  LOCAL_AI_POLL_INTERVAL_MS,
  reducePollFailure,
  reducePollSuccess,
  type LocalAiLifecycleState,
} from '@/providers/local-ai-lifecycle';
import { useConnection } from '@/providers/opencode-contexts';
import { buildUnpairedFixtureBundle, type LocalAiBundleSnapshot } from '@/providers/services/local-ai-fixtures';
import {
  fetchLocalAiSnapshotBundle,
  loadLocalAiPreferences,
  saveLocalAiPreferences,
  sanitizeLocalAiPreferences,
} from '@/providers/services/local-ai-service';

export type LocalAiManagerValue = {
  bundle: LocalAiBundleSnapshot;
  lifecycle: LocalAiLifecycleState;
  dashboard: LocalAiDashboardViewModel;
  preferences: LocalAiConnectionPreferences;
  resolvedRoute: { url: string; route: 'tailscale' | 'cloudflare' | 'opencode_remote' | 'lan' | 'none' };
  endpointSecurity: EndpointSecuritySummary;
  hasCustomGatewayToken: boolean;
  snapshotCurrent: boolean;
  isRefreshing: boolean;
  isMutating: boolean;
  receipts: GatewayReceipt[];
  actionError?: string;
  clearActionError: () => void;
  setActiveMonitor: (active: boolean) => void;
  refreshNow: () => Promise<void>;
  updatePreferences: (patch: Partial<LocalAiConnectionPreferences>) => Promise<void>;
  saveGatewayToken: (token: string) => Promise<void>;
  revokeDeviceToken: () => Promise<void>;
  buildRedactedDiagnostics: () => string;
  loadModel: (provider: LocalAiProviderId, payload: ModelLifecycleRequest) => Promise<GatewayReceipt>;
  unloadModel: (provider: LocalAiProviderId, modelId: string, confirmed?: boolean) => Promise<GatewayReceipt>;
  pullModel: (provider: LocalAiProviderId, payload: ModelLifecycleRequest) => Promise<GatewayReceipt>;
  cancelOperation: (operationId: string, providerId: LocalAiProviderId, action?: 'cancel' | 'pause') => Promise<GatewayReceipt>;
  assignAgentModel: (agentId: string, payload: AssignAgentModelRequest) => Promise<GatewayReceipt>;
  submitAgentTask: (agent: 'opencode' | 'openbot', payload: SubmitAgentTaskRequest) => Promise<GatewayReceipt>;
  cancelOpencodeTask: (taskId: string) => Promise<GatewayReceipt>;
};

const LocalAiContext = createContext<LocalAiManagerValue | null>(null);

export function LocalAiProvider({ children }: PropsWithChildren) {
  const { settings } = useConnection();
  const [preferences, setPreferences] = useState<LocalAiConnectionPreferences>(DEFAULT_LOCAL_AI_PREFERENCES);
  const [customToken, setCustomToken] = useState('');
  const [tokenScope, setTokenScope] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const [activeMonitor, setActiveMonitor] = useState(false);
  const [bundle, setBundle] = useState<LocalAiBundleSnapshot>(() => buildUnpairedFixtureBundle());
  const [lifecycle, setLifecycle] = useState<LocalAiLifecycleState>(() => createInitialLifecycleState(false));
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [snapshotKey, setSnapshotKey] = useState('');
  const [isMutating, setIsMutating] = useState(false);
  const [receipts, setReceipts] = useState<GatewayReceipt[]>([]);
  const [actionError, setActionError] = useState<string>();

  const resolvedRoute = useMemo(
    () => resolveGatewayBaseUrl(preferences, settings.serverUrl),
    [preferences, settings.serverUrl],
  );
  const scope = useMemo(() => `${getConnectionScope(settings)}|${resolvedRoute.url}`, [settings, resolvedRoute.url]);
  const pairedCredentialToken = useMemo(() => {
    if (!preferences.usePairedCredentials) return '';
    if (resolvedRoute.route !== 'opencode_remote') return '';
    return settings.password.trim();
  }, [preferences.usePairedCredentials, resolvedRoute.route, settings.password]);
  const effectiveToken = useMemo(() => {
    if (tokenScope === scope && customToken.trim()) return customToken.trim();
    if (pairedCredentialToken) return pairedCredentialToken;
    return '';
  }, [customToken, tokenScope, scope, pairedCredentialToken]);

  const isPaired = Boolean(resolvedRoute.url && effectiveToken);
  const endpointSecurity = useMemo(() => inspectGatewayEndpoint(resolvedRoute.url), [resolvedRoute.url]);
  const mutationInFlightRef = useRef(createActionGate());
  const connectionKey = `${scope}|${effectiveToken}`;
  const [pollGate] = useState(createPollGate);
  const [stateKey, setStateKey] = useState(connectionKey);
  if (stateKey !== connectionKey) {
    const initial = initialConnectionReadings(isPaired);
    setStateKey(connectionKey);
    setBundle(initial.bundle);
    setSnapshotKey('');
    setLifecycle(initial.lifecycle);
    setIsRefreshing(false);
  }
  const connectionKeyRef = useRef(connectionKey);
  useLayoutEffect(() => {
    connectionKeyRef.current = connectionKey;
    return () => pollGate.invalidate();
  }, [connectionKey, pollGate]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [loadedPrefs, storedToken] = await Promise.all([
        loadLocalAiPreferences(),
        getLocalAiGatewayToken(scope),
      ]);
      if (cancelled) return;
      setPreferences(loadedPrefs);
      setCustomToken(storedToken);
      setTokenScope(scope);
      setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [scope]);

  useEffect(() => {
    if (!hydrated) return;
    if (!isPaired) {
      setBundle(buildUnpairedFixtureBundle());
      setLifecycle(createInitialLifecycleState(false));
    }
  }, [hydrated, isPaired]);

  const makeClient = useCallback(
    (allowOfflineRead = false) => {
      const onlineForMutations = allowOfflineRead || lifecycle.phase === 'live';
      return new LocalAiGatewayClient({
        baseUrl: resolvedRoute.url,
        bearerToken: effectiveToken,
        isOnline: onlineForMutations && isPaired,
      });
    },
    [effectiveToken, isPaired, lifecycle.phase, resolvedRoute.url],
  );

  const refreshNow = useCallback(async () => {
    if (!isPaired) {
      setBundle(buildUnpairedFixtureBundle());
      setLifecycle(createInitialLifecycleState(false));
      return;
    }
    if (connectionKeyRef.current !== connectionKey) return;
    const ticket = pollGate.begin();
    if (!ticket) return;
    setIsRefreshing(true);
    try {
      const client = new LocalAiGatewayClient({
        baseUrl: resolvedRoute.url,
        bearerToken: effectiveToken,
        isOnline: true,
      });
      const snapshot = await fetchLocalAiSnapshotBundle(client);
      if (!pollGate.owns(ticket)) return;
      setBundle(snapshot);
      setSnapshotKey(connectionKey);
      setLifecycle((prev) => reducePollSuccess(prev, Date.now()));
    } catch (err) {
      if (!pollGate.owns(ticket)) return;
      const gatewayErr =
        err instanceof LocalAiGatewayError
          ? err
          : new LocalAiGatewayError('offline', redactSecretsInText(err instanceof Error ? err.message : 'Refresh failed'));
      setLifecycle((prev) => reducePollFailure(prev, gatewayErr.code, gatewayErr.message, Date.now()));
    } finally {
      if (pollGate.owns(ticket)) {
        pollGate.release(ticket);
        setIsRefreshing(false);
      }
    }
  }, [connectionKey, effectiveToken, isPaired, pollGate, resolvedRoute.url]);

  // Bounded polling & reconnect loop only while the Local AI surface is mounted/active.
  // Closing the app or leaving the screen stops polling while host inference stays running.
  useEffect(() => {
    if (!hydrated || !activeMonitor || !isPaired) return;
    void refreshNow();
  }, [activeMonitor, hydrated, isPaired, refreshNow]);

  useEffect(() => {
    if (!hydrated || !activeMonitor || !isPaired) return;
    const delayMs = lifecycle.nextRetryDelayMs ?? LOCAL_AI_POLL_INTERVAL_MS;
    if (lifecycle.phase === 'revoked' || lifecycle.phase === 'auth_error') return;
    const timer = setTimeout(() => {
      void refreshNow();
    }, delayMs);
    return () => clearTimeout(timer);
  }, [activeMonitor, hydrated, isPaired, lifecycle.lastAttemptAt, lifecycle.nextRetryDelayMs, lifecycle.phase, refreshNow]);

  // Staleness ticker.
  useEffect(() => {
    if (!activeMonitor || !isPaired) return;
    const interval = setInterval(() => {
      setLifecycle((prev) => evaluateStaleness(prev, Date.now()));
    }, 5_000);
    return () => clearInterval(interval);
  }, [activeMonitor, isPaired]);

  // Refresh immediately on Android/iOS foreground app resume.
  useEffect(() => {
    if (!activeMonitor || !isPaired) return;
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        void refreshNow();
      }
    });
    return () => sub.remove();
  }, [activeMonitor, isPaired, refreshNow]);

  const recordReceipt = useCallback((receipt: GatewayReceipt) => {
    setReceipts((prev) => [receipt, ...prev].slice(0, 15));
  }, []);

  const runMutation = useCallback(
    async (requiredScope: 'local_ai:manage' | 'agents:run', fn: (client: LocalAiGatewayClient) => Promise<GatewayReceipt>): Promise<GatewayReceipt> => {
      setActionError(undefined);
      if (!isPaired) {
        const msg = 'Pair or configure an authenticated gateway token before running host actions.';
        setActionError(msg);
        throw new LocalAiGatewayError('unauthorized', msg, 401);
      }
      if (!isCurrentLiveSnapshot(snapshotKey, connectionKey, lifecycle.phase) || connectionKeyRef.current !== connectionKey) {
        const msg =
          lifecycle.phase === 'revoked'
            ? 'Device token was revoked. Re-pair before sending mutations.'
            : 'Gateway is offline. Mutations are never queued silently offline; reconnect and retry.';
        setActionError(msg);
        throw new LocalAiGatewayError(lifecycle.phase === 'revoked' ? 'revoked' : 'offline', msg);
      }
      if (!hasCurrentScope(snapshotKey, connectionKey, lifecycle.phase, bundle.status.scopes, requiredScope)) {
        throw new LocalAiGatewayError('forbidden_scope', `Missing required gateway scope: ${requiredScope}`, 403);
      }
      if (!mutationInFlightRef.current.acquire()) {
        throw new LocalAiGatewayError('conflict', 'An action is already in progress.');
      }
      setIsMutating(true);
      try {
        const client = makeClient(false);
        const receipt = await fn(client);
        if (connectionKeyRef.current !== connectionKey) return receipt;
        recordReceipt(receipt);
        await refreshNow();
        return receipt;
      } catch (err) {
        if (connectionKeyRef.current !== connectionKey) throw err;
        const message = redactSecretsInText(err instanceof Error ? err.message : 'Operation failed');
        setActionError(message);
        if (err instanceof LocalAiGatewayError && (err.code === 'revoked' || err.code === 'unauthorized')) {
          setLifecycle((prev) => reducePollFailure(prev, err.code, err.message, Date.now()));
        }
        throw err;
      } finally {
        mutationInFlightRef.current.release();
        setIsMutating(false);
      }
    },
    [isPaired, lifecycle.phase, snapshotKey, connectionKey, bundle.status.scopes, makeClient, recordReceipt, refreshNow],
  );

  const updatePreferences = useCallback(
    async (patch: Partial<LocalAiConnectionPreferences>) => {
      const next = sanitizeLocalAiPreferences({ ...preferences, ...patch });
      setPreferences(next);
      await saveLocalAiPreferences(next);
    },
    [preferences],
  );

  const handleSaveToken = useCallback(
    async (token: string) => {
      const trimmed = token.trim();
      await saveLocalAiGatewayToken(trimmed, scope);
      setCustomToken(trimmed);
      setTokenScope(scope);
      setActionError(undefined);
    },
    [scope],
  );

  const handleRevokeToken = useCallback(async () => {
    await revokeLocalAiGatewayToken(scope);
    if (connectionKeyRef.current !== connectionKey) return;
    setCustomToken('');
    setBundle(buildUnpairedFixtureBundle());
    setLifecycle(createInitialLifecycleState(false));
  }, [scope, connectionKey]);

  const buildRedactedDiagnostics = useCallback(() => {
    return redactSecretsInText(
      JSON.stringify(
        {
          phase: lifecycle.phase,
          route: resolvedRoute.route,
          endpoint: endpointSecurity.redactedUrl || 'unconfigured',
          tls: endpointSecurity.tlsLabel,
          allowLanFallback: preferences.allowLanFallback,
          hasCustomToken: Boolean(customToken),
          usePairedCredentials: preferences.usePairedCredentials,
          usingPairedCredentials: Boolean(!customToken.trim() && pairedCredentialToken),
          consecutiveFailures: lifecycle.consecutiveFailures,
          lastErrorCode: lifecycle.lastErrorCode ?? null,
          lastError: lifecycle.lastErrorMessage ?? null,
          protocolVersion: bundle.status.protocolVersion,
          providers: bundle.providers.map((p) => ({
            id: p.id,
            availability: p.availability,
            endpoint: p.endpoint ?? null,
            models: p.models.length,
          })),
        },
        null,
        2,
      ),
    );
  }, [bundle.providers, bundle.status.protocolVersion, customToken, endpointSecurity, lifecycle, pairedCredentialToken, preferences, resolvedRoute.route]);

  const value = useMemo<LocalAiManagerValue>(() => {
    return {
      bundle,
      lifecycle,
      dashboard: deriveLocalAiDashboard({ bundle, lifecycle }),
      preferences,
      resolvedRoute,
      endpointSecurity,
      hasCustomGatewayToken: Boolean(customToken),
      snapshotCurrent: isCurrentLiveSnapshot(snapshotKey, connectionKey, lifecycle.phase),
      isRefreshing,
      isMutating,
      receipts,
      actionError,
      clearActionError: () => setActionError(undefined),
      setActiveMonitor,
      refreshNow,
      updatePreferences,
      saveGatewayToken: handleSaveToken,
      revokeDeviceToken: handleRevokeToken,
      buildRedactedDiagnostics,
      loadModel: (provider, payload) => runMutation('local_ai:manage', (client) => client.loadModel(provider, payload)),
      unloadModel: (provider, modelId, confirmed) =>
        runMutation('local_ai:manage', (client) => client.unloadModel(provider, { modelId, confirmed })),
      pullModel: (provider, payload) => runMutation('local_ai:manage', (client) => client.pullModel(provider, payload)),
      cancelOperation: (operationId, providerId, action = 'cancel') =>
        runMutation('local_ai:manage', (client) => client.cancelOperation(operationId, providerId, action)),
      assignAgentModel: (agentId, payload) =>
        runMutation('local_ai:manage', (client) => {
          const provider = bundle.providers.find((entry) => entry.id === payload.provider);
          if (!bundle.status.assignmentsSupported || provider?.availability !== 'online' ||
              !provider.capabilities.load || !provider.models.some((model) =>
                model.id === payload.modelId && (model.status === 'installed' || model.status === 'running'))) {
            throw new LocalAiGatewayError('server_error', 'This model is unavailable for assignment on the current gateway.');
          }
          return client.assignAgentModel(agentId, payload);
        }),
      submitAgentTask: (agent, payload) =>
        runMutation('agents:run', (client) =>
          agent === 'openbot' ? client.submitOpenbotTask(payload) : client.submitOpencodeTask(payload),
        ),
      cancelOpencodeTask: (taskId) => runMutation('agents:run', (client) => client.cancelOpencodeTask(taskId)),
    };
  },
    [
      actionError,
      buildRedactedDiagnostics,
      bundle,
      customToken,
      snapshotKey,
      connectionKey,
      endpointSecurity,
      handleRevokeToken,
      handleSaveToken,
      isMutating,
      isRefreshing,
      lifecycle,
      preferences,
      receipts,
      refreshNow,
      resolvedRoute,
      runMutation,
      updatePreferences,
    ],
  );

  return <LocalAiContext.Provider value={value}>{children}</LocalAiContext.Provider>;
}

export function useLocalAiManager(): LocalAiManagerValue {
  const ctx = useContext(LocalAiContext);
  if (!ctx) {
    throw new Error('useLocalAiManager must be used inside LocalAiProvider.');
  }
  return ctx;
}
