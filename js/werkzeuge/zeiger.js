// zeiger.js – Werkzeug Zeiger (Taste Z, Gruppe „Darstellen“) für Zeigerdiagramme der Elektrotechnik.
//   Ziehen auf freier Fläche: neuer Zeiger vom Ursprung zur Spitze (Fang an Zeigerspitzen und -ursprüngen, Punkten,
//   Raster; Winkel in 15°-Schritten). Tipp auf freie Fläche: Eingabefenster für einen neuen Zeiger.
//   Tipp auf einen Zeiger: aus- bzw. abwählen; Doppeltipp: Eingabefenster.
//   Am Schaft ziehen: Parallelverschiebung (Betrag und Winkel bleiben exakt), rastet Kopf an Fuß ein.
//   An der Spitze ziehen: Betrag und Winkel ändern (verknüpfte Repräsentanten ändern sich mit).
//   Knöpfe der Kontextleiste wirken auf die gewählten Zeiger. Jede Handlung ist EINE Operation.
// Einrichtung: einrichten(k) (von app.js; sonst beim ersten Aktivieren) – meldet Texte, Stil und den Doppeltipp an.
import { registriereWerkzeug } from './register.js';
import { aktuelleSeite } from '../zustand.js';
import { ergaenze, t } from '../i18n.js';
import texte from '../sprachen/zeiger.js';
import { GRAD } from '../kern/komplex.js';
import {
  neuerZeiger, spitzeVon, ausSpitze, massstabVon, kopfAnFuss, aendereZeigerOps, parallelVerschiebenOps, additionObjekte,
  phasenObjekte, bezugOps, ebeneObjekte, wertUmschalten, formatText, formatWinkel, freierName, laengeMm,
  GROESSEN, ANZEIGEN, STANDARD_MASSSTAB, STANDARD_EINHEIT, STANDARD_FARBE, STANDARD_SPITZE, STANDARD_NAME,
  massstabVorschlag,
} from '../kern/zeiger.js';
import { setzeMassstabQuelle, massstaebe, mitMassstaeben, ordneBeschriftungen } from '../modell/typen-zeiger.js';
import '../ansicht/zeichner-zeiger.js';
import { zeichneZeiger } from '../ansicht/zeichner-zeiger.js';
import { verberge, zeige } from '../ansicht/zeichner-text.js';
import { treffer, neueId } from '../modell/objekte.js';
import { meldung } from '../oberflaeche/meldung.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { oeffneZeigerEingabe, oeffneZeigerEinstellungen } from '../panels/zeiger-eingabe.js';
import { oeffneZeigerVorlagen } from '../panels/zeiger-vorlagen.js';

ergaenze(texte);
setzeMassstabQuelle(() => aktuelleSeite().massstaebe);

export const ZEIGER_STIL = {
  groesse: 'spannung', anzeige: 'keine', komplex: false, verknuepfen: true, addition: 'kette', regel: 'u-i', eilt: true, phiText: 'wert',
  farben: { ...STANDARD_FARBE }, spitzen: { ...STANDARD_SPITZE },
};
/// Maßstab, den eine Seite ohne Eintrag für die Größenart bekommt (1 cm ≙ …)
export const STANDARD_WERT = { spannung: 50, strom: 1, impedanz: 50, leistung: 500, leitwert: 0.01, sonst: 1 };
const TIPP_PX = 8, SPITZE_PX = 14, SPITZE_FINGER_PX = 24, SCHAFT_PX = 8, SCHAFT_FINGER_PX = 16;

