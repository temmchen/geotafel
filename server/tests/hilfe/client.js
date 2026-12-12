// Kleine Test-Clients: HTTP-Aufrufe und WebSocket mit Mitschnitt aller Nachrichten.
import WebSocket from 'ws';

export const URSPRUNG = 'http://localhost:5173';

/** HTTP-Aufruf; liefert { status, daten, kopf }. */
export async function api(server, methode, pfad, { body, token, ursprung = URSPRUNG, ip, kopf = {} } = {}) {
  const headers = { ...kopf };
  if (ursprung) headers.Origin = ursprung;
  if (ip) headers['CF-Connecting-IP'] = ip;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch(server.basis + pfad, {
    method: methode,
    headers,
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await r.text();
  let daten = null;
  try { daten = text ? JSON.parse(text) : null; } catch { daten = text; }
  return { status: r.status, daten, kopf: r.headers };
}

const warte = (ms) => new Promise((r) => setTimeout(r, ms));
export { warte };

export class Verbindung {
  constructor(ws) {
    this.ws = ws;
    this.eingang = []; // geparste Nachrichten
    this.mitschnitt = []; // alle Rohtexte (gesendet und empfangen)
    this.wartende = [];
    this.geschlossen = new Promise((ok) => {
      // Der Schließcode steht schon im Close-Rahmen des Servers. Die Bibliothek „ws“ meldet „close“ erst, wenn auch
      // die TCP-Verbindung zu ist; der lokale Entwicklungsserver (workerd) lässt sie nach einer Schließung durch
      // einen Alarm bei Verbindungen ohne eigene Nachricht lange offen. Darum wird der Rahmen selbst ausgewertet.
      ws._receiver.once('conclude', (code, grund) => { this.schliesscode ??= code; this.schliessgrund = String(grund); ok(code); });
      ws.on('close', (code, grund) => { this.schliesscode ??= code; this.schliessgrund ??= String(grund); ok(code); });
    });
    ws.on('message', (daten, binaer) => {
      const text = binaer ? daten : daten.toString();
      this.mitschnitt.push(text);
      let m = null;
      try { m = JSON.parse(text); } catch { /* ignorieren */ }
      this.eingang.push(m);
      for (const w of [...this.wartende]) w();
    });
  }

  /** Öffnet einen WebSocket zum Raum. */
  static async oeffnen(server, raum, { ursprung = URSPRUNG, ip } = {}) {
    const headers = {};
    if (ursprung) headers.Origin = ursprung;
    if (ip) headers['CF-Connecting-IP'] = ip;
    const ws = new WebSocket(`${server.ws}/api/raum/${raum}/ws`, { headers });
    await new Promise((ok, fehler) => {
      ws.once('open', ok);
      ws.once('error', fehler);
      ws.once('unexpected-response', (_q, antwort) => {
        const e = new Error('HTTP ' + antwort.statusCode);
        e.status = antwort.statusCode;
        fehler(e);
      });
    });
    return new Verbindung(ws);
  }

  senden(objekt) {
    const text = typeof objekt === 'string' ? objekt : JSON.stringify(objekt);
    this.mitschnitt.push(text);
    this.ws.send(text);
  }

  /** Wartet auf die nächste (noch nicht abgeholte) Nachricht, die `pruefung` erfüllt. */
  async warteAuf(pruefung, ms = 5000) {
    const ende = Date.now() + ms;
    for (;;) {
      const i = this.eingang.findIndex((m) => m && pruefung(m));
      if (i >= 0) return this.eingang.splice(i, 1)[0];
      const rest = ende - Date.now();
      if (rest <= 0) throw new Error('Zeitüberschreitung beim Warten auf Nachricht');
      await new Promise((ok) => {
        const t = setTimeout(ok, rest);
        const w = () => { clearTimeout(t); this.wartende = this.wartende.filter((x) => x !== w); ok(); };
        this.wartende.push(w);
      });
    }
  }

  art(art, ms) { return this.warteAuf((m) => m.art === art, ms); }

  /** Wartet auf das Schließen und liefert den Code. */
  async code(ms = 8000) {
    return Promise.race([
      this.geschlossen,
      warte(ms).then(() => { throw new Error('Verbindung wurde nicht geschlossen'); }),
    ]);
  }

  schliessen() { try { this.ws.close(); } catch { /* egal */ } }
}

/** Legt einen Raum an und verbindet die Tafel. */
export async function tafelStarten(server, ip) {
  const r = await api(server, 'POST', '/api/raum', { body: {}, ip });
  if (r.status !== 200) throw new Error('Raum anlegen: ' + r.status);
  const { raum, tafelSchluessel, code } = r.daten;
  const tafel = await Verbindung.oeffnen(server, raum, { ip });
  tafel.senden({ art: 'hallo', rolle: 'tafel', schluessel: tafelSchluessel });
  const willkommen = await tafel.art('willkommen');
  return { raum, tafelSchluessel, code, tafel, willkommen };
}

/** Handy tritt mit Code bei. */
export async function handyBeitreten(server, raum, code, ip) {
  const handy = await Verbindung.oeffnen(server, raum, { ip });
  handy.senden({ art: 'hallo', rolle: 'handy', code });
  return handy;
}
