// nativ.js – Brücke zur Geotafel-App (iPhone, iPad, Mac): gleicht die Tafeln „Meine Tafeln“ zwischen den Geräten ab.
// Aktiv nur, wenn die Seite in der App läuft (window.webkit.messageHandlers.geotafel); im Browser tut dieses Modul nichts.
//
// Wie es arbeitet:
//  - Nach jedem Autospeichern (und alle 10 s sowie beim Verbergen der Seite) vergleicht die Brücke die gespeicherten
//    Tafeln mit dem zuletzt gemeldeten Stand. Jede geänderte Tafel geht als „Hülle“ (JSON: Kopf + Tafel im Format von
//    .geotafel, samt Bildern) an die App: postMessage({ art: 'schreibe', id, stempel, text }).
//  - Die App legt je Tafel und Gerät eine eigene Datei im iCloud-Bereich ab, liest die Dateien der anderen Geräte und
//    ruft window.geotafelNativ.uebernehme(text, datei) auf. Die jüngste Angabe gewinnt (Stempel = jüngste Zeit aus
//    „geändert“ und „gelöscht“, beim Wiederherstellen die Zeit der Wiederherstellung). Gelöschte Tafeln wandern mit
//    ihrem Löschzeitpunkt, endgültig entfernte als Löschmarke („entfernt“).
//  - Die Tafel, die gerade offen ist, wird nie mitten in der Bearbeitung ersetzt: eine neuere Fassung wartet, bis kein
//    Stift aufliegt, alles gesichert ist und 4 s nichts passiert ist – oder bis zum nächsten Seitenwechsel.
//  - Leere, unberührte Tafeln (jedes Gerät legt beim ersten Start eine an) werden nicht abgeglichen.
// Eingebunden in js/app.js: `einrichten(k)` wird nur in der App aufgerufen (Nachrichtenkanal geotafel vorhanden).
// Die Geotafel-App lädt das Modul bei Bedarf auch selbst nach; mehrfaches Einrichten ist harmlos.
// Der Kern (stempelVon, entscheide, erkenneAenderungen, baueHuelle, pruefeHuelle, Abgleich) ist ohne DOM ladbar und
// mit JavaScriptCore getestet (tests/nativ.test.mjs); einrichten() lädt die übrigen Module erst bei Bedarf.

export const ABGLEICH = 1;                         // Fassung der Hülle
export const TAGE30 = 30 * 24 * 60 * 60 * 1000;    // so lange liegt eine gelöschte Tafel im Papierkorb
const SCHLUESSEL = 'geotafel.nativ.bekannt';       // localStorage: zuletzt gemeldeter Stand je Tafel
const RUHE = 4000;                                 // ms ohne Operation, bevor die offene Tafel ersetzt wird

const zahl = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

// MARK: reine Hilfen

/// Stempel einer gespeicherten Tafel: die jüngste Zeit aus „geändert“ und „gelöscht“
export function stempelVon(e) {
  return Math.max(zahl(e && e.geaendert), zahl(e && e.geloescht));
}

/// Unterschrift für die Änderungserkennung (Kopf der Tafel, ohne Inhalt)
export function unterschrift(e) {
  return [zahl(e.geaendert), zahl(e.geloescht), e.titel || '', zahl(e.seitenzahl)].join('|');
}

/// leere, unberührte Tafel: kein Titel, eine Seite ohne Objekte, nichts im Papierkorb
export function istLeereTafel(dok) {
  return !!dok && !dok.titel && Array.isArray(dok.seiten) && dok.seiten.length === 1 &&
    (dok.seiten[0].objekte || []).length === 0 && !(dok.papierkorb && dok.papierkorb.length);
}

