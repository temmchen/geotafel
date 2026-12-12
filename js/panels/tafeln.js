// tafeln.js – Fenster „Meine Tafeln“ (Ereignis 'tafeln-oeffnen'): gespeicherte Tafeln anlegen, öffnen,
// umbenennen, duplizieren, löschen (Papierkorb mit Rückgängig), wiederherstellen und endgültig löschen.
import { fenster } from '../oberflaeche/fenster.js';
import { meldung, frage } from '../oberflaeche/meldung.js';
import { symbol } from '../oberflaeche/symbole.js';
import { sprache } from '../i18n.js';
import * as db from '../speicher/indexeddb.js';
import { neueTafel, oeffneTafel, benenneUm, dupliziere, entferneTafel } from '../speicher/autospeichern.js';

let k = null;
let f = null;
let wurzel = null;
let umbenennen = null;       // id der Tafel, deren Titel gerade bearbeitet wird
let zeichnet = 0;            // Zähler gegen veraltete Listen

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}

/// Knopf mit Symbol und kurzer Beschriftung
function knopf(sym, text, fn, klasse = '') {
  const b = el('button', 'tafeln-knopf ' + klasse);
  b.type = 'button';
  b.setAttribute('aria-label', text);
  b.innerHTML = symbol(sym);
  b.append(el('span', 'tafeln-knopf-text', text));
  b.addEventListener('click', fn);
  return b;
}

function datum(zeit, mitUhr = true) {
  if (!zeit) return '';
  const opt = mitUhr
    ? { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: '2-digit', year: 'numeric' };
  try { return new Intl.DateTimeFormat(sprache(), opt).format(new Date(zeit)); } catch (e) { return new Date(zeit).toLocaleString(); }
}

/// Anzeigename: Titel oder „Tafel vom <Datum>“
export function anzeigeName(e) {
  return (e.titel && e.titel.trim()) || k.t('tafeln.ohneTitel', datum(e.erstellt, false));
}

const seitenText = (n) => (n === 1 ? k.t('tafeln.eineSeite') : k.t('tafeln.seiten', n));

function istLeer(dok) {
  return !!dok && !dok.titel && dok.seiten.length === 1 && dok.seiten[0].objekte.length === 0;
}

async function fehlerSicher(fn) {
  try { await fn(); } catch (e) {
    if (typeof console !== 'undefined') console.error(e);
    meldung(k.t(e && e.schluessel ? e.schluessel : 'speicher.fehler.sichern'), { art: 'fehler' });
  }
  zeichne();
}

// MARK: Handlungen

function oeffnen(id) {
  fehlerSicher(async () => { await oeffneTafel(k, id); });
}

function neu() {
  fehlerSicher(async () => { await neueTafel(k); });
}

function duplizieren(id) {
  fehlerSicher(async () => { await dupliziere(k, id); });
}

function loeschen(e) {
  const name = anzeigeName(e);
  fehlerSicher(async () => {
    const war = e.id === k.zustand.tafelId;
    const { neu: angelegt } = await entferneTafel(k, e.id);
    meldung(k.t('tafeln.geloescht', name), {
      dauer: 8000,
      aktion: {
        text: k.t('tafeln.rueckgaengig'),
        fn: () => fehlerSicher(async () => {
          await db.stelleWiederHer(e.id);
          if (!war) return;
          await oeffneTafel(k, e.id);
          // die dabei angelegte leere Tafel wieder entfernen, solange sie unberührt ist
          if (angelegt) {
            const x = await db.lade(angelegt);
            if (x && istLeer(x.dok)) await db.loescheEndgueltig(angelegt);
          }
        }),
      },
    });
  });
}

function wiederherstellen(id) {
  fehlerSicher(async () => { await db.stelleWiederHer(id); });
}

async function endgueltig(e) {
  const ja = await frage({
    titel: k.t('tafeln.endgueltig.titel'),
    text: k.t('tafeln.endgueltig.text', anzeigeName(e)),
    ja: k.t('tafeln.endgueltig.ja'),
    nein: k.t('tafeln.abbrechen'),
    gefaehrlich: true,
  });
  if (ja) fehlerSicher(async () => { await db.loescheEndgueltig(e.id); });
}

function beginneUmbenennen(id) {
  umbenennen = id;
  zeichne().then(() => {
    const feld = wurzel && wurzel.querySelector('.tafeln-feld');
    if (feld) { feld.focus(); feld.select(); }
  });
}

function beendeUmbenennen(id, titel) {
  umbenennen = null;
  if (titel === null) { zeichne(); return; }
  fehlerSicher(async () => { await benenneUm(k, titel, id); });
}

// MARK: Darstellung

