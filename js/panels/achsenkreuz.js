// achsenkreuz.js – Fenster „Achsenkreuz“: legt ein leeres Koordinatenkreuz zum Hineinzeichnen an oder ändert das
// gewählte. Art: linear, halblogarithmisch (x oder y logarithmisch), doppeltlogarithmisch. Je Achse: linear von/bis,
// Teilung und Maßstab (mm je Einheit, dazu Schnellwahl „1 cm ≙ 1 / 2 / 5 / 10“), logarithmisch erste und letzte
// Zehnerpotenz und die Länge einer Dekade. Die Vorschau zeigt das Ergebnis; „Einfügen“ setzt es in die Mitte der Sicht.
// Ist ein Achsenkreuz gebunden (eben eingefügt oder per Doppeltipp geöffnet), gelten Änderungen sofort für dieses.
//   oeffneAchsenkreuz(k, id?), achsenkreuzOffen(), lies() (Werte der Felder), setze(werte)
import { beiSprachwechsel, uebersetze } from '../i18n.js';
import { fenster } from '../oberflaeche/fenster.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import { neueId } from '../modell/objekte.js';
import { TAFELN } from '../ansicht/stile.js';
import { zeichneAchsenkreuz } from '../ansicht/zeichner-achsenkreuz.js';
import { ARTEN, RAND, vorgabe, felder, neuesAchsenkreuz, artVon, exponent } from '../kern/achsenkreuz.js';
import { zahl } from '../kern/zahlformat.js';

const MASSSTAEBE = [1, 2, 5, 10];            // „1 cm ≙ n Einheiten“
const DEKADEN = [];
for (let e = -6; e <= 6; e++) DEKADEN.push(e);

let fen = null;
let kontext = null;
let werte = { art: 'linear', ...vorgabe('linear'), gitter: true };
let gebunden = null;     // id des Achsenkreuzes, das die Felder sofort ändern
let teile = {};          // DOM-Stücke

function el(tag, klasse, t) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (t) e.dataset.t = t;
  return e;
}

const liesZahl = (s) => Number(String(s).trim().replace(',', '.').replace('−', '-'));
const zeigeZahl = (v) => zahl(v, 6, { kuerzen: true });
const potenz = (e) => (e >= -3 && e <= 4 ? zahl(10 ** e, Math.max(0, -e), { kuerzen: true }) : '1e' + e);

function objekt(k) {
  return gebunden ? (k.seite().objekte.find((o) => o.id === gebunden && o.typ === 'achsenkreuz') || null) : null;
}

/// aktuelle Werte der Felder (für Tests und zum Einfügen)
export function lies() { return JSON.parse(JSON.stringify(werte)); }

/// setzt die Felder (Teilangaben erlaubt) und zeichnet neu
export function setze(neu) {
  werte = { ...werte, ...neu, xa: { ...werte.xa, ...(neu.xa || {}) }, ya: { ...werte.ya, ...(neu.ya || {}) } };
  baueAchsen();
  geaendert();
}

function sichtMitte(k) {
  return k.kamera.zuWelt(k.zeichner.breite / 2, k.zeichner.hoehe / 2);
}

function male() {
  const c = teile.bild;
  if (!c || !fen || !fen.offen) return;
  const f = felder(werte.xa, werte.ya);
  teile.fehler.hidden = !!f;
  teile.einfuegen.disabled = !f;
  const d = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  const b = c.clientWidth || 300, h = c.clientHeight || 190;
  c.width = Math.round(b * d);
  c.height = Math.round(h * d);
  const ctx = c.getContext('2d');
  const k = kontext;
  const name = (k && k.seite().tafel) || 'weiss';
  const t = TAFELN[name] || TAFELN.weiss;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.fillStyle = t.grund;
  ctx.fillRect(0, 0, b, h);
  if (!f) return;
  const o = neuesAchsenkreuz(0, 0, { xa: f.xa, ya: f.ya, gitter: werte.gitter });
  const gb = o.b + RAND.links + RAND.rechts + 4, gh = o.h + RAND.oben + RAND.unten + 4;
  const m = Math.min(b / gb, h / gh);
  ctx.translate(b / 2, h / 2);
  ctx.scale(m, m);
  ctx.translate((RAND.links - RAND.rechts) / 2, (RAND.oben - RAND.unten) / 2);
  const tinte = t.dunkel ? '#F5F4EF' : '#17181A';
  try { zeichneAchsenkreuz(ctx, o, { farbe: () => tinte, tafel: name, dunkel: !!t.dunkel }); } catch (e) { /* Vorschau ohne Schrift */ }
  teile.mass.textContent = `${zeigeZahl(Math.round(o.b))} × ${zeigeZahl(Math.round(o.h))} mm`;
}

