// kopplung-node.test.mjs – Tests der Handy-Kopplung, die Node brauchen (Web Crypto, Dateien, externer Dekodierer).
// Aufruf (aus dem Repo-Ordner, ohne Installation):   node --test tests/kopplung-node.test.mjs
// Geprüft:
//   Verschlüsselung: Hin und zurück, falsche AAD (anderer Raum oder Absender) scheitert, verändertes Paket scheitert,
//   anderer Schlüssel scheitert, je Nachricht ein frischer IV, Vergleichszahl auf beiden Seiten gleich und unabhängig
//   vom Rechenweg (Gegenrechnung mit node:crypto), Klartext steht nie im Paket.
//   QR-Code: Der eigene Kodierer wird als PNG geschrieben und mit einem UNABHÄNGIGEN Dekodierer gelesen (macOS CoreImage
//   über tests/qr-dekodieren.swift); alle Versionen 1 bis 14 und alle acht Masken. Ohne swift wird dieser Teil übersprungen.
import test from 'node:test';
import assert from 'node:assert/strict';
import nodeCrypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { neuerSchluessel, schluesselAus, verschluessele, entschluessele, vergleichszahl, aad } from '../js/kopplung/krypto.js';
import { nachB64, vonB64 } from '../js/kopplung/b64.js';
import { qrMatrix, kapazitaet, MAX_VERSION } from '../js/kopplung/qr.js';
import { schreibePng } from './qr-png.mjs';

const RAUM = nachB64(nodeCrypto.randomBytes(16));

test('Schlüssel: 32 Bytes als base64url (43 Zeichen), jedes Mal neu', async () => {
  const a = await neuerSchluessel();
  const b = await neuerSchluessel();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, b);
  assert.equal(vonB64(a).length, 32);
  assert.equal(await schluesselAus('zu kurz'), null);
});

test('Verschlüsseln und Entschlüsseln: Hin und zurück, Umlaute und Zahlen', async () => {
  const k = await schluesselAus(await neuerSchluessel());
  const obj = { typ: 'strich', punkte: [1.5, 2, 3.25, 4], text: 'Größe ✓ äöü 日本', n: 7 };
  const { iv, nutz } = await verschluessele(k, RAUM, 'h1', obj);
  assert.deepEqual(await entschluessele(k, RAUM, 'h1', iv, nutz), obj);
});

test('Falsche AAD scheitert: anderer Raum, anderer Absender', async () => {
  const k = await schluesselAus(await neuerSchluessel());
  const { iv, nutz } = await verschluessele(k, RAUM, 'h1', { typ: 'hallo', name: 'x' });
  assert.equal(await entschluessele(k, RAUM, 'h2', iv, nutz), null, 'anderer Absender');
  assert.equal(await entschluessele(k, nachB64(nodeCrypto.randomBytes(16)), 'h1', iv, nutz), null, 'anderer Raum');
  assert.equal(await entschluessele(k, RAUM, 'tafel', iv, nutz), null, 'Absender „tafel“ statt „h1“');
  assert.notEqual(await entschluessele(k, RAUM, 'h1', iv, nutz), null, 'richtige AAD geht');
  assert.equal(Buffer.from(aad(RAUM, 'h1')).toString(), RAUM + '|h1', 'AAD = "<Raum>|<Absender>"');
});

test('Anderer Schlüssel, verändertes Paket, falscher IV: scheitern', async () => {
  const k = await schluesselAus(await neuerSchluessel());
  const k2 = await schluesselAus(await neuerSchluessel());
  const { iv, nutz } = await verschluessele(k, RAUM, 'h1', { typ: 'befehl', name: 'seite_vor' });
  assert.equal(await entschluessele(k2, RAUM, 'h1', iv, nutz), null, 'anderer Schlüssel');
  const roh = Buffer.from(vonB64(nutz));
  roh[0] ^= 1;
  assert.equal(await entschluessele(k, RAUM, 'h1', iv, nachB64(roh)), null, 'ein Bit verändert');
  assert.equal(await entschluessele(k, RAUM, 'h1', nachB64(nodeCrypto.randomBytes(12)), nutz), null, 'falscher IV');
  assert.equal(await entschluessele(k, RAUM, 'h1', 'kurz', nutz), null, 'IV mit falscher Länge');
  assert.equal(await entschluessele(k, RAUM, 'h1', iv, ''), null, 'leere Nutzdaten');
});

test('Frischer IV je Nachricht (12 Bytes), gleicher Klartext ergibt anderes Paket', async () => {
  const k = await schluesselAus(await neuerSchluessel());
  const ivs = new Set();
  const nutzen = new Set();
  for (let i = 0; i < 500; i++) {
    const { iv, nutz } = await verschluessele(k, RAUM, 'h1', { typ: 'laser', x: 1, y: 2 });
    assert.equal(vonB64(iv).length, 12);
    ivs.add(iv);
    nutzen.add(nutz);
  }
  assert.equal(ivs.size, 500, 'kein IV doppelt');
  assert.equal(nutzen.size, 500, 'kein Paket doppelt');
});