const P = (d) => `<path d="${d}"/>`;
const SYMBOLE = {
  'zeiger-eingabe': '<rect x="3" y="6" width="18" height="12" rx="2"/>' + P('M7 12h3M14 9v6M12 12h4'),
  'zeiger-vorlagen': P('M4 19L12 19L12 7Z') + P('M4 19l8-12'),
  'zeiger-parallel': P('M3 17L12 8M10.5 8H12v1.5') + '<path d="M12 21L21 12M19.5 12H21v1.5" stroke-dasharray="2 2"/>',
  'zeiger-bezug': P('M3 15h16M16 12l3 3-3 3') + P('M5 9a8 8 0 0 1 8-5'),
  'zeiger-phase': P('M4 20L20 20M4 20L16 6') + P('M12 20a8 8 0 0 0-2.4-5.6'),
  'zeiger-summe': P('M3 20h10l6-12') + '<path d="M3 20L19 8" stroke-dasharray="2.4 2"/>',
  'zeiger-differenz': P('M3 20h14') + P('M17 20L11 8') + '<path d="M3 20l8-12" stroke-dasharray="2.4 2"/>',
  'zeiger-scheitel': P('M3 12c3-8 6-8 9 0s6 8 9 0') + P('M10 4l2-2 2 2'),
  'zeiger-einstellungen': P('M3 18h18M3 18v-3M9 18v-2M15 18v-2M21 18v-3') + P('M7 10h10'),
  'zeiger-ebene': '<circle cx="12" cy="12" r="7" stroke-dasharray="1.5 2"/>' + P('M2 12h20M12 22V2'),
};
for (const [n, f] of Object.entries(SYMBOLE)) if (!hatSymbol(n)) registriereSymbol(n, f);

const stilVon = (k) => k.stil('zeiger', ZEIGER_STIL);
let druck = null;       // { art: 'neu' | 'spitze' | 'schaft', … }
let eingerichtet = false;

// ---------- Helfer ----------

const gewaehlteZeiger = (k) => {
  const ids = Array.from(k.zustand.auswahl);
  const liste = k.seite().objekte;
  return ids.map((id) => liste.find((o) => o.id === id)).filter((o) => o && o.typ === 'zeiger');
};

/// schöner Schritt (1, 2, 2,5, 5 · 10ⁿ) nicht kleiner als x
function schritt(x) {
  if (!(x > 0)) return 0;
  const p = Math.pow(10, Math.floor(Math.log10(x)));
  for (const f of [1, 2, 2.5, 5, 10]) if (f * p >= x * 0.999) return f * p;
  return 10 * p;
}

/// Maßstabstabelle der Seite, ergänzt um einen Maßstab für die Größenart (falls er fehlt); liefert { tabelle, neu }
function massstaebeFuer(k, groesse, betrag = 0) {
  const tabelle = { ...(k.seite().massstaebe || {}) };
  const name = STANDARD_MASSSTAB[groesse];
  if (tabelle[name]) return { tabelle, neu: false };
  const wert = betrag > 0 ? massstabVorschlag(betrag, 60).wert : STANDARD_WERT[groesse];
  tabelle[name] = { mm: 10, wert, einheit: STANDARD_EINHEIT[groesse], groesse };
  return { tabelle, neu: true };
}

/// Operation(en) ausführen: Liste → eine Gruppe; neue Maßstäbe der Seite gehören in denselben Schritt
function fuehre(k, ops, tabelle = null) {
  const liste = ops.filter(Boolean);
  if (tabelle) liste.unshift({ art: 'seite_aendern', id: k.seite().id, felder: { massstaebe: tabelle } });
  if (!liste.length) return;
  k.fuehreAus(liste.length === 1 ? liste[0] : { art: 'gruppe', ops: liste });
}

const hinzu = (k, o) => ({ art: 'hinzufuegen', seite: k.seite().id, objekt: o });

/// neuer Zeiger mit Stil und Namen nach den Einstellungen des Werkzeugs
function vorgabe(k, felder = {}) {
  const st = stilVon(k);
  const groesse = felder.groesse || st.groesse;
  const o = neuerZeiger({
    groesse,
    name: freierName(k.seite().objekte, STANDARD_NAME[groesse]),
    anzeige: st.anzeige,
    spitze: (st.spitzen || {})[groesse] || STANDARD_SPITZE[groesse],
    stil: { farbe: (st.farben || {})[groesse] || STANDARD_FARBE[groesse], staerke: 0.6, art: 'voll' },
    ...felder,
  });
  if (st.komplex && felder.komplex === undefined) o.komplex = true;
  return o;
}

function schirmPunkt(k, x, y) {
  const r = k.flaeche.getBoundingClientRect();
  const [sx, sy] = k.kamera.zuSchirm(x, y);
  return [r.left + sx, r.top + sy];
}

function sichtMitte(k) {
  return k.kamera.zuWelt(k.zeichner.breite / 2, k.zeichner.hoehe / 2);
}

