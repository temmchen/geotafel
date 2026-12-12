// graph.js (Fenster) – Fenster „Funktionsgraph“ (öffnet sich nach dem Anlegen und beim Doppeltipp auf einen Graphen):
//   Funktionen f, g, h … (Term, Farbe, zeigen, gestrichelt, löschen), Parameter mit Schiebereglern (jeder Buchstabe
//   außer x im Term, z. B. a·sin(b·x + c)), Untersuchungen (Nullstellen, Extrema, Wendepunkte, Schnittpunkte, Tangente,
//   Normale, Fläche zwischen Kurven), Ergebnisse als Markierungen im Graph, Bereich, Einheit (1 Einheit ≙ … cm), Gitter,
//   Achsen, Legende, Winkelmaß, Titel und Wertetabelle (als Tabelle oder Text auf die Tafel, auch kopierbar).
// Jede Änderung ist EINE Operation 'aendern' (Rückgängig); Eingaben in dasselbe Feld und ein Zug am Schieberegler
// werden zu einem Schritt zusammengefasst (Kette). Die Rechnung steht in kern/graph.js.
//   einrichten(k)            Fenster anlegen (einmalig)
//   oeffneGraph(k, id)       Fenster für den Graphen mit der Kennung id öffnen
//   bindeGraph(k, id)        ist das Fenster offen, zeigt es jetzt diesen Graphen
//   graphFensterOffen(), schliesseGraphFenster()
//   tabelleAufTafel(k, o, opt) / tabelleAlsText(k, o, opt)   Wertetabelle einfügen (für Tests und Tastatur)
import { fenster } from '../oberflaeche/fenster.js';
import { symbol } from '../oberflaeche/symbole.js';
import { meldung } from '../oberflaeche/meldung.js';
import { schuetzeKnoepfe } from '../eingabe/geisterklick.js';
import { grenzen, neueId } from '../modell/objekte.js';
import { t } from '../i18n.js';
import { zahl, liesZahl } from '../kern/zahlformat.js';
import { schoeneZahl } from '../kern/diagramm.js';
import { textBreite } from '../kern/beschriftung.js';
import { farbe as farbWert } from '../ansicht/stile.js';
import { legeInFreieFlaeche } from './diagramm-eingabe.js';
import {
  kompiliere, parameterNamen, anwende, freierName, freieFarbe, markeText, wertetabelle, tabellenZeilen, tabellenText,
  tabellenStellen, flaecheZwischen, funktionNamens, tangenteBei, FARBEN, MAX_FUNKTIONEN, PARAMETER_STANDARD,
} from '../kern/graph.js';

let k = null;
let fen = null;
let schutz = null;
let id = null;
let eigene = false;
let aktualisierer = [];
let inhaltEl = null;

/// Zwischenstand der Eingaben, die noch kein Objektfeld sind (bleibt beim Neuaufbau erhalten)
const merk = { tangente: 'f', tx: '1', flaecheF: 'f', flaecheG: '', von: '0', bis: '1', tvon: '', tbis: '', tschritt: '', gleich: true };

export const graphFensterOffen = () => !!(fen && fen.offen);
export function schliesseGraphFenster() { if (fen) fen.schliessen(); }

function obj() {
  if (!k || !id) return null;
  return k.seite().objekte.find((o) => o.id === id && o.typ === 'graph') || null;
}

/// Änderung als Operation; false, wenn Bereich oder Einheit unbrauchbar sind
function aendere(teil, kette = null) {
  const o = obj();
  if (!o) return false;
  const felder = anwende(o, teil);
  if (!felder) return false;
  eigene = true;
  try { k.fuehreAus({ art: 'aendern', seite: k.seite().id, id: o.id, felder }, kette ? `graph-${o.id}-${kette}` : null); } finally { eigene = false; }
  aktualisiere();
  return true;
}

function aktualisiere() { for (const f of aktualisierer.slice()) f(); }

// MARK: Bausteine

function el(tag, klasse = '', text = null) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== null) e.textContent = text;
  return e;
}

function abschnitt(text, ort) {
  const s = el('section', 'eig-abschnitt');
  s.append(el('h3', 'eig-ueberschrift', text));
  ort.append(s);
  return s;
}

function zeile(ort, text, ...steuer) {
  const z = el('div', 'eig-zeile');
  const n = el('span', 'eig-name', text);
  n.id = 'gr-' + neueId();
  const r = el('div', 'eig-werte');
  r.append(...steuer);
  z.append(n, r);
  for (const s of steuer) if (!s.getAttribute('aria-label') && !s.querySelector('[aria-label]')) s.setAttribute('aria-labelledby', n.id);
  ort.append(z);
  return z;
}

