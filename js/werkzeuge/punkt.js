// punkt.js – Werkzeug Punkt und die gemeinsame Mechanik der Konstruktionswerkzeuge (Gruppe 'konstruieren'):
//   konstruktionsWerkzeug(def)  meldet ein Werkzeug an; es bekommt Esc (verwirft), Seiten- und Werkzeugwechsel
//                               (setzt zurück) und Doppeltipp (def.doppeltipp) von hier.
//   punktAblauf(cfg)            Punkte nacheinander setzen: jeder Druck setzt beim Loslassen einen gefangenen Punkt,
//                               wo cfg.ziehenBei(i) es erlaubt, setzt Ziehen zwei Punkte (Druck und Loslassen).
//                               Zwischen den Punkten folgt die Vorschau dem schwebenden Zeiger (Maus, Stift).
//   cfg = { anzahl, ziehenBei?(i), kante? (Instrumentkante beim ersten Punkt), fangOpt?(vorher) → Zusatz für k.fang,
//           verfolge?(vorher, zeiger, k), nachPunkt?(punkte, infos, e, k) → [Objekte] | 'fertig' | 'verwerfen' | undefined,
//           fertig(punkte, infos, e, k) → [Objekte], mass?(vorher, zeiger, e, k, zeigerInfo, infos) → Text, geaendert?(k), zurueck?(k),
//           vorschau?(ctx, u, vorher, zeiger, e, k, zeigerInfo, infos),
//           polar?: true (Länge und Winkel lassen sich eintippen, siehe eingabe/polar.js), polarVon?(vorher, k) → Punkt,
//           von dem aus gemessen wird (sonst der letzte), polarBezug?(vorher, k) → Richtung (Bogenmaß), ab der der
//           Winkel auf Wunsch zählt (sonst die vorige Strecke), polarUhr?(k) → im Uhrzeigersinn, polarRadius?: true }
//   Punkte sind [x, y]; infos die Fang-Ergebnisse dazu ({ art, objekte, linie? }). Ergebnis ist immer EINE Operation.
//   abbruch während eines Drucks nimmt nur diesen Druck zurück (zwei Finger zum Zoomen zwischen zwei Tipps behalten die
//   gesetzten Punkte); Esc ohne laufenden Druck verwirft alles.
import { registriereWerkzeug } from './register.js';
import { neueId } from '../modell/objekte.js';
import { naechsterPunktName } from '../modell/typen-geo.js';
import { zeichnePunkt } from '../ansicht/zeichner-geo.js';
import { STIFT_FARBEN } from '../ansicht/stile.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { gleicherPunkt, fehlendePunkte } from '../kern/konstruktion.js';

export const KONSTRUKTION_STIL = { farbe: 'tinte', staerke: 0.5, art: 'voll' };
export const KONSTRUKTION_FARBEN = STIFT_FARBEN;
const TIPP_PX = 8;            // weiter bewegt = gezogen (wie in eingabe/zeiger-ereignisse.js)
const GLEICH_PX = 2;          // näher beieinander = derselbe Punkt