/// oberster Zeiger unter dem Ereignis: { o, teil: 'spitze' | 'schaft' } oder null
function zeigerBei(k, e) {
  const ms = massstaebe();
  const m = k.kamera.massstab;
  const ts = (e.art === 'finger' ? SPITZE_FINGER_PX : SPITZE_PX) / m;
  const tl = (e.art === 'finger' ? SCHAFT_FINGER_PX : SCHAFT_PX) / m;
  const liste = k.seite().objekte;
  for (let i = liste.length - 1; i >= 0; i--) {
    const o = liste[i];
    if (o.typ !== 'zeiger' || o.versteckt) continue;
    const s = spitzeVon(o, ms);
    if (!o.gesperrt && Math.hypot(s[0] - e.x, s[1] - e.y) <= ts) return { o, teil: 'spitze' };
  }
  for (let i = liste.length - 1; i >= 0; i--) {
    const o = liste[i];
    if (o.typ !== 'zeiger' || o.versteckt) continue;
    if (treffer(o, e.x, e.y, tl)) return { o, teil: 'schaft' };
  }
  return null;
}

function aufraeumen(k) {
  if (druck && druck.o) zeige(druck.o.id);
  druck = null;
  if (k) { k.fangAus(); k.massAus(); k.plane('inhalt'); k.plane('aktiv'); }
}

const liveText = (o) => `${o.name} = ${formatText(o, 'polar')}`;

/// rundet Betrag (auf einen schönen Schritt des Maßstabs) und Winkel (auf 1°), wenn frei gezogen
function runde(o, ms, frei) {
  const m = massstabVon(o, ms);
  const s = schritt(m.wert / m.mm * 0.5);
  if (s > 0) o.betrag = Math.round(o.betrag / s) * s;
  o.betrag = Number(o.betrag.toPrecision(10));
  if (frei) o.winkel = Math.round(o.winkel / GRAD) * GRAD;
}

// ---------- Handlungen der Kontextleiste ----------

function eingabe(k, o = null, sx, sy) {
  if (!o) {
    const w = gewaehlteZeiger(k);
    const ursprung = w.length ? w[0].ursprung.slice() : sichtMitte(k);
    const p = schirmPunkt(k, ursprung[0], ursprung[1]);
    eingabeMitVorgabe(k, vorgabe(k, { ursprung }), sx !== undefined ? sx : p[0], sy !== undefined ? sy : p[1]);
    return;
  }
  const p = schirmPunkt(k, o.ursprung[0], o.ursprung[1]);
  oeffneZeigerEingabe(k, {
    zeiger: o, neu: false,
    sx: sx !== undefined ? sx : p[0], sy: sy !== undefined ? sy : p[1],
    uebernehmen(felder) {
      const m = massstaebeFuer(k, felder.groesse, felder.betrag);
      fuehre(k, [aendereZeigerOps(k.seite(), o.id, felder)], m.neu ? m.tabelle : null);
    },
  });
}

function parallel(k) {
  const w = gewaehlteZeiger(k);
  if (!w.length) { melde(t('zeiger.meldung.einsOderMehr')); return; }
  const verkn = stilVon(k).verknuepfen !== false;
  const ops = [], neu = [];
  for (const o of w) {
    // um 12 mm links der Pfeilrichtung versetzt
    const versatz = [-Math.sin(o.winkel) * 12, -Math.cos(o.winkel) * 12];
    const seite = { id: k.seite().id, objekte: k.seite().objekte.concat(neu.map((x) => x.kopie)) };
    // eine schon in dieser Runde vergebene Gruppe weiterverwenden
    const r = parallelVerschiebenOps(seite, o.id, versatz, verkn);
    if (!r) continue;
    neu.push(r);
    ops.push(r.op);
  }
  fuehre(k, ops);
  k.setzeAuswahl(neu.map((r) => r.kopie.id));
  melde(t('zeiger.meldung.parallel'));
}

