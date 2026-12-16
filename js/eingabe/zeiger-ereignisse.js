// zeiger-ereignisse.js – Eingabe mit Stift, Finger und Maus (Pointer Events) und die Verteilung der Gesten:
//   ein Zeiger            → Vorrang-Griffe (Instrumente), sonst das aktive Werkzeug
//   zwei Finger           → Tafel verschieben und zoomen (auf einem Instrument: dessen Geste)
//   Leertaste/Mitteltaste → Tafel verschieben;  Mausrad → zoomen
//   langes Drücken, rechte Maustaste (am Mac auch ctrl + Klick) → Ereignis 'kontextmenue'; mit dem Stift langes
//   Halten bei Auswahl, Bemaßung, Text, Formel, Zeiger, Vektor, Punkt (nicht beim Zeichnen) und das Drücken am
//   Apple Pencil Pro (die App ruft window.geotafelStiftMenue(x, y) auf)
//   Doppeltipp            → Ereignis 'doppeltipp'
// Ereignis für Werkzeuge: { id, art: 'stift'|'finger'|'maus', sx, sy (Bildschirm), x, y (Welt, mm), druck, t,
//   umschalt, alt, strg, gross (große Kontaktfläche), punkte: [{ x, y, druck, t }] (alle Zwischenpunkte) }
// Vorrang-Griff: Funktion (e, k) → null oder { zug(e), ende(e), abbruch(), geste?({ dx, dy, drehung, faktor, sx, sy }) }

const LANG_MS = 550;
const LANG_STIFT_MS = 700;   // Stift: etwas länger, damit ruhiges Ansetzen kein Menü öffnet
// Werkzeuge, bei denen langes Halten mit dem Stift das Kontextmenü öffnet (beim Zeichnen bleibt der Stift ruhig)
const STIFT_LANG = new Set(['auswahl', 'masse', 'text', 'formel', 'zeiger', 'vektor', 'punkt']);
const TIPP_PX = 8;
const DOPPEL_MS = 320;
// Kontaktfläche (Breite/Höhe des Zeigers in CSS-Pixeln), ab der eine Berührung als Handballen gilt. Ein Finger meldet
// am echten iPhone/iPad oft 40–70 px (im Simulator und in Tests nur 1 px) – daher großzügig.
const HANDBALLEN_PX = 80;
// am Mac ist ctrl + Klick der Zweitklick (das System meldet ihn als linke Taste mit ctrl)
const APPLE = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');

export class Eingabe {
  /// k: { kamera, zeichner, einstellungen, werkzeug: () → aktives Werkzeug, kontext: Kontext für Werkzeuge, melde }
  constructor(el, k) {
    this.el = el;
    this.k = k;
    this.vorrang = [];
    this.zeiger = new Map();
    this.modus = null;         // null | 'werkzeug' | 'griff' | 'schieben' | 'zwei' | 'griff2' | 'rest'
    this.haupt = null;
    this.griff = null;
    this.leertaste = false;
    this.stiftGesehen = false;
    this.langTimer = 0;
    this.letzterStift = null;  // letzte Lage des Stifts (schwebend oder aufgesetzt), Fensterkoordinaten
    this.letzterTipp = null;
    this.zwei = null;

    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', (e) => this.runter(e));
    el.addEventListener('pointermove', (e) => this.bewegt(e));
    el.addEventListener('pointerup', (e) => this.hoch(e, false));
    el.addEventListener('pointercancel', (e) => this.hoch(e, true));
    el.addEventListener('wheel', (e) => this.rad(e), { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // Drücken am Apple Pencil Pro (die App meldet es): Kontextmenü wie mit der rechten Maustaste
    if (typeof window !== 'undefined') window.geotafelStiftMenue = (cx, cy) => this.stiftMenue(cx, cy);
    // Safari am Mac: Zoomgeste des Trackpads
    el.addEventListener('gesturestart', (e) => { e.preventDefault(); this.gesteZ = 1; });
    el.addEventListener('gesturechange', (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      k.kamera.zoome(e.scale / (this.gesteZ || 1), e.clientX - r.left, e.clientY - r.top);
      this.gesteZ = e.scale;
    });
    el.addEventListener('gestureend', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !istEingabefeld(e.target) && !istKnopf(e.target)) { this.leertaste = true; if (!e.repeat) el.classList.add('schieben'); e.preventDefault(); }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') { this.leertaste = false; el.classList.remove('schieben'); }
    });
    window.addEventListener('blur', () => { this.leertaste = false; el.classList.remove('schieben'); });
  }

