import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'framer-motion';
import {
  ArrowDownToLine, ArrowRight, AudioLines, CarFront, CloudLightning, Database, Languages,
  MapPin, Mic, MicOff, Moon, Plane, QrCode, Radar, ShieldCheck, Sun, TrafficCone, Wifi, WifiOff, Zap, CalendarDays,
} from 'lucide-react';
import { radarProviders, type RadarSnapshot } from '../core/services';
import { useDriver } from '../core/state';
import { removeModelPacks } from '../core/ai/packs';
import { CapabilityLink, PageTitle } from '../ui';

const shortcuts = [
  { title: 'Language Assistant', description: 'Taxi phrases in seven languages, ready offline.', to: '/language', Icon: Languages, note: 'Offline ready' },
  { title: 'Passenger Connect', description: 'Give passengers a QR code to open the ride page.', to: '/passenger', Icon: QrCode, note: 'QR ready' },
  { title: 'Taxi Radar', description: 'Check the availability of taxi opportunity feeds.', to: '/radar', Icon: Radar, note: 'Feeds unconfigured' },
];

export function Home({ online }: { online: boolean }) {
  const settings = useDriver((state) => state.settings);
  const update = useDriver((state) => state.update);
  const Network = online ? Wifi : WifiOff;
  const Microphone = settings.microphone ? Mic : MicOff;
  return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.24 }} className="home">
    <header className="home-heading">
      <div><p className="eyebrow"><span className="dot" /> Driver command center</p>
        <h1>Welcome back, {settings.name.trim() || 'driver'}<span className="accent">.</span></h1>
        <p>Zero Touch. Full Control.</p>
      </div>
      <div className="region"><MapPin size={16} /> Albania</div>
    </header>

    <section className="hero" aria-labelledby="voice-title">
      <div className="hero-image" />
      <div className="hero-content">
        <div className="hero-mark"><AudioLines size={25} /></div>
        <h2 id="voice-title">Voice Copilot</h2>
        <p>Open your driving tools with a voice command on supported devices.</p>
        <Link to="/voice" className="button primary"><Mic size={17} /> Open Voice Copilot <ArrowRight size={17} /></Link>
      </div>
    </section>

    {!settings.driving && <section className="quick">
      <div className="section-heading"><h2>Quick access</h2></div>
      <div className="shortcuts">
        {shortcuts.map(({ title, description, to, Icon, note }) => <Link to={to} className="shortcut" key={to}>
          <div className="shortcut-top"><span className="tile-icon"><Icon size={22} strokeWidth={1.7} /></span><ArrowRight className="shortcut-arrow" size={18} /></div>
          <h3>{title}</h3><p>{description}</p><div className={'tile-note ' + (to === '/radar' ? 'quiet' : '')}><span className="dot" />{to === '/passenger' && !settings.qrEnabled ? 'QR disabled' : note}</div>
        </Link>)}
      </div>
    </section>}

    <section className="system">
      <div className="section-heading"><h2>System status</h2>{!settings.driving && <CapabilityLink>Diagnostics</CapabilityLink>}</div>
      <div className="status-grid">
        <div className="system-item"><Microphone /><div><b>Microphone</b><span>{settings.microphone ? 'Allowed · Idle' : 'Off'}</span></div></div>
        <div className="system-item"><ShieldCheck /><div><b>Privacy</b><span>Audio never stored</span></div></div>
        <div className="system-item"><Network /><div><b>Connectivity</b><span>{online ? 'Online' : 'Offline'}</span></div></div>
        <button className="system-item driving-toggle" type="button" role="switch" aria-label="Driving Mode" aria-checked={settings.driving} onClick={() => update({ driving: !settings.driving })}>
          <CarFront /><div><b>Driving Mode</b><span>{settings.driving ? 'On' : 'Off'}</span></div><span className="switch" />
        </button>
      </div>
    </section>
  </motion.div>;
}

const RadarIcons = [Plane, CalendarDays, TrafficCone, Zap, CloudLightning, Database];
export function RadarPage() {
  const [snapshots, setSnapshots] = useState<RadarSnapshot[]>([]);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    void Promise.all(radarProviders.map(async (provider): Promise<RadarSnapshot> => {
      try { return await provider.read(request.signal); }
      catch { return { status: 'error', lastUpdated: null, items: [] }; }
    })).then((data) => { if (!request.signal.aborted) setSnapshots(data); });
    return () => request.abort();
  }, [refresh]);
  return <>
    <PageTitle tag="Opportunity monitoring" title="Taxi Radar" desc="Check sources and their latest reported update for Albania." />
    <section className="panel spaced">
      <div className="section-heading"><h2>Radar sources</h2><button className="button secondary" onClick={() => { setSnapshots([]); setRefresh(refresh + 1); }}>Check sources</button></div>
      <div className="source-list" aria-live="polite">
        {radarProviders.map((provider, index) => {
          const Icon = RadarIcons[index];
          const snapshot = snapshots[index];
          const status = snapshot?.status === 'ready' ? 'Connected'
            : snapshot?.status === 'error' ? 'Unavailable' : snapshot ? 'Unconfigured' : 'Checking';
          return <article className="source" key={provider.id}>
            <span className="tile-icon"><Icon size={20} /></span>
            <div><h3>{provider.name}</h3><p>{provider.description}</p>
              {snapshot?.items.map((item) => <p key={item.sourceUrl + item.title}>{item.title}</p>)}
            </div>
            <div className="source-status"><span className="chip">{status}</span><small>{snapshot?.lastUpdated ? new Date(snapshot.lastUpdated).toLocaleString() : 'No source update'}</small></div>
          </article>;
        })}
      </div>
    </section>
  </>;
}

