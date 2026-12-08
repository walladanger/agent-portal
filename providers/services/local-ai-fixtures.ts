import type {
  GatewayAgentSessionSummary,
  GatewayStatusSnapshot,
  HostTelemetrySnapshot,
  LocalAiProviderSnapshot,
  OpenBotBridgeStatus,
  UnslothCatalogArtifact,
} from '@/lib/local-ai/types';

export type LocalAiBundleSnapshot = {
  isFixturePreview: boolean;
  opencodeSessionsUnavailable?: boolean;
  openbotStatusUnavailable?: boolean;
  status: GatewayStatusSnapshot;
  telemetry?: HostTelemetrySnapshot;
  providers: LocalAiProviderSnapshot[];
  unslothCatalog: UnslothCatalogArtifact[];
  opencodeSessions: GatewayAgentSessionSummary[];
  openbotStatus: OpenBotBridgeStatus;
};

/**
 * Unpaired preview fixture. Explicitly marked (`isFixturePreview: true`) and never
 * carries fabricated live GPU temperatures, wattage, or RAM/VRAM readings
 * (`telemetry: undefined`). Exists solely so users can inspect the 4-provider
 * structure and route options before pairing a device token.
 */
export function buildUnpairedFixtureBundle(): LocalAiBundleSnapshot {
  const now = new Date(0).toISOString();
  const providers: LocalAiProviderSnapshot[] = [
    {
      id: 'ollama',
      label: 'Ollama',
      availability: 'offline',
      detail: 'Pair with Agent Link Companion gateway to inspect live Ollama inventory.',
      capabilities: {
        load: true,
        unload: true,
        pull: true,
        pauseDownload: false,
        cancelOperation: true,
        streaming: true,
        toolCalling: true,
        contextConfig: true,
        multiGpuSplit: true,
      },
      models: [],
      downloads: [],
    },
    {
      id: 'lm_studio',
      label: 'LM Studio',
      availability: 'offline',
      detail: 'Pair with gateway to inspect LM Studio server and loaded models.',
      capabilities: {
        load: true,
        unload: true,
        pull: false,
        pauseDownload: false,
        cancelOperation: true,
        streaming: true,
        toolCalling: true,
        contextConfig: true,
        multiGpuSplit: false,
      },
      models: [],
      downloads: [],
    },
    {
      id: 'unsloth',
      label: 'Unsloth Studio & Native',
      availability: 'offline',
      detail: 'Supports independent Unsloth Studio / FastLanguageModel native Python inference and verified Hugging Face GGUF artifacts.',
      capabilities: {
        load: true,
        unload: true,
        pull: true,
        pauseDownload: true,
        cancelOperation: true,
        streaming: true,
        toolCalling: true,
        contextConfig: true,
        multiGpuSplit: true,
        nativePythonInference: true,
        ggufSource: true,
      },
      models: [],
      downloads: [],
    },
    {
      id: 'llama_cpp',
      label: 'llama.cpp',
      availability: 'offline',
      detail: 'Pair with gateway to manage native llama-server GGUF processes and multi-GPU tensor splits.',
      capabilities: {
        load: true,
        unload: true,
        pull: false,
        pauseDownload: true,
        cancelOperation: true,
        streaming: true,
        toolCalling: true,
        contextConfig: true,
        multiGpuSplit: true,
      },
      models: [],
      downloads: [],
    },
  ];

  return {
    isFixturePreview: true,
    status: {
      protocolVersion: '1',
      remoteState: 'off',
      scopes: [],
      keepInferenceAliveOnDisconnect: true,
      activeModelCount: 0,
      activeAgentSessionCount: 0,
      assignments: [],
      checkedAt: now,
    },
    telemetry: undefined,
    providers,
    unslothCatalog: [
      {
        repoId: 'unsloth/Qwen2.5-Coder-14B-Instruct-GGUF',
        filename: 'Qwen2.5-Coder-14B-Instruct-Q4_K_M.gguf',
        quantization: 'Q4_K_M',
        sizeBytes: 9_000_000_000,
        recommendedVramMb: 11_264,
        maxContextLength: 32_768,
        license: 'Apache-2.0',
        compatibleRuntimes: ['unsloth', 'ollama', 'lm_studio', 'llama_cpp'],
        nativePythonSupported: true,
      },
    ],
    opencodeSessions: [],
    openbotStatus: {
      connected: false,
      mode: 'offline',
      activeTasks: [],
      detail: 'Unpaired preview — pair your phone with the host gateway to view live OpenBot bridge status.',
    },
  };
}
