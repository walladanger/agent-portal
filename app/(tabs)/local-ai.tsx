import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { Appbar, Snackbar, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AgentTasksCard } from '@/components/local-ai/agent-tasks-card';
import { HostTelemetryCard } from '@/components/local-ai/host-telemetry-card';
import {
  ConnectionStatusBanner,
  LocalAiConfirmModal,
  type PendingConfirmAction,
} from '@/components/local-ai/local-ai-card';
import { ProviderModelsCard } from '@/components/local-ai/provider-models-card';
import { RemoteGatewaySettingsCard } from '@/components/local-ai/remote-gateway-settings-card';
import { HomeButton } from '@/components/ui/home-button';
import { Colors, Fonts } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { createActionGate } from '@/lib/local-ai/action-gate';
import { redactEndpointUrl, redactSecretsInText } from '@/lib/local-ai/redact';
import { useLocalAiManager } from '@/providers/local-ai-provider';
import { useConnection } from '@/providers/opencode-contexts';

export default function LocalAiScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const palette = Colors[useColorScheme() ?? 'dark'];
  const { settings } = useConnection();
  const manager = useLocalAiManager();
  const { setActiveMonitor } = manager;
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction>();
  const confirmedActionInFlight = useRef(createActionGate());
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmationError, setConfirmationError] = useState<string>();

  useFocusEffect(useCallback(() => {
    setActiveMonitor(true);
    return () => setActiveMonitor(false);
  }, [setActiveMonitor]));

  const mutationsEnabled = manager.snapshotCurrent && manager.bundle.status.scopes.includes('local_ai:manage');
  const agentActionsEnabled = manager.snapshotCurrent && manager.bundle.status.scopes.includes('agents:run');

  const routeLabel =
    manager.resolvedRoute.route === 'none'
      ? 'No gateway route'
      : `${manager.resolvedRoute.route.replace('_', ' ')} (${manager.endpointSecurity.redactedUrl || 'unconfigured'})`;

  function runConfirmed(action: () => Promise<unknown>) {
    if (!confirmedActionInFlight.current.acquire()) return;
    setConfirmBusy(true);
    setConfirmationError(undefined);
    void action()
      .catch((error: unknown) => setConfirmationError(redactSecretsInText(error instanceof Error ? error.message : 'Action failed.')))
      .finally(() => {
        confirmedActionInFlight.current.release();
        setConfirmBusy(false);
        setPendingConfirm(undefined);
      });
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.screen, { backgroundColor: palette.background }]}>
      <Appbar.Header
        statusBarHeight={0}
        elevated
        style={{ backgroundColor: palette.surface, paddingTop: insets.top, height: 64 + insets.top }}>
        <View style={{ paddingLeft: 12, paddingRight: 8 }}>
          <HomeButton />
        </View>
        <View style={styles.headerMain}>
          <Text variant="titleMedium" style={[styles.headerTitle, { color: palette.text }]}>
            {t('common:tabs.localAi')}
          </Text>
        </View>
        <Appbar.Action
          icon="refresh"
          accessibilityLabel={t('common:actions.refresh')}
          disabled={manager.isRefreshing}
          onPress={() => void manager.refreshNow()}
        />
      </Appbar.Header>

      <ScrollView
        testID="local-ai-screen"
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled">
        <ConnectionStatusBanner
          phase={manager.lifecycle.phase}
          routeLabel={routeLabel}
          lastSuccessAt={manager.lifecycle.lastSuccessAt}
          errorMessage={manager.lifecycle.lastErrorMessage}
          keepInferenceAlive={manager.bundle.status.keepInferenceAliveOnDisconnect}
          palette={palette}
          isRefreshing={manager.isRefreshing}
          onRefresh={() => void manager.refreshNow()}
        />

        <HostTelemetryCard
          dashboard={manager.dashboard}
          telemetry={manager.bundle.telemetry}
          openbotStatus={manager.bundle.openbotStatus}
          palette={palette}
        />

        {manager.bundle.providers.map((provider) => (
          <ProviderModelsCard
            key={provider.id}
            provider={provider}
            telemetry={manager.bundle.telemetry}
            unslothCatalog={manager.bundle.unslothCatalog}
            mutationsEnabled={mutationsEnabled}
            busy={manager.isMutating}
            palette={palette}
            assignments={manager.bundle.status.assignments.filter((assignment) => assignment.provider === provider.id)}
            onAssignModel={manager.bundle.status.assignmentsSupported
              ? (agentId, provider, modelId) => runConfirmed(() => manager.assignAgentModel(agentId, {
                provider, modelId, confirmed: true, gpuPlacement: { mode: 'auto', gpuIndices: [] },
              }))
              : undefined}
            onLoadModel={(prov, modelId, _contextLength, _gpuPlacement, confirmed) => {
              runConfirmed(() => manager.loadModel(prov, { modelId, confirmed }));
            }}
            onUnloadModel={(prov, modelId) =>
              runConfirmed(() => manager.unloadModel(prov, modelId, true))
            }
            onPullModel={(prov, modelId, sourceRepo, targetRuntime) =>
              runConfirmed(() =>
                manager.pullModel(prov, { modelId, sourceRepo, targetRuntime, resume: true, confirmed: true }),
              )
            }
            onCancelOperation={(opId, providerId, action) =>
              runConfirmed(() => manager.cancelOperation(opId, providerId, action))
            }
            onRequestConfirm={setPendingConfirm}
          />
        ))}

        {(manager.bundle.opencodeSessionsUnavailable || manager.bundle.openbotStatusUnavailable) ? (
          <Text style={{ color: palette.warning }}>Agent session or bridge data is unavailable; check the agents:read scope and gateway connection.</Text>
        ) : null}
        <AgentTasksCard
          opencodeSessions={manager.bundle.opencodeSessions}
          openbotStatus={manager.bundle.openbotStatus}
          receipts={manager.receipts}
          mutationsEnabled={agentActionsEnabled}
          busy={manager.isMutating}
          palette={palette}
          onSubmitTask={(agent, payload) => {
            runConfirmed(() => manager.submitAgentTask(agent, payload));
          }}
          onCancelOpencodeTask={(taskId) =>
            runConfirmed(() => manager.cancelOpencodeTask(taskId))
          }
          onRequestConfirm={setPendingConfirm}
        />

        <RemoteGatewaySettingsCard
          preferences={manager.preferences}
          endpointSecurity={manager.endpointSecurity}
          resolvedRoute={manager.resolvedRoute}
          hasCustomGatewayToken={manager.hasCustomGatewayToken}
          opencodeServerRedacted={redactEndpointUrl(settings.serverUrl)}
          palette={palette}
          onUpdatePreferences={(patch) => {
            void manager.updatePreferences(patch);
          }}
          onSaveToken={(token) => {
            void manager.saveGatewayToken(token);
          }}
          onRevokeToken={() => runConfirmed(() => manager.revokeDeviceToken())}
          onOpenPairingSettings={() => router.navigate('/settings')}
          onBuildDiagnostics={manager.buildRedactedDiagnostics}
          onRequestConfirm={setPendingConfirm}
        />
      </ScrollView>

      <LocalAiConfirmModal
        pending={pendingConfirm}
        busy={manager.isMutating || confirmBusy}
        palette={palette}
        onCancel={() => setPendingConfirm(undefined)}
      />

      <Snackbar visible={Boolean(manager.actionError || confirmationError)} onDismiss={() => { manager.clearActionError(); setConfirmationError(undefined); }} duration={4500}>
        {manager.actionError || confirmationError}
      </Snackbar>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerMain: { alignSelf: 'stretch', flex: 1, justifyContent: 'center', minWidth: 0 },
  headerTitle: { fontFamily: Fonts.display, fontWeight: '700' },
  content: { padding: 14, gap: 14, paddingBottom: 32, width: '100%', maxWidth: 860, alignSelf: 'center' },
});
