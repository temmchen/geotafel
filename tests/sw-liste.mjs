// sw-liste.mjs – prüft, ob die Dateiliste in sw.js genau die Dateien der App nennt und ob die Versionsnummer in
// sw.js, manifest.webmanifest und js/version.js übereinstimmt (Node, nicht JavaScriptCore).
//   node tests/sw-liste.mjs              prüfen (Exit-Code 1 bei Abweichung)
//   node tests/sw-liste.mjs --schreiben  Liste in sw.js eintragen und die Version aus js/version.js übernehmen
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const ORDNER = ['css', 'icons', 'js', 'vendor'];
const EINZELN = ['index.html', 'manifest.webmanifest'];
const ANFANG = '// DATEIEN-ANFANG';
const ENDE = '// DATEIEN-ENDE';

const lies = (p) => readFileSync(join(WURZEL, p), 'utf8');

function sammle(ordner, ziel) {
  const voll = join(WURZEL, ordner);
  if (!existsSync(voll)) return;
  for (const name of readdirSync(voll).sort()) {
    if (name.startsWith('.')) continue;
    const rel = ordner + '/' + name;
    if (statSync(join(WURZEL, rel)).isDirectory()) sammle(rel, ziel);
    else ziel.push(rel);
  }
}

/// die Dateien, die offline vorhanden sein müssen
function vorhanden() {
  const liste = [];
  for (const f of EINZELN) if (existsSync(join(WURZEL, f))) liste.push(f);
  for (const f of readdirSync(WURZEL).sort()) if (/^qr-code\./.test(f)) liste.push(f);
  for (const o of ORDNER) sammle(o, liste);
  return liste;
}

function eingetragen(sw) {
  const a = sw.indexOf(ANFANG), e = sw.indexOf(ENDE);
  if (a < 0 || e < a) throw new Error(`sw.js: Marken ${ANFANG} / ${ENDE} fehlen`);
  return Array.from(sw.slice(a + ANFANG.length, e).matchAll(/'([^']+)'/g), (m) => m[1]);
}

const swVersion = (sw) => (sw.match(/const VERSION = '([^']+)'/) || [])[1];
const appVersion = () => (lies('js/version.js').match(/VERSION = '([^']+)'/) || [])[1];

const schreiben = process.argv.includes('--schreiben');
let sw = lies('sw.js');
const ist = vorhanden();

if (schreiben) {
  const a = sw.indexOf(ANFANG), e = sw.indexOf(ENDE);
  const zeilenAnfang = sw.lastIndexOf('\n', e) + 1;
  const einzug = sw.slice(zeilenAnfang, e);
  const block = ist.map((f) => `${einzug}'${f}',\n`).join('');
  sw = sw.slice(0, a + ANFANG.length) + '\n' + block + sw.slice(zeilenAnfang);
  const v = appVersion();
  sw = sw.replace(/const VERSION = '[^']+'/, `const VERSION = '${v}'`);
  writeFileSync(join(WURZEL, 'sw.js'), sw);
  const m = lies('manifest.webmanifest');
  writeFileSync(join(WURZEL, 'manifest.webmanifest'), m.replace(/"version": "[^"]*"/, `"version": "${v}"`));
  console.log(`sw.js: ${ist.length} Dateien eingetragen, Version ${v}`);
}

let fehler = 0;
const soll = new Set(eingetragen(sw));
const da = new Set(ist);
const fehlen = ist.filter((f) => !soll.has(f));
const zuviel = [...soll].filter((f) => !da.has(f));
if (fehlen.length) { fehler++; console.log('In sw.js fehlen:\n  ' + fehlen.join('\n  ')); }
if (zuviel.length) { fehler++; console.log('In sw.js überzählig (Datei fehlt):\n  ' + zuviel.join('\n  ')); }

const versionen = {
  'js/version.js': appVersion(),
  'sw.js': swVersion(sw),
  'manifest.webmanifest': JSON.parse(lies('manifest.webmanifest')).version,
};
if (new Set(Object.values(versionen)).size !== 1 || !versionen['js/version.js']) {
  fehler++;
  console.log('Versionen stimmen nicht überein: ' + Object.entries(versionen).map(([k, v]) => `${k} ${v}`).join(', '));
}

if (fehler) process.exit(1);
console.log(`sw.js: ${soll.size} Dateien, Version ${versionen['sw.js']} – stimmt`);
