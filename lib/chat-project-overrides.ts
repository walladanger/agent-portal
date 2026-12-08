/**
 * Chat library re-grouping: maps a session to the project folder the app shows
 * it under ("move to project folder"). App-side only — the server keeps the
 * session in its own directory; the library filter and grouping follow this map.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { CHAT_PROJECT_OVERRIDES_STORAGE_KEY } from './storage-keys';

export type ChatProjectOverride = { sessionId: string; projectPath: string };

export function parseChatProjectOverrides(raw: string | null): ChatProjectOverride[] {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.flatMap((entry: unknown) => {
      if (!entry || typeof entry !== 'object') return [];
      const record = entry as Record<string, unknown>;
      const sessionId = typeof record.sessionId === 'string' ? record.sessionId.trim() : '';
      const projectPath = typeof record.projectPath === 'string' ? record.projectPath.trim() : '';
      return sessionId && projectPath ? [{ sessionId, projectPath }] : [];
    });
  } catch {
    return [];
  }
}

export function serializeChatProjectOverrides(overrides: ChatProjectOverride[]): string {
  return JSON.stringify(overrides);
}

export async function loadChatProjectOverrides(): Promise<ChatProjectOverride[]> {
  try {
    return parseChatProjectOverrides(await AsyncStorage.getItem(CHAT_PROJECT_OVERRIDES_STORAGE_KEY));
  } catch {
    return [];
  }
}

export async function saveChatProjectOverrides(overrides: ChatProjectOverride[]): Promise<void> {
  await AsyncStorage.setItem(CHAT_PROJECT_OVERRIDES_STORAGE_KEY, serializeChatProjectOverrides(overrides));
}
