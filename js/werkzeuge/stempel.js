// stempel.js – Werkzeug Stempel: Häkchen, Kreuz, Fragezeichen, Ausrufezeichen, Nummern ①②③ (fortlaufend je Seite)
// und das Zeichen „rechter Winkel“ (richtet sich an einer gefangenen Linie aus). Tipp setzt den Stempel (Fang an
// Punkten), Ziehen vor dem Loslassen legt die Stelle fest; Art, Größe und Farbe in der Kontextleiste.
import { registriereWerkzeug } from './register.js';
import { neueId } from '../modell/objekte.js';
import { STEMPEL_ARTEN, STEMPEL_STUFEN, STEMPEL_GROESSE, naechsteNummer } from '../modell/typen-stempel.js';
import { fangGerade } from '../modell/typen-pfeil.js';
import { zeichneStempel } from '../ansicht/zeichner-text.js';
import { STIFT_FARBEN } from '../ansicht/stile.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';

export const STEMPEL_STIL = { farbe: 'rot', groesse: STEMPEL_GROESSE, stempelart: 'haken' };

const P = (d) => `<path d="${d}"/>`;
const SYMBOLE = {
  stempel: '<rect x="6" y="15" width="12" height="4.5" rx="1"/>' + P('M9 15v-3.5a3 3 0 1 1 6 0V15M4 21.5h16'),
  'stempel-haken': P('M4.5 12.5l5 5L20 6.5'),
  'stempel-kreuz': P('M5.5 5.5l13 13M18.5 5.5l-13 13'),
  'stempel-frage': P('M8.5 8.5a3.5 3.5 0 1 1 5.2 3.1c-1.1.6-1.7 1.4-1.7 2.6v.6') + '<circle cx="12" cy="18.6" r="1.3" fill="currentColor" stroke="none"/>',
  'stempel-ausruf': P('M12 4v10.5') + '<circle cx="12" cy="18.6" r="1.4" fill="currentColor" stroke="none"/>',
  'stempel-nummer': '<circle cx="12" cy="12" r="8.5"/>' + P('M10.2 9l2.3-1.6v9.2'),
  'stempel-rechterwinkel': P('M4 4v16h16') + P('M4 13h7v7') + '<circle cx="7.5" cy="16.5" r="1.1" fill="currentColor" stroke="none"/>',
};
for (const [n, f] of Object.entries(SYMBOLE)) if (!hatSymbol(n)) registriereSymbol(n, f);

const stilVon = (k) => k.stil('stempel', STEMPEL_STIL);

let lage = null;      // { p, drehung } der Vorschau (schwebend oder beim Druck)
let gedrueckt = false;

/// gefangene Stelle und Ausrichtung (rechter Winkel: entlang der gefangenen Linie)
function ermittle(e, k) {
  const f = k.fang(e);
  let drehung = 0;
  const art = stilVon(k).stempelart;
  const l = art === 'rechterwinkel' ? fangGerade(f, k.seite().objekte) : null;
  if (l) {
    drehung = Math.atan2(-(l.b[1] - l.a[1]), l.b[0] - l.a[0]);
    // auf die Viertel um 0° legen, damit die Schenkel nach rechts und oben zeigen
    while (drehung > Math.PI / 4) drehung -= Math.PI / 2;
    while (drehung <= -Math.PI / 4) drehung += Math.PI / 2;
  }
  return { p: [f.x, f.y], drehung };
}

function stempelObjekt(k, l) {
  const st = stilVon(k);
  const art = STEMPEL_ARTEN.includes(st.stempelart) ? st.stempelart : 'haken';
  const o = {
    id: neueId(), typ: 'stempel', art, x: l.p[0], y: l.p[1], groesse: st.groesse || STEMPEL_GROESSE,
    stil: { farbe: st.farbe || 'rot', staerke: 0.5, art: 'voll' },
  };
  if (art === 'nummer') o.nummer = naechsteNummer(k.seite().objekte);
  if (Math.abs(l.drehung) > 1e-9) o.drehung = l.drehung;
  return o;
}

registriereWerkzeug({
  id: 'stempel',
  gruppe: 'einfuegen',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
  zeiger: 'crosshair',
  optionen: ['farbe'],
  farben: STIFT_FARBEN,
  stil: STEMPEL_STIL,
  eigeneOptionen: () => [
    {
      art: 'wahl', id: 'stempelart', text: 'beschriften.stempelart',
      werte: STEMPEL_ARTEN.map((a) => ({ wert: a, text: 'beschriften.stempel.' + a, symbol: 'stempel-' + a })),
      lies: (k) => stilVon(k).stempelart,
      setze: (k, w) => k.setzeStil('stempel', { stempelart: w }),
    },
    {
      art: 'wahl', id: 'groesse', text: 'beschriften.groesse',
      werte: STEMPEL_STUFEN.map((g) => ({ wert: g, text: 'beschriften.stufe.' + g })),
      lies: (k) => stilVon(k).groesse || STEMPEL_GROESSE,
      setze: (k, w) => k.setzeStil('stempel', { groesse: w }),
    },
  ],
  deaktiviert(k) { lage = null; gedrueckt = false; k.plane('aktiv'); },
  schweben(e, k) {
    if (gedrueckt) return;
    lage = ermittle(e, k);
    k.plane('aktiv');
  },
  beginn(e, k) {
    gedrueckt = true;
    lage = ermittle(e, k);
    k.plane('aktiv');
  },
  zug(e, k) {
    if (!gedrueckt) return;
    lage = ermittle(e, k);
    k.plane('aktiv');
  },
  ende(e, k) {
    if (!gedrueckt) return;
    const l = ermittle(e, k);
    gedrueckt = false;
    lage = e.art === 'maus' || e.art === 'stift' ? l : null;
    k.fangAus();
    k.fuehreAus({ art: 'hinzufuegen', seite: k.seite().id, objekt: stempelObjekt(k, l) });
  },
  abbruch(k) { gedrueckt = false; lage = null; k.fangAus(); k.plane('aktiv'); },
  zeichneAktiv(ctx, u, k) {
    if (!lage) return;
    u.inWelt(ctx);
    ctx.globalAlpha = gedrueckt ? 0.7 : 0.35;
    const o = stempelObjekt(k, lage);
    zeichneStempel(ctx, o, u);
  },
});
