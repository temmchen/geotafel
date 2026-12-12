// sitzung-handy.js – das Handy als Gegenstelle (?handy=1, Abschnitt 7.2 und 7.4): Link auswerten, beitreten,
// Wiederverbinden mit Gerätschlüssel, Vergleichszahl, Befehle, Laser, Fotos und Notizen senden.
// Ein Neuladen der Handy-Seite findet den Raum über den Sitzungsspeicher dieses Tabs (sessionStorage, endet mit
// dem Tab) wieder; Code und Schlüssel stehen nie in der Adresszeile (Fragment wird sofort entfernt).
import { wsAdresse } from './konfig.js';
import { schluesselAus, vergleichszahl } from './krypto.js';
import { Kanal } from './kanal.js';
import { Abgleich } from './abgleich.js';
import { teileVon } from './foto.js';
import { freigeben } from './konto.js';

const SITZUNG = 'geotafel-handy';

export function geraeteName() {
  const u = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  if (/iPad/.test(u)) return 'iPad';
  if (/iPhone/.test(u)) return 'iPhone';
  if (/Android/.test(u)) return 'Handy';
  return 'Handy';
}

export function liesSitzung() {
  try {
    const s = JSON.parse(sessionStorage.getItem(SITZUNG) || 'null');
    if (s && typeof s.raum === 'string' && typeof s.k === 'string' && typeof s.geraeteSchluessel === 'string') return s;
  } catch (e) { /* nichts gemerkt */ }
  return null;
}

export const vergissSitzung = () => { try { sessionStorage.removeItem(SITZUNG); } catch (e) { /* gesperrt */ } };

export class HandySitzung {
  /// opt: { server, WebSocketKlasse? }
  constructor(k, opt) {
    this.k = k;
    this.server = opt.server;
    this.WS = opt.WebSocketKlasse;
    this.status = 'leer';       // leer | verbinde | bereit | getrennt | ende | fehler
    this.fehler = null;
    this.raum = null;
    this.schluessel = null;
    this.code = null;
    this.geraeteSchluessel = null;
    this.zahl = '';
    this.tafelDa = false;
    this.freigabeModus = false;
    this.hoerer = new Set();
    this.beiAnsicht = null;
    this.beiNotiz = null;
    this.kanal = null;
    this.abgleich = null;
    this.fotoNr = 0;
    this.standErhalten = false;
  }

  bei(fn) { this.hoerer.add(fn); return () => this.hoerer.delete(fn); }
  melde() { for (const f of Array.from(this.hoerer)) { try { f(this); } catch (e) { console.error(e); } } }

  /// f: { raum, schluessel, code?, freigabe } aus dem Link oder der gemerkten Sitzung
  async beitreten(f) {
    this.raum = f.raum;
    this.schluessel = f.schluessel;
    this.code = f.code || null;
    this.geraeteSchluessel = f.geraeteSchluessel || null;
    this.freigabeModus = !!f.freigabe;
    this.status = 'verbinde';
    this.fehler = null;
    this.melde();
    const key = await schluesselAus(f.schluessel);
    if (!key) { this.status = 'fehler'; this.fehler = 'eingabe'; this.melde(); return; }
    this.kanal = new Kanal({
      raum: this.raum, schluessel: key,
      url: wsAdresse(this.server) + '/api/raum/' + this.raum + '/ws',
      hallo: () => (this.geraeteSchluessel
        ? { art: 'hallo', rolle: 'handy', geraeteSchluessel: this.geraeteSchluessel }
        : { art: 'hallo', rolle: 'handy', code: this.code }),
      beiNutz: (n, von) => this.nutz(n, von),
      beiEreignis: (art, d) => this.ereignis(art, d),
      beiStatus: (s, info) => this.kanalStatus(s, info),
      WebSocketKlasse: this.WS,
    });
    this.abgleich = new Abgleich(this.k, this.kanal, 'handy');
    this.abgleich.beiStand = () => { this.standErhalten = true; this.melde(); };   // erst nach dem Anwenden bereit
    this.kanal.start();
  }

