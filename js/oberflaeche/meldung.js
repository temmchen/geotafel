// meldung.js – kurze Einblendungen am Rand und Rückfragen als modaler Dialog.
// meldung(text, { dauer = 3500, aktion?: { text, fn }, art?: 'fehler' }) → { schliessen() }
//   Fehler (art 'fehler') werden als role=alert dringlich vorgelesen, alles andere höflich über den Statusbereich.
// frage({ titel, text, ja, nein?, gefaehrlich? }) → Promise<boolean>   (Esc oder Tipp daneben = nein)
import { t } from '../i18n.js';
import { symbol } from './symbole.js';

const FOKUSSIERBAR = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let stapelEl = null;

function wurzel() { return document.getElementById('app') || document.body; }

function stapel() {
  if (stapelEl && document.contains(stapelEl)) return stapelEl;
  stapelEl = document.createElement('div');
  stapelEl.className = 'meldungen';
  stapelEl.setAttribute('role', 'status');
  stapelEl.setAttribute('aria-live', 'polite');
  for (const art of ['pointerdown', 'pointermove', 'pointerup', 'wheel']) {
    stapelEl.addEventListener(art, (e) => e.stopPropagation(), { passive: true });
  }
  wurzel().append(stapelEl);
  return stapelEl;
}

export function meldung(text, { dauer = 3500, aktion = null, art = '' } = {}) {
  const el = document.createElement('div');
  el.className = 'meldung';
  if (art === 'fehler') el.setAttribute('role', 'alert');
  const txt = document.createElement('span');
  txt.className = 'meldung-text';
  txt.textContent = text;
  el.append(txt);

  let uhr = 0;
  const schliessen = () => {
    clearTimeout(uhr);
    if (!el.isConnected) return;
    el.classList.add('weg');
    const fort = () => el.remove();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) fort();
    else { el.addEventListener('animationend', fort, { once: true }); setTimeout(fort, 400); }
  };

  if (aktion && aktion.text) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'meldung-aktion';
    b.textContent = aktion.text;
    b.addEventListener('click', () => { schliessen(); if (aktion.fn) aktion.fn(); });
    el.append(b);
  }
  const zu = document.createElement('button');
  zu.type = 'button';
  zu.className = 'meldung-zu';
  zu.innerHTML = symbol('schliessen');
  zu.setAttribute('aria-label', t('ui.schliessen'));
  zu.title = t('ui.schliessen');
  zu.addEventListener('click', schliessen);
  el.append(zu);

  stapel().append(el);
  // mit Aktionsknopf etwas länger stehen lassen; beim Berühren anhalten
  const zeit = aktion ? Math.max(dauer, 6000) : dauer;
  const starte = () => { clearTimeout(uhr); if (zeit > 0) uhr = setTimeout(schliessen, zeit); };
  el.addEventListener('pointerenter', () => clearTimeout(uhr));
  el.addEventListener('pointerleave', starte);
  el.addEventListener('focusin', () => clearTimeout(uhr));
  el.addEventListener('focusout', starte);
  starte();
  return { schliessen };
}

export function frage({ titel = '', text = '', ja, nein, gefaehrlich = false } = {}) {
  return new Promise((fertig) => {
    const vorher = document.activeElement;
    const schleier = document.createElement('div');
    schleier.className = 'dialog-schleier';

    const d = document.createElement('div');
    d.className = 'dialog' + (gefaehrlich ? ' gefaehrlich' : '');
    d.setAttribute('role', 'alertdialog');
    d.setAttribute('aria-modal', 'true');
    d.tabIndex = -1;
    const kennung = 'dialog-' + Math.random().toString(36).slice(2, 8);

    if (titel) {
      const h = document.createElement('h2');
      h.className = 'dialog-titel';
      h.id = kennung + '-t';
      h.textContent = titel;
      d.append(h);
      d.setAttribute('aria-labelledby', h.id);
    }
    if (text) {
      const p = document.createElement('p');
      p.className = 'dialog-text';
      p.id = kennung + '-x';
      p.textContent = text;
      d.append(p);
      d.setAttribute('aria-describedby', p.id);
    }

    const knoepfe = document.createElement('div');
    knoepfe.className = 'dialog-knoepfe';
    const bNein = document.createElement('button');
    bNein.type = 'button';
    bNein.className = 'knopf';
    bNein.textContent = nein || t('ui.abbrechen');
    const bJa = document.createElement('button');
    bJa.type = 'button';
    bJa.className = 'knopf ' + (gefaehrlich ? 'gefahr' : 'haupt');
    bJa.textContent = ja || t('ui.ok');
    knoepfe.append(bNein, bJa);
    d.append(knoepfe);
    schleier.append(d);

    let erledigt = false;
    const ende = (wert) => {
      if (erledigt) return;
      erledigt = true;
      window.removeEventListener('keydown', taste, true);
      schleier.remove();
      if (vorher && document.contains(vorher) && vorher.focus) { try { vorher.focus({ preventScroll: true }); } catch (e) { vorher.focus(); } }
      fertig(wert);
    };

    // Fokusfalle, Esc = nein; nichts erreicht die Tastenkürzel der Tafel
    function taste(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); ende(false); return; }
      if (e.key === 'Tab') {
        const liste = Array.from(d.querySelectorAll(FOKUSSIERBAR));
        if (!liste.length) return;
        const i = liste.indexOf(document.activeElement);
        let n = e.shiftKey ? i - 1 : i + 1;
        if (i < 0) n = 0;
        if (n < 0) n = liste.length - 1;
        if (n >= liste.length) n = 0;
        liste[n].focus();
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') return; // Knopf im Fokus löst aus
      if (!e.ctrlKey && !e.metaKey) e.stopPropagation();
      else { e.preventDefault(); e.stopPropagation(); }
    }
    window.addEventListener('keydown', taste, true);

    bNein.addEventListener('click', () => ende(false));
    bJa.addEventListener('click', () => ende(true));
    schleier.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === schleier) { e.preventDefault(); ende(false); }
    });
    for (const art of ['pointermove', 'pointerup', 'wheel', 'contextmenu']) {
      schleier.addEventListener(art, (e) => e.stopPropagation(), { passive: art !== 'contextmenu' });
    }

    schleier.style.zIndex = '2000';
    wurzel().append(schleier);
    requestAnimationFrame(() => (gefaehrlich ? bNein : bJa).focus());
  });
}
