// auswahl.js – Werkzeug Auswahl: Tipp, Umschalt+Tipp, Auswahlrechteck, Verschieben der Auswahl; dazu das
// Kontextmenü (bei jedem Werkzeug), die interne Zwischenablage und die Befehle für Tastatur und Menü.
// Während des Ziehens wird nur in der aktiven Ebene gezeichnet; am Ende folgt genau eine Operation.
import { registriereWerkzeug } from './register.js';
import { grenzen, gesamtGrenzen, klon } from '../modell/objekte.js';
import {
  objektBei, objekteImRechteck, verschiebeOps, duplikate, einfuegeOps, loeschOps, sperrOps, ordneOps,
} from '../kern/auswahl.js';
import { zeichneObjekte } from '../ansicht/zeichner.js';
import { zeigeMenue } from '../oberflaeche/menue.js';

const TREFFER_PX = 10;     // Trefferabstand mit Maus und Stift
const TREFFER_FINGER = 16; // mit dem Finger
const ZIEH_PX = 5;         // ab dieser Bewegung ist es kein Tipp mehr
const VERSATZ_MM = 5;      // Versatz beim Duplizieren und Einfügen

let ziehen = null;         // { art: 'offen' | 'rechteck' | 'schieben', sx, sy, x0, y0, x, y, ziel, umschalt }
let ablage = null;         // interne Zwischenablage { objekte, seite, zaehler: Map Seite → Anzahl Einfügungen }

// MARK: Helfer

function tol(e, k) {
  return (e.art === 'finger' ? TREFFER_FINGER : TREFFER_PX) / k.kamera.massstab;
}

/// gewählte Objekte der aktuellen Seite in Dokumentreihenfolge
export function gewaehlte(k) {
  const a = k.zustand.auswahl;
  if (!a.size) return [];
  return k.seite().objekte.filter((o) => a.has(o.id));
}

function waehlbare(k) {
  return k.seite().objekte.filter((o) => !o.versteckt && !o.gesperrt);
}

// MARK: Befehle (Tastatur, Kontextmenü, Kontextleiste)

export function kopiere(k) {
  const liste = gewaehlte(k);
  if (!liste.length) return 0;
  ablage = { objekte: klon(liste), seite: k.seite().id, zaehler: new Map() };
  return liste.length;
}

export function schneideAus(k) {
  const liste = gewaehlte(k).filter((o) => !o.gesperrt);
  if (!liste.length) return 0;
  ablage = { objekte: klon(liste), seite: k.seite().id, zaehler: new Map() };
  k.fuehreAus(loeschOps(k.seite().id, liste));
  return liste.length;
}

export function hatAblage() {
  return !!(ablage && ablage.objekte.length);
}

/// fügt die Zwischenablage ein; ort = [x, y] in mm setzt die Mitte dorthin, sonst leicht versetzt
/// (auf einer anderen Seite zuerst an derselben Stelle)
export function fuegeEin(k, ort = null) {
  if (!hatAblage()) return 0;
  const seite = k.seite();
  let dx, dy;
  if (ort) {
    const g = gesamtGrenzen(ablage.objekte) || [0, 0, 0, 0];
    dx = ort[0] - (g[0] + g[2]) / 2;
    dy = ort[1] - (g[1] + g[3]) / 2;
  } else {
    const n = ablage.zaehler.get(seite.id) || 0;
    ablage.zaehler.set(seite.id, n + 1);
    dx = dy = (seite.id === ablage.seite ? n + 1 : n) * VERSATZ_MM;
  }
  const neu = duplikate(ablage.objekte, dx, dy);
  k.fuehreAus(einfuegeOps(seite.id, neu));
  k.setzeWerkzeug('auswahl');
  k.setzeAuswahl(neu.map((o) => o.id));
  return neu.length;
}

