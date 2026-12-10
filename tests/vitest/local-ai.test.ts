import { createActionGate } from '@/lib/local-ai/action-gate';
import { describe, expect, it, vi } from 'vitest';
import { LocalAiGatewayClient } from '@/lib/local-ai/client';
import { mapHttpStatusToErrorCode, parseGatewayStatusResponse, parseProvidersResponse, parseTelemetryResponse, parseOpencodeSessionsResponse, parseOpenbotStatusResponse } from '@/lib/local-ai/parsers';
import { redactEndpointUrl, redactSecretsInText } from '@/lib/local-ai/redact';
import { assessVramSubscription, selectRunningModels } from '@/lib/local-ai/vram';
import { computeReconnectBackoffMs, hasCurrentScope, isCurrentLiveSnapshot, createInitialLifecycleState, evaluateStaleness, reducePollFailure, reducePollSuccess } from '@/providers/local-ai-lifecycle';

vi.mock('expo-crypto', () => ({ randomUUID: () => 'test-uuid' }));
vi.mock('expo-constants', () => ({default: {expoConfig: {}}}));
vi.mock('@/lib/opencode/client/access', () => ({ AccessBlockedError: class extends Error {}, withAccessHeaders: (headers: unknown) => headers }));

describe('local AI gateway safety', () => {
  it('fails closed when capabilities and scopes are absent', () => {
    expect(parseGatewayStatusResponse({}).scopes).toEqual([]);
    expect(parseProvidersResponse({})[0].capabilities.load).toBe(false);
  });
  it('recognizes the gateway assignment contract and preserves the selected GPU', () => {
    expect(parseGatewayStatusResponse({}).assignmentsSupported).toBe(false);
    expect(parseGatewayStatusResponse({ assignments: [] }).assignmentsSupported).toBe(true);
    const status = parseGatewayStatusResponse({
      assignments: [{ agentId: 'worker', provider: 'lmstudio', modelId: 'qwen', gpu: 0 }],
    });
    expect(status.assignments).toMatchObject([
      { agentId: 'worker', provider: 'lm_studio', modelId: 'qwen', gpuPlacement: { mode: 'single', gpuIndices: [0] } },
    ]);
  });

  it('posts a confirmed, idempotent assignment and preserves the gateway VRAM error', async () => {
    const fetchImpl = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      Response.json({ error: { code: 'vram_oversubscription', message: 'Insufficient VRAM' } }, { status: 409 }),
    );
    const client = new LocalAiGatewayClient({
      baseUrl: 'https://example.com', bearerToken: 'test', isOnline: true, fetchImpl,
    });
    await expect(client.assignAgentModel('worker 1', {
      provider: 'ollama', modelId: 'qwen', confirmed: true, gpuPlacement: { mode: 'auto', gpuIndices: [] },
    }, 'assignment-key')).rejects.toMatchObject({ code: 'conflict' });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toBe('https://example.com/v1/local-ai/agents/worker%201/model');
    expect(init?.headers).toMatchObject({ 'Idempotency-Key': 'assignment-key' });
    expect(JSON.parse(String(init?.body))).toMatchObject({ provider: 'ollama', modelId: 'qwen', confirmed: true });
  });

  it('calls the default fetch with the platform global as its receiver', async () => {
    const fetchMock = vi.fn(function (this: unknown) {
      expect(this).toBe(globalThis);
      return Promise.resolve(Response.json({ scopes: ['local_ai:read'] }));
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const client = new LocalAiGatewayClient({ baseUrl: 'https://example.com', bearerToken: 'test' });
      await expect(client.getStatus()).resolves.toMatchObject({ scopes: ['local_ai:read'] });
      expect(fetchMock).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('maps auth, revoked and conflict errors', () => {
    expect(mapHttpStatusToErrorCode(401)).toBe('unauthorized');
    expect(mapHttpStatusToErrorCode(403)).toBe('forbidden_scope');
    expect(mapHttpStatusToErrorCode(409)).toBe('conflict');
    expect(mapHttpStatusToErrorCode(401, 'revoked')).toBe('revoked');
    expect(mapHttpStatusToErrorCode(401, 'unauthorized', 'unknown or revoked')).toBe('unauthorized');
  });
  it('redacts credentials from diagnostics', () => {
    expect(redactEndpointUrl('https://user:secret@example.com/?token=abc')).not.toContain('secret');
    expect(redactSecretsInText('Authorization: Bearer abcdefgh')).not.toContain('abcdefgh');
  });
  it('does not send offline mutations and sends idempotency keys online', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({id:'receipt'}), {status:200, headers:{'content-type':'application/json'}}));
    const options = {baseUrl:'https://example.com', bearerToken:'test', fetchImpl, generateIdempotencyKey: () => 'unique-key'};
    await expect(new LocalAiGatewayClient({...options,isOnline:false}).loadModel('ollama',{modelId:'m'})).rejects.toMatchObject({code:'offline'});
    expect(fetchImpl).not.toHaveBeenCalled();
    await new LocalAiGatewayClient({...options,isOnline:true}).loadModel('ollama',{modelId:'m'});
    expect((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].headers).toMatchObject({'Idempotency-Key':'unique-key'});
  });
  it.each([[401, 'unauthorized'], [403, 'forbidden_scope'], [409, 'conflict']])('handles HTTP %i', async (status, code) => {
    const client = new LocalAiGatewayClient({baseUrl:'https://example.com', bearerToken:'test', fetchImpl: vi.fn(async () => new Response(JSON.stringify({message:'denied'}), {status, headers:{'content-type':'application/json'}}))});
    await expect(client.getStatus()).rejects.toMatchObject({code});
  });
  it.each(['http://example.com', 'http://192.168.1.10', 'http://100.64.0.1', 'http://host.ts.net', 'http://evil.localhost'])('rejects cleartext non-loopback route %s before sending credentials', async (baseUrl) => {
    const fetchImpl = vi.fn();
    const client = new LocalAiGatewayClient({baseUrl, bearerToken:'test', fetchImpl});
    await expect(client.getStatus()).rejects.toMatchObject({code:'tls'});
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it.each(['http://127.0.0.1:18866', 'http://localhost:18866', 'https://192.168.1.10', 'https://host.ts.net'])('allows secure or loopback gateway %s', async (baseUrl) => {
    const fetchImpl = vi.fn(async () => new Response('{}', {status:200, headers:{'content-type':'application/json'}}));
    await new LocalAiGatewayClient({baseUrl, bearerToken:'test', fetchImpl}).getStatus();
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
  it('parses the gateway a6f60a8 read contract without inventing RAM', () => {
    const status = parseGatewayStatusResponse({protocolVersion:'1', remoteState:'on', scopes:['local_ai:read','agents:run'], activeModelCount:1});
    const providers = parseProvidersResponse({providers:[{id:'lmstudio', availability:'online', capabilities:{load:false}, models:[{id:'model',status:'running'}]}]});
    const telemetry = parseTelemetryResponse({health:'healthy',ramUsedMb:null,ramTotalMb:null,gpus:[{index:0,name:'GPU',vramUsedMb:2048,vramTotalMb:24576,temperatureC:50,utilizationPercent:60}],aggregateVramUsedMb:2048,aggregateVramTotalMb:24576});
    expect(status.scopes).toEqual(['local_ai:read','agents:run']);
    expect(providers.find(p => p.id === 'lm_studio')?.models[0].status).toBe('running');
    expect(telemetry.gpus[0].vramTotalMb).toBe(24576);
    expect(telemetry.ramUsedMb).toBeUndefined();
    expect(parseOpencodeSessionsResponse({sessions:[{id:'s', title:'Session'}]})).toHaveLength(1);
    expect(parseOpenbotStatusResponse({connected:false,mode:'offline'}).connected).toBe(false);
  });
  it('sends a6f60a8 write payloads and parses gateway receipts', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({receiptId:'server-receipt',action:'load',status:'accepted',timestamp:'2026-12-07T00:00:00Z'}), {status:202,headers:{'content-type':'application/json'}}));
    const client = new LocalAiGatewayClient({baseUrl:'https://example.com',bearerToken:'test',isOnline:true,fetchImpl,generateIdempotencyKey:()=> 'request-key'});
    const receipt = await client.loadModel('ollama',{
      modelId:'m',
      contextLength:32768,
      gpuPlacement:{mode:'single',gpuIndices:[1]},
      confirmed:true,
    });
    const call = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(call[1].body))).toMatchObject({
      modelId:'m',
      contextLength:32768,
      gpuPlacement:{mode:'single',gpuIndices:[1]},
      confirmed:true,
    });
    expect(receipt.receiptId).toBe('server-receipt');
    await client.cancelOperation('op','ollama');
    const cancel = fetchImpl.mock.calls[1] as unknown as [string, RequestInit];
    expect(JSON.parse(String(cancel[1].body))).toMatchObject({providerId:'ollama',action:'cancel'});
    await client.assignAgentModel('worker-1',{
      provider:'unsloth',
      modelId:'unsloth/model',
      contextLength:65536,
      gpuPlacement:{mode:'split',gpuIndices:[0,1],tensorSplit:[0.6,0.4]},
      confirmed:true,
    });
    const assign = fetchImpl.mock.calls[2] as unknown as [string, RequestInit];
    expect(JSON.parse(String(assign[1].body))).toMatchObject({
      provider:'unsloth',
      modelId:'unsloth/model',
      contextLength:65536,
      gpuPlacement:{mode:'split',gpuIndices:[0,1],tensorSplit:[0.6,0.4]},
      confirmed:true,
    });
    await client.submitOpencodeTask({prompt:'check',workingDirectory:'C:/allowed',confirmed:true});
    const task = fetchImpl.mock.calls[3] as unknown as [string, RequestInit];
    expect(JSON.parse(String(task[1].body))).toMatchObject({workingDirectory:'C:/allowed',prompt:'check'});
  });
  it('reads a mock gateway snapshot with bearer auth and explicit scopes', async () => {
    const responses: Record<string, unknown> = {
      '/v1/local-ai/status': {protocolVersion:'1',scopes:['local_ai:read','agents:read']},
      '/v1/local-ai/providers': {providers:[{id:'ollama',availability:'online',capabilities:{load:true},models:[{id:'demo',status:'running'}]}]},
      '/v1/local-ai/telemetry': {health:'healthy',ramUsedMb:1024,ramTotalMb:4096,gpus:[{index:0,name:'GPU',vramUsedMb:1024,vramTotalMb:8192}]},
      '/v1/local-ai/models/unsloth': {models:[]},
      '/v1/agents/opencode/sessions': {sessions:[{id:'session-1'}]},
      '/v1/agents/openbot/status': {connected:false,mode:'offline'},
    };
    const fetchImpl = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      expect(init?.headers).toMatchObject({Authorization:'Bearer owner-key'});
      return new Response(JSON.stringify(responses[new URL(String(input)).pathname]), {status:200,headers:{'content-type':'application/json'}});
    });
    const client = new LocalAiGatewayClient({baseUrl:'https://example.com',bearerToken:'owner-key',fetchImpl});
    const [status,providers,telemetry,catalog,sessions,bot] = await Promise.all([client.getStatus(),client.getProviders(),client.getTelemetry(),client.getUnslothModels(),client.getOpencodeSessions(),client.getOpenbotStatus()]);
    expect(status.scopes).toEqual(['local_ai:read','agents:read']);
    expect(providers[0].models[0].status).toBe('running');
    expect(telemetry.gpus[0].vramTotalMb).toBe(8192);
    expect(catalog).toEqual([]);
    expect(sessions[0].id).toBe('session-1');
    expect(bot.connected).toBe(false);
  });
  it('bounds backoff and marks old readings stale', () => {
    expect(isCurrentLiveSnapshot('old', 'new', 'live')).toBe(false);
    expect(isCurrentLiveSnapshot('same', 'same', 'stale')).toBe(false);
    expect(isCurrentLiveSnapshot('same', 'same', 'live')).toBe(true);
    expect(hasCurrentScope('same','same','live',['agents:run'],'local_ai:manage')).toBe(false);
    expect(hasCurrentScope('old','new','live',['local_ai:manage'],'local_ai:manage')).toBe(false);
    expect(hasCurrentScope('same','same','live',['local_ai:manage'],'local_ai:manage')).toBe(true);
    expect(computeReconnectBackoffMs(99)).toBe(45000);
    expect(computeReconnectBackoffMs(1,'revoked')).toBeUndefined();
    const live = reducePollSuccess(createInitialLifecycleState(true),1000);
    expect(evaluateStaleness(live,31000).phase).toBe('stale');
    expect(reducePollFailure(live,'unauthorized','no',2000).phase).toBe('auth_error');
  });
  it('warns when VRAM capacity is unknown or exceeded', () => {
    const model = {status:'installed' as const, estimatedVramMb:10000};
    expect(assessVramSubscription(undefined,model).severity).toBe('warning');
    const telemetry = {health:'healthy' as const,collectedAt:'',ramUsedMb:0,ramTotalMb:0,aggregateVramUsedMb:0,aggregateVramTotalMb:8192,gpus:[{index:0,name:'GPU',vramUsedMb:0,vramTotalMb:8192,activeModels:[]}]};
    expect(assessVramSubscription(telemetry,model).severity).toBe('critical');
    expect(selectRunningModels(parseProvidersResponse({providers:[{id:'ollama',models:[{id:'x',status:'running'},{id:'y',status:'installed'}]}]})).map(m=>m.id)).toEqual(['x']);
  });
});

it('prevents duplicate actions synchronously and allows a later retry', () => {
  const gate = createActionGate();
  expect(gate.acquire()).toBe(true);
  expect(gate.acquire()).toBe(false);
  gate.release();
  expect(gate.acquire()).toBe(true);
});
