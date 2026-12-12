// hilfe.js – Fenster „Hilfe“: Kurzanleitung mit kleiner Animation je Werkzeug und Aktion (alle angemeldeten, auch
// die späteren Pakete), Ansichten, Tour, Gesten, Tastenkürzel (aus den `taste:` der Werkzeuge plus feste), Datenschutz.
// Öffnet und schließt sich beim Ereignis 'hilfe'; der Inhalt wird beim Öffnen und nach dem Sprachwechsel neu gebaut.
import { fenster } from '../oberflaeche/fenster.js';
import { symbol } from '../oberflaeche/symbole.js';
import { hat } from '../i18n.js';
import { alleWerkzeuge, alleAktionen, GRUPPEN } from '../werkzeuge/register.js';
import { figur } from '../oberflaeche/hilfe-animation.js';
import { tastenZeilen } from '../kern/hilfe-daten.js';
import { motivFuer } from '../kern/hilfe-motive.js';
import { istStick } from '../kern/umgebung.js';

const GESTEN = ['ein', 'zwei', 'lang', 'doppel', 'rad', 'leer'];

/// Sprachschlüssel der festen Kürzel (kern/hilfe-daten.js)
const FEST = {
  rueck: 'hilfe.tk.rueck', vor: 'hilfe.tk.vor', loeschen: 'hilfe.tk.loeschen', duplizieren: 'hilfe.tk.duplizieren',
  seite: 'hilfe.tk.seite', ansicht: 'hilfe.tk.ansicht', schieben: 'hilfe.tk.schieben', pfeile: 'hilfe.tk.pfeile',
  koppeln: 'einfuehrung.tk.koppeln', esc: 'hilfe.tk.esc',
};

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

  function hilfeKnopf(sym, beschriftung, fn) {
    const b = el('button', 'hilfe-knopf');
    b.type = 'button';
    b.innerHTML = svg(sym) + '<span class="gt-text"></span>';
    b.querySelector('.gt-text').textContent = beschriftung;
    b.setAttribute('aria-label', beschriftung);
    b.addEventListener('click', fn);
    return b;
  }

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
      text.append(el('p', 'hilfe-text', hat('werkzeug.' + d.id + '.hilfe') ? t('werkzeug.' + d.id + '.hilfe') : t('einfuehrung.hilfe.allgemein')));
      const name = hat('werkzeug.' + d.id) ? t('werkzeug.' + d.id) : d.id;
      text.append(figur(d, t(motivFuer(d) === 'allgemein' ? 'einfuehrung.standbild' : 'einfuehrung.animation', name)));
      li.append(sym, text);
      ul.append(li);
    }
    ziel.append(ul);
  }

  function aufbauen() {
    inhalt.textContent = '';
    const werkzeuge = alleWerkzeuge();
    const aktionen = alleAktionen();

    // Ansichten und Tour
    const sa = abschnitt('einfuehrung.ansicht.titel');
    sa.append(el('p', 'hilfe-text', t('einfuehrung.ansicht.text')));
    const knoepfe = el('div', 'hilfe-knoepfe');
    knoepfe.append(
      hilfeKnopf('einstellungen', t('einfuehrung.ansicht.knopf'), () => { f.schliessen(); k.melde('einstellungen-oeffnen'); }),
      hilfeKnopf('hilfe', t('einfuehrung.tour.knopf'), () => { f.schliessen(); k.melde('tour'); }),
    );
    sa.append(knoepfe);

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
    const apple = istApple();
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
    const strg = apple ? '⌘' : t('hilfe.k.strg');
    const ersetze = (x) => x.replace('{strg}', strg).replace('{entf}', t('hilfe.k.entf')).replace('{bild}', t('hilfe.k.bild'))
      .replace('{leer}', t('hilfe.k.leer')).replace('{pfeile}', t('hilfe.k.pfeile'));
    for (const z of tastenZeilen([...werkzeuge, ...aktionen], { apple, stick: istStick() })) {
      reihe(z.tasten.map(ersetze), z.wirkung.werkzeug ? t('werkzeug.' + z.wirkung.werkzeug) : t(FEST[z.wirkung.fest]));
    }
    tab.append(tb);
    st.append(tab);

    // Datenschutz und Fußzeile
    const sd = abschnitt('hilfe.datenschutz.titel');
    sd.append(el('p', 'hilfe-text', t('hilfe.datenschutz')));
    // ausführliche Seite „Datenschutz“ (Paket Kopplung, Ereignis 'datenschutz')
    const ds = el('button', 'knopf', t('hilfe.datenschutz.titel'));
    ds.type = 'button';
    ds.addEventListener('click', () => k.melde('datenschutz'));
    sd.append(ds);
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
