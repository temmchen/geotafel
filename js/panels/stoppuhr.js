// stoppuhr.js (Fenster) – Stoppuhr und Countdown, groß einblendbar (Knopf „Groß“ füllt fast die ganze Tafel).
// Countdown: Zeit mit Schnellwahl (1, 2, 5, 10, 15 min) und ±1 min / ±10 s einstellen, Start/Pause, Zurück.
// Am Ende: kurzer Ton über WebAudio (drei Pieptöne) und Blinken der Anzeige; bei reduzierter Bewegung (prefers-
// reduced-motion) ohne Blinken, stattdessen dauerhaft invertierte Anzeige und die Meldung „Zeit ist um“.
// Die Uhr rechnet mit Zeitstempeln (nicht mit Zählen) und läuft auch bei geschlossenem Fenster weiter; dann
// erscheint am Ende eine Meldung. Rechnungen: js/kern/praesentieren.js.
//   einrichten(k)            Fenster und Aktion „stoppuhr“ anlegen (einmalig)
//   uhrZustand()             Kopie des Zustands für Tests { modus, ziel, laeuft, sekunden, signale, abgelaufen }
//   uhrSetze({ modus?, ziel? })  setzt Modus und Ziel (ms) – für Tests und Vorgaben
import { fenster } from '../oberflaeche/fenster.js';
import { symbol } from '../oberflaeche/symbole.js';
import { registriereAktion } from '../werkzeuge/register.js';
import { meldung } from '../oberflaeche/meldung.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import {
  neueUhr, startUhr, pausiereUhr, zuruecksetzenUhr, setzeZiel, aendereZiel, anzeigeSekunden, formatiereSekunden,
  istAbgelaufen,
} from '../kern/praesentieren.js';

const SCHLUESSEL = 'geotafel.stoppuhr';
const SCHNELL = [1, 2, 5, 10, 15];       // Minuten
const TAKT_MS = 200;

const uhr = neueUhr('zeit', 300000);
let signale = 0;                         // Zahl der gegebenen Signale (für Tests)
let fen = null;
let teile = null;
let takt = 0;
let ton = null;                          // AudioContext, beim ersten Start (Benutzerhandlung) angelegt
let kk = null;

const jetzt = () => performance.now();
const reduziert = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function uhrZustand() {
  const t = jetzt();
  return {
    modus: uhr.modus, ziel: uhr.ziel, laeuft: uhr.laeuft, sekunden: anzeigeSekunden(uhr, t), signale,
    abgelaufen: istAbgelaufen(uhr, t), signal: uhr.signal,
  };
}

export function uhrSetze(o = {}) {
  if (o.modus === 'zeit' || o.modus === 'stopp') uhr.modus = o.modus;
  if (Number.isFinite(o.ziel)) setzeZiel(uhr, o.ziel);
  zuruecksetzenUhr(uhr);
  merken();
  aktualisiere();
}

function merken() {
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify({ modus: uhr.modus, ziel: uhr.ziel })); } catch (e) { /* voll */ }
}

function laden() {
  try {
    const d = JSON.parse(localStorage.getItem(SCHLUESSEL) || 'null');
    if (d && (d.modus === 'zeit' || d.modus === 'stopp')) uhr.modus = d.modus;
    if (d && Number.isFinite(d.ziel)) setzeZiel(uhr, d.ziel);
  } catch (e) { /* ungültig */ }
}

// ---------- Signal ----------

function tonBereit() {
  if (ton) { if (ton.state === 'suspended' && ton.resume) ton.resume().catch(() => {}); return; }
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return;
  try { ton = new AC(); } catch (e) { ton = null; }
}

/// drei kurze Pieptöne
function piepe() {
  if (!ton) return;
  try {
    const t0 = ton.currentTime + 0.02;
    for (let i = 0; i < 3; i++) {
      const o = ton.createOscillator(), g = ton.createGain();
      o.type = 'sine';
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t0 + i * 0.4);
      g.gain.exponentialRampToValueAtTime(0.35, t0 + i * 0.4 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.4 + 0.28);
      o.connect(g);
      g.connect(ton.destination);
      o.start(t0 + i * 0.4);
      o.stop(t0 + i * 0.4 + 0.32);
    }
  } catch (e) { /* kein Ton möglich */ }
}

