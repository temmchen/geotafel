// praesentieren.js – Einstieg des Pakets Präsentieren (F15): meldet Typen, Zeichner, Werkzeuge und Fenster an.
// Wird in js/app.js importiert; einrichten(k) läuft beim Start nach allen Grundmodulen.
//   Werkzeuge: Laser (X), Zeigen (Hand, Pfeil, Kreis), Spotlight (J), Lupe, Abdecken (U); Aktion Stoppuhr (Fenster).
//   Laser, Markierungen, Spotlight und Lupe liegen nur in der aktiven Ebene: nie im Dokument, nie im Export.
//   Die Abdeckung ist ein Dokumentobjekt (Typ „abdeckung“), im Export aber unsichtbar.
//   zeigeLaser(x, y)   Laserpunkt an die Weltkoordinate (mm) setzen – für den Laser vom Handy (Kopplung);
//                      auch als k.zeigeLaser erreichbar
import '../modell/typen-abdeckung.js';
import { zeichneAbdeckungenOben } from '../ansicht/zeichner-abdeckung.js';
import { registriereSymbol, hatSymbol } from '../oberflaeche/symbole.js';
import { laserEinrichten, zeigeLaser } from '../werkzeuge/laser.js';
import { zeigenEinrichten } from '../werkzeuge/zeigen.js';
import { spotlightEinrichten } from '../werkzeuge/spotlight.js';
import '../werkzeuge/abdecken.js';
import { einrichten as stoppuhrEinrichten } from '../panels/stoppuhr.js';

export { zeigeLaser };

const SYMBOLE = {
  'stoppuhr-start': '<path d="M8 5.5v13l11-6.5z"/>',
  'stoppuhr-pause': '<path d="M8 5.5v13M16 5.5v13"/>',
};

let fertig = false;

export function einrichten(k) {
  if (fertig) return;
  fertig = true;
  for (const [n, f] of Object.entries(SYMBOLE)) if (!hatSymbol(n)) registriereSymbol(n, f);
  // Abdeckungen liegen über allem anderen, auch über später gezeichneten Strichen; Laser und Spotlight darüber
  k.zeichner.aktivOben.push((ctx, u) => zeichneAbdeckungenOben(ctx, u, k));
  k.an('objekte', () => k.plane('aktiv'));
  k.an('seite', () => k.plane('aktiv'));
  k.an('dokument', () => k.plane('aktiv'));
  laserEinrichten(k);
  zeigenEinrichten(k);
  spotlightEinrichten(k);
  stoppuhrEinrichten(k);
  k.zeigeLaser = zeigeLaser;
  k.plane('aktiv');
}
