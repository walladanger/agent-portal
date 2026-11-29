import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Chip, IconButton, Surface, Text } from 'react-native-paper';

import { Colors } from '@/constants/theme';
import { TextInput } from '@/components/ui/text-input';
import { OverlaySheet } from '@/components/ui/overlay-sheet';
import { RoundButton } from '@/components/ui/round-button';
import { NativeSelect } from '@/components/ui/native-select';
import { AttachmentStrip } from '@/components/chat/attachment-strip';
import { ModelPicker } from '@/components/chat/model-picker';
import { styles, slimStyles } from '@/components/chat/chat-view-styles';
import { getAutoApproveIcon, getModelVariantLabel, REASONING_OPTIONS } from '@/components/chat/chat-view-utils';
import type { AgentOption, ChatPreferences, ModelOption } from '@/providers/opencode-provider';
import type { Command } from '@/lib/opencode/types';
import type { ServerContract } from '@/lib/opencode/client';

type Palette = typeof Colors.light;

type Attachment = { uri: string; mime?: string; filename?: string };

type ChatComposerProps = {
  attachments: Attachment[];
  availableAgents: AgentOption[];
  chatPreferences: ChatPreferences;
  connectionStatus: 'idle' | 'connecting' | 'connected' | 'error';
  conversation: { active: boolean; isListening: boolean; phase: string; statusLabel?: string };
  draft: string;
  isCreatingSession: boolean;
  isSpeechInputAvailable: boolean;
  isSpeechInputListening: boolean;
  isStoppingSession: boolean;
  isUpdatingAutoApprove: boolean;
  autoApproveAvailable?: boolean;
  onAttach: () => void;
  onOpenUsage: () => void;
  onDraftChange: (value: string) => void;
  onRemoveAttachment: (index: number) => void;
  onSend: () => void;
  onToggleAutoApprove: () => Promise<boolean>;
  onToggleRecording: () => void;
  onToggleConversationMode: () => void;
  palette: Palette;
  selectedAgentLabel: string;
  showSendAction: boolean;
  serverContract: ServerContract;
  selectedVariant?: string;
  slim?: boolean;
  currentSessionId?: string;
  visibleModels: ModelOption[];
  updateChatPreferences: (patch: Partial<ChatPreferences>) => void;
  commands: Command[];
  onCommandSelect: (command: string) => void;
};

