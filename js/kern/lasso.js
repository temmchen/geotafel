// lasso.js – Auswahl mit einer frei gezogenen Schleife (rein, ohne DOM).
// istLasso(spur) entscheidet, ob eine gezogene Spur eine Schleife ist (dann Lasso) oder ein Strich von Ecke zu Ecke
// (dann Auswahlrechteck aus Anfangs- und Endpunkt). Ein Objekt liegt im Lasso, wenn alle seine Stichproben darin
// liegen (Stützpunkte von Strichen und Vielecken, Punkte auf Kreisen und Bögen, sonst die Ecken der Grenzen).
import { grenzen } from '../modell/objekte.js';
import { polygonEnthaelt } from './geometrie.js';

const KREIS_PROBEN = 12;

/// Länge eines Streckenzugs [x0, y0, x1, y1, …]
export function zugLaenge(p) {
  let l = 0;
  for (let i = 2; i + 1 < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  return l;
}

/// Fläche des geschlossenen Zugs (Betrag, Gaußsche Trapezformel)
export function zugFlaeche(p) {
  const n = p.length - (p.length % 2);
  let a = 0;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) a += (p[j] + p[i]) * (p[j + 1] - p[i + 1]);
  return Math.abs(a) / 2;
}

/// Ist die Spur [x0, y0, …] (beliebige Einheit, z. B. Bildschirmpixel) eine Schleife? Ja, wenn sie nahe am Anfang
/// endet, deutlich länger ist als ihre Ausdehnung und eine merkliche Fläche umschließt. minEnde: Mindestabstand,
/// den das Ende vom Anfang haben darf (in derselben Einheit).
export function istLasso(p, minEnde = 24) {
  const n = p.length - (p.length % 2);
  if (n < 8) return false;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i += 2) {
    x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]);
    y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
  }
  const diag = Math.hypot(x1 - x0, y1 - y0);
  if (!(diag > 0)) return false;
  const ende = Math.hypot(p[n - 2] - p[0], p[n - 1] - p[1]);
  return ende <= Math.max(minEnde, 0.3 * diag) && zugLaenge(p) >= 1.5 * diag && zugFlaeche(p) >= 0.08 * diag * diag;
}

/// Stichproben eines Objekts als flache Liste [x0, y0, …]
export function stichproben(o) {
  switch (o.typ) {
    case 'strich':
    case 'polygon':
      return Array.isArray(o.punkte) ? o.punkte.slice(0, o.punkte.length - (o.punkte.length % 2)) : [];
    case 'strecke':
    case 'gerade':
    case 'halbgerade':
      return [o.von[0], o.von[1], o.bis[0], o.bis[1]];
    case 'punkt':
      return [o.x, o.y];
    case 'kreis':
    case 'bogen': {
      const a = o.typ === 'bogen' ? o.start : 0, e = o.typ === 'bogen' ? o.ende : 2 * Math.PI;
      const erg = [];
      for (let i = 0; i <= KREIS_PROBEN; i++) {
        const w = a + (e - a) * i / KREIS_PROBEN;
        erg.push(o.mitte[0] + o.r * Math.cos(w), o.mitte[1] - o.r * Math.sin(w));
      }
      return erg;
    }
    case 'ellipse': {
      const erg = [], d = o.drehung || 0, c = Math.cos(d), s = Math.sin(d);
      for (let i = 0; i < KREIS_PROBEN; i++) {
        const t = 2 * Math.PI * i / KREIS_PROBEN;
        const u = o.rx * Math.cos(t), v = o.ry * Math.sin(t);   // im Achsensystem (v nach oben)
        erg.push(o.mitte[0] + u * c - v * s, o.mitte[1] - (u * s + v * c));
      }
      return erg;
    }
    case 'gruppe':
      return (o.objekte || []).flatMap((k) => stichproben(k));
    default: {
      const g = grenzen(o);
      return [g[0], g[1], g[2], g[1], g[2], g[3], g[0], g[3]];
    }
  }
}

/// liegt das Objekt ganz im Lasso (Vieleck [x0, y0, …] in Welt-mm)?
export function imLasso(o, lasso) {
  const p = stichproben(o);
  if (!p.length) return false;
  for (let i = 0; i + 1 < p.length; i += 2) if (!polygonEnthaelt(lasso, p[i], p[i + 1])) return false;
  return true;
}

/// sichtbare (und ohne mitGesperrten nicht gesperrte) Objekte ganz im Lasso
export function objekteImLasso(objekte, lasso, mitGesperrten = false) {
  if (lasso.length < 6) return [];
  return objekte.filter((o) => !o.versteckt && (mitGesperrten || !o.gesperrt) && imLasso(o, lasso));
}
