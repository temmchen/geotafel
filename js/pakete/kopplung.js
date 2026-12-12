// kopplung.js – Einstieg des Pakets Handy-Kopplung (Abschnitt 7): Tafel-Seite (Fenster „Handy koppeln“, in
// panels/koppeln.js eingehängt), Datenschutz-Seite und – mit ?handy=1 – die Handy-Oberfläche.
// Das Fragment des QR-Links (#r=…&t=…&k=…) wird schon beim Laden dieses Moduls gelesen und sofort aus der
// Adresszeile entfernt (history.replaceState); es bleibt nur im Speicher dieser Seite.
import { einrichten as datenschutzEinrichten } from '../kopplung/datenschutz.js';
import { leseFragment } from '../kopplung/protokoll.js';

const istHandy = typeof location !== 'undefined' && new URLSearchParams(location.search).get('handy') === '1';

let FRAGMENT = null;
if (istHandy) {
  document.documentElement.dataset.handy = '1';
  FRAGMENT = leseFragment(location.hash);
  if (location.hash) {
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ohne Verlaufszugriff bleibt es stehen */ }
  }
}

export function einrichten(k) {
  k.kopplung = k.kopplung || {};
  datenschutzEinrichten(k);
  if (istHandy) {
    import('../kopplung/handy-ui.js').then(({ handyEinrichten }) => {
      const s = handyEinrichten(k, FRAGMENT);
      k.kopplung.handy = s;
      FRAGMENT = null;
      window.geotafelKopplungBereit = true;
    }).catch((e) => console.error(e));
  } else {
    window.geotafelKopplungBereit = true;
  }
}
