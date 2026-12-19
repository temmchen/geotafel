// instrument-geometrie.js – Maße, Kanten und Skalen der flachen Instrumente (Geodreieck, Lineal, Winkelmesser) und
// die Rechnungen ihrer Bedienung: Einrasten des Drehwinkels, Anschmiegen an eine Linie, Winkel ↔ Punkt auf der Skala
// (rein, ohne DOM, mit JavaScriptCore testbar).
// Zustand eines Instruments wie in instrumente/basis.js: { x, y (Bezugspunkt, mm), winkel (Grad, gegen den
// Uhrzeigersinn wie am Bildschirm gesehen) }. Lokale Koordinaten: Ursprung im Bezugspunkt, x nach rechts, y nach unten.
// Winkel auf einer Skala: φ in Grad, 0° = lokale x-Richtung, gegen den Uhrzeigersinn → Punkt (r·cos φ | −r·sin φ).
import { drehe, fusspunkt } from './geometrie.js';
import { istGeradenArt } from './schnitt.js';

const BOGEN = Math.PI / 180;

// ---------- Umrechnung (wie in instrumente/basis.js) ----------

/// lokale → Weltkoordinaten
export function weltPunkt(z, lx, ly) {
  const w = z.winkel * BOGEN, c = Math.cos(w), s = Math.sin(w);
  return [z.x + lx * c + ly * s, z.y - lx * s + ly * c];
}

/// Welt- → lokale Koordinaten
export function lokalPunkt(z, x, y) {
  const w = z.winkel * BOGEN, c = Math.cos(w), s = Math.sin(w);
  const dx = x - z.x, dy = y - z.y;
  return [dx * c - dy * s, dx * s + dy * c];
}

/// lokale Richtung → Weltrichtung (ohne Verschiebung)
export function weltRichtung(z, dx, dy) {
  const w = z.winkel * BOGEN, c = Math.cos(w), s = Math.sin(w);
  return [dx * c + dy * s, -dx * s + dy * c];
}

/// Richtung einer Strecke a → b in Grad, gegen den Uhrzeigersinn wie am Bildschirm (−180 … 180)
export function richtung(a, b) {
  return Math.atan2(-(b[1] - a[1]), b[0] - a[0]) / BOGEN;
}

/// Winkel in den Bereich 0 … 360 (ohne Rundung)
export function normiereGrad(w) {
  const r = ((w % 360) + 360) % 360;
  return r >= 360 ? 0 : r;
}

// ---------- Winkel ↔ Punkt auf einer Skala ----------

/// Punkt beim Skalenwinkel φ (Grad) im Abstand r vom lokalen Ursprung
export function gradZuLokal(phi, r) {
  return [r * Math.cos(phi * BOGEN), -r * Math.sin(phi * BOGEN)];
}

/// Skalenwinkel (Grad, 0 … 360) des lokalen Punktes
export function lokalZuGrad(lx, ly) {
  return normiereGrad(Math.atan2(-ly, lx) / BOGEN);
}

// ---------- Drehwinkel einrasten ----------

/// Drehwinkel einrasten: mit rasten bei Vielfachen von raster (Fangbreite fang), sonst in Schritten von fein
export function rasteWinkel(w, { rasten = true, raster = 15, fang = 2, fein = 0.5 } = {}) {
  const n = normiereGrad(w);
  if (rasten) {
    const r = Math.round(n / raster) * raster;
    if (Math.abs(n - r) <= fang) return normiereGrad(r);
  }
  return normiereGrad(Math.round(n / fein) * fein);
}

// ---------- Kante: Projektion mit Millimeter-Raster (wie k.kante in instrumente/basis.js) ----------

/// Punkt (x|y) auf die Kante a → b (Weltkoordinaten) projizieren; mit mmRaster auf ganze mm ab dem Nullpunkt n
export function projiziereAufKante(a, b, n, x, y, mmRaster = false) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (l === 0) return [a[0], a[1]];
  const r = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const tn = (n[0] - a[0]) * r[0] + (n[1] - a[1]) * r[1];
  let s = (x - a[0]) * r[0] + (y - a[1]) * r[1];
  if (mmRaster) s = tn + Math.round(s - tn);
  s = Math.max(0, Math.min(l, s));
  return [a[0] + s * r[0], a[1] + s * r[1]];
}

// ---------- Skalenstriche ----------

/// Striche einer Skala von `von` bis `bis` (ganze Vielfache von schritt); stufe: 0 = fein, 1 = mittel (5), 2 = lang (10)
export function skalenStriche(von, bis, schritt = 1) {
  const erg = [];
  const a = Math.ceil(von / schritt - 1e-9), b = Math.floor(bis / schritt + 1e-9);
  for (let i = a; i <= b; i++) {
    const wert = Math.round(i * schritt * 1000) / 1000;
    const stufe = wert % 10 === 0 ? 2 : (wert % 5 === 0 ? 1 : 0);
    erg.push({ wert, stufe });
  }
  return erg;
}

