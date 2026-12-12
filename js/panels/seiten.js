// seiten.js – Seitenleiste: Miniaturen aller Seiten, neue Seite, duplizieren, umsortieren (Knöpfe und Ziehen),
// löschen mit Papierkorb; dazu Papier, Lineatur, Tafelfarbe und Vorlagen der aktuellen Seite.
// Ein- und ausblenden über das Ereignis 'seitenleiste'; am schmalen Bildschirm liegt die Leiste über der Tafel.
// Das Dokument wird ausschließlich über k.fuehreAus geändert.
import { seiteLeeren } from '../werkzeuge/radierer.js';
import { mitNachschlag } from '../modell/typen-mass.js';
import { mitMassstaeben } from '../modell/typen-zeiger.js';
import { symbol } from '../oberflaeche/symbole.js';
import { meldung, frage } from '../oberflaeche/meldung.js';
import { zeichneSeite } from '../ansicht/zeichner.js';
import { zeichneRaster, PAPIERE, LINEATUREN, LINEATUR_STANDARD } from '../ansicht/raster.js';
import { TAFELN, TAFEL_NAMEN } from '../ansicht/stile.js';
import { neueSeite } from '../modell/dokument.js';
import { neueId, klon } from '../modell/objekte.js';
import { VORLAGEN } from '../modell/vorlagen.js';
import { uebersetze, sprache } from '../i18n.js';

const SPEICHER = 'geotafel.seitenleiste';
const MINI = [136, 96];          // Miniatur in CSS-Pixeln
const MUSTER = [64, 44];         // Vorschau einer Papierart
const SCHMAL = '(max-width: 640px)';
const LANG_DRUECKEN = 450;       // ms bis zum Ziehen einer Miniatur
const NACHZEICHNEN = 400;        // ms Verzögerung nach geänderten Objekten

let k = null;
let offen = false;
let leiste, rumpf, liste, zahlEl, hintergrund, knoepfe, papiere, lineaturGruppe, lineaturen, tafeln, korbKnopf, korbListe;
let korbOffen = false;
let listeVeraltet = true;
let malPlan = 0;
let klickSperre = false;
let zug = null;
const eintraege = new Map();     // Seiten-Id → { li, mini, canvas, nr, griff, sig, veraltet }
const zeitgeber = new Map();     // Seiten-Id → Zeitgeber für das verzögerte Nachzeichnen
const schmal = () => typeof matchMedia === 'function' && matchMedia(SCHMAL).matches;

// MARK: Bausteine

function element(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text) e.dataset.t = text;
  return e;
}

/// Knopf mit Symbol und kurzer Beschriftung; titel ist der Sprachschlüssel für aria-label und title
function knopf(klasse, sym, titel, kurz, fn) {
  const b = element('button', klasse);
  b.type = 'button';
  if (titel) b.dataset.tTitel = titel;
  b.innerHTML = symbol(sym) + (kurz ? `<span data-t="${kurz}"></span>` : '');
  b.addEventListener('click', fn);
  return b;
}

function dok() { return k.zustand.dok; }
function index() { return k.zustand.seitenIndex; }
function signatur(s) { return `${s.papier}|${s.tafel}|${s.lineatur || ''}`; }
function dpr() { return (typeof window !== 'undefined' && window.devicePixelRatio) || 1; }

// MARK: Aufbau

