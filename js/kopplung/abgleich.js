// abgleich.js – verbindet den Abgleich (sync.js) mit der App: eigene Operationen senden, fremde ausführen,
// Momentaufnahme beim Verbinden, Bilddaten mitschicken, Striche live (Pakete alle 40 ms) senden und zeigen.
// Gilt für beide Rollen; die Tafel beantwortet `hallo` mit `stand`, das Handy übernimmt `stand`.
//   const a = new Abgleich(k, kanal, rolle);   a.behandle(nutz, von) → true, wenn die Nachricht hier erledigt wurde
//   a.sendeStand(an)    Momentaufnahme an ein Gerät (Tafel)       a.beenden()   Hörer lösen
import { Sync, bildKennungenVon } from './sync.js';
import { fuehreFernAus, zustand } from '../zustand.js';
import { alsDatei, ausDatei } from '../modell/format.js';
import { datenFuer, uebernimm } from '../speicher/bilder.js';
import { zeichneStrich } from '../ansicht/zeichner-basis.js';
import { werkzeug } from '../werkzeuge/register.js';

const PAKET_MS = 40;             // Striche live in Paketen (30 … 50 ms)
const VORSCHAU_LEBEN_MS = 8000;  // eine Vorschau ohne neue Punkte verschwindet von selbst
const OPS_JE_NACHRICHT = 100;
const LIVE_WERKZEUGE = ['stift', 'marker'];

const runde = (v) => Math.round(v * 100) / 100;

export class Abgleich {
  constructor(k, kanal, rolle) {
    this.k = k;
    this.kanal = kanal;
    this.rolle = rolle;
    this.bilderBekannt = new Set();       // Kennungen, die dieses Gegenüber schon hat
    this.vorschau = new Map();            // Strich-Kennung → { seite, stil, punkte, druck, t }
    this.entfernt = [];
    this.sync = new Sync({
      geraet: kanal.geraet || rolle,
      wende: (op) => fuehreFernAus(op),
      sende: (n) => this.sendeOps(n),
    });
    this.beiStand = null;                 // Rückruf, sobald eine Momentaufnahme übernommen und angewendet ist
    this.beiVorschau = null;              // Rückruf bei neuen Vorschaupunkten (Messungen)
    this.vorschauZaehler = 0;

    // eigene Änderungen senden
    this.entfernt.push(k.an('operation', ({ op, quelle }) => {
      if (quelle === 'fern' || !this.aktiv) return;
      this.sync.lokal(op);
    }));
    // Tafel: wird das ganze Dokument ersetzt (Laden, Neu), beginnt der Abgleich von vorn mit einer neuen Momentaufnahme
    if (rolle === 'tafel') {
      this.entfernt.push(k.an('dokument', () => {
        if (!this.aktiv) return;
        this.sync.versionen.clear();
        this.sync.protokoll = [];
        this.sendeStand();
      }));
    }
    // Zeichnung fremder Striche in der aktiven Ebene
    this.zeichnerFn = (ctx, u) => this.zeichneVorschau(ctx, u);
    k.zeichner.aktivOben.push(this.zeichnerFn);
    this.aufraeumer = setInterval(() => this.raeumeAuf(), 2000);
    this.baueLiveSender();
    this.aktiv = true;
  }

  setzeGeraet(geraet) { this.sync.setzeGeraet(geraet); }

  beenden() {
    this.aktiv = false;
    for (const f of this.entfernt) f();
    this.entfernt = [];
    clearInterval(this.aufraeumer);
    const i = this.k.zeichner.aktivOben.indexOf(this.zeichnerFn);
    if (i >= 0) this.k.zeichner.aktivOben.splice(i, 1);
    if (this.abbauLive) this.abbauLive();
    this.vorschau.clear();
    this.k.plane('aktiv');
  }

  // MARK: Operationen

  sendeOps(nachricht, an) {
    const kennungen = new Set();
    for (const e of nachricht.ops) for (const q of bildKennungenVon(e.op)) kennungen.add(q);
    const bilder = {};
    for (const q of kennungen) {
      if (this.bilderBekannt.has(q)) continue;
      const d = datenFuer(q);
      if (d) { bilder[q] = d; this.bilderBekannt.add(q); }
    }
    const n = Object.keys(bilder).length ? { ...nachricht, bilder } : nachricht;
    this.kanal.sende(n, an);
  }

