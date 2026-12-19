// winkelmesser.js – der Winkelmesser (F6): Halbkreis mit Radius 6 cm und zwei gegenläufigen Bezifferungen 0 … 180°,
// umschaltbar auf den Vollkreis 0 … 360° (für Zeiger und Drehstrom). Zustand { sichtbar, x, y (Mittelpunkt), winkel,
// gesperrt, voll, marke (Grad oder null) }. Lokal liegt die Grundlinie auf der x-Achse, der Bogen darüber.
//   Der Mittelpunkt rastet auf Punkten ein, die Grundlinie schmiegt sich an Linien an (platte.js).
//   Tipp auf die Skala → Marke; „Schenkel“ zeichnet vom Mittelpunkt durch die Marke. Kante = Grundlinie.
//   „Winkel“ zeichnet den Winkel als Segment: Grundschenkel bei 0°, zweiter Schenkel zur Marke, Bogen mit Gradzahl;
//   ohne Marke fragt der Knopf nach der Gradzahl.
import { registrierePlatte, zeichneStrecke, zeichneWinkel, zahlEingabe } from './platte.js';
import {
  winkelmesserMasse, winkelmesserInnen, gradAufSkala, gradZuLokal, lokalZuGrad, skalenStriche, strichSchritt,
  zahlSchritt, schenkelStrecke, WINKELMESSER,
} from '../kern/instrument-geometrie.js';
import { zahl } from '../kern/zahlformat.js';

const ID = 'winkelmesser';
const BOGEN = Math.PI / 180;
const SCHRIFT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

function aufbau(z) {
  const m = winkelmesserMasse(!!z.voll);
  const R = m.R, rand = WINKELMESSER.rand;
  return {
    ...m,
    grenzen: m.voll ? [-R - 1, -R - 1, R + 1, R + 1] : [-R - rand - 1, -R - 1, R + rand + 1, 1.5],
    schluessel: m.voll ? 'voll' : 'halb',
    innen: (lx, ly) => winkelmesserInnen(m, lx, ly, 0),
    tippZiel: (lx, ly) => gradAufSkala(lx, ly, m.band, !!z.voll) !== null,
    schmiegKanten: m.kanten.map((kante) => ({ ...kante, versatz: 0 })),
    drehgriff: { anker: [0, -R], normal: [0, -1] },
    leiste: [
      { anker: [0, m.voll ? R : 0], normal: [0, 1] },
      { anker: [0, -R], normal: [0, -1], extra: (M) => 2 * M.griffR + 16 },
    ],
  };
}

function skala(ctx, z, u, m, info) {
  const f = info.farben, px = 1 / info.massstab, R = m.R, rand = WINKELMESSER.rand;
  // Körper
  ctx.beginPath();
  if (m.voll) {
    ctx.arc(0, 0, R, 0, 2 * Math.PI);
  } else {
    ctx.moveTo(R + rand, 0);
    ctx.lineTo(R + rand, -0.8);
    ctx.lineTo(R, -0.8);
    ctx.arc(0, 0, R, -Math.asin(0.8 / R), -Math.PI + Math.asin(0.8 / R), true);
    ctx.lineTo(-R - rand, -0.8);
    ctx.lineTo(-R - rand, 0);
    ctx.closePath();
  }
  ctx.fillStyle = f.koerper;
  ctx.fill();
  ctx.strokeStyle = f.rand;
  ctx.lineWidth = Math.max(0.2, 1.4 * px);
  ctx.stroke();

  const fein = Math.max(0.12, 0.9 * px);
  // Grundlinie (0°–180°), im Vollkreis auch 90°–270°, und Mittelpunkt
  ctx.strokeStyle = f.leise;
  ctx.lineWidth = fein;
  ctx.beginPath();
  ctx.moveTo(-R + m.gradStrich[2], 0);
  ctx.lineTo(R - m.gradStrich[2], 0);
  ctx.moveTo(0, -R + m.gradStrich[2]);
  ctx.lineTo(0, m.voll ? R - m.gradStrich[2] : -2);
  ctx.stroke();
  ctx.strokeStyle = f.tinte;
  ctx.lineWidth = Math.max(0.15, 1.2 * px);
  ctx.beginPath();
  ctx.arc(0, 0, 1.4, 0, 2 * Math.PI);
  ctx.moveTo(-3, 0);
  ctx.lineTo(3, 0);
  ctx.moveTo(0, -3);
  ctx.lineTo(0, m.voll ? 3 : 0);
  ctx.stroke();

  // Striche je 1°, länger je 5° und 10°
  const bis = m.voll ? 359 : 180;
  ctx.lineWidth = Math.max(0.12, 1 * px);
  ctx.beginPath();
  ctx.arc(0, 0, R - m.gradStrich[2], 0, m.voll ? 2 * Math.PI : -Math.PI, !m.voll);
  for (const s of skalenStriche(0, bis, strichSchritt(R * BOGEN * info.massstab))) {
    const p = gradZuLokal(s.wert, R - m.gradStrich[s.stufe]), q = gradZuLokal(s.wert, R);
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(q[0], q[1]);
  }
  ctx.stroke();

  // Bezifferung: Halbkreis außen 0 … 180 gegen den Uhrzeigersinn, innen gegenläufig; Vollkreis 0 … 350
  const fs = Math.min(5, Math.max(2.8, 7.5 * px));
  const zs = zahlSchritt(m.rZahlInnen * BOGEN * info.massstab, fs * info.massstab * 2.4);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let phi = 0; phi <= bis; phi += zs) {
    if (!m.voll && (phi === 0 || phi === 180)) continue;   // an der Grundlinie stünden 0 und 180 gedrängt neben 10 und 170
    const liste = [[gradZuLokal(phi, m.rZahlAussen), phi, 700, f.tinte, fs]];
    if (!m.voll) liste.push([gradZuLokal(phi, m.rZahlInnen), 180 - phi, 500, f.leise, fs * 0.86]);
    for (const [p, wert, fett, farbe, g] of liste) {
      ctx.save();
      ctx.translate(p[0], p[1]);
      ctx.rotate((90 - phi) * BOGEN);
      ctx.font = `${fett} ${g}px ${SCHRIFT}`;
      ctx.fillStyle = farbe;
      // an der Grundlinie des Halbkreises laufen die Zahlen nach oben, damit sie auf dem Instrument bleiben
      ctx.textAlign = m.voll || (phi % 180) ? 'center' : (phi === 0 ? 'right' : 'left');
      ctx.fillText(String(wert), phi === 0 && !m.voll ? -0.8 : (phi === 180 && !m.voll ? 0.8 : 0), 0);
      ctx.restore();
    }
  }
}

