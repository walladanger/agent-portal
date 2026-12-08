import { redactEndpointUrl, redactSecretsInText } from './redact';
import {
  LOCAL_AI_PROVIDER_IDS,
  LocalAiGatewayError,
  type AgentModelAssignment,
  type GatewayAgentSessionSummary,
  type GatewayErrorCode,
  type GatewayReceipt,
  type GatewayStatusSnapshot,
  type GpuDeviceTelemetry,
  type HostTelemetrySnapshot,
  type LocalAiDownloadOperation,
  type LocalAiModelRecord,
  type LocalAiProviderId,
  type LocalAiProviderSnapshot,
  type ModelGpuPlacement,
  type OpenBotBridgeStatus,
  type ProviderAvailability,
  type ProviderCapabilities,
  type UnslothCatalogArtifact,
} from './types';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asOptionalNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function normalizeProviderId(raw: unknown): LocalAiProviderId | undefined {
  const normalized = asString(raw).trim().toLowerCase().replace(/[\s.-]+/g, '_');
  if (normalized === 'ollama') return 'ollama';
  if (normalized === 'lm_studio' || normalized === 'lmstudio') return 'lm_studio';
  if (normalized === 'unsloth' || normalized === 'unsloth_studio') return 'unsloth';
  if (normalized === 'llama_cpp' || normalized === 'llamacpp' || normalized === 'llama_server') return 'llama_cpp';
  return undefined;
}

const PROVIDER_LABELS: Record<LocalAiProviderId, string> = {
  ollama: 'Ollama',
  lm_studio: 'LM Studio',
  unsloth: 'Unsloth Studio & Native',
  llama_cpp: 'llama.cpp',
};

function parseCapabilities(raw: unknown, _providerId: LocalAiProviderId): ProviderCapabilities {
  const record = asRecord(raw);
  return {
    load: asBoolean(record.load ?? record.canLoad),
    unload: asBoolean(record.unload ?? record.canUnload),
    pull: asBoolean(record.pull ?? record.canPull),
    pauseDownload: false,
    cancelOperation: asBoolean(record.cancelOperation ?? record.cancel_operation),
    streaming: false,
    toolCalling: false,
    contextConfig: false,
    multiGpuSplit: false,
    nativePythonInference: false,
    ggufSource: false,
  };
}

function parsePlacement(raw: unknown): ModelGpuPlacement {
  const record = asRecord(raw);
  const modeRaw = asString(record.mode, 'auto');
  const mode = modeRaw === 'single' || modeRaw === 'split' ? modeRaw : 'auto';
  const gpuIndices = asArray(record.gpuIndices ?? record.gpu_indices)
    .map((item) => asOptionalNumber(item))
    .filter((item): item is number => item !== undefined && item >= 0);
  const tensorSplit = asArray(record.tensorSplit ?? record.tensor_split)
    .map((item) => asOptionalNumber(item))
    .filter((item): item is number => item !== undefined && item > 0);
  return {
    mode,
    gpuIndices,
    ...(tensorSplit.length ? { tensorSplit } : {}),
  };
}

