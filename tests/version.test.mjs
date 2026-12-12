// version.test.mjs – die Versionsnummer ist eine gültige semantische Version.
import { run, check } from './harness.mjs';
import { VERSION } from '../js/version.js';

run('Version', () => {
  check(/^\d+\.\d+\.\d+$/.test(VERSION), 'Form x.y.z');
});
