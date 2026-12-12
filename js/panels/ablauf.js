// ablauf.js (Fenster) – Konstruktionsablauf abspielen: Schieberegler über die Schritte der Seite, Schrittknöpfe und
// automatisches Abspielen in drei Tempi. Gezeigt werden nur die ersten Objekte der Seite (reine Ansicht über
// setzeAblauf im Zeichner); das Dokument bleibt unverändert. Der Modus endet beim Schließen des Fensters, beim
// Seitenwechsel, sobald auf der Seite etwas geändert wird und sobald ein Werkzeug außer Hand, Laser, Zeigehand,
// Spotlight oder Lupe auf der Tafel aufsetzt.
//   einrichten(k)      Fenster und Aktion „ablauf“ (Gruppe Konstruieren) anlegen
//   ablaufZustand()    { offen, schritt, anzahl, sichtbar, laeuft, tempo } für Tests
import { fenster } from '../oberflaeche/fenster.js';
import { registriereAktion } from '../werkzeuge/register.js';
import { registriereSymbol, hatSymbol, symbol } from '../oberflaeche/symbole.js';
import { setzeAblauf, ablaufStand } from '../ansicht/zeichner.js';
import { schritte, anzahlBei, naechster, TEMPO } from '../kern/ablauf.js';
import { t } from '../i18n.js';
import { zustand } from '../zustand.js';

const SYM = {
  ablauf: '<path d="M4 18.5h16"/><circle cx="9" cy="18.5" r="2.2"/><path d="M8 5.5v8l7-4z"/>',
  'ablauf-anfang': '<path d="M7 6v12"/><path d="M18 6.5v11L9.5 12z"/>',
  'ablauf-zurueck': '<path d="M15.5 6.5v11L7 12z"/>',
  'ablauf-vor': '<path d="M8.5 6.5v11L17 12z"/>',
  'ablauf-ende': '<path d="M17 6v12"/><path d="M6 6.5v11l8.5-5.5z"/>',
  'ablauf-spielen': '<path d="M8 5.5v13l11-6.5z"/>',
  'ablauf-pause': '<path d="M8 5.5v13M16 5.5v13"/>',
};
for (const [n, f] of Object.entries(SYM)) if (!hatSymbol(n)) registriereSymbol(n, f);

let fen = null;
let teile = null;
let kk = null;
let schritt = 0;
let takt = 0;
let tempo = 'normal';
let eigen = false;          // true, während das Fenster selbst neu zeichnen lässt

const objekte = () => kk.seite().objekte;
const anzahl = () => schritte(objekte()).length;

export function ablaufZustand() {
  const st = ablaufStand();
  return { offen: !!fen && fen.offen, schritt, anzahl: kk ? anzahl() : 0, sichtbar: st ? st.n : null, laeuft: !!takt, tempo };
}

function wende() {
  const n = anzahl();
  schritt = Math.max(0, Math.min(n, schritt));
  // am Ende ist die Seite vollständig: kein Filter nötig
  setzeAblauf(schritt >= n ? null : { seite: kk.seite().id, n: anzahlBei(objekte(), schritt) });
  eigen = true;
  kk.plane('inhalt');
  kk.plane('aktiv');
  eigen = false;
  zeige();
}

function zeige() {
  if (!teile) return;
  const n = anzahl();
  teile.regler.max = String(n);
  teile.regler.value = String(schritt);
  teile.regler.disabled = n === 0;
  teile.regler.setAttribute('aria-valuetext', t('ablauf.stand', schritt, n));
  teile.stand.textContent = n === 0 ? t('ablauf.leer') : t('ablauf.stand', schritt, n);
  teile.anfang.disabled = teile.zurueck.disabled = n === 0 || schritt <= 0;
  teile.vor.disabled = teile.ende.disabled = n === 0 || schritt >= n;
  teile.spielen.disabled = n === 0;
  const laeuft = !!takt;
  teile.spielen.innerHTML = symbol(laeuft ? 'ablauf-pause' : 'ablauf-spielen') + '<span></span>';
  teile.spielen.querySelector('span').textContent = t(laeuft ? 'ablauf.pause' : 'ablauf.spielen');
  teile.spielen.setAttribute('aria-pressed', String(laeuft));
  for (const b of teile.tempi) b.setAttribute('aria-pressed', String(b.dataset.wert === tempo));
}

function halt() {
  if (takt) { clearInterval(takt); takt = 0; }
}

function spiele() {
  if (takt) { halt(); zeige(); return; }
  if (anzahl() === 0) return;
  if (schritt >= anzahl()) schritt = 0;
  wende();
  takt = setInterval(() => {
    schritt = naechster(schritt, anzahl(), 1);
    if (schritt >= anzahl()) halt();
    wende();
  }, TEMPO[tempo]);
  zeige();
}

function gehe(neu) {
  halt();
  schritt = neu;
  wende();
}

/// Modus beenden: alles wieder zeigen
function beende() {
  halt();
  if (ablaufStand()) {
    setzeAblauf(null);
    if (kk) { kk.plane('inhalt'); kk.plane('aktiv'); }
  }
  if (kk) schritt = anzahl();
  zeige();
}

function knopf(sym, schluessel, fn, name) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'knopf ablauf-knopf';
  b.innerHTML = symbol(sym);
  b.dataset.titel = schluessel;
  b.dataset.name = name;
  b.addEventListener('click', fn);
  return b;
}