/// Bezugszeiger: dreht das Diagramm des gewählten Zeigers und legt danach seine Beschriftungen neu
function bezug(k) {
  const w = gewaehlteZeiger(k);
  if (w.length !== 1) { melde(t('zeiger.meldung.eins')); return; }
  const seite = k.seite();
  const op = bezugOps(seite, w[0].id);
  if (op) {
    const ms = massstaebe();
    const neu = new Map();
    for (const x of op.ops) {
      const o = seite.objekte.find((y) => y.id === x.id);
      neu.set(x.id, JSON.parse(JSON.stringify({ ...o, ...x.felder })));
    }
    const gedreht = Array.from(neu.values());
    for (const o of gedreht) if (o.typ === 'zeigertext' && o.zeigerHilfe === 'text') o.nahe = [o.x, o.y];
    ordneBeschriftungen(gedreht, ms, { fest: seite.objekte.filter((o) => !neu.has(o.id)) });
    for (const x of op.ops) {
      const o = neu.get(x.id);
      if (o.typ === 'zeiger') x.felder.lage = o.lage;
      else if (o.typ === 'bogen' && o.beschriftung) x.felder.beschriftung = o.beschriftung;
      else if (o.typ === 'zeigertext') { x.felder.x = o.x; x.felder.y = o.y; }
    }
    k.fuehreAus(op);
  }
  melde(t('zeiger.meldung.bezug', w[0].name));
}