function baue() {
  leiste = element('aside', 'seitenleiste');
  leiste.id = 'seitenleiste';
  leiste.hidden = true;
  leiste.setAttribute('aria-labelledby', 'seitenleiste-titel');

  const kopf = element('div', 'sl-kopf');
  const h = element('h2', 'sl-titel', 'seiten.titel');
  h.id = 'seitenleiste-titel';
  zahlEl = element('span', 'sl-zahl');
  kopf.append(h, zahlEl, knopf('sl-zu', 'schliessen', 'seiten.schliessen', null, () => setzeOffen(false)));

  rumpf = element('div', 'sl-rumpf');
  liste = element('ol', 'sl-liste');
  liste.dataset.tTitel = 'seiten.liste';
  liste.addEventListener('contextmenu', (e) => e.preventDefault());
  // während des Ziehens mit dem Finger nicht scrollen
  rumpf.addEventListener('touchmove', (e) => { if (zug && zug.aktiv) e.preventDefault(); }, { passive: false });

  knoepfe = {
    neu: knopf('sl-knopf', 'plus', 'seiten.neu', 'seiten.neu.kurz', neueSeiteEinfuegen),
    duplizieren: knopf('sl-knopf', 'duplizieren', 'seiten.duplizieren', 'seiten.duplizieren.kurz', duplizieren),
    hoch: knopf('sl-knopf', 'hoch', 'seiten.hoch', 'seiten.hoch.kurz', () => verschiebe(k.seite().id, index() - 1)),
    runter: knopf('sl-knopf', 'runter', 'seiten.runter', 'seiten.runter.kurz', () => verschiebe(k.seite().id, index() + 1)),
    leeren: knopf('sl-knopf', 'radierer', 'zeichnen.leeren', 'zeichnen.leeren.kurz', () => seiteLeeren(k)),
    loeschen: knopf('sl-knopf sl-gefahr', 'papierkorb', 'seiten.loeschen', 'seiten.loeschen.kurz', loeschen),
  };
  const knopfZeile = element('div', 'sl-knoepfe');
  knopfZeile.append(...Object.values(knoepfe));

  // Diese Seite
  const diese = element('section', 'sl-diese');
  diese.append(element('h3', 'sl-ueber', 'seiten.diese'));

  diese.append(element('h4', 'sl-unter', 'seiten.papier'));
  papiere = element('div', 'sl-papiere');
  papiere.setAttribute('role', 'group');
  for (const p of PAPIERE) {
    const b = element('button', 'sl-papier');
    b.type = 'button';
    b.dataset.wert = p;
    b.dataset.tTitel = 'papier.' + p;
    const c = document.createElement('canvas');
    c.setAttribute('aria-hidden', 'true');
    b.append(c, element('span', '', 'papier.' + p));
    b.addEventListener('click', () => aendereSeite({ papier: p }));
    papiere.append(b);
  }
  diese.append(papiere);

  lineaturGruppe = element('div', 'sl-lineatur');
  lineaturGruppe.append(element('h4', 'sl-unter', 'seiten.lineatur'));
  lineaturen = element('div', 'sl-reihe');
  lineaturen.setAttribute('role', 'group');
  for (const l of LINEATUREN) {
    const b = element('button', 'sl-wahl');
    b.type = 'button';
    b.dataset.wert = String(l);
    b.addEventListener('click', () => aendereSeite({ lineatur: l }));
    lineaturen.append(b);
  }
  lineaturGruppe.append(lineaturen);
  diese.append(lineaturGruppe);

  diese.append(element('h4', 'sl-unter', 'seiten.tafel'));
  tafeln = element('div', 'sl-reihe sl-tafeln');
  tafeln.setAttribute('role', 'group');
  for (const n of TAFEL_NAMEN) {
    const b = element('button', 'sl-tafel');
    b.type = 'button';
    b.dataset.wert = n;
    b.dataset.tTitel = 'tafel.' + n;
    const feld = element('span', 'sl-feld');
    feld.style.background = TAFELN[n].grund;
    b.append(feld, element('span', '', 'tafel.' + n));
    b.addEventListener('click', () => aendereSeite({ tafel: n }));
    tafeln.append(b);
  }
  diese.append(tafeln);

  diese.append(element('h4', 'sl-unter', 'seiten.vorlagen'));
  diese.append(element('p', 'sl-hinweis', 'seiten.vorlage.hinweis'));
  const vorlagen = element('div', 'sl-vorlagen');
  for (const v of VORLAGEN) {
    const b = knopf('sl-vorlage', 'vorlage', v.name, v.name, () => wendeVorlageAn(v));
    vorlagen.append(b);
  }
  diese.append(vorlagen);

  // Papierkorb
  const korb = element('section', 'sl-korb');
  korbKnopf = knopf('sl-korb-kopf', 'papierkorb', null, null, () => { korbOffen = !korbOffen; zeigeKorb(); });
  korbKnopf.append(element('span', 'sl-korb-text'));
  korbListe = element('ul', 'sl-korb-liste');
  korb.append(korbKnopf, korbListe);

  rumpf.append(liste, knopfZeile, diese, korb);
  leiste.append(kopf, rumpf);
  leiste.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); setzeOffen(false); } });

  hintergrund = element('button', 'sl-hintergrund');
  hintergrund.type = 'button';
  hintergrund.hidden = true;
  hintergrund.tabIndex = -1;
  hintergrund.dataset.tTitel = 'seiten.schliessen';
  hintergrund.addEventListener('click', () => setzeOffen(false));

  k.app.append(hintergrund, leiste);
  uebersetze(leiste);
  uebersetze(hintergrund);
}

