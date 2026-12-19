// autospeichern.js – lädt beim Start die zuletzt geöffnete Tafel und sichert jede Änderung in IndexedDB:
// nach einer Operation spätestens 1 s später (entprellt 600 ms), nach einem Ausschnitt- oder Seitenwechsel nach
// 2 s, beim Verlassen der Seite sofort. Geschrieben wird immer nur einmal gleichzeitig (Warteschlange).
// Meldet nach jedem Sichern 'gespeichert' { zeit }.
import * as db from './indexeddb.js';
import { ausDatei } from '../modell/format.js';
import { neuesDokument } from '../modell/dokument.js';
import { neueId, klon } from '../modell/objekte.js';
import { meldung } from '../oberflaeche/meldung.js';
import { tafelUmgestellt } from '../zustand.js';

const ENTPRELLEN = 600;
const HOECHSTENS = 1000;
const AUSSCHNITT = 2000;

let kontext = null;
let timer = null;
let faellig = 0;           // Zeitpunkt des geplanten Sicherns
let ersteAenderung = 0;    // erste noch nicht gesicherte Operation
let schmutzig = false;     // etwas zu sichern
let inhalt = false;        // Inhalt geändert (nicht nur der Ausschnitt) → „geändert“ neu setzen
let schlange = Promise.resolve();
let fehlerGemeldet = false;

function meldeFehler(e) {
  if (typeof console !== 'undefined') console.error(e);
  if (fehlerGemeldet) return;
  fehlerGemeldet = true;
  meldung(kontext.t('speicher.fehler.sichern'), { dauer: 8000, art: 'fehler' });
}

/// sichert die aktuelle Tafel (nur wenn sich etwas geändert hat)
async function schreibe() {
  const k = kontext;
  if (!schmutzig || !k || !k.zustand.tafelId) return;
  schmutzig = false;
  const mitInhalt = inhalt;
  inhalt = false;
  const dok = k.zustand.dok;
  const zeit = Date.now();
  try {
    await db.sichere({
      id: k.zustand.tafelId,
      titel: dok.titel || '',
      geaendert: mitInhalt ? zeit : undefined,
      seitenzahl: dok.seiten.length,
      dok,
    });
    fehlerGemeldet = false;
    k.melde('gespeichert', { zeit });
  } catch (e) {
    schmutzig = true;
    inhalt = inhalt || mitInhalt;
    meldeFehler(e);
  }
}

/// sofort sichern (wartet auf laufende Schreibvorgänge)
export function sofort() {
  if (timer) { clearTimeout(timer); timer = null; }
  ersteAenderung = 0;
  schlange = schlange.then(schreibe, schreibe);
  return schlange;
}

/// plant das Sichern; `verschieben` = entprellen (spätere Änderung schiebt hinaus, höchstens bis zur Frist)
function plane(verzug, verschieben) {
  // Seite im Hintergrund (App gewechselt, Fenster verdeckt): der Browser bremst Zeitgeber dort beliebig lange – gleich sichern
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') { sofort(); return; }
  const jetzt = Date.now();
  let ziel = jetzt + verzug;
  if (verschieben) {
    if (!ersteAenderung) ersteAenderung = jetzt;
    ziel = Math.min(ziel, ersteAenderung + HOECHSTENS);
  }
  if (timer && faellig <= ziel && !verschieben) return;
  if (timer) clearTimeout(timer);
  faellig = ziel;
  timer = setTimeout(sofort, Math.max(0, ziel - jetzt));
}

async function legeAn(dok, felder = {}) {
  const id = neueId();
  const jetzt = Date.now();
  await db.sichere({
    id, titel: dok.titel || '', erstellt: jetzt, geaendert: jetzt, geloescht: null,
    seitenzahl: dok.seiten.length, dok, ...felder,
  });
  return id;
}

/// unberührte Tafel: kein Titel, keine Objekte auf irgendeiner Seite
function istLeer(dok) {
  return !!dok && !dok.titel && Array.isArray(dok.seiten) && dok.seiten.every((s) => !(s.objekte || []).length);
}

function leeresDokument(k) {
  const e = k.einstellungen || {};
  return neuesDokument('', { tafel: e.tafel || 'kreide', papier: e.papier || 'punkte' });
}

