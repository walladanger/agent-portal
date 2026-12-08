import * as Crypto from 'expo-crypto';

import { AccessBlockedError, withAccessHeaders } from '@/lib/opencode/client/access';
import { joinUrlPath, normalizeServerUrl } from '@/lib/opencode/client/url';

import {
  mapHttpStatusToErrorCode,
  parseGatewayReceipt,
  parseGatewayStatusResponse,
  parseOpenbotStatusResponse,
  parseOpencodeSessionsResponse,
  parseProvidersResponse,
  parseTelemetryResponse,
  parseUnslothCatalogResponse,
} from './parsers';
import { inspectGatewayEndpoint, redactSecretsInText } from './redact';
import {
  LocalAiGatewayError,
  type AssignAgentModelRequest,
  type GatewayAgentSessionSummary,
  type GatewayReceipt,
  type GatewayStatusSnapshot,
  type HostTelemetrySnapshot,
  type LocalAiConnectionPreferences,
  type LocalAiProviderId,
  type LocalAiProviderSnapshot,
  type ModelLifecycleRequest,
  type OpenBotBridgeStatus,
  type SubmitAgentTaskRequest,
  type UnslothCatalogArtifact,
} from './types';

export type GatewayTransportConfig = {
  baseUrl: string;
  bearerToken: string;
  /** True when the app currently confirms an online/reachable gateway snapshot. */
  isOnline?: boolean;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  generateIdempotencyKey?: () => string;
};

function defaultIdempotencyKey() {
  return Crypto.randomUUID();
}

/** Resolves the active gateway base URL in priority order (Tailscale -> Cloudflare -> OpenCode remote -> optional LAN fallback). */
export function resolveGatewayBaseUrl(
  preferences: LocalAiConnectionPreferences,
  opencodeServerUrl: string,
): { url: string; route: 'tailscale' | 'cloudflare' | 'opencode_remote' | 'lan' | 'none' } {
  const tailscale = preferences.tailscaleUrl.trim();
  const cloudflare = preferences.cloudflareUrl.trim();
  const opencode = opencodeServerUrl.trim();
  const lan = preferences.allowLanFallback ? preferences.lanUrl.trim() : '';

  const candidates: { route: 'tailscale' | 'cloudflare' | 'opencode_remote' | 'lan'; url: string }[] = [];
  const pushIfValid = (route: 'tailscale' | 'cloudflare' | 'opencode_remote' | 'lan', raw: string) => {
    if (!raw) return;
    const normalized = normalizeServerUrl(raw);
    if (normalized.valid) {
      candidates.push({ route, url: normalized.displayUrl.replace(/\/api$/i, '') });
    }
  };

  if (preferences.preferredRoute === 'tailscale') {
    pushIfValid('tailscale', tailscale);
    pushIfValid('cloudflare', cloudflare);
    pushIfValid('opencode_remote', opencode);
    pushIfValid('lan', lan);
  } else if (preferences.preferredRoute === 'cloudflare') {
    pushIfValid('cloudflare', cloudflare);
    pushIfValid('tailscale', tailscale);
    pushIfValid('opencode_remote', opencode);
    pushIfValid('lan', lan);
  } else if (preferences.preferredRoute === 'lan') {
    pushIfValid('lan', lan);
    pushIfValid('tailscale', tailscale);
    pushIfValid('cloudflare', cloudflare);
    pushIfValid('opencode_remote', opencode);
  } else {
    pushIfValid('opencode_remote', opencode);
    pushIfValid('tailscale', tailscale);
    pushIfValid('cloudflare', cloudflare);
    pushIfValid('lan', lan);
  }

  return candidates[0] ?? { url: '', route: 'none' };
}

function classifyTransportException(error: unknown): LocalAiGatewayError {
  if (error instanceof LocalAiGatewayError) return error;
  if (error instanceof AccessBlockedError) {
    return new LocalAiGatewayError('access_blocked', 'Cloudflare Access service token missing or rejected.', error.status);
  }
  const rawMessage = error instanceof Error ? error.message : String(error ?? 'Gateway request failed');
  const safeMessage = redactSecretsInText(rawMessage);
  const lower = safeMessage.toLowerCase();
  if (/ssl|tls|certificate|handshake|cert/.test(lower)) {
    return new LocalAiGatewayError('tls', safeMessage || 'TLS certificate validation failed.');
  }
  if (/abort|timed? ?out|timeout|deadline/.test(lower)) {
    return new LocalAiGatewayError('timeout', safeMessage || 'Gateway request timed out.');
  }
  return new LocalAiGatewayError('offline', safeMessage || 'Gateway is unreachable.');
}