function parseModelRecord(raw: unknown, fallbackProvider: LocalAiProviderId): LocalAiModelRecord | undefined {
  const record = asRecord(raw);
  const id = asString(record.id ?? record.modelId ?? record.model_id).trim();
  if (!id) return undefined;
  const provider = normalizeProviderId(record.provider) ?? fallbackProvider;
  const statusRaw = asString(record.status, 'installed').toLowerCase();
  const status: LocalAiModelRecord['status'] =
    statusRaw === 'running' ||
    statusRaw === 'installed' ||
    statusRaw === 'downloading' ||
    statusRaw === 'paused' ||
    statusRaw === 'available' ||
    statusRaw === 'error'
      ? statusRaw
      : 'installed';

  return {
    id,
    name: asString(record.name, id),
    provider,
    source: asString(record.source, PROVIDER_LABELS[provider]),
    runtime: asString(record.runtime, PROVIDER_LABELS[provider]),
    quantization: asString(record.quantization) || undefined,
    contextLength: asOptionalNumber(record.contextLength ?? record.context_length),
    maxContextLength: asOptionalNumber(record.maxContextLength ?? record.max_context_length),
    sizeBytes: asOptionalNumber(record.sizeBytes ?? record.size_bytes),
    estimatedVramMb: asOptionalNumber(record.estimatedVramMb ?? record.estimated_vram_mb),
    kvCacheVramMb: asOptionalNumber(record.kvCacheVramMb ?? record.kv_cache_vram_mb),
    allocatedVramMb: asOptionalNumber(record.allocatedVramMb ?? record.allocated_vram_mb),
    gpuPlacement: record.gpuPlacement || record.gpu_placement ? parsePlacement(record.gpuPlacement ?? record.gpu_placement) : undefined,
    status,
  };
}

function parseDownload(raw: unknown, fallbackProvider: LocalAiProviderId): LocalAiDownloadOperation | undefined {
  const record = asRecord(raw);
  const operationId = asString(record.operationId ?? record.operation_id ?? record.id).trim();
  const modelId = asString(record.modelId ?? record.model_id).trim();
  if (!operationId || !modelId) return undefined;
  const statusRaw = asString(record.status, 'downloading').toLowerCase();
  const status: LocalAiDownloadOperation['status'] =
    statusRaw === 'queued' ||
    statusRaw === 'downloading' ||
    statusRaw === 'paused' ||
    statusRaw === 'verifying' ||
    statusRaw === 'completed' ||
    statusRaw === 'cancelled' ||
    statusRaw === 'failed'
      ? statusRaw
      : 'downloading';
  const downloadedBytes = asNumber(record.downloadedBytes ?? record.downloaded_bytes, 0);
  const totalBytes = asOptionalNumber(record.totalBytes ?? record.total_bytes);
  const computedPercent =
    totalBytes && totalBytes > 0 ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)) : undefined;

  return {
    operationId,
    provider: normalizeProviderId(record.provider) ?? fallbackProvider,
    modelId,
    status,
    downloadedBytes,
    totalBytes,
    progressPercent: asOptionalNumber(record.progressPercent ?? record.progress_percent) ?? computedPercent,
    resumable: asBoolean(record.resumable, true),
    sha256Verified: typeof record.sha256Verified === 'boolean' ? record.sha256Verified : undefined,
    error: redactSecretsInText(asString(record.error)) || undefined,
    updatedAt: asString(record.updatedAt ?? record.updated_at, new Date().toISOString()),
  };
}

function parseAvailability(raw: unknown): ProviderAvailability {
  const text = asString(raw, 'offline').toLowerCase();
  if (text === 'online' || text === 'ready' || text === 'available' || text === 'running') return 'online';
  if (text === 'degraded' || text === 'warning') return 'degraded';
  if (text === 'not_installed' || text === 'missing') return 'not_installed';
  return 'offline';
}

export function parseProvidersResponse(raw: unknown): LocalAiProviderSnapshot[] {
  const root = asRecord(raw);
  const list = Array.isArray(raw) ? raw : asArray(root.providers);
  const byId = new Map<LocalAiProviderId, LocalAiProviderSnapshot>();

  for (const item of list) {
    const record = asRecord(item);
    const id = normalizeProviderId(record.id ?? record.provider);
    if (!id) continue;
    const models = asArray(record.models)
      .map((model) => parseModelRecord(model, id))
      .filter((model): model is LocalAiModelRecord => model !== undefined);
    const downloads = asArray(record.downloads ?? record.operations)
      .map((op) => parseDownload(op, id))
      .filter((op): op is LocalAiDownloadOperation => op !== undefined);

    byId.set(id, {
      id,
      label: asString(record.label ?? record.name, PROVIDER_LABELS[id]),
      availability: parseAvailability(record.availability ?? record.status),
      version: asString(record.version) || undefined,
      endpoint: redactEndpointUrl(asString(record.endpoint ?? record.baseUrl ?? record.base_url)) || undefined,
      detail: redactSecretsInText(asString(record.detail ?? record.message)) || undefined,
      capabilities: parseCapabilities(record.capabilities, id),
      models,
      downloads,
    });
  }

  return LOCAL_AI_PROVIDER_IDS.map(
    (id) =>
      byId.get(id) ?? {
        id,
        label: PROVIDER_LABELS[id],
        availability: 'offline',
        capabilities: parseCapabilities({}, id),
        models: [],
        downloads: [],
      },
  );
}