// MARK: Öffnen und Schließen

function setzeOffen(wert, merken = true) {
  offen = wert;
  leiste.hidden = !wert;
  hintergrund.hidden = !(wert && schmal());
  if (merken) { try { localStorage.setItem(SPEICHER, wert ? '1' : '0'); } catch (e) { /* privat */ } }
  if (wert) {
    aktualisiere();
    if (schmal()) leiste.querySelector('.sl-zu').focus();
  }
}

// MARK: Miniaturen

function neuerEintrag(id) {
  const li = element('li', 'sl-eintrag');
  li.dataset.id = id;
  const mini = element('button', 'sl-mini');
  mini.type = 'button';
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.width = MINI[0] + 'px';
  canvas.style.height = MINI[1] + 'px';
  const nr = element('span', 'sl-nr');
  nr.setAttribute('aria-hidden', 'true');
  mini.append(canvas, nr);
  const griff = element('button', 'sl-griff');
  griff.type = 'button';
  griff.innerHTML = symbol('griff');
  li.append(mini, griff);
  const e = { li, mini, canvas, nr, griff, sig: '', veraltet: true };

  mini.addEventListener('click', () => {
    if (klickSperre) { klickSperre = false; return; }
    const i = dok().seiten.findIndex((s) => s.id === id);
    if (i >= 0) k.geheZuSeite(i);
    if (schmal()) setzeOffen(false, false);
  });
  mini.addEventListener('pointerdown', (ev) => zugBeginn(ev, id, false));
  griff.addEventListener('pointerdown', (ev) => zugBeginn(ev, id, true));
  griff.addEventListener('keydown', (ev) => {
    const i = dok().seiten.findIndex((s) => s.id === id);
    if (ev.key === 'ArrowUp') { ev.preventDefault(); verschiebe(id, i - 1); griffFokus(id); }
    if (ev.key === 'ArrowDown') { ev.preventDefault(); verschiebe(id, i + 1); griffFokus(id); }
  });
  return e;
}

function griffFokus(id) {
  const e = eintraege.get(id);
  if (e) e.griff.focus();
}

/// Ausschnitt einer Miniatur: Inhalt der Seite, bei leerer Seite der zuletzt gesehene Ausschnitt
function ausschnitt(s) {
  if (s.objekte.some((o) => !o.versteckt) || !s.ansicht || !k.zeichner) return null;
  const m = (s.ansicht.z || 1) * k.kamera.pxProMm;
  return [s.ansicht.x, s.ansicht.y, s.ansicht.x + k.zeichner.breite / m, s.ansicht.y + k.zeichner.hoehe / m];
}

function male(id, e) {
  e.veraltet = false;
  const s = dok().seiten.find((x) => x.id === id);
  if (!s) return;
  const d = dpr(), b = Math.round(MINI[0] * d), h = Math.round(MINI[1] * d);
  if (e.canvas.width !== b) e.canvas.width = b;
  if (e.canvas.height !== h) e.canvas.height = h;
  const ctx = e.canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const a = ausschnitt(s);
  mitMassstaeben(s.massstaebe, () => mitNachschlag(s.objekte, () => zeichneSeite(ctx, s, b, h, { palette: k.einstellungen.palette, ...(a ? { ausschnitt: a } : {}) })));
}

