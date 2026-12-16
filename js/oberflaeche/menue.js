// menue.js – Kontextmenü an einer Bildschirmstelle (sx, sy relativ zum Fenster).
// zeigeMenue(sx, sy, [{ text, symbol?, fn, gefaehrlich?, aus? } oder { trenner: true }]); schliesseMenue()
// Schließt bei Tipp daneben, Esc, Größenänderung und nach der Wahl; Pfeiltasten, Pos1/Ende, Enter.
import { symbol as svg } from './symbole.js';

let offen = null;   // { el, vorher, aufraeumen }

function wurzel() { return document.getElementById('app') || document.body; }

export function schliesseMenue(fokusZurueck = true) {
  if (!offen) return;
  const { el, vorher, aufraeumen } = offen;
  offen = null;
  aufraeumen();
  el.remove();
  if (fokusZurueck && vorher && document.contains(vorher) && vorher.focus) {
    try { vorher.focus({ preventScroll: true }); } catch (e) { vorher.focus(); }
  }
}

export function zeigeMenue(sx, sy, punkte) {
  schliesseMenue(false);
  if (!punkte || !punkte.some((p) => !p.trenner)) return;
  const vorher = document.activeElement;

  const el = document.createElement('div');
  el.className = 'menue';
  el.setAttribute('role', 'menu');
  el.style.zIndex = '1500';

  const knoepfe = [];
  for (const p of punkte) {
    if (p.trenner) {
      // Trennlinie zwischen Gruppen (nie am Anfang, am Ende oder doppelt)
      if (el.lastChild && el.lastChild.className !== 'menue-trenner') {
        const tr = document.createElement('div');
        tr.className = 'menue-trenner';
        tr.setAttribute('role', 'separator');
        el.append(tr);
      }
      continue;
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'menue-punkt' + (p.gefaehrlich ? ' gefahr' : '');
    b.setAttribute('role', 'menuitem');
    b.tabIndex = -1;
    if (p.aus) { b.disabled = true; b.setAttribute('aria-disabled', 'true'); }
    const sym = p.symbol ? svg(p.symbol) : '';
    b.innerHTML = '<span class="menue-symbol" aria-hidden="true">' + sym + '</span><span class="menue-text"></span>';
    b.querySelector('.menue-text').textContent = p.text;
    b.addEventListener('click', () => {
      if (p.aus) return;
      schliesseMenue();
      if (p.fn) p.fn();
    });
    el.append(b);
    if (!p.aus) knoepfe.push(b);
  }
  if (el.lastChild && el.lastChild.className === 'menue-trenner') el.lastChild.remove();

  for (const art of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'contextmenu']) {
    el.addEventListener(art, (e) => { e.stopPropagation(); if (art === 'contextmenu') e.preventDefault(); }, { passive: art !== 'contextmenu' });
  }

  wurzel().append(el);

  // im Fenster halten: lieber nach links/oben aufklappen als abschneiden
  const W = window.innerWidth, H = window.innerHeight, r = el.getBoundingClientRect();
  const a = wurzel().getBoundingClientRect();
  let x = sx, y = sy;
  if (x + r.width > W - 8) x = Math.max(8, sx - r.width);
  if (y + r.height > H - 8) y = Math.max(8, H - 8 - r.height);
  el.style.left = (x - a.left) + 'px';
  el.style.top = (y - a.top) + 'px';
  if (r.height > H - 16) { el.style.maxHeight = (H - 16) + 'px'; el.style.top = (8 - a.top) + 'px'; }

  const fokus = (i) => {
    if (!knoepfe.length) return;
    const n = (i + knoepfe.length) % knoepfe.length;
    knoepfe[n].focus();
  };
  const index = () => knoepfe.indexOf(document.activeElement);

  const taste = (e) => {
    if (!offen) return;
    const k = e.key;
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); schliesseMenue(); return; }
    if (k === 'Tab') { e.preventDefault(); e.stopPropagation(); schliesseMenue(); return; }
    if (k === 'ArrowDown') fokus(index() + 1);
    else if (k === 'ArrowUp') fokus(index() < 0 ? knoepfe.length - 1 : index() - 1);
    else if (k === 'Home') fokus(0);
    else if (k === 'End') fokus(knoepfe.length - 1);
    else if (k === 'Enter' || k === ' ') return;   // Knopf im Fokus löst aus
    else if (e.ctrlKey || e.metaKey) { e.preventDefault(); e.stopPropagation(); return; }
    else { e.stopPropagation(); return; }
    e.preventDefault();
    e.stopPropagation();
  };
  const daneben = (e) => { if (offen && !el.contains(e.target) && !(e.target.closest && e.target.closest('.gt-griechisch'))) schliesseMenue(false); };
  const weg = () => schliesseMenue(false);

  window.addEventListener('keydown', taste, true);
  document.addEventListener('pointerdown', daneben, true);
  window.addEventListener('resize', weg);
  window.addEventListener('blur', weg);

  offen = {
    el,
    vorher,
    aufraeumen() {
      window.removeEventListener('keydown', taste, true);
      document.removeEventListener('pointerdown', daneben, true);
      window.removeEventListener('resize', weg);
      window.removeEventListener('blur', weg);
    },
  };
  requestAnimationFrame(() => { if (offen && offen.el === el) fokus(0); });
}
