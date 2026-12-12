// b64.js – base64url (ohne Füllzeichen) und UTF-8 ohne DOM: läuft auch in JavaScriptCore (Tests) und im Browser.
// Das Protokoll (docs/PROTOKOLL.md) benutzt base64url für Schlüssel, Codes, Raum-IDs, IV und Nutzdaten.

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const STD = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const UMKEHR = new Int16Array(128).fill(-1);
for (let i = 0; i < 64; i++) UMKEHR[ABC.charCodeAt(i)] = i;

/// Bytes → base64url ohne Füllzeichen
export function nachB64(bytes) {
  let s = '';
  const n = bytes.length;
  for (let i = 0; i < n; i += 3) {
    const a = bytes[i], b = i + 1 < n ? bytes[i + 1] : 0, c = i + 2 < n ? bytes[i + 2] : 0;
    s += ABC[a >> 2] + ABC[((a & 3) << 4) | (b >> 4)];
    if (i + 1 < n) s += ABC[((b & 15) << 2) | (c >> 6)];
    if (i + 2 < n) s += ABC[c & 63];
  }
  return s;
}

/// Bytes → gewöhnliches base64 mit Füllzeichen (für data:-URLs)
export function nachB64Std(bytes) {
  const u = nachB64(bytes);
  let s = '';
  for (let i = 0; i < u.length; i++) s += STD[ABC.indexOf(u[i])];
  while (s.length % 4) s += '=';
  return s;
}

/// base64url (auch mit Füllzeichen oder + und /) → Bytes; null bei ungültigen Zeichen
export function vonB64(text) {
  if (typeof text !== 'string') return null;
  const t = text.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  if (t.length % 4 === 1) return null;
  const aus = new Uint8Array(Math.floor(t.length * 3 / 4));
  let o = 0, puffer = 0, bits = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    const v = c < 128 ? UMKEHR[c] : -1;
    if (v < 0) return null;
    puffer = (puffer << 6) | v;
    bits += 6;
    if (bits >= 8) { bits -= 8; aus[o++] = (puffer >> bits) & 255; puffer &= (1 << bits) - 1; }
  }
  return aus.subarray(0, o);
}

/// Länge einer base64url-Zeichenkette für n Bytes
export const b64Laenge = (n) => Math.ceil(n * 4 / 3);

/// Zeichenkette → UTF-8-Bytes
export function utf8Bytes(text) {
  const s = String(text);
  const aus = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
    }
    if (c < 0x80) aus.push(c);
    else if (c < 0x800) aus.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) aus.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else aus.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return new Uint8Array(aus);
}

/// UTF-8-Bytes → Zeichenkette (ungültige Folgen werden zu U+FFFD)
export function utf8Text(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length;) {
    const b = bytes[i++];
    let c;
    if (b < 0x80) c = b;
    else if (b >= 0xc2 && b < 0xe0 && i < bytes.length) c = ((b & 31) << 6) | (bytes[i++] & 63);
    else if (b >= 0xe0 && b < 0xf0 && i + 1 < bytes.length) { c = ((b & 15) << 12) | ((bytes[i] & 63) << 6) | (bytes[i + 1] & 63); i += 2; }
    else if (b >= 0xf0 && b < 0xf5 && i + 2 < bytes.length) {
      c = ((b & 7) << 18) | ((bytes[i] & 63) << 12) | ((bytes[i + 1] & 63) << 6) | (bytes[i + 2] & 63); i += 3;
    } else c = 0xfffd;
    if (c >= 0x10000) { c -= 0x10000; s += String.fromCharCode(0xd800 + (c >> 10), 0xdc00 + (c & 1023)); }
    else s += String.fromCharCode(c);
  }
  return s;
}

/// n Zufallsbytes als base64url (WebCrypto, sonst Fehler – nie ein schwacher Ersatz)
export function zufallB64(n) {
  const c = typeof crypto !== 'undefined' ? crypto : null;
  if (!c || !c.getRandomValues) throw new Error('Kein sicherer Zufall verfügbar');
  const b = new Uint8Array(n);
  c.getRandomValues(b);
  return nachB64(b);
}