/// zeichnet veraltete Miniaturen, höchstens vier je Bild, damit die Tafel flüssig bleibt
function zeichneVeraltete() {
  if (malPlan || !offen) return;
  malPlan = requestAnimationFrame(() => {
    malPlan = 0;
    let n = 0;
    for (const [id, e] of eintraege) {
      if (!e.veraltet) continue;
      if (n++ >= 4) { zeichneVeraltete(); break; }
      male(id, e);
    }
  });
}

function aktualisiereListe() {
  if (!offen) { listeVeraltet = true; return; }
  listeVeraltet = false;
  const seiten = dok().seiten, da = new Set(), n = seiten.length;
  seiten.forEach((s, i) => {
    let e = eintraege.get(s.id);
    if (!e) { e = neuerEintrag(s.id); eintraege.set(s.id, e); }
    const sig = signatur(s);
    if (sig !== e.sig) { e.sig = sig; e.veraltet = true; }
    e.nr.textContent = String(i + 1);
    e.griff.setAttribute('aria-label', k.t('seiten.griff', i + 1));
    e.griff.title = k.t('seiten.griff', i + 1);
    e.mini.dataset.nr = String(i + 1);
    if (liste.children[i] !== e.li) liste.insertBefore(e.li, liste.children[i] || null);
    da.add(s.id);
  });
  for (const [id, e] of eintraege) if (!da.has(id)) { e.li.remove(); eintraege.delete(id); }
  zahlEl.textContent = k.t('seiten.seiteVon', index() + 1, n);
  markiereAktuelle();
  zeichneVeraltete();
}

function markiereAktuelle() {
  const id = k.seite().id, n = dok().seiten.length;
  for (const [sid, e] of eintraege) {
    const ist = sid === id;
    e.li.classList.toggle('aktuell', ist);
    const nr = Number(e.mini.dataset.nr);
    const text = k.t(ist ? 'seiten.aktuell' : 'seiten.seiteVon', nr, n);
    e.mini.setAttribute('aria-label', text);
    e.mini.title = text;
    if (ist) e.mini.setAttribute('aria-current', 'page');
    else e.mini.removeAttribute('aria-current');
    if (ist && offen && e.li.scrollIntoView) e.li.scrollIntoView({ block: 'nearest' });
  }
  zahlEl.textContent = k.t('seiten.seiteVon', index() + 1, n);
}

function veraltetAlle() {
  for (const e of eintraege.values()) e.veraltet = true;
}

/// geänderte Objekte: nur die betroffene Seite, verzögert, neu zeichnen
function objekteGeaendert(id) {
  clearTimeout(zeitgeber.get(id));
  zeitgeber.set(id, setTimeout(() => {
    zeitgeber.delete(id);
    const e = eintraege.get(id);
    if (!e) return;
    e.veraltet = true;
    zeichneVeraltete();
  }, NACHZEICHNEN));
}

// MARK: Diese Seite

function malePapier(c, papier, s) {
  const d = dpr(), [b, h] = MUSTER;
  c.width = Math.round(b * d);
  c.height = Math.round(h * d);
  c.style.width = b + 'px';
  c.style.height = h + 'px';
  const ctx = c.getContext('2d');
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.fillStyle = TAFELN[s.tafel] ? TAFELN[s.tafel].grund : TAFELN.weiss.grund;
  ctx.fillRect(0, 0, b, h);
  const m = 3.2;
  zeichneRaster(ctx, { papier, tafel: s.tafel, lineatur: s.lineatur }, { x: -b / 2 / m, y: -h / 2 / m, massstab: m, breite: b, hoehe: h });
}

