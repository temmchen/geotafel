// basis.js – gemeinsamer Rahmen der Instrumente (Geodreieck, Zirkel, Lineal, Winkelmesser).
// Ein Instrument liegt über der Tafel, gehört nicht zum Dokument und wird nicht exportiert. Sein Zustand
// { sichtbar, x, y, winkel, gesperrt, … } steht je Gerät im lokalen Speicher. (x|y) ist der Bezugspunkt in mm,
// winkel die Drehung in Grad, mathematisch positiv (am Bildschirm gegen den Uhrzeigersinn).
// Lokale Koordinaten eines Instruments: Ursprung im Bezugspunkt, x nach rechts, y nach unten (bei winkel = 0).
//
// registriereInstrument({
//   id, taste?, einfach?,
//   standard(k) → Anfangszustand (ohne x, y: der Rahmen legt das Instrument in die Bildmitte),
//   zeichne(ctx, z, u, k)        ctx steht in lokalen Koordinaten (mm); u wie beim Zeichner, dazu u.massstab
//   griff(z, e, k) → null oder { art: 'flaeche' | 'griff', zug(e), ende(e), abbruch(), geste?(g) }
//                                 e wie bei Werkzeugen (Weltkoordinaten); 'flaeche' weicht dem Kantenfang
//   kanten?(z) → [{ id, a: [lx, ly], b: [lx, ly], null?: [lx, ly] }]   Kanten zum Entlangzeichnen (lokal);
//                                 null = Nullpunkt der Skala auf dieser Kante (Standard: a)
//   fangLinien?(z) → Linien in Weltkoordinaten, an denen Werkzeuge fangen dürfen
//   tastendruck?(z, ereignis, k) → true, wenn das Instrument die Taste verarbeitet hat
//   mitte?(z) → [lx, ly] Punkt des Instruments, der beim Einblenden in die Bildmitte kommt
// })
// Werkzeuge mit `kantenfang: true` fragen k.kante(e) und zeichnen dann entlang der Kante.
import { registriereAktion, werkzeug } from '../werkzeuge/register.js';
import { istEingabefeld } from '../eingabe/zeiger-ereignisse.js';

const instrumente = new Map();
const zustaende = {};
const SCHLUESSEL = 'geotafel.instrumente';
let reihenfolge = [];        // sichtbare Instrumente, das zuletzt benutzte am Ende
let kontext = null;
let sichern = 0;

export function registriereInstrument(def) {
  instrumente.set(def.id, def);
  registriereAktion({
    id: def.id,
    gruppe: 'instrumente',
    taste: def.taste,
    einfach: def.einfach,
    ausfuehren: (k) => {
      schalte(k, def.id);
      // Instrument mit Zeichenkante eingeschaltet: gleich ein Werkzeug, das an der Kante entlang zeichnet (Strecke) –
      // mit Hand, Auswahl oder Radierer ließe sich sonst kein Strich ziehen
      const z = zustaende[def.id];
      if (z && z.sichtbar && def.kanten) {
        const w = werkzeug(k.zustand.werkzeug);
        if (!(w && w.kantenfang)) k.setzeWerkzeug('strecke');
      }
    },
    aktiv: () => !!(zustaende[def.id] && zustaende[def.id].sichtbar),
  });
  return def;
}

export function instrument(id) { return instrumente.get(id) || null; }

export function instrumentZustand(id) { return zustaende[id] || null; }

/// lokale → Weltkoordinaten
export function zuWelt(z, lx, ly) {
  const w = z.winkel * Math.PI / 180, c = Math.cos(w), s = Math.sin(w);
  return [z.x + lx * c + ly * s, z.y - lx * s + ly * c];
}

/// Welt- → lokale Koordinaten
export function zuLokal(z, x, y) {
  const w = z.winkel * Math.PI / 180, c = Math.cos(w), s = Math.sin(w);
  const dx = x - z.x, dy = y - z.y;
  return [dx * c - dy * s, dx * s + dy * c];
}

function speichere() {
  clearTimeout(sichern);
  sichern = setTimeout(() => {
    try { localStorage.setItem(SCHLUESSEL, JSON.stringify(zustaende)); } catch (e) { /* voll */ }
  }, 400);
}

/// ändert den Zustand eines Instruments und zeichnet neu
export function setzeInstrument(k, id, felder) {
  const z = zustaende[id];
  if (!z) return;
  Object.assign(z, felder);
  nachVorne(id);
  speichere();
  k.plane('aktiv');
}

function nachVorne(id) {
  reihenfolge = reihenfolge.filter((x) => x !== id);
  if (zustaende[id] && zustaende[id].sichtbar) reihenfolge.push(id);
}

/// blendet ein Instrument ein oder aus (an: true/false; ohne Angabe umschalten)
export function schalte(k, id, an) {
  const def = instrumente.get(id);
  if (!def) return;
  let z = zustaende[id];
  if (!z) z = zustaende[id] = { sichtbar: false, winkel: 0, gesperrt: false, ...def.standard(k) };
  const sichtbar = an === undefined ? !z.sichtbar : !!an;
  if (sichtbar) {
    // in die Bildmitte legen, wenn es neu ist oder außerhalb des Ausschnitts liegt
    const s = k.kamera.sicht(k.zeichner.breite, k.zeichner.hoehe);
    const drin = typeof z.x === 'number' && z.x > s[0] && z.x < s[2] && z.y > s[1] && z.y < s[3];
    if (!drin) {
      const mitte = def.mitte ? def.mitte(z) : [0, 0];
      z.x = (s[0] + s[2]) / 2 - mitte[0];
      z.y = (s[1] + s[3]) / 2 - mitte[1];
      z.winkel = 0;
    }
  }
  z.sichtbar = sichtbar;
  nachVorne(id);
  speichere();
  k.plane('aktiv');
  k.melde('leiste');
  k.melde('instrument', { id, sichtbar });
}

