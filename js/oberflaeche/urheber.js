// urheber.js – dezenter Urhebervermerk mit Versionsnummer, immer sichtbar in einer Ecke der Tafel („© Tom BLEYER · v1.4.0“).
// Liegt über der Zeichenfläche, nimmt keine Zeiger an und richtet seine Farbe nach der Tafel (hell oder dunkel). Ecke:
// oben links; liegt die Werkzeugleiste oben oder links, unten rechts bzw. unten links. Nicht im Export (PNG, PDF) –
// der zeichnet nur die Tafel.
import { VERSION } from '../version.js';
import { TAFELN } from '../ansicht/stile.js';

export function einrichten(k) {
  const el = document.createElement('div');
  el.id = 'urheber';
  el.className = 'gt-urheber';
  el.textContent = `© Tom BLEYER · v${VERSION}`;
  (document.getElementById('app') || document.body).appendChild(el);
  const stelle = () => {
    const s = k.seite && k.seite();
    const t = TAFELN[(s && s.tafel) || 'weiss'] || TAFELN.weiss;
    el.dataset.grund = t.dunkel ? 'dunkel' : 'hell';
    const l = k.einstellungen.leiste;
    el.dataset.ecke = l === 'oben' ? 'unten-links' : l === 'links' ? 'unten-rechts' : 'oben-links';
  };
  for (const n of ['seite', 'einstellungen', 'dokument']) k.an(n, stelle);
  stelle();
  return el;
}
