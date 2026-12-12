// vorlagen-uebersicht.js (Panel) – Fenster „Vorlagen“: große Kacheln (Vorschaubild und Name) für alle Vorlagen der
// Elektrotechnik (Drehstrom, R/L/C, Reihen- und Parallelschaltungen, Dreiecke, Kompensation) und „Schaltung eingeben“.
// Tippen auf eine Kachel öffnet den Vorlagen-Assistenten mit den Werten der Kachel; mit „Sofort einfügen“ landet die
// Vorlage mit Standardwerten direkt auf der Tafel. Das Ergebnis besteht aus normalen Zeigern (Ströme rot, Spannungen
// blau) und ist mit Doppeltipp auf Ergebnistext oder Legende änderbar (kleines Fenster „Vorlage ändern“, ersetzt in
// einem Schritt).
//   oeffneVorlagen(k), vorlagenOffen(), fuegeVorlageEin(k, kachel), aendereVorlage(k, { kennung, def })
import { t, beiSprachwechsel, uebersetze } from '../i18n.js';
import { fenster } from '../oberflaeche/fenster.js';
import { symbol } from '../oberflaeche/symbole.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import { liesZahl } from '../kern/zahlformat.js';
import { GRUPPEN, kachelZeiger, vorschauSvg } from '../kern/vorlagen-uebersicht.js';
import { FELDER, vorlage, standardWerte, berechne, vorlageObjekte, ergebnisText } from '../kern/zeiger-vorlagen.js';
import { markiereSatz } from '../kern/satz.js';
import { zahlText, setzeFormel } from './zeiger-eingabe.js';
import { oeffneZeigerVorlagen } from './zeiger-vorlagen.js';
import { oeffneSchaltung } from './schaltung.js';
import { fuegeSatzEin, platziereFenster } from './schaltung-einfuegen.js';

const SOFORT = 'geotafel.vorlagen.sofort';

let fen = null;
let sofortEl = null;
let kontext = null;

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}

function liesSofort() {
  try { return localStorage.getItem(SOFORT) === '1'; } catch (e) { return false; }
}

/// legt die Vorlage mit den Werten der Kachel (sonst Standardwerte) direkt auf die Tafel
export function fuegeVorlageEin(k, kachel, kennung = null, werte = null) {
  const w = { ...standardWerte(kachel.vorlage), ...(kachel.werte || {}), ...(werte || {}) };
  const erg = berechne(kachel.vorlage, w);
  if (erg.fehler) return false;
  const seite = k.seite();
  const leer = !seite.objekte.length || !!kennung;
  const { objekte, massstaebe } = vorlageObjekte(erg, { mitte: [0, 0], massstaebe: leer ? seite.massstaebe : {} });
  markiereSatz(objekte, { art: 'vorlage', vorlage: kachel.vorlage, werte: w });
  return fuegeSatzEin(k, { objekte, massstaebe }, { kennung });
}

function kachelWaehlen(kachel) {
  const k = kontext;
  fen.schliessen();
  if (kachel.schaltung) { oeffneSchaltung(k); return; }
  if (sofortEl.checked) { fuegeVorlageEin(k, kachel); return; }
  oeffneZeigerVorlagen(k, { vorlage: kachel.vorlage, werte: kachel.werte });
}

