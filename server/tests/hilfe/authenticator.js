// Software-Authenticator für Tests: ES256 (ECDSA P-256) mit WebCrypto, attestationObject mit fmt "none".
import { webcrypto, createHash } from 'node:crypto';
import { b64u, vonB64u } from './krypto.js';

const { subtle } = webcrypto;
const kodierer = new TextEncoder();

// ---- kleine CBOR-Kodierung (nur, was gebraucht wird) ----
function kopf(grossTyp, n) {
  if (n < 24) return Uint8Array.of((grossTyp << 5) | n);
  if (n < 256) return Uint8Array.of((grossTyp << 5) | 24, n);
  return Uint8Array.of((grossTyp << 5) | 25, n >> 8, n & 255);
}
function verbinden(...teile) {
  const gesamt = new Uint8Array(teile.reduce((s, t) => s + t.length, 0));
  let o = 0;
  for (const t of teile) { gesamt.set(t, o); o += t.length; }
  return gesamt;
}
export function cbor(wert) {
  if (typeof wert === 'number') return wert >= 0 ? kopf(0, wert) : kopf(1, -1 - wert);
  if (typeof wert === 'string') { const b = kodierer.encode(wert); return verbinden(kopf(3, b.length), b); }
  if (wert instanceof Uint8Array) return verbinden(kopf(2, wert.length), wert);
  if (wert instanceof Map) {
    return verbinden(kopf(5, wert.size), ...[...wert].flatMap(([k, v]) => [cbor(k), cbor(v)]));
  }
  throw new Error('CBOR: Typ nicht unterstützt');
}

const sha256 = (daten) => new Uint8Array(createHash('sha256').update(daten).digest());

/** Rohe ECDSA-Signatur (r‖s) in DER umwandeln, wie WebAuthn sie erwartet. */
function nachDer(roh) {
  const ganz = (x) => {
    let i = 0;
    while (i < x.length - 1 && x[i] === 0) i++;
    x = x.slice(i);
    if (x[0] & 0x80) x = verbinden(Uint8Array.of(0), x);
    return verbinden(Uint8Array.of(0x02, x.length), x);
  };
  const r = ganz(roh.slice(0, 32));
  const s = ganz(roh.slice(32));
  return verbinden(Uint8Array.of(0x30, r.length + s.length), r, s);
}

function zaehlerBytes(n) { return Uint8Array.of((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255); }

export class TestAuthenticator {
  static async neu() {
    const paar = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const roh = new Uint8Array(await subtle.exportKey('raw', paar.publicKey)); // 04 ‖ x ‖ y
    const a = new TestAuthenticator();
    a.paar = paar;
    a.x = roh.slice(1, 33);
    a.y = roh.slice(33, 65);
    a.credId = webcrypto.getRandomValues(new Uint8Array(16));
    a.id = b64u(a.credId);
    return a;
  }

  authData({ rpId, flags, zaehler, mitSchluessel }) {
    const teile = [sha256(kodierer.encode(rpId)), Uint8Array.of(flags), zaehlerBytes(zaehler)];
    if (mitSchluessel) {
      const cose = cbor(new Map([[1, 2], [3, -7], [-1, 1], [-2, this.x], [-3, this.y]]));
      teile.push(new Uint8Array(16), Uint8Array.of(this.credId.length >> 8, this.credId.length & 255), this.credId, cose);
    }
    return verbinden(...teile);
  }

  /** Antwort auf `navigator.credentials.create` (JSON-Form wie bei WebAuthn Level 3). */
  async registrieren(optionen, { ursprung, rpId = optionen.rp.id, zaehler = 0, up = true, uv = true } = {}) {
    const clientDaten = kodierer.encode(JSON.stringify({
      type: 'webauthn.create', challenge: optionen.challenge, origin: ursprung, crossOrigin: false,
    }));
    const flags = (up ? 0x01 : 0) | (uv ? 0x04 : 0) | 0x40;
    const authData = this.authData({ rpId, flags, zaehler, mitSchluessel: true });
    const attestation = cbor(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', authData]]));
    return {
      id: this.id,
      rawId: this.id,
      type: 'public-key',
      response: { clientDataJSON: b64u(clientDaten), attestationObject: b64u(attestation), transports: ['internal'] },
      clientExtensionResults: {},
      authenticatorAttachment: 'platform',
    };
  }

  /** Antwort auf `navigator.credentials.get`. */
  async anmelden(optionen, { ursprung, rpId = optionen.rpId, zaehler = 1, up = true, uv = true, challenge } = {}) {
    const clientDaten = kodierer.encode(JSON.stringify({
      type: 'webauthn.get', challenge: challenge ?? optionen.challenge, origin: ursprung, crossOrigin: false,
    }));
    const flags = (up ? 0x01 : 0) | (uv ? 0x04 : 0);
    const authData = this.authData({ rpId, flags, zaehler, mitSchluessel: false });
    const signiert = verbinden(authData, sha256(clientDaten));
    const roh = new Uint8Array(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, this.paar.privateKey, signiert));
    return {
      id: this.id,
      rawId: this.id,
      type: 'public-key',
      response: {
        clientDataJSON: b64u(clientDaten),
        authenticatorData: b64u(authData),
        signature: b64u(nachDer(roh)),
        userHandle: b64u(kodierer.encode('x')),
      },
      clientExtensionResults: {},
      authenticatorAttachment: 'platform',
    };
  }
}

export { vonB64u };
