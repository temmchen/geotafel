// stift.js – Freihand: Stift (mit Glättung und Druckstärke) und Textmarker (halbtransparent, unter der Schrift).
import { registriereWerkzeug } from './register.js';
import { neueId } from '../modell/objekte.js';
import { Glaetter, vereinfache, runde } from '../kern/glaetten.js';
import { zeichneStrich } from '../ansicht/zeichner-basis.js';
import { MARKER_FARBEN, STIFT_FARBEN } from '../ansicht/stile.js';

function freihand(id, def) {
  let strich = null;      // entstehender Strich { punkte, druck, stil, marker }
  let glaetter = null;
  let mitDruck = false;

  function nimm(e, k) {
    for (const q of e.punkte) {
      const [x, y] = glaetter.punkt(q.x, q.y);
      const n = strich.punkte.length;
      // sehr dicht liegende Punkte überspringen (weniger als ein Viertel Bildschirmpixel)
      if (n >= 2 && Math.hypot(x - strich.punkte[n - 2], y - strich.punkte[n - 1]) * k.kamera.massstab < 0.25) continue;
      strich.punkte.push(x, y);
      strich.druck.push(q.druck);
    }
  }

  return registriereWerkzeug({
    id,
    gruppe: 'zeichnen',
    einfach: true,
    zeiger: 'crosshair',
    ...def,

    beginn(e, k) {
      const st = k.stil(id, def.stil);
      mitDruck = e.art === 'stift' && e.druck > 0 && e.druck !== 0.5 && !def.marker;
      glaetter = new Glaetter(def.marker ? 0.3 : k.einstellungen.glaettung);
      strich = { typ: 'strich', punkte: [], druck: [], stil: { farbe: st.farbe, staerke: st.staerke, art: st.art || 'voll' } };
      if (def.marker) strich.marker = true;
      nimm(e, k);
      k.plane();
    },

    zug(e, k) {
      if (!strich) return;
      if (e.art === 'stift' && e.druck > 0 && e.druck !== 0.5 && !def.marker) mitDruck = true;
      nimm(e, k);
      k.plane();
    },

    ende(e, k) {
      if (!strich) return;
      // letzter Punkt ohne Glättungsabstand: der Strich endet dort, wo der Stift abhebt
      strich.punkte.push(e.x, e.y);
      strich.druck.push(e.druck);
      let p = strich.punkte, d = mitDruck ? strich.druck : null;
      if (def.marker && e.umschalt && p.length >= 4) { p = [p[0], p[1], p[p.length - 2], p[p.length - 1]]; d = null; }
      const v = vereinfache(p, d, 0.35 / k.kamera.massstab);
      const o = { id: neueId(), typ: 'strich', punkte: runde(v.punkte), stil: strich.stil };
      if (v.druck) o.druck = v.druck.map((x) => Math.round(x * 100) / 100);
      if (def.marker) o.marker = true;
      strich = null;
      k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: o });
      k.plane();
    },

    abbruch(k) {
      strich = null;
      k.plane();
    },

    zeichneAktiv(ctx, u) {
      if (!strich || strich.punkte.length < 2) return;
      u.inWelt(ctx);
      zeichneStrich(ctx, mitDruck ? strich : { ...strich, druck: null }, u);
    },
  });
}

export const stift = freihand('stift', {
  taste: 'P',
  optionen: ['farbe', 'staerke', 'art'],
  farben: STIFT_FARBEN,
  stil: { farbe: 'tinte', staerke: 0.7, art: 'voll' },
});

export const marker = freihand('marker', {
  taste: 'M',
  marker: true,
  optionen: ['farbe', 'staerke'],
  farben: MARKER_FARBEN,
  stil: { farbe: 'gelb', staerke: 5 },
});
