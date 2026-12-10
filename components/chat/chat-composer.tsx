import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Chip, IconButton, Surface, Text } from 'react-native-paper';

import { Colors } from '@/constants/theme';
import { TextInput } from '@/components/ui/text-input';
import { OverlaySheet } from '@/components/ui/overlay-sheet';
import { ToolTile } from '@/components/ui/tile-grid';
import { renderProviderIcon } from '@/components/ui/provider-icon';
import { NativeSelect } from '@/components/ui/native-select';
import { AttachmentStrip } from '@/components/chat/attachment-strip';
import { ModelPicker } from '@/components/chat/model-picker';
import { PromptPicker } from '@/components/chat/prompt-picker';
import { resolvePromptLibrary } from '@/lib/chat-prompts';
import { styles, slimStyles } from '@/components/chat/chat-view-styles';
import { getAutoApproveIcon, getModelVariantLabel, REASONING_OPTIONS } from '@/components/chat/chat-view-utils';
import type { AgentOption, ChatPreferences, ModelOption } from '@/providers/opencode-provider';
import type { Command, PluginInfo, SkillInfo } from '@/lib/opencode/types';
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
  onSendPrompt?: (text: string) => void;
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
  skills: SkillInfo[];
  plugins: PluginInfo[];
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
  skills = [],
  plugins = [],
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
  onSendPrompt,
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
  const [promptsVisible, setPromptsVisible] = useState(false);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [commandsOpen, setCommandsOpen] = useState(false);
  const [skillsVisible, setSkillsVisible] = useState(false);
  const [optionsFocus, setOptionsFocus] = useState<string>();
  const [inputHeight, setInputHeight] = useState(minInputHeight);
  const displayedInputHeight = draft ? Math.min(maxInputHeight, Math.max(minInputHeight, inputHeight)) : minInputHeight;
  const inputTextStyle = [styles.composerTextArea, slim && { fontSize: 15 }];
  function updateInputHeight(height: number) {
    const nextHeight = Math.min(maxInputHeight, Math.max(minInputHeight, Math.ceil(height)));
    setInputHeight((current) => (current === nextHeight ? current : nextHeight));
  }
  // Every small composer icon opens the shared tool panel; the matching tile is
  // highlighted when the icon names a specific tool.
  function openOptions(focus?: string) {
    Keyboard.dismiss();
    setModelPickerOpen(false);
    setOptionsFocus(focus);
    setOptionsVisible(true);
  }
  function closeOptions() {
    setModelPickerOpen(false);
    setOptionsVisible(false);
  }
  const modeIcon = chatPreferences.mode === 'build' ? 'hammer-wrench' : chatPreferences.mode === 'plan' ? 'clipboard-text-outline' : 'robot-outline';
  // The + is a compact circular button: half the size of the primary send button.
  const plusIconSize = slim ? 18 : 22;
  // The + menu follows the app theme (warm dark chrome) instead of the slate
  // tool palette so it reads as the same layer as the composer.
  const tileColors = { surface: palette.surfaceAlt, border: palette.border, text: palette.text, muted: palette.muted, tint: palette.tint, activeBorder: palette.tint };
  // Slash commands group into their own folder, by triggering agent when the
  // server reports one, otherwise a single General group.
  const commandGroups = useMemo(() => {
    const groups = new Map<string, Command[]>();
    for (const command of commands) {
      const key = command.agent?.trim() || '';
      const list = groups.get(key) ?? [];
      list.push(command);
      groups.set(key, list);
    }
    return [...groups.entries()]
      .map(([key, list]) => ({ key, label: key || t('chat:composer.generalCommands'), commands: [...list].sort((a, b) => a.name.localeCompare(b.name)) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [commands, t]);

  const modelPicker = (
    <ModelPicker
      compact
      open={modelPickerOpen}
      onOpenChange={setModelPickerOpen}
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
          <ComposerIcon
            testID="chat-options-button"
            accessibilityLabel={t('chat:options.open')}
            icon="plus"
            onPress={() => openOptions()}
            palette={palette}
            size={plusIconSize}
            filled
          />
          <Pressable
            testID="chat-model-summary"
            accessibilityRole="button"
            accessibilityLabel={`${t('chat:options.model')}: ${selectedModel?.label ?? t('chat:modelPicker.selectModel')}${reasoningLabel ? ` · ${reasoningLabel}` : ''}`}
            accessibilityState={{ disabled: visibleModels.length === 0 }}
            disabled={visibleModels.length === 0}
            onPress={() => openOptions('model')}
            style={({ pressed }) => [
              styles.composerModelSummary,
              { opacity: visibleModels.length === 0 ? 0.45 : pressed ? 0.7 : 1 },
            ]}>
            <View style={[toolbarStyles.summaryPill, { backgroundColor: palette.surfaceAlt, borderColor: palette.chromeBorder }]}>
              <Text numberOfLines={1} style={[toolbarStyles.summaryLabel, { color: palette.onChrome }]}>
                {selectedModel?.label || t('chat:modelPicker.selectModel')}
              </Text>
              {reasoningLabel ? (
                <Text numberOfLines={1} style={[toolbarStyles.summaryValue, { color: palette.onChromeMuted }]}>{reasoningLabel}</Text>
              ) : null}
            </View>
          </Pressable>
          {/* Fixed-width action group: the mic and send never shift when the model label changes. */}
          <View style={styles.composerActionGroup}>
            <IconButton
              testID="chat-secondary-button"
              accessibilityLabel={t(isSpeechInputListening ? 'chat:composer.stopDictation' : 'chat:composer.startDictation')}
              icon={isSpeechInputListening ? 'microphone-off' : 'microphone-outline'}
              size={24}
              iconColor={palette.onChromeMuted}
              containerColor="transparent"
              style={[styles.composerActionButton, slim && slimStyles.composerActionButton, toolbarStyles.fixedAction]}
              disabled={conversation.active || connectionStatus !== 'connected' || (!isSpeechInputListening && !isSpeechInputAvailable)}
              onPress={onToggleRecording}
            />
            <IconButton
              testID="chat-primary-button"
              accessibilityLabel={t(primaryAction === 'voice' ? (conversation.active ? 'chat:header.stopConversationMode' : 'chat:header.startConversationMode') : primaryAction === 'send' ? 'chat:composer.sendTask' : 'chat:composer.stopTask')}
              mode="contained"
              icon={primaryAction === 'voice' ? 'waveform' : primaryAction === 'send' ? 'arrow-up' : 'stop'}
              size={18}
              style={[styles.composerPrimaryButton, slim && slimStyles.composerPrimaryButton, toolbarStyles.fixedAction]}
              containerColor={palette.onChrome}
              iconColor={palette.chromeInk}
              loading={primaryAction === 'stop' && isStoppingSession}
              disabled={primaryDisabled}
              onPress={primaryAction === 'voice' ? onToggleConversationMode : onSend}
            />
          </View>
        </View>
      </View>
      <OverlaySheet visible={optionsVisible} compact fitContent title={t('chat:options.title')} testID="chat-options" onClose={closeOptions}>
        <View style={toolStyles.stack}>
          <View style={[toolStyles.modelTile, { backgroundColor: palette.surfaceAlt, borderColor: optionsFocus === 'model' ? palette.tint : palette.border }]}>
            {/* Full-panel press target sits behind the content so the picker
                trigger (and its modal) stay outside the press handler. */}
            <Pressable
              testID="chat-model-tile"
              accessibilityRole="button"
              accessibilityLabel={`${t('chat:options.model')}: ${selectedModel?.label ?? t('chat:modelPicker.selectModel')}`}
              onPress={() => { Keyboard.dismiss(); setModelPickerOpen(true); }}
              style={StyleSheet.absoluteFill}
            />
            <View pointerEvents="none" style={toolStyles.modelHeader}>
              <View style={[toolStyles.modelIcon, { borderColor: palette.border }]}>
                {selectedModel
                  ? renderProviderIcon(selectedModel.providerID, 20, palette.tint)
                  : <MaterialCommunityIcons name="creation-outline" size={20} color={palette.tint} />}
              </View>
              <Text style={[toolStyles.modelLabel, { color: palette.text }]}>{t('chat:options.model')}</Text>
            </View>
            <View style={{ alignItems: 'flex-end', minWidth: 0 }}>{modelPicker}</View>
          </View>
          <ToolTile dense colors={tileColors} icon="note-text-outline" label={t('chat:composer.preloadedPrompts')} testID="chat-prompts-button"
            onPress={() => { closeOptions(); setPromptsVisible(true); }} />
          {commands.length > 0 ? (
            <>
              <ToolTile dense colors={tileColors} icon="slash-forward-box" label={t('chat:composer.slashCommands')} value={String(commands.length)}
                testID="chat-commands-folder" active={commandsOpen} onPress={() => setCommandsOpen((open) => !open)} />
              {commandsOpen ? (
                <View style={[toolStyles.commandsFolder, { borderColor: palette.border, backgroundColor: palette.surfaceAlt }]}>
                  {commandGroups.map((group) => (
                    <View key={group.key} style={toolStyles.commandsGroup}>
                      <Text style={[toolStyles.commandsHeader, { color: palette.muted }]}>{group.label}</Text>
                      {group.commands.map((command) => (
                        <Pressable key={command.name} testID={`chat-command-${command.name}`} accessibilityRole="button"
                          accessibilityLabel={`/${command.name}${command.description ? ` — ${command.description}` : ''}`}
                          onPress={() => { closeOptions(); onCommandSelect(command.name); }}
                          style={({ pressed }) => [toolStyles.commandRow, { borderColor: palette.border, opacity: pressed ? 0.75 : 1 }]}>
                          <Text style={[toolStyles.commandName, { color: palette.text }]}>/{command.name}</Text>
                          {command.description ? <Text numberOfLines={2} style={[toolStyles.commandDescription, { color: palette.muted }]}>{command.description}</Text> : null}
                        </Pressable>
                      ))}
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          ) : null}
          <ToolTile dense colors={tileColors} icon="puzzle-outline" label={t('chat:composer.skillsPlugins')}
            value={skills.length + plugins.length > 0 ? String(skills.length + plugins.length) : undefined}
            testID="chat-skills-plugins-button" onPress={() => { closeOptions(); setSkillsVisible(true); }} />
          <ToolTile dense colors={tileColors} icon="paperclip" label={t('chat:composer.attachFiles')} testID="chat-attach-button"
            onPress={() => { closeOptions(); onAttach(); }} />
          <NativeSelect
            disabled={availableAgents.length === 0}
            options={availableAgents.map((agent) => ({ value: agent.id, label: agent.label }))}
            selectedValue={chatPreferences.mode}
            onValueChange={(mode) => updateChatPreferences({ mode })}
            title={t('chat:composer.chooseAssistantMode')}
            renderTrigger={({ disabled, open }) => (
              <ToolTile dense colors={tileColors} testID="chat-agent-button" accessibilityLabel={`${t('chat:composer.agent')}: ${selectedAgentLabel}`} disabled={disabled}
                active={optionsFocus === 'mode'} icon={modeIcon}
                label={t('chat:options.mode')} value={selectedAgentLabel} onPress={open} />
            )}
          />
          {autoApproveAvailable ? (
            <ToolTile dense colors={tileColors} testID="chat-approve-button"
              accessibilityLabel={`${t('chat:composer.approvals')}: ${chatPreferences.autoApprove ? t('chat:composer.autoApproveEnabled') : t('chat:composer.askPermission')}`}
              active={optionsFocus === 'approvals'} icon={getAutoApproveIcon(chatPreferences.autoApprove)}
              label={t('chat:options.approvals')} value={chatPreferences.autoApprove ? t('chat:composer.autoApproveEnabled') : t('chat:composer.askPermission')}
              disabled={isUpdatingAutoApprove} onPress={() => { void onToggleAutoApprove(); }} />
          ) : null}
          <ToolTile dense colors={tileColors} accessibilityLabel={t('chat:header.showUsage')} active={optionsFocus === 'usage'}
            icon="chart-donut" label={t('chat:options.usage')} onPress={() => { closeOptions(); onOpenUsage(); }} />
        </View>
      </OverlaySheet>
      <OverlaySheet visible={skillsVisible} compact fitContent title={t('chat:composer.skillsPlugins')} testID="chat-skills-plugins" onClose={() => setSkillsVisible(false)}>
        <View style={toolStyles.stack}>
          <Text style={[toolStyles.sectionHeader, { color: palette.muted }]}>{t('chat:composer.skills')}</Text>
          {skills.length > 0 ? skills.map((skill) => (
            <View key={skill.id} style={[toolStyles.skillRow, { borderColor: palette.border, backgroundColor: palette.surfaceAlt }]}>
              <Text style={[toolStyles.commandName, { color: palette.text }]}>{skill.name}</Text>
              {skill.description ? <Text numberOfLines={3} style={[toolStyles.commandDescription, { color: palette.muted }]}>{skill.description}</Text> : null}
            </View>
          )) : <Text style={[toolStyles.emptyText, { color: palette.muted }]}>{t('chat:composer.noSkills')}</Text>}
          <Text style={[toolStyles.sectionHeader, { color: palette.muted }]}>{t('chat:composer.plugins')}</Text>
          {plugins.length > 0 ? plugins.map((plugin) => (
            <View key={plugin.id ?? plugin.label} style={[toolStyles.skillRow, { borderColor: palette.border, backgroundColor: palette.surfaceAlt }]}>
              <Text style={[toolStyles.commandName, { color: palette.text }]}>{plugin.label}</Text>
              <Text style={[toolStyles.commandDescription, { color: plugin.state === 'failed' ? palette.danger : palette.muted }]}>
                {plugin.state === 'failed' ? (plugin.detail ?? t('common:labels.unavailable')) : t('common:labels.active')}
              </Text>
            </View>
          )) : <Text style={[toolStyles.emptyText, { color: palette.muted }]}>{t('chat:composer.noPlugins')}</Text>}
        </View>
      </OverlaySheet>
      <PromptPicker
        visible={promptsVisible}
        prompts={resolvePromptLibrary(chatPreferences.prompts)}
        sendDisabled={connectionStatus !== 'connected' || isCreatingSession}
        onPick={(prompt) => {
          setPromptsVisible(false);
          const existing = draft.trim();
          onDraftChange(existing ? `${existing}\n\n${prompt.body}` : prompt.body);
        }}
        onSendNow={(prompt) => { setPromptsVisible(false); onSendPrompt?.(prompt.body); }}
        onClose={() => setPromptsVisible(false)}
      />
    </Surface>
  );
}

/** Small icon in the composer toolbar; opens a tool panel or runs a direct action. */
function ComposerIcon({ icon, onPress, palette, testID, accessibilityLabel, active = false, disabled = false, filled = false, iconColor, size = 30 }: {
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
  onPress: () => void;
  palette: Palette;
  testID?: string;
  accessibilityLabel?: string;
  active?: boolean;
  disabled?: boolean;
  filled?: boolean;
  iconColor?: string;
  size?: number;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      hitSlop={10}
      onPress={onPress}
      style={({ pressed }) => [
        composerIconStyles.button,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: active ? `${palette.tint}66` : palette.chromeBorder,
          backgroundColor: active ? `${palette.tint}22` : filled ? palette.surfaceAlt : 'transparent',
          opacity: disabled ? 0.35 : pressed ? 0.7 : 1,
        },
      ]}>
      <MaterialCommunityIcons name={icon} size={Math.round(size * (size <= 24 ? 0.62 : 0.58))} color={iconColor ?? (active ? palette.tint : palette.onChromeMuted)} />
    </Pressable>
  );
}

const composerIconStyles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
});

const toolbarStyles = StyleSheet.create({
  summaryPill: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0, maxWidth: '100%', flexShrink: 1, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  summaryLabel: { flexShrink: 1, fontSize: 13, fontWeight: '600' },
  summaryValue: { fontSize: 11, fontWeight: '600', flexShrink: 0 },
  fixedAction: { flexShrink: 0 },
});

const toolStyles = StyleSheet.create({
  stack: { gap: 10, paddingHorizontal: 12, paddingTop: 4 },
  modelTile: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: 12, gap: 8 },
  modelHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modelIcon: { width: 36, height: 36, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  modelLabel: { fontSize: 15, fontWeight: '600' },
  commandsFolder: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 10, gap: 10 },
  commandsGroup: { gap: 6 },
  commandsHeader: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  commandRow: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  commandName: { fontSize: 14, fontWeight: '600' },
  commandDescription: { fontSize: 12 },
  skillRow: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 12, gap: 3 },
  sectionHeader: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', paddingTop: 4 },
  emptyText: { fontSize: 13, paddingVertical: 4 },
});
