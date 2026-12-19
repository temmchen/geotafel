// datei.js – Tafel als Datei sichern und wieder öffnen (Dateiformat .geotafel, siehe modell/format.js).
// Aktionen 'dateiSichern' und 'dateiOeffnen' (Werkzeugleiste, Gruppe „Einfügen“). Gilt für die Internet- und die
// Stick-Fassung – auf dem Stick ist die Datei der Weg, Tafeln mitzunehmen (Schul-PCs löschen oft das Browserprofil).
//
// Sichern: Wo der Browser Dateien beschreiben darf (showSaveFilePicker: Edge, Chrome), wird einmal eine Datei
// gewählt; danach schreibt jede Änderung 2 s nach der letzten Operation, beim Verbergen und beim Schließen der
// Seite in dieselbe Datei. Eine kleine Anzeige zeigt „gesichert in <Datei> · <Uhrzeit>“; schlägt das Schreiben
// fehl (Stick abgezogen), erscheint eine deutliche Meldung, und die Anzeige bleibt rot, bis es wieder klappt.
// Die Bindung gilt nur für die Tafel, für die sie gewählt wurde; wird eine andere geöffnet, endet sie.
// Ohne diese Schnittstelle (Firefox, Safari): Herunterladen über einen Link mit Blob.
// Öffnen: showOpenFilePicker bzw. <input type=file>; die Datei wird zur neuen Tafel in „Meine Tafeln“ und
// geöffnet; ab dann (wo möglich) Sichern in dieselbe Datei.
// Stick-Fassung: beim allerersten Start ein Hinweis, wie man Tafeln mitnimmt (einmalig, localStorage).
import { registriereAktion } from '../werkzeuge/register.js';
import { registriereSymbol } from '../oberflaeche/symbole.js';
import { meldung } from '../oberflaeche/meldung.js';
import { alsDatei, ausDatei, ENDUNG, MIME } from '../modell/format.js';
import { neueId } from '../modell/objekte.js';
import * as db from '../speicher/indexeddb.js';
import { sofort, oeffneTafel } from '../speicher/autospeichern.js';
import { istStick, istSchulstick } from '../kern/umgebung.js';
import { sprache } from '../i18n.js';

const VERZUG = 2000;                       // ms nach der letzten Änderung
const HINWEIS = 'geotafel.stick.hinweis';   // localStorage: Hinweis der Stick-Fassung gezeigt

let k = null;
let ziel = null;            // { griff, name, tafelId, dok } – Datei, in die automatisch gesichert wird
let timer = 0;
let schmutzig = false;
let schlange = Promise.resolve();
let stand = null;           // { art: 'verbunden' | 'gesichert' | 'fehler', name, zeit }
let fehlerGemeldet = false;
let anzeigeEl = null;
let feldEl = null;

const kannSchreiben = () => typeof window.showSaveFilePicker === 'function';
const kannWaehlen = () => typeof window.showOpenFilePicker === 'function';

registriereSymbol('dateiSichern',
  '<path d="M5.5 3.5h10l3 3v12a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z"/>' +
  '<path d="M8 3.5v4.5h7V3.5"/><rect x="7.5" y="12.5" width="9" height="6" rx="1"/>');
registriereSymbol('dateiOeffnen',
  '<path d="M3.5 18.5V6A1.5 1.5 0 0 1 5 4.5h4l2 2.5h8a1.5 1.5 0 0 1 1.5 1.5v2"/>' +
  '<path d="M3.5 18.5l2.6-6.6a1.5 1.5 0 0 1 1.4-.9h13a1 1 0 0 1 .9 1.4l-2.3 5.6a1.5 1.5 0 0 1-1.4 1H5a1.5 1.5 0 0 1-1.5-1.5z"/>');

registriereAktion({ id: 'dateiSichern', leiste: false, gruppe: 'einfuegen', einfach: true, ausfuehren: (kk) => { k = k || kk; sichern(); } });
registriereAktion({ id: 'dateiOeffnen', leiste: false, gruppe: 'einfuegen', einfach: true, ausfuehren: (kk) => { k = k || kk; oeffnen(); } });

// MARK: Hilfen

function uhr(zeit) {
  try { return new Intl.DateTimeFormat(sprache(), { hour: '2-digit', minute: '2-digit' }).format(new Date(zeit)); } catch (e) {
    return new Date(zeit).toTimeString().slice(0, 5);
  }
}

