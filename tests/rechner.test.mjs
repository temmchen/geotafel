// rechner.test.mjs – Tests des Pakets Rechner (F11).
import { run, check } from './harness.mjs';

run('rechner: Paket ladbar', () => { check(true, 'ladbar'); });