const P = (d) => `<path d="${d}"/>`;
const PUNKT = (x, y, r = 1.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;

/// Symbol nur anmelden, wenn es noch keines dieses Namens gibt
export function symbolFalls(name, inhalt) {
  if (!hatSymbol(name)) registriereSymbol(name, inhalt);
}

symbolFalls('gerade', P('M2.5 20.5L21.5 3.5') + PUNKT(8, 15.6, 1.8) + PUNKT(16, 8.4, 1.8));
symbolFalls('halbgerade', P('M5 19L21.5 4.5') + PUNKT(5, 19, 2) + PUNKT(13, 12, 1.6));
symbolFalls('polygon', P('M4 17l3.5-11 9-1.5 4 9-7.5 6z') + PUNKT(4, 17, 1.5) + PUNKT(7.5, 6, 1.5) + PUNKT(16.5, 4.5, 1.5) + PUNKT(20.5, 13.5, 1.5) + PUNKT(13, 19.5, 1.5));
symbolFalls('bogen', P('M5 18a10 10 0 0 1 14-9.2') + P('M5 18h0') + PUNKT(5, 18, 1.6) + PUNKT(19, 8.8, 1.6) + PUNKT(13, 18, 1.4) + '<path d="M13 18L19 8.8M13 18H5" stroke-dasharray="1.5 2.2"/>');
symbolFalls('ellipse', '<ellipse cx="12" cy="12" rx="9" ry="5.5"/>' + PUNKT(12, 12, 1.4));
symbolFalls('rechteck', '<rect x="3.5" y="6" width="17" height="12" rx=".5"/>' + PUNKT(3.5, 6, 1.5) + PUNKT(20.5, 18, 1.5));
symbolFalls('kreis3', '<circle cx="12" cy="12" r="8.5"/>' + PUNKT(5, 16.8, 2) + PUNKT(12, 3.5, 2) + PUNKT(20.2, 14, 2));

/// Stil des neuen Objekts aus dem Stil des Werkzeugs (nur Farbe, Stärke, Strichart)
export function objektStil(st) {
  return { farbe: st.farbe || 'tinte', staerke: st.staerke || 0.5, art: st.art || 'voll' };
}

/// Objekte als EINE Operation ausführen (ein Objekt: hinzufuegen, mehrere: gruppe)
export function fuegeEin(k, objekte) {
  const liste = (objekte || []).filter(Boolean);
  if (!liste.length) return;
  const seite = k.seite().id;
  const ops = liste.map((o) => ({ art: 'hinzufuegen', seite, objekt: o }));
  k.fuehreAus(ops.length === 1 ? ops[0] : { art: 'gruppe', ops });
}

/// neuer Punkt; name: Text oder null
export function neuerPunkt(p, stil, form = 'kreuz', name = null) {
  const o = { id: neueId(), typ: 'punkt', x: p[0], y: p[1], form, stil: { farbe: stil.farbe, staerke: stil.staerke, art: 'voll' } };
  if (name) o.name = name;
  return o;
}

/// benannte Punkte für die Stellen der liste, an denen noch kein Punkt liegt (Namen A, B … fortlaufend)
export function benanntePunkte(k, liste, stil, form) {
  const objekte = k.seite().objekte.slice();
  const erg = [];
  for (const p of liste) {
    const o = neuerPunkt(p, stil, form, naechsterPunktName(objekte));
    objekte.push(o);
    erg.push(o);
  }
  return erg;
}

// ---------- Zeichenhilfen der Vorschau (Kontext in Weltkoordinaten) ----------

const akzent = (u) => (u.dunkel ? '#FFD34D' : '#E8590C');

/// gesetzte Punkte deutlich markieren (gefüllter Kreis mit Rand, feste Größe am Bildschirm)
export function markiere(ctx, u, punkte) {
  const m = u.massstab || 1;
  ctx.save();
  ctx.setLineDash([]);
  for (const p of punkte) {
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p[0], p[1], 5.5 / m, 0, Math.PI * 2);
    ctx.fillStyle = akzent(u);
    ctx.globalAlpha = 0.9;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.5 / m;
    ctx.strokeStyle = u.dunkel ? '#000000' : '#FFFFFF';
    ctx.stroke();
  }
  ctx.restore();
}

/// gestrichelte Gummilinie von a nach b
export function gummi(ctx, u, a, b) {
  if (!a || !b) return;
  const m = u.massstab || 1;
  ctx.save();
  ctx.strokeStyle = akzent(u);
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 1.5 / m;
  ctx.setLineDash([6 / m, 4 / m]);
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
  ctx.restore();
}

// ---------- gemeinsame Anmeldung ----------

const meine = new Map();      // id → Werkzeug
let eingerichtet = false;

function einmal(k) {
  if (eingerichtet) return;
  eingerichtet = true;
  const alleZurueck = () => { for (const w of meine.values()) if (w.zuruecksetzen) w.zuruecksetzen(k); };
  k.an('seite', alleZurueck);
  k.an('dokument', alleZurueck);
  k.an('doppeltipp', (e) => {
    const w = meine.get(k.zustand.werkzeug);
    if (w && w.doppeltipp) w.doppeltipp(e, k);
  });
  // Esc zwischen zwei Tipps verwirft die begonnene Konstruktion (vor der allgemeinen Tastatur, die sonst das Werkzeug wechselt)
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape' || ev.defaultPrevented) return;
      const w = meine.get(k.zustand.werkzeug);
      if (!w || !w.offen || !w.offen() || (k.eingabe && k.eingabe.modus !== null)) return;
      w.zuruecksetzen(k);
      ev.preventDefault();
    }, true);
  }
}

