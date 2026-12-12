// transformation.js – affine Abbildungen der Auswahl (rein, ohne DOM): Verschieben, Drehen, Skalieren, die Griffe
// am Auswahlrahmen und ihre Rechnungen. Matrizen wie in modell/objekte.js: m = [a, b, c, d, e, f] mit
// x' = a·x + c·y + e, y' = b·x + d·y + f (Welt in mm, y nach unten). Drehwinkel im Bogenmaß, mathematisch positiv
// wie am Bildschirm gesehen (gegen den Uhrzeigersinn).
// Helfer für die Typen: abbildeListe, abbildePunkt, istAehnlich, mitStil (Strichstärke skaliert mit √|det|).
import { transformiert, abbilde, zerlege, gesamtGrenzen } from '../modell/objekte.js';

export const EINHEIT = [1, 0, 0, 1, 0, 0];
export const DREH_RASTER = 15;          // Grad
export const DREH_MAGNET = 3;           // Grad: so nah an einem Vielfachen rastet die Drehung ein
export const MIN_FAKTOR = 0.05;         // kleinster Skalierfaktor (keine Spiegelung durch Überziehen)
const STAERKE_MIN = 0.05, STAERKE_MAX = 30;

export function verschiebung(dx, dy) {
  return [1, 0, 0, 1, dx, dy];
}

/// Drehung um (cx|cy) um w (Bogenmaß, gegen den Uhrzeigersinn wie am Bildschirm gesehen)
export function drehung(w, cx = 0, cy = 0) {
  const c = Math.cos(w), s = Math.sin(w);
  return [c, -s, s, c, cx - c * cx - s * cy, cy + s * cx - c * cy];
}

/// Streckung mit den Faktoren fx, fy vom Punkt (cx|cy) aus
export function skalierung(fx, fy, cx = 0, cy = 0) {
  return [fx, 0, 0, fy, cx - fx * cx, cy - fy * cy];
}

/// m2 nach m1 (erst m1, dann m2)
export function verkette(m2, m1) {
  return [
    m2[0] * m1[0] + m2[2] * m1[1],
    m2[1] * m1[0] + m2[3] * m1[1],
    m2[0] * m1[2] + m2[2] * m1[3],
    m2[1] * m1[2] + m2[3] * m1[3],
    m2[0] * m1[4] + m2[2] * m1[5] + m2[4],
    m2[1] * m1[4] + m2[3] * m1[5] + m2[5],
  ];
}

export function istVerschiebung(m) {
  return m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1;
}

export function istEinheit(m) {
  return istVerschiebung(m) && !m[4] && !m[5];
}

/// Ähnlichkeitsabbildung (Drehung, gleichmäßige Streckung, auch gespiegelt): Winkel und Kreise bleiben erhalten
export function istAehnlich(m) {
  const s1 = m[0] * m[0] + m[1] * m[1], s2 = m[2] * m[2] + m[3] * m[3];
  const eps = 1e-9 * Math.max(1, s1, s2);
  return Math.abs(s1 - s2) <= eps && Math.abs(m[0] * m[2] + m[1] * m[3]) <= eps && s1 > 0;
}

/// Punkt [x, y] abgebildet
export function abbildePunkt(m, p) {
  return abbilde(m, p[0], p[1]);
}

/// flache Punktliste [x0, y0, x1, y1, …] abgebildet
export function abbildeListe(m, p) {
  const q = p.slice();
  for (let i = 0; i + 1 < q.length; i += 2) {
    q[i] = m[0] * p[i] + m[2] * p[i + 1] + m[4];
    q[i + 1] = m[1] * p[i] + m[3] * p[i + 1] + m[5];
  }
  return q;
}

/// ergänzt felder um den Stil mit skalierter Strichstärke (Faktor √|det|), falls sich die Größe ändert
export function mitStil(o, m, felder) {
  const f = zerlege(m).faktor;
  const st = o.stil;
  if (st && st.staerke > 0 && Math.abs(f - 1) > 1e-9) {
    const s = Math.min(STAERKE_MAX, Math.max(STAERKE_MIN, Math.round(st.staerke * f * 1000) / 1000));
    felder.stil = { ...st, staerke: s };
  }
  return felder;
}

