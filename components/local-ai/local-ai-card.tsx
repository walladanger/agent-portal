import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Modal, Portal, Text } from 'react-native-paper';

import { Colors, Fonts } from '@/constants/theme';
import type { LocalAiConnectionPhase } from '@/providers/local-ai-lifecycle';

export type LocalAiPalette = (typeof Colors)['dark'];

export function LocalAiCollapsibleCard({
  title,
  subtitle,
  badge,
  badgeTone = 'neutral',
  defaultOpen = true,
  palette,
  testID,
  children,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  badgeTone?: 'success' | 'warning' | 'danger' | 'neutral';
  defaultOpen?: boolean;
  palette: LocalAiPalette;
  testID?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const toneColor =
    badgeTone === 'success'
      ? palette.success
      : badgeTone === 'warning'
        ? palette.warning
        : badgeTone === 'danger'
          ? palette.danger
          : palette.muted;

  return (
    <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]} testID={testID}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={title}
        onPress={() => setOpen((v) => !v)}
        style={styles.header}
        testID={testID ? `${testID}-toggle` : undefined}>
        <MaterialCommunityIcons
          name={open ? 'chevron-down' : 'chevron-right'}
          size={20}
          color={palette.muted}
        />
        <View style={styles.headerText}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>{title}</Text>
          {subtitle ? (
            <Text numberOfLines={1} style={[styles.cardSubtitle, { color: palette.muted }]}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {badge ? (
          <View style={[styles.badge, { borderColor: toneColor, backgroundColor: `${toneColor}20` }]}>
            <Text style={[styles.badgeText, { color: toneColor }]}>{badge}</Text>
          </View>
        ) : null}
      </Pressable>
      {open ? <View style={[styles.body, { borderTopColor: palette.border }]}>{children}</View> : null}
    </View>
  );
}

export function ConnectionStatusBanner({
  phase,
  routeLabel,
  lastSuccessAt,
  errorMessage,
  keepInferenceAlive,
  palette,
  onRefresh,
  isRefreshing,
}: {
  phase: LocalAiConnectionPhase;
  routeLabel: string;
  lastSuccessAt?: number;
  errorMessage?: string;
  keepInferenceAlive: boolean;
  palette: LocalAiPalette;
  onRefresh: () => void;
  isRefreshing: boolean;
}) {
  const pillConfig: Record<LocalAiConnectionPhase, { label: string; color: string }> = {
    live: { label: 'LIVE GATEWAY', color: palette.success },
    connecting: { label: 'CONNECTING', color: palette.tint },
    stale: { label: 'STALE DATA', color: palette.warning },
    reconnecting: { label: 'RECONNECTING', color: palette.warning },
    unpaired: { label: 'UNPAIRED PREVIEW', color: palette.muted },
    offline: { label: 'OFFLINE', color: palette.danger },
    auth_error: { label: 'AUTH REQUIRED', color: palette.danger },
    revoked: { label: 'TOKEN REVOKED', color: palette.danger },
  };
  const pill = pillConfig[phase];
  const lastUpdated = lastSuccessAt ? new Date(lastSuccessAt).toLocaleTimeString() : undefined;
  const showBanner = phase !== 'live';

  return (
    <View style={styles.bannerWrap}>
      <View style={[styles.pillBar, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={[styles.statusPill, { borderColor: pill.color, backgroundColor: `${pill.color}22` }]} testID="local-ai-status-pill">
          <View style={[styles.dot, { backgroundColor: pill.color }]} />
          <Text style={[styles.pillText, { color: pill.color }]}>{pill.label}</Text>
        </View>
        <Text numberOfLines={1} style={[styles.routeText, { color: palette.muted }]}>
          {routeLabel}
          {lastUpdated ? ` | updated ${lastUpdated}` : ''}
        </Text>
        <Button compact mode="text" loading={isRefreshing} onPress={onRefresh} testID="local-ai-refresh-btn">
          Refresh
        </Button>
      </View>

      {showBanner ? (
        <View
          style={[
            styles.staleBanner,
            {
              backgroundColor: palette.surfaceSolid,
              borderColor: phase === 'unpaired' ? palette.border : pill.color,
            },
          ]}
          testID="local-ai-state-banner">
          <MaterialCommunityIcons
            name={phase === 'unpaired' ? 'information-outline' : 'alert-circle-outline'}
            size={18}
            color={phase === 'unpaired' ? palette.tint : pill.color}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.bannerTitle, { color: palette.text }]}>
              {phase === 'unpaired'
                ? 'Offline Fixture Preview — Pair with Agent Link Companion for live host telemetry'
                : phase === 'stale'
                  ? 'Telemetry is stale — read-only refresh available; offline mutations disabled'
                  : phase === 'revoked'
                    ? 'Device token revoked — re-pair phone before sending host commands'
                    : 'Gateway disconnected — bounded reconnect active; mutations blocked while offline'}
            </Text>
            {errorMessage ? (
              <Text style={[styles.bannerSub, { color: palette.muted }]}>{errorMessage}</Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {keepInferenceAlive ? (
        <Text style={[styles.keepAliveNote, { color: palette.muted }]}>
          Host inference runs independently on your PC and continues when Agent Portal closes.
        </Text>
      ) : null}
    </View>
  );
}

export type PendingConfirmAction = {
  title: string;
  description: string;
  warning?: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
};

export function LocalAiConfirmModal({
  pending,
  busy,
  palette,
  onCancel,
}: {
  pending?: PendingConfirmAction;
  busy: boolean;
  palette: LocalAiPalette;
  onCancel: () => void;
}) {
  return (
    <Portal>
      <Modal
        visible={Boolean(pending)}
        onDismiss={busy ? undefined : onCancel}
        contentContainerStyle={[styles.modalBox, { backgroundColor: palette.sheet, borderColor: palette.border }]}>
        {pending ? (
          <View style={{ gap: 12 }} testID="local-ai-confirm-modal">
            <Text style={[styles.modalTitle, { color: palette.text }]}>{pending.title}</Text>
            <Text style={{ color: palette.muted, fontSize: 14 }}>{pending.description}</Text>
            {pending.warning ? (
              <View style={[styles.warningBox, { borderColor: palette.warning, backgroundColor: `${palette.warning}1c` }]}>
                <Text style={{ color: palette.warning, fontSize: 13 }}>{pending.warning}</Text>
              </View>
            ) : null}
            <View style={styles.modalActions}>
              <Button disabled={busy} onPress={onCancel}>
                Cancel
              </Button>
              <Button
                mode="contained"
                loading={busy}
                disabled={busy}
                buttonColor={pending.destructive ? palette.danger : palette.tint}
                onPress={pending.onConfirm}
                testID="local-ai-confirm-submit">
                {pending.confirmLabel}
              </Button>
            </View>
          </View>
        ) : null}
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 13 },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: { fontFamily: Fonts.display, fontSize: 16, fontWeight: '700' },
  cardSubtitle: { fontSize: 12 },
  badge: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 3 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  body: { borderTopWidth: StyleSheet.hairlineWidth, padding: 14, gap: 12 },
  bannerWrap: { gap: 8 },
  pillBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
    paddingLeft: 10,
    paddingRight: 6,
    paddingVertical: 6,
  },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontSize: 11, fontWeight: '700' },
  routeText: { flex: 1, fontSize: 12 },
  staleBanner: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 14, borderWidth: 1, padding: 12 },
  bannerTitle: { fontSize: 13, fontWeight: '600' },
  bannerSub: { fontSize: 12 },
  keepAliveNote: { fontSize: 12, paddingHorizontal: 4 },
  modalBox: { margin: 20, borderRadius: 20, borderWidth: 1, padding: 18, maxWidth: 480, alignSelf: 'center', width: '90%' },
  modalTitle: { fontFamily: Fonts.display, fontSize: 18, fontWeight: '700' },
  warningBox: { borderRadius: 12, borderWidth: 1, padding: 10 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
});
