import { translatePhrase, type Language } from './phrases';

self.onmessage = ({ data }: MessageEvent<{ text: string; from: Language; to: Language }>) => {
  self.postMessage(translatePhrase(data.text, data.from, data.to) ?? null);
};
