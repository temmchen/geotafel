// rechner.js (Fenster) – schwebender wissenschaftlicher Rechner (F11, Taste N, Gruppe „darstellen“).
// Rechenkern: js/kern/rechner.js. Das Fenster hat Anzeige (Rechnung, Ergebnis in Haupt- und Nebenform), Umschalter für
// Winkelmaß, komplexe Form, Bruch und Stellen, ein Tastenfeld (auch per Tastatur bedienbar) und den Verlauf.
//
// Übernahme von Werten:
//   • „Auf die Tafel“ fügt Rechnung und Ergebnis als Formel-Objekt (Typ formel) ein – ein Rückgängig-Schritt.
//   • „Kopieren“ legt den Wert in die Zwischenablage; das Ergebnis ist außerdem ziehbar (text/plain) und lässt sich
//     in jedes Eingabefeld fallen lassen.
//   • „In Eingabefeld“ schreibt den Wert in das zuletzt angetippte Eingabefeld außerhalb des Rechners (Zeiger-,
//     Vektor-, Eigenschaften-Fenster …) und meldet 'input' und 'change'. Bei komplexen Ergebnissen wählt man vorher
//     Realteil, Imaginärteil, Betrag, Winkel oder eine der beiden Formen als Text.
//   • Tipp auf eine Zeile im Verlauf holt die Rechnung zurück, Tipp auf das Ergebnis fügt es in die Rechnung ein.
//   • „fx-991-Trainer öffnen“ öffnet https://temmchen.github.io/fx991/ in einem neuen Tab (später F18).
// Zustand (Winkelmaß, Form, Bruch, Stellen, Verlauf, Ans) bleibt im localStorage 'geotafel.rechner'.
//   einrichten(k) legt Fenster und Aktion an; rechnerFenster() liefert das Fenster (für Tests).
import { fenster } from '../oberflaeche/fenster.js';
import { registriereAktion, aktion } from '../werkzeuge/register.js';
import { registriereSymbol, hatSymbol, symbol } from '../oberflaeche/symbole.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import { meldung } from '../oberflaeche/meldung.js';
import { t, sprache, beiSprachwechsel, uebersetze } from '../i18n.js';
import { neueId } from '../modell/objekte.js';
import { FORMEL_GROESSE, formelMasse } from '../modell/typen-formel.js';
import { formelBereit } from '../ansicht/zeichner-formel.js';
import { Komplex } from '../kern/komplex.js';
import {
  rechne, formatiereErgebnis, rechnungLatex, zahlFuerFeld, bestandteile, RechenFehler,
} from '../kern/rechner.js';

export const TRAINER_URL = 'https://temmchen.github.io/fx991/';
const SPEICHER = 'geotafel.rechner';
const VERLAUF_MAX = 50;
const STELLEN = ['auto', '2', '3', '4', '5', '6', '8'];

// MARK: Symbole

const SYM = {
  'rechner-tafel': '<rect x="3" y="3.5" width="18" height="11" rx="1.5"/><path d="M7 7.5h5M7 10.5h3"/><path d="M12 15v4.5M9 17.2l3 3 3-3"/>',
  'rechner-feld': '<rect x="3" y="11" width="18" height="8.5" rx="1.5"/><path d="M12 3.5V9M9 6.5l3 3 3-3"/><path d="M7 15.2h.01M10 15.2h4"/>',
  'rechner-extern': '<path d="M13.5 4h6.5v6.5M20 4l-9 9"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  'rechner-zurueck': '<path d="M9 5.5h10.5a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H9L2.8 12z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/>',
};
for (const [n, f] of Object.entries(SYM)) if (!hatSymbol(n)) registriereSymbol(n, f);

// MARK: Zustand

const standard = () => ({ winkel: 'grad', form: 'komponenten', bruch: false, stellen: 'auto', verlauf: [], ans: null });

function ladeZustand() {
  const z = standard();
  try {
    const s = JSON.parse(localStorage.getItem(SPEICHER) || 'null');
    if (s && typeof s === 'object') {
      if (s.winkel === 'rad') z.winkel = 'rad';
      if (s.form === 'polar') z.form = 'polar';
      z.bruch = !!s.bruch;
      if (STELLEN.includes(String(s.stellen))) z.stellen = String(s.stellen);
      if (Array.isArray(s.verlauf)) {
        z.verlauf = s.verlauf
          .filter((v) => v && typeof v.e === 'string' && Number.isFinite(v.re) && Number.isFinite(v.im))
          .slice(0, VERLAUF_MAX).map((v) => ({ e: v.e, re: v.re, im: v.im }));
      }
      if (s.ans && Number.isFinite(s.ans.re) && Number.isFinite(s.ans.im)) z.ans = { re: s.ans.re, im: s.ans.im };
    }
  } catch (e) { /* kein oder beschädigter Speicher: Standard */ }
  return z;
}

