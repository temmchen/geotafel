// fotos.js – Ordner für Bildschirmfotos der Szenarien: $GEOTAFEL_FOTOS/<name>, sonst im Temp-Ordner des Systems.
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function fotoOrdner(name) {
  return join(process.env.GEOTAFEL_FOTOS || join(tmpdir(), 'geotafel-fotos'), name);
}
