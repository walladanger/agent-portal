import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Portal, ProgressBar, Text } from 'react-native-paper';

import { useDismissOnBack } from '@/hooks/use-dismiss-on-back';
import { Colors } from '@/constants/theme';
import { getFormatLocale } from '@/lib/i18n';
import type { Session } from '@/lib/opencode/types';
import { formatEstimatedCost, formatTokenCount, type SessionUsage } from '@/lib/opencode/usage';

import { HomeButton } from '@/components/ui/home-button';
import { RoundButton } from '@/components/ui/round-button';
import { ConversationOverlay } from '@/components/chat/chat-overlay';
import { OverlaySheet } from '@/components/ui/overlay-sheet';
import { styles } from '@/components/chat/chat-view-styles';
import type { ConversationPhase } from '@/providers/opencode-provider';

type Palette = typeof Colors.light;

type ChatHeaderProps = {
  connectionStatus: 'idle' | 'connecting' | 'connected' | 'error';
  conversation: {
    active: boolean;
    latestHeardText?: string;
    phase: ConversationPhase;
  };
  insetsTop: number;
  isCreatingSession: boolean;
  onConfirmStopConversation: () => void;
  onCreateSession: () => void;
  onOpenSessionMenu: () => void;
  onOpenSettings: () => void;
  usageVisible: boolean;
  onCloseUsage: () => void;
  palette: Palette;
  selectedSession?: Session;
  contextLimit?: number;
  contextTokens?: number;
  latestAssistantTurnUsage?: SessionUsage;
  slim?: boolean;
  usage: SessionUsage;
};

