// typen-zeiger.js – Objekttypen Zeiger, Zeiger-Legende und Zeigertext (rein, ohne DOM). Felder des Zeigers siehe
// kern/zeiger.js und docs/ARCHITEKTUR.md; zusätzlich
//   zeigerlegende { x, y, groesse?, stil } – zeigt die Maßstäbe der Seite,
//   zeigertext    { x, y (linke obere Ecke), zeilen: [Text], groesse?, rahmen?, stil } – Ergebnisse im Formelsatz
//                 (U_R mit tiefgestelltem Index, Formelzeichen kursiv).
// ordneBeschriftungen(objekte, ms) legt Zeigernamen und Phasenwinkel-Text kollisionsfrei (für Vorlagen).
// Maßstäbe: Typ-Funktionen bekommen nur das Objekt. Die App meldet mit setzeMassstabQuelle(fn) einen Dienst an, der
// die Maßstäbe der aktuellen Seite liefert (fn() → seite.massstaebe); für Miniaturen und den Export anderer Seiten
// setzt mitMassstaeben(massstaebe, fn) für die Dauer von fn eine andere Tabelle. Ohne beides gilt 10 mm ≙ 1 Einheit.
import { registriereTyp, zerlege } from './objekte.js';
import { abbildePunkt, mitStil } from '../kern/transformation.js';
import { abstandPunktStrecke } from '../kern/geometrie.js';
import { textBreite, zerlegeFormel, formelBreite, beschriftungsOrt, beschriftungsKasten } from '../kern/beschriftung.js';
import { spitzeVon, laengeMm, formatTeile, legendenZeilen } from '../kern/zeiger.js';

export const NAME_GROESSE = 4.5;       // Schrifthöhe des Namens in mm
export const WERT_GROESSE = 3.6;       // Schrifthöhe der Wertanzeige
export const LEGENDE_GROESSE = 3.5;
export const TEXT_GROESSE = 4;
const HOCH_FAKTOR = 0.7;

/// schmales Leerzeichen (U+202F) für die Darstellung: die Systemschrift zeichnet es nur 0,1 em breit, kaum sichtbar;
/// dargestellt wird darum das Sechstel-Geviert (U+2006, ≈ 0,17 em). Die Daten behalten U+202F.
export const sichtbar = (s) => String(s).replace(/\u202F/g, '\u2006');

let quelle = null;
let vorueber = null;

/// meldet den Dienst an, der die Maßstäbe der aktuellen Seite liefert: fn() → { Name: { mm, wert, einheit, groesse } }
export function setzeMassstabQuelle(fn) {
  quelle = typeof fn === 'function' ? fn : null;
}

/// führt fn aus, während massstaebe gelten (Miniaturen, Export anderer Seiten); liefert fn()
export function mitMassstaeben(massstaebe, fn) {
  const alt = vorueber;
  vorueber = massstaebe || {};
  try {
    return fn();
  } finally {
    vorueber = alt;
  }
}

/// gültige Maßstabstabelle
export function massstaebe() {
  if (vorueber) return vorueber;
  try {
    return (quelle && quelle()) || {};
  } catch (e) {
    return {};
  }
}

// ---------- Beschriftung (Name und Wert) ----------

/// Name, wie er erscheint: Scheitelwert einer reellen Größe klein (û), sonst wie eingegeben
export function anzeigeName(o) {
  const n = String(o.name || '');
  if (o.wert === 'scheitel' && !o.komplex && n) return n[0].toLowerCase() + n.slice(1);
  return n;
}

/// Kasten der Beschriftung: { x, y (Mitte), b, h, laeufe (Formelsatz des Namens), nameB, teile (Wert), komma }
export function zeigerBeschriftung(o, ms = massstaebe(), opt = {}) {
  const komma = opt.komma !== false;
  const laeufe = zerlegeFormel(anzeigeName(o), { komma });
  const nameB = formelBreite(laeufe, NAME_GROESSE);
  const teile = formatTeile(o, o.anzeige || 'keine');
  let wertB = 0;
  if (teile.length) {
    wertB += textBreite(' = ', WERT_GROESSE);
    for (const t of teile) wertB += textBreite(sichtbar(t.t), t.hoch ? WERT_GROESSE * HOCH_FAKTOR : WERT_GROESSE);
  }
  const b = nameB + wertB;
  const h = NAME_GROESSE * 1.3;
  const s = spitzeVon(o, ms);
  const mx = (o.ursprung[0] + s[0]) / 2, my = (o.ursprung[1] + s[1]) / 2;
  if (Array.isArray(o.lage)) return { x: mx + o.lage[0], y: my + o.lage[1], b, h, laeufe, nameB, teile };
  // links der Pfeilrichtung (gegen den Uhrzeigersinn gedreht), um die halbe Kastenausdehnung versetzt
  const w = o.winkel + (o.betrag < 0 ? Math.PI : 0);
  let nx = -Math.sin(w), ny = -Math.cos(w);
  if (laengeMm(o, ms) < 1e-9) { nx = 0; ny = -1; }
  const d = 1.6 + ((o.stil && o.stil.staerke) || 0.6) + Math.abs(nx) * b / 2 + Math.abs(ny) * h / 2;
  return { x: mx + nx * d, y: my + ny * d, b, h, laeufe, nameB, teile };
}

