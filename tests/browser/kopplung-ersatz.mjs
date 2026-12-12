// kopplung-ersatz.mjs – Ersatz-Server NUR für die Browser-Szenarien der Handy-Kopplung (tests/browser/kopplung.spec.js).
// Bildet das Protokoll aus docs/PROTOKOLL.md minimal nach (Raum, Einmalcode, WebSocket mit `hallo`, Weiterleiten der
// verschlüsselten Nachrichten, Trennen, Freigabe, Abmelden) – ohne Passkeys. WebSocket-Handshake und Rahmen nach
// RFC 6455 von Hand (node:http + node:crypto), weil kein WebSocket-Server als Paket zur Verfügung steht.
//   const s = await starteErsatz({ codeMs }); s.url; s.mitschnitt (alle Texte, die Clients gesendet haben); await s.stop()
import http from 'node:http';
import crypto from 'node:crypto';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const b64u = (n) => crypto.randomBytes(n).toString('base64url');

function rahmen(text) {
  const daten = Buffer.from(text);
  const n = daten.length;
  let kopf;
  if (n < 126) kopf = Buffer.from([0x81, n]);
  else if (n < 65536) { kopf = Buffer.alloc(4); kopf[0] = 0x81; kopf[1] = 126; kopf.writeUInt16BE(n, 2); }
  else { kopf = Buffer.alloc(10); kopf[0] = 0x81; kopf[1] = 127; kopf.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([kopf, daten]);
}

function schliessRahmen(code) {
  const b = Buffer.alloc(4);
  b[0] = 0x88; b[1] = 2; b.writeUInt16BE(code, 2);
  return b;
}

export async function starteErsatz({ codeMs = 120000, port = 0 } = {}) {
  const raeume = new Map();
  const tokens = new Set();
  const mitschnitt = [];
  const stat = { nachrichten: 0, raeume: 0 };

  const cors = (res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  };
  const antwort = (res, status, obj) => { cors(res); res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
  const koerper = (req) => new Promise((ok) => { const t = []; req.on('data', (d) => t.push(d)); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(t).toString() || '{}')); } catch (e) { ok({}); } }); });
  const bearer = (req) => (req.headers.authorization || '').replace(/^Bearer /, '');

  const neuerCode = (r) => { r.code = b64u(16); r.codeBis = Date.now() + codeMs; r.codeBenutzt = false; r.alteCodes.add(r.code); return { code: r.code, codeBis: r.codeBis }; };

  const server = http.createServer(async (req, res) => {
    const pfad = req.url.split('?')[0];
    if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); res.end(); return; }
    if (req.method === 'GET' && pfad === '/api/status') return antwort(res, 200, { ok: true, version: 'ersatz' });
    if (req.method === 'POST' && pfad === '/api/raum') {
      const r = { id: b64u(16), tafelSchluessel: b64u(32), geraete: new Map(), zaehler: 0, schluesselZuGeraet: new Map(), alteCodes: new Set() };
      neuerCode(r);
      raeume.set(r.id, r);
      stat.raeume++;
      return antwort(res, 200, { raum: r.id, tafelSchluessel: r.tafelSchluessel, code: r.code, codeBis: r.codeBis });
    }
    let m = /^\/api\/raum\/([\w-]+)\/code$/.exec(pfad);
    if (req.method === 'POST' && m) {
      const r = raeume.get(m[1]);
      if (!r) return antwort(res, 404, { fehler: 'raum_unbekannt' });
      if (bearer(req) !== r.tafelSchluessel) return antwort(res, 401, { fehler: 'token' });
      return antwort(res, 200, neuerCode(r));
    }
    if (req.method === 'POST' && pfad === '/api/freigabe') {
      const b = await koerper(req);
      if (!tokens.has(bearer(req))) return antwort(res, 401, { fehler: 'token' });
      const r = raeume.get(b.raum);
      if (!r) return antwort(res, 404, { fehler: 'raum_unbekannt' });
      const tafel = r.geraete.get('tafel');
      const token = b64u(32);
      tokens.add(token);
      if (tafel) senden(tafel, { art: 'freigabe', token, konto: 'Ersatz-Konto', bis: Date.now() + 12 * 3600 * 1000 });
      return antwort(res, 200, { ok: true });
    }
    if (req.method === 'POST' && pfad === '/api/abmelden') {
      tokens.delete(bearer(req));
      return antwort(res, 200, { ok: true });
    }
    antwort(res, 404, { fehler: 'raum_unbekannt' });
  });

  const senden = (g, obj) => { stat.gesendet = (stat.gesendet || 0) + 1; if (!g.zu) g.socket.write(rahmen(JSON.stringify(obj))); else stat.verloren = (stat.verloren || 0) + 1; };
  const schliessen = (g, code) => { if (g.zu) return; g.zu = true; try { g.socket.write(schliessRahmen(code)); g.socket.end(); } catch (e) { /* weg */ } };
  const liste = (r) => Array.from(r.geraete.values()).map((g) => ({ geraet: g.id, rolle: g.rolle }));
  const anAlle = (r, obj, ausser) => { for (const g of r.geraete.values()) if (g.id !== ausser) senden(g, obj); };

  function verarbeite(g, text) {
    mitschnitt.push(text);
    stat.nachrichten++;
    let n;
    try { n = JSON.parse(text); } catch (e) { return; }
    const r = g.raum;
    if (!g.id) {
      if (n.art !== 'hallo') return schliessen(g, 4401);
      clearTimeout(g.frist);
      if (n.rolle === 'tafel') {
        if (n.schluessel !== r.tafelSchluessel) { senden(g, { art: 'fehler', fehler: 'token' }); return schliessen(g, 4401); }
        const alt = r.geraete.get('tafel');
        if (alt) schliessen(alt, 4403);
        g.id = 'tafel'; g.rolle = 'tafel';
      } else if (n.rolle === 'handy') {
        if (n.geraeteSchluessel) {
          const id = r.schluesselZuGeraet.get(n.geraeteSchluessel);
          if (!id) { senden(g, { art: 'fehler', fehler: 'token' }); return schliessen(g, 4401); }
          const alt = r.geraete.get(id);
          if (alt) schliessen(alt, 4403);
          g.id = id; g.rolle = 'handy'; g.geraeteSchluessel = n.geraeteSchluessel;
        } else {
          let fehler = null;
          if (n.code !== r.code || !r.alteCodes.has(n.code)) fehler = r.alteCodes.has(n.code) ? 'code_abgelaufen' : 'code_ungueltig';
          else if (r.codeBenutzt) fehler = 'code_benutzt';
          else if (Date.now() > r.codeBis) fehler = 'code_abgelaufen';
          if (fehler) { senden(g, { art: 'fehler', fehler }); return schliessen(g, 4401); }
          r.codeBenutzt = true;
          g.id = 'h' + (++r.zaehler); g.rolle = 'handy';
          g.geraeteSchluessel = b64u(32);
          r.schluesselZuGeraet.set(g.geraeteSchluessel, g.id);
        }
      } else return schliessen(g, 4401);
      r.geraete.set(g.id, g);
      senden(g, { art: 'willkommen', geraet: g.id, ...(g.rolle === 'handy' ? { geraeteSchluessel: g.geraeteSchluessel } : {}), geraete: liste(r) });
      anAlle(r, { art: 'beigetreten', geraet: g.id }, g.id);
      return;
    }
    if (n.art === 'ping') return senden(g, { art: 'pong' });
    if (n.art === 'daten') {
      const nachricht = { art: 'daten', von: g.id, iv: n.iv, nutz: n.nutz };
      if (n.an) { const z = r.geraete.get(n.an); if (z) senden(z, nachricht); } else anAlle(r, nachricht, g.id);
      return;
    }
    if (n.art === 'trennen' && g.rolle === 'tafel') {
      if (n.geraet) { const z = r.geraete.get(n.geraet); if (z) schliessen(z, 4403); } else { for (const z of Array.from(r.geraete.values())) schliessen(z, 4410); raeume.delete(r.id); }
    }
  }

  server.on('upgrade', (req, socket) => {
    const m = /^\/api\/raum\/([\w-]+)\/ws$/.exec(req.url.split('?')[0]);
    const r = m && raeume.get(m[1]);
    const key = req.headers['sec-websocket-key'];
    if (!r || !key) { socket.end('HTTP/1.1 404 Not Found\r\n\r\n'); return; }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const g = { socket, raum: r, id: null, rolle: null, zu: false, puffer: Buffer.alloc(0), frist: null };
    g.frist = setTimeout(() => schliessen(g, 4401), 5000);
    socket.on('data', (d) => {
      g.puffer = Buffer.concat([g.puffer, d]);
      for (;;) {
        const b = g.puffer;
        if (b.length < 2) return;
        const opcode = b[0] & 15;
        let laenge = b[1] & 127;
        let off = 2;
        if (laenge === 126) { if (b.length < 4) return; laenge = b.readUInt16BE(2); off = 4; }
        else if (laenge === 127) { if (b.length < 10) return; laenge = Number(b.readBigUInt64BE(2)); off = 10; }
        const maske = (b[1] & 128) ? b.subarray(off, off + 4) : null;
        if (maske) off += 4;
        if (b.length < off + laenge) return;
        const nutz = Buffer.from(b.subarray(off, off + laenge));
        if (maske) for (let i = 0; i < nutz.length; i++) nutz[i] ^= maske[i & 3];
        g.puffer = b.subarray(off + laenge);
        const fin = (b[0] & 128) !== 0;
        if (opcode === 1 || opcode === 0) {
          // Nachrichten dürfen in mehrere Rahmen zerlegt sein (Fortsetzungsrahmen, Opcode 0)
          g.teile = opcode === 1 ? [nutz] : [...(g.teile || []), nutz];
          if (fin) { const ganz = Buffer.concat(g.teile).toString(); g.teile = null; verarbeite(g, ganz); }
        }
        else if (opcode === 8) { g.zu = true; try { socket.end(schliessRahmen(1000)); } catch (e) { /* weg */ } return; }
        else if (opcode === 9) socket.write(Buffer.concat([Buffer.from([0x8a, nutz.length]), nutz]));
      }
    });
    const weg = () => {
      clearTimeout(g.frist);
      g.zu = true;
      if (g.id && r.geraete.get(g.id) === g) { r.geraete.delete(g.id); anAlle(r, { art: 'gegangen', geraet: g.id }, g.id); }
    };
    socket.on('close', weg);
    socket.on('error', weg);
  });

  await new Promise((ok) => server.listen(port, '127.0.0.1', ok));
  const url = 'http://127.0.0.1:' + server.address().port;
  return {
    url, mitschnitt, stat, raeume,
    /// Sitzungstoken für Tests der Freigabe (der echte Server vergibt es nach der Passkey-Anmeldung)
    gibToken() { const t = b64u(32); tokens.add(t); return t; },
    stop() { return new Promise((ok) => { for (const r of raeume.values()) for (const g of r.geraete.values()) try { g.socket.destroy(); } catch (e) { /* weg */ } server.close(() => ok()); server.closeAllConnections?.(); }); },
  };
}
