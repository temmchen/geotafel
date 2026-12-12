// umgebung.js – in welcher Umgebung läuft die Tafel? Ohne DOM ladbar (auch für die Tests mit JavaScriptCore).
// Stick-Fassung: stick/Geotafel.html, per Doppelklick vom USB-Stick geöffnet (Adresse file://). Dort gibt es keinen
// Service Worker und kein Netz; Funktionen, die beides brauchen (Aktualisierung, Handy koppeln), entfallen.

/// true, wenn die Tafel als Datei geöffnet ist (Stick-Fassung)
export function istStick(ort = (typeof location !== 'undefined' ? location : null)) {
  return !!ort && ort.protocol === 'file:';
}
