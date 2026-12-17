// konfig.js – Einstellungen der Handy-Kopplung. SERVER leer = „Kopplung nicht eingerichtet“: die Tafel arbeitet dann
// vollständig ohne Server, ohne Wartezeit und ohne Fehlermeldung. Tom trägt die Adresse nach der Bereitstellung ein
// (Anleitung: server/README_SERVER.md), z. B. SERVER = 'https://geotafel-kopplung.<konto>.workers.dev'.
// Für Tests lässt sich die Adresse überschreiben – aber NUR, wenn die Seite von localhost / 127.0.0.1 läuft:
// localStorage-Schlüssel `geotafel-server` (z. B. 'http://127.0.0.1:8790').

export const SERVER = 'https://geotafel-kopplung.temmchen.workers.dev';
/// Adresse der veröffentlichten App (steht im QR-Link)
export const OEFFENTLICH = 'https://temmchen.github.io/geotafel/';
/// Anleitung zum Einrichten des Servers
export const ANLEITUNG = 'https://github.com/temmchen/geotafel/blob/main/server/README_SERVER.md';
export const SCHLUESSEL_TEST = 'geotafel-server';

const ENTWICKLUNG = ['localhost', '127.0.0.1', '[::1]', '::1'];

export function istEntwicklung(ort = (typeof location !== 'undefined' ? location : null)) {
  return !!ort && ENTWICKLUNG.includes(ort.hostname);
}

/// Adresse des Servers ohne Schrägstrich am Ende; '' = nicht eingerichtet
export function serverAdresse(ort = (typeof location !== 'undefined' ? location : null),
  speicher = (() => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } })()) {
  let s = SERVER;
  if (istEntwicklung(ort) && speicher) {
    try {
      const t = speicher.getItem(SCHLUESSEL_TEST);
      if (t && /^https?:\/\/[^\s/]+$/.test(t)) s = t;
    } catch (e) { /* gesperrt */ }
  }
  return String(s || '').replace(/\/+$/, '');
}

/// Adresse der App für den QR-Link: öffentlich, bei der Entwicklung die eigene
export function appAdresse(ort = (typeof location !== 'undefined' ? location : null)) {
  if (istEntwicklung(ort)) return ort.origin + ort.pathname.replace(/[^/]*$/, '');
  return OEFFENTLICH;
}

/// WebSocket-Adresse zu einer HTTP-Adresse
export const wsAdresse = (http) => String(http).replace(/^http/, 'ws');