let musterSig = '';
function aktualisiereDiese() {
  if (!offen) return;
  const s = k.seite(), i = index(), n = dok().seiten.length;
  const sig = `${s.tafel}|${s.lineatur || ''}|${dpr()}`;
  for (const b of papiere.children) {
    b.setAttribute('aria-pressed', String(b.dataset.wert === s.papier));
    if (sig !== musterSig) malePapier(b.querySelector('canvas'), b.dataset.wert, s);
  }
  musterSig = sig;
  lineaturGruppe.hidden = s.papier !== 'linien';
  const l = s.lineatur || LINEATUR_STANDARD;
  for (const b of lineaturen.children) {
    b.textContent = k.t('seiten.lineatur.wert', b.dataset.wert);
    b.setAttribute('aria-pressed', String(Number(b.dataset.wert) === l));
  }
  for (const b of tafeln.children) b.setAttribute('aria-pressed', String(b.dataset.wert === s.tafel));
  knoepfe.hoch.disabled = i <= 0;
  knoepfe.runter.disabled = i >= n - 1;
  knoepfe.loeschen.disabled = n <= 1;
}

function aendereSeite(felder) {
  const s = k.seite();
  const neu = {};
  for (const [f, w] of Object.entries(felder)) if (s[f] !== w) neu[f] = w;
  if (Object.keys(neu).length) k.fuehreAus({ art: 'seite_aendern', id: s.id, felder: neu });
}

// MARK: Papierkorb

