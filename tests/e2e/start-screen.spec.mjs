import { expect, test } from '@playwright/test';

import { openReadyChat, resetScenario, seedOnboarding } from './helpers/flows.mjs';

// Startup lands on the chat screen with its tools. The panel in the middle of the
// empty chat opens the connected computer's files (list, read, attach) or explains
// what is missing.

test.beforeEach(async ({ page }, info) => {
  await seedOnboarding(page, info);
});

test('the empty chat panel browses folders, opens a file and attaches it to the chat', async ({ page, request }) => {
  await resetScenario(request, 'happy-path');
  await page.setViewportSize({ width: 390, height: 844 });
  await openReadyChat(page);
  await expect(page.getByTestId('start-panel')).toBeVisible();
  await expect(page.getByTestId('chat-settings-button')).toBeVisible();

  await page.getByTestId('start-panel-browse-files').click();
  await expect(page.getByTestId('project-files-sheet')).toBeVisible();
  await page.getByTestId('project-entry-src').click();
  await expect(page.getByTestId('project-entry-src/demo.ts')).toBeVisible();
  await page.getByTestId('project-entry-src/demo.ts').click();
  await expect(page.getByText('export const demo')).toBeVisible();
  await page.getByTestId('project-file-attach-button').click();

  await expect(page.getByTestId('project-files-sheet')).toHaveCount(0);
  await expect(page.getByTestId('attachment-tile')).toHaveCount(1);
  await expect(page.getByText('Attached demo.ts')).toBeVisible();
});

test('tapping the panel title also opens the files, and the gear opens Settings', async ({ page, request }) => {
  await resetScenario(request, 'happy-path');
  await page.setViewportSize({ width: 390, height: 844 });
  await openReadyChat(page);
  await page.getByTestId('start-panel-header').click();
  await expect(page.getByTestId('project-files-sheet')).toBeVisible();
  await page.getByTestId('project-files-close').click();
  await expect(page.getByTestId('project-files-sheet')).toHaveCount(0);

  await page.getByTestId('chat-settings-button').click();
  await expect(page).toHaveURL(/\/settings/);
});

test('without a connected server the panel shows a connect state and the chat tools stay available', async ({ page }) => {
  await page.addInitScript(() => {
    globalThis.localStorage.setItem('opencode-mobile.settings', JSON.stringify({ serverUrl: 'http://127.0.0.1:1', username: '', directory: '' }));
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('start-panel')).toContainText('Not connected to your computer', { timeout: 30_000 });
  await expect(page.getByPlaceholder('Ask anything...')).toBeVisible();
  await expect(page.getByTestId('chat-settings-button')).toBeVisible();
  await expect(page.getByTestId('start-panel-reconnect')).toBeVisible();
  await expect(page.getByTestId('start-panel-browse-files')).toBeDisabled();
});