/// meldet ein Konstruktionswerkzeug an (Gruppe, Zeiger, Rücksetzen bei Werkzeugwechsel)
export function konstruktionsWerkzeug(def) {
  const w = registriereWerkzeug({
    gruppe: 'konstruieren',
    zeiger: 'crosshair',
    optionen: ['farbe', 'staerke', 'art'],
    farben: KONSTRUKTION_FARBEN,
    stil: KONSTRUKTION_STIL,
    ...def,
    aktiviert(k) {
      einmal(k);
      if (def.aktiviert) def.aktiviert(k);
    },
    deaktiviert(k) {
      if (w.zuruecksetzen) w.zuruecksetzen(k);
      if (def.deaktiviert) def.deaktiviert(k);
    },
  });
  // auch ohne Werkzeugwechsel (z. B. erstes Werkzeug nach dem Laden) einrichten, sobald es benutzt wird
  for (const n of ['beginn', 'schweben']) {
    const fn = w[n];
    if (fn) w[n] = (e, k) => { einmal(k); return fn(e, k); };
  }
  meine.set(w.id, w);
  return w;
}

// ---------- Ablauf: Punkte nacheinander setzen ----------

export function punktAblauf(cfg) {
  let punkte = [];      // gesetzte Punkte [x, y]
  let infos = [];       // Fang-Ergebnisse dazu
  let zeiger = null;    // gefangener Punkt am Zeiger { p: [x, y], info }
  let druck = null;     // { sx, sy, weit, i, p, info }
  let kante = null;     // Instrumentkante, an der entlang gezeichnet wird
  let letztesE = null;
  const anzahl = cfg.anzahl || 2;
  const ziehenBei = cfg.ziehenBei || (() => false);

  const tol = (k) => GLEICH_PX / k.kamera.massstab;
  let kRef = null;
  const POLAR_INFO = { art: 'polar', objekte: [] };

  /// Bezug der Polar-Eingabe zum Stand der Eingabe: { von, opt } oder null
  function polarStand(vor, k) {
    if (!cfg.polar || !k || !k.polar || !vor.length) return null;
    const von = cfg.polarVon ? cfg.polarVon(vor, k) : vor[vor.length - 1];
    if (!von) return null;
    let bezug = null;
    if (cfg.polarBezug) bezug = cfg.polarBezug(vor, k);
    else if (vor.length >= 2) {
      const a = vor[vor.length - 2], b = vor[vor.length - 1];
      bezug = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    }
    const opt = { radius: !!cfg.polarRadius, uhr: cfg.polarUhr ? !!cfg.polarUhr(k) : false };
    if (typeof bezug === 'number' && Number.isFinite(bezug)) opt.bezug = bezug;
    return { von, opt };
  }

  /// Gegenstelle der Polar-Eingabe: getippten Punkt zeigen bzw. setzen
  const polarApi = {
    vorschau(p) {
      const k = kRef;
      if (!k || !punkte.length) return;
      zeiger = { p: [p[0], p[1]], info: POLAR_INFO };
      k.fangAus();
      const m = cfg.mass ? cfg.mass(vorher(), zeiger.p, letztesE, k, zeiger.info, infos) : null;
      if (m) k.zeigeMass(m, p[0], p[1]); else k.massAus();
      k.plane();
    },
    frei() {
      const k = kRef;
      if (!k) return;
      if (letztesE && punkte.length) nachfuehren(letztesE, k);
      else { zeiger = null; k.massAus(); k.plane(); }
    },
    setze(p) {
      const k = kRef;
      if (!k || !punkte.length) return;
      druck = null;
      const e = letztesE || { x: p[0], y: p[1], sx: 0, sy: 0, art: 'maus', punkte: [] };
      if (!setze([p[0], p[1]], POLAR_INFO, e, k)) {
        zeiger = null;
        k.massAus();
        k.fangAus();
        k.plane();
      }
    },
    verwerfen() { if (kRef) zuruecksetzen(kRef); },
  };

  /// Punkte vor dem Zeiger: bei einem gezogenen Paar gehört der Druckpunkt schon dazu
  function vorher() {
    if (druck && druck.weit && ziehenBei(druck.i)) return punkte.concat([druck.p]);
    return punkte;
  }

  function ermittle(e, k, vor) {
    if (kante) {
      const p = kante.projiziere(e.x, e.y, k.einstellungen.mmFang);
      return { p, info: { art: 'kante', objekte: [] } };
    }
    const zusatz = cfg.fangOpt ? cfg.fangOpt(vor, k) || {} : {};
    const opt = { ...zusatz };
    if (vor.length && opt.von === undefined) opt.von = vor[vor.length - 1];
    if (opt.von === null) delete opt.von;
    const f = k.fang(e, opt);
    const st = polarStand(vor, k);
    if (st) {
      kRef = k;
      const roh = [f.x, f.y];
      if (k.polar.gebunden()) {
        const p = k.polar.wendeAn(st.von, roh, st.opt);
        k.fangAus();
        k.polar.verfolge(polarApi, st.von, p, { ...st.opt, roh });
        return { p, info: POLAR_INFO };
      }
      k.polar.verfolge(polarApi, st.von, roh, { ...st.opt, roh });
    }
    return { p: [f.x, f.y], info: f };
  }

  function nachfuehren(e, k) {
    letztesE = e;
    const vor = vorher();
    zeiger = ermittle(e, k, vor);
    if (cfg.verfolge) cfg.verfolge(vor, zeiger.p, k);
    const m = cfg.mass && vor.length ? cfg.mass(vor, zeiger.p, e, k, zeiger.info, infos) : null;
    if (m) k.zeigeMass(m, zeiger.p[0], zeiger.p[1]);
    else k.massAus();
    k.plane();
  }

  function zuruecksetzen(k) {
    punkte = [];
    infos = [];
    zeiger = null;
    druck = null;
    kante = null;
    if (k) {
      if (k.fangAus) k.fangAus();
      if (k.massAus) k.massAus();
      if (k.polar) k.polar.ende(polarApi);
      k.plane();
    }
    if (cfg.zurueck) cfg.zurueck(k);
  }

  function abschliessen(objekte, k) {
    zuruecksetzen(k);
    if (objekte && objekte.length) fuegeEin(k, objekte);
  }

  /// setzt einen Punkt; true, wenn die Konstruktion damit fertig (oder verworfen) ist
  function setze(p, info, e, k) {
    const letzter = punkte[punkte.length - 1];
    if (letzter && gleicherPunkt(letzter, p, tol(k))) return false;   // doppelt (Doppeltipp, Ziehen zurück zum Start)
    punkte.push([p[0], p[1]]);
    infos.push(info);
    if (cfg.nachPunkt) {
      const r = cfg.nachPunkt(punkte, infos, e, k);
      if (Array.isArray(r)) { abschliessen(r, k); return true; }
      if (r === 'fertig') { abschliessen(cfg.fertig(punkte, infos, e, k), k); return true; }
      if (r === 'verwerfen') { zuruecksetzen(k); return true; }
    }
    if (punkte.length >= anzahl) {
      abschliessen(cfg.fertig(punkte, infos, e, k), k);
      return true;
    }
    if (cfg.geaendert) cfg.geaendert(k);
    // eingetippte Länge und Winkel gelten für einen Punkt (wie im CAD); der nächste ist wieder frei
    if (cfg.polar && k.polar && k.polar.gebunden()) k.polar.leere();
    // die Polar-Eingabe kennt jetzt den Punkt, von dem aus gemessen wird (auch ohne Zeigerbewegung, z. B. am Finger)
    const st = polarStand(punkte, k);
    if (st) { kRef = k; k.polar.verfolge(polarApi, st.von, null, st.opt); }
    return false;
  }

  return {
    beginn(e, k) {
      if (punkte.length === 0 && cfg.kante && k.kante) kante = k.kante(e);
      const vor = punkte;
      const z = ermittle(e, k, vor);
      druck = { sx: e.sx, sy: e.sy, weit: false, i: punkte.length, p: z.p, info: z.info };
      zeiger = z;
      letztesE = e;
      if (cfg.verfolge) cfg.verfolge(vor, z.p, k);
      const m = cfg.mass && vor.length ? cfg.mass(vor, z.p, e, k, z.info, infos) : null;
      if (m) k.zeigeMass(m, z.p[0], z.p[1]);
      k.plane();
    },

    zug(e, k) {
      if (!druck) return;
      if (!druck.weit && Math.hypot(e.sx - druck.sx, e.sy - druck.sy) > TIPP_PX) druck.weit = true;
      nachfuehren(e, k);
    },

    ende(e, k) {
      if (!druck) return;
      if (!druck.weit && Math.hypot(e.sx - druck.sx, e.sy - druck.sy) > TIPP_PX) druck.weit = true;
      nachfuehren(e, k);
      const d = druck;
      const z = zeiger;
      druck = null;
      if (d.weit && ziehenBei(d.i)) {
        if (setze(d.p, d.info, e, k)) return;
      }
      if (setze(z.p, z.info, e, k)) return;
      if (punkte.length === 0) kante = null;
      k.fangAus();
      k.plane();
    },

    schweben(e, k) {
      if (druck) return;
      if (!punkte.length) {
        // vor dem ersten Punkt nur die Fang-Markierung zeigen
        const zusatz = cfg.fangOpt ? cfg.fangOpt([], k) || {} : {};
        k.fang(e, zusatz);
        zeiger = null;
        return;
      }
      nachfuehren(e, k);
    },

    abbruch(k) {
      if (druck && druck.i > 0) {
        // nur den laufenden Druck zurücknehmen
        druck = null;
        zeiger = null;
        k.massAus();
        k.fangAus();
        k.plane();
        return;
      }
      zuruecksetzen(k);
    },

    zuruecksetzen,

    offen: () => punkte.length > 0 || !!druck,

    /// Konstruktion von außen beenden (Doppeltipp, Knopf „Fertig“)
    beende(k, e = letztesE) {
      if (!punkte.length) return;
      abschliessen(cfg.fertig(punkte, infos, e, k), k);
    },

    /// gesetzte Punkte (nur lesen)
    gesetzt: () => punkte,

    zeichneAktiv(ctx, u, k) {
      const vor = vorher();
      if (!vor.length && !druck) return;
      u.inWelt(ctx);
      const zp = zeiger ? zeiger.p : null;
      if (cfg.vorschau && vor.length) cfg.vorschau(ctx, u, vor, zp, letztesE, k, zeiger ? zeiger.info : null, infos);
      markiere(ctx, u, druck && !druck.weit && !vor.length ? [druck.p] : vor);
    },
  };
}

