import { expect, test } from '@playwright/test';
import QRCode from 'qrcode';

test('driver routes, layouts and honest capability states', async ({ page, baseURL }, testInfo) => {
  const errors: string[] = [];
  const thirdParty: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== baseURL) thirdParty.push(request.url());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: testInfo.outputPath('home.png'), fullPage: true });
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await nav.getByRole('link', { name: 'Radar' }).click();
  await expect(page.getByRole('heading', { name: 'Taxi Radar' })).toBeVisible();
  await expect(page.getByText('No source update')).toHaveCount(6);
  await page.getByRole('button', { name: 'Check sources' }).click();
  await expect(page.getByText('Unconfigured', { exact: true })).toHaveCount(6);
  await nav.getByRole('link', { name: 'Profile' }).click();
  await page.getByRole('link', { name: 'Capability diagnostics' }).click();
  for (const label of ['Working', 'Experimental', 'Requires device testing', 'Requires backend configuration', 'Planned', 'Unsupported']) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  }
  await nav.getByRole('link', { name: 'Home' }).click();
  const driving = page.getByRole('switch', { name: 'Driving Mode' });
  await driving.click();
  await expect(driving).toBeChecked();
  await expect(page.getByRole('heading', { name: 'Quick access' })).toHaveCount(0);
  await nav.getByRole('link', { name: 'Language' }).click();
  await expect(page.getByRole('heading', { name: 'Driving Mode is on' })).toBeVisible();
  await page.getByRole('button', { name: 'I’m parked' }).click();
  await expect(page.getByRole('heading', { name: 'Language Assistant' })).toBeVisible();
  expect(errors).toEqual([]);
  expect(thirdParty).toEqual([]);
});

test('offline production reload and phrase worker', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Offline', { exact: true }).first()).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Language' }).click();
  await page.getByRole('button', { name: 'Ku dëshironi të shkoni?' }).click();
  await expect(page.getByText('Where would you like to go?')).toBeVisible();
  await page.getByRole('button', { name: 'Payments' }).click();
  await expect(page.getByRole('button', { name: 'Dëshironi një faturë?' })).toBeVisible();
  await page.getByRole('button', { name: 'Start conversation' }).click();
  await page.getByLabel('Transcript or typed phrase').fill('Ku dëshironi të shkoni');
  await page.getByRole('button', { name: 'Look up phrase' }).click();
  await expect(page.getByText('Where would you like to go?')).toBeVisible();
  await page.getByLabel('Transcript or typed phrase').fill('Arbitrary sentence');
  await page.getByRole('button', { name: 'Look up phrase' }).click();
  await expect(page.getByText(/No matching offline phrase/)).toBeVisible();
  await page.getByRole('button', { name: 'End session' }).click();
  await expect(page.getByLabel('Transcript or typed phrase')).toHaveCount(0);
});

test('QR content, localized passenger preview and privacy control', async ({ page }) => {
  await page.goto('/#/passenger');
  await page.getByRole('button', { name: 'Generate QR code' }).click();
  const preview = page.getByRole('link', { name: 'Open preview' });
  const link = (await preview.getAttribute('href'))!;
  expect(link).toMatch(/#\/ride\/[a-f0-9]{48}$/);
  const expected = await QRCode.toDataURL(link, { width: 288, margin: 4, errorCorrectionLevel: 'M' });
  const image = page.getByRole('img', { name: 'Passenger connection QR code' });
  // Node and Chromium PNG compression differ. Compare decoded pixels in the browser.
  await expect(image).toBeVisible();
  const equal = await image.evaluate(async (actual, encoded) => {
    const reference = new Image();
    reference.src = encoded;
    await reference.decode();
    const pixels = (source: HTMLImageElement) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 288;
      const context = canvas.getContext('2d')!;
      context.drawImage(source, 0, 0);
      return context.getImageData(0, 0, 288, 288).data;
    };
    await (actual as HTMLImageElement).decode();
    const sample = pixels(reference);
    return pixels(actual as HTMLImageElement).every((value, index) => value === sample[index]);
  }, expected);
  expect(equal).toBe(true);
  const popupWait = page.waitForEvent('popup');
  await preview.click();
  const popup = await popupWait;
  await expect(popup.getByText(/Cross-device communication is unavailable/)).toBeVisible();
  await popup.getByLabel('Language', { exact: true }).selectOption('it');
  await expect(popup.getByLabel('Destinazione')).toBeVisible();
  await popup.getByLabel('Destinazione').fill('Tirana');
  await expect(popup.getByRole('button', { name: /send/i })).toHaveCount(0);
  await popup.close();
  await page.getByRole('button', { name: 'Generate new QR' }).click();
  await expect(preview).not.toHaveAttribute('href', link);
  await page.getByRole('checkbox', { name: 'Enable passenger QR sharing' }).uncheck();
  await expect(image).toHaveCount(0);
  await page.goto('/#/ride/invalid');
  await expect(page.getByRole('heading', { name: 'Invalid passenger link' })).toBeVisible();
});