export function ChatComposer({
  attachments,
  availableAgents,
  chatPreferences,
  connectionStatus,
  conversation,
  currentSessionId,
  commands,
  draft,
  isCreatingSession,
  isSpeechInputAvailable,
  isSpeechInputListening,
  isStoppingSession,
  isUpdatingAutoApprove,
  autoApproveAvailable = true,
  onAttach,
  onOpenUsage,
  onCommandSelect,
  onDraftChange,
  onRemoveAttachment,
  onSend,
  onToggleAutoApprove,
  onToggleRecording,
  onToggleConversationMode,
  palette,
  selectedAgentLabel,
  showSendAction,
  serverContract,
  selectedVariant,
  slim = false,
  updateChatPreferences,
  visibleModels,
}: ChatComposerProps) {
  const { t } = useTranslation();
    // iOS grows the native multiline input itself, and Paper's dense container
  // floors that growth at its 40 px minimum, so slim shares the same floor.
  const minInputHeight = slim ? 40 : 44;
  const maxInputHeight = slim ? 90 : 110;
  const hasComposerContent = Boolean(draft.trim()) || attachments.length > 0;
  const primaryAction = !showSendAction ? 'stop' : hasComposerContent ? 'send' : 'voice';
  const primaryDisabled = primaryAction === 'stop'
    ? !currentSessionId || isStoppingSession
    : primaryAction === 'send'
      ? connectionStatus !== 'connected' || isCreatingSession || isSpeechInputListening
      : connectionStatus !== 'connected' || !isSpeechInputAvailable;
  const selectedModel = visibleModels.find((model) => model.id === chatPreferences.modelId);
  const reasoningLabel = serverContract === 'v1'
    ? t(REASONING_OPTIONS.find((option) => option.id === chatPreferences.reasoning)?.labelKey || 'chat:composer.chooseReasoningLevel')
    : selectedModel?.variants.length ? getModelVariantLabel(selectedVariant, t) : undefined;

  // Android/web size the input from content-size events. iOS lets the native
  // multiline input grow and scroll at the cap instead of measuring a hidden
  // copy, which lagged a layout pass behind the text on device.
  const [optionsVisible, setOptionsVisible] = useState(false);
  const [inputHeight, setInputHeight] = useState(minInputHeight);
  const displayedInputHeight = draft ? Math.min(maxInputHeight, Math.max(minInputHeight, inputHeight)) : minInputHeight;
  const inputTextStyle = [styles.composerTextArea, slim && { fontSize: 15 }];
  function updateInputHeight(height: number) {
    const nextHeight = Math.min(maxInputHeight, Math.max(minInputHeight, Math.ceil(height)));
    setInputHeight((current) => (current === nextHeight ? current : nextHeight));
  }

  const modelPicker = (
    <ModelPicker
      compact
      reasoningLabel={reasoningLabel}
      reasoning={serverContract === 'v1' ? chatPreferences.reasoning : undefined}
      onReasoningChange={serverContract === 'v1' ? (reasoning) => updateChatPreferences({ reasoning }) : undefined}
      serverContract={serverContract}
      selectedVariant={selectedVariant}
      onVariantChange={(variant) => {
        const modelId = chatPreferences.modelId;
        if (modelId) updateChatPreferences({ modelVariantSelections: { [modelId]: variant ?? null } });
      }}
      disabled={visibleModels.length === 0}
      models={visibleModels}
      onSelect={(model) => updateChatPreferences({ providerId: model.providerID, modelId: model.id })}
      recentModelIds={chatPreferences.recentModelIds}
      selectedModelId={chatPreferences.modelId}
      slim={slim}
    />
  );

  return (
    <Surface
      style={[styles.composer, slim && slimStyles.composer, { backgroundColor: 'transparent', borderTopWidth: 0 }]}
      elevation={0}>
      {conversation.active ? (
        <View style={[styles.conversationBanner, { backgroundColor: `${palette.tint}10`, borderColor: `${palette.tint}28` }]}>
          <View style={styles.conversationBannerHeader}>
            <Text variant="labelLarge" style={{ color: palette.text }}>{t('chat:composer.conversationMode')}</Text>
            <Chip compact icon={conversation.phase === 'speaking' ? 'volume-high' : 'microphone'}>{conversation.statusLabel || t('common:labels.active')}</Chip>
          </View>
          <Text variant="bodySmall" style={{ color: palette.muted }}>
            {t('chat:composer.conversationHint')}
          </Text>
        </View>
      ) : null}

      {attachments.length > 0 ? <AttachmentStrip attachments={attachments} onRemove={onRemoveAttachment} /> : null}

      {draft.startsWith('/') && !draft.includes(' ') && commands.length > 0 ? (
        <View style={styles.attachmentRow}>
          {commands.filter((command) => command.name.startsWith(draft.slice(1))).slice(0, 6).map((command) => (
            <Chip key={command.name} compact mode="outlined" onPress={() => onCommandSelect(command.name)}>
              /{command.name}
            </Chip>
          ))}
        </View>
      ) : null}

      {isSpeechInputListening || conversation.isListening ? (
        <View style={styles.voiceStatusRow}>
          <Chip compact icon="microphone" style={[styles.voiceStatusChip, { backgroundColor: `${palette.tint}14` }]}>
            {conversation.active ? t('chat:composer.conversationActive') : t('chat:composer.listening')}
          </Chip>
        </View>
      ) : null}

      <View testID="chat-composer-card" style={[styles.composerCard, slim && { borderRadius: 22 }, { backgroundColor: palette.chrome, borderColor: palette.chromeBorder }]}>
        <TextInput
          testID="chat-prompt-input"
          mode="flat"
          dense
          value={draft}
          onChangeText={onDraftChange}
          onContentSizeChange={Platform.OS === 'ios' ? undefined : ({ nativeEvent }) => updateInputHeight(nativeEvent.contentSize.height)}
          editable={!isSpeechInputListening}
          multiline
          scrollEnabled={Platform.OS === 'ios' ? true : displayedInputHeight >= maxInputHeight}
          placeholder={t('chat:composer.placeholder')}
          placeholderTextColor={palette.onChromeMuted}
          style={[
            inputTextStyle,
            Platform.OS === 'ios'
              // Let the platform size the multiline input and scroll at the cap.
              ? { minHeight: minInputHeight, maxHeight: maxInputHeight, color: palette.onChrome }
              : { height: displayedInputHeight, color: palette.onChrome },
          ]}
          contentStyle={Platform.OS === 'ios' ? [styles.inputContentCompact, { minHeight: minInputHeight, maxHeight: maxInputHeight }] : styles.inputContentCompact}
          underlineColor="transparent"
          activeUnderlineColor="transparent"
          textAlignVertical="top"
        />
        <View style={styles.composerToolbar}>
          <RoundButton
            testID="chat-options-button"
            accessibilityLabel={t('chat:options.open')}
            icon="plus"
            size={slim ? 36 : 40}
            iconSize={24}
            onPress={() => { Keyboard.dismiss(); setOptionsVisible(true); }}
          />
          <View style={styles.composerModelSummary} />
          <IconButton
            testID="chat-secondary-button"
            accessibilityLabel={t(isSpeechInputListening ? 'chat:composer.stopDictation' : 'chat:composer.startDictation')}
            icon={isSpeechInputListening ? 'microphone-off' : 'microphone-outline'}
            size={24}
            iconColor={palette.onChromeMuted}
            containerColor="transparent"
            style={styles.composerActionButton}
            disabled={conversation.active || connectionStatus !== 'connected' || (!isSpeechInputListening && !isSpeechInputAvailable)}
            onPress={onToggleRecording}
          />
          <IconButton
            testID="chat-primary-button"
            accessibilityLabel={t(primaryAction === 'voice' ? (conversation.active ? 'chat:header.stopConversationMode' : 'chat:header.startConversationMode') : primaryAction === 'send' ? 'chat:composer.sendTask' : 'chat:composer.stopTask')}
            mode="contained"
            icon={primaryAction === 'voice' ? 'waveform' : primaryAction === 'send' ? 'arrow-up' : 'stop'}
            size={22}
            style={[styles.composerPrimaryButton, slim && slimStyles.composerPrimaryButton]}
            containerColor={palette.onChrome}
            iconColor={palette.chromeInk}
            loading={primaryAction === 'stop' && isStoppingSession}
            disabled={primaryDisabled}
            onPress={primaryAction === 'voice' ? onToggleConversationMode : onSend}
          />
        </View>
      </View>
      <OverlaySheet visible={optionsVisible} compact fitContent title={t('chat:options.title')} testID="chat-options" onClose={() => setOptionsVisible(false)}>
        <View style={{ gap: 10, paddingHorizontal: 12, paddingTop: 4 }}>
          <OptionRow testID="chat-attach-button" icon="paperclip" label={t('chat:composer.attachFiles')} palette={palette} onPress={() => { setOptionsVisible(false); onAttach(); }} />
          <View style={[optionStyles.row, { backgroundColor: palette.surfaceAlt, borderColor: palette.border }]}>
            <MaterialCommunityIcons name="creation-outline" size={22} color={palette.tint} />
            <Text numberOfLines={1} style={[optionStyles.fixedLabel, { color: palette.text }]}>{t('chat:options.model')}</Text>
            <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-end' }}>{modelPicker}</View>
          </View>
          <NativeSelect
            disabled={availableAgents.length === 0}
            options={availableAgents.map((agent) => ({ value: agent.id, label: agent.label }))}
            selectedValue={chatPreferences.mode}
            onValueChange={(mode) => updateChatPreferences({ mode })}
            title={t('chat:composer.chooseAssistantMode')}
            renderTrigger={({ disabled, open }) => (
              <OptionRow testID="chat-agent-button" accessibilityLabel={`${t('chat:composer.agent')}: ${selectedAgentLabel}`} disabled={disabled}
                icon={chatPreferences.mode === 'build' ? 'hammer-wrench' : chatPreferences.mode === 'plan' ? 'clipboard-text-outline' : 'robot-outline'}
                label={t('chat:options.mode')} value={selectedAgentLabel} palette={palette} onPress={open} />
            )}
          />
          {autoApproveAvailable ? (
            <OptionRow testID="chat-approve-button"
              accessibilityLabel={`${t('chat:composer.approvals')}: ${chatPreferences.autoApprove ? t('chat:composer.autoApproveEnabled') : t('chat:composer.askPermission')}`}
              icon={getAutoApproveIcon(chatPreferences.autoApprove)} iconColor={chatPreferences.autoApprove ? palette.warning : undefined}
              label={t('chat:options.approvals')} value={chatPreferences.autoApprove ? t('chat:composer.autoApproveEnabled') : t('chat:composer.askPermission')}
              disabled={isUpdatingAutoApprove} palette={palette} onPress={() => { void onToggleAutoApprove(); }} />
          ) : null}
          <OptionRow accessibilityLabel={t('chat:header.showUsage')} icon="chart-donut" label={t('chat:options.usage')} palette={palette} onPress={() => { setOptionsVisible(false); onOpenUsage(); }} />
        </View>
      </OverlaySheet>
    </Surface>
  );
}

/** One row in the "+" chat options sheet. */
function OptionRow({ icon, iconColor, label, value, onPress, palette, testID, accessibilityLabel, disabled = false }: {
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  iconColor?: string;
  label: string;
  value?: string;
  onPress: () => void;
  palette: Palette;
  testID?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
}) {
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [optionStyles.row, { backgroundColor: palette.surfaceAlt, borderColor: palette.border, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }]}>
      <MaterialCommunityIcons name={icon} size={22} color={iconColor ?? palette.tint} />
      <Text numberOfLines={1} style={[optionStyles.label, { color: palette.text }]}>{label}</Text>
      {value ? <Text numberOfLines={1} style={[optionStyles.value, { color: palette.muted }]}>{value}</Text> : null}
    </Pressable>
  );
}

const optionStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  label: { flex: 1, fontSize: 16, fontWeight: '600' },
  fixedLabel: { flexShrink: 0, fontSize: 16, fontWeight: '600' },
  value: { maxWidth: '50%', fontSize: 14 },
});