function zeile(e) {
  const aktuell = e.id === k.zustand.tafelId;
  const li = el('li', 'tafeln-eintrag' + (aktuell ? ' aktuell' : ''));
  if (aktuell) li.setAttribute('aria-current', 'true');

  if (umbenennen === e.id) {
    const form = el('form', 'tafeln-umbenennen');
    const feld = el('input', 'tafeln-feld');
    feld.type = 'text';
    feld.value = e.titel || '';
    feld.placeholder = anzeigeName({ ...e, titel: '' });
    feld.maxLength = 120;
    feld.setAttribute('aria-label', k.t('tafeln.titelFeld'));
    feld.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); beendeUmbenennen(e.id, null); } });
    form.addEventListener('submit', (ev) => { ev.preventDefault(); beendeUmbenennen(e.id, feld.value); });
    const ok = knopf('haken', k.t('tafeln.uebernehmen'), () => {}, 'akzent');
    ok.type = 'submit';
    form.append(feld, ok, knopf('schliessen', k.t('tafeln.abbrechen'), () => beendeUmbenennen(e.id, null)));
    li.append(form);
    return li;
  }

  const haupt = el('button', 'tafeln-oeffnen');
  haupt.type = 'button';
  haupt.append(el('span', 'tafeln-titel', anzeigeName(e)));
  const info = [datum(e.geaendert), seitenText(e.seitenzahl || 1)];
  if (aktuell) info.unshift(k.t('tafeln.aktuell'));
  haupt.append(el('span', 'tafeln-info', info.join(' · ')));
  haupt.setAttribute('aria-label', k.t('tafeln.oeffnen') + ': ' + anzeigeName(e));
  haupt.addEventListener('click', () => oeffnen(e.id));

  const knoepfe = el('div', 'tafeln-knoepfe');
  knoepfe.append(
    knopf('stift', k.t('tafeln.umbenennen'), () => beginneUmbenennen(e.id)),
    knopf('duplizieren', k.t('tafeln.duplizieren'), () => duplizieren(e.id)),
    knopf('papierkorb', k.t('tafeln.loeschen'), () => loeschen(e), 'gefahr'),
  );
  li.append(haupt, knoepfe);
  return li;
}

function korbZeile(e) {
  const li = el('li', 'tafeln-eintrag geloescht');
  const text = el('div', 'tafeln-oeffnen');
  text.append(el('span', 'tafeln-titel', anzeigeName(e)));
  text.append(el('span', 'tafeln-info', k.t('tafeln.geloeschtAm', datum(e.geloescht)) + ' · ' + seitenText(e.seitenzahl || 1)));
  const knoepfe = el('div', 'tafeln-knoepfe');
  knoepfe.append(
    knopf('oeffnen', k.t('tafeln.wiederherstellen'), () => wiederherstellen(e.id)),
    knopf('papierkorb', k.t('tafeln.endgueltig'), () => endgueltig(e), 'gefahr'),
  );
  li.append(text, knoepfe);
  return li;
}

/// baut den Inhalt neu auf (nur wenn das Fenster offen ist)
async function zeichne() {
  if (!wurzel || (f && f.offen === false)) return;
  const nr = ++zeichnet;
  let alle;
  try { alle = await db.liste(); } catch (e) { alle = []; }
  if (nr !== zeichnet) return;
  const aktiv = alle.filter((e) => !e.geloescht);
  const korb = alle.filter((e) => e.geloescht).sort((a, b) => b.geloescht - a.geloescht);
  const offenKorb = !!wurzel.querySelector('details[open]');

  wurzel.textContent = '';
  const kopf = el('div', 'tafeln-kopf');
  kopf.append(knopf('plus', k.t('tafeln.neu'), neu, 'akzent'));
  wurzel.append(kopf);

  const liste = el('ul', 'tafeln-liste');
  liste.setAttribute('aria-label', k.t('tafeln.titel'));
  for (const e of aktiv) liste.append(zeile(e));
  wurzel.append(liste);

  const det = el('details', 'tafeln-papierkorb');
  if (offenKorb) det.open = true;
  const sum = el('summary', 'tafeln-papierkorb-kopf');
  sum.innerHTML = symbol('papierkorb');
  sum.append(el('span', '', k.t('tafeln.papierkorb', korb.length)));
  det.append(sum);
  if (korb.length) {
    const kl = el('ul', 'tafeln-liste');
    for (const e of korb) kl.append(korbZeile(e));
    det.append(kl);
  } else {
    det.append(el('p', 'tafeln-hinweis', k.t('tafeln.papierkorbLeer')));
  }
  det.append(el('p', 'tafeln-hinweis', k.t('tafeln.papierkorbHinweis')));
  wurzel.append(det);
}

export function einrichten(kontext) {
  k = kontext;
  wurzel = el('div', 'tafeln');
  f = fenster({ id: 'tafeln', titel: 'tafeln.titel', inhalt: wurzel, breite: 420, hoehe: 560, klasse: 'tafeln-fenster' });
  if (!wurzel.isConnected && f && f.inhalt && f.inhalt !== wurzel && f.inhalt.append) f.inhalt.append(wurzel);

  k.an('tafeln-oeffnen', () => {
    f.umschalten();
    umbenennen = null;
    zeichne();
  });
  // Liste aktuell halten (nicht während des Umbenennens, damit das Eingabefeld bleibt)
  const auffrischen = () => { if (umbenennen === null) zeichne(); };
  k.an('gespeichert', auffrischen);
  k.an('dokument', auffrischen);
  k.an('sprache', () => zeichne());
}
