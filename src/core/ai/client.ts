import type { Language } from '../phrases';
import type { PackId } from './packs';
import type { AiAction, Engine, SpeechResult, WorkerResponse } from './protocol';

export function createInferenceClient(engine: Engine = 'wasm') {
  const worker = new Worker(new URL('./inference.worker.ts', import.meta.url), { type: 'module' });
  let sequence = 0;
  let closed = false;
  const pending = new Map<number, { resolve(value: WorkerResponse['result']): void; reject(error: Error): void }>();
  function stop(reason = 'Local inference stopped.') {
    if (closed) return;
    closed = true;
    worker.terminate();
    for (const request of pending.values()) request.reject(new Error(reason));
    pending.clear();
  }
  worker.onerror = () => stop('The local inference worker stopped. Try again or use the offline phrasebook.');
  worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
    const request = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) request?.reject(new Error(data.error));
    else request?.resolve(data.result);
  };
  async function send(action: AiAction, transfers: Transferable[] = []) {
    if (closed) throw new Error('Local inference is stopped.');
    const id = ++sequence;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      return await new Promise<WorkerResponse['result']>((resolve, reject) => {
        pending.set(id, { resolve, reject });
        timeout = setTimeout(() => stop('Local inference timed out. Use the offline phrasebook or restart the session.'), 90000);
        worker.postMessage({ id, action }, transfers);
      });
    } finally {
      clearTimeout(timeout);
      pending.delete(id);
    }
  }
  return {
    async load(packs: PackId[]) { await send({ type: 'load', packs, engine }); },
    async transcribe(audio: Float32Array, language?: Language) {
      return await send({ type: 'speech', audio, engine, language }, [audio.buffer]) as SpeechResult;
    },
    async translate(text: string, from: Language, to: Language) {
      return await send({ type: 'translation', text, from, to, engine }) as string;
    },
    stop,
  };
}