export function dupliziere(k) {
  const liste = gewaehlte(k);
  if (!liste.length) return 0;
  const neu = duplikate(liste, VERSATZ_MM, VERSATZ_MM);
  k.fuehreAus(einfuegeOps(k.seite().id, neu));
  k.setzeWerkzeug('auswahl');
  k.setzeAuswahl(neu.map((o) => o.id));
  return neu.length;
}

export function loescheAuswahl(k) {
  const op = loeschOps(k.seite().id, gewaehlte(k));
  if (!op) return 0;
  k.fuehreAus(op);
  return op.ops.length;
}

export function waehleAlles(k) {
  k.setzeWerkzeug('auswahl');
  k.setzeAuswahl(waehlbare(k).map((o) => o.id));
}

/// verschiebt die Auswahl um (dx|dy) mm; gleiche kette = ein Rückgängig-Schritt
export function verschiebeAuswahl(k, dx, dy, kette = null) {
  const op = verschiebeOps(k.seite().id, gewaehlte(k), dx, dy);
  if (!op) return false;
  k.fuehreAus(op, kette);
  return true;
}

export function sperreAuswahl(k, an) {
  const op = sperrOps(k.seite().id, gewaehlte(k), an);
  if (op) k.fuehreAus(op);
}

export function ordneAuswahl(k, vorne) {
  const op = ordneOps(k.seite(), Array.from(k.zustand.auswahl), vorne);
  if (op) k.fuehreAus(op);
}

// MARK: Zeichnen

function akzent(u) {
  return u.dunkel ? '#6FB6FF' : '#1A66D9';
}

/// gestrichelter Rahmen in Bildschirmpixeln mit Unterlage, damit er auf heller und dunkler Tafel sichtbar ist
function rahmen(ctx, u, k, g, dx, dy, farbe, rand) {
  const [ax, ay] = k.kamera.zuSchirm(g[0] + dx, g[1] + dy);
  const [bx, by] = k.kamera.zuSchirm(g[2] + dx, g[3] + dy);
  const x = ax - rand, y = ay - rand, b = bx - ax + 2 * rand, h = by - ay + 2 * rand;
  ctx.setLineDash([]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = u.dunkel ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.85)';
  ctx.strokeRect(x, y, b, h);
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = farbe;
  ctx.strokeRect(x, y, b, h);
}

/// Rahmen um jedes gewählte Objekt und um die Gesamtauswahl (ctx in CSS-Pixeln)
function zeichneRahmen(ctx, u, k) {
  const liste = gewaehlte(k).filter((o) => !o.versteckt);
  if (!liste.length) return;
  const schiebt = ziehen && ziehen.art === 'schieben';
  const grau = u.dunkel ? '#B5B8BF' : '#6E7076';
  ctx.save();
  for (const o of liste) {
    const v = schiebt && !o.gesperrt;
    rahmen(ctx, u, k, grenzen(o), v ? ziehen.x - ziehen.x0 : 0, v ? ziehen.y - ziehen.y0 : 0,
      o.gesperrt ? grau : akzent(u), 4);
  }
  if (liste.length > 1) {
    const g = gesamtGrenzen(liste);
    const d = schiebt ? [ziehen.x - ziehen.x0, ziehen.y - ziehen.y0] : [0, 0];
    rahmen(ctx, u, k, g, d[0], d[1], akzent(u), 9);
  }
  ctx.restore();
}

// MARK: Werkzeug

function beendeZiehen(k) {
  ziehen = null;
  k.plane();
}

function tippAuf(e, k) {
  const o = objektBei(k.seite().objekte, e.x, e.y, tol(e, k));
  const a = k.zustand.auswahl;
  if (!o) { if (!e.umschalt && a.size) k.setzeAuswahl([]); return; }
  if (e.umschalt) {
    const neu = new Set(a);
    if (neu.has(o.id)) neu.delete(o.id); else neu.add(o.id);
    k.setzeAuswahl(neu);
  } else k.setzeAuswahl([o.id]);
}

