// sitzung-tafel.js – die Tafel als Gastgeber einer Kopplung (Abschnitt 7.2): Raum anlegen, Schlüssel erzeugen,
// QR-Link bauen, Code alle 2 Minuten erneuern, Handys beitreten lassen, Vergleichszahl, Trennen, Inaktivität.
// Der Schlüssel bleibt im Speicher dieser Seite und steht nur im Fragment des Links (docs/PROTOKOLL.md).
import { anfrage, setzeToken, alsMillisekunden } from './konto.js';
import { wsAdresse } from './konfig.js';
import { neuerSchluessel, schluesselAus, vergleichszahl } from './krypto.js';
import { baueLink, MAX_GERAETE } from './protokoll.js';
import { Kanal } from './kanal.js';
import { Abgleich } from './abgleich.js';
import { fuehreBefehl, fuehreLaser } from './befehle.js';
import { FotoSammler } from './foto.js';
import { zustand } from '../zustand.js';

const SPEICHER = 'geotafel.kopplung';
export const INAKTIV_WERTE = [15, 30, 60, 90, 120, 240];
export const INAKTIV_STANDARD = 90;
const CODE_LEBEN_MS = 120000;
const CODE_PUFFER_MS = 6000;

export function liesEinstellung() {
  try {
    const e = JSON.parse(localStorage.getItem(SPEICHER) || '{}') || {};
    return { inaktivMin: INAKTIV_WERTE.includes(e.inaktivMin) ? e.inaktivMin : INAKTIV_STANDARD };
  } catch (e) { return { inaktivMin: INAKTIV_STANDARD }; }
}

export function schreibeEinstellung(felder) {
  try { localStorage.setItem(SPEICHER, JSON.stringify({ ...liesEinstellung(), ...felder })); } catch (e) { /* voll */ }
}

export class TafelSitzung {
  /// opt: { server, app (Adresse der App), WebSocketKlasse? }
  constructor(k, opt) {
    this.k = k;
    this.server = opt.server;
    this.app = opt.app;
    this.WS = opt.WebSocketKlasse;
    this.status = 'leer';              // leer | startet | bereit | verbunden | ende | fehler
    this.fehler = null;
    this.raum = null;
    this.code = null;
    this.codeBis = 0;
    this.schluessel = null;
    this.geraete = new Map();          // Kennung → { geraet, name, zahl }
    this.freigabeModus = false;
    this.hoerer = new Set();
    this.notizen = new Map();
    this.fotos = new FotoSammler();
    this.letzteAktivitaet = Date.now();
    this.beiFoto = null;
    this.beiLaser = null;
    this.kanal = null;
    this.abgleich = null;
    this.codeTimer = 0;
    this.wacheTimer = 0;
    this.entfernt = [];
  }

  bei(fn) { this.hoerer.add(fn); return () => this.hoerer.delete(fn); }
  melde() { for (const f of Array.from(this.hoerer)) { try { f(this); } catch (e) { console.error(e); } } }

  get link() {
    return this.raum && this.code ? baueLink(this.app, this.raum, this.code, this.schluessel, this.freigabeModus) : null;
  }
  get handys() { return Array.from(this.geraete.values()); }
  get aktiv() { return ['startet', 'bereit', 'verbunden'].includes(this.status); }

  setzeFehler(kennung) { this.fehler = kennung; this.status = 'fehler'; this.raeumeAuf(); this.melde(); }