export function parseTelemetryResponse(raw: unknown): HostTelemetrySnapshot {
  const record = asRecord(raw);
  const gpusRaw = asArray(record.gpus);
  const gpus: GpuDeviceTelemetry[] = gpusRaw.map((entry, idx) => {
    const gpu = asRecord(entry);
    return {
      index: asNumber(gpu.index, idx),
      name: asString(gpu.name, `GPU ${idx}`),
      temperatureC: asOptionalNumber(gpu.temperatureC ?? gpu.temperature_c ?? gpu.tempC),
      utilizationPercent: asOptionalNumber(gpu.utilizationPercent ?? gpu.utilization_percent ?? gpu.gpuUtil),
      powerWatts: asOptionalNumber(gpu.powerWatts ?? gpu.power_watts),
      powerLimitWatts: asOptionalNumber(gpu.powerLimitWatts ?? gpu.power_limit_watts),
      vramUsedMb: asNumber(gpu.vramUsedMb ?? gpu.vram_used_mb ?? gpu.memoryUsedMb, 0),
      vramTotalMb: asNumber(gpu.vramTotalMb ?? gpu.vram_total_mb ?? gpu.memoryTotalMb, 0),
      activeModels: asArray(gpu.activeModels ?? gpu.active_models).map((m) => asString(m)).filter(Boolean),
    };
  });

  const computedUsed = gpus.reduce((sum, gpu) => sum + gpu.vramUsedMb, 0);
  const computedTotal = gpus.reduce((sum, gpu) => sum + gpu.vramTotalMb, 0);
  const healthRaw = asString(record.health ?? record.status, 'degraded').toLowerCase();
  const health: HostTelemetrySnapshot['health'] =
    healthRaw === 'offline' ? 'offline' : healthRaw === 'degraded' ? 'degraded' : 'healthy';

  return {
    collectedAt: asString(record.collectedAt ?? record.collected_at, new Date().toISOString()),
    hostname: redactSecretsInText(asString(record.hostname ?? record.pcName)) || undefined,
    health,
    uptimeSeconds: asOptionalNumber(record.uptimeSeconds ?? record.uptime_seconds),
    cpuUtilizationPercent: asOptionalNumber(record.cpuUtilizationPercent ?? record.cpu_utilization_percent ?? record.cpuPercent),
    ramUsedMb: asOptionalNumber(record.ramUsedMb ?? record.ram_used_mb),
    ramTotalMb: asOptionalNumber(record.ramTotalMb ?? record.ram_total_mb),
    gpus,
    aggregateVramUsedMb: asNumber(record.aggregateVramUsedMb ?? record.aggregate_vram_used_mb, computedUsed),
    aggregateVramTotalMb: asNumber(record.aggregateVramTotalMb ?? record.aggregate_vram_total_mb, computedTotal),
  };
}

