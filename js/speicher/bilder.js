// bilder.js – Bilddaten der Tafeln. Im Dokument steht je Bild nur eine Kennung (`quelle`); die Daten (data:-URL)
// liegen hier: im Arbeitsspeicher (Zwischenspeicher mit dekodiertem Bild) und dauerhaft in IndexedDB
// (Datenbank „geotafel-bilder“, Speicher „bilder“ { kennung, daten, zeit }). Kennung = Prüfsumme des Inhalts
// (SHA-256 der data:-URL, die ersten 128 Bit): dasselbe Bild liegt nur einmal da, auch über Tafeln hinweg, und eine
// duplizierte oder aus einer Datei geöffnete Tafel findet ihre Bilder ohne Umweg.
// Beim Sichern als .geotafel-Datei holt format.js die Daten über setzeBildQuelle(datenFuer) aus dem Zwischenspeicher.
// Das Modul ist ohne DOM ladbar (Prüfsumme und Zwischenspeicher mit JavaScriptCore testbar); IndexedDB und das
// Dekodieren der Bilder werden erst bei Bedarf benutzt.
import { setzeBildQuelle } from '../modell/format.js';

const DB_NAME = 'geotafel-bilder';
const DB_VERSION = 1;
const SPEICHER = 'bilder';

// MARK: Prüfsumme (SHA-256, eigene Umsetzung: synchron, auch ohne sichere Umgebung und in JavaScriptCore)

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/// Zeichenkette → UTF-8-Bytes (ohne TextEncoder, damit es überall läuft)
export function utf8(text) {
  const s = String(text);
  const aus = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
    }
    if (c < 0x80) aus.push(c);
    else if (c < 0x800) aus.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) aus.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else aus.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return new Uint8Array(aus);
}

/// SHA-256 von Bytes (Uint8Array) oder Text → 64 Hexziffern
export function sha256(eingabe) {
  const daten = typeof eingabe === 'string' ? utf8(eingabe) : eingabe;
  const n = daten.length;
  const bloecke = Math.ceil((n + 9) / 64);
  const m = new Uint8Array(bloecke * 64);
  m.set(daten);
  m[n] = 0x80;
  const bits = n * 8;
  const dv = new DataView(m.buffer);
  dv.setUint32(m.length - 8, Math.floor(bits / 0x100000000));
  dv.setUint32(m.length - 4, bits >>> 0);
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  for (let b = 0; b < bloecke; b++) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(b * 64 + i * 4);
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15], y = w[i - 2];
      const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
      const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h[0], bb = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & bb) ^ (a & c) ^ (bb & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = bb; bb = a; a = (t1 + t2) >>> 0;
    }
    h[0] += a; h[1] += bb; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  let s = '';
  for (const x of h) s += x.toString(16).padStart(8, '0');
  return s;
}

/// Kennung eines Bildes aus seiner data:-URL: „b“ + 32 Hexziffern
export function kennungVon(dataUrl) {
  return 'b' + sha256(String(dataUrl)).slice(0, 32);
}

/// true, wenn der Text eine data:-URL eines Bildes ist
export function istBildDaten(v) {
  return typeof v === 'string' && /^data:image\/(png|jpeg|gif|webp|svg\+xml|bmp)[;,]/i.test(v);
}

// MARK: Zwischenspeicher

const eintraege = new Map();     // kennung → { daten, bild, laden }
const quellen = new WeakMap();   // dekodiertes Bild → data:-URL (für den PDF-Export)
const hoerer = new Set();

function eintrag(kennung) {
  let e = eintraege.get(kennung);
  if (!e) { e = { daten: null, bild: null, laden: null, fehlt: false }; eintraege.set(kennung, e); }
  return e;
}

/// data:-URL zu einer Kennung, wenn sie schon im Arbeitsspeicher liegt (sonst null)
export function datenFuer(kennung) {
  const e = eintraege.get(kennung);
  return e && e.daten ? e.daten : null;
}

/// data:-URL eines dekodierten Bildes aus diesem Speicher (oder null)
export function dataUrlVon(bild) {
  return (bild && typeof bild === 'object' && quellen.get(bild)) || null;
}

/// fn(kennung) wird gerufen, sobald ein Bild fertig geladen und dekodiert ist
export function beiGeladen(fn) {
  hoerer.add(fn);
  return () => hoerer.delete(fn);
}

/// true, wenn zur Kennung keine Daten zu finden waren (weder im Speicher noch in IndexedDB)
export function fehlt(kennung) {
  const e = eintraege.get(kennung);
  return !!(e && e.fehlt);
}

setzeBildQuelle(datenFuer);

// MARK: IndexedDB

let offen = null;

