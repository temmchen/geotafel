// diagramm-eingabe.js – Einstellungsfenster eines Diagramms (öffnet sich nach dem Anlegen und beim Doppeltipp):
// Art (Linien, Säulen, Balken, Kreis), Achsen (Formelzeichen, Einheit, Bereich, Teilung, logarithmisch, rechte
// Achse), Quadranten, Gitter, Legende, Kurven und Daten (Sinusgrößen, Funktionen, Wertetabellen mit Einfügen aus
// Excel/Numbers/CSV und Ausgleichskurve, Kennlinien, Impulsdiagramm), Markierungen, Maßpfeile, Hilfslinien zu
// einem Punkt und schraffierte Flächen. Jede Änderung ist eine Operation 'aendern' (Rückgängig); Eingaben in
// dasselbe Feld werden zu einem Schritt zusammengefasst.
import { fenster } from '../oberflaeche/fenster.js';
import { freieFlaeche } from '../instrumente/platte.js';
import { grenzen } from '../modell/objekte.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import { t, sprache } from '../i18n.js';
import { zahl, liesZahl } from '../kern/zahlformat.js';
import { farbe as farbWert } from '../ansicht/stile.js';
import { liesTerm, uebersetze, AusdruckFehler } from '../kern/ausdruck.js';
import {
  achse, FARBEN, liesTabelle, punkteText, bereichFuerPunkte, regression, gleichungText, laeufeText, symbolLaeufe,
  schoenerBereich,
} from '../kern/diagramm.js';

const GRAD = Math.PI / 180;
const ARTEN = ['linie', 'saeulen', 'balken', 'kreis'];
const QUELL_ARTEN = ['sinus', 'funktion', 'werte', 'kennlinie', 'impuls'];

let k = null;
let fen = null;
let schutz = null;
let id = null;
let eigene = false;
let zeitTabelle = 0;

export const diagrammEingabeOffen = () => !!(fen && fen.offen);
export function schliesseDiagrammEingabe() { if (fen) fen.schliessen(); }

function obj() {
  if (!k || !id) return null;
  return k.seite().objekte.find((o) => o.id === id && o.typ === 'diagramm') || null;
}

function aendere(felder, kette = null) {
  const o = obj();
  if (!o) return;
  eigene = true;
  try { k.fuehreAus({ art: 'aendern', seite: k.seite().id, id: o.id, felder }, kette ? `diagramm-${o.id}-${kette}` : null); } finally { eigene = false; }
}

const klon = (v) => JSON.parse(JSON.stringify(v));

function setzeAchse(name, teil, kette) {
  const o = obj();
  aendere({ achsen: { ...o.achsen, [name]: { ...o.achsen[name], ...teil } } }, kette);
}

function setzeQuelle(i, teil, kette) {
  const o = obj();
  const quellen = o.quellen.map((q, j) => (j === i ? { ...q, ...teil } : q));
  aendere({ quellen }, kette);
}

function setzeMarken(teil, kette) {
  const o = obj();
  aendere({ markierungen: { ...(o.markierungen || {}), ...teil } }, kette);
}

// MARK: Bausteine

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}

function abschnitt(titel) {
  const a = el('div', 'einst-abschnitt');
  a.append(el('h3', 'einst-ueberschrift', t(titel)));
  return a;
}

function zeile(text, ...inhalt) {
  const z = el('label', 'einst-zeile gt-dg-zeile');
  if (text) z.append(el('span', 'einst-beschriftung', text));
  z.append(...inhalt);
  return z;
}

function knopf(text, fn, klasse = 'knopf klein') {
  const b = el('button', klasse, text);
  b.type = 'button';
  b.addEventListener('click', fn);
  return b;
}

function segment(werte, aktuell, setze, name) {
  const s = el('div', 'segment gt-dg-segment');
  s.setAttribute('role', 'radiogroup');
  if (name) s.dataset.name = name;
  for (const [w, text, farbe] of werte) {
    const b = el('button', 'segment-knopf');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(w === aktuell));
    b.dataset.wert = String(w);
    if (farbe) {
      const p = el('span', 'segment-farbe');
      p.style.background = farbe;
      b.append(p);
      b.setAttribute('aria-label', text);
      b.title = text;
    } else b.textContent = text;
    b.addEventListener('click', () => {
      for (const x of s.children) x.setAttribute('aria-checked', String(x === b));
      setze(w);
    });
    s.append(b);
  }
  return s;
}

