// zeichner-formel.js – Darstellung des Typs Formel auf der Canvas, ohne die Canvas zu verunreinigen.
// KaTeX setzt die Formel einmal in ein unsichtbares Element (nur HTML). Daraus entsteht eine Zeichenliste
// (js/kern/formelsatz.js): Glyphen mit Schrift und Lage, Rechtecke (Bruchstriche, Unterstreichungen) und Pfade
// aus den SVG-Teilen von KaTeX (Wurzelzeichen, Pfeile, Dach). Gezeichnet werden nur fillText, fillRect und
// Pfadbefehle (moveTo, lineTo, bezierCurveTo, quadraticCurveTo) – der PNG- und der PDF-Export sehen dieselben Aufrufe.
// Die Liste liegt je vorbereitetem LaTeX im Zwischenspeicher. Vor dem Messen wird auf die KaTeX-Schriften gewartet
// (document.fonts); ist eine Formel fertig, melden sich die Hörer von beiBereit (app: Inhalt neu zeichnen).
//   formelListe(latex)      → Zeichenliste oder null (startet das Messen)
//   formelBereit(latex)     → Promise<Zeichenliste>
//   formelnBereit(objekte)  → Promise, sobald alle Formeln der Liste gemessen sind (vor einem Export aufrufen)
//   spieleAb(ctx, liste, farbe, ref) – zeichnet eine Liste (ctx mit 1 em = ref Einheiten)
import { registriereZeichner } from './zeichner.js';
import { setzeFormelMesser, FORMEL_GROESSE } from '../modell/typen-formel.js';
import {
  ladeKatex, katexOptionen, vorbereiteLatex, pfadBefehle, bildePfad, kappePfad, rund,
} from '../kern/formelsatz.js';

const MESS_PX = 200;           // Schriftgröße beim Messen (je größer, desto genauer)
const REF = 100;               // beim Zeichnen: 1 em = REF Einheiten (große Schriftgrößen im Kontext)
const FEHLER_FARBE = '#cc0000';

const speicher = new Map();    // vorbereitetes LaTeX → { liste, versprechen }
const hoerer = new Set();
let fertigGemeldet = 0;

/// fn() wird aufgerufen, wenn eine Formel fertig gemessen ist (Inhalt neu zeichnen)
export function beiBereit(fn) {
  hoerer.add(fn);
  return () => hoerer.delete(fn);
}

function melde() {
  if (fertigGemeldet) return;
  fertigGemeldet = requestAnimationFrame(() => {
    fertigGemeldet = 0;
    for (const fn of hoerer) { try { fn(); } catch (e) { console.error(e); } }
  });
}

function eintrag(latex) {
  const schluessel = vorbereiteLatex(latex);
  let e = speicher.get(schluessel);
  if (!e) {
    e = { liste: null, versprechen: null };
    speicher.set(schluessel, e);
    e.versprechen = miss(schluessel).then((liste) => {
      e.liste = liste;
      melde();
      return liste;
    }, (err) => {
      console.error(err);
      e.liste = ersatzListe(latex);
      melde();
      return e.liste;
    });
  }
  return e;
}

export function formelListe(latex) { return eintrag(latex).liste; }
export function formelBereit(latex) { return eintrag(latex).versprechen; }
export function formelnBereit(objekte) {
  return Promise.all((objekte || []).filter((o) => o && o.typ === 'formel').map((o) => formelBereit(o.latex)));
}

setzeFormelMesser((o) => {
  const e = speicher.get(vorbereiteLatex(o.latex));
  return e && e.liste ? [e.liste.b, e.liste.h] : null;
});

/// ohne KaTeX (sollte nicht vorkommen): der Text in einer gewöhnlichen Schrift
function ersatzListe(latex) {
  const t = String(latex || '');
  return { b: Math.max(1, t.length * 0.5), h: 1.2, fehler: true, teile: [{ a: 't', t, f: 'serif', s: 'normal', w: '400', g: 1, x: 0, y: 0.9, r: [0, 0, t.length * 0.5, 1.2] }] };
}

// MARK: Messen