/// Richtung (Bogenmaß, mathematisch positiv) eines abgebildeten Vektors (vx|vy) – nur der lineare Teil
export function richtungNach(m, vx, vy) {
  const x = m[0] * vx + m[2] * vy, y = m[1] * vx + m[3] * vy;
  return Math.atan2(-y, x);
}

/// Bildvektor (nur linearer Teil)
export function linear(m, vx, vy) {
  return [m[0] * vx + m[2] * vy, m[1] * vx + m[3] * vy];
}

// ---------- Operationen ----------

/// Gruppe aus „aendern“ für alle nicht gesperrten Objekte, die die Abbildung können;
/// liefert { op (oder null), nicht: [Kennungen, die unverändert bleiben] }
export function transformOps(seiteId, objekte, m) {
  const ops = [], nicht = [];
  for (const o of objekte) {
    if (o.gesperrt) continue;
    const felder = transformiert(o, m);
    if (!felder) { nicht.push(o.id); continue; }
    if (Object.keys(felder).length) ops.push({ art: 'aendern', seite: seiteId, id: o.id, felder });
  }
  return { op: ops.length ? { art: 'gruppe', ops } : null, nicht };
}

/// Objekt nach der Abbildung (für Vorschauen); null, wenn es sie nicht kann
export function abgebildet(o, m) {
  const felder = transformiert(o, m);
  if (!felder) return null;
  const n = { ...o };
  for (const k of Object.keys(felder)) {
    if (felder[k] === null || felder[k] === undefined) delete n[k];
    else n[k] = felder[k];
  }
  return n;
}

/// Was alle Objekte der Liste können: { drehen, ecken (gleichmäßig skalieren), seiten (in einer Richtung) }
export function faehigkeiten(objekte) {
  const liste = objekte.filter((o) => !o.gesperrt && !o.versteckt);
  const g = gesamtGrenzen(liste);
  if (!liste.length || !g) return { drehen: false, ecken: false, seiten: false };
  const cx = (g[0] + g[2]) / 2, cy = (g[1] + g[3]) / 2;
  const kann = (m) => liste.every((o) => transformiert(o, m) !== null);
  return {
    drehen: kann(drehung(0.3, cx, cy)),
    ecken: kann(skalierung(1.5, 1.5, cx, cy)),
    seiten: kann(skalierung(1.5, 1, cx, cy)) && kann(skalierung(1, 1.5, cx, cy)),
  };
}

// ---------- Griffe ----------

/// Lage der Griffe am Rahmen g = [x0, y0, x1, y1] (Welt): pad = Abstand des Rahmens vom Inhalt in mm je Richtung
/// [px, py], drehAbstand = Abstand des Drehgriffs über dem Rahmen in mm; kann = faehigkeiten(…).
/// → [{ art: 'drehen' | 'ecke' | 'seite', id, x, y }] in Welt-mm
export function griffe(g, pad, drehAbstand, kann, drehUnten = false) {
  const x0 = g[0] - pad[0], y0 = g[1] - pad[1], x1 = g[2] + pad[0], y1 = g[3] + pad[1];
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const liste = [];
  if (kann.drehen) liste.push({ art: 'drehen', id: 'drehen', x: mx, y: drehUnten ? y1 + drehAbstand : y0 - drehAbstand });
  if (kann.ecken) {
    liste.push({ art: 'ecke', id: 'nw', x: x0, y: y0 }, { art: 'ecke', id: 'no', x: x1, y: y0 },
      { art: 'ecke', id: 'so', x: x1, y: y1 }, { art: 'ecke', id: 'sw', x: x0, y: y1 });
  }
  if (kann.seiten) {
    liste.push({ art: 'seite', id: 'n', x: mx, y: y0 }, { art: 'seite', id: 'o', x: x1, y: my },
      { art: 'seite', id: 's', x: mx, y: y1 }, { art: 'seite', id: 'w', x: x0, y: my });
  }
  return liste;
}

