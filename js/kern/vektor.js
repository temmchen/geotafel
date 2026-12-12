// vektor.js – Rechenkern der Vektoren (rein, ohne DOM, mit JavaScriptCore testbar).
// Welt in mm, y nach unten. Komponenten für die Anzeige in Einheiten des Rasters mit y nach OBEN
// (1 Einheit = Rasterweite der Seite, siehe einheitMm); Winkel in Bogenmaß, mathematisch positiv wie am Bildschirm
// gesehen: Richtung (dx, dy) hat den Winkel atan2(−dy, dx).
//   vektor { von: [x, y], bis: [x, y], d?: [dx, dy] (gespeicherte Verschiebung, siehe verschiebung), name?, anzeige?: { spalte, betrag, winkel, komponenten, ortsvektor },
//            massstab?: { mm, wert, einheit }, verknuepft?, spitze?: 'pfeil' | 'offen' | 'gross', stil }
// Alle Operationen arbeiten mit der Verschiebung d = bis − von (mm) und liefern neue Objekte bzw. Punkte; die
// Werkzeuge machen daraus EINE Operation. Bei Rasterkoordinaten sind alle Ergebnisse exakt (ganze Vielfache der
// Rasterweite, keine Rundung).

export const SPITZEN = ['pfeil', 'offen', 'gross'];
export const ANZEIGEN = ['spalte', 'betrag', 'winkel', 'komponenten', 'ortsvektor'];
export const KRAFT_MASSSTAB = { mm: 10, wert: 10, einheit: 'N' };   // 1 cm ≙ 10 N
const NAMEN = 'abcdefghijklmnopqrstuvwxyz';
const TAU = Math.PI * 2;

/// Länge einer Einheit (mm) auf dem Papier der Seite: Rasterweite (Karo und Punkte 5 mm, sonst 10 mm)
export function einheitMm(papier) {
  return papier === 'karo5' || papier === 'punkte' ? 5 : 10;
}

/// Verschiebung d = bis − von in mm (Bildschirmrichtung, y nach unten). Ein gespeichertes Feld `d` (beim
/// Parallelverschieben und bei verknüpften Änderungen gesetzt) ist maßgeblich, solange es bis auf die Rundung der
/// Gleitkommarechnung mit bis − von übereinstimmt: so bleiben Komponenten, Betrag und Winkel beim Verschieben auch
/// bei freien Koordinaten bitgenau erhalten. Weicht es ab (anderes Werkzeug hat von/bis geändert), gilt bis − von.
export function verschiebung(o) {
  const dx = o.bis[0] - o.von[0], dy = o.bis[1] - o.von[1];
  const d = o.d;
  if (Array.isArray(d) && d.length === 2 && Number.isFinite(d[0]) && Number.isFinite(d[1])
    && Math.abs(d[0] - dx) <= GENAU * Math.max(1, Math.abs(d[0])) && Math.abs(d[1] - dy) <= GENAU * Math.max(1, Math.abs(d[1]))) {
    return [d[0], d[1]];
  }
  return [dx, dy];
}
const GENAU = 1e-9;

/// Länge in mm
export function laengeMm(o) {
  const d = verschiebung(o);
  return Math.hypot(d[0], d[1]);
}

/// Komponenten in Einheiten, y nach oben: [a_x, a_y]. Mit Maßstab in dessen Einheit (z. B. N).
export function komponenten(o, einheit = 10) {
  const d = verschiebung(o);
  if (o.massstab && o.massstab.mm > 0) {
    const f = o.massstab.wert / o.massstab.mm;
    return [d[0] * f, -d[1] * f].map(ohneMinusNull);
  }
  return [d[0] / einheit, -d[1] / einheit].map(ohneMinusNull);
}

/// Betrag in Einheiten (bzw. in der Einheit des Maßstabs)
export function betrag(o, einheit = 10) {
  const [x, y] = komponenten(o, einheit);
  return Math.hypot(x, y);
}

