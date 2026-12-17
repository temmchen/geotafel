// konto.js – Sitzung des Kontos (Passkey) auf diesem Gerät. Das Sitzungstoken liegt NUR im Speicher der Seite
// (docs/PROTOKOLL.md: keine Cookies, nichts in localStorage). „Abmelden“ widerruft das Token am Server und löscht
// alles, was dieses Gerät von der Kopplung und dem Konto hält (siehe `loescheAlles`).
import { serverAdresse } from './konfig.js';

const ZUSTAND = { token: null, konto: null, bis: 0 };
const hoerer = new Set();
/// Schlüssel im Speicher dieses Geräts, die die Kopplung selbst angelegt hat
export const SPEICHER_SCHLUESSEL = ['geotafel.kopplung', 'geotafel.notizen'];   // Einstellung zur Inaktivität, Notizen des Handys
export const SITZUNG_SCHLUESSEL = ['geotafel-handy', 'geotafel-kopplung-tafel'];

export const kontoStatus = () => ({
  angemeldet: !!ZUSTAND.token && (!ZUSTAND.bis || ZUSTAND.bis > Date.now()),
  konto: ZUSTAND.konto,
  bis: ZUSTAND.bis,
});
export const kontoToken = () => (kontoStatus().angemeldet ? ZUSTAND.token : null);
export const beiKonto = (fn) => { hoerer.add(fn); return () => hoerer.delete(fn); };
const melde = () => { for (const f of Array.from(hoerer)) { try { f(kontoStatus()); } catch (e) { /* weiter */ } } };

/// `bis` darf Sekunden, Millisekunden oder ein Datumstext sein
export function alsMillisekunden(bis) {
  if (typeof bis === 'string') { const t = Date.parse(bis); return Number.isFinite(t) ? t : 0; }
  if (typeof bis === 'number' && Number.isFinite(bis)) return bis < 1e12 ? bis * 1000 : bis;
  return 0;
}

export function setzeToken({ token, konto, bis }) {
  if (typeof token !== 'string' || token.length < 16) return false;
  ZUSTAND.token = token;
  ZUSTAND.konto = typeof konto === 'string' ? konto : (konto && konto.name) || null;
  ZUSTAND.bis = alsMillisekunden(bis);
  melde();
  return true;
}

export function vergissToken() {
  ZUSTAND.token = null;
  ZUSTAND.konto = null;
  ZUSTAND.bis = 0;
  melde();
}

/// löscht alle Spuren der Kopplung und des Kontos auf diesem Gerät (Speicher, Sitzungsspeicher)
export function loescheAlles() {
  // gesperrter Speicher (Cookies blockiert): schon der Zugriff wirft
  const hole = (name) => { try { return globalThis[name] || null; } catch (e) { return null; } };
  for (const [s, liste] of [[hole('localStorage'), SPEICHER_SCHLUESSEL], [hole('sessionStorage'), SITZUNG_SCHLUESSEL]]) {
    if (!s) continue;
    try {
      for (const k of liste) s.removeItem(k);
      for (let i = s.length - 1; i >= 0; i--) {
        const k = s.key(i);
        if (k && /^geotafel[.-](konto|kopplung|handy)/.test(k)) s.removeItem(k);
      }
    } catch (e) { /* gesperrt */ }
  }
}

/// Abmelden: Token am Server ungültig machen (wenn möglich), dann alles lokal löschen
export async function abmelden(server = serverAdresse()) {
  const token = ZUSTAND.token;
  vergissToken();
  loescheAlles();
  if (token && server) {
    try { await fetch(server + '/api/abmelden', { method: 'POST', headers: { Authorization: 'Bearer ' + token } }); } catch (e) { /* offline: das Token läuft von selbst ab */ }
  }
}

/// Konto löschen: Konto, Passkeys und Sitzungen am Server entfernen (Abschnitt 7.8), dann alles lokal löschen
export async function kontoLoeschen(server = serverAdresse()) {
  const token = ZUSTAND.token;
  if (!token || !server) return false;
  await anfrage(server, '/api/konto/loeschen', { token });
  vergissToken();
  loescheAlles();
  return true;
}

// MARK: einfache Aufrufe der Schnittstelle

export async function anfrage(server, weg, { methode = 'POST', body, token } = {}) {
  const kopf = {};
  if (body !== undefined) kopf['Content-Type'] = 'application/json';
  if (token) kopf.Authorization = 'Bearer ' + token;
  let antwort;
  try {
    antwort = await fetch(server + weg, { method: methode, headers: kopf, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch (e) {
    const x = new Error('netz');
    x.kennung = 'netz';
    throw x;
  }
  let daten = null;
  try { daten = await antwort.json(); } catch (e) { /* keine JSON-Antwort */ }
  if (!antwort.ok) {
    const x = new Error((daten && daten.fehler) || 'http_' + antwort.status);
    x.kennung = (daten && daten.fehler) || 'http_' + antwort.status;
    x.status = antwort.status;
    throw x;
  }
  return daten || {};
}

/// Tafel für die Sitzung freischalten (Handy mit Konto): POST /api/freigabe
export function freigeben(server, raum) {
  const token = kontoToken();
  if (!token) return Promise.reject(Object.assign(new Error('token'), { kennung: 'token' }));
  return anfrage(server, '/api/freigabe', { body: { raum }, token });
}