/// Felder geändert: Vorschau neu, ein gebundenes Achsenkreuz sofort anpassen (seine linke untere Ecke bleibt)
function geaendert() {
  male();
  const k = kontext;
  const o = k && objekt(k);
  if (!o) { gebunden = null; zeigeBindung(); return; }
  const f = felder(werte.xa, werte.ya);
  if (!f) return;
  const neu = { ...f, gitter: werte.gitter, y: o.y + o.h - f.h };
  const gleich = JSON.stringify({ xa: o.xa, ya: o.ya, gitter: o.gitter !== false }) === JSON.stringify({ xa: f.xa, ya: f.ya, gitter: werte.gitter });
  if (!gleich) k.fuehreAus({ art: 'aendern', seite: k.seite().id, id: o.id, felder: neu });
}

function zeigeBindung() {
  if (teile.bindung) teile.bindung.hidden = !gebunden;
}

function feld(achse, name, t, breite = 5) {
  const l = el('label', 'ak-feld');
  l.append(el('span', '', t));
  const i = el('input');
  i.type = 'text';
  i.inputMode = name === 'name' ? 'text' : 'decimal';
  i.size = breite;
  i.autocomplete = 'off';
  i.dataset.achse = achse;
  i.dataset.feld = name;
  const a = werte[achse];
  i.value = name === 'name' ? (a.name || '') : zeigeZahl(a[name]);
  i.addEventListener('input', () => {
    if (name === 'name') werte[achse].name = i.value;
    else { const v = liesZahl(i.value); werte[achse][name] = Number.isFinite(v) && i.value.trim() !== '' ? v : NaN; }
    geaendert();
  });
  l.append(i);
  return l;
}

function wahl(achse, name, t) {
  const l = el('label', 'ak-feld');
  l.append(el('span', '', t));
  const s = el('select');
  s.dataset.achse = achse;
  s.dataset.feld = name;
  for (const e of DEKADEN) { const o = el('option'); o.value = String(e); o.textContent = potenz(e); s.append(o); }
  s.value = String(exponent(werte[achse][name]));
  s.addEventListener('change', () => { werte[achse][name] = 10 ** Number(s.value); geaendert(); });
  l.append(s);
  return l;
}

function baueAchse(achse) {
  const a = werte[achse];
  const box = el('fieldset', 'ak-achse');
  box.dataset.achse = achse;
  const leg = el('legend', '', a.art === 'log' ? `achsenkreuz.${achse}.log` : `achsenkreuz.${achse}.lin`);
  box.append(leg);
  const zeile = el('div', 'ak-zeile');
  if (a.art === 'log') {
    zeile.append(wahl(achse, 'min', 'achsenkreuz.von'), wahl(achse, 'max', 'achsenkreuz.bis'), feld(achse, 'mm', 'achsenkreuz.dekade'));
  } else {
    zeile.append(feld(achse, 'min', 'achsenkreuz.von'), feld(achse, 'max', 'achsenkreuz.bis'), feld(achse, 'schritt', 'achsenkreuz.schritt'),
      feld(achse, 'mm', 'achsenkreuz.einheit'));
  }
  zeile.append(feld(achse, 'name', 'achsenkreuz.name', 4));
  box.append(zeile);
  if (a.art !== 'log') {
    const schnell = el('div', 'ak-schnell');
    schnell.append(el('span', 'ak-schnell-titel', 'achsenkreuz.massstab'));
    for (const n of MASSSTAEBE) {
      const b = el('button', 'knopf ak-chip');
      b.type = 'button';
      b.dataset.massstab = String(n);
      b.dataset.achse = achse;
      b.textContent = `1 cm ≙ ${n}`;
      b.setAttribute('aria-pressed', String(Math.abs(a.mm * n - 10) < 1e-9 && a.schritt === n));
      b.addEventListener('click', () => { setze({ [achse]: { mm: 10 / n, schritt: n } }); });
      schnell.append(b);
    }
    box.append(schnell);
  }
  return box;
}

