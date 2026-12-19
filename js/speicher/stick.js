// stick.js – „Meine Tafeln“ auf dem verschlüsselten Schulstick. Dort liefert das Startprogramm des Sticks die
// Stick-Fassung (Geotafel.html) über http://localhost:<Port>/ in einem privaten Fenster aus: Der Browser vergisst beim
// Schließen alles, und der Port wechselt bei jedem Start. Ohne dieses Modul wären die Tafeln danach weg.
//
// Das Startprogramm bietet jeder App unter /_stick/ eine kleine Ablage (verschlüsselt):
//   GET    _stick/info                → { app, offen, ablage?, … }
//   GET    _stick/liste?pfad=<Ordner> → [[Pfad, Größe, Zeit], …]
//   GET    _stick/datei?pfad=<Pfad>   → Inhalt
//   POST   _stick/datei?pfad=<Pfad>   → ablegen   (Kopfzeile X-Schulstick: 1)
//   DELETE _stick/datei?pfad=<Pfad>   → entfernen (Kopfzeile X-Schulstick: 1)
// `ablage` ist der sichtbare Ordner der App in der Dateiansicht des Sticks (z. B. „Ablage/Geotafel“). Dort liegt jede
// Tafel als Datei „<Titel> (<Kennung>).geotafel“, Tafeln im Papierkorb im Unterordner „Papierkorb“. Ein Klick auf die
// Datei in der Dateiansicht öffnet sie in der Geotafel (?oeffne=<Kennung> bzw. Nachricht des Startfensters).
// Ohne `ablage` (älteres Startprogramm) liegen die Tafeln unsichtbar im Ordner der App als tafeln/<Kennung>.json;
// solche Dateien ziehen beim ersten Start mit sichtbarem Ordner dorthin um.
//
// Wie es arbeitet: Beim Start werden alle Tafeln des Sticks gelesen und in „Meine Tafeln“ übernommen. Danach geht
// jede geänderte Tafel von selbst auf den Stick – gleiche „Hülle“ und gleiche Regeln (jüngste Fassung gewinnt,
// Papierkorb, endgültig Gelöschtes) wie beim Abgleich der App, siehe nativ.js. Wird eine Tafel umbenannt, bekommt die
// Datei den neuen Namen. Wer eine Datei in der Dateiansicht löscht, entfernt die Tafel vom Stick.
// Geschrieben wird je Tafel, sobald RUHE ms nichts Neues kam, spätestens TAKT ms nach der ersten ungeschriebenen
// Änderung (jedes Schreiben verlängert das Verzeichnis des Sticks). Ist die Seite verborgen oder wird sie verlassen,
// geht alles sofort und nebeneinander hinaus. Scheitert ein Schreiben (Stick gesperrt oder abgezogen), behält die
// Ablage die Fassung und versucht es alle WIEDER ms noch einmal. Die Anzeige in der Ecke nennt die Uhrzeit der letzten
// Sicherung; solange etwas offen ist, steht dort „sichert …“ und der Browser fragt vor dem Schließen nach.
// Der Kern (Ablage) ist ohne DOM ladbar und mit JavaScriptCore getestet (tests/stick-ablage.test.mjs).
import { istSchulstick } from '../kern/umgebung.js';

export const ORDNER = 'tafeln';
export const RUHE = 3000;
export const TAKT = 20000;
export const WIEDER = 10000;
const ORTE = 'geotafel.stick.orte';   // localStorage: bestätigte Orte der Tafeln auf dem Stick
const KEEPALIVE = 60000;      // Bytes: größere Anfragen nimmt der Browser beim Verlassen nicht mehr an

export const ENDUNG = '.geotafel';
export const KORB = 'Papierkorb';

/// Pfad einer Tafel im unsichtbaren Ordner der App (älteres Startprogramm)
export const dateiPfad = (id) => `${ORDNER}/${id}.json`;

