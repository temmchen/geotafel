// eigenschaften.js – Fenster „Eigenschaften“ der Auswahl: Farbe, Stärke, Strichart, Deckkraft, Pfeilspitzen,
// Füllung (Farbe, Schraffur), Beschriftung und – bei einem einzelnen Objekt – die Werte zum exakten Eingeben
// (Länge, Winkel, Koordinaten, Radius …; Komma oder Punkt, Längen in cm oder mm, y nach oben wie im
// Koordinatensystem). Bei mehreren Objekten stehen nur gemeinsame Felder da, gemischte Werte als „—“.
// Jede Änderung ist ein Rückgängig-Schritt; Eingaben in ein Feld werden zusammengefasst (Kette je Fokus).
// Öffnet sich beim Ereignis 'eigenschaften-oeffnen' (ohne Daten: umschalten, { offen: true }: öffnen).
import { fenster } from '../oberflaeche/fenster.js';
import { symbol } from '../oberflaeche/symbole.js';
import { STIFT_FARBEN, farbe as farbWert, tafel } from '../ansicht/stile.js';
import { zahl, liesZahl } from '../kern/zahlformat.js';
import { neueId } from '../modell/objekte.js';
import { flach } from '../modell/typen-gruppe.js';
import { stilOps, feldOps, gemeinsam, sperrOps } from '../kern/auswahl.js';
import { winkelWert, winkelBogen } from '../modell/typen-geo.js';
import { richtungGrad, winkelBei } from '../kern/geometrie.js';
import { naechsterMassName } from '../kern/mass.js';
import { SCHRAFFUREN, SCHRAFFUR_ABSTAND, musterSvg } from '../ansicht/schraffur.js';
import { oeffneNamenEingabe } from './namen-eingabe.js';

const EINHEIT_SCHLUESSEL = 'geotafel.eigenschaften.einheit';
const FUELL_FARBEN = ['gelb', 'gruen', 'tuerkis', 'blau', 'violett', 'rosa', 'rot', 'orange', 'grau', 'tinte'];
const ARTEN = { voll: '', strich: '5 3.5', punkt: '0.01 4.2', strichpunkt: '7 3.2 0.01 3.2' };
const SPITZEN = ['keine', 'pfeil', 'punkt'];
const MIT_PFEILEN = new Set(['strecke', 'strich', 'bogen']);
const MIT_NAME = new Set(['punkt', 'winkel', 'mass']);
const MIT_BESCHRIFTUNG = new Set(['strecke', 'gerade', 'halbgerade', 'polygon', 'rechteck', 'kreis', 'bogen', 'ellipse']);
const MAX_ECKEN = 10;
const GRAD = Math.PI / 180;

let eingerichtet = null;

const fuellbar = (o) => o.typ === 'rechteck' || o.typ === 'kreis' || o.typ === 'ellipse' || (o.typ === 'polygon' && o.geschlossen);
const mitStrich = (o) => o.typ !== 'text';

function linieSvg(muster) {
  return '<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><line x1="3.5" y1="12" x2="20.5" y2="12" ' +
    `stroke="currentColor" stroke-width="2.4" stroke-linecap="round"${muster ? ` stroke-dasharray="${muster}"` : ''}/></svg>`;
}

function spitzeSvg(art, links) {
  const x = links ? 5 : 19, d = links ? 1 : -1;
  let kopf = '';
  if (art === 'pfeil') kopf = `<path d="M${x + 5 * d} 8L${x} 12l${5 * d} 4" fill="none"/>`;
  else if (art === 'punkt') kopf = `<circle cx="${x}" cy="12" r="2.6" fill="currentColor" stroke="none"/>`;
  return '<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" ' +
    `stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16"/>${kopf}</svg>`;
}

const schraffurSvg = musterSvg;

const rad = (g) => g * GRAD;
const richtungVon = (a, b) => richtungGrad(a[0], a[1], b[0], b[1]);
const punktIn = (p, l, grad) => [p[0] + l * Math.cos(rad(grad)), p[1] - l * Math.sin(rad(grad))];

