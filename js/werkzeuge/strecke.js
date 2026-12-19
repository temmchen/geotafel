// strecke.js – Konstruktionswerkzeuge Strecke (Taste L), Gerade, Halbgerade und Vieleck (Polygon).
// Strecke, Gerade, Halbgerade: ziehen oder zwei Tipps; beginnt der Zug an einer Instrumentkante, liegt das Ergebnis
// exakt auf der Kante. Vieleck: Ecke für Ecke antippen, schließen durch Tipp auf die erste Ecke, Doppeltipp oder
// den Knopf „Fertig“.
import { zeichneObjekt } from '../ansicht/zeichner.js';
import { zeichneGerade, zeichneHalbgerade, zeichnePolygon } from '../ansicht/zeichner-geo.js';
import { laengeCm, winkelGrad } from '../kern/zahlformat.js';
import { streckenWinkel, fehlendePunkte, gleicherPunkt } from '../kern/konstruktion.js';
import {
  konstruktionsWerkzeug, punktAblauf, objektStil, benanntePunkte, punktForm, gummi, KONSTRUKTION_STIL,
} from './punkt.js';
import { neueId } from '../modell/objekte.js';

const MIN_LAENGE = 0.3;    // mm; kürzere Züge ergeben nichts

const laenge = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/// Richtung (Bogenmaß) einer Strecke, Halbgeraden oder Vieleckseite, die im Punkt p endet oder beginnt – vom Punkt
/// weg; null, wenn dort nichts anliegt. Für „Winkel ab der letzten Strecke“ und das Winkelmaß an einem Scheitel.
export function anliegendeRichtung(objekte, p, tol = 0.05) {
  const nah = (q) => Math.hypot(q[0] - p[0], q[1] - p[1]) <= tol;
  const weg = (q) => Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
  for (let i = objekte.length - 1; i >= 0; i--) {
    const o = objekte[i];
    if (o.versteckt) continue;
    if ((o.typ === 'strecke' || o.typ === 'halbgerade' || o.typ === 'vektor' || o.typ === 'mechanik') && o.von && o.bis) {
      if (nah(o.von) && !nah(o.bis)) return weg(o.bis);
      if (nah(o.bis) && !nah(o.von) && o.typ !== 'halbgerade') return weg(o.von);
    } else if (o.typ === 'polygon' && Array.isArray(o.punkte)) {
      const n = o.punkte.length / 2;
      for (let j = 0; j < n; j++) {
        if (!nah([o.punkte[2 * j], o.punkte[2 * j + 1]])) continue;
        const v = j > 0 ? j - 1 : (o.geschlossen ? n - 1 : (n > 1 ? 1 : -1));
        if (v >= 0) return weg([o.punkte[2 * v], o.punkte[2 * v + 1]]);
      }
    }
  }
  return null;
}

/// eingeschlossener Winkel (Grad, 0 … 180) zwischen der anliegenden Strecke in a und der neuen Strecke a → b; oder null
export function scheitelWinkel(objekte, a, b) {
  const r = anliegendeRichtung(objekte, a);
  if (r === null || (a[0] === b[0] && a[1] === b[1])) return null;
  let d = Math.abs(Math.atan2(-(b[1] - a[1]), b[0] - a[0]) - r) * 180 / Math.PI;
  d %= 360;
  return d > 180 ? 360 - d : d;
}

/// Live-Maß einer Strecke: „7,3 cm · 30°“
export function streckenMass(a, b) {
  return `${laengeCm(laenge(a, b))} · ${winkelGrad(streckenWinkel(a, b), 0)}`;
}

// ---------- Strecke, Gerade, Halbgerade ----------

function linienWerkzeug(id, typ, def) {
  const standard = { ...KONSTRUKTION_STIL, ...(def.stil || {}) };
  const stilVon = (k) => k.stil(id, standard);
  const zeichne = typ === 'gerade' ? zeichneGerade : typ === 'halbgerade' ? zeichneHalbgerade : zeichneObjekt;

  const ablauf = punktAblauf({
    anzahl: 2,
    ziehenBei: (i) => i === 0,
    kante: true,
    polar: true,
    polarBezug: (vor, k) => anliegendeRichtung(k.seite().objekte, vor[0]),
    mass(vor, z, e, k) {
      if (typ !== 'strecke') return winkelGrad(streckenWinkel(vor[0], z), 0);
      // beginnt die Strecke am Ende einer anderen, steht der eingeschlossene Winkel dabei (Winkel zeichnen)
      const w = k ? scheitelWinkel(k.seite().objekte, vor[0], z) : null;
      return streckenMass(vor[0], z) + (w === null ? '' : ` · ∠ ${winkelGrad(w, 1, { kuerzen: true })}`);
    },
    vorschau(ctx, u, vor, z, e, k) {
      if (!z) return;
      const o = { typ, von: vor[0], bis: z, stil: objektStil(stilVon(k)) };
      if (laenge(vor[0], z) > 0) zeichne(ctx, o, u);
      gummi(ctx, u, vor[0], z);
    },
    fertig(punkte, infos, e, k) {
      const [a, b] = punkte;
      if (laenge(a, b) < MIN_LAENGE) return [];
      const st = stilVon(k);
      const o = { id: neueId(), typ, von: a, bis: b, stil: objektStil(st) };
      if (typ !== 'strecke' || !st.endpunkte) return [o];
      const neu = fehlendePunkte(k.seite().objekte, [o.von, o.bis]);
      return [o, ...benanntePunkte(k, neu, o.stil, punktForm(k))];
    },
  });

  return konstruktionsWerkzeug({
    id,
    kantenfang: true,
    polar: true,
    ...def,
    stil: standard,
    ...ablauf,
  });
}

