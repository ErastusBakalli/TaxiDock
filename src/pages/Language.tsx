import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeftRight, AudioLines, Download, Volume2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import { categories, languages, phrases, type Language } from '../core/phrases';
import { localPlayback, offlineTranslation } from '../core/platform';
import { commands, findCommand } from '../core/services';
import { useDriver } from '../core/state';
import { useMicrophone } from '../microphone';
import { MicrophoneControl, PageTitle } from '../ui';
import { HandsFree } from './HandsFree';
import { LocalModels, packReady, useLocalPacks } from './LocalModels';
import { createInferenceClient } from '../core/ai/client';
import { checkTranslation, pilotPair } from '../core/ai/quality';

export function LanguageSelect({ label, value, onChange }: {
  label: string; value: Language; onChange: (language: Language) => void;
}) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label><select id={id} value={value} onChange={(event) => onChange(event.target.value as Language)}>
    {Object.entries(languages).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
  </select></div>;
}

function AudioButton({ text, language, onMessage }: { text: string; language: Language; onMessage: (value: string) => void }) {
  return <button type="button" className="icon-button audio-button" aria-label={'Play ' + languages[language] + ' audio'} onClick={() => {
    try { localPlayback.speak(text, language); onMessage(''); }
    catch (error) { onMessage(error instanceof Error ? error.message : 'Playback is unavailable.'); }
  }}><Volume2 size={19} /></button>;
}

type ConversationProps = { session: boolean; setSession(value: boolean): void };

function Session({ driver, passenger, modelInstalled, setSession }: {
  driver: Language; passenger: Language; modelInstalled: boolean;
} & Pick<ConversationProps, 'setSession'>) {
  const allowed = useDriver((state) => state.settings.microphone);
  const microphone = useMicrophone(allowed);
  const [direction, setDirection] = useState<'driver' | 'passenger'>('driver');
  const [entry, setEntry] = useState('');
  const [result, setResult] = useState<{ text: string; translation: string; from: Language; to: Language }>();
  const [status, setStatus] = useState('');
  const [audioMessage, setAudioMessage] = useState('');
  const [working, setWorking] = useState(false);
  const sequence = useRef(0);
  const translationClient = useRef<ReturnType<typeof createInferenceClient> | undefined>(undefined);
  useEffect(() => () => {
    sequence.current += 1;
    translationClient.current?.stop();
    localPlayback.stop();
  }, []);
  useEffect(() => {
    if (!modelInstalled) {
      translationClient.current?.stop();
      translationClient.current = undefined;
    }
  }, [modelInstalled]);
  const from = direction === 'driver' ? driver : passenger;
  const to = direction === 'driver' ? passenger : driver;

  async function lookup(text: string) {
    const value = text.trim();
    if (!value) return;
    const request = ++sequence.current;
    setResult(undefined);
    setAudioMessage('');
    setStatus('Looking up phrase…');
    try {
      const translation = await offlineTranslation.translate(value, from, to);
      if (sequence.current !== request) return;
      setResult({ text: value, translation: translation ?? '', from, to });
      setStatus(translation ? '' : 'No matching offline phrase. Choose a phrase from the phrasebook.');
    } catch {
      if (sequence.current === request) setStatus('Offline lookup failed. Try again or use the phrasebook below.');
    }
  }

  async function translate(text: string) {
    if (!modelInstalled || !pilotPair(from, to) || working) return;
    const value = text.trim();
    if (!value) return;
    const request = ++sequence.current;
    setWorking(true);
    setResult(undefined);
    setAudioMessage('');
    setStatus('Translating on this device…');
    try {
      const phrase = await offlineTranslation.translate(value, from, to);
      if (sequence.current !== request) return;
      if (!phrase) translationClient.current ??= createInferenceClient();
      const translated = phrase ?? await translationClient.current!.translate(value, from, to);
      if (sequence.current !== request) return;
      const result = phrase ? { accepted: true, message: '' } : checkTranslation(value, translated);
      setResult({ text: value, translation: result.accepted ? translated : '', from, to });
      setStatus(result.message);
    } catch {
      translationClient.current?.stop();
      translationClient.current = undefined;
      if (sequence.current === request) setStatus('The translation model could not run on this device. Try the offline phrasebook.');
    } finally {
      if (sequence.current === request) setWorking(false);
    }
  }

  return <div className="stack">
    <div className="section-heading"><h2>Conversation session</h2><span className="chip positive">Active</span></div>
    <div className="segmented" aria-label="Speaker">
      {(['driver', 'passenger'] as const).map((side) => <button type="button" key={side} disabled={microphone.stage !== 'idle' || working}
        aria-pressed={direction === side} onClick={() => { setDirection(side); sequence.current += 1; setStatus(''); setEntry(''); setResult(undefined); setAudioMessage(''); }}>
        {side === 'driver' ? 'Driver speaks' : 'Passenger speaks'}</button>)}
    </div>
    {!working && <MicrophoneControl microphone={microphone} begin={() => void microphone.start(from, (text) => {
      setEntry(text); void lookup(text);
    })} />}
    <form className="stack" onSubmit={(event) => { event.preventDefault(); void lookup(entry); }}>
      <label className="field">Transcript or typed phrase<textarea value={entry} maxLength={300}
        onChange={(event) => setEntry(event.target.value)} placeholder="Enter a phrase from the offline phrasebook" /></label>
      <div className="inline-wrap wrap"><button className="button primary" disabled={!entry.trim() || working}>Look up phrase</button>
        {modelInstalled && pilotPair(from, to) && <button type="button" className="button secondary" disabled={!entry.trim() || working || microphone.stage !== 'idle'}
          onClick={() => void translate(entry)}>Translate on device</button>}
        <button type="button" className="button secondary" onClick={() => { microphone.stop(); setSession(false); }}>End session</button></div>
    </form>
    {result && <div className="translation"><div><small>{languages[result.from]} · Transcript</small><p>{result.text}</p></div>
      {result.translation && <div className="phrase-output"><div><small>{languages[result.to]} · Translation</small><p>{result.translation}</p></div>
        <AudioButton text={result.translation} language={result.to} onMessage={setAudioMessage} /></div>}</div>}
    {(status || audioMessage) && <p className="notice" role="status">{status || audioMessage}</p>}
  </div>;
}