function knopf(text, sym, fn, klasse = '') {
  const b = el('button', 'knopf klein ' + klasse);
  b.type = 'button';
  b.innerHTML = (sym ? symbol(sym) : '') + '<span></span>';
  b.querySelector('span').textContent = text;
  b.setAttribute('aria-label', text);
  b.addEventListener('click', fn);
  return b;
}

function umschalter(text, lies, setze) {
  const b = el('button', 'knopf klein graph-schalter', text);
  b.type = 'button';
  b.addEventListener('click', () => setze(b.getAttribute('aria-pressed') !== 'true'));
  aktualisierer.push(() => b.setAttribute('aria-pressed', String(!!lies())));
  b.setAttribute('aria-pressed', String(!!lies()));
  return b;
}

function segment(werte, lies, setze) {
  const s = el('div', 'segment eig-segment');
  s.setAttribute('role', 'radiogroup');
  for (const [wert, text] of werte) {
    const b = el('button', 'segment-knopf', text);
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.addEventListener('click', () => setze(wert));
    aktualisierer.push(() => b.setAttribute('aria-checked', String(lies() === wert)));
    b.setAttribute('aria-checked', String(lies() === wert));
    s.append(b);
  }
  return s;
}

/// Zahlenfeld: lies() → Zahl, setze(zahl, kette) → false bei ungültig
function zahlfeld(praefix, einheit, lies, setze, stellen = 3, beschriftung = '') {
  const box = el('span', 'eig-zahl');
  if (praefix) box.append(el('span', 'eig-praefix', praefix));
  const ein = el('input', 'eig-feld');
  ein.type = 'text';
  ein.inputMode = 'decimal';
  ein.autocomplete = 'off';
  ein.spellcheck = false;
  if (beschriftung || praefix) ein.setAttribute('aria-label', beschriftung || praefix);
  let kette = null;
  ein.addEventListener('focus', () => { kette = neueId(); ein.select(); });
  ein.addEventListener('input', () => {
    const v = liesZahl(ein.value);
    const gut = Number.isFinite(v) && setze(v, kette) !== false;
    ein.setAttribute('aria-invalid', String(!gut && ein.value.trim() !== ''));
  });
  ein.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ein.blur(); } });
  ein.addEventListener('blur', () => { ein.removeAttribute('aria-invalid'); aktualisiere(); });
  box.append(ein);
  if (einheit) box.append(el('span', 'eig-einheit', einheit));
  const zeige = () => {
    if (document.activeElement === ein) return;
    const v = lies();
    ein.value = Number.isFinite(v) ? zahl(v, stellen, { kuerzen: true }) : '';
  };
  aktualisierer.push(zeige);
  zeige();
  return box;
}

/// Zahlenfeld für Eingaben, die nicht im Objekt stehen: lies/setze arbeiten auf dem Zwischenstand merk
function merkfeld(praefix, name, beschriftung = '') {
  const box = el('span', 'eig-zahl');
  if (praefix) box.append(el('span', 'eig-praefix', praefix));
  const ein = el('input', 'eig-feld');
  ein.type = 'text';
  ein.inputMode = 'decimal';
  ein.autocomplete = 'off';
  ein.spellcheck = false;
  ein.value = merk[name];
  ein.setAttribute('aria-label', beschriftung || praefix);
  ein.addEventListener('input', () => { merk[name] = ein.value; ein.setAttribute('aria-invalid', String(ein.value.trim() !== '' && !Number.isFinite(liesZahl(ein.value)))); });
  ein.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ein.blur(); aktualisiere(); } });
  ein.addEventListener('blur', () => { ein.removeAttribute('aria-invalid'); aktualisiere(); });
  box.append(ein);
  ein.dataset.merk = name;
  aktualisierer.push(() => { if (document.activeElement !== ein) ein.value = merk[name]; });
  return box;
}

function auswahl(optionen, lies, setze, beschriftung) {
  const s = el('select', 'eig-feld graph-auswahl');
  s.setAttribute('aria-label', beschriftung);
  for (const [wert, text] of optionen) { const o = el('option', '', text); o.value = wert; s.append(o); }
  s.value = lies();
  s.addEventListener('change', () => setze(s.value));
  return s;
}

// MARK: Abschnitte

