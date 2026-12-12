// diagramm.js – Werkzeug Diagramm (Gruppe 'darstellen', Taste D) und Aktion „Drehzeiger“.
// Rahmen aufziehen legt ein Diagramm in dieser Größe an, Antippen der leeren Tafel eines in Standardgröße (Vorlage
// in der Kontextleiste); danach öffnet sich das Einstellungsfenster. Auf einem Diagramm zeigt die Ablesehilfe:
// Finger, Stift oder Maus auf der Kurve → Punkt, Hilfslinien und x/y-Werte (die Anzeige bleibt kurz stehen).
// Doppeltipp auf ein Diagramm (Werkzeug Diagramm oder Auswahl) öffnet das Einstellungsfenster.
// Einfügen (Strg/⌘ + V) einer Tabelle, während genau ein Diagramm gewählt ist: Messwerte als Wertetabelle.
// app.js ruft einrichten(k) auf.
import { registriereWerkzeug, registriereAktion } from './register.js';
import { neueId, treffer } from '../modell/objekte.js';
import '../modell/typen-diagramm.js';
import { ableseText, zeichneLaeufe } from '../ansicht/zeichner-diagramm.js';
import { tafel } from '../ansicht/stile.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { meldung } from '../oberflaeche/meldung.js';
import { neuesDiagramm, ablesen, abbildung, liesTabelle, bereichFuerPunkte, VORLAGEN } from '../kern/diagramm.js';
import { oeffneDiagrammEingabe, diagrammEingabeOffen, schliesseDiagrammEingabe } from '../panels/diagramm-eingabe.js';
import { einrichten as rotationEinrichten, oeffneRotation } from '../panels/rotation.js';

export const DIAGRAMM_STIL = { vorlage: 'leer' };
const STANDARD = { b: 130, h: 85 };      // mm
const MIN_ZUG = 20;                        // mm: kleinere Rahmen gelten als Tipp
const TREFFER_PX = 6;
const ABLESEN_PX = 26;                     // Fangweite der Ablesehilfe in Bildschirmpixeln
const STEHEN_MS = 2600;                    // so lange bleibt die Ablesung nach dem Loslassen stehen

if (!hatSymbol('rotation')) {
  registriereSymbol('rotation', '<circle cx="7.5" cy="12" r="5.5" stroke-dasharray="1.6 2.2"/><path d="M7.5 12l4-3.6"/>' +
    '<path d="M13 12c1.2-4.5 2.6-6 4-6s2.8 1.5 4 6"/><path d="M11.5 8.4H21" stroke-dasharray="1.4 1.6"/>');
}

const stilVon = (k) => k.stil('diagramm', DIAGRAMM_STIL);

let zug = null;          // { art: 'rahmen', a: [x, y], b: [x, y] } | { art: 'ablesen', id }
let ablesung = null;     // { id, wert: Ergebnis von ablesen() }
let stehTimer = 0;

/// aktuelle Ablesung { id, wert: { quelle, x, y, mm, achse } } oder null (für Prüfungen)
export const ablesungJetzt = () => (ablesung ? JSON.parse(JSON.stringify(ablesung)) : null);

/// oberstes Diagramm an der Stelle (oder null)
export function diagrammBei(k, x, y, px = TREFFER_PX) {
  const tol = px / k.kamera.massstab;
  const liste = k.seite().objekte;
  for (let i = liste.length - 1; i >= 0; i--) {
    const o = liste[i];
    if (o.typ === 'diagramm' && !o.versteckt && treffer(o, x, y, tol)) return o;
  }
  return null;
}

function neuesObjekt(k, x, y, b, h) {
  const v = stilVon(k).vorlage;
  return { id: neueId(), ...neuesDiagramm(x, y, b, h, { vorlage: VORLAGEN[v] ? v : 'leer' }) };
}

function lege(k, o) {
  k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: o });
  k.setzeAuswahl([o.id]);
  oeffneDiagrammEingabe(k, o.id);
}

function lies(k, o, e) {
  const a = ablesen(o, e.x, e.y, ABLESEN_PX / k.kamera.massstab);
  ablesung = a ? { id: o.id, wert: a } : null;
  k.plane('aktiv');
}

function stehenLassen(k) {
  clearTimeout(stehTimer);
  stehTimer = setTimeout(() => { ablesung = null; k.plane('aktiv'); }, STEHEN_MS);
}

