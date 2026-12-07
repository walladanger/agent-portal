import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import type {
  GatewayAgentSessionSummary,
  GatewayStatusSnapshot,
  HostTelemetrySnapshot,
  OpenBotBridgeStatus,
} from '@/lib/local-ai/types';
import { formatMbAsGb } from '@/lib/local-ai/vram';

import { LocalAiCollapsibleCard, type LocalAiPalette } from './local-ai-card';

function ProgressMeter({
  ratio,
  color,
  palette,
}: {
  ratio: number;
  color: string;
  palette: LocalAiPalette;
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  return (
    <View style={[styles.meterTrack, { backgroundColor: palette.surfaceAlt }]}>
      <View style={[styles.meterFill, { width: `${Math.round(clamped * 100)}%`, backgroundColor: color }]} />
    </View>
  );
}

export function HostTelemetryCard({
  isFixturePreview,
  telemetry,
  status,
  opencodeSessions,
  openbotStatus,
  palette,
}: {
  isFixturePreview: boolean;
  telemetry?: HostTelemetrySnapshot;
  status: GatewayStatusSnapshot;
  opencodeSessions: GatewayAgentSessionSummary[];
  openbotStatus: OpenBotBridgeStatus;
  palette: LocalAiPalette;
}) {
  const badge = isFixturePreview
    ? 'PREVIEW (NO LIVE DATA)'
    : telemetry?.health === 'healthy'
      ? 'HEALTHY'
      : telemetry?.health === 'degraded'
        ? 'DEGRADED'
        : 'OFFLINE';
  const badgeTone = isFixturePreview
    ? 'neutral'
    : telemetry?.health === 'healthy'
      ? 'success'
      : telemetry?.health === 'degraded'
        ? 'warning'
        : 'danger';

  const subtitle = telemetry
    ? `${telemetry.gpus.length} GPU(s) · ${formatMbAsGb(telemetry.aggregateVramUsedMb)} / ${formatMbAsGb(telemetry.aggregateVramTotalMb)} Compute VRAM`
    : 'Awaiting live host telemetry from gateway';

  return (
    <LocalAiCollapsibleCard
      title="Host & GPU Telemetry"
      subtitle={subtitle}
      badge={badge}
      badgeTone={badgeTone}
      palette={palette}
      testID="local-ai-telemetry-card">
      {!telemetry ? (
        <View style={[styles.emptyBox, { borderColor: palette.border, backgroundColor: palette.surfaceSolid }]}>
          <Text style={{ color: palette.text, fontWeight: '600', fontSize: 13 }}>
            No live hardware telemetry reported yet
          </Text>
          <Text style={{ color: palette.muted, fontSize: 12 }}>
            Live CPU, RAM, per-GPU temperature, wattage, utilization, and compute VRAM are never fabricated. Pair with your Windows host gateway to stream real hardware readings.
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.metricsRow}>
            <View style={[styles.metricTile, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]}>
              <Text style={[styles.metricLabel, { color: palette.muted }]}>Host & CPU</Text>
              <Text style={[styles.metricValue, { color: palette.text }]}>
                {telemetry.cpuUtilizationPercent !== undefined ? `${Math.round(telemetry.cpuUtilizationPercent)}% CPU` : 'CPU n/a'}
              </Text>
              <Text style={{ color: palette.muted, fontSize: 11 }}>
                {telemetry.hostname ?? 'Windows Host'}
              </Text>
            </View>
            <View style={[styles.metricTile, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]}>
              <Text style={[styles.metricLabel, { color: palette.muted }]}>System RAM</Text>
              <Text style={[styles.metricValue, { color: palette.text }]}>
                {telemetry.ramUsedMb !== undefined && telemetry.ramTotalMb !== undefined ? `${formatMbAsGb(telemetry.ramUsedMb)} / ${formatMbAsGb(telemetry.ramTotalMb)}` : 'RAM n/a'}
              </Text>
              <ProgressMeter
                ratio={(telemetry.ramTotalMb ?? 0) > 0 ? (telemetry.ramUsedMb ?? 0) / telemetry.ramTotalMb! : 0}
                color={palette.tint}
                palette={palette}
              />
            </View>
          </View>

          <View style={[styles.aggregateBox, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]}>
            <View style={styles.rowBetween}>
              <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>
                Aggregate Compute VRAM ({telemetry.gpus.length} GPUs)
              </Text>
              <Text style={{ color: palette.tint, fontWeight: '700', fontSize: 13 }}>
                {telemetry.gpus.length ? `${formatMbAsGb(telemetry.aggregateVramUsedMb)} / ${formatMbAsGb(telemetry.aggregateVramTotalMb)}` : 'Unavailable'}
              </Text>
            </View>
            <ProgressMeter
              ratio={telemetry.aggregateVramTotalMb > 0 ? telemetry.aggregateVramUsedMb / telemetry.aggregateVramTotalMb : 0}
              color={
                telemetry.aggregateVramTotalMb > 0 && telemetry.aggregateVramUsedMb / telemetry.aggregateVramTotalMb > 0.88
                  ? palette.warning
                  : palette.success
              }
              palette={palette}
            />
          </View>

          {telemetry.gpus.map((gpu) => {
            const ratio = gpu.vramTotalMb > 0 ? gpu.vramUsedMb / gpu.vramTotalMb : 0;
            return (
              <View
                key={gpu.index}
                style={[styles.gpuBox, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]}
                testID={`local-ai-gpu-${gpu.index}`}>
                <View style={styles.rowBetween}>
                  <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>
                    GPU {gpu.index}: {gpu.name}
                  </Text>
                  <Text style={{ color: palette.muted, fontSize: 12 }}>
                    {formatMbAsGb(gpu.vramUsedMb)} / {formatMbAsGb(gpu.vramTotalMb)}
                  </Text>
                </View>
                <ProgressMeter
                  ratio={ratio}
                  color={ratio > 0.9 ? palette.danger : ratio > 0.78 ? palette.warning : palette.tint}
                  palette={palette}
                />
                <View style={styles.gpuStatsRow}>
                  <Text style={[styles.statChip, { color: palette.muted }]}>
                    Temp: {gpu.temperatureC !== undefined ? `${Math.round(gpu.temperatureC)}°C` : 'n/a'}
                  </Text>
                  <Text style={[styles.statChip, { color: palette.muted }]}>
                    Util: {gpu.utilizationPercent !== undefined ? `${Math.round(gpu.utilizationPercent)}%` : 'n/a'}
                  </Text>
                  <Text style={[styles.statChip, { color: palette.muted }]}>
                    Power:{' '}
                    {gpu.powerWatts !== undefined
                      ? `${Math.round(gpu.powerWatts)}W${gpu.powerLimitWatts ? `/${Math.round(gpu.powerLimitWatts)}W` : ''}`
                      : 'n/a'}
                  </Text>
                </View>
                {gpu.activeModels.length > 0 ? (
                  <Text style={{ color: palette.success, fontSize: 11 }}>
                    Loaded: {gpu.activeModels.join(', ')}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </>
      )}

      <View style={[styles.sessionsSummary, { borderColor: palette.border }]}>
        <Text style={{ color: palette.text, fontWeight: '600', fontSize: 13 }}>
          Active Runtime Summary
        </Text>
        <Text style={{ color: palette.muted, fontSize: 12 }}>
          Loaded models: {status.activeModelCount} · OpenCode sessions: {opencodeSessions.length} · OpenBot bridge:{' '}
          {openbotStatus.connected ? `Connected (${openbotStatus.mode})` : 'Offline'} ({openbotStatus.activeTasks.length} tasks)
        </Text>
      </View>
    </LocalAiCollapsibleCard>
  );
}

const styles = StyleSheet.create({
  emptyBox: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 4 },
  metricsRow: { flexDirection: 'row', gap: 10 },
  metricTile: { flex: 1, borderRadius: 12, borderWidth: 1, padding: 10, gap: 6 },
  metricLabel: { fontSize: 11, fontWeight: '600' },
  metricValue: { fontSize: 15, fontWeight: '700' },
  aggregateBox: { borderRadius: 12, borderWidth: 1, padding: 10, gap: 8 },
  gpuBox: { borderRadius: 12, borderWidth: 1, padding: 10, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  gpuStatsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  statChip: { fontSize: 12 },
  meterTrack: { height: 7, borderRadius: 4, overflow: 'hidden' },
  meterFill: { height: '100%', borderRadius: 4 },
  sessionsSummary: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 2 },
});