/// setzt das vorbereitete LaTeX mit KaTeX und misst die Zeichenliste
async function miss(vorbereitet) {
  const katex = await ladeKatex();
  const huelle = document.createElement('div');
  huelle.setAttribute('aria-hidden', 'true');
  huelle.style.cssText = `position:fixed;left:-30000px;top:0;font-size:${MESS_PX / 1.21}px;line-height:normal;` +
    'white-space:nowrap;visibility:hidden;pointer-events:none;color:rgb(0, 0, 0);font-family:serif;contain:layout style;';
  document.body.appendChild(huelle);
  try {
    let fehler = false;
    try { katex.renderToString(vorbereitet, katexOptionen({ throwOnError: true })); } catch (e) { fehler = true; }
    katex.render(vorbereitet, huelle, katexOptionen());
    await ladeSchriften(huelle);
    const liste = vermiss(huelle);
    if (fehler) liste.fehler = true;
    return liste;
  } finally {
    huelle.remove();
  }
}

/// Textknoten mit sichtbarem Inhalt (ohne den MathML-Teil)
function textKnoten(wurzel) {
  const erg = [];
  const w = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (!n.nodeValue.replace(/[\s​]/g, '')) continue;
    if (n.parentElement && n.parentElement.closest('.katex-mathml')) continue;
    erg.push(n);
  }
  return erg;
}

/// wartet, bis alle Schriften der gesetzten Formel geladen sind (sonst stimmen die Breiten nicht)
async function ladeSchriften(huelle) {
  if (!document.fonts || !document.fonts.load) return;
  const noetig = new Map();
  for (const n of textKnoten(huelle)) {
    const cs = getComputedStyle(n.parentElement);
    const f = `${cs.fontStyle} ${cs.fontWeight} 16px ${cs.fontFamily}`;
    noetig.set(f, (noetig.get(f) || '') + n.nodeValue);
  }
  await Promise.all([...noetig].map(([f, text]) => document.fonts.load(f, text).catch(() => null)));
}

function schneide(a, b) {
  return [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
}

/// Ausschnitt, auf den ein Element sichtbar ist (eigene Grenzen und alle Vorfahren mit overflow ≠ visible)
function sichtbarerBereich(el, wurzel) {
  const r = el.getBoundingClientRect();
  let g = [r.left, r.top, r.right, r.bottom];
  for (let p = el.parentElement; p && p !== wurzel; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
      const q = p.getBoundingClientRect();
      g = schneide(g, [q.left, q.top, q.right, q.bottom]);
    }
  }
  return g;
}