/// Was tun mit der Hülle `fern` eines anderen Geräts?
///   lokal: null (Tafel unbekannt) | { stempel, entfernt? } (entfernt = hier endgültig gelöscht)
/// Ergebnis: 'neu' | 'uebernehmen' | 'entfernen' | 'behalten' | 'gleich' | 'ignorieren'
export function entscheide(lokal, fern, jetzt = Date.now()) {
  const s = zahl(fern.stempel);
  if (fern.entfernt) {
    if (!lokal || lokal.entfernt) return 'ignorieren';
    return s > lokal.stempel ? 'entfernen' : 'behalten';
  }
  if (!lokal) {
    return (fern.geloescht && zahl(fern.geloescht) < jetzt - TAGE30) ? 'ignorieren' : 'neu';
  }
  if (lokal.entfernt) return s > lokal.stempel ? 'neu' : 'behalten';
  if (s > lokal.stempel) return 'uebernehmen';
  return s === lokal.stempel ? 'gleich' : 'behalten';
}

/// Welche lokalen Tafeln sind seit dem letzten Melden neu oder geändert, welche endgültig verschwunden?
///   liste: Tafeln ohne Inhalt (db.liste()), bekannt: { id: { sig, stempel, entfernt? } }
/// Ergebnis: { aenderungen: [{ id, stempel, sig }], entfernt: [{ id, stempel }] }
export function erkenneAenderungen(liste, bekannt, jetzt = Date.now()) {
  const aenderungen = [];
  const da = new Set();
  for (const e of liste) {
    da.add(e.id);
    const sig = unterschrift(e);
    const b = bekannt[e.id];
    if (b && !b.entfernt && b.sig === sig) continue;
    let stempel = stempelVon(e);
    // geändert wurde nur der Papierkorb-Zustand (Wiederherstellen) oder die Uhr lief zurück: jetzt zählt die Gegenwart
    if (b && stempel <= zahl(b.stempel)) stempel = Math.max(jetzt, zahl(b.stempel) + 1);
    if (b && b.entfernt) stempel = Math.max(stempel, zahl(b.stempel) + 1);
    aenderungen.push({ id: e.id, stempel, sig });
  }
  const entfernt = [];
  for (const id of Object.keys(bekannt)) {
    const b = bekannt[id];
    if (da.has(id) || b.entfernt) continue;
    entfernt.push({ id, stempel: Math.max(jetzt, zahl(b.stempel) + 1) });
  }
  return { aenderungen, entfernt };
}

/// Hülle als JSON-Text; `tafelText` ist schon JSON (alsDatei) und wird unverändert eingebettet
export function baueHuelle({ id, stempel, titel = '', erstellt = 0, geaendert = 0, geloescht = null, seitenzahl = 1, entfernt = false, von = '' }, tafelText = null) {
  const kopf = JSON.stringify({ abgleich: ABGLEICH, id, stempel, titel, erstellt, geaendert, geloescht, seitenzahl, entfernt: !!entfernt, von });
  return (tafelText && !entfernt) ? kopf.slice(0, -1) + ',"tafel":' + tafelText + '}' : kopf;
}

/// Hülle prüfen; null, wenn sie unbrauchbar ist (kein Objekt, falsche Fassung, ohne Kennung oder Tafel)
export function pruefeHuelle(h) {
  if (!h || typeof h !== 'object' || Array.isArray(h)) return null;
  if (h.abgleich !== ABGLEICH) return null;
  if (typeof h.id !== 'string' || !/^[a-z0-9]{4,40}$/.test(h.id)) return null;
  if (!(zahl(h.stempel) > 0)) return null;
  if (!h.entfernt && (!h.tafel || typeof h.tafel !== 'object' || Array.isArray(h.tafel))) return null;
  return {
    id: h.id, stempel: zahl(h.stempel), titel: typeof h.titel === 'string' ? h.titel : '',
    erstellt: zahl(h.erstellt), geaendert: zahl(h.geaendert), geloescht: h.geloescht == null ? null : zahl(h.geloescht),
    seitenzahl: zahl(h.seitenzahl) || 1, entfernt: !!h.entfernt, von: typeof h.von === 'string' ? h.von : '', tafel: h.tafel || null,
  };
}