export function ChatHeader({
  connectionStatus,
  conversation,
  contextLimit,
  contextTokens,
  insetsTop,
  isCreatingSession,
  onConfirmStopConversation,
  onCreateSession,
  onOpenSessionMenu,
  onOpenSettings,
  usageVisible,
  onCloseUsage,
  palette,
  selectedSession,
  latestAssistantTurnUsage,
  slim = false,
  usage,
}: ChatHeaderProps) {
  const { t } = useTranslation();
  const formatCost = (value: number) => formatEstimatedCost(value, 'USD', getFormatLocale());
    // Android back stops conversation mode instead of leaving the screen.
  useDismissOnBack(conversation.active, onConfirmStopConversation);
  const usageLabel = usage.costStatus === 'pricing-unavailable' ? t('chat:header.pricingUnavailable') : t('chat:header.estimatedCost', { cost: formatCost(usage.cost) });
  const contextProgress = contextLimit && contextTokens !== undefined ? Math.min(contextTokens / contextLimit, 1) : undefined;
  return (
    <>
      <View style={[headerStyles.bar, { paddingTop: insetsTop + (slim ? 6 : 10), paddingBottom: slim ? 6 : 10 }]}>
        <View style={headerStyles.sideLeft}>
          <HomeButton />
        </View>
        <View style={headerStyles.middle}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('chat:header.openChats', { title: selectedSession?.title || t('chat:header.untitledChat') })} onPress={onOpenSessionMenu}
            style={({ pressed }) => [headerStyles.pill, { backgroundColor: palette.chrome, borderColor: palette.chromeBorder, opacity: pressed ? 0.8 : 1 }]}>
            <MaterialCommunityIcons name="robot-happy-outline" size={18} color={palette.chromeIcon} />
            <Text maxFontSizeMultiplier={1.4} numberOfLines={1} style={[styles.headerTitle, headerStyles.pillText, { color: palette.onChrome }]}>
              {selectedSession?.title || t('chat:header.untitledChat')}
            </Text>
            <MaterialCommunityIcons name="chevron-down" size={16} color={palette.onChromeMuted} />
          </Pressable>
        </View>
        <View style={headerStyles.sideRight}>
          <RoundButton testID="chat-settings-button" icon="cog-outline" accessibilityLabel={t('common:home.settings')} onPress={onOpenSettings} />
          <RoundButton testID="chat-new-button" icon="plus" accessibilityLabel={t('chat:header.newChat')} onPress={onCreateSession} disabled={isCreatingSession || connectionStatus !== 'connected'} />
        </View>
      </View>
      <Portal>
        {conversation.active ? (
          <ConversationOverlay
            connectionStatus={connectionStatus}
            insetsTop={insetsTop}
            latestUserText={conversation.latestHeardText}
            onStop={onConfirmStopConversation}
            phase={conversation.phase}
            sessionTitle={selectedSession?.title || t('chat:header.untitledChat')}
          />
        ) : null}
      </Portal>
      <OverlaySheet visible={usageVisible} title={t('chat:header.sessionUsage')} testID="session-usage-overlay" fitContent onClose={onCloseUsage}>
        <Text accessibilityLabel={usageLabel} variant="bodySmall" style={{ color: palette.muted }}>{usageLabel}</Text>
        {usage.completeness && (!usage.completeness.cost || !usage.completeness.tokens) ? <Text variant="bodySmall" style={{ color: palette.muted }}>{t('chat:header.partialTotals')}</Text> : null}
        {latestAssistantTurnUsage ? <Text variant="bodySmall" style={{ color: palette.muted }}>{latestAssistantTurnUsage.costStatus === 'pricing-unavailable' ? t('chat:header.lastResponsePricing') : t('chat:header.lastResponseCost', { cost: formatCost(latestAssistantTurnUsage.cost) })}</Text> : null}
        <View style={[styles.usageProvider, { borderColor: palette.border }]}>
          <View style={styles.usageRow}><Text variant="titleSmall" style={{ color: palette.text }}>{t('chat:header.contextUtilization')}</Text><Text accessibilityLabel={contextProgress === undefined ? t('chat:header.contextUnavailable') : t('chat:header.contextPercent', { percent: Math.round(contextProgress * 100) })} variant="titleSmall" style={{ color: palette.text }}>{contextProgress === undefined ? t('common:labels.unavailable') : `${Math.round(contextProgress * 100)}%`}</Text></View>
          {contextProgress === undefined ? <Text variant="bodySmall" style={{ color: palette.muted }}>{t('chat:header.noContextLimit')}</Text> : <><View style={{ height: 8, overflow: 'hidden' }}><ProgressBar progress={contextProgress} color={palette.tint} style={styles.contextProgress} /></View><Text variant="bodySmall" style={{ color: palette.muted }}>{t('chat:header.inputTokens', { used: formatTokenCount(contextTokens || 0), limit: formatTokenCount(contextLimit || 0) })}</Text></>}
        </View>
        {usage.completeness?.breakdown === false ? <Text variant="bodySmall" style={{ color: palette.muted }}>{t('chat:header.partialBreakdown')}</Text> : null}
        {usage.completedSteps === 0 ? <Text variant="bodyMedium" style={{ color: palette.muted }}>{t('chat:header.noSteps')}</Text> : null}
        {usage.providers.map((provider) => (
          <View key={provider.providerId} style={[styles.usageProvider, { borderColor: palette.border }]}>
            <View style={styles.usageRow}><Text variant="titleSmall" style={{ color: palette.text }}>{provider.providerId}</Text><Text variant="titleSmall" style={{ color: palette.text }}>{provider.models.some((model) => model.costStatus === 'pricing-unavailable') ? t('chat:header.pricingUnavailable') : formatCost(provider.cost)}</Text></View>
            {provider.models.map((model) => (
              <View key={model.modelId} style={styles.usageModel}>
                <View style={styles.usageRow}><Text variant="bodyMedium" style={{ color: palette.text }}>{model.modelId}</Text><Text accessibilityLabel={t('chat:header.modelCostLabel', { model: model.modelId, cost: model.costStatus === 'pricing-unavailable' ? t('chat:header.pricingUnavailableLower') : formatCost(model.cost) })} variant="bodyMedium" style={{ color: palette.text }}>{model.costStatus === 'pricing-unavailable' ? t('chat:header.includedOrUnpriced') : formatCost(model.cost)}</Text></View>
                <Text accessibilityLabel={t('chat:header.modelTokensLabel', { input: formatTokenCount(model.inputTokens), output: formatTokenCount(model.outputTokens), reasoning: formatTokenCount(model.reasoningTokens), cacheRead: formatTokenCount(model.cacheReadTokens), cacheWrite: formatTokenCount(model.cacheWriteTokens), steps: model.completedSteps })} variant="bodySmall" style={{ color: palette.muted }}>
                  {t('chat:header.modelTokens', { input: formatTokenCount(model.inputTokens), output: formatTokenCount(model.outputTokens), reasoning: formatTokenCount(model.reasoningTokens), cacheRead: formatTokenCount(model.cacheReadTokens), cacheWrite: formatTokenCount(model.cacheWriteTokens), steps: model.completedSteps })}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </OverlaySheet>
    </>
  );
}

const headerStyles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 8 },
  // Both sides are two buttons wide (40 + 8 + 40) so the title pill stays centered.
  sideLeft: { width: 88, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start' },
  sideRight: { width: 88, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  middle: { flex: 1, minWidth: 0, alignItems: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%', minHeight: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  pillText: { flexShrink: 1, fontSize: 15 },
});
