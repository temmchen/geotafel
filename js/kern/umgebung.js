// umgebung.js – in welcher Umgebung läuft die Tafel? Ohne DOM ladbar (auch für die Tests mit JavaScriptCore).
// Stick-Fassung: stick/Geotafel.html, per Doppelklick vom USB-Stick geöffnet (Adresse file://). Dort gibt es keinen
// Service Worker und kein Netz; Funktionen, die beides brauchen (Aktualisierung, Handy koppeln), entfallen.

// Dieselbe Fassung liegt auch auf dem verschlüsselten Schulstick: Dort liefert das Startprogramm des Sticks sie über
// http://localhost:<Port>/Geotafel.html aus und bietet unter /_stick/ eine Ablage für die Tafeln (js/speicher/stick.js).

/// true, wenn die Tafel als Datei geöffnet ist (Doppelklick auf Geotafel.html)
export function istDatei(ort = (typeof location !== 'undefined' ? location : null)) {
  return !!ort && ort.protocol === 'file:';
}

/// true, wenn die Stick-Fassung vom Startprogramm des verschlüsselten Schulsticks ausgeliefert wird
export function istSchulstick(ort = (typeof location !== 'undefined' ? location : null)) {
  return !!ort && ort.protocol === 'http:' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(ort.hostname || '') &&
    /(^|\/)Geotafel\.html$/.test(ort.pathname || '');
}

/// true in der Stick-Fassung (als Datei oder vom Schulstick): kein Service Worker, kein Handy-Koppeln
export function istStick(ort = (typeof location !== 'undefined' ? location : null)) {
  return istDatei(ort) || istSchulstick(ort);
}
