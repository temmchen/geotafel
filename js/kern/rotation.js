// rotation.js – Rechenkern des rotierenden Zeigers mit gekoppeltem Liniendiagramm (ohne DOM, testbar mit
// JavaScriptCore). Ein rotierender Zeiger dreht mathematisch positiv (gegen den Uhrzeigersinn) mit ω; seine
// Projektion auf die senkrechte Achse ist der Augenblickswert y(ωt) = ŷ · sin(ωt + φ).
//
//   Zeiger der Animation: { name, scheitel, phi (Bogenmaß), einheit, farbe, groesse, komplex?, massstab?, id? }
//   ausZeiger(o)                  Tafelobjekt vom Typ 'zeiger' (Vertrag) → Zeiger der Animation (Effektivwert · √2)
//   winkelNach(zustand, s)        ωt nach s Sekunden Laufzeit (Startwinkel + Geschwindigkeit · s)
//   projektion(z, wt), spitze(z, wt, mitte, pxProEinheit) → [x, y] (Bildschirm, y nach unten)
//   zeitDifferenz(phi, f)         Δt = φ / ω
//   summe(a, b)                   Zeigeraddition → { scheitel, phi }
//   nulldurchgaenge(z)            ωt ∈ [0, 2π) mit y = 0 → [{ wt, steigend }]
//   zeitachse(zustand)            Achse des Liniendiagramms (ωt in ° oder rad, t in ms)
//   standbild(zeigerListe, zustand, opt) → Operation (Gruppe): Zeiger als Objekte 'zeiger' + ein 'diagramm'
import { STANDARD_MASSSTAB } from './zeiger.js';
import { ordneBeschriftungen } from '../modell/typen-zeiger.js';
import { schoeneZahl, rahmenFuer, achse, TAU } from './diagramm.js';

export const WURZEL2 = Math.SQRT2;
export const GRAD = Math.PI / 180;

/// Standardzustand der Animation
export function standardZustand() {
  return {
    start: 0,                // Startwinkel ωt₀ (Bogenmaß)
    geschwindigkeit: 60,     // °/s der Darstellung
    schritt: 15,             // Einzelschritt in °
    zeitachse: 'grad',       // 'grad' | 'rad' | 'ms'
    f: 50,                   // Hz (für t in ms und Δt)
    anzeigen: { scheitel: true, periode: true, phase: true, effektiv: false, nulldurchgang: false },
    summe: false,
  };
}

/// Normalwinkel in (−π, π]
export function normiere(w) {
  let r = ((w % TAU) + TAU) % TAU;
  if (r > Math.PI) r -= TAU;
  return Math.abs(r) < 1e-12 ? 0 : r;
}

/// Tafelobjekt 'zeiger' (Felder laut Vertrag) → Zeiger der Animation
export function ausZeiger(o) {
  const betrag = Number(o.betrag) || 0;
  return {
    id: o.id,
    name: o.name || '',
    scheitel: o.wert === 'effektiv' ? betrag * WURZEL2 : betrag,
    phi: Number(o.winkel) || 0,
    einheit: o.einheit || '',
    farbe: (o.stil && o.stil.farbe) || 'blau',
    groesse: o.groesse || 'sonst',
    komplex: !!o.komplex,
    massstab: o.massstab,
  };
}

export function winkelNach(zustand, sekunden) {
  return zustand.start + zustand.geschwindigkeit * GRAD * sekunden;
}

export function projektion(z, wt) {
  return z.scheitel * Math.sin(wt + z.phi);
}

/// Spitze des Zeigers in Bildschirmkoordinaten (y nach unten)
export function spitze(z, wt, mitte, pxProEinheit) {
  const r = z.scheitel * pxProEinheit, w = wt + z.phi;
  return [mitte[0] + r * Math.cos(w), mitte[1] - r * Math.sin(w)];
}

/// Δt = φ / ω in Sekunden
export function zeitDifferenz(phi, f) {
  return phi / (TAU * f);
}

/// Zeigeraddition (komplex)
export function summe(a, b) {
  const re = a.scheitel * Math.cos(a.phi) + b.scheitel * Math.cos(b.phi);
  const im = a.scheitel * Math.sin(a.phi) + b.scheitel * Math.sin(b.phi);
  return { scheitel: Math.hypot(re, im), phi: Math.atan2(im, re) };
}

/// Effektivwert eines sinusförmigen Verlaufs
export function effektiv(z) { return z.scheitel / WURZEL2; }

/// Nulldurchgänge im Bereich ωt ∈ [0, 2π)
export function nulldurchgaenge(z) {
  const a = ((-z.phi % TAU) + TAU) % TAU;
  const b = (a + Math.PI) % TAU;
  return [{ wt: a, steigend: true }, { wt: b, steigend: false }].sort((p, q) => p.wt - q.wt);
}

/// Anteil 0 … 1 auf der Zeitachse (eine Periode) zum Winkel ωt
export function zeitAnteil(wt) {
  const r = ((wt % TAU) + TAU) % TAU;
  return r / TAU;
}

