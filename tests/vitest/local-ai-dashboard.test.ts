import { describe, expect, it } from 'vitest';

import { deriveLocalAiDashboard, initialConnectionReadings } from '@/providers/local-ai-dashboard';
import { createInitialLifecycleState, createPollGate, reducePollFailure, type LocalAiLifecycleState } from '@/providers/local-ai-lifecycle';
import { buildUnpairedFixtureBundle, type LocalAiBundleSnapshot } from '@/providers/services/local-ai-fixtures';

function makeLiveBundle(overrides: Partial<LocalAiBundleSnapshot> = {}): LocalAiBundleSnapshot {
  const base = buildUnpairedFixtureBundle();
  return {
    ...base,
    isFixturePreview: false,
    status: {
      ...base.status,
      remoteState: 'on',
      scopes: ['local_ai:read', 'agents:read'],
      activeModelCount: 1,
      activeAgentSessionCount: 2,
    },
    telemetry: {
      collectedAt: '2026-12-08T15:00:00.000Z',
      hostname: 'workstation-host',
      health: 'healthy',
      cpuUtilizationPercent: 24.4,
      ramUsedMb: 16384,
      ramTotalMb: 65536,
      gpus: [
        {
          index: 0,
          name: 'GPU A',
          temperatureC: 58,
          utilizationPercent: 41,
          powerWatts: 185,
          powerLimitWatts: 350,
          vramUsedMb: 18432,
          vramTotalMb: 24576,
          activeModels: ['qwen/qwen3.8-27b'],
        },
        {
          index: 1,
          name: 'GPU B',
          temperatureC: 44,
          utilizationPercent: 12,
          powerWatts: 75,
          powerLimitWatts: 350,
          vramUsedMb: 6144,
          vramTotalMb: 24576,
          activeModels: ['qwen/qwen3.8-27b', 'gpu-only-embed'],
        },
      ],
      aggregateVramUsedMb: 24576,
      aggregateVramTotalMb: 49152,
    },
    providers: [
      {
        ...base.providers[0],
        id: 'lm_studio',
        label: 'LM Studio',
        availability: 'online',
        models: [
          {
            id: 'qwen/qwen3.8-27b',
            name: 'qwen/qwen3.8-27b',
            provider: 'lm_studio',
            source: 'lm_studio',
            runtime: 'llama.cpp',
            quantization: 'Q4_K_M',
            contextLength: 32768,
            status: 'running',
          },
          {
            id: 'idle-model',
            name: 'idle-model',
            provider: 'lm_studio',
            source: 'lm_studio',
            runtime: 'llama.cpp',
            status: 'installed',
          },
        ],
      },
    ],
    opencodeSessions: [
      {
        id: 'sess-1',
        agent: 'opencode',
        title: 'Inspect gateway',
        status: 'running',
        modelId: 'qwen/qwen3.8-27b',
        provider: 'lm_studio',
        updatedAt: '2026-12-08T15:00:00.000Z',
      },
      {
        id: 'sess-2',
        agent: 'opencode',
        title: 'Completed review',
        status: 'completed',
        updatedAt: '2026-12-08T14:55:00.000Z',
      },
    ],
    openbotStatus: {
      connected: true,
      mode: 'loopback_adapter',
      activeTasks: [
        {
          id: 'task-1',
          agent: 'openbot',
          title: 'Health check',
          status: 'awaiting_approval',
          updatedAt: '2026-12-08T15:00:00.000Z',
        },
      ],
    },
    ...overrides,
  };
}

