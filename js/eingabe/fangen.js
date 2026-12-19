// fangen.js – Fang (Magnet) und Live-Maße für Werkzeuge und Instrumente.
//   k.fang(e, opt)  → { x, y, art, objekte, linie? }  gefangener Punkt zum Eingabeereignis e; merkt die Fang-Markierung.
//                     opt: { von: [x, y] (Startpunkt des gezeichneten Stücks, schaltet den Winkel-Fang ein),
//                            ausser: Set von ids, arten: Set erlaubter Arten, raster: false (Raster-Fang aus),
//                            linien: zusätzliche Linien, punkte: zusätzliche Punkte [[x, y, art]] }
//   k.fangBei(x, y, opt) → dasselbe für einen Weltpunkt (opt.finger: größerer Radius)
//   k.fangVersatz(bewegt, dx, dy, opt) → { dx, dy, art } gefangener Versatz beim Verschieben ganzer Objekte
//                     (Einstellung „Einrasten beim Verschieben“; opt: { finger, aus: true (z. B. Alt gedrückt), ausser })
//   k.fangAus()     → Markierung löschen
//   k.zeigeMass(text, x, y) → Maß groß und gut lesbar neben dem Weltpunkt (x|y); k.massAus() löscht es
import { fange, fangeVersatz } from '../kern/fang.js';

/// Rasterschritt (mm) je Papierart; 0 = kein Raster-Fang
export function rasterSchritt(seite) {
  switch (seite.papier) {
    case 'karo5': case 'punkte': return 5;
    case 'kaestchen10': case 'koordinaten': return 10;
    case 'mm': return 1;
    default: return 0;
  }
}

export function einrichten(k) {
  let marke = null;      // { x, y, art }
  let mass = null;       // { text, x, y }

  k.fangBei = (x, y, opt = {}) => {
    const e = k.einstellungen;
    const radius = (opt.finger ? 1.5 : 1) * e.fangRadius / k.kamera.massstab;
    const seite = k.seite();
    const linien = (k.instrumente ? k.instrumente.fangLinien() : []).concat(opt.linien || []);
    const r = fange(x, y, { objekte: seite.objekte, linien, punkte: opt.punkte || [] }, {
      radius,
      raster: (e.rasterFang && opt.raster !== false) ? rasterSchritt(seite) : 0,
      rasterImmer: e.rasterImmer !== false && !opt.rasterNah,
      ausser: opt.ausser || null,
      arten: opt.arten || null,
      von: opt.von || null,
      winkelSchritt: (opt.von && e.winkelFang && !opt.ohneWinkel) ? 15 : 0,
    });
    marke = (r.art === 'frei' || r.art === 'winkel' || opt.still) ? null : { x: r.x, y: r.y, art: r.art };
    k.plane('aktiv');
    return r;
  };

  k.fang = (e, opt = {}) => k.fangBei(e.x, e.y, { ...opt, finger: e.art === 'finger' });

  k.fangVersatz = (bewegt, dx, dy, opt = {}) => {
    const e = k.einstellungen;
    if (e.objektFang === false || opt.aus) {
      if (marke) { marke = null; k.plane('aktiv'); }
      return { dx, dy, art: 'frei', x: 0, y: 0, objekte: [] };
    }
    const seite = k.seite();
    const ausser = new Set(opt.ausser || []);
    const r = fangeVersatz(bewegt, seite.objekte, dx, dy, {
      radius: (opt.finger ? 1.5 : 1) * e.fangRadius / k.kamera.massstab,
      raster: e.rasterFang ? rasterSchritt(seite) : 0,
      ausser,
    });
    const neu = r.art === 'frei' ? null : { x: r.x, y: r.y, art: r.art, flucht: r.flucht || null };
    if (neu || marke) { marke = neu; k.plane('aktiv'); }
    return r;
  };

  k.fangAus = () => {
    if (marke) { marke = null; k.plane('aktiv'); }
  };

  k.zeigeMass = (text, x, y) => {
    mass = { text, x, y };
    k.plane('aktiv');
  };

  k.massAus = () => {
    if (mass) { mass = null; k.plane('aktiv'); }
  };

  k.an('werkzeug', () => { marke = null; mass = null; });
  k.an('seite', () => { marke = null; mass = null; });

  // Markierung und Maß liegen über allem anderen der aktiven Ebene
  k.zeichner.aktivOben.push((ctx, u) => {
    const akzent = u.dunkel ? '#FFD34D' : '#E8590C';
    if (marke) {
      const [sx, sy] = k.kamera.zuSchirm(marke.x, marke.y);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = akzent;
      ctx.fillStyle = akzent;
      if (marke.flucht) {
        // Fluchtlinien (Rahmen an Rahmen): gestrichelt vom Ziel bis zum bewegten Rahmen
        ctx.save();
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        for (const l of marke.flucht) {
          const [ax, ay] = k.kamera.zuSchirm(l[0], l[1]), [bx, by] = k.kamera.zuSchirm(l[2], l[3]);
          const len = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / len * 24, uy = (by - ay) / len * 24;
          ctx.moveTo(ax - ux, ay - uy);
          ctx.lineTo(bx + ux, by + uy);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      if (marke.flucht) {
        // nur die Linien
      } else if (marke.art === 'raster') {
        ctx.arc(sx, sy, 4, 0, 2 * Math.PI);
        ctx.globalAlpha = 0.7;
        ctx.stroke();
      } else {
        ctx.globalAlpha = 0.22;
        ctx.arc(sx, sy, 13, 0, 2 * Math.PI);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        if (marke.art === 'schnitt') {
          ctx.moveTo(sx - 7, sy - 7); ctx.lineTo(sx + 7, sy + 7);
          ctx.moveTo(sx + 7, sy - 7); ctx.lineTo(sx - 7, sy + 7);
        } else if (marke.art === 'mitte' || marke.art === 'zentrum') {
          ctx.moveTo(sx, sy - 8); ctx.lineTo(sx + 8, sy); ctx.lineTo(sx, sy + 8); ctx.lineTo(sx - 8, sy); ctx.closePath();
        } else {
          ctx.arc(sx, sy, marke.art === 'linie' ? 5 : 8, 0, 2 * Math.PI);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (mass) {
      const gross = k.einstellungen.beamer ? 26 : 20;
      const [px, py] = k.kamera.zuSchirm(mass.x, mass.y);
      ctx.font = `600 ${gross}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      const b = ctx.measureText(mass.text).width + 20, h = gross + 14;
      let x = px + 22, y = py - h - 22;
      if (x + b > u.breite - 8) x = px - b - 22;
      if (y < 8) y = py + 26;
      x = Math.max(8, x);
      ctx.fillStyle = u.dunkel ? 'rgba(20,22,26,0.92)' : 'rgba(255,255,255,0.95)';
      ctx.strokeStyle = akzent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, b, h, 9); else ctx.rect(x, y, b, h);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = u.dunkel ? '#FFFFFF' : '#111111';
      ctx.textBaseline = 'middle';
      ctx.fillText(mass.text, x + 10, y + h / 2 + 1);
    }
  });
}
