import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { confirmAction } from '@/lib/confirm-action';
import { MAX_PROMPTS, newPromptId, normalizePrompts, resolvePromptLibrary } from '@/lib/chat-prompts';
import type { PromptItem } from '@/lib/chat-prompts';
import type { ChatPreferences } from '@/providers/opencode-preferences';
import { Colors } from '@/constants/theme';
import { TextInput } from '@/components/ui/text-input';

type Palette = typeof Colors.light;

/** Settings → Prompts: the editable preloaded prompt library. Saving a list
 *  replaces the defaults; restoring clears the override back to built-ins. */
export function PromptsSection({ chatPreferences, palette, updateChatPreferences }: {
  chatPreferences: ChatPreferences;
  palette: Palette;
  updateChatPreferences: (patch: Partial<ChatPreferences>) => void;
}) {
  const { t } = useTranslation();
  const prompts = resolvePromptLibrary(chatPreferences.prompts);
  const [editingId, setEditingId] = useState<string>();
  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const editing = prompts.find((prompt) => prompt.id === editingId);
  const commit = (next: PromptItem[]) => updateChatPreferences({ prompts: normalizePrompts(next) ?? next });
  const startEdit = (prompt: PromptItem) => { setEditingId(prompt.id); setName(prompt.name); setBody(prompt.body); };
  const cancelEdit = () => { setEditingId(undefined); setName(''); setBody(''); };
  const save = () => {
    if (!editing) return;
    commit(prompts.map((prompt) => prompt.id === editing.id ? { ...prompt, name: name.trim() || prompt.name, body: body.trim() || prompt.body } : prompt));
    cancelEdit();
  };
  const add = () => {
    if (prompts.length >= MAX_PROMPTS) return;
    const item = { id: newPromptId(), name: t('settings:prompts.newPromptName'), body: '' };
    commit([...prompts, item]);
    setEditingId(item.id); setName(item.name); setBody('');
  };
  const remove = (prompt: PromptItem) => confirmAction(t('settings:prompts.deleteConfirmTitle'), t('settings:prompts.deleteConfirm', { name: prompt.name }), t('common:actions.delete'), t('common:actions.cancel'), () => {
    commit(prompts.filter((entry) => entry.id !== prompt.id));
    if (editingId === prompt.id) cancelEdit();
  });
  return (
    <View style={styles.stack}>
      <Text style={[styles.hint, { color: palette.muted }]}>{t('settings:prompts.hint')}</Text>
      {editing ? (
        <View style={[styles.editor, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <TextInput testID="prompts-edit-name" label={t('settings:prompts.name')} value={name} onChangeText={setName} mode="outlined" />
          <TextInput testID="prompts-edit-body" label={t('settings:prompts.body')} value={body} onChangeText={setBody} mode="outlined" multiline style={styles.bodyInput} />
          <View style={styles.editorActions}>
            <Button onPress={cancelEdit}>{t('common:actions.cancel')}</Button>
            <Button testID="prompts-edit-save" mode="contained" onPress={save}>{t('common:actions.save')}</Button>
          </View>
        </View>
      ) : null}
      {prompts.map((prompt) => (
        <Pressable key={prompt.id} accessibilityRole="button" accessibilityLabel={t('settings:prompts.editPrompt', { name: prompt.name })}
          style={({ pressed }) => [styles.row, { backgroundColor: palette.surface, borderColor: palette.border, opacity: pressed ? 0.8 : 1 }]}
          onPress={() => startEdit(prompt)}>
          <View style={styles.rowText}>
            <Text numberOfLines={1} style={[styles.rowTitle, { color: palette.text }]}>{prompt.name}</Text>
            <Text numberOfLines={2} style={[styles.rowBody, { color: palette.muted }]}>{prompt.body}</Text>
          </View>
          <Button compact textColor={palette.danger} onPress={() => remove(prompt)}>{t('common:actions.delete')}</Button>
        </Pressable>
      ))}
      <View style={styles.actions}>
        <Button testID="prompts-add" disabled={prompts.length >= MAX_PROMPTS} onPress={add}>{t('settings:prompts.add')}</Button>
        <Button testID="prompts-restore" onPress={() => { updateChatPreferences({ prompts: undefined }); cancelEdit(); }}>{t('settings:prompts.restoreDefaults')}</Button>
      </View>
      {prompts.length === 0 ? <Text style={[styles.hint, { color: palette.muted }]}>{t('settings:prompts.empty')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  hint: { fontSize: 13 },
  row: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  rowText: { flex: 1, gap: 2, minWidth: 0 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowBody: { fontSize: 13 },
  editor: { borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, gap: 10, padding: 12 },
  bodyInput: { minHeight: 120, textAlignVertical: 'top' },
  editorActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