// MARK: Abgleich

/// Der Abgleich einer Tafelsammlung. Abhängigkeiten werden übergeben (im Test mit Ersatz, in der App echt):
///   k           Kontext der App (zustand, setzeDokument, geheZuSeite, t)
///   db          js/speicher/indexeddb.js (liste, lade, sichere, loescheEndgueltig)
///   format      js/modell/format.js (alsDatei, ausDatei, bildKennungen)
///   bilder      js/speicher/bilder.js (ladeAlle, uebernimm)
///   senden(obj) Nachricht an die App
///   speicher    { lade() → Objekt, sichere(Objekt) } für den gemeldeten Stand
///   jetzt()     Uhr; hinweis(text) kurze Meldung an den Nutzer
export class Abgleich {
  constructor({ k, db, format, bilder, senden, speicher, jetzt = () => Date.now(), hinweis = () => {}, von = '', aktiv = true }) {
    this.k = k;
    this.db = db;
    this.format = format;
    this.bilder = bilder;
    this.senden = senden;
    this.speicher = speicher;
    this.jetzt = jetzt;
    this.hinweis = hinweis;
    this.von = von;
    this.aktiv = aktiv;         // false, solange die App keinen iCloud-Bereich hat: nichts melden, nichts als „gemeldet“ merken
    this.bekannt = {};
    try { this.bekannt = (speicher && speicher.lade()) || {}; } catch (e) { this.bekannt = {}; }
    this.wartend = {};          // id → { h, datei }: neuere Fassung der gerade offenen Tafel
    this.zeigerUnten = false;
    this.ungesichert = false;
    this.letzteOperation = 0;
    this.seitenwechsel = false;
    this._kette = Promise.resolve();
  }

  /// führt fn nach allen bisherigen Aufträgen aus (nie zwei Abgleichschritte gleichzeitig)
  _seriell(fn) {
    const lauf = this._kette.then(fn, fn);
    this._kette = lauf.then(() => {}, () => {});
    return lauf;
  }

  _merke() {
    try { if (this.speicher) this.speicher.sichere(this.bekannt); } catch (e) { /* voll: beim nächsten Mal neu */ }
  }

  _stempel(e) {
    const b = this.bekannt[e.id];
    return (b && !b.entfernt && b.sig === unterschrift(e)) ? b.stempel : stempelVon(e);
  }

  /// lokale Änderungen an die App melden
  pruefeLokal() { return this._seriell(() => this._pruefeLokal()); }

  async _pruefeLokal() {
    if (!this.aktiv) return 0;
    const liste = await this.db.liste();
    const jetzt = this.jetzt();
    const r = erkenneAenderungen(liste, this.bekannt, jetzt);
    let gemeldet = 0;
    for (const a of r.aenderungen) {
      const e = await this.db.lade(a.id);
      if (!e) continue;
      const sig = unterschrift(e);
      if (sig !== a.sig) continue;                       // inzwischen wieder geändert: nächste Runde
      const erstmals = !this.bekannt[a.id];
      if (erstmals && !e.geloescht && istLeereTafel(e.dok)) {
        this.bekannt[a.id] = { sig, stempel: a.stempel, leer: true };
        continue;
      }
      let tafelText;
      try {
        await this.bilder.ladeAlle(this.format.bildKennungen(e.dok));
        tafelText = this.format.alsDatei(e.dok);
      } catch (x) {
        if (typeof console !== 'undefined') console.warn(x);
        continue;
      }
      const text = baueHuelle({
        id: a.id, stempel: a.stempel, titel: e.titel || '', erstellt: e.erstellt, geaendert: e.geaendert,
        geloescht: e.geloescht == null ? null : e.geloescht, seitenzahl: e.seitenzahl, von: this.von,
      }, tafelText);
      this.senden({ art: 'schreibe', id: a.id, stempel: a.stempel, text });
      this.bekannt[a.id] = { sig, stempel: a.stempel };
      gemeldet++;
    }
    for (const x of r.entfernt) {
      this.senden({ art: 'schreibe', id: x.id, stempel: x.stempel, text: baueHuelle({ id: x.id, stempel: x.stempel, entfernt: true, von: this.von }) });
      this.bekannt[x.id] = { entfernt: true, stempel: x.stempel };
      gemeldet++;
    }
    if (r.aenderungen.length || r.entfernt.length) this._merke();
    return gemeldet;
  }