  merke() {
    try {
      sessionStorage.setItem(SITZUNG, JSON.stringify({ raum: this.raum, k: this.schluessel, geraet: this.kanal && this.kanal.geraet, geraeteSchluessel: this.geraeteSchluessel }));
    } catch (e) { /* gesperrt: dann gilt der Link nur einmal */ }
  }

  kanalStatus(s, info) {
    if (!this.kanal) return;
    if (s === 'ende') {
      this.status = 'ende';
      this.fehler = info;
      // ein verbrauchter Code oder ein geschlossener Raum lässt sich nicht wieder öffnen
      vergissSitzung();
    } else if (s === 'bereit') this.status = 'bereit';
    else if (s === 'getrennt') { this.status = 'getrennt'; this.standErhalten = false; }
    else if (s === 'verbinde') this.status = this.status === 'bereit' ? 'bereit' : 'verbinde';
    this.melde();
  }

  ereignis(art, d) {
    if (art === 'willkommen') {
      this.abgleich.setzeGeraet(this.kanal.geraet);
      if (d.geraeteSchluessel) { this.geraeteSchluessel = d.geraeteSchluessel; this.code = null; }
      this.merke();
      this.tafelDa = (d.geraete || []).some((g) => g.rolle === 'tafel');
      vergleichszahl(this.schluessel, this.raum, this.kanal.geraet).then((z) => { this.zahl = z || ''; this.melde(); });
      if (this.tafelDa) this.sendeHallo();
    } else if (art === 'beigetreten') {
      if (String(d.geraet).startsWith('tafel')) { this.tafelDa = true; this.sendeHallo(); }
    } else if (art === 'gegangen') {
      if (String(d.geraet).startsWith('tafel')) { this.tafelDa = false; this.standErhalten = false; }
    } else if (art === 'fehler') {
      this.fehler = d.fehler;
    }
    this.melde();
  }

  sendeHallo() {
    this.kanal.sende({ typ: 'hallo', name: geraeteName(), version: this.k.version, uhr: this.abgleich.sync.uhr });
  }

  nutz(n, von) {
    if (this.abgleich.behandle(n, von)) { this.melde(); return; }
    switch (n.typ) {
      case 'ansicht': if (von === 'tafel' && this.beiAnsicht) this.beiAnsicht(n); break;   // nur von der Tafel
      case 'notiz': if (this.beiNotiz) this.beiNotiz(n); break;
      default: break;
    }
  }

  get verbunden() { return this.status === 'bereit' && this.tafelDa; }

  // MARK: Senden

  sendeBefehl(name, extra = {}) { return this.kanal && this.kanal.sende({ typ: 'befehl', name, ...extra }); }
  sendeLaser(x, y) { return this.kanal && this.kanal.sende({ typ: 'laser', x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }); }
  sendeLaserAus() { return this.kanal && this.kanal.sende({ typ: 'laser', aus: true }); }
  sendeNotiz(seite, text) { return this.kanal && this.kanal.sende({ typ: 'notiz', seite, text }); }

  /// Foto (Bytes eines JPEG) in Teilen senden
  sendeFoto(bytes, breite, hoehe, mime = 'image/jpeg') {
    if (!this.kanal) return 0;
    const id = 'f' + Date.now().toString(36) + (this.fotoNr++);
    const teile = teileVon(bytes, id, breite, hoehe, mime);
    for (const t of teile) this.kanal.sende(t);
    return teile.length;
  }

  /// Freigabe der Tafel für das angemeldete Konto (Handy mit Passkey-Anmeldung)
  freigabe() { return freigeben(this.server, this.raum); }

  trenne() {
    vergissSitzung();
    if (this.abgleich) this.abgleich.beenden();
    const kanal = this.kanal;
    this.abgleich = null;
    this.kanal = null;
    if (kanal) kanal.schliesse('getrennt');
    this.status = 'ende';
    this.fehler = null;
    this.schluessel = null;
    this.melde();
  }
}