export const auswahl = registriereWerkzeug({
  id: 'auswahl',
  gruppe: 'zeichnen',
  taste: 'V',
  zeiger: 'default',

  beginn(e, k) {
    const o = objektBei(k.seite().objekte, e.x, e.y, tol(e, k));
    ziehen = { art: 'offen', sx: e.sx, sy: e.sy, x0: e.x, y0: e.y, x: e.x, y: e.y, ziel: o ? o.id : null, umschalt: e.umschalt };
  },

  zug(e, k) {
    if (!ziehen) return;
    ziehen.x = e.x;
    ziehen.y = e.y;
    if (ziehen.art === 'offen') {
      const grenze = e.art === 'finger' ? ZIEH_PX * 2 : ZIEH_PX;
      if (Math.hypot(e.sx - ziehen.sx, e.sy - ziehen.sy) <= grenze) return;
      if (ziehen.ziel) {
        // das angetippte Objekt gehört ab jetzt zur Auswahl
        const a = k.zustand.auswahl;
        if (!a.has(ziehen.ziel)) k.setzeAuswahl(ziehen.umschalt ? [...a, ziehen.ziel] : [ziehen.ziel]);
        ziehen.art = 'schieben';
      } else ziehen.art = 'rechteck';
    }
    k.plane();
  },

  ende(e, k) {
    if (!ziehen) return;
    const z = ziehen;
    ziehen = null;
    if (z.art === 'offen') tippAuf({ ...e, x: z.x0, y: z.y0, umschalt: z.umschalt }, k);
    else if (z.art === 'schieben') {
      const op = verschiebeOps(k.seite().id, gewaehlte(k), e.x - z.x0, e.y - z.y0);
      if (op) k.fuehreAus(op);
    } else if (z.art === 'rechteck') {
      const ganz = e.x >= z.x0;
      const ids = objekteImRechteck(k.seite().objekte, [z.x0, z.y0, e.x, e.y], ganz).map((o) => o.id);
      k.setzeAuswahl(z.umschalt ? [...k.zustand.auswahl, ...ids] : ids);
    }
    k.plane();
  },

  abbruch(k) { beendeZiehen(k); },

  deaktiviert(k) {
    ziehen = null;
    if (k.zustand.auswahl.size) k.setzeAuswahl([]);
  },

  zeichneAktiv(ctx, u, k) {
    // Vorschau der verschobenen Objekte
    if (ziehen && ziehen.art === 'schieben') {
      const liste = gewaehlte(k).filter((o) => !o.gesperrt);
      ctx.save();
      u.inWelt(ctx);
      ctx.translate(ziehen.x - ziehen.x0, ziehen.y - ziehen.y0);
      zeichneObjekte(ctx, liste, { ...u, sicht: null });
      ctx.restore();
    }
    zeichneRahmen(ctx, u, k);
    // Auswahlrechteck: durchgezogen = ganz enthalten (nach rechts), gestrichelt = berührt genügt (nach links)
    if (ziehen && ziehen.art === 'rechteck') {
      const [ax, ay] = k.kamera.zuSchirm(ziehen.x0, ziehen.y0);
      const [bx, by] = k.kamera.zuSchirm(ziehen.x, ziehen.y);
      const x = Math.min(ax, bx), y = Math.min(ay, by), b = Math.abs(bx - ax), h = Math.abs(by - ay);
      ctx.save();
      ctx.fillStyle = u.dunkel ? 'rgba(111,182,255,0.14)' : 'rgba(26,102,217,0.08)';
      ctx.fillRect(x, y, b, h);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = akzent(u);
      ctx.setLineDash(ziehen.x >= ziehen.x0 ? [] : [6, 4]);
      ctx.strokeRect(x, y, b, h);
      ctx.restore();
    }
  },

  eigeneOptionen(k) {
    const leer = () => !k.zustand.auswahl.size;
    return [
      { art: 'knopf', id: 'auswahl-duplizieren', text: 'auswahl.duplizieren', symbol: 'duplizieren', aus: leer,
        lies: () => null, setze: (kk) => dupliziere(kk) },
      { art: 'knopf', id: 'auswahl-loeschen', text: 'auswahl.loeschen', symbol: 'loeschen', aus: leer,
        lies: () => null, setze: (kk) => loescheAuswahl(kk) },
      { art: 'knopf', id: 'auswahl-alles', text: 'auswahl.alles', symbol: 'alles-waehlen',
        aus: (kk) => !waehlbare(kk).length, lies: () => null, setze: (kk) => waehleAlles(kk) },
    ];
  },
});

