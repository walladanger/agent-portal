/**
 * Typed v1 Gateway contract shared between Agent Portal (Android control panel)
 * and Agent Link Companion (`walladanger/agent-link-companion#8`, `agent-portal#27`).
 */

export const LOCAL_AI_PROVIDER_IDS = ['ollama', 'lm_studio', 'unsloth', 'llama_cpp'] as const;
export type LocalAiProviderId = (typeof LOCAL_AI_PROVIDER_IDS)[number];

export type ProviderAvailability = 'online' | 'offline' | 'degraded' | 'not_installed';

export type ProviderCapabilities = {
  load: boolean;
  unload: boolean;
  pull: boolean;
  pauseDownload: boolean;
  cancelOperation: boolean;
  streaming: boolean;
  toolCalling: boolean;
  contextConfig: boolean;
  multiGpuSplit: boolean;
  nativePythonInference?: boolean;
  ggufSource?: boolean;
};

export type GpuAllocationMode = 'auto' | 'single' | 'split';

export type ModelGpuPlacement = {
  mode: GpuAllocationMode;
  gpuIndices: number[];
  tensorSplit?: number[];
};

export type LocalAiModelStatus = 'running' | 'installed' | 'downloading' | 'paused' | 'available' | 'error';

export type LocalAiModelRecord = {
  id: string;
  name: string;
  provider: LocalAiProviderId;
  source: string;
  runtime: string;
  quantization?: string;
  contextLength?: number;
  maxContextLength?: number;
  sizeBytes?: number;
  estimatedVramMb?: number;
  kvCacheVramMb?: number;
  allocatedVramMb?: number;
  gpuPlacement?: ModelGpuPlacement;
  status: LocalAiModelStatus;
  capabilities?: Partial<ProviderCapabilities>;
};

export type LocalAiDownloadOperation = {
  operationId: string;
  provider: LocalAiProviderId;
  modelId: string;
  status: 'queued' | 'downloading' | 'paused' | 'verifying' | 'completed' | 'cancelled' | 'failed';
  downloadedBytes: number;
  totalBytes?: number;
  progressPercent?: number;
  resumable: boolean;
  sha256Verified?: boolean;
  error?: string;
  updatedAt: string;
};

export type LocalAiProviderSnapshot = {
  id: LocalAiProviderId;
  label: string;
  availability: ProviderAvailability;
  version?: string;
  endpoint?: string;
  detail?: string;
  capabilities: ProviderCapabilities;
  models: LocalAiModelRecord[];
  downloads: LocalAiDownloadOperation[];
};

export type GpuDeviceTelemetry = {
  index: number;
  name: string;
  uuidRedacted?: string;
  temperatureC?: number;
  utilizationPercent?: number;
  powerWatts?: number;
  powerLimitWatts?: number;
  vramUsedMb: number;
  vramTotalMb: number;
  activeModels: string[];
};

export type HostTelemetrySnapshot = {
  collectedAt: string;
  hostname?: string;
  health: 'healthy' | 'degraded' | 'offline';
  uptimeSeconds?: number;
  cpuUtilizationPercent?: number;
  ramUsedMb?: number;
  ramTotalMb?: number;
  gpus: GpuDeviceTelemetry[];
  aggregateVramUsedMb: number;
  aggregateVramTotalMb: number;
};

export type AgentModelAssignment = {
  agentId: string;
  agentLabel: string;
  provider: LocalAiProviderId;
  modelId: string;
  contextLength?: number;
  gpuPlacement: ModelGpuPlacement;
  updatedAt?: string;
};

export type GatewayStatusSnapshot = {
  protocolVersion: string;
  gatewayVersion?: string;
  remoteState: 'on' | 'paused' | 'off';
  pausedUntil?: string;
  activeRoute?: 'tailscale' | 'cloudflare' | 'opencode_remote' | 'lan' | 'loopback';
  scopes: string[];
  keepInferenceAliveOnDisconnect: boolean;
  activeModelCount: number;
  activeAgentSessionCount: number;
  assignmentsSupported?: boolean;
  assignments: AgentModelAssignment[];
  checkedAt: string;
};

export type UnslothCatalogArtifact = {
  repoId: string;
  filename: string;
  quantization: string;
  sizeBytes: number;
  recommendedVramMb: number;
  maxContextLength?: number;
  license?: string;
  compatibleRuntimes: LocalAiProviderId[];
  nativePythonSupported: boolean;
};

export type GatewayAgentSessionSummary = {
  id: string;
  agent: 'opencode' | 'openbot';
  title: string;
  status: 'idle' | 'running' | 'awaiting_approval' | 'completed' | 'failed' | 'cancelled';
  modelId?: string;
  provider?: LocalAiProviderId;
  updatedAt: string;
  summary?: string;
};

export type OpenBotBridgeStatus = {
  connected: boolean;
  pluginVersion?: string;
  mode: 'loopback_adapter' | 'stdio' | 'offline';
  activeTasks: GatewayAgentSessionSummary[];
  detail?: string;
};

export type GatewayReceipt = {
  receiptId: string;
  operationId?: string;
  idempotencyKey: string;
  action: string;
  status: 'accepted' | 'completed' | 'paused' | 'cancelled';
  timestamp: string;
  message: string;
};

export type ModelLifecycleRequest = {
  modelId: string;
  contextLength?: number;
  kvCacheQuant?: string;
  gpuPlacement?: ModelGpuPlacement;
  sourceRepo?: string;
  targetRuntime?: LocalAiProviderId;
  resume?: boolean;
  confirmed?: boolean;
};

export type AssignAgentModelRequest = {
  confirmed?: boolean;
  provider: LocalAiProviderId;
  modelId: string;
  contextLength?: number;
  gpuPlacement: ModelGpuPlacement;
};

export type SubmitAgentTaskRequest = {
  confirmed?: boolean;
  prompt: string;
  title?: string;
  provider?: LocalAiProviderId;
  modelId?: string;
  workingDirectory?: string;
  agentId?: string;
};

export type GatewayRoutePreference = 'tailscale' | 'cloudflare' | 'opencode_remote' | 'lan';

export type LocalAiConnectionPreferences = {
  preferredRoute: GatewayRoutePreference;
  tailscaleUrl: string;
  cloudflareUrl: string;
  lanUrl: string;
  allowLanFallback: boolean;
  usePairedCredentials: boolean;
};

export const DEFAULT_LOCAL_AI_PREFERENCES: LocalAiConnectionPreferences = {
  preferredRoute: 'tailscale',
  tailscaleUrl: '',
  cloudflareUrl: '',
  lanUrl: '',
  allowLanFallback: false,
  usePairedCredentials: false,
};

export type GatewayErrorCode =
  | 'unauthorized'
  | 'forbidden_scope'
  | 'revoked'
  | 'conflict'
  | 'paused'
  | 'offline'
  | 'timeout'
  | 'tls'
  | 'access_blocked'
  | 'not_found'
  | 'bad_request'
  | 'server_error';

export class LocalAiGatewayError extends Error {
  readonly code: GatewayErrorCode;
  readonly status?: number;
  readonly retryable: boolean;

  constructor(code: GatewayErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'LocalAiGatewayError';
    this.code = code;
    this.status = status;
    this.retryable =
      code === 'offline' ||
      code === 'timeout' ||
      code === 'paused' ||
      code === 'server_error';
  }
}

export type VramSubscriptionAssessment = {
  severity: 'ok' | 'warning' | 'critical';
  requiredVramMb: number;
  availableVramMb: number;
  headroomMb: number;
  targetGpuIndices: number[];
  reason?: string;
};