/// kleinster Schritt (1, 5 oder 10 Einheiten), bei dem benachbarte Striche mindestens minPx auseinander liegen;
/// pxProEinheit = Bildschirmpixel je Skaleneinheit (mm bzw. Grad am Radius)
export function strichSchritt(pxProEinheit, minPx = 2.6) {
  if (pxProEinheit >= minPx) return 1;
  if (pxProEinheit * 5 >= minPx) return 5;
  return 10;
}

/// Schritt der Beschriftung (in Einheiten der Zehnerstriche: 10, 20, 50, 100 …), damit Zahlen nicht überlappen
export function zahlSchritt(pxProEinheit, minPx = 16) {
  for (const s of [10, 20, 50, 100, 200, 500]) if (pxProEinheit * s >= minPx) return s;
  return 1000;
}

// ---------- Geodreieck ----------

export const GEO_HYPOTENUSE = { normal: 160, gross: 240 };

/// Maße des Geodreiecks (mm). Die mm-Skala bleibt in echten Millimetern; Winkelskala und Gestalt wachsen mit.
export function geoMasse(groesse = 'normal') {
  const H = GEO_HYPOTENUSE[groesse] || GEO_HYPOTENUSE.normal;
  const h = H / 2;
  const f = H / 160;
  const strich = [1.8, 2.8, 4.0];                     // mm-Striche: fein, 5 mm, 10 mm
  const mmBis = Math.floor(h - strich[2] - 1);        // so weit reicht die mm-Skala nach beiden Seiten
  const rAussen = 52 * f;                             // Außenrand der Winkelstriche
  const parallelen = [];
  for (let d = 5; d <= h - 8; d += 5) parallelen.push(d);
  return {
    H, h, f,
    ecken: [[-h, 0], [h, 0], [0, -h]],
    strich, mmBis,
    zahlY: -5.5,                                      // Grundlinie der cm-Zahlen
    rAussen,
    gradStrich: [2 * f, 3 * f, 4.5 * f],
    rZahlAussen: rAussen - 7.2 * f,
    rZahlInnen: rAussen - 12 * f,
    band: [rAussen - 15 * f, rAussen + 2 * f],         // Tippband der Winkelskala
    gradMinY: -8,                                     // keine Gradstriche unterhalb (Platz für die mm-Skala)
    parallelen,
    schenkel: 60 * f,                                 // Länge des gezeichneten Schenkels
    senkrechte: h,                                    // Länge der Senkrechten
  };
}

/// Kanten des Geodreiecks (lokal): Hypotenuse mit Nullpunkt in der Mitte, Katheten mit Null in der Spitze
export function geoKanten(m) {
  const h = m.h;
  return [
    { id: 'hypotenuse', a: [-h, 0], b: [h, 0], null: [0, 0] },
    { id: 'links', a: [0, -h], b: [-h, 0] },
    { id: 'rechts', a: [0, -h], b: [h, 0] },
  ];
}

/// liegt der lokale Punkt im Geodreieck (rand > 0 vergrößert, < 0 verkleinert)?
export function geoInnen(m, lx, ly, rand = 0) {
  const h = m.h;
  if (ly > rand) return false;
  // Katheten: |x| − y ≤ h  (y ≤ 0 nach oben); Abstand zur Kathete = (|x| − y − h)/√2
  return (Math.abs(lx) - ly - h) / Math.SQRT2 <= rand;
}

/// Linien des Geodreiecks, die sich an vorhandene Linien schmiegen: die Hypotenuse und die Parallelen
export function geoSchmiegKanten(m) {
  const erg = [{ id: 'hypotenuse', a: [-m.h, 0], b: [m.h, 0], versatz: 0 }];
  for (const d of m.parallelen) erg.push({ id: 'parallele' + d, a: [-(m.h - d), -d], b: [m.h - d, -d], versatz: d });
  return erg;
}

/// Bezifferungen der Winkelskala beim geometrischen Skalenwinkel φ (0 … 180): außen und innen gegenläufig;
/// gespiegelt (an der Mittelsenkrechten) tauschen sie
export function geoBezifferung(phi, gespiegelt = false) {
  const a = Math.round(phi * 1000) / 1000, b = Math.round((180 - phi) * 1000) / 1000;
  return gespiegelt ? { aussen: b, innen: a } : { aussen: a, innen: b };
}

