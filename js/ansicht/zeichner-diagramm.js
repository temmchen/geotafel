// zeichner-diagramm.js – Darstellung des Typs Diagramm (Weltkoordinaten in mm, nur Pfad-, Text- und
// Transformationsbefehle des Canvas – dieselbe Funktion zeichnet Bildschirm, Miniatur und PDF).
// Achsen nach DIN 461: Pfeil am Achsenende, Formelzeichen kursiv, Einheit aufrecht, „u in V“ am Pfeil oder die
// Einheit zwischen den beiden letzten Zahlen der Teilung. Kurven werden auf die Achsenfläche beschnitten.
//   zeichneDiagramm(ctx, o, u)
//   zeichneLaeufe(ctx, laeufe, x, y, groesse, ausrichtung, rand?) → Breite (mm); auch für die Ablesehilfe
import { registriereZeichner } from './zeichner.js';
import { tafel } from './stile.js';
import { schreibeZeile, zeichneFormel } from './zeichner-text.js';
import { zeichneSpitze } from './zeichner-pfeile.js';
import { textBreite, zerlegeFormel, formelBreite, INDEX_FAKTOR } from '../kern/beschriftung.js';
import { sprache, t } from '../i18n.js';
import {
  abbildung, teilungsTexte, teilstriche, achsenText, symbolLaeufe, kurven, quellenFarbe, quellenName, regression,
  gleichungText, gueltig, automatischeMarken, massPfeile, hilfsPunkte, bezugsLinien, flaechenWert, impulsSpuren,
  saeulen, kreisStuecke, zahlText, SCHRIFT, xArt,
} from '../kern/diagramm.js';

const PFEIL = 5;            // mm, Verlängerung der Achse über die Fläche hinaus
const SPITZE = 2.6;         // mm
const STRICH = 1.2;         // mm, Teilstrich
const KURVE = 0.6;          // mm, Kurvenstärke
const TITEL = 4.2;          // mm, Schrift der Achsenbeschriftung

// MARK: Text

/// Breite von Läufen [{ text, kursiv, lage }] in mm
export function laeufeBreite(laeufe, groesse) {
  let b = 0;
  for (const l of laeufe) b += textBreite(l.text, l.lage === 'normal' ? groesse : groesse * INDEX_FAKTOR, false, l.kursiv);
  return b;
}

/// schreibt Läufe; ausrichtung 'links' | 'mitte' | 'rechts', y = Mitte der Zeile; rand: Farbe eines Lichthofs
export function zeichneLaeufe(ctx, laeufe, x, y, groesse, ausrichtung = 'links', rand = null) {
  const b = laeufeBreite(laeufe, groesse);
  let px = ausrichtung === 'mitte' ? x - b / 2 : ausrichtung === 'rechts' ? x - b : x;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const l of laeufe) {
    const klein = l.lage !== 'normal';
    const g = klein ? groesse * INDEX_FAKTOR : groesse;
    const py = l.lage === 'tief' ? y + groesse * 0.3 : l.lage === 'hoch' ? y - groesse * 0.36 : y;
    px += schreibeZeile(ctx, l.text, px, py, g, false, l.kursiv, rand);
  }
  return b;
}

/// schlichter, aufrechter Text
function text(ctx, s, x, y, groesse, ausrichtung = 'mitte', rand = null) {
  return zeichneLaeufe(ctx, [{ text: String(s), kursiv: false, lage: 'normal' }], x, y, groesse, ausrichtung, rand);
}

/// Text im einfachen Formelsatz (Variablen kursiv), linksbündig ab x
function formelLinks(ctx, s, x, y, groesse, rand) {
  const b = formelBreite(zerlegeFormel(s, { komma: sprache() !== 'en' }), groesse);
  zeichneFormel(ctx, s, x + b / 2, y, groesse, { rand });
  return b;
}

function linie(ctx, x0, y0, x1, y1) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

// MARK: Zwischenspeicher der Markierungen (Kurvenanalyse nicht bei jedem Bild)

const markenSpeicher = new Map();
function markenVon(o) {
  const auto = o.markierungen && o.markierungen.auto;
  if (!auto || !(auto.max || auto.min || auto.null || auto.schnitt)) return [];
  const schluessel = JSON.stringify([o.achsen, o.quellen, auto]);
  let m = markenSpeicher.get(schluessel);
  if (!m) {
    m = automatischeMarken(o, auto);
    if (markenSpeicher.size > 100) markenSpeicher.clear();
    markenSpeicher.set(schluessel, m);
  }
  return m;
}

// MARK: Achsen und Gitter

function zeichneGitter(ctx, ab, o, u) {
  const ax = o.achsen.x, ay = o.achsen.y;
  ctx.save();
  ctx.strokeStyle = u.farbe('grau');
  ctx.globalAlpha *= 0.45;
  ctx.lineWidth = 0.15;
  ctx.setLineDash([]);
  for (const w of teilstriche(ax)) { const [x] = ab.zuMm(w, ay.von); linie(ctx, x, ab.y0, x, ab.y1); }
  for (const w of teilstriche(ay)) { const [, y] = ab.zuMm(ax.von, w); linie(ctx, ab.x0, y, ab.x1, y); }
  ctx.restore();
}

let titelKaesten = [];      // Kästen der Achsenbeschriftungen des gerade gezeichneten Diagramms (Hindernisse)

