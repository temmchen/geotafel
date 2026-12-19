// pfeil.js – Werkzeug Pfeil mit den Arten einfach, Doppelpfeil, Maßpfeil, gebogener Pfeil, Zählpfeil Spannung,
// Zählpfeil Strom und Hinweis (Callout); Wahl der Art in der Kontextleiste (in der einfachen Ansicht nur einfach).
//   Ziehen von – bis (Fang an Punkten); Zählpfeil Spannung am Verbraucher von + nach −, Beschriftung U₁, U₂ …;
//   Zählpfeil Strom kurz auf der Leitung (ein Tipp auf eine Leitung legt ihn in deren Richtung), Beschriftung I₁ …;
//   Hinweis: von der Stelle, auf die er zeigen soll, zum Platz des Kastens ziehen, dann den Text schreiben.
//   Griffe vorhandener Pfeile (Enden, Mitte des gebogenen Pfeils, Kasten des Hinweises) lassen sich mit dem
//   Werkzeug ziehen. Jede Handlung ist EIN Rückgängig-Schritt.
import { registriereWerkzeug } from './register.js';
import { neueId } from '../modell/objekte.js';
import {
  PFEIL_ARTEN, standardSpitzen, standardFarbe, naechsterZaehlIndex, pfeilGriffe, calloutKasten, CALLOUT_GROESSE, fangGerade,
} from '../modell/typen-pfeil.js';
import { standardLage } from '../kern/beschriftung.js';
import { zeichnePfeil } from '../ansicht/zeichner-pfeile.js';
import { zeichneBeschriftung, verberge, zeige } from '../ansicht/zeichner-text.js';
import { STIFT_FARBEN } from '../ansicht/stile.js';
import { laengeCm } from '../kern/zahlformat.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { oeffneEingabe, einrichten as textEinrichten } from './text.js';

export const PFEIL_STIL = { farbe: 'tinte', staerke: 0.5, art: 'voll', modus: 'einfach' };
const TIPP_PX = 8;
const GRIFF_PX = 14;
const GRIFF_FINGER_PX = 22;
const MIN_MM = 1;            // kürzere Züge ergeben (außer beim Strom und beim Hinweis) keinen Pfeil
const STROM_MM = 8;          // Länge eines angetippten Strompfeils

const P = (d) => `<path d="${d}"/>`;
const SP = (x, y) => `<path d="M${x} ${y}l-5-2.2v4.4z" fill="currentColor" stroke="none"/>`;
const SYMBOLE = {
  pfeil: P('M4 19L18 5') + P('M10.5 5H19v8.5'),
  'pfeil-einfach': P('M3 12h15') + SP(21, 12),
  'pfeil-doppel': P('M6 12h12') + SP(21, 12) + '<path d="M3 12l5-2.2v4.4z" fill="currentColor" stroke="none"/>',
  'pfeil-mass': P('M3 7v10M21 7v10M7 12h10') + '<path d="M3.5 12l4.5-2v4zM20.5 12l-4.5-2v4z" fill="currentColor" stroke="none"/>',
  'pfeil-gebogen': P('M3.5 17C6 6 14 5 18.5 9.5') + '<path d="M21 12.5l-1.4-5.4-4.3 3.1z" fill="currentColor" stroke="none"/>',
  'pfeil-spannung': '<rect x="7" y="4" width="10" height="5" rx=".5"/>' + P('M4 6.5h3M17 6.5h3M5 14h11') + SP(20, 14) + '<text x="12" y="22" font-size="7" text-anchor="middle" fill="currentColor" stroke="none" font-style="italic">U</text>',
  'pfeil-strom': P('M2.5 9h19') + '<path d="M15 9l-5-2.8v5.6z" fill="currentColor" stroke="none"/>' + '<text x="12" y="20" font-size="7" text-anchor="middle" fill="currentColor" stroke="none" font-style="italic">I</text>',
  'pfeil-callout': '<rect x="9" y="3" width="12" height="8" rx="1.5"/>' + P('M11 11L5 18') + '<path d="M3.5 20.5l.9-4.3 2.6 2.2z" fill="currentColor" stroke="none"/>',
};
for (const [n, f] of Object.entries(SYMBOLE)) if (!hatSymbol(n)) registriereSymbol(n, f);

const stilVon = (k) => k.stil('pfeil', PFEIL_STIL);

/// gewählte Art; in der einfachen Ansicht immer 'einfach'
function modus(k) {
  if (k.einstellungen.einfach) return 'einfach';
  const m = stilVon(k).modus;
  return PFEIL_ARTEN.includes(m) ? m : 'einfach';
}

let druck = null;     // { art: 'neu', von, bis, info } | { art: 'griff', o, name, p, weit }