function signal() {
  uhr.signal = true;
  signale++;
  piepe();
  if (!fen || !fen.offen) meldung(kk.t('stoppuhr.ende'));
}

// ---------- Takt und Anzeige ----------

function tick() {
  const t = jetzt();
  if (uhr.laeuft && istAbgelaufen(uhr, t)) {
    pausiereUhr(uhr, t);
    uhr.summe = uhr.ziel;
    if (!uhr.signal) signal();
  }
  aktualisiere();
  if (!uhr.laeuft) { clearInterval(takt); takt = 0; }
}

function starteTakt() {
  if (!takt) takt = setInterval(tick, TAKT_MS);
}

function aktualisiere() {
  if (!teile) return;
  const t = jetzt();
  const s = anzeigeSekunden(uhr, t);
  const text = formatiereSekunden(s);
  if (teile.zeit.textContent !== text) teile.zeit.textContent = text;
  teile.zeit.classList.toggle('ende', !!uhr.signal);
  teile.zeit.classList.toggle('blinkt', !!uhr.signal && !reduziert());
  teile.status.textContent = uhr.signal ? kk.t('stoppuhr.ende') : '';
  const sz = uhr.laeuft ? 'pause' : 'start';
  if (teile.startZustand !== sz) {
    teile.startZustand = sz;
    teile.start.innerHTML = symbol('stoppuhr-' + sz) + `<span class="stoppuhr-text">${kk.t('stoppuhr.' + sz)}</span>`;
    teile.start.setAttribute('aria-label', kk.t('stoppuhr.' + sz));
  }
  teile.modi.zeit.setAttribute('aria-pressed', uhr.modus === 'zeit' ? 'true' : 'false');
  teile.modi.stopp.setAttribute('aria-pressed', uhr.modus === 'stopp' ? 'true' : 'false');
  teile.einstellung.hidden = uhr.modus !== 'zeit';
  for (const [min, b] of teile.schnell) b.setAttribute('aria-pressed', uhr.ziel === min * 60000 ? 'true' : 'false');
}

// ---------- Aufbau ----------

/// kurz: Schlüssel eines kürzeren sichtbaren Textes (die Beschriftung für Hilfsmittel bleibt der lange Text)
function knopf(sym, schluessel, fn, klasse = '', kurz = '') {
  const b = document.createElement('button');
  if (kurz) b.dataset.sttKurz = kurz;
  b.type = 'button';
  b.className = 'knopf stoppuhr-knopf' + (klasse ? ' ' + klasse : '');
  b.dataset.stt = schluessel;
  b.innerHTML = (sym ? symbol(sym) : '') + `<span class="stoppuhr-text"></span>`;
  b.addEventListener('click', fn);
  return b;
}

function beschrifte() {
  if (!teile) return;
  for (const el of teile.wurzel.querySelectorAll('[data-stt]')) {
    if (el === teile.start) continue;
    const s = kk.t(el.dataset.stt);
    const txt = el.querySelector('.stoppuhr-text');
    if (txt) txt.textContent = el.dataset.sttKurz ? kk.t(el.dataset.sttKurz) : s;
    el.setAttribute('aria-label', s);
  }
  for (const [min, b] of teile.schnell) {
    const s = kk.t('stoppuhr.min', min);
    b.querySelector('.stoppuhr-text').textContent = s;
    b.setAttribute('aria-label', s);
  }
  teile.zeit.setAttribute('aria-label', kk.t('stoppuhr.zeit'));
  teile.gross.querySelector('.stoppuhr-text').textContent = kk.t(teile.wurzel.closest('.fenster').classList.contains('stoppuhr-gross') ? 'stoppuhr.klein' : 'stoppuhr.gross');
  teile.startZustand = '';
  aktualisiere();
}