/// Werte je Typ: [{ text, felder: [{ praefix?, art: 'laenge' | 'koord' | 'grad', lies(o), setze(o, v), positiv? }] }]
/// lies/setze arbeiten in mm bzw. Grad; Koordinaten mit y nach oben (y = −Welt-y)
function werteVon(o) {
  const x = (lies, setze) => ({ praefix: 'x', art: 'koord', lies, setze });
  const y = (lies, setze) => ({ praefix: 'y', art: 'koord', lies, setze });
  const punktFelder = (feld, ganz = null) => [
    x((q) => q[feld][0], (q, v) => (ganz ? ganz(q, [v - q[feld][0], 0]) : { [feld]: [v, q[feld][1]] })),
    y((q) => -q[feld][1], (q, v) => (ganz ? ganz(q, [0, -v - q[feld][1]]) : { [feld]: [q[feld][0], -v] })),
  ];
  const verschiebeGerade = (q, [dx, dy]) => ({ von: [q.von[0] + dx, q.von[1] + dy], bis: [q.bis[0] + dx, q.bis[1] + dy] });
  switch (o.typ) {
    case 'punkt':
      return [{ text: 'eig.koordinaten', felder: [x((q) => q.x, (q, v) => ({ x: v })), y((q) => -q.y, (q, v) => ({ y: -v }))] }];
    case 'strecke':
      return [
        { text: 'eig.laenge', felder: [{ art: 'laenge', positiv: true, lies: (q) => Math.hypot(q.bis[0] - q.von[0], q.bis[1] - q.von[1]),
          setze: (q, v) => ({ bis: punktIn(q.von, v, q.bis[0] === q.von[0] && q.bis[1] === q.von[1] ? 0 : richtungVon(q.von, q.bis)) }) }] },
        { text: 'eig.richtung', felder: [{ art: 'grad', lies: (q) => richtungVon(q.von, q.bis),
          setze: (q, v) => ({ bis: punktIn(q.von, Math.hypot(q.bis[0] - q.von[0], q.bis[1] - q.von[1]), v) }) }] },
        { text: 'eig.anfang', felder: punktFelder('von') },
        { text: 'eig.ende', felder: punktFelder('bis') },
      ];
    case 'gerade':
    case 'halbgerade':
      return [
        { text: 'eig.richtung', felder: [{ art: 'grad', lies: (q) => richtungVon(q.von, q.bis),
          setze: (q, v) => ({ bis: punktIn(q.von, Math.max(1, Math.hypot(q.bis[0] - q.von[0], q.bis[1] - q.von[1])), v) }) }] },
        { text: o.typ === 'gerade' ? 'eig.punkt' : 'eig.anfang', felder: punktFelder('von', verschiebeGerade) },
      ];
    case 'kreis':
      return [
        { text: 'eig.radius', felder: [{ art: 'laenge', positiv: true, lies: (q) => q.r, setze: (q, v) => ({ r: v }) }] },
        { text: 'eig.durchmesser', felder: [{ art: 'laenge', positiv: true, lies: (q) => 2 * q.r, setze: (q, v) => ({ r: v / 2 }) }] },
        { text: 'eig.mitte', felder: punktFelder('mitte') },
      ];
    case 'bogen':
      return [
        { text: 'eig.radius', felder: [{ art: 'laenge', positiv: true, lies: (q) => q.r, setze: (q, v) => ({ r: v }) }] },
        { text: 'eig.mitte', felder: punktFelder('mitte') },
        { text: 'eig.anfangswinkel', felder: [{ art: 'grad', lies: (q) => q.start / GRAD,
          setze: (q, v) => ({ start: rad(v), ende: rad(v) + (q.ende - q.start) }) }] },
        { text: 'eig.bogenwinkel', felder: [{ art: 'grad', positiv: true, max: 360, lies: (q) => (q.ende - q.start) / GRAD,
          setze: (q, v) => ({ ende: q.start + rad(v) }) }] },
      ];
    case 'ellipse':
      return [
        { text: 'eig.halbachseA', felder: [{ art: 'laenge', positiv: true, lies: (q) => q.rx, setze: (q, v) => ({ rx: v }) }] },
        { text: 'eig.halbachseB', felder: [{ art: 'laenge', positiv: true, lies: (q) => q.ry, setze: (q, v) => ({ ry: v }) }] },
        { text: 'eig.drehung', felder: [{ art: 'grad', lies: (q) => (q.drehung || 0) / GRAD, setze: (q, v) => ({ drehung: rad(v) }) }] },
        { text: 'eig.mitte', felder: punktFelder('mitte') },
      ];
    case 'rechteck': {
      const mitte = (q) => [q.x + q.b / 2, q.y + q.h / 2];
      return [
        { text: 'eig.breite', felder: [{ art: 'laenge', positiv: true, lies: (q) => q.b, setze: (q, v) => ({ x: mitte(q)[0] - v / 2, b: v }) }] },
        { text: 'eig.hoehe', felder: [{ art: 'laenge', positiv: true, lies: (q) => q.h, setze: (q, v) => ({ y: mitte(q)[1] - v / 2, h: v }) }] },
        { text: 'eig.drehung', felder: [{ art: 'grad', lies: (q) => (q.drehung || 0) / GRAD, setze: (q, v) => ({ drehung: v ? rad(v) : null }) }] },
        { text: 'eig.mitte', felder: [
          x((q) => mitte(q)[0], (q, v) => ({ x: v - q.b / 2 })),
          y((q) => -mitte(q)[1], (q, v) => ({ y: -v - q.h / 2 })),
        ] },
      ];
    }
    case 'polygon': {
      const n = Math.floor((o.punkte || []).length / 2);
      if (n > MAX_ECKEN) return [];
      const erg = [];
      for (let i = 0; i < n; i++) {
        erg.push({ text: 'eig.ecke', nummer: i + 1, felder: [
          x((q) => q.punkte[2 * i], (q, v) => { const p = q.punkte.slice(); p[2 * i] = v; return { punkte: p }; }),
          y((q) => -q.punkte[2 * i + 1], (q, v) => { const p = q.punkte.slice(); p[2 * i + 1] = -v; return { punkte: p }; }),
        ] });
      }
      return erg;
    }
    case 'winkel':
      return [
        { text: 'eig.winkelgroesse', felder: [{ art: 'grad', positiv: true, max: 359.99, lies: (q) => winkelWert(q),
          setze: (q, v) => {
            // Schenkel a bleibt; der gezeigte Bogen behält seine Seite
            const s = q.scheitel, w = winkelBei(s, q.a, q.b);
            const vonA = q.ueberstumpf ? w >= 180 : w <= 180;
            const l = Math.max(1, Math.hypot(q.b[0] - s[0], q.b[1] - s[1]));
            const ra = richtungVon(s, q.a);
            return { b: punktIn(s, l, vonA ? ra + v : ra - v), ueberstumpf: v > 180 ? true : null };
          } }] },
        { text: 'eig.bogenradius', felder: [{ art: 'laenge', positiv: true, lies: (q) => q.radius || 9, setze: (q, v) => ({ radius: v }) }] },
      ];
    case 'text':
      return [{ text: 'eig.lage', felder: [x((q) => q.x, (q, v) => ({ x: v })), y((q) => -q.y, (q, v) => ({ y: -v }))] }];
    default:
      return [];
  }
}

