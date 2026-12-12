// kanal.js – verschlüsselter Kanal zu einem Raum: baut auf der Verbindung (transport.js) auf, verschlüsselt jede
// Nutzdaten-Nachricht (krypto.js), zerlegt große Nachrichten in Stücke, hält das Tempo unter dem Limit des Servers
// (60 Nachrichten/s je Gerät) und liefert eingehende Nachrichten geprüft und in Reihenfolge ab.
//   const kanal = new Kanal({ raum, schluessel (CryptoKey), url, hallo, beiNutz(n, von), beiEreignis(art, daten), beiStatus })
//   kanal.start(); kanal.sende(nutz, an?)      kanal.geraet = eigene Kennung (nach `willkommen`)
// Ereignisse: 'willkommen' { geraet, geraeteSchluessel?, geraete }, 'beigetreten' { geraet }, 'gegangen' { geraet },
//   'freigabe' { token, konto, bis }, 'fehler' { fehler }
import { Verbindung } from './transport.js';
import { verschluessele, entschluessele } from './krypto.js';
import { pruefeNutz, zerlege, Sammler, Folge } from './protokoll.js';

const ABSTAND_MS = 20;       // mindestens so viel Zeit zwischen zwei Nachrichten (≤ 50/s)

let zaehler = 0;

export class Kanal {
  constructor(opt) {
    this.raum = opt.raum;
    this.schluessel = opt.schluessel;
    this.beiNutz = opt.beiNutz || (() => {});
    this.beiEreignis = opt.beiEreignis || (() => {});
    this.beiStatus = opt.beiStatus || (() => {});
    this.geraet = null;
    this.schlange = [];
    this.letzter = 0;
    this.sendeTimer = 0;
    this.verschl = Promise.resolve();      // hält die Reihenfolge beim (asynchronen) Verschlüsseln
    this.entschl = Promise.resolve();      // … und beim Entschlüsseln
    this.sammler = new Sammler();
    this.folge = new Folge();                // Schutz gegen erneut eingespielte Nachrichten
    this.sitzung = Math.random().toString(36).slice(2) + Date.now().toString(36);
    this.nr = 0;
    this.gesendet = 0;                      // Zahl der gesendeten Nachrichten (Tests)
    this.verworfen = 0;                     // Zahl nicht entschlüsselbarer oder ungültiger Nachrichten
    this.empfangen = 0;                     // Zahl der eingegangenen Nachrichten mit Nutzdaten (Tests)
    this.verb = new Verbindung({
      url: opt.url,
      hallo: opt.hallo,
      beiNachricht: (n) => this.eingang(n),
      beiStatus: (s, info) => {
        if (s !== 'bereit') this.schlange.length = 0;
        this.beiStatus(s, info);
      },
      WebSocketKlasse: opt.WebSocketKlasse,
      pause: opt.pause,
    });
  }

  start() { this.verb.start(); }
  get bereit() { return this.verb.status === 'bereit'; }
  get status() { return this.verb.status; }

  /// verschlüsselt und sendet eine Nutzdaten-Nachricht; an = Gerätekennung oder keine (alle anderen)
  sende(nutz, an) {
    if (!this.geraet) return false;
    const von = this.geraet;
    const text = JSON.stringify(nutz);
    const stuecke = zerlege(text, 'm' + Date.now().toString(36) + (zaehler++));
    const liste = stuecke || [nutz];
    for (const n of liste) {
      this.verschl = this.verschl.then(async () => {
        const e = await verschluessele(this.schluessel, this.raum, von, { ...n, zaehler: [this.sitzung, ++this.nr] });
        this.einreihen(an ? { art: 'daten', an, iv: e.iv, nutz: e.nutz } : { art: 'daten', iv: e.iv, nutz: e.nutz });
      }).catch(() => { /* Verschlüsselung gescheitert: Nachricht fällt weg */ });
    }
    return true;
  }

  einreihen(n) {
    this.schlange.push(n);
    this.leere();
  }

  leere() {
    if (this.sendeTimer || !this.schlange.length) return;
    const warte = ABSTAND_MS - (Date.now() - this.letzter);
    const los = () => {
      this.sendeTimer = 0;
      const n = this.schlange.shift();
      if (n && this.verb.sende(n)) { this.gesendet++; this.letzter = Date.now(); }
      if (this.schlange.length) this.sendeTimer = setTimeout(los, ABSTAND_MS);
    };
    if (warte <= 0) los();
    else this.sendeTimer = setTimeout(los, warte);
  }

  /// Steuernachricht des Servers (nicht verschlüsselt): trennen, Ping
  steuere(n) { return this.verb.sende(n); }

  eingang(n) {
    switch (n.art) {
      case 'willkommen':
        this.geraet = typeof n.geraet === 'string' ? n.geraet : this.geraet;
        this.beiEreignis('willkommen', n);
        break;
      case 'beigetreten': case 'gegangen':
        this.beiEreignis(n.art, n);
        break;
      case 'freigabe':
        this.beiEreignis('freigabe', n);
        break;
      case 'fehler':
        this.beiEreignis('fehler', n);
        break;
      case 'daten':
        if (typeof n.von !== 'string' || typeof n.iv !== 'string' || typeof n.nutz !== 'string') break;
        this.empfangen++;
        this.entschl = this.entschl.then(() => this.auspacken(n)).catch(() => {});
        break;
      default: break;
    }
  }

  async auspacken(n) {
    const klar = await entschluessele(this.schluessel, this.raum, n.von, n.iv, n.nutz);
    if (klar === null) { this.verworfen++; return; }
    // Wiederholung (gleiche oder ältere Nummer, abgelöste Sitzung) verwerfen; das Feld gehört nicht zu den Nutzdaten
    if (!klar || !this.folge.nimm(n.von, klar.zaehler)) { this.verworfen++; return; }
    delete klar.zaehler;
    if (klar && klar.typ === 'stueck') {
      const p = pruefeNutz(klar);
      if (!p) { this.verworfen++; return; }
      const text = this.sammler.nimm(n.von, p);
      if (text === null) return;
      let ganz;
      try { ganz = JSON.parse(text); } catch (e) { this.verworfen++; return; }
      this.abliefern(ganz, n.von);
      return;
    }
    this.abliefern(klar, n.von);
  }

  abliefern(klar, von) {
    const p = pruefeNutz(klar);
    if (!p || p.typ === 'stueck') { this.verworfen++; return; }
    try { this.beiNutz(p, von); } catch (e) { if (typeof console !== 'undefined') console.error(e); }
  }

  schliesse(grund) {
    clearTimeout(this.sendeTimer);
    this.sendeTimer = 0;
    this.schlange.length = 0;
    this.verb.schliesse(grund);
  }
}
