import { env, pipeline, Tensor, type AutomaticSpeechRecognitionPipeline, type TranslationPipeline } from '@huggingface/transformers';
import runtimeModule from '../../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs?url';
import { languages, type Language } from '../phrases';
import { getCachedModel, getCachedRuntime, packs, type PackId } from './packs';
import type { AiAction, Engine, SpeechResult, WorkerResponse } from './protocol';

env.allowLocalModels = true;
env.allowRemoteModels = false;
env.useBrowserCache = false;
env.useCustomCache = true;
env.customCache = {
  match: (key: string) => getCachedModel(key),
  async put() { /* Only the explicit model installer writes assets. */ },
};
// Transformers may probe for optional files. Model lookup stays inside this worker's cache.
self.fetch = async () => new Response(null, { status: 404 });

let runtime: Promise<void> | undefined;
function prepareRuntime() {
  runtime ??= (async () => {
    const asset = await getCachedRuntime();
    const wasm = env.backends.onnx?.wasm;
    if (!asset || !wasm) throw new Error('The local inference runtime is missing. Install a model pack while parked.');
    wasm.numThreads = 1;
    wasm.proxy = false;
    wasm.wasmPaths = { mjs: new URL(runtimeModule, self.location.origin).href };
    wasm.wasmBinary = new Uint8Array(await asset.arrayBuffer());
  })();
  return runtime;
}

let speech: Promise<AutomaticSpeechRecognitionPipeline> | undefined;
let translation: Promise<TranslationPipeline> | undefined;
let activeEngine: Engine | undefined;
let activeSpeech: Exclude<PackId, 'translation'> | undefined;
type LoaderOptions = { device: Engine; dtype: 'q8'; local_files_only: true; revision: string };
const loadPipeline = pipeline as unknown as {
  (task: 'automatic-speech-recognition', model: string, options: LoaderOptions): Promise<AutomaticSpeechRecognitionPipeline>;
  (task: 'translation', model: string, options: LoaderOptions): Promise<TranslationPipeline>;
};
async function load(engine: Engine, requested: PackId[]) {
  if (activeEngine && activeEngine !== engine) throw new Error('Restart the worker to switch inference engines.');
  activeEngine = engine;
  await prepareRuntime();
  const options = { device: engine, dtype: 'q8', local_files_only: true } as const;
  for (const id of requested) {
    const pack = packs[id];
    if (id !== 'translation') {
      if (activeSpeech && activeSpeech !== id) throw new Error('Restart the worker to switch speech models.');
      activeSpeech = id;
      speech ??= loadPipeline('automatic-speech-recognition', pack.repo, { ...options, revision: pack.revision });
      await speech;
    } else {
      translation ??= loadPipeline('translation', pack.repo, { ...options, revision: pack.revision });
      await translation;
    }
  }
}

async function recognize(asr: AutomaticSpeechRecognitionPipeline, audio: Float32Array, language?: Language): Promise<SpeechResult> {
  let match: number | null = null;
  if (!language) {
    const { input_features } = await asr.processor(audio);
    const generation = asr.model.generation_config as
      { decoder_start_token_id?: number; lang_to_id?: Record<string, number> } | null;
    if (!generation?.decoder_start_token_id || !generation.lang_to_id) throw new Error('This speech model does not support language detection.');
    const first = new Tensor('int64', [BigInt(generation.decoder_start_token_id)], [1, 1]);
    const result = await asr.model({ input_features, decoder_input_ids: first });
    const scores = (result.logits as Tensor).data as Float32Array;
    const ranked = Object.entries(generation.lang_to_id).map(([token, id]) => ({ code: token.slice(2, -2), score: scores[id] }))
      .sort((left, right) => right.score - left.score);
    const best = ranked[0];
    if (!best || !Object.hasOwn(languages, best.code)) return { text: '', language: null, match: null };
    match = 1 / ranked.reduce((sum, token) => sum + Math.exp(token.score - best.score), 0);
    language = best.code as Language;
  }
  const result = await asr(audio, { language, task: 'transcribe', max_new_tokens: 64, do_sample: false });
  return { text: (Array.isArray(result) ? result[0].text : result.text).trim(), language, match };
}

async function run(action: AiAction): Promise<WorkerResponse['result']> {
  if (action.type === 'load') {
    await load(action.engine, action.packs);
    return true;
  }
  await load(action.engine, [action.type === 'speech' ? activeSpeech ?? 'speech' : 'translation']);
  if (action.type === 'speech') return recognize((await speech)!, action.audio, action.language);
  const options = {
    src_lang: action.from, tgt_lang: action.to, num_beams: 1, max_new_tokens: 100, do_sample: false,
  };
  const translate = (await translation)! as unknown as (text: string, generation: typeof options) => Promise<{ translation_text: string }[]>;
  const [result] = await translate(action.text, options);
  return result.translation_text.trim();
}

self.onmessage = ({ data }: MessageEvent<{ id: number; action: AiAction }>) => {
  void run(data.action).then((result) => self.postMessage({ id: data.id, result }),
    (error: unknown) => self.postMessage({ id: data.id, error: error instanceof Error ? error.message : String(error) }));
};
