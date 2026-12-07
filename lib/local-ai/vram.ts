import type {
  HostTelemetrySnapshot,
  LocalAiModelRecord,
  LocalAiProviderId,
  LocalAiProviderSnapshot,
  ModelGpuPlacement,
  VramSubscriptionAssessment,
} from './types';

// Safety reserve per GPU (MB) for driver/CUDA context + display overhead so the
// UI warns before OOM thrashing rather than claiming unverified capacity.
export const GPU_DRIVER_RESERVE_MB = 1024;
export const KV_CACHE_DEFAULT_RATIO = 0.18;

/** Estimates required VRAM (weights + KV cache) for loading a model at a requested context length. */
export function estimateModelRequiredVramMb(model: Pick<LocalAiModelRecord, 'estimatedVramMb' | 'kvCacheVramMb' | 'sizeBytes' | 'contextLength'>, requestedContextLength?: number): number {
  const baseWeightsMb =
    model.estimatedVramMb ??
    (model.sizeBytes ? Math.ceil(model.sizeBytes / (1024 * 1024)) : 0);
  const baseContext = model.contextLength && model.contextLength > 0 ? model.contextLength : 8192;
  const targetContext = requestedContextLength && requestedContextLength > 0 ? requestedContextLength : baseContext;
  const contextScale = Math.max(0.5, targetContext / baseContext);
  const baseKvMb = model.kvCacheVramMb ?? Math.ceil(baseWeightsMb * KV_CACHE_DEFAULT_RATIO);
  return Math.ceil(baseWeightsMb + baseKvMb * contextScale);
}

/**
 * Evaluates whether loading `model` with `placement` risks VRAM oversubscription
 * against the latest reported host telemetry. Never fabricates capacity when no
 * GPUs are reported.
 */
export function assessVramSubscription(
  telemetry: HostTelemetrySnapshot | undefined,
  model: Pick<LocalAiModelRecord, 'estimatedVramMb' | 'kvCacheVramMb' | 'sizeBytes' | 'contextLength' | 'status' | 'allocatedVramMb'>,
  placement?: ModelGpuPlacement,
  requestedContextLength?: number,
): VramSubscriptionAssessment {
  const requiredVramMb = estimateModelRequiredVramMb(model, requestedContextLength);
  if (!model.estimatedVramMb && !model.sizeBytes) {
    return { severity: 'warning', requiredVramMb: 0, availableVramMb: 0, headroomMb: 0, targetGpuIndices: [], reason: 'Model size is unavailable; VRAM fit cannot be verified.' };
  }
  if (!telemetry || telemetry.gpus.length === 0) {
    return {
      severity: 'warning',
      requiredVramMb,
      availableVramMb: 0,
      headroomMb: 0,
      targetGpuIndices: [],
      reason: 'GPU capacity is unavailable; VRAM fit cannot be verified.',
    };
  }

  const resolvedMode = placement?.mode ?? 'auto';
  const explicitIndices = (placement?.gpuIndices ?? []).filter((idx) =>
    telemetry.gpus.some((gpu) => gpu.index === idx),
  );

  let targetGpus = telemetry.gpus;
  if (resolvedMode === 'single') {
    const selected = explicitIndices.length
      ? telemetry.gpus.filter((gpu) => gpu.index === explicitIndices[0])
      : [...telemetry.gpus].sort((a, b) => b.vramTotalMb - b.vramUsedMb - (a.vramTotalMb - a.vramUsedMb)).slice(0, 1);
    targetGpus = selected;
  } else if (resolvedMode === 'split' && explicitIndices.length > 0) {
    targetGpus = telemetry.gpus.filter((gpu) => explicitIndices.includes(gpu.index));
  }

  const alreadyLoadedCredit = model.status === 'running' ? (model.allocatedVramMb ?? 0) : 0;
  const rawFreeMb = targetGpus.reduce(
    (sum, gpu) => sum + Math.max(0, gpu.vramTotalMb - gpu.vramUsedMb),
    0,
  ) + alreadyLoadedCredit;
  const reserveMb = targetGpus.length * GPU_DRIVER_RESERVE_MB;
  const availableVramMb = Math.max(0, rawFreeMb - reserveMb);
  const headroomMb = availableVramMb - requiredVramMb;
  const targetGpuIndices = targetGpus.map((gpu) => gpu.index);

  if (requiredVramMb > rawFreeMb) {
    return {
      severity: 'critical',
      requiredVramMb,
      availableVramMb,
      headroomMb,
      targetGpuIndices,
      reason: `Requires ${formatMbAsGb(requiredVramMb)} VRAM (including KV cache), exceeding ${formatMbAsGb(rawFreeMb)} free across selected GPU(s).`,
    };
  }

  if (headroomMb < 0) {
    return {
      severity: 'warning',
      requiredVramMb,
      availableVramMb,
      headroomMb,
      targetGpuIndices,
      reason: `Leaves less than ${formatMbAsGb(reserveMb)} CUDA/driver reserve on selected GPU(s); KV cache growth may evict layers.`,
    };
  }

  return {
    severity: 'ok',
    requiredVramMb,
    availableVramMb,
    headroomMb,
    targetGpuIndices,
  };
}

export function formatMbAsGb(megabytes: number): string {
  if (!Number.isFinite(megabytes) || megabytes <= 0) return '0.0 GB';
  return `${(megabytes / 1024).toFixed(1)} GB`;
}

export function selectProviderById(
  providers: LocalAiProviderSnapshot[],
  providerId: LocalAiProviderId,
): LocalAiProviderSnapshot | undefined {
  return providers.find((provider) => provider.id === providerId);
}

export function selectRunningModels(providers: LocalAiProviderSnapshot[]): LocalAiModelRecord[] {
  return providers.flatMap((provider) => provider.models.filter((model) => model.status === 'running'));
}

export function selectCompatibleModelsForAgent(providers: LocalAiProviderSnapshot[]): LocalAiModelRecord[] {
  return providers.flatMap((provider) =>
    provider.availability === 'not_installed'
      ? []
      : provider.models.filter((model) => model.status === 'running' || model.status === 'installed'),
  );
}