function ueberlagerung(ctx, z, u, m, k, hilfe) {
  if (typeof z.marke !== 'number') return;
  const f = hilfe.farben(!!u.dunkel), px = 1 / u.massstab;
  const phi = z.marke;
  const a = gradZuLokal(phi, m.band[0] + 1), b = gradZuLokal(phi, m.R + 3);
  const s = gradZuLokal(phi, m.schenkel);
  ctx.strokeStyle = f.akzent;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1.4 * px;
  ctx.setLineDash([3 * px, 4 * px]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(s[0], s[1]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = f.bleistift;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(0.5, 2.6 * px);
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
  const t = gradZuLokal(phi, m.R + 3 + 14 * px);
  hilfe.aufrechtText(ctx, z, k, t[0], t[1], `${zahl(phi, 0)}°`, {
    farbe: u.dunkel ? '#111' : '#FFF', groesse: k.einstellungen.beamer ? 22 : 17, grund: f.akzent,
  });
}

function tippe(z, lx, ly, k, m) {
  const phi = gradAufSkala(lx, ly, m.band, m.voll);
  if (phi === null) return false;
  if (typeof z.marke === 'number') {
    const r = Math.hypot(lx, ly);
    let d = Math.abs(lokalZuGrad(lx, ly) - z.marke);
    if (d > 180) d = 360 - d;
    if (d <= Math.max(1, 10 / (r * BOGEN * k.kamera.massstab))) {
      k.instrumente.setze(ID, { marke: null });
      return true;
    }
  }
  k.instrumente.setze(ID, { marke: phi });
  return true;
}

function knoepfe(z, k, m) {
  return [
    {
      id: 'schenkel', symbol: 'schenkel', text: k.t('instrumente.schenkel'), aus: typeof z.marke !== 'number',
      hinweis: k.t('instrumente.hinweis.marke'),
      fn: (kk, zz) => {
        const s = schenkelStrecke(zz, zz.marke, m.schenkel);
        zeichneStrecke(kk, s.von, s.bis);
        kk.instrumente.setze(ID, { marke: null });
      },
    },
    {
      id: 'winkelsegment', symbol: 'winkelsegment', text: k.t('instrumente.winkelsegment'),
      fn: (kk, zz, zelle) => {
        const zeichne = (phi) => {
          const grund = schenkelStrecke(zz, 0, m.schenkel), zweiter = schenkelStrecke(zz, phi, m.schenkel);
          zeichneWinkel(kk, grund.von, grund.bis, zweiter.bis);
          kk.instrumente.setze(ID, { marke: null });
        };
        if (typeof zz.marke === 'number') { zeichne(zz.marke); return; }
        zahlEingabe(kk, {
          sx: zelle.x + zelle.b / 2, sy: zelle.y + zelle.h / 2, wert: '45', einheit: '°',
          titel: kk.t('instrumente.winkelsegment.eingeben'),
          bei: (n) => {
            if (!(n > 0 && n < (zz.voll ? 360 : 180.0001))) return false;
            zeichne(n);
            return true;
          },
        });
      },
    },
    {
      id: 'kreisart', symbol: z.voll ? 'halbkreis' : 'vollkreis',
      text: k.t(z.voll ? 'instrumente.halbkreis' : 'instrumente.vollkreis'),
      fn: (kk, zz) => kk.instrumente.setze(ID, {
        voll: !zz.voll, marke: !zz.voll || (typeof zz.marke === 'number' && zz.marke <= 180) ? zz.marke : null,
      }),
    },
  ];
}

export const winkelmesser = registrierePlatte({
  id: ID,
  einfach: false,
  standard: () => ({ voll: false, marke: null }),
  mitte: (z) => (z.voll ? [0, 0] : [0, -WINKELMESSER.radius / 2]),
  aufbau,
  skala,
  ueberlagerung,
  tippe,
  knoepfe,
});