function umschalter(an, setze, name) {
  const b = el('button', 'umschalter');
  b.type = 'button';
  b.setAttribute('role', 'switch');
  b.setAttribute('aria-checked', String(!!an));
  if (name) b.dataset.name = name;
  b.append(el('span', 'umschalter-knopf'));
  b.addEventListener('click', (e) => {
    e.preventDefault();
    const neu = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', String(neu));
    setze(neu);
  });
  return b;
}

/// Eingabefeld; art 'zahl' liest mit Komma oder Punkt (leer → null, wenn leerErlaubt)
function feld(wert, setze, { art = 'text', name = '', platz = '', leerErlaubt = false, breit = false } = {}) {
  const f = el('input', 'gt-dg-feld' + (breit ? ' breit' : ''));
  f.type = 'text';
  f.inputMode = art === 'zahl' ? 'decimal' : 'text';
  f.autocomplete = 'off';
  f.spellcheck = false;
  if (name) f.dataset.name = name;
  if (platz) f.placeholder = platz;
  f.value = wert === null || wert === undefined ? '' : (art === 'zahl' ? zahlFeld(wert) : String(wert));
  const uebernimm = () => {
    if (art !== 'zahl') { setze(f.value, name); return; }
    if (leerErlaubt && !f.value.trim()) { f.classList.remove('fehler'); setze(null, name); return; }
    const v = liesZahl(f.value);
    f.classList.toggle('fehler', !Number.isFinite(v));
    if (Number.isFinite(v)) setze(v, name);
  };
  f.addEventListener('change', uebernimm);
  f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); uebernimm(); } });
  return f;
}

const zahlFeld = (v) => (Number.isFinite(v) ? zahl(v, 6, { kuerzen: true }) : '');
const farbWerte = () => FARBEN.map((f) => [f, t('farbe.' + f), farbWert(f)]);

// MARK: Abschnitte

function abschnittArt(o) {
  const a = abschnitt('diagramm.art');
  a.append(segment(ARTEN.map((w) => [w, t('diagramm.art.' + w)]), o.art || 'linie', (w) => {
    const felder = { art: w };
    if (w !== 'linie' && !(o.daten && o.daten.length)) felder.daten = [{ name: 'A', wert: 40 }, { name: 'B', wert: 75 }, { name: 'C', wert: 55 }];
    aendere(felder);
    zeichne();
  }, 'art'));
  return a;
}

function achsenZeilen(a, name, ax) {
  a.append(el('div', 'gt-dg-unter', t('diagramm.achse.' + name)));
  const reihe = el('div', 'gt-dg-reihe');
  const k1 = (feldName) => `achse-${name}-${feldName}`;
  reihe.append(
    zeile(t('diagramm.formel'), feld(ax.formel, (v) => setzeAchse(name, { formel: v }, k1('formel')), { name: k1('formel') })),
    zeile(t('diagramm.einheit'), feld(ax.einheit, (v) => setzeAchse(name, { einheit: v }, k1('einheit')), { name: k1('einheit') })),
  );
  const reihe2 = el('div', 'gt-dg-reihe');
  reihe2.append(
    zeile(t('diagramm.von'), feld(ax.von, (v) => setzeAchse(name, { von: v }, k1('von')), { art: 'zahl', name: k1('von') })),
    zeile(t('diagramm.bis'), feld(ax.bis, (v) => setzeAchse(name, { bis: v }, k1('bis')), { art: 'zahl', name: k1('bis') })),
    zeile(t('diagramm.teilung'), feld(ax.teilung > 0 ? ax.teilung : null, (v) => setzeAchse(name, { teilung: v > 0 ? v : 0 }, k1('teilung')),
      { art: 'zahl', name: k1('teilung'), leerErlaubt: true, platz: t('diagramm.teilung.auto') })),
  );
  a.append(reihe, reihe2,
    zeile(t('diagramm.log'), umschalter(ax.log, (v) => {
      const teil = { log: v };
      if (v && !(ax.von > 0)) { teil.von = 1; teil.bis = Math.max(ax.bis, 1000); teil.teilung = 0; }
      setzeAchse(name, teil);
      if (teil.von !== undefined) zeichne();
    }, k1('log'))));
}

