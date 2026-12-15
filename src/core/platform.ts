import { locales, type Language } from './phrases';

export interface TranslationProvider {
  translate(text: string, from: Language, to: Language): Promise<string | null>;
}
export interface LanguageDetector {
  detect(text: string): Promise<Language | null>;
}
export interface SpeechSession {
  stop(): void;
}
export interface SpeechRecognizer {
  listen(language: Language, handlers: RecognitionHandlers): Promise<SpeechSession>;
}
export interface SpeechSynthesizer {
  speak(text: string, language: Language): void;
  stop(): void;
}
export interface NativeDriverBridge {
  pair(): Promise<void>;
  subscribe(listener: (event: HardwareEvent) => void): () => void;
  activateTaxiMode(): Promise<void>;
}
export type HardwareEvent =
  | { type: 'connection'; deviceId: string; connected: boolean }
  | { type: 'button'; button: string }
  | { type: 'vehicle'; signal: string; value: number | boolean }
  | { type: 'carplay'; connected: boolean };

export const offlineTranslation: TranslationProvider = {
  translate(text, from, to) {
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL('./phrase.worker.ts', import.meta.url), { type: 'module' });
      const timeout = window.setTimeout(() => {
        worker.terminate();
        reject(new Error('The phrase lookup timed out.'));
      }, 5000);
      worker.onmessage = ({ data }: MessageEvent<string | null>) => {
        window.clearTimeout(timeout);
        worker.terminate();
        resolve(data);
      };
      worker.onerror = () => {
        window.clearTimeout(timeout);
        worker.terminate();
        reject(new Error('The phrase lookup is temporarily unavailable.'));
      };
      worker.postMessage({ text, from, to });
    });
  },
};

type RecognitionHandlers = {
  onResult(text: string): void;
  onActivity(active: boolean): void;
  onEnd(): void;
  onError(reason: string): void;
  signal: AbortSignal;
};
interface LocalRecognition {
  processLocally: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
export const localRecognition: SpeechRecognizer = {
  async listen(language, handlers) {
    const { SpeechRecognition } = window as unknown as {
      SpeechRecognition?: {
        new (): LocalRecognition;
        available?: (options: { langs: string[]; processLocally: boolean }) => Promise<string>;
      };
    };
    if (!window.isSecureContext || !SpeechRecognition?.available) {
      throw new Error('On-device speech recognition is unavailable in this browser. Use the text field or offline phrases.');
    }
    const recognition = new SpeechRecognition();
    if (!('processLocally' in recognition)) throw new Error('This browser does not support local recognition.');
    recognition.lang = locales[language];
    recognition.processLocally = true;
    const availability = await SpeechRecognition.available({ langs: [recognition.lang], processLocally: true });
    if (availability !== 'available') throw new Error('This device does not have a local recognition pack available for the selected language.');
    if (handlers.signal.aborted) throw new DOMException('Session stopped', 'AbortError');
    recognition.onresult = (event) => {
      const spoken = event.results[0]?.[0]?.transcript.trim();
      if (spoken && !handlers.signal.aborted) handlers.onResult(spoken);
    };
    recognition.onerror = ({ error }) => {
      if (!handlers.signal.aborted) handlers.onError(
        error === 'not-allowed' || error === 'service-not-allowed'
          ? 'Microphone access was blocked. Review this site’s microphone permission in your browser.'
          : 'Speech recognition ended without a usable result (' + error + ').'
      );
    };
    recognition.onspeechstart = () => handlers.onActivity(true);
    recognition.onspeechend = () => handlers.onActivity(false);
    const stop = () => recognition.abort();
    recognition.onend = () => {
      handlers.signal.removeEventListener('abort', stop);
      handlers.onEnd();
    };
    recognition.start();
    handlers.signal.addEventListener('abort', stop, { once: true });
    return { stop };
  },
};

function localUtterance(text: string, language: Language) {
    const synthesizer = window.speechSynthesis;
    if (!synthesizer || !window.SpeechSynthesisUtterance) throw new Error('Audio playback is unavailable in this browser.');
    const voice = synthesizer.getVoices().find((item) =>
      item.localService && item.lang.toLowerCase().split(/[-_]/)[0] === language
    );
    if (!voice) throw new Error('No on-device voice is available for this language.');
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    return { synthesizer, utterance };
}

export const localPlayback: SpeechSynthesizer = {
  speak(text, language) {
    const { synthesizer, utterance } = localUtterance(text, language);
    synthesizer.cancel();
    synthesizer.speak(utterance);
  },
  stop() { window.speechSynthesis?.cancel(); },
};

export async function playLocalTurn(text: string, language: Language, signal: AbortSignal) {
  signal.throwIfAborted();
  const { synthesizer, utterance } = localUtterance(text, language);
  await new Promise<void>((resolve, reject) => {
    function finish(error?: Error) {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      utterance.onend = null;
      utterance.onerror = null;
      if (error) reject(error);
      else resolve();
    }
    const abort = () => {
      finish(new DOMException('Playback stopped', 'AbortError'));
      synthesizer.cancel();
    };
    const timeout = setTimeout(() => {
      finish(new Error('The device did not finish local playback. The translation remains on screen.'));
      synthesizer.cancel();
    }, 20000);
    synthesizer.cancel();
    signal.addEventListener('abort', abort, { once: true });
    utterance.onend = () => finish();
    utterance.onerror = () => finish(new Error('This device could not play the local voice. The translation remains on screen.'));
    try { synthesizer.speak(utterance); }
    catch {
      finish(new Error('This device could not start local audio playback.'));
    }
  });
}
