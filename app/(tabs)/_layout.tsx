import { Tabs } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { UpdateBanner } from '@/components/ui/update-notice';
import { useUpdates } from '@/providers/opencode-contexts';

// The bottom tab bar is gone: every screen is full height and the round back
// button (components/ui/home-button.tsx) opens the home menu (menu.tsx), which
// lists Chat, Chats, Projects, Terminal and Settings. Tabs is kept as the
// navigator so each screen keeps its state when you switch.
export default function TabLayout() {
  const { t } = useTranslation();
  const updates = useUpdates();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      tabBar={() => <View>
        <UpdateBanner notice={updates.notice} onUpdate={() => { void updates.update(); }} onLater={updates.later} />
      </View>}
      backBehavior="history"
      screenLayout={({ children, navigation }) => <WebFocusGate focused={navigation.isFocused()}>{children}</WebFocusGate>}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: false,
        // No tab bar to absorb the bottom inset any more, so each screen keeps clear of the gesture bar.
        sceneStyle: { backgroundColor: 'transparent', paddingBottom: insets.bottom },
      }}>
      <Tabs.Screen name="index" options={{ title: t('common:tabs.chat') }} />
      <Tabs.Screen name="menu" options={{ title: t('common:home.title') }} />
      <Tabs.Screen name="terminal" options={{ title: t('common:tabs.terminal') }} />
      <Tabs.Screen name="projects" options={{ title: t('common:tabs.projects') }} />
      <Tabs.Screen name="local-ai" options={{ title: t('common:tabs.localAi') }} />
      <Tabs.Screen name="settings" options={{ title: t('common:tabs.settings') }} />
    </Tabs>
  );
}

// Screens stay mounted when you switch (drafts and transcripts survive). Native detaches unfocused
// screens; web only lowers their z-index, and with see-through glass screens they would show
// through, so hide them there without unmounting.
function WebFocusGate({ focused, children }: { focused: boolean; children: React.ReactNode }) {
  if (Platform.OS !== 'web') return <>{children}</>;
  return <View style={[{ flex: 1 }, !focused && ({ visibility: 'hidden' } as object)]} pointerEvents={focused ? 'auto' : 'none'}>{children}</View>;
}