/// Ablesung zeichnen (Weltkoordinaten): Hilfslinien zu den Achsen, Punkt, Kasten mit x und y
function zeichneAblesung(ctx, u, k) {
  const o = k.seite().objekte.find((x) => x.id === ablesung.id);
  if (!o) return;
  const a = ablesung.wert;
  const ab = abbildung(o);
  const px = 1 / k.kamera.massstab;
  const [x, y] = a.mm;
  const farbe = u.farbe((o.quellen[a.quelle] && o.quellen[a.quelle].farbe) || 'blau');
  ctx.save();
  ctx.strokeStyle = farbe;
  ctx.lineWidth = 1.5 * px;
  ctx.setLineDash([5 * px, 4 * px]);
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x, ab.xAchseY);
  ctx.moveTo(x, y); ctx.lineTo(a.achse === 'y2' ? ab.x1 : ab.yAchseX, y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = farbe;
  ctx.beginPath();
  ctx.arc(x, y, 6 * px, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = tafel(u.tafel).grund;
  ctx.lineWidth = 2 * px;
  ctx.stroke();
  // Kasten mit den Werten, rechts oben neben dem Punkt (innerhalb des Bildschirms)
  const t = ableseText(o, a);
  const g = 16 * px;
  const grund = u.dunkel ? '#1D2026' : '#FFFFFF';
  const schrift = u.dunkel ? '#F2F3F5' : '#15171B';
  const b = 150 * px, h = 2.7 * g;
  let bx = x + 12 * px, by = y - h - 12 * px;
  const s = u.sicht;
  if (s) {
    if (bx + b > s[2]) bx = x - b - 12 * px;
    if (by < s[1]) by = y + 12 * px;
  }
  ctx.fillStyle = grund;
  ctx.strokeStyle = farbe;
  ctx.lineWidth = 2 * px;
  ctx.beginPath();
  ctx.rect(bx, by, b, h);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = schrift;
  zeichneLaeufe(ctx, t.x, bx + 8 * px, by + 0.8 * g, g, 'links');
  zeichneLaeufe(ctx, t.y, bx + 8 * px, by + 1.9 * g, g, 'links');
  ctx.restore();
}

registriereWerkzeug({
  id: 'diagramm',
  gruppe: 'darstellen',
  symbol: 'diagramm',
  taste: 'D',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
  zeiger: 'crosshair',
  stil: DIAGRAMM_STIL,
  eigeneOptionen: () => [{
    art: 'wahl', id: 'vorlage', text: 'diagramm.startart',
    werte: Object.keys(VORLAGEN).map((v) => ({ wert: v, text: 'diagramm.start.' + v })),
    lies: (k) => stilVon(k).vorlage,
    setze: (k, w) => k.setzeStil('diagramm', { vorlage: w }),
  }],
  beginn(e, k) {
    clearTimeout(stehTimer);
    const o = diagrammBei(k, e.x, e.y);
    if (o) { zug = { art: 'ablesen', id: o.id }; lies(k, o, e); return; }
    ablesung = null;
    zug = { art: 'rahmen', a: [e.x, e.y], b: [e.x, e.y] };
  },
  zug(e, k) {
    if (!zug) return;
    if (zug.art === 'ablesen') {
      const o = k.seite().objekte.find((x) => x.id === zug.id);
      if (o) lies(k, o, e);
      return;
    }
    zug.b = [e.x, e.y];
    k.plane('aktiv');
  },
  ende(e, k) {
    const z = zug;
    zug = null;
    if (!z) return;
    if (z.art === 'ablesen') { stehenLassen(k); return; }
    const b = Math.abs(z.b[0] - z.a[0]), h = Math.abs(z.b[1] - z.a[1]);
    k.plane('aktiv');
    if (b < MIN_ZUG || h < MIN_ZUG) return;     // der Tipp legt ein Diagramm in Standardgröße an
    lege(k, neuesObjekt(k, Math.min(z.a[0], z.b[0]), Math.min(z.a[1], z.b[1]), b, h));
  },
  abbruch(k) { zug = null; k.plane('aktiv'); },
  tipp(e, k) {
    if (diagrammBei(k, e.x, e.y)) return;          // Ablesung steht schon
    if (diagrammEingabeOffen()) { schliesseDiagrammEingabe(); return; }
    lege(k, neuesObjekt(k, e.x - STANDARD.b / 2, e.y - STANDARD.h / 2, STANDARD.b, STANDARD.h));
  },
  zeichneAktiv(ctx, u, k) {
    if (zug && zug.art === 'rahmen') {
      const b = Math.abs(zug.b[0] - zug.a[0]), h = Math.abs(zug.b[1] - zug.a[1]);
      if (b < 1 && h < 1) return;
      u.inWelt(ctx);
      const px = 1 / k.kamera.massstab;
      ctx.strokeStyle = u.farbe('blau');
      ctx.lineWidth = 1.5 * px;
      ctx.setLineDash([6 * px, 4 * px]);
      ctx.strokeRect(Math.min(zug.a[0], zug.b[0]), Math.min(zug.a[1], zug.b[1]), b, h);
      return;
    }
    if (ablesung) { u.inWelt(ctx); zeichneAblesung(ctx, u, k); }
  },
  deaktiviert(k) { zug = null; ablesung = null; clearTimeout(stehTimer); k.plane('aktiv'); },
});

registriereAktion({
  id: 'rotation',
  gruppe: 'darstellen',
  symbol: 'rotation',
  taste: 'O',
  ausfuehren: (k) => oeffneRotation(k),
});

/// übernimmt eine Tabelle (Text) als Messwerte in das Diagramm o (EINE Operation); liefert die Zahl der Punkte
export function fuegeTabelleEin(k, o, text) {
  const t = liesTabelle(text);
  if (t.punkte.length < 2) return 0;
  const quellen = (o.quellen || []).map((q) => ({ ...q }));
  let i = quellen.findIndex((q) => q.art === 'werte');
  if (i < 0) {
    quellen.push({ art: 'werte', punkte: t.punkte, darstellung: 'punkte', name: (t.kopf && t.kopf[1] && t.kopf[1].formel) || '', farbe: 'blau' });
    i = quellen.length - 1;
  } else quellen[i] = { ...quellen[i], punkte: t.punkte };
  const felder = { quellen };
  // nur Messwerte im Diagramm: Achsen passend einstellen, Formelzeichen und Einheit aus der Kopfzeile
  if (quellen.length === 1) {
    const b = bereichFuerPunkte(t.punkte);
    const kx = t.kopf && t.kopf[0], ky = t.kopf && t.kopf[1];
    felder.achsen = {
      ...o.achsen,
      x: { ...o.achsen.x, ...b.x, log: false, ...(kx ? { formel: kx.formel, einheit: kx.einheit } : {}) },
      y: { ...o.achsen.y, ...b.y, log: false, ...(ky ? { formel: ky.formel, einheit: ky.einheit } : {}) },
    };
  }
  k.fuehreAus({ art: 'aendern', seite: k.seite().id, id: o.id, felder });
  return t.punkte.length;
}

let eingerichtet = false;

export function einrichten(k) {
  if (eingerichtet) return;
  eingerichtet = true;
  rotationEinrichten(k);
  k.an('doppeltipp', (e) => {
    const w = k.zustand.werkzeug;
    if (w !== 'diagramm' && w !== 'auswahl') return;
    const o = diagrammBei(k, e.x, e.y);
    if (!o) return;
    k.setzeAuswahl([o.id]);
    oeffneDiagrammEingabe(k, o.id);
  });
  k.an('seite', () => { ablesung = null; });
  // Tabelle einfügen, während genau ein Diagramm gewählt ist
  document.addEventListener('paste', (ev) => {
    if (ev.defaultPrevented) return;
    const ziel = ev.target;
    if (ziel && ziel.tagName && (ziel.tagName === 'INPUT' || ziel.tagName === 'TEXTAREA' || ziel.isContentEditable)) return;
    const ids = Array.from(k.zustand.auswahl || []);
    if (ids.length !== 1) return;
    const o = k.seite().objekte.find((x) => x.id === ids[0]);
    if (!o || o.typ !== 'diagramm') return;
    const text = ev.clipboardData ? ev.clipboardData.getData('text/plain') : '';
    if (!text || liesTabelle(text).punkte.length < 2) return;
    ev.preventDefault();      // bild.js und auswahl.js lassen das Ereignis dann liegen
    const n = fuegeTabelleEin(k, o, text);
    meldung(k.t('diagramm.eingefuegt') + ' (' + n + ')', { dauer: 2500 });
  }, true);
}
