import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, View } from 'react-native';
import { Appbar, Snackbar, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FilePreview } from '@/components/project/file-preview';
import { FilesPanel } from '@/components/project/files-panel';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import type { FileContent } from '@/lib/opencode/types';
import { useConnection, useProjectFiles, useProjects } from '@/providers/opencode-contexts';

/**
 * Full-screen browser for the connected computer's project files, opened from the
 * empty chat panel. It reuses the Projects tab's file browser and viewer (the
 * OpenCode file list/read/search APIs) and can attach a file to the chat.
 */
export function ProjectFilesSheet({ visible, onClose, onAttach }: {
  visible: boolean;
  onClose: () => void;
  onAttach: (path: string, content: FileContent) => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const palette = Colors[useColorScheme() ?? 'light'];
  const { serverCapabilities } = useConnection();
  const { activeProject } = useProjects();
  const { browser, openProjectFile, projectFileStatuses, selectedProjectFile, saveProjectFile, vcsInfo } = useProjectFiles();
  const [previewVisible, setPreviewVisible] = useState(false);
  const [error, setError] = useState<string>();
  if (!activeProject) return null;
  return <>
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View testID="project-files-sheet" style={{ flex: 1, backgroundColor: palette.modalBackground }}>
        <Appbar.Header statusBarHeight={0} style={{ backgroundColor: palette.surface, paddingTop: insets.top, height: 64 + insets.top }}>
          <Appbar.BackAction testID="project-files-close" accessibilityLabel={t('project:files.close')} onPress={onClose} />
          <Appbar.Content title={t('chat:starter.filesTitle')} subtitle={activeProject.path} />
        </Appbar.Header>
        <FilesPanel browser={browser} projectLabel={activeProject.label} statuses={serverCapabilities.fileStatus ? projectFileStatuses : []}
          contentStyle={{ padding: 16, gap: 12, paddingBottom: Math.max(insets.bottom, 28) }}
          header={vcsInfo?.branch ? <Text style={{ color: palette.muted }}>{t('project:files.branch', { branch: vcsInfo.branch })}</Text> : undefined}
          onOpen={(path) => { void openProjectFile(path).then((opened) => { if (opened) setPreviewVisible(true); }).catch((reason) => setError(reason instanceof Error ? reason.message : t('project:errors.openFile'))); }} />
        <Snackbar visible={Boolean(error)} onDismiss={() => setError(undefined)}>{error}</Snackbar>
      </View>
    </Modal>
    {visible && previewVisible && selectedProjectFile ? <FilePreview key={selectedProjectFile.path} file={selectedProjectFile}
      projectPath={activeProject.path} branch={vcsInfo?.branch} canSave={serverCapabilities.fileSave} slim={false}
      onClose={() => setPreviewVisible(false)} onSave={saveProjectFile}
      onAttach={() => { onAttach(selectedProjectFile.path, selectedProjectFile.content); setPreviewVisible(false); onClose(); }} /> : null}
  </>;
}
