import { useCallback, useEffect, useRef, useState } from 'react';
import { localRecognition } from './core/platform';
import type { Language } from './core/phrases';

export function useMicrophone(allowed: boolean) {
  const controller = useRef<AbortController | null>(null);
  const [stage, setStage] = useState<'idle' | 'checking' | 'listening'>('idle');
  const [activity, setActivity] = useState(false);
  const [message, setMessage] = useState('');
  const stop = useCallback(() => {
    const active = controller.current;
    controller.current = null;
    active?.abort();
    setStage('idle');
    setActivity(false);
  }, []);

  useEffect(() => {
    if (!allowed) stop();
  }, [allowed, stop]);
  useEffect(() => {
    const suspend = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', suspend);
    window.addEventListener('pagehide', stop);
    return () => {
      document.removeEventListener('visibilitychange', suspend);
      window.removeEventListener('pagehide', stop);
      controller.current?.abort();
      controller.current = null;
    };
  }, [stop]);

  async function start(language: Language, onResult: (text: string) => void) {
    if (!allowed || controller.current || document.hidden) return;
    const request = new AbortController();
    controller.current = request;
    setMessage('');
    setStage('checking');
    const current = () => controller.current === request && !request.signal.aborted;
    try {
      await localRecognition.listen(language, {
        signal: request.signal,
        onResult: (text) => {
          if (current()) {
            stop();
            onResult(text);
          }
        },
        onActivity: (active) => { if (current()) setActivity(active); },
        onEnd: () => { if (current()) stop(); },
        onError: (reason) => {
          if (current()) {
            setMessage(reason);
            stop();
          }
        },
      });
      if (current()) setStage('listening');
    } catch (error) {
      if (current()) {
        setMessage(error instanceof Error ? error.message : 'Microphone unavailable.');
        stop();
      }
    }
  }
  return { stage, activity, message, start, stop };
}
