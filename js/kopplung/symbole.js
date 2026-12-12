// symbole.js (Kopplung) – eigene Symbole der Handy-Kopplung, angemeldet bei js/oberflaeche/symbole.js.
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';

const P = (d) => `<path d="${d}"/>`;
const SYM = {
  'kopplung-kamera': P('M4 8.5a2 2 0 0 1 2-2h2l1.4-2h5.2l1.4 2h2a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z') + '<circle cx="12" cy="13" r="3.6"/>',
  'kopplung-notiz': P('M6 3.5h9l3.5 3.5v13.5H6z') + P('M14.5 3.5V7.5h4') + P('M9 12h6M9 15.5h6'),
  'kopplung-fern': '<rect x="7.5" y="2.5" width="9" height="19" rx="2.5"/><circle cx="12" cy="8" r="1.8"/>' + P('M9.8 13h4.4M9.8 16.5h4.4'),
  'kopplung-konto': '<circle cx="12" cy="8.5" r="3.6"/>' + P('M4.5 20c.8-4 3.7-6 7.5-6s6.7 2 7.5 6'),
  'kopplung-qr': '<rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/>' + P('M14 14h3v3h-3zM18 18h2.5V20.5H18zM14 19v1.5'),
  'kopplung-trennen': P('M9.5 14.5l-2 2a3.2 3.2 0 0 1-4.5-4.5l2-2') + P('M14.5 9.5l2-2A3.2 3.2 0 0 1 21 12l-2 2') + P('M4 4l16 16'),
  'kopplung-schloss': '<rect x="5" y="10.5" width="14" height="10" rx="2"/>' + P('M8 10.5V7.5a4 4 0 0 1 8 0v3'),
  'kopplung-drehen': P('M20 12a8 8 0 1 1-2.6-5.9') + P('M20 4v4.5h-4.5'),
};
for (const [n, f] of Object.entries(SYM)) if (!hatSymbol(n)) registriereSymbol(n, f);
