// Tests der Passkey-Anmeldung mit einem Software-Authenticator (ES256, fmt "none").
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { starteServer, neueIp } from './hilfe/server.js';
import { api, Verbindung, tafelStarten, URSPRUNG } from './hilfe/client.js';
import { TestAuthenticator } from './hilfe/authenticator.js';

const EINLADUNG = 'test-einladung-nur-lokal';
let server;
before(async () => { server = await starteServer({ EINLADUNG, RP_ID: 'localhost' }); });
after(() => server?.beenden());

/** Registriert ein Konto mit gültiger Einladung. */
async function registrieren(ip, a = null) {
  a ??= await TestAuthenticator.neu();
  const o = await api(server, 'POST', '/api/passkey/registrieren/optionen', { body: { einladung: EINLADUNG }, ip });
  assert.equal(o.status, 200);
  const antwort = await a.registrieren(o.daten.optionen, { ursprung: URSPRUNG });
  const r = await api(server, 'POST', '/api/passkey/registrieren', { body: { vorgang: o.daten.vorgang, antwort }, ip });
  return { a, o, r };
}

async function anmeldenOptionen(ip) {
  const o = await api(server, 'POST', '/api/passkey/anmelden/optionen', { body: {}, ip });
  assert.equal(o.status, 200);
  return o.daten;
}

test('Registrieren ohne oder mit falscher Einladung → 403', async () => {
  const ip = neueIp();
  for (const body of [{}, { einladung: '' }, { einladung: 'falsch' }, { einladung: 5 }]) {
    const r = await api(server, 'POST', '/api/passkey/registrieren/optionen', { body, ip });
    assert.equal(r.status, 403, JSON.stringify(body));
    assert.equal(r.daten.fehler, 'einladung');
  }
});

test('Registrieren mit Einladung → Token, Konto, Ablauf (12 h)', async () => {
  const { r, o } = await registrieren(neueIp());
  assert.equal(o.daten.optionen.rp.id, 'localhost');
  assert.equal(r.status, 200);
  assert.match(r.daten.token, /^[A-Za-z0-9_-]{43}$/);
  assert.match(r.daten.konto, /^[A-Za-z0-9_-]{22}$/);
  const stunden = (r.daten.bis - Date.now()) / 3_600_000;
  assert.ok(stunden > 11.9 && stunden <= 12.01);
});

test('Anmelden mit dem Passkey → Token; ohne bekannten Passkey abgelehnt', async () => {
  const ip = neueIp();
  const { a, r: reg } = await registrieren(ip);
  const { vorgang, optionen } = await anmeldenOptionen(ip);
  const antwort = await a.anmelden(optionen, { ursprung: URSPRUNG, zaehler: 1 });
  const r = await api(server, 'POST', '/api/passkey/anmelden', { body: { vorgang, antwort }, ip });
  assert.equal(r.status, 200);
  assert.equal(r.daten.konto, reg.daten.konto);
  assert.notEqual(r.daten.token, reg.daten.token);

  const fremd = await TestAuthenticator.neu();
  const o2 = await anmeldenOptionen(ip);
  const f = await api(server, 'POST', '/api/passkey/anmelden', {
    body: { vorgang: o2.vorgang, antwort: await fremd.anmelden(o2.optionen, { ursprung: URSPRUNG }) }, ip,
  });
  assert.equal(f.status, 401);
  assert.equal(f.daten.fehler, 'passkey');
});

test('Falscher Ursprung in den Clientdaten, falsche RP-ID, schlechte Signatur → abgelehnt', async () => {
  const ip = neueIp();
  const { a } = await registrieren(ip);
  const versuche = {
    'falscher Ursprung': { ursprung: 'https://boese.example' },
    'falsche RP-ID': { ursprung: URSPRUNG, rpId: 'boese.example' },
    'Benutzer nicht anwesend': { ursprung: URSPRUNG, up: false },
    'falsche Challenge': { ursprung: URSPRUNG, challenge: 'ZmFsc2NoZQ' },
  };
  for (const [name, opt] of Object.entries(versuche)) {
    const { vorgang, optionen } = await anmeldenOptionen(ip);
    const antwort = await a.anmelden(optionen, { zaehler: 50, ...opt });
    const r = await api(server, 'POST', '/api/passkey/anmelden', { body: { vorgang, antwort }, ip });
    assert.equal(r.status, 401, name);
    assert.equal(r.daten.fehler, 'passkey', name);
  }
  // Signatur eines anderen Schlüssels
  const { vorgang, optionen } = await anmeldenOptionen(ip);
  const fremd = await TestAuthenticator.neu();
  fremd.id = a.id; fremd.credId = a.credId; // gleiche Kennung, anderer Schlüssel
  const antwort = await fremd.anmelden(optionen, { ursprung: URSPRUNG, zaehler: 60 });
  const r = await api(server, 'POST', '/api/passkey/anmelden', { body: { vorgang, antwort }, ip });
  assert.equal(r.status, 401);
  // Nach all dem funktioniert der richtige Weg noch.
  const ok = await anmeldenOptionen(ip);
  const gut = await api(server, 'POST', '/api/passkey/anmelden', {
    body: { vorgang: ok.vorgang, antwort: await a.anmelden(ok.optionen, { ursprung: URSPRUNG, zaehler: 70 }) }, ip,
  });
  assert.equal(gut.status, 200);
});