function abschnittAchsen(o) {
  const a = abschnitt('diagramm.achsen');
  achsenZeilen(a, 'x', o.achsen.x);
  achsenZeilen(a, 'y', o.achsen.y);
  a.append(zeile(t('diagramm.achse.y2an'), umschalter(!!o.achsen.y2, (v) => {
    const achsen = { ...o.achsen };
    let quellen = o.quellen;
    if (v) achsen.y2 = achse({ von: 0, bis: 10, formel: 'i', einheit: 'A' });
    else { delete achsen.y2; quellen = quellen.map((q) => { const n = { ...q }; delete n.achse; return n; }); }
    aendere({ achsen, quellen });
    zeichne();
  }, 'y2')));
  if (o.achsen.y2) achsenZeilen(a, 'y2', o.achsen.y2);
  a.append(
    zeile(t('diagramm.stil'), segment([['in', t('diagramm.stil.in')], ['zwischen', t('diagramm.stil.zwischen')]], o.achsen.x.stil || 'in', (w) => {
      const achsen = {};
      for (const [n, ax] of Object.entries(o.achsen)) achsen[n] = { ...ax, stil: w };
      aendere({ achsen });
    }, 'stil')),
    zeile(t('diagramm.quadranten'), segment([[1, '1'], [4, '4']], o.quadranten === 4 ? 4 : 1, (w) => {
      const achsen = {};
      for (const [n, ax] of Object.entries(o.achsen)) {
        const gross = Math.max(Math.abs(ax.von), Math.abs(ax.bis)) || 10;
        achsen[n] = ax.log ? ax : { ...ax, von: w === 4 ? -gross : 0, bis: gross };
      }
      aendere({ quadranten: w, achsen });
      zeichne();
    }, 'quadranten')),
    zeile(t('diagramm.gitter'), umschalter(o.gitter !== false, (v) => aendere({ gitter: v }), 'gitter')),
    zeile(t('diagramm.legende'), segment(['aus', 'kasten', 'kurven'].map((w) => [w, t('diagramm.legende.' + w)]), o.legende || 'kasten', (w) => aendere({ legende: w }), 'legende')),
  );
  return a;
}

function termFehler(term) {
  try { uebersetze(liesTerm(term), { variable: 'x' }); return ''; } catch (e) {
    if (e instanceof AusdruckFehler) return t('diagramm.fehler', t(e.schluessel, ...e.werte));
    return t('diagramm.fehler', String(e && e.message ? e.message : e));
  }
}

function regressionText(o, q) {
  if (!q.ausgleich || q.ausgleich === 'keine' || !q.punkte || q.punkte.length < 2) return '';
  const r = regression(q.punkte, q.ausgleich);
  if (!r) return '';
  const sym = (a) => laeufeText(symbolLaeufe((a && a.formel) || 'x'));
  const achseY = q.achse === 'y2' && o.achsen.y2 ? o.achsen.y2 : o.achsen.y;
  return gleichungText(r, sym(achseY), sym(o.achsen.x), sprache()) + '   R² = ' + zahl(r.r2, 4);
}

/// Tabellentext übernehmen: Punkte, bei der einzigen Kurve auch Achsen aus Kopfzeile und Wertebereich
function uebernimmTabelle(i, text, kette, anpassen) {
  const o = obj();
  if (!o) return null;
  const tab = liesTabelle(text);
  const quellen = o.quellen.map((q, j) => (j === i ? { ...q, punkte: tab.punkte } : q));
  const felder = { quellen };
  if (anpassen && tab.punkte.length >= 2) {
    const b = bereichFuerPunkte(tab.punkte);
    const kx = tab.kopf && tab.kopf[0], ky = tab.kopf && tab.kopf[1];
    const yName = quellen[i].achse === 'y2' && o.achsen.y2 ? 'y2' : 'y';
    felder.achsen = {
      ...o.achsen,
      x: { ...o.achsen.x, ...b.x, log: false, ...(kx ? { formel: kx.formel, einheit: kx.einheit } : {}) },
      [yName]: { ...o.achsen[yName], ...b.y, log: false, ...(ky ? { formel: ky.formel, einheit: ky.einheit } : {}) },
    };
  }
  aendere(felder, kette);
  return tab;
}

