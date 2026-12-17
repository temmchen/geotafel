// indexeddb.js – die Tafeln im Browser: Datenbank „geotafel“ (Version 1) mit den Speichern
//   tafeln  { id, titel, geaendert, erstellt, geloescht (Zeit oder null), seitenzahl, dok }
//   meta    Schlüssel → Wert (z. B. 'letzte' = id der zuletzt geöffneten Tafel)
// Alle Funktionen liefern Promises. Ohne IndexedDB (privater Modus, gesperrt) läuft alles im Arbeitsspeicher
// weiter; das wird einmal gemeldet.
import { klon } from '../modell/objekte.js';
import { t } from '../i18n.js';

const NAME = 'geotafel';
const VERSION_DB = 1;
const TAG = 24 * 60 * 60 * 1000;

let offen = null;               // Promise<IDBDatabase | null>
const ersatz = { tafeln: new Map(), meta: new Map() };

const OEFFNEN_FRIST_MS = 4000;   // so lange darf das Öffnen der Datenbank dauern

function ersatzMelden() {
  // erst bei Bedarf laden: das Modul bleibt ohne DOM ladbar
  import('../oberflaeche/meldung.js')
    .then((m) => m.meldung(t('speicher.nurArbeitsspeicher'), { dauer: 8000 }))
    .catch(() => {});
}

