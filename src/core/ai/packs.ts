import definitions from './model-packs.json';
import wasmURL from '../../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm?url';

export const packs = definitions;
export type PackId = keyof typeof packs;
export const packIds = ['speech', 'translation'] as const;
export type InstalledPackId = (typeof packIds)[number];
export const benchmarkPackIds = Object.keys(packs) as PackId[];
export const runtimeBytes = 21596019;
const runtimeCache = 'taxidock-ai-runtime-ort-1.22-jsep';
const prefix = 'taxidock-ai-pack-';
const runtimeKey = '/__taxidock-ai-runtime__/ort-1.22-jsep.wasm';
const partSize = 8 * 1024 * 1024;
const packCache = (id: PackId) => prefix + id + '-' + packs[id].revision;
export const packSize = (id: PackId) => Object.values(packs[id].files).reduce((sum, size) => sum + size, 0);
export const modelURL = (id: PackId, path: string) =>
  'https://huggingface.co/' + packs[id].repo + '/resolve/' + packs[id].revision + '/' + path;

export async function packBytesOnDevice(id: PackId) {
  if (!(await caches.has(packCache(id)))) return 0;
  const cache = await caches.open(packCache(id));
  let installed = 0;
  for (const [name, bytes] of Object.entries(packs[id].files)) {
    if (await cache.match(modelURL(id, name))) installed += bytes;
  }
  return installed;
}

export async function getCachedRuntime() {
  if (!(await caches.has(runtimeCache))) return undefined;
  return readFile(await caches.open(runtimeCache), runtimeKey, runtimeBytes);
}

async function hasCachedRuntime() {
  if (!(await caches.has(runtimeCache))) return false;
  return !!(await (await caches.open(runtimeCache)).match(runtimeKey));
}

export async function getCachedModel(url: string) {
  const id = (import.meta.env.MODE === 'benchmark' ? benchmarkPackIds : packIds).find((item) => url.startsWith(modelURL(item, '')));
  if (!id || !(await caches.has(packCache(id)))) return undefined;
  const path = url.slice(modelURL(id, '').length);
  const size = (packs[id].files as Record<string, number>)[path];
  if (!size) return undefined;
  return readFile(await caches.open(packCache(id)), url, size);
}

export async function inspectPacks() {
  const [speech, translation, runtime, cacheNames, estimate] = await Promise.all([
    packBytesOnDevice('speech'), packBytesOnDevice('translation'), hasCachedRuntime(),
    caches.keys(), navigator.storage?.estimate?.().catch(() => undefined),
  ]);
  return {
    installed: { speech, translation }, runtime,
    retained: { speech: cacheNames.includes(packCache('speech')), translation: cacheNames.includes(packCache('translation')) },
    olderVersions: cacheNames.filter((name) => name.startsWith(prefix) && !packIds.some((id) => name === packCache(id))).length,
    estimate,
  };
}

export type PackStatus = Awaited<ReturnType<typeof inspectPacks>>;
export type DownloadProgress = { received: number; total: number };
export type AssetSource = (id: PackId, path: string) => string;

const partKey = (key: string, index: number) => key + '?taxidock-part=' + index;
async function readFile(cache: Cache, key: string, size: number) {
  if (!(await cache.match(key))) return undefined;
  let index = 0;
  const parts = Math.ceil(size / partSize);
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (index >= parts) { controller.close(); return; }
      const part = await cache.match(partKey(key, index));
      if (!part) throw new Error('A cached model file was incomplete. Delete and reinstall the affected model pack.');
      index++;
      controller.enqueue(new Uint8Array(await part.arrayBuffer()));
    },
  }, { highWaterMark: 0 });
  return new Response(stream, { headers: { 'Content-Length': String(size) } });
}

async function storeFile(cache: Cache, key: string, url: string, size: number, signal: AbortSignal, step: (bytes: number) => void) {
  const response = await fetch(url, { signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok || !response.body) throw new Error('Download failed (HTTP ' + response.status + '). Try again on Wi-Fi.');
  let received = 0;
  let index = 0;
  let offset = 0;
  let part = new Uint8Array(Math.min(size, partSize));
  const reader = response.body.getReader();
  try {
    while (true) {
      signal.throwIfAborted();
      const { value: chunk, done } = await reader.read();
      if (done) break;
      received += chunk.byteLength;
      if (received > size) throw new Error('The download exceeded the pinned file size.');
      step(chunk.byteLength);
      let position = 0;
      while (position < chunk.length) {
        const count = Math.min(part.length - offset, chunk.length - position);
        part.set(chunk.subarray(position, position + count), offset);
        offset += count;
        position += count;
        if (offset === part.length) {
          await cache.put(partKey(key, index++), new Response(part));
          part = new Uint8Array(Math.min(partSize, Math.max(0, size - index * partSize)));
          offset = 0;
        }
      }
    }
    if (received !== size) throw new Error('The model file was incomplete. Try the download again.');
    signal.throwIfAborted();
    await cache.put(key, new Response('complete'));
  } catch (error) {
    throw new Error('Could not store ' + new URL(key, self.location.origin).pathname.split('/').at(-1) + '. ' +
      (error instanceof Error ? error.message : 'Try the download again.'), { cause: error });
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export async function installPack(id: PackId, signal: AbortSignal, update: (progress: DownloadProgress) => void, source: AssetSource = modelURL) {
  if (id === 'speechTiny' && import.meta.env.MODE !== 'benchmark') throw new Error('This model is only available in the benchmark.');
  const cache = await caches.open(packCache(id));
  const files = Object.entries(packs[id].files);
  const runtimeNeeded = !(await hasCachedRuntime());
  let received = await packBytesOnDevice(id);
  const total = packSize(id) + (runtimeNeeded ? runtimeBytes : 0);
  const step = (bytes: number) => {
    received += bytes;
    update({ received, total });
  };
  step(0);
  const estimate = await navigator.storage?.estimate?.().catch(() => undefined);
  if (estimate?.quota !== undefined && estimate.usage !== undefined && estimate.quota - estimate.usage < total - received) {
    throw new Error('Browser storage is too low for this download. Free space or use the phrasebook.');
  }
  if (runtimeNeeded) {
    await storeFile(await caches.open(runtimeCache), runtimeKey, wasmURL, runtimeBytes, signal, step);
  }
  for (const [name, size] of files) {
    signal.throwIfAborted();
    const key = modelURL(id, name);
    if (!(await cache.match(key))) await storeFile(cache, key, source(id, name), size, signal, step);
  }
  update({ received: total, total });
}

export async function removeModelPacks(id?: PackId) {
  const names = await caches.keys();
  const old = (name: string) => name.startsWith(prefix) && !packIds.some((item) => name === packCache(item));
  const selected = id ? [packCache(id)] : names.filter((name) => name.startsWith(prefix) || name === runtimeCache);
  await Promise.all(selected.map((name) => caches.delete(name)));
  if (id && !names.some((name) => old(name) || (name.startsWith(prefix) && name !== packCache(id)))) {
    await caches.delete(runtimeCache);
  }
}

export async function removeOldVersions() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(prefix) && !packIds.some((id) => name === packCache(id)))
    .map((name) => caches.delete(name)));
}