/// nächstgelegener ganzer Grad auf der Winkelskala zum lokalen Punkt, null außerhalb des Bandes;
/// band = [rInnen, rAussen]; voll: Vollkreis (0 … 359) statt Halbkreis (0 … 180, nur oberhalb der Grundlinie)
export function gradAufSkala(lx, ly, band, voll = false) {
  const r = Math.hypot(lx, ly);
  if (r < band[0] || r > band[1]) return null;
  if (!voll && ly > 0.5) return null;
  let g = Math.round(lokalZuGrad(lx, ly));
  if (voll) return g % 360;
  if (g > 270) g = 0;
  return Math.max(0, Math.min(180, g));
}

/// Strecke vom lokalen Ursprung in Richtung φ (Grad) mit Länge l → { von, bis } in Weltkoordinaten
export function schenkelStrecke(z, phi, l) {
  const p = gradZuLokal(phi, l);
  return { von: [z.x, z.y], bis: weltPunkt(z, p[0], p[1]) };
}

/// lokale Strecke → Weltstrecke { von, bis }
export function weltStrecke(z, a, b) {
  return { von: weltPunkt(z, a[0], a[1]), bis: weltPunkt(z, b[0], b[1]) };
}

// ---------- Lineal ----------

export const LINEAL = { breite: 30, ueberstand: 5, laenge: 300, min: 100, max: 1000 };

/// Kanten des Lineals (lokal): Nullpunkt der Skala in (0|0) an der oberen Kante
export function linealKanten(laenge) {
  const u = LINEAL.ueberstand, b = LINEAL.breite;
  return [
    { id: 'oben', a: [-u, 0], b: [laenge + u, 0], null: [0, 0] },
    { id: 'unten', a: [-u, b], b: [laenge + u, b], null: [0, b] },
  ];
}

/// Länge des Lineals auf ganze cm im erlaubten Bereich
export function rasteLaenge(l) {
  return Math.max(LINEAL.min, Math.min(LINEAL.max, Math.round(l / 10) * 10));
}

// ---------- Winkelmesser ----------

export const WINKELMESSER = { radius: 60, rand: 3 };

/// Maße des Winkelmessers (mm)
export function winkelmesserMasse(voll = false) {
  const R = WINKELMESSER.radius;
  return {
    R, voll,
    gradStrich: [2.2, 3.5, 5.5],
    rZahlAussen: R - 9,
    rZahlInnen: R - 14.5,
    band: [R - 17, R + 2],
    schenkel: R,
    kanten: [{ id: 'grundlinie', a: [-R - WINKELMESSER.rand, 0], b: [R + WINKELMESSER.rand, 0], null: [0, 0] }],
  };
}

/// liegt der lokale Punkt auf dem Winkelmesser?
export function winkelmesserInnen(m, lx, ly, rand = 0) {
  if (Math.hypot(lx, ly) > m.R + rand) {
    // die Grundlinie reicht beim Halbkreis etwas über den Bogen hinaus
    return !m.voll && ly <= rand && ly >= -2 - rand && Math.abs(lx) <= m.R + WINKELMESSER.rand + rand;
  }
  return m.voll || ly <= rand;
}

// ---------- Anschmiegen an eine Linie ----------

/// Spitzer Unterschied zweier Richtungen modulo 180° (−90 … 90)
export function richtungsDifferenz(ziel, ist) {
  let d = ((ziel - ist) % 180 + 180) % 180;
  if (d > 90) d -= 180;
  return d;
}