function quellenKarte(o, q, i) {
  const karte = el('div', 'gt-dg-karte');
  karte.dataset.quelle = String(i);
  karte.dataset.art = q.art;
  const kopf = el('div', 'gt-dg-kartenkopf');
  const titel = el('span', 'gt-dg-kartentitel', t('diagramm.quelle.' + q.art) + (q.name ? ' – ' + q.name : ''));
  if (q.art !== 'impuls') {
    const p = el('span', 'segment-farbe');
    p.style.background = farbWert(q.farbe || FARBEN[i % FARBEN.length]);
    kopf.append(p);
  }
  kopf.append(titel, knopf('×', () => {
    const quellen = o.quellen.filter((_, j) => j !== i);
    aendere({ quellen });
    zeichne();
  }, 'knopf klein gt-dg-weg'));
  kopf.lastChild.setAttribute('aria-label', t('diagramm.entfernen', t('diagramm.quelle.' + q.art)));
  karte.append(kopf);
  const kq = (n) => `q${i}-${n}`;
  const name = () => zeile(t('diagramm.name'), feld(q.name || '', (v) => setzeQuelle(i, { name: v }, kq('name')), { name: kq('name') }));
  const farbe = () => zeile(t('diagramm.farbe'), segment(farbWerte(), q.farbe || FARBEN[i % FARBEN.length], (w) => setzeQuelle(i, { farbe: w }), kq('farbe')));
  const rechts = () => (o.achsen.y2 ? zeile(t('diagramm.rechts'), umschalter(q.achse === 'y2', (v) => setzeQuelle(i, { achse: v ? 'y2' : undefined }), kq('rechts'))) : '');
  const zahlZeile = (text, feldName, faktorAnz = 1) => zeile(t(text), feld(q[feldName] === undefined ? null : q[feldName] / faktorAnz,
    (v) => setzeQuelle(i, { [feldName]: v * faktorAnz }, kq(feldName)), { art: 'zahl', name: kq(feldName) }));

  if (q.art === 'sinus') {
    karte.append(name(), zahlZeile('diagramm.scheitel', 'scheitel'), zahlZeile('diagramm.frequenz', 'f'),
      zahlZeile('diagramm.phi', 'phi', GRAD), zahlZeile('diagramm.gleich', 'gleich'), farbe(), rechts());
  } else if (q.art === 'funktion') {
    const meld = el('div', 'gt-dg-meldung', q.term ? termFehler(q.term) : '');
    const f = feld(q.term || '', (v) => {
      meld.textContent = v.trim() ? termFehler(v) : '';
      setzeQuelle(i, { term: v }, kq('term'));
    }, { name: kq('term'), platz: t('diagramm.term.platz'), breit: true });
    f.addEventListener('input', () => { meld.textContent = f.value.trim() ? termFehler(f.value) : ''; });
    karte.append(zeile(t('diagramm.term'), f), meld, name(), farbe(), rechts());
  } else if (q.art === 'werte') {
    const ta = el('textarea', 'gt-dg-tabelle');
    ta.dataset.name = kq('tabelle');
    ta.rows = 6;
    ta.spellcheck = false;
    ta.placeholder = t('diagramm.tabelle.platz');
    ta.value = punkteText(q.punkte || [], sprache());
    const info = el('div', 'gt-dg-meldung gt-dg-info');
    const gleichung = el('div', 'gt-dg-gleichung', regressionText(o, q));
    const zeigeInfo = (tab) => {
      info.textContent = t('diagramm.tabelle.gelesen', tab.punkte.length) + (tab.ungueltig ? ' · ' + t('diagramm.tabelle.ungueltig', tab.ungueltig) : '');
    };
    if (q.punkte && q.punkte.length) info.textContent = t('diagramm.tabelle.gelesen', q.punkte.length);
    const erste = () => { const oo = obj(); return oo.quellen.filter((x) => x.art !== 'impuls').length === 1 && !(q.punkte && q.punkte.length); };
    const nimm = (anpassen) => {
      const tab = uebernimmTabelle(i, ta.value, kq('tabelle'), anpassen);
      if (!tab) return;
      zeigeInfo(tab);
      const oo = obj();
      gleichung.textContent = regressionText(oo, oo.quellen[i]);
      if (anpassen) zeichne();
    };
    ta.addEventListener('input', () => { clearTimeout(zeitTabelle); zeitTabelle = setTimeout(() => nimm(false), 350); });
    ta.addEventListener('paste', () => { const anp = erste(); clearTimeout(zeitTabelle); zeitTabelle = setTimeout(() => nimm(anp), 0); });
    const ablage = knopf(t('diagramm.ablage'), async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (text) { ta.value = text; nimm(erste()); }
      } catch (e) { info.textContent = t('diagramm.ablage') + ': –'; }
    });
    ablage.dataset.name = kq('ablage');
    const anpassen = knopf(t('diagramm.anpassen'), () => nimm(true));
    anpassen.dataset.name = kq('anpassen');
    const knoepfe = el('div', 'gt-dg-knoepfe');
    knoepfe.append(ablage, anpassen);
    karte.append(el('div', 'einst-hinweis', t('diagramm.tabelle')), ta, info, knoepfe,
      zeile(t('diagramm.darstellung'), segment(['punkte', 'linie', 'beides'].map((w) => [w, t('diagramm.darstellung.' + w)]), q.darstellung || 'punkte', (w) => setzeQuelle(i, { darstellung: w }), kq('darstellung'))),
      zeile(t('diagramm.ausgleich'), segment(['keine', 'linear', 'quadratisch', 'exponentiell'].map((w) => [w, t('diagramm.ausgleich.' + w)]), q.ausgleich || 'keine', (w) => {
        setzeQuelle(i, { ausgleich: w === 'keine' ? undefined : w });
        const oo = obj();
        gleichung.textContent = regressionText(oo, oo.quellen[i]);
      }, kq('ausgleich'))),
      gleichung, name(), farbe(), rechts());
  } else if (q.art === 'kennlinie') {
    karte.append(zeile(t('diagramm.vorlage'), segment(['widerstand', 'diode', 'lampe'].map((w) => [w, t('diagramm.vorlage.' + w)]), q.vorlage || 'diode', (w) => {
      setzeQuelle(i, { vorlage: w, name: t('diagramm.vorlage.' + w) });
      zeichne();
    }, kq('vorlage'))));
    if (q.vorlage === 'widerstand') karte.append(zeile(t('diagramm.R'), feld(q.R || 100, (v) => setzeQuelle(i, { R: v }, kq('R')), { art: 'zahl', name: kq('R') })));
    if (q.vorlage === 'lampe') {
      karte.append(zeile(t('diagramm.UN'), feld(q.UN || 12, (v) => setzeQuelle(i, { UN: v }, kq('UN')), { art: 'zahl', name: kq('UN') })),
        zeile(t('diagramm.IN'), feld(q.IN || 0.5, (v) => setzeQuelle(i, { IN: v }, kq('IN')), { art: 'zahl', name: kq('IN') })));
    }
    karte.append(name(), farbe(), rechts());
  } else if (q.art === 'impuls') {
    const ta = el('textarea', 'gt-dg-tabelle');
    ta.dataset.name = kq('signale');
    ta.rows = 4;
    ta.spellcheck = false;
    ta.value = (q.signale || []).map((s) => `${s.name}: ${s.werte.join(' ')}`).join('\n');
    ta.addEventListener('change', () => {
      const signale = ta.value.split(/\r?\n/).map((z) => {
        const m = /^\s*([^:]*):\s*(.*)$/.exec(z);
        if (!m) return null;
        const werte = (m[2].match(/[01]/g) || []).map(Number);
        return werte.length ? { name: m[1].trim(), werte } : null;
      }).filter(Boolean);
      const laenge = Math.max(1, ...signale.map((s) => s.werte.length));
      const oo = obj();
      aendere({
        quellen: oo.quellen.map((x, j) => (j === i ? { ...x, signale } : x)),
        achsen: { ...oo.achsen, x: { ...oo.achsen.x, von: 0, bis: laenge, teilung: 1 } },
      }, kq('signale'));
    });
    karte.append(el('div', 'einst-hinweis', t('diagramm.signale')), ta);
  }
  return karte;
}

