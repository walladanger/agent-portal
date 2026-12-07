import { describe, expect, it } from 'vitest';
import { loadTs } from '../helpers/runtime.mjs';

describe('local AI token storage', () => {
  it('deletes only the selected route and reports storage failures', async () => {
    const stored = new Map<string, string>();
    let failDelete = false;
    const secrets = await loadTs('lib/local-ai/secrets.ts', {
      'expo-secure-store': {
        getItemAsync: async (key: string) => stored.get(key) ?? null,
        setItemAsync: async (key: string, value: string) => { stored.set(key, value); },
        deleteItemAsync: async (key: string) => { if (failDelete) throw new Error('storage unavailable'); stored.delete(key); },
      },
      'expo-crypto': { CryptoDigestAlgorithm: { SHA256: 'sha256' }, digestStringAsync: async (_algorithm: string, scope: string) => scope },
      'react-native': { Platform: { OS: 'android' } },
      '@/lib/test-secrets': { getTestSecret: () => '', setTestSecret: () => undefined },
    });
    await secrets.saveLocalAiGatewayToken('token-one', 'route-one');
    await secrets.saveLocalAiGatewayToken('token-two', 'route-two');
    await secrets.revokeLocalAiGatewayToken('route-one');
    expect(await secrets.getLocalAiGatewayToken('route-one')).toBe('');
    expect(await secrets.getLocalAiGatewayToken('route-two')).toBe('token-two');
    failDelete = true;
    await expect(secrets.revokeLocalAiGatewayToken('route-two')).rejects.toThrow('storage unavailable');
    expect(await secrets.getLocalAiGatewayToken('route-two')).toBe('token-two');
  });
});
