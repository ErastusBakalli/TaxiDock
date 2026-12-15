import { ChevronRight, Hexagon, Mic, MicOff, Radio, ShieldCheck, Wifi, WifiOff } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useDriver } from './core/state';
import type { useMicrophone } from './microphone';

export function Brand() {
  return <Link to="/" className="brand" aria-label="TaxiDock home">
    <span className="brand-mark"><Hexagon size={24} strokeWidth={1.5} /><span /></span>
    <span>Taxi<span className="accent">Dock</span></span>
  </Link>;
}

export function useConnectivity() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const refresh = () => setOnline(navigator.onLine);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    return () => {
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
    };
  }, []);
  return online;
}

export function Connectivity({ online }: { online: boolean }) {
  const Icon = online ? Wifi : WifiOff;
  return <span className={'chip ' + (online ? 'positive' : '')}><Icon size={14} />{online ? 'Online' : 'Offline'}</span>;
}

export function PageTitle({ tag, title, desc }: { tag: string; title: string; desc: string }) {
  return <header className="page-heading"><p className="eyebrow">{tag}</p><h1>{title}</h1><p>{desc}</p></header>;
}

export function ParkedNotice() {
  const update = useDriver((state) => state.update);
  return <section className="panel spaced"><h2>Driving Mode is on</h2><p>Detailed controls are paused. Turn off Driving Mode when you’re parked.</p>
    <button className="button secondary" onClick={() => update({ driving: false })}>I’m parked</button>
  </section>;
}

export function MicrophoneControl({ microphone, begin }: {
  microphone: ReturnType<typeof useMicrophone>; begin: () => void;
}) {
  const allowed = useDriver((state) => state.settings.microphone);
  const update = useDriver((state) => state.update);
  return <div className="mic-control">
    <label className="check-label"><input type="checkbox" checked={allowed}
      onChange={(event) => {
        if (!event.target.checked) microphone.stop();
        update({ microphone: event.target.checked });
      }} /> Allow microphone use for this visit</label>
    <div className="inline-wrap">
      {microphone.stage === 'idle'
        ? <button type="button" className="button secondary" disabled={!allowed} onClick={begin}><Mic size={17} /> Start listening</button>
        : <button type="button" className="button secondary" onClick={microphone.stop}><MicOff size={17} /> Stop listening</button>}
      <span className={microphone.stage === 'listening' ? 'listening' : 'quiet'} role="status">
        {microphone.stage === 'listening' ? <><Radio size={16} /> Listening{microphone.activity ? ' · Speech detected' : ''}</>
          : microphone.stage === 'checking' ? 'Checking on-device availability…' : 'Microphone idle'}
      </span>
    </div>
    {microphone.message && <p className="notice" role="status">{microphone.message}</p>}
    <p className="quiet inline-wrap"><ShieldCheck size={15} /> Local recognition only. TaxiDock never stores audio.</p>
  </div>;
}

export function CapabilityLink({ children }: { children: ReactNode }) {
  return <Link className="text-link" to="/diagnostics">{children}<ChevronRight size={15} /></Link>;
}