function neueQuelle(o, art) {
  const n = o.quellen.length;
  const farbe = FARBEN[n % FARBEN.length];
  const ax = o.achsen.x;
  if (art === 'sinus') return { art, scheitel: Math.max(Math.abs(o.achsen.y.bis), 1) * 0.8, f: 50, phi: 0, gleich: 0, name: n ? 'u_' + (n + 1) : 'u', farbe };
  if (art === 'funktion') return { art, term: '', name: 'f', farbe };
  if (art === 'werte') return { art, punkte: [], darstellung: 'punkte', ausgleich: 'linear', name: t('diagramm.quelle.werte'), farbe };
  if (art === 'kennlinie') return { art, vorlage: 'diode', name: t('diagramm.vorlage.diode'), farbe };
  return { art: 'impuls', signale: [{ name: 'A', werte: [1, 0, 1, 0, 1, 0, 1, 0].slice(0, Math.max(2, Math.round(ax.bis - ax.von)) || 8) }] };
}

function abschnittQuellen(o) {
  const a = abschnitt('diagramm.quellen');
  if (!o.quellen.length) a.append(el('p', 'einst-text einst-hinweis', t('diagramm.liste.leer')));
  o.quellen.forEach((q, i) => a.append(quellenKarte(o, q, i)));
  const neu = el('div', 'gt-dg-knoepfe');
  for (const art of QUELL_ARTEN) {
    const b = knopf(t('diagramm.neu', t('diagramm.quelle.' + art)), () => {
      const oo = obj();
      const q = neueQuelle(oo, art);
      const felder = { quellen: [...oo.quellen, q] };
      // Sinusgröße in ein leeres Diagramm: passende Zeitachse und Wertebereich
      if (art === 'sinus' && !oo.quellen.length) {
        felder.quadranten = 4;
        felder.achsen = { ...oo.achsen, x: achse({ ...oo.achsen.x, von: 0, bis: 360, teilung: 90, formel: 'ωt', einheit: '°' }), y: { ...oo.achsen.y, von: -10, bis: 10, teilung: 0, formel: 'u', einheit: 'V' } };
        q.scheitel = 8;
      }
      if (art === 'kennlinie' && !oo.quellen.length) {
        felder.achsen = { ...oo.achsen, x: achse({ von: 0, bis: 1, teilung: 0.2, formel: 'U', einheit: 'V' }), y: achse({ von: 0, bis: 50, teilung: 10, formel: 'I', einheit: 'mA' }) };
      }
      aendere(felder);
      zeichne();
    });
    b.dataset.neu = art;
    neu.append(b);
  }
  a.append(neu);
  return a;
}