  /// Raum anlegen und verbinden; freigabe = „Mit Handy anmelden“ (der QR-Code führt zur Freigabe der Tafel)
  async starte({ freigabe = false } = {}) {
    if (this.aktiv) return;
    this.freigabeModus = freigabe;
    this.status = 'startet';
    this.fehler = null;
    this.melde();
    let r;
    try {
      this.schluessel = await neuerSchluessel();
      r = await anfrage(this.server, '/api/raum', { body: {} });
    } catch (e) { this.setzeFehler(e.kennung || 'netz'); return; }
    this.raum = r.raum;
    this.tafelSchluessel = r.tafelSchluessel;
    this.setzeCode(r.code, r.codeBis);
    const key = await schluesselAus(this.schluessel);
    this.kanal = new Kanal({
      raum: this.raum, schluessel: key,
      url: wsAdresse(this.server) + '/api/raum/' + this.raum + '/ws',
      hallo: () => ({ art: 'hallo', rolle: 'tafel', schluessel: this.tafelSchluessel }),
      beiNutz: (n, von) => this.nutz(n, von),
      beiEreignis: (art, d) => this.ereignis(art, d),
      beiStatus: (s, info) => this.kanalStatus(s, info),
      WebSocketKlasse: this.WS,
    });
    this.abgleich = new Abgleich(this.k, this.kanal, 'tafel');
    this.entfernt.push(this.k.an('operation', () => this.aktiv_()));
    this.entfernt.push(this.k.an('seite', () => this.sendeAnsicht()));
    this.entfernt.push(this.k.an('kamera', () => this.planeAnsicht()));
    const aktiv = () => this.aktiv_();
    this.k.flaeche.addEventListener('pointerdown', aktiv, true);
    this.entfernt.push(() => this.k.flaeche.removeEventListener('pointerdown', aktiv, true));
    this.wacheTimer = setInterval(() => this.pruefeInaktiv(), 20000);
    this.status = 'bereit';
    this.kanal.start();
    this.melde();
  }

  aktiv_() { this.letzteAktivitaet = Date.now(); }

  pruefeInaktiv() {
    const min = liesEinstellung().inaktivMin;
    if (Date.now() - this.letzteAktivitaet > min * 60000) this.schliesse('inaktiv');
  }

  // MARK: Code

  setzeCode(code, bis) {
    this.code = code;
    let rest = alsMillisekunden(bis) - Date.now();
    if (!(rest > CODE_PUFFER_MS) || rest > 10 * 60000) rest = CODE_LEBEN_MS;   // Uhren gehen verschieden: sonst 2 Minuten
    this.codeBis = Date.now() + rest;
    clearTimeout(this.codeTimer);
    this.codeTimer = setTimeout(() => this.erneuereCode(), Math.max(1000, rest - CODE_PUFFER_MS));
    this.melde();
  }

  async erneuereCode() {
    if (!this.aktiv || !this.raum) return;
    try {
      const r = await anfrage(this.server, '/api/raum/' + this.raum + '/code', { token: this.tafelSchluessel, body: {} });
      this.setzeCode(r.code, r.codeBis);
    } catch (e) {
      if (!this.aktiv) return;
      // später noch einmal versuchen; endgültig verloren: Raum ist weg
      if (e.kennung === 'raum_unbekannt' || e.status === 404 || e.status === 401) this.ende('raum_unbekannt');
      else this.codeTimer = setTimeout(() => this.erneuereCode(), 5000);
    }
  }

  // MARK: Ereignisse vom Kanal

  kanalStatus(s, info) {
    if (!this.kanal) return;
    if (s === 'ende') { this.ende(info); return; }
    if (s === 'getrennt' || s === 'verbinde') { /* Wiederverbinden läuft; Handys bleiben im Raum */ }
    this.melde();
  }

  ereignis(art, d) {
    if (art === 'willkommen') {
      this.abgleich.setzeGeraet(this.kanal.geraet);
      this.geraete.clear();
      for (const g of d.geraete || []) if (g.rolle === 'handy') this.nimmHandy(g.geraet);
    } else if (art === 'beigetreten') {
      if (d.geraet !== this.kanal.geraet && !String(d.geraet).startsWith('tafel')) this.nimmHandy(d.geraet);
    } else if (art === 'gegangen') {
      const g = this.geraete.get(d.geraet);
      this.geraete.delete(d.geraet);
      if (g) this.k.melde('kopplung-handy', { art: 'gegangen', geraet: g });
    } else if (art === 'freigabe') {
      if (setzeToken(d)) this.k.melde('kopplung-freigabe', {});
    } else if (art === 'fehler') {
      if (d.fehler === 'zu_gross' || d.fehler === 'zu_viele') this.fehler = d.fehler;
    }
    this.status = this.geraete.size ? 'verbunden' : (this.aktiv ? 'bereit' : this.status);
    this.melde();
  }

  async nimmHandy(geraet) {
    if (this.geraete.has(geraet) || this.geraete.size >= MAX_GERAETE) return;
    const eintrag = { geraet, name: '', zahl: '' };
    this.geraete.set(geraet, eintrag);
    try { eintrag.zahl = await vergleichszahl(this.schluessel, this.raum, geraet); } catch (e) { /* ohne Zahl */ }
    this.status = 'verbunden';
    this.melde();
  }