function sichtbare() {
  return reihenfolge.map((id) => [instrumente.get(id), zustaende[id]]).filter(([d, z]) => d && z && z.sichtbar);
}

export function einrichten(k) {
  kontext = k;
  try {
    const roh = JSON.parse(localStorage.getItem(SCHLUESSEL) || '{}');
    for (const id of Object.keys(roh)) if (instrumente.has(id)) zustaende[id] = roh[id];
  } catch (e) { /* unlesbar → leer */ }
  reihenfolge = Object.keys(zustaende).filter((id) => zustaende[id].sichtbar);
  // Größe, Rasten und Thema ändern das Aussehen der Instrumente
  k.an('einstellungen', () => k.plane('aktiv'));

  k.instrumente = {
    zustand: instrumentZustand,
    setze: (id, felder) => setzeInstrument(k, id, felder),
    schalte: (id, an) => schalte(k, id, an),
    sichtbare: () => sichtbare().map(([d]) => d.id),
    /// Linien aller sichtbaren Instrumente, an denen Werkzeuge fangen dürfen (Weltkoordinaten)
    fangLinien() {
      const l = [];
      for (const [d, z] of sichtbare()) if (d.fangLinien) l.push(...d.fangLinien(z));
      return l;
    },
  };

  /// nächste Kante eines sichtbaren Instruments zum Ereignis e; null, wenn keine nah genug liegt.
  /// Ergebnis: { instrument, id, a, b, null (Weltkoordinaten), richtung: [dx, dy] (Einheitsvektor a → b),
  ///   projiziere(x, y, mmRaster = false) → [x, y] auf der Kante (auf die Kantenlänge begrenzt; mit mmRaster
  ///   rastet der Punkt auf ganze Millimeter ab dem Nullpunkt ein) }
  k.kante = (e, toleranz) => {
    const tol = toleranz || Math.max(2.5, (e.art === 'finger' ? 26 : 16) / k.kamera.massstab);
    let beste = null;
    for (const [d, z] of sichtbare()) {
      if (!d.kanten) continue;
      for (const kante of d.kanten(z)) {
        const a = zuWelt(z, kante.a[0], kante.a[1]), b = zuWelt(z, kante.b[0], kante.b[1]);
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l === 0) continue;
        const r = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
        const t = (e.x - a[0]) * r[0] + (e.y - a[1]) * r[1];
        if (t < -tol || t > l + tol) continue;
        const abst = Math.abs((e.x - a[0]) * r[1] - (e.y - a[1]) * r[0]);
        if (abst > tol || (beste && abst >= beste.abst)) continue;
        const n = kante.null ? zuWelt(z, kante.null[0], kante.null[1]) : a;
        const tn = (n[0] - a[0]) * r[0] + (n[1] - a[1]) * r[1];
        beste = {
          abst, instrument: d.id, id: kante.id, a, b, null: n, richtung: r, laenge: l,
          projiziere(x, y, mmRaster = false) {
            let s = (x - a[0]) * r[0] + (y - a[1]) * r[1];
            if (mmRaster) s = tn + Math.round(s - tn);
            s = Math.max(0, Math.min(l, s));
            return [a[0] + s * r[0], a[1] + s * r[1]];
          },
        };
      }
    }
    return beste;
  };

  // Darstellung: unter dem entstehenden Strich des Werkzeugs
  k.zeichner.aktiv.unshift((ctx, u) => {
    for (const [d, z] of sichtbare()) {
      ctx.save();
      u.inWelt(ctx);
      ctx.translate(z.x, z.y);
      ctx.rotate(-z.winkel * Math.PI / 180);
      try { d.zeichne(ctx, z, u, k); } catch (err) { console.error(err); }
      ctx.restore();
    }
  });

  // Eingabe: Instrumente haben Vorrang, wenn der Druck auf ihnen beginnt – außer das Werkzeug zeichnet an einer Kante
  k.eingabe.vorrang.push((e) => {
    const liste = sichtbare();
    for (let i = liste.length - 1; i >= 0; i--) {
      const [d, z] = liste[i];
      const g = d.griff(z, e, k);
      if (!g) continue;
      if (g.art !== 'griff') {
        const w = k.eingabe.k.werkzeug();
        if (w && w.kantenfang && k.kante(e)) return null;
      }
      nachVorne(d.id);
      return g;
    }
    return null;
  });

  // Tastatur: Pfeile verschieben das zuletzt benutzte Instrument um 1 mm, Umschalt + Pfeil dreht um 1°
  window.addEventListener('keydown', (ev) => {
    if (ev.defaultPrevented || istEingabefeld(ev.target) || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (k.zustand.auswahl.size) return;
    const liste = sichtbare();
    if (!liste.length) return;
    const [d, z] = liste[liste.length - 1];
    if (d.tastendruck && d.tastendruck(z, ev, k)) { ev.preventDefault(); return; }
    if (z.gesperrt) return;
    const pfeil = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (!pfeil) return;
    ev.preventDefault();
    if (ev.shiftKey) setzeInstrument(k, d.id, { winkel: normiere(z.winkel + (pfeil[0] - pfeil[1])) });
    else setzeInstrument(k, d.id, { x: z.x + pfeil[0], y: z.y + pfeil[1] });
  });
}

/// Winkel in den Bereich 0 … 360 (auf Hundertstel gerundet)
export function normiere(w) {
  const r = ((w % 360) + 360) % 360;
  return Math.round(r * 100) / 100;
}

export function instrumentKontext() { return kontext; }
