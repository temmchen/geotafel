// Konten, Passkeys und Sitzungstokens (ein einziges Durable Object mit SQLite-Speicher).
// Gespeichert werden nur: Konto-Kennung, öffentlicher Passkey-Schlüssel, Zähler, Hashes der Tokens.
// Namen, E-Mail-Adressen oder Inhalte gibt es nicht. Tokens liegen nur als Hash im Speicher.
import { DurableObject } from 'cloudflare:workers';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { gleichText, hash, zahl, zufall } from './hilfe.js';

const VORGANG_MS = 5 * 60_000; // Challenge: einmal, 5 Minuten

function vonBase64url(text) {
  const s = text.replaceAll('-', '+').replaceAll('_', '/');
  const roh = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(roh, (c) => c.charCodeAt(0));
}

export class Konten extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS konten (id TEXT PRIMARY KEY, erstellt INTEGER NOT NULL)');
    this.sql.exec(`CREATE TABLE IF NOT EXISTS passkeys (
      id TEXT PRIMARY KEY, konto TEXT NOT NULL, schluessel BLOB NOT NULL,
      zaehler INTEGER NOT NULL, transports TEXT)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS tokens (
      hash TEXT PRIMARY KEY, konto TEXT NOT NULL, bis INTEGER NOT NULL, freigabe INTEGER NOT NULL DEFAULT 0)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS vorgaenge (
      id TEXT PRIMARY KEY, art TEXT NOT NULL, challenge TEXT NOT NULL, konto TEXT, bis INTEGER NOT NULL)`);
  }

  get tokenMs() { return zahl(this.env.TOKEN_STUNDEN, 12) * 3600_000; }

  // ----- Registrieren -----

  /** Schritt 1: Einladung prüfen, Challenge ausstellen. */
  async registrierenOptionen(einladung) {
    this.aufraeumen();
    const soll = this.env.EINLADUNG;
    if (typeof einladung !== 'string' || !einladung || typeof soll !== 'string' || !soll
      || !gleichText(await hash(einladung), await hash(soll))) {
      return { fehler: 'einladung', status: 403 };
    }
    const konto = zufall(16);
    const optionen = await generateRegistrationOptions({
      rpName: 'Geotafel',
      rpID: this.env.RP_ID,
      userName: 'geotafel-' + konto.slice(0, 6),
      userDisplayName: 'Geotafel',
      userID: vonBase64url(konto),
      attestationType: 'none',
      authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
    });
    const vorgang = this.vorgangAnlegen('reg', optionen.challenge, konto);
    return { ok: true, vorgang, optionen };
  }

  /** Schritt 2: Antwort des Authenticators prüfen, Konto und Passkey anlegen. */
  async registrieren(vorgangId, antwort, ursprung) {
    const v = this.vorgangNehmen(vorgangId, 'reg');
    if (!v) return { fehler: 'passkey', status: 401 };
    let pruefung;
    try {
      pruefung = await verifyRegistrationResponse({
        response: antwort,
        expectedChallenge: v.challenge,
        expectedOrigin: ursprung,
        expectedRPID: this.env.RP_ID,
        requireUserPresence: true,
        requireUserVerification: false,
      });
    } catch {
      return { fehler: 'passkey', status: 401 };
    }
    if (!pruefung.verified) return { fehler: 'passkey', status: 401 };
    const c = pruefung.registrationInfo.credential;
    const vorhanden = this.sql.exec('SELECT 1 FROM passkeys WHERE id = ?', c.id).toArray();
    if (vorhanden.length) return { fehler: 'passkey', status: 409 };
    const jetzt = Date.now();
    this.sql.exec('INSERT INTO konten (id, erstellt) VALUES (?, ?)', v.konto, jetzt);
    this.sql.exec(
      'INSERT INTO passkeys (id, konto, schluessel, zaehler, transports) VALUES (?, ?, ?, ?, ?)',
      c.id, v.konto, c.publicKey, c.counter, JSON.stringify(c.transports ?? []),
    );
    const t = await this.tokenAusstellen(v.konto, false);
    return { ok: true, token: t.token, konto: v.konto, bis: t.bis };
  }

  // ----- Anmelden -----

  async anmeldenOptionen() {
    this.aufraeumen();
    const optionen = await generateAuthenticationOptions({
      rpID: this.env.RP_ID,
      userVerification: 'preferred',
    });
    const vorgang = this.vorgangAnlegen('auth', optionen.challenge, null);
    return { ok: true, vorgang, optionen };
  }

  async anmelden(vorgangId, antwort, ursprung) {
    const v = this.vorgangNehmen(vorgangId, 'auth');
    if (!v) return { fehler: 'passkey', status: 401 };
    const id = antwort && typeof antwort.id === 'string' ? antwort.id : null;
    const zeile = id ? this.sql.exec('SELECT * FROM passkeys WHERE id = ?', id).toArray()[0] : null;
    if (!zeile) return { fehler: 'passkey', status: 401 };
    let pruefung;
    try {
      pruefung = await verifyAuthenticationResponse({
        response: antwort,
        expectedChallenge: v.challenge,
        expectedOrigin: ursprung,
        expectedRPID: this.env.RP_ID,
        credential: {
          id: zeile.id,
          publicKey: new Uint8Array(zeile.schluessel),
          counter: zeile.zaehler,
          transports: JSON.parse(zeile.transports || '[]'),
        },
        requireUserVerification: false,
      });
    } catch {
      return { fehler: 'passkey', status: 401 };
    }
    if (!pruefung.verified) return { fehler: 'passkey', status: 401 };
    this.sql.exec('UPDATE passkeys SET zaehler = ? WHERE id = ?', pruefung.authenticationInfo.newCounter, zeile.id);
    const t = await this.tokenAusstellen(zeile.konto, false);
    return { ok: true, token: t.token, konto: zeile.konto, bis: t.bis };
  }

  // ----- Tokens -----

  /** Gibt {konto, bis, freigabe} zurück, wenn das Token gültig ist, sonst null. */
  async tokenPruefen(token) {
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
    this.aufraeumen();
    const zeile = this.sql.exec('SELECT konto, bis, freigabe FROM tokens WHERE hash = ?', await hash(token)).toArray()[0];
    if (!zeile || zeile.bis <= Date.now()) return null;
    return { konto: zeile.konto, bis: zeile.bis, freigabe: zeile.freigabe === 1 };
  }

  /** Eigenes Token für die Tafel eines Raums (läuft nie länger als das Token des Handys). */
  async freigabeTokenAusstellen(konto, bisMax) {
    const t = await this.tokenAusstellen(konto, true, bisMax);
    return { ok: true, token: t.token, konto, bis: t.bis };
  }

  async abmelden(token) {
    const p = await this.tokenPruefen(token);
    if (!p) return { fehler: 'token', status: 401 };
    this.sql.exec('DELETE FROM tokens WHERE hash = ?', await hash(token));
    return { ok: true };
  }

  /** Löscht Konto, Passkeys und alle Tokens. */
  async kontoLoeschen(token) {
    const p = await this.tokenPruefen(token);
    if (!p) return { fehler: 'token', status: 401 };
    this.sql.exec('DELETE FROM tokens WHERE konto = ?', p.konto);
    this.sql.exec('DELETE FROM passkeys WHERE konto = ?', p.konto);
    this.sql.exec('DELETE FROM vorgaenge WHERE konto = ?', p.konto);
    this.sql.exec('DELETE FROM konten WHERE id = ?', p.konto);
    return { ok: true };
  }

  // ----- Innenleben -----

  async tokenAusstellen(konto, freigabe, bisMax = Infinity) {
    const token = zufall(32);
    const bis = Math.min(Date.now() + this.tokenMs, bisMax);
    this.sql.exec('INSERT INTO tokens (hash, konto, bis, freigabe) VALUES (?, ?, ?, ?)', await hash(token), konto, bis, freigabe ? 1 : 0);
    return { token, bis };
  }

  vorgangAnlegen(art, challenge, konto) {
    const id = zufall(18);
    this.sql.exec('INSERT INTO vorgaenge (id, art, challenge, konto, bis) VALUES (?, ?, ?, ?, ?)', id, art, challenge, konto, Date.now() + VORGANG_MS);
    return id;
  }

  /** Holt einen Vorgang und löscht ihn sofort (einmalig, auch bei späterem Fehlschlag). */
  vorgangNehmen(id, art) {
    if (typeof id !== 'string' || id.length > 64) return null;
    const zeile = this.sql.exec('SELECT * FROM vorgaenge WHERE id = ?', id).toArray()[0];
    if (!zeile) return null;
    this.sql.exec('DELETE FROM vorgaenge WHERE id = ?', id);
    if (zeile.art !== art || zeile.bis <= Date.now()) return null;
    return zeile;
  }

  aufraeumen() {
    const jetzt = Date.now();
    this.sql.exec('DELETE FROM tokens WHERE bis <= ?', jetzt);
    this.sql.exec('DELETE FROM vorgaenge WHERE bis <= ?', jetzt);
  }
}
