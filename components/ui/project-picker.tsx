import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text as NativeText, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { WorktreePicker } from '@/components/project/worktree-picker';
import { WorkspaceSelect } from '@/components/ui/workspace-select';
import { useWorkspaces } from '@/providers/workspace-context';
import { useWorkspaceProjects } from '@/providers/use-workspace-projects';
import { ProjectOptions } from '@/components/onboarding/project-options';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import type { WorkspaceTarget } from '@/providers/workspace-types';
import { OverlaySheet } from './overlay-sheet';
import { TextInput } from './text-input';
import { useEffect } from 'react';
import { loadPinnedProjects, savePinnedProjects, loadRepoRoots, saveRepoRoots } from '@/lib/project-persistence';

export function ProjectPickerButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const palette = Colors[useColorScheme() ?? 'light'];
  return <Pressable accessibilityRole="button" accessibilityLabel={t('project:picker.changeProject')} onPress={onPress} style={styles.button}>
    <MaterialCommunityIcons name="folder-swap-outline" size={20} color={palette.tint} />
    <NativeText style={{ color: palette.tint }}>{t('common:tabs.projects')}</NativeText>
  </Pressable>;
}

export function ProjectPicker({ visible, onClose, activePath, onSelected, testID, pickMode = false, onPick }: {
  visible: boolean;
  onClose: () => void;
  activePath?: string;
  onSelected?: () => void;
  testID?: string;
  /** Select-only mode: picking a project calls onPick instead of switching the
   *  global active project (used by the chat quick menu's "move to project"). */
  pickMode?: boolean;
  onPick?: (path: string) => void;
}) {
  const { t } = useTranslation();
  const palette = Colors[useColorScheme() ?? 'light'];
  const registry = useWorkspaces();
  const { groups, add, remove } = useWorkspaceProjects();
  const multipleServers = registry.connections.length > 1;
  const [server, setServer] = useState('');
  const [query, setQuery] = useState('');
  const [addServer, setAddServer] = useState(registry.focus?.connectionId ?? '');
  const [adding, setAdding] = useState(false);
  const [directory, setDirectory] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [pinnedPaths, setPinnedPaths] = useState<string[]>([]);
  const [repoRoots, setRepoRoots] = useState<string[]>([]);
  const [newRoot, setNewRoot] = useState('');
  useEffect(() => {
    void loadPinnedProjects().then(setPinnedPaths);
    void loadRepoRoots().then(setRepoRoots);
  }, []);
  const togglePin = (path: string) => {
    setPinnedPaths((prev) => {
      const next = prev.includes(path) ? prev.filter((p) => p !== path) : [path, ...prev].slice(0, 20);
      void savePinnedProjects(next);
      return next;
    });
  };
  const addRoot = () => {
    const trimmed = newRoot.trim();
    if (!trimmed || repoRoots.includes(trimmed)) return;
    const next = [...repoRoots, trimmed].slice(0, 10);
    setRepoRoots(next);
    void saveRepoRoots(next);
    setNewRoot('');
  };
  const close = () => { setAdding(false); setDirectory(''); setError(undefined); onClose(); };
  const activate = async (target: WorkspaceTarget) => {
    if (pickMode && onPick) { onPick(target.projectPath); close(); return; }
    await registry.activate(target);
    onSelected?.();
    close();
  };
  return <OverlaySheet visible={visible} title={t('project:picker.title')} testID={testID} onClose={close}>
    {adding ? <View style={styles.addForm}>
      <Text style={{ color: palette.muted }}>{t('project:picker.enterPath')}</Text>
      {multipleServers ? <WorkspaceSelect title={t('common:servers.server')} value={addServer} options={groups.map((group) => ({ value: group.id, label: group.name }))} onChange={setAddServer} /> : null}
      <TextInput testID="project-add-path" mode="outlined" label={t('project:picker.serverDirectory')} value={directory} onChangeText={setDirectory} autoCapitalize="none" autoCorrect={false} />
      {error ? <Text style={{ color: palette.danger }}>{error}</Text> : null}
      <View style={styles.formActions}>
        <Button disabled={saving} onPress={() => { setAdding(false); setError(undefined); }}>{t('common:actions.cancel')}</Button>
        <Button testID="project-add-submit" mode="contained" loading={saving} disabled={saving || !directory.trim()} onPress={() => {
          setSaving(true); setError(undefined);
          void add(multipleServers ? addServer : groups[0].id, directory).then(activate).catch((reason) => setError(reason instanceof Error ? reason.message : t('project:errors.addProject'))).finally(() => setSaving(false));
        }}>{t('project:picker.add')}</Button>
      </View>
    </View> : <>
    <TextInput testID="project-search" mode="outlined" label={t('common:servers.searchProjects')} placeholder={t('common:servers.searchProjects')} value={query} onChangeText={setQuery} />
    {multipleServers ? <WorkspaceSelect title={t('common:servers.allServers')} value={server} options={[{ value: '', label: t('common:servers.allServers') }, ...groups.map((group) => ({ value: group.id, label: group.name }))]} onChange={setServer} /> : null}
    {groups.filter((group) => !multipleServers || !server || server === group.id).map((group) => <View key={group.id} style={{ gap: 10 }}>
      {multipleServers || group.status !== 'connected' ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {multipleServers ? <Text variant="titleMedium" style={{ flex: 1 }}>{group.name}</Text> : null}
        <Text style={{ color: group.status === 'connected' ? palette.tint : palette.warning }}>{t(`common:servers.status.${group.status}`)}</Text>
        {group.status !== 'connected' ? <Button onPress={() => void registry.retry(group.id).catch((reason) => setError(String(reason)))}>{t('common:actions.reconnect')}</Button> : null}
      </View> : null}
      {group.status !== 'connected' ? <Text style={{ color: palette.muted }}>{t('common:servers.lastSynced')}</Text> : null}
      <ProjectOptions disabled={group.status !== 'connected'} pinnedPaths={pinnedPaths} onTogglePin={togglePin} projects={group.projects.filter((project) => `${project.label} ${project.path}`.toLowerCase().includes(query.trim().toLowerCase()))}
        activePath={registry.focus?.connectionId === group.id ? activePath : undefined}
        onSelect={(path) => { if (group.status !== 'connected') return; void activate({ connectionId: group.id, projectPath: path }).catch((reason) => setError(String(reason))); }}
        onRemove={(path) => { void remove({ connectionId: group.id, projectPath: path }).catch((reason) => setError(String(reason))); }} />
    </View>)}
    {error ? <Text style={{ color: palette.danger }}>{error}</Text> : null}
    {visible ? <WorktreePicker key={activePath} visible onSelect={(path) => { if (registry.focus) void activate({ connectionId: registry.focus.connectionId, projectPath: path }).catch((reason) => setError(String(reason))); }} /> : null}
    <View style={{ gap: 8 }}>
      <Text variant="titleSmall">Repository roots</Text>
      {repoRoots.map((root) => <Text key={root} style={{ color: palette.muted }}>{root}</Text>)}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={newRoot} onChangeText={setNewRoot} placeholder="C:\\src" style={{ flex: 1 }} />
        <Button onPress={addRoot}>Add root</Button>
      </View>
    </View>
    <Button testID="project-add-button" icon="plus" onPress={() => { setAddServer(server || registry.focus?.connectionId || groups[0]?.id || ''); setAdding(true); }}>{t('project:picker.add')}</Button>
    </>}
  </OverlaySheet>;
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44, paddingHorizontal: 6 },
  addForm: { gap: 12 },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 },
});
