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
