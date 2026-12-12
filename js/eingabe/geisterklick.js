// geisterklick.js – Schutz vor dem „Geisterklick“: Nach einem Tipp mit dem Finger schickt der Browser einen Klick
// hinterher (an dieselbe Stelle). Geht dort inzwischen ein Eingabefenster auf, träfe dieser Klick eines seiner
// Steuerelemente (Knopf, Schalter, Auswahlfeld, Beschriftung eines Schalters …). Darum zählt kurz nach dem Öffnen ein
// Klick auf ein Steuerelement nur, wenn auf genau diesem Element (bzw. seiner Beschriftung) ein eigener pointerdown
// lag. Tastatur-Klicks (detail 0, auch Enter im Formular, das den Absende-Knopf klickt) gelten immer. Ein verworfener
// Klick schickt kein Formular ab und schaltet keinen Schalter um.
//   schuetzeKnoepfe(wurzel, ms = 600) → { geoeffnet() }  – geoeffnet() bei jedem erneuten Öffnen aufrufen
//   (bei Fenstern, die einmal gebaut und wiederverwendet werden); beim Anlegen gilt das Fenster als eben geöffnet.

const STEUER = 'button, label, input, select, textarea, [role="button"], [role="switch"], [role="tab"], [role="radio"], '
  + '[role="checkbox"], [role="option"], [role="menuitem"]';

/// gehören Druck und Klick zum selben Steuerelement (auch Beschriftung ↔ Feld)?
function gleich(druck, ziel) {
  if (!druck || !ziel) return false;
  if (druck === ziel || druck.contains(ziel) || ziel.contains(druck)) return true;
  return druck.control === ziel || ziel.control === druck;
}

export function schuetzeKnoepfe(wurzel, ms = 600) {
  let offenSeit = performance.now();
  let druckAuf = null;      // Steuerelement mit eigenem pointerdown seit dem Öffnen
  wurzel.addEventListener('pointerdown', (e) => { druckAuf = e.target.closest ? e.target.closest(STEUER) : null; }, true);
  wurzel.addEventListener('click', (e) => {
    const b = e.target.closest ? e.target.closest(STEUER) : null;
    if (!b || e.detail === 0) return;
    const eigen = gleich(druckAuf, b);
    // eine Beschriftung leitet ihren Klick an das Feld weiter – der Druck gilt dann auch für diesen zweiten Klick
    if (!(eigen && b.tagName === 'LABEL')) druckAuf = null;
    if (!eigen && performance.now() - offenSeit < ms) {
      e.preventDefault();             // verhindert Absenden, Umschalten und das Weiterleiten einer Beschriftung
      e.stopImmediatePropagation();
    }
  }, true);
  return {
    geoeffnet() { offenSeit = performance.now(); druckAuf = null; },
  };
}
