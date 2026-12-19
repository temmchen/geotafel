// format.js – Dateiformat .geotafel (JSON): speichern, öffnen, prüfen, reparieren und ältere Formate umstellen.
// Rein (ohne DOM), mit JavaScriptCore testbar. Fehler tragen einen Sprachschlüssel (`fehler.message` und
// `fehler.schluessel`, z. B. 'speicher.fehler.zuNeu').
//
// Neues Format = FORMAT erhöhen und in MIGRATIONEN eine Funktion vom Vorgänger aus ergänzen.
//
// Bilder: Objekte vom Typ 'bild' nennen ihre Daten nur über die Kennung `quelle`. In der Datei stehen die Daten
// zusätzlich im Feld `bilder: { kennung: data:-URL }` (nur wenn es Bilder gibt). Das Feld ist eine Ergänzung des
// Formats 1: ältere Fassungen überlesen es (die Bilder fehlen dort, der Rest bleibt). `alsDatei` holt die Daten über
// die mit setzeBildQuelle(fn) angemeldete Quelle (js/speicher/bilder.js); `ausDatei` prüft das Feld, behält nur
// Bilddaten, die auch benutzt werden, und lässt es am Dokument stehen – der Bildspeicher übernimmt es von dort.
import { FORMAT, neueSeite } from './dokument.js';
import { neueId, klon, STANDARD_STIL } from './objekte.js';
import { VERSION } from '../version.js';

export const ENDUNG = '.geotafel';
export const MIME = 'application/x-geotafel+json';

/// Umstellungen: MIGRATIONEN[n] macht aus Format n das Format n + 1
export const MIGRATIONEN = {
  // Format 0 (Vorabstände): Seiten hießen „blaetter“, der Titel „name“
  0: (d) => {
    if (!('seiten' in d) && Array.isArray(d.blaetter)) d.seiten = d.blaetter;
    delete d.blaetter;
    if (!('titel' in d) && typeof d.name === 'string') d.titel = d.name;
    delete d.name;
    d.app = 'geotafel';
    return d;
  },
};

function fehler(schluessel) {
  const e = new Error(schluessel);
  e.schluessel = schluessel;
  return e;
}

// MARK: Bilder

let bildQuelle = null;      // fn(kennung) → data:-URL oder null

/// meldet die Quelle der Bilddaten an (js/speicher/bilder.js)
export function setzeBildQuelle(fn) {
  bildQuelle = typeof fn === 'function' ? fn : null;
}

const istBildDaten = (v) => typeof v === 'string' && /^data:image\/[a-z0-9.+-]+[;,]/i.test(v);

/// alle Bild-Kennungen eines Dokuments (Seiten, Gruppen, Papierkorb), ohne Doppelte
export function bildKennungen(dok) {
  const menge = new Set();
  const seite = (s) => {
    if (!s || !Array.isArray(s.objekte)) return;
    const sammle = (liste) => {
      for (const o of liste) {
        if (!o) continue;
        if (o.typ === 'bild' && typeof o.quelle === 'string' && o.quelle) menge.add(o.quelle);
        if (Array.isArray(o.objekte)) sammle(o.objekte);     // Gruppen
      }
    };
    sammle(s.objekte);
  };
  for (const s of (dok && dok.seiten) || []) seite(s);
  for (const e of (dok && dok.papierkorb) || []) seite(e && e.seite);
  return Array.from(menge);
}

/// Dokument → JSON-Text der Datei (lokale Felder wie seite.ansicht bleiben erhalten).
/// bilder: { kennung: data:-URL } – sonst aus dok.bilder bzw. der angemeldeten Bildquelle
export function alsDatei(dok, bilder = null) {
  const aus = { ...dok, format: FORMAT, app: 'geotafel', version: VERSION };
  delete aus.bilder;
  const kennungen = bildKennungen(dok);
  if (kennungen.length) {
    const tabelle = {};
    for (const q of kennungen) {
      const daten = (bilder && bilder[q]) || (dok.bilder && dok.bilder[q]) || (bildQuelle ? bildQuelle(q) : null);
      if (istBildDaten(daten)) tabelle[q] = daten;
    }
    if (Object.keys(tabelle).length) aus.bilder = tabelle;
  }
  return JSON.stringify(aus);
}

