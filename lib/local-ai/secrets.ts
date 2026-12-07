import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

import { getTestSecret, setTestSecret } from '@/lib/test-secrets';

// Scoped Agent Link Companion gateway device token. Stored only in SecureStore
// (never AsyncStorage) and keyed per normalized gateway scope when needed.
const GATEWAY_TOKEN_KEY = 'opencode-mobile.local-ai.gateway-token';

async function scopedTokenKey(scope?: string) {
  if (!scope) return GATEWAY_TOKEN_KEY;
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, scope);
  return `${GATEWAY_TOKEN_KEY}.${digest}`;
}

export async function getLocalAiGatewayToken(scope?: string): Promise<string> {
  const key = await scopedTokenKey(scope);
  if (Platform.OS === 'web') {
    return getTestSecret(key) || '';
  }
  const value = await SecureStore.getItemAsync(key);
  if (value) return value;
  return '';
}

export async function saveLocalAiGatewayToken(token: string, scope?: string): Promise<void> {
  const key = await scopedTokenKey(scope);
  const trimmed = token.trim();
  if (Platform.OS === 'web') {
    setTestSecret(key, trimmed);
    return;
  }
  if (trimmed) {
    await SecureStore.setItemAsync(key, trimmed);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function revokeLocalAiGatewayToken(scope?: string): Promise<void> {
  const keys = [await scopedTokenKey(scope)];
  for (const key of keys) {
    if (Platform.OS === 'web') {
      setTestSecret(key, '');
    } else {
      await SecureStore.deleteItemAsync(key).catch(() => undefined);
    }
  }
}
