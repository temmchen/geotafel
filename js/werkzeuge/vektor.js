// vektor.js – Werkzeug Vektor (Taste A, Gruppe Darstellen).
//   Ziehen vom Anfang zum Ende: Fang am Raster (ganzzahlige Koordinaten, 1 Einheit = Rasterweite), an Punkten und
//   an Vektorspitzen – wer an einer Spitze beginnt, setzt Kopf an Fuß an. Neue Vektoren heißen a⃗, b⃗, c⃗ … (mit
//   „Kräfte“ F⃗₁, F⃗₂ … und Maßstab 1 cm ≙ 10 N); Live-Maß: Komponenten und Betrag.
//   Antippen wählt einen Vektor (oder nimmt ihn aus der Auswahl; die Reihenfolge der Tipps ist a, b, …) und öffnet
//   das Fenster „Vektoren“ mit den Operationen; ein Tipp ins Leere hebt die Auswahl auf.
//   Den Schaft eines Vektors ziehen verschiebt ihn parallel (Betrag und Richtung bleiben exakt); dabei fängt sein
//   Fuß an anderen Spitzen (Kopf an Fuß) bzw. seine Spitze an anderen Füßen.
//   Spitze oder Fuß eines GEWÄHLTEN Vektors ziehen ändert ihn – verknüpfte Repräsentanten ändern sich mit, alles in
//   EINER Operation. Jede Handlung ist ein Rückgängig-Schritt.
import { registriereWerkzeug } from './register.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { neueId, treffer, verschoben } from '../modell/objekte.js';
import '../modell/typen-vektor.js';
import { zeichneVektor } from '../ansicht/zeichner-vektor.js';
import { verberge, zeige } from '../ansicht/zeichner-text.js';
import { STIFT_FARBEN } from '../ansicht/stile.js';
import { ergaenze } from '../i18n.js';
import texte from '../sprachen/vektor.js';
import {
  komponenten, betrag, einheitMm, naechsterName, verschiebung, KRAFT_MASSSTAB, SPITZEN,
} from '../kern/vektor.js';
import { verknuepfteOps, gruppeVon } from '../kern/verknuepfung.js';
import { zahl } from '../kern/zahlformat.js';
import { einrichten as fensterEinrichten } from '../panels/vektor.js';

ergaenze(texte);

export const VEKTOR_STIL = { farbe: 'tinte', staerke: 0.5, art: 'voll', spitze: 'pfeil', kraft: false };
const TIPP_PX = 8;
const GRIFF_PX = 14;
const GRIFF_FINGER_PX = 22;
const MIN_MM = 1;
const SCHIEB_ARTEN = new Set(['ende', 'punkt', 'schnitt', 'raster']);
const SCHIEB_PUNKTE = new Set(['ende', 'punkt', 'schnitt']);

const SP = (x, y) => `<path d="M${x} ${y}l-6-2.6v5.2z" fill="currentColor" stroke="none"/>`;
const SYMBOLE = {
  'vektor-spitze-pfeil': '<path d="M3 12h14"/>' + SP(21, 12),
  'vektor-spitze-offen': '<path d="M3 12h18M15.5 7.5L21 12l-5.5 4.5"/>',
  'vektor-spitze-gross': '<path d="M3 12h11"/><path d="M21 12l-8.5-4.5v9z" fill="currentColor" stroke="none"/>',
  'vektor-kraft': '<path d="M4 20V6"/><path d="M4 3l-2.6 6h5.2z" fill="currentColor" stroke="none"/><text x="15" y="16" font-size="10" text-anchor="middle" fill="currentColor" stroke="none" font-style="italic">F</text>',
};
for (const [n, f] of Object.entries(SYMBOLE)) if (!hatSymbol(n)) registriereSymbol(n, f);

const stilVon = (k) => k.stil('vektor', VEKTOR_STIL);
const laenge = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const wert = (v) => zahl(v, 2, { kuerzen: true });

let druck = null;   // { art: 'neu' | 'ende' | 'schieben', … }

/// gewählte Vektoren in der Reihenfolge der Auswahl
function gewaehlt(k) {
  const a = k.zustand.auswahl;
  const liste = k.seite().objekte;
  const erg = [];
  for (const id of a) { const o = liste.find((x) => x.id === id); if (o && o.typ === 'vektor') erg.push(o); }
  return erg;
}

