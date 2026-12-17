// koerper.js (Werkzeug) – Werkzeug Körper (Taste B, Gruppe Darstellen).
//   Antippen einer leeren Stelle setzt den gewählten Körper (Würfel, Quader, Prismen, Pyramide, Tetraeder, Zylinder,
//   Kegel, Kugel, Kegelstumpf) dorthin und öffnet das Fenster „Körper“ (Maße in cm, Drehung, Beschriftung, Netz).
//   Antippen eines Körpers wählt ihn und öffnet das Fenster; ein Körper in freier Ansicht lässt sich durch Ziehen
//   drehen (Schrägbild: Ziehen verschiebt). Doppeltipp auf einen Körper öffnet das Fenster auch mit dem
//   Auswahlwerkzeug. Jede Handlung ist ein Rückgängig-Schritt.
import { registriereWerkzeug } from './register.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { verschoben } from '../modell/objekte.js';
import '../modell/typen-koerper.js';
import { zeichneKoerper } from '../ansicht/zeichner-koerper.js';
import { verberge, zeige } from '../ansicht/zeichner-text.js';
import { STIFT_FARBEN } from '../ansicht/stile.js';
import { ergaenze } from '../i18n.js';
import texte from '../sprachen/koerper.js';
import { ARTEN, normalisiere } from '../kern/koerper.js';
import { einrichten as fensterEinrichten } from '../panels/koerper.js';
import { KOERPER_STIL, stilVon, koerperBei, neuerKoerper, gedreht } from './koerper-hilfe.js';

ergaenze(texte);

const TIPP_PX = 8;

const P = (d) => `<path d="${d}"/>`;
const SYMBOLE = {
  'koerper-wuerfel': P('M4 9l8-4 8 4v9l-8 4-8-4z') + P('M4 9l8 4 8-4M12 13v9'),
  'koerper-quader': P('M3 10l6-3.5h12l-6 3.5z') + P('M3 10v8h12v-8M15 18l6-3.5v-8'),
  'koerper-prisma3': P('M3 18l6-9 6 9z') + P('M9 9l9-1.5 3 10.5-6 0') + P('M18 7.5l-3 10.5'),
  'koerper-prisma6': P('M7 8l3-2.5h4L17 8v8l-3 2.5h-4L7 16z') + P('M7 8l3 2.5h4L17 8M10 10.5v8M14 10.5v8'),
  'koerper-pyramide': P('M3 17l9-12 9 12-9 3.5z') + P('M3 17l18 0M12 5v15.5'),
  'koerper-tetraeder': P('M12 3.5l9 15.5H3z') + P('M12 3.5l1 9.5M3 19l10-6 8 6'),
  'koerper-zylinder': '<ellipse cx="12" cy="6.5" rx="7" ry="2.8"/>' + P('M5 6.5v11c0 1.6 3.1 2.8 7 2.8s7-1.2 7-2.8v-11'),
  'koerper-kegel': P('M12 3.5L4.5 17.5c0 1.6 3.4 2.8 7.5 2.8s7.5-1.2 7.5-2.8z') + P('M4.5 17.5c0 1.6 3.4 2.8 7.5 2.8'),
  'koerper-kugel': '<circle cx="12" cy="12" r="8.5"/>' + P('M3.5 12c0 1.9 3.8 3.4 8.5 3.4s8.5-1.5 8.5-3.4'),
  'koerper-stumpf': '<ellipse cx="12" cy="7" rx="4.6" ry="1.8"/>' + P('M7.4 7L4 17.5c0 1.6 3.6 2.8 8 2.8s8-1.2 8-2.8L16.6 7'),
  'koerper-netz': P('M9 3h6v6h-6zM9 9H3v6h6M15 9h6v6h-6M9 15h6v6H9zM9 9v6M15 9v6'),
  'koerper-frei': P('M12 4a8 8 0 1 0 8 8') + P('M16 2.5l-1.5 4 4 1.5'),
  'koerper-schraeg': P('M4 20V9h11v11z') + P('M4 9l5-4h11l-5 4M20 5v11l-5 4'),
};
for (const [n, f] of Object.entries(SYMBOLE)) if (!hatSymbol(n)) registriereSymbol(n, f);

let druck = null;     // { art: 'neu' | 'drehen' | 'schieben', … }

function oeffneFenster(k, tipp = true) {
  fensterEinrichten(k);
  k.melde('koerper-fenster', { offen: true, tipp });
}

function aufraeumen(k) {
  if (druck && druck.versteckt) zeige(druck.o.id);
  druck = null;
  if (k) { k.fangAus(); k.massAus(); k.plane('inhalt'); k.plane('aktiv'); }
}

