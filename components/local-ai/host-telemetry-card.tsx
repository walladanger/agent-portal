import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import type {
  HostTelemetrySnapshot,
  OpenBotBridgeStatus,
} from '@/lib/local-ai/types';
import { formatMbAsGb } from '@/lib/local-ai/vram';
import type { LocalAiDashboardViewModel } from '@/providers/local-ai-dashboard';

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
  dashboard,
  telemetry,
  openbotStatus,
  palette,
}: {
  dashboard: LocalAiDashboardViewModel;
  telemetry?: HostTelemetrySnapshot;
  openbotStatus: OpenBotBridgeStatus;
  palette: LocalAiPalette;
}) {
  const subtitle = telemetry
    ? `${telemetry.gpus.length} GPU(s) · ${formatMbAsGb(telemetry.aggregateVramUsedMb)} / ${formatMbAsGb(telemetry.aggregateVramTotalMb)} Compute VRAM`
    : 'Awaiting live host telemetry from gateway';

  return (
    <LocalAiCollapsibleCard
      title="Host & GPU Telemetry"
      subtitle={subtitle}
      badge={dashboard.healthBadge}
      badgeTone={dashboard.healthTone}
      palette={palette}
      testID="local-ai-telemetry-card">
      {dashboard.isStaleOrOffline && dashboard.staleOrOfflineMessage ? (
        <View
          style={[
            styles.staleBox,
            {
              borderColor: dashboard.healthTone === 'danger' ? palette.danger : palette.warning,
              backgroundColor:
                dashboard.healthTone === 'danger' ? `${palette.danger}16` : `${palette.warning}16`,
            },
          ]}
          testID="local-ai-dashboard-stale-notice">
          <Text style={{ color: palette.text, fontWeight: '600', fontSize: 12 }}>
            {dashboard.staleOrOfflineMessage}
          </Text>
          {dashboard.lastReportedAt ? (
            <Text style={{ color: palette.muted, fontSize: 11 }}>
              Last reported: {dashboard.lastReportedAt}
            </Text>
          ) : null}
        </View>
      ) : null}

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
                {telemetry.ramUsedMb !== undefined && telemetry.ramTotalMb !== undefined
                  ? `${formatMbAsGb(telemetry.ramUsedMb)} / ${formatMbAsGb(telemetry.ramTotalMb)}`
                  : 'RAM n/a'}
              </Text>
              <ProgressMeter
                ratio={dashboard.ramRatio ?? 0}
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
              ratio={dashboard.aggregateVramRatio ?? 0}
              color={
                (dashboard.aggregateVramRatio ?? 0) > 0.88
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
          Loaded models: {telemetry ? dashboard.activeModelCount : 'Unavailable'}{' \u00b7 '}OpenCode sessions:{' '}
          {dashboard.sessions.totalOpencodeSessions === undefined
            ? 'Unavailable'
            : `${dashboard.sessions.totalOpencodeSessions} (${dashboard.sessions.activeOpencodeSessions} active)`}{' \u00b7 '}OpenBot bridge:{' '}
          {dashboard.sessions.activeOpenbotTasks === undefined
            ? 'Unavailable'
            : `${openbotStatus.connected ? `Connected (${openbotStatus.mode})` : 'Offline'} (${dashboard.sessions.activeOpenbotTasks} active)`}
        </Text>

        {dashboard.activeModels.length > 0 ? (
          <View style={styles.activeList} testID="local-ai-active-models">
            {dashboard.activeModels.map((model) => (
              <View
                key={model.key}
                style={[styles.activeRow, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontWeight: '600', fontSize: 12 }} numberOfLines={1}>
                  {model.name}
                </Text>
                <Text style={{ color: palette.muted, fontSize: 11 }}>
                  {model.providerLabel}
                  {model.quantization ? ` · ${model.quantization}` : ''}
                  {model.contextLength ? ` · ${model.contextLength} ctx` : ''}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {dashboard.sessions.activeItems.length > 0 ? (
          <View style={styles.activeList} testID="local-ai-active-sessions">
            {dashboard.sessions.activeItems.map((session) => (
              <View
                key={`${session.agent}:${session.id}`}
                style={[styles.activeRow, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontWeight: '600', fontSize: 12 }} numberOfLines={1}>
                  [{session.agent}] {session.title}
                </Text>
                <Text style={{ color: palette.muted, fontSize: 11 }}>
                  {session.status}
                  {session.modelId ? ` · ${session.modelId}` : ''}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </LocalAiCollapsibleCard>
  );
}

const styles = StyleSheet.create({
  staleBox: { borderRadius: 12, borderWidth: 1, padding: 10, gap: 4 },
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
  sessionsSummary: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 6 },
  activeList: { gap: 6, marginTop: 2 },
  activeRow: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 7, gap: 2 },
});
