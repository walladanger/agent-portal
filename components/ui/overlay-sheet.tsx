import { useContext, type ReactNode } from 'react';
import { WorkspaceScope, WorkspaceScopeContext } from '@/providers/workspace-context';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { BlurView } from 'expo-blur';
import { Icon, Portal, Text } from 'react-native-paper';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUpdateBlocker } from '@/hooks/use-update-blocker';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useDismissOnBack } from '@/hooks/use-dismiss-on-back';
import { tokens } from '@/theme/tokens';
import { useSwipeDismiss } from './use-swipe-dismiss';

export function OverlaySheet({ visible, title, onClose, children, headerAction, testID, fitContent = false, scrollable = true, compact = false, blockUpdates = true, dismissible = true, variant = 'default' }: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  headerAction?: ReactNode;
  testID?: string;
  fitContent?: boolean;
  scrollable?: boolean;
  compact?: boolean;
  blockUpdates?: boolean;
  dismissible?: boolean;
  /** `tools` renders the slate expanding-tool-panel treatment with a blurred backdrop. */
  variant?: 'default' | 'tools';
}) {
  const workspace = useContext(WorkspaceScopeContext);
  const insets = useSafeAreaInsets();
  useUpdateBlocker(visible && blockUpdates);
  const { height } = useWindowDimensions();
  const topPadding = compact ? Math.max(64 + insets.top, height * 0.45) : 64 + insets.top;
  const { t } = useTranslation();
  const palette = Colors[useColorScheme() ?? 'light'];
  const isTools = variant === 'tools';
  const titleColor = isTools ? palette.toolPanelText : palette.text;
  const mutedColor = isTools ? palette.toolPanelMuted : palette.muted;
  const borderColor = isTools ? palette.toolPanelBorder : palette.border;
  // Backdrop blur needs Android 12+ (expo-blur's dimezis renderer). The skin's
  // blur switch also turns it off for the solid treatment.
  const canBlur = tokens.glass.blurIntensity > 0 && (Platform.OS !== 'android' || Number(Platform.Version) >= 31);
  // Android back dismisses the open sheet instead of navigating the screen behind it.
  useDismissOnBack(visible && dismissible, onClose);
  const { pan, sheetStyle, backdropStyle, handleSheetLayout } = useSwipeDismiss({
    visible,
    enabled: dismissible,
    onDismiss: onClose,
    // Menus that rest partway up the screen can be swiped up to the top edge.
    // Full-height sheets already span the screen and keep the single dismiss swipe.
    expandedHeight: fitContent || compact ? Math.max(0, height - insets.top - 8) : undefined,
  });

  if (!visible) {
    return null;
  }

  const backdrop = (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, backdropStyle]}>
      {isTools ? (
        <>
          {canBlur ? <BlurView intensity={Math.min(tokens.glass.blurIntensity, 32)} tint="dark" experimentalBlurMethod="dimezisBlurView" style={StyleSheet.absoluteFill} /> : null}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: canBlur ? palette.toolPanelScrim : palette.toolPanelScrimSolid }]} />
        </>
      ) : <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.scrim }]} />}
    </Animated.View>
  );

  const content = (
      <KeyboardAvoidingView behavior="padding" style={[styles.overlay, { paddingTop: topPadding }]} testID={testID}>
        {dismissible ? <Pressable accessibilityLabel={t('common:actions.closeWithName', { title })} onPress={onClose} style={StyleSheet.absoluteFill}>
          {backdrop}
        </Pressable> : backdrop}
        <Animated.View
          testID={fitContent ? `${testID}-sheet` : undefined}
          accessibilityLabel={title}
          accessibilityViewIsModal
          onLayout={handleSheetLayout}
          style={[styles.sheet, isTools && styles.toolsSheet, !fitContent && { flex: 1 }, fitContent && { maxHeight: Math.max(0, height - topPadding) }, { backgroundColor: isTools ? palette.toolPanelRaised : palette.sheet, borderColor }, sheetStyle]}>
          <GestureDetector gesture={pan}>
            <Animated.View style={styles.dragZone}>
              {compact ? <View style={styles.grabberWrap}><View style={[styles.grabber, { backgroundColor: mutedColor }]} /></View> : null}
              <View style={[styles.header, compact && styles.compactHeader, { borderBottomColor: borderColor }]}>
                {compact ? (
                  <>
                    {dismissible ? <Pressable accessibilityRole="button" accessibilityLabel={t('common:actions.close')} onPress={onClose} style={styles.compactAction}>
                      <Icon source="close" size={22} color={mutedColor} />
                    </Pressable> : <View style={styles.compactAction} />}
                    <Text variant="titleMedium" style={[styles.compactTitle, { color: titleColor }]}>{title}</Text>
                    <View style={styles.compactAction}>{headerAction}</View>
                  </>
                ) : (
                  <>
                    <Text variant="titleMedium" style={{ color: titleColor }}>{title}</Text>
                    <View style={styles.headerActions}>
                      {headerAction}
                      {dismissible ? <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeButton}>
                        <Text style={{ color: isTools ? palette.toolPanelIcon : palette.tint }}>{t('common:actions.close')}</Text>
                      </Pressable> : <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: palette.scrim }]} />}
                    </View>
                  </>
                )}
              </View>
            </Animated.View>
          </GestureDetector>
          {scrollable ? <ScrollView keyboardShouldPersistTaps="handled" style={fitContent ? styles.fitContentScroll : undefined} contentContainerStyle={[styles.content, compact && styles.compactContent, { paddingBottom: Math.max(insets.bottom, 24) }]}>
            {children}
          </ScrollView> : <View style={[styles.content, compact && styles.compactContent, { flex: 1, minHeight: 0, paddingBottom: Math.max(insets.bottom, 24) }]}>{children}</View>}
        </Animated.View>
      </KeyboardAvoidingView>
  );
  // Paper portals render under the app host; restore the caller's server context there.
  return <Portal>{workspace ? <WorkspaceScope target={workspace}>{content}</WorkspaceScope> : content}</Portal>;
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
  sheet: { flexShrink: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, overflow: 'hidden' },
  toolsSheet: { borderTopWidth: 1, borderTopColor: 'rgba(226, 232, 240, 0.12)' },
  dragZone: { flexShrink: 0 },
  header: { minHeight: 56, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingHorizontal: 16, borderBottomWidth: 1 },
  grabberWrap: { height: 24, alignItems: 'center', justifyContent: 'center' },
  grabber: { width: 36, height: 4, borderRadius: 2 },
  compactHeader: { minHeight: 56, paddingHorizontal: 8 },
  compactTitle: { flex: 1, textAlign: 'center', fontWeight: '700' },
  compactAction: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  compactContent: { padding: 0, gap: 0 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  closeButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  fitContentScroll: { flexGrow: 0, flexShrink: 1 },
  content: { padding: 12, gap: 8 },
});