function baue(k) {
  const inhalt = el('div', 'sch-vorlagen');
  const kopf = el('div', 'sch-vorlagen-kopf');
  const hinweis = el('p', 'sch-hinweis');
  hinweis.dataset.t = 'schaltung.vorlagen.hinweis';
  const schalter = el('label', 'sch-schalter');
  sofortEl = el('input');
  sofortEl.type = 'checkbox';
  sofortEl.checked = liesSofort();
  sofortEl.addEventListener('change', () => { try { localStorage.setItem(SOFORT, sofortEl.checked ? '1' : '0'); } catch (e) { /* gesperrt */ } });
  const sofortText = el('span');
  sofortText.dataset.t = 'schaltung.vorlagen.sofort';
  schalter.append(sofortEl, sofortText);
  kopf.append(hinweis, schalter);
  inhalt.appendChild(kopf);
  for (const g of GRUPPEN) {
    const abschnitt = el('section', 'sch-gruppe-kacheln');
    abschnitt.setAttribute('aria-labelledby', 'sch-g-' + g.id);
    const h = el('h3');
    h.id = 'sch-g-' + g.id;
    h.dataset.t = 'schaltung.gruppe.' + g.id;
    const raster = el('div', 'sch-kacheln');
    for (const kachel of g.kacheln) {
      const b = el('button', 'sch-kachel' + (kachel.schaltung ? ' sch-kachel-eingabe' : ''));
      b.type = 'button';
      b.dataset.kachel = kachel.id;
      const bild = el('span', 'sch-kachel-bild');
      bild.setAttribute('aria-hidden', 'true');
      bild.innerHTML = vorschauSvg(kachelZeiger(kachel));
      if (kachel.schaltung) bild.insertAdjacentHTML('beforeend', symbol('schaltungGross'));
      const name = el('span', 'sch-kachel-name');
      name.dataset.t = kachel.name;
      b.append(bild, name);
      b.dataset.tTitel = kachel.name;
      b.addEventListener('click', () => kachelWaehlen(kachel));
      raster.appendChild(b);
    }
    abschnitt.append(h, raster);
    inhalt.appendChild(abschnitt);
  }
  schuetzeKnoepfe(inhalt);
  fen = fenster({ id: 'vorlagen', titel: 'schaltung.vorlagen.titel', inhalt, breite: 560, hoehe: 620, klasse: 'fenster-vorlagen' });
  beiSprachwechsel(() => uebersetze(fen.el));
  uebersetze(fen.el);
}

export function oeffneVorlagen(k) {
  kontext = k;
  if (!fen) baue(k);
  if (fen.offen) { fen.schliessen(); return; }
  fen.oeffnen();
  platziereFenster(fen);
}

export function vorlagenOffen() { return !!(fen && fen.offen); }

// MARK: Vorlage ändern (Doppeltipp)

let ad = null;           // Fenster „Vorlage ändern“
let aKennung = null;
let aVorlage = null;

function baueAendern() {
  const inhalt = el('form', 'sch-dialog sch-aendern');
  inhalt.noValidate = true;
  const felder = el('div', 'sch-gruppe');
  const meldung = el('p', 'sch-meldung');
  meldung.setAttribute('role', 'status');
  const erg = el('ul', 'sch-ergliste');
  erg.setAttribute('aria-live', 'polite');
  const fuss = el('div', 'sch-fuss');
  const nein = el('button', 'sch-knopf sch-aktion');
  nein.type = 'button';
  nein.innerHTML = symbol('schliessen') + '<span data-t="schaltung.schliessen"></span>';
  nein.dataset.tTitel = 'schaltung.schliessen';
  nein.addEventListener('click', () => ad.f.schliessen());
  const ja = el('button', 'sch-knopf sch-aktion sch-ja');
  ja.type = 'submit';
  ja.innerHTML = symbol('haken') + '<span data-t="schaltung.uebernehmen"></span>';
  ja.dataset.tTitel = 'schaltung.uebernehmen';
  fuss.append(nein, ja);
  const titel = el('p', 'sch-vorlagenname');
  inhalt.append(titel, felder, meldung, erg, fuss);
  inhalt.addEventListener('submit', (e) => { e.preventDefault(); uebernehmeAenderung(); });
  schuetzeKnoepfe(inhalt);
  const f = fenster({ id: 'vorlage-aendern', titel: 'schaltung.aendern.titel', inhalt, breite: 380, hoehe: 520, klasse: 'fenster-schaltung' });
  beiSprachwechsel(() => uebersetze(f.el));
  ad = { f, felder, meldung, erg, ja, titel, eingaben: {} };
}

