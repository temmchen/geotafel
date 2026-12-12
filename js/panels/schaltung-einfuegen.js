// schaltung-einfuegen.js – bringt einen Satz (Zeiger, Beschriftungen, Rechenweg) auf die Tafel: auf eine leere Seite
// in die Mitte der Ansicht, sonst auf eine neue Seite dahinter (wie der Vorlagen-Assistent); mit `kennung` ersetzt er
// den bisherigen Satz an derselben Stelle. Alles ist EINE Operation (ein Rückgängig-Schritt).
//   fuegeSatzEin(k, satz, { kennung? }) → Wahrheitswert (true = eingefügt)    satz: { objekte, massstaebe, def }
//   satzUnterTipp(k, e) → { kennung, def, o } | null     Satz des Objekts unter dem Doppeltipp (Rechenweg, Legende, Text)
//   schliesseStoerer(k)                                  schließt Fenster, die ein Doppeltipp gleichzeitig öffnet
import { gesamtGrenzen } from '../modell/objekte.js';
import { mitMassstaeben } from '../modell/typen-zeiger.js';
import { neueSeite } from '../modell/dokument.js';
import { objektBei } from '../kern/auswahl.js';
import { ersetzeOps, satzDefVon, verschiebeObjekt } from '../kern/satz.js';
import { schliesseFormelEingabe } from './formel-eingabe.js';
import { schliesseZeigerFenster } from './zeiger-eingabe.js';
import { eingabeOffen, schliesseEingabe } from '../werkzeuge/text.js';

const RAND_MM = 10;

/// verschiebt die Objekte so, dass ihre Mitte (bzw. bei Überlänge die linke obere Ecke) in der Ansicht liegt
function lege(k, objekte, massstaebe) {
  const g = mitMassstaeben(massstaebe, () => gesamtGrenzen(objekte));
  if (!g) return;
  const [x0, y0] = k.kamera.zuWelt(0, 0);
  const [x1, y1] = k.kamera.zuWelt(k.zeichner.breite, k.zeichner.hoehe);
  const b = g[2] - g[0], h = g[3] - g[1], vb = x1 - x0, vh = y1 - y0;
  const x = b + 2 * RAND_MM <= vb ? x0 + (vb - b) / 2 : x0 + RAND_MM;
  const y = h + 2 * RAND_MM <= vh ? y0 + (vh - h) / 3 : y0 + RAND_MM;
  for (const o of objekte) verschiebeObjekt(o, x - g[0], y - g[1]);
}

export function fuegeSatzEin(k, satz, { kennung = null } = {}) {
  const seite = k.seite();
  if (kennung && seite.objekte.some((o) => o.satz === kennung)) {
    const op = ersetzeOps(seite, kennung, satz.objekte, satz.massstaebe);
    if (op) { k.fuehreAus(op); if (k.plane) k.plane('inhalt'); return true; }
  }
  const leer = !seite.objekte.length;
  if (leer) {
    const m = { ...seite.massstaebe, ...satz.massstaebe };
    lege(k, satz.objekte, m);
    const ops = [{ art: 'seite_aendern', id: seite.id, felder: { massstaebe: m } }];
    for (const o of satz.objekte) ops.push({ art: 'hinzufuegen', seite: seite.id, objekt: o });
    k.fuehreAus({ art: 'gruppe', ops });
    const g = mitMassstaeben(m, () => gesamtGrenzen(satz.objekte));
    const [x0, y0] = k.kamera.zuWelt(0, 0), [x1, y1] = k.kamera.zuWelt(k.zeichner.breite, k.zeichner.hoehe);
    if (g && (g[2] - g[0] > (x1 - x0) * 0.9 || g[3] - g[1] > (y1 - y0) * 0.9) && k.ansicht && k.ansicht.einpassen) k.ansicht.einpassen();
    return true;
  }
  // neue Seite dahinter mit Papier und Tafel der aktuellen
  const i = k.zustand.seitenIndex;
  for (const o of satz.objekte) verschiebeObjekt(o, RAND_MM, RAND_MM);
  const felder = { papier: seite.papier, tafel: seite.tafel, massstaebe: satz.massstaebe, objekte: satz.objekte };
  if (seite.lineatur) felder.lineatur = seite.lineatur;
  k.fuehreAus({ art: 'gruppe', ops: [{ art: 'seite_neu', seiteObj: neueSeite(felder), index: i + 1 }] });
  k.geheZuSeite(i + 1);
  if (k.ansicht && k.ansicht.einpassen) k.ansicht.einpassen();
  return true;
}

/// Doppeltipp auf Rechenweg, Legende, Ergebnistext oder Überschrift eines Satzes (Zeiger bleiben beim Zeiger-Werkzeug)
export function satzUnterTipp(k, e) {
  const tol = (e.art === 'finger' ? 14 : 6) / k.kamera.massstab;
  const o = objektBei(k.seite().objekte, e.x, e.y, tol);
  if (!o || !o.satz || o.typ === 'zeiger' || o.typ === 'bogen') return null;
  const def = satzDefVon(k.seite(), o.satz);
  return def ? { kennung: o.satz, def, o } : null;
}

/// Die Bearbeitungsfenster der anderen Werkzeuge (Formel, Text, Zeiger, Eigenschaften) öffnen sich beim selben
/// Doppeltipp früher; sie weichen unserem Fenster.
export function schliesseStoerer(k) {
  schliesseFormelEingabe();
  schliesseZeigerFenster();
  if (eingabeOffen()) schliesseEingabe(k, false);
  const eig = document.querySelector('.fenster-eigenschaften');
  if (eig && !eig.hidden) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
}

/// Fenster, das beim ersten Öffnen weit unten stünde (die Lage hängt von der Zahl der Fenster ab), rückt so, dass
/// Titelzeile und Fuß nicht unter den Leisten liegen. Gemerkte oder angedockte Lagen bleiben unberührt, solange sie passen.
export function platziereFenster(f) {
  requestAnimationFrame(() => {
    if (!f.offen || f.el.classList.contains('blatt') || f.el.classList.contains('angedockt-links') || f.el.classList.contains('angedockt-rechts')) return;
    const app = document.getElementById('app') || document.body;
    const a = app.getBoundingClientRect(), r = f.el.getBoundingClientRect();
    const oben = 64, unten = 84;
    if (r.bottom <= a.bottom - unten && r.top >= a.top + oben) return;
    const y = Math.max(oben, Math.min(r.top - a.top, a.height - unten - r.height));
    f.setzeLage(r.left - a.left, Math.max(oben, y));
  });
}
