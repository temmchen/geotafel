// schaltung.js (Panel) – Fenster „Schaltung eingeben“: Ausdruck mit Reihe „+“, Parallel „||“ und Klammern oder
// Bauteilliste mit Knöpfen (R, L, C; in Reihe, parallel zum letzten Bauteil, parallel zu allem), Werte und Einheiten,
// Frequenz, Quelle. Das Ergebnis erscheint sofort (Z, I, φ, P, Q, S, cos φ, Hinweis auf Resonanz, auf Wunsch der
// ganze Rechenweg); „Einfügen“ legt Zeigerdiagramm(e) und Rechenweg als normale Objekte auf die Tafel (ein
// Rückgängig-Schritt), „Übernehmen“ ersetzt beim erneuten Bearbeiten den früheren Satz.
//   oeffneSchaltung(k, { def?, kennung? })     def = gespeicherte Eingaben (satzDef), kennung = zu ersetzender Satz
//   schaltungOffen()
import { t, beiSprachwechsel, uebersetze } from '../i18n.js';
import { fenster } from '../oberflaeche/fenster.js';
import { symbol } from '../oberflaeche/symbole.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import { liesZahl } from '../kern/zahlformat.js';
import { GRAD } from '../kern/komplex.js';
import { vorbereiteLatex, katexOptionen, ladeKatex } from '../kern/formelsatz.js';
import {
  liesAusdruck, bauteileVon, fuegeHinzu, entferneLetztes, rechne, EINHEITEN, STANDARD_EINHEIT, STANDARD_WERT, TYPEN,
} from '../kern/schaltung.js';
import { rechenweg, blockLatex, komplexLatex, polarLatex, zahlLatex } from '../kern/schaltung-rechenweg.js';
import { schaltungSatz } from '../kern/schaltung-objekte.js';
import { formelBereit } from '../ansicht/zeichner-formel.js';
import { zahlText } from './zeiger-eingabe.js';
import { fuegeSatzEin, platziereFenster } from './schaltung-einfuegen.js';

const AUSDRUCK_START = 'R1 + L1 + C1';
const GESPEICHERT = 'geotafel.schaltung.letzte';

let fen = null;
let teile = null;
let kontext = null;
let auftrag = { kennung: null };
let bauteilWerte = {};          // Name → { wert (Text), einheit }

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}

/// Knopf mit Symbol und Beschriftung (Sprachschlüssel); aria-label und Kurzinfo folgen dem Sprachwechsel
function knopf(klasse, sym, schluessel, fn) {
  const b = el('button', klasse);
  b.type = 'button';
  b.innerHTML = symbol(sym) + `<span data-t="${schluessel}"></span>`;
  b.dataset.tTitel = schluessel;
  if (fn) b.addEventListener('click', fn);
  return b;
}

function feld(schluessel, eingabe, nachsatz = null, klasse = '') {
  const z = el('label', 'sch-feld' + (klasse ? ' ' + klasse : ''));
  const n = el('span', 'sch-feldname');
  n.dataset.t = schluessel;
  z.append(n, eingabe);
  if (nachsatz) z.append(nachsatz);
  return z;
}

function zahlEingabe(name) {
  const i = el('input', 'sch-zahl');
  i.type = 'text';
  i.name = name;
  i.inputMode = 'decimal';
  for (const [a, w] of [['autocomplete', 'off'], ['autocorrect', 'off'], ['autocapitalize', 'off'], ['spellcheck', 'false']]) i.setAttribute(a, w);
  return i;
}

function wahl(name, werte) {
  const s = el('select', 'sch-wahl');
  s.name = name;
  for (const [wert, schluessel] of werte) {
    const o = el('option');
    o.value = wert;
    o.dataset.t = schluessel;
    s.appendChild(o);
  }
  return s;
}

