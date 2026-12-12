// zahlformat.js – Zahlen und Größen für die Anzeige: Dezimalkomma in Deutsch und Französisch, Punkt in Englisch,
// schmales geschütztes Leerzeichen vor der Einheit („4,3 cm“, „230 V“), kein Leerzeichen vor ° („37°“).
import { sprache } from '../i18n.js';

export const SCHMAL = ' ';
export const MINUS = '−';

/// Zahl mit fester Stellenzahl; opt: { sprache, kuerzen: Nullen am Ende weglassen }
export function zahl(wert, stellen = 1, opt = {}) {
  if (!Number.isFinite(wert)) return '–';
  const f = Math.pow(10, stellen);
  let r = Math.round(wert * f) / f;
  if (Object.is(r, -0)) r = 0;
  let s = Math.abs(r).toFixed(stellen);
  if (opt.kuerzen && s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  if ((opt.sprache || sprache()) !== 'en') s = s.replace('.', ',');
  return (r < 0 ? MINUS : '') + s;
}

export function mitEinheit(wert, stellen, einheit, opt = {}) {
  const z = zahl(wert, stellen, opt);
  if (!einheit) return z;
  return einheit === '°' ? z + einheit : z + SCHMAL + einheit;
}

/// Länge aus mm als cm-Angabe („7,3 cm“)
export function laengeCm(mm, stellen = 1, opt = {}) { return mitEinheit(mm / 10, stellen, 'cm', opt); }

export function winkelGrad(grad, stellen = 1, opt = {}) { return mitEinheit(grad, stellen, '°', opt); }

/// liest eine Zahl mit Komma oder Punkt; NaN, wenn es keine ist
export function liesZahl(text) {
  const s = String(text).trim().replace(/\s/g, '').replace(MINUS, '-').replace(',', '.');
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? parseFloat(s) : NaN;
}
