// ablauf.js – Konstruktionsablauf abspielen (ohne DOM, testbar): die Objekte einer Seite in der Reihenfolge ihres
// Entstehens. Ein Schritt ist ein Objekt; Objekte, die in einem Zug entstanden sind (gleicher Satz, z. B. eine
// Zeiger-Vorlage oder eine Hilfskonstruktion mit ihren Hilfslinien), zählen als ein Schritt.
//   schritte(objekte)        → [n1, n2, …] Zahl der sichtbaren Objekte nach Schritt 1, 2, … (aufsteigend)
//   anzahlBei(objekte, i)    → Zahl der Objekte nach Schritt i (0 = leere Seite, darüber = alle)
//   schrittVon(objekte, n)   → Schritt, bei dem genau n Objekte sichtbar sind (abgerundet)
//   naechster(stand, anzahl, richtung) → neuer Schritt, begrenzt auf 0 … anzahl

const gruppe = (o) => (o && (o.satz || o.gruppeAblauf)) || null;

export function schritte(objekte) {
  const aus = [];
  const liste = objekte || [];
  for (let i = 0; i < liste.length; i++) {
    const g = gruppe(liste[i]);
    // zusammengehörige Objekte liegen hintereinander
    if (g && i + 1 < liste.length && gruppe(liste[i + 1]) === g) continue;
    aus.push(i + 1);
  }
  return aus;
}

export function anzahlBei(objekte, i) {
  const s = schritte(objekte);
  if (i <= 0) return 0;
  if (i >= s.length) return (objekte || []).length;
  return s[i - 1];
}

export function schrittVon(objekte, n) {
  const s = schritte(objekte);
  let i = 0;
  while (i < s.length && s[i] <= n) i++;
  return i;
}

export function naechster(stand, anzahl, richtung) {
  return Math.max(0, Math.min(anzahl, stand + (richtung < 0 ? -1 : 1)));
}

/// Dauer je Schritt in ms für die Stufen langsam, normal, schnell
export const TEMPO = { langsam: 2000, normal: 1000, schnell: 400 };