function schalter(name, schluessel) {
  const z = el('label', 'sch-schalter');
  const c = el('input');
  c.type = 'checkbox';
  c.name = name;
  const s = el('span');
  s.dataset.t = schluessel;
  z.append(c, s);
  return { zeile: z, eingabe: c };
}

// MARK: Aufbau

function baue(k) {
  const inhalt = el('form', 'sch-dialog');
  inhalt.noValidate = true;
  const t0 = {};

  // Ausdruck
  const ausdruck = el('input', 'sch-ausdruck');
  ausdruck.type = 'text';
  ausdruck.name = 'ausdruck';
  ausdruck.dataset.tPlatz = 'schaltung.ausdruck.platz';
  for (const [a, w] of [['autocomplete', 'off'], ['autocorrect', 'off'], ['autocapitalize', 'off'], ['spellcheck', 'false'], ['enterkeyhint', 'done']]) ausdruck.setAttribute(a, w);
  ausdruck.setAttribute('aria-describedby', 'sch-ausdruck-hinweis');
  const ausdruckZeile = feld('schaltung.ausdruck', ausdruck, null, 'sch-feld-breit');
  const hinweis = el('p', 'sch-hinweis');
  hinweis.id = 'sch-ausdruck-hinweis';
  hinweis.dataset.t = 'schaltung.ausdruck.hinweis';
  t0.ausdruck = ausdruck;

  // Bauteilknöpfe
  const typen = el('div', 'sch-knopfreihe');
  typen.setAttribute('role', 'group');
  typen.dataset.tAria = 'schaltung.hinzu';
  for (const typ of TYPEN) typen.appendChild(knopf('sch-knopf sch-typ sch-typ-' + typ.toLowerCase(), 'sch' + typ, 'schaltung.hinzu.' + typ, () => hinzu(typ)));
  const art = el('div', 'sch-knopfreihe sch-art');
  art.setAttribute('role', 'radiogroup');
  art.dataset.tAria = 'schaltung.art';
  t0.artKnoepfe = [];
  for (const [wert, sym] of [['reihe', 'schReihe'], ['parallelLetztes', 'schParallelLetztes'], ['parallelAlles', 'schParallelAlle']]) {
    const b = knopf('sch-knopf sch-art-knopf', sym, 'schaltung.art.' + wert, () => setzeArt(wert));
    b.setAttribute('role', 'radio');
    b.dataset.wert = wert;
    art.appendChild(b);
    t0.artKnoepfe.push(b);
  }
  const werkzeuge = el('div', 'sch-knopfreihe');
  werkzeuge.append(
    knopf('sch-knopf', 'schZurueck', 'schaltung.entfernen', () => { t0.ausdruck.value = entferneLetztes(t0.ausdruck.value); aenderung(); }),
    knopf('sch-knopf', 'schLeeren', 'schaltung.leeren', () => { t0.ausdruck.value = ''; bauteilWerte = {}; aenderung(); }),
  );
  const listeKopf = el('p', 'sch-hinweis');
  listeKopf.dataset.t = 'schaltung.liste.hinweis';

  // Werte der Bauteile
  const tabelle = el('div', 'sch-bauteile');
  tabelle.setAttribute('role', 'group');
  tabelle.dataset.tAria = 'schaltung.bauteile';
  t0.tabelle = tabelle;

  // Quelle und Frequenz
  const quellArt = wahl('quelle', [['spannung', 'schaltung.quelle.spannung'], ['strom', 'schaltung.quelle.strom']]);
  const betrag = zahlEingabe('betrag');
  const betragEinheit = el('span', 'sch-einheit');
  const winkel = zahlEingabe('winkel');
  const f = zahlEingabe('f');
  const quelle = el('div', 'sch-gruppe sch-quelle');
  quelle.append(
    feld('schaltung.quelle', quellArt),
    feld('schaltung.quelle.betrag', betrag, betragEinheit),
    feld('schaltung.quelle.winkel', winkel, Object.assign(el('span', 'sch-einheit'), { textContent: '°' })),
    feld('schaltung.frequenz', f, Object.assign(el('span', 'sch-einheit'), { textContent: 'Hz' })),
  );
  t0.quellArt = quellArt; t0.betrag = betrag; t0.betragEinheit = betragEinheit; t0.winkel = winkel; t0.f = f;

  // Darstellung
  const bezug = wahl('bezug', [['auto', 'schaltung.bezug.auto'], ['spannung', 'schaltung.bezug.spannung'], ['strom', 'schaltung.bezug.strom']]);
  const mitRechenweg = schalter('rechenweg', 'schaltung.mitRechenweg');
  const mitWerten = schalter('werte', 'schaltung.mitWerten');
  const optionen = el('div', 'sch-gruppe sch-optionen');
  optionen.append(feld('schaltung.bezug', bezug), mitRechenweg.zeile, mitWerten.zeile);
  t0.bezug = bezug; t0.mitRechenweg = mitRechenweg.eingabe; t0.mitWerten = mitWerten.eingabe;

  // Ergebnis
  const meldungEl = el('p', 'sch-meldung');
  meldungEl.setAttribute('role', 'status');
  const ergebnis = el('div', 'sch-ergebnis');
  ergebnis.setAttribute('aria-live', 'polite');
  const ergKopf = el('h3');
  ergKopf.dataset.t = 'schaltung.ergebnis';
  const ergListe = el('ul', 'sch-ergliste');
  const hinweisErg = el('p', 'sch-hinweis sch-art-hinweis');
  const rw = el('details', 'sch-rw');
  const rwKopf = el('summary');
  rwKopf.dataset.t = 'schaltung.rechenwegAnzeigen';
  const rwInhalt = el('div', 'sch-rw-inhalt');
  rw.append(rwKopf, rwInhalt);
  ergebnis.append(ergKopf, ergListe, hinweisErg, rw);
  Object.assign(t0, { meldung: meldungEl, ergebnis, ergListe, hinweisErg, rw, rwInhalt });

  // Fuß
  const fuss = el('div', 'sch-fuss');
  const nein = knopf('sch-knopf sch-aktion', 'schliessen', 'schaltung.schliessen', () => fen.schliessen());
  const ja = knopf('sch-knopf sch-aktion sch-ja', 'haken', 'schaltung.einfuegen');
  ja.type = 'submit';
  fuss.append(nein, ja);
  t0.ja = ja;

  inhalt.append(
    ausdruckZeile, hinweis,
    typen, art, werkzeuge, listeKopf,
    tabelle, quelle, optionen, meldungEl, ergebnis, fuss,
  );
  inhalt.addEventListener('submit', (e) => { e.preventDefault(); uebernimm(); });
  schuetzeKnoepfe(inhalt);

  // Eingaben → neu rechnen
  // Ereignis nicht als Argument durchreichen (sonst gälte es als „nur Werte“ und neue Bauteile bekämen kein Feld)
  ausdruck.addEventListener('input', () => aenderung());
  for (const e of [quellArt, betrag, winkel, f, bezug, mitRechenweg.eingabe, mitWerten.eingabe]) {
    e.addEventListener('input', () => aenderung());
    e.addEventListener('change', () => aenderung());
  }
  rw.addEventListener('toggle', () => { if (rw.open) zeigeRechenweg(); });

  fen = fenster({ id: 'schaltung', titel: 'schaltung.titel', inhalt, breite: 500, hoehe: 620, klasse: 'fenster-schaltung' });
  beiSprachwechsel(() => { uebersetze(fen.el); setzeEinheitenTexte(); texteAktualisieren(); });
  teile = t0;
  teile.k = k;
}

