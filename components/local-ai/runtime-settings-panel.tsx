import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { TextInput } from '@/components/ui/text-input';
import type { HostTelemetrySnapshot, ModelGpuPlacement, ProviderCapabilities } from '@/lib/local-ai/types';

import type { LocalAiPalette } from './local-ai-card';

export type RuntimeSettingsValue = {
  contextLengthOverride?: number;
  gpuPlacement: ModelGpuPlacement;
};

function parsePositiveInteger(value: string): number | undefined {
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function parseTensorSplit(value: string): number[] | undefined {
  const values = value
    .split(',')
    .map((item) => Number.parseFloat(item.trim()))
    .filter((item) => Number.isFinite(item) && item > 0);
  return values.length ? values : undefined;
}

export function RuntimeSettingsPanel({
  capabilities,
  telemetry,
  palette,
  disabled,
  onChange,
}: {
  capabilities: ProviderCapabilities;
  telemetry?: HostTelemetrySnapshot;
  palette: LocalAiPalette;
  disabled: boolean;
  onChange: (value: RuntimeSettingsValue) => void;
}) {
  const [contextLengthDraft, setContextLengthDraft] = useState('');
  const [placementMode, setPlacementMode] = useState<ModelGpuPlacement['mode']>('auto');
  const [splitDraft, setSplitDraft] = useState('');
  const [selectedGpuIndices, setSelectedGpuIndices] = useState<number[]>([]);

  const availableGpuIndices = useMemo(
    () => (telemetry?.gpus ?? []).map((gpu) => gpu.index).sort((a, b) => a - b),
    [telemetry?.gpus],
  );
  const normalizedGpuIndices = useMemo(
    () => selectedGpuIndices.filter((index) => availableGpuIndices.includes(index)).sort((a, b) => a - b),
    [availableGpuIndices, selectedGpuIndices],
  );
  const contextLengthOverride = useMemo(() => parsePositiveInteger(contextLengthDraft), [contextLengthDraft]);
  const tensorSplit = useMemo(
    () => (placementMode === 'split' ? parseTensorSplit(splitDraft) : undefined),
    [placementMode, splitDraft],
  );
  const gpuPlacement: ModelGpuPlacement = useMemo(() => {
    if (placementMode === 'auto') return { mode: 'auto', gpuIndices: [] };
    if (placementMode === 'single') {
      return {
        mode: 'single',
        gpuIndices: normalizedGpuIndices.length
          ? [normalizedGpuIndices[0]]
          : (availableGpuIndices[0] !== undefined ? [availableGpuIndices[0]] : []),
      };
    }
    return {
      mode: 'split',
      gpuIndices: normalizedGpuIndices.length > 1 ? normalizedGpuIndices : availableGpuIndices.slice(0, 2),
      ...(tensorSplit ? { tensorSplit } : {}),
    };
  }, [availableGpuIndices, normalizedGpuIndices, placementMode, tensorSplit]);

  useEffect(() => {
    onChange({ contextLengthOverride, gpuPlacement });
  }, [contextLengthOverride, gpuPlacement, onChange]);

  function toggleGpuIndex(index: number) {
    if (placementMode === 'single') {
      setSelectedGpuIndices([index]);
      return;
    }
    setSelectedGpuIndices((prev) => (prev.includes(index) ? prev.filter((item) => item !== index) : [...prev, index]));
  }

  return (
    <View style={[styles.subBox, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]}>
      <Text style={{ color: palette.text, fontWeight: '600', fontSize: 12 }}>
        Runtime Settings (applied on confirm)
      </Text>
      <TextInput
        dense
        mode="outlined"
        keyboardType="number-pad"
        value={contextLengthDraft}
        onChangeText={setContextLengthDraft}
        placeholder="Context length override (optional)"
        disabled={disabled || !capabilities.contextConfig}
      />
      <View style={styles.pillWrap}>
        {(['auto', 'single', 'split'] as const).map((mode) => {
          const splitUnsupported = mode === 'split' && !capabilities.multiGpuSplit;
          const selected = placementMode === mode;
          return (
            <Pressable
              key={mode}
              accessibilityRole="button"
              onPress={() => {
                if (splitUnsupported) return;
                setPlacementMode(mode);
                if (mode === 'auto') setSelectedGpuIndices([]);
              }}
              style={[
                styles.choiceChip,
                {
                  borderColor: selected ? palette.tint : palette.border,
                  backgroundColor: selected ? `${palette.tint}22` : 'transparent',
                  opacity: splitUnsupported ? 0.6 : 1,
                },
              ]}>
              <Text style={{ color: selected ? palette.tint : palette.muted, fontSize: 11 }}>
                GPU: {mode}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {placementMode !== 'auto' && availableGpuIndices.length > 0 ? (
        <View style={styles.pillWrap}>
          {availableGpuIndices.map((index) => {
            const selected = normalizedGpuIndices.includes(index);
            return (
              <Pressable
                key={index}
                accessibilityRole="button"
                onPress={() => toggleGpuIndex(index)}
                style={[
                  styles.choiceChip,
                  {
                    borderColor: selected ? palette.success : palette.border,
                    backgroundColor: selected ? `${palette.success}22` : 'transparent',
                  },
                ]}>
                <Text style={{ color: selected ? palette.success : palette.muted, fontSize: 11 }}>
                  GPU {index}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {placementMode === 'split' ? (
        <TextInput
          dense
          mode="outlined"
          value={splitDraft}
          onChangeText={setSplitDraft}
          placeholder="Tensor split weights (optional), e.g. 0.6,0.4"
          disabled={disabled || !capabilities.multiGpuSplit}
        />
      ) : null}
      <Text style={{ color: palette.muted, fontSize: 11 }}>
        {capabilities.contextConfig
          ? 'Context override supported by this provider.'
          : 'Context override not reported by this provider.'}{' '}
        {capabilities.multiGpuSplit
          ? 'Split-GPU placement is supported.'
          : 'Split-GPU placement not reported by this provider.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  subBox: { borderRadius: 12, borderWidth: 1, padding: 10, gap: 8 },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  choiceChip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 },
});
