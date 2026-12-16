// fang.js – Fangen (Magnet) an Punkten, Schnittpunkten, Linien, Raster und Winkeln (rein, ohne DOM).
//   fange(x, y, quellen, opt) → { x, y, art, objekte: [ids], linie? }
//   art: 'punkt' | 'ende' | 'schnitt' | 'mitte' | 'zentrum' | 'linie' | 'raster' | 'winkel' | 'frei'
//   quellen = { objekte: [Objekte der Seite], linien: [Linien (schnitt.js), wahlweise mit id], punkte: [[x, y, art]] }
//   opt = { radius (mm), raster (mm oder 0), ausser (Set von ids), arten (Set oder null), von: [x, y],
//           winkelSchritt (Grad oder 0) }
// Rangfolge: 1. Punkte, Endpunkte, Schnittpunkte (der nächste); 2. Mittelpunkte und Zentren; 3. auf einer Linie
// (mit von + winkelSchritt bevorzugt der Schnitt des Winkelstrahls mit der Linie); 4. Raster; 5. Winkel-Fang
// (höchstens 3° Abweichung, Länge bleibt); 6. frei. Versteckte Objekte fangen nicht, gesperrte schon.
// Schnittpunkte werden nur zwischen Linien gesucht, die selbst innerhalb des Radius am Zeiger vorbeilaufen.
import { typDef, grenzen, unbegrenzt, fangPunkte, fangLinien } from '../modell/objekte.js';
import { schnitt, naechsterPunkt } from './schnitt.js';

const RANG = { punkt: 1, ende: 1, schnitt: 1, mitte: 2, zentrum: 2 };
const MAX_LINIEN = 40;          // höchstens so viele nahe Linien gehen in die Schnittpunktsuche
const WINKEL_SPIEL = 3;         // Grad

export function fange(x, y, quellen = {}, opt = {}) {
  const R = opt.radius || 0;
  const ausser = opt.ausser || null;
  const arten = opt.arten || null;
  const erlaubt = (a) => !arten || arten.has(a);

  let best1 = null, best2 = null;   // { x, y, art, d, objekte }
  const nimm = (x1, y1, art, ids) => {
    if (!erlaubt(art)) return;
    const d = Math.hypot(x1 - x, y1 - y);
    if (d > R) return;
    const rang = RANG[art] || 1;
    const b = rang === 1 ? best1 : best2;
    if (b && d >= b.d - 1e-9) return;
    const k = { x: x1, y: y1, art, d, objekte: ids };
    if (rang === 1) best1 = k; else best2 = k;
  };

  const nahe = [];                  // { l, id, d, p }
  const pruefeLinie = (l, id) => {
    const p = naechsterPunkt(l, x, y);
    if (p.abstand <= R) nahe.push({ l, id, d: p.abstand, p });
  };

  for (const o of quellen.objekte || []) {
    if (o.versteckt || (ausser && ausser.has(o.id))) continue;
    if (!unbegrenzt(o)) {
      const d = typDef(o);
      const g = d.fangGrenzen ? d.fangGrenzen(o) : grenzen(o);
      if (x < g[0] - R || y < g[1] - R || x > g[2] + R || y > g[3] + R) continue;
    }
    for (const p of fangPunkte(o)) nimm(p[0], p[1], p[2] || 'punkt', [o.id]);
    for (const l of fangLinien(o)) pruefeLinie(l, o.id);
  }
  for (const l of quellen.linien || []) {
    if (l.id !== undefined && ausser && ausser.has(l.id)) continue;
    pruefeLinie(l, l.id);
  }
  for (const p of quellen.punkte || []) nimm(p[0], p[1], p[2] || 'punkt', []);

  // Schnittpunkte der nahen Linien
  if (erlaubt('schnitt') && nahe.length > 1) {
    if (nahe.length > MAX_LINIEN) { nahe.sort((a, b) => a.d - b.d); nahe.length = MAX_LINIEN; }
    for (let i = 0; i < nahe.length; i++) {
      for (let j = i + 1; j < nahe.length; j++) {
        const ids = idsVon(nahe[i].id, nahe[j].id);
        for (const s of schnitt(nahe[i].l, nahe[j].l)) nimm(s[0], s[1], 'schnitt', ids);
      }
    }
  }

  if (best1) return ergebnis(best1);
  if (best2) return ergebnis(best2);

  // auf einer Linie
  if (nahe.length && erlaubt('linie')) {
    const strahl = winkelStrahl(x, y, opt);
    if (strahl) {
      let b = null;
      for (const n of nahe) {
        for (const s of schnitt(strahl, n.l)) {
          const d = Math.hypot(s[0] - x, s[1] - y);
          if (d <= R && (!b || d < b.d)) b = { x: s[0], y: s[1], d, n };
        }
      }
      if (b) return { x: b.x, y: b.y, art: 'linie', objekte: idsVon(b.n.id), linie: b.n.l };
    }
    let n = nahe[0];
    for (const m of nahe) if (m.d < n.d) n = m;
    return { x: n.p.x, y: n.p.y, art: 'linie', objekte: idsVon(n.id), linie: n.l };
  }

  // Raster
  if (opt.raster > 0 && erlaubt('raster')) {
    const gx = Math.round(x / opt.raster) * opt.raster, gy = Math.round(y / opt.raster) * opt.raster;
    if (Math.hypot(gx - x, gy - y) <= R) return { x: gx, y: gy, art: 'raster', objekte: [] };
  }

  // Winkel-Fang
  if (opt.von && opt.winkelSchritt > 0 && erlaubt('winkel')) {
    const vx = opt.von[0], vy = opt.von[1];
    const len = Math.hypot(x - vx, y - vy);
    if (len > 0) {
      const w = Math.atan2(-(y - vy), x - vx) * 180 / Math.PI;
      const z = Math.round(w / opt.winkelSchritt) * opt.winkelSchritt;
      if (Math.abs(w - z) <= WINKEL_SPIEL) {
        const r = z * Math.PI / 180;
        return { x: vx + len * Math.cos(r), y: vy - len * Math.sin(r), art: 'winkel', objekte: [] };
      }
    }
  }

  return { x, y, art: 'frei', objekte: [] };
}

