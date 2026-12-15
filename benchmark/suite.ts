import { registerSW } from 'virtual:pwa-register';
import fixtures from './fixtures.json';
import { createInferenceClient } from '../src/core/ai/client';
import { benchmarkPackIds, inspectPacks, installPack, packs, type PackId } from '../src/core/ai/packs';
import { createVad } from '../src/core/ai/vad';
import type { Engine } from '../src/core/ai/protocol';
import type { Language } from '../src/core/phrases';

registerSW({ immediate: true });
const normalized = (text: string) => text.trim().normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function wordErrorRate(output: string, reference: string) {
  const actual = normalized(output).split(' ').filter(Boolean);
  const expected = normalized(reference).split(' ');
  let previous = actual.map((_, index) => index + 1);
  previous.unshift(0);
  for (const [row, token] of expected.entries()) {
    const next = [row + 1];
    actual.forEach((word, column) => {
      next.push(Math.min(next[column] + 1, previous[column + 1] + 1, previous[column] + Number(word !== token)));
    });
    previous = next;
  }
  return previous[actual.length] / expected.length;
}

function characterFScore(output: string, reference: string) {
  const grams = (text: string, width: number) => {
    const clean = normalized(text).replaceAll(' ', '');
    const counts = new Map<string, number>();
    for (let index = 0; index + width <= clean.length; index++) {
      const gram = clean.slice(index, index + width);
      counts.set(gram, (counts.get(gram) ?? 0) + 1);
    }
    return counts;
  };
  let totals = { precision: 0, recall: 0, orders: 0 };
  for (let width = 1; width <= 6; width++) {
    const predicted = grams(output, width);
    const wanted = grams(reference, width);
    if (!predicted.size || !wanted.size) continue;
    const sum = (map: Map<string, number>) => Array.from(map.values()).reduce((a, b) => a + b, 0);
    const hits = Array.from(predicted).reduce((count, [gram, n]) => count + Math.min(wanted.get(gram) ?? 0, n), 0);
    totals = { precision: totals.precision + hits / sum(predicted), recall: totals.recall + hits / sum(wanted), orders: totals.orders + 1 };
  }
  const { precision, recall, orders } = totals;
  return precision && recall ? (5 * precision * recall / (4 * precision + recall)) / orders : 0;
}

const samples = new Map<string, Float32Array>();
let client: ReturnType<typeof createInferenceClient> | undefined;
const memory = async () => {
  const probe = performance as Performance & { measureUserAgentSpecificMemory?: () => Promise<{ bytes: number }> };
  return (await probe.measureUserAgentSpecificMemory?.().catch(() => undefined))?.bytes ?? null;
};

const api = {
  async prepare(ids: PackId[], download: 'staged' | 'upstream') {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
    }
    const installation = [];
    for (const id of ids) {
      let transfer = { received: 0, total: 0 };
      const start = performance.now();
      await installPack(id, new AbortController().signal, (value) => { transfer = value; },
        download === 'upstream' ? undefined : (kind, file) => '/__benchmark_assets__/models/' + kind + '/' + packs[kind].revision + '/' + file);
      installation.push({ id, ...transfer, ms: Math.round(performance.now() - start) });
    }
    return { installation, storage: await inspectPacks(), userAgent: navigator.userAgent, webgpu: 'gpu' in navigator };
  },
  async loadSamples(piper = false) {
    const context = new OfflineAudioContext(1, 16000, 16000);
    for (const item of fixtures.speech) {
      const folder = piper && item.language === 'sq' ? 'audio-piper' : 'audio';
      const response = await fetch('/__benchmark_assets__/' + folder + '/' + item.id + '.wav', { cache: 'no-store' });
      if (!response.ok) throw new Error('Missing synthetic sample ' + item.id + '. Generate the speech fixtures first.');
      const decoded = await context.decodeAudioData(await response.arrayBuffer());
      samples.set(item.id, decoded.getChannelData(0));
    }
  },
  async load(engine: Engine, id: PackId) {
    client ??= createInferenceClient(engine);
    const start = performance.now();
    await client.load([id]);
    return Math.round(performance.now() - start);
  },
  async loadBoth(engine: Engine) {
    client = createInferenceClient(engine);
    const start = performance.now();
    await client.load(['speech', 'translation']);
    return Math.round(performance.now() - start);
  },
  async conversationTurn() {
    const id = 'en-luggage';
    const sample = samples.get(id);
    if (!sample || !client) throw new Error('Load the models and benchmark audio first.');
    const vad = createVad();
    const silence = new Float32Array(320);
    for (let i = 0; i < 14; i++) vad.add(silence);
    let captured: Float32Array | undefined;
    for (let i = 0; i < sample.length; i += 320) {
      const frame = new Float32Array(320);
      frame.set(sample.subarray(i, i + 320));
      captured ??= vad.add(frame).utterance;
    }
    for (let i = 0; i < 34; i++) captured ??= vad.add(silence).utterance;
    if (!captured) throw new Error('Voice activity detector did not produce a turn.');
    const started = performance.now();
    const speech = await client.transcribe(captured, 'en');
    const translation = await client.translate(speech.text, 'en', 'sq');
    return { id, ...speech, translation, ms: Math.round(performance.now() - started) };
  },
  async speech(id: string, forced?: Language) {
    const sample = samples.get(id);
    const reference = fixtures.speech.find((item) => item.id === id);
    if (!client || !sample || !reference) throw new Error('Benchmark sample or model not initialized.');
    const start = performance.now();
    const result = await client.transcribe(sample.slice(), forced);
    return { id, forced, expectedLanguage: reference.language, reference: reference.text, condition: reference.condition, ...result,
      ms: Math.round(performance.now() - start), wordErrorRate: wordErrorRate(result.text, reference.text) };
  },
  async translate(index: number) {
    const test = fixtures.translations[index];
    if (!test || !client) throw new Error('Benchmark translation or model not initialized.');
    const start = performance.now();
    const text = await client.translate(test.source, test.from as Language, test.to as Language);
    return { ...test, text, ms: Math.round(performance.now() - start), chrF2: characterFScore(text, test.reference) };
  },
  memory,
  stop() { client?.stop(); client = undefined; },
  cases: { speech: fixtures.speech, translations: fixtures.translations, packs: benchmarkPackIds },
};

Object.assign(window, { taxidockBenchmark: api });
