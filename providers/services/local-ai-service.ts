import AsyncStorage from '@react-native-async-storage/async-storage';

import { LocalAiGatewayClient } from '@/lib/local-ai/client';
import {
  DEFAULT_LOCAL_AI_PREFERENCES,
  LocalAiGatewayError,
  type LocalAiConnectionPreferences,
} from '@/lib/local-ai/types';
import { LOCAL_AI_SETTINGS_STORAGE_KEY } from '@/lib/storage-keys';

import type { LocalAiBundleSnapshot } from './local-ai-fixtures';

function optionalReadFailure(error: unknown): void {
  if (error instanceof LocalAiGatewayError && (error.code === 'unauthorized' || error.code === 'revoked')) throw error;
}

/** Fetches the complete read-only Local AI state bundle from the authenticated v1 gateway. */
export async function fetchLocalAiSnapshotBundle(
  client: LocalAiGatewayClient,
  signal?: AbortSignal,
): Promise<LocalAiBundleSnapshot> {
  let opencodeSessionsUnavailable = false;
  let openbotStatusUnavailable = false;
  const [status, telemetry, providers, unslothCatalog, opencodeSessions, openbotStatus] = await Promise.all([
    client.getStatus(signal),
    client.getTelemetry(signal),
    client.getProviders(signal),
    client.getUnslothModels(signal).catch((error) => { optionalReadFailure(error); return []; }),
    client.getOpencodeSessions(signal).catch((error) => { optionalReadFailure(error); opencodeSessionsUnavailable = true; return []; }),
    client.getOpenbotStatus(signal).catch((error) => {
      optionalReadFailure(error);
      openbotStatusUnavailable = true;
      return { connected: false, mode: 'offline' as const, activeTasks: [], detail: 'Status unavailable or missing agents:read scope.' };
    }),
  ]);

  return {
    isFixturePreview: false,
    opencodeSessionsUnavailable,
    openbotStatusUnavailable,
    status,
    telemetry,
    providers,
    unslothCatalog,
    opencodeSessions,
    openbotStatus,
  };
}

function sanitizeRouteUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    url.username = '';
    url.password = '';
    url.search = '';
    url.hash = '';
    return url.toString().replace(/\/$/, '');
  } catch {
    return '';
  }
}

export function sanitizeLocalAiPreferences(raw: unknown): LocalAiConnectionPreferences {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_LOCAL_AI_PREFERENCES };
  const record = raw as Record<string, unknown>;
  const routeRaw = typeof record.preferredRoute === 'string' ? record.preferredRoute : 'tailscale';
  const preferredRoute: LocalAiConnectionPreferences['preferredRoute'] =
    routeRaw === 'cloudflare' || routeRaw === 'opencode_remote' || routeRaw === 'lan'
      ? routeRaw
      : 'tailscale';

  return {
    preferredRoute,
    tailscaleUrl: sanitizeRouteUrl(record.tailscaleUrl),
    cloudflareUrl: sanitizeRouteUrl(record.cloudflareUrl),
    lanUrl: sanitizeRouteUrl(record.lanUrl),
    allowLanFallback: Boolean(record.allowLanFallback),
    usePairedCredentials: typeof record.usePairedCredentials === 'boolean' ? record.usePairedCredentials : false,
  };
}

export async function loadLocalAiPreferences(): Promise<LocalAiConnectionPreferences> {
  try {
    const raw = await AsyncStorage.getItem(LOCAL_AI_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOCAL_AI_PREFERENCES };
    return sanitizeLocalAiPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_LOCAL_AI_PREFERENCES };
  }
}

export async function saveLocalAiPreferences(preferences: LocalAiConnectionPreferences): Promise<void> {
  const clean = sanitizeLocalAiPreferences(preferences);
  await AsyncStorage.setItem(LOCAL_AI_SETTINGS_STORAGE_KEY, JSON.stringify(clean));
}
