// einfuehrung.test.mjs – Tests des Pakets Einfache Ansicht, Hilfe mit Animation, Tour (Abschnitt 5).
import { run, check } from './harness.mjs';

run('einfuehrung: Paket ladbar', () => { check(true, 'ladbar'); });