export class LocalAiGatewayClient {
  private readonly baseUrl: string;
  private readonly pathPrefix: string;
  private readonly bearerToken: string;
  private readonly isOnline: boolean;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly makeIdempotencyKey: () => string;

  constructor(config: GatewayTransportConfig) {
    const normalized = normalizeServerUrl(config.baseUrl);
    this.baseUrl = normalized.valid ? normalized.origin : '';
    this.pathPrefix = normalized.valid ? normalized.pathPrefix.replace(/\/api$/i, '') : '';
    this.bearerToken = config.bearerToken.trim();
    this.isOnline = config.isOnline ?? true;
    this.timeoutMs = config.timeoutMs ?? 30_000;
    this.fetchImpl = config.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.makeIdempotencyKey = config.generateIdempotencyKey ?? defaultIdempotencyKey;
  }

  private buildUrl(endpointPath: string): string {
    if (!this.baseUrl) {
      throw new LocalAiGatewayError('offline', 'No valid gateway URL configured.');
    }
    return `${this.baseUrl}${joinUrlPath(this.pathPrefix, endpointPath)}`;
  }

  private async requestJson(
    method: 'GET' | 'POST',
    endpointPath: string,
    options?: {
      body?: unknown;
      idempotencyKey?: string;
      signal?: AbortSignal;
    },
  ): Promise<{ json: unknown; idempotencyKey?: string }> {
    if (method !== 'GET' && !this.isOnline) {
      // Explicit safety rule (#27): never silently queue mutations while offline.
      throw new LocalAiGatewayError(
        'offline',
        'Gateway is offline. Mutations are never queued silently while disconnected; reconnect and retry.',
      );
    }
    if (!this.bearerToken) {
      throw new LocalAiGatewayError('unauthorized', 'Missing gateway bearer token. Pair or configure credentials first.', 401);
    }

    const security = inspectGatewayEndpoint(this.baseUrl);
    if (!security.tlsValid && security.routeKind !== 'loopback') {
      throw new LocalAiGatewayError('tls', 'Remote gateway requires HTTPS.');
    }
    const url = this.buildUrl(endpointPath);
    const idempotencyKey = method === 'POST' ? (options?.idempotencyKey ?? this.makeIdempotencyKey()) : undefined;
    const baseHeaders: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${this.bearerToken}`,
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      ...(options?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    };
    const headers = withAccessHeaders(baseHeaders);

    const controller = new AbortController();
    const onAbort = () => controller.abort();
    options?.signal?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(url, {
        method,
        headers,
        body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      const contentType = response.headers.get('content-type') ?? '';
      if ((response.status === 302 || response.status === 403 || contentType.includes('text/html')) &&
          /cloudflareaccess\.com/i.test(response.headers.get('location') ?? '')) {
        throw new LocalAiGatewayError('access_blocked', 'Cloudflare Access blocked the gateway request.', response.status);
      }

      const rawText = await response.text();
      let parsed: unknown = {};
      if (rawText.trim()) {
        try {
          parsed = JSON.parse(rawText);
        } catch {
          if (!response.ok) {
            const code = mapHttpStatusToErrorCode(response.status, undefined, rawText);
            throw new LocalAiGatewayError(code, redactSecretsInText(rawText.slice(0, 240)) || `HTTP ${response.status}`, response.status);
          }
          throw new LocalAiGatewayError('server_error', 'Gateway returned non-JSON response.', response.status);
        }
      }

      if (!response.ok) {
        const record = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
        const errorField = typeof record.error === 'string' ? record.error : undefined;
        const messageField = typeof record.message === 'string' ? record.message : errorField;
        const code = mapHttpStatusToErrorCode(response.status, errorField, messageField);
        throw new LocalAiGatewayError(
          code,
          redactSecretsInText(messageField ?? `Gateway HTTP ${response.status}`),
          response.status,
        );
      }

      return { json: parsed, idempotencyKey };
    } catch (error) {
      const classified = classifyTransportException(error);
      if (method === 'POST' && (classified.code === 'offline' || classified.code === 'timeout' || classified.status === 504)) {
        throw new LocalAiGatewayError(classified.code, 'The request outcome is unknown; refresh the host before retrying to avoid a duplicate action.', classified.status);
      }
      throw classified;
    } finally {
      clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onAbort);
    }
  }

  async getStatus(signal?: AbortSignal): Promise<GatewayStatusSnapshot> {
    const { json } = await this.requestJson('GET', '/v1/local-ai/status', { signal });
    return parseGatewayStatusResponse(json);
  }

  async getProviders(signal?: AbortSignal): Promise<LocalAiProviderSnapshot[]> {
    const { json } = await this.requestJson('GET', '/v1/local-ai/providers', { signal });
    return parseProvidersResponse(json);
  }

  async getTelemetry(signal?: AbortSignal): Promise<HostTelemetrySnapshot> {
    const { json } = await this.requestJson('GET', '/v1/local-ai/telemetry', { signal });
    return parseTelemetryResponse(json);
  }

  async getUnslothModels(signal?: AbortSignal): Promise<UnslothCatalogArtifact[]> {
    const { json } = await this.requestJson('GET', '/v1/local-ai/models/unsloth', { signal });
    return parseUnslothCatalogResponse(json);
  }

  async getOpencodeSessions(signal?: AbortSignal): Promise<GatewayAgentSessionSummary[]> {
    const { json } = await this.requestJson('GET', '/v1/agents/opencode/sessions', { signal });
    return parseOpencodeSessionsResponse(json);
  }

  async getOpenbotStatus(signal?: AbortSignal): Promise<OpenBotBridgeStatus> {
    const { json } = await this.requestJson('GET', '/v1/agents/openbot/status', { signal });
    return parseOpenbotStatusResponse(json);
  }

  async loadModel(provider: LocalAiProviderId, payload: ModelLifecycleRequest, idempotencyKey?: string): Promise<GatewayReceipt> {
    const res = await this.requestJson('POST', `/v1/local-ai/providers/${encodeURIComponent(provider)}/models/load`, {
      body: payload,
      idempotencyKey,
    });
    return parseGatewayReceipt(res.json, res.idempotencyKey!, `load:${provider}:${payload.modelId}`);
  }

  async unloadModel(provider: LocalAiProviderId, payload: Pick<ModelLifecycleRequest, 'modelId' | 'confirmed'>, idempotencyKey?: string): Promise<GatewayReceipt> {
    const res = await this.requestJson('POST', `/v1/local-ai/providers/${encodeURIComponent(provider)}/models/unload`, {
      body: payload,
      idempotencyKey,
    });
    return parseGatewayReceipt(res.json, res.idempotencyKey!, `unload:${provider}:${payload.modelId}`);
  }

  async pullModel(provider: LocalAiProviderId, payload: ModelLifecycleRequest, idempotencyKey?: string): Promise<GatewayReceipt> {
    const res = await this.requestJson('POST', `/v1/local-ai/providers/${encodeURIComponent(provider)}/models/pull`, {
      body: payload,
      idempotencyKey,
    });
    return parseGatewayReceipt(res.json, res.idempotencyKey!, `pull:${provider}:${payload.modelId}`);
  }

  async cancelOperation(operationId: string, providerId: LocalAiProviderId, action: 'cancel' | 'pause' = 'cancel', idempotencyKey?: string): Promise<GatewayReceipt> {
    const res = await this.requestJson('POST', `/v1/local-ai/operations/${encodeURIComponent(operationId)}/cancel`, {
      body: { providerId, action, confirmed: true },
      idempotencyKey,
    });
    return parseGatewayReceipt(res.json, res.idempotencyKey!, `${action}:${operationId}`);
  }

  async assignAgentModel(agentId: string, payload: AssignAgentModelRequest, idempotencyKey?: string): Promise<GatewayReceipt> {
    const res = await this.requestJson('POST', `/v1/local-ai/agents/${encodeURIComponent(agentId)}/model`, {
      body: payload,
      idempotencyKey,
    });
    return parseGatewayReceipt(res.json, res.idempotencyKey!, `assign:${agentId}:${payload.modelId}`);
  }

  async submitOpencodeTask(payload: SubmitAgentTaskRequest, idempotencyKey?: string): Promise<GatewayReceipt> {
    const res = await this.requestJson('POST', '/v1/agents/opencode/tasks', {
      body: payload,
      idempotencyKey,
    });
    return parseGatewayReceipt(res.json, res.idempotencyKey!, 'opencode:task:submit');
  }

  async cancelOpencodeTask(taskId: string, idempotencyKey?: string): Promise<GatewayReceipt> {
    const res = await this.requestJson('POST', `/v1/agents/opencode/tasks/${encodeURIComponent(taskId)}/cancel`, {
      body: { confirmed: true },
      idempotencyKey,
    });
    return parseGatewayReceipt(res.json, res.idempotencyKey!, `opencode:task:cancel:${taskId}`);
  }

  async submitOpenbotTask(payload: SubmitAgentTaskRequest, idempotencyKey?: string): Promise<GatewayReceipt> {
    const res = await this.requestJson('POST', '/v1/agents/openbot/tasks', {
      body: payload,
      idempotencyKey,
    });
    return parseGatewayReceipt(res.json, res.idempotencyKey!, 'openbot:task:submit');
  }
}