function ergebnis(k) {
  return { x: k.x, y: k.y, art: k.art, objekte: k.objekte };
}

/// Kennungen ohne Doppelte und ohne undefined
function idsVon(...ids) {
  const erg = [];
  for (const id of ids) if (id !== undefined && id !== null && !erg.includes(id)) erg.push(id);
  return erg;
}

/// Halbgerade von opt.von in der nächsten Vielfachen-Richtung des Winkelschritts (oder null)
function winkelStrahl(x, y, opt) {
  if (!opt.von || !(opt.winkelSchritt > 0)) return null;
  const vx = opt.von[0], vy = opt.von[1];
  if (x === vx && y === vy) return null;
  const w = Math.atan2(-(y - vy), x - vx) * 180 / Math.PI;
  const r = Math.round(w / opt.winkelSchritt) * opt.winkelSchritt * Math.PI / 180;
  return { art: 'halbgerade', a: [vx, vy], b: [vx + Math.cos(r), vy - Math.sin(r)] };
}

// MARK: Fang beim Verschieben ganzer Objekte

const MAX_BEWEGT = 400;         // höchstens so viele Fangpunkte der bewegten Objekte werden geprüft
const RASTER_ANTEIL = 0.35;     // Raster-Fang beim Verschieben: höchstens dieser Anteil der Rasterweite

