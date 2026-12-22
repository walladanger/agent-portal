import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Icon, IconButton, Text } from 'react-native-paper';

import { AttachmentPreview } from '@/components/chat/attachment-preview';
import { attachmentKind } from '@/lib/attachment-preview';
import type { PromptAttachment } from '@/lib/opencode/prompt-inbox';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

function AttachmentTile({ attachment, onPress }: { attachment: PromptAttachment; onPress: () => void }) {
  const { t } = useTranslation();
  const palette = Colors[useColorScheme() ?? 'light'];
  const [failed, setFailed] = useState(false);
  const kind = attachmentKind(attachment);
  return (
    <Pressable testID="attachment-tile" accessibilityRole="button" accessibilityLabel={t('chat:attachments.preview', { name: attachment.filename || t('chat:composer.attachment') })}
      onPress={onPress} style={[styles.tile, { backgroundColor: palette.surfaceAlt, borderColor: palette.border }]}>
      {kind === 'image' && !failed ? <Image source={{ uri: attachment.uri }} contentFit="contain" style={StyleSheet.absoluteFill} onError={() => setFailed(true)} />
        : <Icon source={kind === 'audio' ? 'file-music-outline' : kind === 'video' ? 'video-outline' : kind === 'image' ? 'image-off-outline' : 'file-document-outline'} size={26} color={palette.text} />}
    </Pressable>
  );
}

/** Thumbnails for prompt attachments. The composer strip stays compact while a
 *  draft is being typed, opens when a file is attached to an empty draft, and
 *  can be toggled by hand for the current attachment count. */
export function AttachmentStrip({ attachments, onRemove, collapsible = false, collapseWhen = false }: {
  attachments: PromptAttachment[];
  onRemove?: (index: number) => void;
  collapsible?: boolean;
  collapseWhen?: boolean;
}) {
  const { t } = useTranslation();
  const palette = Colors[useColorScheme() ?? 'light'];
  const [selected, setSelected] = useState<PromptAttachment>();
  // The manual choice only applies to the attachment count it was made for, so
  // adding or removing a file falls back to the derived default.
  const [manual, setManual] = useState<{ count: number; expanded: boolean }>();
  const expanded = !collapsible || (manual?.count === attachments.length ? manual.expanded : !collapseWhen);

  if (attachments.length === 0) return null;

  return (
    <View style={styles.wrap}>
      {collapsible ? (
        <Pressable
          testID="attachments-toggle"
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={t('chat:cards.fileCount', { count: attachments.length })}
          onPress={() => setManual({ count: attachments.length, expanded: !expanded })}
          style={({ pressed }) => [styles.toggle, { backgroundColor: palette.surfaceAlt, borderColor: palette.border, opacity: pressed ? 0.75 : 1 }]}>
          <Icon source="paperclip" size={14} color={palette.muted} />
          <Text style={[styles.toggleLabel, { color: palette.muted }]}>{t('chat:cards.fileCount', { count: attachments.length })}</Text>
          <Icon source={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={palette.muted} />
        </Pressable>
      ) : null}
      {expanded ? (
        <View style={styles.row}>
          {attachments.map((attachment, index) => (
            <View key={`${attachment.uri}-${index}`} style={styles.item}>
              <AttachmentTile attachment={attachment} onPress={() => setSelected(attachment)} />
              {onRemove ? <IconButton testID="attachment-remove" icon="close" size={16} style={styles.remove}
                accessibilityLabel={t('chat:composer.removeAttachment', { name: attachment.filename || t('chat:composer.attachment') })} onPress={() => onRemove(index)} /> : null}
            </View>
          ))}
        </View>
      ) : null}
      {selected ? <AttachmentPreview key={selected.uri} attachment={selected} onClose={() => setSelected(undefined)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  toggle: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  toggleLabel: { fontSize: 12, fontWeight: '600' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  item: { flexDirection: 'row', alignItems: 'center' },
  tile: { width: 56, height: 56, borderWidth: 1, borderRadius: 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  remove: { width: 44, height: 44, margin: 0 },
});
