// krypto.js – Ende-zu-Ende-Verschlüsselung der Kopplung (WebCrypto, AES-256-GCM), siehe docs/PROTOKOLL.md:
//   nutz = base64url(AES-GCM(JSON)), iv = base64url(12 Zufallsbytes, je Nachricht neu),
//   AAD = UTF-8 von "<Raum>|<Absender>", Vergleichszahl = SHA-256(Schlüssel ‖ "<Raum>|<Handy>") → zwei Bytes mod 100.
// Der Schlüssel entsteht auf der Tafel und reist nur im Fragment des QR-Links; der Server sieht ihn nie.
import { nachB64, vonB64, utf8Bytes, utf8Text } from './b64.js';
import { vergleichszahlAusBytes } from './protokoll.js';

const sub = () => {
  const c = typeof crypto !== 'undefined' ? crypto : null;
  if (!c || !c.subtle) throw new Error('WebCrypto nicht verfügbar');
  return c.subtle;
};

/// neuer Schlüssel: 32 Zufallsbytes als base64url (43 Zeichen), mit WebCrypto erzeugt
export async function neuerSchluessel() {
  const s = sub();
  const k = await s.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  return nachB64(new Uint8Array(await s.exportKey('raw', k)));
}

/// base64url → CryptoKey (nicht auslesbar); null bei ungültigem Schlüssel
export async function schluesselAus(b64) {
  const b = vonB64(b64);
  if (!b || b.length !== 32) return null;
  return sub().importKey('raw', b, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export const aad = (raum, absender) => utf8Bytes(raum + '|' + absender);

/// verschlüsselt ein JSON-Objekt; liefert { iv, nutz }
export async function verschluessele(schluessel, raum, absender, objekt) {
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const roh = await sub().encrypt({ name: 'AES-GCM', iv, additionalData: aad(raum, absender), tagLength: 128 },
    schluessel, utf8Bytes(JSON.stringify(objekt)));
  return { iv: nachB64(iv), nutz: nachB64(new Uint8Array(roh)) };
}

/// entschlüsselt; null, wenn die Prüfung scheitert (falscher Schlüssel, falsche AAD, verändert) oder kein JSON
export async function entschluessele(schluessel, raum, von, iv, nutz) {
  try {
    const ivB = vonB64(iv), nB = vonB64(nutz);
    if (!ivB || ivB.length !== 12 || !nB || nB.length < 16) return null;
    const roh = await sub().decrypt({ name: 'AES-GCM', iv: ivB, additionalData: aad(raum, von), tagLength: 128 }, schluessel, nB);
    return JSON.parse(utf8Text(new Uint8Array(roh)));
  } catch (e) {
    return null;
  }
}

/// zweistellige Vergleichszahl („07“); beide Geräte rechnen sie aus Schlüssel, Raum und Handy-Kennung
export async function vergleichszahl(schluesselB64, raum, handyGeraet) {
  const k = vonB64(schluesselB64);
  if (!k) return null;
  const z = utf8Bytes(raum + '|' + handyGeraet);
  const eingabe = new Uint8Array(k.length + z.length);
  eingabe.set(k, 0);
  eingabe.set(z, k.length);
  return vergleichszahlAusBytes(new Uint8Array(await sub().digest('SHA-256', eingabe)));
}