/// Kennung aus dem Namen einer Tafel-Datei („… (<Kennung>).geotafel“), sonst null
export function kennungAus(pfad) {
  const m = / \(([a-z0-9]{4,40})\)\.geotafel$/.exec(String(pfad || ''));
  return m ? m[1] : null;
}

/// Name für die Dateiansicht: ohne Zeichen, die Windows oder macOS nicht erlauben
export function tafelName(titel, erstellt = 0) {
  // Punktfolgen lehnt der Stick ab („..“ gilt dort als Pfadtrick); gekürzt wird nach Zeichen, nicht mitten in einem Emoji
  let s = String(titel || '').replace(/[\\/:*?"<>|()\u0000-\u001f]+/g, '-').replace(/\.{2,}/g, '…').replace(/\s+/g, ' ').trim()
    .replace(/^[.…\s-]+/, '');
  s = Array.from(s).slice(0, 80).join('').replace(/[.\s]+$/, '').trim();
  if (!s) {
    const d = new Date(erstellt || 0);
    const zz = (n) => String(n).padStart(2, '0');
    s = erstellt ? `Tafel ${d.getFullYear()}-${zz(d.getMonth() + 1)}-${zz(d.getDate())}` : 'Tafel';
  }
  return s;
}

/// Pfad einer Tafel im sichtbaren Ordner, aus dem Kopf ihrer Hülle
export function sichtbarerPfad(ordner, id, text) {
  let h = {};
  try { h = JSON.parse(text) || {}; } catch (e) { h = {}; }
  return `${ordner}/${h.geloescht ? KORB + '/' : ''}${tafelName(h.titel, h.erstellt)} (${id})${ENDUNG}`;
}

/// true, wenn die Hülle nur noch die Marke „endgültig entfernt“ trägt
export function istEntfernt(text) {
  if (typeof text !== 'string' || text.length > 4000) return false;
  try { return JSON.parse(text).entfernt === true; } catch (e) { return false; }
}

/// true für eine Hülle des Abgleichs (Kopf mit Fassung, Kennung und Stempel) – wie pruefeHuelle in nativ.js
export function istHuelle(h) {
  return !!h && typeof h === 'object' && !Array.isArray(h) && h.abgleich === 1 && typeof h.id === 'string' &&
    /^[a-z0-9]{4,40}$/.test(h.id) && typeof h.stempel === 'number' && h.stempel > 0 &&
    (h.entfernt === true || (!!h.tafel && typeof h.tafel === 'object' && !Array.isArray(h.tafel)));
}

/// Größe eines Textes in Bytes (UTF-8)
export function bytes(text) {
  if (typeof TextEncoder === 'function') return new TextEncoder().encode(text).length;
  let n = 0;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); n += c < 0x80 ? 1 : c < 0x800 ? 2 : 3; }
  return n;
}

/// Die Ablage: nimmt die Meldungen des Abgleichs entgegen und schreibt sie gedrosselt auf den Stick.
///   hole(pfad, optionen) → Promise<{ ok, status, text(), json() }>   (fetch oder Ersatz im Test)
///   jetzt()              Uhr
///   spaeter(fn, ms)      Zeitgeber, liefert eine Kennung; abbrechen(kennung)
///   marke()              Stand der Tafel, den eine Meldung enthält (wird mit dem Erfolg zurückgemeldet)
///   melde(stand)         { art: 'sichert' | 'gesichert' | 'fehler', zeit, marke? }
///   ordner               sichtbarer Ordner der App („Ablage/Geotafel“) oder '' (unsichtbar, tafeln/<Kennung>.json)
export class Ablage {
  constructor({ hole, jetzt = () => Date.now(), spaeter = (fn, ms) => setTimeout(fn, ms), abbrechen = (t) => clearTimeout(t), melde = () => {}, marke = () => 0, merke = () => {}, ruhe = RUHE, takt = TAKT, wieder = WIEDER, ordner = '' }) {
    this.hole = hole;
    this.ordner = ordner;
    this.orte = new Map();        // id → Pfad, unter dem die Tafel gerade auf dem Stick liegt
    this.versucht = new Map();    // id → Pfad des letzten Schreibversuchs
    this.reste = new Set();       // Pfade alter Fassungen (umbenannt, doppelt), die noch zu entfernen sind
    this.halt = false;            // beim Start: Meldungen sammeln, aber erst nach dem Lesen des Sticks schreiben
    this.merke = merke;           // merke(orte): bestätigte Orte festhalten (übersteht das Schließen des Fensters)
    this.jetzt = jetzt;
    this.spaeter = spaeter;
    this.abbrechen = abbrechen;
    this.melde = melde;
    this.marke = marke;
    this.ruhe = ruhe;
    this.takt = takt;
    this.wieder = wieder;
    this.wartend = new Map();     // id → { text, marke, seit }: jüngste, noch nicht geschriebene Hülle
    this.timer = new Map();       // id → Zeitgeber
    this.ketten = new Map();      // id → Promise des laufenden Schreibens
    this.laufend = 0;
    this.eilig = false;           // Seite verborgen oder im Verlassen: ohne Zeitgeber schreiben
    this.fehler = false;
    this.geschrieben = 0;
  }