const laenge = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/// Griff eines vorhandenen Pfeils unter dem Zeiger: { o, name } oder null
function griffBei(k, e) {
  const t = (e.art === 'finger' ? GRIFF_FINGER_PX : GRIFF_PX) / k.kamera.massstab;
  const liste = k.seite().objekte;
  for (let i = liste.length - 1; i >= 0; i--) {
    const o = liste[i];
    if (o.typ !== 'pfeil' || o.versteckt || o.gesperrt) continue;
    const griffe = pfeilGriffe(o);
    // Reihenfolge: Spitze, Mitte, Anfang – beim Hinweis liegt der Anfang in der Mitte des Kastens
    for (const name of ['bis', 'mitte', 'von']) {
      const g = griffe.find((x) => x.name === name);
      if (g && laenge(g.p, [e.x, e.y]) <= t) return { o, name };
    }
    if (o.art === 'callout') {
      const kk = calloutKasten(o);
      if (e.x >= kk.x0 && e.x <= kk.x1 && e.y >= kk.y0 && e.y <= kk.y1) return { o, name: 'von' };
    }
  }
  return null;
}

/// neues Pfeilobjekt aus dem Zug
function neuerPfeil(k, art, von, bis) {
  const st = stilVon(k);
  const o = {
    id: neueId(), typ: 'pfeil', art, von, bis, spitzen: standardSpitzen(art),
    stil: { farbe: st.farbe || 'tinte', staerke: st.staerke || 0.5, art: st.art || 'voll' },
  };
  if (art === 'gebogen') {
    // Mitte seitlich versetzt (ein Fünftel der Länge), damit die Krümmung sichtbar ist; der Griff ändert sie
    const dx = bis[0] - von[0], dy = bis[1] - von[1];
    o.mitte = [(von[0] + bis[0]) / 2 + dy * 0.2, (von[1] + bis[1]) / 2 - dx * 0.2];
  }
  if (art === 'spannung' || art === 'strom') {
    const n = naechsterZaehlIndex(k.seite().objekte, art);
    const b = { text: (art === 'strom' ? 'I_' : 'U_') + n };
    b.lage = standardLage({ ...o, beschriftung: b });
    o.beschriftung = b;
  }
  if (art === 'callout') o.groesse = CALLOUT_GROESSE;
  return o;
}