  // MARK: Nutzdaten vom Handy

  nutz(n, von) {
    this.aktiv_();
    if (this.abgleich.behandle(n, von)) return;
    const g = this.geraete.get(von);
    switch (n.typ) {
      case 'hallo':
        if (g) { g.name = n.name; this.k.melde('kopplung-handy', { art: 'hallo', geraet: g }); }
        this.kanal.sende({ typ: 'hallo', name: 'Tafel', version: this.k.version }, von);
        this.abgleich.sendeStand(von);
        this.sendeAnsicht(von);
        for (const [seite, text] of this.notizen) this.kanal.sende({ typ: 'notiz', seite, text }, von);
        this.melde();
        break;
      case 'befehl': fuehreBefehl(this.k, n); break;
      case 'laser': fuehreLaser(this.k, n); if (this.beiLaser) this.beiLaser(n); break;
      case 'foto': this.nimmFoto(n); break;
      case 'notiz':
        this.notizen.set(n.seite, n.text);
        // an die übrigen Handys weitergeben (Notizen sehen nur Handys, nie die Tafel)
        for (const id of this.geraete.keys()) if (id !== von) this.kanal.sende(n, id);
        break;
      default: break;
    }
  }

  async nimmFoto(n) {
    const f = this.fotos.nimm(n);
    if (!f) return;
    try {
      const m = await import('../werkzeuge/bild.js');
      await m.fuegeBildEin(this.k, { daten: f.daten, breite: f.breite, hoehe: f.hoehe });
      this.k.melde('kopplung-foto', { breite: f.breite, hoehe: f.hoehe });
      if (this.beiFoto) this.beiFoto(f);
    } catch (e) { console.warn(e); }
  }

  // MARK: Ansicht an die Handys

  sendeAnsicht(an) {
    if (!this.kanal || !this.kanal.bereit || (!an && !this.geraete.size)) return;
    const c = this.k.kamera;
    const sicht = c.sicht(this.k.zeichner.breite, this.k.zeichner.hoehe);
    const b = sicht[2] - sicht[0], h = sicht[3] - sicht[1];
    this.kanal.sende({ typ: 'ansicht', x: c.x, y: c.y, z: c.z, seite: zustand.seitenIndex, ...(b > 0 && h > 0 ? { b: Math.round(b), h: Math.round(h) } : {}) }, typeof an === 'string' ? an : undefined);
  }

  planeAnsicht() {
    if (this.ansichtTimer || !this.geraete.size) return;
    this.ansichtTimer = setTimeout(() => { this.ansichtTimer = 0; this.sendeAnsicht(); }, 150);
  }

  // MARK: Trennen und Ende

  /// ein Handy entfernen (Tafel-Befehl `trennen`)
  trenne(geraet) {
    if (!this.kanal) return;
    this.kanal.steuere({ art: 'trennen', geraet });
    this.geraete.delete(geraet);
    this.status = this.geraete.size ? 'verbunden' : 'bereit';
    this.melde();
  }

  /// Raum schließen (Knopf „Alle trennen“, Inaktivität, Schließen der Tafel)
  schliesse(grund = 'geschlossen') {
    if (this.kanal) this.kanal.steuere({ art: 'trennen' });
    this.ende(grund);
  }

  /// beim Schließen der Seite: Raum zumachen, ohne die Oberfläche anzufassen
  beiSeitenende() {
    if (this.kanal) this.kanal.steuere({ art: 'trennen' });
  }

  ende(grund) {
    if (this.status === 'ende' && !this.kanal) return;
    this.raeumeAuf();
    this.status = 'ende';
    this.fehler = grund === 'geschlossen' ? null : grund;
    this.melde();
  }

  raeumeAuf() {
    clearTimeout(this.codeTimer);
    clearTimeout(this.ansichtTimer);
    this.ansichtTimer = 0;
    clearInterval(this.wacheTimer);
    for (const f of this.entfernt) f();
    this.entfernt = [];
    const abgleich = this.abgleich, kanal = this.kanal;
    this.abgleich = null;
    this.kanal = null;
    if (abgleich) abgleich.beenden();
    if (kanal) kanal.schliesse('ende');
    this.geraete.clear();
    this.notizen.clear();
    this.schluessel = null;
    this.tafelSchluessel = null;
    this.code = null;
    this.raum = null;
  }
}
