// foto.js – Dokumentenkamera (Abschnitt 7.4): Foto am Handy verkleinern und in Teilen senden, an der Tafel
// zusammensetzen und als Bild einfügen. Teile sind base64url ohne Füllzeichen (protokoll.js: typ `foto`).
import { nachB64, vonB64, nachB64Std } from './b64.js';
import { FOTO_TEIL, FOTO_MAX_TEILE } from './protokoll.js';

export const FOTO_MAX_KANTE = 1800;       // Pixel der längeren Kante nach dem Verkleinern
export const FOTO_GUETE = 0.82;
const MAX_BYTES = 12 * 1024 * 1024;

/// zerlegt Bytes in Fototeile (Nachrichten typ `foto`)
export function teileVon(bytes, id, breite, hoehe, mime) {
  const alles = nachB64(bytes);
  const von = Math.max(1, Math.ceil(alles.length / FOTO_TEIL));
  if (von > FOTO_MAX_TEILE) throw new Error('Foto zu groß');
  const aus = [];
  for (let i = 0; i < von; i++) aus.push({ typ: 'foto', id, teil: i, von, daten: alles.slice(i * FOTO_TEIL, (i + 1) * FOTO_TEIL), breite, hoehe, mime });
  return aus;
}

/// Datei → verkleinertes, ausgerichtetes JPEG: { bytes, breite, hoehe, mime } (nur im Browser)
export async function verkleinere(datei, drehung = 0) {
  const bmp = await ladeBild(datei);
  let b = bmp.width, h = bmp.height;
  const f = Math.min(1, FOTO_MAX_KANTE / Math.max(b, h));
  b = Math.max(1, Math.round(b * f));
  h = Math.max(1, Math.round(h * f));
  const quer = drehung % 2 !== 0;
  const c = document.createElement('canvas');
  c.width = quer ? h : b;
  c.height = quer ? b : h;
  const ctx = c.getContext('2d');
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate(drehung * Math.PI / 2);
  ctx.drawImage(bmp.quelle, -b / 2, -h / 2, b, h);
  if (bmp.schliesse) bmp.schliesse();
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', FOTO_GUETE));
  if (!blob) throw new Error('Foto nicht lesbar');
  return { bytes: new Uint8Array(await blob.arrayBuffer()), breite: c.width, hoehe: c.height, mime: 'image/jpeg' };
}

/// Bild laden und dabei die Ausrichtung (EXIF) beachten
async function ladeBild(datei) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(datei, { imageOrientation: 'from-image' });
      return { quelle: bmp, width: bmp.width, height: bmp.height, schliesse: () => bmp.close() };
    } catch (e) { /* ältere Browser: über <img> */ }
  }
  const url = URL.createObjectURL(datei);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { quelle: img, width: img.naturalWidth, height: img.naturalHeight };
  } finally { URL.revokeObjectURL(url); }
}

/// setzt Fototeile an der Tafel zusammen; liefert { daten (data:-URL), breite, hoehe } oder null, solange Teile fehlen
export class FotoSammler {
  constructor() { this.offen = new Map(); }

  nimm(n) {
    let e = this.offen.get(n.id);
    if (!e || e.von !== n.von) {
      if (this.offen.size > 4) this.offen.delete(this.offen.keys().next().value);
      e = { von: n.von, teile: new Array(n.von), n: 0, groesse: 0, breite: n.breite, hoehe: n.hoehe, mime: n.mime };
      this.offen.set(n.id, e);
    }
    if (e.teile[n.teil] === undefined) { e.teile[n.teil] = n.daten; e.n++; e.groesse += n.daten.length; }
    if (e.groesse * 0.75 > MAX_BYTES) { this.offen.delete(n.id); return null; }
    if (e.n < e.von) return null;
    this.offen.delete(n.id);
    const bytes = vonB64(e.teile.join(''));
    if (!bytes || !bytes.length) return null;
    return { daten: `data:${e.mime};base64,${nachB64Std(bytes)}`, breite: e.breite, hoehe: e.hoehe, bytes: bytes.length };
  }
}