/// misst Glyphen, Linien und SVG-Teile (Bildschirmpixel) und rechnet sie in em ab der linken oberen Ecke um
function vermiss(huelle) {
  const katexEl = huelle.querySelector('.katex') || huelle;
  const F = parseFloat(getComputedStyle(katexEl).fontSize) || MESS_PX;
  const grund = getComputedStyle(huelle).color;
  const roh = [];
  let box = null;
  const nimm = (x0, y0, x1, y1) => {
    if (!(x1 > x0) && !(y1 > y0)) return;
    if (!box) box = [x0, y0, x1, y1];
    else box = [Math.min(box[0], x0), Math.min(box[1], y0), Math.max(box[2], x1), Math.max(box[3], y1)];
  };
  const eigene = (c) => (c && c !== grund && c !== 'currentcolor' ? c : undefined);

  // Grundlinie je Textknoten: ein leeres Inline-Element ohne Größe an der Grundlinie davor
  const knoten = textKnoten(huelle);
  const sonden = knoten.map((n) => {
    const s = document.createElement('span');
    s.style.cssText = 'display:inline-block;width:0;height:0;margin:0;padding:0;border:0;vertical-align:baseline;';
    n.parentNode.insertBefore(s, n);
    return s;
  });
  const bereich = document.createRange();
  knoten.forEach((n, i) => {
    const cs = getComputedStyle(n.parentElement);
    bereich.selectNodeContents(n);
    const rr = bereich.getBoundingClientRect();
    const grundlinie = sonden[i].getBoundingClientRect().bottom;
    const text = n.nodeValue.replace(/​/g, '');
    roh.push({
      a: 't', t: text, f: cs.fontFamily, s: cs.fontStyle === 'normal' ? 'normal' : 'italic',
      w: String(cs.fontWeight), g: parseFloat(cs.fontSize), x: rr.left, y: grundlinie,
      r: [rr.left, rr.top, rr.right, rr.bottom], c: eigene(cs.color),
    });
    nimm(rr.left, rr.top, rr.right, rr.bottom);
  });
  for (const s of sonden) s.remove();

  // Ränder (Bruchstrich, Unter- und Überstreichung, \rule, \boxed) und SVG-Teile
  for (const el of huelle.querySelectorAll('*')) {
    if (el.closest('.katex-mathml')) continue;
    const tag = el.tagName.toLowerCase();
    if (tag === 'svg') { svgTeile(el, huelle, roh, nimm, eigene); continue; }
    if (el.closest('svg')) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    for (const seite of ['Top', 'Bottom', 'Left', 'Right']) {
      const st = cs[`border${seite}Style`];
      const w = parseFloat(cs[`border${seite}Width`]) || 0;
      if (w <= 0 || st === 'none' || st === 'hidden') continue;
      let q;
      if (seite === 'Top') q = [r.left, r.top, r.width, w];
      else if (seite === 'Bottom') q = [r.left, r.bottom - w, r.width, w];
      else if (seite === 'Left') q = [r.left, r.top, w, r.height];
      else q = [r.right - w, r.top, w, r.height];
      if (q[2] <= 0 || q[3] <= 0) continue;
      roh.push({ a: 'r', x: q[0], y: q[1], b: q[2], h: q[3], c: eigene(cs[`border${seite}Color`]) });
      nimm(q[0], q[1], q[0] + q[2], q[1] + q[3]);
    }
  }
  // logischer Kasten der Formel (Höhe und Tiefe aus den Stützen von KaTeX)
  for (const b of huelle.querySelectorAll('.katex-base, .base')) {
    const r = b.getBoundingClientRect();
    nimm(r.left, r.top, r.right, r.bottom);
  }
  if (!box) box = [0, 0, F, F];
  const ox = box[0], oy = box[1];
  const em = (v) => rund(v / F);
  const pt = (x, y) => [rund((x - ox) / F), rund((y - oy) / F)];
  const teile = roh.map((t) => {
    if (t.a === 't') {
      const o = { a: 't', t: t.t, f: t.f, s: t.s, w: t.w, g: em(t.g), x: em(t.x - ox), y: em(t.y - oy),
        r: [em(t.r[0] - ox), em(t.r[1] - oy), em(t.r[2] - ox), em(t.r[3] - oy)] };
      if (t.c) o.c = t.c;
      return o;
    }
    if (t.a === 'r') {
      const o = { a: 'r', x: em(t.x - ox), y: em(t.y - oy), b: em(t.b), h: em(t.h) };
      if (t.c) o.c = t.c;
      return o;
    }
    const o = { a: 'p', d: bildePfad(t.d, pt) };
    if (t.c) o.c = t.c;
    return o;
  });
  return { b: em(box[2] - box[0]), h: em(box[3] - box[1]), teile };
}

