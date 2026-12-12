// zeiger.js – Rechenkern der Zeiger und Zeigerdiagramme (rein, ohne DOM, mit JavaScriptCore testbar).
// Objekt (Vertrag in docs/ARCHITEKTUR.md):
//   zeiger { ursprung: [x, y], betrag, winkel, groesse, name, einheit, komplex?, wert: 'effektiv' | 'scheitel',
//            massstab: <Name>, verknuepft?, stil, spitze?: 'voll' | 'offen' | 'schmal',
//            anzeige?: 'keine' | 'betrag' | 'komponenten' | 'polar' | 'exponential' }
//   betrag in der Einheit der Größe (V, A, Ω …), winkel im Bogenmaß, mathematisch positiv wie am Bildschirm.
//   Länge auf der Tafel = |betrag| / massstab.wert · massstab.mm; Maßstäbe je Seite in seite.massstaebe
//   ({ <Name>: { mm, wert, einheit, groesse } }); ohne passenden Maßstab gilt 10 mm ≙ 1 Einheit.
// Hilfsobjekte der Zeigerdiagramme (Phasenbogen, Texte, Zahlenebene) tragen `zeigerHilfe: 'phase' | 'text' |
// 'ebene'`; der Bezugszeiger dreht Zeiger und Hilfsobjekte außer der Zahlenebene mit.
//
// Öffentliche Schnittstelle (auch für den rotierenden Zeiger):
//   GROESSEN, STANDARD_EINHEIT, STANDARD_MASSSTAB, STANDARD_FARBE, STANDARD_SPITZE, ANZEIGEN, WURZEL2
//   neuerZeiger(felder)                     → vollständiges Zeigerobjekt (neue Kennung, Standardwerte)
//   massstabVon(o, massstaebe)              → { mm, wert, einheit, groesse }
//   laengeMm(o, massstaebe), spitzeVon(o, massstaebe) → Länge in mm bzw. Spitze [x, y]
//   ausSpitze(o, spitze, massstaebe)        → { betrag, winkel } für eine neue Spitze
//   komplexVon(o), ausKomplex(z)            → Komplex bzw. { betrag, winkel }
//   scheitelwert(o), effektivwert(o)
//   momentanwert(o, wt)                     → Scheitelwert · sin(ωt + φ) (ωt im Bogenmaß)
//   gedreht(o, wt)                          → Kopie mit winkel + ωt (Zeiger zum Zeitpunkt t)
//   phasenwinkel(u, i, regel)               → φ = φ_u − φ_i (regel 'u-i') bzw. φ_i − φ_u ('i-u'), in (−π, π]
//   formatBetrag(wert, einheit), formatWinkel(rad, einheit), formatTeile(o, form) → Läufe für die Anzeige
//   aendereZeigerOps(seite, id, felder)     → Operation: ändert den Zeiger und alle verknüpften Repräsentanten
//                                             (über kern/verknuepfung.js)
//   parallelVerschiebenOps(seite, id, versatz, verknuepfen) → { op, kopie }
//   kopfAnFuss(objekte, massstaebe, p, radius, ausser) → nächste Zeigerspitze/-ursprung oder null
//   additionObjekte(liste, opt), phasenObjekte(u, i, massstaebe, opt), bezugOps(seite, id)
//   massstabVorschlag(groesster, mmZiel), ebeneObjekte(mitte, radius, opt), legendenZeilen(massstaebe)
import { Komplex, GRAD, normRad } from './komplex.js';
import { neueId, klon, transformiert } from '../modell/objekte.js';
import { drehung, abbildePunkt } from './transformation.js';
import { verknuepfteOps, partner, neueVerknuepfung } from './verknuepfung.js';
import { zahl, mitEinheit } from './zahlformat.js';