/// JSON-Text oder Objekt → geprüftes, repariertes Dokument (immer eine eigene Kopie)
export function ausDatei(eingabe) {
  let d;
  if (typeof eingabe === 'string') {
    try { d = JSON.parse(eingabe); } catch (e) { throw fehler('speicher.fehler.unlesbar'); }
  } else {
    try { d = klon(eingabe); } catch (e) { throw fehler('speicher.fehler.unlesbar'); }
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw fehler('speicher.fehler.keineTafel');
  // Datei aus dem Tafel-Ordner eines verschlüsselten Sticks: die Tafel steckt in einer Hülle (js/speicher/nativ.js)
  if (!('format' in d) && typeof d.abgleich === 'number' && d.tafel && typeof d.tafel === 'object' && !Array.isArray(d.tafel)) d = d.tafel;
  if ('app' in d && d.app !== 'geotafel') throw fehler('speicher.fehler.fremdeApp');

  let f = ('format' in d) ? d.format : 0;
  if (typeof f !== 'number' || !Number.isInteger(f) || f < 0) throw fehler('speicher.fehler.keineTafel');
  if (f > FORMAT) throw fehler('speicher.fehler.zuNeu');
  if (f === 0 && !('app' in d) && !Array.isArray(d.blaetter) && !Array.isArray(d.seiten)) {
    throw fehler('speicher.fehler.keineTafel');
  }
  while (f < FORMAT) {
    const fn = MIGRATIONEN[f];
    if (!fn) throw fehler('speicher.fehler.zuAlt');
    d = fn(d) || d;
    f += 1;
    d.format = f;
  }
  return repariere(d);
}

// MARK: Prüfen und reparieren

const istObjekt = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const istText = (v) => typeof v === 'string' && v.length > 0;

/// true, wenn alle Zahlen endlich sind und Zahlenlisten keine Lücken (null) haben
function zahlenGesund(v) {
  if (typeof v === 'number') return Number.isFinite(v);
  if (Array.isArray(v)) {
    const zahlen = v.some((x) => typeof x === 'number');
    for (const x of v) {
      if (zahlen && (x === null || x === undefined)) return false;
      if (!zahlenGesund(x)) return false;
    }
    return true;
  }
  if (istObjekt(v)) {
    for (const k of Object.keys(v)) if (!zahlenGesund(v[k])) return false;
  }
  return true;
}

function repariereStil(o) {
  const s = istObjekt(o.stil) ? o.stil : {};
  if (!istText(s.farbe)) s.farbe = STANDARD_STIL.farbe;
  if (typeof s.staerke !== 'number' || !(s.staerke > 0)) s.staerke = STANDARD_STIL.staerke;
  if (!istText(s.art)) s.art = STANDARD_STIL.art;
  o.stil = s;
}

/// Objekt prüfen; null = verwerfen. Unbekannte Typen bleiben unverändert erhalten.
function repariereObjekt(o, ids) {
  if (!istObjekt(o) || !istText(o.typ)) return null;
  if (!zahlenGesund(o)) return null;
  if (!istText(o.id) || ids.has(o.id)) o.id = neueId();
  ids.add(o.id);
  repariereStil(o);
  return o;
}

/// Objekt-ids müssen je Seite eindeutig sein (Operationen nennen Seite und id)
function repariereSeite(s, seitenIds) {
  if (!istObjekt(s)) return null;
  const objektIds = new Set();
  if (!istText(s.id) || seitenIds.has(s.id)) s.id = neueId();
  seitenIds.add(s.id);
  const std = neueSeite();
  if (!istText(s.papier)) s.papier = std.papier;
  if (!istText(s.tafel)) s.tafel = std.tafel;
  const liste = Array.isArray(s.objekte) ? s.objekte : [];
  s.objekte = [];
  for (const o of liste) {
    const r = repariereObjekt(o, objektIds);
    if (r) s.objekte.push(r);
  }
  if ('ansicht' in s) {
    const a = s.ansicht;
    const gut = istObjekt(a) && Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.z) && a.z > 0;
    if (!gut) delete s.ansicht;
  }
  return s;
}

/// Bildtabelle prüfen: nur Bilddaten, nur benutzte Kennungen; leer → Feld entfernen
function repariereBilder(d) {
  const roh = istObjekt(d.bilder) ? d.bilder : {};
  delete d.bilder;
  const tabelle = {};
  for (const q of bildKennungen(d)) if (istBildDaten(roh[q])) tabelle[q] = roh[q];
  if (Object.keys(tabelle).length) d.bilder = tabelle;
}

function repariere(d) {
  d.format = FORMAT;
  d.app = 'geotafel';
  if (!istText(d.version)) d.version = VERSION;
  if (!istText(d.id)) d.id = neueId();
  if (typeof d.titel !== 'string') d.titel = '';
  if (!istObjekt(d.massstaebe)) d.massstaebe = {};

  const seitenIds = new Set();
  const seiten = Array.isArray(d.seiten) ? d.seiten : [];
  d.seiten = [];
  for (const s of seiten) {
    const r = repariereSeite(s, seitenIds);
    if (r) d.seiten.push(r);
  }
  if (!d.seiten.length) d.seiten.push(neueSeite());

  // Papierkorb des Dokuments: gelöschte Seiten; doppelte Seiten fallen weg
  const korb = Array.isArray(d.papierkorb) ? d.papierkorb : [];
  d.papierkorb = [];
  for (const e of korb) {
    if (!istObjekt(e) || !istObjekt(e.seite) || !istText(e.seite.id) || seitenIds.has(e.seite.id)) continue;
    const s = repariereSeite(e.seite, seitenIds);
    if (!s) continue;
    e.index = (Number.isInteger(e.index) && e.index >= 0) ? e.index : 0;
    e.zeit = Number.isFinite(e.zeit) ? e.zeit : 0;
    d.papierkorb.push(e);
  }
  repariereBilder(d);
  return d;
}
