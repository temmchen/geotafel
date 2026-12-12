// vorlagen.js – fertige Seitenvorlagen (rein, ohne DOM). Jede Vorlage liefert mit erstelle(t) frische Objekte
// (nur Strecken und Texte, alle gesperrt) und das passende Papier; t ist die Übersetzungsfunktion für Beschriftungen.
// Lage in Weltkoordinaten (mm, y nach unten); der Ursprung der Diagramme liegt bei (0|0).
import { neueId } from './objekte.js';

const ACHSE = { farbe: 'tinte', staerke: 0.5, art: 'voll' };
const FEIN = { farbe: 'tinte', staerke: 0.35, art: 'voll' };
const HILFE = { farbe: 'grau', staerke: 0.35, art: 'strich' };

function strecke(x0, y0, x1, y1, stil = ACHSE) {
  return { id: neueId(), typ: 'strecke', von: [x0, y0], bis: [x1, y1], stil: { ...stil }, gesperrt: true };
}

/// Text; (x|y) ist die linke obere Ecke, ausrichtung verschiebt ihn um die geschätzte Breite
function text(x, y, inhalt, groesse = 4, ausrichtung = 'links', kursiv = false) {
  const breite = String(inhalt).length * groesse * 0.55;
  const dx = ausrichtung === 'mitte' ? -breite / 2 : ausrichtung === 'rechts' ? -breite : 0;
  const o = { id: neueId(), typ: 'text', x: x + dx, y, text: String(inhalt), groesse, stil: { farbe: 'tinte' }, gesperrt: true };
  if (kursiv) o.kursiv = true;
  return o;
}

/// Pfeilspitze aus zwei Strecken an (x|y), Richtung in Grad (mathematisch, y nach oben)
function spitze(x, y, grad, laenge = 3, stil = ACHSE) {
  const w = grad * Math.PI / 180, o = 25 * Math.PI / 180;
  const a = [];
  for (const s of [w + Math.PI - o, w + Math.PI + o]) {
    a.push(strecke(x, y, x + laenge * Math.cos(s), y - laenge * Math.sin(s), stil));
  }
  return a;
}

/// waagrechte und senkrechte Achse mit Pfeilen durch (0|0)
function achsen(xmin, xmax, ymin, ymax) {
  return [
    strecke(xmin, 0, xmax, 0), ...spitze(xmax, 0, 0),
    strecke(0, -ymin, 0, -ymax), ...spitze(0, -ymax, 90),
  ];
}

function koordinatensystem() {
  const n = 8, m = 6, o = achsen(-n * 10 - 5, n * 10 + 8, -m * 10 - 5, m * 10 + 8);
  for (let i = -n; i <= n; i++) {
    if (!i) continue;
    o.push(strecke(i * 10, -1.5, i * 10, 1.5, FEIN));
    o.push(text(i * 10, 2.5, String(i).replace('-', '−'), 3.5, 'mitte'));
  }
  for (let j = -m; j <= m; j++) {
    if (!j) continue;
    o.push(strecke(-1.5, -j * 10, 1.5, -j * 10, FEIN));
    o.push(text(-3, -j * 10 - 2.2, String(j).replace('-', '−'), 3.5, 'rechts'));
  }
  o.push(text(-2.5, 2.5, '0', 3.5, 'rechts'));
  o.push(text(n * 10 + 6, -8, 'x', 5, 'links', true));
  o.push(text(3, -m * 10 - 10, 'y', 5, 'links', true));
  return { papier: 'karo5', objekte: o };
}

function zeigerdiagramm() {
  const o = achsen(-75, 85, -55, 65);
  o.push(text(80, -9, 'Re', 5, 'links', true));
  o.push(text(3, -66, 'Im', 5, 'links', true));
  o.push(text(-2.5, 2, '0', 3.5, 'rechts'));
  return { papier: 'karo5', objekte: o };
}

/// Maßstab des Liniendiagramms: 0,5 mm je Grad (360° = 18 cm)
export const MM_JE_GRAD = 0.5;

function liniendiagramm() {
  const b = 360 * MM_JE_GRAD;
  const o = [strecke(-5, 0, b + 12, 0), ...spitze(b + 12, 0, 0), strecke(0, 50, 0, -55), ...spitze(0, -55, 90)];
  for (let w = 30; w <= 360; w += 30) {
    const x = w * MM_JE_GRAD, gross = w % 90 === 0;
    o.push(strecke(x, gross ? -2.5 : -1.5, x, gross ? 2.5 : 1.5, gross ? ACHSE : FEIN));
    if (gross) o.push(strecke(x, -45, x, 45, HILFE));
  }
  for (let w = 0; w <= 360; w += 90) o.push(text(w * MM_JE_GRAD + (w ? 0 : 2), 3.5, w + '°', 3.5, w ? 'mitte' : 'links'));
  o.push(text(b + 8, -9, 'ωt', 5, 'links', true));
  return { papier: 'karo5', objekte: o };
}

function drehstrom() {
  const r = 60, o = [];
  const namen = ['U1N', 'U2N', 'U3N'];
  // U1N nach oben, U2N und U3N je 120° im Uhrzeigersinn weiter (Phasenfolge 1, 2, 3)
  [90, -30, -150].forEach((grad, i) => {
    const w = grad * Math.PI / 180, c = Math.cos(w), s = Math.sin(w);
    o.push(strecke(0, 0, r * c, -r * s, { farbe: 'grau', staerke: 0.5, art: 'strich' }));
    const lx = (r + 6) * c, ly = -(r + 6) * s;
    o.push(text(lx, ly - 2.5, String(i + 1), 5, 'mitte'));
    o.push(text(lx, ly + 3.5, namen[i], 3.5, 'mitte', true));
  });
  o.push(text(3, 1, 'N', 4));
  return { papier: 'karo5', objekte: o };
}

/// Arbeitsblatt im Format A4 hoch mit Rand 10 mm und Kopfzeile Klasse | Datum | Thema
function arbeitsblatt(t) {
  const b = 190, h = 277, k = 12;
  const o = [strecke(0, 0, b, 0), strecke(b, 0, b, h), strecke(b, h, 0, h), strecke(0, h, 0, 0), strecke(0, k, b, k),
    strecke(42, 0, 42, k), strecke(88, 0, 88, k)];
  o.push(text(2, 1.5, t('vorlage.kopf.klasse'), 3));
  o.push(text(44, 1.5, t('vorlage.kopf.datum'), 3));
  o.push(text(90, 1.5, t('vorlage.kopf.thema'), 3));
  return { papier: 'karo5', tafel: 'weiss', objekte: o };
}

/// Liste der Vorlagen; name ist ein Sprachschlüssel
export const VORLAGEN = [
  { id: 'koordinatensystem', name: 'vorlage.koordinatensystem', erstelle: koordinatensystem },
  { id: 'zeigerdiagramm', name: 'vorlage.zeigerdiagramm', erstelle: zeigerdiagramm },
  { id: 'liniendiagramm', name: 'vorlage.liniendiagramm', erstelle: liniendiagramm },
  { id: 'drehstrom', name: 'vorlage.drehstrom', erstelle: drehstrom },
  { id: 'arbeitsblatt', name: 'vorlage.arbeitsblatt', erstelle: (t = (s) => s) => arbeitsblatt(t) },
];

export function vorlage(id) {
  return VORLAGEN.find((v) => v.id === id) || null;
}
