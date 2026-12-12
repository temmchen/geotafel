// alle.js – meldet die Sprachdateien aller Bereiche an.
import { ergaenze } from '../i18n.js';
import { BEREICHE } from './liste.js';

for (const b of BEREICHE) ergaenze(b);
