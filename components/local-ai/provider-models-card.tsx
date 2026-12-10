import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { TextInput } from '@/components/ui/text-input';
import type {
  AgentModelAssignment,
  HostTelemetrySnapshot,
  LocalAiModelRecord,
  LocalAiProviderId,
  LocalAiProviderSnapshot,
  ModelGpuPlacement,
  UnslothCatalogArtifact,
} from '@/lib/local-ai/types';
import { assessVramSubscription, formatMbAsGb } from '@/lib/local-ai/vram';

import { LocalAiCollapsibleCard, type LocalAiPalette, type PendingConfirmAction } from './local-ai-card';
import { RuntimeSettingsPanel, type RuntimeSettingsValue } from './runtime-settings-panel';

function CapabilityPills({
  provider,
  palette,
}: {
  provider: LocalAiProviderSnapshot;
  palette: LocalAiPalette;
}) {
  const flags: string[] = [];
  if (provider.capabilities.nativePythonInference) flags.push('Native Python / Studio');
  if (provider.capabilities.ggufSource) flags.push('HF GGUF Source');
  if (provider.capabilities.toolCalling) flags.push('Tool Calling');
  if (provider.capabilities.streaming) flags.push('Streaming');
  if (provider.capabilities.multiGpuSplit) flags.push('Multi-GPU Split');
  if (provider.capabilities.pull) flags.push('Pull / Download');
  if (provider.capabilities.pauseDownload) flags.push('Resumable');

  return (
    <View style={styles.pillWrap}>
      {flags.map((flag) => (
        <View key={flag} style={[styles.capPill, { borderColor: palette.border, backgroundColor: palette.surfaceSolid }]}>
          <Text style={{ color: palette.muted, fontSize: 11 }}>{flag}</Text>
        </View>
      ))}
    </View>
  );
}

