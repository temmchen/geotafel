// alle.js – meldet die Sprachdateien aller Bereiche an.
import { ergaenze } from '../i18n.js';

export const BEREICHE = [];

export function melde(bereich) {
  BEREICHE.push(bereich);
  ergaenze(bereich);
}