test('Registrierung: falscher Ursprung und falsche RP-ID → abgelehnt', async () => {
  const ip = neueIp();
  for (const opt of [{ ursprung: 'https://boese.example' }, { ursprung: URSPRUNG, rpId: 'boese.example' }, { ursprung: URSPRUNG, up: false }]) {
    const a = await TestAuthenticator.neu();
    const o = await api(server, 'POST', '/api/passkey/registrieren/optionen', { body: { einladung: EINLADUNG }, ip });
    const antwort = await a.registrieren(o.daten.optionen, opt);
    const r = await api(server, 'POST', '/api/passkey/registrieren', { body: { vorgang: o.daten.vorgang, antwort }, ip });
    assert.equal(r.status, 401, JSON.stringify(opt));
  }
  // Ursprung der Anfrage nicht erlaubt (Clientdaten stimmen) → 403
  const a = await TestAuthenticator.neu();
  const o = await api(server, 'POST', '/api/passkey/registrieren/optionen', { body: { einladung: EINLADUNG }, ip });
  const r = await api(server, 'POST', '/api/passkey/registrieren', {
    body: { vorgang: o.daten.vorgang, antwort: await a.registrieren(o.daten.optionen, { ursprung: 'https://boese.example' }) },
    ip, ursprung: 'https://boese.example',
  });
  assert.equal(r.status, 403);
  // Eigene App hat keinen Web-Ursprung für Passkeys
  const app = await api(server, 'POST', '/api/passkey/anmelden/optionen', { body: {}, ip, ursprung: 'geotafel://app' });
  assert.equal(app.status, 200);
  const p = await api(server, 'POST', '/api/passkey/anmelden', { body: { vorgang: app.daten.vorgang, antwort: { id: 'x' } }, ip, ursprung: 'geotafel://app' });
  assert.equal(p.status, 403);
});

test('Challenge nur einmal gültig (Wiederverwendung abgelehnt)', async () => {
  const ip = neueIp();
  const { a } = await registrieren(ip);
  const { vorgang, optionen } = await anmeldenOptionen(ip);
  const antwort = await a.anmelden(optionen, { ursprung: URSPRUNG, zaehler: 5 });
  const eins = await api(server, 'POST', '/api/passkey/anmelden', { body: { vorgang, antwort }, ip });
  assert.equal(eins.status, 200);
  const zwei = await api(server, 'POST', '/api/passkey/anmelden', { body: { vorgang, antwort }, ip });
  assert.equal(zwei.status, 401);
  assert.equal(zwei.daten.fehler, 'passkey');
  // Auch ein fehlgeschlagener Versuch verbraucht den Vorgang.
  const v = await anmeldenOptionen(ip);
  const schlecht = await a.anmelden(v.optionen, { ursprung: 'https://boese.example', zaehler: 6 });
  await api(server, 'POST', '/api/passkey/anmelden', { body: { vorgang: v.vorgang, antwort: schlecht }, ip });
  const gut = await a.anmelden(v.optionen, { ursprung: URSPRUNG, zaehler: 7 });
  const nochmal = await api(server, 'POST', '/api/passkey/anmelden', { body: { vorgang: v.vorgang, antwort: gut }, ip });
  assert.equal(nochmal.status, 401);
  // Registrierung: Vorgang ebenfalls einmalig
  const o = await api(server, 'POST', '/api/passkey/registrieren/optionen', { body: { einladung: EINLADUNG }, ip });
  const b = await TestAuthenticator.neu();
  const reg = await b.registrieren(o.daten.optionen, { ursprung: URSPRUNG });
  assert.equal((await api(server, 'POST', '/api/passkey/registrieren', { body: { vorgang: o.daten.vorgang, antwort: reg }, ip })).status, 200);
  assert.equal((await api(server, 'POST', '/api/passkey/registrieren', { body: { vorgang: o.daten.vorgang, antwort: reg }, ip })).status, 401);
});

test('Zähler rückwärts oder gleich → abgelehnt; vorwärts wird gespeichert', async () => {
  const ip = neueIp();
  const { a } = await registrieren(ip);
  const versuch = async (zaehler) => {
    const { vorgang, optionen } = await anmeldenOptionen(ip);
    const antwort = await a.anmelden(optionen, { ursprung: URSPRUNG, zaehler });
    return api(server, 'POST', '/api/passkey/anmelden', { body: { vorgang, antwort }, ip });
  };
  assert.equal((await versuch(10)).status, 200);
  assert.equal((await versuch(11)).status, 200);
  const rueck = await versuch(5);
  assert.equal(rueck.status, 401);
  assert.equal(rueck.daten.fehler, 'passkey');
  assert.equal((await versuch(11)).status, 401, 'gleicher Zähler wie zuletzt');
  assert.equal((await versuch(12)).status, 200);
});

