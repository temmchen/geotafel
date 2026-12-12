// Verschlüsselung wie im Protokoll: AES-256-GCM, frisches 96-Bit-IV, AAD = "<Raum>|<Absender>".
import { webcrypto } from 'node:crypto';

const { subtle } = webcrypto;
const kodierer = new TextEncoder();

export const b64u = (bytes) => Buffer.from(bytes).toString('base64url');
export const vonB64u = (text) => new Uint8Array(Buffer.from(text, 'base64url'));

export async function schluesselErzeugen() {
  const roh = webcrypto.getRandomValues(new Uint8Array(32));
  const key = await subtle.importKey('raw', roh, 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { roh, text: b64u(roh), key };
}

export async function verschluesseln(schluessel, raum, absender, objekt) {
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const nutz = await subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: kodierer.encode(`${raum}|${absender}`) },
    schluessel.key,
    kodierer.encode(JSON.stringify(objekt)),
  );
  return { iv: b64u(iv), nutz: b64u(new Uint8Array(nutz)) };
}

export async function entschluesseln(schluessel, raum, absender, { iv, nutz }) {
  const klar = await subtle.decrypt(
    { name: 'AES-GCM', iv: vonB64u(iv), additionalData: kodierer.encode(`${raum}|${absender}`) },
    schluessel.key,
    vonB64u(nutz),
  );
  return JSON.parse(new TextDecoder().decode(klar));
}
