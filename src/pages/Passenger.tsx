import { useEffect, useState } from 'react';
import { ExternalLink, Link2, LockKeyhole, QrCode } from 'lucide-react';
import { useParams } from 'react-router';
import QRCode from 'qrcode';
import { createPassengerId, passengerLink, passengerTransport, validPassengerId } from '../core/services';
import { type Language } from '../core/phrases';
import { useDriver } from '../core/state';
import { Brand, PageTitle } from '../ui';
import { LanguageSelect } from './Language';

export function PassengerPage({ id, setId }: { id: string; setId(id: string): void }) {
  const qrEnabled = useDriver((state) => state.settings.qrEnabled);
  const update = useDriver((state) => state.update);
  const [qr, setQr] = useState<{ link: string; image: string }>();
  const [message, setMessage] = useState('');
  const [qrError, setQrError] = useState('');
  const link = id && qrEnabled ? passengerLink(window.location.origin, id) : '';

  useEffect(() => {
    if (!link) return;
    let active = true;
    void QRCode.toDataURL(link, { width: 288, margin: 4, errorCorrectionLevel: 'M' })
      .then((image) => { if (active) setQr({ link, image }); })
      .catch(() => { if (active) setQrError('The QR code could not be generated. Try generating a new code.'); });
    return () => { active = false; };
  }, [link]);

  function generate() {
    setQrError('');
    setMessage('');
    setId(createPassengerId());
  }

  return <>
    <PageTitle tag="Driver tools" title="Passenger Connect" desc="Give passengers a simple web page they can open by scanning a QR code." />
    <div className="page-columns">
      <section className="panel spaced qr-panel">
        <div className="section-heading"><h2>Passenger QR code</h2><span className="chip">{qrEnabled ? 'Local preview' : 'Disabled'}</span></div>
        {link && qr?.link === link ? <img className="qr-image" src={qr.image} width="288" height="288" alt="Passenger connection QR code" />
          : <div className="qr-empty"><QrCode size={50} strokeWidth={1.25} /><span>{link && !qrError ? 'Generating QR…' : 'Passenger QR'}</span></div>}
        {link && <p className="identifier"><span>Connection ID</span><code>{id}</code></p>}
        {qrError && <p role="alert" className="notice">{qrError}</p>}
        <div className="inline-wrap wrap">
          {qrEnabled && <button className="button primary" onClick={generate}>{id ? 'Generate new QR' : 'Generate QR code'}</button>}
          {link && <>
            <a href={link} target="_blank" rel="noopener noreferrer" className="button secondary"><ExternalLink size={16} /> Open preview</a>
            <button className="button secondary" onClick={async () => {
              try { await navigator.clipboard.writeText(link); setMessage('Passenger link copied.'); }
              catch { setMessage('Clipboard unavailable. Open the preview and copy its address.'); }
            }}><Link2 size={16} /> Copy link</button>
            <button className="button secondary" onClick={() => { setId(''); setMessage('QR cleared from this device.'); }}>Clear QR</button>
          </>}
        </div>
        {message && <p className="notice" role="status">{message}</p>}
      </section>
      <div className="stack">
        <section className="panel spaced">
          <h2>Connection status</h2>
          <p className="notice">{passengerTransport.configured ? 'Transport configured' : 'Cross-device communication unavailable. Passenger delivery requires a configured backend and a public HTTPS deployment.'}</p>
          <h3>Incoming requests</h3>
          <p>Requests will appear here when the service is connected.</p>
        </section>
        <section className="panel spaced">
          <h2 className="inline-wrap"><LockKeyhole size={18} /> Passenger privacy</h2>
          <label className="check-label"><input checked={qrEnabled} type="checkbox" onChange={(event) => {
            if (!event.target.checked) { setId(''); setMessage(''); }
            update({ qrEnabled: event.target.checked });
          }} /> Enable passenger QR sharing</label>
          <p>The code contains a random session identifier. Passenger names and contact details are never requested.</p>
        </section>
      </div>
    </div>
  </>;
}