function abschnittDaten(o) {
  const a = abschnitt('diagramm.daten');
  const ta = el('textarea', 'gt-dg-tabelle');
  ta.dataset.name = 'daten';
  ta.rows = 5;
  const z = (v) => zahl(v, 6, { kuerzen: true });
  ta.value = (o.daten || []).map((d) => `${d.name}; ${z(d.wert)}`).join('\n');
  ta.addEventListener('change', () => {
    const daten = ta.value.split(/\r?\n/).map((zeileText) => {
      const teile = zeileText.split(/[;\t]/);
      if (teile.length < 2) return null;
      const w = liesZahl(teile[teile.length - 1]);
      return Number.isFinite(w) ? { name: teile.slice(0, -1).join(' ').trim(), wert: w } : null;
    }).filter(Boolean);
    const oo = obj();
    const felder = { daten };
    if (oo.art !== 'kreis' && daten.length) {
      const b = schoenerBereich(Math.min(0, ...daten.map((d) => d.wert)), Math.max(...daten.map((d) => d.wert)));
      felder.achsen = { ...oo.achsen, y: { ...oo.achsen.y, ...b } };
    }
    aendere(felder, 'daten');
  });
  a.append(ta);
  if (o.art !== 'kreis') {
    a.append(zeile(t('diagramm.formel'), feld(o.achsen.y.formel, (v) => setzeAchse('y', { formel: v }, 'achse-y-formel'))),
      zeile(t('diagramm.einheit'), feld(o.achsen.y.einheit, (v) => setzeAchse('y', { einheit: v }, 'achse-y-einheit'))));
  }
  a.append(zeile(t('diagramm.legende'), segment(['aus', 'kasten'].map((w) => [w, t('diagramm.legende.' + w)]), o.legende === 'aus' ? 'aus' : 'kasten', (w) => aendere({ legende: w }))));
  return a;
}

