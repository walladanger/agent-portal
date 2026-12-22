import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { ActivityIndicator, Divider, IconButton, Menu, Text } from 'react-native-paper';

import { AttachmentStrip } from '@/components/chat/attachment-strip';
import { movePromptId, type PendingPrompt } from '@/lib/opencode/prompt-inbox';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

const ROW_GAP = 6;
const DEFAULT_ROW_HEIGHT = 52;

type PendingPromptsProps = {
  cancelingId?: string;
  onCancel: (prompt: PendingPrompt) => void;
  onCopy?: (prompt: PendingPrompt) => void;
  onEdit?: (prompt: PendingPrompt) => void;
  onReorder?: (sessionId: string, orderedIds: string[]) => void | Promise<void>;
  onTurnOffQueueing?: () => void;
  prompts: PendingPrompt[];
};

export function PendingPrompts({ cancelingId, onCancel, onCopy, onEdit, onReorder, onTurnOffQueueing, prompts }: PendingPromptsProps) {
  const { t } = useTranslation();
  const palette = Colors[useColorScheme() ?? 'light'];
  const [hoveredId, setHoveredId] = useState<string>();
  const [menuId, setMenuId] = useState<string>();
  const [draggingId, setDraggingId] = useState<string>();
  const [dragOffset, setDragOffset] = useState<{ id: string; y: number }>();
  const [rowHeights, setRowHeights] = useState<Record<string, number>>({});
  const waitingIds = useMemo(() => prompts.filter((prompt) => prompt.state === 'waiting').map((prompt) => prompt.id), [prompts]);
  const waitingIndexById = useMemo(() => new Map(waitingIds.map((id, index) => [id, index])), [waitingIds]);
  const handleMove = useCallback((promptId: string, targetIndex: number) => {
    if (!onReorder) return;
    const source = waitingIds.indexOf(promptId);
    const prompt = prompts.find((candidate) => candidate.id === promptId);
    if (source < 0 || !prompt || targetIndex < 0 || targetIndex >= waitingIds.length || source === targetIndex) return;
    void onReorder(prompt.sessionId, movePromptId(waitingIds, source, targetIndex));
  }, [onReorder, prompts, waitingIds]);
  // Gestures stay stable across drag offset renders so an active pan keeps its
  // native handler; prompt changes or reorder rebuild them with fresh indices.
  const dragGestures = useMemo(() => {
    const gestures: Record<string, ReturnType<typeof Gesture.Pan>> = {};
    for (const prompt of prompts) {
      const index = waitingIndexById.get(prompt.id) ?? 0;
      const draggable = prompt.state === 'waiting' && waitingIds.length > 1;
      gestures[prompt.id] = Gesture.Pan()
        .enabled(draggable)
        .runOnJS(true)
        .onBegin(() => {
          if (draggable) setDraggingId(prompt.id);
        })
        .onUpdate((event) => {
          if (draggable) setDragOffset({ id: prompt.id, y: event.translationY ?? 0 });
        })
        .onEnd((event) => {
          if (!draggable) return;
          const stride = (rowHeights[prompt.id] ?? DEFAULT_ROW_HEIGHT) + ROW_GAP;
          const target = Math.max(0, Math.min(waitingIds.length - 1, index + Math.round((event.translationY ?? 0) / stride)));
          if (target !== index) handleMove(prompt.id, target);
        })
        .onFinalize(() => {
          setDraggingId((current) => (current === prompt.id ? undefined : current));
          setDragOffset((current) => (current?.id === prompt.id ? undefined : current));
        });
    }
    return gestures;
  }, [handleMove, prompts, rowHeights, waitingIds, waitingIndexById]);

  if (!prompts.length) return null;
  return (
    <ScrollView testID="pending-prompts" style={styles.stack} keyboardShouldPersistTaps="handled" scrollEnabled={!draggingId} contentContainerStyle={styles.content}>
      {prompts.map((prompt) => {
        const sending = prompt.state === 'sending';
        const canceling = cancelingId === prompt.id;
        const draggable = prompt.state === 'waiting' && waitingIds.length > 1;
        const dragging = draggingId === prompt.id;
        const translateY = dragOffset?.id === prompt.id ? dragOffset.y : 0;
        const statusLabel = t(sending ? 'chat:pendingPrompts.sending' : 'chat:pendingPrompts.waiting');
        const deliveryLabel = t(prompt.delivery === 'queue' ? 'settings:providers.promptDelivery.queue.label' : 'settings:providers.promptDelivery.steer.label');
        const menuVisible = menuId === prompt.id;
        return (
          <View
            key={prompt.id}
            testID="pending-prompt"
            onLayout={(event) => {
              setRowHeights((current) => (current[prompt.id] === event.nativeEvent.layout.height ? current : { ...current, [prompt.id]: event.nativeEvent.layout.height }));
            }}
            style={[
              styles.prompt,
              { backgroundColor: palette.surfaceSolid, borderColor: palette.border, zIndex: dragging ? 2 : 0, transform: [{ translateY }] },
              dragging && styles.promptDragging,
            ]}>
            <GestureDetector gesture={dragGestures[prompt.id]}>
              <View style={styles.gripWrap}>
                <Pressable
                  testID={`pending-prompt-grip-${prompt.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={t('chat:pendingPrompts.dragToReorder')}
                  accessibilityState={{ disabled: !draggable }}
                  onHoverIn={() => setHoveredId(prompt.id)}
                  onHoverOut={() => setHoveredId((current) => (current === prompt.id ? undefined : current))}
                  style={[styles.grip, !draggable && styles.gripDisabled]}>
                  <MaterialCommunityIcons name="drag-vertical" size={20} color={palette.muted} />
                </Pressable>
              </View>
            </GestureDetector>
            <View style={styles.promptBody}>
              {prompt.text ? <Text numberOfLines={1} style={[styles.promptText, { color: palette.text }]}>{prompt.text}</Text> : null}
              {prompt.attachments.length ? <AttachmentStrip attachments={prompt.attachments} /> : null}
            </View>
            <View style={styles.promptActions}>
              <View style={styles.statusRow}>
                <Text numberOfLines={1} variant="labelSmall" style={[styles.statusText, { color: palette.muted }]}>{`${statusLabel} · ${deliveryLabel}`}</Text>
                <MaterialCommunityIcons name={prompt.delivery === 'queue' ? 'tray-arrow-down' : 'subdirectory-arrow-right'} size={14} color={palette.muted} />
              </View>
              {canceling ? (
                <ActivityIndicator size={16} color={palette.muted} style={styles.close} />
              ) : (
                <IconButton
                  testID={`pending-prompt-cancel-${prompt.id}`}
                  accessibilityLabel={t('chat:pendingPrompts.cancel')}
                  icon="trash-can-outline"
                  size={18}
                  iconColor={palette.muted}
                  disabled={sending}
                  onPress={() => onCancel(prompt)}
                  style={styles.close}
                />
              )}
              <Menu
                visible={menuVisible}
                onDismiss={() => setMenuId(undefined)}
                anchorPosition="bottom"
                contentStyle={[styles.menu, { backgroundColor: palette.sheet, borderColor: palette.border }]}
                anchor={(
                  <IconButton
                    testID={`pending-prompt-menu-${prompt.id}`}
                    accessibilityLabel={t('chat:pendingPrompts.actions')}
                    icon="dots-horizontal"
                    size={18}
                    iconColor={palette.muted}
                    onPress={() => setMenuId(prompt.id)}
                    style={[styles.close, menuVisible && { backgroundColor: palette.surfaceAlt }]}
                  />
                )}>
                <Menu.Item
                  testID={`pending-prompt-edit-${prompt.id}`}
                  leadingIcon={(props) => <MaterialCommunityIcons name="pencil-outline" size={props.size} color={palette.muted} />}
                  title={t('chat:pendingPrompts.edit')}
                  titleStyle={{ color: palette.text }}
                  disabled={sending || canceling || !onEdit}
                  onPress={() => {
                    setMenuId(undefined);
                    onEdit?.(prompt);
                  }}
                />
                <Menu.Item
                  testID={`pending-prompt-copy-${prompt.id}`}
                  leadingIcon={(props) => <MaterialCommunityIcons name="content-copy" size={props.size} color={palette.muted} />}
                  title={t('chat:pendingPrompts.copy')}
                  titleStyle={{ color: palette.text }}
                  disabled={!onCopy}
                  onPress={() => {
                    setMenuId(undefined);
                    onCopy?.(prompt);
                  }}
                />
                <Divider style={{ backgroundColor: palette.border }} />
                <Menu.Item
                  testID={`pending-prompt-turn-off-queueing-${prompt.id}`}
                  leadingIcon={(props) => <MaterialCommunityIcons name="playlist-remove" size={props.size} color={palette.muted} />}
                  title={t('chat:pendingPrompts.turnOffQueueing')}
                  titleStyle={{ color: palette.text }}
                  disabled={!onTurnOffQueueing}
                  onPress={() => {
                    setMenuId(undefined);
                    onTurnOffQueueing?.();
                  }}
                />
              </Menu>
            </View>
            {hoveredId === prompt.id || dragging ? (
              <View pointerEvents="none" testID={`pending-prompt-drag-tooltip-${prompt.id}`} style={[styles.tooltip, { backgroundColor: palette.sheet, borderColor: palette.border }]}>
                <Text variant="labelSmall" style={{ color: palette.text }}>{t('chat:pendingPrompts.dragToReorder')}</Text>
              </View>
            ) : null}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  stack: { maxHeight: '25%', flexGrow: 0, flexShrink: 1 },
  content: { gap: ROW_GAP, paddingHorizontal: 10, paddingVertical: 6 },
  prompt: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    paddingLeft: 4,
    paddingRight: 4,
    paddingVertical: 4,
    gap: 2,
  },
  promptDragging: { opacity: 0.94 },
  gripWrap: { alignSelf: 'stretch', justifyContent: 'center' },
  grip: { width: 24, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  gripDisabled: { opacity: 0.4 },
  promptBody: { flex: 1, minWidth: 0, gap: 4, paddingVertical: 4 },
  promptText: { fontSize: 14, lineHeight: 18 },
  promptActions: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, gap: 0 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, marginRight: 2 },
  statusText: { flexShrink: 1, fontSize: 11 },
  close: { margin: 0 },
  menu: { borderRadius: 12, borderWidth: 1 },
  tooltip: {
    position: 'absolute',
    left: 8,
    top: 42,
    zIndex: 10,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
});
