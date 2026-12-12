// koppeln.js – Hinweis „Kopplung nicht eingerichtet“: die Tafel arbeitet vollständig ohne Server.
// Öffnet und schließt sich beim Ereignis 'koppeln'; keine Wartezeit, keine Fehlermeldung.
import { fenster } from '../oberflaeche/fenster.js';
import { symbol } from '../oberflaeche/symbole.js';
import { uebersetze } from '../i18n.js';
import { istStick } from '../kern/umgebung.js';

export function einrichten(k) {
  const inhalt = document.createElement('div');
  inhalt.className = 'koppeln';
  inhalt.innerHTML =
    '<div class="koppeln-kopf"><span class="koppeln-symbol" aria-hidden="true">' + symbol('handy') + '</span>' +
    '<h3 class="einst-ueberschrift" data-t="koppeln.nicht"></h3></div>' +
    (istStick() ? '<p class="einst-text" data-t="datei.stick.nichtVerfuegbar"></p>'
      : '<p class="einst-text" data-t="koppeln.text"></p><p class="einst-text" data-t="koppeln.folgt"></p>') +
    '<div class="dialog-knoepfe"><button type="button" class="knopf haupt">' + symbol('haken') +
    '<span data-t="ui.ok"></span></button></div>';

  const f = fenster({ id: 'koppeln', titel: 'koppeln.titel', inhalt, breite: 380, hoehe: 320, klasse: 'fenster-koppeln' });
  inhalt.querySelector('button').addEventListener('click', () => f.schliessen());

  uebersetze(inhalt);
  k.an('sprache', () => uebersetze(inhalt));
  k.an('koppeln', () => f.umschalten());
  return f;
}