/// Richtungswinkel (Bogenmaß, 0 … 2π) gegen die positive x-Achse
export function richtung(o) {
  const d = verschiebung(o);
  if (d[0] === 0 && d[1] === 0) return 0;
  const w = Math.atan2(-d[1], d[0]);
  return w < 0 ? w + TAU : w;
}

const ohneMinusNull = (v) => (Object.is(v, -0) ? 0 : v);

/// Verschiebung (mm) aus Komponenten in Einheiten (y nach oben)
export function ausKomponenten(komp, einheit = 10, massstab = null) {
  const f = massstab && massstab.mm > 0 ? massstab.mm / massstab.wert : einheit;
  return [ohneMinusNull(komp[0] * f), ohneMinusNull(-komp[1] * f)];
}

/// Verschiebung (mm) aus Betrag (Einheiten) und Richtungswinkel (Bogenmaß)
export function ausPolar(b, w, einheit = 10, massstab = null) {
  return ausKomponenten([b * Math.cos(w), b * Math.sin(w)], einheit, massstab);
}

// ---------- Rechnen mit Verschiebungen (mm) ----------

export const plus = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const minus = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const mal = (k, a) => [ohneMinusNull(k * a[0]), ohneMinusNull(k * a[1])];

/// Summe beliebig vieler Verschiebungen
export function summe(liste) {
  let s = [0, 0];
  for (const d of liste) s = plus(s, d);
  return s;
}

/// Linearkombination Σ kᵢ · dᵢ aus [[k, d], …]
export function linearkombination(paare) {
  return summe(paare.map(([k, d]) => mal(k, d)));
}

/// Skalarprodukt zweier Vektoren in Einheiten² (bzw. Einheit des Maßstabs²)
export function skalarprodukt(a, b, einheit = 10) {
  const p = komponenten(a, einheit), q = komponenten(b, einheit);
  return p[0] * q[0] + p[1] * q[1];
}

/// Winkel zwischen zwei Vektoren (Bogenmaß, 0 … π); NaN, wenn einer die Länge 0 hat
export function winkelZwischen(a, b) {
  const p = verschiebung(a), q = verschiebung(b);
  const lp = Math.hypot(p[0], p[1]), lq = Math.hypot(q[0], q[1]);
  if (!(lp > 0) || !(lq > 0)) return NaN;
  // atan2 aus Kreuz- und Skalarprodukt: genauer als acos bei kleinen Winkeln
  return Math.abs(Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1]));
}

/// Normalenvektor: um +90° gedreht (mathematisch positiv, am Bildschirm nach links), gleiche Länge
export function normale(d) {
  return [ohneMinusNull(d[1]), ohneMinusNull(-d[0])];
}

/// zerlegt d in Anteile längs der Richtungen u und v (Winkel in Bogenmaß): [d_u, d_v] mit d = d_u + d_v;
/// null, wenn u und v parallel sind
export function zerlege(d, wu, wv) {
  const u = [Math.cos(wu), -Math.sin(wu)], v = [Math.cos(wv), -Math.sin(wv)];
  const det = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(det) < 1e-12) return null;
  const a = (d[0] * v[1] - d[1] * v[0]) / det;
  const b = (u[0] * d[1] - u[1] * d[0]) / det;
  return [mal(a, u), mal(b, v)];
}

/// Kraftzerlegung an der schiefen Ebene mit Neigungswinkel alpha (Bogenmaß): Hangabtrieb (parallel zur Ebene,
/// hangabwärts nach rechts) und Normalanteil (senkrecht in die Ebene). Ergebnis { hang, normal, ebene } mit
/// ebene = Richtungswinkel der Ebene (hangabwärts)
export function schiefeEbene(d, alpha) {
  const ebene = -alpha;                      // hangabwärts nach rechts
  const z = zerlege(d, ebene, ebene - Math.PI / 2);
  return { hang: z[0], normal: z[1], ebene };
}

// ---------- neue Vektoren aus Operationen ----------

