// Kopplungs-Server der Geotafel: Router, CORS, Ratenbegrenzung.
// Vertrag: docs/PROTOKOLL.md. Keine Inhalte, Codes, Schlüssel oder Tokens in Protokollen.
import { Raum } from './raum.js';
import { Konten } from './konten.js';
import { Begrenzer } from './begrenzer.js';
import { RAUM_FORM, VERSION, bereich, ursprungErlaubt, zahl, zufall } from './hilfe.js';

export { Raum, Konten, Begrenzer };

const MAX_KOERPER = 32 * 1024; // JSON-Anfragen (Passkey-Antworten sind wenige KiB groß)

class Abbruch extends Error {
  constructor(status, fehler) { super(fehler); this.status = status; this.fehler = fehler; }
}

function corsKoepfe(ursprung) {
  return {
    'access-control-allow-origin': ursprung,
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-max-age': '600',
    vary: 'Origin',
  };
}

function antwort(status, daten, ursprung, extra = {}) {
  const koepfe = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...(ursprung ? corsKoepfe(ursprung) : {}),
    ...extra,
  };
  return new Response(JSON.stringify(daten), { status, headers: koepfe });
}

async function leseJson(request) {
  const laenge = Number(request.headers.get('content-length') || 0);
  if (laenge > MAX_KOERPER) throw new Abbruch(413, 'zu_gross');
  const text = await request.text();
  if (text.length > MAX_KOERPER) throw new Abbruch(413, 'zu_gross');
  if (!text.trim()) return {};
  let daten;
  try { daten = JSON.parse(text); } catch { throw new Abbruch(400, 'eingabe'); }
  if (!daten || typeof daten !== 'object' || Array.isArray(daten)) throw new Abbruch(400, 'eingabe');
  return daten;
}

function bearer(request) {
  const k = request.headers.get('authorization') || '';
  const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(k);
  return m ? m[1] : null;
}

/** Zählt die Anfrage; wirft 429, wenn die Grenze je Minute überschritten ist. */
async function begrenzen(env, kategorie, ip, grenze) {
  const erlaubt = await bereich(env.BEGRENZER, env).getByName(kategorie + '|' + ip).pruefen(grenze);
  if (!erlaubt) throw new Abbruch(429, 'zu_viele');
}

function ergebnis(r, ursprung, mitStatus = 200) {
  if (r && r.fehler) return antwort(r.status || 400, { fehler: r.fehler }, ursprung);
  const { ok, ...rest } = r;
  return antwort(mitStatus, ok && Object.keys(rest).length === 0 ? { ok: true } : rest, ursprung);
}

