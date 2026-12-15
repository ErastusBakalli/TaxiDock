import { afterEach, describe, expect, it, vi } from 'vitest';
import { startLocalConversation, idleTimeoutMs, type ConversationTurn, type conversationDependencies } from '../../src/core/ai/conversation';
import { checkSpeech, checkTranslation, pilotPair } from '../../src/core/ai/quality';
import { convertFrame, createVad } from '../../src/core/ai/vad';

const frame = (amplitude: number) => Float32Array.from({ length: 320 }, (_, index) => Math.sin(index / 5) * amplitude);
function feedUtterance(send: (sample: Float32Array) => void, noise = 0.002, voice = 0.04) {
  for (let count = 0; count < 14; count++) send(frame(noise));
  for (let count = 0; count < 30; count++) send(frame(voice));
  for (let count = 0; count < 34; count++) send(frame(noise));
}

describe('turn detection', () => {
  it('converts native audio frames to the 16 kHz model input', () => {
    expect(convertFrame(new Float32Array(960).fill(0.2), 48000)).toHaveLength(320);
    expect(convertFrame(new Float32Array(882).fill(0.2), 44100)[50]).toBeCloseTo(0.2);
  });
  it('segments quiet speech and a second speaker over steady traffic-like noise', () => {
    const vad = createVad();
    const utterances: Float32Array[] = [];
    const receive = (samples: Float32Array) => {
      const { utterance } = vad.add(samples);
      if (utterance) utterances.push(utterance);
    };
    feedUtterance(receive, 0.003, 0.024);
    feedUtterance(receive, 0.01, 0.09);
    expect(utterances).toHaveLength(2);
    expect(utterances.every((samples) => samples.length >= 320 * 30)).toBe(true);
  });
  it('drops short transients and sustained low background noise', () => {
    const vad = createVad();
    for (let i = 0; i < 300; i++) {
      const level = i > 60 && i < 65 ? 0.11 : 0.005;
      expect(vad.add(frame(level)).utterance).toBeUndefined();
    }
  });
});

describe('speech and translation checks', () => {
  it('leaves other language pairs for the offline phrasebook', () => {
    expect(pilotPair('en', 'sq')).toBe(true);
    expect(pilotPair('sq', 'en')).toBe(true);
    expect(pilotPair('sq', 'el')).toBe(false);
  });
  it('withholds unreliable Albanian speech and sensitive translations', () => {
    expect(checkSpeech({ language: 'sq', text: 'Për aeroport, ju lutem.', match: 0.41 }, 'sq', 'en')).toMatch(/uncertain/);
    expect(checkSpeech({ language: 'it', text: 'In aeroporto', match: 0.95 }, 'sq', 'en')).toMatch(/selected/);
    expect(checkTranslation('Rruga e Durrësit 15', 'Durrës Street 50')).toMatchObject({ accepted: false, message: expect.stringContaining('numbers changed') });
    expect(checkTranslation('The fare is twenty lek.', 'Udhëtimi kushton njëzet lekë.').accepted).toBe(false);
    expect(checkTranslation('Open the window, please.', 'Hap hap hap hap hap.').accepted).toBe(false);
    expect(checkTranslation('Please stop in a safe place.', 'Ju lutem qëndroni në një vend të sigurt.').accepted).toBe(false);
    expect(checkTranslation('Ju lutem, hapni pak dritaren.', 'Please open the window a little.').accepted).toBe(true);
  });
});

function conversation() {
  let onFrame = (_frame: Float32Array) => undefined as void;
  let interrupt = () => undefined as void;
  const mic = { pause: vi.fn(), resume: vi.fn(), stop: vi.fn() };
  const inference = {
    load: vi.fn(async () => {}),
    transcribe: vi.fn(async () => ({ text: 'A mund të hapni dritaren?', language: 'sq' as const, match: 0.85 })),
    translate: vi.fn(async () => 'Could you open the window?'),
    stop: vi.fn(),
  };
  const controls = { stage: vi.fn(), turn: vi.fn<(turn: ConversationTurn) => void>(), notice: vi.fn(), end: vi.fn() };
  let stopPlayback = () => undefined as void;
  const play = vi.fn(() => new Promise<void>((resolve) => { stopPlayback = resolve; }));
  const capture: typeof conversationDependencies.capture = async (_signal, frameHandler, interruptHandler) => {
    onFrame = frameHandler;
    interrupt = interruptHandler;
    return mic;
  };
  const session = startLocalConversation({ driver: 'sq', passenger: 'en', autoPlay: true }, controls,
    { capture, inference: () => inference, play });
  return { session, mic, inference, controls, play, capture: () => feedUtterance(onFrame), interrupt: () => interrupt(), finishPlayback: () => stopPlayback() };
}

describe('conversation lifecycle', () => {
  afterEach(() => vi.useRealTimers());
  it('never transcribes playback and resumes for the next speaker after the echo tail', async () => {
    vi.useFakeTimers();
    const run = conversation();
    await vi.advanceTimersByTimeAsync(0);
    run.capture();
    await vi.advanceTimersByTimeAsync(0);
    expect(run.mic.pause).toHaveBeenCalledTimes(1);
    expect(run.play).toHaveBeenCalledTimes(1);
    run.capture();
    expect(run.inference.transcribe).toHaveBeenCalledTimes(1);
    run.finishPlayback();
    await vi.advanceTimersByTimeAsync(449);
    expect(run.mic.resume).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(run.mic.resume).toHaveBeenCalledTimes(2);
    run.capture();
    await vi.advanceTimersByTimeAsync(0);
    expect(run.inference.transcribe).toHaveBeenCalledTimes(2);
    run.finishPlayback();
    run.session.stop();
  });
  it('immediately releases the microphone and worker after interruption', async () => {
    vi.useFakeTimers();
    const run = conversation();
    await vi.advanceTimersByTimeAsync(0);
    run.interrupt();
    expect(run.mic.stop).toHaveBeenCalledTimes(1);
    expect(run.inference.stop).toHaveBeenCalledTimes(1);
    expect(run.controls.end).toHaveBeenCalledWith(expect.stringContaining('interrupted'));
  });
  it('expires a foreground session after inactivity', async () => {
    vi.useFakeTimers();
    const run = conversation();
    await vi.advanceTimersByTimeAsync(idleTimeoutMs);
    expect(run.mic.stop).toHaveBeenCalledTimes(1);
    expect(run.controls.end).toHaveBeenCalledWith(expect.stringContaining('70 seconds'));
  });
});
