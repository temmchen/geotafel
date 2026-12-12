// text.js – Werkzeug Text (Taste T) und das Eingabefeld direkt auf der Tafel.
//   Tipp auf eine freie Stelle → neuer Text; Tipp auf einen Text → ihn bearbeiten; Tipp auf ein Objekt (Punkt,
//   Strecke, Winkel, Kreis, Pfeil …) → seine Beschriftung bearbeiten; Ziehen an einem Text oder einer Beschriftung
//   verschiebt sie. Im Feld: Enter = neue Zeile; Tipp daneben, Esc oder ⌘/Strg + Enter schließt. Leerer Text wird
//   verworfen (ein vorhandener Text bzw. eine Beschriftung damit entfernt). Jede Handlung ist EIN Rückgängig-Schritt.
//   Doppeltipp mit dem Auswahlwerkzeug auf einen Text bearbeitet ihn ebenfalls.
// Für andere Module: oeffneEingabe(k, sitzung), bearbeiteText(k, o), beschrifte(k, o), schliesseEingabe(k),
// eingabeOffen(), einrichten(k) (einmalig; meldet Doppeltipp, Werkzeug- und Seitenwechsel an).
import { registriereWerkzeug } from './register.js';
import { neueId, treffer } from '../modell/objekte.js';
import { TEXT_STUFEN, TEXT_GROESSE, ZEILENHOEHE, textMasse } from '../modell/typen-text.js';
import { calloutKasten, CALLOUT_GROESSE } from '../modell/typen-pfeil.js';
import {
  beschriftungBei, beschriftungsOrt, beschriftbar, standardLage, textBreite, BESCHRIFTUNG_GROESSE,
} from '../kern/beschriftung.js';
import { verberge, zeige, zeichneText, zeichneBeschriftung, schrift } from '../ansicht/zeichner-text.js';
import { zeichnePfeil } from '../ansicht/zeichner-pfeile.js';
import { farbe as farbeCss, STIFT_FARBEN } from '../ansicht/stile.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';

export const TEXT_STIL = { farbe: 'tinte', groesse: TEXT_GROESSE, fett: false, kursiv: false };
const TIPP_PX = 8;
const TREFFER_PX = 8;
const TREFFER_FINGER_PX = 14;
const NACHKLICK_MS = 700;      // so lange nach dem Öffnen gilt ein Klick als von Touch nachgeschickt
const MIN_SCHRIFT_PX = 16;      // kleiner zoomt iOS beim Fokussieren die Seite: Feld größer setzen und skalieren

const P = (d) => `<path d="${d}"/>`;
if (!hatSymbol('fett')) registriereSymbol('fett', P('M7 4.5h6a3.5 3.5 0 0 1 0 7H7zM7 11.5h7a4 4 0 0 1 0 8H7z'));
if (!hatSymbol('kursiv')) registriereSymbol('kursiv', P('M10 4.5h8M6 19.5h8M14.5 4.5l-5 15'));

let sitzung = null;     // offenes Eingabefeld
let druck = null;       // laufender Druck des Werkzeugs
let eingerichtet = false;

const stilVon = (k) => k.stil('text', TEXT_STIL);
const tol = (e, k) => (e.art === 'finger' ? TREFFER_FINGER_PX : TREFFER_PX) / k.kamera.massstab;

/// Schlüssel zum Ausblenden während der Bearbeitung (zeichner-text.js)
function schluessel(art, o) {
  if (!o) return null;
  if (art === 'beschriftung') return o.id + ':b';
  if (art === 'callout') return o.id + ':t';
  return o.id;
}

function seiteVon(k, id) {
  return (k.zustand.dok.seiten || []).find((s) => s.id === id) || null;
}

function aktuell(k, s) {
  const seite = seiteVon(k, s.seite);
  return seite && s.o ? seite.objekte.find((x) => x.id === s.o.id) || null : null;
}

// ---------- Ziel unter dem Zeiger ----------

/// { art: 'beschriftung' | 'text' | 'callout' | 'objekt', o } oder null
function zielBei(k, x, y, t) {
  const liste = k.seite().objekte;
  const frei = (o) => !o.versteckt && !o.gesperrt;
  const b = beschriftungBei(liste.filter(frei), x, y, t);
  if (b) return { art: 'beschriftung', o: b };
  for (let i = liste.length - 1; i >= 0; i--) {
    const o = liste[i];
    if (!frei(o)) continue;
    if (o.typ === 'text' && treffer(o, x, y, t)) return { art: 'text', o };
    if (o.typ === 'pfeil' && o.art === 'callout') {
      const kk = calloutKasten(o);
      if (x >= kk.x0 - t && x <= kk.x1 + t && y >= kk.y0 - t && y <= kk.y1 + t) return { art: 'callout', o };
    }
  }
  for (let i = liste.length - 1; i >= 0; i--) {
    const o = liste[i];
    if (frei(o) && beschriftbar(o) && !(o.typ === 'pfeil' && o.art === 'callout') && treffer(o, x, y, t)) return { art: 'objekt', o };
  }
  return null;
}

