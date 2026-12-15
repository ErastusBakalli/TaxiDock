import type { Language } from '../phrases';
import type { PackId } from './packs';

export type Engine = 'wasm' | 'webgpu';
export type AiAction =
  | { type: 'load'; packs: PackId[]; engine: Engine }
  | { type: 'speech'; audio: Float32Array; engine: Engine; language?: Language }
  | { type: 'translation'; text: string; from: Language; to: Language; engine: Engine };
export type SpeechResult = { text: string; language: Language | null; match: number | null };
export type WorkerResponse = { id: number; result?: SpeechResult | string | true; error?: string };