export const WURZEL2 = Math.SQRT2;
export const GROESSEN = ['spannung', 'strom', 'impedanz', 'leistung', 'leitwert', 'sonst'];
export const STANDARD_EINHEIT = { spannung: 'V', strom: 'A', impedanz: 'Ω', leistung: 'VA', leitwert: 'S', sonst: '' };
export const STANDARD_MASSSTAB = { spannung: 'U', strom: 'I', impedanz: 'Z', leistung: 'S', leitwert: 'Y', sonst: 'X' };
export const STANDARD_FARBE = { spannung: 'blau', strom: 'rot', impedanz: 'tinte', leistung: 'gruen', leitwert: 'violett', sonst: 'tinte' };
export const STANDARD_SPITZE = { spannung: 'voll', strom: 'offen', impedanz: 'voll', leistung: 'voll', leitwert: 'voll', sonst: 'voll' };
export const STANDARD_NAME = { spannung: 'U', strom: 'I', impedanz: 'Z', leistung: 'S', leitwert: 'Y', sonst: 'X' };
export const SPITZEN = ['voll', 'offen', 'schmal'];
export const ANZEIGEN = ['keine', 'betrag', 'komponenten', 'polar', 'exponential'];
export const ZEIGER_STAERKE = 0.6;

const RUECKFALL_MM = 10;

// ---------- Objekt und Maßstab ----------

/// vollständiges Zeigerobjekt; felder überschreiben die Standardwerte (Winkel im Bogenmaß)
export function neuerZeiger(felder = {}) {
  const groesse = GROESSEN.includes(felder.groesse) ? felder.groesse : 'spannung';
  const o = {
    id: neueId(),
    typ: 'zeiger',
    ursprung: [0, 0],
    betrag: 1,
    winkel: 0,
    groesse,
    name: STANDARD_NAME[groesse],
    einheit: STANDARD_EINHEIT[groesse],
    wert: 'effektiv',
    massstab: STANDARD_MASSSTAB[groesse],
    spitze: STANDARD_SPITZE[groesse],
    stil: { farbe: STANDARD_FARBE[groesse], staerke: ZEIGER_STAERKE, art: 'voll' },
    ...klon(felder),
  };
  o.typ = 'zeiger';
  if (!o.id) o.id = neueId();
  if (o.komplex !== true) delete o.komplex;
  if (!o.verknuepft) delete o.verknuepft;
  return o;
}

/// Maßstab des Zeigers: { mm, wert, einheit, groesse }; ohne Eintrag 10 mm ≙ 1 Einheit
export function massstabVon(o, massstaebe) {
  const m = massstaebe && o && massstaebe[o.massstab];
  if (m && m.mm > 0 && m.wert > 0) return m;
  return { mm: RUECKFALL_MM, wert: 1, einheit: (o && o.einheit) || '', groesse: o && o.groesse };
}

export function laengeMm(o, massstaebe) {
  const m = massstabVon(o, massstaebe);
  return Math.abs(Number(o.betrag) || 0) / m.wert * m.mm;
}

/// Spitze [x, y] (y nach unten; negativer Betrag zeigt in die Gegenrichtung)
export function spitzeVon(o, massstaebe) {
  const l = laengeMm(o, massstaebe) * (o.betrag < 0 ? -1 : 1);
  return [o.ursprung[0] + l * Math.cos(o.winkel), o.ursprung[1] - l * Math.sin(o.winkel)];
}

/// Betrag und Winkel für eine neue Spitze bei festem Ursprung
export function ausSpitze(o, spitze, massstaebe) {
  const m = massstabVon(o, massstaebe);
  const dx = spitze[0] - o.ursprung[0], dy = spitze[1] - o.ursprung[1];
  const l = Math.hypot(dx, dy);
  return { betrag: l / m.mm * m.wert, winkel: l > 1e-12 ? Math.atan2(-dy, dx) : o.winkel };
}

// ---------- komplexe Rechnung ----------

export function komplexVon(o) {
  return Komplex.polar(Number(o.betrag) || 0, Number(o.winkel) || 0);
}

export function ausKomplex(z) {
  return { betrag: z.betrag, winkel: z.betrag > 0 ? z.winkel : 0 };
}

export function scheitelwert(o) {
  return o.wert === 'scheitel' ? o.betrag : o.betrag * WURZEL2;
}

export function effektivwert(o) {
  return o.wert === 'scheitel' ? o.betrag / WURZEL2 : o.betrag;
}

/// Augenblickswert der Sinusgröße zum Winkel ωt (Bogenmaß): Scheitelwert · sin(ωt + φ)
export function momentanwert(o, wt) {
  return scheitelwert(o) * Math.sin(wt + o.winkel);
}

/// Zeiger zum Zeitpunkt ωt (dreht mathematisch positiv)
export function gedreht(o, wt) {
  return { ...o, winkel: o.winkel + wt };
}

