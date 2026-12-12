// zeichner-vektor.js – Darstellung des Typs Vektor: Schaft, Pfeilspitze (Stile pfeil, offen, groß), Name mit Pfeil
// darüber (a⃗, Pfeil über AB, F⃗₁) und die einzeln zuschaltbaren Anzeigen Spaltenvektor, Betrag, Richtungswinkel,
// Komponenten (gestrichelt mit a_x, a_y) und Ortsvektor (Repräsentant am Ursprung, gestrichelt).
//   zeichneVektor(ctx, o, u)                 – auch für die Vorschau der Werkzeuge
//   zeichneName(ctx, name, x, y, groesse, rand) – Name mit Pfeil, Mitte in (x|y); liefert die Breite (mm)
//   nameBreite(name, groesse)                – Breite des Namens (mm)
import { registriereZeichner } from './zeichner.js';
import { strichmuster, tafel } from './stile.js';
import { zeichneSpitze } from './zeichner-pfeile.js';
import { schreibeZeile, istVerborgen } from './zeichner-text.js';
import { textBreite } from '../kern/beschriftung.js';
import { spitzenGroesse } from '../modell/typen-pfeil.js';
import { komponenten, betrag, richtung, verschiebung, zerlegeName } from '../kern/vektor.js';
import { zahl } from '../kern/zahlformat.js';

export const NAME_GROESSE = 4.6;      // mm
const INDEX = 0.68;                    // Größe eines Index relativ zur Schrift
const WERT_GROESSE = 3.6;              // mm: Komponenten, Betrag, Winkel

const wert = (v) => zahl(v, 2, { kuerzen: true });
const mitEinheitText = (v, o) => wert(v) + (o.massstab && o.massstab.einheit ? ' ' + o.massstab.einheit : '');

/// Stücke des Namens mit Breiten
function stuecke(name, g) {
  return zerlegeName(name).map((s) => {
    const b = textBreite(s.text, g, false, s.pfeil);
    const bi = s.index ? textBreite(s.index, g * INDEX, false, false) : 0;
    return { ...s, b, bi };
  });
}

export function nameBreite(name, g = NAME_GROESSE) {
  return stuecke(name, g).reduce((a, s) => a + s.b + s.bi + (s.pfeil ? g * 0.05 : 0), 0);
}

/// Name mit Pfeil über jeder Buchstabenfolge, Mitte in (x|y); rand = Farbe eines Lichthofs
export function zeichneName(ctx, name, x, y, g = NAME_GROESSE, rand = null) {
  const liste = stuecke(name, g);
  const breite = nameBreite(name, g);
  let px = x - breite / 2;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const s of liste) {
    schreibeZeile(ctx, s.text, px, y, g, false, s.pfeil, rand);
    if (s.pfeil) {
      // Pfeil über den Buchstaben
      const y0 = y - g * 0.66, x0 = px + g * 0.08, x1 = px + s.b + g * 0.02;
      const h = g * 0.16;
      ctx.save();
      ctx.lineWidth = Math.max(0.18, g * 0.065);
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineCap = 'round';
      ctx.setLineDash([]);
      if (rand) {
        ctx.save();
        ctx.strokeStyle = rand;
        ctx.lineWidth = g * 0.22;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.moveTo(x0, y0); ctx.lineTo(x1, y0);
      ctx.moveTo(x1 - h * 1.3, y0 - h); ctx.lineTo(x1, y0); ctx.lineTo(x1 - h * 1.3, y0 + h);
      ctx.stroke();
      ctx.restore();
    }
    px += s.b;
    if (s.index) {
      schreibeZeile(ctx, s.index, px, y + g * 0.3, g * INDEX, false, false, rand);
      px += s.bi;
    }
    if (s.pfeil) px += g * 0.05;
  }
  ctx.restore();
  return breite;
}

/// Text mit Index („a_x“ → a mit Index x), Mitte in (x|y)
function zeichneIndexText(ctx, haupt, index, rest, x, y, g, rand) {
  const b1 = textBreite(haupt, g, false, true), b2 = textBreite(index, g * INDEX), b3 = textBreite(rest, g);
  let px = x - (b1 + b2 + b3) / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  schreibeZeile(ctx, haupt, px, y, g, false, true, rand);
  px += b1;
  schreibeZeile(ctx, index, px, y + g * 0.3, g * INDEX, false, false, rand);
  px += b2;
  schreibeZeile(ctx, rest, px, y, g, false, false, rand);
}

/// erster Buchstabe des Namens (für a_x, a_y); bei „F_1“ → „F“ mit Index „1x“
function komponentenName(name) {
  const st = zerlegeName(name || 'a').find((s) => s.pfeil);
  if (!st) return { haupt: 'a', index: '' };
  return { haupt: st.text, index: st.index || '' };
}

