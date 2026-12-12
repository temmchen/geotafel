// schaltung-objekte.js – Tafelobjekte einer berechneten Schaltung (rein, ohne DOM): Zeigerdiagramme (Spannungen
// blau, Ströme rot, Kopf an Fuß: Maschenregel bzw. Knotenregel sichtbar, Maßstäbe je Größe wie bei den Vorlagen)
// und der Rechenweg als Formelblöcke. Alles sind normale Objekte (zeiger, bogen, text, formel, zeigerlegende).
//   diagrammObjekte(erg, opt)    → { objekte, massstaebe, grenzen }
//       opt: { bezug: 'auto' | 'spannung' | 'strom' | 'quelle', t (Textfunktion), werte: Wahrheitswert (Beträge an den
//       Zeigern, Standard wahr), mmU, mmI (Länge des größten Zeigers), breite (Zeilenbreite, mm) }
//   rechenwegObjekte(abschnitte, opt) → Promise { objekte, breite, hoehe }
//       opt: { t, messe(latex) → Promise<{ b, h }> (in em), groesse (mm je em, 4,2), maxHoehe (mm je Spalte) }
//   schaltungSatz(erg, opt)      → Promise { objekte, massstaebe, def } (Diagramme links, Rechenweg rechts daneben)
import { GRAD } from './komplex.js';
import {
  neuerZeiger, spitzeVon, massstabVorschlag, phasenObjekte, STANDARD_EINHEIT, STANDARD_MASSSTAB,
} from './zeiger.js';
import { diagrammPlan } from './schaltung.js';
import { rechenweg, blockLatex } from './schaltung-rechenweg.js';
import { markiereSatz, verschiebeObjekt, grenzenVon } from './satz.js';
import { neueId } from '../modell/objekte.js';
import { ordneBeschriftungen, textKaesten, legendeMasse, mitMassstaeben } from '../modell/typen-zeiger.js';
import { textMasse } from '../modell/typen-text.js';

export const FORMEL_MM = 4.2;               // Schrifthöhe (1 em) der Rechenweg-Formeln
const TITEL_MM = 4.4;
const LUECKE = 16;

/// Vorsatz so, dass die Zahlen im Maßstab handlich bleiben: (Faktor, Einheit) zu einem größten Betrag
export function einheitWahl(max, einheit) {
  if (max >= 1e4) return { f: 1e-3, e: 'k' + einheit };
  if (max > 0 && max < 0.1) return max >= 1e-4 ? { f: 1e3, e: 'm' + einheit } : { f: 1e6, e: 'µ' + einheit };
  return { f: 1, e: einheit };
}

const stilText = { farbe: 'tinte', staerke: 0.5, art: 'voll' };