function funktionen(o, wurzel) {
  const s = abschnitt(t('graph.abschnitt.funktionen'), wurzel);
  s.append(el('p', 'graph-hinweis', t('graph.funktion.hinweis')));
  const liste = el('div', 'graph-funktionen');
  s.append(liste);
  (o.funktionen || []).forEach((fn, i) => {
    const block = el('div', 'graph-funktion');
    const kopf = el('div', 'graph-fkopf');
    const farbeKnopf = el('button', 'graph-farbe');
    farbeKnopf.type = 'button';
    farbeKnopf.setAttribute('aria-label', t('graph.funktion.farbe', fn.name));
    farbeKnopf.innerHTML = '<span class="graph-fleck"></span><span class="graph-fname"></span>';
    farbeKnopf.querySelector('.graph-fname').textContent = `${fn.name}(x) =`;
    const faerben = () => {
      const q = obj(); const z = q && q.funktionen[i];
      if (!z) return;
      farbeKnopf.querySelector('.graph-fleck').style.background = farbWert(z.farbe || FARBEN[i % FARBEN.length], 'weiss');
    };
    farbeKnopf.addEventListener('click', () => {
      const q = obj(); const z = q && q.funktionen[i];
      if (!z) return;
      const n = FARBEN[(FARBEN.indexOf(z.farbe) + 1) % FARBEN.length];
      aendere({ funktionen: q.funktionen.map((f, j) => (j === i ? { ...f, farbe: n } : f)) });
      faerben();
    });
    aktualisierer.push(faerben);
    faerben();
    const term = el('input', 'eig-feld eig-text graph-term');
    term.type = 'text';
    term.autocomplete = 'off';
    term.autocapitalize = 'off';
    term.spellcheck = false;
    term.placeholder = 'x^2';
    term.value = fn.term || '';
    term.setAttribute('aria-label', t('graph.funktion.term', fn.name));
    let kette = null;
    const fehler = el('p', 'graph-fehler');
    fehler.setAttribute('role', 'status');
    const zeigeFehler = () => {
      const q = obj(); if (!q) return;
      const z = kompiliere(q).fns[i];
      const f = z && z.fehler && String(q.funktionen[i].term || '').trim() !== '' ? z.fehler : null;
      fehler.textContent = f ? (f.schluessel && t(f.schluessel, ...(f.werte || [])) !== f.schluessel ? t(f.schluessel, ...(f.werte || [])) : f.text) : '';
      term.setAttribute('aria-invalid', String(!!f));
    };
    term.addEventListener('focus', () => { kette = neueId(); });
    term.addEventListener('input', () => {
      const q = obj(); if (!q) return;
      aendere({ funktionen: q.funktionen.map((f, j) => (j === i ? { ...f, term: term.value } : f)) }, kette);
      zeigeFehler();
    });
    term.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); term.blur(); } });
    aktualisierer.push(() => { const q = obj(); if (q && document.activeElement !== term) term.value = (q.funktionen[i] || {}).term || ''; zeigeFehler(); });
    kopf.append(farbeKnopf, term);
    const reihe = el('div', 'graph-freihe');
    reihe.append(
      umschalter(t('graph.funktion.sichtbar', fn.name), () => { const q = obj(); return q && q.funktionen[i] && q.funktionen[i].sichtbar !== false; },
        (w) => { const q = obj(); if (q) aendere({ funktionen: q.funktionen.map((f, j) => (j === i ? { ...f, sichtbar: w } : f)) }); }),
      umschalter(t('graph.funktion.strich', fn.name), () => { const q = obj(); return q && q.funktionen[i] && q.funktionen[i].strich; },
        (w) => { const q = obj(); if (q) aendere({ funktionen: q.funktionen.map((f, j) => (j === i ? { ...f, strich: w } : f)) }); }),
      knopf(t('graph.loeschen'), 'loeschen', () => {
        const q = obj(); if (!q) return;
        const rest = q.funktionen.filter((_, j) => j !== i);
        aendere({ funktionen: rest, markierungen: (q.markierungen || []).filter((m) => m.f !== fn.name && m.f2 !== fn.name) });
        zeichne();
      }),
    );
    reihe.lastChild.setAttribute('aria-label', t('graph.funktion.loeschen', fn.name));
    block.append(kopf, fehler, reihe);
    liste.append(block);
    zeigeFehler();
  });
  const neu = knopf(t('graph.funktion.neu'), 'plus', () => {
    const q = obj(); if (!q) return;
    const n = freierName(q);
    if (!n) { meldung(t('graph.funktion.max'), { dauer: 2500 }); return; }
    aendere({ funktionen: [...q.funktionen, { name: n, term: '', farbe: freieFarbe(q), sichtbar: true }] });
    zeichne();
    const felder = inhaltEl.querySelectorAll('.graph-term');
    if (felder.length) felder[felder.length - 1].focus();
  });
  neu.setAttribute('aria-label', t('graph.funktion.neuLang'));
  s.append(neu);
  if ((o.funktionen || []).length >= MAX_FUNKTIONEN) neu.disabled = true;
}