  async empfangeOps(n) {
    if (n.bilder) {
      for (const q of Object.keys(n.bilder)) this.bilderBekannt.add(q);
      await uebernimm(n.bilder);
    }
    this.sync.empfange(n);
  }

  // MARK: Momentaufnahme

  /// Tafel: ganze Tafel an ein Gerät
  sendeStand(an) {
    const dok = JSON.parse(alsDatei(zustand.dok));
    const bilder = dok.bilder || undefined;
    delete dok.bilder;
    if (bilder) for (const q of Object.keys(bilder)) this.bilderBekannt.add(q);
    this.kanal.sende({
      typ: 'stand', dok, seite: zustand.seitenIndex, uhr: this.sync.uhr,
      versionen: this.sync.versionenAlsObjekt(), ...(bilder ? { bilder } : {}),
    }, an);
  }

  /// Handy: Momentaufnahme der Tafel übernehmen; eigene unbestätigte Änderungen kommen danach wieder darauf
  async uebernimmStand(n) {
    const dok = ausDatei(n.dok);
    const bilder = { ...(n.bilder || {}), ...(dok.bilder || {}) };
    delete dok.bilder;
    if (Object.keys(bilder).length) {
      for (const q of Object.keys(bilder)) this.bilderBekannt.add(q);
      await uebernimm(bilder);
    }
    const fehlt = this.sync.uebernimmStand(n.versionen || {}, n.uhr);
    this.k.setzeDokument(dok, null);       // ohne Tafel-Kennung: nichts davon wird auf dem Handy gespeichert
    this.k.geheZuSeite(n.seite);
    this.vorschau.clear();
    if (fehlt.length) {
      this.sync.wiederhole(fehlt);
      for (let i = 0; i < fehlt.length; i += OPS_JE_NACHRICHT) {
        this.sendeOps({ typ: 'ops', ops: fehlt.slice(i, i + OPS_JE_NACHRICHT), uhr: this.sync.uhr });
      }
    }
    if (this.beiStand) this.beiStand();
  }

  // MARK: Nachrichten

  behandle(n, von) {
    switch (n.typ) {
      case 'ops': this.empfangeOps(n).catch((e) => console.error(e)); return true;
      case 'strich': this.nimmStrich(n); return true;
      case 'stand':
        // nur die Tafel darf den Stand vorgeben (nie ein anderes Handy)
        if (this.rolle === 'handy' && von === 'tafel') this.uebernimmStand(n).catch((e) => console.error(e));
        return this.rolle === 'handy';
      default: return false;
    }
  }

  // MARK: Striche live

  nimmStrich(n) {
    let v = this.vorschau.get(n.id);
    if (n.abbruch || n.fertig) {
      // die fertige Operation ist vor `fertig` angekommen; Vorschau weg
      if (v) this.vorschau.delete(n.id);
      this.k.plane('aktiv');
      return;
    }
    if (!v) {
      v = { seite: n.seite, stil: n.stil || { farbe: 'tinte', staerke: 0.7, art: 'voll' }, punkte: [], druck: [], marker: !!(n.stil && n.stil.marker), t: 0 };
      this.vorschau.set(n.id, v);
    }
    for (let i = 0; i + 2 < n.punkte.length; i += 3) {
      v.punkte.push(n.punkte[i], n.punkte[i + 1]);
      v.druck.push(n.punkte[i + 2]);
    }
    v.t = Date.now();
    this.vorschauZaehler++;
    if (this.beiVorschau) this.beiVorschau(n, v);
    this.k.plane('aktiv');
  }

  zeichneVorschau(ctx, u) {
    if (!this.vorschau.size) return;
    const aktuell = this.k.seite().id;
    for (const v of this.vorschau.values()) {
      if (v.seite !== aktuell || v.punkte.length < 2) continue;
      u.inWelt(ctx);
      const mitDruck = v.druck.some((d) => d !== 0.5);
      zeichneStrich(ctx, { punkte: v.punkte, druck: mitDruck ? v.druck : null, stil: v.stil, marker: v.marker }, u);
    }
  }