function abschnittMarken(o) {
  const a = abschnitt('diagramm.markierungen');
  const m = o.markierungen || {};
  const auto = m.auto || {};
  for (const art of ['max', 'min', 'null', 'schnitt']) {
    a.append(zeile(t('diagramm.auto.' + art), umschalter(!!auto[art], (v) => {
      const oo = obj();
      const alt = (oo.markierungen && oo.markierungen.auto) || {};
      setzeMarken({ auto: { ...alt, [art]: v } });
    }, 'auto-' + art)));
  }
  // Maßpfeile für Sinusgrößen
  const sinus = o.quellen.map((q, i) => [q, i]).filter(([q]) => q.art === 'sinus');
  const kurven = o.quellen.map((q, i) => [q, i]).filter(([q]) => q.art !== 'impuls');
  if (sinus.length || kurven.length) {
    a.append(el('div', 'gt-dg-unter', t('diagramm.masse')));
    const masse = m.masse || [];
    const hat = (art) => masse.some((x) => x.art === art);
    const schalte = (art, v, eintrag) => {
      const oo = obj();
      const alt = (oo.markierungen && oo.markierungen.masse) || [];
      setzeMarken({ masse: v ? [...alt.filter((x) => x.art !== art), eintrag] : alt.filter((x) => x.art !== art) });
    };
    if (sinus.length) a.append(zeile(t('diagramm.mass.T'), umschalter(hat('T'), (v) => schalte('T', v, { art: 'T', quelle: sinus[0][1] }), 'mass-T')));
    if (sinus.length >= 2) a.append(zeile(t('diagramm.mass.phi'), umschalter(hat('phi'), (v) => schalte('phi', v, { art: 'phi', quelle: sinus[0][1], quelle2: sinus[1][1] }), 'mass-phi')));
    if (kurven.length) a.append(zeile(t('diagramm.mass.du'), umschalter(hat('du'), (v) => schalte('du', v, { art: 'du', quelle: kurven[0][1] }), 'mass-du')));
  }
  if (kurven.length) {
    // Hilfslinien zu einem Punkt auf der ersten Kurve
    let px = null;
    const fx = feld(null, (v) => { px = v; }, { art: 'zahl', name: 'punkt-x' });
    fx.addEventListener('input', () => { px = liesZahl(fx.value); });
    a.append(zeile(t('diagramm.punkt'), fx, knopf(t('diagramm.punkt.dazu'), () => {
      if (!Number.isFinite(px)) { fx.classList.add('fehler'); return; }
      const oo = obj();
      const alt = (oo.markierungen && oo.markierungen.punkte) || [];
      setzeMarken({ punkte: [...alt, { x: px, quelle: kurven[0][1], hilfslinien: true }] });
      zeichne();
    })));
    const punkte = m.punkte || [];
    if (punkte.length) {
      const liste = el('div', 'gt-dg-knoepfe');
      punkte.forEach((p, j) => {
        const b = knopf('x = ' + zahl(p.x, 4, { kuerzen: true }) + '  ×', () => {
          const oo = obj();
          setzeMarken({ punkte: oo.markierungen.punkte.filter((_, n) => n !== j) });
          zeichne();
        });
        liste.append(b);
      });
      a.append(liste);
    }
    // schraffierte Fläche unter der ersten Kurve
    a.append(el('div', 'gt-dg-unter', t('diagramm.flaeche')));
    const f = { von: o.achsen.x.von, bis: (o.achsen.x.von + o.achsen.x.bis) / 2, name: '', einheit: '' };
    const reihe = el('div', 'gt-dg-reihe');
    reihe.append(zeile(t('diagramm.von'), feld(f.von, (v) => { f.von = v; }, { art: 'zahl', name: 'flaeche-von' })),
      zeile(t('diagramm.bis'), feld(f.bis, (v) => { f.bis = v; }, { art: 'zahl', name: 'flaeche-bis' })));
    const reihe2 = el('div', 'gt-dg-reihe');
    reihe2.append(zeile('', feld('', (v) => { f.name = v; }, { name: 'flaeche-name', platz: t('diagramm.flaeche.name') })),
      zeile('', feld('', (v) => { f.einheit = v; }, { name: 'flaeche-einheit', platz: t('diagramm.flaeche.einheit') })));
    for (const inp of [...reihe.querySelectorAll('input'), ...reihe2.querySelectorAll('input')]) inp.addEventListener('input', () => inp.dispatchEvent(new Event('change')));
    a.append(reihe, reihe2, knopf(t('diagramm.flaeche.dazu'), () => {
      const oo = obj();
      const alt = (oo.markierungen && oo.markierungen.flaechen) || [];
      setzeMarken({ flaechen: [...alt, { quelle: kurven[0][1], von: Math.min(f.von, f.bis), bis: Math.max(f.von, f.bis), name: f.name, einheit: f.einheit }] });
      zeichne();
    }));
    const fl = m.flaechen || [];
    if (fl.length) {
      const liste = el('div', 'gt-dg-knoepfe');
      fl.forEach((x, j) => liste.append(knopf((x.name || 'A') + ': ' + zahl(x.von, 3, { kuerzen: true }) + ' … ' + zahl(x.bis, 3, { kuerzen: true }) + '  ×', () => {
        const oo = obj();
        setzeMarken({ flaechen: oo.markierungen.flaechen.filter((_, n) => n !== j) });
        zeichne();
      })));
      a.append(liste);
    }
  }
  return a;
}

