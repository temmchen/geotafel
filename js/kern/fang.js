// fang.js – Fangen (Magnet) an Punkten, Schnittpunkten, Linien, Raster und Winkeln (rein, ohne DOM).
//   fange(x, y, quellen, opt) → { x, y, art, objekte: [ids], linie? }
//   art: 'punkt' | 'ende' | 'schnitt' | 'mitte' | 'zentrum' | 'linie' | 'raster' | 'winkel' | 'frei'
//   quellen = { objekte: [Objekte der Seite], linien: [Linien (schnitt.js), wahlweise mit id], punkte: [[x, y, art]] }
//   opt = { radius (mm), raster (mm oder 0), ausser (Set von ids), arten (Set oder null), von: [x, y],
//           winkelSchritt (Grad oder 0), rasterImmer (Raster auch außerhalb des Radius) }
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
    // rasterImmer: auf Raster- und Punktpapier zählt immer der nächste Rasterpunkt (auch stark vergrößert)
    if (opt.rasterImmer || Math.hypot(gx - x, gy - y) <= R) return { x: gx, y: gy, art: 'raster', objekte: [] };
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
const MAX_LINIEN_BEWEGT = 60;   // höchstens so viele Linien der bewegten Objekte werden an fremde Punkte gelegt
const OHNE_RAHMEN = new Set(['strich']);   // Freihand bleibt beim Verschieben frei (Handschrift soll nicht kleben)

/// Fangpunkte eines Objekts für das Verschieben: seine Fangpunkte, beim Kreis zusätzlich die vier Scheitel; Objekte
/// ohne eigene Fangpunkte (Text, Formel, Stempel, Maß …) bekommen die Ecken und die Mitte ihres Rahmens (Art 'rahmen').
export function versatzPunkte(o) {
  const p = fangPunkte(o).map((q) => [q[0], q[1], q[2] || 'punkt']);
  if (o.typ === 'kreis' && o.mitte && o.r > 0) {
    const [mx, my] = o.mitte, r = o.r;
    p.push([mx + r, my, 'punkt'], [mx - r, my, 'punkt'], [mx, my + r, 'punkt'], [mx, my - r, 'punkt']);
  }
  if (!p.length && !unbegrenzt(o) && !OHNE_RAHMEN.has(o.typ)) {
    const g = grenzen(o);
    if (g && g.every(Number.isFinite) && (g[2] > g[0] || g[3] > g[1])) {
      p.push([g[0], g[1], 'rahmen'], [g[2], g[1], 'rahmen'], [g[2], g[3], 'rahmen'], [g[0], g[3], 'rahmen'],
        [(g[0] + g[2]) / 2, (g[1] + g[3]) / 2, 'rahmen']);
    }
  }
  return p;
}