describe('deriveLocalAiDashboard', () => {
  it('marks unpaired fixture bundles as preview with zero fabricated telemetry or models', () => {
    const bundle = buildUnpairedFixtureBundle();
    const lifecycle = createInitialLifecycleState(false);

    const vm = deriveLocalAiDashboard({ bundle, lifecycle });

    expect(vm.healthBadge).toBe('PREVIEW (NO LIVE DATA)');
    expect(vm.healthTone).toBe('neutral');
    expect(vm.isLive).toBe(false);
    expect(vm.isStaleOrOffline).toBe(false);
    expect(vm.ramRatio).toBeUndefined();
    expect(vm.aggregateVramRatio).toBeUndefined();
    expect(vm.activeModelCount).toBe(0);
    expect(vm.activeModels).toEqual([]);
    expect(vm.sessions.activeItems).toEqual([]);
  });

  it('discards a pending read after A to B to A even when no newer poll starts', async () => {
    const gate = createPollGate();
    const ticket = gate.begin()!;
    let finish!: () => void;
    const read = new Promise<void>((resolve) => { finish = resolve; }).then(() => gate.owns(ticket));
    gate.invalidate(); // Leave A.
    gate.invalidate(); // Return to A without starting another read.
    finish();
    expect(await read).toBe(false);
    const next = gate.begin()!;
    gate.release(ticket);
    expect(gate.owns(next)).toBe(true);
  });

  it.each([
    ['unauthorized', 'AUTH ERROR'],
    ['offline', 'OFFLINE'],
  ] as const)('shows %s on a newly paired route without retaining previous host readings', (error, badge) => {
    const previous = deriveLocalAiDashboard({ bundle: makeLiveBundle(), lifecycle: { phase: 'live', consecutiveFailures: 0 } });
    expect(previous.ramRatio).toBeDefined();
    const initial = initialConnectionReadings(true);
    expect(deriveLocalAiDashboard(initial).healthBadge).toBe('CONNECTING');
    const failed = deriveLocalAiDashboard({
      bundle: initial.bundle,
      lifecycle: reducePollFailure(initial.lifecycle, error, 'Gateway unavailable', 100),
    });
    expect(failed.healthBadge).toBe(badge);
    expect(failed.lastReportedAt).toBeUndefined();
    expect(failed.ramRatio).toBeUndefined();
    expect(failed.activeModels).toEqual([]);
    expect(failed.sessions.totalOpencodeSessions).toBeUndefined();
  });

  it.each([[true, true], [false, true], [true, false]])('keeps healthy host readings when agent reads fail independently', (sessionsDenied, bridgeDenied) => {
    const vm = deriveLocalAiDashboard({
      bundle: makeLiveBundle({ opencodeSessionsUnavailable: sessionsDenied, openbotStatusUnavailable: bridgeDenied }),
      lifecycle: { phase: 'live', consecutiveFailures: 0 },
    });
    expect(vm.healthBadge).toBe('HEALTHY');
    expect(vm.sessions.totalOpencodeSessions).toBe(sessionsDenied ? undefined : 2);
    expect(vm.sessions.activeOpenbotTasks).toBe(bridgeDenied ? undefined : 1);
  });

  it('derives live healthy hardware ratios, deduplicated active models, and active agent sessions', () => {
    const bundle = makeLiveBundle();
    const lifecycle: LocalAiLifecycleState = {
      phase: 'live',
      consecutiveFailures: 0,
      lastSuccessAt: Date.parse('2026-12-08T15:00:00.000Z'),
    };

    const vm = deriveLocalAiDashboard({ bundle, lifecycle });

    expect(vm.healthBadge).toBe('HEALTHY');
    expect(vm.healthTone).toBe('success');
    expect(vm.isLive).toBe(true);
    expect(vm.isStaleOrOffline).toBe(false);
    expect(vm.ramRatio).toBeCloseTo(0.25);
    expect(vm.aggregateVramRatio).toBeCloseTo(0.5);
    expect(vm.activeModelCount).toBe(2);
    expect(vm.activeModels).toEqual([
      {
        key: 'lm_studio:qwen/qwen3.8-27b',
        name: 'qwen/qwen3.8-27b',
        providerLabel: 'LM Studio',
        quantization: 'Q4_K_M',
        contextLength: 32768,
      },
      {
        key: 'gpu:gpu-only-embed',
        name: 'gpu-only-embed',
        providerLabel: 'GPU reported',
      },
    ]);
    expect(vm.sessions.totalOpencodeSessions).toBe(2);
    expect(vm.sessions.activeOpencodeSessions).toBe(1);
    expect(vm.sessions.activeOpenbotTasks).toBe(1);
    expect(vm.sessions.activeItems.map((s) => s.id)).toEqual(['sess-1', 'task-1']);
  });

  it('overrides cached healthy telemetry with STALE, OFFLINE, REVOKED, or AUTH ERROR when lifecycle is not live', () => {
    const bundle = makeLiveBundle();
    const cases: { phase: LocalAiLifecycleState['phase']; badge: string; tone: 'warning' | 'danger' }[] = [
      { phase: 'stale', badge: 'STALE', tone: 'warning' },
      { phase: 'reconnecting', badge: 'STALE', tone: 'warning' },
      { phase: 'offline', badge: 'OFFLINE', tone: 'danger' },
      { phase: 'revoked', badge: 'REVOKED', tone: 'danger' },
      { phase: 'auth_error', badge: 'AUTH ERROR', tone: 'danger' },
    ];

    for (const c of cases) {
      const vm = deriveLocalAiDashboard({
        bundle,
        lifecycle: { phase: c.phase, consecutiveFailures: 2, lastSuccessAt: Date.parse('2026-12-08T15:00:00.000Z') },
      });
      expect(vm.healthBadge).toBe(c.badge);
      expect(vm.healthTone).toBe(c.tone);
      expect(vm.isLive).toBe(false);
      expect(vm.isStaleOrOffline).toBe(true);
      expect(vm.staleOrOfflineMessage).toBeTruthy();
      expect(vm.lastReportedAt).toBe('2026-12-08T15:00:00.000Z');
    }
  });

  it('handles degraded telemetry and missing or zero totals safely without NaN', () => {
    const bundle = makeLiveBundle({
      telemetry: {
        collectedAt: '2026-12-08T15:01:00.000Z',
        health: 'degraded',
        ramUsedMb: 1024,
        ramTotalMb: 0,
        gpus: [],
        aggregateVramUsedMb: 0,
        aggregateVramTotalMb: 0,
      },
      providers: [],
      opencodeSessions: [],
      openbotStatus: { connected: false, mode: 'offline', activeTasks: [] },
    });

    const vm = deriveLocalAiDashboard({
      bundle,
      lifecycle: { phase: 'live', consecutiveFailures: 0 },
    });

    expect(vm.healthBadge).toBe('DEGRADED');
    expect(vm.healthTone).toBe('warning');
    expect(vm.isLive).toBe(true);
    expect(vm.ramRatio).toBeUndefined();
    expect(vm.aggregateVramRatio).toBeUndefined();
  });
});