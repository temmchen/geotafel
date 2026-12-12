// lebendig.js – gemeinsame Helfer der Zeigewerkzeuge (Laser, Markierungen, Spotlight, Lupe): sie leben nur in der
// aktiven Ebene, nie im Dokument. Hier: Animation nur solange etwas verblasst, reduzierte Bewegung, Größen im Beamer-Modus.

/// wünscht der Benutzer weniger Bewegung?
export function reduziert() {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const jetzt = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/// Faktor für Größen der Anzeige (Beamer-Modus: größer)
export const beamerFaktor = (k) => (k.einstellungen.beamer ? 1.5 : 1);

/// Animator: liefert eine Funktion, die die aktive Ebene Bild für Bild neu zeichnen lässt, solange lebt() wahr ist
export function animator(k, lebt) {
  let rahmen = 0;
  const tick = () => {
    rahmen = 0;
    k.plane('aktiv');
    if (lebt()) rahmen = requestAnimationFrame(tick);
  };
  return () => {
    if (rahmen) return;
    k.plane('aktiv');
    if (lebt()) rahmen = requestAnimationFrame(tick);
  };
}