/// Größe der Pfeilspitze in mm
export function spitzenLaenge(o) {
  return 2.2 + 2.2 * ((o.stil && o.stil.staerke) || 0.6);
}

registriereTyp('zeiger', {
  grenzen: (o) => {
    const ms = massstaebe();
    const s = spitzeVon(o, ms);
    const r = spitzenLaenge(o) * 0.6;
    const k = zeigerBeschriftung(o, ms);
    return [
      Math.min(o.ursprung[0], s[0] - r, k.x - k.b / 2), Math.min(o.ursprung[1], s[1] - r, k.y - k.h / 2),
      Math.max(o.ursprung[0], s[0] + r, k.x + k.b / 2), Math.max(o.ursprung[1], s[1] + r, k.y + k.h / 2),
    ];
  },
  treffer: (o, x, y, tol) => {
    const ms = massstaebe();
    const s = spitzeVon(o, ms);
    if (abstandPunktStrecke(x, y, o.ursprung[0], o.ursprung[1], s[0], s[1]) <= tol) return true;
    const k = zeigerBeschriftung(o, ms);
    return Math.abs(x - k.x) <= k.b / 2 + tol && Math.abs(y - k.y) <= k.h / 2 + tol;
  },
  verschoben: (o, dx, dy) => ({ ursprung: [o.ursprung[0] + dx, o.ursprung[1] + dy] }),
  fangPunkte: (o) => {
    const s = spitzeVon(o, massstaebe());
    return [[o.ursprung[0], o.ursprung[1], 'ende'], [s[0], s[1], 'ende']];
  },
  fangLinien: (o) => [{ art: 'strecke', a: o.ursprung, b: spitzeVon(o, massstaebe()) }],
  // Drehen und Verschieben; Strecken änderte den Betrag (eine physikalische Größe) – darum nicht erlaubt
  transformiert: (o, m) => {
    const z = zerlege(m);
    if (z.spiegel || Math.abs(z.faktor - 1) > 1e-9) return null;
    const felder = { ursprung: abbildePunkt(m, o.ursprung) };
    if (Math.abs(z.drehung) > 1e-12) felder.winkel = o.winkel + z.drehung;
    return mitStil(o, m, felder);
  },
});

// ---------- Legende ----------

export function legendeMasse(o, ms = massstaebe()) {
  const g = o.groesse || LEGENDE_GROESSE;
  const zeilen = legendenZeilen(ms).map(sichtbar);
  const liste = zeilen.length ? zeilen : ['–'];
  let b = 0;
  for (const z of liste) b = Math.max(b, formelBreite(zerlegeFormel(z), g));
  return { zeilen: liste, b: b + g, h: liste.length * g * 1.3 + g * 0.6, g };
}

registriereTyp('zeigerlegende', {
  grenzen: (o) => { const m = legendeMasse(o); return [o.x, o.y, o.x + m.b, o.y + m.h]; },
  treffer: (o, x, y, tol) => { const m = legendeMasse(o); return x >= o.x - tol && y >= o.y - tol && x <= o.x + m.b + tol && y <= o.y + m.h + tol; },
  verschoben: (o, dx, dy) => ({ x: o.x + dx, y: o.y + dy }),
  transformiert: (o, m) => {
    const z = zerlege(m);
    if (z.spiegel || Math.abs(z.faktor - 1) > 1e-9) return null;
    const [x, y] = abbildePunkt(m, [o.x, o.y]);
    return { x, y };
  },
});

// ---------- Zeigertext (Ergebnisse im Formelsatz) ----------