// MARK: Kontextmenü, Doppeltipp, Werkzeugwechsel

function zeigeKontextmenue(e, k) {
  const t = k.t;
  const seite = k.seite();
  const o = objektBei(seite.objekte, e.x, e.y, tol(e, k), true);
  const r = k.flaeche.getBoundingClientRect();
  let punkte;
  if (o) {
    if (!k.zustand.auswahl.has(o.id)) k.setzeAuswahl([o.id]);
    const liste = gewaehlte(k);
    const alleGesperrt = liste.every((x) => x.gesperrt);
    punkte = [
      { text: t('auswahl.duplizieren'), symbol: 'duplizieren', fn: () => dupliziere(k) },
      { text: t('auswahl.kopieren'), symbol: 'kopieren', fn: () => kopiere(k) },
      o.gesperrt
        ? { text: t('auswahl.entsperren'), symbol: 'entsperren', fn: () => sperreAuswahl(k, false) }
        : { text: t('auswahl.sperren'), symbol: 'sperren', fn: () => sperreAuswahl(k, true) },
      { text: t('auswahl.vorne'), symbol: 'nach-vorne', fn: () => ordneAuswahl(k, true) },
      { text: t('auswahl.hinten'), symbol: 'nach-hinten', fn: () => ordneAuswahl(k, false) },
      { text: t('auswahl.loeschen'), symbol: 'loeschen', gefaehrlich: true, aus: alleGesperrt, fn: () => loescheAuswahl(k) },
    ];
  } else {
    if (k.zustand.auswahl.size) k.setzeAuswahl([]);
    punkte = [];
    if (hatAblage()) punkte.push({ text: t('auswahl.einfuegen-hier'), symbol: 'einfuegen', fn: () => fuegeEin(k, [e.x, e.y]) });
    punkte.push({ text: t('auswahl.alles'), symbol: 'alles-waehlen', aus: !waehlbare(k).length, fn: () => waehleAlles(k) });
  }
  // bei anderen Werkzeugen gilt die Auswahl nur für den gewählten Menüpunkt
  if (k.zustand.werkzeug !== 'auswahl') {
    for (const p of punkte) {
      const fn = p.fn;
      p.fn = () => { fn(); if (k.zustand.werkzeug !== 'auswahl' && k.zustand.auswahl.size) k.setzeAuswahl([]); };
    }
  }
  zeigeMenue(r.left + e.sx, r.top + e.sy, punkte);
}

export function einrichten(k) {
  k.an('kontextmenue', (e) => zeigeKontextmenue(e, k));
  k.an('doppeltipp', (e) => {
    if (k.zustand.werkzeug !== 'auswahl') return;
    const o = objektBei(k.seite().objekte, e.x, e.y, tol(e, k));
    if (o) k.setzeAuswahl([o.id]);
  });
  // bei jedem Werkzeugwechsel die Auswahl aufheben (auch eine aus dem Kontextmenü)
  k.an('werkzeug', () => { if (k.zustand.auswahl.size) k.setzeAuswahl([]); });
  // Rahmen auch bei anderen Werkzeugen zeigen (Auswahl aus dem Kontextmenü)
  k.zeichner.aktiv.push((ctx, u) => { if (k.zustand.werkzeug !== 'auswahl') zeichneRahmen(ctx, u, k); });
}