async function verarbeite(request, env) {
  const url = new URL(request.url);
  const pfad = url.pathname.replace(/\/+$/, '') || '/';
  const ursprung = request.headers.get('Origin');

  if (!pfad.startsWith('/api/')) throw new Abbruch(404, 'nicht_gefunden');

  // Gesundheitsprüfung darf ohne Ursprung abgefragt werden (z. B. vom Terminal).
  const nurStatus = request.method === 'GET' && pfad === '/api/status';
  if (!nurStatus && !ursprungErlaubt(ursprung, env)) {
    // Absichtlich ohne CORS-Köpfe.
    return antwort(403, { fehler: 'ursprung' }, null);
  }
  const cors = ursprungErlaubt(ursprung, env) ? ursprung : null;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsKoepfe(ursprung) });
  }

  if (nurStatus) return antwort(200, { ok: true, version: VERSION }, cors);

  const ip = request.headers.get('CF-Connecting-IP') || 'lokal';
  const konten = () => bereich(env.KONTEN, env).getByName('konten');
  const raumStub = (id) => bereich(env.RAUM, env).getByName(id);

  // --- Raum anlegen ---
  if (pfad === '/api/raum' && request.method === 'POST') {
    await begrenzen(env, 'raum', ip, zahl(env.LIMIT_RAUM, 20));
    await leseJson(request);
    const raum = zufall(16);
    const r = await raumStub(raum).anlegen();
    if (r.fehler) return ergebnis(r, cors);
    return antwort(200, { raum, tafelSchluessel: r.tafelSchluessel, code: r.code, codeBis: r.codeBis }, cors);
  }

  const raumPfad = /^\/api\/raum\/([^/]+)\/(code|ws)$/.exec(pfad);
  if (raumPfad) {
    const [, raum, was] = raumPfad;
    if (!RAUM_FORM.test(raum)) throw new Abbruch(404, 'raum_unbekannt');

    if (was === 'code' && request.method === 'POST') {
      await begrenzen(env, 'raum', ip, zahl(env.LIMIT_RAUM, 20));
      const token = bearer(request);
      if (!token) throw new Abbruch(401, 'token');
      return ergebnis(await raumStub(raum).neuerCode(token), cors);
    }

    if (was === 'ws' && request.method === 'GET') {
      await begrenzen(env, 'ws', ip, zahl(env.LIMIT_WS, 120));
      if (request.headers.get('Upgrade') !== 'websocket') throw new Abbruch(426, 'eingabe');
      return raumStub(raum).fetch(request);
    }
    throw new Abbruch(405, 'eingabe');
  }

  // --- Passkey, Freigabe, Abmelden, Konto löschen ---
  if (request.method !== 'POST') throw new Abbruch(405, 'eingabe');
  const passkeyGrenze = zahl(env.LIMIT_PASSKEY, 30);

  switch (pfad) {
    case '/api/passkey/registrieren/optionen': {
      await begrenzen(env, 'passkey', ip, passkeyGrenze);
      const k = await leseJson(request);
      return ergebnis(await konten().registrierenOptionen(k.einladung), cors);
    }
    case '/api/passkey/registrieren': {
      await begrenzen(env, 'passkey', ip, passkeyGrenze);
      const k = await leseJson(request);
      if (typeof k.vorgang !== 'string' || !k.antwort || typeof k.antwort !== 'object') throw new Abbruch(400, 'eingabe');
      return ergebnis(await konten().registrieren(k.vorgang, k.antwort, ursprungFuerPasskey(ursprung)), cors);
    }
    case '/api/passkey/anmelden/optionen': {
      await begrenzen(env, 'passkey', ip, passkeyGrenze);
      await leseJson(request);
      return ergebnis(await konten().anmeldenOptionen(), cors);
    }
    case '/api/passkey/anmelden': {
      await begrenzen(env, 'passkey', ip, passkeyGrenze);
      const k = await leseJson(request);
      if (typeof k.vorgang !== 'string' || !k.antwort || typeof k.antwort !== 'object') throw new Abbruch(400, 'eingabe');
      return ergebnis(await konten().anmelden(k.vorgang, k.antwort, ursprungFuerPasskey(ursprung)), cors);
    }
    case '/api/freigabe': {
      await begrenzen(env, 'passkey', ip, passkeyGrenze);
      const token = bearer(request);
      const k = await leseJson(request);
      if (!token) throw new Abbruch(401, 'token');
      if (typeof k.raum !== 'string' || !RAUM_FORM.test(k.raum)) throw new Abbruch(400, 'eingabe');
      const t = await konten().tokenPruefen(token);
      // Ein Freigabe-Token einer Tafel kann nicht weiter freigeben.
      if (!t || t.freigabe) throw new Abbruch(401, 'token');
      const stub = raumStub(k.raum);
      const moeglich = await stub.freigabeMoeglich();
      if (moeglich.fehler) return ergebnis(moeglich, cors);
      const neu = await konten().freigabeTokenAusstellen(t.konto, t.bis);
      const gesendet = await stub.freigabeSenden(neu.token, neu.konto, neu.bis);
      if (gesendet.fehler) {
        await konten().abmelden(neu.token);
        return ergebnis(gesendet, cors);
      }
      return antwort(200, { ok: true }, cors);
    }
    case '/api/abmelden': {
      await begrenzen(env, 'passkey', ip, passkeyGrenze);
      const token = bearer(request);
      if (!token) throw new Abbruch(401, 'token');
      return ergebnis(await konten().abmelden(token), cors);
    }
    case '/api/konto/loeschen': {
      await begrenzen(env, 'passkey', ip, passkeyGrenze);
      const token = bearer(request);
      if (!token) throw new Abbruch(401, 'token');
      return ergebnis(await konten().kontoLoeschen(token), cors);
    }
    default:
      throw new Abbruch(404, 'nicht_gefunden');
  }
}

/** Passkeys gibt es nur für Web-Ursprünge; die eigene App (`geotafel://app`) hat keinen. */
function ursprungFuerPasskey(ursprung) {
  if (!/^https?:\/\//.test(ursprung)) throw new Abbruch(403, 'ursprung');
  return ursprung;
}

export default {
  async fetch(request, env) {
    const ursprung = request.headers.get('Origin');
    const cors = ursprungErlaubt(ursprung, env) ? ursprung : null;
    try {
      return await verarbeite(request, env);
    } catch (e) {
      if (e instanceof Abbruch) {
        const extra = e.status === 429 ? { 'retry-after': '60' } : {};
        return antwort(e.status, { fehler: e.fehler }, cors, extra);
      }
      // Nichts über die Anfrage ausgeben: nur eine neutrale Fehlerantwort.
      return antwort(500, { fehler: 'intern' }, cors);
    }
  },
};
