export const modelSampleRate = 16000;
const frameSamples = 320;
const beforeSpeech = 10;
const endSilence = 28;
const keepSilence = 7;
const maxFrames = 600;

export function convertFrame(input: Float32Array, sampleRate: number) {
  if (sampleRate === modelSampleRate && input.length === frameSamples) return input;
  const frame = new Float32Array(frameSamples);
  const ratio = input.length / frame.length;
  for (let index = 0; index < frame.length; index++) {
    // Average the input interval before downsampling to attenuate high-frequency noise.
    const from = Math.floor(index * ratio);
    const to = Math.max(from + 1, Math.floor((index + 1) * ratio));
    let sum = 0;
    for (let sample = from; sample < to; sample++) sum += input[sample] ?? 0;
    frame[index] = sum / (to - from);
  }
  return frame;
}

function rms(frame: Float32Array) {
  let sum = 0;
  for (const sample of frame) sum += sample * sample;
  return Math.sqrt(sum / frame.length);
}

export function createVad() {
  let floor = 0.003;
  let calibration = 0;
  let loud = 0;
  let quiet = 0;
  let activeFrames = 0;
  let preRoll: Float32Array[] = [];
  let speech: Float32Array[] = [];

  function reset() {
    loud = quiet = activeFrames = 0;
    preRoll = [];
    speech = [];
  }

  function add(frame: Float32Array): { speaking: boolean; utterance?: Float32Array } {
    const level = rms(frame);
    if (calibration < 10) {
      calibration++;
      floor = Math.min(0.018, floor * 0.76 + level * 0.24);
      preRoll.push(frame);
      return { speaking: false };
    }
    const voiced = level >= Math.max(0.008, floor * (speech.length ? 1.8 : 2.7));
    if (!speech.length) {
      preRoll.push(frame);
      if (preRoll.length > beforeSpeech) preRoll.shift();
      if (!voiced) floor = Math.min(0.018, floor * 0.95 + level * 0.05);
      loud = voiced ? loud + 1 : 0;
      if (loud < 3) return { speaking: false };
      speech = preRoll;
      activeFrames = loud;
      return { speaking: true };
    }
    speech.push(frame);
    quiet = voiced ? 0 : quiet + 1;
    if (voiced) activeFrames++;
    if (quiet < endSilence && speech.length < maxFrames) return { speaking: true };
    const frames = speech.slice(0, speech.length - Math.max(0, quiet - keepSilence));
    const usable = activeFrames >= 8;
    reset();
    if (!usable) return { speaking: false };
    const utterance = new Float32Array(frames.length * frameSamples);
    frames.forEach((part, index) => utterance.set(part, index * frameSamples));
    return { speaking: false, utterance };
  }
  return { add, reset };
}
