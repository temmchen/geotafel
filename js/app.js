// app.js – Start der App (Grundgerüst).
import { VERSION } from './version.js';

const el = document.getElementById('version');
if (el) el.textContent = VERSION;