  /// wartet, bis alle begonnenen Schreibvorgänge beendet sind (für Tests und für sofort())
  get kette() { return Promise.all(Array.from(this.ketten.values())).then(() => {}); }

  /// true, solange etwas wartet oder unterwegs ist
  get offen() { return this.wartend.size > 0 || this.laufend > 0; }

  /// Nachricht des Abgleichs ({ art: 'schreibe', id, text } – alles andere braucht der Stick nicht)
  nimm(o) {
    if (!o || o.art !== 'schreibe' || !o.id || typeof o.text !== 'string') return;
    const alt = this.wartend.get(o.id);
    this.wartend.set(o.id, { text: o.text, marke: this.marke(), seit: alt ? alt.seit : this.jetzt() });
    this.melde({ art: 'sichert', zeit: this.jetzt() });
    if (this.halt) return;
    if (this.eilig) { this._los(o.id); return; }
    const w = this.wartend.get(o.id);
    this._plane(o.id, Math.max(0, Math.min(this.ruhe, w.seit + this.takt - this.jetzt())));
  }

  _plane(id, ms) {
    if (this.timer.has(id)) this.abbrechen(this.timer.get(id));
    this.timer.set(id, this.spaeter(() => { this.timer.delete(id); this._schreibe(id); }, ms));
  }

  /// nach dem laufenden Schreiben derselben Tafel schreiben
  _schreibe(id) {
    const lauf = (this.ketten.get(id) || Promise.resolve()).then(() => this._einmal(id)).catch(() => {});
    this.ketten.set(id, lauf);
    return lauf;
  }

  /// sofort schreiben, ohne auf ein laufendes Schreiben zu warten (die Seite ist gleich weg)
  _los(id) {
    if (this.timer.has(id)) { this.abbrechen(this.timer.get(id)); this.timer.delete(id); }
    const lauf = this._einmal(id).catch(() => {});
    const vor = this.ketten.get(id) || Promise.resolve();
    this.ketten.set(id, Promise.all([vor, lauf]).then(() => {}));
    return lauf;
  }

  /// eine Tafel gilt nicht mehr (der Besitzer hat ihre Datei gelöscht): nichts schreiben, Ort vergessen
  verwirf(id) {
    this.wartend.delete(id);
    if (this.timer.has(id)) { this.abbrechen(this.timer.get(id)); this.timer.delete(id); }
    this.orte.delete(id);
    this.versucht.delete(id);
    this.merke(this.orte);
  }

  /// nach dem Lesen des Sticks: das Gesammelte schreiben
  weiter() {
    this.halt = false;
    for (const id of Array.from(this.wartend.keys())) {
      if (this.eilig) this._los(id); else if (!this.timer.has(id)) this._plane(id, this.ruhe);
    }
  }

