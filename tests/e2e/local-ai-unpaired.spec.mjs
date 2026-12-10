import { expect, test } from '@playwright/test';

import { goToTab } from './helpers/flows.mjs';

// Issue #27: an unpaired Local AI surface may render its static fixture preview,
// but must never present remote live data or let a pairing-protected mutation
// leave the device. The fake gateway serves no /v1/local-ai/* or /v1/agents/*
// routes, so every interception below answers explicitly and records the call;
// the mutation guards are asserted by observing that no request ever fires.
// Changes in this file require explicit human validation.

const GATEWAY_READS = [
  '**/v1/local-ai/status**',
  '**/v1/local-ai/providers**',
  '**/v1/local-ai/telemetry**',
  '**/v1/local-ai/models/**',
  '**/v1/agents/**',
];
const GATEWAY_MUTATIONS = [
  '**/v1/local-ai/providers/*/models/load',
  '**/v1/local-ai/providers/*/models/unload',
  '**/v1/local-ai/providers/*/models/pull',
  '**/v1/local-ai/operations/**',
  '**/v1/local-ai/agents/**',
  '**/v1/agents/opencode/tasks**',
  '**/v1/agents/openbot/tasks**',
];

function record(requests, entry) {
  requests.push(entry);
}

async function blockGatewayRequests(page, requests) {
  for (const pattern of [...GATEWAY_READS, ...GATEWAY_MUTATIONS]) {
    await page.route(pattern, async (route) => {
      const request = route.request();
      record(requests, { method: request.method(), url: request.url() });
      await route.fulfill({ status: 401, headers: { 'access-control-allow-origin': '*' }, json: { error: 'Pair with Agent Link Companion before requesting gateway data.' } });
    });
  }
}

async function openLocalAiScreen(page) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByPlaceholder('Ask anything...')).toBeVisible({ timeout: 30_000 });
  await goToTab(page, 'local-ai');
  await expect(page.getByTestId('local-ai-screen')).toBeVisible();
  await expect(page.getByTestId('local-ai-status-pill')).toContainText('UNPAIRED PREVIEW');
  await expect(page.getByTestId('local-ai-state-banner')).toContainText('Offline Fixture Preview');
}

async function openRemoteGatewayCard(page) {
  // The collapsible card wrapper is always mounted; only its body toggles.
  // The header toggle carries the `local-ai-remote-settings-card-toggle`
  // testID (LocalAiCollapsibleCard appends `-toggle`). The token field is
  // located by its placeholder once the card is expanded.
  const toggle = page.getByTestId('local-ai-remote-settings-card-toggle');
  const tokenInput = page.getByPlaceholder('Paste scoped device token…');
  await expect(toggle).toBeVisible();
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (await tokenInput.isVisible().catch(() => false)) return;
    await toggle.click();
    await page.waitForTimeout(250);
  }
  await expect(tokenInput).toBeVisible();
}

test('unpaired Local AI shows the static fixture preview, never fetches remote live data, and blocks pairing-protected mutations', async ({ page }) => {
  await page.addInitScript(() => {
    globalThis.localStorage.setItem('opencode-mobile.onboarding-version', JSON.stringify({ version: 1 }));
  });

  const gatewayRequests = [];
  await blockGatewayRequests(page, gatewayRequests);
  await openLocalAiScreen(page);

  // Static preview only: no fabricated telemetry, no remote sessions or tasks.
  await expect(page.getByText('No live hardware telemetry reported yet')).toBeVisible();
  await expect(page.getByTestId('local-ai-gpu-0')).toHaveCount(0);
  await expect(page.getByTestId('local-ai-active-models')).toHaveCount(0);
  await expect(page.getByTestId('local-ai-active-sessions')).toHaveCount(0);

  // No pairing-protected control may be enabled: model Load/Unload, download
  // Pause/Cancel, and the scoped-task submit button are all gated off.
  await expect(page.getByTestId('local-ai-submit-task')).toBeDisabled();
  const actionButtons = page.getByRole('button', { name: /^(Load|Unload|Pause|Cancel)$/ });
  const actionCount = await actionButtons.count();
  for (let index = 0; index < actionCount; index += 1) {
    await expect(actionButtons.nth(index)).toBeDisabled();
  }

  // Storing a device token leaves the unpaired preview by design (see
  // providers/local-ai-provider.tsx: isPaired = url && token). The fake gateway
  // serves no /v1/local-ai/* routes, so the intercepted 401 must surface as a
  // failure state rather than fabricated live data.
  await openRemoteGatewayCard(page);
  await page.getByPlaceholder('Paste scoped device token…').fill('fake-device-token');
  await page.getByRole('button', { name: 'Store Token' }).click();
  await page.getByTestId('local-ai-refresh-btn').click();
  await page.waitForTimeout(2_000);
  await expect(page.getByTestId('local-ai-status-pill')).not.toContainText('UNPAIRED PREVIEW');
  expect(gatewayRequests, `unexpected gateway traffic: ${JSON.stringify(gatewayRequests)}`).toHaveLength(0);

  // The failed refresh must not fabricate live readings or queue a mutation.
  await expect(page.getByTestId('local-ai-gpu-0')).toHaveCount(0);
  await expect(page.getByTestId('local-ai-active-models')).toHaveCount(0);
  await expect(page.getByTestId('local-ai-active-sessions')).toHaveCount(0);
  expect(gatewayRequests.filter((entry) => entry.method !== 'GET')).toHaveLength(0);
});