function parameter(o, wurzel) {
  const s = abschnitt(t('graph.abschnitt.parameter'), wurzel);
  const ort = el('div', 'graph-parameter');
  s.append(ort);
  let signatur = null;
  const bauen = () => {
    const q = obj(); if (!q) return;
    const namen = parameterNamen(q);
    const sig = namen.join(',');
    if (sig === signatur) return;
    signatur = sig;
    // nur die Einträge dieses Abschnitts neu: alte Aktualisierer der Regler entfernen
    aktualisierer = aktualisierer.filter((f) => !f.parameter);
    ort.textContent = '';
    if (!namen.length) { ort.append(el('p', 'graph-hinweis', t('graph.parameter.leer'))); return; }
    const vor = aktualisierer.length;
    for (const n of namen) ort.append(reglerFuer(n));
    for (let i = vor; i < aktualisierer.length; i++) aktualisierer[i].parameter = true;
  };
  bauen();
  const f = () => bauen();
  aktualisierer.push(f);
}

function reglerFuer(n) {
  const z = el('div', 'graph-regler');
  const p = () => ((obj() || {}).parameter || {})[n] || PARAMETER_STANDARD;
  const setze = (teil, kette) => {
    const q = obj(); if (!q) return false;
    const neu = { ...p(), ...teil };
    if (neu.wert < neu.min) neu.min = neu.wert;
    if (neu.wert > neu.max) neu.max = neu.wert;
    return aendere({ parameter: { ...(q.parameter || {}), [n]: neu } }, kette);
  };
  const kopf = el('div', 'graph-regler-kopf');
  const name = el('span', 'graph-pname', n);
  const schieber = el('input', 'graph-schieber');
  schieber.type = 'range';
  schieber.setAttribute('aria-label', t('graph.parameter.regler', n));
  let kette = null;
  schieber.addEventListener('pointerdown', () => { kette = neueId(); });
  schieber.addEventListener('focus', () => { kette = kette || neueId(); });
  schieber.addEventListener('input', () => { kette = kette || neueId(); setze({ wert: Number(schieber.value) }, kette); });
  schieber.addEventListener('change', () => { kette = null; });
  const wert = zahlfeld('', '', () => p().wert, (v, kk) => setze({ wert: v }, kk), 4, t('graph.parameter.wert', n));
  const min = zahlfeld('', '', () => p().min, (v, kk) => (v < p().max ? setze({ min: v, wert: Math.max(p().wert, v) }, kk) : false), 3, t('graph.parameter.min', n));
  const max = zahlfeld('', '', () => p().max, (v, kk) => (v > p().min ? setze({ max: v, wert: Math.min(p().wert, v) }, kk) : false), 3, t('graph.parameter.max', n));
  const sync = () => {
    const q = p();
    schieber.min = q.min; schieber.max = q.max;
    schieber.step = q.schritt > 0 ? q.schritt : 0.1;
    if (document.activeElement !== schieber || Number(schieber.value) !== q.wert) schieber.value = q.wert;
  };
  sync();
  const f = () => sync();
  f.parameter = true;
  aktualisierer.push(f);
  kopf.append(name, wert);
  const grenzenZeile = el('div', 'graph-regler-grenzen');
  grenzenZeile.append(min, schieber, max);
  z.append(kopf, grenzenZeile);
  return z;
}

