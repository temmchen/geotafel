// Zeitabhängige Tests mit verkürzten Fristen (Umgebungsvariablen des Test-Servers):
// Code 2 s, Hallo-Frist 1 s, Inaktivität 6 s, Sitzungstoken 2 s.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { starteServer, neueIp } from './hilfe/server.js';
import { api, Verbindung, tafelStarten, handyBeitreten, warte, URSPRUNG } from './hilfe/client.js';
import { TestAuthenticator } from './hilfe/authenticator.js';

let server;
before(async () => {
  server = await starteServer({
    CODE_SEKUNDEN: '2', HALLO_SEKUNDEN: '1', INAKTIV_MIN: '0.1', TOKEN_STUNDEN: String(2 / 3600),
  });
});
after(() => server?.beenden());

test('Abgelaufener Einmalcode wird abgelehnt (code_abgelaufen)', async () => {
  const ip = neueIp();
  const { raum, code, tafel } = await tafelStarten(server, ip);
  await warte(2400);
  const h = await handyBeitreten(server, raum, code, ip);
  assert.equal((await h.art('fehler')).fehler, 'code_abgelaufen');
  assert.equal(await h.code(), 4401);
  tafel.schliessen();
});

test('Neuer Code nach Ablauf funktioniert wieder', async () => {
  const ip = neueIp();
  const { raum, code, tafelSchluessel, tafel } = await tafelStarten(server, ip);
  await warte(2400);
  const neu = await api(server, 'POST', `/api/raum/${raum}/code`, { body: {}, token: tafelSchluessel, ip });
  const h = await handyBeitreten(server, raum, neu.daten.code, ip);
  assert.equal((await h.art('willkommen')).geraet, 'h1');
  const alt = await handyBeitreten(server, raum, code, ip);
  assert.equal((await alt.art('fehler')).fehler, 'code_ungueltig');
  tafel.schliessen(); h.schliessen();
});

test('Ohne „hallo“ schließt der Server nach der Frist mit 4401', async () => {
  const ip = neueIp();
  const { raum, tafel } = await tafelStarten(server, ip);
  const t0 = Date.now();
  const v = await Verbindung.oeffnen(server, raum, { ip });
  assert.equal(await v.code(6000), 4401);
  const dauer = Date.now() - t0;
  assert.ok(dauer >= 800 && dauer < 5000, `Dauer ${dauer} ms`);
  tafel.schliessen();
});

test('Inaktivität beendet den Raum mit 4408; „ping“ zählt nicht als Aktivität', async () => {
  const ip = neueIp();
  const { raum, code, tafel } = await tafelStarten(server, ip);
  const h = await handyBeitreten(server, raum, code, ip);
  await h.art('willkommen');
  const takt = setInterval(() => { try { h.senden({ art: 'ping' }); } catch { /* zu */ } }, 1000);
  try {
    assert.equal(await tafel.code(15000), 4408);
    assert.equal(await h.code(5000), 4408);
  } finally { clearInterval(takt); }
  const danach = await Verbindung.oeffnen(server, raum, { ip });
  assert.equal((await danach.art('fehler')).fehler, 'raum_unbekannt');
});

test('Echte Nachrichten verlängern die Inaktivitätsfrist', async () => {
  const ip = neueIp();
  const { raum, code, tafel } = await tafelStarten(server, ip);
  const h = await handyBeitreten(server, raum, code, ip);
  await h.art('willkommen');
  const t0 = Date.now();
  for (let i = 0; i < 6; i++) { await warte(1500); h.senden({ art: 'daten', iv: 'iv', nutz: 'n' }); }
  assert.ok(Date.now() - t0 > 8000);
  assert.equal(tafel.ws.readyState, 1, 'Raum lebt noch nach > 6 s mit Aktivität');
  assert.equal(await tafel.code(15000), 4408);
});

test('Sitzungstoken läuft ab (hier nach 2 s statt 12 h)', async () => {
  const ip = neueIp();
  const a = await TestAuthenticator.neu();
  const o = await api(server, 'POST', '/api/passkey/registrieren/optionen', { body: { einladung: 'test-einladung-nur-lokal' }, ip });
  const r = await api(server, 'POST', '/api/passkey/registrieren', {
    body: { vorgang: o.daten.vorgang, antwort: await a.registrieren(o.daten.optionen, { ursprung: URSPRUNG }) }, ip,
  });
  assert.equal(r.status, 200);
  await warte(2500);
  const f = await api(server, 'POST', '/api/abmelden', { token: r.daten.token, ip });
  assert.equal(f.status, 401);
  assert.equal(f.daten.fehler, 'token');
});
