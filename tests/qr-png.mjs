// qr-png.mjs – schreibt eine QR-Matrix (js/kopplung/qr.js) als graues PNG (nur für die Tests, Node).
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';

function chunk(typ, daten) {
  const kopf = Buffer.alloc(8);
  kopf.writeUInt32BE(daten.length, 0);
  kopf.write(typ, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([kopf.subarray(4), daten])) >>> 0, 0);
  return Buffer.concat([kopf, daten, crc]);
}

/// pfad: Zieldatei; maszstab: Pixel je Modul; rand: Ruhezone in Modulen
export function schreibePng(matrix, pfad, massstab = 8, rand = 4) {
  const n = matrix.groesse + 2 * rand, b = n * massstab;
  const roh = Buffer.alloc((b + 1) * b, 255);
  for (let y = 0; y < b; y++) {
    roh[y * (b + 1)] = 0;
    for (let x = 0; x < b; x++) {
      const mx = Math.floor(x / massstab) - rand, my = Math.floor(y / massstab) - rand;
      roh[y * (b + 1) + 1 + x] = matrix.modul(mx, my) ? 0 : 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(b, 0); ihdr.writeUInt32BE(b, 4); ihdr[8] = 8; ihdr[9] = 0;
  writeFileSync(pfad, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(roh)), chunk('IEND', Buffer.alloc(0))]));
}
