// hand.js – Tafel verschieben (die Eingabe erkennt das Werkzeug an seiner Kennung und verschiebt selbst).
import { registriereWerkzeug } from './register.js';

export const hand = registriereWerkzeug({
  id: 'hand',
  gruppe: 'zeichnen',
  taste: 'H',
  zeiger: 'grab',
  langDruck: false,
  fest: true,        // immer als eigener Knopf in der Leiste (frei über die Tafel bewegen), nie im Aufklapper
});