  /// Hülle eines anderen Geräts verarbeiten; liefert das Ergebnis (steht auch in der Quittung an die App)
  uebernehme(text, datei = '') {
    return this._seriell(() => this._uebernehme(text, datei));
  }

  _quittung(datei, ergebnis, id = '') {
    this.senden({ art: 'quittung', datei, ergebnis, id });
    return ergebnis;
  }

  async _uebernehme(text, datei) {
    let h = null;
    try { h = pruefeHuelle(JSON.parse(text)); } catch (e) { h = null; }
    if (!h) return this._quittung(datei, 'fehler');
    try {
      await this._pruefeLokal();                         // eigener Stand zuerst auf dem neuesten Stand
      return await this._bearbeite(h, datei, false);
    } catch (e) {
      if (typeof console !== 'undefined') console.warn(e);
      return this._quittung(datei, 'fehler', h.id);
    }
  }

  _offen(id) { return this.k.zustand.tafelId === id; }

  _sicher() {
    if (this.zeigerUnten || this.ungesichert) return false;
    return this.seitenwechsel || this.jetzt() - this.letzteOperation >= RUHE;
  }

  async _lokalVon(id) {
    const e = await this.db.lade(id);
    if (e) return { stempel: this._stempel(e) };
    const b = this.bekannt[id];
    return b && b.entfernt ? { entfernt: true, stempel: b.stempel } : null;
  }

  async _bearbeite(h, datei, ausWarteschlange) {
    const lokal = await this._lokalVon(h.id);
    const was = entscheide(lokal, h, this.jetzt());
    if (was === 'ignorieren' || was === 'behalten' || was === 'gleich') {
      delete this.wartend[h.id];
      return this._quittung(datei, was === 'gleich' ? 'gleich' : 'behalten', h.id);
    }
    const offen = this._offen(h.id);
    if (offen && was === 'entfernen') {                  // die gerade benutzte Tafel nie unter den Händen löschen
      delete this.wartend[h.id];
      return this._quittung(datei, 'behalten', h.id);
    }
    if (offen && !this._sicher()) {
      const alt = this.wartend[h.id];
      if (!alt || alt.h.stempel < h.stempel) this.wartend[h.id] = { h, datei };
      else if (!ausWarteschlange) this._quittung(datei, 'wartend', h.id);
      return 'wartend';
    }
    delete this.wartend[h.id];
    await this._wende(h, was);
    if (offen && was !== 'entfernen') await this._zeigeNeu(h.id);
    return this._quittung(datei, 'uebernommen', h.id);
  }

  /// schreibt die Fassung des anderen Geräts in den Speicher (ohne die Anzeige anzufassen)
  async _wende(h, was) {
    if (was === 'entfernen') {
      await this.db.loescheEndgueltig(h.id);
      this.bekannt[h.id] = { entfernt: true, stempel: h.stempel };
      this._merke();
      return;
    }
    const dok = this.format.ausDatei(h.tafel);
    if (dok.bilder) {
      try { await this.bilder.uebernimm(dok.bilder); } catch (x) { if (typeof console !== 'undefined') console.warn(x); }
      delete dok.bilder;
    }
    await this.db.sichere({
      id: h.id, titel: h.titel || dok.titel || '', erstellt: h.erstellt || h.geaendert || h.stempel,
      geaendert: h.geaendert || h.stempel, geloescht: h.geloescht == null ? null : h.geloescht,
      seitenzahl: dok.seiten.length, dok,
    });
    const e = await this.db.lade(h.id);
    this.bekannt[h.id] = { sig: unterschrift(e), stempel: h.stempel };
    this._merke();
  }

