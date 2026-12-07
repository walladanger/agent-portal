import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { type ComponentProps, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatLibrary } from '@/components/chat/chat-library';
import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useConnection, useProjects } from '@/providers/opencode-contexts';

type Item = { id: string; icon: ComponentProps<typeof MaterialCommunityIcons>['name']; title: string; hint: string; onPress: () => void };

/** Home menu: the screens that used to sit in the bottom tab bar, reached from the round back button. */
export default function HomeMenuScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const palette = Colors[useColorScheme() ?? 'light'];
  const { connection } = useConnection();
  const { activeProject } = useProjects();
  const [chatsVisible, setChatsVisible] = useState(false);
  const connected = connection.status === 'connected';

  const items: Item[] = [
    { id: 'chat', icon: 'message-outline', title: t('common:home.chat'), hint: t('common:home.chatHint'), onPress: () => router.navigate('/') },
    { id: 'chats', icon: 'forum-outline', title: t('common:home.chats'), hint: t('common:home.chatsHint'), onPress: () => setChatsVisible(true) },
    { id: 'projects', icon: 'folder-outline', title: t('common:home.projects'), hint: t('common:home.projectsHint'), onPress: () => router.navigate('/projects') },
    { id: 'local-ai', icon: 'chip', title: t('common:home.localAi'), hint: t('common:home.localAiHint'), onPress: () => router.navigate('/local-ai') },
    { id: 'terminal', icon: 'console', title: t('common:home.terminal'), hint: t('common:home.terminalHint'), onPress: () => router.navigate('/terminal') },
    { id: 'settings', icon: 'cog-outline', title: t('common:home.settings'), hint: t('common:home.settingsHint'), onPress: () => router.navigate('/settings') },
  ];

  return (
    <>
      <ScrollView testID="home-menu" style={{ flex: 1 }} contentContainerStyle={[styles.content, { paddingTop: insets.top + 28, paddingBottom: 28 }]}>
        <View style={styles.hero}>
          <Text style={[styles.title, { color: palette.text }]}>{t('common:home.title')}</Text>
          <View style={styles.statusRow}>
            <View style={[styles.dot, { backgroundColor: connected ? palette.success : palette.muted }]} />
            <Text numberOfLines={1} style={{ color: palette.muted, flexShrink: 1 }}>
              {connected ? t('common:home.connected') : t('common:home.offline')}{activeProject?.label ? ` · ${activeProject.label}` : ''}
            </Text>
          </View>
        </View>
        <View style={styles.list}>
          {items.map((item) => (
            <Pressable key={item.id} testID={`home-item-${item.id}`} accessibilityRole="button" accessibilityLabel={item.title} accessibilityHint={item.hint} onPress={item.onPress}
              style={({ pressed }) => [styles.row, { backgroundColor: palette.surface, borderColor: palette.border, opacity: pressed ? 0.8 : 1 }]}>
              <View style={[styles.iconWrap, { backgroundColor: `${palette.tint}22` }]}>
                <MaterialCommunityIcons name={item.icon} size={22} color={palette.tint} />
              </View>
              <View style={styles.rowText}>
                <Text style={[styles.rowTitle, { color: palette.text }]}>{item.title}</Text>
                <Text numberOfLines={1} style={{ color: palette.muted, fontSize: 13 }}>{item.hint}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color={palette.muted} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <ChatLibrary visible={chatsVisible} onClose={() => setChatsVisible(false)} onOpened={() => { setChatsVisible(false); router.navigate('/'); }} />
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, gap: 28, width: '100%', maxWidth: 640, alignSelf: 'center' },
  hero: { gap: 8, paddingHorizontal: 4 },
  title: { fontFamily: Fonts.display, fontSize: 30, fontWeight: '700' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  list: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, paddingHorizontal: 16, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth },
  iconWrap: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontSize: 17, fontWeight: '600' },
});
