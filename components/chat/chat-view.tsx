import { useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { Alert, KeyboardAvoidingView, Linking, Platform, View } from 'react-native';
import { Button, Card, FAB, Snackbar, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useConnection, useProjects, useUpdates } from '@/providers/opencode-contexts';
import { useOptionalBackground } from '@/providers/background-context';
import { BlurRamp, blurRampHeight, canRenderEdgeBlur } from '@/components/ui/blur-ramp';
import { ChatComposer } from '@/components/chat/chat-composer';
import { PendingPrompts } from '@/components/chat/pending-prompts';
import { RevertNotice } from '@/components/chat/revert-notice';
import { SessionPills } from '@/components/chat/session-pills';
import { ChatHeader } from '@/components/chat/chat-header';
import { ChatLibrary } from '@/components/chat/chat-library';
import { ProjectFilesSheet } from '@/components/chat/project-files-sheet';
import { StartPanel } from '@/components/chat/start-panel';
import { ProjectPicker } from '@/components/ui/project-picker';
import { addProjectAttachment, projectFileAttachment } from '@/lib/project-file-attachment';
import { startPanelMode } from '@/lib/start-panel';
import { styles } from '@/components/chat/chat-view-styles';
import { ChangesOverlay } from '@/components/chat/content/changes-overlay';
import { PendingInteractions } from '@/components/chat/content/pending-interactions';
import { TranscriptList } from '@/components/chat/content/transcript-list';
import { useChatViewController } from '@/components/chat/use-chat-view-controller';
import { usePendingPromptActions } from '@/components/chat/use-pending-prompt-actions';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useWorkspaces } from '@/providers/workspace-context';
import { normalizeTranscriptFontSize } from '@/providers/opencode-preferences';

