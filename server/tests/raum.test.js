// Tests des Raums: Einmalcode, Weiterleitung, Grenzen, Verschlüsselung (echter lokaler Server).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { starteServer, neueIp } from './hilfe/server.js';
import { api, Verbindung, tafelStarten, handyBeitreten, warte, URSPRUNG } from './hilfe/client.js';
import { schluesselErzeugen, verschluesseln, entschluesseln } from './hilfe/krypto.js';

let server;
before(async () => { server = await starteServer({ LIMIT_RAUM: '20' }); });
after(() => server?.beenden());

test('Status ohne Ursprung erreichbar', async () => {
  const r = await api(server, 'GET', '/api/status', { ursprung: null });
  assert.equal(r.status, 200);
  assert.equal(r.daten.ok, true);
  assert.ok(r.daten.version);
});

test('Raum anlegen liefert Raum, Tafel-Schlüssel, Code und Ablaufzeit', async () => {
  const r = await api(server, 'POST', '/api/raum', { body: {}, ip: neueIp() });
  assert.equal(r.status, 200);
  assert.match(r.daten.raum, /^[A-Za-z0-9_-]{22}$/);
  assert.match(r.daten.tafelSchluessel, /^[A-Za-z0-9_-]{43}$/);
  assert.match(r.daten.code, /^[A-Za-z0-9_-]{22}$/);
  const rest = r.daten.codeBis - Date.now();
  assert.ok(rest > 100_000 && rest <= 120_500, 'Code gilt etwa 2 Minuten');
  assert.equal(r.kopf.get('access-control-allow-origin'), URSPRUNG);
});

test('Ursprung nicht erlaubt → 403 ohne CORS-Kopf (HTTP und WebSocket)', async () => {
  const ip = neueIp();
  const r = await api(server, 'POST', '/api/raum', { body: {}, ursprung: 'https://boese.example', ip });
  assert.equal(r.status, 403);
  assert.equal(r.daten.fehler, 'ursprung');
  assert.equal(r.kopf.get('access-control-allow-origin'), null);
  const ohne = await api(server, 'POST', '/api/raum', { body: {}, ursprung: null, ip });
  assert.equal(ohne.status, 403);
  const gut = await api(server, 'POST', '/api/raum', { body: {}, ursprung: 'https://temmchen.github.io', ip });
  assert.equal(gut.status, 200);
  const app = await api(server, 'POST', '/api/raum', { body: {}, ursprung: 'geotafel://app', ip });
  assert.equal(app.status, 200);
  await assert.rejects(Verbindung.oeffnen(server, gut.daten.raum, { ursprung: 'https://boese.example', ip }), (e) => e.status === 403);
});

test('Vorabfrage (OPTIONS) für erlaubten Ursprung', async () => {
  const r = await api(server, 'OPTIONS', '/api/raum', { kopf: { 'Access-Control-Request-Method': 'POST' } });
  assert.equal(r.status, 204);
  assert.equal(r.kopf.get('access-control-allow-origin'), URSPRUNG);
  assert.match(r.kopf.get('access-control-allow-headers'), /authorization/);
});

test('Ratenbegrenzung: Raum anlegen > 20/min je IP → 429', async () => {
  const ip = neueIp();
  for (let i = 0; i < 20; i++) {
    const r = await api(server, 'POST', '/api/raum', { body: {}, ip });
    assert.equal(r.status, 200, `Anfrage ${i + 1}`);
  }
  const r = await api(server, 'POST', '/api/raum', { body: {}, ip });
  assert.equal(r.status, 429);
  assert.equal(r.daten.fehler, 'zu_viele');
  // Eine andere IP ist nicht betroffen.
  const andere = await api(server, 'POST', '/api/raum', { body: {}, ip: neueIp() });
  assert.equal(andere.status, 200);
});

