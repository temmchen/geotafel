// datenschutz.js – Seite „Datenschutz“ in der App (de/fr/en): was wo gespeichert wird, wie lange, wie man alles
// löscht (Abschnitt 7.8). Öffnet sich über das Ereignis 'datenschutz'. Das Gegenstück ist docs/DATENSCHUTZ.md.
import { fenster } from '../oberflaeche/fenster.js';
import { loescheAlles } from './konto.js';
import { meldung } from '../oberflaeche/meldung.js';

const ABSCHNITTE = ['lokal', 'kopplung', 'handy', 'konto', 'server', 'loeschen'];

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function einrichten(k) {
  const t = k.t;
  const inhalt = el('div', 'datenschutz');
  const f = fenster({ id: 'datenschutz', titel: 'kopplung.ds.titel', inhalt, breite: 460, hoehe: 620, klasse: 'fenster-datenschutz' });

  function bau() {
    inhalt.textContent = '';
    inhalt.append(el('p', 'einst-text', t('kopplung.ds.einleitung')));
    for (const a of ABSCHNITTE) {
      const s = el('section', 'ds-abschnitt');
      s.append(el('h3', 'einst-ueberschrift', t('kopplung.ds.' + a + '.titel')), el('p', 'einst-text', t('kopplung.ds.' + a + '.text')));
      inhalt.append(s);
    }
    const b = el('button', 'knopf');
    b.type = 'button';
    b.textContent = t('kopplung.ds.loescheKopplung');
    b.addEventListener('click', () => { loescheAlles(); meldung(t('kopplung.ds.geloescht'), { dauer: 4000 }); });
    inhalt.append(b);
  }
  k.an('sprache', () => { if (f.offen) bau(); });
  k.an('datenschutz', () => { if (!f.offen) bau(); f.umschalten(); });
  bau();
  return f;
}