  /// die Seite wird verborgen (true) oder wieder gezeigt (false)
  setzeEilig(an) {
    this.eilig = !!an;
    return this.eilig ? this.sofort() : Promise.resolve();
  }

  /// alles Wartende sofort und nebeneinander schreiben
  sofort() {
    if (this.halt) return this.kette;
    for (const id of Array.from(this.wartend.keys())) this._los(id);
    return this.kette;
  }

  /// Pfad, unter den eine Fassung gehört
  pfadFuer(id, text) { return this.ordner ? sichtbarerPfad(this.ordner, id, text) : dateiPfad(id); }

  /// entfernt eine Datei vom Stick; true, wenn sie danach weg ist
  async _entferne(pfad) {
    try {
      const r = await this.hole('_stick/datei?pfad=' + encodeURIComponent(pfad), { method: 'DELETE', headers: { 'X-Schulstick': '1' }, keepalive: this.eilig });
      return !!r && r.ok;
    } catch (e) { return false; }
  }

  /// räumt alte Fassungen weg (nach dem Umbenennen, doppelte nach dem Laden); was scheitert, bleibt vorgemerkt
  async raeume() {
    for (const p of Array.from(this.reste)) {
      if (Array.from(this.orte.values()).includes(p)) { this.reste.delete(p); continue; }
      if (await this._entferne(p)) this.reste.delete(p);
    }
  }

  async _einmal(id) {
    const w = this.wartend.get(id);
    if (!w) return;
    this.wartend.delete(id);
    const weg = istEntfernt(w.text);
    const alt = this.orte.get(id);
    // nie bestätigt abgelegt, aber versucht: die Antwort kann verloren gegangen sein – dann dort entfernen
    const ziel = weg ? (alt || this.versucht.get(id)) : this.pfadFuer(id, w.text);
    let gut = false;
    this.laufend++;
    if (weg) {
      gut = !ziel || await this._entferne(ziel);
      if (gut) { this.orte.delete(id); this.versucht.delete(id); this.merke(this.orte); }
    } else {
      this.versucht.set(id, ziel);
      try {
        const r = await this.hole('_stick/datei?pfad=' + encodeURIComponent(ziel), {
          method: 'POST',
          headers: { 'X-Schulstick': '1', 'Content-Type': 'application/json' },
          body: w.text,
          keepalive: this.eilig && bytes(w.text) < KEEPALIVE,
        });
        gut = !!r && r.ok;
      } catch (e) { gut = false; }
      if (gut) {
        this.orte.set(id, ziel);
        this.merke(this.orte);
        if (alt && alt !== ziel) this.reste.add(alt);          // umbenannt oder in den Papierkorb: alte Datei weg
      }
    }
    if (gut && this.reste.size) await this.raeume();
    this.laufend--;
    if (gut) {
      this.geschrieben++;
      this.fehler = false;
      this.melde({ art: this.offen ? 'sichert' : 'gesichert', zeit: this.jetzt(), marke: w.marke });
      return;
    }
    // gescheitert (Stick abgezogen oder gesperrt): Fassung behalten – außer es wartet schon eine neuere – und wiederholen
    this.fehler = true;
    if (!this.wartend.has(id)) this.wartend.set(id, w);
    if (!this.timer.has(id)) this._plane(id, this.wieder);
    this.melde({ art: 'fehler', zeit: this.jetzt() });
  }
}

