export type StartPanelMode = 'ready' | 'choose-project' | 'offline';

/**
 * What the empty chat panel offers. `ready` has a connected server and a
 * project, so files can be browsed. The other two explain what is missing
 * instead of leaving a dead panel.
 */
export function startPanelMode(connectionStatus: 'idle' | 'connecting' | 'connected' | 'error', hasProject: boolean): StartPanelMode {
  if (connectionStatus !== 'connected') return 'offline';
  return hasProject ? 'ready' : 'choose-project';
}