function untersuchungen(o, wurzel) {
  const s = abschnitt(t('graph.abschnitt.untersuchen'), wurzel);
  const reihe = el('div', 'graph-reihe');
  for (const n of ['nullstellen', 'extrema', 'wendepunkte', 'schnittpunkte']) {
    reihe.append(umschalter(t('graph.untersuchen.' + n), () => ((obj() || {}).untersuchung || {})[n],
      (w) => { const q = obj(); if (q) aendere({ untersuchung: { ...(q.untersuchung || {}), [n]: w } }); }));
  }
  s.append(reihe, el('p', 'graph-hinweis', t('graph.untersuchen.hinweis')));

  // Tangente und Normale
  const q0 = obj();
  const namen = (q0.funktionen || []).map((f) => [f.name, `${f.name}(x)`]);
  if (!namen.length) return;
  if (!namen.some((n) => n[0] === merk.tangente)) merk.tangente = namen[0][0];
  if (!namen.some((n) => n[0] === merk.flaecheF)) merk.flaecheF = namen[0][0];
  if (merk.flaecheG && !namen.some((n) => n[0] === merk.flaecheG)) merk.flaecheG = '';
  const st = abschnitt(t('graph.abschnitt.tangente'), wurzel);
  zeile(st, t('graph.tangente.funktion'), auswahl(namen, () => merk.tangente, (w) => { merk.tangente = w; }, t('graph.tangente.funktion')));
  zeile(st, t('graph.tangente.x'), merkfeld('x =', 'tx', t('graph.tangente.x')));
  const knoepfe = el('div', 'graph-reihe');
  for (const art of ['tangente', 'normale']) {
    knoepfe.append(knopf(t('graph.tangente.' + art), null, () => legeAn(art)));
  }
  st.append(knoepfe);

  const sf = abschnitt(t('graph.abschnitt.flaeche'), wurzel);
  zeile(sf, t('graph.flaeche.funktion'), auswahl(namen, () => merk.flaecheF, (w) => { merk.flaecheF = w; }, t('graph.flaeche.funktion')));
  zeile(sf, t('graph.flaeche.und'), auswahl([['', t('graph.flaeche.achse')], ...namen], () => merk.flaecheG, (w) => { merk.flaecheG = w; }, t('graph.flaeche.und')));
  zeile(sf, t('graph.flaeche.von'), merkfeld('a =', 'von', t('graph.flaeche.von')), merkfeld('b =', 'bis', t('graph.flaeche.bis')));
  const hinweis = el('p', 'graph-fehler');
  hinweis.setAttribute('role', 'status');
  sf.append(knopf(t('graph.flaeche.knopf'), null, () => { hinweis.textContent = ''; flaecheAnlegen(hinweis); }), hinweis);
}

/// Tangente oder Normale an der eingegebenen Stelle anlegen
function legeAn(art) {
  const q = obj(); if (!q) return;
  const x = liesZahl(merk.tx);
  const z = funktionNamens(kompiliere(q), merk.tangente);
  if (!z || !Number.isFinite(x) || !tangenteBei(z, x)) { meldung(t('graph.tangente.ungueltig'), { dauer: 3000 }); return; }
  aendere({ markierungen: [...(q.markierungen || []), { art, f: merk.tangente, x, y: 0, m: 0 }] });
}

/// Fläche zwischen den gewählten Kurven anlegen
function flaecheAnlegen(hinweis) {
  const q = obj(); if (!q) return;
  const a = liesZahl(merk.von), b = liesZahl(merk.bis);
  const kp = kompiliere(q);
  const zf = funktionNamens(kp, merk.flaecheF), zg = merk.flaecheG ? funktionNamens(kp, merk.flaecheG) : null;
  const r = zf && Number.isFinite(a) && Number.isFinite(b) && (!merk.flaecheG || zg) ? flaecheZwischen(zf, zg, a, b) : null;
  if (!r || !Number.isFinite(r.flaeche)) { hinweis.textContent = t('graph.flaeche.ungueltig'); return; }
  if (r.pol) hinweis.textContent = t('graph.flaeche.pol');
  const m = { art: 'flaeche', f: merk.flaecheF, von: r.von, bis: r.bis, wert: r.integral, flaeche: r.flaeche, stuecke: r.stuecke };
  if (merk.flaecheG) m.f2 = merk.flaecheG;
  aendere({ markierungen: [...(q.markierungen || []), m] });
}

function ergebnisse(o, wurzel) {
  const s = abschnitt(t('graph.abschnitt.ergebnisse'), wurzel);
  const liste = el('ul', 'graph-ergebnisse');
  liste.setAttribute('aria-live', 'polite');
  s.append(liste);
  const alle = knopf(t('graph.ergebnisse.alleLoeschen'), 'loeschen', () => {
    aendere({ untersuchung: { nullstellen: false, extrema: false, wendepunkte: false, schnittpunkte: false }, markierungen: [] });
  }, 'gefahr');
  s.append(alle);
  const f = () => {
    const q = obj(); if (!q) return;
    const m = q.markierungen || [];
    liste.textContent = '';
    alle.hidden = !m.length;
    if (!m.length) { const li = el('li', 'graph-leer', t('graph.ergebnisse.leer')); liste.append(li); return; }
    m.forEach((e, i) => {
      const li = el('li', 'graph-ergebnis');
      const fn = (q.funktionen || []).find((x) => x.name === e.f);
      const fleck = el('span', 'graph-fleck');
      fleck.style.background = farbWert((fn && fn.farbe) || 'tinte', 'weiss');
      const namen = e.f2 ? `${e.f}, ${e.f2}` : e.f;
      li.append(fleck, el('span', 'graph-etext', `${t('graph.art.' + e.art)} (${namen}): ${markeText(e, 3)}`));
      if (!e.auto) {
        const b = knopf(t('graph.ergebnisse.loeschen'), 'loeschen', () => {
          const q2 = obj(); if (!q2) return;
          aendere({ markierungen: (q2.markierungen || []).filter((_, j) => j !== i) });
        }, 'graph-klein');
        li.append(b);
      }
      liste.append(li);
    });
  };
  aktualisierer.push(f);
  f();
}