  /// die offene Tafel durch die soeben gespeicherte Fassung ersetzen: gleiche Seite, gleicher Ausschnitt
  async _zeigeNeu(id) {
    const e = await this.db.lade(id);
    if (!e) return;
    const alt = this.k.zustand.dok;
    const seitenId = this.k.zustand.seitenId;
    const neu = this.format.ausDatei(e.dok);
    for (const s of neu.seiten) {
      const a = alt.seiten.find((x) => x.id === s.id);
      if (a && a.ansicht) s.ansicht = a.ansicht;
    }
    this.k.setzeDokument(neu, id);
    const i = neu.seiten.findIndex((s) => s.id === seitenId);
    if (i > 0) this.k.geheZuSeite(i);
    this.hinweis('aktualisiert');
  }

  /// wartende Fassungen der offenen Tafel anwenden, sobald es ungefährlich ist
  versucheWartende() {
    if (!Object.keys(this.wartend).length) return Promise.resolve(0);
    return this._seriell(async () => {
      let n = 0;
      for (const id of Object.keys(this.wartend)) {
        const w = this.wartend[id];
        if (!w) continue;
        if (this._offen(id) && !this._sicher()) continue;
        delete this.wartend[id];
        try { await this._bearbeite(w.h, w.datei, true); } catch (e) { this._quittung(w.datei, 'fehler', id); }
        n++;
      }
      return n;
    });
  }

  /// die App meldet, ob der iCloud-Bereich zur Verfügung steht; ab jetzt wird gemeldet
  setzeBereich(an) {
    this.aktiv = !!an;
    return this.aktiv ? this.pruefeLokal() : Promise.resolve(0);
  }

  /// das Schreiben einer Tafel ist in der App gescheitert: beim nächsten Lauf noch einmal melden
  vergiss(id) {
    delete this.bekannt[id];
    this._merke();
  }

  /// Tafeln dieses Geräts in Kurzform (für die App und zur Kontrolle)
  async liste() {
    const alle = await this.db.liste();
    return alle.map((e) => ({ id: e.id, titel: e.titel || '', stempel: this._stempel(e), geloescht: e.geloescht || null, seitenzahl: e.seitenzahl || 1 }));
  }

  // Meldungen des Zustands (von einrichten() angeschlossen)
  beiOperation() { this.ungesichert = true; this.letzteOperation = this.jetzt(); }
  beiGespeichert() { this.ungesichert = false; }
}

// MARK: Anschluss an die Seite

const TEXTE = {
  de: 'Tafel von einem anderen Gerät aktualisiert.',
  fr: 'Tableau mis à jour depuis un autre appareil.',
  en: 'Board updated from another device.',
};

let laeuft = null;

/// verbindet die Seite mit der App; ohne App (Browser, Stick) passiert nichts und es wird null geliefert
export function einrichten(k, ersatz = null) {
  if (laeuft) return laeuft;
  const bruecke = typeof window !== 'undefined' && window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.geotafel;
  if (!bruecke && !ersatz) return null;
  laeuft = anschliessen(k, ersatz).catch((e) => { laeuft = null; if (typeof console !== 'undefined') console.error(e); return null; });
  return laeuft;
}