/// Repräsentant mit Fuß in p und Verschiebung d; d wird mitgespeichert, damit die Komponenten bitgenau bleiben
export function repraesentant(p, d) {
  return { von: [p[0], p[1]], bis: [p[0] + d[0], p[1] + d[1]], d: [d[0], d[1]] };
}

/// Felder, die einen Vektor um (dx|dy) verschieben, ohne seine Komponenten auch nur um eine Stelle zu ändern
export function verschobenExakt(o, dx, dy) {
  const d = verschiebung(o);
  const von = [o.von[0] + dx, o.von[1] + dy];
  return { von, bis: [von[0] + d[0], von[1] + d[1]], d };
}

const gleich = (p, q, tol = 1e-9) => Math.abs(p[0] - q[0]) <= tol && Math.abs(p[1] - q[1]) <= tol;
export { gleich as gleicherPunkt };

/// Summe a + b Kopf an Fuß: b' am Kopf von a, Ergebnis vom Fuß von a zum Kopf von b'
export function summeKopfAnFuss(a, b) {
  const db = verschiebung(b);
  const kopie = repraesentant(a.bis, db);
  return { hilfen: [kopie], ergebnis: { von: a.von.slice(), bis: kopie.bis.slice() } };
}

/// Summe a + b als Parallelogramm am Fuß von a: b' (falls nötig) am Fuß von a, gestrichelte Gegenseiten a'' und
/// b'', Ergebnis = Diagonale
export function summeParallelogramm(a, b) {
  const da = verschiebung(a), db = verschiebung(b);
  const hilfen = [];
  const b1 = gleich(a.von, b.von) ? null : repraesentant(a.von, db);
  if (b1) hilfen.push(b1);
  const kopfB = plus(a.von, db);
  hilfen.push(repraesentant(kopfB, da), repraesentant(a.bis, db));
  return { hilfen, gegenseiten: b1 ? [1, 2] : [0, 1], ergebnis: { von: a.von.slice(), bis: plus(a.bis, db) } };
}

/// Differenz a − b: bei gemeinsamem Fuß vom Kopf von b zum Kopf von a, sonst −b' am Kopf von a
export function differenz(a, b) {
  const da = verschiebung(a), db = verschiebung(b);
  if (gleich(a.von, b.von)) return { hilfen: [], ergebnis: { von: b.bis.slice(), bis: a.bis.slice() } };
  const gegen = repraesentant(a.bis, mal(-1, db));
  return { hilfen: [gegen], ergebnis: { von: a.von.slice(), bis: plus(a.von, minus(da, db)) } };
}

/// Resultierende mehrerer Vektoren als Kette Kopf an Fuß ab dem Fuß des ersten
export function resultierende(liste) {
  if (!liste.length) return null;
  const hilfen = [];
  let p = liste[0].bis.slice();
  for (let i = 1; i < liste.length; i++) {
    const r = repraesentant(p, verschiebung(liste[i]));
    hilfen.push(r);
    p = r.bis;
  }
  return { hilfen, ergebnis: { von: liste[0].von.slice(), bis: p.slice() } };
}

/// Zwischenstand der Animation „b wandert an den Kopf von a“ (t = 0 … 1, sanft beschleunigt)
export function zwischenstand(start, ziel, t) {
  const s = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  return [start[0] + (ziel[0] - start[0]) * s, start[1] + (ziel[1] - start[1]) * s];
}

/// Versatz für einen neuen Repräsentanten neben o: zwei Einheiten senkrecht zum Vektor (links), auf das Raster
/// gerundet (bei Rasterkoordinaten bleiben dann alle Werte exakt)
export function versatzDaneben(o, einheit = 10, schritte = 2) {
  const d = verschiebung(o);
  const l = Math.hypot(d[0], d[1]);
  if (!(l > 0)) return [schritte * einheit, 0];
  const n = [d[1] / l, -d[0] / l];
  const x = Math.round(n[0] * schritte) * einheit, y = Math.round(n[1] * schritte) * einheit;
  return x === 0 && y === 0 ? [0, -schritte * einheit] : [ohneMinusNull(x), ohneMinusNull(y)];
}

// ---------- Namen ----------