function liesWerte() {
  const w = {};
  for (const [name, e] of Object.entries(ad.eingaben)) {
    const def = FELDER[name];
    if (def.art === 'wahl') w[name] = e.value;
    else if (def.art === 'schalter') w[name] = e.checked;
    else w[name] = e.value.trim() === '' ? '' : liesZahl(e.value);
  }
  return w;
}

function rechneAenderung() {
  const w = liesWerte();
  const falsch = Object.entries(w).some(([n, v]) => typeof v === 'number' && Number.isNaN(v) && FELDER[n].art === undefined);
  const erg = falsch ? { fehler: 'zeiger.eingabe.fehler' } : berechne(aVorlage, w);
  ad.erg.textContent = '';
  if (erg.fehler) {
    ad.meldung.textContent = t(erg.fehler);
    ad.meldung.classList.add('fehler');
    ad.ja.disabled = true;
    return null;
  }
  ad.meldung.textContent = '';
  ad.meldung.classList.remove('fehler');
  ad.ja.disabled = false;
  for (const e of erg.ergebnisse || []) {
    const li = el('li');
    setzeFormel(li, ergebnisText(e));
    ad.erg.appendChild(li);
  }
  return erg;
}

function uebernehmeAenderung() {
  const erg = rechneAenderung();
  if (!erg) return;
  const k = kontext;
  const w = liesWerte();
  const kachel = { vorlage: aVorlage, werte: w };
  ad.f.schliessen();
  fuegeVorlageEin(k, kachel, aKennung, w);
}

/// öffnet „Vorlage ändern“ mit den gespeicherten Werten des Satzes
export function aendereVorlage(k, { kennung, def }) {
  kontext = k;
  if (!vorlage(def.vorlage)) return;
  if (!ad) baueAendern();
  aKennung = kennung;
  aVorlage = def.vorlage;
  const v = vorlage(def.vorlage);
  const w = { ...standardWerte(def.vorlage), ...(def.werte || {}) };
  ad.felder.textContent = '';
  ad.eingaben = {};
  ad.titel.textContent = t('zeiger.vorlage.' + def.vorlage);
  for (const name of v.felder) {
    const fd = FELDER[name];
    const zeile = el('label', 'sch-feld');
    const n = el('span', 'sch-feldname');
    n.dataset.t = 'zeiger.vorlage.feld.' + name;
    let e;
    if (fd.art === 'wahl') {
      e = el('select', 'sch-wahl');
      for (const x of fd.werte) { const o = el('option'); o.value = x; o.dataset.t = 'zeiger.vorlage.wahl.' + x; e.appendChild(o); }
      e.value = w[name];
      zeile.append(n, e);
    } else if (fd.art === 'schalter') {
      zeile.className = 'sch-schalter';
      e = el('input');
      e.type = 'checkbox';
      e.checked = !!w[name];
      zeile.append(e, n);
    } else {
      e = el('input', 'sch-zahl');
      e.type = 'text';
      e.inputMode = 'decimal';
      for (const [a, x] of [['autocomplete', 'off'], ['autocorrect', 'off'], ['autocapitalize', 'off'], ['spellcheck', 'false']]) e.setAttribute(a, x);
      e.value = w[name] === '' || w[name] === undefined ? '' : zahlText(w[name]);
      const einheit = el('span', 'sch-einheit', fd.einheit);
      zeile.append(n, e, einheit);
    }
    e.name = name;
    e.addEventListener('input', rechneAenderung);
    e.addEventListener('change', rechneAenderung);
    ad.felder.appendChild(zeile);
    ad.eingaben[name] = e;
  }
  uebersetze(ad.f.el);
  rechneAenderung();
  ad.f.oeffnen();
  platziereFenster(ad.f);
}
