// zeiger-run.mjs – Einheitentests der Zeiger allein (bis sie in tests/run.mjs eingetragen sind):
// /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tests/zeiger-run.mjs
import { results, report } from './harness.mjs';

for (const f of ['./komplex.test.mjs', './zeiger.test.mjs', './sprachen-zeiger.test.mjs']) {
  try {
    await import(f);
  } catch (e) {
    results.fail.push(`[${f}] nicht ladbar: ${e && e.message ? e.message : e}`);
  }
}
const ok = report();
if (!ok && typeof quit === 'function') quit(1);
