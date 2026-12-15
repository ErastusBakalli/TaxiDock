import { translatePhrase, type Language } from '../phrases';
import { playLocalTurn } from '../platform';
import { captureAudio } from './audio';
import { createInferenceClient } from './client';
import { checkSpeech, checkTranslation } from './quality';
import { createVad } from './vad';

export type ConversationStage = 'microphone' | 'loading' | 'listening' | 'speaking' | 'translating' | 'playing';
export type ConversationTurn = {
  from: Language;
  to: Language;
  original: string;
  translated?: string;
  notice?: string;
};
type Controls = {
  stage(stage: ConversationStage): void;
  turn(turn: ConversationTurn): void;
  notice(message: string): void;
  end(message: string): void;
};
type Options = { driver: Language; passenger: Language; fixedSpeaker?: Language; autoPlay: boolean };
export const idleTimeoutMs = 70000;
const outputTailMs = 450;

export const conversationDependencies = {
  capture: captureAudio,
  inference: createInferenceClient,
  play: playLocalTurn,
};

export function startLocalConversation(options: Options, controls: Controls, deps = conversationDependencies) {
  const abort = new AbortController();
  const { signal } = abort;
  const vad = createVad();
  let microphone: Awaited<ReturnType<typeof captureAudio>> | undefined;
  let inference: ReturnType<typeof createInferenceClient> | undefined;
  let stage: ConversationStage = 'microphone';
  let idle: ReturnType<typeof setTimeout> | undefined;
  let tail: ReturnType<typeof setTimeout> | undefined;
  let processing = false;
  function setStage(next: ConversationStage) {
    if (next === stage || signal.aborted) return;
    stage = next;
    controls.stage(next);
  }

  function stop(reason = '') {
    if (signal.aborted) return;
    abort.abort();
    clearTimeout(idle);
    clearTimeout(tail);
    microphone?.stop();
    inference?.stop();
    vad.reset();
    controls.end(reason);
  }

  function getReady() {
    if (signal.aborted) return;
    processing = false;
    vad.reset();
    setStage('listening');
    clearTimeout(idle);
    idle = setTimeout(() => stop('Conversation ended after 70 seconds without a completed utterance.'), idleTimeoutMs);
    microphone?.resume();
  }

  async function process(audio: Float32Array) {
    if (signal.aborted || !inference || processing) return;
    processing = true;
    microphone?.pause();
    clearTimeout(idle);
    setStage('translating');
    controls.notice('');
    try {
      const speech = await inference.transcribe(audio, options.fixedSpeaker);
      if (signal.aborted) return;
      const { language, text } = speech;
      const problem = checkSpeech(speech, options.driver, options.passenger);
      if (problem || !language) {
        controls.notice(problem);
        getReady();
        return;
      }
      const target = language === options.driver ? options.passenger : options.driver;
      const phrase = translatePhrase(text, language, target);
      const rendered = phrase ?? await inference.translate(text, language, target);
      if (signal.aborted) return;
      const quality = phrase ? { accepted: true, message: '' } : checkTranslation(text, rendered);
      controls.turn({ from: language, to: target, original: text, translated: quality.accepted ? rendered : undefined, notice: quality.message });
      if (!quality.accepted || !options.autoPlay) {
        getReady();
        return;
      }
      setStage('playing');
      try { await deps.play(rendered, target, signal); }
      catch (error) {
        if (!signal.aborted) controls.notice(error instanceof Error ? error.message : 'Local audio playback is unavailable.');
      }
      // Keep the worklet disconnected through the speaker's acoustic tail.
      if (!signal.aborted) tail = setTimeout(getReady, outputTailMs);
    } catch {
      if (!signal.aborted) stop('A local model could not process this turn. Try again or use the offline phrasebook.');
    }
  }

  void (async () => {
    try {
      controls.stage('microphone');
      microphone = await deps.capture(signal, (frame) => {
        if (signal.aborted || processing || (stage !== 'listening' && stage !== 'speaking')) return;
        const { speaking, utterance } = vad.add(frame);
        setStage(speaking ? 'speaking' : 'listening');
        if (utterance) void process(utterance);
      }, () => stop('The microphone was interrupted. Start again when it is available.'));
      if (signal.aborted) { microphone.stop(); return; }
      setStage('loading');
      inference = deps.inference();
      await inference.load(['speech', 'translation']);
      getReady();
    } catch (error) {
      if (!signal.aborted) stop(stage === 'microphone' && error instanceof Error ? error.message :
        'The local models could not load on this device. Check the packs and available memory, or use the offline phrasebook.');
    }
  })();
  return { stop };
}