/// Pixel je Einheit für jede Einheit: der größte Zeiger einer Einheit (mit Summe) füllt anteil · radius
export function skalen(liste, radius, anteil = 0.86, mitSumme = false) {
  const gross = new Map();
  for (const z of liste) gross.set(z.einheit, Math.max(gross.get(z.einheit) || 0, Math.abs(z.scheitel)));
  if (mitSumme && liste.length >= 2 && liste[0].einheit === liste[1].einheit) {
    const s = summe(liste[0], liste[1]);
    gross.set(liste[0].einheit, Math.max(gross.get(liste[0].einheit) || 0, s.scheitel));
  }
  const aus = {};
  for (const [e, m] of gross) aus[e] = m > 0 ? (radius * anteil) / m : 1;
  return aus;
}

/// Name des Augenblickswerts (u, i, u_R …) und des Scheitelwerts (û, î …)
export function augenblicksName(name) {
  const s = String(name || '');
  return s ? s[0].toLowerCase() + s.slice(1) : '';
}

const DACH = { u: 'û', i: 'î', a: 'â', e: 'ê', o: 'ô' };
export function scheitelName(name) {
  const s = augenblicksName(name);
  if (!s) return '';
  return (DACH[s[0]] || s[0] + '̂') + s.slice(1);
}

/// Effektivwert-Name (U, I, U_R …)
export function effektivName(name) {
  const s = String(name || '');
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}

/// Achse des Liniendiagramms (eine Periode) für den Zustand
export function zeitachse(zustand) {
  if (zustand.zeitachse === 'rad') return achse({ von: 0, bis: TAU, teilung: Math.PI / 2, formel: 'ωt', einheit: 'rad' });
  if (zustand.zeitachse === 'ms') {
    const T = 1000 / (zustand.f || 50);
    return achse({ von: 0, bis: T, teilung: schoeneZahl(T / 4, true), formel: 't', einheit: 'ms' });
  }
  return achse({ von: 0, bis: 360, teilung: 90, formel: 'ωt', einheit: '°' });
}

/// ωt (Bogenmaß) → Wert auf der Zeitachse
export function aufZeitachse(wt, zustand) {
  const a = zeitAnteil(wt);
  if (zustand.zeitachse === 'rad') return a * TAU;
  if (zustand.zeitachse === 'ms') return a * 1000 / (zustand.f || 50);
  return a * 360;
}

/// Maßstab für die Tafel (10 mm ≙ schöner Wert), so dass der größte Zeiger höchstens ziel mm lang ist
export function tafelMassstab(groesster, einheit, groesse, ziel = 30) {
  const wert = schoeneZahl(Math.max(1e-12, groesster) * 10 / ziel, false);
  return { mm: 10, wert, einheit, groesse };
}