// ---------- Eingabefeld ----------

export function eingabeOffen() { return !!sitzung; }

/// Lage und Schrift des Feldes nachführen (nach Eingabe, Kamera- und Stiländerung)
function stelle(k) {
  const s = sitzung;
  if (!s) return;
  const ta = s.el, m = k.kamera.massstab;
  const px = s.groesse * m;
  const schriftPx = Math.max(MIN_SCHRIFT_PX, px);
  const skala = px / schriftPx;
  const z = ta.value.split('\n');
  let b = 0;
  for (const zeile of z) b = Math.max(b, textBreite(zeile, s.groesse, s.fett, s.kursiv));
  const breite = b * m, hoehe = z.length * s.groesse * ZEILENHOEHE * m;
  const raum = px * 0.6;      // Platz für die Schreibmarke
  const f = k.flaeche.getBoundingClientRect(), a = k.app.getBoundingClientRect();
  const [sx, sy] = k.kamera.zuSchirm(s.x, s.y);
  let links = sx + f.left - a.left, oben = sy + f.top - a.top;
  if (s.mitte) { links -= breite / 2; oben -= hoehe / 2; }
  const seite = seiteVon(k, s.seite) || k.seite();
  const st = ta.style;
  st.left = links + 'px';
  st.top = oben + 'px';
  st.font = schrift(schriftPx, s.fett, s.kursiv);
  st.lineHeight = String(ZEILENHOEHE);
  st.width = (breite + raum) / skala + 'px';
  st.height = hoehe / skala + 'px';
  st.color = farbeCss(s.farbe, seite.tafel, k.einstellungen.palette);
  const w = s.drehung || 0;
  st.transformOrigin = '0 0';
  st.transform = (w ? `rotate(${-w}rad) ` : '') + (skala !== 1 ? `scale(${skala})` : '');
}

/// hält das Feld über der Bildschirmtastatur sichtbar (iPad, iPhone): verschiebt die Tafel, wenn nötig
function sichtbar(k) {
  const s = sitzung, vv = typeof window !== 'undefined' ? window.visualViewport : null;
  if (!s || !vv) return;
  const r = s.el.getBoundingClientRect();
  const oben = vv.offsetTop + 12, unten = vv.offsetTop + vv.height - 16;
  let d = 0;
  if (r.bottom > unten) d = unten - r.bottom;
  if (r.top + d < oben) d = oben - r.top;
  if (Math.abs(d) > 0.5) k.kamera.verschiebe(0, d);
}

/// öffnet das Eingabefeld. sitzung: { art: 'neu' | 'text' | 'beschriftung' | 'callout' | 'callout-neu', o?, neu?,
/// x, y (Weltpunkt: linke obere Ecke bzw. bei mitte die Mitte), mitte?, text, groesse, fett?, kursiv?, farbe, drehung? }
export function oeffneEingabe(k, s) {
  einrichten(k);
  schliesseEingabe(k);
  const ta = document.createElement('textarea');
  ta.className = 'gt-texteingabe';
  ta.value = s.text || '';
  ta.rows = 1;
  ta.wrap = 'off';
  ta.spellcheck = false;
  ta.setAttribute('autocomplete', 'off');
  if (s.art === 'beschriftung') { ta.setAttribute('autocapitalize', 'off'); ta.setAttribute('autocorrect', 'off'); }
  ta.setAttribute('aria-label', k.t(s.art === 'beschriftung' ? 'beschriften.eingabe.beschriftung'
    : (s.art === 'callout' || s.art === 'callout-neu') ? 'beschriften.eingabe.hinweis' : 'beschriften.eingabe'));
  ta.dataset.art = s.art;
  sitzung = { seite: k.seite().id, ...s, el: ta, weg: [] };
  const sch = schluessel(s.art, s.o);
  if (sch) verberge(sch);
  k.app.appendChild(ta);
  stelle(k);
  ta.addEventListener('input', () => { stelle(k); sichtbar(k); });
  ta.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' || (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey))) {
      ev.preventDefault();
      ev.stopPropagation();
      schliesseEingabe(k);
    }
  });
  const vv = window.visualViewport;
  if (vv) {
    const fn = () => { stelle(k); sichtbar(k); };
    vv.addEventListener('resize', fn);
    vv.addEventListener('scroll', fn);
    sitzung.weg.push(() => { vv.removeEventListener('resize', fn); vv.removeEventListener('scroll', fn); });
  }
  sitzung.weg.push(k.an('kamera', () => stelle(k)));
  // Touch schickt nach dem Loslassen noch mousedown/click an dieselbe Stelle: kurz nach dem Öffnen darf das nur
  // das Feld selbst treffen – nichts darunter oder daneben (kein Knopf, kein Fokusverlust)
  const bis = performance.now() + NACHKLICK_MS;
  const schlucke = (ev) => {
    if (performance.now() > bis || ev.target === ta) return;
    ev.preventDefault();
    ev.stopPropagation();
  };
  for (const n of ['mousedown', 'mouseup', 'click']) {
    document.addEventListener(n, schlucke, true);
    sitzung.weg.push(() => document.removeEventListener(n, schlucke, true));
  }
  ta.focus({ preventScroll: true });
  ta.setSelectionRange(ta.value.length, ta.value.length);
  k.plane('inhalt');
  k.plane('aktiv');
  sichtbar(k);
}

