// geodreieck.js – das Geodreieck (F4): gleichschenklig-rechtwinklig, Hypotenuse 16 cm (groß: 24 cm), halbtransparent.
// Zustand { sichtbar, x, y (Nullpunkt = Mitte der Hypotenuse), winkel, gesperrt, gespiegelt, marke (Grad 0 … 180 oder
// null), abstand (mm, Parallele) }. Lokal liegt die Hypotenuse auf der x-Achse (−h … h), die Spitze bei (0|−h).
//   mm-Skala an der Hypotenuse (Null in der Mitte), Winkelskala als Halbkreis mit zwei gegenläufigen Bezifferungen,
//   Mittelsenkrechte, Parallelen zur Hypotenuse im Abstand 5, 10, 15 … mm.
//   Tipp auf die Winkelskala → Marke beim nächsten ganzen Grad; „Schenkel“ zeichnet vom Nullpunkt durch die Marke.
//   „Senkrechte“ und „Parallele“ zeichnen durch den Nullpunkt bzw. im gewählten Abstand (− / + in 5-mm-Schritten).
// Verschieben, Drehen, Anschmiegen, Plakette, Sperren und Schließen: platte.js.
// „Strich“ zeichnet eine Strecke mit eingetippter Länge vom Nullpunkt an der Hypotenuse entlang, „Winkel“ den Winkel
// zur Marke als Segment (beide Schenkel mit Bogen und Gradzahl).
// Es gibt zwei Geodreiecke (geodreieck, geodreieck2): Liegt eine Kante des einen an einer Kante des anderen, gleitet es
// beim Verschieben daran entlang – so verschiebt man Kräfte, Vektoren und Zeiger parallel (platte.js).
import { registrierePlatte, zahlEingabe, zeichneStrecke, zeichneWinkel } from './platte.js';
import {
  geoMasse, geoKanten, geoInnen, geoSchmiegKanten, geoBezifferung, gradAufSkala, gradZuLokal, lokalZuGrad,
  skalenStriche, strichSchritt, zahlSchritt, schenkelStrecke, weltStrecke, normiereGrad,
} from '../kern/instrument-geometrie.js';
import { zahl, mitEinheit } from '../kern/zahlformat.js';
import { instrumentKontext } from './basis.js';

const BOGEN = Math.PI / 180;
const SCHRIFT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

function groesse(k) {
  return k && k.einstellungen && k.einstellungen.instrumentGroesse === 'gross' ? 'gross' : 'normal';
}