  raeumeAuf() {
    const jetzt = Date.now();
    let weg = false;
    for (const [id, v] of this.vorschau) if (jetzt - v.t > VORSCHAU_LEBEN_MS) { this.vorschau.delete(id); weg = true; }
    if (weg) this.k.plane('aktiv');
  }

  /// eigene Striche beim Zeichnen mit Stift oder Marker in Paketen senden (Pointer-Ereignisse mithören)
  baueLiveSender() {
    const k = this.k;
    const el = k.flaeche;
    let z = null;            // { id, stil, seite, puffer, timer, zeigerId, erster }
    let finger = 0;
    const welt = (e) => {
      const r = el.getBoundingClientRect();
      const [x, y] = k.kamera.zuWelt(e.clientX - r.left, e.clientY - r.top);
      return [runde(x), runde(y), e.pointerType === 'pen' && e.pressure > 0 ? runde(e.pressure) : 0.5];
    };
    const leere = (fertig, abbruch) => {
      if (!z) return;
      clearTimeout(z.timer);
      z.timer = 0;
      if (z.puffer.length || fertig || abbruch || z.erster) {
        const n = { typ: 'strich', id: z.id, seite: z.seite, punkte: z.puffer, ...(z.erster ? { stil: z.stil } : {}) };
        if (fertig) n.fertig = true;
        if (abbruch) n.abbruch = true;
        this.kanal.sende(n);
        z.puffer = [];
        z.erster = false;
      }
    };
    const runter = (e) => {
      if (!this.aktiv || !this.kanal.bereit) return;
      finger++;
      if (finger > 1 && z) { leere(false, true); z = null; return; }
      if (finger > 1 || e.button > 0 || !e.isPrimary) return;
      if (!LIVE_WERKZEUGE.includes(zustand.werkzeug)) return;
      if (k.einstellungen.nurStift && e.pointerType === 'touch') return;
      // an der Kante eines Instruments entsteht eine Strecke, kein Freihandstrich
      if (k.kante) { const w0 = welt(e); if (k.kante({ x: w0[0], y: w0[1], art: e.pointerType === 'touch' ? 'finger' : 'maus' })) return; }
      const def = werkzeug(zustand.werkzeug);
      const st = k.stil(zustand.werkzeug, def.stil);
      z = {
        id: 'l' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36), seite: k.seite().id,
        stil: { farbe: st.farbe, staerke: st.staerke, art: st.art || 'voll', ...(def.marker ? { marker: true } : {}) },
        puffer: [...welt(e)], timer: 0, zeigerId: e.pointerId, erster: true,
      };
      // das erste Paket geht sofort, damit der Strich ohne Verzug beginnt
      leere(false, false);
    };
    const bewegt = (e) => {
      if (!z || e.pointerId !== z.zeigerId) return;
      const liste = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const c of (liste.length ? liste : [e])) z.puffer.push(...welt(c));
      if (!z.timer) z.timer = setTimeout(() => leere(false, false), PAKET_MS);
    };
    const hoch = (e) => {
      finger = Math.max(0, finger - 1);
      if (!z || e.pointerId !== z.zeigerId) return;
      const abbruch = e.type === 'pointercancel';
      if (!abbruch) z.puffer.push(...welt(e));
      const alt = z;
      leere(false, abbruch);
      z = null;
      // die Operation des Werkzeugs ging im selben Zug raus; „fertig“ folgt kurz danach und löscht die Vorschau
      if (!abbruch) setTimeout(() => this.kanal.sende({ typ: 'strich', id: alt.id, seite: alt.seite, punkte: [], fertig: true }), 30);
    };
    el.addEventListener('pointerdown', runter, true);
    el.addEventListener('pointermove', bewegt, true);
    el.addEventListener('pointerup', hoch, true);
    el.addEventListener('pointercancel', hoch, true);
    this.abbauLive = () => {
      el.removeEventListener('pointerdown', runter, true);
      el.removeEventListener('pointermove', bewegt, true);
      el.removeEventListener('pointerup', hoch, true);
      el.removeEventListener('pointercancel', hoch, true);
      if (z) clearTimeout(z.timer);
    };
  }
}
