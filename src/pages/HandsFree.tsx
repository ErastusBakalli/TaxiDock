import { AudioLines, Mic, MicOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { startLocalConversation, type ConversationStage, type ConversationTurn } from '../core/ai/conversation';
import { pilotPair } from '../core/ai/quality';
import type { PackStatus } from '../core/ai/packs';
import { languages, type Language } from '../core/phrases';
import { localPlayback } from '../core/platform';
import { packReady } from './LocalModels';

const labels: Record<ConversationStage, string> = {
  microphone: 'Requesting microphone',
  loading: 'Loading models · microphone paused',
  listening: 'Listening for the next speaker',
  speaking: 'Speech detected',
  translating: 'Processing locally · microphone paused',
  playing: 'Playing translation · microphone paused',
};

type HandsFreeProps = {
  driver: Language;
  passenger: Language;
  status?: PackStatus;
  onActive(active: boolean): void;
  end(): void;
};
export function HandsFree({ driver, passenger, status, onActive, end }: HandsFreeProps) {
  const [stage, setStage] = useState<ConversationStage>();
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [message, setMessage] = useState('');
  const [speaker, setSpeaker] = useState<'auto' | 'driver' | 'passenger'>('auto');
  const [autoPlay, setAutoPlay] = useState(false);
  const controller = useRef<ReturnType<typeof startLocalConversation> | undefined>(undefined);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const stop = () => { if (document.hidden) controller.current?.stop('The conversation paused when the app was hidden.'); };
    const leave = () => controller.current?.stop();
    document.addEventListener('visibilitychange', stop);
    window.addEventListener('pagehide', leave);
    return () => {
      mounted.current = false;
      document.removeEventListener('visibilitychange', stop);
      window.removeEventListener('pagehide', leave);
      controller.current?.stop();
      onActive(false);
    };
  }, [onActive]);

  const allowed = pilotPair(driver, passenger);
  const ready = packReady(status, 'speech') && packReady(status, 'translation');
  function start() {
    if (!allowed || !ready || controller.current || document.hidden) return;
    localPlayback.stop();
    onActive(true);
    setMessage('');
    setTurns([]);
    controller.current = startLocalConversation({
      driver, passenger, autoPlay,
      fixedSpeaker: speaker === 'driver' ? driver : speaker === 'passenger' ? passenger : undefined,
    }, {
      stage: setStage,
      notice: setMessage,
      turn: (turn) => setTurns((current) => [...current.slice(-29), turn]),
      end(reason) {
        controller.current = undefined;
        if (!mounted.current) return;
        onActive(false);
        setStage(undefined);
        setMessage(reason);
      },
    });
  }

  return <div className="stack hands-free">
    <div className="section-heading"><h2 className="inline-wrap"><AudioLines size={19} /> Hands-free conversation</h2><span className="chip">Experimental</span></div>
    {!stage && <>
      {!allowed ? <p>Select Albanian and English to use hands-free conversation. Other languages are available in the phrasebook.</p>
        : !ready ? <p>Install both local AI packs to start. While downloading, you can still use the offline phrasebook.</p>
          : <p>Start while parked and speak one at a time. Albanian speech detection is still being tested. Verify the transcript before using a translation. Starting requests microphone access for this session.</p>}
      {allowed && ready && <>
        <div className="segmented" aria-label="Speech language">
          {(['auto', 'driver', 'passenger'] as const).map((item) => <button type="button" key={item}
            aria-pressed={speaker === item} onClick={() => setSpeaker(item)}>{item === 'auto' ? 'Detect speaker language' :
              item === 'driver' ? languages[driver] : languages[passenger]}</button>)}
        </div>
        <label className="check-label"><input type="checkbox" checked={autoPlay} onChange={(event) => setAutoPlay(event.target.checked)} />
          Play translations with installed local voices</label>
        <button className="button primary" onClick={start}><Mic size={17} /> Start hands-free</button>
      </>}
    </>}
    {stage && <>
      <p className={stage === 'speaking' || stage === 'listening' ? 'listening' : 'quiet'} role="status"><AudioLines size={17} /> {labels[stage]}</p>
      <div className="inline-wrap wrap">
        <button className="button secondary" onClick={() => controller.current?.stop()}><MicOff size={17} /> Stop microphone</button>
        <button className="button secondary" onClick={() => { controller.current?.stop(); end(); }}>End session</button>
      </div>
    </>}
    {message && <p role="status" className="notice">{message}</p>}
    {!!turns.length && <ol className="conversation-turns" aria-label="Conversation transcript" aria-live="polite">
      {turns.map((turn, index) => <li key={turn.original + index} className="translation">
        <div><small>{languages[turn.from]} · Transcript</small><p>{turn.original}</p></div>
        {turn.translated && <div className="phrase-output"><div><small>{languages[turn.to]} · Translation</small><p>{turn.translated}</p></div>
          {!stage && <button type="button" className="icon-button" aria-label={'Play ' + languages[turn.to] + ' translation'} onClick={() => {
            try { localPlayback.speak(turn.translated!, turn.to); }
            catch (error) { setMessage(error instanceof Error ? error.message : 'Local playback is unavailable.'); }
          }}><AudioLines size={17} /></button>}</div>}
        {turn.notice && <p className="notice">{turn.notice}</p>}
      </li>)}
    </ol>}
  </div>;
}