  ort(pe) {
    const r = this.el.getBoundingClientRect();
    return [pe.clientX - r.left, pe.clientY - r.top];
  }

  baue(pe, mitZwischenpunkten) {
    const [sx, sy] = this.ort(pe);
    const c = this.k.kamera;
    const [x, y] = c.zuWelt(sx, sy);
    const art = pe.pointerType === 'pen' ? 'stift' : (pe.pointerType === 'touch' ? 'finger' : 'maus');
    const e = {
      id: pe.pointerId, art, sx, sy, x, y,
      druck: typeof pe.pressure === 'number' ? pe.pressure : 0.5,
      t: pe.timeStamp,
      umschalt: pe.shiftKey, alt: pe.altKey, strg: pe.ctrlKey || pe.metaKey,
      gross: art === 'finger' && Math.max(pe.width || 0, pe.height || 0) > HANDBALLEN_PX,
      taste: pe.button,
      punkte: null,
    };
    let liste = null;
    if (mitZwischenpunkten && pe.getCoalescedEvents) {
      const roh = pe.getCoalescedEvents();
      if (roh && roh.length > 1) {
        const r = this.el.getBoundingClientRect();
        liste = roh.map((q) => {
          const [wx, wy] = c.zuWelt(q.clientX - r.left, q.clientY - r.top);
          return { x: wx, y: wy, druck: typeof q.pressure === 'number' ? q.pressure : 0.5, t: q.timeStamp };
        });
      }
    }
    e.punkte = liste || [{ x, y, druck: e.druck, t: e.t }];
    return e;
  }

  runter(pe) {
    if (pe.pointerType === 'pen') { this.stiftGesehen = true; this.letzterStift = [pe.clientX, pe.clientY]; }
    const e = this.baue(pe, false);
    try { this.el.setPointerCapture(pe.pointerId); } catch (err) { /* Zeiger schon weg */ }
    const z = { id: e.id, art: e.art, sx: e.sx, sy: e.sy, x0: e.sx, y0: e.sy, t0: e.t, bewegt: false };
    const k = this.k;
    const w = k.werkzeug();

    if (this.modus === null) {
      // rechte Maustaste (am Mac auch ctrl + Klick) → Kontextmenü
      if (e.art === 'maus' && (pe.button === 2 || (APPLE && pe.button === 0 && pe.ctrlKey && !pe.metaKey))) { k.melde('kontextmenue', e); return; }
      // Handballen
      // Handballen nur verwerfen, wenn mit dem Stift gearbeitet wird (sonst zeichnet der Finger, z. B. am iPhone)
      if (e.gross && this.stiftGesehen && k.einstellungen.handballen && !(w && w.handflaeche && k.einstellungen.wischRadierer)) return;
      this.zeiger.set(e.id, z);
      this.haupt = e.id;
      if ((e.art === 'maus' && (pe.button === 1 || this.leertaste)) || (this.leertaste && e.art !== 'maus')) {
        this.modus = 'schieben';
        return;
      }
      for (const v of this.vorrang) {
        const g = v(e, k.kontext);
        if (g) { this.modus = 'griff'; this.griff = g; return; }
      }
      if ((w && w.id === 'hand') || (e.art === 'finger' && k.einstellungen.nurStift)) {
        this.modus = 'schieben';
        if (e.art === 'finger') this.langStart(e);
        return;
      }
      this.modus = 'werkzeug';
      if (w && w.beginn) w.beginn(e, k.kontext);
      this.langStart(e);
      return;
    }

    // weiterer Zeiger
    const h = this.zeiger.get(this.haupt);
    if (e.art !== 'finger' || !h || h.art !== 'finger' || this.zeiger.size !== 1) return;
    clearTimeout(this.langTimer);
    if (this.modus === 'griff' && this.griff && this.griff.geste) {
      this.zeiger.set(e.id, z);
      this.modus = 'griff2';
    } else if (this.modus === 'werkzeug' || this.modus === 'schieben' || this.modus === 'griff') {
      if (this.modus === 'werkzeug' && w && w.abbruch) w.abbruch(k.kontext);
      if (this.modus === 'griff' && this.griff && this.griff.abbruch) this.griff.abbruch();
      this.zeiger.set(e.id, z);
      this.modus = 'zwei';
    } else return;
    this.zwei = this.zweiStand();
  }