/// nächster freier Name auf der Seite: a, b, c … (bei Kräften F_1, F_2 …)
export function naechsterName(objekte, kraft = false) {
  const belegt = new Set();
  for (const o of objekte || []) if ((o.typ === 'vektor' || o.typ === 'zeiger') && o.name) belegt.add(o.name);
  if (kraft) {
    for (let i = 1; ; i++) if (!belegt.has('F_' + i)) return 'F_' + i;
  }
  for (const c of NAMEN) if (!belegt.has(c)) return c;
  for (let i = 1; ; i++) if (!belegt.has('a_' + i)) return 'a_' + i;
}

/// zerlegt einen Namen in Stücke zum Setzen: [{ text, pfeil, index? }]. Jede Buchstabenfolge bekommt einen Pfeil
/// (a → a⃗, AB → Pfeil über AB), ein Index mit „_“ hängt daran (F_1, F_R); Zahlen, Rechenzeichen und Leerzeichen
/// bleiben ohne Pfeil („2a+b“ → 2·a⃗ + b⃗). Rechenzeichen werden typografisch gesetzt (− statt -).
export function zerlegeName(name) {
  const s = String(name || '');
  const erg = [];
  let i = 0;
  const buchstabe = (c) => /[A-Za-zÄÖÜäöüßα-ωΑ-Ω]/.test(c);
  while (i < s.length) {
    const c = s[i];
    if (buchstabe(c)) {
      let j = i;
      while (j < s.length && buchstabe(s[j])) j++;
      const stueck = { text: s.slice(i, j), pfeil: true };
      if (s[j] === '_') {
        let e = j + 1;
        if (s[e] === '{') { const z = s.indexOf('}', e); e = z < 0 ? s.length : z; stueck.index = s.slice(j + 2, e); j = Math.min(s.length, e + 1); } else {
          while (e < s.length && /[A-Za-z0-9]/.test(s[e])) e++;
          stueck.index = s.slice(j + 1, e);
          j = e;
        }
      }
      erg.push(stueck);
      i = j;
    } else {
      let j = i;
      while (j < s.length && !buchstabe(s[j])) j++;
      const t = s.slice(i, j).replace(/-/g, '−').replace(/\*/g, '·');
      erg.push({ text: t, pfeil: false });
      i = j;
    }
  }
  return erg;
}

/// Name als LaTeX für eine Formel: „F_R“ → \vec{F}_{R}, „2a-b“ → 2\vec{a}-\vec{b}, „AB“ → \overrightarrow{AB}
export function nameLatex(name) {
  return zerlegeName(name).map((st) => {
    if (!st.pfeil) return st.text.replace(/−/g, '-').replace(/·/g, '\\cdot ');
    const kern = st.text.length > 1 ? `\\overrightarrow{${st.text}}` : `\\vec{${st.text}}`;
    return st.index ? `${kern}_{${st.index}}` : kern;
  }).join('');
}

/// Name eines Ergebnisses: Summe „a+b“, Differenz „a-b“, Gegenvektor „-a“, Vielfaches „2a“, Linearkombination
/// „2a+3b“; zahlText formatiert die Faktoren (Dezimalkomma je Sprache)
export function ergebnisName(art, namen, faktoren = [], zahlText = String) {
  const n = namen.map((x) => (zerlegeName(x).filter((s) => s.pfeil).length > 1 ? `(${x})` : x));
  const faktor = (k, name, erster) => {
    if (k === 1) return (erster ? '' : '+') + name;
    if (k === -1) return '-' + name;
    const z = zahlText(Math.abs(k));
    return (k < 0 ? '-' : erster ? '' : '+') + z + name;
  };
  switch (art) {
    case 'summe': return n.join('+');
    case 'differenz': return `${n[0]}-${n[1]}`;
    case 'gegen': return '-' + n[0];
    case 'vielfach': return faktor(faktoren[0], n[0], true);
    case 'linear': return n.map((x, i) => faktor(faktoren[i], x, i === 0)).join('');
    default: return n[0] || '';
  }
}