async function anschliessen(k, ersatz) {
  const abh = ersatz || {};
  const [db, format, bilder, auto, reg, i18n, meld] = await Promise.all([
    abh.db || import('./indexeddb.js'),
    abh.format || import('../modell/format.js'),
    abh.bilder || import('./bilder.js'),
    abh.auto || import('./autospeichern.js'),
    abh.reg || import('../werkzeuge/register.js'),
    abh.i18n || import('../i18n.js'),
    abh.meldung || import('../oberflaeche/meldung.js'),
  ]);
  const konfig = (typeof window !== 'undefined' && window.geotafelNativKonfig) || {};
  const senden = abh.senden || ((o) => window.webkit.messageHandlers.geotafel.postMessage(o));
  const speicher = abh.speicher || {
    lade() { try { return JSON.parse(localStorage.getItem(SCHLUESSEL) || '{}'); } catch (e) { return {}; } },
    sichere(o) { try { localStorage.setItem(SCHLUESSEL, JSON.stringify(o)); } catch (e) { /* voll */ } },
  };
  const hinweis = () => {
    try {
      const s = i18n.sprache ? i18n.sprache() : 'de';
      meld.meldung(TEXTE[s] || TEXTE.de, { dauer: 4000 });
    } catch (e) { /* ohne Anzeige */ }
  };
  const a = new Abgleich({ k, db, format, bilder, senden, speicher, hinweis, von: konfig.name || '', aktiv: konfig.bereich !== false });

  k.an('operation', () => a.beiOperation());
  k.an('gespeichert', () => { a.beiGespeichert(); planeMelden(); });
  k.an('seite', () => {
    a.seitenwechsel = true;
    a.versucheWartende().finally(() => { a.seitenwechsel = false; });
  });
  let t = 0;
  // Im Hintergrund bremst der Browser Zeitgeber beliebig lange (auf dem iPhone ruht die Seite kurz danach ganz):
  // dort ohne Zeitgeber sofort melden, sonst kämen die letzten Striche erst beim nächsten Öffnen in den Bereich.
  const versteckt = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
  const planeMelden = () => {
    clearTimeout(t);
    if (versteckt()) { a.pruefeLokal().catch(() => {}); return; }
    t = setTimeout(() => { a.pruefeLokal().catch(() => {}); }, 1500);
  };
  if (typeof document !== 'undefined') {
    const unten = (v) => () => { a.zeigerUnten = v; };
    document.addEventListener('pointerdown', unten(true), true);
    document.addEventListener('pointerup', unten(false), true);
    document.addEventListener('pointercancel', unten(false), true);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'hidden') return;
      clearTimeout(t);
      // erst sichern, dann melden: sonst sähe die Meldung noch den alten Stand
      Promise.resolve(auto.sofort ? auto.sofort() : null).catch(() => {}).then(() => a.pruefeLokal()).catch(() => {});
    });
    window.addEventListener('pagehide', () => { clearTimeout(t); a.pruefeLokal().catch(() => {}); });
    setInterval(() => { if (document.visibilityState === 'visible') a.pruefeLokal().catch(() => {}); }, 10000);
    setInterval(() => { a.versucheWartende().catch(() => {}); }, 3000);
  }

  const befehle = {
    neu: () => auto.neueTafel(k),
    oeffnen: () => { const x = reg.aktion('dateiOeffnen'); if (x) x.ausfuehren(k); },
    sichern: () => { const x = reg.aktion('dateiSichern'); if (x) x.ausfuehren(k); },
    tafeln: () => k.melde('tafeln-oeffnen'),
  };
  const api = {
    version: ABGLEICH,
    uebernehme: (text, datei) => a.uebernehme(text, datei),
    liste: () => a.liste(),
    setzeBereich: (an) => a.setzeBereich(an),
    vergiss: (id) => a.vergiss(id),
    befehl: (name) => { const f = befehle[name]; if (!f) return false; f(); return true; },
    abgleich: a,
  };
  if (typeof window !== 'undefined') window.geotafelNativ = api;
  await a.pruefeLokal();
  senden({ art: 'bereit', version: ABGLEICH, tafeln: (await a.liste()).length });
  return api;
}
