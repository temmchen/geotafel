// qr.js – eigener QR-Kodierer (Byte-Modus, Fehlerkorrektur M, Versionen 1 bis 14), rein und ohne DOM.
// Die Geotafel hatte keinen QR-Erzeuger (gesucht in js/ und in temmchen/fx991: dort liegt nur ein fertiges Bild).
// Aufbau nach ISO/IEC 18004: Daten → Reed-Solomon je Block (GF(256), Polynom 0x11D) → Blöcke verschachteln →
// Funktionsmuster (Suchmuster, Zeitleisten, Ausrichtung, Format- und Versionsinfo) → Maske mit geringster Strafe.
//   qrMatrix(text) → { groesse, version, maske, modul(x, y) → boolean }  (Modul = dunkel)
//   qrSvg(matrix, { rand }) → SVG-Zeichenkette, schwarz auf weiß mit Ruhezone (4 Module)
import { utf8Bytes } from './b64.js';

// Fehlerkorrektur M: je Version [EC-Bytes je Block, Blöcke Gruppe 1, Daten je Block G1, Blöcke G2, Daten je Block G2]
const TABELLE = [
  null,
  [10, 1, 16, 0, 0], [16, 1, 28, 0, 0], [26, 1, 44, 0, 0], [18, 2, 32, 0, 0], [24, 2, 43, 0, 0],
  [16, 4, 27, 0, 0], [18, 4, 31, 0, 0], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44],
  [30, 1, 50, 4, 51], [22, 6, 36, 2, 37], [22, 8, 37, 1, 38], [24, 4, 40, 5, 41],
];
export const MAX_VERSION = TABELLE.length - 1;
const AUSRICHTUNG = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46],
  [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66]];

/// Datenbytes, die in Version v passen (Byte-Modus: Modus 4 Bit + Länge 8 oder 16 Bit)
export function kapazitaet(v) {
  const [, g1, d1, g2, d2] = TABELLE[v];
  const daten = g1 * d1 + g2 * d2;
  const kopf = 4 + (v < 10 ? 8 : 16);
  return Math.floor((daten * 8 - kopf) / 8);
}

// MARK: Galois-Körper GF(256)

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 256) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
}
const mal = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/// Erzeugerpolynom vom Grad n (höchster Koeffizient zuerst, ohne den führenden 1er)
function erzeuger(n) {
  let p = [1];
  for (let i = 0; i < n; i++) {
    const q = new Array(p.length + 1).fill(0);
    for (let j = 0; j < p.length; j++) {
      q[j] ^= p[j];
      q[j + 1] ^= mal(p[j], EXP[i]);
    }
    p = q;
  }
  return p.slice(1);
}

/// Reed-Solomon-Rest: n Prüfbytes zu den Datenbytes
export function reedSolomon(daten, n) {
  const g = erzeuger(n);
  const r = new Array(n).fill(0);
  for (const b of daten) {
    const f = b ^ r.shift();
    r.push(0);
    if (f) for (let i = 0; i < n; i++) r[i] ^= mal(g[i], f);
  }
  return r;
}

// MARK: Daten → Codewörter

function codewoerter(bytes, v) {
  const [ec, g1, d1, g2, d2] = TABELLE[v];
  const gesamt = g1 * d1 + g2 * d2;
  const bits = [];
  const schreibe = (wert, n) => { for (let i = n - 1; i >= 0; i--) bits.push((wert >> i) & 1); };
  schreibe(4, 4);
  schreibe(bytes.length, v < 10 ? 8 : 16);
  for (const b of bytes) schreibe(b, 8);
  const max = gesamt * 8;
  for (let i = 0; i < 4 && bits.length < max; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const daten = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    daten.push(b);
  }
  for (let pad = 0xec; daten.length < gesamt; pad ^= 0xec ^ 0x11) daten.push(pad);

  // in Blöcke teilen, Prüfbytes anhängen, verschachteln
  const bloecke = [];
  let o = 0;
  for (let i = 0; i < g1 + g2; i++) {
    const n = i < g1 ? d1 : d2;
    const d = daten.slice(o, o + n);
    o += n;
    bloecke.push({ d, e: reedSolomon(d, ec) });
  }
  const aus = [];
  const maxD = Math.max(d1, d2);
  for (let i = 0; i < maxD; i++) for (const b of bloecke) if (i < b.d.length) aus.push(b.d[i]);
  for (let i = 0; i < ec; i++) for (const b of bloecke) aus.push(b.e[i]);
  return aus;
}

