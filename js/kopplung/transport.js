// transport.js – WebSocket zum Raum mit Wiederverbinden (Abschnitt 7.5). Zugangsdaten stehen nie in der Adresse,
// sondern in der ersten Nachricht `hallo` (docs/PROTOKOLL.md). Ohne DOM-Abhängigkeit außer WebSocket und Zeitgeber,
// beides austauschbar (Tests).
//   const v = new Verbindung({ url, hallo: () => ({ art: 'hallo', … }), beiNachricht(n), beiStatus(status, info) })
//   v.start(); v.sende({ art: … }) → true, wenn die Nachricht losging; v.schliesse(endgueltig)
// Status: 'verbinde' | 'bereit' (nach `willkommen`) | 'getrennt' (versucht es erneut) | 'ende' (endgültig, info = Grund)
import { ENDE_CODES } from './protokoll.js';

const ENDGUELTIGE_FEHLER = ['code_ungueltig', 'code_abgelaufen', 'code_benutzt', 'raum_unbekannt', 'token', 'eingabe'];
const PING_MS = 25000;
const STILLE_MS = 70000;

export class Verbindung {
  constructor(opt) {
    this.url = opt.url;
    this.halloFn = opt.hallo;
    this.beiNachricht = opt.beiNachricht || (() => {});
    this.beiStatus = opt.beiStatus || (() => {});
    this.WS = opt.WebSocketKlasse || (typeof WebSocket !== 'undefined' ? WebSocket : null);
    this.wiederholen = opt.wiederholen !== false;
    this.pause = opt.pause || [500, 1000, 2000, 4000, 8000, 15000];
    this.status = 'getrennt';
    this.ws = null;
    this.versuch = 0;
    this.timer = 0;
    this.pingTimer = 0;
    this.zuletzt = 0;
    this.beendet = false;
    this.fehlerGemeldet = null;
    this._online = () => { if (!this.beendet && this.status === 'getrennt') this.oeffne(); };
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('online', this._online);
  }

  setzeStatus(s, info) {
    this.status = s;
    this.beiStatus(s, info);
  }

  start() {
    this.beendet = false;
    this.oeffne();
  }

  oeffne() {
    if (this.beendet || !this.WS) return;
    clearTimeout(this.timer);
    this.timer = 0;
    this.fehlerGemeldet = null;
    this.setzeStatus('verbinde');
    let ws;
    try { ws = new this.WS(this.url); } catch (e) { this.beiAbbruch(1006); return; }
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.zuletzt = Date.now();
      try { ws.send(JSON.stringify(this.halloFn())); } catch (e) { /* schließt gleich */ }
      this.starteWache();
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      this.zuletzt = Date.now();
      let n;
      try { n = JSON.parse(typeof ev.data === 'string' ? ev.data : ''); } catch (e) { return; }
      if (!n || typeof n.art !== 'string') return;
      if (n.art === 'willkommen') { this.versuch = 0; this.setzeStatus('bereit'); }
      if (n.art === 'fehler') this.fehlerGemeldet = n.fehler;
      if (n.art === 'pong') return;
      this.beiNachricht(n);
      if (n.art === 'fehler' && ENDGUELTIGE_FEHLER.includes(n.fehler)) this.beende(n.fehler);
    };
    ws.onclose = (ev) => { if (this.ws === ws) this.beiAbbruch(ev && ev.code); };
    ws.onerror = () => { /* onclose folgt */ };
  }

  starteWache() {
    clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => {
      if (!this.ws) return;
      if (Date.now() - this.zuletzt > STILLE_MS) { try { this.ws.close(); } catch (e) { /* weg */ } return; }
      this.sende({ art: 'ping' });
    }, PING_MS);
  }

  beiAbbruch(code) {
    clearInterval(this.pingTimer);
    this.ws = null;
    if (this.beendet) return;
    if (ENDE_CODES.includes(code) || (this.fehlerGemeldet && ENDGUELTIGE_FEHLER.includes(this.fehlerGemeldet))) {
      this.beende(this.fehlerGemeldet || 'code_' + code);
      return;
    }
    this.setzeStatus('getrennt', code);
    if (!this.wiederholen) return;
    const p = this.pause[Math.min(this.versuch++, this.pause.length - 1)];
    this.timer = setTimeout(() => this.oeffne(), code === 4429 ? Math.max(p, 5000) : p);
  }

  beende(grund) {
    if (this.beendet) return;
    this.beendet = true;
    clearTimeout(this.timer);
    clearInterval(this.pingTimer);
    const ws = this.ws;
    this.ws = null;
    if (ws) { try { ws.close(); } catch (e) { /* weg */ } }
    this.setzeStatus('ende', grund);
  }

  /// true, wenn die Nachricht an den Server ging
  sende(n) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    try { this.ws.send(JSON.stringify(n)); return true; } catch (e) { return false; }
  }

  get offen() { return !!this.ws && this.ws.readyState === 1 && this.status === 'bereit'; }

  /// beendet die Verbindung; mit `meldeEnde` kommt der Status 'ende' (sonst still)
  schliesse(grund = 'geschlossen') {
    if (typeof window !== 'undefined' && window.removeEventListener) window.removeEventListener('online', this._online);
    this.beende(grund);
  }
}