const toleranz = (k, e, px) => px / k.kamera.massstab * (e.art === 'finger' ? GRIFF_FINGER_PX / GRIFF_PX : 1);

/// Spitze oder Fuß eines gewählten, nicht gesperrten Vektors unter dem Zeiger
function griffBei(k, e) {
  const t = toleranz(k, e, GRIFF_PX);
  for (const o of gewaehlt(k).reverse()) {
    if (o.gesperrt || o.versteckt) continue;
    if (laenge(o.bis, [e.x, e.y]) <= t) return { o, name: 'bis' };
    if (laenge(o.von, [e.x, e.y]) <= t) return { o, name: 'von' };
  }
  return null;
}

/// oberster Vektor unter dem Zeiger
function vektorBei(k, e) {
  const t = toleranz(k, e, TIPP_PX);
  const liste = k.seite().objekte;
  for (let i = liste.length - 1; i >= 0; i--) {
    const o = liste[i];
    if (o.typ === 'vektor' && !o.versteckt && treffer(o, e.x, e.y, t)) return o;
  }
  return null;
}

/// Maßstab neuer Vektoren: Kräfte 1 cm ≙ 10 N, sonst 1 Einheit = Rasterweite (10 mm ohne Angabe)
function neuerMassstab(k) {
  if (stilVon(k).kraft) return { ...KRAFT_MASSSTAB };
  const e = einheitMm(k.seite().papier);
  return e === 10 ? null : { mm: e, wert: 1, einheit: '' };
}

function neuerVektor(k, von, bis) {
  const st = stilVon(k);
  const o = {
    id: neueId(), typ: 'vektor', von: [von[0], von[1]], bis: [bis[0], bis[1]],
    name: naechsterName(k.seite().objekte, !!st.kraft),
    stil: { farbe: st.farbe || 'tinte', staerke: st.staerke || 0.5, art: st.art || 'voll' },
  };
  if (st.spitze && st.spitze !== 'pfeil' && SPITZEN.includes(st.spitze)) o.spitze = st.spitze;
  const m = neuerMassstab(k);
  if (m) o.massstab = m;
  return o;
}

/// Live-Maß: „(3 | 2) · 3,61“
function massText(o) {
  const [x, y] = komponenten(o);
  const e = o.massstab && o.massstab.einheit ? ' ' + o.massstab.einheit : '';
  return `(${wert(x)} | ${wert(y)}) · ${wert(betrag(o))}${e}`;
}

/// Vorschau eines geänderten Vektors samt seinen verknüpften Partnern
function geaenderteGruppe(k, o, felder) {
  const neu = { ...o, ...felder };
  const d = verschiebung(neu);
  return gruppeVon(k.seite().objekte, o).map((p) => (p.id === o.id ? neu : { ...p, bis: [p.von[0] + d[0], p.von[1] + d[1]] }));
}

function aufraeumen(k) {
  if (druck && druck.versteckt) for (const id of druck.versteckt) zeige(id);
  druck = null;
  if (k) { k.fangAus(); k.massAus(); k.plane('inhalt'); k.plane('aktiv'); }
}

function verstecke(k, ids) {
  druck.versteckt = ids;
  for (const id of ids) verberge(id);
  k.plane('inhalt');
}

function oeffneFenster(k) {
  fensterEinrichten(k);
  k.melde('vektor-fenster', { offen: true, tipp: true });
}

