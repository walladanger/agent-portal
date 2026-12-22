import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Keyboard, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { AttachmentPreview } from '@/components/chat/attachment-preview';
import { styles } from '@/components/chat/chat-view-styles';
import { OverlaySheet } from '@/components/ui/overlay-sheet';
import { Colors } from '@/constants/theme';
import type { LinkedPullRequest, SessionArtifact } from '@/lib/opencode/session-links';

type Palette = typeof Colors.light;

type SessionPillsProps = {
  artifacts: SessionArtifact[];
  blocked: boolean;
  currentSessionId?: string;
  diffAdditions: number;
  diffCount: number;
  diffDeletions: number;
  hasDiffTotals: boolean;
  linkedPullRequests: LinkedPullRequest[];
  onOpenDiff: () => void;
  palette: Palette;
  progressAction?: ReactNode;
};

function artifactIcon(mime: string): ComponentProps<typeof MaterialCommunityIcons>['name'] {
  if (mime.startsWith('image/')) return 'file-image-outline';
  if (mime.startsWith('audio/')) return 'file-music-outline';
  if (mime.startsWith('video/')) return 'file-video-outline';
  return 'file-document-outline';
}

export function SessionPills({
  artifacts,
  blocked,
  currentSessionId,
  diffAdditions,
  diffCount,
  diffDeletions,
  hasDiffTotals,
  linkedPullRequests,
  onOpenDiff,
  palette,
  progressAction,
}: SessionPillsProps) {
  const { t } = useTranslation();
  const [prsVisible, setPrsVisible] = useState(false);
  const [artifactsVisible, setArtifactsVisible] = useState(false);
  const [selectedArtifact, setSelectedArtifact] = useState<SessionArtifact>();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- switching sessions dismisses local overlays.
    setPrsVisible(false);
    setArtifactsVisible(false);
    setSelectedArtifact(undefined);
  }, [currentSessionId]);

  useEffect(() => {
    if (!blocked) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- pending interactions dismiss local overlays.
    setPrsVisible(false);
    setArtifactsVisible(false);
    setSelectedArtifact(undefined);
  }, [blocked]);

  const showDiff = diffCount > 0;
  const showPrs = linkedPullRequests.length > 0;
  const showArtifacts = artifacts.length > 0;
  if (!showDiff && !showPrs && !showArtifacts) return null;

  const pillSurface = {
    backgroundColor: palette.chromeAlt,
    borderColor: palette.chromeAltBorder,
    borderWidth: palette.chromeAltBorderWidth,
  };
  const diffAccessibilityLabel = `${t('chat:cards.reviewChanges')}. ${hasDiffTotals
    ? t('chat:diff.filesChangedCompact', { files: diffCount, count: diffCount, additions: diffAdditions, deletions: diffDeletions })
    : t('chat:diff.filesChangedSimple', { files: diffCount, count: diffCount })}`;

  return (
    <>
      <View style={pillStyles.row} testID="chat-session-pills">
        {progressAction ? <View style={pillStyles.progressSpacer} /> : null}
        <View style={pillStyles.group}>
          {showDiff ? (
            <Pressable
              testID="chat-changes-chip"
              accessibilityRole="button"
              accessibilityLabel={diffAccessibilityLabel}
              hitSlop={8}
              onPress={() => { Keyboard.dismiss(); onOpenDiff(); }}
              style={({ pressed }) => [pillStyles.pill, pillSurface, { opacity: pressed ? 0.75 : 1 }]}>
              <Text numberOfLines={1} style={[pillStyles.label, { color: palette.onChrome }]}>{t('chat:pills.diff')}</Text>
              {hasDiffTotals ? <>
                <Text numberOfLines={1} style={[pillStyles.label, { color: palette.success }]}>+{diffAdditions}</Text>
                <Text numberOfLines={1} style={[pillStyles.label, { color: palette.danger }]}>−{diffDeletions}</Text>
              </> : null}
            </Pressable>
          ) : null}
          {showPrs ? (
            <Pressable
              testID="chat-prs-pill"
              accessibilityRole="button"
              accessibilityLabel={t('chat:pills.openPrs', { total: linkedPullRequests.length })}
              hitSlop={8}
              onPress={() => { Keyboard.dismiss(); setPrsVisible(true); }}
              style={({ pressed }) => [pillStyles.pill, pillSurface, { opacity: pressed ? 0.75 : 1 }]}>
              <Text numberOfLines={1} style={[pillStyles.label, { color: palette.onChrome }]}>
                {t('chat:pills.prs')} · {linkedPullRequests.length}
              </Text>
            </Pressable>
          ) : null}
          {showArtifacts ? (
            <Pressable
              testID="chat-artifacts-pill"
              accessibilityRole="button"
              accessibilityLabel={t('chat:pills.openArtifacts', { total: artifacts.length })}
              hitSlop={8}
              onPress={() => { Keyboard.dismiss(); setArtifactsVisible(true); }}
              style={({ pressed }) => [pillStyles.pill, pillSurface, { opacity: pressed ? 0.75 : 1 }]}>
              <Text numberOfLines={1} style={[pillStyles.label, { color: palette.onChrome }]}>
                {t('chat:pills.artifacts')} · {artifacts.length}
              </Text>
            </Pressable>
          ) : null}
        </View>
        {progressAction}
      </View>

      <OverlaySheet visible={prsVisible} testID="prs-overlay" title={t('chat:pills.prsTitle')} fitContent onClose={() => setPrsVisible(false)}>
        <View style={pillStyles.overlayList}>
          {linkedPullRequests.length === 0 ? (
            <Text style={[pillStyles.overlayEmpty, { color: palette.muted }]}>{t('chat:pills.noPrs')}</Text>
          ) : null}
          {linkedPullRequests.map((pr) => (
            <Pressable
              key={pr.id}
              testID={`chat-pr-row-${pr.id}`}
              accessibilityRole="link"
              accessibilityLabel={t('chat:pills.openPullRequest', { label: pr.label })}
              onPress={() => { setPrsVisible(false); void Linking.openURL(pr.url).catch(() => undefined); }}
              style={[styles.sessionPickerItemRow, { borderWidth: 1, borderRadius: 16, borderColor: palette.border }]}>
              <MaterialCommunityIcons name="source-pull" size={20} color={palette.tint} />
              <View style={pillStyles.overlayBody}>
                <Text numberOfLines={1} style={[pillStyles.overlayTitle, { color: palette.text }]}>{pr.label}</Text>
                <Text numberOfLines={1} style={[pillStyles.overlayMeta, { color: palette.muted }]}>{pr.host}</Text>
              </View>
              <MaterialCommunityIcons name="open-in-new" size={18} color={palette.muted} />
            </Pressable>
          ))}
        </View>
      </OverlaySheet>

      <OverlaySheet visible={artifactsVisible} testID="artifacts-overlay" title={t('chat:pills.artifactsTitle')} fitContent onClose={() => setArtifactsVisible(false)}>
        <View style={pillStyles.overlayList}>
          {artifacts.length === 0 ? (
            <Text style={[pillStyles.overlayEmpty, { color: palette.muted }]}>{t('chat:pills.noArtifacts')}</Text>
          ) : null}
          {artifacts.map((artifact) => (
            <Pressable
              key={artifact.id}
              testID={`chat-artifact-row-${artifact.id}`}
              accessibilityRole="button"
              accessibilityLabel={t('chat:pills.openArtifact', { name: artifact.filename })}
              onPress={() => { setArtifactsVisible(false); setSelectedArtifact(artifact); }}
              style={[styles.sessionPickerItemRow, { borderWidth: 1, borderRadius: 16, borderColor: palette.border }]}>
              <MaterialCommunityIcons name={artifactIcon(artifact.mime)} size={20} color={palette.tint} />
              <View style={pillStyles.overlayBody}>
                <Text numberOfLines={1} style={[pillStyles.overlayTitle, { color: palette.text }]}>{artifact.filename}</Text>
                <Text numberOfLines={1} style={[pillStyles.overlayMeta, { color: palette.muted }]}>{artifact.mime}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color={palette.muted} />
            </Pressable>
          ))}
        </View>
      </OverlaySheet>

      {selectedArtifact ? (
        <AttachmentPreview attachment={selectedArtifact} onClose={() => setSelectedArtifact(undefined)} />
      ) : null}
    </>
  );
}

const pillStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 6 },
  progressSpacer: { width: 48 },
  group: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6, minWidth: 0 },
  pill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  label: { fontSize: 12, fontWeight: '700', flexShrink: 1 },
  overlayList: { gap: 8 },
  overlayBody: { flex: 1, minWidth: 0, gap: 2 },
  overlayTitle: { fontSize: 14, fontWeight: '600' },
  overlayMeta: { fontSize: 12 },
  overlayEmpty: { fontSize: 13, paddingVertical: 4 },
});