export function parseGatewayStatusResponse(raw: unknown): GatewayStatusSnapshot {
  const record = asRecord(raw);
  const remoteRaw = asString(record.remoteState ?? record.remote_state ?? record.remote, 'on').toLowerCase();
  const remoteState: GatewayStatusSnapshot['remoteState'] =
    remoteRaw === 'paused' ? 'paused' : remoteRaw === 'off' ? 'off' : 'on';

  const scopesRaw = asArray(record.scopes).map((s) => asString(s).toLowerCase());
  const scopes = scopesRaw.filter(Boolean);

  const assignments: AgentModelAssignment[] = asArray(record.assignments).flatMap((entry) => {
    const item = asRecord(entry);
    const agentId = asString(item.agentId ?? item.agent_id).trim();
    const provider = normalizeProviderId(item.provider);
    const modelId = asString(item.modelId ?? item.model_id).trim();
    if (!agentId || !provider || !modelId) return [];
    const gpu = asOptionalNumber(item.gpu);
    return [
      {
        agentId,
        agentLabel: asString(item.agentLabel ?? item.agent_label, agentId),
        provider,
        modelId,
        contextLength: asOptionalNumber(item.contextLength ?? item.context_length),
        gpuPlacement: Number.isInteger(gpu) && gpu !== undefined && gpu >= 0
          ? { mode: 'single', gpuIndices: [gpu] }
          : parsePlacement(item.gpuPlacement ?? item.gpu_placement),
        updatedAt: asString(item.updatedAt ?? item.updated_at) || undefined,
      },
    ];
  });

  return {
    protocolVersion: asString(record.protocolVersion ?? record.protocol, '1'),
    gatewayVersion: asString(record.gatewayVersion ?? record.version) || undefined,
    remoteState,
    pausedUntil: asString(record.pausedUntil ?? record.paused_until) || undefined,
    scopes: scopes,
    keepInferenceAliveOnDisconnect: asBoolean(
      record.keepInferenceAliveOnDisconnect ?? record.keep_inference_alive,
      true,
    ),
    activeModelCount: asNumber(record.activeModelCount ?? record.active_model_count, 0),
    activeAgentSessionCount: asNumber(record.activeAgentSessionCount ?? record.active_agent_session_count, 0),
    assignmentsSupported: Array.isArray(record.assignments),
    assignments,
    checkedAt: asString(record.checkedAt ?? record.checked_at, new Date().toISOString()),
  };
}

export function parseUnslothCatalogResponse(raw: unknown): UnslothCatalogArtifact[] {
  const root = asRecord(raw);
  const items = Array.isArray(raw) ? raw : asArray(root.artifacts ?? root.models);
  return items.flatMap((entry) => {
    const item = asRecord(entry);
    const repoId = asString(item.repoId ?? item.repo_id ?? item.repo).trim();
    const filename = asString(item.filename ?? item.artifact).trim();
    if (!repoId || !filename) return [];
    const compatible = asArray(item.compatibleRuntimes ?? item.compatible_runtimes)
      .map((p) => normalizeProviderId(p))
      .filter((p): p is LocalAiProviderId => p !== undefined);
    return [
      {
        repoId,
        filename,
        quantization: asString(item.quantization, 'Q4_K_M'),
        sizeBytes: asNumber(item.sizeBytes ?? item.size_bytes, 0),
        recommendedVramMb: asNumber(item.recommendedVramMb ?? item.recommended_vram_mb, 0),
        maxContextLength: asOptionalNumber(item.maxContextLength ?? item.max_context_length),
        license: asString(item.license) || undefined,
        compatibleRuntimes: compatible,
        nativePythonSupported: asBoolean(item.nativePythonSupported ?? item.native_python_supported),
      },
    ];
  });
}

