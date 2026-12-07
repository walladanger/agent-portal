import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { TextInput } from '@/components/ui/text-input';
import type {
  GatewayAgentSessionSummary,
  GatewayReceipt,
  OpenBotBridgeStatus,
  SubmitAgentTaskRequest,
} from '@/lib/local-ai/types';

import { LocalAiCollapsibleCard, type LocalAiPalette, type PendingConfirmAction } from './local-ai-card';

const AGENT_TARGETS = [
  { id: 'opencode', label: 'OpenCode Coding Agent' },
  { id: 'openbot', label: 'OpenBot Remote Bridge' },
] as const;

export function AgentTasksCard({
  opencodeSessions,
  openbotStatus,
  receipts,
  mutationsEnabled,
  busy,
  palette,
  onSubmitTask,
  onCancelOpencodeTask,
  onRequestConfirm,
}: {
  opencodeSessions: GatewayAgentSessionSummary[];
  openbotStatus: OpenBotBridgeStatus;
  receipts: GatewayReceipt[];
  mutationsEnabled: boolean;
  busy: boolean;
  palette: LocalAiPalette;
  onSubmitTask: (agent: 'opencode' | 'openbot', payload: SubmitAgentTaskRequest) => void;
  onCancelOpencodeTask: (taskId: string) => void;
  onRequestConfirm: (confirm: PendingConfirmAction) => void;
}) {
  const [targetAgent, setTargetAgent] = useState<'opencode' | 'openbot'>('opencode');
  const [taskPrompt, setTaskPrompt] = useState('');
  const [workspace, setWorkspace] = useState('');
  const [agentId, setAgentId] = useState('');

  function handleTaskSubmit() {
    const prompt = taskPrompt.trim();
    if (!prompt || (targetAgent === 'opencode' && !workspace.trim())) return;
    onRequestConfirm({
      title: `Submit task to ${targetAgent}?`,
      description: 'The agent will receive and run the entered task subject to gateway permissions and approvals.',
      confirmLabel: 'Submit Task',
      onConfirm: () => {
        onSubmitTask(targetAgent, { prompt, workingDirectory: workspace.trim() || undefined, agentId: agentId.trim() || undefined, confirmed: true });
        setTaskPrompt('');
      },
    });
  }

  return (
    <LocalAiCollapsibleCard
      title="Agent Tasks & Receipts"
      subtitle={`${opencodeSessions.length} OpenCode · ${openbotStatus.activeTasks.length} OpenBot · ${receipts.length} receipts`}
      badge={openbotStatus.connected ? 'BRIDGE READY' : 'STANDBY'}
      badgeTone={openbotStatus.connected ? 'success' : 'neutral'}
      palette={palette}
      testID="local-ai-agents-card">
      {/* Target Agent Selector */}
      <View style={styles.chipRow}>
        {AGENT_TARGETS.map((agent) => (
          <Pressable
            key={agent.id}
            accessibilityRole="button"
            onPress={() => setTargetAgent(agent.id)}
            style={[
              styles.chip,
              {
                borderColor: targetAgent === agent.id ? palette.tint : palette.border,
                backgroundColor: targetAgent === agent.id ? `${palette.tint}22` : 'transparent',
              },
            ]}>
            <Text style={{ color: targetAgent === agent.id ? palette.tint : palette.muted, fontSize: 12, fontWeight: '600' }}>
              {agent.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={{ color: palette.muted, fontSize: 12 }}>
        This gateway does not apply task model selection or persist agent routing; the host chooses the model.
      </Text>

      {/* Scoped Task Submission */}
      <View style={[styles.subBox, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]}>
        <Text style={{ color: palette.text, fontSize: 12, fontWeight: '600' }}>
          Submit Scoped Task ({targetAgent === 'openbot' ? 'OpenBot Bridge' : 'OpenCode'})
        </Text>
        <TextInput
          dense
          mode="outlined"
          value={targetAgent === 'opencode' ? workspace : agentId}
          onChangeText={targetAgent === 'opencode' ? setWorkspace : setAgentId}
          label={targetAgent === 'opencode' ? 'Allowed host workspace (required)' : 'OpenBot agent ID (optional if configured)'}
        />
        <TextInput
          dense
          mode="outlined"
          multiline
          value={taskPrompt}
          onChangeText={setTaskPrompt}
          placeholder="Describe a harmless coding check or diagnostic task…"
        />
        <Button
          mode="contained"
          disabled={!mutationsEnabled || busy || !taskPrompt.trim() || (targetAgent === 'opencode' && !workspace.trim())}
          onPress={handleTaskSubmit}
          testID="local-ai-submit-task">
          Run on Host
        </Button>
      </View>

      {/* Active Sessions & Approved Cancellation */}
      {[...opencodeSessions, ...openbotStatus.activeTasks].map((session) => (
        <View
          key={`${session.agent}:${session.id}`}
          style={[styles.sessionRow, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>
              [{session.agent.toUpperCase()}] {session.title}
            </Text>
            <Text style={{ color: palette.muted, fontSize: 11 }}>
              {session.status} {session.modelId ? `· ${session.modelId}` : ''}
            </Text>
          </View>
          {session.agent === 'opencode' && (session.status === 'running' || session.status === 'awaiting_approval') ? (
            <Button
              compact
              mode="text"
              textColor={palette.danger}
              disabled={!mutationsEnabled || busy}
              onPress={() =>
                onRequestConfirm({
                  title: `Cancel task ${session.title}?`,
                  description: 'Sends an approved cancellation request to the OpenCode gateway session.',
                  confirmLabel: 'Cancel Task',
                  destructive: true,
                  onConfirm: () => onCancelOpencodeTask(session.id),
                })
              }>
              Cancel
            </Button>
          ) : null}
        </View>
      ))}

      {/* Server Receipts */}
      {receipts.length > 0 ? (
        <View style={[styles.subBox, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]} testID="local-ai-receipts">
          <Text style={{ color: palette.text, fontSize: 12, fontWeight: '600' }}>Server Receipts</Text>
          {receipts.slice(0, 5).map((r) => (
            <Text key={`${r.receiptId}:${r.idempotencyKey}`} style={{ color: palette.muted, fontSize: 11 }}>
              ✓ [{r.status.toUpperCase()}] {r.message} (rcpt: {r.receiptId})
            </Text>
          ))}
        </View>
      ) : null}
    </LocalAiCollapsibleCard>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 },
  subBox: { borderRadius: 12, borderWidth: 1, padding: 10, gap: 8 },
  selectButton: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  sessionRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, padding: 10, gap: 8 },
});
