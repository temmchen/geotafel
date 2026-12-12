// qr-code.mjs – erzeugt qr-code.svg und qr-code.png (Link zur Live-Seite) mit dem eigenen QR-Kodierer der App,
// ohne fremden Dienst. Aufruf aus dem Repo-Ordner: node werkzeug/qr-code.mjs
import { writeFileSync } from 'node:fs';
import { qrMatrix, qrSvg } from '../js/kopplung/qr.js';
import { schreibePng } from '../tests/qr-png.mjs';

const ADRESSE = 'https://temmchen.github.io/geotafel/';
const m = qrMatrix(ADRESSE);
writeFileSync(new URL('../qr-code.svg', import.meta.url), qrSvg(m, { beschriftung: 'QR-Code zur Geotafel' }) + '\n');
schreibePng(m, new URL('../qr-code.png', import.meta.url).pathname, 12, 4);
console.log(`qr-code.svg und qr-code.png: ${ADRESSE} (Version ${m.version}, Maske ${m.maske})`);
