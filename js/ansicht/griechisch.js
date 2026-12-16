// griechisch.js – griechische Buchstaben wie in LaTeX: Kleinbuchstaben kursiv aus KaTeX_Math (φ = \varphi mit
// Schleife, ϕ = \phi mit Strich, ϑ, ϵ, ϱ, ϖ …), Großbuchstaben aufrecht aus KaTeX_Main (Δ, Φ, Ω). Die Schriften
// liegen in vendor/katex/fonts und sind über vendor/katex/katex.min.css angemeldet (index.html lädt es beim Start;
// der PDF-Export gibt Text in KaTeX-Schriften als Bild aus).
//   teileGriechisch(text) → [{ text, art: 'text' | 'klein' | 'gross' }]
//   griechSchrift(art, px, fett) → CSS-Schrift für Canvas
//   misst(ctx, text, normal) / schreibe(ctx, text, x, y, normal, rand?) – normal: CSS-Schrift der übrigen Zeichen;
//   schreibe zeichnet ab der linken Kante (ctx.textAlign wird beachtet) und liefert die Breite.
//   LATEX_GRIECHISCH: Befehl → Zeichen (\alpha … \varphi, \phi …), ersetzeLatexGriechisch(text)
//   beiMatheSchrift(fn): fn läuft, sobald die Schriften geladen sind (Neuzeichnen, Messungen leeren)

const KLEIN = /[α-ωϑϕϖϱϵ]/;
const GROSS = /[ΓΔΘΛΞΠΣΥΦΨΩ]/;

export const LATEX_GRIECHISCH = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
  vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'ϖ', rho: 'ρ',
  varrho: 'ϱ', sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ',
  omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ',
  Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
};

/// ersetzt \alpha, \varphi … (LaTeX-Befehle) durch die Zeichen; unbekannte Befehle bleiben stehen
export function ersetzeLatexGriechisch(text) {
  return String(text || '').replace(/\\([A-Za-z]+)/g, (m, n) => LATEX_GRIECHISCH[n] || m);
}

export function artVon(z) {
  return KLEIN.test(z) ? 'klein' : GROSS.test(z) ? 'gross' : 'text';
}

export function hatGriechisch(text) {
  return /[α-ωϑϕϖϱϵΓΔΘΛΞΠΣΥΦΨΩ]/.test(text);
}

export function teileGriechisch(text) {
  const teile = [];
  for (const z of String(text)) {
    const art = artVon(z);
    const l = teile[teile.length - 1];
    if (l && l.art === art) l.text += z;
    else teile.push({ text: z, art });
  }
  return teile;
}

export function griechSchrift(art, px, fett = false) {
  if (art === 'gross') return `${fett ? '700 ' : ''}${px}px KaTeX_Main, "Times New Roman", serif`;
  return `italic ${fett ? '700 ' : ''}${px}px KaTeX_Math, "Times New Roman", serif`;
}

/// Schriftgröße (px) aus einer CSS-Schrift
function pxVon(font) {
  const m = /(\d*\.?\d+)px/.exec(font);
  return m ? parseFloat(m[1]) : 10;
}

const fettVon = (font) => /\b(bold|[6-9]00)\b/.test(font);

/// Breite des Textes; normal: Schrift der übrigen Zeichen
export function misst(ctx, text, normal) {
  const alt = ctx.font;
  let b = 0;
  for (const t of teileGriechisch(text)) {
    ctx.font = t.art === 'text' ? normal : griechSchrift(t.art, pxVon(normal), fettVon(normal));
    b += ctx.measureText(t.text).width;
  }
  ctx.font = alt;
  return b;
}

/// schreibt den Text (griechische Buchstaben in der LaTeX-Schrift); beachtet ctx.textAlign; liefert die Breite
export function schreibe(ctx, text, x, y, normal, rand = null) {
  const teile = teileGriechisch(text);
  if (teile.length === 1 && teile[0].art === 'text') {
    ctx.font = normal;
    if (rand) ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
    return ctx.measureText(text).width;
  }
  const b = misst(ctx, text, normal);
  const al = ctx.textAlign;
  let px = al === 'center' ? x - b / 2 : (al === 'right' || al === 'end') ? x - b : x;
  ctx.textAlign = 'left';
  for (const t of teile) {
    ctx.font = t.art === 'text' ? normal : griechSchrift(t.art, pxVon(normal), fettVon(normal));
    if (rand) ctx.strokeText(t.text, px, y);
    ctx.fillText(t.text, px, y);
    px += ctx.measureText(t.text).width;
  }
  ctx.textAlign = al;
  ctx.font = normal;
  return b;
}

// ---------- Laden der Schriften ----------

const warten = [];
let bereit = typeof document === 'undefined' || !document.fonts;

/// fn läuft einmal, sobald die Schriften da sind (sofort, wenn sie es schon sind)
export function beiMatheSchrift(fn) {
  if (bereit) { try { fn(); } catch (e) { console.error(e); } return; }
  warten.push(fn);
}

if (!bereit) {
  Promise.all([
    document.fonts.load('italic 20px KaTeX_Math', 'αφϕ'),
    document.fonts.load('20px KaTeX_Main', 'ΔΦΩ'),
  ]).catch(() => null).then(() => {
    bereit = true;
    for (const fn of warten.splice(0)) { try { fn(); } catch (e) { console.error(e); } }
  });
}