  zweiStand() {
    const [a, b] = Array.from(this.zeiger.values());
    return {
      mx: (a.sx + b.sx) / 2, my: (a.sy + b.sy) / 2,
      d: Math.max(1, Math.hypot(b.sx - a.sx, b.sy - a.sy)),
      w: Math.atan2(b.sy - a.sy, b.sx - a.sx),
    };
  }

  /// Kontextmenü an einer Stelle des Fensters (Drücken am Apple Pencil Pro); ohne Lage an der letzten Stiftlage.
  /// Ein laufender Zug wird abgebrochen. Liefert true, wenn das Menü geöffnet wurde.
  stiftMenue(cx, cy) {
    const p = Number.isFinite(cx) && Number.isFinite(cy) ? [cx, cy] : this.letzterStift;
    if (!p) return false;
    const r = this.el.getBoundingClientRect();
    if (p[0] < r.left || p[0] > r.right || p[1] < r.top || p[1] > r.bottom) return false;
    const k = this.k, w = k.werkzeug();
    clearTimeout(this.langTimer);
    if (this.modus === 'werkzeug' && w && w.abbruch) w.abbruch(k.kontext);
    if (this.modus === 'griff' && this.griff && this.griff.abbruch) this.griff.abbruch();
    if (this.modus !== null) this.modus = 'rest';
    const e = this.baue({ clientX: p[0], clientY: p[1], pointerType: 'pen', pointerId: -1, pressure: 0, timeStamp: performance.now(), button: 0 }, false);
    k.melde('kontextmenue', e);
    return true;
  }

  langStart(e) {
    clearTimeout(this.langTimer);
    const stift = e.art === 'stift';
    if (stift) {
      const w0 = this.k.werkzeug();
      if (!w0 || !STIFT_LANG.has(w0.id)) return;
    }
    this.langTimer = setTimeout(() => {
      const z = this.zeiger.get(e.id);
      if (!z || z.bewegt || this.zeiger.size !== 1) return;
      const k = this.k, w = k.werkzeug();
      if (w && w.langDruck === false) return;
      if (this.modus === 'werkzeug' && w && w.abbruch) w.abbruch(k.kontext);
      if (this.modus === 'griff' && this.griff && this.griff.abbruch) this.griff.abbruch();
      this.modus = 'rest';
      k.melde('kontextmenue', e);
    }, stift ? LANG_STIFT_MS : LANG_MS);
  }

  bewegt(pe) {
    if (pe.pointerType === 'pen') this.letzterStift = [pe.clientX, pe.clientY];
    const z = this.zeiger.get(pe.pointerId);
    const k = this.k;
    if (!z) {
      // Schweben ohne Druck (Maus, Stift): Vorschau des Werkzeugs
      if (this.modus === null && pe.pointerType !== 'touch') {
        const w = k.werkzeug();
        if (w && w.schweben) w.schweben(this.baue(pe, false), k.kontext);
      }
      return;
    }
    const [sx, sy] = this.ort(pe);
    const dx = sx - z.sx, dy = sy - z.sy;
    z.sx = sx;
    z.sy = sy;
    if (!z.bewegt && Math.hypot(sx - z.x0, sy - z.y0) > TIPP_PX) { z.bewegt = true; clearTimeout(this.langTimer); }

    if (this.modus === 'zwei' || this.modus === 'griff2') {
      if (this.zeiger.size < 2) return;
      const alt = this.zwei, neu = this.zweiStand();
      this.zwei = neu;
      let drehung = neu.w - alt.w;
      if (drehung > Math.PI) drehung -= 2 * Math.PI;
      if (drehung < -Math.PI) drehung += 2 * Math.PI;
      if (this.modus === 'griff2') {
        this.griff.geste({ dx: neu.mx - alt.mx, dy: neu.my - alt.my, drehung, faktor: neu.d / alt.d, sx: neu.mx, sy: neu.my });
      } else {
        k.kamera.verschiebe(neu.mx - alt.mx, neu.my - alt.my);
        k.kamera.zoome(neu.d / alt.d, neu.mx, neu.my);
      }
      return;
    }
    if (pe.pointerId !== this.haupt) return;
    if (this.modus === 'schieben') { k.kamera.verschiebe(dx, dy); return; }
    if (this.modus === 'griff') { this.griff.zug(this.baue(pe, true)); return; }
    if (this.modus === 'werkzeug') {
      const w = k.werkzeug();
      if (w && w.zug) w.zug(this.baue(pe, true), k.kontext);
    }
  }