/// Phasenwinkel in (−π, π]: regel 'u-i' → φ = φ_u − φ_i, 'i-u' → φ = φ_i − φ_u
export function phasenwinkel(u, i, regel = 'u-i') {
  const d = normRad(u.winkel - i.winkel);
  return regel === 'i-u' ? normRad(-d) : d;
}

/// rechnet Effektiv- in Scheitelwert um und umgekehrt (Felder für „aendern“)
export function wertUmschalten(o) {
  return o.wert === 'scheitel'
    ? { wert: 'effektiv', betrag: o.betrag / WURZEL2 }
    : { wert: 'scheitel', betrag: o.betrag * WURZEL2 };
}

// ---------- Anzeige ----------

/// Nachkommastellen für etwa vier gültige Ziffern (0 … 3)
export function stellenFuer(wert) {
  const a = Math.abs(wert);
  if (!(a > 0) || !Number.isFinite(a)) return 0;
  return Math.max(0, Math.min(3, 3 - Math.floor(Math.log10(a))));
}

export function formatZahl(wert, opt = {}) {
  return zahl(wert, stellenFuer(wert), { ...opt, kuerzen: true });
}

export function formatBetrag(wert, einheit, opt = {}) {
  return mitEinheit(wert, stellenFuer(wert), einheit || '', { ...opt, kuerzen: true });
}

/// Winkel aus Bogenmaß als „30,0°“ oder „0,524 rad“
export function formatWinkel(rad, einheit = 'grad', opt = {}) {
  if (einheit === 'rad') return mitEinheit(rad, 3, 'rad', opt);
  return mitEinheit(rad / GRAD, 1, '°', opt);
}

/// Anzeige des Werts als Läufe [{ t, hoch? }] in der gewählten Form (ohne Namen):
/// betrag „230 V“ · komponenten „(199,2 + j115) V“ · polar „230 V ∠ 30,0°“ · exponential „230 V · e^(j30,0°)“
export function formatTeile(o, form = o.anzeige, opt = {}) {
  const e = o.einheit || '';
  const S = ' ';
  switch (form) {
    case 'betrag':
      return [{ t: formatBetrag(o.betrag, e, opt) }];
    case 'komponenten': {
      const z = komplexVon(o);
      const re = Math.abs(z.re) < 1e-12 * Math.max(1, Math.abs(o.betrag)) ? 0 : z.re;
      const im = Math.abs(z.im) < 1e-12 * Math.max(1, Math.abs(o.betrag)) ? 0 : z.im;
      const v = im < 0 ? '−' : '+';
      return [{ t: `(${formatZahl(re, opt)} ${v} j${formatZahl(Math.abs(im), opt)})${e ? S + e : ''}` }];
    }
    case 'polar':
      return [{ t: `${formatBetrag(o.betrag, e, opt)} ∠ ${formatWinkel(normRad(o.winkel), 'grad', opt)}` }];
    case 'exponential':
      return [{ t: `${formatBetrag(o.betrag, e, opt)} · e` }, { t: `j${formatWinkel(normRad(o.winkel), 'grad', opt)}`, hoch: true }];
    default:
      return [];
  }
}

/// Text der Läufe ohne Hochstellung (für Live-Maß, Meldungen und Tests)
export function formatText(o, form = o.anzeige, opt = {}) {
  return formatTeile(o, form, opt).map((l) => (l.hoch ? '^(' + l.t + ')' : l.t)).join('');
}

/// zerlegt einen eingegebenen Namen: Unterstreichung (U+0332) und Dach (U+0302) werden zu Feldern
export function liesName(text) {
  let s = String(text || '').normalize('NFD');
  const komplex = s.includes('̲');
  const dach = s.includes('̂');
  s = s.replace(/[̲̂̅]/g, '').normalize('NFC').trim();
  return { name: s, komplex, scheitel: dach };
}

// ---------- Verknüpfte Repräsentanten (Parallelverschiebung) ----------
// Die typunabhängige Logik steht in kern/verknuepfung.js (Komponenten des Zeigers: [betrag, winkel], Ort: ursprung;
// die Vorstufe der App nimmt auch fremde Änderungen mit). Hier nur die zeigereigenen Ergänzungen: Name, Einheit,
// Größe, Wertart und Maßstab gelten ebenfalls für alle Repräsentanten derselben Gruppe.