/// Spitze und Schaft
function pfeilLinie(ctx, von, bis, s, art, spitze, farbe, deckkraft = 1) {
  const dx = bis[0] - von[0], dy = bis[1] - von[1], l = Math.hypot(dx, dy);
  ctx.save();
  ctx.globalAlpha *= deckkraft;
  ctx.strokeStyle = farbe;
  ctx.fillStyle = farbe;
  ctx.lineWidth = s;
  ctx.lineCap = 'round';
  if (l < 1e-9) {
    ctx.beginPath();
    ctx.arc(von[0], von[1], Math.max(0.6, s), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  const g = spitzenGroesse(s) * (spitze === 'gross' ? 1.45 : 1);
  const kurz = spitze === 'offen' ? 0 : Math.min(l, g * 0.75);
  ctx.setLineDash(strichmuster(art, s));
  ctx.beginPath();
  ctx.moveTo(von[0], von[1]);
  ctx.lineTo(bis[0] - dx / l * kurz, bis[1] - dy / l * kurz);
  ctx.stroke();
  ctx.setLineDash([]);
  zeichneSpitze(ctx, bis[0], bis[1], Math.atan2(dy, dx), g, spitze === 'offen' ? 'offen' : 'pfeil');
  ctx.restore();
}

/// Spaltenvektor (zwei Zahlen übereinander in runden Klammern), linke Kante x, Mitte y; liefert die Breite
function spalte(ctx, a, b, x, y, g, rand) {
  const ta = wert(a), tb = wert(b);
  const w = Math.max(textBreite(ta, g), textBreite(tb, g));
  const h = g * 2.3, k = g * 0.32;
  ctx.save();
  ctx.lineWidth = Math.max(0.2, g * 0.07);
  ctx.strokeStyle = ctx.fillStyle;
  ctx.setLineDash([]);
  const klammer = (x0, links) => {
    const d = links ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(x0 + d * k, y - h / 2);
    ctx.quadraticCurveTo(x0 - d * k * 0.6, y, x0 + d * k, y + h / 2);
    if (rand) {
      ctx.save(); ctx.strokeStyle = rand; ctx.lineWidth = g * 0.25; ctx.stroke(); ctx.restore();
    }
    ctx.stroke();
  };
  klammer(x, true);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const innen = x + k * 1.6;
  schreibeZeile(ctx, ta, innen + (w - textBreite(ta, g)) / 2, y - g * 0.55, g, false, false, rand);
  schreibeZeile(ctx, tb, innen + (w - textBreite(tb, g)) / 2, y + g * 0.6, g, false, false, rand);
  klammer(innen + w + k * 1.6, false);
  ctx.restore();
  return w + k * 3.2;
}

export function zeichneVektor(ctx, o, u) {
  if (istVerborgen(o.id)) return;
  const st = o.stil || {};
  const s = st.staerke || 0.5;
  const farbe = u.farbe(st.farbe);
  const grund = tafel(u.tafel).grund;
  const d = verschiebung(o);
  const l = Math.hypot(d[0], d[1]);
  const anz = o.anzeige || {};
  const helfer = !!o.hilfe;
  // Texte: erst alle Linien, dann alle Lichthöfe, dann alle Schriften (kein Lichthof frisst ein Nachbarzeichen)
  const texte = [];     // fn(rand) mit { alpha }

  // Ortsvektor: Repräsentant am Ursprung, gestrichelt und blass
  if (anz.ortsvektor && (o.von[0] !== 0 || o.von[1] !== 0)) {
    pfeilLinie(ctx, [0, 0], d, Math.max(0.25, s * 0.7), 'strich', o.spitze, farbe, 0.55);
  }

  // Komponenten: waagrecht, dann senkrecht, gestrichelt
  if (anz.komponenten && l > 0) {
    const ecke = [o.bis[0], o.von[1]];
    const [ax, ay] = komponenten(o);
    ctx.save();
    ctx.globalAlpha *= 0.85;
    ctx.strokeStyle = farbe;
    ctx.lineWidth = Math.max(0.25, s * 0.6);
    ctx.setLineDash(strichmuster('strich', Math.max(0.35, s * 0.6)));
    ctx.beginPath();
    ctx.moveTo(o.von[0], o.von[1]); ctx.lineTo(ecke[0], ecke[1]); ctx.lineTo(o.bis[0], o.bis[1]);
    ctx.stroke();
    ctx.restore();
    const kn = komponentenName(o.name);
    const g = WERT_GROESSE;
    if (Math.abs(d[0]) > 1e-9) {
      // unter bzw. über dem waagrechten Stück, auf der Seite ohne Vektor (waagrecht: gegenüber dem Namen)
      const seite = d[1] < 0 ? 1 : d[1] > 0 ? -1 : (d[0] > 0 ? 1 : -1);
      texte.push((r) => zeichneIndexText(ctx, kn.haupt, kn.index + 'x', ' = ' + mitEinheitText(ax, o), (o.von[0] + ecke[0]) / 2, ecke[1] + seite * g * 1.1, g, r));
    }
    if (Math.abs(d[1]) > 1e-9) {
      const text = ' = ' + mitEinheitText(ay, o);
      const b = textBreite(kn.haupt, g, false, true) + textBreite(kn.index + 'y', g * INDEX) + textBreite(text, g);
      const seite = d[0] > 0 ? 1 : d[0] < 0 ? -1 : (d[1] > 0 ? -1 : 1);
      texte.push((r) => zeichneIndexText(ctx, kn.haupt, kn.index + 'y', text, ecke[0] + seite * (b / 2 + g * 0.6), (ecke[1] + o.bis[1]) / 2, g, r));
    }
  }

  // Richtungswinkel: Bogen am Fuß von der positiven x-Richtung bis zum Vektor
  if (anz.winkel && l > 0) {
    const w = richtung(o);
    const r = Math.min(9, Math.max(5, l * 0.3));
    ctx.save();
    ctx.strokeStyle = farbe;
    ctx.lineWidth = Math.max(0.25, s * 0.6);
    ctx.setLineDash(strichmuster('strich', 0.4));
    ctx.beginPath();
    ctx.moveTo(o.von[0], o.von[1]);
    ctx.lineTo(o.von[0] + r * 1.5, o.von[1]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    // am Bildschirm (y nach unten) läuft der mathematisch positive Bogen gegen den Uhrzeigersinn
    ctx.arc(o.von[0], o.von[1], r, 0, -w, true);
    ctx.stroke();
    ctx.restore();
    const m = -w / 2;
    const text = wert(w * 180 / Math.PI) + '°';
    const b = textBreite(text, WERT_GROESSE);
    const tx = o.von[0] + Math.cos(m) * (r + 1.5 + b / 2), ty = o.von[1] + Math.sin(m) * (r + 1.5 + WERT_GROESSE * 0.6);
    texte.push((rand) => {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      schreibeZeile(ctx, text, tx - b / 2, ty, WERT_GROESSE, false, false, rand);
    });
  }

  pfeilLinie(ctx, o.von, o.bis, helfer ? Math.max(0.25, s * 0.75) : s, st.art, o.spitze, farbe, helfer ? 0.6 : 1);

  // Name, Spaltenvektor, Betrag: neben der Mitte, links der Laufrichtung (wie am Bildschirm gesehen)
  const g = NAME_GROESSE;
  const name = o.name || '';
  const kopf = !!(name || anz.spalte);
  if (kopf || anz.betrag) {
    const [kx, ky] = komponenten(o);
    const wName = name ? nameBreite(name, g) : 0;
    const wSpalte = anz.spalte ? (name ? textBreite(' = ', g) : 0) + Math.max(textBreite(wert(kx), g), textBreite(wert(ky), g)) + g * 1.1 : 0;
    const betragText = ' = ' + mitEinheitText(betrag(o), o);
    const nb = name || 'a';
    const wBetrag = anz.betrag ? nameBreite(nb, g) + textBreite('||', g) + textBreite(betragText, g) : 0;
    const hKopf = anz.spalte ? g * 2.5 : g * 1.3;
    const hoehe = (kopf ? hKopf : 0) + (anz.betrag ? g * 1.35 : 0);
    const breite = Math.max(wName + wSpalte, wBetrag);
    let nx = 0, ny = -1;
    if (l > 0) { nx = d[1] / l; ny = -d[0] / l; }
    const abst = 1.8 + Math.abs(nx) * breite / 2 + Math.abs(ny) * hoehe / 2;
    const mx = (o.von[0] + o.bis[0]) / 2 + nx * abst, my = (o.von[1] + o.bis[1]) / 2 + ny * abst;
    texte.push((rand) => {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      let y = my - hoehe / 2;
      if (kopf) {
        const yc = y + hKopf / 2;
        let x = mx - (wName + wSpalte) / 2;
        if (name) { zeichneName(ctx, name, x + wName / 2, yc, g, rand); x += wName; }
        if (anz.spalte) {
          if (name) x += schreibeZeile(ctx, ' = ', x, yc, g, false, false, rand);
          spalte(ctx, kx, ky, x, yc, g, rand);
        }
        y += hKopf;
      }
      if (anz.betrag) {
        const yc = y + g * 0.7;
        let x = mx - wBetrag / 2;
        x += schreibeZeile(ctx, '|', x, yc, g, false, false, rand);
        const wn = nameBreite(nb, g);
        zeichneName(ctx, nb, x + wn / 2, yc, g, rand);
        x += wn;
        x += schreibeZeile(ctx, '|', x, yc, g, false, false, rand);
        schreibeZeile(ctx, betragText, x, yc, g, false, false, rand);
      }
    });
  }

  if (!texte.length) return;
  ctx.save();
  ctx.setLineDash([]);
  if (helfer) ctx.globalAlpha *= 0.6;
  for (const [fuell, rand] of [[grund, grund], [farbe, null]]) {
    ctx.fillStyle = fuell;
    ctx.strokeStyle = fuell;
    for (const fn of texte) { ctx.save(); fn(rand); ctx.restore(); }
  }
  ctx.restore();
}

registriereZeichner('vektor', zeichneVektor);