// ---------- Werkzeug Punkt ----------

const PUNKT_STIL = { farbe: 'tinte', staerke: 0.5, art: 'voll', form: 'kreuz', benennen: true };

/// Form neuer Punkte (Einstellung des Werkzeugs Punkt) – auch für Endpunkte und Mittelpunkte anderer Werkzeuge
export function punktForm(k) {
  return k.stil('punkt', PUNKT_STIL).form || 'kreuz';
}

function punktWerkzeug() {
  let vorschau = null;     // { p, aufPunkt }
  let druck = false;

  function ermittle(e, k) {
    const f = k.fang(e);
    // ein schon vorhandener Punkt an dieser Stelle wird nicht gedoppelt
    const p = [f.x, f.y];
    return { p, aufPunkt: fehlendePunkte(k.seite().objekte, [p]).length === 0 };
  }

  function leeren(k) {
    druck = false;
    vorschau = null;
    if (k) { k.fangAus(); k.plane(); }
  }

  return {
    beginn(e, k) {
      druck = true;
      vorschau = ermittle(e, k);
      k.plane();
    },
    zug(e, k) {
      if (!druck) return;
      vorschau = ermittle(e, k);
      k.plane();
    },
    ende(e, k) {
      if (!druck) return;
      const v = ermittle(e, k);
      leeren(k);
      if (v.aufPunkt) return;
      const st = k.stil('punkt', PUNKT_STIL);
      const name = st.benennen !== false ? naechsterPunktName(k.seite().objekte) : null;
      fuegeEin(k, [neuerPunkt(v.p, objektStil(st), st.form || 'kreuz', name)]);
    },
    schweben(e, k) {
      if (!druck) k.fang(e);
    },
    abbruch: leeren,
    zuruecksetzen: leeren,
    offen: () => false,
    zeichneAktiv(ctx, u, k) {
      if (!vorschau || vorschau.aufPunkt) return;
      u.inWelt(ctx);
      const st = k.stil('punkt', PUNKT_STIL);
      ctx.globalAlpha *= 0.6;
      zeichnePunkt(ctx, { x: vorschau.p[0], y: vorschau.p[1], form: st.form || 'kreuz', stil: objektStil(st) }, u);
    },
  };
}

konstruktionsWerkzeug({
  id: 'punkt',
  optionen: ['farbe', 'staerke'],
  stil: PUNKT_STIL,
  eigeneOptionen: () => [
    {
      art: 'wahl', id: 'form', text: 'konstruieren.form',
      werte: [{ wert: 'kreuz', text: 'konstruieren.form.kreuz' }, { wert: 'punkt', text: 'konstruieren.form.punkt' }],
      lies: (k) => k.stil('punkt', PUNKT_STIL).form || 'kreuz',
      setze: (k, w) => k.setzeStil('punkt', { form: w }),
    },
    {
      art: 'schalter', id: 'benennen', text: 'konstruieren.benennen',
      lies: (k) => k.stil('punkt', PUNKT_STIL).benennen !== false,
      setze: (k, w) => k.setzeStil('punkt', { benennen: !!w }),
    },
  ],
  ...punktWerkzeug(),
});
