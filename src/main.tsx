import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router';
import { Activity, CarFront, House, Languages, Mic, QrCode, Radar, UserRound } from 'lucide-react';
import { MotionConfig } from 'framer-motion';
import { registerSW } from 'virtual:pwa-register';
import './styles.css';
import { Brand, Connectivity, ParkedNotice, useConnectivity } from './ui';
import { hydrateSettings, useDriver } from './core/state';
import { Home, Diagnostics, Profile, RadarPage } from './pages/Dashboard';
import { CopilotPage, LanguagePage } from './pages/Language';
import { PassengerPage, RidePage } from './pages/Passenger';

if (import.meta.env.PROD && 'serviceWorker' in navigator) registerSW({ immediate: true });

const navigation = [
  { label: 'Home', route: '/', Icon: House },
  { label: 'Language', route: '/language', Icon: Languages },
  { label: 'Passenger', route: '/passenger', Icon: QrCode },
  { label: 'Radar', route: '/radar', Icon: Radar },
  { label: 'Profile', route: '/profile', Icon: UserRound },
];

function DriverApp() {
  const online = useConnectivity();
  const { pathname } = useLocation();
  const ready = useDriver((state) => state.ready);
  const driving = useDriver((state) => state.settings.driving);
  const storageIssue = useDriver((state) => state.storageIssue);
  const revision = useDriver((state) => state.revision);
  const [conversation, setConversation] = useState(false);
  const [passengerId, setPassengerId] = useState('');
  const locked = driving && !['/', '/voice'].includes(pathname);
  useEffect(() => { if (driving) setConversation(false); }, [driving]);

  return <div className="app-frame">
    <aside className="sidebar">
      <div className="sidebar-brand"><Brand /></div>
      <nav className="navigation" aria-label="Main navigation">
        {navigation.map(({ label, route, Icon }) =>
          <NavLink key={route} to={route} end className="nav-item"><Icon size={19} strokeWidth={1.8} /><span>{label}</span></NavLink>
        )}
      </nav>
      <NavLink to="/voice" className="sidebar-voice"><Mic size={18} /><span>Voice Copilot</span></NavLink>
      <div className="sidebar-end"><NavLink to="/diagnostics" className="nav-item"><Activity size={18} /> Diagnostics</NavLink></div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="desktop-context"><CarFront size={18} /><span>Driver workspace</span></div>
        <div className="mobile-brand"><Brand /></div>
        <div className="top-actions"><Connectivity online={online} /><Link to="/voice" className="mobile-voice icon-button" aria-label="Voice Copilot"><Mic size={19} /></Link></div>
      </header>
      <main className="main-content" id="main">
        {storageIssue && <p className="notice" role="status">{storageIssue}</p>}
        {!ready ? <p role="status">Loading TaxiDock…</p> : locked ? <ParkedNotice /> :
          <Routes key={revision}>
            <Route index element={<Home online={online} />} />
            <Route path="language" element={<LanguagePage session={conversation} setSession={setConversation} />} />
            <Route path="passenger" element={<PassengerPage id={passengerId} setId={setPassengerId} />} />
            <Route path="radar" element={<RadarPage />} />
            <Route path="profile" element={<Profile onReset={() => { setConversation(false); setPassengerId(''); }} />} />
            <Route path="diagnostics" element={<Diagnostics />} />
            <Route path="voice" element={<CopilotPage setSession={setConversation} />} />
            <Route path="*" element={<section className="panel spaced"><h1>Page unavailable</h1><Link to="/">Return home</Link></section>} />
          </Routes>}
      </main>
    </div>
  </div>;
}

function App() {
  const theme = useDriver((state) => state.settings.theme);
  const { pathname } = useLocation();
  useEffect(() => { void hydrateSettings(); }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#edf2ef' : '#0a0e0f');
  }, [theme]);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return <MotionConfig reducedMotion="user">
    <Routes>
      <Route path="/ride/:id" element={<RidePage />} />
      <Route path="*" element={<DriverApp />} />
    </Routes>
  </MotionConfig>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><HashRouter><App /></HashRouter></StrictMode>);
