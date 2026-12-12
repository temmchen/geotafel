// passkey.js – Anmelden und Registrieren mit Passkey im Browser (WebAuthn, Abschnitt 7.3). Die Optionen kommen als
// JSON vom Server (docs/PROTOKOLL.md); hier werden sie in ArrayBuffer umgewandelt, `navigator.credentials` wird
// gefragt und die Antwort wieder als JSON an den Server geschickt. Das Ergebnis ist ein Sitzungstoken.
import { nachB64, vonB64 } from './b64.js';
import { anfrage, setzeToken } from './konto.js';

export const istPasskeyMoeglich = () =>
  typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials && !!navigator.credentials.create;

const zuPuffer = (b64) => { const b = vonB64(b64); if (!b) throw new Error('passkey'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const zuB64 = (puffer) => nachB64(new Uint8Array(puffer));

/// Optionen (JSON des Servers) → Optionen für navigator.credentials
export function optionenAusJson(o) {
  const aus = { ...o, challenge: zuPuffer(o.challenge) };
  if (o.user) aus.user = { ...o.user, id: zuPuffer(o.user.id) };
  for (const f of ['excludeCredentials', 'allowCredentials']) {
    if (Array.isArray(o[f])) aus[f] = o[f].map((c) => ({ ...c, id: zuPuffer(c.id) }));
  }
  return aus;
}

/// Antwort des Authenticators → JSON für den Server
export function antwortAlsJson(c) {
  const r = c.response;
  const aus = {
    id: c.id, rawId: zuB64(c.rawId), type: c.type,
    clientExtensionResults: c.getClientExtensionResults ? c.getClientExtensionResults() : {},
    response: { clientDataJSON: zuB64(r.clientDataJSON) },
  };
  if (c.authenticatorAttachment) aus.authenticatorAttachment = c.authenticatorAttachment;
  if (r.attestationObject) {
    aus.response.attestationObject = zuB64(r.attestationObject);
    if (r.getTransports) aus.response.transports = r.getTransports();
  }
  if (r.authenticatorData) aus.response.authenticatorData = zuB64(r.authenticatorData);
  if (r.signature) aus.response.signature = zuB64(r.signature);
  if (r.userHandle) aus.response.userHandle = zuB64(r.userHandle);
  return aus;
}

async function frageAuthenticator(art, optionen) {
  try {
    const c = await (art === 'create' ? navigator.credentials.create({ publicKey: optionen }) : navigator.credentials.get({ publicKey: optionen }));
    if (!c) throw new Error('abgebrochen');
    return c;
  } catch (e) {
    const x = new Error(e && e.name === 'NotAllowedError' ? 'abgebrochen' : 'passkey');
    x.kennung = x.message;
    throw x;
  }
}

/// Registrieren (einmalig, mit Einladungscode); liefert { token, konto, bis } und merkt das Token im Speicher
export async function registriere(server, einladung) {
  if (!istPasskeyMoeglich()) throw Object.assign(new Error('passkey'), { kennung: 'nicht_moeglich' });
  const { vorgang, optionen } = await anfrage(server, '/api/passkey/registrieren/optionen', { body: { einladung } });
  const c = await frageAuthenticator('create', optionenAusJson(optionen));
  const ergebnis = await anfrage(server, '/api/passkey/registrieren', { body: { vorgang, antwort: antwortAlsJson(c) } });
  setzeToken(ergebnis);
  return ergebnis;
}

/// Anmelden mit vorhandenem Passkey (Face ID / Touch ID / Sicherheitsschlüssel)
export async function melde(server) {
  if (!istPasskeyMoeglich()) throw Object.assign(new Error('passkey'), { kennung: 'nicht_moeglich' });
  const { vorgang, optionen } = await anfrage(server, '/api/passkey/anmelden/optionen', { body: {} });
  const c = await frageAuthenticator('get', optionenAusJson(optionen));
  const ergebnis = await anfrage(server, '/api/passkey/anmelden', { body: { vorgang, antwort: antwortAlsJson(c) } });
  setzeToken(ergebnis);
  return ergebnis;
}