function datenbank() {
  if (offen) return offen;
  offen = new Promise((fertig) => {
    let idb = null;
    try { idb = typeof indexedDB !== 'undefined' ? indexedDB : null; } catch (e) { idb = null; }
    if (!idb) { fertig(null); return; }
    let a;
    try { a = idb.open(DB_NAME, DB_VERSION); } catch (e) { fertig(null); return; }
    a.onupgradeneeded = () => {
      const db = a.result;
      if (!db.objectStoreNames.contains(SPEICHER)) db.createObjectStore(SPEICHER, { keyPath: 'kennung' });
    };
    // antwortet die Datenbank nicht, geht es nach kurzer Frist ohne sie weiter (Bilder bleiben im Arbeitsspeicher)
    let entschieden = false;
    const frist = setTimeout(() => { if (!entschieden) { entschieden = true; fertig(null); } }, 4000);
    a.onsuccess = () => {
      const db = a.result;
      if (entschieden) { try { db.close(); } catch (e) { /* schon zu */ } return; }
      entschieden = true;
      clearTimeout(frist);
      db.onversionchange = () => { db.close(); offen = null; };
      fertig(db);
    };
    a.onerror = () => { if (!entschieden) { entschieden = true; clearTimeout(frist); fertig(null); } };
    a.onblocked = () => { /* wartet auf andere Tabs */ };
  });
  return offen;
}

async function mit(art, fn) {
  const db = await datenbank();
  if (!db) return null;
  return new Promise((fertig) => {
    let tx;
    try { tx = db.transaction(SPEICHER, art); } catch (e) { fertig(null); return; }
    let anfrage = null;
    tx.oncomplete = () => fertig(anfrage ? anfrage.result : true);
    tx.onerror = () => fertig(null);
    tx.onabort = () => fertig(null);
    try { anfrage = fn(tx.objectStore(SPEICHER)); } catch (e) { fertig(null); }
  });
}

function schreibeDb(kennung, daten) {
  return mit('readwrite', (s) => s.put({ kennung, daten, zeit: Date.now() })).catch(() => null);
}

async function liesDb(kennung) {
  const r = await mit('readonly', (s) => s.get(kennung)).catch(() => null);
  return r && istBildDaten(r.daten) ? r.daten : null;
}

// MARK: Laden und Ablegen

function dekodiere(kennung, daten) {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((fertig) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => fertig(img);
    img.onerror = () => fertig(null);
    img.src = daten;
  }).then((img) => {
    if (img) quellen.set(img, daten);
    return img;
  });
}

function gemeldet(kennung, img) {
  const e = eintrag(kennung);
  e.bild = img;
  if (img) for (const fn of Array.from(hoerer)) { try { fn(kennung); } catch (x) { console.error(x); } }
  return img;
}

/// lädt ein Bild (Arbeitsspeicher, sonst IndexedDB) und dekodiert es; liefert das Bild oder null
export function lade(kennung) {
  const e = eintrag(kennung);
  if (e.bild) return Promise.resolve(e.bild);
  if (e.laden) return e.laden;
  e.laden = (async () => {
    let daten = e.daten;
    if (!daten) daten = await liesDb(kennung);
    if (!daten) { e.fehlt = true; e.laden = null; return null; }
    e.daten = daten;
    e.fehlt = false;
    const img = await dekodiere(kennung, daten);
    e.laden = null;
    return gemeldet(kennung, img);
  })();
  return e.laden;
}

/// lädt mehrere Bilder (z. B. vor dem Export); liefert, wenn alle fertig sind
export function ladeAlle(kennungen) {
  return Promise.all(Array.from(new Set(kennungen)).map((q) => lade(q)));
}

/// dekodiertes Bild zur Kennung oder null; stößt das Laden an (das Bild meldet sich dann über beiGeladen)
export function bildFuer(kennung) {
  if (!kennung) return null;
  const e = eintraege.get(kennung);
  if (e && e.bild) return e.bild;
  if (!e || (!e.laden && !e.fehlt)) lade(kennung);
  return null;
}

/// legt Bilddaten ab und liefert die Kennung (Arbeitsspeicher sofort, IndexedDB im Hintergrund)
export async function legeAb(daten) {
  if (!istBildDaten(daten)) throw new Error('keine Bilddaten');
  const kennung = kennungVon(daten);
  const e = eintrag(kennung);
  if (!e.daten) e.daten = daten;
  e.fehlt = false;
  await schreibeDb(kennung, daten);
  return kennung;
}

/// übernimmt Bilder aus einer Datei { kennung: data:-URL }; ungültige Einträge fallen weg
export async function uebernimm(bilder) {
  if (!bilder || typeof bilder !== 'object') return 0;
  let n = 0;
  for (const [kennung, daten] of Object.entries(bilder)) {
    if (!istBildDaten(daten)) continue;
    const e = eintrag(kennung);
    if (!e.daten) e.daten = daten;
    e.fehlt = false;
    await schreibeDb(kennung, daten);
    n++;
  }
  return n;
}