/// Fang beim Verschieben (und beim Verschieben einer Kopie): Die Objekte `bewegt` sollen um (dx|dy) mm versetzt
/// werden; gesucht ist der nächstliegende Versatz, bei dem einer ihrer Fangpunkte genau auf einem Fangpunkt der
/// Objekte `uebrige` liegt (Kopf an Fuß bei Vektoren, Ecke an Ecke, Punkt auf Punkt).
///   opt = { radius (mm), raster (mm oder 0), ausser (Set von ids, die nicht als Ziel zählen), linien: true }
///   → { dx, dy, art: 'ende' | 'punkt' | 'mitte' | 'zentrum' | 'linie' | 'raster' | 'frei', x, y, objekte }
/// Rangfolge wie bei fange(): 1. Punkt/Endpunkt auf Punkt/Endpunkt; 2. Paare mit Mitte oder Zentrum; 3. Punkt oder
/// Endpunkt auf eine Linie; 4. Raster (ein Punkt oder Endpunkt auf einen Rasterpunkt, kleinste Korrektur); 5. frei.
/// (x|y) ist die Stelle der Markierung. Objekte ohne Fangpunkte (Freihand, Text) bleiben frei.
export function fangeVersatz(bewegt, uebrige, dx, dy, opt = {}) {
  const frei = { dx, dy, art: 'frei', x: 0, y: 0, objekte: [] };
  const R = opt.radius || 0;
  if (!(R > 0) || !bewegt || !bewegt.length) return frei;
  const ausser = opt.ausser || null;

  // Fangpunkte der bewegten Objekte am neuen Ort und ihre Grenzen
  const eigene = [];
  let g = null;
  for (const o of bewegt) {
    if (o.versteckt) continue;
    for (const p of fangPunkte(o)) {
      if (eigene.length >= MAX_BEWEGT) break;
      const x = p[0] + dx, y = p[1] + dy;
      eigene.push([x, y, p[2] || 'punkt']);
      if (!g) g = [x, y, x, y];
      else { if (x < g[0]) g[0] = x; if (y < g[1]) g[1] = y; if (x > g[2]) g[2] = x; if (y > g[3]) g[3] = y; }
    }
  }
  if (!eigene.length) return frei;

  const rang = (a) => RANG[a] || 1;
  let best1 = null, best2 = null, bestL = null;   // { ex, ey, d, x, y, art, id }
  const starke = eigene.filter((p) => rang(p[2]) === 1);
  for (const o of uebrige || []) {
    if (o.versteckt || (ausser && ausser.has(o.id))) continue;
    if (!unbegrenzt(o)) {
      const d = typDef(o);
      const b = d.fangGrenzen ? d.fangGrenzen(o) : grenzen(o);
      if (g[2] < b[0] - R || g[3] < b[1] - R || g[0] > b[2] + R || g[1] > b[3] + R) continue;
    }
    for (const q of fangPunkte(o)) {
      const rq = rang(q[2] || 'punkt');
      for (const p of eigene) {
        const ex = q[0] - p[0], ey = q[1] - p[1];
        if (Math.abs(ex) > R || Math.abs(ey) > R) continue;
        const d = Math.hypot(ex, ey);
        if (d > R) continue;
        const r = Math.max(rq, rang(p[2]));
        const b = r === 1 ? best1 : best2;
        if (b && d >= b.d - 1e-9) continue;
        const k = { ex, ey, d, x: q[0], y: q[1], art: r === 1 ? (q[2] || 'punkt') : (rq === 2 ? q[2] : p[2]), id: o.id };
        if (r === 1) best1 = k; else best2 = k;
      }
    }
    if (opt.linien !== false && !best1) {
      for (const l of fangLinien(o)) {
        for (const p of starke) {
          const n = naechsterPunkt(l, p[0], p[1]);
          if (n.abstand > R || (bestL && n.abstand >= bestL.d - 1e-9)) continue;
          bestL = { ex: n.x - p[0], ey: n.y - p[1], d: n.abstand, x: n.x, y: n.y, art: 'linie', id: o.id };
        }
      }
    }
  }
  const b = best1 || best2 || bestL;
  if (b) return { dx: dx + b.ex, dy: dy + b.ey, art: b.art, x: b.x, y: b.y, objekte: idsVon(b.id) };

  // Raster: der Punkt oder Endpunkt mit der kleinsten Korrektur
  if (opt.raster > 0) {
    const s = opt.raster, rr = Math.min(R, s * RASTER_ANTEIL);
    let br = null;
    for (const p of starke.length ? starke : eigene) {
      const gx = Math.round(p[0] / s) * s, gy = Math.round(p[1] / s) * s;
      const d = Math.hypot(gx - p[0], gy - p[1]);
      if (d <= rr && (!br || d < br.d - 1e-9)) br = { ex: gx - p[0], ey: gy - p[1], d, x: gx, y: gy };
    }
    if (br) return { dx: dx + br.ex, dy: dy + br.ey, art: 'raster', x: br.x, y: br.y, objekte: [] };
  }
  return frei;
}
