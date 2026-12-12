// Gemeinsame kleine Helfer des Kopplungs-Servers. Nie Inhalte, Codes oder Tokens protokollieren.

export const VERSION = '1.0.0';

const kodierer = new TextEncoder();

/** Bytes -> base64url (ohne Füllzeichen). */
export function kodiere(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/** n Zufallsbytes als base64url. */
export function zufall(n) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return kodiere(b);
}

/** SHA-256 eines Textes als base64url (Geheimnisse liegen nur als Hash im Speicher). */
export async function hash(text) {
  const d = await crypto.subtle.digest('SHA-256', kodierer.encode(String(text)));
  return kodiere(new Uint8Array(d));
}

/** Vergleich in gleichbleibender Zeit (zwei Hashes gleicher Länge). */
export function gleichText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Zahl aus einer Umgebungsvariablen, sonst Standardwert. */
export function zahl(wert, standard) {
  if (wert === undefined || wert === null || wert === '') return standard;
  const n = Number(wert);
  return Number.isFinite(n) && n > 0 ? n : standard;
}

/** Länge in Bytes (UTF-8). Zeichen sind nie länger als ihre Bytes, daher genügt bei langen Texten die Zeichenzahl. */
export function utf8Laenge(text) {
  return kodierer.encode(text).length;
}

export const RAUM_FORM = /^[A-Za-z0-9_-]{22}$/;

/** Zugehöriger Namensraum, gebunden an den Datenstandort (`JURISDICTION`, Standard „eu“). */
export function bereich(namensraum, env) {
  const j = env.JURISDICTION === undefined ? 'eu' : env.JURISDICTION;
  return j ? namensraum.jurisdiction(j) : namensraum;
}

/** Prüft einen Ursprung gegen die erlaubte Liste (`http://localhost:*` = beliebiger Port). */
export function ursprungErlaubt(ursprung, env) {
  if (!ursprung) return false;
  const liste = String(env.ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  for (const eintrag of liste) {
    if (eintrag === ursprung) return true;
    if (eintrag.endsWith(':*')) {
      const kopf = eintrag.slice(0, -1);
      if (ursprung.startsWith(kopf) && /^\d{1,5}$/.test(ursprung.slice(kopf.length))) return true;
    }
  }
  return false;
}