function beschrifte() {
  if (!teile) return;
  for (const b of teile.wurzel.querySelectorAll('button[data-titel]')) { b.title = t(b.dataset.titel); b.setAttribute('aria-label', t(b.dataset.titel)); }
  teile.regler.setAttribute('aria-label', t('ablauf.regler'));
  teile.tempoGruppe.setAttribute('aria-label', t('ablauf.tempo'));
  teile.tempoTitel.textContent = t('ablauf.tempo');
  for (const b of teile.tempi) b.textContent = t('ablauf.tempo.' + b.dataset.wert);
  zeige();
}

function bau() {
  const wurzel = document.createElement('div');
  wurzel.className = 'ablauf';
  const stand = document.createElement('p');
  stand.className = 'ablauf-stand';
  stand.setAttribute('role', 'status');
  const regler = document.createElement('input');
  regler.type = 'range'; regler.min = '0'; regler.max = '0'; regler.step = '1';
  regler.className = 'ablauf-regler';
  regler.dataset.name = 'regler';
  regler.addEventListener('input', () => gehe(parseInt(regler.value, 10) || 0));
  const zeile = document.createElement('div');
  zeile.className = 'ablauf-zeile';
  const anfang = knopf('ablauf-anfang', 'ablauf.anfang', () => gehe(0), 'anfang');
  const zurueck = knopf('ablauf-zurueck', 'ablauf.zurueck', () => gehe(naechster(schritt, anzahl(), -1)), 'zurueck');
  const spielen = document.createElement('button');
  spielen.type = 'button';
  spielen.className = 'knopf ablauf-spielen';
  spielen.dataset.name = 'spielen';
  spielen.addEventListener('click', spiele);
  const vor = knopf('ablauf-vor', 'ablauf.vor', () => gehe(naechster(schritt, anzahl(), 1)), 'vor');
  const ende = knopf('ablauf-ende', 'ablauf.ende', () => gehe(anzahl()), 'ende');
  zeile.append(anfang, zurueck, spielen, vor, ende);
  const tempoGruppe = document.createElement('div');
  tempoGruppe.className = 'ablauf-tempo';
  tempoGruppe.setAttribute('role', 'group');
  const tempoTitel = document.createElement('span');
  tempoTitel.className = 'ablauf-tempo-titel';
  tempoGruppe.append(tempoTitel);
  const tempi = [];
  for (const w of ['langsam', 'normal', 'schnell']) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'knopf ablauf-tempo-knopf';
    b.dataset.wert = w;
    b.addEventListener('click', () => { tempo = w; if (takt) { halt(); spiele(); } zeige(); });
    tempi.push(b);
    tempoGruppe.append(b);
  }
  wurzel.append(stand, regler, zeile, tempoGruppe);
  teile = { wurzel, stand, regler, anfang, zurueck, spielen, vor, ende, tempoGruppe, tempoTitel, tempi };
  return wurzel;
}

let eingerichtet = false;

export function einrichten(k) {
  if (eingerichtet) return fen;
  eingerichtet = true;
  kk = k;
  fen = fenster({ id: 'ablauf', titel: 'ablauf.titel', inhalt: bau(), breite: 420, hoehe: 300, klasse: 'fenster-ablauf' });
  fen.beimSchliessen = beende;
  beschrifte();
  k.an('sprache', beschrifte);
  k.an('seite', () => { if (fen.offen) { halt(); setzeAblauf(null); schritt = anzahl(); zeige(); } });
  // wird auf der Seite gezeichnet oder geändert, endet der Modus: die Seite ist wieder vollständig zu sehen
  k.an('objekte', () => { if (!eigen && (ablaufStand() || takt)) beende(); else if (fen.offen && !ablaufStand()) { schritt = anzahl(); zeige(); } });
  // Während des Ablaufs darf nur gezeigt werden (Hand, Laser, Zeigehand, Spotlight, Lupe). Jedes andere Werkzeug
  // beendet den Modus schon beim Aufsetzen – sonst träfen Auswahl oder Radierer Objekte, die noch nicht zu sehen sind.
  const NUR_ZEIGEN = new Set(['hand', 'laser', 'zeigen', 'spotlight', 'lupe']);
  const flaeche = document.getElementById('flaeche');
  if (flaeche) {
    flaeche.addEventListener('pointerdown', () => {
      if (!ablaufStand() && !takt) return;
      if (!NUR_ZEIGEN.has(zustand.werkzeug)) beende();
    }, true);
  }
  // Dasselbe für die Tastatur (Alles auswählen, Entf, Einfügen, Werkzeugtasten …): jede Taste außerhalb des Fensters
  // und jeder Befehl mit Strg/⌘ beendet den Modus, bevor er wirkt. Frei bleiben die Tasten der Zeigewerkzeuge.
  const FREIE_TASTEN = new Set(['x', 'h', 's', 'Shift', 'Control', 'Meta', 'Alt', 'Tab']);
  window.addEventListener('keydown', (e) => {
    if (!ablaufStand() && !takt) return;
    const befehl = e.ctrlKey || e.metaKey;
    const imFenster = fen.el.contains(e.target);
    if (!befehl && (imFenster || FREIE_TASTEN.has(e.key))) return;
    if (befehl && ['Control', 'Meta', 'Shift', 'Alt'].includes(e.key)) return;
    beende();
  }, true);
  registriereAktion({
    id: 'ablauf', gruppe: 'konstruieren', symbol: 'ablauf', einfach: false,
    ausfuehren: () => {
      if (fen.offen) { fen.schliessen(); return; }
      fen.oeffnen();
      schritt = anzahl();
      zeige();
    },
    aktiv: () => !!fen && fen.offen,
  });
  // ein offen gemerktes Fenster beginnt ohne Filter am Ende
  if (fen.offen) { schritt = anzahl(); zeige(); }
  return fen;
}
