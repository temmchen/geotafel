// abdecken.js – Abdecken (Taste U): Rollo oder Vorhang über Teile der Seite ziehen und Schritt für Schritt aufdecken.
//   Leere Stelle: Rechteck aufziehen = neue Abdeckung (ganz zu).
//   Auf eine Abdeckung tippen: der nächste Schritt wird aufgedeckt (Streifen laut Einstellung „Schritte“).
//   Auf einer Abdeckung ziehen: die Kante folgt dem Zeiger; ein ganz geöffnetes Rollo lässt sich an seiner Kante
//   wieder zuziehen (Tipp = ganz zu).
// Die Abdeckung ist ein Objekt des Dokuments (bleibt nach dem Neuladen); jede Handlung ist EIN Rückgängig-Schritt.
// Im PNG/PDF-Export ist sie nicht enthalten (der Zeichner prüft u.export).
//   neueAbdeckung(k, a, b, opt) → Objekt oder null;  alleAufdecken(k, offen)  setzt alle Abdeckungen der Seite
import { registriereWerkzeug } from './register.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { neueId } from '../modell/objekte.js';
import '../modell/typen-abdeckung.js';
import { zeichneAbdeckung, vorschau } from '../ansicht/zeichner-abdeckung.js';
import {
  ausEcken, normiere, laenge, naechsterOffen, offenAusZug, begrenzeOffen, trifft as trifftAbdeckung, SEITEN,
} from '../kern/abdeckung.js';

export const ABDECKEN_STIL = { farbe: 'grau', staerke: 0.5, art: 'voll', form: 'rollo', ab: 'oben', schritte: 3 };
export const ABDECKEN_FARBEN = ['grau', 'tinte', 'blau', 'rot', 'gruen', 'orange', 'violett', 'tuerkis'];
const TIPP_PX = 8;

const P = (d) => `<path d="${d}"/>`;
const SYM = {
  'abdecken-rollo': '<rect x="3.5" y="3.5" width="17" height="5" rx="1"/>' + P('M12 8.5v10M9.5 18.5h5') + P('M6 12h12M6 15h12'),
  'abdecken-vorhang': P('M3.5 4h17') + P('M5 4v16M9 4c1.2 5 1.2 11 0 16M19 4v16M15 4c-1.2 5-1.2 11 0 16'),
  'alles-auf': '<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="2.4 2.6"/>' + P('M8 12h8'),
  'alles-zu': '<rect x="4" y="4" width="16" height="16" rx="2"/>' + P('M4 9h16M4 14h16'),
};
for (const [n, f] of Object.entries(SYM)) if (!hatSymbol(n)) registriereSymbol(n, f);

const stilVon = (k) => k.stil('abdecken', ABDECKEN_STIL);

/// neue Abdeckung zwischen zwei Eckpunkten laut Einstellungen; null, wenn zu klein
export function neueAbdeckung(k, a, b, opt = {}) {
  const st = { ...stilVon(k), ...opt };
  const o = ausEcken(a, b, {
    id: neueId(), typ: 'abdeckung', art: st.form, ab: st.ab, offen: 0, schritte: st.schritte,
    stil: { farbe: st.farbe || 'grau', staerke: 0.5, art: 'voll' },
  });
  return o ? normiere(o) : null;
}

/// setzt offen aller Abdeckungen der Seite: 'auf' = ganz offen, 'zu' = ganz zu; EIN Rückgängig-Schritt; liefert die Zahl
export function alleAufdecken(k, wie) {
  const seite = k.seite();
  const ops = [];
  for (const o of seite.objekte) {
    if (o.typ !== 'abdeckung') continue;
    const ziel = wie === 'auf' ? laenge(o) : 0;
    if (Math.abs((o.offen || 0) - ziel) > 1e-9) ops.push({ art: 'aendern', seite: seite.id, id: o.id, felder: { offen: ziel } });
  }
  if (ops.length) k.fuehreAus(ops.length === 1 ? ops[0] : { art: 'gruppe', ops });
  return ops.length;
}

/// oberste Abdeckung unter dem Zeiger
function abdeckungBei(k, e) {
  const tol = (e.art === 'finger' ? 18 : 10) / k.kamera.massstab;
  const liste = k.seite().objekte;
  for (let i = liste.length - 1; i >= 0; i--) {
    const o = liste[i];
    if (o.typ !== 'abdeckung' || o.versteckt || o.gesperrt) continue;
    if (trifftAbdeckung(o, e.x, e.y, tol)) return o;
  }
  return null;
}

let zug = null;     // { art: 'neu', a, b } | { art: 'kante', o, offen0, x0, y0, sx, sy, bewegt }

function setzeOffen(k, o, offen) {
  const v = begrenzeOffen(o, offen);
  if (Math.abs(v - (o.offen || 0)) < 1e-9) return;
  k.fuehreAus({ art: 'aendern', seite: k.seite().id, id: o.id, felder: { offen: v } });
}