/// beschreibende Felder, die verknüpfte Zeiger zusätzlich zu den Komponenten teilen
export const GETEILTE_FELDER = ['name', 'einheit', 'groesse', 'komplex', 'wert', 'massstab'];

/// Operation: ändert den Zeiger id (beliebige Felder) und alle verknüpften Repräsentanten (Betrag, Winkel und
/// die geteilten Felder) in EINER Gruppe; null, wenn sich nichts ändert
export function aendereZeigerOps(seite, id, felder) {
  const o = seite.objekte.find((x) => x.id === id);
  if (!o) return null;
  const rest = { ...felder };
  const komp = ['betrag' in rest ? rest.betrag : o.betrag, 'winkel' in rest ? rest.winkel : o.winkel];
  delete rest.betrag;
  delete rest.winkel;
  const op = verknuepfteOps(seite, o, komp, rest);
  const ops = op ? op.ops.slice() : [];
  const geteilt = {};
  for (const f of GETEILTE_FELDER) if (f in rest) geteilt[f] = rest[f];
  if (Object.keys(geteilt).length) {
    for (const p of partner(seite.objekte, o)) {
      const vorhanden = ops.find((x) => x.id === p.id);
      if (vorhanden) Object.assign(vorhanden.felder, geteilt);
      else ops.push({ art: 'aendern', seite: seite.id, id: p.id, felder: { ...geteilt } });
    }
  }
  if (!ops.length) return null;
  return ops.length === 1 ? ops[0] : { art: 'gruppe', ops };
}

/// exakte Kopie mit neuer Kennung und verschobenem Ursprung (Betrag und Winkel bit-gleich)
export function parallelKopie(o, versatz) {
  const k = klon(o);
  k.id = neueId();
  k.ursprung = [o.ursprung[0] + versatz[0], o.ursprung[1] + versatz[1]];
  return k;
}

/// Repräsentant des Zeigers id an anderer Stelle; verknuepfen: beide bekommen dieselbe Gruppenkennung.
/// Liefert { op, kopie } (op = EINE Operation) oder null
export function parallelVerschiebenOps(seite, id, versatz, verknuepfen = true) {
  const o = seite.objekte.find((x) => x.id === id && x.typ === 'zeiger');
  if (!o) return null;
  const kopie = parallelKopie(o, versatz);
  const ops = [];
  if (verknuepfen) {
    const gruppe = o.verknuepft || neueVerknuepfung();
    kopie.verknuepft = gruppe;
    if (!o.verknuepft) ops.push({ art: 'aendern', seite: seite.id, id: o.id, felder: { verknuepft: gruppe } });
  } else {
    delete kopie.verknuepft;
  }
  ops.push({ art: 'hinzufuegen', seite: seite.id, objekt: kopie });
  return { op: ops.length === 1 ? ops[0] : { art: 'gruppe', ops }, kopie };
}

/// Kopf-an-Fuß-Fang: nächste Spitze (bevorzugt) oder nächster Ursprung eines anderen Zeigers innerhalb radius;
/// liefert { p: [x, y], art: 'spitze' | 'ursprung', id } oder null
export function kopfAnFuss(objekte, massstaebe, p, radius, ausser = null) {
  let best = null;
  for (const o of objekte) {
    if (o.typ !== 'zeiger' || o.versteckt || (ausser && (ausser === o.id || (ausser.has && ausser.has(o.id))))) continue;
    for (const [art, q] of [['spitze', spitzeVon(o, massstaebe)], ['ursprung', o.ursprung]]) {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]) + (art === 'ursprung' ? 1e-6 : 0);
      if (d <= radius && (!best || d < best.d)) best = { p: [q[0], q[1]], art, id: o.id, d };
    }
  }
  if (!best) return null;
  delete best.d;
  return best;
}

// ---------- Addition, Subtraktion, Phasenwinkel ----------

const nahe = (a, b, tol = 1e-6) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;