/// Operation, die das Ergebnis der Sitzung festhält (oder null)
function ergebnis(k, s, text) {
  const leer = !text.trim();
  const seite = s.seite;
  const o = s.o ? aktuell(k, s) : null;
  if (s.o && !o) return null;
  switch (s.art) {
    case 'neu': {
      if (leer) return null;
      const n = {
        id: neueId(), typ: 'text', x: s.x, y: s.y, text, groesse: s.groesse,
        stil: { farbe: s.farbe, staerke: 0.5, art: 'voll' },
      };
      if (s.fett) n.fett = true;
      if (s.kursiv) n.kursiv = true;
      return { art: 'hinzufuegen', seite, objekt: n };
    }
    case 'text': {
      if (leer) return { art: 'entfernen', seite, id: o.id };
      const f = {};
      if (o.text !== text) f.text = text;
      if ((o.groesse || TEXT_GROESSE) !== s.groesse) f.groesse = s.groesse;
      if (!!o.fett !== !!s.fett) f.fett = s.fett ? true : null;
      if (!!o.kursiv !== !!s.kursiv) f.kursiv = s.kursiv ? true : null;
      if ((o.stil && o.stil.farbe) !== s.farbe) f.stil = { ...(o.stil || {}), farbe: s.farbe };
      return Object.keys(f).length ? { art: 'aendern', seite, id: o.id, felder: f } : null;
    }
    case 'beschriftung': {
      const alt = o.beschriftung;
      if (leer) return alt ? { art: 'aendern', seite, id: o.id, felder: { beschriftung: null } } : null;
      if (alt && alt.text === text) return null;
      const lage = alt && Array.isArray(alt.lage) ? alt.lage : standardLage({ ...o, beschriftung: { ...(alt || {}), text } });
      return { art: 'aendern', seite, id: o.id, felder: { beschriftung: { ...(alt || {}), text, lage } } };
    }
    case 'callout':
      if (leer) return { art: 'entfernen', seite, id: o.id };
      return o.text === text ? null : { art: 'aendern', seite, id: o.id, felder: { text } };
    case 'callout-neu':
      return leer ? null : { art: 'hinzufuegen', seite, objekt: { ...s.neu, text } };
    default:
      return null;
  }
}

/// schließt das Eingabefeld; uebernehmen = false verwirft die Eingabe
export function schliesseEingabe(k, uebernehmen = true) {
  const s = sitzung;
  if (!s) return;
  sitzung = null;
  for (const fn of s.weg) fn();
  const text = s.el.value.replace(/\s+$/, '');
  if (s.el === document.activeElement) s.el.blur();
  s.el.remove();
  const sch = schluessel(s.art, s.o);
  if (sch) zeige(sch);
  const op = uebernehmen ? ergebnis(k, s, text) : null;
  if (op) k.fuehreAus(op);
  else k.plane('inhalt');
  k.plane('aktiv');
}