function raeumeAuf() {
  vorschau.id = null;
  zug = null;
}

registriereWerkzeug({
  id: 'abdecken',
  gruppe: 'praesentieren',
  taste: 'U',
  symbol: 'abdecken',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
  zeiger: 'crosshair',
  optionen: ['farbe'],
  farben: ABDECKEN_FARBEN,
  stil: ABDECKEN_STIL,

  beginn(e, k) {
    const o = abdeckungBei(k, e);
    if (o) zug = { art: 'kante', o, offen0: o.offen || 0, x0: e.x, y0: e.y, sx: e.sx, sy: e.sy, bewegt: false };
    else zug = { art: 'neu', a: [e.x, e.y], b: [e.x, e.y] };
    k.plane('aktiv');
  },
  zug(e, k) {
    if (!zug) return;
    if (zug.art === 'neu') { zug.b = [e.x, e.y]; k.plane('aktiv'); return; }
    if (!zug.bewegt && Math.hypot(e.sx - zug.sx, e.sy - zug.sy) <= TIPP_PX) return;
    zug.bewegt = true;
    vorschau.id = zug.o.id;
    vorschau.offen = offenAusZug(zug.o, zug.offen0, zug.x0, zug.y0, e.x, e.y, 2 / k.kamera.massstab);
    k.plane('aktiv');
  },
  ende(e, k) {
    if (!zug) return;
    const z = zug;
    raeumeAuf();
    if (z.art === 'neu') {
      const o = neueAbdeckung(k, z.a, z.b);
      if (o) k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: o });
      k.plane('aktiv');
      return;
    }
    const o = k.seite().objekte.find((x) => x.id === z.o.id);
    if (!o) { k.plane('aktiv'); return; }
    if (z.bewegt) {
      setzeOffen(k, o, offenAusZug(o, z.offen0, z.x0, z.y0, e.x, e.y, 2 / k.kamera.massstab));
    } else {
      const l = laenge(o);
      setzeOffen(k, o, (o.offen || 0) >= l - 1e-9 ? 0 : naechsterOffen(o));
    }
    k.plane('aktiv');
  },
  abbruch(k) { raeumeAuf(); k.plane('aktiv'); },
  deaktiviert(k) { raeumeAuf(); k.plane('aktiv'); },

  zeichneAktiv(ctx, u, k) {
    if (!zug || zug.art !== 'neu') return;
    const o = neueAbdeckung(k, zug.a, zug.b);
    if (!o) return;
    ctx.save();
    u.inWelt(ctx);
    ctx.globalAlpha = 0.7;
    zeichneAbdeckung(ctx, o, u, { griff: false });
    ctx.restore();
  },

  eigeneOptionen: () => [
    {
      art: 'wahl', id: 'form', text: 'abdecken.art',
      werte: [
        { wert: 'rollo', text: 'abdecken.rollo', symbol: 'abdecken-rollo' },
        { wert: 'vorhang', text: 'abdecken.vorhang', symbol: 'abdecken-vorhang' },
      ],
      lies: (k) => stilVon(k).form,
      setze: (k, w) => {
        const st = stilVon(k);
        const felder = { form: w };
        if (w === 'rollo' && st.ab === 'mitte') felder.ab = 'links';
        k.setzeStil('abdecken', felder);
      },
    },
    {
      art: 'wahl', id: 'ab', text: 'abdecken.ab',
      werte: SEITEN.map((s) => ({ wert: s, text: 'abdecken.ab.' + s })),
      lies: (k) => stilVon(k).ab,
      setze: (k, w) => {
        const felder = { ab: w };
        if (w === 'mitte') felder.form = 'vorhang';
        k.setzeStil('abdecken', felder);
      },
    },
    {
      art: 'regler', id: 'schritte', text: 'abdecken.schritte', min: 1, max: 12, schritt: 1,
      lies: (k) => stilVon(k).schritte,
      setze: (k, v) => k.setzeStil('abdecken', { schritte: Math.round(v) }),
    },
    {
      art: 'knopf', id: 'aufdecken', text: 'abdecken.alleAuf', symbol: 'alles-auf',
      aus: (k) => !k.seite().objekte.some((o) => o.typ === 'abdeckung' && (o.offen || 0) < laenge(o) - 1e-9),
      setze: (k) => alleAufdecken(k, 'auf'),
    },
    {
      art: 'knopf', id: 'zudecken', text: 'abdecken.alleZu', symbol: 'alles-zu',
      aus: (k) => !k.seite().objekte.some((o) => o.typ === 'abdeckung' && (o.offen || 0) > 1e-9),
      setze: (k) => alleAufdecken(k, 'zu'),
    },
  ],
});