// MARK: Zustand

let art = 'reihe';
function setzeArt(wert) {
  art = wert;
  for (const b of teile.artKnoepfe) {
    const an = b.dataset.wert === wert;
    b.setAttribute('aria-checked', String(an));
    b.classList.toggle('gewaehlt', an);
  }
}

function hinzu(typ) {
  const neu = fuegeHinzu(teile.ausdruck.value, typ, art);
  teile.ausdruck.value = neu;
  aenderung();
  try { teile.ausdruck.focus({ preventScroll: true }); } catch (e) { teile.ausdruck.focus(); }
}

/// zeigt Wert und Einheit der Bauteile des Ausdrucks (vorhandene Eingaben bleiben erhalten)
function baueBauteilZeilen(baum) {
  const tab = teile.tabelle;
  tab.textContent = '';
  teile.eingaben = {};
  const liste = baum ? bauteileVon(baum) : [];
  tab.hidden = !liste.length;
  for (const b of liste) {
    const alt = bauteilWerte[b.name];
    const spec = alt || { wert: zahlText(STANDARD_WERT[b.typ]), einheit: STANDARD_EINHEIT[b.typ] };
    bauteilWerte[b.name] = spec;
    const zeile = el('div', 'sch-bauteil sch-bauteil-' + b.typ.toLowerCase());
    zeile.dataset.name = b.name;
    const name = el('span', 'sch-bauteilname');
    setzeName(name, b.name);
    const wert = zahlEingabe('wert-' + b.name);
    wert.value = spec.wert;
    wert.setAttribute('aria-label', t('schaltung.wertVon', b.name));
    const einheit = el('select', 'sch-wahl sch-einheitwahl');
    einheit.name = 'einheit-' + b.name;
    einheit.setAttribute('aria-label', t('schaltung.einheitVon', b.name));
    for (const e of EINHEITEN[b.typ]) {
      const o = el('option');
      o.value = e;
      o.textContent = e === 'Ω' && b.typ !== 'R' ? `Ω (X${b.typ === 'L' ? 'L' : 'C'})` : e;
      einheit.appendChild(o);
    }
    einheit.value = EINHEITEN[b.typ].includes(spec.einheit) ? spec.einheit : STANDARD_EINHEIT[b.typ];
    spec.einheit = einheit.value;
    wert.addEventListener('input', () => { spec.wert = wert.value; aenderung(true); });
    einheit.addEventListener('change', () => { spec.einheit = einheit.value; aenderung(true); });
    zeile.append(name, wert, einheit);
    tab.appendChild(zeile);
    teile.eingaben[b.name] = { wert, einheit };
  }
}