export function einrichten(k) {
  if (eingerichtet) return eingerichtet;
  const t = k.t;
  const inhalt = document.createElement('div');
  inhalt.className = 'eig';
  const f = fenster({ id: 'eigenschaften', titel: 'eig.titel', inhalt, breite: 380, hoehe: 600, klasse: 'fenster-eigenschaften' });
  eingerichtet = f;

  let aktualisierer = [];
  let signatur = '';
  let einheit = 'cm';
  try { if (localStorage.getItem(EINHEIT_SCHLUESSEL) === 'mm') einheit = 'mm'; } catch (e) { /* gesperrt */ }

  // MARK: Auswahl und Änderungen

  const gewaehlt = () => {
    const a = k.zustand.auswahl;
    return a.size ? k.seite().objekte.filter((o) => a.has(o.id) && !o.versteckt) : [];
  };
  const ziel = () => gewaehlt().filter((o) => !o.gesperrt);

  function aendere(fn, kette = null) {
    const op = feldOps(k.seite().id, ziel(), fn);
    if (op) k.fuehreAus(op, kette);
  }
  function aendereStil(felder, kette = null) {
    const op = stilOps(k.seite().id, ziel(), felder);
    if (op) k.fuehreAus(op, kette);
  }

  /// gemeinsamer Stilwert (Gruppen: über die Kinder)
  function stilWert(feld, gleich, standard) {
    return gemeinsam(flach(ziel()), (o) => { const v = (o.stil || {})[feld]; return v === undefined ? standard : v; }, gleich);
  }

  // MARK: Bausteine

  function abschnitt(schluessel) {
    const s = document.createElement('section');
    s.className = 'eig-abschnitt';
    const h = document.createElement('h3');
    h.className = 'eig-ueberschrift';
    h.textContent = t(schluessel);
    s.append(h);
    inhalt.append(s);
    return s;
  }

  /// Zeichen „—“ neben dem Namen einer Zeile, sichtbar bei gemischten Werten
  function gemischtEl() {
    const gem = document.createElement('span');
    gem.className = 'eig-gemischt';
    gem.textContent = '—';
    gem.hidden = true;
    gem.title = t('eig.gemischt');
    return gem;
  }

  /// Zeile mit Namen und Bedienelement; gem = gemischtEl() oder null; breit = Bedienelement in eigener Zeile
  function zeile(ort, text, steuer, gem = null, breit = false) {
    const z = document.createElement('div');
    z.className = 'eig-zeile' + (breit ? ' breit' : '');
    const n = document.createElement('span');
    n.className = 'eig-name';
    n.textContent = text;
    n.id = 'eig-' + neueId();
    if (gem) n.append(' ', gem);
    z.append(n, steuer);
    steuer.setAttribute('aria-labelledby', n.id);
    ort.append(z);
    return z;
  }

  /// Segmentwahl (Optionsgruppe): werte = [{ wert, text, svg? }], lies() → { wert, gemischt }, waehle(wert)
  function segment(werte, lies, waehle, gem) {
    const g = document.createElement('div');
    g.className = 'segment eig-segment';
    g.setAttribute('role', 'radiogroup');
    const knoepfe = werte.map((w) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.className = 'segment-knopf' + (w.svg ? ' mit-symbol' : '');
      b.dataset.wert = String(w.wert);
      if (w.svg) { b.innerHTML = w.svg; b.setAttribute('aria-label', w.text); b.title = w.text; } else b.textContent = w.text;
      b.addEventListener('click', () => waehle(w.wert));
      g.append(b);
      return b;
    });
    aktualisierer.push(() => {
      const { wert, gemischt } = lies();
      knoepfe.forEach((b, i) => {
        const an = !gemischt && werte[i].wert === wert;
        b.setAttribute('aria-checked', String(an));
        b.tabIndex = an ? 0 : -1;
      });
      if (!knoepfe.some((b) => b.tabIndex === 0)) knoepfe[0].tabIndex = 0;
      if (gem) gem.hidden = !gemischt;
    });
    return g;
  }

  /// Farbwahl: Palette, optional „keine“, eigene Farbe
  function farbwahl(namen, lies, waehle, mitKeine, gem) {
    const box = document.createElement('div');
    box.className = 'eig-farben';
    box.setAttribute('role', 'radiogroup');
    const tafelName = (k.seite() && k.seite().tafel) || 'weiss';
    box.style.setProperty('--tafelgrund', tafel(tafelName).grund);
    const knoepfe = [];
    const neu = (wert, inner, text) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'eig-farbe';
      b.setAttribute('role', 'radio');
      b.dataset.wert = wert === null ? 'keine' : wert;
      b.setAttribute('aria-label', text);
      b.title = text;
      b.innerHTML = inner;
      b.addEventListener('click', () => waehle(wert));
      box.append(b);
      knoepfe.push([b, wert]);
    };
    if (mitKeine) neu(null, '<span class="eig-fleck eig-keine"></span>', t('eig.keine'));
    for (const n of namen) neu(n, `<span class="eig-fleck" style="background:${farbWert(n, tafelName, k.einstellungen.palette)}"></span>`, t('farbe.' + n));
    const eigen = document.createElement('label');
    eigen.className = 'eig-farbe eig-eigen';
    eigen.title = t('ui.eigeneFarbe');
    eigen.innerHTML = symbol('palette') + '<span class="eig-fleck"></span>';
    const ein = document.createElement('input');
    ein.type = 'color';
    ein.setAttribute('aria-label', t('ui.eigeneFarbe'));
    let kette = null;
    ein.addEventListener('focus', () => { kette = neueId(); });
    ein.addEventListener('input', () => waehle(ein.value.toUpperCase(), kette));
    eigen.append(ein);
    box.append(eigen);
    aktualisierer.push(() => {
      const { wert, gemischt } = lies();
      for (const [b, w] of knoepfe) b.setAttribute('aria-checked', String(!gemischt && (w === wert || (w === null && !wert))));
      const istEigen = !gemischt && typeof wert === 'string' && wert[0] === '#';
      eigen.classList.toggle('an', istEigen);
      eigen.querySelector('.eig-fleck').style.background = istEigen ? wert : 'transparent';
      if (istEigen && /^#[0-9a-f]{6}$/i.test(wert) && document.activeElement !== ein) ein.value = wert.toLowerCase();
      if (gem) gem.hidden = !gemischt;
    });
    return box;
  }

  /// Zahlenfeld: anzeige(v) → Text, lies() → { wert, gemischt }, setze(zahl, kette) → false bei ungültig
  function zahlfeld(einheitText, lies, setze, anzeige, gem, praefix = '', name = '') {
    const box = document.createElement('span');
    box.className = 'eig-zahl';
    if (praefix) {
      const p = document.createElement('span');
      p.className = 'eig-praefix';
      p.textContent = praefix;
      box.append(p);
    }
    const ein = document.createElement('input');
    ein.type = 'text';
    ein.inputMode = 'decimal';
    ein.autocomplete = 'off';
    ein.spellcheck = false;
    ein.className = 'eig-feld';
    ein.setAttribute('aria-label', [name, praefix].filter(Boolean).join(' '));
    let kette = null;
    ein.addEventListener('focus', () => { kette = neueId(); ein.select(); });
    ein.addEventListener('input', () => {
      const v = liesZahl(ein.value);
      const gut = Number.isFinite(v) && setze(v, kette) !== false;
      ein.setAttribute('aria-invalid', String(!gut && ein.value.trim() !== ''));
    });
    ein.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ein.blur(); } });
    ein.addEventListener('blur', () => { ein.removeAttribute('aria-invalid'); aktualisiere(); });
    box.append(ein);
    if (einheitText) {
      const u = document.createElement('span');
      u.className = 'eig-einheit';
      u.textContent = einheitText;
      box.append(u);
    }
    aktualisierer.push(() => {
      const { wert, gemischt } = lies();
      if (gem) gem.hidden = !gemischt;
      if (document.activeElement === ein) return;
      ein.value = gemischt || !Number.isFinite(wert) ? '' : anzeige(wert);
      ein.placeholder = gemischt ? '—' : '';
    });
    return box;
  }

  // MARK: Abschnitte

  function linie(liste) {
    const s = abschnitt('eig.abschnitt.linie');
    {
      const gem = gemischtEl();
      zeile(s, t('ui.farbe'), farbwahl(STIFT_FARBEN, () => stilWert('farbe', undefined, 'tinte'),
        (w, kette) => aendereStil({ farbe: w || 'tinte' }, kette || null), false, gem), gem, true);
    }
    if (liste.some(mitStrich)) {
      const r = document.createElement('div');
      r.className = 'eig-staerke';
      const gem = gemischtEl();
      zeile(s, t('ui.staerke'), r, gem);
      const gleich = (a, b) => Math.abs(a - b) < 1e-6;
      const lies = () => stilWert('staerke', gleich, 0.5);
      const regler = document.createElement('input');
      regler.type = 'range';
      regler.min = '0.1'; regler.max = '4'; regler.step = '0.05';
      regler.setAttribute('aria-label', t('ui.staerke'));
      let kette = null;
      regler.addEventListener('pointerdown', () => { kette = neueId(); });
      regler.addEventListener('focus', () => { kette = neueId(); });
      regler.addEventListener('input', () => aendereStil({ staerke: Number(regler.value) }, kette));
      aktualisierer.push(() => { const { wert } = lies(); if (Number.isFinite(wert) && document.activeElement !== regler) regler.value = String(wert); });
      r.append(regler, zahlfeld('mm', lies, (v, kk) => { if (!(v > 0) || v > 30) return false; aendereStil({ staerke: v }, kk); return true; },
        (v) => zahl(v, 2, { kuerzen: true }), gem, '', t('ui.staerke')));
      const gemArt = gemischtEl();
      zeile(s, t('ui.art'), segment(Object.keys(ARTEN).map((a) => ({ wert: a, text: t('art.' + a), svg: linieSvg(ARTEN[a]) })),
        () => stilWert('art', undefined, 'voll'), (w) => aendereStil({ art: w }), gemArt), gemArt);
    }
    {
      const r = document.createElement('div');
      r.className = 'eig-staerke';
      const gem = gemischtEl();
      zeile(s, t('eig.deckkraft'), r, gem);
      const lies = () => {
        const g = gemeinsam(ziel(), (o) => Math.round(((o.stil && typeof o.stil.deckkraft === 'number') ? o.stil.deckkraft : 1) * 100));
        return g;
      };
      const regler = document.createElement('input');
      regler.type = 'range';
      regler.min = '10'; regler.max = '100'; regler.step = '5';
      regler.setAttribute('aria-label', t('eig.deckkraft'));
      let kette = null;
      const setze = (v, kk) => {
        if (!(v >= 10 && v <= 100)) return false;
        const op = feldOps(k.seite().id, ziel(), (o) => {
          const st = { ...(o.stil || {}) };
          if (v >= 100) delete st.deckkraft; else st.deckkraft = Math.round(v) / 100;
          return JSON.stringify(st) === JSON.stringify(o.stil || {}) ? null : { stil: st };
        });
        if (op) k.fuehreAus(op, kk);
        return true;
      };
      regler.addEventListener('pointerdown', () => { kette = neueId(); });
      regler.addEventListener('focus', () => { kette = neueId(); });
      regler.addEventListener('input', () => setze(Number(regler.value), kette));
      aktualisierer.push(() => { const { wert } = lies(); if (Number.isFinite(wert) && document.activeElement !== regler) regler.value = String(wert); });
      r.append(regler, zahlfeld('%', lies, setze, (v) => zahl(v, 0), gem, '', t('eig.deckkraft')));
    }
  }

  function pfeile() {
    const s = abschnitt('eig.abschnitt.pfeile');
    for (const ende of ['anfang', 'ende']) {
      const gem = gemischtEl();
      zeile(s, t('eig.pfeil.' + ende), segment(
        SPITZEN.map((w) => ({ wert: w, text: t('eig.spitze.' + w), svg: spitzeSvg(w, ende === 'anfang') })),
        () => gemeinsam(ziel(), (o) => (o.pfeile && o.pfeile[ende]) || 'keine'),
        (w) => aendere((o) => {
          const p = { anfang: (o.pfeile && o.pfeile.anfang) || 'keine', ende: (o.pfeile && o.pfeile.ende) || 'keine', [ende]: w };
          const neu = p.anfang === 'keine' && p.ende === 'keine' ? null : p;
          return JSON.stringify(neu) === JSON.stringify(o.pfeile || null) ? null : { pfeile: neu };
        }),
        gem), gem);
    }
  }

  function fuellung() {
    const s = abschnitt('eig.abschnitt.fuellung');
    {
      const gem = gemischtEl();
      zeile(s, t('eig.fuellfarbe'), farbwahl(FUELL_FARBEN, () => stilWert('fuellung', undefined, null),
        (w, kette) => aendereStil({ fuellung: w }, kette || null), true, gem), gem, true);
    }
    const gem = gemischtEl();
    zeile(s, t('eig.schraffur'), segment(SCHRAFFUREN.map((w) => ({ wert: w, text: t('eig.schraffur.' + w), svg: schraffurSvg(w) })),
      () => stilWert('schraffur', undefined, 'keine'), (w) => aendereStil({ schraffur: w === 'keine' ? null : w }), gem), gem);
    // Winkel und Abstand des Musters (wie im CAD)
    {
      const g2 = gemischtEl();
      zeile(s, t('eig.schraffur.winkel'), zahlfeld('°', () => stilWert('schraffurWinkel', undefined, 0),
        (v, kk) => { if (!(Math.abs(v) <= 360)) return false; aendereStil({ schraffurWinkel: v === 0 ? null : v }, kk); return true; },
        (v) => zahl(v, 1, { kuerzen: true }), g2, '', t('eig.schraffur.winkel')), g2);
    }
    {
      const g3 = gemischtEl();
      zeile(s, t('eig.schraffur.abstand'), zahlfeld('mm', () => stilWert('schraffurAbstand', undefined, SCHRAFFUR_ABSTAND),
        (v, kk) => { if (!(v >= 0.5) || v > 50) return false; aendereStil({ schraffurAbstand: v }, kk); return true; },
        (v) => zahl(v, 1, { kuerzen: true }), g3, '', t('eig.schraffur.abstand')), g3);
    }
  }

  function beschriftung(o) {
    const s = abschnitt('eig.abschnitt.beschriftung');
    const feld = MIT_NAME.has(o.typ) ? 'name' : 'beschriftung';
    // Bemaßung: ein neuer Name ersetzt die Maßzahl, solange keine Anzeige gewählt ist
    const felderFuer = (q, v) => {
      const f = { [feld]: v || null };
      if (q.typ === 'mass' && v && !q.anzeige) f.anzeige = 'name';
      return f;
    };
    const ein = document.createElement('input');
    ein.type = 'text';
    ein.className = 'eig-feld eig-text';
    ein.autocomplete = 'off';
    ein.spellcheck = false;
    ein.maxLength = 40;
    let kette = null;
    ein.addEventListener('focus', () => { kette = neueId(); });
    ein.addEventListener('input', () => aendere((q) => {
      const v = ein.value.trim();
      return (q[feld] || '') === v ? null : felderFuer(q, v);
    }, kette));
    ein.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ein.blur(); } });
    // Knopf αβ: Eingabefenster mit griechischen Buchstaben
    const box = document.createElement('div');
    box.className = 'eig-namenbox';
    const gr = document.createElement('button');
    gr.type = 'button';
    gr.className = 'knopf klein eig-griechisch';
    gr.textContent = 'αβ';
    gr.setAttribute('aria-label', t('namen.griechisch'));
    gr.title = t('namen.griechisch');
    gr.addEventListener('click', () => {
      const r = gr.getBoundingClientRect();
      const q0 = ziel()[0];
      oeffneNamenEingabe({
        name: (q0 && q0[feld]) || '', sx: r.left, sy: r.bottom,
        titel: o.typ === 'mass' ? 'namen.titel.mass' : o.typ === 'winkel' ? 'namen.titel.winkel' : 'namen.titel',
        uebernehmen: (v) => aendere((q) => ((q[feld] || '') === v ? null : felderFuer(q, v))),
      });
    });
    box.append(ein, gr);
    zeile(s, t('eig.' + feld), box);
    // die Beschriftung der Zeile gehört zum Textfeld, nicht zur Hülle
    ein.setAttribute('aria-labelledby', box.getAttribute('aria-labelledby'));
    box.removeAttribute('aria-labelledby');
    aktualisierer.push(() => {
      const q = ziel()[0];
      if (q && document.activeElement !== ein) ein.value = q[feld] || '';
    });
    if (o.typ === 'mass' || o.typ === 'winkel') {
      const anzeigeVon = (q) => {
        if (q.anzeige === 'wert' || q.anzeige === 'beides' || q.anzeige === 'name') return q.anzeige;
        return q.typ === 'winkel' && q.name ? 'beides' : 'wert';
      };
      const gem = gemischtEl();
      zeile(s, t('eig.anzeige'), segment(['wert', 'beides', 'name'].map((w) => ({ wert: w, text: t('eig.anzeige.' + w) })),
        () => { const q = ziel()[0]; return { wert: q ? anzeigeVon(q) : 'wert', gemischt: false }; },
        (w) => aendere((q) => {
          if (anzeigeVon(q) === w) return null;
          const f = { anzeige: w };
          if (q.typ === 'winkel' && w === 'beides') f.anzeige = null;
          if (w !== 'wert' && !(q.name || '').trim()) {
            f.name = q.typ === 'mass' ? naechsterMassName(q.art, k.seite().objekte) : naechsterMassName('winkel', k.seite().objekte);
          }
          return f;
        })), gem, true);
    }
  }

  function werte(o) {
    const liste = werteVon(o);
    if (!liste.length) return;
    const s = abschnitt('eig.abschnitt.werte');
    // Einheit der Längen
    const kopf = s.querySelector('.eig-ueberschrift');
    const wahl = segment([{ wert: 'cm', text: 'cm' }, { wert: 'mm', text: 'mm' }], () => ({ wert: einheit, gemischt: false }), (w) => {
      einheit = w;
      try { localStorage.setItem(EINHEIT_SCHLUESSEL, w); } catch (e) { /* gesperrt */ }
      bauen();
    });
    wahl.classList.add('eig-einheitwahl');
    wahl.setAttribute('aria-label', t('eig.einheit'));
    kopf.append(wahl);
    const L = einheit === 'cm' ? 10 : 1, st = einheit === 'cm' ? 2 : 1;
    for (const w of liste) {
      const reihe = document.createElement('div');
      reihe.className = 'eig-werte';
      const text = w.nummer ? t(w.text, w.nummer) : t(w.text);
      const gem = gemischtEl();
      zeile(s, text, reihe, gem);
      for (const fd of w.felder) {
        const winkel = fd.art === 'grad';
        const einh = winkel ? '°' : einheit;
        const lies = () => {
          const q = ziel()[0];
          if (!q) return { wert: NaN, gemischt: false };
          const v = fd.lies(q);
          return { wert: winkel ? v : v / L, gemischt: false };
        };
        const setze = (v, kk) => {
          if (fd.positiv && !(v > 0)) return false;
          if (fd.max !== undefined && v > fd.max) return false;
          const mm = winkel ? v : v * L;
          aendere((q) => fd.setze(q, mm), kk);
          return true;
        };
        reihe.append(zahlfeld(einh, lies, setze, (v) => zahl(v, winkel ? 2 : st, { kuerzen: true }), gem, fd.praefix || '', text));
      }
    }
  }

  // MARK: Aufbau

  function typName(o) {
    const s = t('eig.typ.' + o.typ);
    return s === 'eig.typ.' + o.typ ? o.typ : s;
  }

  function bauen() {
    aktualisierer = [];
    inhalt.textContent = '';
    const alle = gewaehlt();
    signatur = sig();
    if (!alle.length) {
      const p = document.createElement('p');
      p.className = 'eig-leer';
      p.textContent = t('eig.leer');
      inhalt.append(p);
      return;
    }
    const frei = alle.filter((o) => !o.gesperrt);
    const kopf = document.createElement('p');
    kopf.className = 'eig-kopf';
    kopf.textContent = alle.length === 1 ? typName(alle[0]) : t('eig.anzahl', alle.length);
    inhalt.append(kopf);
    if (frei.length < alle.length) {
      const h = document.createElement('div');
      h.className = 'eig-hinweis';
      const p = document.createElement('p');
      p.textContent = frei.length ? t('eig.teilsGesperrt') : t('eig.gesperrt');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'knopf klein';
      b.innerHTML = symbol('entsperren') + '<span></span>';
      b.querySelector('span').textContent = t('auswahl.entsperren');
      b.addEventListener('click', () => { const op = sperrOps(k.seite().id, alle, false); if (op) k.fuehreAus(op); });
      h.append(p, b);
      inhalt.append(h);
    }
    if (!frei.length) return;
    linie(frei);
    if (frei.every((o) => MIT_PFEILEN.has(o.typ))) pfeile();
    if (frei.every(fuellbar)) fuellung();
    if (frei.length === 1 && (MIT_NAME.has(frei[0].typ) || MIT_BESCHRIFTUNG.has(frei[0].typ))) beschriftung(frei[0]);
    if (frei.length === 1) werte(frei[0]);
    aktualisiere();
  }

  /// Kennzeichen der Auswahl: ändert es sich, wird das Fenster neu aufgebaut, sonst nur nachgeführt
  function sig() {
    return gewaehlt().map((o) => `${o.id}:${o.typ}:${o.gesperrt ? 1 : 0}:${o.typ === 'polygon' ? (o.punkte || []).length : ''}:${o.geschlossen ? 1 : 0}`).join('|') + '#' + k.seite().id;
  }

  function aktualisiere() {
    for (const fn of aktualisierer) {
      try { fn(); } catch (e) { console.error(e); }
    }
  }

  let geplant = false;
  function spaeter() {
    if (!f.offen || geplant) return;
    geplant = true;
    requestAnimationFrame(() => {
      geplant = false;
      if (!f.offen) return;
      if (sig() !== signatur) bauen(); else aktualisiere();
    });
  }

  k.an('eigenschaften-oeffnen', (d) => {
    if (d && d.offen) f.oeffnen(); else f.umschalten();
    if (f.offen) bauen();
  });
  k.an('auswahl', spaeter);
  k.an('objekte', spaeter);
  k.an('seite', spaeter);
  k.an('sprache', () => { if (f.offen) bauen(); });
  k.an('einstellungen', ({ name } = {}) => { if (f.offen && name === 'palette') bauen(); });
  if (f.offen) bauen();
  return f;
}
