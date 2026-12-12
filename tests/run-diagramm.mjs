// run-diagramm.mjs – Einheitentests der Diagramme und des rotierenden Zeigers allein (bis sie in run.mjs stehen):
// /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tests/run-diagramm.mjs
import { results, report } from './harness.mjs';

for (const f of ['./ausdruck.test.mjs', './diagramm.test.mjs', './rotation.test.mjs']) {
  try {
    await import(f);
  } catch (e) {
    results.fail.push(`[${f}] nicht ladbar: ${e && e.message ? e.message : e}`);
  }
}
const ok = report();
if (!ok && typeof quit === 'function') quit(1);