// MARK: Matrix

function bch(wert, poly, bitsPoly) {
  let r = wert << (bitsPoly - 1);
  for (let i = 31; i >= bitsPoly - 1; i--) if ((r >> i) & 1) r ^= poly << (i - (bitsPoly - 1));
  return r;
}

/// 15 Bit Formatinfo für Fehlerkorrektur M (Bits 00) und die Maske
export function formatBits(maske) {
  const daten = (0 << 3) | maske;      // M = 00
  const r = bch(daten, 0x537, 11);
  return ((daten << 10) | r) ^ 0x5412;
}

/// 18 Bit Versionsinfo (ab Version 7)
export function versionBits(v) {
  return (v << 12) | bch(v, 0x1f25, 13);
}

const MASKEN = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x, y) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function leer(n) {
  return { n, m: Array.from({ length: n }, () => new Int8Array(n)), fest: Array.from({ length: n }, () => new Uint8Array(n)) };
}

function setze(q, x, y, dunkel) {
  q.m[y][x] = dunkel ? 1 : 0;
  q.fest[y][x] = 1;
}

function funktionsmuster(v) {
  const n = 17 + 4 * v;
  const q = leer(n);
  const such = (cx, cy) => {
    for (let dy = -1; dy <= 7; dy++) for (let dx = -1; dx <= 7; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= n || y >= n) continue;
      const d = (dx >= 0 && dx <= 6 && (dy === 0 || dy === 6)) || (dy >= 0 && dy <= 6 && (dx === 0 || dx === 6)) ||
        (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
      setze(q, x, y, d);
    }
  };
  such(0, 0); such(n - 7, 0); such(0, n - 7);
  // Zeitleisten
  for (let i = 8; i < n - 8; i++) { setze(q, i, 6, i % 2 === 0); setze(q, 6, i, i % 2 === 0); }
  // Ausrichtungsmuster
  const pos = AUSRICHTUNG[v];
  const letzter = pos.length - 1;
  for (let iy = 0; iy < pos.length; iy++) for (let ix = 0; ix < pos.length; ix++) {
    // an den drei Suchmustern entfällt das Ausrichtungsmuster; auf der Zeitleiste liegende bleiben
    if ((iy === 0 && ix === 0) || (iy === 0 && ix === letzter) || (iy === letzter && ix === 0)) continue;
    const cy = pos[iy], cx = pos[ix];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      setze(q, cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
  // Bereiche für Formatinfo reservieren, dunkles Modul
  for (let i = 0; i < 9; i++) { if (!q.fest[8][i]) setze(q, i, 8, false); if (!q.fest[i][8]) setze(q, 8, i, false); }
  for (let i = 0; i < 8; i++) { setze(q, n - 1 - i, 8, false); setze(q, 8, n - 1 - i, false); }
  setze(q, 8, n - 8, true);
  // Versionsinfo
  if (v >= 7) {
    const bits = versionBits(v);
    for (let i = 0; i < 18; i++) {
      const b = (bits >> i) & 1;
      const a = Math.floor(i / 3), c = i % 3 + n - 11;
      setze(q, c, a, b);
      setze(q, a, c, b);
    }
  }
  return q;
}

function schreibeFormat(m, n, maske) {
  const f = formatBits(maske);
  const bit = (i) => (f >> i) & 1;
  // um das obere linke Suchmuster
  for (let i = 0; i <= 5; i++) m[i][8] = bit(i);
  m[7][8] = bit(6);
  m[8][8] = bit(7);
  m[8][7] = bit(8);
  for (let i = 9; i < 15; i++) m[8][14 - i] = bit(i);
  // geteilt unten links und oben rechts
  for (let i = 0; i < 8; i++) m[8][n - 1 - i] = bit(i);
  for (let i = 8; i < 15; i++) m[n - 15 + i][8] = bit(i);
  m[n - 8][8] = 1;
}

function platziere(q, cw) {
  const n = q.n;
  let i = 0;
  let aufwaerts = true;
  for (let x = n - 1; x > 0; x -= 2) {
    if (x === 6) x--;
    for (let k = 0; k < n; k++) {
      const y = aufwaerts ? n - 1 - k : k;
      for (let d = 0; d < 2; d++) {
        const xx = x - d;
        if (q.fest[y][xx]) continue;
        q.m[y][xx] = i < cw.length * 8 ? (cw[i >> 3] >> (7 - (i & 7))) & 1 : 0;
        i++;
      }
    }
    aufwaerts = !aufwaerts;
  }
}

/// Strafpunkte nach den vier Regeln der Norm
function strafe(m, n) {
  let s = 0;
  const zeile = (get) => {
    for (let a = 0; a < n; a++) {
      let lauf = 1;
      for (let b = 1; b < n; b++) {
        if (get(a, b) === get(a, b - 1)) lauf++;
        else { if (lauf >= 5) s += lauf - 2; lauf = 1; }
      }
      if (lauf >= 5) s += lauf - 2;
    }
  };
  zeile((a, b) => m[a][b]);
  zeile((a, b) => m[b][a]);
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
    const c = m[y][x];
    if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) s += 3;
  }
  const muster = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const rueck = muster.slice().reverse();
  const gleich = (get, a, b, p) => { for (let i = 0; i < 11; i++) if (get(a, b + i) !== p[i]) return false; return true; };
  for (let a = 0; a < n; a++) for (let b = 0; b + 11 <= n; b++) {
    for (const p of [muster, rueck]) {
      if (gleich((y, x) => m[y][x], a, b, p)) s += 40;
      if (gleich((x, y) => m[y][x], a, b, p)) s += 40;
    }
  }
  let dunkel = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) dunkel += m[y][x];
  s += Math.floor(Math.abs(dunkel * 100 / (n * n) - 50) / 5) * 10;
  return s;
}