function zeichneMarken(ctx, u, k) {
  const m = u.massstab;
  const akzent = u.dunkel ? '#FFD34D' : '#E8590C';
  ctx.save();
  ctx.setLineDash([]);
  for (const o of gewaehlt(k)) {
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = akzent;
    ctx.lineWidth = 7 / m;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(o.von[0], o.von[1]);
    ctx.lineTo(o.bis[0], o.bis[1]);
    ctx.stroke();
    if (o.gesperrt) continue;
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.5 / m;
    ctx.fillStyle = u.dunkel ? 'rgba(20,22,26,0.85)' : 'rgba(255,255,255,0.9)';
    for (const [p, r] of [[o.bis, 5], [o.von, 3.5]]) {
      ctx.beginPath();
      ctx.arc(p[0], p[1], r / m, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

registriereWerkzeug({
  id: 'vektor',
  kantenfang: true, // beginnt der Zug an der Kante eines Instruments (Geodreieck, Lineal), liegt der Vektor genau an ihr
  polar: true,      // Länge und Winkel eintippen (eingabe/polar.js): bindet den gezogenen Vektor; mit beiden Werten genügt ein Tipp
  gruppe: 'darstellen',
  taste: 'A',
  zeiger: 'crosshair',
  optionen: ['farbe', 'staerke', 'art'],
  farben: STIFT_FARBEN,
  stil: VEKTOR_STIL,
  eigeneOptionen: () => [
    {
      art: 'wahl', id: 'spitze', text: 'vektor.spitze',
      werte: SPITZEN.map((s) => ({ wert: s, text: 'vektor.spitze.' + s, symbol: 'vektor-spitze-' + s })),
      lies: (k) => stilVon(k).spitze || 'pfeil',
      setze: (k, w) => k.setzeStil('vektor', { spitze: w }),
    },
    {
      art: 'schalter', id: 'kraft', text: 'vektor.kraft', symbol: 'vektor-kraft',
      lies: (k) => !!stilVon(k).kraft,
      setze: (k, w) => k.setzeStil('vektor', { kraft: !!w }),
    },
    {
      art: 'knopf', id: 'vektor-fenster', text: 'vektor.fenster', symbol: 'vektor',
      setze: (k) => { fensterEinrichten(k); k.melde('vektor-fenster'); },
    },
  ],
  aktiviert(k) { fensterEinrichten(k); k.plane('aktiv'); },
  deaktiviert(k) { aufraeumen(k); },
  schweben(e, k) {
    if (druck) return;
    if (griffBei(k, e)) k.fangAus(); else k.fang(e);
    k.plane('aktiv');
  },
  beginn(e, k) {
    const g = griffBei(k, e);
    if (g) {
      druck = { art: 'ende', o: g.o, name: g.name, p: g.o[g.name].slice(), sx: e.sx, sy: e.sy, weit: false };
      return;
    }
    const v = vektorBei(k, e);
    const t = toleranz(k, e, GRIFF_PX);
    if (v && !v.gesperrt && laenge(v.von, [e.x, e.y]) > t && laenge(v.bis, [e.x, e.y]) > t) {
      druck = { art: 'schieben', o: v, start: [e.x, e.y], dx: 0, dy: 0, sx: e.sx, sy: e.sy, weit: false, tippZiel: v };
      return;
    }
    const kante = !v && k.kante ? k.kante(e) : null;
    if (kante) {
      // an der Instrumentkante entlang: Parallelverschiebung von Kräften, Vektoren und Zeigern
      const p = kante.projiziere(e.x, e.y, k.einstellungen.mmFang);
      k.fangAus();
      druck = { art: 'neu', von: p, bis: p.slice(), sx: e.sx, sy: e.sy, weit: false, tippZiel: null, kante };
      return;
    }
    const f = k.fang(e);
    druck = { art: 'neu', von: [f.x, f.y], bis: [f.x, f.y], sx: e.sx, sy: e.sy, weit: false, tippZiel: v };
  },
  zug(e, k) {
    if (!druck) return;
    if (!druck.weit && Math.hypot(e.sx - druck.sx, e.sy - druck.sy) > TIPP_PX) {
      druck.weit = true;
      if (druck.art === 'ende') verstecke(k, gruppeVon(k.seite().objekte, druck.o).map((o) => o.id));
      if (druck.art === 'schieben') verstecke(k, [druck.o.id]);
    }
    if (!druck.weit) return;
    const o = druck.o;
    if (druck.art === 'ende') {
      const andere = druck.name === 'bis' ? o.von : o.bis;
      const f = k.fang(e, { ausser: new Set(gruppeVon(k.seite().objekte, o).map((x) => x.id)), von: andere });
      druck.p = [f.x, f.y];
      const n = { ...o, [druck.name]: druck.p };
      k.zeigeMass(massText(n), n.bis[0], n.bis[1]);
    } else if (druck.art === 'schieben') {
      const dx = e.x - druck.start[0], dy = e.y - druck.start[1];
      const opt = { ausser: new Set([o.id]), arten: SCHIEB_ARTEN, finger: e.art === 'finger' };
      // Fuß an fremden Spitzen (Kopf an Fuß), sonst Spitze an fremden Füßen, sonst frei
      // (Punkte fremder Objekte zuerst – das Raster fängt sonst immer und die Spitze käme nie an die Reihe)
      const punkte = { ...opt, arten: SCHIEB_PUNKTE };
      let f = k.fangBei(o.von[0] + dx, o.von[1] + dy, punkte);
      if (f.art !== 'frei') { druck.dx = f.x - o.von[0]; druck.dy = f.y - o.von[1]; } else {
        f = k.fangBei(o.bis[0] + dx, o.bis[1] + dy, punkte);
        if (f.art !== 'frei') { druck.dx = f.x - o.bis[0]; druck.dy = f.y - o.bis[1]; } else {
          f = k.fangBei(o.von[0] + dx, o.von[1] + dy, opt);
          if (f.art !== 'frei') { druck.dx = f.x - o.von[0]; druck.dy = f.y - o.von[1]; } else { druck.dx = dx; druck.dy = dy; }
        }
      }
    } else if (druck.kante) {
      druck.bis = druck.kante.projiziere(e.x, e.y, k.einstellungen.mmFang);
      k.zeigeMass(massText(neuerVektor(k, druck.von, druck.bis)), druck.bis[0], druck.bis[1]);
    } else {
      const f = k.fang(e, { von: druck.von });
      druck.bis = [f.x, f.y];
      if (k.polar && k.polar.gebunden()) { druck.bis = k.polar.wendeAn(druck.von, druck.bis); k.fangAus(); }
      k.zeigeMass(massText(neuerVektor(k, druck.von, druck.bis)), druck.bis[0], druck.bis[1]);
    }
    k.plane('aktiv');
  },
  ende(e, k) {
    if (!druck) return;
    const d = druck;
    const seite = k.seite();
    aufraeumen(k);
    if (!d.weit && d.art === 'neu' && !d.tippZiel && k.polar && k.polar.gebunden() && k.polar.werte().l > 0) {
      // Länge (und Winkel) getippt: ein Tipp setzt den Vektor am Fußpunkt
      const bis = k.polar.wendeAn(d.von, [d.von[0] + 1, d.von[1]]);
      k.fuehreAus({ art: 'hinzufuegen', seite: seite.id, objekt: neuerVektor(k, d.von, bis) });
      return;
    }
    if (!d.weit) {
      // Antippen: Vektor in die Auswahl nehmen bzw. herausnehmen; ins Leere: Auswahl aufheben
      const v = d.tippZiel || (d.art === 'ende' ? d.o : null);
      if (v) {
        const ids = Array.from(k.zustand.auswahl).filter((id) => seite.objekte.some((o) => o.id === id && o.typ === 'vektor'));
        const i = ids.indexOf(v.id);
        if (i >= 0) ids.splice(i, 1); else ids.push(v.id);
        k.setzeAuswahl(ids);
        if (ids.length) oeffneFenster(k);
      } else if (k.zustand.auswahl.size) k.setzeAuswahl([]);
      return;
    }
    if (d.art === 'ende') {
      if (laenge(d.p, d.o[d.name]) < 1e-9) return;
      const o = d.o;
      const neu = d.name === 'bis' ? [d.p[0] - o.von[0], d.p[1] - o.von[1]] : [o.bis[0] - d.p[0], o.bis[1] - d.p[1]];
      const op = verknuepfteOps(seite, o, neu, d.name === 'von' ? { von: d.p } : {});
      if (op) k.fuehreAus(op);
      return;
    }
    if (d.art === 'schieben') {
      if (Math.abs(d.dx) < 1e-9 && Math.abs(d.dy) < 1e-9) return;
      k.fuehreAus({ art: 'aendern', seite: seite.id, id: d.o.id, felder: verschoben(d.o, d.dx, d.dy) });
      return;
    }
    if (laenge(d.von, d.bis) < MIN_MM) return;
    k.fuehreAus({ art: 'hinzufuegen', seite: seite.id, objekt: neuerVektor(k, d.von, d.bis) });
  },
  abbruch(k) { aufraeumen(k); },
  zeichneAktiv(ctx, u, k) {
    u.inWelt(ctx);
    zeichneMarken(ctx, u, k);
    if (!druck || !druck.weit) return;
    let liste;
    if (druck.art === 'ende') liste = geaenderteGruppe(k, druck.o, { [druck.name]: druck.p });
    else if (druck.art === 'schieben') liste = [{ ...druck.o, ...verschoben(druck.o, druck.dx, druck.dy) }];
    else liste = [neuerVektor(k, druck.von, druck.bis)];
    ctx.save();
    ctx.globalAlpha = 0.85;
    for (const o of liste) zeichneVektor(ctx, { ...o, id: o.id + '~' }, u);
    ctx.restore();
  },
});