registriereWerkzeug({
  id: 'koerper',
  gruppe: 'darstellen',
  taste: 'B',
  zeiger: 'crosshair',
  optionen: ['farbe', 'staerke', 'art'],
  farben: STIFT_FARBEN,
  stil: KOERPER_STIL,
  eigeneOptionen: () => [
    {
      art: 'wahl', id: 'koerper-art', text: 'koerper.art',
      werte: ARTEN.map((a) => ({ wert: a, text: 'koerper.art.' + a, symbol: 'koerper-' + a })),
      lies: (k) => stilVon(k).koerper || 'wuerfel',
      setze: (k, w) => k.setzeStil('koerper', { koerper: w }),
    },
    {
      art: 'wahl', id: 'koerper-ansicht', text: 'koerper.ansicht',
      werte: [
        { wert: 'frei', text: 'koerper.ansicht.frei', symbol: 'koerper-frei' },
        { wert: 'schraeg', text: 'koerper.ansicht.schraeg', symbol: 'koerper-schraeg' },
      ],
      lies: (k) => stilVon(k).ansicht || 'frei',
      setze: (k, w) => k.setzeStil('koerper', { ansicht: w }),
    },
    {
      art: 'knopf', id: 'koerper-fenster', text: 'koerper.fenster', symbol: 'koerper',
      setze: (k) => { fensterEinrichten(k); k.melde('koerper-fenster'); },
    },
  ],
  aktiviert(k) { fensterEinrichten(k); k.plane('aktiv'); },
  deaktiviert(k) { aufraeumen(k); },
  beginn(e, k) {
    const o = koerperBei(k, e);
    if (o && !o.gesperrt) {
      const frei = (o.ansicht || 'frei') === 'frei' && !o.netz;
      druck = { art: frei ? 'drehen' : 'schieben', o, start: [e.x, e.y], sx: e.sx, sy: e.sy, weit: false, dreh: normalisiere(o).dreh, dx: 0, dy: 0, tippZiel: o };
      return;
    }
    druck = { art: 'neu', o: null, sx: e.sx, sy: e.sy, weit: false, x: e.x, y: e.y, tippZiel: o };
  },
  zug(e, k) {
    if (!druck) return;
    if (!druck.weit && Math.hypot(e.sx - druck.sx, e.sy - druck.sy) > TIPP_PX) {
      druck.weit = true;
      if (druck.o) { druck.versteckt = true; verberge(druck.o.id); k.plane('inhalt'); }
    }
    if (!druck.weit) return;
    if (druck.art === 'drehen') druck.neu = gedreht(druck.dreh, e.sx - druck.sx, e.sy - druck.sy);
    else if (druck.art === 'schieben') {
      // Einrasten wie im Auswahl-Werkzeug (Ecken an Punkten, Linien und am Raster; Alt = frei)
      const f = k.fangVersatz([druck.o], e.x - druck.start[0], e.y - druck.start[1], {
        finger: e.art === 'finger', aus: !!e.alt, ausser: [druck.o.id],
      });
      druck.dx = f.dx;
      druck.dy = f.dy;
    }
    k.plane('aktiv');
  },
  ende(e, k) {
    if (!druck) return;
    const d = druck;
    const seite = k.seite();
    aufraeumen(k);
    if (!d.weit) {
      // Antippen: Körper wählen und Fenster öffnen, ins Leere: neuen Körper setzen
      if (d.tippZiel) {
        k.setzeAuswahl([d.tippZiel.id]);
        oeffneFenster(k);
        return;
      }
      const neu = neuerKoerper(k, d.x, d.y);
      k.fuehreAus({ art: 'hinzufuegen', seite: seite.id, objekt: neu });
      k.setzeAuswahl([neu.id]);
      oeffneFenster(k);
      return;
    }
    if (d.art === 'drehen' && d.neu) {
      k.fuehreAus({ art: 'aendern', seite: seite.id, id: d.o.id, felder: { dreh: d.neu } });
      k.setzeAuswahl([d.o.id]);
    } else if (d.art === 'schieben' && (Math.abs(d.dx) > 1e-9 || Math.abs(d.dy) > 1e-9)) {
      k.fuehreAus({ art: 'aendern', seite: seite.id, id: d.o.id, felder: verschoben(d.o, d.dx, d.dy) });
    }
  },
  abbruch(k) { aufraeumen(k); },
  zeichneAktiv(ctx, u, k) {
    u.inWelt(ctx);
    if (!druck || !druck.weit || !druck.o) return;
    let o = druck.o;
    if (druck.art === 'drehen' && druck.neu) o = { ...o, dreh: druck.neu };
    else if (druck.art === 'schieben') o = { ...o, ...verschoben(o, druck.dx, druck.dy) };
    ctx.save();
    ctx.globalAlpha = 0.9;
    const kopie = { ...o, id: o.id + '~' };
    zeichneKoerper(ctx, kopie, u);
    ctx.restore();
  },
});

/// Doppeltipp auf einen Körper (Werkzeug Körper oder Auswahl): Fenster öffnen
export function einrichten(k) {
  k.an('doppeltipp', (e) => {
    const w = k.zustand.werkzeug;
    if (w !== 'koerper' && w !== 'auswahl') return;
    const o = koerperBei(k, e);
    if (!o) return;
    k.setzeAuswahl([o.id]);
    oeffneFenster(k, true);
  });
  k.an('seite', () => aufraeumen(null));
  k.an('operation', () => { if (k.zustand.werkzeug === 'koerper') k.plane('aktiv'); });
}