function bereich(o, wurzel) {
  const s = abschnitt(t('graph.abschnitt.bereich'), wurzel);
  const fehler = el('p', 'graph-fehler');
  fehler.setAttribute('role', 'status');
  const melde = (ok) => { fehler.textContent = ok ? '' : t('graph.bereich.ungueltig'); return ok; };
  const r = (n) => () => (obj() || { bereich: {} }).bereich[n];
  const setzeBereich = (n) => (v, kk) => melde(aendere({ bereich: { [n]: v } }, kk));
  const von = t('graph.bereich.von'), bis = t('graph.bereich.bis');
  const feld = (achse, grenze, wort, name) => zahlfeld(wort, '', r(name), setzeBereich(name), 3, `${t('graph.bereich.' + achse)} ${wort}`);
  zeile(s, t('graph.bereich.x'), feld('x', 'min', von, 'xMin'), feld('x', 'max', bis, 'xMax'));
  zeile(s, t('graph.bereich.y'), feld('y', 'min', von, 'yMin'), feld('y', 'max', bis, 'yMax'));
  const einheitMm = (n) => () => { const q = obj(); return q && q.einheit ? q.einheit[n] / 10 : NaN; };
  const setzeEinheit = (n) => (v, kk) => {
    if (!(v > 0)) return false;
    const teil = merk.gleich ? { x: v * 10, y: v * 10 } : { [n]: v * 10 };
    return melde(aendere({ einheit: teil }, kk));
  };
  zeile(s, t('graph.einheit.x'), zahlfeld('', 'cm', einheitMm('x'), setzeEinheit('x'), 3));
  zeile(s, t('graph.einheit.y'), zahlfeld('', 'cm', einheitMm('y'), setzeEinheit('y'), 3));
  s.append(umschalter(t('graph.einheit.gleich'), () => merk.gleich, (w) => { merk.gleich = w; aktualisiere(); }));
  s.append(fehler);
  const reihe = el('div', 'graph-reihe');
  reihe.append(
    umschalter(t('graph.gitter'), () => (obj() || {}).gitter !== false, (w) => aendere({ gitter: w })),
    umschalter(t('graph.achsen'), () => (obj() || {}).achsen !== false, (w) => aendere({ achsen: w })),
    umschalter(t('graph.legende'), () => (obj() || {}).legende !== false, (w) => aendere({ legende: w })),
  );
  s.append(reihe);
  zeile(s, t('graph.winkel'), segment([['rad', t('graph.winkel.rad')], ['grad', t('graph.winkel.grad')]],
    () => (obj() || {}).winkel || 'rad', (w) => aendere({ winkel: w })));
  zeile(s, t('graph.beschriftung'), segment([['werte', t('graph.beschriftung.werte')], ['kurz', t('graph.beschriftung.kurz')], ['aus', t('graph.beschriftung.aus')]],
    () => (obj() || {}).beschriftung || 'werte', (w) => aendere({ beschriftung: w })));
  const titel = el('input', 'eig-feld eig-text');
  titel.type = 'text';
  titel.autocomplete = 'off';
  titel.maxLength = 60;
  titel.setAttribute('aria-label', t('graph.titelfeld'));
  titel.value = o.titel || '';
  let kette = null;
  titel.addEventListener('focus', () => { kette = neueId(); });
  titel.addEventListener('input', () => aendere({ titel: titel.value || null }, kette));
  titel.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); titel.blur(); } });
  aktualisierer.push(() => { if (document.activeElement !== titel) titel.value = (obj() || {}).titel || ''; });
  zeile(s, t('graph.titelfeld'), titel);
}

// MARK: Wertetabelle

function tabellenOpt(q) {
  const r = q.bereich;
  const von = liesZahl(merk.tvon), bis = liesZahl(merk.tbis), schritt = liesZahl(merk.tschritt);
  return {
    von: Number.isFinite(von) ? von : r.xMin,
    bis: Number.isFinite(bis) ? bis : r.xMax,
    schritt: schritt > 0 ? schritt : schoeneZahl(((Number.isFinite(bis) ? bis : r.xMax) - (Number.isFinite(von) ? von : r.xMin)) / 10, true),
  };
}