test('Handy tritt mit Einmalcode bei; Tafel erfährt davon', async () => {
  const ip = neueIp();
  const { raum, code, tafel, willkommen } = await tafelStarten(server, ip);
  assert.equal(willkommen.geraet, 'tafel');
  assert.deepEqual(willkommen.geraete, [{ geraet: 'tafel', rolle: 'tafel' }]);
  const handy = await handyBeitreten(server, raum, code, ip);
  const w = await handy.art('willkommen');
  assert.equal(w.geraet, 'h1');
  assert.match(w.geraeteSchluessel, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(w.geraete.length, 2);
  const b = await tafel.art('beigetreten');
  assert.equal(b.geraet, 'h1');
  tafel.schliessen(); handy.schliessen();
});

test('Zweiter Beitritt mit demselben Code → code_benutzt (4401)', async () => {
  const ip = neueIp();
  const { raum, code, tafel } = await tafelStarten(server, ip);
  const h1 = await handyBeitreten(server, raum, code, ip);
  await h1.art('willkommen');
  const h2 = await handyBeitreten(server, raum, code, ip);
  const f = await h2.art('fehler');
  assert.equal(f.fehler, 'code_benutzt');
  assert.equal(await h2.code(), 4401);
  tafel.schliessen(); h1.schliessen();
});

test('Gleichzeitige Beitritte mit demselben Code: genau einer kommt hinein', async () => {
  const ip = neueIp();
  const { raum, code, tafel } = await tafelStarten(server, ip);
  const handys = await Promise.all([1, 2, 3, 4, 5].map(() => handyBeitreten(server, raum, code, ip)));
  const ergebnisse = await Promise.all(handys.map((h) => h.warteAuf((m) => m.art === 'willkommen' || m.art === 'fehler')));
  assert.equal(ergebnisse.filter((m) => m.art === 'willkommen').length, 1);
  assert.equal(ergebnisse.filter((m) => m.fehler === 'code_benutzt').length, 4);
  tafel.schliessen(); handys.forEach((h) => h.schliessen());
});

test('Falscher Code → code_ungueltig; falscher Tafel-Schlüssel → token', async () => {
  const ip = neueIp();
  const { raum, tafel } = await tafelStarten(server, ip);
  const h = await handyBeitreten(server, raum, 'x'.repeat(22), ip);
  assert.equal((await h.art('fehler')).fehler, 'code_ungueltig');
  assert.equal(await h.code(), 4401);
  const t2 = await Verbindung.oeffnen(server, raum, { ip });
  t2.senden({ art: 'hallo', rolle: 'tafel', schluessel: 'y'.repeat(43) });
  assert.equal((await t2.art('fehler')).fehler, 'token');
  assert.equal(await t2.code(), 4401);
  tafel.schliessen();
});

test('Neuer Code macht den alten ungültig', async () => {
  const ip = neueIp();
  const { raum, code, tafelSchluessel, tafel } = await tafelStarten(server, ip);
  const falsch = await api(server, 'POST', `/api/raum/${raum}/code`, { body: {}, token: 'z'.repeat(43), ip });
  assert.equal(falsch.status, 401);
  const kein = await api(server, 'POST', `/api/raum/${raum}/code`, { body: {}, ip });
  assert.equal(kein.status, 401);
  const neu = await api(server, 'POST', `/api/raum/${raum}/code`, { body: {}, token: tafelSchluessel, ip });
  assert.equal(neu.status, 200);
  assert.notEqual(neu.daten.code, code);
  assert.ok(neu.daten.codeBis > Date.now());
  const alt = await handyBeitreten(server, raum, code, ip);
  assert.equal((await alt.art('fehler')).fehler, 'code_ungueltig');
  const ok = await handyBeitreten(server, raum, neu.daten.code, ip);
  assert.equal((await ok.art('willkommen')).geraet, 'h1');
  const unbekannt = await api(server, 'POST', `/api/raum/${'A'.repeat(22)}/code`, { body: {}, token: tafelSchluessel, ip });
  assert.equal(unbekannt.status, 404);
  tafel.schliessen(); ok.schliessen();
});

test('Wiederverbinden mit geraeteSchluessel; alte Verbindung wird abgelöst', async () => {
  const ip = neueIp();
  const { raum, code, tafel } = await tafelStarten(server, ip);
  const h = await handyBeitreten(server, raum, code, ip);
  const w = await h.art('willkommen');
  await tafel.art('beigetreten');
  h.schliessen();
  assert.equal((await tafel.art('gegangen')).geraet, 'h1');

  const h2 = await Verbindung.oeffnen(server, raum, { ip });
  h2.senden({ art: 'hallo', rolle: 'handy', geraeteSchluessel: w.geraeteSchluessel });
  const w2 = await h2.art('willkommen');
  assert.equal(w2.geraet, 'h1');
  assert.equal(w2.geraeteSchluessel, undefined);
  assert.equal((await tafel.art('beigetreten')).geraet, 'h1');

  // zweite gleichzeitige Verbindung desselben Geräts löst die erste ab
  const h3 = await Verbindung.oeffnen(server, raum, { ip });
  h3.senden({ art: 'hallo', rolle: 'handy', geraeteSchluessel: w.geraeteSchluessel });
  await h3.art('willkommen');
  assert.equal(await h2.code(), 4403);

  const falsch = await Verbindung.oeffnen(server, raum, { ip });
  falsch.senden({ art: 'hallo', rolle: 'handy', geraeteSchluessel: 'q'.repeat(43) });
  assert.equal((await falsch.art('fehler')).fehler, 'token');
  assert.equal(await falsch.code(), 4401);
  tafel.schliessen(); h3.schliessen();
});

test('Weiterleitung Tafel ↔ Handy mit „von“, gezielt (an) und an alle anderen', async () => {
  const ip = neueIp();
  const { raum, code, tafelSchluessel, tafel } = await tafelStarten(server, ip);
  const h1 = await handyBeitreten(server, raum, code, ip);
  await h1.art('willkommen');
  const neu = await api(server, 'POST', `/api/raum/${raum}/code`, { body: {}, token: tafelSchluessel, ip });
  const h2 = await handyBeitreten(server, raum, neu.daten.code, ip);
  await h2.art('willkommen');

  h1.senden({ art: 'daten', iv: 'IV1', nutz: 'NUTZ1' });
  const a = await tafel.art('daten');
  assert.deepEqual({ von: a.von, iv: a.iv, nutz: a.nutz }, { von: 'h1', iv: 'IV1', nutz: 'NUTZ1' });
  const b = await h2.art('daten');
  assert.equal(b.von, 'h1');

  tafel.senden({ art: 'daten', an: 'h2', iv: 'IV2', nutz: 'NUTZ2' });
  const c = await h2.art('daten');
  assert.deepEqual({ von: c.von, nutz: c.nutz }, { von: 'tafel', nutz: 'NUTZ2' });
  await warte(300);
  assert.equal(h1.eingang.filter((m) => m && m.art === 'daten').length, 0, 'h1 bekommt die gezielte Nachricht nicht');

  tafel.senden({ art: 'daten', iv: 'IV3', nutz: 'NUTZ3' });
  assert.equal((await h1.art('daten')).nutz, 'NUTZ3');
  assert.equal((await h2.art('daten')).nutz, 'NUTZ3');
  // kein Echo an den Absender
  assert.equal(tafel.eingang.filter((m) => m && m.art === 'daten').length, 0);

  h1.senden({ art: 'ping' });
  assert.ok(await h1.art('pong'));
  tafel.schliessen(); h1.schliessen(); h2.schliessen();
});

test('Mitschnitt am Server enthält keinen Klartext (AES-256-GCM, AAD Raum|Absender)', async () => {
  const ip = neueIp();
  const { raum, code, tafel } = await tafelStarten(server, ip);
  const handy = await handyBeitreten(server, raum, code, ip);
  const w = await handy.art('willkommen');
  const schluessel = await schluesselErzeugen(); // nur an den Endgeräten, nie am Server

  const marker = 'GEHEIM-MARKER-Kreis-Radius-42-äöü';
  const klar = { typ: 'notiz', seite: 0, text: marker };
  const sendung = await verschluesseln(schluessel, raum, 'h1', klar);
  handy.senden({ art: 'daten', ...sendung });
  const empfang = await tafel.art('daten');
  assert.equal(empfang.von, 'h1');
  assert.deepEqual(await entschluesseln(schluessel, raum, empfang.von, empfang), klar);
  // falscher Absender in den zusätzlichen Daten → Entschlüsselung scheitert
  await assert.rejects(entschluesseln(schluessel, raum, 'h2', empfang));

  const zurueck = await verschluesseln(schluessel, raum, 'tafel', { typ: 'notiz', seite: 1, text: marker });
  tafel.senden({ art: 'daten', an: 'h1', ...zurueck });
  const z = await handy.art('daten');
  assert.equal((await entschluesseln(schluessel, raum, 'tafel', z)).text, marker);

  // Alles, was der Server empfangen oder gesendet hat (beide Seiten des Mitschnitts):
  const alles = [...tafel.mitschnitt, ...handy.mitschnitt].map((t) => (typeof t === 'string' ? t : Buffer.from(t).toString('latin1'))).join('\n');
  assert.ok(alles.includes(sendung.nutz), 'Mitschnitt enthält den Geheimtext');
  for (const teil of [marker, 'Kreis-Radius', 'GEHEIM', Buffer.from(marker).toString('base64').slice(0, 16)]) {
    assert.ok(!alles.includes(teil), `Klartext „${teil}“ darf nicht auftauchen`);
  }
  assert.ok(!alles.includes(schluessel.text), 'Schlüssel (base64url) darf nicht auftauchen');
  assert.ok(!Buffer.from(alles, 'latin1').includes(Buffer.from(schluessel.roh)), 'Schlüssel (roh) darf nicht auftauchen');
  tafel.schliessen(); handy.schliessen();
});

test('Nachricht über 256 KiB → Schließcode 4413; knapp darunter wird weitergeleitet', async () => {
  const ip = neueIp();
  const { raum, code, tafel } = await tafelStarten(server, ip);
  const handy = await handyBeitreten(server, raum, code, ip);
  await handy.art('willkommen');
  handy.senden({ art: 'daten', iv: 'iv', nutz: 'A'.repeat(200 * 1024) });
  assert.equal((await tafel.art('daten')).nutz.length, 200 * 1024);
  handy.senden({ art: 'daten', iv: 'iv', nutz: 'A'.repeat(300 * 1024) });
  assert.equal(await handy.code(), 4413);
  tafel.schliessen();
});

test('Mehr als 60 Nachrichten pro Sekunde → Schließcode 4429', async () => {
  const ip = neueIp();
  const { raum, code, tafel } = await tafelStarten(server, ip);
  const handy = await handyBeitreten(server, raum, code, ip);
  await handy.art('willkommen');
  for (let i = 0; i < 200; i++) handy.ws.send(JSON.stringify({ art: 'ping' }));
  assert.equal(await handy.code(), 4429);
  tafel.schliessen();
});

test('Nachricht vor „hallo“ und kaputte Daten → 4401; unbekannter Raum → raum_unbekannt', async () => {
  const ip = neueIp();
  const { raum, tafel } = await tafelStarten(server, ip);
  const v = await Verbindung.oeffnen(server, raum, { ip });
  v.senden({ art: 'daten', iv: 'a', nutz: 'b' });
  assert.equal(await v.code(), 4401);
  const v2 = await Verbindung.oeffnen(server, raum, { ip });
  v2.senden('kein json');
  assert.equal(await v2.code(), 4401);
  const u = await Verbindung.oeffnen(server, 'B'.repeat(22), { ip });
  assert.equal((await u.art('fehler')).fehler, 'raum_unbekannt');
  assert.equal(await u.code(), 4401);
  tafel.schliessen();
});

test('Tafel entfernt ein Handy (4403, Schlüssel ungültig) und schließt den Raum (4410)', async () => {
  const ip = neueIp();
  const { raum, code, tafelSchluessel, tafel } = await tafelStarten(server, ip);
  const h = await handyBeitreten(server, raum, code, ip);
  const w = await h.art('willkommen');
  await tafel.art('beigetreten');
  tafel.senden({ art: 'trennen', geraet: 'h1' });
  assert.equal(await h.code(), 4403);
  assert.equal((await tafel.art('gegangen')).geraet, 'h1');
  const v = await Verbindung.oeffnen(server, raum, { ip });
  v.senden({ art: 'hallo', rolle: 'handy', geraeteSchluessel: w.geraeteSchluessel });
  assert.equal((await v.art('fehler')).fehler, 'token');

  const h2 = await Verbindung.oeffnen(server, raum, { ip });
  h2.senden({ art: 'hallo', rolle: 'handy', geraeteSchluessel: 'k'.repeat(43) });
  await h2.code();

  // Handy darf nicht trennen
  const neu = await api(server, 'POST', `/api/raum/${raum}/code`, { body: {}, token: tafelSchluessel, ip });
  const h3 = await handyBeitreten(server, raum, neu.daten.code, ip);
  await h3.art('willkommen');
  h3.senden({ art: 'trennen' });
  assert.equal((await h3.art('fehler')).fehler, 'eingabe');

  tafel.senden({ art: 'trennen' });
  assert.equal(await h3.code(), 4410);
  assert.equal(await tafel.code(), 4410);
  const danach = await Verbindung.oeffnen(server, raum, { ip });
  assert.equal((await danach.art('fehler')).fehler, 'raum_unbekannt');
});

test('Höchstens 8 Handys je Raum (h1 … h8)', async () => {
  const ip = neueIp();
  const { raum, tafelSchluessel, tafel } = await tafelStarten(server, ip);
  const offen = [];
  for (let i = 1; i <= 8; i++) {
    const c = await api(server, 'POST', `/api/raum/${raum}/code`, { body: {}, token: tafelSchluessel, ip });
    const h = await handyBeitreten(server, raum, c.daten.code, ip);
    assert.equal((await h.art('willkommen')).geraet, 'h' + i);
    offen.push(h);
  }
  const c = await api(server, 'POST', `/api/raum/${raum}/code`, { body: {}, token: tafelSchluessel, ip });
  const neuntes = await handyBeitreten(server, raum, c.daten.code, ip);
  assert.equal((await neuntes.art('fehler')).fehler, 'zu_viele');
  tafel.schliessen(); offen.forEach((h) => h.schliessen());
});

test('Zu große HTTP-Anfrage → 413; kaputtes JSON → 400', async () => {
  const ip = neueIp();
  const gross = await api(server, 'POST', '/api/raum', { body: { x: 'a'.repeat(40_000) }, ip });
  assert.equal(gross.status, 413);
  const kaputt = await api(server, 'POST', '/api/raum', { body: '{nicht json', ip });
  assert.equal(kaputt.status, 400);
  assert.equal(kaputt.daten.fehler, 'eingabe');
});