/// nächster Griff innerhalb tol (mm), der Drehgriff zuerst, dann Ecken, dann Seiten; null, wenn keiner
export function griffBei(liste, x, y, tol) {
  let best = null, bd = Infinity;
  for (const art of ['drehen', 'ecke', 'seite']) {
    for (const g of liste) {
      if (g.art !== art) continue;
      const d = Math.hypot(g.x - x, g.y - y);
      if (d <= tol && d < bd) { best = g; bd = d; }
    }
    if (best) return best;
  }
  return null;
}

/// Drehwinkel (Bogenmaß) beim Ziehen des Drehgriffs von (x0|y0) nach (x|y) um die Mitte (cx|cy);
/// rastet nahe den Vielfachen von 15° ein (streng = immer auf 15°-Schritte)
export function drehWinkel(cx, cy, x0, y0, x, y, streng = false) {
  const w0 = Math.atan2(-(y0 - cy), x0 - cx), w1 = Math.atan2(-(y - cy), x - cx);
  let d = w1 - w0;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return rasteDrehung(d, streng);
}

/// rastet einen Winkel (Bogenmaß) auf Vielfache von 15° ein, wenn er nahe daran liegt (streng: immer)
export function rasteDrehung(w, streng = false) {
  const grad = w * 180 / Math.PI;
  const ziel = Math.round(grad / DREH_RASTER) * DREH_RASTER;
  if (streng || Math.abs(grad - ziel) <= DREH_MAGNET) return ziel * Math.PI / 180;
  return w;
}

/// Abbildung beim Ziehen eines Skaliergriffs an den Punkt (x|y); g = Grenzen des Inhalts [x0, y0, x1, y1],
/// pad = Abstand der Griffe vom Inhalt [px, py] in mm, griff = { art: 'ecke' | 'seite', id };
/// vonMitte = von der Mitte aus statt von der Gegenseite. Der Faktor folgt dem Griff, der Anker liegt am Inhalt
/// (anker: Grenzen für den Anker, z. B. ohne Strichstärke; Standard g).
/// → { m, fx, fy }
export function skalierAbbildung(griff, g, pad, x, y, vonMitte = false, anker = g) {
  const id = griff.id;
  const lage = (r) => {
    const [x0, y0, x1, y1] = r;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    return {
      ax: vonMitte ? mx : (id.includes('w') ? x1 : id.includes('o') ? x0 : mx),
      ay: vonMitte ? my : (id.includes('n') ? y1 : id.includes('s') ? y0 : my),
      gx: id.includes('w') ? x0 : id.includes('o') ? x1 : mx,
      gy: id.includes('n') ? y0 : id.includes('s') ? y1 : my,
    };
  };
  const inhalt = lage(anker);
  // Faktor aus den Griffen (mit Abstand), Anker am Inhalt
  const { ax, ay, gx, gy } = lage([g[0] - pad[0], g[1] - pad[1], g[2] + pad[0], g[3] + pad[1]]);
  let fx = 1, fy = 1;
  if (griff.art === 'ecke') {
    const vx = gx - ax, vy = gy - ay, l2 = vx * vx + vy * vy;
    const f = l2 > 0 ? ((x - ax) * vx + (y - ay) * vy) / l2 : 1;
    fx = fy = Math.max(MIN_FAKTOR, f);
  } else if (id === 'o' || id === 'w') {
    const v = gx - ax;
    fx = Math.max(MIN_FAKTOR, v !== 0 ? (x - ax) / v : 1);
  } else {
    const v = gy - ay;
    fy = Math.max(MIN_FAKTOR, v !== 0 ? (y - ay) / v : 1);
  }
  return { m: skalierung(fx, fy, inhalt.ax, inhalt.ay), fx, fy };
}
