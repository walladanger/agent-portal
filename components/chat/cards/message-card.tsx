import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { Chip, Divider, IconButton, Menu, Surface, Text } from 'react-native-paper';

import { AttachmentStrip } from '@/components/chat/attachment-strip';
import { MarkdownText } from '@/components/chat/chat-markdown';
import { formatRate, useGenerationRate } from '@/components/chat/use-generation-rate';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { formatTimestamp, type TranscriptEntry } from '@/lib/opencode/format';
import { summarizeTranscriptDetails } from '@/lib/opencode/transcript';
import { formatTokenCount } from '@/lib/opencode/usage';

type TranscriptMessageProps = {
  canSpeak?: boolean;
  copied?: boolean;
  entry: TranscriptEntry;
  flat?: boolean;
  fontSize: number;
  onCopy: () => void;
  onEdit?: () => void;
  onJumpToMessage?: (messageId: string, edge: 'top' | 'bottom') => void;
  onReviewChanges?: (messageId: string) => void;
  onFork?: () => void;
  onRevert?: () => void;
  onToggleSpeak: () => void;
  onTurnOffQueueing?: () => void;
  slim?: boolean;
  speaking?: boolean;
};

function TranscriptMessageImpl({
  canSpeak = false,
  copied = false,
  entry,
  flat = false,
  fontSize,
  onCopy,
  onEdit,
  onJumpToMessage,
  onReviewChanges,
  onFork,
  onRevert,
  onToggleSpeak,
  onTurnOffQueueing,
  slim = false,
  speaking = false,
}: TranscriptMessageProps) {
  const { t } = useTranslation();
  const colorScheme = useColorScheme() ?? 'light';
  const palette = Colors[colorScheme];
  const [tall, setTall] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const isUser = entry.role === 'user';
  const attachments = entry.details.filter((detail) => detail.kind === 'file').map((detail) => ({ uri: detail.uri || '', mime: detail.mime, filename: detail.filename || detail.label }));
  const summaryDetails = entry.details.filter((detail) => detail.kind === 'patch' || detail.kind === 'file' || detail.kind === 'retry');
  const patchSummary = t('chat:cards.updatedPatches', { count: entry.details.filter((detail) => detail.kind === 'patch').length });
  const detailSummary = summarizeTranscriptDetails(summaryDetails, { patches: (count) => t('chat:cards.updatedPatches', { count }), files: (count) => t('chat:cards.fileCount', { count }) });
  const textColor = flat ? palette.text : isUser ? palette.onBubbleUser : palette.onBubbleAssistant;
  const metaColor = flat ? palette.muted : isUser ? palette.onBubbleUser : palette.onBubbleAssistantMuted;
  const accentColor = flat ? palette.tint : isUser ? palette.onBubbleUser : palette.tint;
  const generationRate = useGenerationRate(entry);
  const rateValue = generationRate ? formatRate(generationRate.tokensPerSecond) : null;
  const rateLabel = generationRate && rateValue
    ? generationRate.live
      ? t('chat:cards.generationStatsLive', { rate: rateValue })
      : t('chat:cards.generationStats', { tokens: formatTokenCount(generationRate.outputTokens), rate: rateValue })
    : null;
  const slimSpacing = slim ? (flat ? { paddingVertical: 2, gap: 4 } : { borderRadius: 14, gap: 6, paddingHorizontal: 10, paddingVertical: 8 }) : null;

  return (
    <View style={[styles.messageRow, flat ? styles.messageRowFlat : isUser && styles.messageRowUser]}>
      <View onTouchEnd={Keyboard.dismiss} style={styles.messageTouchable}>
        <Surface
          testID={`transcript-message-${entry.id}`}
          onLayout={(event) => {
            const next = event.nativeEvent.layout.height > 360;
            setTall((current) => (current === next ? current : next));
          }}
          style={[
            styles.messageBubble,
            flat ? styles.messageFlat : isUser ? styles.messageBubbleUser : styles.messageBubbleAssistant,
            flat
              ? null
              : {
                  backgroundColor: isUser ? palette.bubbleUser : palette.bubbleAssistant,
                  borderColor: copied ? palette.tint : isUser ? palette.bubbleUserBorder : palette.bubbleAssistantBorder,
                  borderWidth: isUser ? palette.bubbleUserBorderWidth : palette.bubbleAssistantBorderWidth,
                },
            slimSpacing,
            copied && !flat ? styles.messageBubbleCopied : null,
          ]}
          elevation={flat ? 0 : 1}>
          {!flat && isUser && palette.bubbleUserGradient ? (
            <LinearGradient pointerEvents="none" colors={palette.bubbleUserGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} testID="bubble-user-gradient" />
          ) : null}
          {attachments.length > 0 ? <AttachmentStrip attachments={attachments} /> : null}
          {entry.text ? (
            // Positioned so it paints above the (absolute) gradient fill on web too.
            <View style={styles.aboveFill}>
              <MarkdownText
                text={entry.text}
                color={textColor}
                fontSize={fontSize}
                mutedColor={flat ? palette.muted : isUser ? palette.onBubbleUser : palette.onBubbleAssistantMuted}
              />
            </View>
          ) : null}
          {entry.error ? <Text variant="bodyMedium" style={{ color: palette.danger }}>{entry.error}</Text> : null}
          {!isUser && detailSummary.length > 0 ? (
            <View style={styles.summaryRow}>
              {detailSummary.map((item) => (
                <Chip key={item} onPress={item === patchSummary && onReviewChanges ? () => onReviewChanges(entry.id) : undefined} accessibilityLabel={item === patchSummary ? `${item}. ${t('chat:cards.reviewChanges')}` : item} compact mode="flat" style={[styles.summaryChip, { backgroundColor: palette.background }]}>
                  {item}
                </Chip>
              ))}
            </View>
          ) : null}
          {/* Role, timestamp and message tools sit at the bottom of the bubble. */}
          <View style={[styles.messageMeta, slim && { gap: 8 }]}>
            <Text numberOfLines={1} variant="labelMedium" style={{ color: metaColor, flexShrink: 0 }}>{isUser ? t('chat:cards.you') : t('chat:cards.opencode')}</Text>
            <View style={styles.messageMetaRight}>
              {tall && onJumpToMessage ? (
                <>
                  <Pressable
                    testID={`transcript-jump-start-${entry.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={t('chat:cards.jumpToMessageStart')}
                    hitSlop={6}
                    onPress={() => onJumpToMessage(entry.id, 'top')}
                    style={({ pressed }) => [styles.jumpButton, { borderColor: metaColor, opacity: pressed ? 0.6 : 1 }]}>
                    <MaterialCommunityIcons name="chevron-double-up" size={15} color={metaColor} />
                  </Pressable>
                  <Pressable
                    testID={`transcript-jump-end-${entry.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={t('chat:cards.jumpToMessageEnd')}
                    hitSlop={6}
                    onPress={() => onJumpToMessage(entry.id, 'bottom')}
                    style={({ pressed }) => [styles.jumpButton, { borderColor: metaColor, opacity: pressed ? 0.6 : 1 }]}>
                    <MaterialCommunityIcons name="chevron-double-down" size={15} color={metaColor} />
                  </Pressable>
                </>
              ) : null}
              <IconButton
                accessibilityLabel={t('common:actions.copy')}
                icon="content-copy"
                size={slim ? 14 : 16}
                style={styles.messageActionButton}
                iconColor={flat ? palette.muted : metaColor}
                onPress={onCopy}
              />
              {copied ? (
                <View style={[styles.copiedPill, { backgroundColor: flat ? `${palette.tint}18` : isUser ? `${palette.onBubbleUser}20` : `${palette.tint}18` }]}>
                  <MaterialCommunityIcons name="check" size={12} color={accentColor} />
                  <Text variant="labelSmall" style={{ color: accentColor }}>{t('chat:cards.copied')}</Text>
                </View>
              ) : null}
              {canSpeak ? (
                <IconButton
                  accessibilityLabel={t(speaking ? 'chat:cards.stopReadAloud' : 'chat:cards.readAloud')}
                  icon={speaking ? 'stop' : 'volume-high'}
                  size={slim ? 14 : 16}
                  style={styles.messageActionButton}
                  iconColor={flat ? palette.muted : metaColor}
                  onPress={onToggleSpeak}
                />
              ) : null}
              {onFork ? <IconButton accessibilityLabel={t('chat:cards.fork')} icon="source-fork" size={slim ? 14 : 16} style={styles.messageActionButton} iconColor={flat ? palette.muted : metaColor} onPress={onFork} /> : null}
              {onRevert ? <IconButton accessibilityLabel={t('chat:cards.revert')} icon="undo-variant" size={slim ? 14 : 16} style={styles.messageActionButton} iconColor={flat ? palette.muted : metaColor} onPress={onRevert} /> : null}
              {rateLabel ? (
                <Text numberOfLines={1} variant="labelSmall" style={{ color: metaColor, opacity: isUser && !flat ? 0.82 : 1, fontVariant: ['tabular-nums'], flexShrink: 1 }}>{rateLabel}</Text>
              ) : null}
              <Text numberOfLines={1} variant="labelSmall" style={{ color: metaColor, opacity: isUser && !flat ? 0.82 : 1, flexShrink: 1 }}>
                {formatTimestamp(entry.createdAt)}
              </Text>
              <Menu
                visible={menuVisible}
                onDismiss={() => setMenuVisible(false)}
                anchorPosition="bottom"
                contentStyle={[styles.messageMenu, { backgroundColor: palette.sheet, borderColor: palette.border }]}
                anchor={(
                  <IconButton
                    testID={`transcript-message-menu-${entry.id}`}
                    accessibilityLabel={t('chat:pendingPrompts.actions')}
                    icon="dots-horizontal"
                    size={slim ? 14 : 16}
                    style={styles.messageActionButton}
                    iconColor={flat ? palette.muted : metaColor}
                    onPress={() => setMenuVisible(true)}
                  />
                )}>
                {isUser && onEdit ? (
                  <Menu.Item
                    testID={`transcript-message-edit-${entry.id}`}
                    leadingIcon={(props) => <MaterialCommunityIcons name="pencil-outline" size={props.size} color={palette.muted} />}
                    title={t('chat:pendingPrompts.edit')}
                    titleStyle={{ color: palette.text }}
                    onPress={() => {
                      setMenuVisible(false);
                      onEdit();
                    }}
                  />
                ) : null}
                <Menu.Item
                  testID={`transcript-message-copy-${entry.id}`}
                  leadingIcon={(props) => <MaterialCommunityIcons name="content-copy" size={props.size} color={palette.muted} />}
                  title={t('chat:pendingPrompts.copy')}
                  titleStyle={{ color: palette.text }}
                  onPress={() => {
                    setMenuVisible(false);
                    onCopy();
                  }}
                />
                {onTurnOffQueueing ? (
                  <>
                    <Divider style={{ backgroundColor: palette.border }} />
                    <Menu.Item
                      testID={`transcript-message-turn-off-queueing-${entry.id}`}
                      leadingIcon={(props) => <MaterialCommunityIcons name="playlist-remove" size={props.size} color={palette.muted} />}
                      title={t('chat:pendingPrompts.turnOffQueueing')}
                      titleStyle={{ color: palette.text }}
                      onPress={() => {
                        setMenuVisible(false);
                        onTurnOffQueueing();
                      }}
                    />
                  </>
                ) : null}
              </Menu>
            </View>
          </View>
        </Surface>
      </View>
    </View>
  );
}

// Re-render only when entry identity or visible state changes.
// Review actions also depend on the current session's parent-message mapping.
function areTranscriptMessagePropsEqual(prev: TranscriptMessageProps, next: TranscriptMessageProps) {
  return (
    prev.entry === next.entry &&
    prev.fontSize === next.fontSize &&
    prev.flat === next.flat &&
    prev.slim === next.slim &&
    prev.copied === next.copied &&
    prev.speaking === next.speaking &&
    prev.canSpeak === next.canSpeak &&
    prev.onReviewChanges === next.onReviewChanges &&
    prev.onJumpToMessage === next.onJumpToMessage &&
    prev.onEdit === next.onEdit &&
    prev.onTurnOffQueueing === next.onTurnOffQueueing
  );
}

export const TranscriptMessage = memo(TranscriptMessageImpl, areTranscriptMessagePropsEqual);

const styles = StyleSheet.create({
  messageRow: { alignItems: 'flex-start' },
  messageRowUser: { alignItems: 'flex-end' },
  messageRowFlat: { alignItems: 'stretch' },
  messageTouchable: { alignSelf: 'stretch', borderRadius: 24 },
  aboveFill: { position: 'relative' },
  messageBubble: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
    alignSelf: 'stretch',
    minWidth: 0,
    overflow: 'hidden',
  },
  messageFlat: {
    borderRadius: 0,
    borderWidth: 0,
    paddingHorizontal: 0,
    paddingVertical: 4,
    gap: 6,
    alignSelf: 'stretch',
    minWidth: 0,
    backgroundColor: 'transparent',
  },
  messageBubbleUser: { borderBottomRightRadius: 10, marginLeft: '8%', marginRight: 8 },
  messageBubbleAssistant: { borderBottomLeftRadius: 10, marginRight: '8%', marginLeft: 8 },
  messageBubbleCopied: { shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  messageMeta: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, rowGap: 4 },
  messageMetaRight: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 6, rowGap: 4, flexShrink: 1, minWidth: 0, marginLeft: 'auto' },
  messageActionButton: { margin: 0 },
  messageMenu: { borderRadius: 12, borderWidth: 1 },
  jumpButton: { width: 26, height: 26, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  copiedPill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summaryChip: { alignSelf: 'flex-start' },
});
