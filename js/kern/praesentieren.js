// praesentieren.js (Kern) – Rechnungen der Zeigewerkzeuge, rein und ohne DOM (testbar mit JavaScriptCore):
// Leuchtspur des Lasers, Verblassen vorübergehender Markierungen, Lage von Spotlight und Lupe, Stoppuhr und Countdown.

// ---------- Laser: Leuchtspur ----------

export const SPUR_LEBEN_MS = 650;        // so lange leuchtet ein Punkt der Spur nach
export const KOPF_LEBEN_MS = 1400;       // so lange bleibt der Laserpunkt nach der letzten Bewegung sichtbar
export const SPUR_MAX = 90;              // höchstens so viele Punkte

/// hängt einen Punkt (Weltkoordinaten, Zeit in ms) an; Punkte ohne Bewegung (< 0,05 mm) ersetzen den letzten
export function spurPunkt(spur, x, y, t) {
  const n = spur.length;
  if (n && Math.hypot(spur[n - 1].x - x, spur[n - 1].y - y) < 0.05) { spur[n - 1].t = t; return spur; }
  spur.push({ x, y, t });
  while (spur.length > SPUR_MAX) spur.shift();
  return spur;
}

/// entfernt, was verblasst ist (der letzte Punkt zählt als Kopf und bleibt länger)
export function spurBereinigen(spur, jetzt) {
  const n = spur.length;
  if (!n) return spur;
  const kopf = spur[n - 1];
  const behalte = jetzt - kopf.t < KOPF_LEBEN_MS;
  const neu = spur.filter((p, i) => (i === n - 1 ? behalte : jetzt - p.t < SPUR_LEBEN_MS));
  spur.length = 0;
  spur.push(...neu);
  return spur;
}

/// Deckkraft 0 … 1 eines Spurpunkts nach `alter` ms
export function spurAlpha(alter, leben = SPUR_LEBEN_MS) {
  if (!(alter >= 0)) return 1;
  return Math.max(0, 1 - alter / leben);
}

/// Deckkraft des Laserpunkts selbst: bleibt eine Weile voll, dann verblasst er
export function kopfAlpha(alter) {
  if (!(alter >= 0) || alter < 500) return 1;
  return Math.max(0, 1 - (alter - 500) / (KOPF_LEBEN_MS - 500));
}

// ---------- Markierungen (Zeigehand, Zeigepfeil, Kreis) ----------

/// Deckkraft nach `alter` ms bei einer Lebensdauer `dauer` ms: erst voll, im letzten Drittel Verblassen (weich = 0
/// ohne Verblassen, z. B. bei reduzierter Bewegung)
export function markeAlpha(alter, dauer, weich = 0.35) {
  if (alter >= dauer) return 0;
  if (!(alter >= 0) || weich <= 0) return 1;
  const ab = dauer * (1 - weich);
  return alter <= ab ? 1 : Math.max(0, (dauer - alter) / (dauer * weich));
}

// ---------- Spotlight und Lupe ----------

/// liegt der Punkt im Spotlight? spot = { form: 'kreis' | 'rechteck', mx, my, r, b, h }
export function imSpot(spot, x, y) {
  if (spot.form === 'rechteck') return Math.abs(x - spot.mx) <= spot.b / 2 && Math.abs(y - spot.my) <= spot.h / 2;
  return Math.hypot(x - spot.mx, y - spot.my) <= spot.r;
}

/// Lage des Größengriffs (unten rechts auf dem Rand) in Weltkoordinaten
export function spotGriff(spot) {
  if (spot.form === 'rechteck') return [spot.mx + spot.b / 2, spot.my + spot.h / 2];
  const w = Math.PI / 4;
  return [spot.mx + spot.r * Math.cos(w), spot.my + spot.r * Math.sin(w)];
}

/// Größe nach Ziehen des Griffs zum Punkt (x|y): Kreis über den Abstand zur Mitte, Rechteck symmetrisch zur Mitte
export function spotGroesse(spot, x, y, minimum = 5) {
  if (spot.form === 'rechteck') {
    return { b: Math.max(minimum, 2 * Math.abs(x - spot.mx)), h: Math.max(minimum, 2 * Math.abs(y - spot.my)) };
  }
  return { r: Math.max(minimum, Math.hypot(x - spot.mx, y - spot.my)) };
}

/// Quellfenster der Lupe: Mitte (mx|my) und Radius r (mm) werden mit `faktor` vergrößert; liefert den Massstab
/// (Pixel je mm) der vergrößerten Darstellung
export function lupeMassstab(massstab, faktor) {
  return massstab * Math.max(1, faktor);
}

// ---------- Stoppuhr und Countdown ----------

export const MODI = ['zeit', 'stopp'];

export function neueUhr(modus = 'zeit', ziel = 300000) {
  return { modus, ziel, laeuft: false, seit: 0, summe: 0, signal: false };
}

export function verstrichen(u, jetzt) {
  return u.summe + (u.laeuft ? Math.max(0, jetzt - u.seit) : 0);
}

/// Restzeit (ms) beim Countdown, sonst null
export function rest(u, jetzt) {
  return u.modus === 'zeit' ? u.ziel - verstrichen(u, jetzt) : null;
}

export function istAbgelaufen(u, jetzt) {
  return u.modus === 'zeit' && u.ziel > 0 && verstrichen(u, jetzt) >= u.ziel;
}

export function startUhr(u, jetzt) {
  if (u.laeuft) return u;
  if (u.modus === 'zeit' && verstrichen(u, jetzt) >= u.ziel) { u.summe = 0; u.signal = false; }
  u.laeuft = true;
  u.seit = jetzt;
  return u;
}

export function pausiereUhr(u, jetzt) {
  if (!u.laeuft) return u;
  u.summe = verstrichen(u, jetzt);
  u.laeuft = false;
  return u;
}

export function zuruecksetzenUhr(u) {
  u.laeuft = false;
  u.summe = 0;
  u.seit = 0;
  u.signal = false;
  return u;
}

export function setzeZiel(u, ms) {
  u.ziel = Math.max(1000, Math.min(99 * 3600000 + 59 * 60000 + 59000, Math.round(ms / 1000) * 1000));
  return u;
}

/// ändert das Ziel um delta (ms); nie unter 1 s
export function aendereZiel(u, delta) {
  return setzeZiel(u, u.ziel + delta);
}

/// anzuzeigende Zeit in ganzen Sekunden: Countdown rundet auf (bei 0,4 s Rest steht 1 s), Stoppuhr ab
export function anzeigeSekunden(u, jetzt) {
  if (u.modus === 'zeit') return Math.max(0, Math.ceil(Math.max(0, u.ziel - verstrichen(u, jetzt)) / 1000 - 1e-9));
  return Math.floor(verstrichen(u, jetzt) / 1000 + 1e-9);
}

/// „mm:ss“ bzw. „h:mm:ss“ ab einer Stunde
export function formatiereSekunden(s) {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const z = (n) => (n < 10 ? '0' : '') + n;
  return h ? `${h}:${z(m)}:${z(r)}` : `${z(m)}:${z(r)}`;
}