export function Profile({ onReset }: { onReset: () => void }) {
  const { settings, update, reset } = useDriver();
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  return <>
    <PageTitle tag="Driver preferences" title="Profile" desc="Manage this device’s preferences while parked." />
    <div className="page-columns">
      <section className="panel spaced">
        <h2>Driver settings</h2>
        <label className="field">Driver name<input value={settings.name} maxLength={40} disabled={deleting}
          placeholder="Optional" onChange={(event) => update({ name: event.target.value })} /></label>
        <fieldset className="spaced" disabled={deleting}>
          <legend>Appearance</legend>
          <div className="inline-wrap">
            <button className="button secondary" aria-pressed={settings.theme === 'dark'} onClick={() => update({ theme: 'dark' })}><Moon size={17} /> Dark</button>
            <button className="button secondary" aria-pressed={settings.theme === 'light'} onClick={() => update({ theme: 'light' })}><Sun size={17} /> Light</button>
          </div>
        </fieldset>
        <CapabilityLink>Capability diagnostics</CapabilityLink>
      </section>
      <div className="stack">
        <section className="panel spaced">
          <h2 className="inline-wrap"><ArrowDownToLine size={19} /> Install TaxiDock</h2>
          <p>On iPhone, open the HTTPS site in Safari and choose Share, then Add to Home Screen. On Android, use Install app or Add to Home screen in your browser menu.</p>
        </section>
        <section className="panel spaced">
          <h2>Privacy and local data</h2>
          <p>Driver preferences and optional AI packs stay on this device. TaxiDock saves no conversation audio or transcript.</p>
          {confirm ? <div className="stack"><p>Delete saved preferences, downloaded AI packs, and reset this visit?</p><div className="inline-wrap">
            <button className="button danger" disabled={deleting} onClick={async () => {
              setDeleting(true);
              try {
                if ('caches' in window) await removeModelPacks();
              } catch {
                useDriver.setState({ storageIssue: 'Downloaded packs could not be deleted. Try again or clear this site’s data.' });
                setDeleting(false);
                return;
              }
              if (await reset()) onReset();
              else setDeleting(false);
            }}>Confirm deletion</button>
            <button className="button secondary" disabled={deleting} onClick={() => setConfirm(false)}>Cancel</button>
          </div></div> : <button className="button secondary" onClick={() => setConfirm(true)}>Delete local data</button>}
        </section>
      </div>
    </div>
  </>;
}

const capabilities = [
  ['Offline phrasebook and phrase lookup', 'Working', 'Seven bundled language packs with taxi-specific categories.'],
  ['IndexedDB preferences and deletion', 'Working', 'Preferences are stored on the current device.'],
  ['QR and passenger web preview', 'Working', 'Generates a scannable code for the current web origin.'],
  ['Browser speech input', 'Experimental', 'Uses only explicitly enabled on-device recognition with a compatible browser and installed pack.'],
  ['Voice playback and PWA installation', 'Requires device testing', 'Browser voices, supported installation menus and offline behavior vary by device.'],
  ['Passenger live requests', 'Requires backend configuration', 'Needs an authorized backend and public HTTPS deployment.'],
  ['Radar feeds, accounts and hardware', 'Planned', 'Provider, business and hardware contracts are ready for implementation.'],
  ['Local voice translation and language detection', 'Experimental', 'Optional speech and translation packs for parked Albanian–English sessions. Device memory and speech quality vary.'],
  ['Background microphone and locked-screen commands', 'Unsupported', 'Voice sessions run in the foreground and end when the app is hidden.'],
] as const;

export function Diagnostics() {
  return <>
    <PageTitle tag="System status" title="Capability diagnostics" desc="See what is available in this build and what needs further setup or testing." />
    <section className="panel diagnostics">
      {capabilities.map(([label, status, detail]) => <article className="source" key={label}>
        <div><h3>{label}</h3><p>{detail}</p></div><span className={'chip ' + (status === 'Working' ? 'positive' : '')}>{status}</span>
      </article>)}
    </section>
  </>;
}
