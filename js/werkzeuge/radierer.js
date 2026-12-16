// radierer.js – Radierer: Teilradierer (zerschneidet Freihandstriche und entfernt berührte Maße und Punkte ganz)
// und Objektradierer (entfernt alle berührten Objekte ganz); Wischradierer mit der Handfläche; „Seite leeren“ mit Rückfrage. Gesperrte Objekte bleiben.
// Radiert wird schon beim Ziehen; alle Operationen eines Zuges bilden über `kette` einen Rückgängig-Schritt.
import { registriereWerkzeug } from './register.js';
import { neueId, klon, grenzen, treffer } from '../modell/objekte.js';
import { radiereStrich, beruehrtGrenzen } from '../kern/radieren.js';
import { runde } from '../kern/glaetten.js';
import { frage } from '../oberflaeche/meldung.js';

const MIN_PX = 6;          // kleinster wirksamer Radius am Bildschirm (Durchmesser 12 px)
const WISCH_MM = 25;       // Radius des Wischradierers

let zug = null;            // laufender Zug { kette, radius, x, y, grenzen: Map }
let ort = null;            // letzte Lage des Radierers [x, y] für die Anzeige

/// wirksamer Radius in mm
function radiusVon(k, gross) {
  const e = k.einstellungen;
  const r = (gross && e.wischRadierer) ? WISCH_MM : (e.radierGroesse || 6) / 2;
  return Math.max(r, MIN_PX / k.kamera.massstab);
}

/// Grenzen eines Objekts, je Zug zwischengespeichert
function grenzenVon(o) {
  let g = zug.grenzen.get(o.id);
  if (!g) { g = grenzen(o); zug.grenzen.set(o.id, g); }
  return g;
}

/// Typen, die auch der Teilradierer ganz entfernt (klein, ohne Teile: Bemaßung, Punkt)
export const TEIL_GANZ = new Set(['mass', 'punkt']);

/// Proben entlang des Weges im Abstand von höchstens r/2 (schnelle Züge überspringen nichts)
function proben(pfad, r) {
  const p = [pfad[0], pfad[1]];
  for (let j = 0; j + 3 < pfad.length; j += 2) {
    const ax = pfad[j], ay = pfad[j + 1], bx = pfad[j + 2], by = pfad[j + 3];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (r / 2)));
    for (let s = 1; s <= n; s++) p.push(ax + (bx - ax) * s / n, ay + (by - ay) * s / n);
  }
  return p;
}

function beruehrt(o, pr, r) {
  for (let s = 0; s + 1 < pr.length; s += 2) if (treffer(o, pr[s], pr[s + 1], r)) return true;
  return false;
}

/// Teilradierer: Operationen für alle Freihandstriche, die der Weg berührt (dazu ganz: Maße und Punkte)
function teilOps(seite, pfad, r) {
  const ops = [];
  const liste = seite.objekte;
  let pr = null;
  // von hinten nach vorn, damit die Plätze der vorderen Objekte gültig bleiben
  for (let i = liste.length - 1; i >= 0; i--) {
    const o = liste[i];
    if (o.gesperrt || o.versteckt) continue;
    if (TEIL_GANZ.has(o.typ)) {
      if (!beruehrtGrenzen(grenzenVon(o), pfad, r)) continue;
      if (!pr) pr = proben(pfad, r);
      if (beruehrt(o, pr, r)) ops.push({ art: 'entfernen', seite: seite.id, id: o.id });
      continue;
    }
    if (o.typ !== 'strich') continue;
    const halb = ((o.stil && o.stil.staerke) || 0) / 2;
    if (!beruehrtGrenzen(grenzenVon(o), pfad, r)) continue;
    const rest = radiereStrich(o.punkte, o.druck || null, pfad, r + halb);
    if (!rest) continue;
    ops.push({ art: 'entfernen', seite: seite.id, id: o.id });
    rest.forEach((s, j) => {
      const neu = klon(o);
      neu.id = neueId();
      neu.punkte = runde(s.punkte);
      if (s.druck) neu.druck = s.druck.map((x) => Math.round(x * 100) / 100);
      else delete neu.druck;
      ops.push({ art: 'hinzufuegen', seite: seite.id, objekt: neu, index: i + j });
    });
  }
  return ops;
}

/// Objektradierer: Operationen für alle Objekte, die der Weg berührt
function objektOps(seite, pfad, r) {
  const pr = proben(pfad, r);
  const ops = [];
  const liste = seite.objekte;
  for (let i = liste.length - 1; i >= 0; i--) {
    const o = liste[i];
    if (o.gesperrt || o.versteckt) continue;
    if (!beruehrtGrenzen(grenzenVon(o), pfad, r)) continue;
    if (beruehrt(o, pr, r)) ops.push({ art: 'entfernen', seite: seite.id, id: o.id });
  }
  return ops;
}