test('Passkey-Wege: mehr als 30/min je IP → 429', async () => {
  const ip = neueIp();
  let letzter;
  for (let i = 0; i < 31; i++) letzter = await api(server, 'POST', '/api/passkey/anmelden/optionen', { body: {}, ip });
  assert.equal(letzter.status, 429);
});

test('Freigabe: Handy mit Token gibt Raum frei, Tafel erhält Freigabe mit eigenem Token', async () => {
  const ip = neueIp();
  const { r: reg } = await registrieren(ip);
  const { raum, tafel } = await tafelStarten(server, ip);

  const f = await api(server, 'POST', '/api/freigabe', { body: { raum }, token: reg.daten.token, ip });
  assert.equal(f.status, 200);
  assert.equal(f.daten.ok, true);
  const m = await tafel.art('freigabe');
  assert.match(m.token, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(m.token, reg.daten.token);
  assert.equal(m.konto, reg.daten.konto);
  assert.ok(m.bis <= reg.daten.bis);

  // Das Tafel-Token gilt, kann aber nicht weiter freigeben; ohne/mit falschem Token → 401.
  const weiter = await api(server, 'POST', '/api/freigabe', { body: { raum }, token: m.token, ip });
  assert.equal(weiter.status, 401);
  assert.equal((await api(server, 'POST', '/api/freigabe', { body: { raum }, ip })).status, 401);
  assert.equal((await api(server, 'POST', '/api/freigabe', { body: { raum }, token: 'x'.repeat(43), ip })).status, 401);
  // Unbekannter Raum → 404; Raum ohne verbundene Tafel → 409; schlechte Raum-ID → 400
  assert.equal((await api(server, 'POST', '/api/freigabe', { body: { raum: 'C'.repeat(22) }, token: reg.daten.token, ip })).status, 404);
  assert.equal((await api(server, 'POST', '/api/freigabe', { body: { raum: 'zu kurz' }, token: reg.daten.token, ip })).status, 400);
  tafel.schliessen();
  await new Promise((ok) => setTimeout(ok, 300));
  assert.equal((await api(server, 'POST', '/api/freigabe', { body: { raum }, token: reg.daten.token, ip })).status, 409);

  // Das Tafel-Token meldet sich ab; das Handy-Token bleibt gültig.
  assert.equal((await api(server, 'POST', '/api/abmelden', { token: m.token, ip })).status, 200);
  assert.equal((await api(server, 'POST', '/api/abmelden', { token: m.token, ip })).status, 401);
  const neu = await tafelStarten(server, ip);
  assert.equal((await api(server, 'POST', '/api/freigabe', { body: { raum: neu.raum }, token: reg.daten.token, ip })).status, 200);
  neu.tafel.schliessen();
});

test('Abmelden macht das Token ungültig', async () => {
  const ip = neueIp();
  const { r: reg } = await registrieren(ip);
  const { raum, tafel } = await tafelStarten(server, ip);
  assert.equal((await api(server, 'POST', '/api/abmelden', { token: reg.daten.token, ip })).status, 200);
  assert.equal((await api(server, 'POST', '/api/abmelden', { token: reg.daten.token, ip })).status, 401);
  const f = await api(server, 'POST', '/api/freigabe', { body: { raum }, token: reg.daten.token, ip });
  assert.equal(f.status, 401);
  assert.equal(f.daten.fehler, 'token');
  tafel.schliessen();
});

test('Konto löschen entfernt Konto, Passkeys und alle Tokens', async () => {
  const ip = neueIp();
  const { a, r: reg } = await registrieren(ip);
  // zweites Token über Anmeldung
  const { vorgang, optionen } = await anmeldenOptionen(ip);
  const zweit = await api(server, 'POST', '/api/passkey/anmelden', {
    body: { vorgang, antwort: await a.anmelden(optionen, { ursprung: URSPRUNG, zaehler: 1 }) }, ip,
  });
  assert.equal(zweit.status, 200);

  assert.equal((await api(server, 'POST', '/api/konto/loeschen', { ip })).status, 401);
  const weg = await api(server, 'POST', '/api/konto/loeschen', { token: reg.daten.token, ip });
  assert.equal(weg.status, 200);
  assert.equal(weg.daten.ok, true);
  // alle Tokens des Kontos sind ungültig
  assert.equal((await api(server, 'POST', '/api/abmelden', { token: zweit.daten.token, ip })).status, 401);
  assert.equal((await api(server, 'POST', '/api/konto/loeschen', { token: reg.daten.token, ip })).status, 401);
  // der Passkey ist weg: Anmelden scheitert
  const v = await anmeldenOptionen(ip);
  const nach = await api(server, 'POST', '/api/passkey/anmelden', {
    body: { vorgang: v.vorgang, antwort: await a.anmelden(v.optionen, { ursprung: URSPRUNG, zaehler: 9 }) }, ip,
  });
  assert.equal(nach.status, 401);
  // andere Konten bleiben unberührt
  const anderes = await registrieren(ip);
  assert.equal((await api(server, 'POST', '/api/abmelden', { token: anderes.r.daten.token, ip })).status, 200);
});
