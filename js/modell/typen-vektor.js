// typen-vektor.js – Typ Vektor (rein, ohne DOM).
//   vektor: { von: [x, y], bis: [x, y], d?: [dx, dy] (siehe kern/vektor.js verschiebung), name?, anzeige?: { spalte, betrag, winkel, komponenten, ortsvektor },
//             massstab?: { mm, wert, einheit }, verknuepft?, spitze?: 'pfeil' | 'offen' | 'gross', hilfe?: true }
//   name:    ohne Pfeil gespeichert („a“, „AB“, „F_1“, „a+b“); die Darstellung setzt den Pfeil darüber
//   hilfe:   Hilfsvektor einer Operation (Kopf-an-Fuß-Kopie, Gegenseite im Parallelogramm), dünn und blass
// Fangpunkte: Fuß und Kopf (Art 'ende') – damit setzt das Vektor-Werkzeug Kopf an Fuß an.
import { registriereTyp } from './objekte.js';
import { abbildePunkt, mitStil } from '../kern/transformation.js';
import { abstandPunktStrecke } from '../kern/geometrie.js';
import { verschobenExakt } from '../kern/vektor.js';

const RAND = 2;            // mm: Spitze und Name ragen über die Strecke
const RAND_ANZEIGE = 9;    // mm: Spaltenvektor, Betrag und Winkel daneben

const anzeigeAn = (o) => !!o.anzeige && Object.values(o.anzeige).some(Boolean);

function vektorGrenzen(o) {
  let x0 = Math.min(o.von[0], o.bis[0]), y0 = Math.min(o.von[1], o.bis[1]);
  let x1 = Math.max(o.von[0], o.bis[0]), y1 = Math.max(o.von[1], o.bis[1]);
  if (o.anzeige && o.anzeige.ortsvektor) {
    const dx = o.bis[0] - o.von[0], dy = o.bis[1] - o.von[1];
    x0 = Math.min(x0, 0, dx); y0 = Math.min(y0, 0, dy); x1 = Math.max(x1, 0, dx); y1 = Math.max(y1, 0, dy);
  }
  const r = (o.name ? RAND * 3 : RAND) + (anzeigeAn(o) ? RAND_ANZEIGE : 0);
  return [x0 - r, y0 - r, x1 + r, y1 + r];
}

registriereTyp('vektor', {
  grenzen: vektorGrenzen,
  // Fangpunkte liegen genau auf Fuß und Kopf
  fangGrenzen: (o) => [Math.min(o.von[0], o.bis[0]), Math.min(o.von[1], o.bis[1]),
    Math.max(o.von[0], o.bis[0]), Math.max(o.von[1], o.bis[1])],
  treffer: (o, x, y, tol) => abstandPunktStrecke(x, y, o.von[0], o.von[1], o.bis[0], o.bis[1]) <= tol,
  // Verschieben behält die gespeicherte Verschiebung d: Betrag und Winkel bleiben bitgenau
  verschoben: verschobenExakt,
  fangPunkte: (o) => [[o.von[0], o.von[1], 'ende'], [o.bis[0], o.bis[1], 'ende']],
  fangLinien: (o) => [{ art: 'strecke', a: o.von, b: o.bis }],
  transformiert: (o, m) => mitStil(o, m, { von: abbildePunkt(m, o.von), bis: abbildePunkt(m, o.bis), d: null }),
});
