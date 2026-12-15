import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const packs = JSON.parse(readFileSync(new URL('../../src/core/ai/model-packs.json', import.meta.url), 'utf8')) as
  typeof import('../../src/core/ai/model-packs.json');

async function markInstalled(page: import('@playwright/test').Page) {
  // Completion markers exercise the controls without large downloads.
  await page.evaluate(async (catalog) => {
    const runtime = await caches.open('taxidock-ai-runtime-ort-1.22-jsep');
    await runtime.put('/__taxidock-ai-runtime__/ort-1.22-jsep.wasm', new Response('complete'));
    for (const id of ['speech', 'translation'] as const) {
      const pack = catalog[id];
      const cache = await caches.open('taxidock-ai-pack-' + id + '-' + pack.revision);
      for (const file of Object.keys(pack.files)) {
        await cache.put('https://huggingface.co/' + pack.repo + '/resolve/' + pack.revision + '/' + file, new Response('complete'));
      }
    }
  }, packs);
}

test('models require explicit downloads and preserve offline phrase fallback across restart', async ({ page, context }) => {
  const modelRequests: string[] = [];
  page.on('request', (request) => {
    if (/huggingface|\.wasm(?:$|\?)/.test(request.url())) modelRequests.push(request.url());
  });
  await page.goto('/#/language');
  await page.getByRole('button', { name: 'Start conversation' }).click();
  await expect(page.getByText(/Install both local AI packs/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download pack' }).first()).toBeDisabled();
  await page.getByLabel('Passenger language').selectOption('el');
  await expect(page.getByText(/Select Albanian and English/)).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>((resolve) => {
      navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true });
    });
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Taxi phrasebook' })).toBeVisible();
  await page.getByRole('button', { name: 'Ku dëshironi të shkoni?' }).click();
  await expect(page.getByText('Πού θα θέλατε να πάτε;')).toBeVisible();
  expect(modelRequests).toEqual([]);
});

test('installed-pack controls handle microphone denial and deletion after restart', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => { throw new DOMException('Test permission denied', 'NotAllowedError'); },
    });
  });
  await page.goto('/#/language');
  await markInstalled(page);
  await page.reload();
  await page.getByRole('button', { name: 'Start conversation' }).click();
  await page.getByRole('button', { name: 'Start hands-free' }).click();
  await expect(page.getByText(/Microphone access was blocked/)).toBeVisible();
  await page.getByRole('button', { name: 'Delete speech pack' }).click();
  await expect(page.getByText(/Install both local AI packs/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Delete speech pack' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete translation pack' })).toBeVisible();
});

test('audio capture releases the track when installed model storage is damaged', async ({ page, context }) => {
  await context.grantPermissions(['microphone']);
  await page.addInitScript(() => {
    const media = navigator.mediaDevices;
    const capture = media.getUserMedia.bind(media);
    media.getUserMedia = async (...args) => {
      const stream = await capture(...args);
      const track = stream.getAudioTracks()[0];
      document.documentElement.dataset.testCapture = track.readyState;
      const stop = track.stop.bind(track);
      track.stop = () => { stop(); document.documentElement.dataset.testCapture = track.readyState; };
      return stream;
    };
  });
  await page.goto('/#/language');
  await markInstalled(page);
  await page.reload();
  await page.getByRole('button', { name: 'Start conversation' }).click();
  await page.getByRole('button', { name: 'Start hands-free' }).click();
  await expect(page.getByText(/The local models could not load/)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-test-capture', 'ended');
  await expect(page.getByRole('heading', { name: 'Taxi phrasebook' })).toBeVisible();
});
