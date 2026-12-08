/**
 * Persistence helpers for pinned projects and repository roots.
 * Uses the existing AsyncStorage pattern; pure wrappers around the storage helpers.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  PINNED_PROJECTS_STORAGE_KEY,
  REPO_ROOTS_STORAGE_KEY,
} from './storage-keys';
import {
  parsePinnedProjects,
  serializePinnedProjects,
  parseRepoRoots,
  serializeRepoRoots,
} from '@/providers/projects-storage';

export async function loadPinnedProjects(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(PINNED_PROJECTS_STORAGE_KEY);
    return parsePinnedProjects(raw);
  } catch {
    return [];
  }
}

export async function savePinnedProjects(paths: string[]): Promise<void> {
  await AsyncStorage.setItem(PINNED_PROJECTS_STORAGE_KEY, serializePinnedProjects(paths));
}

export async function loadRepoRoots(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(REPO_ROOTS_STORAGE_KEY);
    return parseRepoRoots(raw);
  } catch {
    return [];
  }
}

export async function saveRepoRoots(roots: string[]): Promise<void> {
  await AsyncStorage.setItem(REPO_ROOTS_STORAGE_KEY, serializeRepoRoots(roots));
}