// MARK: Tasten

/// Taste: { id, text (Beschriftung), art, ein (Einfügetext | Schritt), breit? }
/// art: 'wert' (beginnt eine neue Rechnung), 'op' (hängt an Ans an, wenn nichts davor steht), 'fn' (Funktion, umschließt
/// die Auswahl), 'bruch', 'sonder' (nur einfügen), 'cursor', 'del', 'ac', 'gleich'
const T = (id, text, art, ein, opt = {}) => ({ id, text, art, ein, ...opt });
const Z = (n) => T('z' + n, String(n), 'wert', String(n), { zahl: true });

const REIHEN = [
  [T('sin', 'sin', 'fn', 'sin('), T('cos', 'cos', 'fn', 'cos('), T('tan', 'tan', 'fn', 'tan('), T('pi', 'π', 'wert', 'π'), T('e', 'e', 'wert', 'e')],
  [T('asin', 'sin⁻¹', 'fn', 'asin('), T('acos', 'cos⁻¹', 'fn', 'acos('), T('atan', 'tan⁻¹', 'fn', 'atan('), T('winkel', '∠', 'op', '∠'), T('grad', '°', 'op', '°')],
  [T('ln', 'ln', 'fn', 'ln('), T('log', 'log', 'fn', 'log('), T('abs', '|x|', 'fn', 'abs('), T('ncr', 'nCr', 'op', 'nCr'), T('npr', 'nPr', 'op', 'nPr')],
  [T('quadrat', 'x²', 'op', '²'), T('potenz', 'xʸ', 'op', '^'), T('wurzel', '√', 'fn', '√('), T('nwurzel', 'ⁿ√', 'fn', 'root('), T('bruch', 'a⁄b', 'bruch')],
  [T('kehrwert', 'x⁻¹', 'op', '⁻¹'), T('fakultaet', 'n!', 'op', '!'), T('prozent', '%', 'op', '%'), T('semikolon', ';', 'sonder', ';'), T('ans', 'Ans', 'wert', 'Ans')],
  [T('auf', '(', 'wert', '('), T('zu', ')', 'sonder', ')'), T('j', 'j', 'wert', 'j'), T('links', '◀', 'cursor', -1), T('rechts', '▶', 'cursor', 1)],
  [Z(7), Z(8), Z(9), T('loeschen', '', 'del', null, { symbol: 'rechner-zurueck' }), T('alles', 'AC', 'ac')],
  [Z(4), Z(5), Z(6), T('mal', '×', 'op', '×'), T('geteilt', '÷', 'op', '÷')],
  [Z(1), Z(2), Z(3), T('plus', '+', 'op', '+'), T('minus', '−', 'op', '−')],
  [Z(0), T('komma', ',', 'wert', ','), T('exp', '×10ˣ', 'op', '×10^'), T('gleich', '=', 'gleich', null, { breit: 2 })],
];

/// Wörter, die beim Löschen als Ganzes verschwinden
const LOESCH_TOKEN = /(?:asinh|acosh|atanh|arcsin|arccos|arctan|asin|acos|atan|sinh|cosh|tanh|sqrt|root|conj|sin|cos|tan|exp|abs|arg|log|ln|lg|re|im)\($|Ans$|nCr$|nPr$|×10\^$/;

/// Art eines getippten Zeichens (für die Tastatur)
function artVon(zeichen) {
  if ('+-−–×*·÷/:^∠<!%°²³'.includes(zeichen)) return 'op';
  if (zeichen === ')' || zeichen === ';') return 'sonder';
  return 'wert';
}

// MARK: Aufbau

let fensterObjekt = null;

export function rechnerFenster() { return fensterObjekt; }

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}

function aktionKnopf(klasse, sym, schluessel, fn) {
  const b = el('button', 'knopf rechner-aktion ' + klasse);
  b.type = 'button';
  b.innerHTML = symbol(sym) + `<span data-t="${schluessel}"></span>`;
  b.dataset.tAria = schluessel;
  b.addEventListener('click', fn);
  return b;
}

