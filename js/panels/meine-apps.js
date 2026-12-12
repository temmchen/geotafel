// meine-apps.js (Fenster, F18) – Kacheln für die eigenen Web-Apps aus js/meine-apps.json. Eine Kachel öffnet die App
// im Fenster (größenveränderbar) oder – Knopf „Neuer Tab“ – in einem neuen Tab. Über der App lässt sich mit dem
// Laser zeigen: Knopf „Laser“ im Fenster oder das Werkzeug Laser der Tafel legen eine durchsichtige Fläche über die
// App, auf der ein Leuchtpunkt mit verblassender Spur dem Zeiger folgt (nichts davon wird gespeichert).
//   einrichten(k)             Fenster und Aktion „meineApps“ anlegen (einmalig); Ereignis 'meine-apps' { id? } öffnet
//   pruefeListe(daten)        → bereinigte Liste [{ id, kurz, name, url, text }] (nur https://temmchen.github.io/…)
//   appsZustand()             { offen, app, laser, spur } für Tests
import { fenster } from '../oberflaeche/fenster.js';
import { registriereAktion } from '../werkzeuge/register.js';
import { registriereSymbol, hatSymbol, symbol } from '../oberflaeche/symbole.js';
import { meldung } from '../oberflaeche/meldung.js';
import { t, sprache } from '../i18n.js';
import { istStick } from '../kern/umgebung.js';

export const ERLAUBT = 'https://temmchen.github.io/';
const SPUR_MS = 900;

if (!hatSymbol('meineApps')) registriereSymbol('meineApps', '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><path d="M16.75 13.5v6.5M13.5 16.75H20"/>');
if (!hatSymbol('apps-zurueck')) registriereSymbol('apps-zurueck', '<path d="M14.5 5.5L8 12l6.5 6.5"/>');

/// lässt nur vollständige Einträge mit eigener, öffentlicher Adresse durch
export function pruefeListe(daten) {
  const roh = daten && Array.isArray(daten.apps) ? daten.apps : [];
  const ids = new Set();
  const aus = [];
  for (const a of roh) {
    if (!a || typeof a.id !== 'string' || !/^[a-z0-9-]+$/.test(a.id) || ids.has(a.id)) continue;
    if (typeof a.url !== 'string' || !a.url.startsWith(ERLAUBT) || /[\s"'<>]/.test(a.url)) continue;
    if (typeof a.name !== 'string' || !a.name.trim()) continue;
    ids.add(a.id);
    aus.push({ id: a.id, kurz: typeof a.kurz === 'string' ? a.kurz.slice(0, 3) : a.name.slice(0, 2), name: a.name.trim(), url: a.url, text: (a.text && typeof a.text === 'object') ? a.text : {} });
  }
  return aus;
}

let fen = null;
let teile = null;
let liste = null;          // geladene Apps (null = noch nicht geladen)
let app = null;            // geöffnete App
let laserKnopfAn = false;
let werkzeugLaser = false;
const spur = [];
let bild = 0;

export function appsZustand() {
  return { offen: !!fen && fen.offen, app: app ? app.id : null, laser: laserAn(), spur: spur.length, apps: liste ? liste.map((a) => a.id) : null };
}

const laserAn = () => !!app && (laserKnopfAn || werkzeugLaser);

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text != null) e.textContent = text;
  return e;
}

function knopf(klasse, sym, textSchluessel, titelSchluessel, fn) {
  const b = el('button', 'knopf ' + klasse);
  b.type = 'button';
  b.innerHTML = (sym ? symbol(sym) : '') + '<span></span>';
  b.dataset.text = textSchluessel;
  b.dataset.titel = titelSchluessel || textSchluessel;
  b.addEventListener('click', fn);
  return b;
}

async function lade() {
  if (liste) return liste;
  try {
    const antwort = await fetch(new URL('js/meine-apps.json', document.baseURI));
    if (!antwort.ok) throw new Error(String(antwort.status));
    liste = pruefeListe(await antwort.json());
  } catch (e) {
    liste = null;
    teile.status.textContent = t('apps.fehler');
    teile.status.hidden = false;
    return [];
  }
  return liste;
}

function baueKacheln() {
  teile.kacheln.textContent = '';
  for (const a of liste || []) {
    const b = el('button', 'ma-kachel');
    b.type = 'button';
    b.dataset.app = a.id;
    b.setAttribute('aria-label', t('apps.oeffnen', a.name));
    const marke = el('span', 'ma-marke', a.kurz);
    marke.setAttribute('aria-hidden', 'true');
    const name = el('span', 'ma-name', a.name);
    const text = el('span', 'ma-text', a.text[sprache()] || a.text.de || '');
    b.append(marke, name, text);
    b.addEventListener('click', () => oeffneApp(a.id));
    teile.kacheln.append(b);
  }
}

function beschrifte() {
  if (!teile) return;
  for (const b of teile.wurzel.querySelectorAll('button[data-text]')) {
    b.querySelector('span').textContent = t(b.dataset.text);
    b.title = t(b.dataset.titel);
    b.setAttribute('aria-label', t(b.dataset.titel));
  }
  teile.kacheln.setAttribute('aria-label', t('apps.liste'));
  if (liste) baueKacheln();
  if (app) { teile.name.textContent = app.name; teile.rahmen.title = t('apps.rahmen', app.name); }
}

function zeige() {
  const inApp = !!app;
  teile.kacheln.hidden = inApp;
  teile.kopf.hidden = !inApp;
  teile.buehne.hidden = !inApp;
  teile.wurzel.classList.toggle('ma-in-app', inApp);
  teile.laserKnopf.setAttribute('aria-pressed', String(laserKnopfAn));
  teile.schicht.hidden = !laserAn();
  if (!laserAn()) { spur.length = 0; male(); }
}