function parseSessionItem(raw: unknown, defaultAgent: 'opencode' | 'openbot'): GatewayAgentSessionSummary | undefined {
  const item = asRecord(raw);
  const id = asString(item.id ?? item.sessionId ?? item.taskId).trim();
  if (!id) return undefined;
  const statusRaw = asString(item.status ?? item.state, 'idle').toLowerCase();
  const status: GatewayAgentSessionSummary['status'] =
    statusRaw === 'running' || statusRaw === 'busy'
      ? 'running'
      : statusRaw === 'awaiting_approval' || statusRaw === 'awaiting_permission'
        ? 'awaiting_approval'
        : statusRaw === 'completed' || statusRaw === 'done'
          ? 'completed'
          : statusRaw === 'failed' || statusRaw === 'error'
            ? 'failed'
            : statusRaw === 'cancelled'
              ? 'cancelled'
              : 'idle';

  return {
    id,
    agent: asString(item.agent).toLowerCase() === 'openbot' ? 'openbot' : defaultAgent,
    title: asString(item.title ?? item.name, id),
    status,
    modelId: asString(item.modelId ?? item.model_id) || undefined,
    provider: normalizeProviderId(item.provider),
    updatedAt: asString(item.updatedAt ?? item.updated_at, new Date().toISOString()),
    summary: redactSecretsInText(asString(item.summary ?? item.message)) || undefined,
  };
}

export function parseOpencodeSessionsResponse(raw: unknown): GatewayAgentSessionSummary[] {
  const root = asRecord(raw);
  const items = Array.isArray(raw) ? raw : asArray(root.sessions ?? root.tasks);
  return items
    .map((entry) => parseSessionItem(entry, 'opencode'))
    .filter((entry): entry is GatewayAgentSessionSummary => entry !== undefined);
}

export function parseOpenbotStatusResponse(raw: unknown): OpenBotBridgeStatus {
  const record = asRecord(raw);
  const modeRaw = asString(record.mode, 'loopback_adapter').toLowerCase();
  const mode: OpenBotBridgeStatus['mode'] =
    modeRaw === 'stdio' ? 'stdio' : modeRaw === 'offline' ? 'offline' : 'loopback_adapter';
  const activeTasks = asArray(record.activeTasks ?? record.active_tasks ?? record.tasks)
    .map((entry) => parseSessionItem(entry, 'openbot'))
    .filter((entry): entry is GatewayAgentSessionSummary => entry !== undefined);

  return {
    connected: asBoolean(record.connected ?? record.online),
    pluginVersion: asString(record.pluginVersion ?? record.plugin_version ?? record.version) || undefined,
    mode,
    activeTasks,
    detail: redactSecretsInText(asString(record.detail ?? record.message)) || undefined,
  };
}

export function parseGatewayReceipt(raw: unknown, idempotencyKey: string, fallbackAction: string): GatewayReceipt {
  const record = asRecord(raw);
  const receiptId = asString(record.receiptId ?? record.receipt_id ?? record.id).trim();
  if (!receiptId) throw new LocalAiGatewayError('server_error', 'Gateway response did not contain a receipt ID.');
  const statusRaw = asString(record.status, 'accepted').toLowerCase();
  const status: GatewayReceipt['status'] =
    statusRaw === 'completed' || statusRaw === 'paused' || statusRaw === 'cancelled' ? statusRaw : 'accepted';

  return {
    receiptId,
    operationId: asString(record.operationId ?? record.operation_id) || undefined,
    idempotencyKey: asString(record.idempotencyKey ?? record.idempotency_key, idempotencyKey),
    action: asString(record.action, fallbackAction),
    status,
    timestamp: asString(record.timestamp ?? record.createdAt, new Date().toISOString()),
    message: redactSecretsInText(asString(record.message, `${fallbackAction} (${status})`)),
  };
}

export function mapHttpStatusToErrorCode(status: number, bodyError?: string, bodyMessage?: string): GatewayErrorCode {
  const combined = `${bodyError ?? ''} ${bodyMessage ?? ''}`.toLowerCase();
  if ((bodyError ?? '').toLowerCase() === 'revoked') return 'revoked';
  if (status === 401) return 'unauthorized';
  if (combined.includes('revok')) return 'revoked';
  if (status === 403) return 'forbidden_scope';
  if (status === 404) return 'not_found';
  if (status === 409 || combined.includes('conflict') || combined.includes('duplicate')) return 'conflict';
  if (status === 400 || status === 422) return 'bad_request';
  if (status === 503 && combined.includes('paus')) return 'paused';
  return 'server_error';
}
