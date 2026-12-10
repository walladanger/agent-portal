import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Switch, Text } from 'react-native-paper';

import { TextInput } from '@/components/ui/text-input';
import type { EndpointSecuritySummary } from '@/lib/local-ai/redact';
import type { GatewayRoutePreference, LocalAiConnectionPreferences } from '@/lib/local-ai/types';

import { LocalAiCollapsibleCard, type LocalAiPalette, type PendingConfirmAction } from './local-ai-card';

const ROUTE_OPTIONS: { id: GatewayRoutePreference; label: string; hint: string }[] = [
  { id: 'tailscale', label: 'Tailscale (Preferred)', hint: 'Private MagicDNS / Tailnet HTTPS route' },
  { id: 'cloudflare', label: 'Cloudflare Access', hint: 'Authenticated tunnel with CF-Access service token' },
  { id: 'opencode_remote', label: 'OpenCode Route', hint: 'Use this URL only if it routes to the Local AI gateway' },
  { id: 'lan', label: 'Local LAN', hint: 'Home Wi-Fi fallback only (no router port forwarding)' },
];

export function RemoteGatewaySettingsCard({
  preferences,
  endpointSecurity,
  resolvedRoute,
  hasCustomGatewayToken,
  opencodeServerRedacted,
  palette,
  onUpdatePreferences,
  onSaveToken,
  onRevokeToken,
  onOpenPairingSettings,
  onBuildDiagnostics,
  onRequestConfirm,
}: {
  preferences: LocalAiConnectionPreferences;
  endpointSecurity: EndpointSecuritySummary;
  resolvedRoute: { url: string; route: string };
  hasCustomGatewayToken: boolean;
  opencodeServerRedacted: string;
  palette: LocalAiPalette;
  onUpdatePreferences: (patch: Partial<LocalAiConnectionPreferences>) => void;
  onSaveToken: (token: string) => void;
  onRevokeToken: () => void;
  onOpenPairingSettings: () => void;
  onBuildDiagnostics: () => string;
  onRequestConfirm: (confirm: PendingConfirmAction) => void;
}) {
  const [tailscaleDraft, setTailscaleDraft] = useState(preferences.tailscaleUrl);
  const [cloudflareDraft, setCloudflareDraft] = useState(preferences.cloudflareUrl);
  const [lanDraft, setLanDraft] = useState(preferences.lanUrl);
  const [tokenDraft, setTokenDraft] = useState('');
  const [diagnosticsPreview, setDiagnosticsPreview] = useState<string>();
  const [copied, setCopied] = useState(false);

  const tlsBadge =
    endpointSecurity.tlsLabel === 'https-configured'
      ? 'TLS HTTPS'
      : endpointSecurity.tlsLabel === 'tailscale-private'
        ? 'HTTPS REQUIRED'
        : endpointSecurity.tlsLabel === 'cleartext-lan'
          ? 'HTTPS REQUIRED'
          : endpointSecurity.tlsLabel === 'loopback'
            ? 'LOOPBACK'
            : 'UNCONFIGURED';

  const tlsTone =
    endpointSecurity.tlsLabel === 'https-configured' || endpointSecurity.tlsLabel === 'loopback'
      ? 'success'
      : (endpointSecurity.tlsLabel === 'cleartext-lan' || endpointSecurity.tlsLabel === 'tailscale-private')
        ? 'warning'
        : 'neutral';

  function handleSaveRoutes() {
    onUpdatePreferences({
      tailscaleUrl: tailscaleDraft.trim(),
      cloudflareUrl: cloudflareDraft.trim(),
      lanUrl: lanDraft.trim(),
    });
  }

  function handleSaveScopedToken() {
    if (!tokenDraft.trim()) return;
    onSaveToken(tokenDraft.trim());
    setTokenDraft('');
  }

  async function handleCopyDiagnostics() {
    const redacted = onBuildDiagnostics();
    setDiagnosticsPreview(redacted);
    await Clipboard.setStringAsync(redacted).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <LocalAiCollapsibleCard
      title="Remote Gateway & Security"
      subtitle={`Active route: ${resolvedRoute.route} · ${endpointSecurity.redactedUrl || 'Not configured'}`}
      badge={tlsBadge}
      badgeTone={tlsTone}
      defaultOpen={false}
      palette={palette}
      testID="local-ai-remote-settings-card">
      <Text style={{ color: palette.muted, fontSize: 12 }}>
        Uses Android SecureStore for scoped bearer tokens and Cloudflare Access headers. Never exposes unauthenticated public runtime ports.
      </Text>

      {/* Route Preference */}
      <View style={styles.routeList}>
        {ROUTE_OPTIONS.map((opt) => {
          const selected = preferences.preferredRoute === opt.id;
          return (
            <Pressable
              key={opt.id}
              accessibilityRole="button"
              onPress={() => onUpdatePreferences({ preferredRoute: opt.id })}
              style={[
                styles.routeOption,
                {
                  borderColor: selected ? palette.tint : palette.border,
                  backgroundColor: selected ? `${palette.tint}18` : palette.surfaceSolid,
                },
              ]}>
              <Text style={{ color: selected ? palette.tint : palette.text, fontWeight: '700', fontSize: 13 }}>
                {opt.label}
              </Text>
              <Text style={{ color: palette.muted, fontSize: 11 }}>{opt.hint}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Route URLs */}
      <View style={[styles.subBox, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]}>
        <Text style={{ color: palette.text, fontWeight: '600', fontSize: 12 }}>Gateway Endpoints</Text>
        <TextInput
          dense
          mode="outlined"
          autoCapitalize="none"
          autoCorrect={false}
          label="Tailscale Gateway URL"
          value={tailscaleDraft}
          onChangeText={setTailscaleDraft}
          placeholder="https://workstation.tailnet.ts.net:18766"
        />
        <TextInput
          dense
          mode="outlined"
          autoCapitalize="none"
          autoCorrect={false}
          label="Cloudflare Authenticated URL"
          value={cloudflareDraft}
          onChangeText={setCloudflareDraft}
          placeholder="https://gateway.example.com"
        />
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: palette.text, fontSize: 13 }}>Allow Configurable LAN Fallback</Text>
            <Text style={{ color: palette.muted, fontSize: 11 }}>
              Off by default outside home Wi-Fi; no router port forwarding.
            </Text>
          </View>
          <Switch
            value={preferences.allowLanFallback}
            onValueChange={(v) => onUpdatePreferences({ allowLanFallback: v })}
          />
        </View>
        {preferences.allowLanFallback ? (
          <TextInput
            dense
            mode="outlined"
            autoCapitalize="none"
            autoCorrect={false}
            label="LAN Fallback URL"
            value={lanDraft}
            onChangeText={setLanDraft}
            placeholder="http://192.168.1.50:18766"
          />
        ) : null}
        <Text style={{ color: palette.muted, fontSize: 11 }}>
          Existing Paired OpenCode Route: {opencodeServerRedacted || 'None'}
        </Text>
        <View style={styles.buttonRow}>
          <Button compact mode="text" onPress={onOpenPairingSettings}>
            Pair / Connection Settings
          </Button>
          <Button compact mode="contained" onPress={handleSaveRoutes}>
            Save Routes
          </Button>
        </View>
      </View>

      {/* Scoped Credential Storage & Revocation */}
      <View style={[styles.subBox, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: palette.text, fontSize: 13 }}>Use paired OpenCode credentials on the OpenCode route</Text>
            <Text style={{ color: palette.muted, fontSize: 11 }}>
              Uses the existing secure paired credentials only when route is OpenCode and no custom gateway token is set.
            </Text>
          </View>
          <Switch
            value={preferences.usePairedCredentials}
            onValueChange={(v) => onUpdatePreferences({ usePairedCredentials: v })}
          />
        </View>
        <Text style={{ color: palette.muted, fontSize: 12 }}>
          {hasCustomGatewayToken
            ? 'Custom scoped gateway token stored for this route (takes precedence).'
            : 'No custom gateway token stored for this route.'}
        </Text>
        <TextInput
          dense
          mode="outlined"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          label="Scoped Gateway Bearer Token (SecureStore)"
          value={tokenDraft}
          onChangeText={setTokenDraft}
          placeholder="Paste scoped device token…"
        />
        <View style={styles.buttonRow}>
          <Button
            compact
            mode="text"
            textColor={palette.danger}
            onPress={() =>
              onRequestConfirm({
                title: 'Remove Gateway Token from Phone?',
                description:
                  'Deletes the custom token for the current gateway route on this phone. Tokens stored for other routes and existing OpenCode credentials are unchanged. This does not revoke the token on the gateway.',
                confirmLabel: 'Remove Token',
                destructive: true,
                onConfirm: onRevokeToken,
              })
            }>
            Remove Local Token
          </Button>
          <Button compact mode="outlined" disabled={!tokenDraft.trim()} onPress={handleSaveScopedToken}>
            Store Token
          </Button>
        </View>
      </View>

      {/* Redacted Diagnostics */}
      <View style={[styles.subBox, { backgroundColor: palette.surfaceSolid, borderColor: palette.border }]}>
        <View style={styles.switchRow}>
          <Text style={{ color: palette.text, fontWeight: '600', fontSize: 12, flex: 1 }}>
            Redacted Connection Diagnostics
          </Text>
          <Button compact mode="outlined" onPress={() => void handleCopyDiagnostics()}>
            {copied ? 'Copied' : 'Inspect & Copy'}
          </Button>
        </View>
        {diagnosticsPreview ? (
          <Text style={[styles.diagCode, { color: palette.muted }]} testID="local-ai-diagnostics-output">
            {diagnosticsPreview}
          </Text>
        ) : null}
      </View>
    </LocalAiCollapsibleCard>
  );
}

const styles = StyleSheet.create({
  routeList: { gap: 6 },
  routeOption: { borderRadius: 12, borderWidth: 1, padding: 10, gap: 2 },
  subBox: { borderRadius: 12, borderWidth: 1, padding: 10, gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  buttonRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8 },
  diagCode: { fontFamily: 'monospace', fontSize: 11 },
});
