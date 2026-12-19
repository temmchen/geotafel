// einstellungen.js – Fenster „Einstellungen“: Sprache, Darstellung, Eingabe, neue Seiten, Echtgröße kalibrieren.
// Öffnet und schließt sich beim Ereignis 'einstellungen-oeffnen'; jede Änderung über k.setzeEinstellung,
// die Anzeige folgt dem Ereignis 'einstellungen'.
import { fenster } from '../oberflaeche/fenster.js';
import { symbol } from '../oberflaeche/symbole.js';
import { setzeSprache, sprache, uebersetze } from '../i18n.js';
import { zahl } from '../kern/zahlformat.js';
import { PX_PRO_MM } from '../ansicht/kamera.js';
import { TAFELN, TAFEL_NAMEN } from '../ansicht/stile.js';
import * as raster from '../ansicht/raster.js';

const KAL_MIN = 0.5, KAL_MAX = 12, KAL_SCHRITT = 0.01;   // Pixel je mm
let laufendeId = 0;

/// Kennungen der Papierarten (raster.js liefert PAPIERE als Liste oder Verzeichnis)
function papiere() {
  const p = raster.PAPIERE;
  if (Array.isArray(p)) return p.map((x) => (typeof x === 'string' ? x : x.id));
  if (p && typeof p === 'object') return Object.keys(p);
  return ['leer', 'karo5', 'kaestchen10'];
}

