// run.mjs – alle Einheitentests:
// /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tests/run.mjs
// Herkunft: eigene App temmchen/fx991 (tests/run.mjs, MIT), Dateiliste angepasst.
import { results, report } from './harness.mjs';

const files = [
  './version.test.mjs',   // Versionsnummer
  './kern-start.test.mjs', // Verlauf mit Kette
];

for (const f of files) {
  try {
    await import(f);
  } catch (e) {
    results.fail.push(`[${f}] nicht ladbar: ${e && e.message ? e.message : e}`);
  }
}
const ok = report();
if (!ok && typeof quit === 'function') quit(1);