const passengerCopy: Record<Language, readonly string[]> = {
  en: ['Your ride', 'Cross-device communication is unavailable. The fields below are a preview and cannot send requests.', 'Destination', 'Message', 'Temperature', 'Music', 'Optional feedback', 'Warmer', 'Cooler', 'Quiet ride', 'Play music'],
  sq: ['Udhëtimi juaj', 'Komunikimi mes pajisjeve nuk është i disponueshëm. Fushat më poshtë janë vetëm për parapamje.', 'Destinacioni', 'Mesazhi', 'Temperatura', 'Muzika', 'Përshtypje (opsionale)', 'Më ngrohtë', 'Më freskët', 'Pa muzikë', 'Vendosni muzikë'],
  it: ['Il suo viaggio', 'La comunicazione tra dispositivi non è disponibile. I campi qui sotto sono un’anteprima.', 'Destinazione', 'Messaggio', 'Temperatura', 'Musica', 'Commento facoltativo', 'Più caldo', 'Più fresco', 'Senza musica', 'Mettere della musica'],
  de: ['Ihre Fahrt', 'Die Kommunikation zwischen Geräten ist nicht verfügbar. Die folgenden Felder dienen als Vorschau.', 'Ziel', 'Nachricht', 'Temperatur', 'Musik', 'Optionales Feedback', 'Wärmer', 'Kühler', 'Ohne Musik', 'Musik abspielen'],
  fr: ['Votre trajet', 'La communication entre appareils est indisponible. Les champs ci-dessous sont un aperçu.', 'Destination', 'Message', 'Température', 'Musique', 'Avis facultatif', 'Plus chaud', 'Plus frais', 'Sans musique', 'Mettre de la musique'],
  es: ['Su viaje', 'La comunicación entre dispositivos no está disponible. Los campos siguientes son una vista previa.', 'Destino', 'Mensaje', 'Temperatura', 'Música', 'Comentarios opcionales', 'Más calor', 'Más fresco', 'Sin música', 'Poner música'],
  el: ['Η διαδρομή σας', 'Η επικοινωνία μεταξύ συσκευών δεν είναι διαθέσιμη. Τα παρακάτω πεδία είναι μόνο για προεπισκόπηση.', 'Προορισμός', 'Μήνυμα', 'Θερμοκρασία', 'Μουσική', 'Προαιρετικά σχόλια', 'Πιο ζεστά', 'Πιο δροσερά', 'Χωρίς μουσική', 'Αναπαραγωγή μουσικής'],
};

export function RidePage() {
  const { id = '' } = useParams();
  const [language, setLanguage] = useState<Language>('en');
  const [title, status, destination, message, temperature, music, feedback, warmer, cooler, quiet, play] = passengerCopy[language];
  return <main className="ride-page stack" lang={language}>
    <Brand />
    {!validPassengerId(id) ? <section className="panel spaced"><h1>Invalid passenger link</h1><p>Ask your driver for a new TaxiDock QR code.</p></section> :
      <>
        <h1>{title}</h1>
        <section className="panel spaced">
          <LanguageSelect label="Language" value={language} onChange={setLanguage} />
          <p className="notice" role="status">{status}</p>
          <label className="field">{destination}<input maxLength={160} autoComplete="off" /></label>
          <label className="field">{message}<textarea maxLength={240} autoComplete="off" /></label>
          <div className="ride-fields">
            <label className="field">{temperature}<select defaultValue=""><option value="">—</option><option value="warm">{warmer}</option><option value="cool">{cooler}</option></select></label>
            <label className="field">{music}<select defaultValue=""><option value="">—</option><option value="quiet">{quiet}</option><option value="music">{play}</option></select></label>
          </div>
          <label className="field">{feedback}<textarea maxLength={400} autoComplete="off" /></label>
        </section>
      </>}
  </main>;
}
