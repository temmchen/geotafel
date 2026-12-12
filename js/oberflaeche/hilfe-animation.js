// hilfe-animation.js – kleine Bildmotive für die Hilfe: Standbild als SVG, Bewegung mit der Web-Animations-Schnittstelle.
// figur(def, text) → <figure class="ha"> mit dem Motiv zum Werkzeug oder zur Aktion (siehe kern/hilfe-motive.js);
// unbekannte Werkzeuge zeigen ein allgemeines Standbild mit ihrem Symbol.
// Bewegung läuft nur, solange die Figur zu sehen ist (IntersectionObserver) und nur ohne die Einstellung
// „weniger Bewegung“ (prefers-reduced-motion); sonst bleibt das Standbild stehen. Keine Dauerlast: kein Canvas,
// kein Zeitgeber, nur die Animationen des Browsers.
import { MOTIVE, SCHLEIFE_MS, motivFuer } from '../kern/hilfe-motive.js';
import { symbol } from './symbole.js';

const figuren = new Set();
let beobachter = null;
let aufraeumenGeplant = false;
const wenigerBewegung = (typeof matchMedia === 'function') ? matchMedia('(prefers-reduced-motion: reduce)') : null;

function reduziert() { return !!(wenigerBewegung && wenigerBewegung.matches); }

function offsetPfadKann() {
  return typeof CSS !== 'undefined' && CSS.supports && CSS.supports('offset-path', 'path("M0 0L1 1")');
}

/// Animationen der Figur anlegen (einmal) und abspielen
function starte(fig) {
  if (fig._anim) { for (const a of fig._anim) a.play(); fig.dataset.laeuft = '1'; return; }
  const motiv = MOTIVE[fig.dataset.motiv];
  if (!motiv || !motiv.spuren.length || typeof Element.prototype.animate !== 'function') return;
  const liste = [];
  const opt = { duration: motiv.dauer || SCHLEIFE_MS, iterations: Infinity };
  for (const spur of motiv.spuren) {
    const el = fig.querySelector(`[data-s="${spur.w}"]`);
    if (!el) continue;
    const bilder = spur.k.map(([offset, wert]) => ({ offset, [spur.e]: wert, easing: spur.e === 'transform' ? 'ease-in-out' : 'linear' }));
    liste.push(el.animate(bilder, opt));
  }
  // am Ende der Schleife blendet alles kurz aus, bevor es von vorn beginnt
  const inhalt = fig.querySelector('.ha-inhalt');
  if (inhalt) liste.push(inhalt.animate([{ opacity: 1, offset: 0 }, { opacity: 1, offset: 0.92 }, { opacity: 0, offset: 1 }], opt));
  fig._anim = liste;
  fig.dataset.laeuft = '1';
}

function halte(fig) {
  if (!fig._anim) return;
  for (const a of fig._anim) a.cancel();
  fig._anim = null;
  delete fig.dataset.laeuft;
}

function pausiere(fig) {
  if (!fig._anim) return;
  for (const a of fig._anim) a.pause();
  delete fig.dataset.laeuft;
}

function aufraeumen() {
  for (const f of Array.from(figuren)) {
    if (!f.isConnected) { figuren.delete(f); if (beobachter) beobachter.unobserve(f); halte(f); }
  }
}

function sichtbarkeit(eintraege) {
  for (const e of eintraege) {
    const fig = e.target;
    fig._sichtbar = e.isIntersecting;
    if (reduziert()) continue;
    if (e.isIntersecting) starte(fig); else pausiere(fig);
  }
}

if (wenigerBewegung) {
  const bei = () => {
    aufraeumen();
    for (const f of figuren) { if (reduziert()) halte(f); else if (f._sichtbar) starte(f); }
  };
  if (wenigerBewegung.addEventListener) wenigerBewegung.addEventListener('change', bei);
  else if (wenigerBewegung.addListener) wenigerBewegung.addListener(bei);
}

/// Bild zu einem Werkzeug oder einer Aktion; beschreibung = Text für Vorlesehilfen
export function figur(def, beschreibung = '') {
  // ersetzte Figuren (neu gebaute Hilfe) erst später wegräumen: beim Bauen hängen die neuen noch nicht im Dokument
  if (!aufraeumenGeplant) { aufraeumenGeplant = true; setTimeout(() => { aufraeumenGeplant = false; aufraeumen(); }, 1000); }
  const name = motivFuer(def);
  const motiv = MOTIVE[name];
  const fig = document.createElement('figure');
  fig.className = 'ha ha-' + name;
  fig.dataset.motiv = name;
  fig.setAttribute('role', 'img');
  if (beschreibung) fig.setAttribute('aria-label', beschreibung);
  fig.innerHTML = '<svg class="ha-svg" viewBox="0 0 120 72" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">' +
    '<g class="ha-inhalt">' + motiv.svg + '</g></svg>';
  if (name === 'allgemein') {
    const s = document.createElement('span');
    s.className = 'ha-symbol';
    s.innerHTML = symbol(def && def.id);
    fig.append(s);
  }
  if (!offsetPfadKann()) for (const e of fig.querySelectorAll('[style*="offset-path"]')) e.style.display = 'none';
  figuren.add(fig);
  if (motiv.spuren.length) {
    if (typeof IntersectionObserver === 'function') {
      if (!beobachter) beobachter = new IntersectionObserver(sichtbarkeit, { threshold: 0.2 });
      beobachter.observe(fig);
    } else {
      fig._sichtbar = true;
    }
  }
  return fig;
}