  hoch(pe, abgebrochen) {
    const z = this.zeiger.get(pe.pointerId);
    if (!z) return;
    this.zeiger.delete(pe.pointerId);
    clearTimeout(this.langTimer);
    const k = this.k;
    const e = this.baue(pe, false);
    if (pe.pointerId === this.haupt && (this.modus === 'werkzeug' || this.modus === 'griff')) {
      const w = k.werkzeug();
      if (this.modus === 'griff') {
        if (abgebrochen) { if (this.griff.abbruch) this.griff.abbruch(); } else if (this.griff.ende) this.griff.ende(e);
      } else if (w) {
        if (abgebrochen) { if (w.abbruch) w.abbruch(k.kontext); } else if (w.ende) w.ende(e, k.kontext);
      }
      // ein Tipp auf einen Griff gehört dem Griff: weder Werkzeug-Tipp noch Doppeltipp
      if (!abgebrochen && !z.bewegt && e.t - z.t0 < LANG_MS && this.modus !== 'griff') this.tipp(e, w);
    } else if (pe.pointerId === this.haupt && this.modus === 'schieben' && !z.bewegt && !abgebrochen) {
      this.tipp(e, null);
    }
    if (this.modus === 'griff2' && this.griff && this.griff.ende) this.griff.ende(e);
    if (this.zeiger.size === 0) { this.modus = null; this.haupt = null; this.griff = null; this.zwei = null; }
    else this.modus = 'rest';
  }

  tipp(e, w) {
    const k = this.k;
    const l = this.letzterTipp;
    if (l && e.t - l.t < DOPPEL_MS && Math.hypot(e.sx - l.sx, e.sy - l.sy) < 24) {
      this.letzterTipp = null;
      k.melde('doppeltipp', e);
      return;
    }
    this.letzterTipp = { t: e.t, sx: e.sx, sy: e.sy };
    if (w && w.tipp) w.tipp(e, k.kontext);
  }

  rad(we) {
    we.preventDefault();
    const [sx, sy] = this.ort(we);
    const c = this.k.kamera;
    if (we.ctrlKey || we.metaKey) { c.zoome(Math.exp(-we.deltaY * 0.01), sx, sy); return; }
    // Mausrad (große, ganzzahlige Schritte nur senkrecht) zoomt; das Trackpad verschiebt
    const mausrad = we.deltaMode === 1 || (we.deltaX === 0 && Math.abs(we.deltaY) >= 40 && Number.isInteger(we.deltaY));
    if (mausrad) {
      const d = we.deltaMode === 1 ? we.deltaY * 33 : we.deltaY;
      c.zoome(Math.exp(-d * 0.0015), sx, sy);
    } else {
      c.verschiebe(-we.deltaX, -we.deltaY);
    }
  }
}

export function istEingabefeld(el) {
  if (!el || !el.tagName) return false;
  const n = el.tagName;
  return n === 'INPUT' || n === 'TEXTAREA' || n === 'SELECT' || el.isContentEditable;
}

/// Knöpfe und Verweise lösen mit der Leertaste selbst aus
function istKnopf(el) {
  return !!(el && el.closest && el.closest('button, a, [role="button"], summary'));
}