/// Fang beim Verschieben (und beim Verschieben einer Kopie): Die Objekte `bewegt` sollen um (dx|dy) mm versetzt
/// werden; gesucht ist der nächstliegende Versatz, bei dem sie an den Objekten `uebrige` oder am Raster einrasten.
///   opt = { radius (mm), raster (mm oder 0), ausser (Set von ids, die nicht als Ziel zählen), linien: true }
///   → { dx, dy, art: 'ende' | 'punkt' | 'mitte' | 'zentrum' | 'rahmen' | 'linie' | 'raster' | 'flucht' | 'frei',
///       x, y, objekte, flucht?: [[x1, y1, x2, y2], …] }
/// Rangfolge: 1. Punkt/Endpunkt/Ecke auf Punkt/Endpunkt/Ecke (Kopf an Fuß, Kreis-Scheitel, Rahmenecke auf Rahmenecke);
/// 2. Paare mit Mitte oder Zentrum; 3. Punkt auf eine fremde Linie oder eigene Linie an einen fremden Punkt;
/// 4. Raster – waagrecht und senkrecht getrennt, im ganzen Fangradius (höchstens die halbe Rasterweite): Bei sichtbarem
/// Raster liegt ein verschobenes Objekt wie ein gezeichnetes auf dem Raster; 5. Rahmen von Text, Formel, Stempel …
/// in einer Flucht mit anderen solchen Rahmen (Kante an Kante, Mitte an Mitte; je Achse getrennt); 6. frei.
/// (x|y) ist die Stelle der Markierung. Rahmenpunkte rasten nur an Rahmenpunkten ein (ein Text neben einem Punkt
/// bleibt frei), Freihandstriche gar nicht.
export function fangeVersatz(bewegt, uebrige, dx, dy, opt = {}) {
  const frei = { dx, dy, art: 'frei', x: 0, y: 0, objekte: [] };
  const R = opt.radius || 0;
  if (!(R > 0) || !bewegt || !bewegt.length) return frei;
  const ausser = opt.ausser || null;
  const rang = (a) => RANG[a] || 1;

  // Fangpunkte und Linien der bewegten Objekte am neuen Ort und ihre Grenzen
  const eigene = [];          // echte Fangpunkte
  const rahmen = [];          // Rahmenpunkte der Objekte ohne Fangpunkte
  const eigeneLinien = [];
  let g = null;
  for (const o of bewegt) {
    if (o.versteckt) continue;
    for (const p of versatzPunkte(o)) {
      if (eigene.length + rahmen.length >= MAX_BEWEGT) break;
      const x = p[0] + dx, y = p[1] + dy;
      (p[2] === 'rahmen' ? rahmen : eigene).push([x, y, p[2]]);
      if (!g) g = [x, y, x, y];
      else { if (x < g[0]) g[0] = x; if (y < g[1]) g[1] = y; if (x > g[2]) g[2] = x; if (y > g[3]) g[3] = y; }
    }
    if (opt.linien !== false) {
      for (const l of fangLinien(o)) if (eigeneLinien.length < MAX_LINIEN_BEWEGT) eigeneLinien.push(l);
    }
  }
  if (!g && !eigeneLinien.length) return frei;

  let best1 = null, best2 = null, bestL = null;   // { ex, ey, d, x, y, art, id }
  let fluchtX = null, fluchtY = null;             // { e, d, px, py, qx, qy, id }
  const starke = eigene.filter((p) => rang(p[2]) === 1);
  for (const o of uebrige || []) {
    if (o.versteckt || (ausser && ausser.has(o.id))) continue;
    let nahX = true, nahY = true;
    if (g && !unbegrenzt(o)) {
      const d = typDef(o);
      const b = d.fangGrenzen ? d.fangGrenzen(o) : grenzen(o);
      nahX = !(g[2] < b[0] - R || g[0] > b[2] + R);
      nahY = !(g[3] < b[1] - R || g[1] > b[3] + R);
    }
    if (!nahX && !nahY) continue;
    const nah = nahX && nahY;
    const ziele = (nah || rahmen.length) ? versatzPunkte(o) : [];
    for (const q of ziele) {
      const istRahmen = q[2] === 'rahmen';
      if (istRahmen) {
        // Flucht: Rahmen an Rahmen, je Achse getrennt
        for (const p of rahmen) {
          const ex = q[0] - p[0], ey = q[1] - p[1];
          if (Math.abs(ex) <= R && (!fluchtX || Math.abs(ex) < fluchtX.d - 1e-9)) fluchtX = { e: ex, d: Math.abs(ex), px: p[0], py: p[1], qx: q[0], qy: q[1], id: o.id };
          if (Math.abs(ey) <= R && (!fluchtY || Math.abs(ey) < fluchtY.d - 1e-9)) fluchtY = { e: ey, d: Math.abs(ey), px: p[0], py: p[1], qx: q[0], qy: q[1], id: o.id };
        }
      }
      if (!nah) continue;
      const rq = rang(q[2]);
      for (const p of istRahmen ? rahmen : eigene) {
        const ex = q[0] - p[0], ey = q[1] - p[1];
        if (Math.abs(ex) > R || Math.abs(ey) > R) continue;
        const d = Math.hypot(ex, ey);
        if (d > R) continue;
        const r = Math.max(rq, rang(p[2]));
        const b = r === 1 ? best1 : best2;
        if (b && d >= b.d - 1e-9) continue;
        const k = { ex, ey, d, x: q[0], y: q[1], art: r === 1 ? q[2] : (rq === 2 ? q[2] : p[2]), id: o.id };
        if (r === 1) best1 = k; else best2 = k;
      }
      // eigene Linie an einen fremden Punkt oder Endpunkt
      if (!best1 && !istRahmen && rq === 1) {
        for (const l of eigeneLinien) {
          const n = naechsterPunkt(l, q[0] - dx, q[1] - dy);
          if (n.abstand > R || (bestL && n.abstand >= bestL.d - 1e-9)) continue;
          bestL = { ex: q[0] - dx - n.x, ey: q[1] - dy - n.y, d: n.abstand, x: q[0], y: q[1], art: 'linie', id: o.id };
        }
      }
    }
    if (nah && opt.linien !== false && !best1) {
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

  // Raster: je Achse getrennt; es zählt der Punkt oder Endpunkt mit der kleinsten Korrektur
  if (opt.raster > 0 && eigene.length) {
    const s = opt.raster, rr = Math.min(R, s / 2);
    let br = null;
    for (const p of starke.length ? starke : eigene) {
      const gx = Math.round(p[0] / s) * s, gy = Math.round(p[1] / s) * s;
      let ex = gx - p[0], ey = gy - p[1];
      const okX = Math.abs(ex) <= rr + 1e-9, okY = Math.abs(ey) <= rr + 1e-9;
      if (!okX && !okY) continue;
      if (!okX) ex = 0;
      if (!okY) ey = 0;
      const d = (okX ? Math.abs(ex) : 2 * rr) + (okY ? Math.abs(ey) : 2 * rr);
      if (!br || d < br.d - 1e-9) br = { ex, ey, d, x: p[0] + ex, y: p[1] + ey };
    }
    if (br) return { dx: dx + br.ex, dy: dy + br.ey, art: 'raster', x: br.x, y: br.y, objekte: [] };
  }

  // Flucht der Rahmen
  if (fluchtX || fluchtY) {
    const ex = fluchtX ? fluchtX.e : 0, ey = fluchtY ? fluchtY.e : 0;
    const flucht = [];
    if (fluchtX) flucht.push([fluchtX.qx, fluchtX.qy, fluchtX.qx, fluchtX.py + ey]);
    if (fluchtY) flucht.push([fluchtY.qx, fluchtY.qy, fluchtY.px + ex, fluchtY.qy]);
    const erst = fluchtX || fluchtY;
    return {
      dx: dx + ex, dy: dy + ey, art: 'flucht', x: erst.qx, y: erst.qy, flucht,
      objekte: idsVon(fluchtX && fluchtX.id, fluchtY && fluchtY.id),
    };
  }
  return frei;
}