export function zeigertextMasse(o, opt = {}) {
  const g = o.groesse || TEXT_GROESSE;
  const zeilen = (o.zeilen || []).map(sichtbar);
  let b = 0;
  for (const z of zeilen) b = Math.max(b, formelBreite(zerlegeFormel(z, opt), g));
  const rand = o.rahmen ? g * 0.6 : 0;
  return { zeilen, g, rand, b: b + 2 * rand, h: zeilen.length * g * 1.3 + 2 * rand - (zeilen.length ? g * 0.3 : 0) };
}

registriereTyp('zeigertext', {
  grenzen: (o) => { const m = zeigertextMasse(o); return [o.x, o.y, o.x + m.b, o.y + m.h]; },
  treffer: (o, x, y, tol) => { const m = zeigertextMasse(o); return x >= o.x - tol && y >= o.y - tol && x <= o.x + m.b + tol && y <= o.y + m.h + tol; },
  verschoben: (o, dx, dy) => ({ x: o.x + dx, y: o.y + dy }),
  transformiert: (o, m) => {
    const z = zerlege(m);
    if (z.spiegel || Math.abs(z.faktor - 1) > 1e-9) return null;
    const [x, y] = abbildePunkt(m, [o.x, o.y]);
    return { x, y };
  },
});

// ---------- kollisionsfreie Beschriftung ----------

/// schneidet die Strecke a–b das Rechteck [x0, y0, x1, y1]? (Liang-Barsky)
function streckeImKasten(a, b, k) {
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const pruefe = (p, q) => {
    if (Math.abs(p) < 1e-12) return q >= 0;
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
    return true;
  };
  return pruefe(-dx, a[0] - k[0]) && pruefe(dx, k[2] - a[0]) && pruefe(-dy, a[1] - k[1]) && pruefe(dy, k[3] - a[1]) && t0 <= t1;
}

const kastenVon = (m, rand = 0) => [m.x - m.b / 2 - rand, m.y - m.h / 2 - rand, m.x + m.b / 2 + rand, m.y + m.h / 2 + rand];
export const kaestenUeberlappen = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/// Linienzug eines Bogens (Weltkoordinaten, y nach unten)
function bogenZug(o, n = 16) {
  const p = [];
  for (let i = 0; i <= n; i++) {
    const w = o.start + (o.ende - o.start) * i / n;
    p.push([o.mitte[0] + o.r * Math.cos(w), o.mitte[1] - o.r * Math.sin(w)]);
  }
  return p;
}

/// Textkästen (Weltkoordinaten [x0, y0, x1, y1]) aller Beschriftungen der Objekte – für Tests und die Anordnung
export function textKaesten(objekte, ms = massstaebe()) {
  const liste = [];
  for (const o of objekte) {
    if (o.typ === 'zeiger' && (o.name || (o.anzeige && o.anzeige !== 'keine'))) liste.push({ id: o.id, art: 'zeiger', k: kastenVon(zeigerBeschriftung(o, ms)) });
    else if (o.beschriftung && o.beschriftung.text) { const m = beschriftungsKasten(o); if (m) liste.push({ id: o.id, art: 'beschriftung', k: kastenVon(m) }); }
    else if (o.typ === 'zeigertext') { const m = zeigertextMasse(o); liste.push({ id: o.id, art: 'text', k: [o.x, o.y, o.x + m.b, o.y + m.h] }); }
    else if (o.typ === 'zeigerlegende') { const m = legendeMasse(o, ms); liste.push({ id: o.id, art: 'legende', k: [o.x, o.y, o.x + m.b, o.y + m.h] }); }
  }
  return liste;
}

/// Linien (Zeigerschäfte, Phasenbögen) als Strecken [a, b, id]
export function linienVon(objekte, ms = massstaebe()) {
  const l = [];
  for (const o of objekte) {
    if (o.typ === 'zeiger') l.push([o.ursprung, spitzeVon(o, ms), o.id]);
    else if (o.typ === 'bogen') { const p = bogenZug(o); for (let i = 1; i < p.length; i++) l.push([p[i - 1], p[i], o.id]); }
  }
  return l;
}

