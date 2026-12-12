// geisterklick.js – Schutz vor dem „Geisterklick“: Nach einem Tipp mit dem Finger schickt der Browser einen Klick
// hinterher (an dieselbe Stelle). Geht dort inzwischen ein Eingabefenster auf, träfe dieser Klick einen seiner Knöpfe
// (Baustein einfügen, OK, Abbrechen …). Darum zählt kurz nach dem Öffnen ein Klick auf einen Knopf nur, wenn auf
// genau diesem Knopf ein eigener pointerdown lag. Tastatur-Klicks (detail 0, auch Enter im Formular, das den
// Absende-Knopf klickt) gelten immer. Ein verworfener Klick auf einen Absende-Knopf schickt das Formular nicht ab.
//   schuetzeKnoepfe(wurzel, ms = 600) → { geoeffnet() }  – geoeffnet() bei jedem erneuten Öffnen aufrufen
//   (bei Fenstern, die einmal gebaut und wiederverwendet werden); beim Anlegen gilt das Fenster als eben geöffnet.

const KNOPF = 'button, input[type="submit"], input[type="button"], input[type="reset"]';

export function schuetzeKnoepfe(wurzel, ms = 600) {
  let offenSeit = performance.now();
  let druckAuf = null;      // Knopf mit eigenem pointerdown seit dem Öffnen
  wurzel.addEventListener('pointerdown', (e) => { druckAuf = e.target.closest ? e.target.closest(KNOPF) : null; }, true);
  wurzel.addEventListener('click', (e) => {
    const b = e.target.closest ? e.target.closest(KNOPF) : null;
    if (!b || e.detail === 0) return;
    const eigen = b === druckAuf;
    druckAuf = null;
    if (!eigen && performance.now() - offenSeit < ms) {
      e.preventDefault();             // verhindert auch das Absenden über einen submit-Knopf
      e.stopImmediatePropagation();
    }
  }, true);
  return {
    geoeffnet() { offenSeit = performance.now(); druckAuf = null; },
  };
}