function zeit(ms) {
  if (!ms) return '';
  try { return new Date(ms).toLocaleString(sprache(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  catch (e) { return ''; }
}

function zeigeKorb() {
  if (!offen) return;
  const korb = dok().papierkorb || [];
  korbKnopf.setAttribute('aria-expanded', String(korbOffen));
  korbKnopf.querySelector('.sl-korb-text').textContent = korb.length ? k.t('seiten.papierkorb.anzahl', korb.length) : k.t('seiten.papierkorb');
  korbKnopf.setAttribute('aria-label', korbKnopf.querySelector('.sl-korb-text').textContent);
  korbListe.hidden = !korbOffen;
  korbListe.textContent = '';
  if (!korbOffen) return;
  if (!korb.length) {
    korbListe.append(Object.assign(element('li', 'sl-korb-leer'), { textContent: k.t('seiten.papierkorb.leer') }));
    return;
  }
  for (let i = korb.length - 1; i >= 0; i--) {
    const eintrag = korb[i];
    const li = element('li', 'sl-korb-eintrag');
    const info = element('span', 'sl-korb-info');
    const name = eintrag.seite.name || k.t('seiten.seite', (eintrag.index || 0) + 1);
    info.textContent = `${name} · ${k.t('seiten.eintrag', eintrag.seite.objekte.length)}${eintrag.zeit ? ' · ' + zeit(eintrag.zeit) : ''}`;
    const b = knopf('sl-knopf', 'rueck', null, 'seiten.wiederherstellen', () => stelleWiederHer(eintrag.seite, eintrag.index));
    b.setAttribute('aria-label', k.t('seiten.wiederherstellen.lang', zeit(eintrag.zeit) || name));
    li.append(info, b);
    korbListe.append(li);
  }
  uebersetze(korbListe);
}

function stelleWiederHer(seite, stelle) {
  const d = dok();
  let i = d.seiten.findIndex((s) => s.id === seite.id);
  if (i < 0) {
    i = Math.max(0, Math.min(d.seiten.length, stelle || 0));
    k.fuehreAus({ art: 'seite_neu', seiteObj: klon(seite), index: i });
  }
  k.geheZuSeite(i);
}

// MARK: Seiten-Operationen

function neueSeiteEinfuegen() {
  const s = k.seite(), i = index();
  const felder = { papier: s.papier, tafel: s.tafel };
  if (s.lineatur) felder.lineatur = s.lineatur;
  k.fuehreAus({ art: 'seite_neu', seiteObj: neueSeite(felder), index: i + 1 });
  k.geheZuSeite(i + 1);
}

function duplizieren() {
  const s = klon(k.seite()), i = index();
  s.id = neueId();
  for (const o of s.objekte) o.id = neueId();
  k.fuehreAus({ art: 'seite_neu', seiteObj: s, index: i + 1 });
  k.geheZuSeite(i + 1);
}

/// verschiebt eine Seite an die Stelle ziel; die geöffnete Seite bleibt geöffnet
function verschiebe(id, ziel) {
  const d = dok(), aktuell = k.seite().id;
  const von = d.seiten.findIndex((s) => s.id === id);
  ziel = Math.max(0, Math.min(d.seiten.length - 1, ziel));
  if (von < 0 || ziel === von) return;
  k.fuehreAus({ art: 'seite_verschieben', id, index: ziel });
  k.geheZuSeite(dok().seiten.findIndex((s) => s.id === aktuell));
}

async function loeschen() {
  if (dok().seiten.length <= 1) { meldung(k.t('seiten.letzte')); return; }
  const s = k.seite(), nr = index() + 1, n = s.objekte.length;
  if (n > 0) {
    const ja = await frage({
      titel: k.t('seiten.frage.titel'), text: k.t('seiten.frage.text', nr, n),
      ja: k.t('seiten.frage.ja'), nein: k.t('seiten.frage.nein'), gefaehrlich: true,
    });
    if (!ja) return;
  }
  // während der Rückfrage kann sich die Tafel geändert haben
  if (dok().seiten.length <= 1 || !dok().seiten.some((x) => x.id === s.id)) return;
  const umkehr = k.fuehreAus({ art: 'seite_entfernen', id: s.id, zeit: Date.now() });
  meldung(k.t('seiten.geloescht', nr), {
    aktion: { text: k.t('seiten.rueckgaengig'), fn: () => stelleWiederHer(umkehr.seiteObj, umkehr.index) },
  });
}

/// Vorlage: auf der leeren aktuellen Seite, sonst auf einer neuen Seite dahinter – je als ein Schritt
function wendeVorlageAn(v) {
  const erg = v.erstelle(k.t), s = k.seite(), i = index();
  if (!s.objekte.length) {
    const felder = { papier: erg.papier };
    if (erg.tafel) felder.tafel = erg.tafel;
    k.fuehreAus({ art: 'gruppe', ops: [
      { art: 'seite_aendern', id: s.id, felder },
      ...erg.objekte.map((o) => ({ art: 'hinzufuegen', seite: s.id, objekt: o })),
    ] });
  } else {
    const neu = neueSeite({ papier: erg.papier, tafel: erg.tafel || s.tafel, objekte: erg.objekte });
    k.fuehreAus({ art: 'gruppe', ops: [{ art: 'seite_neu', seiteObj: neu, index: i + 1 }] });
    k.geheZuSeite(i + 1);
  }
  if (erg.objekte.length) k.ansicht.einpassen();
  if (schmal()) setzeOffen(false, false);
}

// MARK: Umsortieren durch Ziehen

function zugBeginn(e, id, sofort) {
  if (zug || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const eintrag = eintraege.get(id);
  if (!eintrag) return;
  zug = { id, li: eintrag.li, quelle: e.currentTarget, pid: e.pointerId, x0: e.clientX, y0: e.clientY, aktiv: false, timer: 0, ziel: -1 };
  window.addEventListener('pointermove', zugBewegung);
  window.addEventListener('pointerup', zugEnde);
  window.addEventListener('pointercancel', zugAbbruch);
  if (sofort) { e.preventDefault(); aktiviereZug(); }
  else zug.timer = setTimeout(aktiviereZug, LANG_DRUECKEN);
}

function aktiviereZug() {
  if (!zug) return;
  zug.aktiv = true;
  zug.scroll0 = rumpf.scrollTop;
  zug.li.classList.add('zieht');
  try { zug.quelle.setPointerCapture(zug.pid); } catch (e) { /* schon losgelassen */ }
  if (navigator.vibrate) { try { navigator.vibrate(8); } catch (e) { /* nicht erlaubt */ } }
}

function zugBewegung(e) {
  if (!zug || e.pointerId !== zug.pid) return;
  if (!zug.aktiv) {
    // bewegt sich der Finger vor dem langen Drücken, scrollt die Leiste
    if (Math.hypot(e.clientX - zug.x0, e.clientY - zug.y0) > 8) zugAbbruch();
    return;
  }
  e.preventDefault();
  // am Rand der Leiste weiterscrollen
  const r = rumpf.getBoundingClientRect();
  if (e.clientY < r.top + 40) rumpf.scrollTop -= 10;
  else if (e.clientY > r.bottom - 40) rumpf.scrollTop += 10;
  // die Miniatur folgt dem Zeiger, auch wenn die Leiste dabei scrollt
  const dy = e.clientY - zug.y0 + (rumpf.scrollTop - zug.scroll0);
  zug.li.style.transform = `translateY(${dy}px)`;
  // Ziel: Anzahl der übrigen Seiten, deren Mitte über dem Zeiger liegt
  let ziel = 0, vor = null;
  for (const li of liste.children) {
    li.classList.remove('ziel-vor', 'ziel-nach');
    if (li === zug.li) continue;
    const b = li.getBoundingClientRect();
    if (b.top + b.height / 2 < e.clientY) ziel++;
    else if (!vor) vor = li;
  }
  if (vor) vor.classList.add('ziel-vor');
  else if (liste.lastElementChild) {
    const letzte = liste.lastElementChild === zug.li ? zug.li.previousElementSibling : liste.lastElementChild;
    if (letzte) letzte.classList.add('ziel-nach');
  }
  zug.ziel = ziel;
}

function zugAufraeumen() {
  window.removeEventListener('pointermove', zugBewegung);
  window.removeEventListener('pointerup', zugEnde);
  window.removeEventListener('pointercancel', zugAbbruch);
  if (!zug) return;
  clearTimeout(zug.timer);
  zug.li.classList.remove('zieht');
  zug.li.style.transform = '';
  for (const li of liste.children) li.classList.remove('ziel-vor', 'ziel-nach');
  zug = null;
}

function zugEnde(e) {
  if (!zug || e.pointerId !== zug.pid) return;
  const { aktiv, ziel, id } = zug;
  zugAufraeumen();
  if (!aktiv) return;
  klickSperre = true;
  setTimeout(() => { klickSperre = false; }, 350);
  if (ziel >= 0) verschiebe(id, ziel);
}

function zugAbbruch() {
  zugAufraeumen();
}

// MARK: Ereignisse

function aktualisiere() {
  if (!offen) return;
  aktualisiereListe();
  aktualisiereDiese();
  zeigeKorb();
}

export function einrichten(kontext) {
  k = kontext;
  baue();
  k.an('seitenleiste', () => setzeOffen(!offen));
  k.an('dokument', () => { veraltetAlle(); aktualisiere(); });
  k.an('seiten', aktualisiere);
  k.an('seite', () => { if (offen) { if (listeVeraltet) aktualisiereListe(); else markiereAktuelle(); aktualisiereDiese(); } });
  k.an('objekte', ({ seite }) => {
    const e = eintraege.get(seite);
    if (!e) return;
    if (offen) objekteGeaendert(seite);
    else e.veraltet = true;
  });
  k.an('einstellungen', ({ name }) => { if (name === 'palette') { veraltetAlle(); zeichneVeraltete(); } });
  k.an('sprache', () => { uebersetze(leiste); uebersetze(hintergrund); aktualisiere(); });
  if (typeof matchMedia === 'function') {
    const mq = matchMedia(SCHMAL);
    const neu = () => { hintergrund.hidden = !(offen && mq.matches); };
    if (mq.addEventListener) mq.addEventListener('change', neu);
  }
  let gemerkt = null;
  try { gemerkt = localStorage.getItem(SPEICHER); } catch (e) { /* privat */ }
  if (gemerkt === '1' && !schmal()) setzeOffen(true, false);
}