/// legt Zeigernamen (o.lage) und Bogentexte (beschriftung.lage) so, dass sie weder einander noch fremde Linien
/// berühren: Zeigernamen bevorzugt auf der vom Diagramm abgewandten Seite (bei gleicher Lage Spannung links,
/// Strom rechts der Pfeilrichtung), Bogentexte außerhalb des Bogens. Ändert die Objekte; liefert sie.
/// Zeigertexte mit Feld nahe: [x, y] kommen frei neben diesen Punkt (nahe wird danach entfernt).
/// opt.zeigerFest: Zeigernamen bleiben, wo sie sind; opt.fest: weitere Objekte der Seite als Hindernisse (unverändert)
export function ordneBeschriftungen(objekte, ms = massstaebe(), opt = {}) {
  const zeiger = objekte.filter((o) => o.typ === 'zeiger');
  const fest = opt.fest || [];
  const linien = linienVon(objekte.concat(fest), ms);
  const belegt = textKaesten(fest, ms).map((t) => t.k);
  const koepfe = [];
  // Pfeilspitzen sind Hindernisse wie die Schäfte (Kasten um die Spitze)
  const spitzen = [];
  for (const o of objekte.concat(fest)) {
    if (o.typ !== 'zeiger') continue;
    const s = spitzeVon(o, ms);
    spitzen.push([o.id, [s[0] - 1.6, s[1] - 1.6, s[0] + 1.6, s[1] + 1.6]]);
    // der ganze Pfeilkopf (hinter der Spitze), auch für den eigenen Namen
    const l = Math.hypot(s[0] - o.ursprung[0], s[1] - o.ursprung[1]), L = spitzenLaenge(o);
    if (l > 1e-6) { const hx = s[0] - (s[0] - o.ursprung[0]) / l * L * 0.6, hy = s[1] - (s[1] - o.ursprung[1]) / l * L * 0.6, r = L * 0.55; koepfe.push([hx - r, hy - r, hx + r, hy + r]); }
  }
  // Schwerpunkt aller Endpunkte
  let cx = 0, cy = 0, n = 0;
  for (const o of zeiger) { const s = spitzeVon(o, ms); cx += o.ursprung[0] + s[0]; cy += o.ursprung[1] + s[1]; n += 2; }
  if (n) { cx /= n; cy /= n; }
  const kosten = (k, eigen) => {
    let z = 0;
    for (const b of belegt) if (kaestenUeberlappen(k, b)) z += 10;
    for (const [a, b, id] of linien) {
      const r = id === eigen ? 0.2 : 1.1;
      if (streckeImKasten(a, b, [k[0] - r, k[1] - r, k[2] + r, k[3] + r])) z += id === eigen ? 3 : 4;
    }
    for (const [id, s] of spitzen) if (id !== eigen && kaestenUeberlappen(k, s)) z += 4;
    for (const s of koepfe) if (kaestenUeberlappen(k, s)) z += 3;
    return z;
  };
  for (const o of zeiger) {
    if (!o.name && !(o.anzeige && o.anzeige !== 'keine')) continue;
    if (opt.zeigerFest) { belegt.push(kastenVon(zeigerBeschriftung(o, ms), 0.6)); continue; }
    const s = spitzeVon(o, ms);
    const l = Math.hypot(s[0] - o.ursprung[0], s[1] - o.ursprung[1]);
    delete o.lage;
    const m0 = zeigerBeschriftung(o, ms);
    if (l < 1e-6) { belegt.push(kastenVon(m0, 0.6)); continue; }
    const dx = (s[0] - o.ursprung[0]) / l, dy = (s[1] - o.ursprung[1]) / l;
    const nx = dy, ny = -dx;                  // links der Pfeilrichtung (y nach unten)
    const mx = (o.ursprung[0] + s[0]) / 2, my = (o.ursprung[1] + s[1]) / 2;
    const aus = nx * (mx - cx) + ny * (my - cy);
    const vorzug = Math.abs(aus) > 1e-6 * Math.max(1, l) ? Math.sign(aus) : (o.groesse === 'strom' ? -1 : 1);
    const halb = (sx, sy) => Math.abs(sx) * m0.b / 2 + Math.abs(sy) * m0.h / 2;
    let best = null;
    for (const seite of [vorzug, -vorzug]) {
      for (const extra of [0, 1.5, 3, 5, 8, 12]) {
        for (const t of [0.5, 0.38, 0.62, 0.26, 0.74, 0.16, 0.84, 0.95, 1.1, 1.25, 1.45, 1.7]) {
          const d = 1.6 + ((o.stil && o.stil.staerke) || 0.6) + halb(nx, ny) + extra;
          const x = o.ursprung[0] + dx * l * t + seite * nx * d, y = o.ursprung[1] + dy * l * t + seite * ny * d;
          const k = [x - m0.b / 2, y - m0.h / 2, x + m0.b / 2, y + m0.h / 2];
          const wert = kosten(k, o.id) * 100 + extra * 2 + Math.abs(t - 0.5) * 12 + (t > 1 ? 10 : 0) + (seite !== vorzug ? 9 : 0);
          if (!best || wert < best.wert) best = { wert, x, y, k };
        }
      }
    }
    // sehr kurzer Zeiger oder keine freie Lage am Schaft: rund um die Spitze suchen (auch weiter weg), statt den
    // Namen auf einen fremden Zeiger zu legen
    if (best.wert >= 100) {
      for (const r of [2, 4, 7, 10, 14, 19, 25, 32]) {
        for (let i = 0; i < 24; i++) {
          const w = i * Math.PI / 12;
          const x = s[0] + Math.cos(w) * (r + m0.b / 2), y = s[1] - Math.sin(w) * (r + m0.h / 2);
          const k = [x - m0.b / 2, y - m0.h / 2, x + m0.b / 2, y + m0.h / 2];
          const wert = kosten(k, o.id) * 100 + 20 + r * 2;
          if (wert < best.wert) best = { wert, x, y, k };
        }
      }
    }
    o.lage = [best.x - mx, best.y - my];
    belegt.push([best.k[0] - 0.6, best.k[1] - 0.6, best.k[2] + 0.6, best.k[3] + 0.6]);
  }
  for (const o of objekte) {
    if (o.typ !== 'bogen' || !o.beschriftung || !o.beschriftung.text) continue;
    o.beschriftung.lage = [0, 0];
    const a = beschriftungsOrt(o);
    const m0 = beschriftungsKasten(o);
    let best = null;
    // Lagen auf dem Bogen; bei kleinem Bogen (φ ≈ 0) zusätzlich feste Winkel daneben, sonst lägen alle Kandidaten
    // auf der Linie der Zeiger und ihrer Spitzen
    const spanne = o.ende - o.start, mitteW = (o.start + o.ende) / 2;
    const lagen = [0.5, 0.35, 0.65, 0.2, 0.8, 0.05, 0.95, -0.15, 1.15, -0.35, 1.35].map((f) => ({ w: o.start + spanne * f, abseits: f < 0 || f > 1 ? 15 : 0, f }));
    if (Math.abs(spanne) < 0.6) {
      for (const g of [12, 20, 30, 45, 60, 80, 100, 135, 180]) for (const s of [1, -1]) lagen.push({ w: mitteW + s * g * Math.PI / 180, abseits: 15 + g / 6, f: 0.5 });
    }
    for (const extra of [0, 2, 4, 7, 11, 16, 22, -1]) {
      for (const { w, abseits, f } of lagen) {
        const c = Math.cos(w), sn = -Math.sin(w);
        const halb = Math.abs(c) * m0.b / 2 + Math.abs(sn) * m0.h / 2;
        // extra < 0: innerhalb des Bogens
        const d = extra < 0 ? o.r - 1.5 - halb : o.r + 1.5 + halb + extra;
        if (d < 0) continue;
        const x = o.mitte[0] + c * d, y = o.mitte[1] + sn * d;
        const k = [x - m0.b / 2, y - m0.h / 2, x + m0.b / 2, y + m0.h / 2];
        const wert = kosten(k, null) * 100 + Math.abs(extra) * 2 + (extra < 0 ? 30 : 0) + Math.abs(f - 0.5) * 6 + abseits;
        if (!best || wert < best.wert) best = { wert, x, y, k };
      }
    }
    o.beschriftung.lage = [best.x - a[0], best.y - a[1]];
    belegt.push(best.k);
  }
  for (const o of objekte) {
    if (o.typ !== 'zeigertext' || !Array.isArray(o.nahe)) continue;
    const m = zeigertextMasse(o);
    const [px, py] = o.nahe;
    delete o.nahe;
    let best = null;
    for (const r of [3, 6, 10, 15, 21, 28, 36]) {
      for (let i = 0; i < 16; i++) {
        const w = i * Math.PI / 8;
        const x = px + Math.cos(w) * (r + m.b / 2) - m.b / 2, y = py - Math.sin(w) * (r + m.h / 2) - m.h / 2;
        const k = [x, y, x + m.b, y + m.h];
        const wert = kosten(k, null) * 100 + r;
        if (!best || wert < best.wert) best = { wert, x, y, k };
      }
    }
    o.x = best.x; o.y = best.y;
    belegt.push(best.k);
  }
  return objekte;
}
