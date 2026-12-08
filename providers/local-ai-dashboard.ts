import type {
  GatewayAgentSessionSummary,
  LocalAiProviderSnapshot,
} from '@/lib/local-ai/types';
import { createInitialLifecycleState, type LocalAiLifecycleState } from '@/providers/local-ai-lifecycle';
import { buildUnpairedFixtureBundle, type LocalAiBundleSnapshot } from '@/providers/services/local-ai-fixtures';

export function initialConnectionReadings(paired: boolean) {
  return { bundle: buildUnpairedFixtureBundle(), lifecycle: createInitialLifecycleState(paired) };
}

export type LocalAiDashboardTone = 'neutral' | 'success' | 'warning' | 'danger';

export type LocalAiDashboardActiveModel = {
  key: string;
  name: string;
  providerLabel: string;
  quantization?: string;
  contextLength?: number;
};

export type LocalAiDashboardSessionSummary = {
  totalOpencodeSessions?: number;
  activeOpencodeSessions?: number;
  activeOpenbotTasks?: number;
  activeItems: GatewayAgentSessionSummary[];
};

export type LocalAiDashboardViewModel = {
  healthBadge: string;
  healthTone: LocalAiDashboardTone;
  isLive: boolean;
  isStaleOrOffline: boolean;
  staleOrOfflineMessage?: string;
  lastReportedAt?: string;
  ramRatio?: number;
  aggregateVramRatio?: number;
  activeModelCount: number;
  activeModels: LocalAiDashboardActiveModel[];
  sessions: LocalAiDashboardSessionSummary;
};

function clampRatio(used: number | undefined, total: number | undefined): number | undefined {
  if (used === undefined || total === undefined || !Number.isFinite(used) || !Number.isFinite(total) || total <= 0) {
    return undefined;
  }
  return Math.max(0, Math.min(1, used / total));
}

function deriveActiveModels(
  providers: LocalAiProviderSnapshot[],
  gpuModelNames: string[],
  isFixturePreview: boolean,
): LocalAiDashboardActiveModel[] {
  if (isFixturePreview) return [];
  const seen = new Set<string>();
  const models: LocalAiDashboardActiveModel[] = [];

  for (const provider of providers) {
    for (const model of provider.models) {
      if (model.status !== 'running') continue;
      const key = `${provider.id}:${model.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      models.push({
        key,
        name: model.name || model.id,
        providerLabel: provider.label,
        quantization: model.quantization,
        contextLength: model.contextLength,
      });
    }
  }

  const knownNames = new Set(models.map((item) => item.name.toLowerCase()));
  for (const name of gpuModelNames) {
    const trimmed = name.trim();
    if (!trimmed || knownNames.has(trimmed.toLowerCase())) continue;
    knownNames.add(trimmed.toLowerCase());
    models.push({
      key: `gpu:${trimmed}`,
      name: trimmed,
      providerLabel: 'GPU reported',
    });
  }

  return models;
}

function isActiveSession(session: GatewayAgentSessionSummary): boolean {
  return session.status === 'running' || session.status === 'awaiting_approval';
}

export function deriveLocalAiDashboard({
  bundle,
  lifecycle,
}: {
  bundle: LocalAiBundleSnapshot;
  lifecycle: LocalAiLifecycleState;
}): LocalAiDashboardViewModel {
  const { telemetry, status, providers, opencodeSessions, openbotStatus, isFixturePreview } = bundle;
  const lastReportedAt =
    telemetry?.collectedAt ??
    (lifecycle.lastSuccessAt !== undefined ? new Date(lifecycle.lastSuccessAt).toISOString() : undefined);

  let healthBadge: string;
  let healthTone: LocalAiDashboardTone;
  let isLive = false;
  let isStaleOrOffline = false;
  let staleOrOfflineMessage: string | undefined;

  if (lifecycle.phase === 'unpaired') {
    healthBadge = 'PREVIEW (NO LIVE DATA)';
    healthTone = 'neutral';
  } else if (lifecycle.phase === 'revoked') {
    healthBadge = 'REVOKED';
    healthTone = 'danger';
    isStaleOrOffline = true;
    staleOrOfflineMessage = 'Device token revoked — showing last cached snapshot only; re-pair before sending commands.';
  } else if (lifecycle.phase === 'auth_error') {
    healthBadge = 'AUTH ERROR';
    healthTone = 'danger';
    isStaleOrOffline = true;
    staleOrOfflineMessage = 'Gateway authentication failed — readings are not live until credentials are updated.';
  } else if (lifecycle.phase === 'stale' || lifecycle.phase === 'reconnecting') {
    healthBadge = 'STALE';
    healthTone = 'warning';
    isStaleOrOffline = true;
    staleOrOfflineMessage = 'Telemetry is stale — displaying last reported hardware readings while reconnecting.';
  } else if (lifecycle.phase === 'offline') {
    healthBadge = 'OFFLINE';
    healthTone = 'danger';
    isStaleOrOffline = true;
    staleOrOfflineMessage = 'Gateway offline — readings are not live and host mutations are disabled.';
  } else if (lifecycle.phase === 'connecting' && !telemetry) {
    healthBadge = 'CONNECTING';
    healthTone = 'neutral';
  } else if (telemetry?.health === 'healthy') {
    healthBadge = 'HEALTHY';
    healthTone = 'success';
    isLive = true;
  } else if (telemetry?.health === 'degraded') {
    healthBadge = 'DEGRADED';
    healthTone = 'warning';
    isLive = true;
  } else {
    healthBadge = 'OFFLINE';
    healthTone = 'danger';
    isStaleOrOffline = true;
    staleOrOfflineMessage = 'Host reported offline — no live telemetry available.';
  }

  const gpuModelNames = telemetry ? telemetry.gpus.flatMap((gpu) => gpu.activeModels) : [];
  const activeModels = deriveActiveModels(providers, gpuModelNames, isFixturePreview);
  const activeModelCount = isFixturePreview ? 0 : Math.max(status.activeModelCount, activeModels.length);

  const sessionsAvailable = !isFixturePreview && !bundle.opencodeSessionsUnavailable;
  const bridgeAvailable = !isFixturePreview && !bundle.openbotStatusUnavailable;
  const activeOpencode = opencodeSessions.filter(isActiveSession);
  const activeOpenbot = openbotStatus.activeTasks.filter(isActiveSession);

  return {
    healthBadge,
    healthTone,
    isLive,
    isStaleOrOffline,
    staleOrOfflineMessage,
    lastReportedAt,
    ramRatio: clampRatio(telemetry?.ramUsedMb, telemetry?.ramTotalMb),
    aggregateVramRatio: clampRatio(telemetry?.aggregateVramUsedMb, telemetry?.aggregateVramTotalMb),
    activeModelCount,
    activeModels,
    sessions: {
      totalOpencodeSessions: sessionsAvailable ? opencodeSessions.length : undefined,
      activeOpencodeSessions: sessionsAvailable ? activeOpencode.length : undefined,
      activeOpenbotTasks: bridgeAvailable ? activeOpenbot.length : undefined,
      activeItems: [...(sessionsAvailable ? activeOpencode : []), ...(bridgeAvailable ? activeOpenbot : [])],
    },
  };
}