test('settings survive reload and local data can be deleted', async ({ page }) => {
  await page.goto('/#/profile');
  await page.getByLabel('Driver name').fill('Arta');
  await page.getByRole('button', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect.poll(() => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('taxidock', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<string>((resolve) => {
        const request = db.transaction('preferences').objectStore('preferences').get('settings');
        request.onsuccess = () => resolve(request.result?.theme);
      });
    } finally { db.close(); }
  })).toBe('light');
  await page.reload();
  await expect(page.getByLabel('Driver name')).toHaveValue('Arta');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Delete local data' }).click();
  await page.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(page.getByRole('button', { name: 'Delete local data' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Driver name')).toHaveValue('');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('copilot handles unavailable speech and unsupported commands', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'SpeechRecognition', { value: undefined }));
  await page.goto('/#/voice');
  await expect(page.getByRole('button', { name: 'Start listening' })).toBeDisabled();
  await page.getByLabel('Allow microphone use for this visit').check();
  await page.getByRole('button', { name: 'Start listening' }).click();
  await expect(page.getByText(/On-device speech recognition is unavailable/)).toBeVisible();
  const command = page.getByLabel('Type a command');
  await command.fill('Find a charging station');
  await page.getByRole('button', { name: 'Run command' }).click();
  await expect(page.getByText(/requires an authorized Radar provider/)).toBeVisible();
  await command.fill('Start a conversation session');
  await page.getByRole('button', { name: 'Run command' }).click();
  await expect(page.getByLabel('Transcript or typed phrase')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Start conversation' }).click();
  await expect(page.getByLabel('Allow microphone use for this visit')).not.toBeChecked();
});

test('local speech requires consent and stops on tool exit', async ({ page }) => {
  await page.addInitScript(() => {
    const state = document.documentElement;
    class TestRecognition {
      static async available() { return 'available'; }
      processLocally = false;
      onspeechstart?: () => void;
      onend?: () => void;
      start() {
        document.documentElement.dataset.testMic = this.processLocally ? 'local' : 'network';
        this.onspeechstart?.();
      }
      abort() {
        document.documentElement.dataset.testMic = 'stopped';
        this.onend?.();
      }
    }
    if (state) state.dataset.testMic = 'idle';
    Object.defineProperty(window, 'SpeechRecognition', { value: TestRecognition });
  });
  await page.goto('/#/voice');
  const html = page.locator('html');
  await expect(page.getByRole('button', { name: 'Start listening' })).toBeDisabled();
  await page.getByLabel('Allow microphone use for this visit').check();
  await page.getByRole('button', { name: 'Start listening' }).click();
  await expect(html).toHaveAttribute('data-test-mic', 'local');
  await expect(page.getByText(/Speech detected/)).toBeVisible();
  await page.getByRole('button', { name: 'Stop listening' }).click();
  await expect(html).toHaveAttribute('data-test-mic', 'stopped');
  await page.getByRole('button', { name: 'Start listening' }).click();
  await expect(html).toHaveAttribute('data-test-mic', 'local');
  await page.getByRole('navigation').getByRole('link', { name: 'Home' }).click();
  await expect(html).toHaveAttribute('data-test-mic', 'stopped');
});