/// Phasenwinkel zwischen zwei gewählten Zeigern (Spannung gegen Strom, sonst erster gegen zweiten): Bogen mit φ und
/// Text „eilt vor/nach“, beide frei von vorhandenen Zeigern, Texten und Bögen
function phase(k) {
  const w = gewaehlteZeiger(k);
  if (w.length !== 2) { melde(t('zeiger.meldung.zwei')); return; }
  let [u, i] = w;
  if (u.groesse === 'strom' && i.groesse !== 'strom') [u, i] = [i, u];
  const st = stilVon(k);
  const ms = massstaebe();
  const seite = k.seite();
  const r = phasenObjekte(u, i, { massstaebe: ms, regel: st.regel, text: st.phiText === 'name' ? 'φ' : undefined });
  const b = r.objekte[0];
  const nahe = (p, q) => Math.abs(p[0] - q[0]) < 0.01 && Math.abs(p[1] - q[1]) < 0.01;
  const gleich = seite.objekte.find((o) => o.typ === 'bogen' && nahe(o.mitte, b.mitte) && Math.abs(o.start - b.start) < 1e-6 && Math.abs(o.ende - b.ende) < 1e-6);
  // derselbe Winkel ist schon eingetragen (z. B. aus der Vorlage): nur der Text kommt dazu; sonst ein eigener Radius
  const neu = gleich ? [] : [b];
  if (!gleich) b.r += 7 * seite.objekte.filter((o) => o.typ === 'bogen' && nahe(o.mitte, b.mitte)).length;
  const d = Math.abs(((u.winkel - i.winkel) / GRAD + 540) % 360 - 180);
  const w0 = formatWinkel(d * GRAD);
  const vz = ((u.winkel - i.winkel) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
  const text = d < 0.05 ? t('zeiger.meldung.phasengleich', u.name, i.name)
    : t(vz > 0 ? 'zeiger.meldung.vor' : 'zeiger.meldung.nach', u.name, i.name, w0);
  if (st.eilt !== false) {
    const bb = gleich || b;
    const mitte = (bb.start + bb.ende) / 2;
    neu.push({
      id: neueId(), typ: 'zeigertext', x: 0, y: 0, nahe: [bb.mitte[0] + Math.cos(mitte) * (bb.r + 12), bb.mitte[1] - Math.sin(mitte) * (bb.r + 12)],
      zeilen: [text], groesse: 3.5, stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' }, zeigerHilfe: 'text', diagramm: u.diagramm || u.id,
    });
  }
  if (!neu.length) { melde(text.replace(/_/g, '')); return; }
  ordneBeschriftungen(neu, ms, { fest: seite.objekte });
  fuehre(k, neu.map((o) => hinzu(k, o)));
  melde(text.replace(/_/g, ''));
}

function addiere(k, minus) {
  const w = gewaehlteZeiger(k);
  if (minus ? w.length !== 2 : w.length < 2) { melde(t(minus ? 'zeiger.meldung.zwei' : 'zeiger.meldung.zweiOderMehr')); return; }
  const st = stilVon(k);
  const liste = w.map((o, n) => ({ o, faktor: minus && n === 1 ? -1 : 1 }));
  const name = freierName(k.seite().objekte, STANDARD_NAME[w[0].groesse] || w[0].name);
  const r = additionObjekte(liste, { art: st.addition, massstaebe: massstaebe(), name, verknuepfen: st.verknuepfen !== false });
  if (!r) { melde(t('zeiger.meldung.einheiten')); return; }
  const seite = k.seite().id;
  const ops = r.aendern.map((a) => ({ art: 'aendern', seite, id: a.id, felder: { verknuepft: a.verknuepft } }));
  fuehre(k, ops.concat(r.objekte.map((o) => hinzu(k, o))));
  const e = r.objekte[r.objekte.length - 1];
  k.setzeAuswahl([e.id]);
  melde(t('zeiger.meldung.ergebnis', `${e.name} = ${formatText(e, 'polar')}`));
}

function scheitel(k) {
  const w = gewaehlteZeiger(k);
  if (!w.length) { melde(t('zeiger.meldung.einsOderMehr')); return; }
  const ops = [];
  const gruppen = new Set();
  for (const o of w) {
    if (o.verknuepft) { if (gruppen.has(o.verknuepft)) continue; gruppen.add(o.verknuepft); }
    ops.push(aendereZeigerOps(k.seite(), o.id, wertUmschalten(o)));
  }
  fuehre(k, ops);
}

function ebene(k) {
  const w = gewaehlteZeiger(k);
  const mitte = w.length ? w[0].ursprung.slice() : sichtMitte(k);
  fuehre(k, ebeneObjekte(mitte, 60).map((o) => hinzu(k, o)));
}

function einstellungen(k) {
  const seite = k.seite();
  const st = stilVon(k);
  const tabelle = seite.massstaebe || {};
  const namen = new Map();
  for (const [n, m] of Object.entries(tabelle)) namen.set(n, { name: n, ...m });
  for (const o of seite.objekte) {
    if (o.typ !== 'zeiger' || namen.has(o.massstab)) continue;
    namen.set(o.massstab, { name: o.massstab, ...massstabVon(o, tabelle), groesse: o.groesse, einheit: o.einheit });
  }
  for (const g of ['spannung', 'strom']) {
    const n = STANDARD_MASSSTAB[g];
    if (!namen.has(n)) namen.set(n, { name: n, mm: 10, wert: STANDARD_WERT[g], einheit: STANDARD_EINHEIT[g], groesse: g });
  }
  const zeilen = Array.from(namen.values()).sort((a, b) => GROESSEN.indexOf(a.groesse) - GROESSEN.indexOf(b.groesse));
  const hatLegende = seite.objekte.some((o) => o.typ === 'zeigerlegende');
  const [sx, sy] = schirmPunkt(k, ...sichtMitte(k));
  oeffneZeigerEinstellungen(k, {
    zeilen, legende: !hatLegende, sx, sy,
    werte: { farben: st.farben, spitzen: st.spitzen, addition: st.addition, regel: st.regel, eilt: st.eilt, phiText: st.phiText },
    uebernehmen(v) {
      k.setzeStil('zeiger', { farben: v.farben, spitzen: v.spitzen, addition: v.addition, regel: v.regel, eilt: v.eilt, phiText: v.phiText });
      const s = k.seite();
      const ops = [];
      const neu = { ...(s.massstaebe || {}), ...v.massstaebe };
      if (JSON.stringify(neu) !== JSON.stringify(s.massstaebe || {})) ops.push({ art: 'seite_aendern', id: s.id, felder: { massstaebe: neu } });
      if (v.vorhandene) {
        for (const o of s.objekte) {
          if (o.typ !== 'zeiger' || !v.farben[o.groesse]) continue;
          const f = {};
          if (o.stil.farbe !== v.farben[o.groesse] && o.stil.farbe === (st.farben || {})[o.groesse]) f.stil = { ...o.stil, farbe: v.farben[o.groesse] };
          if ((o.spitze || 'voll') !== v.spitzen[o.groesse]) f.spitze = v.spitzen[o.groesse];
          if (Object.keys(f).length) ops.push({ art: 'aendern', seite: s.id, id: o.id, felder: f });
        }
      }
      if (v.legende && !s.objekte.some((o) => o.typ === 'zeigerlegende')) {
        const [x, y] = sichtMitte(k);
        ops.push(hinzu(k, { id: 'zl' + Date.now().toString(36), typ: 'zeigerlegende', x: x + 40, y: y + 30, stil: { farbe: 'grau', staerke: 0.5, art: 'voll' } }));
      }
      fuehre(k, ops);
    },
  });
}

/// wendet eine Anzeige- oder Komplex-Wahl auch auf die gewählten Zeiger an
function aufAuswahl(k, felder) {
  const w = gewaehlteZeiger(k);
  if (!w.length) return;
  const seite = k.seite().id;
  fuehre(k, w.map((o) => ({ art: 'aendern', seite, id: o.id, felder })));
}

// ---------- Einrichtung ----------

export function einrichten(k) {
  if (eingerichtet) return;
  eingerichtet = true;
  k.an('doppeltipp', (e) => {
    if (k.zustand.werkzeug !== 'zeiger') return;
    const z = zeigerBei(k, e);
    if (!z) return;
    k.setzeAuswahl([z.o.id]);
    eingabe(k, z.o, e.sx + k.flaeche.getBoundingClientRect().left, e.sy + k.flaeche.getBoundingClientRect().top);
  });
  k.an('seite', () => aufraeumen(null));
  // Markierung und Griffe folgen jeder Änderung (auch Rückgängig, Bezugszeiger)
  k.an('operation', () => { if (k.zustand.werkzeug === 'zeiger') k.plane('aktiv'); });
}

let letzte = null;
/// Meldung des Werkzeugs; eine noch sichtbare Meldung des Werkzeugs weicht der neuen (keine Stapel gleicher Texte)
function melde(text) {
  if (letzte) letzte.schliessen();
  letzte = meldung(text);
}

const anzahl = (n) => (k) => gewaehlteZeiger(k).length !== n;
const mindestens = (n) => (k) => gewaehlteZeiger(k).length < n;

registriereWerkzeug({
  id: 'zeiger',
  gruppe: 'darstellen',
  taste: 'Z',
  zeiger: 'crosshair',
  stil: ZEIGER_STIL,
  optionen: [],
  eigeneOptionen: () => [
    {
      art: 'wahl', id: 'groesse', text: 'zeiger.groesse',
      werte: GROESSEN.map((g) => ({ wert: g, text: 'zeiger.groesse.' + g })),
      lies: (k) => stilVon(k).groesse,
      setze: (k, w) => k.setzeStil('zeiger', { groesse: w }),
    },
    {
      art: 'wahl', id: 'anzeige', text: 'zeiger.anzeige',
      werte: ANZEIGEN.map((a) => ({ wert: a, text: 'zeiger.anzeige.' + a })),
      lies: (k) => stilVon(k).anzeige,
      setze: (k, w) => { k.setzeStil('zeiger', { anzeige: w }); aufAuswahl(k, { anzeige: w }); },
    },
    {
      art: 'schalter', id: 'komplex', text: 'zeiger.komplex',
      lies: (k) => !!stilVon(k).komplex,
      setze: (k, w) => { k.setzeStil('zeiger', { komplex: !!w }); aufAuswahl(k, { komplex: w ? true : null }); },
    },
    { art: 'knopf', id: 'eingabe', text: 'zeiger.knopf.eingabe', symbol: 'zeiger-eingabe', setze: (k) => { const w = gewaehlteZeiger(k); eingabe(k, w.length === 1 ? w[0] : null); } },
    { art: 'knopf', id: 'vorlagen', text: 'zeiger.knopf.vorlagen', symbol: 'zeiger-vorlagen', setze: (k) => oeffneZeigerVorlagen(k, { regel: stilVon(k).regel, phiText: stilVon(k).phiText }) },
    { art: 'knopf', id: 'parallel', text: 'zeiger.knopf.parallel', symbol: 'zeiger-parallel', aus: mindestens(1), setze: parallel },
    {
      art: 'schalter', id: 'verknuepfen', text: 'zeiger.verknuepfen',
      lies: (k) => stilVon(k).verknuepfen !== false,
      setze: (k, w) => k.setzeStil('zeiger', { verknuepfen: !!w }),
    },
    { art: 'knopf', id: 'bezug', text: 'zeiger.knopf.bezug', symbol: 'zeiger-bezug', aus: anzahl(1), setze: bezug },
    { art: 'knopf', id: 'phase', text: 'zeiger.knopf.phase', symbol: 'zeiger-phase', aus: anzahl(2), setze: phase },
    { art: 'knopf', id: 'summe', text: 'zeiger.knopf.summe', symbol: 'zeiger-summe', aus: mindestens(2), setze: (k) => addiere(k, false) },
    { art: 'knopf', id: 'differenz', text: 'zeiger.knopf.differenz', symbol: 'zeiger-differenz', aus: anzahl(2), setze: (k) => addiere(k, true) },
    { art: 'knopf', id: 'scheitel', text: 'zeiger.knopf.scheitel', symbol: 'zeiger-scheitel', aus: mindestens(1), setze: scheitel },
    { art: 'knopf', id: 'ebene', text: 'zeiger.knopf.ebene', symbol: 'zeiger-ebene', setze: ebene },
    { art: 'knopf', id: 'einstellungen', text: 'zeiger.knopf.einstellungen', symbol: 'zeiger-einstellungen', setze: einstellungen },
  ],
  aktiviert(k) { einrichten(k); k.plane('aktiv'); },
  deaktiviert(k) { aufraeumen(k); },
  schweben(e, k) {
    if (druck) return;
    if (zeigerBei(k, e)) k.fangAus(); else k.fang(e);
  },
  beginn(e, k) {
    const z = zeigerBei(k, e);
    if (z && (z.teil === 'spitze' || !z.o.gesperrt)) {
      druck = { art: z.teil, o: z.o, sx: e.sx, sy: e.sy, weit: false, start: [e.x, e.y], vorschau: { ...z.o } };
      return;
    }
    const ms = massstaebe();
    const r = k.einstellungen.fangRadius / k.kamera.massstab * (e.art === 'finger' ? 1.5 : 1);
    const kf = kopfAnFuss(k.seite().objekte, ms, [e.x, e.y], r);
    const f = kf ? { x: kf.p[0], y: kf.p[1] } : k.fang(e);
    druck = { art: 'neu', sx: e.sx, sy: e.sy, weit: false, ursprung: [f.x, f.y], zeiger: z ? z.o : null };
  },
  zug(e, k) {
    if (!druck) return;
    if (!druck.weit && Math.hypot(e.sx - druck.sx, e.sy - druck.sy) > TIPP_PX) {
      druck.weit = true;
      if (druck.o) { verberge(druck.o.id); k.plane('inhalt'); }
    }
    if (!druck.weit) return;
    const seite = k.seite();
    if (druck.art === 'neu') {
      const st = stilVon(k);
      const m = massstaebeFuer(k, st.groesse);
      const f = k.fang(e, { von: druck.ursprung });
      const o = vorgabe(k, { ursprung: druck.ursprung });
      Object.assign(o, ausSpitze(o, [f.x, f.y], m.tabelle));
      runde(o, m.tabelle, f.art === 'frei');
      druck.vorschau = o;
      druck.tabelle = m;
      k.zeigeMass(liveText(o), f.x, f.y);
    } else if (druck.art === 'spitze') {
      const o = druck.o;
      const f = k.fang(e, { von: o.ursprung, ausser: new Set([o.id]) });
      const v = { ...o, ...ausSpitze(o, [f.x, f.y], massstaebe()) };
      runde(v, massstaebe(), f.art === 'frei');
      druck.vorschau = v;
      k.zeigeMass(liveText(v), f.x, f.y);
    } else {
      // Parallelverschiebung mit Kopf-an-Fuß-Fang (Ursprung an fremde Spitze oder eigene Spitze an fremden Ursprung)
      const o = druck.o;
      const ms = massstaebe();
      const dx = e.x - druck.start[0], dy = e.y - druck.start[1];
      let u = [o.ursprung[0] + dx, o.ursprung[1] + dy];
      const r = k.einstellungen.fangRadius / k.kamera.massstab * (e.art === 'finger' ? 1.5 : 1);
      const a = kopfAnFuss(seite.objekte, ms, u, r, o.id);
      if (a) u = a.p;
      else {
        const s0 = spitzeVon({ ...o, ursprung: u }, ms);
        const b = kopfAnFuss(seite.objekte, ms, s0, r, o.id);
        if (b) u = [u[0] + b.p[0] - s0[0], u[1] + b.p[1] - s0[1]];
      }
      druck.vorschau = { ...o, ursprung: u };
      druck.gefangen = !!a;
      k.fangAus();
    }
    k.plane('aktiv');
  },
  ende(e, k) {
    if (!druck) return;
    const d = druck;
    aufraeumen(k);
    if (!d.weit) { druck = { art: 'tipp', d }; return; }
    const seite = k.seite();
    if (d.art === 'neu') {
      const o = d.vorschau;
      if (!o || laengeMm(o, d.tabelle.tabelle) < 1 || !(o.betrag > 0)) return;
      fuehre(k, [hinzu(k, o)], d.tabelle.neu ? d.tabelle.tabelle : null);
      k.setzeAuswahl([o.id]);
    } else if (d.art === 'spitze') {
      const v = d.vorschau;
      if (v.betrag === d.o.betrag && v.winkel === d.o.winkel) return;
      fuehre(k, [aendereZeigerOps(seite, d.o.id, { betrag: v.betrag, winkel: v.winkel })]);
    } else {
      const u = d.vorschau.ursprung;
      if (u[0] === d.o.ursprung[0] && u[1] === d.o.ursprung[1]) return;
      k.fuehreAus({ art: 'aendern', seite: seite.id, id: d.o.id, felder: { ursprung: u } });
    }
  },
  tipp(e, k) {
    const d = druck && druck.art === 'tipp' ? druck.d : null;
    druck = null;
    const z = zeigerBei(k, e);
    if (z) {
      const a = new Set(k.zustand.auswahl);
      if (a.has(z.o.id)) a.delete(z.o.id); else a.add(z.o.id);
      k.setzeAuswahl(Array.from(a));
      return;
    }
    if (k.zustand.auswahl.size) { k.setzeAuswahl([]); return; }
    const u = d && d.ursprung ? d.ursprung : [e.x, e.y];
    const r = k.flaeche.getBoundingClientRect();
    const v = vorgabe(k, { ursprung: u });
    eingabeMitVorgabe(k, v, e.sx + r.left, e.sy + r.top);
  },
  abbruch(k) { aufraeumen(k); },
  zeichneAktiv(ctx, u, k) {
    u.inWelt(ctx);
    const ms = massstaebe();
    const m = u.massstab;
    const akzent = u.dunkel ? '#FFD34D' : '#E8590C';
    ctx.save();
    // gewählte Zeiger hervorheben
    ctx.lineCap = 'round';
    for (const o of gewaehlteZeiger(k)) {
      if (druck && druck.o && druck.o.id === o.id && druck.weit) continue;
      const s = spitzeVon(o, ms);
      ctx.strokeStyle = akzent;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 9 / m;
      ctx.beginPath();
      ctx.moveTo(o.ursprung[0], o.ursprung[1]);
      ctx.lineTo(s[0], s[1]);
      ctx.stroke();
    }
    // Griffe an den Spitzen
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.5 / m;
    ctx.strokeStyle = akzent;
    ctx.fillStyle = u.dunkel ? 'rgba(20,22,26,0.85)' : 'rgba(255,255,255,0.9)';
    for (const o of k.seite().objekte) {
      if (o.typ !== 'zeiger' || o.versteckt || o.gesperrt) continue;
      if (druck && druck.o && druck.o.id === o.id && druck.weit) continue;
      const s = spitzeVon(o, ms);
      ctx.beginPath();
      ctx.arc(s[0], s[1], 4 / m, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    if (druck && druck.weit && druck.vorschau) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      const tab = druck.art === 'neu' && druck.tabelle ? druck.tabelle.tabelle : null;
      if (tab) {
        // Vorschau mit dem (noch nicht angelegten) Maßstab
        mitMassstaeben(tab, () => zeichneZeiger(ctx, druck.vorschau, u));
      } else {
        zeichneZeiger(ctx, druck.vorschau, u);
      }
      ctx.restore();
    }
  },
});

/// Eingabefenster für einen neuen Zeiger mit Vorgabe (Ursprung, Größe, Stil)
function eingabeMitVorgabe(k, v, sx, sy) {
  oeffneZeigerEingabe(k, {
    zeiger: { ...v, betrag: NaN }, neu: true, sx, sy,
    uebernehmen(felder) {
      const z = { ...v, ...felder, massstab: STANDARD_MASSSTAB[felder.groesse] };
      if (z.komplex === null) delete z.komplex;
      if (felder.groesse !== v.groesse) {
        const st = stilVon(k);
        z.spitze = (st.spitzen || {})[felder.groesse] || STANDARD_SPITZE[felder.groesse];
        z.stil = { ...z.stil, farbe: (st.farben || {})[felder.groesse] || STANDARD_FARBE[felder.groesse] };
      }
      const m = massstaebeFuer(k, z.groesse, z.betrag);
      fuehre(k, [hinzu(k, z)], m.neu ? m.tabelle : null);
      k.setzeAuswahl([z.id]);
    },
  });
}