test('Im Paket steht kein Klartext', async () => {
  const k = await schluesselAus(await neuerSchluessel());
  const { iv, nutz } = await verschluessele(k, RAUM, 'h1', { typ: 'notiz', text: 'GEHEIMER-SATZ-123' });
  const paket = JSON.stringify({ art: 'daten', iv, nutz });
  assert.ok(!paket.includes('GEHEIMER'));
  assert.ok(!Buffer.from(vonB64(nutz)).toString('latin1').includes('GEHEIMER'));
});

test('Vergleichszahl: auf beiden Seiten gleich, zweistellig, abhängig von Schlüssel und Gerät', async () => {
  const s = await neuerSchluessel();
  const tafel = await vergleichszahl(s, RAUM, 'h1');
  const handy = await vergleichszahl(s, RAUM, 'h1');
  assert.match(tafel, /^\d\d$/);
  assert.equal(tafel, handy);
  // unabhängige Gegenrechnung mit node:crypto
  const h = nodeCrypto.createHash('sha256').update(Buffer.concat([Buffer.from(vonB64(s)), Buffer.from(RAUM + '|h1')])).digest();
  const soll = String(((h[0] << 8) | h[1]) % 100).padStart(2, '0');
  assert.equal(tafel, soll);
  // über viele Schlüssel: alle zweistellig und breit gestreut (ein Angreifer mit falschem Schlüssel trifft nur 1 von 100)
  const gesehen = new Set();
  for (let i = 0; i < 400; i++) gesehen.add(await vergleichszahl(await neuerSchluessel(), RAUM, 'h1'));
  assert.ok(gesehen.size > 60, 'breit gestreut: ' + gesehen.size);
  assert.equal(await vergleichszahl('!!!', RAUM, 'h1'), null);
});

// MARK: QR-Code mit unabhängigem Dekodierer

const swiftVorhanden = spawnSync('swift', ['--version'], { encoding: 'utf8' }).status === 0;
const dekodierer = fileURLToPath(new URL('./qr-dekodieren.swift', import.meta.url));

function dekodiere(dateien) {
  const aus = execFileSync('swift', [dekodierer, ...dateien], { encoding: 'utf8', timeout: 120000 });
  const m = new Map();
  for (const z of aus.split('\n')) { const i = z.indexOf('\t'); if (i > 0) m.set(z.slice(0, i), z.slice(i + 1)); }
  return m;
}

test('QR-Code: Dekodierung mit CoreImage (alle Versionen 1 bis 14)', { skip: !swiftVorhanden && 'swift nicht vorhanden' }, () => {
  const ordner = mkdtempSync(join(tmpdir(), 'qr-'));
  const soll = new Map();
  for (let v = 1; v <= MAX_VERSION; v++) {
    const n = v === 1 ? 10 : kapazitaet(v - 1) + 1;                   // knapp über der Vorversion: erzwingt Version v
    const text = Array.from({ length: n }, (_, i) => String.fromCharCode(97 + ((i * 7 + v) % 26))).join('');
    const m = qrMatrix(text);
    assert.equal(m.version, v);
    const pfad = join(ordner, `v${v}.png`);
    schreibePng(m, pfad);
    soll.set(pfad, text);
  }
  // der echte Kopplungslink (mit Fragment, Umlaut-freier ASCII-Text)
  const link = `https://temmchen.github.io/geotafel/?handy=1#r=${RAUM}&t=${RAUM}&k=${nachB64(nodeCrypto.randomBytes(32))}`;
  const pl = join(ordner, 'link.png');
  schreibePng(qrMatrix(link), pl);
  soll.set(pl, link);
  const gelesen = dekodiere([...soll.keys()]);
  for (const [pfad, text] of soll) assert.equal(gelesen.get(pfad.split('/').pop()), text, pfad.split('/').pop());
});

test('QR-Code: alle acht Masken sind dekodierbar', { skip: !swiftVorhanden && 'swift nicht vorhanden' }, () => {
  const ordner = mkdtempSync(join(tmpdir(), 'qr-'));
  const text = 'https://temmchen.github.io/geotafel/?handy=1#r=abcdefghijklmnopqrstuv';
  const soll = new Map();
  for (let mk = 0; mk < 8; mk++) {
    const m = qrMatrix(text, { maske: mk });
    assert.equal(m.maske, mk);
    const pfad = join(ordner, `m${mk}.png`);
    schreibePng(m, pfad);
    soll.set(pfad, text);
  }
  const gelesen = dekodiere([...soll.keys()]);
  for (const [pfad] of soll) assert.equal(gelesen.get(pfad.split('/').pop()), text, pfad.split('/').pop());
});