function baue(ID, ZWEITES) {
  function aufbau(z, k) {
    const m = geoMasse(groesse(k));
    const h = m.h;
    return {
      ...m,
      grenzen: [-h - 1, -h - 1, h + 1, 1],
      schluessel: `${m.H}|${z.gespiegelt ? 1 : 0}`,
      innen: (lx, ly) => geoInnen(m, lx, ly, 0),
      tippZiel: (lx, ly) => gradAufSkala(lx, ly, m.band, false) !== null,
      kanten: geoKanten(m),
      schmiegKanten: geoSchmiegKanten(m),
      drehgriff: { anker: [0, -h], normal: [0, -1] },
      zweites: ZWEITES,
      leiste: [
        { anker: [0, 0], normal: [0, 1] },
        { anker: [0, -h], normal: [0, -1], extra: (M) => 2 * M.griffR + 16 },
      ],
    };
  }

  function abstandGrenzen(m) {
    return [5, Math.floor((m.h - 10) / 5) * 5];
  }

  // ---------- Skala (Zwischenspeicher) ----------

  function skala(ctx, z, u, m, info) {
    const f = info.farben, px = 1 / info.massstab, h = m.h;
    const fein = Math.max(0.12, 0.9 * px);
    // Körper mit leicht gerundeten Spitzen
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arcTo(h, 0, 0, -h, 0.6);
    ctx.arcTo(0, -h, -h, 0, 1);
    ctx.arcTo(-h, 0, 0, 0, 0.6);
    ctx.closePath();
    ctx.fillStyle = f.koerper;
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = f.rand;
    ctx.lineWidth = Math.max(0.2, 1.4 * px);
    ctx.stroke();

    ctx.lineCap = 'butt';
    ctx.strokeStyle = f.tinte;
    ctx.fillStyle = f.tinte;

    // Parallelen (die Winkelskala bleibt frei)
    const pSchritt = 5 * info.massstab >= 5 ? 5 : 10;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-h, -h, 2 * h, h);
    ctx.moveTo(m.rAussen + 0.6, 0);
    ctx.arc(0, 0, m.rAussen + 0.6, 0, 2 * Math.PI);
    ctx.moveTo(m.rZahlInnen - 2.6 * m.f, 0);
    ctx.arc(0, 0, m.rZahlInnen - 2.6 * m.f, 0, 2 * Math.PI);
    ctx.clip('evenodd');
    ctx.strokeStyle = f.fein;
    ctx.lineWidth = fein;
    ctx.beginPath();
    for (const d of m.parallelen) {
      if (d % pSchritt) continue;
      ctx.moveTo(-(h - d) + 1.2, -d);
      ctx.lineTo(h - d - 1.2, -d);
    }
    ctx.stroke();
    ctx.restore();
    // Beschriftung der Parallelen (fein, rechts und links am Ende)
    const pFs = Math.max(1.7, 7 * px);
    if (pSchritt * info.massstab >= pFs * info.massstab * 1.4) {
      ctx.fillStyle = f.leise;
      ctx.font = `400 ${pFs}px ${SCHRIFT}`;
      ctx.textBaseline = 'bottom';
      for (const d of m.parallelen) {
        if (d % pSchritt || d < 10) continue;
        const t = zahl(d / 10, 1, { kuerzen: true });
        ctx.textAlign = 'right';
        ctx.fillText(t, h - d - 1.6, -d - 0.25);
        ctx.textAlign = 'left';
        ctx.fillText(t, -(h - d) + 1.6, -d - 0.25);
      }
    }

    // das zweite Geodreieck trägt eine kleine 2 an der Spitze
    if (m.zweites) {
      ctx.fillStyle = f.leise;
      ctx.font = `700 ${Math.max(3.2, 9 * px)}px ${SCHRIFT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('2', 0, -h + 7.5);
    }
    // Mittelsenkrechte
    ctx.strokeStyle = f.leise;
    ctx.lineWidth = fein;
    ctx.beginPath();
    ctx.moveTo(0, -7.6);
    ctx.lineTo(0, -h + 3);
    ctx.stroke();

    // mm-Skala an der Hypotenuse
    ctx.strokeStyle = f.tinte;
    ctx.fillStyle = f.tinte;
    const schritt = strichSchritt(info.massstab);
    ctx.lineWidth = Math.max(0.12, 1 * px);
    ctx.beginPath();
    for (const s of skalenStriche(-m.mmBis, m.mmBis, schritt)) {
      ctx.moveTo(s.wert, 0);
      ctx.lineTo(s.wert, -m.strich[s.stufe]);
    }
    ctx.stroke();
    const fs = Math.min(5, Math.max(2.6, 8 * px));
    const zs = zahlSchritt(info.massstab, fs * info.massstab * 2.2);
    ctx.font = `600 ${fs}px ${SCHRIFT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    for (let v = 0; v <= m.mmBis; v += zs) {
      const t = String(Math.round(v / 10));
      ctx.fillText(t, v, m.zahlY);
      if (v) ctx.fillText(t, -v, m.zahlY);
    }
    // Nullpunkt
    ctx.lineWidth = Math.max(0.15, 1.2 * px);
    ctx.beginPath();
    ctx.arc(0, -0.01, 0.9, Math.PI, 2 * Math.PI);
    ctx.stroke();

    // Winkelskala: Bogen, Striche je 1°, länger je 5° und 10°
    const phiMin = Math.asin(Math.min(1, -m.gradMinY / m.rAussen)) / BOGEN;
    ctx.lineWidth = Math.max(0.12, 1 * px);
    ctx.beginPath();
    ctx.arc(0, 0, m.rAussen, -(180 - phiMin) * BOGEN, -phiMin * BOGEN);
    const gSchritt = strichSchritt(m.rAussen * BOGEN * info.massstab);
    for (const s of skalenStriche(0, 180, gSchritt)) {
      const innen = m.rAussen - m.gradStrich[s.stufe];
      const p = gradZuLokal(s.wert, innen), q = gradZuLokal(s.wert, m.rAussen);
      if (p[1] > m.gradMinY) continue;
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(q[0], q[1]);
    }
    ctx.stroke();
    // zwei gegenläufige Bezifferungen
    const gFs = Math.min(4.5, Math.max(2.5 * m.f, 7.5 * px));
    const gZs = zahlSchritt(m.rZahlInnen * BOGEN * info.massstab, gFs * info.massstab * 2.4);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let phi = gZs; phi < 180; phi += gZs) {
      const b = geoBezifferung(phi, !!z.gespiegelt);
      const pa = gradZuLokal(phi, m.rZahlAussen), pi = gradZuLokal(phi, m.rZahlInnen);
      if (pi[1] > m.gradMinY - 1) continue;
      for (const [p, wert, fett, farbe, g] of [[pa, b.aussen, 700, f.tinte, gFs], [pi, b.innen, 500, f.leise, gFs * 0.86]]) {
        ctx.save();
        ctx.translate(p[0], p[1]);
        ctx.rotate((90 - phi) * BOGEN);
        ctx.font = `${fett} ${g}px ${SCHRIFT}`;
        ctx.fillStyle = farbe;
        ctx.fillText(String(wert), 0, 0);
        ctx.restore();
      }
    }
  }

  // ---------- Veränderliches: Parallele, Marke ----------

  function ueberlagerung(ctx, z, u, m, k, hilfe) {
    const f = hilfe.farben(!!u.dunkel), px = 1 / u.massstab;
    // gewählte Parallele
    const d = z.abstand || 10;
    if (d < m.h) {
      ctx.strokeStyle = f.akzent;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 1.6 * px;
      ctx.setLineDash([6 * px, 5 * px]);
      ctx.beginPath();
      ctx.moveTo(-(m.h - d) + 1, -d);
      ctx.lineTo(m.h - d - 1, -d);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    // Marke: Bleistiftstrich auf der Winkelskala, Vorschau des Schenkels
    if (typeof z.marke === 'number') {
      const phi = z.marke;
      const a = gradZuLokal(phi, m.band[0] + 1), b = gradZuLokal(phi, m.rAussen + 3 * m.f);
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
      const t = gradZuLokal(phi, m.rAussen + 3 * m.f + 14 * px);
      const wert = geoBezifferung(phi, !!z.gespiegelt).aussen;
      hilfe.aufrechtText(ctx, z, k, t[0], t[1], `${zahl(wert, 0)}°`, {
        farbe: u.dunkel ? '#111' : '#FFF', groesse: k.einstellungen.beamer ? 22 : 17, grund: f.akzent,
      });
    }
  }

  // ---------- Tipp auf die Winkelskala ----------

  function tippe(z, lx, ly, k, m) {
    const phi = gradAufSkala(lx, ly, m.band, false);
    if (phi === null) return false;
    if (typeof z.marke === 'number') {
      // Tipp auf die Marke entfernt sie (Spielraum: 1° bzw. 10 Pixel am Bogen)
      const r = Math.hypot(lx, ly);
      const roh = lokalZuGrad(lx, ly);
      const d = Math.abs(roh - z.marke);
      if (d <= Math.max(1, 10 / (r * BOGEN * k.kamera.massstab))) {
        k.instrumente.setze(ID, { marke: null });
        return true;
      }
    }
    k.instrumente.setze(ID, { marke: phi });
    return true;
  }

  // ---------- Knöpfe ----------

  function knoepfe(z, k, m) {
    const [dMin, dMax] = abstandGrenzen(m);
    const d = Math.max(dMin, Math.min(dMax, z.abstand || 10));
    const setze = (felder) => k.instrumente.setze(ID, felder);
    const zweites = k.instrumente.zustand('geodreieck2');
    // am ersten Geodreieck: das zweite für die Parallelverschiebung dazuholen (oder wieder weglegen)
    const dazu = ZWEITES ? [] : [{
      id: 'zweites', symbol: 'geodreieck2', text: k.t('instrumente.zweites'), aktiv: !!(zweites && zweites.sichtbar),
      fn: (kk) => kk.instrumente.schalte('geodreieck2'),
    }];
    return [
      ...dazu,
      {
        id: 'schenkel', symbol: 'schenkel', text: k.t('instrumente.schenkel'), aus: typeof z.marke !== 'number',
        hinweis: k.t('instrumente.hinweis.marke'),
        fn: (kk, zz) => {
          const s = schenkelStrecke(zz, zz.marke, aufbau(zz, kk).schenkel);
          zeichneStrecke(kk, s.von, s.bis);
          setze({ marke: null });
        },
      },
      {
        // Winkel als Segment: Grundschenkel an der Hypotenuse (bei 0° der äußeren Bezifferung), zweiter Schenkel zur Marke
        // mit Marke (am Skalenrand gezogen) sofort, ohne Marke wird die Gradzahl eingetippt
        id: 'winkelsegment', symbol: 'winkelsegment', text: k.t('instrumente.winkelsegment'),
        fn: (kk, zz, zelle) => {
          const zeichne = (marke) => {
            const l = aufbau(zz, kk).schenkel;
            const grund = schenkelStrecke(zz, zz.gespiegelt ? 180 : 0, l), zweiter = schenkelStrecke(zz, marke, l);
            // außen wächst die Bezifferung vom Grundschenkel zur Marke: ungespiegelt gegen, gespiegelt im Uhrzeigersinn
            if (zz.gespiegelt) zeichneWinkel(kk, grund.von, zweiter.bis, grund.bis); else zeichneWinkel(kk, grund.von, grund.bis, zweiter.bis);
            setze({ marke: null });
          };
          if (typeof zz.marke === 'number') { zeichne(zz.marke); return; }
          zahlEingabe(kk, {
            sx: zelle.x + zelle.b / 2, sy: zelle.y + zelle.h / 2, wert: '45', einheit: '°',
            titel: kk.t('instrumente.winkelsegment.eingeben'),
            bei: (n) => {
              if (!(n > 0 && n < 180)) return false;
              // eingetippt ist der Winkel selbst; die Marke zählt auf der äußeren Bezifferung (gespiegelt von 180° herunter)
              zeichne(zz.gespiegelt ? 180 - n : n);
              return true;
            },
          });
        },
      },
      {
        // Strich mit eingetippter Länge: vom Nullpunkt an der Hypotenuse entlang (negativ: nach links)
        id: 'strich', symbol: 'strich', text: k.t('instrumente.strich'),
        fn: (kk, zz, zelle) => zahlEingabe(kk, {
          sx: zelle.x + zelle.b / 2, sy: zelle.y + zelle.h / 2, wert: zahl((zz.strich || 50) / 10, 2, { kuerzen: true }), einheit: 'cm',
          titel: kk.t('instrumente.strich.eingeben'),
          bei: (n) => {
            const mm = Math.round(n * 100) / 10;
            if (!(Math.abs(mm) >= 1 && Math.abs(mm) <= 1000)) return false;
            const s = weltStrecke(zz, [0, 0], [mm, 0]);
            zeichneStrecke(kk, s.von, s.bis);
            setze({ strich: mm });
            return true;
          },
        }),
      },
      {
        id: 'senkrechte', symbol: 'senkrechte', text: k.t('instrumente.senkrechte'),
        fn: (kk, zz) => {
          const s = weltStrecke(zz, [0, 0], [0, -aufbau(zz, kk).senkrechte]);
          zeichneStrecke(kk, s.von, s.bis);
        },
      },
      {
        id: 'parallele', symbol: 'parallele', text: k.t('instrumente.parallele'),
        fn: (kk, zz) => {
          const mm = aufbau(zz, kk);
          const s = weltStrecke(zz, [-mm.h, -d], [mm.h, -d]);
          zeichneStrecke(kk, s.von, s.bis);
        },
      },
      { id: 'naeher', symbol: 'minus', schmal: true, aus: d <= dMin, fn: () => setze({ abstand: Math.max(dMin, d - 5) }) },
      {
        id: 'abstand', text: mitEinheit(d, 0, 'mm'),
        fn: (kk, zz, zelle) => zahlEingabe(kk, {
          sx: zelle.x + zelle.b / 2, sy: zelle.y + zelle.h / 2, wert: zahl(d, 1, { kuerzen: true }), einheit: 'mm',
          titel: kk.t('instrumente.abstand.eingeben'),
          bei: (n) => {
            if (!(n >= 1 && n <= m.h - 5)) return false;
            setze({ abstand: Math.round(n * 10) / 10 });
            return true;
          },
        }),
      },
      { id: 'weiter', symbol: 'plus', schmal: true, aus: d >= dMax, fn: () => setze({ abstand: Math.min(dMax, d + 5) }) },
      {
        id: 'spiegeln', symbol: 'spiegeln', text: k.t('instrumente.spiegeln'),
        fn: (kk, zz) => setze({ gespiegelt: !zz.gespiegelt, marke: null }),
      },
      {
        id: 'drehen90', symbol: 'drehen90', text: k.t('instrumente.drehen90'),
        fn: (kk, zz) => setze({ winkel: normiereGrad(zz.winkel + 90) }),
      },
    ];
  }

  return registrierePlatte({
    id: ID,
    taste: ZWEITES ? undefined : 'G',
    einfach: !ZWEITES,
    standard: () => ({ gespiegelt: false, marke: null, abstand: 10, strich: 50 }),
    // das zweite Dreieck erscheint versetzt, damit es nicht genau auf dem ersten liegt
    mitte: () => { const h = geoMasse(groesse(instrumentKontext())).h; return ZWEITES ? [h * 0.55, -h * 0.95] : [0, -h / 3]; },
    aufbau,
    skala,
    ueberlagerung,
    tippe,
    knoepfe,
  });
}

export const geodreieck = baue('geodreieck', false);
export const geodreieck2 = baue('geodreieck2', true);