/// Diagramme (ein Satz Zeiger je zusammengesetztem Zweig)
export function diagrammObjekte(erg, opt = {}) {
  const t = opt.t || ((s) => s);
  const plan = diagrammPlan(erg, opt.bezug || 'auto');
  const alleZ = plan.diagramme.flatMap((d) => d.zeiger);
  const maxU = Math.max(0, ...alleZ.filter((z) => z.groesse === 'spannung').map((z) => z.betrag));
  const maxI = Math.max(0, ...alleZ.filter((z) => z.groesse === 'strom').map((z) => z.betrag));
  const eU = einheitWahl(maxU, STANDARD_EINHEIT.spannung), eI = einheitWahl(maxI, STANDARD_EINHEIT.strom);
  const massstaebe = {};
  const vU = massstabVorschlag(maxU * eU.f, opt.mmU || 110), vI = massstabVorschlag(maxI * eI.f, opt.mmI || 75);
  massstaebe[STANDARD_MASSSTAB.spannung] = { mm: vU.mm, wert: vU.wert, einheit: eU.e, groesse: 'spannung' };
  massstaebe[STANDARD_MASSSTAB.strom] = { mm: vI.mm, wert: vI.wert, einheit: eI.e, groesse: 'strom' };
  const mitWerten = opt.werte !== false;

  const gebaut = [];
  for (const d of plan.diagramme) {
    const kennung = neueId();
    const liste = [];
    for (const z of d.zeiger) {
      const e = z.groesse === 'spannung' ? eU : eI;
      const o = neuerZeiger({
        name: z.name, groesse: z.groesse, betrag: z.betrag * e.f, winkel: z.grad * GRAD, einheit: e.e,
        anzeige: z.anzeige === 'betrag' || mitWerten ? 'betrag' : 'keine', komplex: true,
      });
      o.ursprung = typeof z.an === 'number' ? spitzeVon(liste[z.an], massstaebe) : [0, 0];
      o.diagramm = kennung;
      liste.push(o);
    }
    const extra = [];
    if (d.phase) {
      const p = phasenObjekte(liste[d.phase[0]], liste[d.phase[1]], { massstaebe, regel: 'u-i' });
      for (const b of p.objekte) b.diagramm = kennung;
      extra.push(...p.objekte);
    }
    const alle = liste.concat(extra);
    ordneBeschriftungen(alle, massstaebe);
    // Grenzen: Zeiger (Ursprung, Spitze), Beschriftungen, Bögen
    let g = [0, 0, 0, 0];
    for (const o of liste) {
      const s = spitzeVon(o, massstaebe);
      g = [Math.min(g[0], o.ursprung[0], s[0]), Math.min(g[1], o.ursprung[1], s[1]), Math.max(g[2], o.ursprung[0], s[0]), Math.max(g[3], o.ursprung[1], s[1])];
    }
    for (const k of textKaesten(alle, massstaebe)) g = [Math.min(g[0], k.k[0]), Math.min(g[1], k.k[1]), Math.max(g[2], k.k[2]), Math.max(g[3], k.k[3])];
    for (const o of extra) if (o.typ === 'bogen') g = [Math.min(g[0], o.mitte[0] - o.r), Math.min(g[1], o.mitte[1] - o.r), Math.max(g[2], o.mitte[0] + o.r), Math.max(g[3], o.mitte[1] + o.r)];
    const titel = {
      id: neueId(), typ: 'text', x: 0, y: 0, groesse: TITEL_MM, fett: true, stil: { ...stilText },
      text: d.id === 'ges' || d.id === erg.wurzel.id ? t('schaltung.diagramm.gesamt', d.ausdruck) : t(d.titel, d.id, d.ausdruck),
    };
    gebaut.push({ alle, g, titel, tb: textMasse(titel) });
  }

  // anordnen: nebeneinander, bei Platzmangel in einer weiteren Zeile
  const maxBreite = opt.breite || 250;
  let x = 0, y = 0, zeilenH = 0, rechts = 0;
  const objekte = [];
  for (const d of gebaut) {
    const b = Math.max(d.g[2] - d.g[0], d.tb.breite), h = d.g[3] - d.g[1] + d.tb.hoehe + 3;
    if (x > 0 && x + b > maxBreite) { x = 0; y += zeilenH + LUECKE; zeilenH = 0; }
    const dx = x - d.g[0], dy = y + d.tb.hoehe + 3 - d.g[1];
    for (const o of d.alle) verschiebeObjekt(o, dx, dy);
    d.titel.x = x;
    d.titel.y = y;
    objekte.push(d.titel, ...d.alle);
    x += b + LUECKE;
    zeilenH = Math.max(zeilenH, h);
    rechts = Math.max(rechts, x - LUECKE);
  }
  const unten = y + zeilenH + 10;
  const l = { id: neueId(), typ: 'zeigerlegende', x: 0, y: unten, stil: { farbe: 'grau', staerke: 0.5, art: 'voll' } };
  objekte.push(l);
  return { objekte, massstaebe, grenzen: [0, 0, Math.max(rechts, mitMassstaeben(massstaebe, () => legendeMasse(l, massstaebe).b)), unten + 12], plan };
}

