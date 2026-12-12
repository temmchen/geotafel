// hilfe.js – Fenster „Hilfe“: Kurzanleitung je Werkzeug und Aktion, Gesten, Tastenkürzel, Datenschutz.
// Öffnet und schließt sich beim Ereignis 'hilfe'; der Inhalt wird beim Öffnen und nach dem Sprachwechsel neu gebaut.
import { fenster } from '../oberflaeche/fenster.js';
import { symbol } from '../oberflaeche/symbole.js';
import { hat } from '../i18n.js';
import { alleWerkzeuge, alleAktionen, GRUPPEN } from '../werkzeuge/register.js';

const GESTEN = ['ein', 'zwei', 'lang', 'doppel', 'rad', 'leer'];

function istApple() {
  const p = (typeof navigator !== 'undefined') ? (navigator.platform || navigator.userAgent || '') : '';
  return /Mac|iPhone|iPad|iPod/i.test(p);
}

function svg(name) {
  try { return symbol(name) || ''; } catch (e) { return ''; }
}

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}

function nachGruppe(liste) {
  const rang = (d) => { const i = GRUPPEN.indexOf(d.gruppe); return i < 0 ? GRUPPEN.length : i; };
  return liste.slice().sort((a, b) => rang(a) - rang(b));
}

export function einrichten(k) {
  const t = k.t;
  const inhalt = el('div', 'hilfe');
  const f = fenster({ id: 'hilfe', titel: 'hilfe.titel', inhalt, breite: 460, hoehe: 640, klasse: 'fenster-hilfe' });

  function taste(text) { return el('kbd', 'taste', text); }

  function abschnitt(schluessel) {
    const s = el('section', 'hilfe-abschnitt');
    s.append(el('h3', 'einst-ueberschrift', t(schluessel)));
    inhalt.append(s);
    return s;
  }

  function eintraege(ziel, liste) {
    const ul = el('ul', 'hilfe-liste');
    for (const d of nachGruppe(liste)) {
      const li = el('li', 'hilfe-eintrag');
      const sym = el('span', 'hilfe-symbol');
      sym.setAttribute('aria-hidden', 'true');
      sym.innerHTML = svg(d.id);
      const text = el('div', 'hilfe-eintrag-text');
      const kopf = el('div', 'hilfe-eintrag-kopf');
      kopf.append(el('strong', '', t('werkzeug.' + d.id)));
      if (d.taste) {
        const kb = taste(String(d.taste).toUpperCase());
        kb.setAttribute('aria-label', t('hilfe.taste', String(d.taste).toUpperCase()));
        kopf.append(kb);
      }
      text.append(kopf);
      if (hat('werkzeug.' + d.id + '.hilfe')) text.append(el('p', 'hilfe-text', t('werkzeug.' + d.id + '.hilfe')));
      li.append(sym, text);
      ul.append(li);
    }
    ziel.append(ul);
  }

  function aufbauen() {
    inhalt.textContent = '';
    const werkzeuge = alleWerkzeuge();
    const aktionen = alleAktionen();

    const sw = abschnitt('hilfe.werkzeuge');
    if (werkzeuge.length) eintraege(sw, werkzeuge);
    else sw.append(el('p', 'hilfe-text', t('hilfe.leer')));
    if (aktionen.length) eintraege(abschnitt('hilfe.aktionen'), aktionen);

    // Gesten
    const sg = abschnitt('hilfe.gesten');
    const dl = el('dl', 'hilfe-gesten');
    for (const g of GESTEN) {
      dl.append(el('dt', '', t('hilfe.geste.' + g)), el('dd', '', t('hilfe.geste.' + g + '.text')));
    }
    sg.append(dl);

    // Tastenkürzel: die der Werkzeuge und Aktionen, dann die festen
    const st = abschnitt('hilfe.tasten');
    const tab = el('table', 'hilfe-tasten');
    const tb = el('tbody');
    const reihe = (tasten, wirkung) => {
      const tr = el('tr');
      const td = el('td', 'hilfe-tasten-tasten');
      tasten.forEach((x, i) => {
        if (i) td.append(el('span', 'hilfe-oder', ' ' + t('hilfe.oder') + ' '));
        td.append(taste(x));
      });
      tr.append(td, el('td', '', wirkung));
      tb.append(tr);
    };
    for (const d of nachGruppe([...werkzeuge, ...aktionen])) {
      if (d.taste) reihe([String(d.taste).toUpperCase()], t('werkzeug.' + d.id));
    }
    const apple = istApple();
    const strg = apple ? '⌘' : t('hilfe.k.strg');
    reihe([strg + ' Z'], t('hilfe.tk.rueck'));
    reihe(apple ? [strg + ' ⇧ Z'] : [strg + ' ⇧ Z', strg + ' Y'], t('hilfe.tk.vor'));
    reihe([t('hilfe.k.entf')], t('hilfe.tk.loeschen'));
    reihe([strg + ' D'], t('hilfe.tk.duplizieren'));
    reihe([t('hilfe.k.bild')], t('hilfe.tk.seite'));
    reihe(['0 / 1'], t('hilfe.tk.ansicht'));
    reihe([t('hilfe.k.leer')], t('hilfe.tk.schieben'));
    reihe([t('hilfe.k.pfeile')], t('hilfe.tk.pfeile'));
    reihe(['Esc'], t('hilfe.tk.esc'));
    tab.append(tb);
    st.append(tab);

    // Datenschutz und Fußzeile
    const sd = abschnitt('hilfe.datenschutz.titel');
    sd.append(el('p', 'hilfe-text', t('hilfe.datenschutz')));
    inhalt.append(el('p', 'hilfe-fuss', t('hilfe.fuss', k.version)));
  }

  k.an('sprache', () => { if (f.offen) aufbauen(); });
  k.an('hilfe', () => {
    if (!f.offen) aufbauen();
    f.umschalten();
  });
  aufbauen();
  return f;
}