function baueAchsen() {
  if (!teile.achsen) return;
  teile.achsen.replaceChildren(baueAchse('xa'), baueAchse('ya'));
  for (const b of teile.arten.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.art === werte.art));
  teile.gitter.checked = werte.gitter !== false;
  schuetzeKnoepfe(teile.achsen);
  uebersetze(teile.achsen);
}

function fuegeEin(k) {
  const [mx, my] = sichtMitte(k);
  const o = neuesAchsenkreuz(mx, my, { xa: werte.xa, ya: werte.ya, gitter: werte.gitter });
  if (!o) return null;
  const id = neueId();
  k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: { id, ...o } });
  gebunden = id;
  zeigeBindung();
  return id;
}

function baue(k) {
  const inhalt = el('div', 'ak');
  const arten = el('div', 'segment ak-arten');
  arten.setAttribute('role', 'group');
  for (const art of ARTEN) {
    const b = el('button', 'segment-knopf', 'achsenkreuz.art.' + art);
    b.type = 'button';
    b.dataset.art = art;
    b.addEventListener('click', () => {
      // Namen der Achsen behalten, Bereich und Maßstab aus der Vorgabe der Art
      const v = vorgabe(art);
      werte = { ...werte, art, xa: { ...v.xa, name: werte.xa.name }, ya: { ...v.ya, name: werte.ya.name } };
      baueAchsen();
      geaendert();
    });
    arten.append(b);
  }
  const bildBox = el('div', 'ak-bildbox');
  const bild = el('canvas', 'ak-bild');
  bild.setAttribute('aria-hidden', 'true');
  const mass = el('span', 'ak-mass');
  bildBox.append(bild, mass);
  const achsen = el('div', 'ak-achsen');
  const gl = el('label', 'tw-schalter');
  const gitter = el('input');
  gitter.type = 'checkbox';
  gitter.dataset.name = 'gitter';
  gitter.addEventListener('change', () => { werte.gitter = gitter.checked; geaendert(); });
  gl.append(gitter, el('span', '', 'achsenkreuz.gitter'));
  const fehler = el('p', 'ak-fehler', 'achsenkreuz.fehler');
  fehler.setAttribute('role', 'alert');
  fehler.hidden = true;
  const bindung = el('p', 'ak-bindung', 'achsenkreuz.bindung');
  bindung.hidden = true;
  const fuss = el('div', 'ak-fuss');
  const einfuegen = el('button', 'knopf haupt', 'achsenkreuz.einfuegen');
  einfuegen.type = 'button';
  einfuegen.dataset.name = 'einfuegen';
  einfuegen.addEventListener('click', () => fuegeEin(kontext));
  fuss.append(einfuegen);
  inhalt.append(arten, bildBox, achsen, gl, fehler, bindung, fuss);
  teile = { arten, bild, mass, achsen, gitter, fehler, bindung, einfuegen };
  schuetzeKnoepfe(inhalt);
  fen = fenster({ id: 'achsenkreuz', titel: 'achsenkreuz.titel', inhalt, breite: 460, hoehe: 640, klasse: 'fenster-achsenkreuz' });
  beiSprachwechsel(() => { uebersetze(fen.el); baueAchsen(); male(); });
  baueAchsen();
  uebersetze(fen.el);
  for (const n of ['seite', 'einstellungen', 'dokument', 'objekte']) {
    k.an(n, () => { if (!fen.offen) return; if (gebunden && !objekt(k)) { gebunden = null; zeigeBindung(); } male(); });
  }
}

export function achsenkreuzOffen() {
  return !!(fen && fen.offen);
}

/// öffnet das Fenster; mit id werden die Werte dieses Achsenkreuzes geladen und Änderungen gelten sofort für es
export function oeffneAchsenkreuz(k, id = null) {
  kontext = k;
  if (!fen) baue(k);
  if (id) {
    const o = k.seite().objekte.find((q) => q.id === id && q.typ === 'achsenkreuz');
    if (o) {
      gebunden = id;
      werte = { art: artVon(o), xa: { ...o.xa }, ya: { ...o.ya }, gitter: o.gitter !== false };
      baueAchsen();
    }
  } else if (fen.offen) { fen.schliessen(); return; }
  else gebunden = null;
  zeigeBindung();
  if (!fen.offen) fen.oeffnen();
  requestAnimationFrame(male);
}