export function LanguagePage({ session, setSession }: ConversationProps) {
  const { driver, passenger } = useDriver((state) => state.settings);
  const update = useDriver((state) => state.update);
  const [category, setCategory] = useState<(typeof categories)[number]>('Destinations');
  const [activePhrase, setActivePhrase] = useState('');
  const [audioStatus, setAudioStatus] = useState('');
  const [handsFreeActive, setHandsFreeActive] = useState(false);
  const storage = useLocalPacks();
  function endConversation() {
    localPlayback.stop();
    setSession(false);
  }
  useEffect(() => () => localPlayback.stop(), []);

  return <>
    <PageTitle tag="Driver tools" title="Language Assistant" desc="Translate taxi conversations on this device or use the offline phrasebook." />
    <div className="page-columns language-layout">
      <div className="stack">
        <section className="panel spaced">
          <fieldset className="language-pair" disabled={handsFreeActive} aria-label="Conversation languages">
            <LanguageSelect label="Driver language" value={driver} onChange={(value) => update({ driver: value })} />
            <button className="icon-button swap" aria-label="Swap languages" onClick={() => update({ driver: passenger, passenger: driver })}><ArrowLeftRight size={19} /></button>
            <LanguageSelect label="Passenger language" value={passenger} onChange={(value) => update({ passenger: value })} />
          </fieldset>
          {session ? <>
            <HandsFree key={driver + passenger} driver={driver} passenger={passenger} status={storage.status}
              onActive={setHandsFreeActive} end={endConversation} />
            {!handsFreeActive && <Session key={driver + passenger} driver={driver} passenger={passenger}
              modelInstalled={packReady(storage.status, 'translation')} setSession={setSession} />}
          </> :
            <div className="stack"><h2>Conversation session</h2><p>Start while parked. Hands-free mode uses optional local AI packs. The phrasebook is always available.</p><button className="button primary" onClick={() => setSession(true)}>Start conversation</button></div>}
        </section>
        <section className="panel spaced">
          <div className="section-heading"><h2>Taxi phrasebook</h2><span className="chip positive">Offline ready</span></div>
          <div className="inline-wrap wrap" aria-label="Phrase categories">
            {categories.map((item) => <button className="filter" key={item} aria-pressed={category === item}
              onClick={() => { setCategory(item); setActivePhrase(''); setAudioStatus(''); }}>{item}</button>)}
          </div>
          <div className="phrase-list">
            {phrases.filter((item) => item.category === category).map((item) => <div className="phrase" key={item.id}>
              <button className="phrase-toggle" aria-expanded={activePhrase === item.id} onClick={() => {
                setActivePhrase(activePhrase === item.id ? '' : item.id); setAudioStatus('');
              }}>{item.text[driver]}<span aria-hidden="true">{activePhrase === item.id ? '−' : '+'}</span></button>
              {activePhrase === item.id && <div className="phrase-output"><div><small>{languages[passenger]}</small><p>{item.text[passenger]}</p></div>
                {!handsFreeActive && <AudioButton text={item.text[passenger]} language={passenger} onMessage={setAudioStatus} />}</div>}
            </div>)}
          </div>
          {audioStatus && <p className="notice" role="status">{audioStatus}</p>}
        </section>
      </div>
      <div className="stack">
        <LocalModels storage={storage} sessionActive={handsFreeActive} />
        <section className="panel spaced pack-panel">
          <h2 className="inline-wrap"><Download size={19} /> Offline phrase packs</h2>
          <ul className="pack-list">{Object.entries(languages).map(([code, name]) =>
            <li key={code}><span>{name}</span><span className="tile-note"><span className="dot" /> Ready</span></li>
          )}</ul>
        </section>
      </div>
    </div>
  </>;
}