/// liest die Tafeln des Sticks und reicht jede an `uebernehme(text, pfad)`.
///   ordner: Ordner, die gelesen werden (der sichtbare und – zum Umziehen – der unsichtbare der App)
/// Ergebnis: { geladen, orte: Map id → Pfad der jüngsten Fassung, reste: [Pfade älterer Doppel], texte: Map id → Text,
///             aelter: Set der Tafeln, die hier neuer sind als auf dem Stick, gelesen: alle Ordner ließen sich listen }
export async function ladeVomStick(hole, ordner, uebernehme) {
  const erg = { geladen: 0, orte: new Map(), reste: [], texte: new Map(), aelter: new Set(), gelesen: true };
  const stempel = new Map();
  for (const o of Array.isArray(ordner) ? ordner : [ordner]) {
    if (!o) continue;
    let liste = [];
    try {
      const r = await hole('_stick/liste?pfad=' + encodeURIComponent(o), { cache: 'no-store' });
      if (r && r.ok) liste = await r.json(); else erg.gelesen = false;
    } catch (e) { liste = []; erg.gelesen = false; }
    for (const z of Array.isArray(liste) ? liste : []) {
      const pfad = Array.isArray(z) ? z[0] : null;
      if (typeof pfad !== 'string' || !(pfad.endsWith('.json') || pfad.endsWith(ENDUNG))) continue;
      try {
        const d = await hole('_stick/datei?pfad=' + encodeURIComponent(pfad), { cache: 'no-store' });
        if (!d || !d.ok) continue;
        const text = await d.text();
        let h = null;
        try { h = JSON.parse(text); } catch (e) { h = null; }
        // nur Hüllen des Abgleichs gehören der Geotafel; alles andere (auch eine von Hand abgelegte Tafel-Datei) bleibt unberührt
        if (!istHuelle(h)) continue;
        const s = h.stempel;
        if (erg.orte.has(h.id)) {
          // dieselbe Tafel zweimal (Umbenennen unterbrochen, alter Ordner): die jüngere bleibt, die andere wird entfernt
          if (s > stempel.get(h.id)) { erg.reste.push(erg.orte.get(h.id)); erg.orte.set(h.id, pfad); stempel.set(h.id, s); erg.texte.set(h.id, text); }
          else erg.reste.push(pfad);
        } else { erg.orte.set(h.id, pfad); stempel.set(h.id, s); erg.texte.set(h.id, text); }
        const was = await uebernehme(text, pfad);
        if (was === 'uebernommen') erg.geladen++;
        if (was === 'behalten') erg.aelter.add(h.id);
      } catch (e) { if (typeof console !== 'undefined') console.warn(e); }
    }
  }
  return erg;
}

// MARK: Anschluss an die Seite

let laeuft = null;

/// verbindet die Seite mit der Ablage des Schulsticks. Ohne Schulstick passiert nichts: Ergebnis null.
/// `zeige(stand)` setzt die Anzeige in der Ecke ({ art, text }), `hinweis(text, optionen)` eine kurze Meldung.
export function einrichten(k, { nativ, zeige = () => {}, hinweis = () => {} } = {}) {
  if (laeuft) return laeuft;
  if (!istSchulstick() || typeof fetch !== 'function') return Promise.resolve(null);
  laeuft = anschliessen(k, nativ, zeige, hinweis).catch((e) => {
    if (typeof console !== 'undefined') console.warn(e);
    return null;
  }).then((erg) => { k.melde('schulstick', { verbunden: !!erg }); return erg; });
  return laeuft;
}

function uhr(zeit, sprache) {
  try { return new Intl.DateTimeFormat(sprache, { hour: '2-digit', minute: '2-digit' }).format(new Date(zeit)); } catch (e) {
    return new Date(zeit).toTimeString().slice(0, 5);
  }
}