function zeichneGriffe(ctx, u, k) {
  const m = u.massstab;
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineWidth = 1.5 / m;
  ctx.strokeStyle = u.dunkel ? '#FFD34D' : '#E8590C';
  ctx.fillStyle = u.dunkel ? 'rgba(20,22,26,0.85)' : 'rgba(255,255,255,0.9)';
  for (const o of k.seite().objekte) {
    if (o.typ !== 'pfeil' || o.versteckt || o.gesperrt) continue;
    for (const g of pfeilGriffe(o)) {
      if (o.art === 'callout' && g.name === 'von') continue;
      ctx.beginPath();
      ctx.arc(g.p[0], g.p[1], (g.name === 'mitte' ? 6 : 4.5) / m, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function aufraeumen(k) {
  if (druck && druck.art === 'griff') zeige(druck.o.id);
  druck = null;
  if (k) { k.fangAus(); k.massAus(); k.plane('inhalt'); k.plane('aktiv'); }
}

registriereWerkzeug({
  id: 'pfeil',
  polar: true,      // Länge und Winkel eintippen (eingabe/polar.js)
  gruppe: 'zeichnen',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
  zeiger: 'crosshair',
  optionen: ['farbe', 'staerke', 'art'],
  farben: STIFT_FARBEN,
  stil: PFEIL_STIL,
  eigeneOptionen: (k) => [{
    art: 'wahl', id: 'modus', text: 'beschriften.pfeilart',
    werte: (k.einstellungen.einfach ? ['einfach'] : PFEIL_ARTEN)
      .map((a) => ({ wert: a, text: 'beschriften.pfeil.' + a, symbol: 'pfeil-' + a })),
    lies: (kk) => modus(kk),
    setze: (kk, w) => {
      // Zählpfeile bekommen ihre Vorgabefarbe (Spannung blau, Strom rot); danach frei änderbar
      const f = standardFarbe(w);
      kk.setzeStil('pfeil', f ? { modus: w, farbe: f } : { modus: w });
    },
  }],
  aktiviert(k) { textEinrichten(k); k.plane('aktiv'); },
  deaktiviert(k) { aufraeumen(k); },
  schweben(e, k) {
    if (druck) return;
    if (griffBei(k, e)) k.fangAus(); else k.fang(e);
    k.plane('aktiv');
  },
  beginn(e, k) {
    const g = griffBei(k, e);
    if (g) {
      druck = { art: 'griff', o: g.o, name: g.name, p: g.o[g.name].slice(), sx: e.sx, sy: e.sy, weit: false, ab: [e.x - g.o[g.name][0], e.y - g.o[g.name][1]] };
      return;
    }
    const f = k.fang(e);
    druck = { art: 'neu', von: [f.x, f.y], bis: [f.x, f.y], info: f, sx: e.sx, sy: e.sy, weit: false };
  },
  zug(e, k) {
    if (!druck) return;
    if (!druck.weit && Math.hypot(e.sx - druck.sx, e.sy - druck.sy) > TIPP_PX) {
      druck.weit = true;
      if (druck.art === 'griff') { verberge(druck.o.id); k.plane('inhalt'); }
    }
    if (druck.art === 'griff') {
      if (!druck.weit) return;
      const o = druck.o;
      if (druck.name === 'von' && o.art === 'callout') {
        druck.p = [e.x - druck.ab[0], e.y - druck.ab[1]];
      } else {
        const f = k.fang(e, { ausser: new Set([o.id]) });
        druck.p = [f.x, f.y];
      }
    } else {
      const f = k.fang(e, { von: druck.von });
      druck.bis = [f.x, f.y];
      if (k.polar && k.polar.gebunden()) { druck.bis = k.polar.wendeAn(druck.von, druck.bis); k.fangAus(); }
      if (druck.weit) k.zeigeMass(laengeCm(laenge(druck.von, druck.bis)), druck.bis[0], druck.bis[1]);
    }
    k.plane('aktiv');
  },
  ende(e, k) {
    if (!druck) return;
    const d = druck;
    const seite = k.seite().id;
    if (d.art === 'griff') {
      aufraeumen(k);
      if (d.weit && laenge(d.p, d.o[d.name]) > 1e-9) {
        k.fuehreAus({ art: 'aendern', seite, id: d.o.id, felder: { [d.name]: d.p } });
      }
      return;
    }
    const art = modus(k);
    let { von, bis } = d;
    // Länge (und Winkel) getippt: ein Tipp setzt den Pfeil am Anfangspunkt
    if (!d.weit && art !== 'callout' && art !== 'strom' && k.polar && k.polar.gebunden() && k.polar.werte().l > 0) {
      bis = k.polar.wendeAn(von, [von[0] + 1, von[1]]);
    }
    aufraeumen(k);
    if (art === 'callout') {
      // gezogen: Spitze am Anfang des Zugs, Kasten am Ende; angetippt: nur der Kasten (Spitze später herausziehen)
      const o = neuerPfeil(k, art, bis, von);
      oeffneEingabe(k, {
        art: 'callout-neu', neu: o, x: o.von[0], y: o.von[1], mitte: true, text: '',
        groesse: o.groesse, farbe: o.stil.farbe,
      });
      return;
    }
    if (laenge(von, bis) < MIN_MM) {
      if (art !== 'strom') return;
      // Strompfeil angetippt: auf einer Leitung in deren Richtung, sonst nach rechts
      const l = fangGerade(d.info, k.seite().objekte);
      let ex = 1, ey = 0;
      if (l) {
        const dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1], n = Math.hypot(dx, dy);
        if (n > 1e-9) { ex = dx / n; ey = dy / n; }
        if (ex < -1e-9 || (Math.abs(ex) <= 1e-9 && ey < 0)) { ex = -ex; ey = -ey; }
      }
      von = [d.von[0] - ex * STROM_MM / 2, d.von[1] - ey * STROM_MM / 2];
      bis = [d.von[0] + ex * STROM_MM / 2, d.von[1] + ey * STROM_MM / 2];
    }
    k.fuehreAus({ art: 'hinzufuegen', seite, objekt: neuerPfeil(k, art, von, bis) });
  },
  abbruch(k) { aufraeumen(k); },
  zeichneAktiv(ctx, u, k) {
    u.inWelt(ctx);
    zeichneGriffe(ctx, u, k);
    if (!druck || !druck.weit) return;
    let o;
    if (druck.art === 'griff') o = { ...druck.o, id: druck.o.id + '~', [druck.name]: druck.p };
    else {
      const art = modus(k);
      o = art === 'callout' ? { ...neuerPfeil(k, art, druck.bis, druck.von), text: '…' } : neuerPfeil(k, art, druck.von, druck.bis);
    }
    ctx.save();
    ctx.globalAlpha = 0.8;
    zeichnePfeil(ctx, o, u);
    if (o.beschriftung) zeichneBeschriftung(ctx, o, u);
    ctx.restore();
  },
});