/// Schmiegt das Instrument an eine Linie an: liegt eine seiner Kanten (lokal, { id, a, b, versatz? }) fast parallel
/// (≤ winkelTol Grad) und nah (≤ abstand mm) an einer Linie (Welt, { art: 'strecke' | 'gerade' | 'halbgerade', a, b }),
/// wird das Instrument so gedreht und verschoben, dass die Kante genau auf der Linie liegt.
/// opt.drehpunkt: [x, y] bleibt fest (z. B. der eingerastete Nullpunkt) – dann zählen nur Linien durch diesen Punkt.
/// opt.abstandParallele: kleinere Reichweite für Kanten mit versatz > 0.
/// → null oder { x, y, winkel, kante (id), linie, versatz }
export function schmiegeAn(z, kanten, linien, opt = {}) {
  const winkelTol = opt.winkelTol === undefined ? 6 : opt.winkelTol;
  const abstand = opt.abstand || 0;
  const abstandP = opt.abstandParallele === undefined ? abstand : opt.abstandParallele;
  const fest = opt.drehpunkt || null;
  let beste = null;
  for (const kante of kanten) {
    const a = weltPunkt(z, kante.a[0], kante.a[1]), b = weltPunkt(z, kante.b[0], kante.b[1]);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len === 0) continue;
    const r = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const wK = richtung(a, b);
    const tol = kante.versatz ? abstandP : abstand;
    for (const l of linien) {
      if (!istGeradenArt(l)) continue;
      const ll = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
      if (ll === 0) continue;
      const d = richtungsDifferenz(richtung(l.a, l.b), wK);
      if (Math.abs(d) > winkelTol) continue;
      // Überlappung entlang der Kante (Parameter 0 … len)
      let t0 = 0, t1 = len;
      if (l.art !== 'gerade') {
        const ta = (l.a[0] - a[0]) * r[0] + (l.a[1] - a[1]) * r[1];
        const tb = (l.b[0] - a[0]) * r[0] + (l.b[1] - a[1]) * r[1];
        if (l.art === 'strecke') { t0 = Math.max(0, Math.min(ta, tb)); t1 = Math.min(len, Math.max(ta, tb)); }
        else if (tb >= ta) t0 = Math.max(0, ta);
        else t1 = Math.min(len, ta);
        if (t1 < t0) continue;
      }
      let p, ab;
      if (fest) {
        // Drehpunkt fest: die Kante muss durch ihn laufen, die Linie ebenfalls
        const fk = abstandZurGeraden(fest, a, b), fl = abstandZurGeraden(fest, l.a, l.b);
        if (fk > 1e-6 * Math.max(1, len) + 1e-9 || fl > (opt.durchTol || 1e-3)) continue;
        p = fest;
        ab = fl;
      } else {
        const tm = (t0 + t1) / 2;
        p = [a[0] + tm * r[0], a[1] + tm * r[1]];
        ab = abstandZurGeraden(p, l.a, l.b);
        if (ab > tol) continue;
      }
      const wert = ab / Math.max(tol, 1e-6) + Math.abs(d) / Math.max(winkelTol, 1e-6) + (kante.versatz ? 0.5 : 0);
      if (beste && wert >= beste.wert) continue;
      beste = { wert, kante, linie: l, p, d };
    }
  }
  if (!beste) return null;
  const { p, d, linie, kante } = beste;
  const winkel = normiereGrad(z.winkel + d);
  const [nx, ny] = drehe(z.x, z.y, p[0], p[1], d * BOGEN);
  let x = nx, y = ny;
  if (!fest) {
    const f = fusspunkt(p, linie.a, linie.b);
    x += f[0] - p[0];
    y += f[1] - p[1];
  }
  return { x, y, winkel, kante: kante.id, linie, versatz: kante.versatz || 0 };
}

/// Führung für die Parallelverschiebung: liegt eine Kante des Instruments (lokal, { id, a, b }) genau an einer Linie
/// (Welt, { a, b }, z. B. Kante eines zweiten Geodreiecks oder des Lineals) – parallel bis auf winkelTol Grad, höchstens
/// abstand mm entfernt und mit gemeinsamer Länge von mindestens ueberlappung mm –, gleitet das Instrument beim
/// Verschieben an dieser Linie entlang und behält seinen Winkel.
/// → null oder { kante (id), linie, richtung: [dx, dy] (Einheitsvektor der Linie) }
export function fuehrung(z, kanten, linien, opt = {}) {
  const winkelTol = opt.winkelTol === undefined ? 0.6 : opt.winkelTol;
  const abstand = opt.abstand === undefined ? 1.2 : opt.abstand;
  const mind = opt.ueberlappung === undefined ? 5 : opt.ueberlappung;
  let beste = null;
  for (const kante of kanten) {
    const a = weltPunkt(z, kante.a[0], kante.a[1]), b = weltPunkt(z, kante.b[0], kante.b[1]);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len === 0) continue;
    const wK = richtung(a, b);
    for (const l of linien) {
      const ll = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
      if (ll === 0) continue;
      if (Math.abs(richtungsDifferenz(richtung(l.a, l.b), wK)) > winkelTol) continue;
      const r = [(l.b[0] - l.a[0]) / ll, (l.b[1] - l.a[1]) / ll];
      const ta = (a[0] - l.a[0]) * r[0] + (a[1] - l.a[1]) * r[1], tb = (b[0] - l.a[0]) * r[0] + (b[1] - l.a[1]) * r[1];
      const gemeinsam = Math.min(ll, Math.max(ta, tb)) - Math.max(0, Math.min(ta, tb));
      if (gemeinsam < mind) continue;
      const ab = Math.max(abstandZurGeraden(a, l.a, l.b), abstandZurGeraden(b, l.a, l.b));
      if (ab > abstand || (beste && ab >= beste.ab)) continue;
      beste = { ab, kante: kante.id, linie: l, richtung: r };
    }
  }
  return beste ? { kante: beste.kante, linie: beste.linie, richtung: beste.richtung } : null;
}

function abstandZurGeraden(p, a, b) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (l === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l;
}

/// Abstand eines Weltpunktes zu einer Kante (lokal) des Instruments, als unbegrenzte Gerade
export function abstandZurKante(z, kante, x, y) {
  return abstandZurGeraden([x, y], weltPunkt(z, kante.a[0], kante.a[1]), weltPunkt(z, kante.b[0], kante.b[1]));
}