/// Achse mit Pfeil, Teilung und Beschriftung; seite: 'x' | 'y' | 'y2'
function zeichneAchse(ctx, ab, o, u, seite, rand, mitNull, meiden = null) {
  const sp = sprache();
  const a = seite === 'x' ? o.achsen.x : seite === 'y2' ? o.achsen.y2 : o.achsen.y;
  const texte = teilungsTexte(a, sp);
  const at = achsenText(a, sp);
  const zwischen = a.stil === 'zwischen' && at.einheit;
  ctx.setLineDash([]);
  if (seite === 'x') {
    const y = ab.xAchseY;
    linie(ctx, ab.x0, y, ab.x1 + PFEIL, y);
    zeichneSpitze(ctx, ab.x1 + PFEIL, y, 0, SPITZE);
    const unten = y + SCHRIFT * 0.95;
    let letzte = [];
    for (const { wert, text: s } of texte) {
      const [x] = ab.zuMm(wert, 0);
      linie(ctx, x, y - STRICH / 2, x, y + STRICH / 2);
      if (!mitNull && wert === 0 && Math.abs(x - ab.yAchseX) < 0.01) continue;
      // unter einer rechten Achse stünde der letzte Wert auf deren Linie: links daneben setzen
      if (o.achsen.y2 && Math.abs(x - ab.x1) < 0.01) text(ctx, s, x - 0.9, unten, SCHRIFT, 'rechts', rand);
      else text(ctx, s, x, unten, SCHRIFT, 'mitte', rand);
      letzte.push(x);
    }
    letzte = letzte.slice(-2);
    // Formelzeichen (und „in V“) über dem Pfeil, rechtsbündig an der Spitze
    // mit rechter Achse links von ihr (sonst läge der Text auf der Achse und ihren Werten)
    // und liegt die x-Achse mitten in der Fläche, unter die Fläche (dort kreuzt keine Kurve, keine Legende)
    const titel = zwischen ? at.symbol : at.ganz;
    const tb = laeufeBreite(titel, TITEL), tx = o.achsen.y2 ? ab.x1 - 2 : ab.x1 + PFEIL, ty = y - TITEL * 0.85;
    const tk = [tx - tb - 0.5, ty - TITEL * 0.6, tx + 0.5, ty + TITEL * 0.6];
    const gestoert = meiden && y < ab.y1 - TITEL * 2 && (meiden.kaesten.some((q) => schneidet(tk, q)) || meiden.punkte.some((p) => p[0] > tk[0] && p[0] < tk[2] && p[1] > tk[1] && p[1] < tk[3]));
    const unterFlaeche = (gestoert || o.achsen.y2) && y < ab.y1 - TITEL * 2;
    titelKaesten.push(unterFlaeche ? [ab.x1 - 1 - tb - 0.5, ab.y1 + TITEL * 0.3, ab.x1 - 0.5, ab.y1 + TITEL * 1.6] : tk);
    if (unterFlaeche) zeichneLaeufe(ctx, zwischen ? at.symbol : at.ganz, ab.x1 - 1, ab.y1 + TITEL * 0.95, TITEL, 'rechts', rand);
    else zeichneLaeufe(ctx, zwischen ? at.symbol : at.ganz, o.achsen.y2 ? ab.x1 - 2 : ab.x1 + PFEIL, y - TITEL * 0.85, TITEL, 'rechts', rand);
    if (zwischen && letzte.length === 2) text(ctx, at.einheit, (letzte[0] + letzte[1]) / 2, unten, SCHRIFT, 'mitte', rand);
    return;
  }
  const rechts = seite === 'y2';
  const x = rechts ? ab.x1 : ab.yAchseX;
  linie(ctx, x, ab.y1, x, ab.y0 - PFEIL);
  zeichneSpitze(ctx, x, ab.y0 - PFEIL, -Math.PI / 2, SPITZE);
  let letzte = [];
  for (const { wert, text: s } of texte) {
    const [, y] = ab.zuMm(0, wert, seite === 'y2' ? 'y2' : 'y');
    linie(ctx, x - STRICH / 2, y, x + STRICH / 2, y);
    if (!mitNull && wert === 0 && !rechts && Math.abs(y - ab.xAchseY) < 0.01) continue;
    // auf Höhe der x-Achse läuft deren Pfeil durch: den Wert der rechten Achse darunter setzen
    if (rechts) text(ctx, s, x + STRICH, Math.abs(y - ab.xAchseY) < 0.01 ? y + SCHRIFT * 0.85 : y, SCHRIFT, 'links', rand);
    else text(ctx, s, x - STRICH, y, SCHRIFT, 'rechts', rand);
    letzte.push(y);
  }
  letzte = letzte.slice(-2);
  const ty = ab.y0 - PFEIL;
  { const tb = laeufeBreite(zwischen ? at.symbol : at.ganz, TITEL); titelKaesten.push(rechts ? [x - 2.5 - tb, ty - TITEL * 0.6, x - 1.5, ty + TITEL * 0.6] : [x + 1.5, ty - TITEL * 0.6, x + 2.5 + tb, ty + TITEL * 0.6]); }
  if (rechts) zeichneLaeufe(ctx, zwischen ? at.symbol : at.ganz, x - 2, ty, TITEL, 'rechts', rand);
  else zeichneLaeufe(ctx, zwischen ? at.symbol : at.ganz, x + 2, ty, TITEL, 'links', rand);
  if (zwischen && letzte.length === 2) {
    const ym = (letzte[0] + letzte[1]) / 2;
    if (rechts) text(ctx, at.einheit, x + STRICH, ym, SCHRIFT, 'links', rand);
    else text(ctx, at.einheit, x - STRICH, ym, SCHRIFT, 'rechts', rand);
  }
}

// MARK: Kurven

function zeichneKurve(ctx, ab, f, achse, n) {
  const ax = ab.ax;
  const hoehe = ab.y1 - ab.y0;
  ctx.beginPath();
  let offen = false;
  for (let i = 0; i <= n; i++) {
    const tt = i / n;
    const xw = ax.log ? Math.exp(Math.log(ax.von) + tt * (Math.log(ax.bis) - Math.log(ax.von))) : ax.von + tt * (ax.bis - ax.von);
    const y = f(xw);
    if (!Number.isFinite(y)) { offen = false; continue; }
    const [mx, my] = ab.zuMm(xw, y, achse);
    if (!Number.isFinite(my) || my < ab.y0 - 10 * hoehe || my > ab.y1 + 10 * hoehe) { offen = false; continue; }
    if (offen) ctx.lineTo(mx, my); else { ctx.moveTo(mx, my); offen = true; }
  }
  ctx.stroke();
}