linienWerkzeug('strecke', 'strecke', {
  taste: 'L',
  stil: { endpunkte: false },
  eigeneOptionen: () => [{
    art: 'schalter', id: 'endpunkte', text: 'konstruieren.endpunkte',
    lies: (k) => !!k.stil('strecke', KONSTRUKTION_STIL).endpunkte,
    setze: (k, w) => k.setzeStil('strecke', { endpunkte: !!w }),
  }],
});

linienWerkzeug('gerade', 'gerade', {});
linienWerkzeug('halbgerade', 'halbgerade', {});

// ---------- Vieleck ----------

const POLYGON_STIL = { ...KONSTRUKTION_STIL, gefuellt: false };
const flach = (liste) => liste.reduce((a, p) => { a.push(p[0], p[1]); return a; }, []);

function vieleck() {
  const stilVon = (k) => k.stil('polygon', POLYGON_STIL);

  function objekt(punkte, geschlossen, k) {
    const st = stilVon(k);
    const stil = objektStil(st);
    if (st.gefuellt && geschlossen) stil.fuellung = stil.farbe;
    return { id: neueId(), typ: 'polygon', punkte: flach(punkte), geschlossen, stil };
  }

  const ablauf = punktAblauf({
    anzahl: Infinity,
    polar: true,
    // die schon gesetzten Ecken fangen (vor allem die erste, um zu schließen)
    fangOpt: (vor) => ({ punkte: vor.map((p) => [p[0], p[1], 'ende']) }),
    mass: (vor, z) => streckenMass(vor[vor.length - 1], z),
    nachPunkt(punkte, infos, e, k) {
      const n = punkte.length;
      if (n >= 4 && gleicherPunkt(punkte[0], punkte[n - 1], 2 / k.kamera.massstab)) {
        punkte.pop();
        infos.pop();
        return [objekt(punkte, true, k)];
      }
      return undefined;
    },
    geaendert: (k) => k.melde('stil', { werkzeug: 'polygon' }),   // Knopf „Fertig“ nachführen
    zurueck: (k) => { if (k) k.melde('stil', { werkzeug: 'polygon' }); },
    fertig(punkte, infos, e, k) {
      if (punkte.length < 2) return [];
      return [objekt(punkte, punkte.length >= 3, k)];
    },
    vorschau(ctx, u, vor, z, e, k) {
      const st = stilVon(k);
      const liste = z ? vor.concat([z]) : vor;
      const stil = objektStil(st);
      if (st.gefuellt && liste.length >= 3) stil.fuellung = stil.farbe;
      zeichnePolygon(ctx, { punkte: flach(liste), geschlossen: liste.length >= 3 && !!stil.fuellung, stil }, u);
      if (z) gummi(ctx, u, vor[vor.length - 1], z);
      if (z && vor.length >= 2) gummi(ctx, u, z, vor[0]);
    },
  });

  return konstruktionsWerkzeug({
    id: 'polygon',
    polar: true,
    stil: POLYGON_STIL,
    ...ablauf,
    // Doppeltipp schließt erst ab drei Ecken (sonst wäre der erste Tipp eines neuen Vielecks, der kurz nach dem
    // Schließen des vorigen an derselben Stelle liegt, verloren)
    doppeltipp(e, k) { if (ablauf.gesetzt().length >= 3) ablauf.beende(k); },
    eigeneOptionen: () => [
      {
        art: 'schalter', id: 'gefuellt', text: 'konstruieren.gefuellt',
        lies: (k) => !!stilVon(k).gefuellt,
        setze: (k, w) => k.setzeStil('polygon', { gefuellt: !!w }),
      },
      {
        art: 'knopf', id: 'fertig', text: 'konstruieren.fertig', symbol: 'haken',
        aus: () => ablauf.gesetzt().length < 2,
        setze: (k) => ablauf.beende(k),
      },
    ],
  });
}

vieleck();