/// radiert den Weg und führt die Änderungen als Teil der Kette des Zuges aus
function radiere(k, pfad) {
  const seite = k.seite();
  const ops = k.einstellungen.radierer === 'objekt' ? objektOps(seite, pfad, zug.radius) : teilOps(seite, pfad, zug.radius);
  if (!ops.length) return;
  k.fuehreAus(ops.length === 1 ? ops[0] : { art: 'gruppe', ops }, zug.kette);
}

/// entfernt alle nicht gesperrten Objekte der Seite in einem Schritt (nach Rückfrage)
export async function seiteLeeren(k) {
  const seite = k.seite();
  const weg = seite.objekte.filter((o) => !o.gesperrt);
  if (!weg.length) return;
  const ja = await frage({
    titel: k.t('zeichnen.leeren.titel'),
    text: k.t('zeichnen.leeren.text', weg.length),
    ja: k.t('zeichnen.leeren.ja'),
    nein: k.t('zeichnen.leeren.nein'),
    gefaehrlich: true,
  });
  if (!ja || k.seite() !== seite) return;
  const ops = seite.objekte.filter((o) => !o.gesperrt).reverse().map((o) => ({ art: 'entfernen', seite: seite.id, id: o.id }));
  if (ops.length) k.fuehreAus({ art: 'gruppe', ops });
}

export const radierer = registriereWerkzeug({
  id: 'radierer',
  gruppe: 'zeichnen',
  taste: 'E',
  einfach: true,
  handflaeche: true,
  zeiger: 'crosshair',
  optionen: [],

  beginn(e, k) {
    zug = { kette: neueId(), radius: radiusVon(k, e.gross), x: e.x, y: e.y, grenzen: new Map() };
    ort = [e.x, e.y];
    radiere(k, [e.x, e.y]);
    k.plane();
  },

  zug(e, k) {
    if (!zug) return;
    // nur der neue Abschnitt des Weges
    const pfad = [zug.x, zug.y];
    for (const q of e.punkte) pfad.push(q.x, q.y);
    zug.x = e.x;
    zug.y = e.y;
    ort = [e.x, e.y];
    radiere(k, pfad);
    k.plane();
  },

  ende(e, k) {
    zug = null;
    ort = (e.art === 'maus' || e.art === 'stift') ? [e.x, e.y] : null;
    k.plane();
  },

  abbruch(k) {
    zug = null;
    ort = null;
    k.plane();
  },

  schweben(e, k) {
    ort = [e.x, e.y];
    k.plane();
  },

  deaktiviert(k) {
    zug = null;
    ort = null;
    k.plane();
  },

  zeichneAktiv(ctx, u, k) {
    if (!ort) return;
    const [sx, sy] = k.kamera.zuSchirm(ort[0], ort[1]);
    const r = (zug ? zug.radius : radiusVon(k, false)) * k.kamera.massstab;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = u.dunkel ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.08)';
    ctx.fill();
    // zwei Ringe: einer hell, einer dunkel – sichtbar auf jeder Tafel
    ctx.lineWidth = 2;
    ctx.strokeStyle = u.dunkel ? 'rgba(255,255,255,0.95)' : 'rgba(20,20,20,0.85)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1, r - 2), 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = u.dunkel ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.9)';
    ctx.stroke();
  },

  eigeneOptionen(k) {
    return [
      {
        art: 'wahl', id: 'radierer', text: 'zeichnen.radierer.art',
        werte: [
          { wert: 'teil', text: 'zeichnen.radierer.teil' },
          { wert: 'objekt', text: 'zeichnen.radierer.objekt' },
        ],
        lies: (kk) => kk.einstellungen.radierer,
        setze: (kk, w) => kk.setzeEinstellung('radierer', w),
      },
      {
        art: 'regler', id: 'radierGroesse', text: 'zeichnen.radierer.groesse', min: 2, max: 40, schritt: 1,
        lies: (kk) => kk.einstellungen.radierGroesse,
        setze: (kk, w) => { kk.setzeEinstellung('radierGroesse', Number(w)); kk.plane(); },
      },
      {
        art: 'schalter', id: 'wischRadierer', text: 'zeichnen.radierer.wisch',
        lies: (kk) => !!kk.einstellungen.wischRadierer,
        setze: (kk, w) => kk.setzeEinstellung('wischRadierer', !!w),
      },
      {
        art: 'knopf', id: 'seiteLeeren', text: 'zeichnen.leeren',
        lies: () => null,
        setze: (kk) => { seiteLeeren(kk); },
      },
    ];
  },
});