/// Bauteilname im Formelsatz: R_1 mit tiefgestelltem Index
function setzeName(zielEl, name) {
  const i = el('i');
  i.textContent = name[0];
  zielEl.appendChild(i);
  if (name.length > 1) {
    const s = el('sub');
    s.textContent = name.slice(1);
    zielEl.appendChild(s);
  }
}

function setzeEinheitenTexte() {
  const spannung = teile.quellArt.value === 'spannung';
  teile.betragEinheit.textContent = spannung ? 'V' : 'A';
}

function texteAktualisieren() {
  for (const b of teile.tabelle.querySelectorAll('.sch-bauteil')) {
    const name = b.dataset.name;
    b.querySelector('input').setAttribute('aria-label', t('schaltung.wertVon', name));
    b.querySelector('select').setAttribute('aria-label', t('schaltung.einheitVon', name));
  }
  rechneNeu();
}

/// liest alle Felder zur Beschreibung der Schaltung; leere Zahlenfelder bleiben leer
function liesDef() {
  const z = (e) => (e.value.trim() === '' ? '' : liesZahl(e.value));
  const baum = liesAusdruck(teile.ausdruck.value);
  const b = {};
  if (baum.baum) {
    for (const x of bauteileVon(baum.baum)) {
      const spec = bauteilWerte[x.name];
      if (spec) b[x.name] = { wert: spec.wert.trim() === '' ? '' : liesZahl(spec.wert), einheit: spec.einheit };
    }
  }
  return {
    ausdruck: teile.ausdruck.value.trim(),
    bauteile: b,
    f: z(teile.f),
    quelle: { art: teile.quellArt.value, betrag: z(teile.betrag), winkel: teile.winkel.value.trim() === '' ? 0 : liesZahl(teile.winkel.value) },
  };
}