async function oeffneApp(id) {
  await lade();
  const a = (liste || []).find((x) => x.id === id);
  if (!a) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) meldung(t('apps.offline'));
  app = a;
  teile.name.textContent = a.name;
  teile.rahmen.title = t('apps.rahmen', a.name);
  if (teile.rahmen.getAttribute('src') !== a.url) teile.rahmen.setAttribute('src', a.url);
  zeige();
}

function schliesseApp() {
  app = null;
  laserKnopfAn = false;
  teile.rahmen.removeAttribute('src');
  zeige();
  const erste = teile.kacheln.querySelector('button');
  if (erste) erste.focus();
}

// MARK: Laser über der App

function male() {
  const c = teile.leinwand;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const b = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(b * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(b * dpr); c.height = Math.round(h * dpr); }
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, b, h);
  const jetzt = performance.now();
  while (spur.length > 1 && jetzt - spur[0].t > SPUR_MS) spur.shift();
  if (!spur.length) return false;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 1; i < spur.length; i++) {
    const alter = (jetzt - spur[i].t) / SPUR_MS;
    if (alter >= 1) continue;
    ctx.strokeStyle = 'rgba(226, 38, 38, ' + (0.75 * (1 - alter)).toFixed(3) + ')';
    ctx.lineWidth = 5 * (1 - alter * 0.6);
    ctx.beginPath();
    ctx.moveTo(spur[i - 1].x, spur[i - 1].y);
    ctx.lineTo(spur[i].x, spur[i].y);
    ctx.stroke();
  }
  const p = spur[spur.length - 1];
  ctx.fillStyle = 'rgba(226, 38, 38, 0.28)';
  ctx.beginPath(); ctx.arc(p.x, p.y, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgb(226, 38, 38)';
  ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath(); ctx.arc(p.x, p.y, 2, 0, Math.PI * 2); ctx.fill();
  return spur.length > 1;
}

function takt() {
  bild = 0;
  if (male()) bild = requestAnimationFrame(takt);
}

function laserPunkt(e) {
  const r = teile.leinwand.getBoundingClientRect();
  spur.push({ x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() });
  if (spur.length > 240) spur.shift();
  if (!bild) bild = requestAnimationFrame(takt);
}

function bau() {
  const wurzel = el('div', 'meine-apps');
  const status = el('p', 'ma-status'); status.hidden = true; status.setAttribute('role', 'status');
  const kacheln = el('div', 'ma-kacheln'); kacheln.setAttribute('role', 'group');
  const kopf = el('div', 'ma-kopf'); kopf.hidden = true;
  const zurueck = knopf('ma-zurueck', 'apps-zurueck', 'apps.zurueck', 'apps.zurueck', schliesseApp);
  zurueck.dataset.name = 'zurueck';
  const name = el('span', 'ma-app-name');
  const laserKnopf = knopf('ma-laser', 'laser', 'apps.laser', 'apps.laser.titel', () => { laserKnopfAn = !laserKnopfAn; zeige(); });
  laserKnopf.dataset.name = 'laser';
  const tab = knopf('ma-tab', 'rechner-extern', 'apps.tab', 'apps.tab.titel', () => { if (app) window.open(app.url, '_blank', 'noopener,noreferrer'); });
  tab.dataset.name = 'tab';
  kopf.append(zurueck, name, laserKnopf, tab);
  const buehne = el('div', 'ma-buehne'); buehne.hidden = true;
  const rahmen = el('iframe', 'ma-rahmen');
  rahmen.setAttribute('referrerpolicy', 'no-referrer');
  rahmen.setAttribute('allow', 'fullscreen');
  const schicht = el('div', 'ma-schicht'); schicht.hidden = true;
  const leinwand = el('canvas', 'ma-leinwand');
  schicht.append(leinwand);
  for (const art of ['pointerdown', 'pointermove']) schicht.addEventListener(art, (e) => { e.preventDefault(); laserPunkt(e); });
  schicht.addEventListener('pointerleave', () => { if (!bild) bild = requestAnimationFrame(takt); });
  buehne.append(rahmen, schicht);
  wurzel.append(status, kacheln, kopf, buehne);
  teile = { wurzel, status, kacheln, kopf, name, laserKnopf, buehne, rahmen, schicht, leinwand };
  return wurzel;
}

let eingerichtet = false;

export function einrichten(k) {
  if (eingerichtet || istStick()) return fen;     // Stick-Fassung arbeitet ohne Netz: keine fremden Seiten
  eingerichtet = true;
  const inhalt = bau();
  if (!hatSymbol('rechner-extern')) registriereSymbol('rechner-extern', '<path d="M13.5 4h6.5v6.5M20 4l-9 9"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>');
  fen = fenster({ id: 'meine-apps', titel: 'apps.titel', inhalt, breite: 760, hoehe: 600, klasse: 'fenster-meine-apps' });
  beschrifte();
  k.an('sprache', beschrifte);
  k.an('werkzeug', ({ neu }) => { werkzeugLaser = neu === 'laser'; if (teile) zeige(); });
  werkzeugLaser = !!(k.zustand && k.zustand.werkzeug === 'laser');
  const oeffne = async (id) => {
    fen.oeffnen();
    await lade();
    baueKacheln();
    if (id) await oeffneApp(id); else zeige();
  };
  k.an('meine-apps', (e) => { oeffne(e && e.id); });
  registriereAktion({
    id: 'meineApps', leiste: false, gruppe: 'einfuegen', einfach: false,
    ausfuehren: () => { if (fen.offen) fen.schliessen(); else oeffne(null); },
    aktiv: () => !!fen && fen.offen,
  });
  if (fen.offen) oeffne(null);
  return fen;
}
