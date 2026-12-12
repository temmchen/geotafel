// vektor.js (Fenster) – Fenster „Vektoren“ zur Auswahl: Name, Komponenten, Betrag und Richtungswinkel exakt
// eingeben, Anzeigen einzeln zuschalten, Pfeilspitze, Maßstab (Kräfte), Verknüpfung; Operationen mit einem Vektor
// (Parallel verschieben – wahlweise verknüpft –, Gegenvektor, Normalenvektor, Vielfaches k mit Schieberegler,
// Kraftzerlegung an der schiefen Ebene) und mit zwei Vektoren (Summe Kopf an Fuß oder als Parallelogramm, auf
// Wunsch animiert, Differenz, Linearkombination, Winkel, Skalarprodukt); bei mehr Vektoren die Resultierende.
// Reihenfolge der Auswahl = Reihenfolge der Antipp-Schritte (a zuerst, dann b); „Tauschen“ dreht sie um.
// Jede Operation ist EIN Rückgängig-Schritt. Änderungen an einem verknüpften Repräsentanten ändern alle
// (kern/verknuepfung.js).
//   einrichten(k)          Fenster anlegen (einmalig), öffnet sich beim Ereignis 'vektor-fenster'
//   vektorOps(k, art, opt) Operation einer Rechnung (für Tests und Tastatur): art 'summe' | 'parallelogramm' |
//                          'differenz' | 'gegen' | 'normale' | 'vielfach' | 'linear' | 'parallel' | 'winkel' |
//                          'skalar' | 'resultierende' | 'zerlegen' | 'loesen'; opt: { a, b, liste, k, r, s,
//                          verknuepft, alpha } – liefert { op, neu: [ids], formel?: { latex, x, y } }
import { fenster } from '../oberflaeche/fenster.js';
import { symbol, registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { zahl, liesZahl } from '../kern/zahlformat.js';
import { neueId, klon, grenzen } from '../modell/objekte.js';
import {
  komponenten, betrag, richtung, verschiebung, ausKomponenten, ausPolar, einheitMm, summeKopfAnFuss,
  summeParallelogramm, differenz, resultierende, repraesentant, mal, plus, normale, linearkombination,
  winkelZwischen, skalarprodukt, schiefeEbene, versatzDaneben, ergebnisName, nameLatex, zwischenstand,
  gleicherPunkt, KRAFT_MASSSTAB, ANZEIGEN, SPITZEN,
} from '../kern/vektor.js';
import { verknuepfteOps, partner, neueVerknuepfung } from '../kern/verknuepfung.js';
import { winkelBei } from '../kern/geometrie.js';
import { freieFlaeche } from '../instrumente/platte.js';
import { zeichneVektor } from '../ansicht/zeichner-vektor.js';
import { formelBereit } from '../ansicht/zeichner-formel.js';
import '../modell/typen-formel.js';
import '../ansicht/zeichner-formel.js';

const GRAD = Math.PI / 180;
const ANIMATION_MS = 750;
const ERGEBNIS_FARBE = 'rot';

let eingerichtet = null;
let vorschau = null;          // { objekte: [vektor], bis? } – Vorschau (Vielfaches) bzw. Animation in der aktiven Ebene

const SYM = {
  'vektor-summe': '<path d="M3 19L10 8"/><path d="M10 8l10 4"/><path d="M3 19L20 12" stroke-dasharray="2 2.4"/>',
  'vektor-parallel': '<path d="M3 15L12 6M12 15l9-9"/><path d="M8.5 6H12v3.5M17.5 6H21v3.5"/>',
  'vektor-gegen': '<path d="M4 12h16"/><path d="M8 8l-4 4 4 4"/>',
};
for (const [n, f] of Object.entries(SYM)) if (!hatSymbol(n)) registriereSymbol(n, f);

// ---------- Operationen (ohne DOM) ----------

const pruefe = (o) => o && o.typ === 'vektor';

/// Einheit (mm) für Vektoren dieser Seite (Raster)
export function einheitDerSeite(k) {
  return einheitMm(k.seite().papier);
}

/// Maßstab eines abgeleiteten Vektors: der seiner Quelle (ohne: 10 mm ≙ 1)
function massstabVon(k, o) {
  return o && o.massstab ? klon(o.massstab) : undefined;
}

/// neues Vektorobjekt
export function neuerVektor(k, von, bis, felder = {}) {
  const o = {
    id: neueId(), typ: 'vektor', von: [von[0], von[1]], bis: [bis[0], bis[1]],
    stil: { farbe: 'tinte', staerke: 0.5, art: 'voll' }, ...felder,
  };
  if (!o.name) delete o.name;
  if (!o.massstab) delete o.massstab;
  return o;
}

const kraft = (o) => !!(o && o.massstab && o.massstab.einheit);
const zahlName = (v) => zahl(v, 2, { kuerzen: true });

/// Kopie als Hilfsvektor (gestrichelt, ohne Anzeigen)
function hilfsVektor(k, quelle, rep) {
  const st = { ...(quelle.stil || {}), art: 'strich' };
  const o = neuerVektor(k, rep.von, rep.bis, { stil: st, hilfe: true, massstab: massstabVon(k, quelle) });
  if (rep.d) o.d = rep.d.slice();
  if (quelle.spitze) o.spitze = quelle.spitze;
  return o;
}

function ergebnisVektor(k, quelle, rep, name, farbe = ERGEBNIS_FARBE) {
  const st = { ...(quelle.stil || {}), farbe, art: 'voll' };
  const o = neuerVektor(k, rep.von, rep.bis, { stil: st, name, massstab: massstabVon(k, quelle) });
  if (rep.d) o.d = rep.d.slice();
  if (quelle.spitze) o.spitze = quelle.spitze;
  return o;
}

/// Ort einer Formel unter den Vektoren
function formelOrt(liste) {
  let x = Infinity, y = -Infinity;
  for (const o of liste) {
    x = Math.min(x, o.von[0], o.bis[0]);
    y = Math.max(y, o.von[1], o.bis[1]);
  }
  return [x, y + 8];
}

const latexZahl = (v, stellen = 2) => zahl(v, stellen, { kuerzen: true }).replace(',', '{,}').replace('−', '-');

export function vektorOps(k, art, opt = {}) {
  const seite = k.seite().id;
  const a = opt.a, b = opt.b;
  const e = einheitDerSeite(k);
  const neu = [];
  const hinzu = (o) => { neu.push(o.id); return { art: 'hinzufuegen', seite, objekt: o }; };
  const gruppe = (ops) => (ops.length ? { op: { art: 'gruppe', ops }, neu } : null);
  const name = (o) => o.name || 'a';
  switch (art) {
    case 'summe':
    case 'parallelogramm': {
      if (!pruefe(a) || !pruefe(b)) return null;
      const r = art === 'summe' ? summeKopfAnFuss(a, b) : summeParallelogramm(a, b);
      // Parallelogramm: die vorletzte Hilfe ist die Gegenseite zu a, alle anderen sind Kopien von b
      const ops = r.hilfen.map((h, i) => hinzu(hilfsVektor(k, art === 'parallelogramm' && i === r.hilfen.length - 2 ? a : b, h)));
      const n = kraft(a) && kraft(b) ? 'F_R' : ergebnisName('summe', [name(a), name(b)]);
      ops.push(hinzu(ergebnisVektor(k, a, r.ergebnis, n)));
      return gruppe(ops);
    }
    case 'differenz': {
      if (!pruefe(a) || !pruefe(b)) return null;
      const r = differenz(a, b);
      const ops = r.hilfen.map((h) => hinzu(hilfsVektor(k, b, h)));
      ops.push(hinzu(ergebnisVektor(k, a, r.ergebnis, ergebnisName('differenz', [name(a), name(b)]))));
      return gruppe(ops);
    }
    case 'resultierende': {
      const liste = (opt.liste || []).filter(pruefe);
      if (liste.length < 2) return null;
      const r = resultierende(liste);
      const ops = r.hilfen.map((h, i) => hinzu(hilfsVektor(k, liste[i + 1], h)));
      const n = liste.every(kraft) ? 'F_R' : ergebnisName('summe', liste.map(name));
      ops.push(hinzu(ergebnisVektor(k, liste[0], r.ergebnis, n)));
      return gruppe(ops);
    }
    case 'gegen': {
      if (!pruefe(a)) return null;
      // Gegenvektor neben a: vom versetzten Kopf zum versetzten Fuß
      const v = versatzDaneben(a, e);
      const rep = { von: plus(a.bis, v), bis: plus(a.von, v) };
      return gruppe([hinzu(ergebnisVektor(k, a, rep, ergebnisName('gegen', [name(a)]), (a.stil && a.stil.farbe) || 'tinte'))]);
    }
    case 'normale': {
      if (!pruefe(a)) return null;
      return gruppe([hinzu(ergebnisVektor(k, a, repraesentant(a.von, normale(verschiebung(a))), 'n', (a.stil && a.stil.farbe) || 'tinte'))]);
    }
    case 'vielfach': {
      if (!pruefe(a) || !Number.isFinite(opt.k)) return null;
      const rep = vielfachRep(a, opt.k, e);
      return gruppe([hinzu(ergebnisVektor(k, a, rep, ergebnisName('vielfach', [name(a)], [opt.k], zahlName)))]);
    }
    case 'linear': {
      if (!pruefe(a) || !pruefe(b) || !Number.isFinite(opt.r) || !Number.isFinite(opt.s)) return null;
      const ra = repraesentant(a.von, mal(opt.r, verschiebung(a)));
      const sb = repraesentant(ra.bis, mal(opt.s, verschiebung(b)));
      const erg = { von: a.von.slice(), bis: plus(a.von, linearkombination([[opt.r, verschiebung(a)], [opt.s, verschiebung(b)]])) };
      const ops = [hinzu(hilfsVektor(k, a, ra)), hinzu(hilfsVektor(k, b, sb))];
      ops.push(hinzu(ergebnisVektor(k, a, erg, ergebnisName('linear', [name(a), name(b)], [opt.r, opt.s], zahlName))));
      return gruppe(ops);
    }
    case 'parallel': {
      if (!pruefe(a)) return null;
      const v = opt.versatz || versatzDaneben(a, e);
      const d = verschiebung(a);
      const kopie = klon(a);
      kopie.id = neueId();
      // Komponenten bitgenau: d mitspeichern (bis − von kann bei freien Koordinaten in der letzten Stelle abweichen)
      Object.assign(kopie, repraesentant(plus(a.von, v), d));
      delete kopie.hilfe;
      const ops = [];
      if (opt.verknuepft) {
        const g = a.verknuepft || neueVerknuepfung();
        if (!a.verknuepft) ops.push({ art: 'aendern', seite, id: a.id, felder: { verknuepft: g } });
        kopie.verknuepft = g;
      } else delete kopie.verknuepft;
      ops.push(hinzu(kopie));
      return gruppe(ops);
    }
    case 'loesen': {
      if (!pruefe(a) || !a.verknuepft) return null;
      const rest = partner(k.seite().objekte, a);
      const ops = [{ art: 'aendern', seite, id: a.id, felder: { verknuepft: null } }];
      // bleibt nur ein Partner übrig, ist auch er nicht mehr verknüpft
      if (rest.length === 1) ops.push({ art: 'aendern', seite, id: rest[0].id, felder: { verknuepft: null } });
      return gruppe(ops);
    }
    case 'zerlegen': {
      if (!pruefe(a) || !Number.isFinite(opt.alpha)) return null;
      const z = schiefeEbene(verschiebung(a), opt.alpha);
      const l = Math.max(30, 2 * Math.hypot(...verschiebung(a)));
      const u = [Math.cos(z.ebene), -Math.sin(z.ebene)];
      const ops = [
        hinzu({ id: neueId(), typ: 'strecke', von: [a.von[0] - u[0] * l / 2, a.von[1] - u[1] * l / 2], bis: [a.von[0] + u[0] * l / 2, a.von[1] + u[1] * l / 2], stil: { farbe: 'grau', staerke: 0.5, art: 'voll' } }),
        hinzu(hilfsVektor(k, a, repraesentant(plus(a.von, z.hang), z.normal))),
        hinzu(hilfsVektor(k, a, repraesentant(plus(a.von, z.normal), z.hang))),
        hinzu(ergebnisVektor(k, a, repraesentant(a.von, z.hang), 'F_H', 'blau')),
        hinzu(ergebnisVektor(k, a, repraesentant(a.von, z.normal), 'F_N', 'gruen')),
      ];
      return gruppe(ops);
    }
    case 'winkel':
    case 'skalar': {
      if (!pruefe(a) || !pruefe(b)) return null;
      let latex;
      if (art === 'winkel') {
        const w = winkelZwischen(a, b);
        if (!Number.isFinite(w)) return null;
        latex = `\\angle(${nameLatex(name(a))},${nameLatex(b.name || 'b')})=${latexZahl(w / GRAD)}^\\circ`;
      } else {
        const einh = kraft(a) && kraft(b) && a.massstab.einheit === b.massstab.einheit ? `\\,\\mathrm{${a.massstab.einheit}^2}` : '';
        latex = `${nameLatex(name(a))}\\cdot ${nameLatex(b.name || 'b')}=${latexZahl(skalarprodukt(a, b))}${einh}`;
      }
      const [x, y] = formelOrt([a, b]);
      const ops = [];
      // Winkelbogen, wenn beide Vektoren am selben Fuß beginnen
      if (art === 'winkel' && gleicherPunkt(a.von, b.von, 1e-6)) {
        const gegen = winkelBei(a.von, a.bis, b.bis) <= 180;
        ops.push(hinzu({ id: neueId(), typ: 'winkel', scheitel: a.von.slice(), a: (gegen ? a : b).bis.slice(), b: (gegen ? b : a).bis.slice(), stellen: 1, stil: { farbe: (a.stil && a.stil.farbe) || 'tinte', staerke: 0.4, art: 'voll' } }));
      }
      return { op: ops.length ? { art: 'gruppe', ops } : null, neu, formel: { latex, x, y } };
    }
    default:
      return null;
  }
}

/// Repräsentant von k·a neben a (zwei Einheiten seitlich versetzt)
function vielfachRep(a, f, e) {
  return repraesentant(plus(a.von, versatzDaneben(a, e)), mal(f, verschiebung(a)));
}

/// führt eine Rechnung aus; Formeln (Winkel, Skalarprodukt) werden erst gesetzt und dann eingefügt.
/// Liefert ein Versprechen mit den Kennungen der neuen Objekte.
export async function fuehreVektorOpAus(k, art, opt = {}) {
  const r = vektorOps(k, art, opt);
  if (!r) return [];
  const ops = r.op ? [r.op] : [];
  const neu = r.neu.slice();
  if (r.formel) {
    const g = 6;
    let masse = null;
    try { const l = await formelBereit(r.formel.latex); if (l && l.b > 0) masse = [l.b, l.h]; } catch (e) { /* ohne Maße */ }
    const f = { id: neueId(), typ: 'formel', x: r.formel.x, y: r.formel.y, latex: r.formel.latex, groesse: g, stil: { farbe: (opt.a && opt.a.stil && opt.a.stil.farbe) || 'tinte' } };
    if (masse) f.masse = masse;
    ops.push({ art: 'hinzufuegen', seite: k.seite().id, objekt: f });
    neu.push(f.id);
  }
  if (!ops.length) return [];
  k.fuehreAus(ops.length === 1 ? ops[0] : { art: 'gruppe', ops });
  return neu;
}

// ---------- Animation der Summe ----------

const bewegungArm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/// lässt b' von b an seinen Platz wandern, dann wird die Operation ausgeführt
function animiereSumme(k, art, a, b) {
  const r = art === 'summe' ? summeKopfAnFuss(a, b) : summeParallelogramm(a, b);
  const ziel = r.hilfen[0].von;
  if (bewegungArm() || (gleicherPunkt(ziel, b.von) && art === 'parallelogramm')) return fuehreVektorOpAus(k, art, { a, b });
  return new Promise((fertig) => {
    const t0 = performance.now();
    const db = verschiebung(b);
    const schritt = (jetzt) => {
      const t = Math.min(1, (jetzt - t0) / ANIMATION_MS);
      const p = zwischenstand(b.von, ziel, t);
      vorschau = { objekte: [{ ...hilfsVektor(k, b, repraesentant(p, db)) }] };
      k.plane('aktiv');
      if (t < 1) requestAnimationFrame(schritt);
      else {
        vorschau = null;
        k.plane('aktiv');
        fuehreVektorOpAus(k, art, { a, b }).then(fertig);
      }
    };
    requestAnimationFrame(schritt);
  });
}

// ---------- Fenster ----------

export function einrichten(k) {
  if (eingerichtet) return eingerichtet;
  if (typeof document === 'undefined') return null;
    const t = k.t;
  const inhalt = document.createElement('div');
  inhalt.className = 'eig vektor-fenster';
  const f = fenster({ id: 'vektor', titel: 'vektor.titel', inhalt, breite: 400, hoehe: 640, klasse: 'fenster-vektor' });
  eingerichtet = f;

  let aktualisierer = [];
  let signatur = '';
  const merk = { verknuepft: true, animiert: true, k: 2, r: 2, s: 1, alpha: 30 };

  const vektoren = () => {
    const a = k.zustand.auswahl;
    if (!a.size) return [];
    const liste = k.seite().objekte;
    const erg = [];
    for (const id of a) { const o = liste.find((x) => x.id === id); if (o && o.typ === 'vektor' && !o.versteckt) erg.push(o); }
    return erg;
  };
  const aktuell = (id) => k.seite().objekte.find((o) => o.id === id) || null;

  // vorschau in der aktiven Ebene (über allem)
  k.zeichner.aktivOben.push((ctx, u) => {
    if (!vorschau) return;
    u.inWelt(ctx);
    ctx.globalAlpha = 0.75;
    for (const o of vorschau.objekte) zeichneVektor(ctx, o, u);
  });

  // MARK: Bausteine

  function abschnitt(text) {
    const s = document.createElement('section');
    s.className = 'eig-abschnitt';
    const h = document.createElement('h3');
    h.className = 'eig-ueberschrift';
    h.textContent = text;
    s.append(h);
    inhalt.append(s);
    return s;
  }

  function zeile(ort, text, ...steuer) {
    const z = document.createElement('div');
    z.className = 'eig-zeile';
    const n = document.createElement('span');
    n.className = 'eig-name';
    n.textContent = text;
    n.id = 'vk-' + neueId();
    const r = document.createElement('div');
    r.className = 'eig-werte';
    r.append(...steuer);
    z.append(n, r);
    for (const s of steuer) if (!s.getAttribute('aria-label')) s.setAttribute('aria-labelledby', n.id);
    ort.append(z);
    return z;
  }

  function knopf(text, sym, fn, klasse = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'knopf klein ' + klasse;
    b.innerHTML = (sym ? symbol(sym) : '') + '<span></span>';
    b.querySelector('span').textContent = text;
    b.setAttribute('aria-label', text);
    b.addEventListener('click', fn);
    return b;
  }

  function umschalter(text, lies, setze) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'knopf klein vektor-schalter';
    b.textContent = text;
    b.addEventListener('click', () => setze(b.getAttribute('aria-pressed') !== 'true'));
    aktualisierer.push(() => b.setAttribute('aria-pressed', String(!!lies())));
    return b;
  }

  /// Zahlenfeld: lies() → Zahl, setze(zahl, kette) → false bei ungültig
  function zahlfeld(praefix, einheit, lies, setze, stellen = 2) {
    const box = document.createElement('span');
    box.className = 'eig-zahl';
    if (praefix) { const p = document.createElement('span'); p.className = 'eig-praefix'; p.textContent = praefix; box.append(p); }
    const ein = document.createElement('input');
    ein.type = 'text';
    ein.inputMode = 'decimal';
    ein.autocomplete = 'off';
    ein.spellcheck = false;
    ein.className = 'eig-feld';
    if (praefix) ein.setAttribute('aria-label', praefix);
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
    if (einheit) { const u = document.createElement('span'); u.className = 'eig-einheit'; u.textContent = einheit; box.append(u); }
    aktualisierer.push(() => {
      if (document.activeElement === ein) return;
      const v = lies();
      ein.value = Number.isFinite(v) ? zahl(v, stellen, { kuerzen: true }) : '';
    });
    return box;
  }

  function textfeld(lies, setze, label) {
    const ein = document.createElement('input');
    ein.type = 'text';
    ein.className = 'eig-feld eig-text';
    ein.autocomplete = 'off';
    ein.spellcheck = false;
    ein.maxLength = 24;
    ein.setAttribute('aria-label', label);
    let kette = null;
    ein.addEventListener('focus', () => { kette = neueId(); });
    ein.addEventListener('input', () => setze(ein.value.trim(), kette));
    ein.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ein.blur(); } });
    aktualisierer.push(() => { if (document.activeElement !== ein) ein.value = lies() || ''; });
    return ein;
  }

  function aendere(o, felder, kette = null) {
    k.fuehreAus({ art: 'aendern', seite: k.seite().id, id: o.id, felder }, kette);
  }

  /// neue Komponenten (mm) für o und alle verknüpften Partner – EIN Schritt
  function setzeVerschiebung(o, d, kette) {
    const op = verknuepfteOps(k, o, d);
    if (op) k.fuehreAus(op, kette);
  }

  function ausfuehren(art, opt) {
    const neu = art === 'summe' || art === 'parallelogramm'
      ? (merk.animiert ? animiereSumme(k, art, opt.a, opt.b) : fuehreVektorOpAus(k, art, opt))
      : fuehreVektorOpAus(k, art, opt);
    Promise.resolve(neu).then((ids) => {
      if (art === 'parallel' && ids && ids.length) k.setzeAuswahl(ids);
    });
  }

  // MARK: Abschnitte

  function einVektor(a) {
    const id = a.id;
    const q = () => aktuell(id);
    const e = einheitDerSeite(k);
    const einh = () => { const o = q(); return o && o.massstab && o.massstab.einheit ? o.massstab.einheit : ''; };
    const s = abschnitt(t('vektor.abschnitt.vektor', a.name || ''));
    zeile(s, t('vektor.name'), textfeld(() => (q() || {}).name, (v, kk) => {
      const o = q(); if (!o || (o.name || '') === v) return;
      aendere(o, { name: v || null }, kk);
    }, t('vektor.name')));
    zeile(s, t('vektor.komponenten'),
      zahlfeld('x', einh(), () => komponenten(q())[0], (v, kk) => {
        const o = q(); const c = komponenten(o);
        setzeVerschiebung(o, ausKomponenten([v, c[1]], 10, o.massstab), kk);
      }),
      zahlfeld('y', einh(), () => komponenten(q())[1], (v, kk) => {
        const o = q(); const c = komponenten(o);
        setzeVerschiebung(o, ausKomponenten([c[0], v], 10, o.massstab), kk);
      }));
    zeile(s, t('vektor.betrag'), zahlfeld('', einh(), () => betrag(q()), (v, kk) => {
      if (!(v >= 0)) return false;
      const o = q();
      setzeVerschiebung(o, ausPolar(v, richtung(o), 10, o.massstab), kk);
      return true;
    }));
    zeile(s, t('vektor.winkel'), zahlfeld('', '°', () => richtung(q()) / GRAD, (v, kk) => {
      const o = q();
      setzeVerschiebung(o, ausPolar(betrag(o), v * GRAD, 10, o.massstab), kk);
    }));
    // Spitze
    const spitzen = document.createElement('div');
    spitzen.className = 'segment eig-segment';
    spitzen.setAttribute('role', 'radiogroup');
    for (const sp of SPITZEN) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'segment-knopf';
      b.setAttribute('role', 'radio');
      b.textContent = t('vektor.spitze.' + sp);
      b.addEventListener('click', () => { const o = q(); if (o) aendere(o, { spitze: sp === 'pfeil' ? null : sp }); });
      aktualisierer.push(() => b.setAttribute('aria-checked', String(((q() || {}).spitze || 'pfeil') === sp)));
      spitzen.append(b);
    }
    zeile(s, t('vektor.spitze'), spitzen);
    // Verknüpfung
    const n = partner(k.seite().objekte, a).length;
    if (a.verknuepft && n) {
      const p = document.createElement('p');
      p.className = 'vektor-hinweis';
      p.textContent = t('vektor.verknuepft', n);
      s.append(p, knopf(t('vektor.loesen'), 'loesen', () => ausfuehren('loesen', { a: q() })));
    }

    const sa = abschnitt(t('vektor.abschnitt.anzeigen'));
    const reihe = document.createElement('div');
    reihe.className = 'vektor-reihe';
    for (const an of ANZEIGEN) {
      reihe.append(umschalter(t('vektor.anzeige.' + an), () => ((q() || {}).anzeige || {})[an], (w) => {
        const o = q(); if (!o) return;
        const neu = { ...(o.anzeige || {}) };
        if (w) neu[an] = true; else delete neu[an];
        aendere(o, { anzeige: Object.keys(neu).length ? neu : null });
      }));
    }
    sa.append(reihe);

    const so = abschnitt(t('vektor.abschnitt.einer'));
    const r1 = document.createElement('div');
    r1.className = 'vektor-reihe';
    r1.append(
      knopf(t('vektor.parallel'), 'vektor-parallel', () => ausfuehren('parallel', { a: q(), verknuepft: merk.verknuepft })),
      umschalter(t('vektor.parallelVerknuepft'), () => merk.verknuepft, (w) => { merk.verknuepft = w; aktualisiere(); }),
    );
    so.append(r1);
    const r2 = document.createElement('div');
    r2.className = 'vektor-reihe';
    r2.append(
      knopf(t('vektor.gegen'), 'vektor-gegen', () => ausfuehren('gegen', { a: q() })),
      knopf(t('vektor.normale'), null, () => ausfuehren('normale', { a: q() })),
    );
    so.append(r2);
    // Vielfaches mit Schieberegler und Vorschau
    const regler = document.createElement('input');
    regler.type = 'range';
    regler.min = '-3'; regler.max = '3'; regler.step = '0.5';
    regler.value = String(merk.k);
    regler.setAttribute('aria-label', t('vektor.vielfach'));
    regler.className = 'vektor-regler';
    const kWert = document.createElement('output');
    kWert.className = 'vektor-wert';
    const zeigeVorschau = () => {
      const o = q(); if (!o) return;
      vorschau = { objekte: [ergebnisVektor(k, o, vielfachRep(o, merk.k, e), ergebnisName('vielfach', [o.name || 'a'], [merk.k], zahlName))] };
      k.plane('aktiv');
    };
    const ohneVorschau = () => { if (vorschau) { vorschau = null; k.plane('aktiv'); } };
    regler.addEventListener('input', () => { merk.k = Number(regler.value); kWert.value = 'k = ' + zahl(merk.k, 1, { kuerzen: true }); zeigeVorschau(); });
    regler.addEventListener('pointerdown', zeigeVorschau);
    regler.addEventListener('change', ohneVorschau);
    regler.addEventListener('blur', ohneVorschau);
    kWert.value = 'k = ' + zahl(merk.k, 1, { kuerzen: true });
    zeile(so, t('vektor.vielfach'), regler, kWert, knopf(t('vektor.einfuegen'), null, () => { ohneVorschau(); ausfuehren('vielfach', { a: q(), k: merk.k }); }));

    const sk = abschnitt(t('vektor.abschnitt.kraefte'));
    if (kraft(a)) {
      zeile(sk, t('vektor.massstab'),
        zahlfeld('', a.massstab.einheit, () => { const o = q(); return o && o.massstab ? o.massstab.wert / o.massstab.mm * 10 : NaN; }, (v, kk) => {
          if (!(v > 0)) return false;
          const o = q(); aendere(o, { massstab: { ...o.massstab, mm: 10, wert: v } }, kk); return true;
        }));
      sk.append(knopf(t('vektor.ohneKraft'), null, () => { const o = q(); aendere(o, { massstab: null }); }));
    } else {
      sk.append(knopf(t('vektor.alsKraft'), null, () => { const o = q(); aendere(o, { massstab: { ...KRAFT_MASSSTAB } }); }));
    }
    zeile(sk, t('vektor.neigung'), zahlfeld('', '°', () => merk.alpha, (v) => { if (!(v > 0 && v < 90)) return false; merk.alpha = v; return true; }, 1),
      knopf(t('vektor.zerlegen'), null, () => ausfuehren('zerlegen', { a: q(), alpha: merk.alpha * GRAD })));
  }

  function zweiVektoren(liste) {
    const [a, b] = liste;
    const s = abschnitt(t('vektor.abschnitt.zwei'));
    const kopf = document.createElement('p');
    kopf.className = 'vektor-hinweis';
    kopf.textContent = `a = ${a.name || '—'}, b = ${b.name || '—'}`;
    s.append(kopf);
    const r0 = document.createElement('div');
    r0.className = 'vektor-reihe';
    r0.append(knopf(t('vektor.tauschen'), null, () => {
      const ids = Array.from(k.zustand.auswahl);
      const ia = ids.indexOf(a.id), ib = ids.indexOf(b.id);
      [ids[ia], ids[ib]] = [ids[ib], ids[ia]];
      k.setzeAuswahl(ids);
    }));
    s.append(r0);
    const r1 = document.createElement('div');
    r1.className = 'vektor-reihe';
    r1.append(
      knopf(t('vektor.summeKopf'), 'vektor-summe', () => ausfuehren('summe', { a, b })),
      knopf(t('vektor.summeParallelogramm'), null, () => ausfuehren('parallelogramm', { a, b })),
      umschalter(t('vektor.animiert'), () => merk.animiert, (w) => { merk.animiert = w; aktualisiere(); }),
    );
    s.append(r1);
    const r2 = document.createElement('div');
    r2.className = 'vektor-reihe';
    r2.append(knopf(t('vektor.differenz') + ' a − b', null, () => ausfuehren('differenz', { a, b })));
    s.append(r2);
    zeile(s, t('vektor.linear'),
      zahlfeld('r', '', () => merk.r, (v) => { merk.r = v; return true; }, 2),
      zahlfeld('s', '', () => merk.s, (v) => { merk.s = v; return true; }, 2),
      knopf(t('vektor.einfuegen'), null, () => ausfuehren('linear', { a, b, r: merk.r, s: merk.s })));
    const w = winkelZwischen(a, b);
    zeile(s, t('vektor.winkelZwischen'), ergebnis(Number.isFinite(w) ? zahl(w / GRAD, 2, { kuerzen: true }) + '°' : '–'),
      knopf(t('vektor.alsFormel'), null, () => ausfuehren('winkel', { a, b })));
    zeile(s, t('vektor.skalar'), ergebnis(zahl(skalarprodukt(a, b), 2, { kuerzen: true })),
      knopf(t('vektor.alsFormel'), null, () => ausfuehren('skalar', { a, b })));
  }

  function ergebnis(text) {
    const o = document.createElement('output');
    o.className = 'vektor-wert';
    o.textContent = text;
    return o;
  }

  function mehrere(liste) {
    const s = abschnitt(t('vektor.resultierende'));
    s.append(knopf(t('vektor.resultierende'), 'vektor-summe', () => ausfuehren('resultierende', { liste })));
  }

  // MARK: Aufbau

  function bauen() {
    aktualisierer = [];
    inhalt.textContent = '';
    const liste = vektoren();
    signatur = sig();
    if (!liste.length) {
      const p = document.createElement('p');
      p.className = 'eig-leer';
      p.textContent = t('vektor.leer');
      inhalt.append(p);
      return;
    }
    if (liste.length > 1) {
      const p = document.createElement('p');
      p.className = 'eig-kopf';
      p.textContent = t('vektor.anzahl', liste.length);
      inhalt.append(p);
    }
    if (liste.length === 2) zweiVektoren(liste);
    if (liste.length >= 2) mehrere(liste);
    einVektor(liste[0]);
    aktualisiere();
  }

  function sig() {
    return vektoren().map((o) => `${o.id}:${o.name || ''}:${o.verknuepft || ''}:${o.massstab ? o.massstab.einheit + o.massstab.wert : ''}`).join('|')
      + '#' + k.seite().id + '#' + vektoren().map((o) => verschiebung(o).join(',')).join(';');
  }

  function aktualisiere() {
    for (const fn of aktualisierer) { try { fn(); } catch (err) { console.error(err); } }
  }

  let geplant = false;
  function spaeter() {
    if (!f.offen || geplant) return;
    geplant = true;
    requestAnimationFrame(() => {
      geplant = false;
      if (!f.offen) return;
      // während einer Eingabe nur nachführen (sonst verlöre das Feld den Fokus)
      const fokus = inhalt.contains(document.activeElement) && document.activeElement.tagName === 'INPUT';
      if (sig() !== signatur && !fokus) bauen(); else aktualisiere();
    });
  }

  /// legt das Fenster in die freie Fläche (ohne Leisten), nicht über die gewählten Vektoren
  function platziere() {
    const liste = vektoren();
    if (!liste.length || !f.offen) return;
    const fl = k.flaeche.getBoundingClientRect(), ap = k.app.getBoundingClientRect();
    const [x0, y0, x1, y1] = freieFlaeche(k);
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const o of liste) {
      const g = grenzen(o);
      for (const [wx, wy] of [[g[0], g[1]], [g[2], g[3]]]) {
        const [sx, sy] = k.kamera.zuSchirm(wx, wy);
        bx0 = Math.min(bx0, sx); bx1 = Math.max(bx1, sx); by0 = Math.min(by0, sy); by1 = Math.max(by1, sy);
      }
    }
    const [w, h] = f.groesse;
    const rand = 12;
    const passt = (x, y) => x >= x0 && y >= y0 && x + w <= x1 && y + h <= y1;
    const frei = (x, y) => x + w <= bx0 - rand || x >= bx1 + rand || y + h <= by0 - rand || y >= by1 + rand;
    const jetzt = f.el.getBoundingClientRect();
    const jx = jetzt.left - fl.left, jy = jetzt.top - fl.top;
    if (passt(jx, jy) && frei(jx, jy)) return;              // liegt schon gut
    const y = Math.max(y0 + rand, Math.min(y1 - h - rand, (by0 + by1) / 2 - h / 2));
    const kandidaten = [[bx1 + rand * 2, y], [bx0 - w - rand * 2, y], [x1 - w - rand, y0 + rand], [x0 + rand, y0 + rand],
      [x1 - w - rand, y1 - h - rand], [x0 + rand, y1 - h - rand]];
    const ziel = kandidaten.find(([x, yy]) => passt(x, yy) && frei(x, yy))
      || kandidaten.find(([x, yy]) => passt(x, yy)) || null;
    if (ziel) f.setzeLage(ziel[0] + fl.left - ap.left, ziel[1] + fl.top - ap.top);
  }

  // { offen: true, tipp: true } = durch Antippen auf der Tafel geöffnet: kein Fokus ins Fenster (Entf löscht weiter
  // die Auswahl), Fenster neben die Vektoren legen
  k.an('vektor-fenster', (d) => {
    const tipp = !!(d && d.tipp);
    if (d && d.offen) f.oeffnen({ fokus: !tipp }); else if (d && d.offen === false) f.schliessen(); else f.umschalten();
    if (f.offen) bauen();
    if (f.offen && tipp) platziere();
  });
  k.an('auswahl', spaeter);
  k.an('objekte', spaeter);
  k.an('seite', spaeter);
  k.an('sprache', () => { if (f.offen) bauen(); });
  if (f.offen) bauen();
  return f;
}