function bau(k) {
  const wurzel = document.createElement('div');
  wurzel.className = 'stoppuhr';

  const zeit = document.createElement('div');
  zeit.className = 'stoppuhr-zeit';
  zeit.setAttribute('role', 'timer');
  zeit.textContent = '00:00';
  const status = document.createElement('div');
  status.className = 'stoppuhr-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  const modi = {
    zeit: knopf('stoppuhr', 'stoppuhr.countdown', () => wechsle('zeit')),
    stopp: knopf('stoppuhr', 'stoppuhr.stopp', () => wechsle('stopp')),
  };
  const modiZeile = document.createElement('div');
  modiZeile.className = 'stoppuhr-zeile stoppuhr-modi';
  modiZeile.setAttribute('role', 'group');
  modiZeile.append(modi.zeit, modi.stopp);

  const einstellung = document.createElement('div');
  einstellung.className = 'stoppuhr-einstellung';
  const schnellZeile = document.createElement('div');
  schnellZeile.className = 'stoppuhr-zeile';
  schnellZeile.setAttribute('role', 'group');
  const schnell = SCHNELL.map((min) => [min, knopf('', 'stoppuhr.min', () => { setzeZiel(uhr, min * 60000); zuruecksetzenUhr(uhr); merken(); aktualisiere(); }, 'stoppuhr-schnell')]);
  schnellZeile.append(...schnell.map((x) => x[1]));
  const feinZeile = document.createElement('div');
  feinZeile.className = 'stoppuhr-zeile';
  feinZeile.setAttribute('role', 'group');
  const fein = (sym, schluessel, delta, kurz) => knopf(sym, schluessel, () => { aendereZiel(uhr, delta); zuruecksetzenUhr(uhr); merken(); aktualisiere(); }, '', kurz);
  feinZeile.append(
    fein('minus', 'stoppuhr.minus1', -60000, 'stoppuhr.eine'), fein('plus', 'stoppuhr.plus1', 60000, 'stoppuhr.eine'),
    fein('minus', 'stoppuhr.minus10', -10000, 'stoppuhr.zehn'), fein('plus', 'stoppuhr.plus10', 10000, 'stoppuhr.zehn'),
  );
  einstellung.append(schnellZeile, feinZeile);

  const start = knopf('stoppuhr-start', 'stoppuhr.start', () => {
    tonBereit();
    const t = jetzt();
    if (uhr.laeuft) pausiereUhr(uhr, t);
    else { startUhr(uhr, t); starteTakt(); }
    aktualisiere();
  }, 'haupt stoppuhr-start');
  const zurueck = knopf('rueck', 'stoppuhr.zurueck', () => { zuruecksetzenUhr(uhr); aktualisiere(); });
  const gross = knopf('vollbild', 'stoppuhr.gross', () => {
    const f = wurzel.closest('.fenster');
    f.classList.toggle('stoppuhr-gross');
    beschrifte();
  });
  const steuerung = document.createElement('div');
  steuerung.className = 'stoppuhr-zeile stoppuhr-steuerung';
  steuerung.append(start, zurueck, gross);

  wurzel.append(zeit, status, modiZeile, einstellung, steuerung);
  teile = { wurzel, zeit, status, modi, einstellung, schnell, start, gross };
  return wurzel;
}

function wechsle(modus) {
  if (uhr.modus === modus) return;
  uhr.modus = modus;
  zuruecksetzenUhr(uhr);
  merken();
  aktualisiere();
}

let eingerichtet = false;

export function einrichten(k) {
  if (eingerichtet || typeof document === 'undefined') return;
  eingerichtet = true;
  kk = k;
  laden();
  const inhalt = bau(k);
  fen = fenster({ id: 'stoppuhr', titel: 'stoppuhr.titel', inhalt, breite: 440, hoehe: 560, klasse: 'fenster-stoppuhr' });
  schuetzeKnoepfe(inhalt);
  beschrifte();
  k.an('sprache', beschrifte);
  registriereAktion({
    id: 'stoppuhr',
    gruppe: 'praesentieren',
    symbol: 'stoppuhr',
    einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
    ausfuehren: () => { fen.umschalten(); if (fen.offen) beschrifte(); },
    aktiv: () => !!fen && fen.offen,
  });
  if (fen.offen && uhr.laeuft) starteTakt();
  return fen;
}

export function stoppuhrFenster() { return fen; }
