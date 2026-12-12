// koppeln.js – Fenster „Handy koppeln“: öffnet und schließt sich beim Ereignis 'koppeln'. Der Inhalt (QR-Code,
// Verbindung, „Nicht eingerichtet“-Hinweis ohne Server) steht in js/kopplung/tafel-ui.js; die Tafel arbeitet
// vollständig ohne Server, ohne Wartezeit und ohne Fehlermeldung.
import { einrichten as tafelUi } from '../kopplung/tafel-ui.js';

export function einrichten(k) {
  k.kopplung = k.kopplung || {};
  return tafelUi(k);
}