/// Summe der Liste [{ o, faktor: 1 | −1 }] als Zeiger-Objekte: Repräsentanten (gestrichelt, verknüpft mit dem
/// Original) und der Ergebniszeiger. opt: { art: 'kette' | 'parallelogramm', massstaebe, name, verknuepfen }.
/// Liefert { objekte, ergebnis (Komplex), aendern: [{ id, verknuepft }] } oder null bei ungleichen Einheiten.
export function additionObjekte(liste, opt = {}) {
  if (!liste.length) return null;
  const ms = opt.massstaebe || {};
  const erster = liste[0].o;
  if (liste.some(({ o }) => (o.einheit || '') !== (erster.einheit || ''))) return null;
  const objekte = [], aendern = [];
  const gruppeVon = new Map();
  /// Repräsentant von o (mit Faktor) am Punkt p
  const repraesentant = (o, faktor, p) => {
    const r = klon(o);
    r.id = neueId();
    r.ursprung = [p[0], p[1]];
    r.stil = { ...(o.stil || {}), art: 'strich' };
    delete r.anzeige;
    if (faktor < 0) {
      r.winkel = normRad(o.winkel + Math.PI);
      r.name = '−' + o.name;
      delete r.verknuepft;
    } else if (opt.verknuepfen !== false) {
      let g = o.verknuepft || gruppeVon.get(o.id);
      if (!g) { g = neueVerknuepfung(); gruppeVon.set(o.id, g); aendern.push({ id: o.id, verknuepft: g }); }
      r.verknuepft = g;
    } else {
      delete r.verknuepft;
    }
    return r;
  };
  const z = Komplex.summe(liste.map(({ o, faktor }) => komplexVon(o).mal(faktor < 0 ? -1 : 1)));
  const start = erster.ursprung.slice();
  const art = opt.art === 'parallelogramm' && liste.length === 2 ? 'parallelogramm' : 'kette';
  if (art === 'kette') {
    let spitze = start;
    liste.forEach(({ o, faktor }, i) => {
      let r = o;
      if (i === 0 && faktor < 0) { r = repraesentant(o, faktor, start); objekte.push(r); }
      else if (i > 0 && (faktor < 0 || !nahe(o.ursprung, spitze))) { r = repraesentant(o, faktor, spitze); objekte.push(r); }
      spitze = spitzeVon(r, ms);
    });
  } else {
    // beide Summanden vom gemeinsamen Anfangspunkt; die gegenüberliegenden Seiten als Repräsentanten
    const [a, b] = liste;
    const pa = a.faktor < 0 ? repraesentant(a.o, -1, start) : a.o;
    if (pa !== a.o) objekte.push(pa);
    let pb = b.o;
    if (b.faktor < 0 || !nahe(b.o.ursprung, start)) { pb = repraesentant(b.o, b.faktor, start); objekte.push(pb); }
    objekte.push(repraesentant(b.o, b.faktor, spitzeVon(pa, ms)));
    objekte.push(repraesentant(a.o, a.faktor, spitzeVon(pb, ms)));
  }
  const e = neuerZeiger({
    ursprung: start,
    ...ausKomplex(z),
    groesse: erster.groesse,
    einheit: erster.einheit,
    massstab: erster.massstab,
    wert: erster.wert,
    name: opt.name || STANDARD_NAME[erster.groesse] || erster.name,
    spitze: erster.spitze,
    anzeige: 'polar',
    stil: { ...(erster.stil || {}), art: 'voll', staerke: ((erster.stil && erster.stil.staerke) || ZEIGER_STAERKE) * 1.4 },
  });
  if (erster.komplex) e.komplex = true;
  objekte.push(e);
  return { objekte, ergebnis: z, aendern };
}

