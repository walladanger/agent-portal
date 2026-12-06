import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Surface, Text } from 'react-native-paper';
import { StyleSheet, View } from 'react-native';

import { ChatView } from '@/components/chat/chat-view';
import { ChatLibrary } from '@/components/chat/chat-library';
import { HomeButton } from '@/components/ui/home-button';
import { RoundButton } from '@/components/ui/round-button';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useChat, useConnection, useCurrentSession, useOnboarding, useProjects } from '@/providers/opencode-contexts';

export default function ChatLandingScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const [chatsVisible, setChatsVisible] = useState(false);
  const colorScheme = useColorScheme() ?? 'light';
  const palette = Colors[colorScheme];
  const { activeProject } = useProjects();
  const { connection } = useConnection();
  const { currentSessionId, ensureActiveSession } = useCurrentSession();
  const { isBootstrappingChat } = useChat();
  const { isHydrated } = useOnboarding();

  useEffect(() => {
    if (!isHydrated || !activeProject || connection.status !== 'connected' || isBootstrappingChat || currentSessionId) {
      return;
    }

    void ensureActiveSession();
  }, [activeProject, connection.status, currentSessionId, ensureActiveSession, isBootstrappingChat, isHydrated]);

  if (currentSessionId || (isHydrated && activeProject && connection.status === 'connected')) {
    return <ChatView />;
  }

  if (!activeProject) {
    return (
      <>
        <View style={[styles.center, { backgroundColor: palette.background }]}>
          <Surface style={[styles.panel, { backgroundColor: palette.surface }]} elevation={1}>
            <View style={styles.topRow}>
              <HomeButton />
              <RoundButton icon="message-outline" accessibilityLabel={t('common:home.chat')} onPress={() => router.navigate('/')} />
              <RoundButton icon="forum-outline" accessibilityLabel={t('common:home.chats')} onPress={() => setChatsVisible(true)} />
              <RoundButton icon="folder-outline" accessibilityLabel={t('common:tabs.projects')} onPress={() => router.navigate('/projects')} />
              <RoundButton icon="cog-outline" accessibilityLabel={t('common:tabs.settings')} onPress={() => router.navigate('/settings')} />
              <RoundButton icon="console" accessibilityLabel={t('common:tabs.terminal')} onPress={() => router.navigate('/terminal')} />
            </View>
            <Text variant="headlineSmall" style={[styles.title, { color: palette.text }]}>{t('chat:session.chooseProject')}</Text>
            <Text variant="bodyMedium" style={[styles.copy, { color: palette.muted }]}>{t('chat:session.selectProject')}</Text>
          </Surface>
        </View>
        <ChatLibrary visible={chatsVisible} onClose={() => setChatsVisible(false)} onOpened={() => { setChatsVisible(false); router.navigate('/'); }} />
      </>
    );
  }

  return (
    <View style={[styles.center, { backgroundColor: palette.background }]}>
      <Surface style={[styles.panel, { backgroundColor: palette.surface }]} elevation={1}>
        <View style={styles.topRow}>
          <HomeButton />
          <RoundButton icon="folder-outline" accessibilityLabel={t('common:tabs.projects')} onPress={() => router.navigate('/projects')} />
          <RoundButton icon="cog-outline" accessibilityLabel={t('common:tabs.settings')} onPress={() => router.navigate('/settings')} />
          <RoundButton icon="console" accessibilityLabel={t('common:tabs.terminal')} onPress={() => router.navigate('/terminal')} />
        </View>
        <ActivityIndicator size="large" color={palette.tint} />
        <Text variant="headlineSmall" style={[styles.title, { color: palette.text }]}>{t('chat:session.opening')}</Text>
        <Text variant="bodyMedium" style={[styles.copy, { color: palette.muted }]}>
          {connection.status === 'error' ? connection.message : t('chat:session.loading')}
        </Text>
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  panel: {
    width: '100%',
    padding: 24,
    gap: 12,
    borderRadius: 16,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    gap: 12,
    flexWrap: 'wrap',
  },
  action: {
    alignSelf: 'center',
    marginTop: 8,
  },
  title: {
    textAlign: 'center',
    fontWeight: '600',
  },
  copy: {
    textAlign: 'center',
    lineHeight: 22,
  },
});