/// Rechenweg als Überschriften und Formelblöcke in Spalten
export async function rechenwegObjekte(abschnitte, opt = {}) {
  const t = opt.t || ((s) => s);
  const G = opt.groesse || FORMEL_MM;
  const maxHoehe = opt.maxHoehe || 230;
  const messe = opt.messe || (async (latex) => ({ b: latex.length * 0.35, h: 1.6 * (latex.split('\\\\').length) }));
  const teile = [];
  for (const a of abschnitte) {
    const latex = blockLatex(a);
    const m = await messe(latex);
    const kopf = { id: neueId(), typ: 'text', x: 0, y: 0, text: t(a.titel, ...(a.args || [])), groesse: TITEL_MM, fett: true, stil: { ...stilText } };
    const formel = {
      id: neueId(), typ: 'formel', x: 0, y: 0, latex, groesse: G, masse: [m.b, m.h], stil: { farbe: 'tinte' }, rechenweg: a.id,
    };
    const teil = [kopf, formel];
    let h = textMasse(kopf).hoehe + 2 + m.h * G;
    let b = Math.max(textMasse(kopf).breite, m.b * G);
    if (a.hinweis) {
      const hinweis = { id: neueId(), typ: 'text', x: 0, y: 0, text: t(a.hinweis), groesse: 3.8, kursiv: true, stil: { farbe: 'grau', staerke: 0.5, art: 'voll' } };
      teil.push(hinweis);
      h += 2 + textMasse(hinweis).hoehe;
      b = Math.max(b, textMasse(hinweis).breite);
    }
    teile.push({ teil, h, b, kopfH: textMasse(kopf).hoehe });
  }
  // Spalten füllen
  const spalten = [[]];
  let hoehe = 0;
  for (const p of teile) {
    if (hoehe > 0 && hoehe + p.h > maxHoehe) { spalten.push([]); hoehe = 0; }
    spalten[spalten.length - 1].push(p);
    hoehe += p.h + 7;
  }
  const objekte = [];
  let x = 0, gesamtH = 0;
  for (const sp of spalten) {
    let y = 0;
    const breite = Math.max(...sp.map((p) => p.b));
    for (const p of sp) {
      const [kopf, formel, hinweis] = p.teil;
      kopf.x = x; kopf.y = y;
      formel.x = x; formel.y = y + p.kopfH + 2;
      let ende = formel.y + formel.masse[1] * G;
      if (hinweis) { hinweis.x = x; hinweis.y = ende + 2; ende = hinweis.y + textMasse(hinweis).hoehe; }
      objekte.push(...p.teil);
      y = ende + 7;
    }
    gesamtH = Math.max(gesamtH, y - 7);
    x += breite + 12;
  }
  return { objekte, breite: Math.max(0, x - 12), hoehe: gesamtH };
}

/// ganzer Satz einer Schaltung: Diagramme links, daneben der Rechenweg (opt.rechenweg === false: nur Diagramme)
export async function schaltungSatz(erg, opt = {}) {
  const d = diagrammObjekte(erg, opt);
  let objekte = d.objekte;
  if (opt.rechenweg !== false) {
    const r = await rechenwegObjekte(rechenweg(erg), opt);
    const dx = d.grenzen[2] + 22;
    for (const o of r.objekte) verschiebeObjekt(o, dx, 0);
    objekte = objekte.concat(r.objekte);
  }
  const def = {
    art: 'schaltung', ausdruck: erg.def.ausdruck, bauteile: erg.def.bauteile, f: erg.def.f, quelle: erg.def.quelle,
    bezug: opt.bezug || 'auto', rechenweg: opt.rechenweg !== false, werte: opt.werte !== false,
  };
  markiereSatz(objekte, def);
  const g = mitMassstaeben(d.massstaebe, () => grenzenVon(objekte));
  return { objekte, massstaebe: d.massstaebe, def, grenzen: g, plan: d.plan };
}
