import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Modal, Pressable, ScrollView, SectionList, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { Switch } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUpdateBlocker } from '@/hooks/use-update-blocker';
import { NumericSlider } from '@/components/ui/numeric-slider';
import { useSwipeDismiss } from '@/components/ui/use-swipe-dismiss';
import { useDismissOnBack } from '@/hooks/use-dismiss-on-back';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { getModelVariantLabel, REASONING_OPTIONS } from '@/components/chat/chat-view-utils';
import { ControlButton } from '@/components/chat/chat-controls';
import { renderProviderIcon } from '@/components/ui/provider-icon';
import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import type { ServerContract } from '@/lib/opencode/client';
import type { ModelOption, ReasoningLevel } from '@/providers/opencode-provider';

type ModelPickerProps = {
  disabled?: boolean;
  compact?: boolean;
  reasoningLabel?: string;
  reasoning?: ReasoningLevel;
  onReasoningChange?: (value: ReasoningLevel) => void;
  serverContract: ServerContract;
  selectedVariant?: string;
  onVariantChange?: (value: string | undefined) => void;
  models: ModelOption[];
  onSelect: (model: ModelOption) => void;
  backupModelIds?: string[];
  askBeforeModelSwitch?: boolean;
  onUpdateBackupModels?: (ids: string[]) => void;
  onAskBeforeModelSwitchChange?: (value: boolean) => void;
  recentModelIds?: string[];
  selectedModelId?: string;
  slim?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

function getSelectedModelLabel(models: ModelOption[], selectedModelId: string | undefined, fallback: string) {
  const selected = models.find((model) => model.id === selectedModelId);
  return selected ? `${selected.label} · ${selected.providerLabel}` : fallback;
}

export function ModelPicker({ disabled = false, models, onSelect, backupModelIds = [], askBeforeModelSwitch = false, onUpdateBackupModels, onAskBeforeModelSwitchChange, recentModelIds, selectedModelId, slim = false, compact = false, reasoningLabel, reasoning, onReasoningChange, serverContract, selectedVariant, onVariantChange, open, onOpenChange }: ModelPickerProps) {
  const { t } = useTranslation();
  const colorScheme = useColorScheme() ?? 'light';
  const palette = Colors[colorScheme];
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [internalVisible, setInternalVisible] = useState(false);
  const [view, setView] = useState<'models' | 'backups' | 'pickBackup'>('models');
  // Controlled when `open` is provided (the + menu Model panel drives it);
  // uncontrolled otherwise (the composer trigger).
  const visible = open ?? internalVisible;
  const setVisible = (next: boolean) => {
    if (open === undefined) setInternalVisible(next);
    onOpenChange?.(next);
  };
  const [query, setQuery] = useState('');
  useUpdateBlocker(visible);
  const keyboardHeight = useKeyboardHeight(visible);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const matchingModels = useMemo(
    () => models.filter((model) => {
      if (!normalizedQuery) {
        return true;
      }

      return [model.label, model.modelID, model.providerLabel, model.providerID].some((value) => value.toLocaleLowerCase().includes(normalizedQuery));
    }),
    [models, normalizedQuery],
  );
  const providerGroups = useMemo(() => {
    const groups = new Map<string, { label: string; models: ModelOption[] }>();

    matchingModels.forEach((model) => {
      const group = groups.get(model.providerID);
      if (group) {
        group.models.push(model);
        return;
      }

      groups.set(model.providerID, { label: model.providerLabel, models: [model] });
    });

    return [...groups.entries()].map(([providerID, group]) => ({ providerID, ...group }));
  }, [matchingModels]);

  useEffect(() => {
    if (!visible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the search when the picker closes.
      setQuery('');
    }
  }, [visible]);

  const close = () => {
    setVisible(false);
    setView('models');
  };
  useDismissOnBack(visible, close);
  const { pan, sheetStyle, backdropStyle, handleSheetLayout } = useSwipeDismiss({
    visible,
    enabled: true,
    onDismiss: close,
    expandedHeight: Math.max(0, windowHeight - insets.top - 8),
  });
  const updateBackups = (next: string[]) => onUpdateBackupModels?.(next.slice(0, 3));
  const moveBackup = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= backupModelIds.length) return;
    const next = [...backupModelIds];
    [next[index], next[target]] = [next[target], next[index]];
    updateBackups(next);
  };
  const removeBackup = (index: number) => updateBackups(backupModelIds.filter((_, itemIndex) => itemIndex !== index));
  const addBackup = (model: ModelOption) => {
    if (backupModelIds.includes(model.id) || backupModelIds.length >= 3) {
      setView('backups');
      return;
    }
    updateBackups([...backupModelIds, model.id]);
    setView('backups');
  };
  const select = (model: ModelOption) => {
    if (view === 'pickBackup') {
      addBackup(model);
      return;
    }
    close();
    onSelect(model);
  };
  const selected = models.find((model) => model.id === selectedModelId);
  const variantIds = [undefined, ...(selected?.variants.map((variant) => variant.id) ?? [])];
  const showVariantPicker = serverContract === 'v2' && variantIds.length > 1 && onVariantChange;
  const showLegacyReasoning = serverContract === 'v1' && reasoning !== undefined && onReasoningChange;
  const recentModels = useMemo(() => (recentModelIds ?? [])
    .map((id) => models.find((model) => model.id === id))
    .filter((model): model is ModelOption => model !== undefined && model.id !== selectedModelId)
    .slice(0, 3), [models, recentModelIds, selectedModelId]);
  const sections = useMemo(() => [
    ...(!normalizedQuery && selected ? [{ key: 'selected', title: t('chat:modelPicker.selected'), providerID: undefined, data: [selected] }] : []),
    ...(!normalizedQuery && recentModels.length > 0 ? [{ key: 'recent', title: t('chat:modelPicker.recent'), providerID: undefined, data: recentModels }] : []),
    ...providerGroups.map((group) => ({ key: `provider:${group.providerID}`, title: group.label, providerID: group.providerID, data: group.models })),
  ], [normalizedQuery, selected, recentModels, providerGroups, t]);
  const renderModelRow = (model: ModelOption, showProvider = false) => {
    const isSelected = model.id === selectedModelId;
    return (
      <Pressable
        key={model.id}
        accessibilityRole="button"
        onPress={() => select(model)}
        style={({ pressed }) => [
          styles.option,
          { backgroundColor: isSelected ? palette.background : palette.surface, borderColor: isSelected ? palette.tint : palette.border },
          pressed && styles.pressed,
        ]}>
        <View style={styles.optionText}>
          <Text style={[styles.optionLabel, { color: palette.text }]}>{model.label}</Text>
          <Text style={[styles.optionDescription, { color: palette.muted }]}>
            {showProvider ? `${model.providerLabel} · ${model.modelID}` : model.modelID}
            {model.supportsReasoning ? t('chat:modelPicker.reasoningSupported') : t('chat:modelPicker.standardModel')}
          </Text>
        </View>
        {isSelected ? <MaterialCommunityIcons name="check" size={20} color={palette.tint} /> : null}
      </Pressable>
    );
  };

  return (
    <>
      {compact ? (
        <Pressable
          testID="chat-model-picker-trigger"
          accessibilityRole="button"
          accessibilityLabel={`${getSelectedModelLabel(models, selectedModelId, t('chat:modelPicker.selectModel'))}${reasoningLabel ? ` · ${reasoningLabel}` : ''}`}
          accessibilityState={{ disabled: disabled || models.length === 0 }}
          disabled={disabled || models.length === 0}
          onPress={() => { Keyboard.dismiss(); setVisible(true); }}
          style={({ pressed }) => [styles.summary, { opacity: disabled ? 0.45 : pressed ? 0.7 : 1 }]}>
          <Text maxFontSizeMultiplier={1.5} numberOfLines={1} style={[styles.summaryModel, { color: palette.text }]}>{selected?.label || t('chat:modelPicker.selectModel')}</Text>
          {reasoningLabel ? <Text maxFontSizeMultiplier={1.5} numberOfLines={1} style={[styles.summaryReasoning, { color: palette.text }]}>{reasoningLabel}</Text> : null}
        </Pressable>
      ) : (
        <ControlButton
          active={visible}
          disabled={disabled || models.length === 0}
          grow
          icon={(props) => renderProviderIcon(selected?.providerID, props.size, props.color)}
          onPress={() => setVisible(true)}
          slim={slim}
          testID="chat-model-picker-trigger">
          {getSelectedModelLabel(models, selectedModelId, t('chat:modelPicker.selectModel'))}
        </ControlButton>
      )}
      <Modal animationType="slide" transparent visible={visible} onRequestClose={close}>
        <GestureHandlerRootView style={[styles.overlay, { paddingBottom: keyboardHeight }]}>
          <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close}>
            <Animated.View style={[styles.backdrop, { backgroundColor: palette.scrim }, backdropStyle]} />
          </Pressable>
          <Animated.View testID="chat-model-picker" onLayout={handleSheetLayout} style={[styles.sheet, { backgroundColor: palette.sheet, borderColor: palette.border }, sheetStyle]}>
              <GestureDetector gesture={pan}>
                <View style={[styles.header, { borderBottomColor: palette.border }]}>
                  <View style={styles.headerLeft}>
                    {view !== 'models' ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={t('common:actions.back')} hitSlop={8}
                        onPress={() => setView(view === 'pickBackup' ? 'backups' : 'models')}
                        style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
                        <MaterialCommunityIcons name="arrow-left" size={22} color={palette.text} />
                      </Pressable>
                    ) : null}
                    <Text numberOfLines={1} style={[styles.title, { color: palette.text }]}>
                      {view === 'backups' ? t('chat:backupModels.title') : view === 'pickBackup' ? t('chat:backupModels.addTitle') : t('chat:modelPicker.chooseModel')}
                    </Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('chat:modelPicker.closePicker')} onPress={close} style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}>
                    <Text style={[styles.closeLabel, { color: palette.tint }]}>{t('common:actions.close')}</Text>
                  </Pressable>
                </View>
              </GestureDetector>
              {view === 'backups' ? (
                <ScrollView contentContainerStyle={styles.backupList} keyboardShouldPersistTaps="handled">
                  <Text style={[styles.backupDescription, { color: palette.muted }]}>{t('chat:backupModels.description')}</Text>
                  <View style={[styles.backupAskRow, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                    <Text style={[styles.backupAskLabel, { color: palette.text }]}>{t('chat:backupModels.ask')}</Text>
                    <Switch accessibilityLabel={t('chat:backupModels.ask')} value={askBeforeModelSwitch} onValueChange={(value) => onAskBeforeModelSwitchChange?.(value)} />
                  </View>
                  <Text style={[styles.backupOrder, { color: palette.muted }]}>{t('chat:backupModels.order')}</Text>
                  {backupModelIds.length === 0 ? (
                    <Text style={[styles.backupEmpty, { color: palette.muted }]}>{t('chat:backupModels.empty')}</Text>
                  ) : null}
                  {backupModelIds.map((modelId, index) => {
                    const model = models.find((candidate) => candidate.id === modelId);
                    const label = model?.label || modelId.split('/').slice(1).join('/') || modelId;
                    return (
                      <View key={`${modelId}-${index}`} style={[styles.backupRow, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                        <Text style={[styles.backupIndex, { color: palette.muted }]}>{index + 1}</Text>
                        <View style={[styles.backupIcon, { borderColor: palette.border }]}>
                          {model ? renderProviderIcon(model.providerID, 18, palette.tint) : <MaterialCommunityIcons name="help-circle-outline" size={18} color={palette.muted} />}
                        </View>
                        <View style={styles.backupText}>
                          <Text numberOfLines={1} style={[styles.backupLabel, { color: palette.text }]}>{label}</Text>
                          <Text numberOfLines={1} style={[styles.backupMeta, { color: palette.muted }]}>
                            {model ? `${model.providerLabel} · ${model.modelID}` : t('chat:backupModels.unavailable')}
                          </Text>
                        </View>
                        <Pressable accessibilityRole="button" accessibilityLabel={t('chat:backupModels.moveUp', { name: label })} disabled={index === 0}
                          onPress={() => moveBackup(index, -1)} style={({ pressed }) => [styles.backupAction, pressed && styles.pressed, index === 0 && styles.backupActionDisabled]}>
                          <MaterialCommunityIcons name="chevron-up" size={20} color={palette.text} />
                        </Pressable>
                        <Pressable accessibilityRole="button" accessibilityLabel={t('chat:backupModels.moveDown', { name: label })} disabled={index === backupModelIds.length - 1}
                          onPress={() => moveBackup(index, 1)} style={({ pressed }) => [styles.backupAction, pressed && styles.pressed, index === backupModelIds.length - 1 && styles.backupActionDisabled]}>
                          <MaterialCommunityIcons name="chevron-down" size={20} color={palette.text} />
                        </Pressable>
                        <Pressable accessibilityRole="button" accessibilityLabel={t('chat:backupModels.remove', { name: label })}
                          onPress={() => removeBackup(index)} style={({ pressed }) => [styles.backupAction, pressed && styles.pressed]}>
                          <MaterialCommunityIcons name="delete-outline" size={20} color={palette.danger} />
                        </Pressable>
                      </View>
                    );
                  })}
                  {backupModelIds.length < 3 ? (
                    <Pressable testID="chat-backup-add" accessibilityRole="button" onPress={() => { setQuery(''); setView('pickBackup'); }}
                      style={({ pressed }) => [styles.backupAdd, { borderColor: palette.border }, pressed && styles.pressed]}>
                      <MaterialCommunityIcons name="plus" size={20} color={palette.tint} />
                      <Text style={[styles.backupAddLabel, { color: palette.text }]}>{t('chat:backupModels.add')}</Text>
                    </Pressable>
                  ) : null}
                  <Text style={[styles.backupHint, { color: palette.muted }]}>{t('chat:backupModels.hint')}</Text>
                </ScrollView>
              ) : (
                <>
                  {view === 'models' && showVariantPicker ? (
                    <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
                      <NumericSlider
                        label={t('chat:composer.reasoning')}
                        minimum={0}
                        maximum={variantIds.length - 1}
                        step={1}
                        value={Math.max(0, variantIds.findIndex((variant) => variant === selectedVariant))}
                        valueLabel={reasoningLabel ?? getModelVariantLabel(selectedVariant, t)}
                        onValueChange={(index) => onVariantChange?.(variantIds[index])}
                        palette={palette}
                      />
                    </View>
                  ) : view === 'models' && showLegacyReasoning ? (
                    <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
                      <NumericSlider
                        label={t('chat:composer.reasoning')}
                        minimum={0}
                        maximum={REASONING_OPTIONS.length - 1}
                        step={1}
                        value={Math.max(0, REASONING_OPTIONS.findIndex((option) => option.id === reasoning))}
                        valueLabel={reasoningLabel || t(REASONING_OPTIONS.find((option) => option.id === reasoning)?.labelKey || 'chat:reasoning.default')}
                        onValueChange={(index) => onReasoningChange(REASONING_OPTIONS[index].id)}
                        palette={palette}
                      />
                    </View>
                  ) : null}
                  {view === 'models' && onUpdateBackupModels ? (
                    <Pressable testID="chat-backup-models-entry" accessibilityRole="button"
                      onPress={() => { setQuery(''); setView('backups'); }}
                      style={({ pressed }) => [styles.backupEntry, { backgroundColor: palette.surface, borderColor: palette.border }, pressed && styles.pressed]}>
                      <View style={[styles.backupEntryIcon, { backgroundColor: `${palette.tint}14` }]}>
                        <MaterialCommunityIcons name="layers-triple-outline" size={20} color={palette.tint} />
                      </View>
                      <View style={styles.backupEntryText}>
                        <Text style={[styles.backupEntryTitle, { color: palette.text }]}>{t('chat:backupModels.entry')}</Text>
                        <Text numberOfLines={1} style={[styles.backupEntryValue, { color: palette.muted }]}>
                          {backupModelIds.length ? t('chat:backupModels.entryValue', { count: backupModelIds.length }) : t('chat:backupModels.empty')}
                        </Text>
                      </View>
                      <MaterialCommunityIcons name="chevron-right" size={20} color={palette.muted} />
                    </Pressable>
                  ) : null}
                  <View style={[styles.searchShell, { backgroundColor: palette.background, borderColor: palette.border }]}>
                    <MaterialCommunityIcons name="magnify" size={20} color={palette.muted} />
                    <TextInput
                      autoCapitalize="none"
                      autoCorrect={false}
                      clearButtonMode="while-editing"
                      cursorColor={palette.tint}
                      placeholder={t('chat:modelPicker.searchPlaceholder')}
                      placeholderTextColor={palette.muted}
                      selectionColor={palette.tint}
                      style={[styles.searchInput, { color: palette.text }]}
                      testID="chat-model-picker-search"
                      value={query}
                      onChangeText={setQuery}
                    />
                  </View>
                  <SectionList
                    contentContainerStyle={styles.list}
                    keyboardShouldPersistTaps="always"
                    style={styles.results}
                    sections={sections}
                    keyExtractor={(model) => model.id}
                    initialNumToRender={12}
                    maxToRenderPerBatch={12}
                    windowSize={5}
                    stickySectionHeadersEnabled={false}
                    renderItem={({ item, section }) => renderModelRow(item, !section.providerID)}
                    renderSectionHeader={({ section }) => section.providerID ? (
                        <View style={styles.groupHeader}>
                          <View style={[styles.groupIcon, { backgroundColor: `${palette.tint}14` }]}>
                            {renderProviderIcon(section.providerID, 18, palette.tint)}
                          </View>
                          <Text style={[styles.groupTitle, { color: palette.text }]}>{section.title}</Text>
                        </View>
                    ) : <Text style={[styles.sectionTitle, { color: palette.muted }]}>{section.title}</Text>}
                    ListEmptyComponent={(
                      <View style={styles.empty}>
                        <Text style={[styles.emptyTitle, { color: palette.text }]}>{t('chat:modelPicker.noMatchingModels')}</Text>
                        <Text style={[styles.emptyBody, { color: palette.muted }]}>{t('chat:modelPicker.emptyHint')}</Text>
                      </View>
                    )}
                  />
                </>
              )}
          </Animated.View>
        </GestureHandlerRootView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  summary: { justifyContent: 'center', alignItems: 'flex-end', minHeight: 44, gap: 0, paddingHorizontal: 4 },
  summaryModel: { maxWidth: '100%', fontFamily: Fonts.sans, fontSize: 13, fontWeight: '600' },
  summaryReasoning: { fontFamily: Fonts.sans, fontSize: 11, fontWeight: '600' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.28)', zIndex: 0 },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, elevation: 1, height: '82%', overflow: 'hidden', zIndex: 1 },
  header: { alignItems: 'center', borderBottomWidth: 1, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  headerLeft: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: 8, minWidth: 0 },
  backButton: { alignItems: 'center', height: 36, justifyContent: 'center', marginLeft: -4, width: 36 },
  title: { fontFamily: Fonts.display, fontSize: 18, fontWeight: '700', flexShrink: 1 },
  closeButton: { borderRadius: 999, minHeight: 36, justifyContent: 'center', paddingHorizontal: 10 },
  closeLabel: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '600' },
  backupEntry: { alignItems: 'center', borderRadius: 16, borderWidth: 1, flexDirection: 'row', gap: 12, marginHorizontal: 12, marginTop: 12, paddingHorizontal: 12, paddingVertical: 10 },
  backupEntryIcon: { alignItems: 'center', borderRadius: 999, height: 36, justifyContent: 'center', width: 36 },
  backupEntryText: { flex: 1, gap: 2, minWidth: 0 },
  backupEntryTitle: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '600' },
  backupEntryValue: { fontFamily: Fonts.sans, fontSize: 12 },
  backupList: { gap: 10, padding: 12, paddingBottom: 32 },
  backupDescription: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 19 },
  backupAskRow: { alignItems: 'center', borderRadius: 16, borderWidth: 1, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 8 },
  backupAskLabel: { flex: 1, fontFamily: Fonts.sans, fontSize: 15, fontWeight: '600' },
  backupOrder: { fontFamily: Fonts.sans, fontSize: 12, fontWeight: '700', letterSpacing: 0.8, paddingTop: 4, textTransform: 'uppercase' },
  backupEmpty: { fontFamily: Fonts.sans, fontSize: 13, paddingVertical: 4 },
  backupRow: { alignItems: 'center', borderRadius: 16, borderWidth: 1, flexDirection: 'row', gap: 6, paddingHorizontal: 8, paddingVertical: 8 },
  backupIndex: { fontFamily: Fonts.sans, fontSize: 12, fontWeight: '700', width: 14 },
  backupIcon: { alignItems: 'center', borderRadius: 10, borderWidth: 1, height: 30, justifyContent: 'center', width: 30 },
  backupText: { flex: 1, gap: 2, minWidth: 0 },
  backupLabel: { fontFamily: Fonts.sans, fontSize: 14, fontWeight: '600' },
  backupMeta: { fontFamily: Fonts.sans, fontSize: 12 },
  backupAction: { alignItems: 'center', height: 32, justifyContent: 'center', width: 28 },
  backupActionDisabled: { opacity: 0.3 },
  backupAdd: { alignItems: 'center', borderRadius: 16, borderStyle: 'dashed', borderWidth: 1, flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingVertical: 12 },
  backupAddLabel: { fontFamily: Fonts.sans, fontSize: 15, fontWeight: '600' },
  backupHint: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 17, paddingTop: 2 },
  searchShell: { alignItems: 'center', borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 8, margin: 12, paddingHorizontal: 12 },
  searchInput: { flex: 1, fontFamily: Fonts.sans, fontSize: 16, minHeight: 46, paddingVertical: 0 },
  results: { flex: 1 },
  list: { padding: 12, paddingBottom: 28 },
  sectionTitle: { fontFamily: Fonts.sans, fontSize: 12, fontWeight: '700', letterSpacing: 0.8, paddingHorizontal: 2, paddingVertical: 8, textTransform: 'uppercase' },
  groupHeader: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 2, paddingVertical: 8 },
  groupIcon: { alignItems: 'center', borderRadius: 999, height: 30, justifyContent: 'center', width: 30 },
  groupTitle: { fontFamily: Fonts.sans, fontSize: 16, fontWeight: '700' },
  option: { alignItems: 'center', borderRadius: 16, borderWidth: 1, flexDirection: 'row', gap: 12, marginBottom: 8, minHeight: 62, paddingHorizontal: 14, paddingVertical: 12 },
  optionText: { flex: 1, gap: 3, minWidth: 0 },
  optionLabel: { fontFamily: Fonts.sans, fontSize: 16, fontWeight: '600' },
  optionDescription: { fontFamily: Fonts.sans, fontSize: 13 },
  empty: { alignItems: 'center', gap: 4, paddingVertical: 32 },
  emptyTitle: { fontFamily: Fonts.sans, fontSize: 16, fontWeight: '700' },
  emptyBody: { fontFamily: Fonts.sans, fontSize: 14 },
  pressed: { opacity: 0.82 },
});
