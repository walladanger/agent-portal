import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { IconButton } from 'react-native-paper';

import { OverlaySheet } from '@/components/ui/overlay-sheet';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import type { PromptItem } from '@/lib/chat-prompts';

type PromptPickerProps = {
  visible: boolean;
  prompts: PromptItem[];
  /** True while a send is blocked (not connected, creating session, etc.). */
  sendDisabled?: boolean;
  onPick: (prompt: PromptItem) => void;
  onSendNow: (prompt: PromptItem) => void;
  onClose: () => void;
};

/** Pick-only prompt list for the chat + menu: tap inserts into the draft,
 *  the arrow sends the prompt immediately. Editing lives in Settings. */
export function PromptPicker({ visible, prompts, sendDisabled = false, onPick, onSendNow, onClose }: PromptPickerProps) {
  const { t } = useTranslation();
  const palette = Colors[useColorScheme() ?? 'light'];
  return (
    <OverlaySheet visible={visible} compact fitContent variant="tools" title={t('chat:prompts.title')} testID="chat-prompts" onClose={onClose}>
      <ScrollView contentContainerStyle={styles.list}>
        {prompts.length === 0 ? (
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: palette.toolPanelText }]}>{t('chat:prompts.empty')}</Text>
            <Text style={[styles.emptyBody, { color: palette.toolPanelMuted }]}>{t('chat:prompts.emptyHint')}</Text>
          </View>
        ) : (
          prompts.map((prompt) => (
            <Pressable
              key={prompt.id}
              accessibilityRole="button"
              accessibilityHint={t('chat:prompts.insertHint')}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: palette.toolPanel, borderColor: palette.toolPanelBorder },
                pressed && styles.pressed,
              ]}
              onPress={() => onPick(prompt)}>
              <View style={styles.rowText}>
                <Text numberOfLines={1} style={[styles.name, { color: palette.toolPanelText }]}>{prompt.name}</Text>
                <Text numberOfLines={1} style={[styles.preview, { color: palette.toolPanelMuted }]}>{prompt.body}</Text>
              </View>
              <IconButton
                testID={`chat-prompt-send-${prompt.id}`}
                accessibilityLabel={t('chat:prompts.sendNow')}
                icon="send"
                size={20}
                iconColor={palette.toolPanelIcon}
                containerColor="transparent"
                disabled={sendDisabled}
                onPress={() => onSendNow(prompt)}
              />
            </Pressable>
          ))
        )}
      </ScrollView>
    </OverlaySheet>
  );
}

const styles = StyleSheet.create({
  list: { padding: 12, gap: 8 },
  row: { alignItems: 'center', borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 8, padding: 10 },
  rowText: { flex: 1, gap: 2, minWidth: 0 },
  name: { fontSize: 15, fontWeight: '600' },
  preview: { fontSize: 13 },
  empty: { alignItems: 'center', gap: 4, paddingVertical: 28 },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptyBody: { fontSize: 14, textAlign: 'center' },
  pressed: { opacity: 0.82 },
});
