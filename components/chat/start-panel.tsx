import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Button, Card, Text, TouchableRipple } from 'react-native-paper';

import { styles } from '@/components/chat/chat-view-styles';
import { STARTER_PROMPT_KEYS } from '@/components/chat/chat-view-utils';
import { ConnectionErrorText } from '@/components/ui/connection-error-text';
import { Colors } from '@/constants/theme';
import type { StartPanelMode } from '@/lib/start-panel';

type Palette = typeof Colors.light;

/**
 * The dark panel in the middle of an empty chat. It is always interactive:
 * with a project it opens the connected computer's files, and without a
 * connection or project it says what is missing and how to fix it.
 */
export function StartPanel({
  mode, palette, projectLabel, connecting, connectionMessage,
  onBrowseFiles, onReconnect, onOpenSettings, onChooseProject, onSelectStarterPrompt,
}: {
  mode: StartPanelMode;
  palette: Palette;
  projectLabel?: string;
  connecting: boolean;
  connectionMessage?: string;
  onBrowseFiles: () => void;
  onReconnect: () => void;
  onOpenSettings: () => void;
  onChooseProject: () => void;
  onSelectStarterPrompt: (prompt: string) => void;
}) {
  const { t } = useTranslation();
  const ready = mode === 'ready';
  const title = mode === 'offline' ? t('chat:starter.offlineTitle') : mode === 'choose-project' ? t('chat:starter.chooseTitle') : t('chat:starter.title');
  const description = mode === 'offline' ? t('chat:starter.offlineDescription') : mode === 'choose-project' ? t('chat:starter.chooseDescription') : t('chat:starter.description');
  const filesHint = ready ? t('chat:starter.browseFilesHint', { project: projectLabel ?? '' }) : t('chat:starter.offlineFilesHint');

  return (
    <Card testID="start-panel" mode="contained" style={[styles.emptyCard, { backgroundColor: palette.surface }]}>
      <Card.Content style={styles.emptyContent}>
        <TouchableRipple
          testID="start-panel-header"
          accessibilityRole="button"
          accessibilityLabel={ready ? t('chat:starter.browseFiles') : title}
          onPress={ready ? onBrowseFiles : mode === 'offline' ? onReconnect : onChooseProject}
          style={{ borderRadius: 14 }}>
          <View style={{ gap: 8 }}>
            <Text variant="headlineSmall" style={[styles.emptyTitle, { color: palette.text }]}>{title}</Text>
            <Text variant="bodyMedium" style={{ color: palette.muted }}>{description}</Text>
          </View>
        </TouchableRipple>
        {mode === 'offline' && connectionMessage ? <ConnectionErrorText message={connectionMessage} /> : null}
        {mode === 'offline' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button testID="start-panel-reconnect" mode="contained" icon="lan-connect" loading={connecting} disabled={connecting} onPress={onReconnect}>{t('common:actions.reconnect')}</Button>
            <Button testID="start-panel-settings" mode="outlined" icon="cog-outline" onPress={onOpenSettings}>{t('common:home.settings')}</Button>
          </View>
        ) : null}
        {mode === 'choose-project' ? (
          <Button testID="start-panel-choose-project" mode="contained" icon="folder-outline" onPress={onChooseProject}>{t('chat:starter.chooseAction')}</Button>
        ) : null}
        <View style={styles.promptStack}>
          <TouchableRipple
            testID="start-panel-browse-files"
            accessibilityRole="button"
            accessibilityLabel={t('chat:starter.browseFiles')}
            accessibilityState={{ disabled: !ready }}
            disabled={!ready}
            style={[styles.promptCard, { borderColor: palette.border, backgroundColor: palette.background, opacity: ready ? 1 : 0.6 }]}
            onPress={onBrowseFiles}>
            <View style={styles.promptCardInner}>
              <MaterialCommunityIcons name="folder-open-outline" size={20} color={palette.tint} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="bodyMedium" style={{ color: palette.text }}>{t('chat:starter.browseFiles')}</Text>
                <Text numberOfLines={1} variant="bodySmall" style={{ color: palette.muted }}>{filesHint}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color={palette.muted} />
            </View>
          </TouchableRipple>
          {ready ? STARTER_PROMPT_KEYS.map((key) => (
            <TouchableRipple
              accessibilityRole="button"
              accessibilityLabel={t(key)}
              key={key}
              style={[styles.promptCard, { borderColor: palette.border, backgroundColor: palette.background }]}
              onPress={() => onSelectStarterPrompt(key === 'chat:starter.prompts.implement' ? `${t(key)}\n${t('chat:starter.bugSymptoms')}` : t(key))}>
              <View style={styles.promptCardInner}>
                <MaterialCommunityIcons name="lightning-bolt" size={18} color={palette.tint} />
                <Text variant="bodyMedium" style={{ color: palette.text }}>{t(key)}</Text>
              </View>
            </TouchableRipple>
          )) : null}
        </View>
      </Card.Content>
    </Card>
  );
}