/// Phasenbogen zwischen u und i: Bogen mit Pfeilspitze von der Bezugsgröße zur gemessenen und Beschriftung.
/// opt: { regel: 'u-i' | 'i-u', massstaebe, text: Beschriftung (Standard „φ = 45,0°“) }
/// Liefert { objekte: [bogen], phi } (phi im Bogenmaß nach der Regel)
export function phasenObjekte(u, i, opt = {}) {
  const ms = opt.massstaebe || {};
  const regel = opt.regel || 'u-i';
  const phi = phasenwinkel(u, i, regel);
  const d = normRad(u.winkel - i.winkel);        // von i nach u (gegen den Uhrzeigersinn positiv)
  const mitte = u.ursprung.slice();
  const l = Math.min(laengeMm(u, ms), laengeMm(i, ms));
  const r = Math.max(6, Math.min(22, l * 0.4));
  // Laufrichtung: von der Bezugsgröße zur gemessenen; Regel 'u-i' misst u gegen i
  const von = regel === 'i-u' ? u.winkel : i.winkel;
  const w = regel === 'i-u' ? -d : d;
  const start = w >= 0 ? von : von + w;
  const bogen = {
    id: neueId(), typ: 'bogen', mitte, r, start, ende: start + Math.abs(w),
    pfeile: w >= 0 ? { ende: 'pfeil' } : { anfang: 'pfeil' },
    stil: { farbe: (opt.farbe || 'tinte'), staerke: 0.35, art: 'voll' },
    beschriftung: { text: opt.text || `φ = ${formatWinkel(phi)}`, groesse: 3.8 },
    zeigerHilfe: 'phase', diagramm: u.diagramm || u.id,
  };
  return { objekte: [bogen], phi };
}

/// Diagramm, zu dem der Zeiger id gehört: alle Zeiger, die über gemeinsame Ursprünge/Spitzen (Kette) oder dieselbe
/// Kennung diagramm (Vorlage) verbunden sind, dazu ihre Hilfsobjekte (Phasenbogen, Phasentext: Feld diagramm gleich
/// der Kennung oder der id eines Zeigers der Gruppe). Liefert eine Menge von ids.
export function diagrammVon(seite, id, ms = seite.massstaebe || {}) {
  const zeiger = seite.objekte.filter((o) => o.typ === 'zeiger');
  const start = zeiger.find((o) => o.id === id);
  const menge = new Set();
  if (!start) return menge;
  const punkte = new Map(zeiger.map((o) => [o.id, [o.ursprung, spitzeVon(o, ms)]]));
  const nahe = (p, q) => Math.abs(p[0] - q[0]) < 0.01 && Math.abs(p[1] - q[1]) < 0.01;
  const kennungen = new Set();
  const liste = [start];
  menge.add(start.id);
  while (liste.length) {
    const o = liste.pop();
    if (o.diagramm) kennungen.add(o.diagramm);
    const [a, b] = punkte.get(o.id);
    for (const z of zeiger) {
      if (menge.has(z.id)) continue;
      const [c, d] = punkte.get(z.id);
      const verbunden = (o.diagramm && z.diagramm === o.diagramm) || nahe(a, c) || nahe(a, d) || nahe(b, c) || nahe(b, d);
      if (verbunden) { menge.add(z.id); liste.push(z); }
    }
  }
  for (const o of seite.objekte) {
    if (!o.zeigerHilfe || o.zeigerHilfe === 'ebene' || o.zeigerHilfe === 'ergebnis') continue;
    if (o.diagramm && (kennungen.has(o.diagramm) || menge.has(o.diagramm))) menge.add(o.id);
  }
  return menge;
}

/// Bezugszeiger: dreht die Zeiger des Diagramms, zu dem id gehört (siehe diagrammVon), samt Phasenbogen und -text so,
/// dass der Zeiger id waagerecht nach rechts zeigt (Winkel 0). Andere Diagramme, Zahlenebene, Ergebnisblock und
/// Legende bleiben stehen. Liefert EINE Operation oder null.
export function bezugOps(seite, id) {
  const b = seite.objekte.find((x) => x.id === id && x.typ === 'zeiger');
  if (!b) return null;
  const w = b.winkel;
  if (Math.abs(normRad(w)) < 1e-12) return null;
  const m = drehung(-w, b.ursprung[0], b.ursprung[1]);
  const gruppe = diagrammVon(seite, id);
  const ops = [];
  for (const o of seite.objekte) {
    if (o.gesperrt || !gruppe.has(o.id)) continue;
    let felder = null;
    if (o.typ === 'zeiger') {
      felder = { ursprung: abbildePunkt(m, o.ursprung), winkel: o.id === id ? 0 : normRad(o.winkel - w) };
    } else if (o.typ === 'text' || o.typ === 'zeigertext') {
      const p = abbildePunkt(m, [o.x, o.y]);
      felder = { x: p[0], y: p[1] };
    } else {
      felder = transformiert(o, m);
    }
    if (felder && Object.keys(felder).length) ops.push({ art: 'aendern', seite: seite.id, id: o.id, felder });
  }
  return ops.length ? { art: 'gruppe', ops } : null;
}