/// baut den Inhalt neu (nach Öffnen, Strukturänderung, fremder Änderung oder Sprachwechsel)
function zeichne() {
  if (!fen) return;
  const o = obj();
  const innen = fen.inhalt;
  const scroll = innen.scrollTop;
  innen.textContent = '';
  if (!o) return;
  const wurzel = el('div', 'gt-dg');
  wurzel.dataset.id = o.id;
  wurzel.append(abschnittArt(o));
  if ((o.art || 'linie') === 'linie') wurzel.append(abschnittAchsen(o), abschnittQuellen(o), abschnittMarken(o));
  else wurzel.append(abschnittDaten(o));
  const fuss = el('div', 'gt-dg-fuss');
  fuss.append(knopf(t('diagramm.fertig'), () => fen.schliessen(), 'knopf haupt'));
  wurzel.append(fuss);
  innen.append(wurzel);
  innen.scrollTop = scroll;
}

function einrichtenFenster(kk) {
  k = kk;
  fen = fenster({ id: 'diagramm', titel: 'diagramm.titel', inhalt: el('div'), breite: 400, hoehe: 560, klasse: 'gt-dg-fenster' });
  schutz = schuetzeKnoepfe(fen.el);
  k.an('operation', () => {
    if (eigene || !diagrammEingabeOffen()) return;
    if (!obj()) { fen.schliessen(); return; }
    if (fen.el.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    zeichne();
  });
  k.an('seite', () => { if (diagrammEingabeOffen() && !obj()) fen.schliessen(); });
  k.an('sprache', () => { if (diagrammEingabeOffen()) zeichne(); });
}

/// legt ein Fenster in die freie Fläche der Tafel (ohne Kontext- und Werkzeugleiste), möglichst nicht über dem
/// Weltrechteck meiden [x0, y0, x1, y1] (mm); bleibt, wo es ist, wenn es dort schon gut liegt
export function legeInFreieFlaeche(kk, f, meiden = null) {
  if (!f.offen) return;
  const fl = kk.flaeche.getBoundingClientRect(), ap = kk.app.getBoundingClientRect();
  const [x0, y0, x1, y1] = freieFlaeche(kk);
  const [w, h] = f.groesse;
  const rand = 12;
  let m = null;
  if (meiden) {
    const a = kk.kamera.zuSchirm(meiden[0], meiden[1]), b = kk.kamera.zuSchirm(meiden[2], meiden[3]);
    m = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  }
  const passt = (x, y) => x >= x0 && y >= y0 && x + w <= x1 && y + h <= y1;
  const frei = (x, y) => !m || x + w <= m[0] - rand || x >= m[2] + rand || y + h <= m[1] - rand || y >= m[3] + rand;
  const jetzt = f.el.getBoundingClientRect();
  const jx = jetzt.left - fl.left, jy = jetzt.top - fl.top;
  if (passt(jx, jy) && frei(jx, jy)) return;
  const kandidaten = [[x1 - w - rand, y0 + rand], [x0 + rand, y0 + rand], [x1 - w - rand, y1 - h - rand], [x0 + rand, y1 - h - rand]];
  if (m) kandidaten.unshift([m[2] + rand * 2, Math.max(y0 + rand, Math.min(y1 - h - rand, (m[1] + m[3]) / 2 - h / 2))], [m[0] - w - rand * 2, Math.max(y0 + rand, Math.min(y1 - h - rand, (m[1] + m[3]) / 2 - h / 2))]);
  const ziel = kandidaten.find(([x, y]) => passt(x, y) && frei(x, y)) || kandidaten.find(([x, y]) => passt(x, y))
    || [Math.max(x0, Math.min(x1 - w, jx)), y0 + 4];      // zu groß für die freie Fläche: wenigstens unter der oberen Leiste
  f.setzeLage(ziel[0] + fl.left - ap.left, ziel[1] + fl.top - ap.top);
}

/// öffnet das Fenster für das Diagramm mit der Kennung oid
export function oeffneDiagrammEingabe(kk, oid) {
  if (!fen) einrichtenFenster(kk);
  id = oid;
  zeichne();
  fen.oeffnen();
  if (schutz) schutz.geoeffnet();
  requestAnimationFrame(() => { const o = obj(); if (o) legeInFreieFlaeche(kk, fen, grenzen(o)); });
}