export function ChatView() {
  const { t } = useTranslation();
  const { block } = useUpdates();
  const colorScheme = useColorScheme() ?? 'light';
  const palette = Colors[colorScheme];
  const insets = useSafeAreaInsets();
  const { presentation } = useWorkspaces();
  const { header, content, composer, overlay, actions } = useChatViewController();
  const promptActions = usePendingPromptActions({
    currentSessionId: content.currentSessionId,
    setAttachments: actions.setAttachments,
    setCopiedMessageId: actions.setCopiedMessageId,
    setDraft: actions.setDraft,
    setSendFeedback: actions.setSendFeedback,
    t,
  });
  const [usageVisible, setUsageVisible] = useState(false);
  const router = useRouter();
  const { connect } = useConnection();
  const { activeProject } = useProjects();
  const [filesVisible, setFilesVisible] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [attachedNotice, setAttachedNotice] = useState<string>();
  const panelMode = startPanelMode(header.connection.status, Boolean(activeProject));
  const pillsVisible = content.diffCount > 0 || content.linkedPullRequests.length > 0 || content.sessionArtifacts.length > 0;
  const blurTargetRef = useRef<View>(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [composerHeight, setComposerHeight] = useState(0);
  const background = useOptionalBackground();
  const edgeBlurAmount = background ? (background.appearance.edgeBlurMuted ? 0 : background.appearance.edgeBlur) : 60;
  const edgeBlurEnabled = edgeBlurAmount > 0 && canRenderEdgeBlur();
  const topRampHeight = blurRampHeight('top', edgeBlurAmount);
  const bottomRampHeight = blurRampHeight('bottom', edgeBlurAmount);
  const washStrength = Math.min(1, edgeBlurAmount / 60);
  const topWashColors = [
    `rgba(0, 0, 0, ${(0.45 * washStrength).toFixed(3)})`,
    `rgba(0, 0, 0, ${(0.32 * washStrength).toFixed(3)})`,
    `rgba(0, 0, 0, ${(0.16 * washStrength).toFixed(3)})`,
    `rgba(0, 0, 0, ${(0.04 * washStrength).toFixed(3)})`,
    'rgba(0, 0, 0, 0)',
  ] as const;
  const bottomWashColors = [
    'rgba(0, 0, 0, 0)',
    `rgba(0, 0, 0, ${(0.12 * washStrength).toFixed(3)})`,
    `rgba(0, 0, 0, ${(0.42 * washStrength).toFixed(3)})`,
    `rgba(0, 0, 0, ${Math.min(0.95, 0.78 * washStrength).toFixed(3)})`,
    `rgba(0, 0, 0, ${Math.min(0.97, 0.95 * washStrength).toFixed(3)})`,
  ] as const;

  const progressAction = !content.awaitingUserInput && content.currentTodos.length > 0 ? (
    <FAB
      testID="chat-progress-button"
      size="small"
      icon={content.progressIcon}
      accessibilityLabel={t('chat:content.openProgressLabel', { completed: content.completedTodoCount, total: content.currentTodos.length })}
      onPress={() => actions.setProgressVisible(true)}
      style={[styles.progressFab, pillsVisible && styles.progressFabInline, { backgroundColor: palette.chromeAlt, borderColor: palette.chromeAltBorder, borderWidth: palette.chromeAltBorderWidth }]}
      color={palette.chromeIcon}
    />
  ) : null;

  return (
    <>
      <KeyboardAvoidingView
        style={[styles.screen, { backgroundColor: palette.background }]}
        behavior="padding">
        <View style={styles.headerLayer} onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}>
          <ChatHeader
            connectionStatus={header.connection.status}
            conversation={header.conversation}
            contextLimit={header.contextModel?.contextLimit}
            contextTokens={header.contextTokens}
            insetsTop={insets.top}
            isCreatingSession={composer.isCreatingSession}
            onConfirmStopConversation={actions.handleConfirmStopConversation}
            onCreateSession={() => void actions.handleNewSession()}
            onOpenSessionMenu={() => actions.setSessionMenuVisible(true)}
            onOpenSettings={() => router.navigate('/settings')}
            usageVisible={usageVisible}
            onCloseUsage={() => setUsageVisible(false)}
            palette={palette}
            selectedSession={header.selectedSession}
            latestAssistantTurnUsage={header.latestAssistantTurnUsage}
            slim={header.slim}
            usage={header.currentUsage}
          />
        </View>

        <View style={styles.chatBody}>
          <View style={styles.chatArea}>
            <BlurTargetView ref={blurTargetRef} style={styles.blurTarget}>
              <TranscriptList
              positions={presentation}
              positionKey={`scroll:${JSON.stringify([content.workspaceId, content.currentSessionId])}`}
              awaitingUserInput={content.awaitingUserInput}
              connection={header.connection}
              copiedMessageId={content.copiedMessageId}
              currentActivityLabel={content.currentActivityLabel}
              currentSessionId={content.currentSessionId}
              transcriptRows={content.transcriptRows}
              flatTranscript={composer.chatPreferences.flatTranscript === true}
              hasMessages={content.hasTranscriptMessages}
              hasOlderMessages={content.transcriptPaging.hasOlder}
              isLoadingOlderMessages={content.transcriptPaging.isLoadingOlder}
              isRefreshingMessages={content.isRefreshingMessages}
              onCopyMessage={(entry) => void actions.handleCopyMessage(entry)}
              onEditMessage={promptActions.editMessage}
              onForkMessage={(messageId) => {
                if (!content.currentSessionId) return;
                void actions.forkSession(content.currentSessionId, messageId).catch((error) => actions.setSendFeedback(error instanceof Error ? error.message : t('chat:view.couldNotFork')));
              }}
              onLoadOlderMessages={() => {
                if (!content.currentSessionId || content.transcriptPaging.isLoadingOlder || !content.transcriptPaging.hasOlder) return;
                void content.transcriptPaging.loadOlder(content.currentSessionId);
              }}
              onReviewChanges={actions.handleReviewChanges}
              onRevertMessage={(messageId) => {
                const sessionId = content.currentSessionId;
                if (!sessionId) return;
                if (Platform.OS === 'web') {
                  if (globalThis.confirm(t('chat:view.revertConfirm'))) {
                    void actions.handleRevertMessage(sessionId, messageId).catch((error) => actions.setSendFeedback(error instanceof Error ? error.message : t('chat:view.couldNotRevert')));
                  }
                  return;
                }
                const release = block();
                Alert.alert(t('chat:view.revertTitle'), t('chat:view.revertMessage'), [
                  { text: t('common:actions.cancel'), style: 'cancel', onPress: release },
                  { text: t('chat:view.revert'), style: 'destructive', onPress: () => void actions.handleRevertMessage(sessionId, messageId).catch((error) => actions.setSendFeedback(error instanceof Error ? error.message : t('chat:view.couldNotRevert'))).finally(release) },
                ], { cancelable: true, onDismiss: release });
              }}
              onSelectStarterPrompt={(prompt) => actions.setDraft(prompt)}
              startPanel={(
                <StartPanel
                  mode={panelMode}
                  palette={palette}
                  projectLabel={activeProject?.label}
                  connecting={header.connection.status === 'connecting'}
                  connectionMessage={header.connection.status === 'error' ? header.connection.message : undefined}
                  onBrowseFiles={() => { if (panelMode === 'ready') setFilesVisible(true); }}
                  onReconnect={() => { void connect().catch((error) => actions.setSendFeedback(error instanceof Error ? error.message : String(error))); }}
                  onOpenSettings={() => router.navigate('/settings')}
                  onChooseProject={() => { if (panelMode === 'choose-project') setPickerVisible(true); else router.navigate('/projects'); }}
                  onSelectStarterPrompt={(prompt) => actions.setDraft(prompt)}
                />
              )}
              onToggleSpeak={(entry) => void actions.handleSpeakEntry(entry)}
              onTurnOffQueueing={promptActions.turnOffQueueing}
              palette={palette}
              pendingInteractions={content.pendingInteractions}
              retryAttempt={content.retryAttempt}
              running={content.running}
              speakingMessageId={content.speakingMessageId}
              slim={header.slim}
              transcriptFontSize={normalizeTranscriptFontSize(composer.chatPreferences.transcriptFontSize)}
              />
            </BlurTargetView>
            {/* Progressive blur where the transcript meets the header and composer. */}
            <BlurRamp edge="top" blurTarget={blurTargetRef} testID="chat-blur-ramp-top" />
            <ChangesOverlay
              changesVisible={content.changesVisible && !content.awaitingUserInput}
              connection={header.connection}
              currentDiffScope={content.currentDiffScope}
              currentDiffs={content.currentDiffs}
              currentSessionId={content.currentSessionId}
              diffCount={content.diffCount}
              diffDetails={content.diffDetails}
              diffTurns={content.diffTurns}
              expandedDiffId={content.expandedDiffId}
              onCloseChanges={() => actions.setChangesVisible(false)}
              onExpandDiff={actions.setExpandedDiffId}
              onSelectDiffMessage={actions.selectDiffMessage}
              onSelectDiffScope={actions.setDiffScope}
              palette={palette}
              selectedDiffMessageId={content.selectedDiffMessageId}
            />
            <PendingInteractions
              changesVisible={content.changesVisible && !content.awaitingUserInput}
              currentPendingPermissions={content.currentPendingPermissions}
              currentPendingQuestions={content.currentPendingQuestions}
              currentTodos={content.currentTodos}
              onCloseProgress={() => actions.setProgressVisible(false)}
              pillsVisible={pillsVisible}
              onRejectQuestion={(requestId) => actions.rejectQuestion(requestId).catch((error) => { actions.setSendFeedback(error instanceof Error ? error.message : t('chat:view.couldNotRejectQuestion')); throw error; })}
              onReplyToPermission={(requestId, reply) => actions.replyToPermission(requestId, reply).catch((error) => { actions.setSendFeedback(error instanceof Error ? error.message : t('chat:view.couldNotReplyPermission')); })}
              onReplyToQuestion={(requestId, answers) => actions.replyToQuestion(requestId, answers).catch((error) => { actions.setSendFeedback(error instanceof Error ? error.message : t('chat:view.couldNotAnswerQuestion')); throw error; })}
              palette={palette}
              progressAction={progressAction}
              progressVisible={content.progressVisible}
            />
          </View>

          {overlay.sendErrorMessage ? (
            <Card mode="contained" style={[styles.sendErrorCard, { backgroundColor: `${palette.danger}14` }]}>
              <Card.Content style={styles.sendErrorContent}>
                <Text variant="titleSmall" style={{ color: palette.danger }}>{t('chat:view.actionFailed')}</Text>
                <Text selectable variant="bodySmall" style={{ color: palette.text }}>{overlay.sendErrorMessage}</Text>
                <View style={styles.sendErrorActions}>
                  {overlay.hasFailedInput ? <Button compact onPress={actions.recoverFailedInput}>{t('chat:view.restoreFailedInput')}</Button> : null}
                  <Button compact onPress={() => {
                    void Clipboard.setStringAsync(actions.buildSendErrorDetails()).then(() => actions.setCopiedMessageId('__send-error__'));
                  }}>{t('chat:view.copyDetails')}</Button>
                  <Button compact onPress={() => {
                    actions.setSendFeedback(undefined);
                    actions.dismissFailedInput();
                    actions.clearPromptError();
                  }}>{t('common:actions.dismiss')}</Button>
                </View>
              </Card.Content>
            </Card>
          ) : null}

          {overlay.approvals.mcpAuth ? (
            <Card mode="contained" style={[styles.sendErrorCard, { backgroundColor: `${palette.warning}14` }]}>
              <Card.Content style={styles.sendErrorContent}>
                <Text variant="titleSmall" style={{ color: palette.warning }}>{t('chat:approvals.mcpAuthTitle')}</Text>
                <Text selectable variant="bodySmall" style={{ color: palette.text }}>{t('chat:approvals.mcpAuthNeeded', { name: overlay.approvals.mcpAuth.mcpName })}</Text>
                <View style={styles.sendErrorActions}>
                  <Button compact icon="open-in-new" onPress={() => {
                    const url = overlay.approvals.mcpAuth?.url;
                    if (url) {
                      void Linking.openURL(url).catch(() => undefined);
                    }
                  }}>{t('chat:approvals.openAuthLink')}</Button>
                  <Button compact onPress={overlay.approvals.dismissMcpAuth}>{t('common:actions.dismiss')}</Button>
                </View>
              </Card.Content>
            </Card>
          ) : null}

          <SessionPills
            artifacts={content.sessionArtifacts}
            blocked={content.awaitingUserInput}
            currentSessionId={content.currentSessionId}
            diffAdditions={content.diffAdditions}
            diffCount={content.diffCount}
            diffDeletions={content.diffDeletions}
            hasDiffTotals={content.currentDiffs.length > 0}
            linkedPullRequests={content.linkedPullRequests}
            onOpenDiff={() => actions.setChangesVisible(true)}
            palette={palette}
            progressAction={progressAction}
          />

          {content.activeSession?.revert ? (
            <RevertNotice
              busy={content.isCancelingRevert}
              onCancel={() => {
                const sessionId = content.currentSessionId;
                if (!sessionId) return;
                void actions.handleCancelRevert(sessionId).catch((error) => actions.setSendFeedback(error instanceof Error ? error.message : t('chat:view.couldNotRestore')));
              }}
            />
          ) : null}
          {/* Bottom ramp lives above the composer but under the pending prompts,
              so it spans the changes-chip gap and fades content toward the composer. */}
          <BlurRamp edge="bottom" blurTarget={blurTargetRef} testID="chat-blur-ramp-bottom" />
          <PendingPrompts
            key={content.currentSessionId}
            cancelingId={content.cancelingPromptId}
            onCancel={(prompt) => {
              void actions.handleCancelPendingPrompt(prompt).catch((error) => actions.setSendFeedback(error instanceof Error ? error.message : t('chat:view.couldNotCancelPending')));
            }}
            onCopy={(prompt) => { void promptActions.copyPendingPrompt(prompt).catch(() => undefined); }}
            onEdit={(prompt) => {
              void promptActions.editPendingPrompt(prompt).catch((error) => actions.setSendFeedback(error instanceof Error ? error.message : t('chat:view.couldNotCancelPending')));
            }}
            onReorder={promptActions.reorderPrompts}
            onTurnOffQueueing={promptActions.turnOffQueueing}
            prompts={content.pendingPrompts}
          />
        </View>

        {edgeBlurEnabled ? (
          <>
            {/* The blur strips live over the transcript target; these washes span
                the header/composer too so the transition has no hard edge and the
                bottom dissolves to near black under the composer. */}
            <LinearGradient
              pointerEvents="none"
              testID="chat-edge-wash-top"
              colors={[...topWashColors]}
              locations={[0, 0.28, 0.56, 0.82, 1]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={[styles.edgeWashTop, { height: Math.max(120, headerHeight + topRampHeight) }]}
            />
            <LinearGradient
              pointerEvents="none"
              testID="chat-edge-wash-bottom"
              colors={[...bottomWashColors]}
              locations={[0, 0.24, 0.52, 0.8, 1]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={[styles.edgeWashBottom, { height: Math.max(180, composerHeight + bottomRampHeight) }]}
            />
          </>
        ) : null}

        <View style={styles.composerLayer} onLayout={(event) => setComposerHeight(event.nativeEvent.layout.height)}>
        <ChatComposer
          key={`${content.currentSessionId}:${content.currentPendingPermissions.map((item) => item.id).join()}:${content.currentPendingQuestions.map((item) => item.id).join()}`}
          attachments={composer.attachments}
          autoApproveAvailable={composer.serverCapabilities.configWrite}
          availableAgents={composer.availableAgents}
          chatPreferences={composer.chatPreferences}
          connectionStatus={header.connection.status}
          conversation={header.conversation}
          currentSessionId={content.currentSessionId}
          commands={composer.commands}
          skills={composer.skills}
          plugins={composer.plugins}
          draft={composer.draft}
          isCreatingSession={composer.isCreatingSession}
          isSpeechInputAvailable={composer.isSpeechInputAvailable}
          isSpeechInputListening={composer.isSpeechInputListening}
          isStoppingSession={composer.isStoppingSession}
          isUpdatingAutoApprove={composer.isUpdatingAutoApprove}
          onToggleConversationMode={() => void actions.toggleConversationMode()}
          onAttach={() => void actions.handleAttach()}
          onOpenUsage={() => setUsageVisible(true)}
          onDraftChange={(value) => {
            actions.setSendFeedback(undefined);
            actions.setDraft(value);
          }}
          onCommandSelect={(command) => actions.setDraft(`/${command} `)}
          onSkillSelect={(skill) => { void actions.handleActivateSkill(skill); }}
          onRemoveAttachment={(index) => {
            actions.setSendFeedback(undefined);
            actions.setAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index));
          }}
          onSend={() => {
            if (!composer.showSendAction) {
              void actions.handleAbort();
              return;
            }

            void actions.handleSendPrompt();
          }}
          onSendPrompt={(text) => { void actions.handleSendPrompt(text); }}
          onToggleAutoApprove={async () => {
            actions.setSendFeedback(undefined);
            actions.setIsUpdatingAutoApprove(true);
            try {
              await actions.setAutoApprove(!composer.chatPreferences.autoApprove);
              return true;
            } catch (error) {
              actions.setSendFeedback(error instanceof Error ? error.message : t('chat:view.couldNotUpdateAutoApprove'));
              return false;
            } finally {
              actions.setIsUpdatingAutoApprove(false);
            }
          }}
          onToggleRecording={() => void actions.handleToggleRecording()}
          palette={palette}
          selectedAgentLabel={composer.selectedAgentLabel}
          showSendAction={composer.showSendAction}
          serverContract={composer.serverContract}
          selectedVariant={composer.selectedVariant}
          slim={header.slim}
          updateChatPreferences={actions.updateChatPreferences}
          visibleModels={composer.visibleModels}
        />
        </View>
      </KeyboardAvoidingView>

      <ChatLibrary visible={overlay.sessionMenuVisible} onClose={() => actions.setSessionMenuVisible(false)} />
      <ProjectFilesSheet
        visible={filesVisible}
        onClose={() => setFilesVisible(false)}
        onAttach={(path, content) => {
          try {
            const attachment = projectFileAttachment(path, content);
            actions.setSendFeedback(undefined);
            actions.setAttachments((current) => addProjectAttachment(current, attachment));
            setAttachedNotice(attachment.filename);
          } catch (error) {
            actions.setSendFeedback(error instanceof Error ? error.message : t('chat:view.couldNotAttach'));
          }
        }}
      />
      <ProjectPicker visible={pickerVisible} testID="start-project-picker" activePath={activeProject?.path} onClose={() => setPickerVisible(false)} />
      <Snackbar visible={Boolean(attachedNotice)} onDismiss={() => setAttachedNotice(undefined)} duration={2200}>
        {t('chat:starter.attached', { name: attachedNotice ?? '' })}
      </Snackbar>

      <Snackbar visible={Boolean(content.copiedMessageId)} onDismiss={() => actions.setCopiedMessageId(undefined)} duration={1800}>
        {content.copiedMessageId === '__send-error__' ? t('chat:view.errorDetailsCopied') : t('chat:view.messageCopied')}
      </Snackbar>
      <Snackbar
        visible={Boolean(header.conversation.feedback || overlay.voiceFeedback)}
        onDismiss={() => {
          actions.setSendFeedback(undefined);
          actions.setVoiceFeedback(undefined);
          actions.clearConversationFeedback();
        }}
        duration={overlay.voiceRecoveryAction === 'none' ? 3200 : 6000}
        action={overlay.voiceRecoveryAction === 'none' ? undefined : {
          label: overlay.voiceRecoveryAction === 'open-settings' ? t('common:actions.openSettings') : t('common:actions.retry'),
          onPress: actions.handleVoiceRecovery,
        }}>
        {header.conversation.feedback || overlay.voiceFeedback}
      </Snackbar>
    </>
  );
}