/// Dateiname aus dem Titel: ohne Zeichen, die Windows oder macOS nicht erlauben
export function dateiName(titel, ersatz = 'Tafel') {
  const s = String(titel || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim()
    .replace(/^[.\s-]+/, '').slice(0, 80).trim();
  return (s || ersatz) + ENDUNG;
}

function vorschlag() {
  const dok = k.zustand.dok;
  let datum = '';
  try { datum = new Intl.DateTimeFormat(sprache(), { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date()); } catch (e) { datum = ''; }
  return dateiName(dok.titel, k.t('tafeln.ohneTitel', datum));
}

const typen = () => [{ description: k.t('datei.typ'), accept: { [MIME]: [ENDUNG] } }];

const abgebrochen = (e) => !!e && e.name === 'AbortError';

// MARK: Anzeige „gesichert in …“

function anzeige() {
  if (anzeigeEl && anzeigeEl.isConnected) return anzeigeEl;
  anzeigeEl = document.createElement('div');
  anzeigeEl.className = 'datei-anzeige';
  anzeigeEl.setAttribute('role', 'status');
  anzeigeEl.setAttribute('aria-live', 'polite');
  Object.assign(anzeigeEl.style, {
    position: 'absolute', zIndex: '20', pointerEvents: 'none', maxWidth: '45vw', overflow: 'hidden',
    textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '4px 10px', borderRadius: '999px',
    font: '600 0.75rem/1.3 system-ui, sans-serif', boxShadow: 'var(--schatten)',
  });
  k.app.appendChild(anzeigeEl);
  return anzeigeEl;
}

/// Ecke, die weder Werkzeug- noch Dauerleiste belegt
function platziereAnzeige(el) {
  const lage = (k.einstellungen && k.einstellungen.leiste) || 'unten';
  const rand = '8px';
  Object.assign(el.style, { top: '', bottom: '', left: '', right: '' });
  if (lage === 'unten') Object.assign(el.style, { top: `calc(env(safe-area-inset-top, 0px) + ${rand})`, left: `calc(env(safe-area-inset-left, 0px) + ${rand})` });
  else if (lage === 'links') Object.assign(el.style, { bottom: `calc(env(safe-area-inset-bottom, 0px) + ${rand})`, right: `calc(env(safe-area-inset-right, 0px) + ${rand})` });
  else Object.assign(el.style, { bottom: `calc(env(safe-area-inset-bottom, 0px) + ${rand})`, left: `calc(env(safe-area-inset-left, 0px) + ${rand})` });
}

function zeigeStand() {
  if (!stand) { if (anzeigeEl) anzeigeEl.hidden = true; return; }
  const el = anzeige();
  el.hidden = false;
  platziereAnzeige(el);
  const fehler = stand.art === 'fehler';
  el.dataset.art = stand.art;
  el.style.background = fehler ? 'var(--gefahr)' : 'var(--flaeche)';
  el.style.color = fehler ? '#fff' : 'var(--schrift-leise)';
  el.style.opacity = fehler ? '1' : '0.9';
  if (stand.text) el.textContent = stand.text;
  else if (stand.art === 'gesichert') el.textContent = k.t('datei.gesichert', stand.name, uhr(stand.zeit));
  else if (stand.art === 'verbunden') el.textContent = k.t('datei.verbunden', stand.name);
  else el.textContent = k.t('datei.nichtGesichert', stand.name);
  el.title = el.textContent;
  el.setAttribute('aria-label', k.t('datei.anzeige') + ': ' + el.textContent);
}

/// Stand der Sicherung auf dem Schulstick ({ art: 'verbunden' | 'gesichert' | 'fehler', text }) – gezeigt, solange
/// die Tafel nicht zusätzlich mit einer Datei verbunden ist (dann gilt deren Anzeige)
let stickStand = null;
export function zeigeStickStand(s) {
  stickStand = s && s.text ? { art: s.art, text: s.text, zeit: Date.now() } : null;
  if (ziel) {
    // eine Datei ist verbunden: ihre Anzeige gilt – außer der Stick lässt sich nicht beschreiben
    if (stickStand && stickStand.art === 'fehler' && stand && stand.art !== 'fehler') { stand = stickStand; zeigeStand(); }
    else if (stand && stand.text && !(stickStand && stickStand.art === 'fehler')) { stand = { art: 'verbunden', name: ziel.name, zeit: Date.now() }; zeigeStand(); }
    return;
  }
  stand = stickStand;
  zeigeStand();
}

// MARK: automatisch in dieselbe Datei schreiben

/// verbindet die aktuelle Tafel mit einer Datei (Griff aus der Dateiauswahl)
function verbinde(griff) {
  ziel = { griff, name: griff.name || vorschlag(), tafelId: k.zustand.tafelId, dok: k.zustand.dok };
  fehlerGemeldet = false;
  stand = { art: 'verbunden', name: ziel.name, zeit: Date.now() };
  zeigeStand();
}

function loese() {
  ziel = null;
  schmutzig = false;
  if (timer) { clearTimeout(timer); timer = 0; }
  stand = stickStand;
  zeigeStand();
}

function meldeFehler(z) {
  if (fehlerGemeldet) return;
  fehlerGemeldet = true;
  meldung(k.t('datei.fehler.schreiben', z.name), {
    dauer: 15000,
    art: 'fehler',
    aktion: { text: k.t('datei.neuWaehlen'), fn: () => sichern() },
  });
}

async function schreibe() {
  const z = ziel;
  if (!z || !schmutzig) return;
  schmutzig = false;
  try {
    const g = z.griff;
    if (typeof g.queryPermission === 'function' && (await g.queryPermission({ mode: 'readwrite' })) !== 'granted') {
      const r = typeof g.requestPermission === 'function' ? await g.requestPermission({ mode: 'readwrite' }) : 'denied';
      if (r !== 'granted') throw new Error('keine Schreiberlaubnis');
    }
    const w = await g.createWritable();
    try {
      await w.write(alsDatei(z.dok));
      await w.close();
    } catch (e) {
      try { await w.abort(); } catch (x) { /* schon zu */ }
      throw e;
    }
    if (ziel !== z) return;
    fehlerGemeldet = false;
    stand = { art: 'gesichert', name: z.name, zeit: Date.now() };
    zeigeStand();
  } catch (e) {
    if (typeof console !== 'undefined') console.warn(e);
    if (ziel !== z) return;
    schmutzig = true;
    stand = { art: 'fehler', name: z.name, zeit: Date.now() };
    zeigeStand();
    meldeFehler(z);
  }
}

/// sofort in die Datei schreiben (wartet auf laufende Schreibvorgänge)
export function sichereDatei() {
  if (timer) { clearTimeout(timer); timer = 0; }
  schlange = schlange.then(schreibe, schreibe);
  return schlange;
}

function plane() {
  if (!ziel) return;
  schmutzig = true;
  if (timer) clearTimeout(timer);
  timer = setTimeout(sichereDatei, VERZUG);
}

// MARK: Sichern

/// Datei herunterladen (Firefox, Safari und überall ohne showSaveFilePicker)
function herunterladen() {
  const name = vorschlag();
  const blob = new Blob([alsDatei(k.zustand.dok)], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  k.app.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  meldung(k.t('datei.heruntergeladen', name, uhr(Date.now())), { dauer: 6000 });
}

export async function sichern() {
  if (!kannSchreiben()) { herunterladen(); return; }
  let griff;
  try {
    griff = await window.showSaveFilePicker({
      suggestedName: (ziel && ziel.tafelId === k.zustand.tafelId) ? ziel.name : vorschlag(),
      types: typen(),
    });
  } catch (e) {
    if (abgebrochen(e)) return;
    // vom Browser verweigert (z. B. ohne Bedienung des Nutzers): herunterladen
    if (typeof console !== 'undefined') console.warn(e);
    herunterladen();
    return;
  }
  // eine bisherige Bindung erst fertig schreiben
  if (ziel) await sichereDatei();
  verbinde(griff);
  schmutzig = true;
  await sichereDatei();
}

// MARK: Öffnen

/// übernimmt den Inhalt einer Datei als neue Tafel und öffnet sie; griff = Datei zum Weitersichern (oder null)
async function uebernimm(text, dateiname, griff) {
  let dok;
  try { dok = ausDatei(text); } catch (e) {
    meldung(k.t(e && e.schluessel ? e.schluessel : 'datei.fehler.lesen'), { dauer: 8000, art: 'fehler' });
    return false;
  }
  const name = String(dateiname || '').replace(/\.geotafel$/i, '').trim();
  if (!dok.titel && name) dok.titel = name;
  if (ziel) await sichereDatei();
  await sofort();
  const id = neueId();
  const jetzt = Date.now();
  await db.sichere({ id, titel: dok.titel || '', erstellt: jetzt, geaendert: jetzt, geloescht: null, seitenzahl: dok.seiten.length, dok });
  if (!await oeffneTafel(k, id)) return false;
  if (griff && typeof griff.createWritable === 'function') {
    verbinde(griff);
    meldung(k.t('datei.geoeffnet', griff.name || dateiname), { dauer: 6000 });
  } else {
    meldung(k.t('datei.geoeffnetKopie', dateiname), { dauer: 8000 });
  }
  return true;
}

/// verstecktes Dateifeld (ein Feld für die ganze Sitzung)
function feld() {
  if (feldEl && feldEl.isConnected) return feldEl;
  feldEl = document.createElement('input');
  feldEl.type = 'file';
  feldEl.accept = ENDUNG;
  feldEl.className = 'datei-feld';
  feldEl.hidden = true;
  feldEl.tabIndex = -1;
  feldEl.setAttribute('aria-hidden', 'true');
  feldEl.addEventListener('change', async () => {
    const f = feldEl.files && feldEl.files[0];
    feldEl.value = '';
    if (!f) return;
    try { await uebernimm(await f.text(), f.name, null); } catch (e) {
      if (typeof console !== 'undefined') console.error(e);
      meldung(k.t('datei.fehler.lesen'), { dauer: 8000, art: 'fehler' });
    }
  });
  k.app.appendChild(feldEl);
  return feldEl;
}

export async function oeffnen() {
  if (!kannWaehlen()) { feld().click(); return; }
  let griff;
  try {
    [griff] = await window.showOpenFilePicker({ types: typen(), multiple: false });
  } catch (e) {
    if (abgebrochen(e)) return;
    if (typeof console !== 'undefined') console.warn(e);
    feld().click();
    return;
  }
  try {
    const f = await griff.getFile();
    await uebernimm(await f.text(), f.name, griff);
  } catch (e) {
    if (typeof console !== 'undefined') console.error(e);
    meldung(k.t('datei.fehler.lesen'), { dauer: 8000, art: 'fehler' });
  }
}

// MARK: Start

function stickHinweis() {
  let gezeigt = false;
  try { gezeigt = localStorage.getItem(HINWEIS) === '1'; } catch (e) { gezeigt = false; }
  if (gezeigt) return;
  try { localStorage.setItem(HINWEIS, '1'); } catch (e) { /* ohne localStorage: jedes Mal */ }
  meldung(k.t('datei.stick.hinweis'), {
    dauer: 20000,
    aktion: { text: k.t('datei.stick.jetzt'), fn: () => sichern() },
  });
}

export function einrichten(kontext) {
  k = kontext;
  k.an('operation', () => { if (ziel && k.zustand.dok === ziel.dok) plane(); });
  k.an('dokument', () => {
    if (!ziel) return;
    if (k.zustand.tafelId === ziel.tafelId) { ziel.dok = k.zustand.dok; plane(); return; }
    // andere Tafel geöffnet: Ausstehendes noch in die alte Datei schreiben, dann lösen
    const alt = ziel;
    if (schmutzig) sichereDatei().then(() => { if (ziel === alt) loese(); });
    else loese();
  });
  k.an('sprache', zeigeStand);
  k.an('einstellungen', ({ name }) => { if (name === 'leiste' && anzeigeEl && !anzeigeEl.hidden) platziereAnzeige(anzeigeEl); });
  const sofortSichern = () => { if (ziel && schmutzig) sichereDatei(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sofortSichern(); });
  window.addEventListener('pagehide', sofortSichern);
  // auf dem Schulstick sichert die Ablage des Sticks von selbst (js/speicher/stick.js); nur wenn sie fehlt, gilt der Hinweis
  if (istSchulstick()) k.an('schulstick', ({ verbunden }) => { if (!verbunden) stickHinweis(); });
  else if (istStick()) stickHinweis();
}
