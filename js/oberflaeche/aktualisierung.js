// aktualisierung.js – meldet sw.js an (Offline-Fähigkeit) und zeigt an, wenn eine neue Version geladen ist.
// Muster aus eigener App temmchen/fx991 (js/app.js, Service-Worker-Anmeldung, MIT), angepasst: die laufende
// Seite wird nie neu geladen; die neue Version gilt ab dem nächsten Öffnen.
// Entwicklung: auf localhost mit ?sw=0 ohne Service Worker (ein vorhandener wird abgemeldet).
// Stick-Fassung (file://): kein Service Worker, keine Hinweise auf neue Versionen.
import { meldung } from './meldung.js';
import { istStick } from '../kern/umgebung.js';

const PRUEFABSTAND = 30 * 60 * 1000;   // höchstens alle 30 min beim Zurückkehren nach einer neuen Version sehen

export function einrichten(k) {
  if (istStick()) return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!/^https?:$/.test(location.protocol)) return;
  // gesperrter Seitenspeicher (Cookies blockiert, privates Fenster in Firefox): schon der Zugriff kann werfen
  let sw = null;
  try { sw = navigator.serviceWorker; } catch (e) { sw = null; }
  if (!sw) return;
  const lokal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const url = k.url || new URLSearchParams(location.search);
  if (lokal && url.get('sw') === '0') {
    sw.getRegistrations().then((liste) => liste.forEach((r) => r.unregister())).catch(() => {});
    return;
  }

  let gemeldet = false;
  const bereit = () => {
    if (gemeldet || !sw.controller) return;    // erste Installation: kein Hinweis
    gemeldet = true;
    meldung(k.t('speicher.neueVersion'), { dauer: 10000 });
  };
  const beobachte = (w) => {
    if (!w) return;
    w.addEventListener('statechange', () => { if (w.state === 'installed') bereit(); });
  };

  let reg = null;
  let letztePruefung = Date.now();
  sw.register('sw.js').then((r) => {
    reg = r;
    if (r.waiting) bereit();
    beobachte(r.installing);
    r.addEventListener('updatefound', () => beobachte(r.installing));
  }).catch(() => { /* ohne Offline-Fähigkeit */ });

  // länger offene App (Tablet, Handy): beim Zurückkehren nach einer neuen Version sehen
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !reg || Date.now() - letztePruefung < PRUEFABSTAND) return;
    letztePruefung = Date.now();
    reg.update().catch(() => {});
  });
}