/// Wertetabelle als Text auf die Tafel (ein Text, eine Zeile je x); liefert die Kennung
export function tabelleAlsText(kk, o, opt = {}) {
  const tab = wertetabelle(o, opt);
  if (!tab.namen.length) return null;
  const st = tabellenStellen(tab);
  const text = tabellenZeilen(tab, st, true).map((z) => z.join('   |   ')).join('\n');
  const g = grenzen(o);
  const obj1 = { id: neueId(), typ: 'text', x: g[2] + 6, y: o.y, text, groesse: 4, stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' } };
  kk.fuehreAus({ art: 'hinzufuegen', seite: kk.seite().id, objekt: obj1 });
  kk.setzeAuswahl([obj1.id]);
  return obj1.id;
}

/// Wertetabelle als Tabelle auf die Tafel: je Spalte ein Text, Linie unter dem Kopf und nach der x-Spalte – in EINEM
/// Schritt; liefert die Kennungen
export function tabelleAufTafel(kk, o, opt = {}) {
  const tab = wertetabelle(o, opt);
  if (!tab.namen.length) return null;
  const st = tabellenStellen(tab);
  const zeilen = tabellenZeilen(tab, st, true);
  const g = 4, zh = g * 1.25, luecke = 5;
  const spalten = tab.kopf.map((_, c) => zeilen.map((z) => z[c]));
  const breiten = spalten.map((sp) => Math.max(...sp.map((s) => textBreite(s, g))));
  const x0 = grenzen(o)[2] + 6, y0 = o.y;
  const gesamt = breiten.reduce((a, b) => a + b + luecke, 0) - luecke;
  const k = kompiliere(o);
  const ids = [];
  const ops = [];
  const stil = (farbe) => ({ farbe, staerke: 0.5, art: 'voll' });
  let x = x0;
  spalten.forEach((sp, c) => {
    const fn = c > 0 ? k.fns.find((z) => z.name === tab.namen[c - 1]) : null;
    // Kopf und Werte getrennt, damit die Linie unter dem Kopf Platz hat
    const neu = { id: neueId(), typ: 'text', x, y: y0, text: sp[0], groesse: g, stil: stil(fn ? fn.farbe : 'tinte') };
    const werte = { id: neueId(), typ: 'text', x, y: y0 + zh + 1.5, text: sp.slice(1).join('\n'), groesse: g, stil: stil(fn ? fn.farbe : 'tinte') };
    ids.push(neu.id, werte.id);
    ops.push({ art: 'hinzufuegen', seite: kk.seite().id, objekt: neu }, { art: 'hinzufuegen', seite: kk.seite().id, objekt: werte });
    x += breiten[c] + luecke;
  });
  const linie = (von, bis) => ({ id: neueId(), typ: 'strecke', von, bis, stil: { farbe: 'tinte', staerke: 0.35, art: 'voll' } });
  const unter = linie([x0 - 1, y0 + zh + 0.6], [x0 + gesamt + 1, y0 + zh + 0.6]);
  const trenn = linie([x0 + breiten[0] + luecke / 2, y0], [x0 + breiten[0] + luecke / 2, y0 + zh * zeilen.length + 1.5]);
  ids.push(unter.id, trenn.id);
  ops.push({ art: 'hinzufuegen', seite: kk.seite().id, objekt: unter }, { art: 'hinzufuegen', seite: kk.seite().id, objekt: trenn });
  kk.fuehreAus({ art: 'gruppe', ops });
  kk.setzeAuswahl(ids);
  return ids;
}

function tabelle(o, wurzel) {
  const s = abschnitt(t('graph.abschnitt.tabelle'), wurzel);
  if (!merk.tvon && !merk.tbis) { merk.tvon = zahl(o.bereich.xMin, 3, { kuerzen: true }); merk.tbis = zahl(o.bereich.xMax, 3, { kuerzen: true }); merk.tschritt = zahl(schoeneZahl((o.bereich.xMax - o.bereich.xMin) / 10, true), 4, { kuerzen: true }); }
  zeile(s, t('graph.tabelle.von'), merkfeld('', 'tvon', t('graph.abschnitt.tabelle') + ' ' + t('graph.tabelle.von')), merkfeld('', 'tbis', t('graph.abschnitt.tabelle') + ' ' + t('graph.tabelle.bis')));
  zeile(s, t('graph.tabelle.schritt'), merkfeld('Δx =', 'tschritt', t('graph.abschnitt.tabelle') + ' ' + t('graph.tabelle.schritt')));
  const vorschau = el('div', 'graph-vorschau');
  vorschau.setAttribute('role', 'region');
  vorschau.tabIndex = 0;
  vorschau.setAttribute('aria-label', t('graph.abschnitt.tabelle'));
  s.append(vorschau);
  const f = () => {
    const q = obj(); if (!q) return;
    const tab = wertetabelle(q, tabellenOpt(q));
    vorschau.textContent = '';
    if (!tab.namen.length) { vorschau.append(el('p', 'graph-leer', t('graph.tabelle.leer'))); return; }
    const tb = el('table', 'graph-tabelle');
    const zeilen = tabellenZeilen(tab, 3);
    zeilen.slice(0, 13).forEach((z, i) => {
      const tr = el('tr');
      z.forEach((c) => tr.append(el(i === 0 ? 'th' : 'td', '', c)));
      tb.append(tr);
    });
    vorschau.append(tb);
    if (zeilen.length > 13) vorschau.append(el('p', 'graph-hinweis', `… ${zeilen.length - 1} ${'×'} ${tab.kopf.length}`));
  };
  aktualisierer.push(f);
  f();
  const reihe = el('div', 'graph-reihe');
  reihe.append(
    knopf(t('graph.tabelle.alsTabelle'), 'einfuegen', () => { const q = obj(); if (q && tabelleAufTafel(k, q, tabellenOpt(q))) meldung(t('graph.tabelle.eingefuegt'), { dauer: 2500 }); }),
    knopf(t('graph.tabelle.alsText'), 'text', () => { const q = obj(); if (q && tabelleAlsText(k, q, tabellenOpt(q))) meldung(t('graph.tabelle.eingefuegt'), { dauer: 2500 }); }),
    knopf(t('graph.tabelle.kopieren'), 'kopieren', async () => {
      const q = obj(); if (!q) return;
      try { await navigator.clipboard.writeText(tabellenText(wertetabelle(q, tabellenOpt(q)), 6)); meldung(t('graph.tabelle.kopiert'), { dauer: 2000 }); } catch (e) { meldung(t('graph.tabelle.nichtKopiert'), { dauer: 2500 }); }
    }),
  );
  s.append(reihe);
}

// MARK: Fenster

function zeichne() {
  if (!fen) return;
  const innen = fen.inhalt;
  const scroll = innen.scrollTop;
  innen.textContent = '';
  aktualisierer = [];
  const o = obj();
  if (!o) { innen.append(el('p', 'eig-leer', t('graph.keinGraph'))); return; }
  const wurzel = el('div', 'eig graph-fenster-inhalt');
  wurzel.dataset.id = o.id;
  inhaltEl = wurzel;
  funktionen(o, wurzel);
  parameter(o, wurzel);
  untersuchungen(o, wurzel);
  ergebnisse(o, wurzel);
  bereich(o, wurzel);
  tabelle(o, wurzel);
  const fuss = el('div', 'graph-fuss');
  fuss.append(knopf(t('graph.fertig'), 'haken', () => fen.schliessen(), 'haupt'));
  wurzel.append(fuss);
  innen.append(wurzel);
  innen.scrollTop = scroll;
}

function eingabeAktiv() {
  const a = document.activeElement;
  return !!(fen && a && fen.el.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
}

export function einrichten(kk) {
  k = kk;
  if (fen || typeof document === 'undefined') return fen;
  fen = fenster({ id: 'graph', titel: 'graph.titel', inhalt: el('div'), breite: 420, hoehe: 640, klasse: 'fenster-graph' });
  schutz = schuetzeKnoepfe(fen.el);
  k.an('operation', () => {
    if (eigene || !fen.offen) return;
    if (!obj()) { fen.schliessen(); return; }
    if (eingabeAktiv()) { aktualisiere(); return; }
    // fremde Änderung (Rückgängig, Wiederholen, anderes Fenster): Fenster neu aufbauen
    zeichne();
  });
  k.an('seite', () => { if (fen.offen && !obj()) fen.schliessen(); });
  k.an('sprache', () => { if (fen.offen) zeichne(); });
  k.an('auswahl', () => {
    if (!fen.offen) return;
    const ids = Array.from(k.zustand.auswahl).filter((i) => k.seite().objekte.some((o) => o.id === i && o.typ === 'graph'));
    if (ids.length === 1 && ids[0] !== id) bindeGraph(k, ids[0]);
  });
  return fen;
}

export function bindeGraph(kk, oid) {
  if (!fen || !fen.offen) return;
  if (id !== oid) { id = oid; zeichne(); }
}

/// öffnet das Fenster für den Graphen mit der Kennung oid
export function oeffneGraph(kk, oid) {
  einrichten(kk);
  if (!fen) return;
  id = oid;
  zeichne();
  fen.oeffnen({ fokus: false });
  if (schutz) schutz.geoeffnet();
  requestAnimationFrame(() => { const o = obj(); if (o) legeInFreieFlaeche(kk, fen, grenzen(o)); });
}
