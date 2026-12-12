// i18n.js – Texte in Deutsch, Französisch und Englisch. Jeder Bereich hat eine Sprachdatei
// js/sprachen/<bereich>.js mit { de: {…}, fr: {…}, en: {…} }; js/sprachen/alle.js meldet sie an.

export const SPRACHEN = ['de', 'fr', 'en'];
const texte = { de: {}, fr: {}, en: {} };
let aktuell = 'de';
const hoerer = new Set();

export function ergaenze(bereich) {
  for (const s of SPRACHEN) Object.assign(texte[s], bereich[s] || {});
}

export function sprache() { return aktuell; }

export function setzeSprache(s) {
  if (!SPRACHEN.includes(s) || s === aktuell) return;
  aktuell = s;
  if (typeof document !== 'undefined') { document.documentElement.lang = s; uebersetze(document); }
  for (const fn of hoerer) fn(s);
}

/// ruft fn nach jedem Sprachwechsel auf
export function beiSprachwechsel(fn) { hoerer.add(fn); }

/// Text zum Schlüssel; Platzhalter {0}, {1} … werden ersetzt. Fehlt die Übersetzung, gilt der deutsche Text.
export function t(schluessel, ...werte) {
  let s = texte[aktuell][schluessel];
  if (s === undefined) s = texte.de[schluessel];
  if (s === undefined) return schluessel;
  return werte.length ? s.replace(/\{(\d+)\}/g, (m, i) => (werte[i] !== undefined ? werte[i] : m)) : s;
}

export function hat(schluessel) { return texte.de[schluessel] !== undefined; }

/// setzt die Texte aller Elemente mit data-t (Inhalt), data-t-titel (title und aria-label), data-t-aria (nur
/// aria-label), data-t-platz (placeholder)
export function uebersetze(wurzel) {
  for (const el of wurzel.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of wurzel.querySelectorAll('[data-t-titel]')) {
    const s = t(el.dataset.tTitel);
    el.title = s;
    el.setAttribute('aria-label', s);
  }
  for (const el of wurzel.querySelectorAll('[data-t-aria]')) el.setAttribute('aria-label', t(el.dataset.tAria));
  for (const el of wurzel.querySelectorAll('[data-t-platz]')) el.placeholder = t(el.dataset.tPlatz);
}

/// alle Texte (für Tests)
export function alleTexte() { return texte; }

/// Sprache aus URL-Wert, Einstellung oder Browser
export function waehleSprache(...wuensche) {
  for (const w of wuensche) {
    const s = String(w || '').slice(0, 2).toLowerCase();
    if (SPRACHEN.includes(s)) return s;
  }
  return 'de';
}