/// Standbild als EINE Operation (Gruppe). opt: { seite (Seite), wt (aktueller Winkel), ort: [x, y] (Mitte des
/// Zeigerkreises, mm), neueId: () → Kennung, namen?: { summe } }. Liefert { op, zeiger: [Objekte], diagramm }
export function standbild(liste, zustand, opt) {
  const seite = opt.seite;
  const id = opt.neueId;
  const wt = opt.wt || 0;
  const [mx, my] = opt.ort;
  const ops = [];
  const vorhanden = { ...((seite && seite.massstaebe) || {}) };
  const neueMassstaebe = {};

  // Maßstab je Einheit: vorhandener Maßstab des Zeigers oder ein neuer, passender
  const einheiten = [];
  for (const z of liste) if (!einheiten.includes(z.einheit)) einheiten.push(z.einheit);
  const mitSumme = !!zustand.summe && liste.length >= 2 && liste[0].einheit === liste[1].einheit;
  const s12 = mitSumme ? summe(liste[0], liste[1]) : null;
  const massstabVon = {};
  for (const e of einheiten.slice(0, 2)) {
    const zs = liste.filter((z) => z.einheit === e);
    const name = (zs.find((z) => z.massstab && vorhanden[z.massstab]) || {}).massstab;
    if (name) { massstabVon[e] = { name, ...vorhanden[name] }; continue; }
    let gross = Math.max(...zs.map((z) => Math.abs(z.scheitel)));
    if (s12 && e === liste[0].einheit) gross = Math.max(gross, s12.scheitel);
    const groesse = zs[0].groesse || 'sonst';
    const neu = tafelMassstab(gross, e, groesse);
    // Name wie bei den Zeiger-Vorlagen: Formelzeichen der Größe (U, I, Z …), Legende „U: 1 cm ≙ 200 V“
    let nameNeu = STANDARD_MASSSTAB[groesse] || String(zs[0].name || 'X').charAt(0).toUpperCase() || 'X';
    if (vorhanden[nameNeu] && vorhanden[nameNeu].einheit !== e) nameNeu = nameNeu + '_' + (e || 'x');
    if (vorhanden[nameNeu]) { massstabVon[e] = { name: nameNeu, ...vorhanden[nameNeu] }; continue; }
    neueMassstaebe[nameNeu] = neu;
    massstabVon[e] = { name: nameNeu, ...neu };
  }
  if (Object.keys(neueMassstaebe).length && seite) {
    ops.push({ art: 'seite_aendern', id: seite.id, felder: { massstaebe: { ...vorhanden, ...neueMassstaebe } } });
  }
  const mmJe = (e) => { const m = massstabVon[e] || massstabVon[einheiten[0]]; return m ? m.mm / m.wert : 1; };

  // Zeiger
  const zeigerObjekte = [];
  const baueZeiger = (z, felder = {}) => ({
    id: id(), typ: 'zeiger', ursprung: [mx, my], betrag: z.scheitel, winkel: normiere(z.phi + wt),
    groesse: z.groesse || 'sonst', name: z.name, einheit: z.einheit, ...(z.komplex ? { komplex: true } : {}),
    wert: 'scheitel', massstab: (massstabVon[z.einheit] || {}).name || STANDARD_MASSSTAB[z.groesse] || 'X',
    stil: { farbe: z.farbe || 'blau', staerke: 0.7, art: 'voll' }, ...felder,
  });
  for (const z of liste) zeigerObjekte.push(baueZeiger(z));
  if (s12) {
    zeigerObjekte.push(baueZeiger({ ...liste[0], ...s12, name: (opt.namen && opt.namen.summe) || (liste[0].name + ' + ' + liste[1].name), farbe: 'violett', komplex: liste[0].komplex }, { stil: { farbe: 'violett', staerke: 0.7, art: 'strich' } }));
  }

  // Namen so legen, dass sie weder einander noch fremde Pfeile berühren
  ordneBeschriftungen(zeigerObjekte, { ...vorhanden, ...neueMassstaebe });

  // Liniendiagramm rechts daneben, gleiche Länge je Einheit wie die Zeiger
  const e1 = einheiten[0], e2 = einheiten[1];
  const radius = Math.max(...zeigerObjekte.map((o) => Math.abs(o.betrag) * mmJe(o.einheit)), 10);
  const halbe = radius * 1.18;
  const ax = zeitachse(zustand);
  const yBis = halbe / mmJe(e1);
  const teil = schoeneZahl(yBis / 2, true);
  const yMax = Math.ceil(yBis / teil - 1e-9) * teil;
  const hoehe = 2 * yMax * mmJe(e1);
  const breite = Math.max(80, hoehe * 1.6);
  const achsen = {
    x: ax,
    y: achse({ von: -yMax, bis: yMax, teilung: teil, formel: augenblicksName(liste.find((z) => z.einheit === e1).name) || 'y', einheit: e1 }),
  };
  if (e2 !== undefined) {
    const y2 = (hoehe / 2) / mmJe(e2);
    achsen.y2 = achse({ von: -y2, bis: y2, teilung: schoeneZahl(y2 / 2, true), formel: augenblicksName(liste.find((z) => z.einheit === e2).name) || 'y', einheit: e2 });
  }
  const quellen = liste.filter((z) => z.einheit === e1 || z.einheit === e2).map((z) => ({
    art: 'sinus', scheitel: z.scheitel, f: zustand.f || 50, phi: z.phi, gleich: 0, name: augenblicksName(z.name),
    farbe: z.farbe || 'blau', einheit: z.einheit, ...(z.einheit === e2 && e2 !== e1 ? { achse: 'y2' } : {}),
  }));
  if (s12) quellen.push({ art: 'sinus', scheitel: s12.scheitel, f: zustand.f || 50, phi: s12.phi, gleich: 0, name: augenblicksName(liste[0].name) + ' + ' + augenblicksName(liste[1].name), farbe: 'violett', einheit: e1 });
  const an = zustand.anzeigen || {};
  const markierungen = { auto: { null: !!an.nulldurchgang }, masse: [], punkte: [], linien: [] };
  if (an.periode && quellen.length) markierungen.masse.push({ art: 'T', quelle: 0 });
  if (an.phase && quellen.length >= 2) markierungen.masse.push({ art: 'phi', quelle: 0, quelle2: 1 });
  if (an.effektiv) {
    quellen.forEach((q, i) => markierungen.linien.push({ y: q.scheitel / WURZEL2, achse: q.achse || 'y', quelle: i, text: effektivName(liste[i] ? liste[i].name : q.name) }));
  }
  const xJetzt = aufZeitachse(wt, zustand);
  quellen.forEach((q, i) => markierungen.punkte.push({ x: xJetzt, quelle: i, hilfslinien: false }));
  const rahmen = rahmenFuer(mx + radius + 16, my - hoehe / 2, breite, hoehe, e2 !== undefined);
  const diagramm = {
    id: id(), typ: 'diagramm', ...rahmen, achsen, gitter: true, quadranten: 4, quellen, markierungen,
    legende: quellen.length > 1 ? 'kasten' : 'aus', stil: { farbe: 'tinte', staerke: 0.35, art: 'voll' },
  };
  for (const o of zeigerObjekte) ops.push({ art: 'hinzufuegen', seite: seite.id, objekt: o });
  ops.push({ art: 'hinzufuegen', seite: seite.id, objekt: diagramm });
  return { op: { art: 'gruppe', ops }, zeiger: zeigerObjekte, diagramm };
}