let geplant = false;
let letzterAusdruck = null;
/// nur Werte geändert (kein neuer Ausdruck): Zeilen bleiben bestehen und behalten den Fokus
function aenderung(nurWerte = false) {
  nurWerte = nurWerte === true;
  setzeEinheitenTexte();
  if (!nurWerte) {
    const baum = liesAusdruck(teile.ausdruck.value);
    const schluessel = baum.baum ? bauteileVon(baum.baum).map((x) => x.name).join(',') : '#';
    if (schluessel !== letzterAusdruck) { letzterAusdruck = schluessel; baueBauteilZeilen(baum.baum || null); }
  }
  if (geplant) return;
  geplant = true;
  requestAnimationFrame(() => { geplant = false; rechneNeu(); });
}

// MARK: Ergebnis

let aktuell = null;       // { erg, def } der letzten fehlerfreien Rechnung

function setzeFormelHtml(ziel, latex) {
  ladeKatex().then((katex) => {
    try { ziel.innerHTML = katex.renderToString(vorbereiteLatex(latex), katexOptionen({ throwOnError: false, displayMode: false })); }
    catch (e) { ziel.textContent = latex; }
  }, () => { ziel.textContent = latex; });
}

function rechneNeu() {
  if (!teile || !fen) return;
  const d = liesDef();
  const e = rechne(d);
  teile.ergListe.textContent = '';
  teile.hinweisErg.textContent = '';
  if (e.fehler) {
    aktuell = null;
    const leer = e.fehler === 'schaltung.fehler.leer';
    teile.meldung.textContent = leer ? t('schaltung.fehler.leer') : t(e.fehler, ...(e.werte || []));
    teile.meldung.classList.toggle('fehler', !leer);
    teile.ausdruck.setAttribute('aria-invalid', String(/\.(zeichen|operand|bauteil|doppelt|klammerZu|klammerAuf|operator)$/.test(e.fehler)));
    teile.ja.disabled = true;
    teile.ergebnis.hidden = true;
    return;
  }
  teile.ausdruck.removeAttribute('aria-invalid');
  teile.meldung.textContent = '';
  teile.meldung.classList.remove('fehler');
  teile.ja.disabled = false;
  teile.ergebnis.hidden = false;
  aktuell = { erg: e, def: d };
  const zeilen = [
    `\\underline{Z} = ${komplexLatex(e.Z, '\\Omega')} = ${polarLatex(e.Z, '\\Omega')}`,
    e.quelle.art === 'spannung'
      ? `\\underline{I} = ${polarLatex(e.I, 'A')}`
      : `\\underline{U} = ${polarLatex(e.U, 'V')}`,
    `\\varphi = ${zahlLatex(e.phi / GRAD)}^{\\circ}\\qquad \\cos\\varphi = ${zahlLatex(e.cosPhi)}`,
    `P = ${zahlLatex(e.P)}\\,\\mathrm{W}\\quad Q = ${zahlLatex(e.Q)}\\,\\mathrm{var}\\quad S = ${zahlLatex(e.Sb)}\\,\\mathrm{VA}`,
  ];
  for (const l of zeilen) {
    const li = el('li');
    teile.ergListe.appendChild(li);
    setzeFormelHtml(li, l);
  }
  const hinweisSchluessel = e.resonanz ? (e.wurzel.art === 'parallel' ? 'schaltung.hinweis.resonanzParallel' : 'schaltung.hinweis.resonanzReihe') : 'schaltung.hinweis.' + e.art;
  teile.hinweisErg.textContent = t(hinweisSchluessel);
  if (teile.rw.open) zeigeRechenweg();
}