export function CopilotPage({ setSession }: Pick<ConversationProps, 'setSession'>) {
  const navigate = useNavigate();
  const allowed = useDriver((state) => state.settings.microphone);
  const driving = useDriver((state) => state.settings.driving);
  const microphone = useMicrophone(allowed);
  const [input, setInput] = useState('');
  const [message, setMessage] = useState('');
  function execute(text: string) {
    const command = findCommand(text);
    if (!command) { setMessage('Command not recognized. Try “Open Language Assistant”.'); return; }
    if ('reason' in command) { setMessage(command.reason); return; }
    if ('route' in command) {
      if (driving && command.route !== '/') { setMessage('That screen is available when parked.'); return; }
      navigate(command.route);
    } else if (command.session === 'stop') {
      setSession(false);
      setMessage('Conversation session closed.');
    } else if (driving) {
      setMessage('Start a conversation when parked.');
    } else {
      setSession(true);
      navigate('/language');
    }
  }

  return <>
    <PageTitle tag="Driver tools" title="Voice Copilot" desc="Use one foreground voice command at a time. Commands are spoken in English." />
    <div className="page-columns">
      <section className="panel spaced">
        <span className="hero-mark"><AudioLines size={25} /></span>
        <h2>Command input</h2>
        <MicrophoneControl microphone={microphone} begin={() => void microphone.start('en', (text) => {
          setInput(text); execute(text);
        })} />
        {!driving && <form className="stack" onSubmit={(event) => { event.preventDefault(); execute(input); }}>
          <label className="field">Type a command<input value={input} maxLength={160} onChange={(event) => setInput(event.target.value)} placeholder="Open Language Assistant" /></label>
          <button className="button primary" disabled={!input.trim()}>Run command</button>
        </form>}
        {message && <p className="notice" role="status">{message}</p>}
      </section>
      {!driving && <section className="panel spaced">
        <h2>Command availability</h2>
        <ul className="pack-list">{commands.map((command) => <li key={command.label}><span>{command.label}</span>
          <span className={'chip ' + ('reason' in command ? '' : 'positive')}>{'reason' in command ? 'Unavailable' : 'Ready'}</span>
        </li>)}</ul>
      </section>}
    </div>
  </>;
}