export async function einrichten(k) {
  kontext = k;
  db.leerePapierkorbAelterAls(30).catch(() => {});

  let geladen = false;
  try {
    const id = await db.letzte();
    const e = id ? await db.lade(id) : null;
    // Einstellung „Immer mit leerer Tafel starten“: die letzte Tafel bleibt in „Meine Tafeln“; war sie selbst noch
    // leer, wird sie weiterbenutzt (sonst sammelten sich leere Tafeln an)
    const leerStart = !!(k.einstellungen && k.einstellungen.startLeer) && !!e && !istLeer(e.dok);
    if (e && !e.geloescht && !leerStart) {
      const dok = ausDatei(e.dok);
      // einmalig beim Wechsel der Vorgabe (1.6.0): eine noch unberührte Tafel in der alten Vorgabe (weiß, kariert)
      // startet mit der neuen; danach bleibt eine leere Tafel so, wie man sie eingestellt hat
      const s = dok.seiten.length === 1 ? dok.seiten[0] : null;
      const v = k.einstellungen || {};
      if (tafelUmgestellt() && s && istLeer(dok) && s.tafel === 'weiss' && s.papier === 'karo5' && !s.lineatur && v.tafel && v.papier) {
        s.tafel = v.tafel;
        s.papier = v.papier;
      }
      k.setzeDokument(dok, id);
      geladen = true;
    }
  } catch (e) {
    meldung(k.t(e && e.schluessel ? e.schluessel : 'speicher.fehler.laden'), { dauer: 8000, art: 'fehler' });
  }
  if (!geladen) {
    // eine leere Tafel in der Vorgabe (grüne Tafel mit Punkten, solange nichts anderes gewählt wurde)
    // (ein schon gefülltes Dokument, z. B. aus einer geöffneten Datei, bleibt, wie es ist)
    let dok = k.zustand.dok;
    if (istLeer(dok)) { dok = leeresDokument(k); k.setzeDokument(dok, null); }
    try {
      const id = await legeAn(dok);
      k.zustand.tafelId = id;
      await db.merkeLetzte(id);
    } catch (e) { meldeFehler(e); }
  }

  k.an('operation', () => { schmutzig = true; inhalt = true; plane(ENTPRELLEN, true); });
  k.an('kamera', () => { schmutzig = true; plane(AUSSCHNITT, false); });
  k.an('seite', () => { schmutzig = true; plane(AUSSCHNITT, false); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sofort(); });
  window.addEventListener('pagehide', () => { sofort(); });
}

/// legt eine leere Tafel an und öffnet sie
export async function neueTafel(k) {
  await sofort();
  const dok = leeresDokument(k);
  const id = await legeAn(dok);
  schmutzig = false;
  k.setzeDokument(dok, id);
  await db.merkeLetzte(id);
  return id;
}

/// öffnet eine gespeicherte Tafel (die aktuelle wird vorher gesichert); false, wenn sie nicht lesbar ist
export async function oeffneTafel(k, id) {
  if (id === k.zustand.tafelId) return true;
  await sofort();
  const e = await db.lade(id);
  if (!e) return false;
  let dok;
  try { dok = ausDatei(e.dok); } catch (x) {
    meldung(k.t(x && x.schluessel ? x.schluessel : 'speicher.fehler.laden'), { dauer: 8000, art: 'fehler' });
    return false;
  }
  if (e.geloescht) await db.stelleWiederHer(id);
  schmutzig = false;
  k.setzeDokument(dok, id);
  await db.merkeLetzte(id);
  return true;
}

/// benennt die aktuelle Tafel um (als Operation, also rückgängig machbar) oder eine andere direkt im Speicher
export async function benenneUm(k, titel, id = k.zustand.tafelId) {
  titel = String(titel || '').trim();
  if (id === k.zustand.tafelId) {
    if ((k.zustand.dok.titel || '') !== titel) k.fuehreAus({ art: 'dok_aendern', felder: { titel } });
    return;
  }
  const e = await db.lade(id);
  if (!e) return;
  e.dok.titel = titel;
  await db.sichere({ ...e, titel, geaendert: Date.now() });
}

/// legt eine Kopie der Tafel an (ohne sie zu öffnen); liefert die neue id
export async function dupliziere(k, id = k.zustand.tafelId) {
  if (id === k.zustand.tafelId) await sofort();
  const e = await db.lade(id);
  if (!e) return null;
  const dok = ausDatei(klon(e.dok));
  dok.id = neueId();
  dok.titel = dok.titel ? k.t('tafeln.kopie', dok.titel) : '';
  return legeAn(dok);
}

/// legt die Tafel in den Papierkorb; war es die aktuelle, wird die zuletzt geänderte andere geöffnet
/// oder sofort eine neue leere angelegt. Liefert { neu } = id einer dabei angelegten Tafel oder null.
export async function entferneTafel(k, id) {
  const aktuell = id === k.zustand.tafelId;
  if (aktuell) await sofort();
  await db.loesche(id);
  if (!aktuell) return { neu: null };
  const andere = (await db.liste()).find((e) => !e.geloescht && e.id !== id);
  if (andere && await oeffneTafel(k, andere.id)) return { neu: null };
  return { neu: await neueTafel(k) };
}