function datenbank() {
  if (offen) return offen;
  offen = new Promise((fertig) => {
    let idb = null;
    try { idb = (typeof indexedDB !== 'undefined') ? indexedDB : null; } catch (e) { idb = null; }
    if (!idb) { ersatzMelden(); fertig(null); return; }
    let anfrage;
    try { anfrage = idb.open(NAME, VERSION_DB); } catch (e) { ersatzMelden(); fertig(null); return; }
    // antwortet die Datenbank nicht (beschädigtes Profil, anderer Tab blockiert, gesperrter Speicher), startet die
    // Tafel nach kurzer Frist im Arbeitsspeicher statt leer zu bleiben
    let entschieden = false;
    const frist = setTimeout(() => {
      if (entschieden) return;
      entschieden = true;
      ersatzMelden();
      fertig(null);
    }, OEFFNEN_FRIST_MS);
    anfrage.onupgradeneeded = () => {
      const db = anfrage.result;
      if (!db.objectStoreNames.contains('tafeln')) db.createObjectStore('tafeln', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    anfrage.onsuccess = () => {
      const db = anfrage.result;
      if (entschieden) { try { db.close(); } catch (e) { /* schon zu */ } return; }   // zu spät: es gilt der Arbeitsspeicher
      entschieden = true;
      clearTimeout(frist);
      // eine neuere Fassung in einem anderen Tab will umbauen: Verbindung freigeben
      db.onversionchange = () => { db.close(); offen = null; };
      fertig(db);
    };
    anfrage.onerror = () => {
      if (entschieden) return;
      entschieden = true;
      clearTimeout(frist);
      ersatzMelden();
      fertig(null);
    };
    anfrage.onblocked = () => { /* wartet, bis andere Tabs freigeben */ };
  });
  return offen;
}

/// führt fn(speicher) in einer Transaktion aus; liefert das Ergebnis von fn (Wert oder IDBRequest)
async function mit(name, art, fn) {
  const db = await datenbank();
  if (!db) return fn(null);
  return new Promise((fertig, fehler) => {
    let tx;
    try { tx = db.transaction(name, art); } catch (e) { fehler(e); return; }
    let ergebnis;
    tx.oncomplete = () => fertig(ergebnis && typeof ergebnis === 'object' && 'readyState' in ergebnis ? ergebnis.result : ergebnis);
    tx.onerror = () => fehler(tx.error);
    tx.onabort = () => fehler(tx.error || new Error('abgebrochen'));
    try { ergebnis = fn(tx.objectStore(name)); } catch (e) { try { tx.abort(); } catch (x) { /* schon vorbei */ } fehler(e); }
  });
}

const ohneDok = ({ dok, ...rest }) => rest;

/// alle Tafeln ohne Inhalt (auch die im Papierkorb), die zuletzt geänderte zuerst
export async function liste() {
  const alle = await mit('tafeln', 'readonly', (s) => (s ? s.getAll() : Array.from(ersatz.tafeln.values())));
  return (alle || []).map(ohneDok).sort((a, b) => (b.geaendert || 0) - (a.geaendert || 0));
}

/// eine Tafel mit Inhalt oder null
export async function lade(id) {
  const e = await mit('tafeln', 'readonly', (s) => (s ? s.get(id) : klon(ersatz.tafeln.get(id))));
  return e || null;
}

/// legt eine Tafel an oder ersetzt sie; fehlende Felder (erstellt, geaendert, geloescht) kommen vom
/// vorhandenen Eintrag bzw. vom Standard
export function sichere(eintrag) {
  const jetzt = Date.now();
  const ergaenze = (alt) => {
    const e = { ...(alt || {}), ...eintrag };
    for (const k of Object.keys(eintrag)) if (eintrag[k] === undefined && alt && k in alt) e[k] = alt[k];
    if (!e.erstellt) e.erstellt = jetzt;
    if (!e.geaendert) e.geaendert = jetzt;
    if (e.geloescht === undefined) e.geloescht = null;
    if (typeof e.titel !== 'string') e.titel = (e.dok && typeof e.dok.titel === 'string') ? e.dok.titel : '';
    if (!e.seitenzahl) e.seitenzahl = (e.dok && Array.isArray(e.dok.seiten)) ? e.dok.seiten.length : 1;
    return e;
  };
  return mit('tafeln', 'readwrite', (s) => {
    if (!s) { ersatz.tafeln.set(eintrag.id, klon(ergaenze(ersatz.tafeln.get(eintrag.id)))); return true; }
    // Abfrage und Schreiben in derselben Transaktion
    const a = s.get(eintrag.id);
    a.onsuccess = () => s.put(ergaenze(a.result));
    return true;
  });
}

/// ändert einzelne Felder (ohne den Inhalt mitzuschicken); false, wenn die Tafel fehlt
function aendere(id, felder) {
  return mit('tafeln', 'readwrite', (s) => {
    if (!s) {
      const e = ersatz.tafeln.get(id);
      if (!e) return false;
      Object.assign(e, felder);
      return true;
    }
    const a = s.get(id);
    a.onsuccess = () => { if (a.result) s.put({ ...a.result, ...felder }); };
    return a;
  }).then((r) => r !== false && r !== undefined);
}

/// in den Papierkorb
export function loesche(id) { return aendere(id, { geloescht: Date.now() }); }

export function stelleWiederHer(id) { return aendere(id, { geloescht: null }); }

export function loescheEndgueltig(id) {
  return mit('tafeln', 'readwrite', (s) => {
    if (!s) { ersatz.tafeln.delete(id); return true; }
    s.delete(id);
    return true;
  });
}

/// löscht Tafeln, die länger als `tage` im Papierkorb liegen; liefert ihre Anzahl
export async function leerePapierkorbAelterAls(tage = 30) {
  const grenze = Date.now() - tage * TAG;
  const alt = (await liste()).filter((e) => e.geloescht && e.geloescht < grenze);
  for (const e of alt) await loescheEndgueltig(e.id);
  return alt.length;
}

/// id der zuletzt geöffneten Tafel oder null
export async function letzte() {
  const v = await mit('meta', 'readonly', (s) => (s ? s.get('letzte') : ersatz.meta.get('letzte')));
  return v || null;
}

export function merkeLetzte(id) {
  return mit('meta', 'readwrite', (s) => {
    if (!s) { ersatz.meta.set('letzte', id); return true; }
    s.put(id, 'letzte');
    return true;
  });
}

/// true, wenn nur der Arbeitsspeicher benutzt wird
export async function nurArbeitsspeicher() {
  return !(await datenbank());
}