export function einrichten(k) {
  if (fensterObjekt || typeof document === 'undefined') return fensterObjekt;

  const zustand = ladeZustand();
  let ergebnis = null;          // { text, wert: Komplex, baum, ansVorher } – letzte Rechnung
  let fertig = false;           // nach „=“: die nächste Taste beginnt neu oder hängt an Ans an
  let fehlerArt = '';
  let letztesFeld = null;       // zuletzt angetipptes Eingabefeld außerhalb des Rechners
  let letzteFormel = null;      // { id, seite } – zuletzt eingefügte Formel (die nächste kommt darunter)
  let wahlModus = null;         // 'kopieren' | 'feld' bei offener Wertwahl

  const wurzel = el('div', 'rechner');
  const sichern = () => {
    try {
      localStorage.setItem(SPEICHER, JSON.stringify({
        winkel: zustand.winkel, form: zustand.form, bruch: zustand.bruch, stellen: zustand.stellen,
        verlauf: zustand.verlauf, ans: zustand.ans,
      }));
    } catch (e) { /* voll oder gesperrt */ }
  };
  const ansWert = () => (zustand.ans ? new Komplex(zustand.ans.re, zustand.ans.im) : new Komplex(0, 0));
  const anzeigeOpt = () => ({
    winkel: zustand.winkel, stellen: zustand.stellen === 'auto' ? 'auto' : Number(zustand.stellen),
    form: zustand.form, bruch: zustand.bruch, sprache: sprache(),
  });

  // MARK: Umschalter

  const modi = el('div', 'rechner-modi');
  const segmente = [];
  function segment(name, ueberschrift, optionen, lies, setze) {
    const g = el('div', 'segment rechner-segment');
    g.setAttribute('role', 'radiogroup');
    g.dataset.tAria = ueberschrift;
    for (const [wert, kurz, lang] of optionen) {
      const b = el('button', 'segment-knopf');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.dataset.wert = wert;
      b.dataset.name = name;
      b.dataset.t = kurz;
      b.dataset.tTitel = lang || kurz;
      b.addEventListener('click', () => { setze(wert); sichern(); aktualisiere(); });
      g.append(b);
    }
    segmente.push({ g, lies });
    modi.append(g);
  }
  segment('winkel', 'rechner.winkel', [
    ['grad', 'rechner.winkel.grad', 'rechner.winkel.grad'], ['rad', 'rechner.winkel.rad', 'rechner.winkel.rad.lang'],
  ], () => zustand.winkel, (w) => { zustand.winkel = w; rechneNeu(); });
  segment('form', 'rechner.form', [
    ['komponenten', 'rechner.form.komponenten', 'rechner.form.komponenten.lang'], ['polar', 'rechner.form.polar', 'rechner.form.polar.lang'],
  ], () => zustand.form, (w) => { zustand.form = w; });
  segment('bruch', 'rechner.bruch', [
    ['dezimal', 'rechner.bruch.dezimal'], ['bruch', 'rechner.bruch.bruch'],
  ], () => (zustand.bruch ? 'bruch' : 'dezimal'), (w) => { zustand.bruch = w === 'bruch'; });

  const stellenFeld = el('label', 'rechner-stellen');
  const stellenName = el('span');
  stellenName.dataset.t = 'rechner.stellen';
  const stellen = el('select', 'rechner-stellen-wahl');
  stellen.name = 'stellen';
  for (const s of STELLEN) {
    const o = el('option');
    o.value = s;
    if (s === 'auto') o.dataset.t = 'rechner.stellen.auto'; else o.textContent = s;
    stellen.append(o);
  }
  stellen.addEventListener('change', () => { zustand.stellen = stellen.value; sichern(); aktualisiere(); });
  stellenFeld.append(stellenName, stellen);
  modi.append(stellenFeld);

  // MARK: Anzeige

  const anzeige = el('div', 'rechner-anzeige');
  const eingabe = el('input', 'rechner-eingabe');
  eingabe.type = 'text';
  eingabe.name = 'rechnung';
  eingabe.inputMode = 'none';
  eingabe.dataset.tAria = 'rechner.eingabe';
  eingabe.dataset.tPlatz = 'rechner.platz';
  for (const [a, w] of [['autocomplete', 'off'], ['autocorrect', 'off'], ['autocapitalize', 'off'], ['spellcheck', 'false'], ['enterkeyhint', 'done']]) eingabe.setAttribute(a, w);
  const ausgabe = el('div', 'rechner-ausgabe');
  ausgabe.setAttribute('role', 'status');
  ausgabe.setAttribute('aria-live', 'polite');
  const haupt = el('span', 'rechner-haupt');
  haupt.draggable = true;
  const neben = el('span', 'rechner-neben');
  const fehlerEl = el('span', 'rechner-fehler');
  ausgabe.append(haupt, neben, fehlerEl);
  anzeige.append(eingabe, ausgabe);

  // MARK: Aktionen

  const aktionen = el('div', 'rechner-aktionen');
  const knopfTafel = aktionKnopf('haupt', 'rechner-tafel', 'rechner.aktion.tafel', () => aufDieTafel());
  const knopfKopie = aktionKnopf('', 'kopieren', 'rechner.aktion.kopieren', () => starteUebernahme('kopieren'));
  const knopfFeld = aktionKnopf('', 'rechner-feld', 'rechner.aktion.feld', () => starteUebernahme('feld'));
  const knopfTrainer = aktionKnopf('', 'rechner-extern', 'rechner.aktion.trainer.kurz', () => oeffneTrainer());
  knopfTrainer.dataset.tAria = 'rechner.aktion.trainer';
  knopfKopie.dataset.tAria = 'rechner.aktion.kopieren.lang';
  knopfKopie.dataset.name = 'kopieren';
  knopfTafel.dataset.name = 'tafel';
  knopfFeld.dataset.name = 'feld';
  knopfTrainer.dataset.name = 'trainer';
  aktionen.append(knopfTafel, knopfKopie, knopfFeld, knopfTrainer);

  const wahl = el('div', 'rechner-wahl');
  wahl.hidden = true;
  wahl.setAttribute('role', 'group');
  wahl.dataset.tAria = 'rechner.wahl.titel';

  // MARK: Tastenfeld

  const tasten = el('div', 'rechner-tasten');
  tasten.setAttribute('role', 'group');
  tasten.dataset.tAria = 'rechner.tasten';
  const tastenKnoepfe = [];
  for (const reihe of REIHEN) {
    for (const d of reihe) {
      const b = el('button', 'rechner-taste rechner-taste-' + (d.zahl ? 'zahl' : d.art));
      b.type = 'button';
      b.dataset.taste = d.id;
      if (d.breit) b.style.gridColumn = `span ${d.breit}`;
      if (d.symbol) b.innerHTML = symbol(d.symbol);
      else b.textContent = d.text;
      if (!d.zahl) b.dataset.tAria = 'rechner.taste.' + d.id;
      else b.setAttribute('aria-label', d.text);
      b.addEventListener('click', (e) => { tastenDruck(d, e.detail !== 0); });
      tasten.append(b);
      tastenKnoepfe.push({ b, d });
    }
  }

  // MARK: Verlauf

  const verlaufBox = el('details', 'rechner-verlauf');
  const verlaufKopf = el('summary', 'rechner-verlauf-kopf');
  const verlaufTitel = el('span');
  verlaufTitel.dataset.t = 'rechner.verlauf';
  const verlaufZahl = el('span', 'rechner-verlauf-zahl');
  verlaufKopf.append(verlaufTitel, verlaufZahl);
  const verlaufListe = el('ol', 'rechner-verlauf-liste');
  const verlaufLeer = el('p', 'rechner-verlauf-leer');
  verlaufLeer.dataset.t = 'rechner.verlauf.leer';
  const verlaufWeg = el('button', 'knopf klein rechner-verlauf-weg');
  verlaufWeg.type = 'button';
  verlaufWeg.innerHTML = symbol('papierkorb') + '<span data-t="rechner.verlauf.loeschen"></span>';
  verlaufWeg.addEventListener('click', () => { zustand.verlauf = []; sichern(); zeichneVerlauf(); });
  verlaufBox.append(verlaufKopf, verlaufListe, verlaufLeer, verlaufWeg);

  const hinweis = el('p', 'rechner-hinweis');
  hinweis.dataset.t = 'rechner.hinweis';

  const oben = el('div', 'rechner-oben');
  oben.append(anzeige);
  wurzel.append(oben, modi, aktionen, wahl, tasten, verlaufBox, hinweis);

  const f = fenster({ id: 'rechner', titel: 'rechner.titel', inhalt: wurzel, breite: 400, hoehe: 760, klasse: 'fenster-rechner' });
  fensterObjekt = f;
  const schutz = schuetzeKnoepfe(f.el);

  // MARK: Anzeige aktualisieren

  function zeigeErgebnis() {
    fehlerEl.textContent = '';
    haupt.textContent = '';
    neben.textContent = '';
    ausgabe.classList.toggle('hat-fehler', !!fehlerArt);
    if (fehlerArt) { fehlerEl.textContent = t('rechner.fehler.' + fehlerArt); return; }
    if (!ergebnis) return;
    const e = formatiereErgebnis(ergebnis.wert, anzeigeOpt());
    haupt.textContent = e.text;
    haupt.dataset.art = e.art;
    neben.textContent = e.text2 !== null ? `(${e.text2})` : '';
  }

  function zeichneVerlauf() {
    verlaufListe.textContent = '';
    verlaufZahl.textContent = zustand.verlauf.length ? String(zustand.verlauf.length) : '';
    verlaufLeer.hidden = zustand.verlauf.length > 0;
    verlaufWeg.hidden = zustand.verlauf.length === 0;
    for (const v of zustand.verlauf) {
      const li = el('li', 'rechner-verlauf-zeile');
      const text = formatiereErgebnis(new Komplex(v.re, v.im), anzeigeOpt()).text;
      const a = el('button', 'rechner-verlauf-rechnung', v.e);
      a.type = 'button';
      a.setAttribute('aria-label', t('rechner.verlauf.rechnung', v.e));
      a.addEventListener('click', (ev) => { neueRechnung(v.e); if (ev.detail !== 0) fokus(); });
      const b = el('button', 'rechner-verlauf-wert', '= ' + text);
      b.type = 'button';
      b.setAttribute('aria-label', t('rechner.verlauf.wert', text));
      b.addEventListener('click', (ev) => { eingabeZeichen('wert', zahlFuerFeld(v.re)); if (ev.detail !== 0) fokus(); });
      li.append(a, b);
      verlaufListe.append(li);
    }
  }

  function aktualisiere() {
    for (const { g, lies } of segmente) {
      for (const b of g.querySelectorAll('.segment-knopf')) b.setAttribute('aria-checked', String(b.dataset.wert === lies()));
    }
    stellen.value = zustand.stellen;
    for (const { b, d } of tastenKnoepfe) {
      if (d.id === 'komma') { b.textContent = sprache() === 'en' ? '.' : ','; }
    }
    zeigeErgebnis();
    zeichneVerlauf();
    aktualisiereFeldKnopf();
  }

  function texte() {
    uebersetze(wurzel);
    haupt.title = t('rechner.ziehen');
    for (const b of wurzel.querySelectorAll('.segment-knopf')) {
      const s = t(b.dataset.tTitel);
      b.setAttribute('aria-label', s);
      b.title = s;
    }
    aktualisiere();
  }
  beiSprachwechsel(texte);

  // MARK: Eingabe

  const fokus = () => { try { eingabe.focus({ preventScroll: true }); } catch (e) { eingabe.focus(); } };

  /// fügt Text an der Schreibmarke ein (ersetzt die Auswahl); cursor = Stelle der Schreibmarke im Text
  function setzeText(text, cursor = text.length, ersetzeAlles = false) {
    const v = eingabe.value;
    const a = ersetzeAlles ? 0 : (eingabe.selectionStart ?? v.length);
    const b = ersetzeAlles ? v.length : (eingabe.selectionEnd ?? v.length);
    eingabe.value = v.slice(0, a) + text + v.slice(b);
    const pos = a + cursor;
    try { eingabe.setSelectionRange(pos, pos); } catch (e) { /* ohne Auswahlmöglichkeit */ }
  }

  const marke = (pos) => { try { eingabe.setSelectionRange(pos, pos); } catch (e) { /* ohne Auswahlmöglichkeit */ } };

  /// beginnt eine neue Rechnung (nach einem Ergebnis oder Fehler)
  function neueRechnung(inhalt = '') {
    eingabe.value = inhalt;
    marke(inhalt.length);
    fertig = false;
    ergebnis = null;
    fehlerArt = '';
    zeigeErgebnis();
  }

  /// ein Zeichen oder Stück Text – nach einem Ergebnis beginnen Werte neu, Operatoren hängen an Ans an
  function eingabeZeichen(art, text) {
    if (fertig) {
      if (art === 'op') neueRechnung('Ans');
      else if (art !== 'sonder') neueRechnung('');
      else fertig = false;
    } else if (art === 'op' && !eingabe.value.trim() && text !== '−' && zustand.ans) {
      eingabe.value = 'Ans';
      marke(3);
    }
    if (fehlerArt) { fehlerArt = ''; zeigeErgebnis(); }
    setzeText(text);
  }

  function tastenDruck(d, ausMaus) {
    schliesseWahl();
    switch (d.art) {
      case 'cursor': {
        const pos = Math.max(0, Math.min(eingabe.value.length, (eingabe.selectionEnd ?? eingabe.value.length) + d.ein));
        try { eingabe.setSelectionRange(pos, pos); } catch (e) { /* */ }
        fertig = false;
        break;
      }
      case 'del': loescheZeichen(); break;
      case 'ac': alleLoeschen(); break;
      case 'gleich': berechne(); break;
      case 'bruch': {
        if (fertig) neueRechnung('');
        const a = eingabe.selectionStart ?? 0, b = eingabe.selectionEnd ?? 0;
        const auswahl = eingabe.value.slice(a, b);
        if (auswahl) setzeText(`(${auswahl})/()`, auswahl.length + 5);
        else setzeText('()/()', 1);
        break;
      }
      case 'fn': {
        const a = eingabe.selectionStart ?? 0, b = eingabe.selectionEnd ?? 0;
        const auswahl = (!fertig && b > a) ? eingabe.value.slice(a, b) : '';
        if (auswahl) setzeText(d.ein + auswahl + ')');
        else eingabeZeichen('wert', d.ein);
        break;
      }
      case 'wert':
        eingabeZeichen('wert', d.id === 'komma' ? (sprache() === 'en' ? '.' : ',') : d.ein);
        break;
      default: eingabeZeichen(d.art, d.ein);
    }
    if (ausMaus) fokus();
  }

  function loescheZeichen() {
    fertig = false;
    if (fehlerArt) { fehlerArt = ''; zeigeErgebnis(); }
    const v = eingabe.value;
    const a = eingabe.selectionStart ?? v.length, b = eingabe.selectionEnd ?? v.length;
    if (b > a) { setzeText('', 0); return; }
    if (a === 0) return;
    const m = LOESCH_TOKEN.exec(v.slice(0, a));
    const n = m ? m[0].length : 1;
    eingabe.value = v.slice(0, a - n) + v.slice(a);
    try { eingabe.setSelectionRange(a - n, a - n); } catch (e) { /* */ }
  }

  function alleLoeschen() { neueRechnung(''); }

  // MARK: Rechnen

  function zeigeFehler(e) {
    fehlerArt = e instanceof RechenFehler ? e.art : 'syntax';
    ergebnis = null;
    fertig = false;
    zeigeErgebnis();
  }

  function berechne() {
    const text = eingabe.value.trim();
    if (!text) return;
    schliesseWahl();
    try {
      const ansVorher = ansWert();
      const r = rechne(text, { winkel: zustand.winkel, ans: ansVorher });
      fehlerArt = '';
      ergebnis = { text, wert: r.wert, baum: r.baum, ansVorher };
      zustand.ans = { re: r.wert.re, im: r.wert.im };
      zustand.verlauf.unshift({ e: text, re: r.wert.re, im: r.wert.im });
      if (zustand.verlauf.length > VERLAUF_MAX) zustand.verlauf.length = VERLAUF_MAX;
      fertig = true;
      sichern();
      zeigeErgebnis();
      zeichneVerlauf();
    } catch (e) {
      if (!(e instanceof RechenFehler)) console.error(e);
      zeigeFehler(e);
    }
  }

  /// Winkelmaß geändert: die letzte Rechnung mit dem neuen Maß wiederholen (Ans wie vorher)
  function rechneNeu() {
    if (!ergebnis) return;
    try {
      const r = rechne(ergebnis.text, { winkel: zustand.winkel, ans: ergebnis.ansVorher });
      ergebnis = { ...ergebnis, wert: r.wert, baum: r.baum };
      zustand.ans = { re: r.wert.re, im: r.wert.im };
      if (zustand.verlauf.length) zustand.verlauf[0] = { e: ergebnis.text, re: r.wert.re, im: r.wert.im };
    } catch (e) { zeigeFehler(e); }
  }

  // MARK: Tastatur

  eingabe.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter') { e.preventDefault(); berechne(); return; }
    if (e.key === 'ArrowUp' && zustand.verlauf.length && !e.shiftKey) {
      e.preventDefault();
      neueRechnung(zustand.verlauf[0].e);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Backspace' || e.key === 'Delete' || e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') {
      if (e.key !== 'ArrowUp') fertig = false;
      return;
    }
    // nach einem Ergebnis: Operatoren hängen an Ans an, Zahlen beginnen neu
    if (fertig && e.key.length === 1) {
      e.preventDefault();
      eingabeZeichen(artVon(e.key), e.key);
    }
  });
  eingabe.addEventListener('input', () => { fertig = false; if (fehlerArt) { fehlerArt = ''; zeigeErgebnis(); } });

  // Tasten des Fensters außerhalb des Eingabefelds: Zeichen gehören in die Rechnung, nicht zu den Kürzeln der Tafel
  wurzel.addEventListener('keydown', (e) => {
    if (e.target === eingabe || e.target.tagName === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') {
      if (!wahl.hidden) { e.preventDefault(); schliesseWahl(true); }
      return;
    }
    if (e.key.length === 1 && e.key !== ' ' && !e.target.closest('.rechner-verlauf')) {
      e.preventDefault();
      e.stopPropagation();
      eingabeZeichen(artVon(e.key), e.key);
      fokus();
    } else if (e.key === 'Backspace' && e.target.closest('.rechner-tasten')) {
      e.preventDefault();
      e.stopPropagation();
      loescheZeichen();
      fokus();
    } else if (e.key !== 'Tab' && !e.target.closest('button, summary')) {
      e.stopPropagation();
    }
  });
  wahl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); schliesseWahl(true); }
  });

  // MARK: Ergebnis ziehen

  haupt.addEventListener('dragstart', (e) => {
    if (!ergebnis) { e.preventDefault(); return; }
    const text = ergebnis.wert.im === 0 ? zahlFuerFeld(ergebnis.wert.re) : haupt.textContent;
    e.dataTransfer.setData('text/plain', text);
    e.dataTransfer.effectAllowed = 'copy';
  });

  // MARK: Werte übernehmen (Kopieren, Eingabefeld)

  /// wählbare Werte zum Ergebnis: [{ id, text (Beschriftung), wert (Text für das Ziel) }]
  function werteListe() {
    const z = ergebnis.wert;
    const sp = sprache();
    if (z.im === 0) return [{ id: 'wert', text: t('rechner.wahl.wert'), wert: zahlFuerFeld(z.re, sp) }];
    const b = bestandteile(z, zustand.winkel);
    const o = anzeigeOpt();
    return [
      { id: 're', text: t('rechner.wahl.re'), wert: zahlFuerFeld(b.re, sp) },
      { id: 'im', text: t('rechner.wahl.im'), wert: zahlFuerFeld(b.im, sp) },
      { id: 'betrag', text: t('rechner.wahl.betrag'), wert: zahlFuerFeld(b.betrag, sp) },
      { id: 'winkel', text: t('rechner.wahl.winkel') + (zustand.winkel === 'grad' ? ' (°)' : ' (rad)'), wert: zahlFuerFeld(b.winkel, sp) },
      { id: 'komponenten', text: t('rechner.wahl.komponenten'), wert: formatiereErgebnis(z, { ...o, form: 'komponenten' }).text },
      { id: 'polar', text: t('rechner.wahl.polar'), wert: formatiereErgebnis(z, { ...o, form: 'polar' }).text },
    ];
  }

  function schliesseWahl(fokusZurueck = false) {
    if (wahl.hidden) return;
    const ziel = wahlModus === 'feld' ? knopfFeld : knopfKopie;
    wahl.hidden = true;
    wahl.textContent = '';
    wahlModus = null;
    if (fokusZurueck) ziel.focus();
  }

  function starteUebernahme(modus) {
    if (modus === 'feld') {
      const feld = zielFeld();
      if (!feld) { meldung(t('rechner.feld.keins')); return; }
    }
    if (!ergebnis) { meldung(t('rechner.nichts')); return; }
    const liste = werteListe();
    if (liste.length === 1) { fuehreUebernahmeAus(modus, liste[0].wert); return; }
    wahlModus = modus;
    wahl.textContent = '';
    const kopf = el('p', 'rechner-wahl-titel', t('rechner.wahl.titel'));
    wahl.append(kopf);
    const reihe = el('div', 'rechner-wahl-liste');
    for (const w of liste) {
      const b = el('button', 'knopf rechner-wahl-knopf');
      b.type = 'button';
      b.dataset.wahl = w.id;
      b.append(el('span', 'rechner-wahl-name', w.text), el('span', 'rechner-wahl-wert', w.wert));
      b.addEventListener('click', () => { schliesseWahl(); fuehreUebernahmeAus(modus, w.wert); });
      reihe.append(b);
    }
    const zu = el('button', 'knopf klein rechner-wahl-zu', t('rechner.wahl.zu'));
    zu.type = 'button';
    zu.addEventListener('click', () => schliesseWahl(true));
    wahl.append(reihe, zu);
    wahl.hidden = false;
    schutz.geoeffnet();
    const erster = reihe.querySelector('button');
    if (erster) requestAnimationFrame(() => erster.focus({ preventScroll: false }));
  }

  function fuehreUebernahmeAus(modus, text) {
    if (modus === 'kopieren') kopiere(text);
    else schreibeInFeld(text);
  }

  async function kopiere(text) {
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; }
    } catch (e) { ok = false; }
    if (!ok) {
      // Ersatzweg: unsichtbares Textfeld auswählen und kopieren
      const ta = el('textarea', 'rechner-kopierhilfe');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.setAttribute('aria-hidden', 'true');
      ta.tabIndex = -1;
      wurzel.append(ta);
      ta.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
    }
    meldung(ok ? t('rechner.kopiert', text) : t('rechner.kopieren.fehler'));
    return ok;
  }

  // zuletzt angetipptes Eingabefeld außerhalb des Rechners merken
  const istTextfeld = (x) => !!x && x.tagName && ((x.tagName === 'INPUT' && /^(text|number|search|tel|)$/.test(x.type || '')) || x.tagName === 'TEXTAREA') && !x.readOnly && !x.disabled;
  const sichtbar = (x) => x.isConnected && x.getClientRects().length > 0;
  document.addEventListener('focusin', (e) => {
    const x = e.target;
    if (istTextfeld(x) && !f.el.contains(x)) { letztesFeld = x; aktualisiereFeldKnopf(); }
  });
  document.addEventListener('focusout', () => setTimeout(aktualisiereFeldKnopf, 0));

  function zielFeld() {
    if (letztesFeld && sichtbar(letztesFeld) && !letztesFeld.disabled && !letztesFeld.readOnly) return letztesFeld;
    return null;
  }

  function aktualisiereFeldKnopf() {
    const hat = !!zielFeld();
    // nur ein Hinweis in der Darstellung: der Knopf bleibt bedienbar und erklärt bei Tipp, was zu tun ist
    knopfFeld.classList.toggle('ohne-ziel', !hat);
  }

  function schreibeInFeld(text) {
    const feld = zielFeld();
    if (!feld) { meldung(t('rechner.feld.keins')); return; }
    // Zahlenfelder (type=number) kennen nur den Punkt
    const wert = feld.type === 'number' ? text.replace(',', '.').replace(/[−–]/g, '-') : text;
    feld.value = wert;
    feld.dispatchEvent(new Event('input', { bubbles: true }));
    feld.dispatchEvent(new Event('change', { bubbles: true }));
    meldung(t('rechner.feld.ok', text));
    // als Blatt am unteren Rand würde der Rechner das Feld verdecken: nach der Übernahme zuklappen
    if (f.el.classList.contains('blatt')) f.schliessen();
  }

  function oeffneTrainer() {
    // im Fenster „Meine Apps“ über der Tafel (F18); in der Stick-Fassung in einem neuen Tab
    if (aktion('meineApps')) k.melde('meine-apps', { id: 'fx991' });
    else window.open(TRAINER_URL, '_blank', 'noopener,noreferrer');
  }

  // MARK: Auf die Tafel

  async function aufDieTafel() {
    if (!ergebnis) { meldung(t('rechner.nichts')); return; }
    const latex = rechnungLatex(ergebnis.baum, ergebnis.wert, anzeigeOpt());
    const st = k.stil('formel', { farbe: 'tinte', groesse: FORMEL_GROESSE });
    const g = st.groesse || FORMEL_GROESSE;
    const liste = await formelBereit(latex);
    const seite = k.seite();
    let x, y;
    const davor = letzteFormel && letzteFormel.seite === seite.id ? seite.objekte.find((o) => o.id === letzteFormel.id) : null;
    if (davor) {
      x = davor.x;
      y = davor.y + formelMasse(davor).h + g * 0.8;
    } else {
      const [mx, my] = k.kamera.zuWelt(k.flaeche.clientWidth / 2, k.flaeche.clientHeight / 2);
      x = mx - (liste.b * g) / 2;
      y = my - (liste.h * g) / 2;
    }
    const o = {
      id: neueId(), typ: 'formel', x, y, latex, groesse: g, masse: [liste.b, liste.h], stil: { farbe: st.farbe || 'tinte' },
    };
    k.fuehreAus({ art: 'hinzufuegen', seite: seite.id, objekt: o });
    k.setzeAuswahl([o.id]);
    letzteFormel = { id: o.id, seite: seite.id };
    meldung(t('rechner.tafel.ok'));
  }

  // Öffnen: Eingabefeld bekommt den Fokus
  const oeffnenAlt = f.oeffnen;
  f.oeffnen = (opt = {}) => {
    const war = f.offen;
    oeffnenAlt(opt);
    if (!war) { schutz.geoeffnet(); aktualisiereFeldKnopf(); requestAnimationFrame(fokus); }
  };

  texte();

  registriereAktion({
    id: 'rechner',
    gruppe: 'darstellen',
    taste: 'N',
    einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
    ausfuehren: () => f.umschalten(),
    aktiv: () => f.offen,
  });
  k.an('rechner-fenster', (e) => {
    if (e && typeof e.offen === 'boolean') { if (e.offen) f.oeffnen(); else f.schliessen(); } else f.umschalten();
  });
  return f;
}