/// Pfade und Linien eines SVG-Elements von KaTeX → Pfadbefehle in Bildschirmpixeln, am sichtbaren Bereich gekappt
function svgTeile(svg, huelle, roh, nimm, eigene) {
  const clip = sichtbarerBereich(svg, huelle);
  if (clip[2] <= clip[0] || clip[3] <= clip[1]) return;
  for (const el of svg.querySelectorAll('path, line, rect')) {
    const m = el.getScreenCTM && el.getScreenCTM();
    if (!m) continue;
    const abb = (x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
    const cs = getComputedStyle(el);
    let befehle;
    const tag = el.tagName.toLowerCase();
    if (tag === 'path') {
      befehle = bildePfad(pfadBefehle(el.getAttribute('d') || ''), abb);
    } else if (tag === 'rect') {
      const x = parseFloat(el.getAttribute('x')) || 0, y = parseFloat(el.getAttribute('y')) || 0;
      const b = parseFloat(el.getAttribute('width')) || 0, h = parseFloat(el.getAttribute('height')) || 0;
      befehle = bildePfad([['M', x, y], ['L', x + b, y], ['L', x + b, y + h], ['L', x, y + h], ['Z']], abb);
    } else {
      // Linie mit Strichstärke als schmales Viereck
      const x1 = parseFloat(el.getAttribute('x1')) || 0, y1 = parseFloat(el.getAttribute('y1')) || 0;
      const x2 = parseFloat(el.getAttribute('x2')) || 0, y2 = parseFloat(el.getAttribute('y2')) || 0;
      const w = (parseFloat(cs.strokeWidth) || 1) / 2;
      const l = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = -(y2 - y1) / l * w, ny = (x2 - x1) / l * w;
      befehle = bildePfad([['M', x1 + nx, y1 + ny], ['L', x2 + nx, y2 + ny], ['L', x2 - nx, y2 - ny], ['L', x1 - nx, y1 - ny], ['Z']], abb);
    }
    const gekappt = kappePfad(befehle, clip, 16);
    if (!gekappt.length) continue;
    const farbe = tag === 'line' ? cs.stroke : cs.fill;
    roh.push({ a: 'p', d: gekappt, c: eigene(farbe) });
    for (const b of gekappt) for (let i = 1; i + 1 < b.length; i += 2) nimm(b[i], b[i + 1], b[i], b[i + 1]);
  }
}

// MARK: Zeichnen

/// zeichnet eine Zeichenliste; der Kontext steht so, dass 1 em = ref Einheiten ist (Ursprung links oben)
export function spieleAb(ctx, liste, farbe, ref = REF, farbeVon = (c) => c) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  for (const t of liste.teile) {
    ctx.fillStyle = t.c ? farbeVon(t.c) : farbe;
    if (t.a === 't') {
      ctx.font = `${t.s} ${t.w} ${t.g * ref}px ${t.f}`;
      ctx.fillText(t.t, t.x * ref, t.y * ref);
    } else if (t.a === 'r') {
      ctx.fillRect(t.x * ref, t.y * ref, t.b * ref, t.h * ref);
    } else if (t.a === 'p') {
      ctx.beginPath();
      for (const b of t.d) {
        if (b[0] === 'M') ctx.moveTo(b[1] * ref, b[2] * ref);
        else if (b[0] === 'L') ctx.lineTo(b[1] * ref, b[2] * ref);
        else if (b[0] === 'C') ctx.bezierCurveTo(b[1] * ref, b[2] * ref, b[3] * ref, b[4] * ref, b[5] * ref, b[6] * ref);
        else if (b[0] === 'Q') ctx.quadraticCurveTo(b[1] * ref, b[2] * ref, b[3] * ref, b[4] * ref);
        else if (b[0] === 'Z') ctx.closePath();
      }
      ctx.fill();
    }
  }
  if (liste.fehler) {
    // rote Markierung unter einer unvollständigen Formel
    ctx.fillStyle = FEHLER_FARBE;
    ctx.fillRect(0, (liste.h + 0.06) * ref, liste.b * ref, 0.07 * ref);
  }
}

/// eigene Farben (\color, Fehler) auf dunklen Tafeln: Schwarz wird zur Tinte der Tafel
function farbeAuf(u, tinte) {
  return (c) => (u.dunkel && /^rgb\(0, 0, 0\)$/.test(c) ? tinte : c);
}

registriereZeichner('formel', (ctx, o, u) => {
  const liste = formelListe(o.latex);
  if (!liste) return;                    // wird gerade gemessen; danach zeichnet beiBereit neu
  const g = o.groesse || FORMEL_GROESSE;
  const farbe = u.farbe(o.stil && o.stil.farbe);
  ctx.translate(o.x, o.y);
  if (o.drehung) ctx.rotate(-o.drehung);
  ctx.scale(g / REF, g / REF);
  spieleAb(ctx, liste, farbe, REF, farbeAuf(u, farbe));
});