function zeichneWerte(ctx, ab, q, achse) {
  const p = (q.punkte || []).filter((w) => Number.isFinite(w[0]) && Number.isFinite(w[1]));
  const art = q.darstellung || 'punkte';
  if (art === 'linie' || art === 'beides') {
    const s = p.slice().sort((a, b) => a[0] - b[0]);
    ctx.beginPath();
    s.forEach((w, i) => { const [x, y] = ab.zuMm(w[0], w[1], achse); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.stroke();
  }
  if (art === 'punkte' || art === 'beides') {
    const r = 0.75;
    ctx.save();
    ctx.setLineDash([]);
    ctx.lineWidth = 0.35;
    for (const w of p) {
      const [x, y] = ab.zuMm(w[0], w[1], achse);
      // Kreuz (×) wie im Messprotokoll
      linie(ctx, x - r, y - r, x + r, y + r);
      linie(ctx, x - r, y + r, x + r, y - r);
    }
    ctx.restore();
  }
}

// MARK: Markierungen

const MARKE = { max: 'diagramm.marke.max', min: 'diagramm.marke.min', null: 'diagramm.marke.null', schnitt: 'diagramm.marke.schnitt' };

function punktMarke(ctx, x, y, r = 0.9) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function zeichneMarken(ctx, ab, o, u, rand, platz) {
  const sp = sprache();
  const zx = (v) => gueltig(v, 3, sp), zy = (v) => gueltig(v, 3, sp);
  const marken = markenVon(o);
  const zaehler = {};
  for (const m of marken) {
    const [x, y] = ab.zuMm(m.x, m.y, m.achse);
    if (x < ab.x0 - 0.1 || x > ab.x1 + 0.1 || y < ab.y0 - 0.1 || y > ab.y1 + 0.1) continue;
    ctx.fillStyle = u.farbe(quellenFarbe(o, m.quelle));
    punktMarke(ctx, x, y);
    zaehler[m.art] = (zaehler[m.art] || 0) + 1;
    const s = `${t(MARKE[m.art])}(${zx(m.x)} | ${zy(m.y)})`;
    const d = m.art !== 'min' ? -3.2 : 3.2;
    platz.setze([s], [[x, y + d, 'mitte'], [x, y - d, 'mitte'], [x + 2, y + d, 'links'], [x - 2, y + d, 'rechts'], [x + 2, y - d, 'links'], [x - 2, y - d, 'rechts'], [x + 2.2, y, 'links'], [x - 2.2, y, 'rechts'], [x, y + 2 * d, 'mitte'], [x, y - 2 * d, 'mitte']], SCHRIFT * 0.85);
  }
  // Hilfspunkte mit Hilfslinien zu den Achsen
  for (const p of hilfsPunkte(o)) {
    const [x, y] = ab.zuMm(p.x, p.y, p.achse);
    const farbe = p.quelle !== undefined ? u.farbe(quellenFarbe(o, p.quelle)) : u.farbe((o.stil && o.stil.farbe) || 'tinte');
    if (p.hilfslinien) {
      ctx.save();
      ctx.strokeStyle = farbe;
      ctx.lineWidth = 0.25;
      ctx.setLineDash([1.2, 1]);
      linie(ctx, x, y, x, ab.xAchseY);
      linie(ctx, x, y, p.achse === 'y2' ? ab.x1 : ab.yAchseX, y);
      ctx.restore();
      ctx.fillStyle = farbe;
      text(ctx, zx(p.x), x, ab.xAchseY + SCHRIFT * 0.95, SCHRIFT * 0.85, 'mitte', rand);
      text(ctx, zy(p.y), (p.achse === 'y2' ? ab.x1 + 1.5 : ab.yAchseX - 1.5), y, SCHRIFT * 0.85, p.achse === 'y2' ? 'links' : 'rechts', rand);
    }
    ctx.fillStyle = farbe;
    punktMarke(ctx, x, y, 1);
    if (p.text) platz.setze([p.text], [[x + 1.6, y - 2.4, 'links'], [x - 1.6, y - 2.4, 'rechts'], [x + 1.6, y + 2.6, 'links'], [x - 1.6, y + 2.6, 'rechts'], [x, y - 3.4, 'mitte'], [x, y + 3.4, 'mitte']]);
  }
}

function zeichneBezugsLinien(ctx, ab, o, u, rand, platz = null) {
  for (const l of bezugsLinien(o)) {
    const [, y] = ab.zuMm(ab.ax.von, l.y, l.achse);
    if (y < ab.y0 || y > ab.y1) continue;
    if (platz) {
      // Text an der Linie: frei von Kurven, Legende und anderen Texten (bevorzugt rechts über der Linie)
      if (!l.text) continue;
      ctx.fillStyle = u.farbe(l.farbe);
      const k = [];
      for (const dy of [-3, 3]) { k.push([ab.x1 - 1.5, y + dy, 'rechts']); for (const tt of [0.85, 0.7, 0.55, 0.4, 0.25, 0.1]) k.push([ab.x0 + (ab.x1 - ab.x0) * tt, y + dy, 'mitte']); k.push([ab.x0 + 1.5, y + dy, 'links']); }
      platz.setze([l.text], k);
      continue;
    }
    ctx.strokeStyle = u.farbe(l.farbe);
    ctx.lineWidth = 0.3;
    ctx.setLineDash([2, 1.2]);
    linie(ctx, ab.x0, y, ab.x1, y);
    ctx.restore();
  }
}

/// Platzierer für freie Texte im Diagramm: sucht für jeden Text die Stelle, an der er weder eine Kurve noch
/// Achsenwerte, Legende, Maßlinien, Markierungspunkte oder einen anderen Text berührt
function platzierer(ctx, ab, o, rand, belegt = []) {
  const hinder = gleichungsHindernisse(ab, o);
  const komma = { komma: sprache() !== 'en' };
  const achsenWerte = [
    [ab.x0 - 1, ab.xAchseY + SCHRIFT * 0.3, ab.x1 + PFEIL, ab.xAchseY + SCHRIFT * 1.6],          // Zahlen unter der x-Achse
    [ab.yAchseX - 12, ab.y0, ab.yAchseX + 0.6, ab.y1 + 2],                                          // Zahlen links der y-Achse
    [ab.x0, ab.xAchseY - 0.5, ab.x1 + PFEIL, ab.xAchseY + 0.5],                                     // die x-Achse selbst
  ];
  if (o.achsen.y2) achsenWerte.push([ab.x1 - 0.6, ab.y0, ab.x1 + 12, ab.y1 + 2]);
  const linien = [];
  const setze = (zeilen, kandidaten, groesse = SCHRIFT) => {
    let v = versuche(zeilen, kandidaten, groesse);
    // zwei Zeilen finden zwischen den Kurven keinen Platz: als eine Zeile (passt in den Rand unter der Fläche)
    if (v.best.wert >= 3 && zeilen.length > 1) {
      const eine = versuche([zeilen.join(';  ')], kandidaten, groesse);
      if (eine.best.wert < v.best.wert) v = eine;
    }
    belegt.push(v.best.k);
    v.zeilen.forEach((z, i) => formelLinks(ctx, z, v.best.x0, v.best.y + i * v.zeilenH, groesse, rand));
  };
  const versuche = (zeilen, kandidaten, groesse) => {
    const zeilenH = groesse * 1.15;
    const b = Math.max(...zeilen.map((z) => formelBreite(zerlegeFormel(z, komma), groesse)));
    const h = zeilen.length * zeilenH;
    let best = null;
    const pruefe = (x0, y, grund) => {
      const k = [x0 - 0.8, y - zeilenH / 2 - 0.3, x0 + b + 0.8, y - zeilenH / 2 + h + 0.3];
      let wert = grund;
      for (const q of hinder) if (q[0] > k[0] - 0.9 && q[0] < k[2] + 0.9 && q[1] > k[1] - 0.9 && q[1] < k[3] + 0.9) wert += 3;
      for (const q of belegt) if (schneidet(k, q)) wert += 1000;
      for (const q of achsenWerte) if (schneidet(k, q)) wert += 1000;
      for (const [lx0, ly0, lx1, ly1] of linien) if (schneidet(k, [Math.min(lx0, lx1) - 0.3, Math.min(ly0, ly1) - 0.3, Math.max(lx0, lx1) + 0.3, Math.max(ly0, ly1) + 0.3])) wert += 1000;
      if (k[0] < ab.x0 - 14 || k[2] > ab.x1 + 14 || k[1] < ab.y0 - 8 || k[3] > ab.y1 + 9) wert += 5000;
      if (!best || wert < best.wert) best = { wert, x0, y, k };
    };
    kandidaten.forEach(([x, y, ausr], i) => pruefe(ausr === 'mitte' ? x - b / 2 : ausr === 'rechts' ? x - b : x, y, i * 0.01));
    // keine freie Stelle am Bezugspunkt: die nächste freie Stelle in der Fläche (zwischen den Kurven) suchen
    if (best.wert >= 3) {
      const [ax0, ay0, a0] = kandidaten[0];
      const cx = a0 === 'mitte' ? ax0 - b / 2 : a0 === 'rechts' ? ax0 - b : ax0;
      // in der Fläche und im Rand darunter (dort läuft keine Kurve)
      for (let y = ab.y0 + zeilenH; y <= ab.y1 + 8.6 - h + zeilenH / 2; y += 1.2) {
        if (y - zeilenH / 2 < ab.y1 + 0.8 && y - zeilenH / 2 + h > ab.y1 - 0.8) continue;      // nicht auf dem Flächenrand
        for (let x = ab.x0 + 1.5; x <= ab.x1 - b - 1.5; x += 1.5) pruefe(x, y, 1 + Math.hypot(x - cx, y - ay0) * 0.03);
      }
    }
    return { best, zeilen, zeilenH };
  };
  return { setze, hinder, belegt, linien };
}

function zeichneMasse(ctx, ab, o, u, rand, platz) {
  const zeilenH = SCHRIFT * 1.15;
  const setze = (zeilen, kandidaten) => platz.setze(zeilen, kandidaten);
  const farbe = u.farbe((o.stil && o.stil.farbe) || 'tinte');
  // φ/Δt: unter der Zeile der Achsenwerte zwischen den Nulldurchgängen (nicht auf den Zahlen)
  const zahlenX = teilungsTexte(o.achsen.x, sprache()).map((tt) => ab.zuMm(tt.wert, 0)[0]);
  const lageVon = (m) => {
    let [x0, y0] = ab.zuMm(m.von[0], m.von[1], m.achse);
    let [x1, y1] = ab.zuMm(m.bis[0], m.bis[1], m.achse);
    // senkrechter Pfeil über die x-Achse hinweg: nicht durch eine Achsenzahl, sondern knapp daneben
    if (Math.abs(x1 - x0) < 0.01 && Math.min(y0, y1) < ab.xAchseY && Math.max(y0, y1) > ab.xAchseY + SCHRIFT * 0.3 && zahlenX.some((zx) => Math.abs(zx - x0) < 4.5)) {
      const zx = zahlenX.find((q) => Math.abs(q - x0) < 4.5);
      const neu = zx + 5.2 <= ab.x1 ? zx + 5.2 : zx - 5.2;
      x0 = neu; x1 = neu;
    }
    if (m.art === 'phi') { const ab2 = SCHRIFT * 1.75 + 1.2; y0 += ab2; y1 += ab2; }
    return [x0, y0, x1, y1];
  };
  const pfeile = massPfeile(o, sprache());
  // alle Maßlinien samt Hilfslinien sind Hindernisse für jeden Maßtext
  const alleLinien = [];
  for (const m of pfeile) {
    const [x0, y0, x1, y1] = lageVon(m);
    if (Math.hypot(x1 - x0, y1 - y0) < 0.5) continue;
    alleLinien.push([x0, y0, x1, y1]);
    if (Math.abs(y1 - y0) < 0.01) alleLinien.push([x0, y0, x0, ab.xAchseY], [x1, y1, x1, ab.xAchseY]);
  }
  platz.linien.push(...alleLinien);
  for (const m of pfeile) {
    const [x0, y0, x1, y1] = lageVon(m);
    if (Math.hypot(x1 - x0, y1 - y0) < 0.5) continue;
    const unter = m.art === 'phi';
    ctx.save();
    ctx.strokeStyle = farbe;
    ctx.fillStyle = farbe;
    ctx.lineWidth = 0.3;
    ctx.setLineDash([]);
    linie(ctx, x0, y0, x1, y1);
    const w = Math.atan2(y1 - y0, x1 - x0);
    zeichneSpitze(ctx, x1, y1, w, 2);
    zeichneSpitze(ctx, x0, y0, w + Math.PI, 2);
    // Maßhilfslinien bis zur x-Achse bei waagerechten Pfeilen
    if (Math.abs(y1 - y0) < 0.01) {
      ctx.lineWidth = 0.2;
      ctx.setLineDash([0.8, 0.8]);
      // unter der Achse: die Zeile der Achsenwerte aussparen (die Hilfslinie liefe sonst durch eine Zahl)
      for (const [hx, hy] of [[x0, y0], [x1, y1]]) {
        const oben = ab.xAchseY + SCHRIFT * 0.35, unten = ab.xAchseY + SCHRIFT * 1.6;
        if (hy - 1.5 > unten) { linie(ctx, hx, hy - 1.5, hx, unten); linie(ctx, hx, oben, hx, ab.xAchseY); }
        else linie(ctx, hx, hy - 1.5, hx, ab.xAchseY);
      }
    }
    ctx.restore();
    ctx.fillStyle = farbe;
    const senkrecht = Math.abs(x1 - x0) < 0.01;
    const kurz = Math.abs(x1 - x0) < 16;
    const n = m.text.length, xl = Math.min(x0, x1), xr = Math.max(x0, x1), xm = (x0 + x1) / 2;
    if (senkrecht) {
      const ym = (y0 + y1) / 2 - (n - 1) * zeilenH / 2;
      setze(m.text, [[x0 + 1.8, ym, 'links'], [x0 - 1.8, ym, 'rechts'], [x0 + 1.5, ym - 8, 'links'], [x0 + 1.5, ym + 8, 'links'], [x0 - 1.5, ym - 8, 'rechts'], [x0 - 1.5, ym + 8, 'rechts']]);
    } else {
      // über und unter der Maßlinie, an mehreren Stellen entlang; bei kurzen Pfeilen auch daneben
      const ueber = y0 - 3 - (n - 1) * zeilenH, drunter = y0 + 3;
      const k = [];
      const reihen = unter ? [drunter, drunter + zeilenH, ueber] : [ueber, drunter, ueber - zeilenH, drunter + zeilenH];
      if (unter && kurz) k.push([xr + 1.8, y0 + 3, 'links'], [xl - 1.8, y0 + 3, 'rechts']);
      for (const yy of reihen) {
        for (const t of [0.5, 0.3, 0.7, 0.15, 0.85]) k.push([xl + (xr - xl) * t, yy, 'mitte']);
        k.push([xr + 1.8, yy, 'links'], [xl - 1.8, yy, 'rechts'], [xl, yy, 'links'], [xr, yy, 'rechts']);
      }
      setze(m.text, k);
    }
  }
}

function zeichneFlaechen(ctx, ab, o, u, rand) {
  const liste = (o.markierungen && o.markierungen.flaechen) || [];
  if (!liste.length) return;
  const alle = kurven(o);
  for (const fl of liste) {
    const k = alle.find((x) => x.i === fl.quelle);
    if (!k) continue;
    const k2 = fl.quelle2 !== undefined ? alle.find((x) => x.i === fl.quelle2) : null;
    const n = 120;
    const oben = [], unten = [];
    for (let i = 0; i <= n; i++) {
      const xw = fl.von + (fl.bis - fl.von) * i / n;
      const y = k.f(xw);
      if (!Number.isFinite(y)) continue;
      oben.push(ab.zuMm(xw, y, k.achse));
      unten.push(ab.zuMm(xw, k2 ? k2.f(xw) : 0, k.achse));
    }
    if (oben.length < 2) continue;
    const farbe = u.farbe(quellenFarbe(o, fl.quelle));
    ctx.save();
    ctx.beginPath();
    oben.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    for (let i = unten.length - 1; i >= 0; i--) ctx.lineTo(unten[i][0], unten[i][1]);
    ctx.closePath();
    ctx.fillStyle = farbe;
    ctx.globalAlpha *= 0.14;
    ctx.fill();
    ctx.globalAlpha /= 0.14;
    ctx.clip();
    // Schraffur 45°
    const xs = oben.map((p) => p[0]), ys = oben.concat(unten).map((p) => p[1]);
    const gx0 = Math.min(...xs), gx1 = Math.max(...xs), gy0 = Math.min(...ys), gy1 = Math.max(...ys);
    ctx.strokeStyle = farbe;
    ctx.lineWidth = 0.22;
    ctx.setLineDash([]);
    ctx.beginPath();
    for (let d = gx0 - (gy1 - gy0); d <= gx1; d += 1.6) { ctx.moveTo(d, gy1); ctx.lineTo(d + (gy1 - gy0), gy0); }
    ctx.stroke();
    ctx.restore();
    // Wert in die Mitte
    const wert = flaechenWert(o, fl);
    const s = `${fl.name || 'A'} = ${gueltig(wert, 3, sprache())}${fl.einheit ? ' ' + fl.einheit : ''}`;
    const mx = (gx0 + gx1) / 2;
    const my = (oben[Math.floor(oben.length / 2)][1] + unten[Math.floor(unten.length / 2)][1]) / 2;
    ctx.fillStyle = farbe;
    zeichneFormel(ctx, s, mx, my, SCHRIFT, { rand });
  }
}

// MARK: Legende

/// Lage der Legende { x, y, b, h, quer, k }: oben rechts, wenn dort keine Kurve läuft; sonst eine andere freie Ecke,
/// sonst als Zeile über der Fläche (zwischen den Achsenbeschriftungen), zuletzt die Stelle mit den wenigsten Treffern
function legendenLage(ab, eintraege, punkte = null, o = null) {
  if (eintraege._lage) return eintraege._lage;
  const g = SCHRIFT;
  const breiten = eintraege.map((e) => formelBreite(zerlegeFormel(e.name, { komma: sprache() !== 'en' }), g));
  const b = Math.max(...breiten) + 9, h = eintraege.length * g * 1.35 + 2;
  const fertig = (x, y, bb = b, hh = h, quer = false) => (eintraege._lage = { x, y, b: bb, h: hh, quer, breiten, k: [x, y, x + bb, y + hh] });
  const std = [ab.x1 - b - 1.5, ab.y0 + 1.5];
  if (!punkte) return fertig(std[0], std[1]);
  const treffer = (x, y) => {
    let z = 0;
    for (const q of punkte) if (q[0] > x - 1 && q[0] < x + b + 1 && q[1] > y - 1 && q[1] < y + h + 1) z++;
    if (ab.xAchseY > y - 1 && ab.xAchseY < y + h + SCHRIFT * 1.7) z += 50;                 // Achse und ihre Zahlen
    if (ab.yAchseX > x - 12 && ab.yAchseX < x + b + 1 && ab.yAchseX > ab.x0 + 0.01) z += 50;
    return z;
  };
  const ecken = [std, [ab.x0 + 2, ab.y0 + 1.5], [ab.x1 - b - 1.5, ab.y1 - h - 1.5], [ab.x0 + 2, ab.y1 - h - 1.5]];
  for (const [x, y] of ecken) if (x >= ab.x0 && y >= ab.y0 && treffer(x, y) === 0) return fertig(x, y);
  // Zeile über der Fläche
  const zeile = breiten.reduce((a, w) => a + w + 9.5, 0) + 1, zh = g * 1.35 + 1;
  const tb = (a) => (a ? laeufeBreite(achsenText(a, sprache()).ganz, TITEL) + 4 : 2);
  const links = ab.yAchseX + tb(o && o.achsen.y), rechts = ab.x1 - (o && o.achsen.y2 ? tb(o.achsen.y2) : 1);
  if (o && zeile <= rechts - links && !o.titel) return fertig((links + rechts - zeile) / 2, ab.y0 - zh - 0.9, zeile, zh, true);
  let best = null;
  for (let y = ab.y0 + 1.5; y <= ab.y1 - h - 1.5; y += 2) for (let x = ab.x0 + 2; x <= ab.x1 - b - 1.5; x += 2) { const z = treffer(x, y); if (!best || z < best.z) best = { z, x, y }; }
  return best ? fertig(best.x, best.y) : fertig(std[0], std[1]);
}

function zeichneLegende(ctx, ab, o, u, rand, eintraege) {
  if (!eintraege.length) return;
  const g = SCHRIFT;
  const L = legendenLage(ab, eintraege);
  const { x, y } = L;
  if (!L.quer) {
    ctx.save();
    ctx.fillStyle = tafel(u.tafel).grund;
    ctx.globalAlpha *= 0.88;
    ctx.fillRect(x, y, L.b, L.h);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = u.farbe('grau');
    ctx.lineWidth = 0.2;
    ctx.setLineDash([]);
    ctx.strokeRect(x, y, L.b, L.h);
    ctx.restore();
  }
  let xq = x;
  eintraege.forEach((e, i) => {
    const yy = L.quer ? y + L.h / 2 : y + 1 + g * 0.68 + i * g * 1.35;
    const xx = L.quer ? xq : x;
    if (L.quer) xq += L.breiten[i] + 9.5;
    ctx.save();
    ctx.strokeStyle = e.farbe;
    ctx.lineWidth = KURVE;
    ctx.setLineDash(e.strich ? [1.6, 1] : []);
    linie(ctx, xx + 1.2, yy, xx + 6.2, yy);
    ctx.restore();
    ctx.fillStyle = u.farbe((o.stil && o.stil.farbe) || 'tinte');
    formelLinks(ctx, e.name, xx + 7.4, yy, g, null);
  });
}

// MARK: Platz für die Gleichungen der Ausgleichskurven

/// Kasten der Legende [x0, y0, x1, y1] (wie zeichneLegende)
function legendenKasten(ab, eintraege) {
  return legendenLage(ab, eintraege).k;
}

/// Punkte (mm), die eine Gleichung nicht verdecken soll: Messpunkte, Kurven und Ausgleichskurven
function gleichungsHindernisse(ab, o) {
  const p = [];
  const n = 160;
  (o.quellen || []).forEach((q) => {
    const achse = q.achse === 'y2' && o.achsen.y2 ? 'y2' : 'y';
    const fs = [];
    if (q.art === 'werte') {
      for (const w of q.punkte || []) if (Number.isFinite(w[0]) && Number.isFinite(w[1])) p.push(ab.zuMm(w[0], w[1], achse));
      if (q.ausgleich) { const r = regression(q.punkte, q.ausgleich); if (r) fs.push(r.f); }
    }
    for (const f of fs) {
      for (let i = 0; i <= n; i++) {
        const xw = ab.ax.log ? Math.exp(Math.log(ab.ax.von) + i / n * (Math.log(ab.ax.bis) - Math.log(ab.ax.von))) : ab.ax.von + i / n * (ab.ax.bis - ab.ax.von);
        const y = f(xw);
        if (Number.isFinite(y)) p.push(ab.zuMm(xw, y, achse));
      }
    }
  });
  for (const k of kurven(o)) {
    for (let i = 0; i <= n; i++) {
      const xw = ab.ax.von + i / n * (ab.ax.bis - ab.ax.von);
      const y = k.f(xw);
      if (Number.isFinite(y)) p.push(ab.zuMm(xw, y, k.achse));
    }
  }
  return p;
}

const schneidet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/// erste freie Stelle für einen Kasten b × h in der Fläche (Ecken zuerst, dann Ränder), sonst null
function freieEcke(ab, b, h, punkte, belegt) {
  const rand = 1.5, luft = 1.2;
  const xs = [ab.x0 + rand + 0.5, ab.x1 - b - rand, (ab.x0 + ab.x1 - b) / 2];
  const ys = [ab.y0 + rand, ab.y1 - h - rand, (ab.y0 + ab.y1 - h) / 2];
  const folge = [[0, 0], [1, 0], [1, 1], [0, 1], [2, 0], [2, 1], [0, 2], [1, 2]];
  for (const [i, j] of folge) {
    const k = [xs[i], ys[j], xs[i] + b, ys[j] + h];
    if (k[0] < ab.x0 || k[2] > ab.x1 || k[1] < ab.y0 || k[3] > ab.y1) continue;
    if (belegt.some((x) => schneidet(k, x))) continue;
    const gross = [k[0] - luft, k[1] - luft, k[2] + luft, k[3] + luft];
    if (punkte.some(([x, y]) => x >= gross[0] && x <= gross[2] && y >= gross[1] && y <= gross[3])) continue;
    // Achsen in der Fläche (vier Quadranten) nicht überdecken
    if (ab.xAchseY > gross[1] && ab.xAchseY < gross[3]) continue;
    if (ab.yAchseX > gross[0] && ab.yAchseX < gross[2]) continue;
    return k;
  }
  return null;
}

// MARK: Sonderformen

function zeichneImpuls(ctx, ab, o, u, rand) {
  const spuren = impulsSpuren(o);
  const tinte = u.farbe((o.stil && o.stil.farbe) || 'tinte');
  const ax = o.achsen.x;
  // Takt-Linien
  if (o.gitter) {
    ctx.save();
    ctx.strokeStyle = u.farbe('grau');
    ctx.globalAlpha *= 0.45;
    ctx.lineWidth = 0.15;
    ctx.setLineDash([0.8, 0.8]);
    for (let i = Math.ceil(ax.von); i <= ax.bis; i++) { const x = ab.x0 + (i - ax.von) / ((ax.bis - ax.von) || 1) * (ab.x1 - ab.x0); linie(ctx, x, ab.y0, x, ab.y1); }
    ctx.restore();
  }
  // Zeitachse unten mit Pfeil
  ctx.strokeStyle = tinte;
  ctx.fillStyle = tinte;
  ctx.lineWidth = 0.35;
  ctx.setLineDash([]);
  linie(ctx, ab.x0, ab.y1, ab.x1 + PFEIL, ab.y1);
  zeichneSpitze(ctx, ab.x1 + PFEIL, ab.y1, 0, SPITZE);
  zeichneLaeufe(ctx, achsenText(ax, sprache()).ganz, ab.x1 + PFEIL, ab.y1 - TITEL * 0.85, TITEL, 'rechts', rand);
  spuren.forEach((s, k) => {
    const farbe = u.farbe(['blau', 'rot', 'gruen', 'orange', 'violett', 'tuerkis'][k % 6]);
    ctx.fillStyle = tinte;
    formelLinks(ctx, s.name, ab.x0 - 13.5, s.y0, SCHRIFT, rand);
    text(ctx, '1', ab.x0 - 1.5, s.hoch, SCHRIFT * 0.75, 'rechts', rand);
    text(ctx, '0', ab.x0 - 1.5, s.tief, SCHRIFT * 0.75, 'rechts', rand);
    ctx.strokeStyle = farbe;
    ctx.lineWidth = KURVE;
    ctx.beginPath();
    s.stufen.forEach(([x0, x1, w], i) => {
      const y = w ? s.hoch : s.tief;
      if (i === 0) ctx.moveTo(x0, y); else ctx.lineTo(x0, y);
      ctx.lineTo(x1, y);
    });
    ctx.stroke();
  });
}

function zeichneSaeulen(ctx, ab, o, u, rand) {
  const tinte = u.farbe((o.stil && o.stil.farbe) || 'tinte');
  const sp = sprache();
  const waag = o.art === 'balken';
  if (o.gitter) {
    ctx.save();
    ctx.strokeStyle = u.farbe('grau');
    ctx.globalAlpha *= 0.45;
    ctx.lineWidth = 0.15;
    for (const w of teilstriche(waag ? o.achsen.x : o.achsen.y)) {
      if (waag) { const [x] = ab.zuMm(w, 0); linie(ctx, x, ab.y0, x, ab.y1); } else { const [, y] = ab.zuMm(0, w); linie(ctx, ab.x0, y, ab.x1, y); }
    }
    ctx.restore();
  }
  for (const s of saeulen(o)) {
    const [x, y, b, h] = s.kasten;
    ctx.save();
    ctx.fillStyle = u.farbe(s.farbe);
    ctx.globalAlpha *= 0.8;
    ctx.fillRect(x, y, b, h);
    ctx.restore();
    ctx.fillStyle = tinte;
    if (waag) {
      text(ctx, gueltig(s.wert, 3, sp), s.mitte[0] + 1.2, s.mitte[1], SCHRIFT * 0.9, 'links', rand);
      text(ctx, s.name, ab.x0 - 1.5, s.mitte[1], SCHRIFT, 'rechts', rand);
    } else {
      text(ctx, gueltig(s.wert, 3, sp), s.mitte[0], s.mitte[1] - 2.2, SCHRIFT * 0.9, 'mitte', rand);
      text(ctx, s.name, s.mitte[0], ab.y1 + SCHRIFT * 0.95, SCHRIFT, 'mitte', rand);
    }
  }
  // Wertachse mit Teilung und Beschriftung; Kategorienachse ohne Teilung
  ctx.strokeStyle = tinte;
  ctx.fillStyle = tinte;
  ctx.lineWidth = 0.35;
  ctx.setLineDash([]);
  if (waag) {
    linie(ctx, ab.x0, ab.y1, ab.x0, ab.y0);
    zeichneAchse(ctx, { ...ab, xAchseY: ab.y1 }, o, u, 'x', rand, true);
  } else {
    linie(ctx, ab.x0, ab.y1, ab.x1, ab.y1);
    zeichneAchse(ctx, { ...ab, yAchseX: ab.x0 }, o, u, 'y', rand, true);
  }
}

function zeichneKreis(ctx, ab, o, u, rand) {
  const k = kreisStuecke(o);
  const tinte = u.farbe((o.stil && o.stil.farbe) || 'tinte');
  const grund = tafel(u.tafel).grund;
  for (const s of k.stuecke) {
    ctx.beginPath();
    ctx.moveTo(k.m[0], k.m[1]);
    ctx.arc(k.m[0], k.m[1], k.r, s.start, s.ende);
    ctx.closePath();
    ctx.save();
    ctx.fillStyle = u.farbe(s.farbe);
    ctx.globalAlpha *= 0.82;
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = grund;
    ctx.lineWidth = 0.5;
    ctx.setLineDash([]);
    ctx.stroke();
    const w = (s.start + s.ende) / 2;
    ctx.fillStyle = tinte;
    text(ctx, zahlText(s.anteil * 100, s.anteil < 0.1 ? 1 : 0, sprache()) + ' %', k.m[0] + Math.cos(w) * k.r * 0.62, k.m[1] + Math.sin(w) * k.r * 0.62, SCHRIFT, 'mitte', grund);
  }
  zeichneLegende(ctx, ab, o, u, rand, k.stuecke.map((s) => ({ name: s.name, farbe: u.farbe(s.farbe) })));
}

// MARK: Ganzes Diagramm

export function zeichneDiagramm(ctx, o, u) {
  if (!o.achsen || !o.achsen.x || !o.achsen.y) return;
  const ab = abbildung(o);
  const rand = tafel(u.tafel).grund;
  const tinte = u.farbe((o.stil && o.stil.farbe) || 'tinte');
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (o.titel) { ctx.fillStyle = tinte; formelLinks(ctx, o.titel, o.x + 1, o.y + 3, TITEL, rand); }
  if (o.art === 'saeulen' || o.art === 'balken') { zeichneSaeulen(ctx, ab, o, u, rand); return; }
  if (o.art === 'kreis') { zeichneKreis(ctx, ab, o, u, rand); return; }
  if ((o.quellen || []).some((q) => q.art === 'impuls')) { zeichneImpuls(ctx, ab, o, u, rand); return; }

  if (o.gitter) zeichneGitter(ctx, ab, o, u);

  // Kurven und Flächen, auf die Achsenfläche beschnitten
  ctx.save();
  ctx.beginPath();
  ctx.rect(ab.x0, ab.y0 - 0.5, ab.x1 - ab.x0, ab.y1 - ab.y0 + 1);
  ctx.clip();
  zeichneFlaechen(ctx, ab, o, u, rand);
  zeichneBezugsLinien(ctx, ab, o, u, rand);
  const n = Math.max(240, Math.min(1400, Math.round((ab.x1 - ab.x0) * 4)));
  const legende = [];
  const sp = sprache();
  const ausgleichTexte = [];
  (o.quellen || []).forEach((q, i) => {
    const farbe = u.farbe(quellenFarbe(o, i));
    const achse = q.achse === 'y2' && o.achsen.y2 ? 'y2' : 'y';
    ctx.strokeStyle = farbe;
    ctx.fillStyle = farbe;
    ctx.lineWidth = KURVE;
    ctx.setLineDash(q.strich ? [1.6, 1] : []);
    if (q.art === 'werte') {
      zeichneWerte(ctx, ab, q, achse);
      if (q.ausgleich) {
        const r = regression(q.punkte, q.ausgleich);
        if (r) {
          ctx.lineWidth = KURVE * 0.8;
          zeichneKurve(ctx, ab, r.f, achse, n);
          const ay = achse === 'y2' ? o.achsen.y2 : o.achsen.y;
          ausgleichTexte.push({ farbe, text: gleichungText(r, ay.formel || 'y', o.achsen.x.formel || 'x', sp), r2: r.r2 });
        }
      }
    } else {
      const k = kurven(o).find((x) => x.i === i);
      if (k) zeichneKurve(ctx, ab, k.f, achse, n);
    }
    if (q.art !== 'impuls') legende.push({ name: quellenName(q, i), farbe, strich: !!q.strich, quelle: i });
  });
  ctx.restore();

  // Achsen
  ctx.strokeStyle = tinte;
  ctx.fillStyle = tinte;
  ctx.lineWidth = 0.35;
  const enthaeltNull = (a) => !a.log && Math.min(a.von, a.bis) <= 0 && Math.max(a.von, a.bis) >= 0;
  const vier = enthaeltNull(o.achsen.x) && enthaeltNull(o.achsen.y) && (ab.yAchseX > ab.x0 + 0.01 || ab.xAchseY < ab.y1 - 0.01);
  titelKaesten = [];
  const mitKasten = (o.legende || 'aus') === 'kasten' && legende.length > 0;
  const punkteAlle = gleichungsHindernisse(ab, o);
  // Bezugslinien und Maßlinien: Hindernisse für die Legende und alle freien Texte
  const hilfsLinien = [];
  for (const l of bezugsLinien(o)) { const [, y] = ab.zuMm(ab.ax.von, l.y, l.achse); if (y >= ab.y0 && y <= ab.y1) hilfsLinien.push([ab.x0, y, ab.x1, y]); }
  const linienPunkte = [];
  const taste = ([x0, y0, x1, y1]) => { for (let i = 0; i <= 40; i++) linienPunkte.push([x0 + (x1 - x0) * i / 40, y0 + (y1 - y0) * i / 40]); };
  hilfsLinien.forEach(taste);
  for (const m of massPfeile(o, sp)) {
    const a = ab.zuMm(m.von[0], m.von[1], m.achse), b = ab.zuMm(m.bis[0], m.bis[1], m.achse);
    const d = m.art === 'phi' ? SCHRIFT * 1.75 + 1.2 : 0;
    taste([a[0], a[1] + d, b[0], b[1] + d]);
  }
  if (mitKasten) legendenLage(ab, legende, punkteAlle.concat(linienPunkte), o);
  zeichneAchse(ctx, ab, o, u, 'x', rand, !vier, { punkte: punkteAlle, kaesten: mitKasten ? [legendenKasten(ab, legende)] : [] });
  ctx.strokeStyle = tinte;
  ctx.fillStyle = tinte;
  zeichneAchse(ctx, ab, o, u, 'y', rand, !vier);
  if (vier) text(ctx, '0', ab.yAchseX - STRICH, ab.xAchseY + SCHRIFT * 0.95, SCHRIFT, 'rechts', rand);
  if (o.achsen.y2) { ctx.strokeStyle = tinte; ctx.fillStyle = tinte; zeichneAchse(ctx, ab, o, u, 'y2', rand, true); }

  const platz = platzierer(ctx, ab, o, rand, mitKasten ? [legendenKasten(ab, legende)] : []);
  platz.belegt.push(...titelKaesten);
  platz.linien.push(...hilfsLinien);
  // Markierungspunkte sind Hindernisse für alle Texte
  for (const m of markenVon(o)) platz.hinder.push(ab.zuMm(m.x, m.y, m.achse));
  for (const hp of hilfsPunkte(o)) platz.hinder.push(ab.zuMm(hp.x, hp.y, hp.achse));
  zeichneMasse(ctx, ab, o, u, rand, platz);
  zeichneBezugsLinien(ctx, ab, o, u, rand, platz);
  zeichneMarken(ctx, ab, o, u, rand, platz);

  // Gleichungen der Ausgleichskurven: freie Ecke der Fläche (keine Messpunkte, Kurven, Legende), sonst unter dem Diagramm
  if (ausgleichTexte.length) {
    const hinder = gleichungsHindernisse(ab, o, legende);
    const belegt = (o.legende || 'aus') === 'kasten' && legende.length ? [legendenKasten(ab, legende)] : [];
    let unten = o.y + o.h + 1;
    ausgleichTexte.forEach((a) => {
      const r2 = 'R^2 = ' + zahlText(a.r2, 4, sp);
      const komma = { komma: sp !== 'en' };
      const b = Math.max(formelBreite(zerlegeFormel(a.text, komma), SCHRIFT), formelBreite(zerlegeFormel(r2, komma), SCHRIFT));
      const h = SCHRIFT * 2.3;
      let kasten = freieEcke(ab, b, h, hinder, belegt);
      if (!kasten) { kasten = [ab.x0, unten, ab.x0 + b, unten + h]; unten += h + 0.6; }
      belegt.push(kasten);
      ctx.fillStyle = a.farbe;
      formelLinks(ctx, a.text, kasten[0], kasten[1] + SCHRIFT * 0.55, SCHRIFT, rand);
      formelLinks(ctx, r2, kasten[0], kasten[1] + SCHRIFT * 1.75, SCHRIFT, rand);
    });
  }

  // Legende oder Namen an den Kurven
  const art = o.legende || 'aus';
  if (art === 'kasten') zeichneLegende(ctx, ab, o, u, rand, legende);
  else if (art === 'kurven') {
    for (const e of legende) {
      const k = kurven(o).find((x) => x.i === e.quelle);
      if (!k) continue;
      const xw = o.achsen.x.von + (o.achsen.x.bis - o.achsen.x.von) * 0.92;
      const yw = k.f(xw);
      if (!Number.isFinite(yw)) continue;
      const [x, y] = ab.zuMm(xw, yw, k.achse);
      if (y < ab.y0 || y > ab.y1) continue;
      ctx.fillStyle = e.farbe;
      formelLinks(ctx, e.name, x, y - 2.6, SCHRIFT, rand);
    }
  }
}

/// Text einer Ablesung „x = 90° · y = 325 V“ (für die Ablesehilfe)
export function ableseText(o, a) {
  const sp = sprache();
  const ax = o.achsen.x, ay = a.achse === 'y2' ? o.achsen.y2 : o.achsen.y;
  const xa = xArt(ax);
  const ex = ax.einheit ? (xa.art === 'grad' ? '°' : ' ' + ax.einheit) : '';
  const ey = ay.einheit ? ' ' + ay.einheit : '';
  return {
    x: [...symbolLaeufe(ax.formel || 'x'), { text: ' = ' + gueltig(a.x, 4, sp) + ex, kursiv: false, lage: 'normal' }],
    y: [...symbolLaeufe(ay.formel || 'y'), { text: ' = ' + gueltig(a.y, 4, sp) + ey, kursiv: false, lage: 'normal' }],
  };
}

registriereZeichner('diagramm', zeichneDiagramm);
