// lineal.js – das Lineal (F6): 30 cm lang, 3 cm breit, mm-Skala an der oberen Kante (Null links mit kleinem
// Überstand), verlängerbar bis 1 m. Zustand { sichtbar, x, y (Nullpunkt der Skala), winkel, gesperrt, laenge (mm) }.
//   Griff am rechten Ende ziehen → Länge in cm-Schritten (10 … 100 cm); Tipp auf „30 cm“ in der Leiste → Länge eingeben.
//   Kanten oben und unten für den Kantenfang; Verschieben, Drehen, Anschmiegen, Plakette, Sperren: platte.js.
import { registrierePlatte, zahlEingabe } from './platte.js';
import { zuLokal } from './basis.js';
import {
  LINEAL, linealKanten, rasteLaenge, skalenStriche, strichSchritt, zahlSchritt, normiereGrad,
} from '../kern/instrument-geometrie.js';
import { zahl, laengeCm, mitEinheit } from '../kern/zahlformat.js';

const ID = 'lineal';
const SCHRIFT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const STRICH = [2.5, 4, 6];
const LAENGEN_GRIFF = 8;        // mm Breite des Längengriffs am rechten Ende (mindestens 24 px)

function laenge(z) {
  return rasteLaenge(typeof z.laenge === 'number' ? z.laenge : LINEAL.laenge);
}

function aufbau(z) {
  const L = laenge(z), u = LINEAL.ueberstand, b = LINEAL.breite;
  const kanten = linealKanten(L);
  return {
    L, u, b,
    grenzen: [-u - 1, -1, L + u + 1, b + 1],
    schluessel: String(L),
    innen: (lx, ly) => lx >= -u && lx <= L + u && ly >= 0 && ly <= b,
    kanten,
    schmiegKanten: kanten.map((kante) => ({ ...kante, versatz: 0 })),
    drehgriff: { anker: [L + u, b / 2], normal: [1, 0] },
    leiste: [
      { anker: [L / 2, b], normal: [0, 1] },
      { anker: [L / 2, 0], normal: [0, -1] },
    ],
  };
}

function skala(ctx, z, u, m, info) {
  const f = info.farben, px = 1 / info.massstab;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-m.u, 0, m.L + 2 * m.u, m.b, 1); else ctx.rect(-m.u, 0, m.L + 2 * m.u, m.b);
  ctx.fillStyle = f.koerper;
  ctx.fill();
  ctx.strokeStyle = f.rand;
  ctx.lineWidth = Math.max(0.2, 1.4 * px);
  ctx.stroke();
  // mm-Skala an der oberen Kante
  ctx.strokeStyle = f.tinte;
  ctx.fillStyle = f.tinte;
  ctx.lineWidth = Math.max(0.12, 1 * px);
  ctx.beginPath();
  for (const s of skalenStriche(0, m.L, strichSchritt(info.massstab))) {
    ctx.moveTo(s.wert, 0);
    ctx.lineTo(s.wert, STRICH[s.stufe]);
  }
  ctx.stroke();
  const fs = Math.min(6, Math.max(3, 8 * px));
  const zs = zahlSchritt(info.massstab, fs * info.massstab * 2.4);
  ctx.font = `600 ${fs}px ${SCHRIFT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let v = 0; v <= m.L; v += zs) ctx.fillText(String(Math.round(v / 10)), v, STRICH[2] + 1.2);
  ctx.font = `500 ${fs * 0.8}px ${SCHRIFT}`;
  ctx.fillStyle = f.leise;
  ctx.textAlign = 'left';
  ctx.fillText('cm', 2.2, STRICH[2] + 1.2 + fs * 1.3);
  // Längengriff: Rillen am rechten Ende
  const breite = Math.max(LAENGEN_GRIFF, 24 * px);
  ctx.strokeStyle = f.leise;
  ctx.lineWidth = Math.max(0.2, 1.6 * px);
  ctx.beginPath();
  for (let i = 1; i <= 3; i++) {
    const x = m.L + m.u - breite * i / 4;
    ctx.moveTo(x, m.b * 0.3);
    ctx.lineTo(x, m.b * 0.85);
  }
  ctx.stroke();
}

/// Griff am rechten Ende: zieht die Länge in cm-Schritten
function griffe(z, e, k, m) {
  if (z.gesperrt) return null;
  const [lx, ly] = zuLokal(z, e.x, e.y);
  const px = 1 / k.kamera.massstab;
  const breite = Math.max(LAENGEN_GRIFF, 24 * px);
  if (ly < m.b * 0.25 || ly > m.b * 0.85 || lx < m.L + m.u - breite || lx > m.L + m.u + 4 * px) return null;
  const versatz = m.L - lx;
  const fertig = () => { k.massAus(); k.plane('aktiv'); };
  return {
    art: 'griff',
    zug(e2) {
      const [x2] = zuLokal(z, e2.x, e2.y);
      const L = rasteLaenge(x2 + versatz);
      if (L !== z.laenge) k.instrumente.setze(ID, { laenge: L });
      k.zeigeMass(laengeCm(L, 0), e2.x, e2.y);
    },
    ende: fertig,
    abbruch: fertig,
  };
}

function knoepfe(z, k, m) {
  return [
    {
      id: 'laenge', text: mitEinheit(m.L / 10, 0, 'cm'),
      fn: (kk, zz, zelle) => zahlEingabe(kk, {
        sx: zelle.x + zelle.b / 2, sy: zelle.y + zelle.h / 2, wert: zahl(m.L / 10, 0), einheit: 'cm',
        titel: kk.t('instrumente.laenge.eingeben'),
        bei: (n) => {
          if (!(n * 10 >= LINEAL.min && n * 10 <= LINEAL.max)) return false;
          kk.instrumente.setze(ID, { laenge: rasteLaenge(n * 10) });
          return true;
        },
      }),
    },
    {
      id: 'drehen90', symbol: 'drehen90', text: k.t('instrumente.drehen90'),
      fn: (kk, zz) => kk.instrumente.setze(ID, { winkel: normiereGrad(zz.winkel + 90) }),
    },
  ];
}

export const lineal = registrierePlatte({
  id: ID,
  taste: 'R',
  einfach: false,
  standard: () => ({ laenge: LINEAL.laenge }),
  mitte: (z) => [laenge(z) / 2, LINEAL.breite / 2],
  aufbau,
  skala,
  griffe,
  knoepfe,
});
