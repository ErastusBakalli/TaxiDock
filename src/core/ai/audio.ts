import framesURL from './audio-frames.js?url&no-inline';
import { convertFrame } from './vad';

export async function captureAudio(signal: AbortSignal, onFrame: (frame: Float32Array) => void, interrupted: () => void) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
    throw new Error('Microphone capture requires a supported browser and a secure origin.');
  }
  let context: AudioContext;
  try { context = new AudioContext({ sampleRate: 16000 }); }
  catch { context = new AudioContext(); }
  if (!context.audioWorklet) {
    void context.close();
    throw new Error('This browser does not support local audio capture.');
  }
  let stream: MediaStream | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let nodes: AudioWorkletNode | undefined;
  let epoch = 0;
  let capturing = false;
  let closed = false;
  let connected = false;
  function disconnect() {
    if (connected) source?.disconnect();
    connected = false;
  }
  function stop() {
    if (closed) return;
    closed = true;
    capturing = false;
    signal.removeEventListener('abort', stop);
    disconnect();
    nodes?.port.close();
    nodes?.disconnect();
    stream?.getTracks().forEach((track) => track.stop());
    if (context.state !== 'closed') void context.close().catch(() => undefined);
  }
  signal.addEventListener('abort', stop, { once: true });
  try {
    signal.throwIfAborted();
    const activate = Promise.all([context.resume(), context.audioWorklet.addModule(framesURL)]);
    // Run context activation and the permission request within the original gesture.
    const acquire = navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: false },
    }).then((media) => {
      stream = media;
      for (const track of media.getTracks()) {
        if (closed) track.stop();
        else {
          track.enabled = false;
          track.addEventListener('ended', interrupted, { once: true });
        }
      }
    });
    await Promise.all([activate, acquire]);
    signal.throwIfAborted();
    if (!stream) throw new Error('The microphone returned no audio stream.');
    const tracks = stream.getAudioTracks();
    if (!tracks.some((track) => track.readyState === 'live')) throw new Error('No active microphone track is available.');
    source = context.createMediaStreamSource(stream);
    const worklet = new AudioWorkletNode(context, 'taxidock-frames');
    nodes = worklet;
    worklet.port.onmessage = ({ data }: MessageEvent<{ epoch: number; frame: Float32Array }>) => {
      if (capturing && data.epoch === epoch) onFrame(convertFrame(data.frame, context.sampleRate));
    };
    worklet.addEventListener('processorerror', interrupted);
    context.addEventListener('statechange', () => {
      if (!closed && capturing && context.state !== 'running') interrupted();
    });
    worklet.connect(context.destination); // The worklet writes silence and only forwards frames through its port.
    return {
      stop,
      pause() {
        capturing = false;
        disconnect();
        worklet.port.postMessage(null);
        tracks.forEach((track) => { track.enabled = false; });
      },
      resume() {
        if (closed || capturing) return;
        if (context.state !== 'running' || !tracks.some((track) => track.readyState === 'live')) {
          interrupted();
          return;
        }
        capturing = true;
        worklet.port.postMessage(++epoch);
        tracks.forEach((track) => { track.enabled = true; });
        source?.connect(worklet);
        connected = true;
      },
    };
  } catch (error) {
    stop();
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      throw new Error('Microphone access was blocked. Allow access in this site’s browser settings.');
    }
    throw error;
  }
}