/// QR-Matrix zu einem Text (UTF-8); opt.maske erzwingt eine Maske (Tests); wirft einen Fehler, wenn er für Version 14 zu lang ist
export function qrMatrix(text, opt = {}) {
  const bytes = typeof text === 'string' ? utf8Bytes(text) : text;
  let v = 1;
  while (v <= MAX_VERSION && kapazitaet(v) < bytes.length) v++;
  if (v > MAX_VERSION) throw new Error('Text zu lang für den QR-Code (' + bytes.length + ' Bytes)');
  const cw = codewoerter(bytes, v);
  let beste = null;
  for (let maske = 0; maske < 8; maske++) {
    if (opt.maske !== undefined && opt.maske !== maske) continue;
    const q = funktionsmuster(v);
    platziere(q, cw);
    const n = q.n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (!q.fest[y][x] && MASKEN[maske](x, y)) q.m[y][x] ^= 1;
    }
    schreibeFormat(q.m, n, maske);
    const s = strafe(q.m, n);
    if (!beste || s < beste.s) beste = { s, q, maske };
  }
  const { q, maske } = beste;
  return {
    groesse: q.n, version: v, maske, bytes: bytes.length,
    modul: (x, y) => x >= 0 && y >= 0 && x < q.n && y < q.n && q.m[y][x] === 1,
    _fest: q.fest,
  };
}

/// SVG: schwarz auf weiß, Ruhezone `rand` Module (Norm: 4)
export function qrSvg(matrix, opt = {}) {
  const rand = opt.rand === undefined ? 4 : opt.rand;
  const n = matrix.groesse;
  const g = n + 2 * rand;
  let d = '';
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      if (!matrix.modul(x, y)) { x++; continue; }
      let l = 1;
      while (x + l < n && matrix.modul(x + l, y)) l++;
      d += `M${x + rand} ${y + rand}h${l}v1h${-l}z`;
      x += l;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g} ${g}" shape-rendering="crispEdges" role="img" ` +
    `aria-label="${opt.beschriftung || 'QR-Code'}"><rect width="${g}" height="${g}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