export function ProviderModelsCard({
  provider,
  telemetry,
  unslothCatalog,
  mutationsEnabled,
  busy,
  palette,
  assignments,
  onAssignModel,
  onLoadModel,
  onUnloadModel,
  onPullModel,
  onCancelOperation,
  onRequestConfirm,
}: {
  provider: LocalAiProviderSnapshot;
  telemetry?: HostTelemetrySnapshot;
  unslothCatalog: UnslothCatalogArtifact[];
  mutationsEnabled: boolean;
  busy: boolean;
  palette: LocalAiPalette;
  assignments: AgentModelAssignment[];
  onAssignModel?: (
    agentId: string,
    payload: {
      provider: LocalAiProviderId;
      modelId: string;
      contextLength?: number;
      gpuPlacement: ModelGpuPlacement;
    },
  ) => void;
  onLoadModel: (
    provider: LocalAiProviderId,
    payload: {
      modelId: string;
      contextLength?: number;
      gpuPlacement: ModelGpuPlacement;
      confirmed?: boolean;
    },
  ) => void;
  onUnloadModel: (provider: LocalAiProviderId, modelId: string) => void;
  onPullModel: (provider: LocalAiProviderId, modelId: string, sourceRepo?: string, targetRuntime?: LocalAiProviderId) => void;
  onCancelOperation: (operationId: string, providerId: LocalAiProviderId, action: 'pause' | 'cancel') => void;
  onRequestConfirm: (confirm: PendingConfirmAction) => void;
}) {
  const [pullInput, setPullInput] = useState('');
  const [agentId, setAgentId] = useState('');
  const [runtimeSettings, setRuntimeSettings] = useState<RuntimeSettingsValue>({
    gpuPlacement: { mode: 'auto', gpuIndices: [] },
  });
  const providerActionsDisabled = !mutationsEnabled || busy || provider.availability !== 'online';
  const [importRuntime, setImportRuntime] = useState<LocalAiProviderId>('unsloth');

  const availabilityBadge =
    provider.availability === 'online'
      ? 'ONLINE'
      : provider.availability === 'degraded'
        ? 'DEGRADED'
        : provider.availability === 'not_installed'
          ? 'NOT INSTALLED'
          : 'OFFLINE';
  const badgeTone =
    provider.availability === 'online'
      ? 'success'
      : provider.availability === 'degraded'
        ? 'warning'
        : 'neutral';

  const runningCount = provider.models.filter((m) => m.status === 'running').length;
  const subtitle = `${runningCount} running · ${provider.models.length} installed${provider.endpoint ? ` · ${provider.endpoint}` : ''}`;

  function triggerLoad(model: LocalAiModelRecord) {
    const assessment = assessVramSubscription(telemetry, model, runtimeSettings.gpuPlacement);
    onRequestConfirm({
      title: `Load ${model.name}?`,
      description: `Loads ${model.name} on ${provider.label}; runtime settings are controlled on the host.`,
      warning: assessment.reason,
      confirmLabel: 'Load Model',
      destructive: assessment.severity === 'critical',
      onConfirm: () => onLoadModel(provider.id, {
        modelId: model.id,
        contextLength: runtimeSettings.contextLengthOverride ?? model.contextLength,
        gpuPlacement: runtimeSettings.gpuPlacement,
        confirmed: true,
      }),
    });
  }

  function triggerUnload(model: LocalAiModelRecord) {
    onRequestConfirm({
      title: `Unload ${model.name}?`,
      description: `Unloading an active model from ${provider.label} frees GPU VRAM and interrupts any agent currently streaming from it.`,
      confirmLabel: 'Unload Model',
      destructive: true,
      onConfirm: () => onUnloadModel(provider.id, model.id),
    });
  }

  function triggerPull(modelId: string, sizeLabel?: string, sourceRepo?: string, target?: LocalAiProviderId) {
    const trimmed = modelId.trim();
    if (!trimmed) return;
    onRequestConfirm({
      title: `Download ${trimmed}?`,
      description: `Pulls model weights onto your Windows host via ${provider.label}${sizeLabel ? ` (~${sizeLabel})` : ''}.`,
      confirmLabel: 'Start Download',
      onConfirm: () => {
        onPullModel(provider.id, trimmed, sourceRepo, target);
        setPullInput('');
      },
    });
  }


  return (
    <LocalAiCollapsibleCard
      title={provider.label}
      subtitle={subtitle}
      badge={availabilityBadge}
      badgeTone={badgeTone}
      defaultOpen={provider.id === 'unsloth' || runningCount > 0}
      palette={palette}
      testID={`local-ai-provider-${provider.id}`}>
      {provider.endpoint ? (
        <Text style={{ color: palette.muted, fontSize: 12 }}>
          Endpoint (redacted): {provider.endpoint} {provider.version ? `· v${provider.version}` : ''}
        </Text>
      ) : null}
      {provider.detail ? <Text style={{ color: palette.muted, fontSize: 12 }}>{provider.detail}</Text> : null}

      <CapabilityPills provider={provider} palette={palette} />
      <RuntimeSettingsPanel
        capabilities={provider.capabilities}
        telemetry={telemetry}
        palette={palette}
        disabled={providerActionsDisabled}
        onChange={setRuntimeSettings}
      />

      {assignments.map((assignment) => (
        <Text key={assignment.agentId} style={{ color: palette.muted, fontSize: 12 }}>
          Saved assignment: {assignment.agentLabel} · {assignment.modelId}
          {assignment.gpuPlacement.mode === 'single' ? ` · GPU ${assignment.gpuPlacement.gpuIndices[0]}` : ''}
        </Text>
      ))}
      {onAssignModel && provider.capabilities.load ? (
        <TextInput
          dense
          mode="outlined"
          label="Agent ID"
          autoCapitalize="none"
          autoCorrect={false}
          disabled={providerActionsDisabled}
          value={agentId}
          onChangeText={setAgentId}
        />
      ) : null}

      {/* Installed & Running Models */}
      {provider.models.length === 0 ? (
        <Text style={{ color: palette.muted, fontSize: 12 }}>
          No models reported for {provider.label}.
        </Text>
      ) : (
        provider.models.map((model) => {
          const assessment = assessVramSubscription(telemetry, model, runtimeSettings.gpuPlacement);
          return (
            <View
              key={model.id}
              style={[styles.modelRow, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]}>
              <View style={styles.rowBetween}>
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13, flex: 1 }}>
                  {model.name}
                </Text>
                <Text
                  style={{
                    color: model.status === 'running' ? palette.success : palette.muted,
                    fontSize: 11,
                    fontWeight: '700',
                  }}>
                  {model.status.toUpperCase()}
                </Text>
              </View>
              <Text style={{ color: palette.muted, fontSize: 11 }}>
                Source: {model.source} · Runtime: {model.runtime}
                {model.quantization ? ` · ${model.quantization}` : ''}
                {model.contextLength ? ` · ${model.contextLength} ctx` : ''}
                {model.allocatedVramMb
                  ? ` · ${formatMbAsGb(model.allocatedVramMb)} VRAM`
                  : ` · est. ${formatMbAsGb(assessment.requiredVramMb)}`}
              </Text>
              {assessment.severity !== 'ok' && model.status !== 'running' ? (
                <Text
                  style={{
                    color: assessment.severity === 'critical' ? palette.danger : palette.warning,
                    fontSize: 11,
                  }}
                  testID={`vram-warning-${provider.id}-${model.id}`}>
                  {assessment.reason}
                </Text>
              ) : null}
              <View style={styles.actionRow}>
                {onAssignModel && provider.capabilities.load &&
                    (model.status === 'installed' || model.status === 'running') ? (
                  <Button
                    compact
                    mode="outlined"
                    disabled={providerActionsDisabled || !agentId.trim()}
                    onPress={() => {
                      const selectedAgent = agentId.trim();
                      onRequestConfirm({
                        title: `Assign ${model.name} to ${selectedAgent}?`,
                        description: 'The gateway checks available VRAM, loads the model and saves the assignment.',
                        warning: assessment.reason,
                        confirmLabel: 'Assign Model',
                        onConfirm: () =>
                          onAssignModel(selectedAgent, {
                            provider: provider.id,
                            modelId: model.id,
                            contextLength: runtimeSettings.contextLengthOverride ?? model.contextLength,
                            gpuPlacement: runtimeSettings.gpuPlacement,
                          }),
                      });
                    }}>
                    Assign
                  </Button>
                ) : null}
                {model.status === 'running' ? (
                  <Button
                    compact
                    mode="outlined"
                    disabled={providerActionsDisabled || !provider.capabilities.unload}
                    onPress={() => triggerUnload(model)}>
                    Unload
                  </Button>
                ) : (
                  <Button
                    compact
                    mode="contained"
                    disabled={providerActionsDisabled || !provider.capabilities.load}
                    onPress={() => triggerLoad(model)}>
                    Load
                  </Button>
                )}
              </View>
            </View>
          );
        })
      )}

      {/* Active Downloads with Progress + Pause/Cancel */}
      {provider.downloads.map((op) => (
        <View
          key={op.operationId}
          style={[styles.modelRow, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]}>
          <View style={styles.rowBetween}>
            <Text style={{ color: palette.text, fontWeight: '600', fontSize: 12 }}>
              Download: {op.modelId}
            </Text>
            <Text style={{ color: palette.tint, fontSize: 12 }}>
              {op.progressPercent !== undefined ? `${op.progressPercent}%` : op.status}
            </Text>
          </View>
          <View style={styles.actionRow}>
            {provider.capabilities.pauseDownload && op.status === 'downloading' ? (
              <Button
                compact
                mode="outlined"
                disabled={providerActionsDisabled}
                onPress={() => onCancelOperation(op.operationId, provider.id, 'pause')}>
                Pause
              </Button>
            ) : null}
            <Button
              compact
              mode="text"
              textColor={palette.danger}
              disabled={providerActionsDisabled || !provider.capabilities.cancelOperation}
              onPress={() =>
                onRequestConfirm({
                  title: `Cancel download ${op.modelId}?`,
                  description: 'Stops the in-progress transfer on the host gateway.',
                  confirmLabel: 'Cancel Download',
                  destructive: true,
                  onConfirm: () => onCancelOperation(op.operationId, provider.id, 'cancel'),
                })
              }>
              Cancel
            </Button>
          </View>
        </View>
      ))}

      {/* Pull / Unsloth Verified Hugging Face GGUF & Native Catalog */}
      {provider.capabilities.pull ? (
        <View style={[styles.subBox, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]}>
          <Text style={{ color: palette.text, fontWeight: '600', fontSize: 12 }}>
            {provider.id === 'unsloth'
              ? 'Unsloth Native & Verified Hugging Face GGUF Source'
              : `Pull Model into ${provider.label}`}
          </Text>
          <View style={styles.pullRow}>
            <View style={{ flex: 1 }}>
              <TextInput
                dense
                mode="outlined"
                autoCapitalize="none"
                autoCorrect={false}
                value={pullInput}
                onChangeText={setPullInput}
                placeholder={
                  provider.id === 'unsloth'
                    ? 'unsloth/Qwen2.5-Coder-14B-Instruct-GGUF'
                    : 'qwen2.5-coder:14b'
                }
              />
            </View>
            <Button
              mode="outlined"
              disabled={providerActionsDisabled || !pullInput.trim()}
              onPress={() => triggerPull(pullInput)}>
              Pull
            </Button>
          </View>

          {provider.id === 'unsloth' && unslothCatalog.length > 0 ? (
            <View style={{ gap: 8 }}>
              <View style={styles.pillWrap}>
                {(['unsloth', 'ollama', 'lm_studio', 'llama_cpp'] as LocalAiProviderId[]).map((rt) => (
                  <Pressable
                    key={rt}
                    accessibilityRole="button"
                    onPress={() => setImportRuntime(rt)}
                    style={[
                      styles.choiceChip,
                      {
                        borderColor: importRuntime === rt ? palette.tint : palette.border,
                        backgroundColor: importRuntime === rt ? `${palette.tint}22` : 'transparent',
                      },
                    ]}>
                    <Text style={{ color: importRuntime === rt ? palette.tint : palette.muted, fontSize: 11 }}>
                      Target: {rt}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {unslothCatalog.map((artifact) => (
                <View key={`${artifact.repoId}:${artifact.filename}`} style={styles.catalogRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ color: palette.text, fontSize: 12, fontWeight: '600' }}>
                      {artifact.repoId}
                    </Text>
                    <Text style={{ color: palette.muted, fontSize: 11 }}>
                      {artifact.filename} · {artifact.quantization} · rec. {formatMbAsGb(artifact.recommendedVramMb)}
                      {artifact.nativePythonSupported ? ' · FastLanguageModel native ready' : ''}
                    </Text>
                  </View>
                  <Button
                    compact
                    mode="outlined"
                    disabled={providerActionsDisabled}
                    onPress={() =>
                      triggerPull(
                        artifact.filename,
                        formatMbAsGb(Math.ceil(artifact.sizeBytes / (1024 * 1024))),
                        artifact.repoId,
                        importRuntime,
                      )
                    }>
                    Fetch
                  </Button>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </LocalAiCollapsibleCard>
  );
}

const styles = StyleSheet.create({
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  capPill: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3 },
  subBox: { borderRadius: 12, borderWidth: 1, padding: 10, gap: 8 },
  choiceChip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 },
  modelRow: { borderRadius: 12, borderWidth: 1, padding: 10, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  actionRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  pullRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  catalogRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 },
});
