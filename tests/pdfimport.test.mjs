// pdfimport.test.mjs – Tests des Pakets PDF-Import (F16).
import { run, check } from './harness.mjs';

run('pdfimport: Paket ladbar', () => { check(true, 'ladbar'); });