/// vorhandenen Text bearbeiten
export function bearbeiteText(k, o) {
  const s = {
    art: 'text', o, x: o.x, y: o.y, text: o.text || '', groesse: o.groesse || TEXT_GROESSE,
    fett: !!o.fett, kursiv: !!o.kursiv, farbe: (o.stil && o.stil.farbe) || 'tinte', drehung: o.drehung || 0,
  };
  if (o.anker === 'mitte') { const m = textMasse(o); s.x -= m.breite / 2; s.y -= m.hoehe / 2; }
  oeffneEingabe(k, s);
  // die Kontextleiste zeigt Größe, Schnitt und Farbe dieses Textes
  k.setzeStil('text', { groesse: s.groesse, fett: s.fett, kursiv: s.kursiv, farbe: s.farbe });
}

/// Beschriftung eines Objekts anlegen oder bearbeiten
export function beschrifte(k, o) {
  if (!beschriftbar(o)) return;
  const b = o.beschriftung || {};
  const ort = beschriftungsOrt(b.lage ? o : { ...o, beschriftung: { ...b, lage: standardLage(o) } });
  oeffneEingabe(k, {
    art: 'beschriftung', o, x: ort[0], y: ort[1], mitte: true,
    text: b.text || (o.typ === 'punkt' && o.name) || '', groesse: b.groesse || BESCHRIFTUNG_GROESSE,
    farbe: b.farbe || (o.stil && o.stil.farbe) || 'tinte',
  });
}

/// Text des Hinweiskastens (Callout) bearbeiten
export function bearbeiteCallout(k, o) {
  oeffneEingabe(k, {
    art: 'callout', o, x: o.von[0], y: o.von[1], mitte: true, text: o.text || '',
    groesse: o.groesse || CALLOUT_GROESSE, farbe: (o.stil && o.stil.farbe) || 'tinte',
  });
}

/// Stil des Werkzeugs auf ein offenes Feld übertragen (neuer oder bearbeiteter Text)
function stilUebernehmen(k) {
  const s = sitzung;
  if (!s || (s.art !== 'neu' && s.art !== 'text')) return;
  const st = stilVon(k);
  s.groesse = st.groesse || TEXT_GROESSE;
  s.fett = !!st.fett;
  s.kursiv = !!st.kursiv;
  s.farbe = st.farbe || 'tinte';
  stelle(k);
  s.el.focus({ preventScroll: true });
}

/// einmalige Anmeldung der Ereignisse
export function einrichten(k) {
  if (eingerichtet || !k || !k.flaeche) return;
  eingerichtet = true;
  // ein Druck auf die Tafel neben dem Feld schließt es und tut sonst nichts
  k.flaeche.addEventListener('pointerdown', (ev) => {
    if (!sitzung) return;
    schliesseEingabe(k);
    ev.stopPropagation();
    ev.preventDefault();
  }, true);
  k.an('werkzeug', () => schliesseEingabe(k));
  k.an('seite', () => schliesseEingabe(k));
  k.an('dokument', () => schliesseEingabe(k, false));
  k.an('stil', ({ werkzeug }) => { if (werkzeug === 'text') stilUebernehmen(k); });
  k.an('objekte', () => { if (sitzung && sitzung.o && !aktuell(k, sitzung)) schliesseEingabe(k, false); });
  k.an('doppeltipp', (e) => {
    if (sitzung || k.zustand.werkzeug !== 'auswahl') return;
    const z = zielBei(k, e.x, e.y, tol(e, k));
    if (z && z.art === 'text') bearbeiteText(k, z.o);
    else if (z && z.art === 'callout') bearbeiteCallout(k, z.o);
    else if (z && z.art === 'beschriftung') beschrifte(k, z.o);
  });
}

// ---------- Werkzeug ----------

function verschiebeOp(k, z, dx, dy) {
  const seite = k.seite().id, o = z.o;
  if (z.art === 'text') return { art: 'aendern', seite, id: o.id, felder: { x: o.x + dx, y: o.y + dy } };
  if (z.art === 'callout') return { art: 'aendern', seite, id: o.id, felder: { von: [o.von[0] + dx, o.von[1] + dy] } };
  if (z.art === 'beschriftung') {
    const b = o.beschriftung, l = Array.isArray(b.lage) ? b.lage : standardLage(o);
    return { art: 'aendern', seite, id: o.id, felder: { beschriftung: { ...b, lage: [l[0] + dx, l[1] + dy] } } };
  }
  return null;
}

/// vorläufiges Objekt beim Ziehen
function gezogen(z, dx, dy) {
  const o = z.o, id = o.id + '~';
  if (z.art === 'text') return { ...o, id, x: o.x + dx, y: o.y + dy };
  if (z.art === 'callout') return { ...o, id, von: [o.von[0] + dx, o.von[1] + dy] };
  const b = o.beschriftung, l = Array.isArray(b.lage) ? b.lage : standardLage(o);
  return { ...o, id, beschriftung: { ...b, lage: [l[0] + dx, l[1] + dy] } };
}