// ---------- Maßstab, Zahlenebene, Legende ----------

/// „runder“ Maßstab: so viele Einheiten je 10 mm (1, 2, 2,5, 5 · 10ⁿ), dass der größte Wert etwa mmZiel lang wird
export function massstabVorschlag(groesster, mmZiel = 70) {
  const g = Math.abs(groesster);
  if (!(g > 0) || !Number.isFinite(g)) return { mm: 10, wert: 1 };
  const roh = g / (mmZiel / 10);
  const p = Math.pow(10, Math.floor(Math.log10(roh)));
  for (const f of [1, 2, 2.5, 5, 10]) {
    if (f * p >= roh * 0.999) return { mm: 10, wert: Number((f * p).toPrecision(6)) };
  }
  return { mm: 10, wert: 10 * p };
}

/// Gaußsche Zahlenebene mit Re/Im-Achsen und Polarraster um mitte; opt: { schritt (mm, 10), strahl (Grad, 30) }
export function ebeneObjekte(mitte, radius = 60, opt = {}) {
  const schritt = opt.schritt || 10, strahl = opt.strahl || 30;
  const [cx, cy] = mitte;
  const raster = { farbe: 'grau', staerke: 0.2, art: 'punkt' };
  const achse = { farbe: 'tinte', staerke: 0.4, art: 'voll' };
  const objekte = [];
  for (let r = schritt; r <= radius + 1e-9; r += schritt) {
    objekte.push({ id: neueId(), typ: 'kreis', mitte: [cx, cy], r, stil: { ...raster }, zeigerHilfe: 'ebene' });
  }
  for (let g = 0; g < 360; g += strahl) {
    if (g % 90 === 0) continue;
    const w = g * GRAD;
    objekte.push({ id: neueId(), typ: 'strecke', von: [cx, cy], bis: [cx + radius * Math.cos(w), cy - radius * Math.sin(w)], stil: { ...raster }, zeigerHilfe: 'ebene' });
  }
  const l = radius + 8;
  objekte.push({ id: neueId(), typ: 'strecke', von: [cx - l, cy], bis: [cx + l, cy], pfeile: { ende: 'pfeil' }, stil: { ...achse }, zeigerHilfe: 'ebene' });
  objekte.push({ id: neueId(), typ: 'strecke', von: [cx, cy + l], bis: [cx, cy - l], pfeile: { ende: 'pfeil' }, stil: { ...achse }, zeigerHilfe: 'ebene' });
  objekte.push({ id: neueId(), typ: 'text', x: cx + l - 7, y: cy + 1.5, text: 'Re', groesse: 4.5, stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' }, zeigerHilfe: 'ebene' });
  objekte.push({ id: neueId(), typ: 'text', x: cx + 2, y: cy - l, text: 'Im', groesse: 4.5, stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' }, zeigerHilfe: 'ebene' });
  objekte.push({ id: neueId(), typ: 'text', x: cx + 1.5, y: cy - schritt - 5, text: 'j', groesse: 3.5, stil: { farbe: 'grau', staerke: 0.5, art: 'voll' }, zeigerHilfe: 'ebene' });
  return objekte;
}

/// Zeilen der Legende: „U: 1 cm ≙ 50 V“ je Maßstab (sortiert nach Größenart)
export function legendenZeilen(massstaebe) {
  const liste = Object.entries(massstaebe || {}).filter(([, m]) => m && m.mm > 0 && m.wert > 0);
  liste.sort((a, b) => (GROESSEN.indexOf(a[1].groesse) - GROESSEN.indexOf(b[1].groesse)) || a[0].localeCompare(b[0]));
  return liste.map(([name, m]) => `${name}: ${mitEinheit(m.mm / 10, 2, 'cm', { kuerzen: true })} ≙ ${formatBetrag(m.wert, m.einheit)}`);
}

/// nächster freier Name zur Basis („U“, dann „U_2“ …), falls der Name schon vergeben ist
export function freierName(objekte, basis) {
  const belegt = new Set(objekte.filter((o) => o.typ === 'zeiger').map((o) => o.name));
  if (!belegt.has(basis)) return basis;
  for (let i = 2; i < 1000; i++) if (!belegt.has(`${basis}_${i}`)) return `${basis}_${i}`;
  return basis;
}