function zeigeRechenweg() {
  if (!aktuell) return;
  const abschnitte = rechenweg(aktuell.erg);
  teile.rwInhalt.textContent = '';
  for (const a of abschnitte) {
    const kopf = el('h4', null, t(a.titel, ...(a.args || [])));
    const block = el('div', 'sch-rw-block');
    teile.rwInhalt.append(kopf, block);
    setzeFormelHtml(block, blockLatex(a));
    if (a.hinweis) teile.rwInhalt.appendChild(el('p', 'sch-hinweis', t(a.hinweis)));
  }
}

// MARK: Einfügen

async function uebernimm() {
  if (!aktuell) { rechneNeu(); if (!aktuell) return; }
  const { erg } = aktuell;
  const k = kontext;
  const opt = {
    t,
    bezug: teile.bezug.value,
    werte: teile.mitWerten.checked,
    rechenweg: teile.mitRechenweg.checked,
    breite: 260,
    messe: async (latex) => { const l = await formelBereit(latex); return { b: l.b, h: l.h }; },
  };
  teile.ja.disabled = true;
  try {
    const satz = await schaltungSatz(erg, opt);
    sichere(aktuell.def, opt);
    fuegeSatzEin(k, satz, { kennung: auftrag.kennung });
    auftrag.kennung = null;
    fen.schliessen();
  } finally {
    teile.ja.disabled = !aktuell;
  }
}

function sichere(def, opt) {
  try { localStorage.setItem(GESPEICHERT, JSON.stringify({ f: def.f, quelle: def.quelle, bezug: opt.bezug, rechenweg: opt.rechenweg, werte: opt.werte })); } catch (e) { /* gesperrt */ }
}

function liesGespeichert() {
  try { return JSON.parse(localStorage.getItem(GESPEICHERT) || '{}') || {}; } catch (e) { return {}; }
}

// MARK: Öffnen

export function oeffneSchaltung(k, opt = {}) {
  kontext = k;
  if (!fen) baue(k);
  auftrag = { kennung: opt.kennung || null };
  const vorher = liesGespeichert();
  const d = opt.def || null;
  bauteilWerte = {};
  if (d) {
    for (const [name, spec] of Object.entries(d.bauteile || {})) bauteilWerte[name] = { wert: zahlText(Number(spec.wert)), einheit: spec.einheit };
    teile.ausdruck.value = d.ausdruck || '';
  } else {
    teile.ausdruck.value = AUSDRUCK_START;
  }
  const q = d ? d.quelle : (vorher.quelle || { art: 'spannung', betrag: 230, winkel: 0 });
  teile.quellArt.value = q.art === 'strom' ? 'strom' : 'spannung';
  teile.betrag.value = zahlText(Number(q.betrag));
  teile.winkel.value = zahlText(Number(q.winkel || 0)) || '0';
  teile.f.value = zahlText(Number(d ? d.f : (vorher.f || 50)));
  teile.bezug.value = (d && d.bezug) || vorher.bezug || 'auto';
  teile.mitRechenweg.checked = d ? d.rechenweg !== false : vorher.rechenweg !== false;
  teile.mitWerten.checked = d ? d.werte !== false : vorher.werte !== false;
  setzeArt(art);
  letzterAusdruck = null;
  const ersetzen = !!auftrag.kennung;
  const ja = teile.ja;
  ja.querySelector('span').dataset.t = ersetzen ? 'schaltung.uebernehmen' : 'schaltung.einfuegen';
  ja.dataset.tTitel = ersetzen ? 'schaltung.uebernehmen' : 'schaltung.einfuegen';
  aenderung();
  uebersetze(fen.el);
  fen.oeffnen();
  platziereFenster(fen);
}

export function schaltungOffen() { return !!(fen && fen.offen); }

/// Werte lesen (für Prüfläufe): letzte fehlerfreie Rechnung
export function letzteRechnung() { return aktuell; }