async function anschliessen(k, nativ, zeige, hinweis) {
  const hole = (pfad, opt) => fetch(pfad, opt);
  const r = await hole('_stick/info', { cache: 'no-store' });
  if (!r.ok) return null;
  const info = await r.json();
  if (!info || typeof info.app !== 'string' || !info.app) return null;

  const [i18n, auto] = await Promise.all([import('../i18n.js'), import('./autospeichern.js')]);
  let api = null;
  let letzter = null;
  let fehlerGemeldet = false;
  // Stand der Arbeit: jede Operation zählt; `imSpeicher` ist der Zähler beim letzten Autospeichern, `aufStick` der
  // Zähler, den die zuletzt geschriebene Fassung enthält. Offen ist etwas, solange aufStick hinter dem Zähler liegt.
  let zaehler = 0;
  let imSpeicher = 0;
  let aufStick = 0;
  const zeichne = () => {
    if (!letzter) return;
    const sp = i18n.sprache ? i18n.sprache() : undefined;
    const art = letzter.art === 'fehler' ? 'fehler' : (zaehler > aufStick || letzter.art === 'sichert') ? 'sichert' : letzter.art;
    const text = art === 'gesichert' ? k.t('datei.schulstick.gesichert', uhr(letzter.zeit, sp))
      : art === 'fehler' ? k.t('datei.schulstick.nichtGesichert')
        : art === 'bereit' ? k.t('datei.schulstick.bereit') : k.t('datei.schulstick.sichert');
    zeige({ art: art === 'sichert' || art === 'bereit' ? 'verbunden' : art, text });
  };
  const sichtbar = typeof info.ablage === 'string' && /^Ablage\/[^/]/.test(info.ablage) ? info.ablage.replace(/\/+$/, '') : '';
  const unsichtbar = `Ablage/_Abgleich/${info.app}/${ORDNER}`;
  const ablage = new Ablage({
    hole,
    ordner: sichtbar,
    marke: () => imSpeicher,
    melde: (s) => {
      if (typeof s.marke === 'number' && s.marke > aufStick) aufStick = s.marke;
      letzter = s;
      zeichne();
      if (s.art === 'fehler' && !fehlerGemeldet) { fehlerGemeldet = true; hinweis(k.t('datei.schulstick.fehler'), { dauer: 12000, art: 'fehler' }); }
      if (s.art === 'gesichert') fehlerGemeldet = false;
    },
  });
  // in der Dateiansicht des Sticks angeklickte Tafel öffnen: über ?oeffne=<Kennung> beim Start oder – ist die Geotafel
  // schon offen – über eine Nachricht des Startfensters. Wünsche, die während des Ladens eintreffen, warten.
  let bereit = false;
  let wunsch = null;
  const oeffne = async (id) => {
    if (typeof id !== 'string' || !/^[a-z0-9]{4,40}$/.test(id)) return;
    if (!bereit) { wunsch = id; return; }
    if (!(await auto.oeffneTafel(k, id))) hinweis(k.t('datei.schulstick.fehlt'), { dauer: 8000, art: 'fehler' });
  };
  if (typeof window !== 'undefined') {
    wunsch = new URLSearchParams(location.search).get('oeffne');
    window.addEventListener('message', (e) => {
      let host = '';
      try { host = new URL(e.origin).hostname; } catch (x) { host = ''; }
      if (!/^(localhost|127\.0\.0\.1)$/.test(host)) return;
      if (window.parent !== window && e.source !== window.parent) return;      // im Startfenster: nur von dort
      if (e.data && e.data.geotafel === 'oeffne') oeffne(e.data.tafel);
    });
  }

  // Orte, die in diesem Fenster schon einmal bestätigt auf dem Stick lagen (das Startprogramm behält Port und damit
  // Speicher, bis es beendet wird). Fehlt so eine Datei jetzt, hat der Besitzer sie in der Dateiansicht gelöscht.
  let frueher = {};
  try { frueher = JSON.parse(localStorage.getItem(ORTE) || '{}') || {}; } catch (e) { frueher = {}; }
  ablage.merke = (orte) => { try { localStorage.setItem(ORTE, JSON.stringify(Object.fromEntries(orte))); } catch (e) { /* ohne Speicher */ } };
  ablage.halt = true;                                        // erst lesen, dann schreiben
  const bekannt = {};
  api = await nativ(k, {
    senden: (o) => ablage.nimm(o),
    speicher: { lade: () => bekannt, sichere: () => {} },   // gemeldet wird je Fenster neu: der Stick ist die Wahrheit
  });
  if (!api) return null;

  const vomStick = await ladeVomStick(hole, sichtbar ? [sichtbar, unsichtbar] : [unsichtbar], (text, pfad) => api.uebernehme(text, pfad));
  const n = vomStick.geladen;
  const kurzPfad = (pfad) => (pfad.startsWith(unsichtbar + '/') ? `${ORDNER}/${pfad.slice(unsichtbar.length + 1)}` : pfad);
  for (const [id, pfad] of vomStick.orte) {
    // Dateien aus dem unsichtbaren Ordner tragen dort ihren kurzen Pfad; im sichtbaren Ordner gilt der volle
    const kurz = kurzPfad(pfad);
    ablage.orte.set(id, kurz);
    // umziehen (unsichtbar → sichtbar) oder Namen angleichen: die Tafel noch einmal an ihren richtigen Platz schreiben –
    // außer es wartet schon eine neuere Fassung von hier
    const text = vomStick.texte.get(id);
    if (sichtbar && !istEntfernt(text) && !ablage.wartend.has(id) && ablage.pfadFuer(id, text) !== kurz) ablage.nimm({ art: 'schreibe', id, text });
  }
  for (const pfad of vomStick.reste) ablage.reste.add(kurzPfad(pfad));
  // vom Besitzer in der Dateiansicht gelöscht: auch hier entfernen und nicht wieder auf den Stick schreiben
  if (vomStick.gelesen) {
    const db = await import('./indexeddb.js');
    for (const id of Object.keys(frueher)) {
      if (vomStick.orte.has(id) || id === k.zustand.tafelId) continue;
      ablage.verwirf(id);
      try { await db.loescheEndgueltig(id); } catch (e) { if (typeof console !== 'undefined') console.warn(e); }
      bekannt[id] = { entfernt: true, stempel: Date.now() };
    }
  }
  ablage.merke(ablage.orte);
  ablage.weiter();
  if (ablage.reste.size) ablage.raeume().catch(() => {});
  bereit = true;
  if (wunsch) { const w = wunsch; wunsch = null; await oeffne(w); }
  if (n > 0) {
    hinweis(k.t(n === 1 ? 'datei.schulstick.geladen1' : 'datei.schulstick.geladen', n), {
      dauer: 9000, aktion: { text: k.t('ui.tafeln'), fn: () => k.melde('tafeln-oeffnen') },
    });
  }
  letzter = letzter || { art: 'bereit', zeit: Date.now() };
  zeichne();
  k.an('sprache', zeichne);
  k.an('operation', () => { zaehler++; zeichne(); });
  k.an('gespeichert', () => {
    imSpeicher = zaehler;
    const m = imSpeicher;
    // gleich melden; gibt es nichts zu schreiben (leere, unberührte Tafel), gilt der Stand als gesichert
    api.abgleich.pruefeLokal().then((gemeldet) => {
      if (!gemeldet && !ablage.offen && m > aufStick) { aufStick = m; zeichne(); }
    }).catch(() => {});
  });
  // erst in den Speicher des Fensters, dann dem Abgleich melden, dann alles Wartende hinaus
  const hinaus = () => {
    ablage.eilig = true;
    ablage.sofort();
    return Promise.resolve(auto.sofort ? auto.sofort() : null).catch(() => {})
      .then(() => api.abgleich.pruefeLokal()).catch(() => {})
      .then(() => ablage.sofort());
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') hinaus(); else ablage.eilig = false;
    });
    window.addEventListener('pagehide', () => { hinaus(); });
    window.addEventListener('pageshow', () => { if (document.visibilityState !== 'hidden') ablage.eilig = false; });
    // solange etwas noch nicht auf dem Stick liegt, fragt der Browser vor dem Schließen nach
    window.addEventListener('beforeunload', (e) => {
      if (!(zaehler > aufStick || ablage.offen)) return;
      hinaus();
      e.preventDefault();
      e.returnValue = '';
    });
  }
  const erg = { app: info.app, ordner: sichtbar, ablage, geladen: n, oeffne, offen: () => zaehler > aufStick || ablage.offen };
  if (typeof window !== 'undefined') window.geotafelStick = erg;
  return erg;
}