export function einrichten(k) {
  const aktualisierer = [];
  const inhalt = document.createElement('div');
  inhalt.className = 'einst';

  const f = fenster({ id: 'einstellungen', titel: 'einst.titel', inhalt, breite: 420, hoehe: 600, klasse: 'fenster-einstellungen' });

  const wert = (name) => k.einstellungen[name];
  const setze = (name, v) => k.setzeEinstellung(name, v);

  // MARK: Bausteine

  function abschnitt(schluessel) {
    const s = document.createElement('section');
    s.className = 'einst-abschnitt';
    const h = document.createElement('h3');
    h.className = 'einst-ueberschrift';
    h.dataset.t = schluessel;
    s.append(h);
    inhalt.append(s);
    return s;
  }

  function beschriftung(schluessel, hinweis) {
    const l = document.createElement('div');
    l.className = 'einst-beschriftung';
    const s = document.createElement('span');
    s.id = 'einst-' + (++laufendeId);
    s.dataset.t = schluessel;
    l.append(s);
    if (hinweis) {
      const h = document.createElement('small');
      h.className = 'einst-hinweis';
      h.dataset.t = hinweis;
      l.append(h);
    }
    return [l, s.id];
  }

  function zeile(ziel, schluessel, steuer, hinweis, breit = false) {
    const z = document.createElement('div');
    z.className = 'einst-zeile' + (breit ? ' breit' : '');
    const [l, id] = beschriftung(schluessel, hinweis);
    // beim Regler gilt die Beschriftung dem Schieber selbst
    (steuer.querySelector('input[type=range]') || steuer).setAttribute('aria-labelledby', id);
    z.append(l, steuer);
    ziel.append(z);
    return z;
  }

  /// Segmentwahl: werte = [{ wert, text (Schlüssel), farbe? }]
  function segment(werte, lies, waehle) {
    const g = document.createElement('div');
    g.className = 'segment';
    g.setAttribute('role', 'radiogroup');
    const knoepfe = werte.map((w) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.className = 'segment-knopf';
      if (w.farbe) {
        const p = document.createElement('span');
        p.className = 'segment-farbe';
        p.style.background = w.farbe;
        p.setAttribute('aria-hidden', 'true');
        b.append(p);
      }
      const s = document.createElement('span');
      s.dataset.t = w.text;
      b.append(s);
      b.addEventListener('click', () => waehle(w.wert));
      g.append(b);
      return b;
    });
    // Pfeiltasten wählen den Nachbarn (wie eine Optionsgruppe)
    g.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const i = knoepfe.indexOf(document.activeElement);
      const n = (Math.max(0, i) + d + knoepfe.length) % knoepfe.length;
      knoepfe[n].focus();
      waehle(werte[n].wert);
    });
    aktualisierer.push(() => {
      const jetzt = lies();
      knoepfe.forEach((b, i) => {
        const an = werte[i].wert === jetzt;
        b.setAttribute('aria-checked', String(an));
        b.tabIndex = an ? 0 : -1;
      });
      if (!knoepfe.some((b) => b.tabIndex === 0) && knoepfe[0]) knoepfe[0].tabIndex = 0;
    });
    return g;
  }

  /// Segmentwahl für eine Einstellung; Texte unter prefix + Wert
  function wahl(name, werte, prefix) {
    return segment(werte.map((w) => ({ wert: w, text: prefix + w })), () => wert(name), (w) => setze(name, w));
  }

  function schalter(name) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'umschalter';
    b.setAttribute('role', 'switch');
    b.innerHTML = '<span class="umschalter-knopf" aria-hidden="true"></span>';
    b.addEventListener('click', () => setze(name, !wert(name)));
    aktualisierer.push(() => b.setAttribute('aria-checked', String(!!wert(name))));
    return b;
  }

  function regler(name, min, max, schritt, anzeige) {
    const box = document.createElement('div');
    box.className = 'regler';
    const r = document.createElement('input');
    r.type = 'range';
    r.min = min; r.max = max; r.step = schritt;
    const out = document.createElement('output');
    out.className = 'regler-wert';
    r.addEventListener('input', () => setze(name, Number(r.value)));
    box.append(r, out);
    aktualisierer.push(() => {
      const v = Number(wert(name));
      if (document.activeElement !== r || Number(r.value) !== v) r.value = String(v);
      out.textContent = anzeige(v);
      r.setAttribute('aria-valuetext', anzeige(v));
    });
    return box;
  }

  // MARK: Sprache

  {
    const s = abschnitt('einst.abschnitt.sprache');
    zeile(s, 'einst.sprache', segment(
      ['de', 'fr', 'en'].map((w) => ({ wert: w, text: 'einst.sprache.' + w })),
      () => wert('sprache') || sprache(),
      (w) => { setze('sprache', w); setzeSprache(w); },
    ));
  }

  // MARK: Darstellung

  {
    const s = abschnitt('einst.abschnitt.darstellung');
    zeile(s, 'einst.thema', wahl('thema', ['system', 'hell', 'dunkel'], 'einst.thema.'), null, true);
    zeile(s, 'einst.leiste', wahl('leiste', ['oben', 'unten', 'links', 'rechts'], 'einst.leiste.'), null, true);
    zeile(s, 'einst.ansicht', segment(
      [{ wert: true, text: 'einst.ansicht.einfach' }, { wert: false, text: 'einst.ansicht.voll' }],
      () => !!wert('einfach'),
      (w) => setze('einfach', w),
    ));
    zeile(s, 'einst.beamer', schalter('beamer'), 'einst.beamer.hinweis');
    zeile(s, 'einst.palette', wahl('palette', ['standard', 'farbenblind'], 'einst.palette.'));
  }

  // MARK: Eingabe

  {
    const s = abschnitt('einst.abschnitt.eingabe');
    zeile(s, 'einst.nurStift', schalter('nurStift'), 'einst.nurStift.hinweis');
    zeile(s, 'einst.handballen', schalter('handballen'));
    zeile(s, 'einst.glaettung', regler('glaettung', 0, 1, 0.05, (v) => zahl(v, 2)));
    zeile(s, 'zeichnen.formerkennung', schalter('formerkennung'), 'zeichnen.formerkennung.hinweis');
    zeile(s, 'einst.fangRadius', regler('fangRadius', 6, 30, 1, (v) => zahl(v, 0) + ' px'));
    zeile(s, 'einst.rasterFang', schalter('rasterFang'));
    zeile(s, 'einst.rasterImmer', schalter('rasterImmer'));
    zeile(s, 'einst.winkelFang', schalter('winkelFang'));
    zeile(s, 'einst.objektFang', schalter('objektFang'), 'einst.objektFang.hinweis');
    zeile(s, 'instrumente.einstellung.mmFang', schalter('mmFang'));
    zeile(s, 'instrumente.einstellung.drehRasten', schalter('drehRasten'));
    zeile(s, 'instrumente.einstellung.groesse', wahl('instrumentGroesse', ['normal', 'gross'], 'instrumente.einstellung.'), null, true);
  }

  // MARK: Neue Seiten

  {
    const s = abschnitt('einst.abschnitt.seiten');
    zeile(s, 'einst.startLeer', schalter('startLeer'), 'einst.startLeer.hinweis');
    zeile(s, 'einst.papier', segment(
      papiere().map((p) => ({ wert: p, text: 'papier.' + p })),
      () => wert('papier'),
      (w) => setze('papier', w),
    ), null, true);
    zeile(s, 'einst.tafel', segment(
      TAFEL_NAMEN.map((n) => ({ wert: n, text: 'tafel.' + n, farbe: TAFELN[n].grund })),
      () => wert('tafel'),
      (w) => setze('tafel', w),
    ), null, true);
  }

  // MARK: Echtgröße kalibrieren

  const kal = {};
  {
    const s = abschnitt('einst.abschnitt.kalibrieren');
    kal.text = document.createElement('p');
    kal.text.className = 'einst-text';
    kal.buehne = document.createElement('div');
    kal.buehne.className = 'kal-buehne';
    kal.strecke = document.createElement('div');
    kal.strecke.className = 'kal-strecke';
    kal.strecke.setAttribute('aria-hidden', 'true');
    kal.buehne.append(kal.strecke);

    const reihe = document.createElement('div');
    reihe.className = 'kal-reihe';
    const knopf = (sym, schluessel, richtung) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'knopf klein';
      b.innerHTML = symbol(sym) + '<span class="beschriftung" data-t="' + schluessel + '"></span>';
      b.dataset.tTitel = schluessel;
      // gedrückt halten wiederholt den Schritt
      let uhr = 0;
      const halt = () => { clearTimeout(uhr); uhr = 0; };
      const schritt = () => stelle(aktuellerFaktor() + richtung * KAL_SCHRITT);
      b.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        schritt();
        const weiter = (pause) => { uhr = setTimeout(() => { schritt(); weiter(60); }, pause); };
        weiter(450);
      });
      for (const art of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(art, halt);
      b.addEventListener('click', (e) => { if (e.detail === 0) schritt(); });   // Tastatur
      return b;
    };
    kal.minus = knopf('minus', 'einst.kal.kuerzer', -1);
    kal.plus = knopf('plus', 'einst.kal.laenger', 1);
    kal.regler = document.createElement('input');
    kal.regler.type = 'range';
    kal.regler.min = KAL_MIN; kal.regler.max = KAL_MAX; kal.regler.step = KAL_SCHRITT;
    kal.regler.dataset.tTitel = 'einst.kal.laenge';
    kal.regler.addEventListener('input', () => stelle(Number(kal.regler.value)));
    reihe.append(kal.minus, kal.regler, kal.plus);

    kal.wert = document.createElement('p');
    kal.wert.className = 'einst-hinweis kal-wert';
    kal.wert.setAttribute('aria-live', 'polite');

    const zurueck = document.createElement('button');
    zurueck.type = 'button';
    zurueck.className = 'knopf';
    zurueck.innerHTML = symbol('papierkorb') + '<span data-t="einst.kal.zuruecksetzen"></span>';
    zurueck.addEventListener('click', () => setze('pxProMm', null));

    s.append(kal.text, kal.buehne, reihe, kal.wert, zurueck);
  }

  function aktuellerFaktor() { return wert('pxProMm') || PX_PRO_MM; }

  function stelle(v) {
    const r = Math.round(Math.max(KAL_MIN, Math.min(KAL_MAX, v)) * 1000) / 1000;
    setze('pxProMm', r);
  }

  /// Strecke 10 cm; passt sie nicht in die Breite (Handy), 5 cm bzw. 2 cm
  function zeichneKalibrierung() {
    const p = aktuellerFaktor();
    const frei = Math.max(0, kal.buehne.clientWidth - 16);
    let mm = 100;
    if (frei > 0) for (const m of [100, 50, 20]) { mm = m; if (p * m <= frei) break; }
    kal.strecke.style.width = (p * mm) + 'px';
    kal.text.textContent = k.t('einst.kal.text', zahl(mm / 10, 0));
    if (document.activeElement !== kal.regler) kal.regler.value = String(p);
    kal.regler.setAttribute('aria-valuetext', zahl(p * mm, 0) + ' px');
    kal.wert.textContent = wert('pxProMm')
      ? k.t('einst.kal.wert', zahl(p, 3), zahl(p * 25.4, 0))
      : k.t('einst.kal.standard');
  }
  aktualisierer.push(zeichneKalibrierung);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (f.offen) zeichneKalibrierung(); }).observe(kal.buehne);

  // MARK: Ereignisse

  const aktualisiere = () => { uebersetze(inhalt); for (const fn of aktualisierer) fn(); };
  k.an('einstellungen', () => aktualisiere());
  k.an('sprache', () => aktualisiere());
  k.an('einstellungen-oeffnen', () => {
    f.umschalten();
    if (f.offen) aktualisiere();
  });
  aktualisiere();
  return f;
}