function loslassen(k) {
  if (druck && druck.weit) {
    zeige(schluessel(druck.ziel.art, druck.ziel.o));
    if (druck.ziel.art === 'callout') zeige(druck.ziel.o.id);
  }
  druck = null;
  k.plane('inhalt');
  k.plane('aktiv');
}

const ziehbar = (z) => z && (z.art === 'text' || z.art === 'beschriftung' || z.art === 'callout');

registriereWerkzeug({
  id: 'text',
  gruppe: 'zeichnen',
  taste: 'T',
  einfach: false,   // einfache Ansicht: nur Stift, Textmarker, Radierer, Geodreieck, Zirkel (Abschnitt 5)
  zeiger: 'text',
  optionen: ['farbe'],
  farben: STIFT_FARBEN,
  stil: TEXT_STIL,
  eigeneOptionen: () => [
    {
      art: 'wahl', id: 'groesse', text: 'beschriften.groesse',
      werte: TEXT_STUFEN.map((g) => ({ wert: g, text: 'beschriften.stufe.' + g })),
      lies: (k) => stilVon(k).groesse || TEXT_GROESSE,
      setze: (k, w) => k.setzeStil('text', { groesse: w }),
    },
    {
      art: 'schalter', id: 'fett', text: 'beschriften.fett',
      lies: (k) => !!stilVon(k).fett,
      setze: (k, w) => k.setzeStil('text', { fett: !!w }),
    },
    {
      art: 'schalter', id: 'kursiv', text: 'beschriften.kursiv',
      lies: (k) => !!stilVon(k).kursiv,
      setze: (k, w) => k.setzeStil('text', { kursiv: !!w }),
    },
    // Platz für den Knopf „Formel“ (Formelsatz folgt in einem eigenen Paket; Feld `formel` am Typ text)
  ],
  aktiviert(k) { einrichten(k); },
  deaktiviert(k) { loslassen(k); },
  beginn(e, k) {
    einrichten(k);
    druck = { sx: e.sx, sy: e.sy, x: e.x, y: e.y, ziel: zielBei(k, e.x, e.y, tol(e, k)), weit: false, dx: 0, dy: 0 };
  },
  zug(e, k) {
    if (!druck) return;
    if (!druck.weit && Math.hypot(e.sx - druck.sx, e.sy - druck.sy) > TIPP_PX && ziehbar(druck.ziel)) {
      druck.weit = true;
      verberge(schluessel(druck.ziel.art, druck.ziel.o));
      if (druck.ziel.art === 'callout') verberge(druck.ziel.o.id);
      k.plane('inhalt');
    }
    if (druck.weit) {
      druck.dx = e.x - druck.x;
      druck.dy = e.y - druck.y;
      k.plane('aktiv');
    }
  },
  ende(e, k) {
    if (!druck) return;
    const d = druck;
    if (d.weit) {
      const op = verschiebeOp(k, d.ziel, e.x - d.x, e.y - d.y);
      loslassen(k);
      if (op) k.fuehreAus(op);
      return;
    }
    druck = null;
    // auch ein längerer Druck mit dem Stift gilt als Tipp (der Finger öffnet nach langem Drücken das Kontextmenü)
    const z = d.ziel;
    if (z && z.art === 'text') return bearbeiteText(k, z.o);
    if (z && z.art === 'callout') return bearbeiteCallout(k, z.o);
    if (z && (z.art === 'beschriftung' || z.art === 'objekt')) return beschrifte(k, z.o);
    const st = stilVon(k);
    const g = st.groesse || TEXT_GROESSE;
    // die erste Zeile steht mittig auf der getippten Stelle
    oeffneEingabe(k, {
      art: 'neu', x: d.x, y: d.y - g * ZEILENHOEHE / 2, text: '', groesse: g,
      fett: !!st.fett, kursiv: !!st.kursiv, farbe: st.farbe || 'tinte',
    });
  },
  abbruch(k) { loslassen(k); },
  zeichneAktiv(ctx, u, k) {
    if (!druck || !druck.weit) return;
    u.inWelt(ctx);
    const o = gezogen(druck.ziel, druck.dx, druck.dy);
    ctx.globalAlpha = 0.75;
    if (druck.ziel.art === 'text') zeichneText(ctx, o, u);
    else if (druck.ziel.art === 'callout') zeichnePfeil(ctx, o, u);
    else zeichneBeschriftung(ctx, o, u);
  },
});
