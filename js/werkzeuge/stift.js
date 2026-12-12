// stift.js – Freihand: Stift (mit Glättung und Druckstärke) und Textmarker (halbtransparent, unter der Schrift).
import { registriereWerkzeug } from './register.js';
import { neueId } from '../modell/objekte.js';
import { Glaetter, vereinfache, runde } from '../kern/glaetten.js';
import { zeichneStrich } from '../ansicht/zeichner-basis.js';
import { MARKER_FARBEN, STIFT_FARBEN } from '../ansicht/stile.js';
import { laengeCm } from '../kern/zahlformat.js';
import { erkenneForm } from '../kern/formerkennung.js';
import { standardSpitzen } from '../modell/typen-pfeil.js';

export const HALTE_MS = 450;      // so lange am Ende ruhig halten → Formerkennung
const RUHE_PX = 4;                // Bewegung unterhalb dieser Strecke gilt als Halten

function freihand(id, def) {
  let strich = null;      // entstehender Strich { punkte, druck, stil, marker }
  let glaetter = null;
  let mitDruck = false;
  let kante = null;       // Kante eines Instruments, an der entlang gezeichnet wird
  let linie = null;       // { von, bis } der Linie an der Kante
  let ruhe = null;        // { sx, sy, t } letzter Ort mit echter Bewegung (für „kurz halten“)

  function merkeBewegung(e) {
    if (!ruhe || Math.hypot(e.sx - ruhe.sx, e.sy - ruhe.sy) > RUHE_PX) ruhe = { sx: e.sx, sy: e.sy, t: performance.now() };
  }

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
    kantenfang: true,
    ...def,

    beginn(e, k) {
      const st = k.stil(id, def.stil);
      kante = k.kante ? k.kante(e) : null;
      if (kante) {
        const p = kante.projiziere(e.x, e.y, k.einstellungen.mmFang);
        linie = { von: p, bis: p, stil: { farbe: st.farbe, staerke: st.staerke, art: st.art || 'voll' } };
        strich = null;
        k.plane();
        return;
      }
      mitDruck = e.art === 'stift' && e.druck > 0 && e.druck !== 0.5 && !def.marker;
      glaetter = new Glaetter(def.marker ? 0.3 : k.einstellungen.glaettung);
      strich = { typ: 'strich', punkte: [], druck: [], stil: { farbe: st.farbe, staerke: st.staerke, art: st.art || 'voll' } };
      if (def.marker) strich.marker = true;
      ruhe = null;
      merkeBewegung(e);
      nimm(e, k);
      k.plane();
    },

    zug(e, k) {
      if (kante) {
        linie.bis = kante.projiziere(e.x, e.y, k.einstellungen.mmFang);
        const l = Math.hypot(linie.bis[0] - linie.von[0], linie.bis[1] - linie.von[1]);
        k.zeigeMass(laengeCm(l), linie.bis[0], linie.bis[1]);
        k.plane();
        return;
      }
      if (!strich) return;
      if (e.art === 'stift' && e.druck > 0 && e.druck !== 0.5 && !def.marker) mitDruck = true;
      merkeBewegung(e);
      nimm(e, k);
      k.plane();
    },

    ende(e, k) {
      if (kante) {
        // an der Kante entsteht eine exakte Strecke (beim Textmarker ein gerader Markerstrich)
        const l = Math.hypot(linie.bis[0] - linie.von[0], linie.bis[1] - linie.von[1]);
        const o = def.marker
          ? { id: neueId(), typ: 'strich', punkte: runde([...linie.von, ...linie.bis]), stil: linie.stil, marker: true }
          : { id: neueId(), typ: 'strecke', von: runde(linie.von), bis: runde(linie.bis), stil: linie.stil };
        kante = null;
        linie = null;
        k.massAus();
        if (l >= 0.3) k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: o });
        k.plane();
        return;
      }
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
      // Formerkennung (zuschaltbar): am Ende kurz ruhig gehalten → saubere Form statt Freihand
      const gehalten = !!ruhe && performance.now() - ruhe.t >= HALTE_MS;
      let neu = o;
      if (!def.marker && k.einstellungen.formerkennung && gehalten) {
        const form = erkenneForm(strich.punkte);
        if (form) {
          neu = { id: o.id, ...form, stil: strich.stil };
          if (form.typ === 'pfeil') { neu.art = 'einfach'; neu.spitzen = standardSpitzen('einfach'); }
        }
      }
      strich = null;
      ruhe = null;
      k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: neu });
      k.plane();
    },

    abbruch(k) {
      strich = null;
      kante = null;
      linie = null;
      if (k.massAus) k.massAus();
      k.plane();
    },

    zeichneAktiv(ctx, u) {
      if (linie) {
        u.inWelt(ctx);
        zeichneStrich(ctx, { punkte: [...linie.von, ...linie.bis], stil: linie.stil, marker: !!def.marker }, u);
        return;
      }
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
  eigeneOptionen() {
    return [{
      art: 'schalter', id: 'formerkennung', text: 'zeichnen.formerkennung',
      lies: (kk) => !!kk.einstellungen.formerkennung,
      setze: (kk, w) => kk.setzeEinstellung('formerkennung', !!w),
    }];
  },
});

export const marker = freihand('marker', {
  taste: 'M',
  marker: true,
  optionen: ['farbe', 'staerke'],
  farben: MARKER_FARBEN,
  stil: { farbe: 'gelb', staerke: 5 },
});
