// stick.js – „Meine Tafeln“ auf dem verschlüsselten Schulstick. Dort liefert das Startprogramm des Sticks die
// Stick-Fassung (Geotafel.html) über http://localhost:<Port>/ in einem privaten Fenster aus: Der Browser vergisst beim
// Schließen alles, und der Port wechselt bei jedem Start. Ohne dieses Modul wären die Tafeln danach weg.
//
// Das Startprogramm bietet jeder App unter /_stick/ eine kleine Ablage (verschlüsselt, im Ordner der App):
//   GET    _stick/info                → { app, offen, … }
//   GET    _stick/liste?pfad=<Ordner> → [[Pfad, Größe, Zeit], …]
//   GET    _stick/datei?pfad=<Pfad>   → Inhalt
//   POST   _stick/datei?pfad=<rel>    → ablegen   (Kopfzeile X-Schulstick: 1)
//   DELETE _stick/datei?pfad=<rel>    → entfernen (Kopfzeile X-Schulstick: 1)
//
// Wie es arbeitet: Beim Start werden alle Tafeln des Sticks gelesen und in „Meine Tafeln“ übernommen. Danach geht
// jede geänderte Tafel von selbst als Datei tafeln/<Kennung>.json auf den Stick – gleiche „Hülle“ und gleiche Regeln
// (jüngste Fassung gewinnt, Papierkorb, endgültig Gelöschtes) wie beim Abgleich der App, siehe nativ.js.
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
const KEEPALIVE = 60000;      // Bytes: größere Anfragen nimmt der Browser beim Verlassen nicht mehr an

/// Pfad einer Tafel in der Ablage der App
export const dateiPfad = (id) => `${ORDNER}/${id}.json`;

/// true, wenn die Hülle nur noch die Marke „endgültig entfernt“ trägt
export function istEntfernt(text) {
  if (typeof text !== 'string' || text.length > 4000) return false;
  try { return JSON.parse(text).entfernt === true; } catch (e) { return false; }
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
export class Ablage {
  constructor({ hole, jetzt = () => Date.now(), spaeter = (fn, ms) => setTimeout(fn, ms), abbrechen = (t) => clearTimeout(t), melde = () => {}, marke = () => 0, ruhe = RUHE, takt = TAKT, wieder = WIEDER }) {
    this.hole = hole;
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

  /// die Seite wird verborgen (true) oder wieder gezeigt (false)
  setzeEilig(an) {
    this.eilig = !!an;
    return this.eilig ? this.sofort() : Promise.resolve();
  }

  /// alles Wartende sofort und nebeneinander schreiben
  sofort() {
    for (const id of Array.from(this.wartend.keys())) this._los(id);
    return this.kette;
  }

  async _einmal(id) {
    const w = this.wartend.get(id);
    if (!w) return;
    this.wartend.delete(id);
    const weg = istEntfernt(w.text);
    let gut = false;
    this.laufend++;
    try {
      const r = await this.hole('_stick/datei?pfad=' + encodeURIComponent(dateiPfad(id)), {
        method: weg ? 'DELETE' : 'POST',
        headers: weg ? { 'X-Schulstick': '1' } : { 'X-Schulstick': '1', 'Content-Type': 'application/json' },
        body: weg ? undefined : w.text,
        keepalive: this.eilig && (weg || bytes(w.text) < KEEPALIVE),
      });
      gut = !!r && r.ok;
    } catch (e) { gut = false; }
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

/// liest die Tafeln des Sticks und reicht jede an `uebernehme(text, pfad)`; liefert die Zahl der übernommenen
export async function ladeVomStick(hole, app, uebernehme) {
  const ordner = `Ablage/_Abgleich/${app}/${ORDNER}`;
  const r = await hole('_stick/liste?pfad=' + encodeURIComponent(ordner), { cache: 'no-store' });
  if (!r || !r.ok) return 0;
  const liste = await r.json();
  let n = 0;
  for (const z of Array.isArray(liste) ? liste : []) {
    const pfad = Array.isArray(z) ? z[0] : null;
    if (typeof pfad !== 'string' || !pfad.endsWith('.json')) continue;
    try {
      const d = await hole('_stick/datei?pfad=' + encodeURIComponent(pfad), { cache: 'no-store' });
      if (!d || !d.ok) continue;
      const erg = await uebernehme(await d.text(), pfad);
      if (erg === 'uebernommen') n++;
    } catch (e) { if (typeof console !== 'undefined') console.warn(e); }
  }
  return n;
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
  const ablage = new Ablage({
    hole,
    marke: () => imSpeicher,
    melde: (s) => {
      if (typeof s.marke === 'number' && s.marke > aufStick) aufStick = s.marke;
      letzter = s;
      zeichne();
      if (s.art === 'fehler' && !fehlerGemeldet) { fehlerGemeldet = true; hinweis(k.t('datei.schulstick.fehler'), { dauer: 12000, art: 'fehler' }); }
      if (s.art === 'gesichert') fehlerGemeldet = false;
    },
  });
  const bekannt = {};
  api = await nativ(k, {
    senden: (o) => ablage.nimm(o),
    speicher: { lade: () => bekannt, sichere: () => {} },   // der Speicher des Fensters ist ohnehin jedes Mal leer
  });
  if (!api) return null;

  const n = await ladeVomStick(hole, info.app, (text, pfad) => api.uebernehme(text, pfad));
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
  const erg = { app: info.app, ablage, geladen: n, offen: () => zaehler > aufStick || ablage.offen };
  if (typeof window !== 'undefined') window.geotafelStick = erg;
  return erg;
}
