// handy-ui.js – Oberfläche des Handys (?handy=1, Abschnitt 7.4): Verbindung und Vergleichszahl, Zeichenblock
// (Ausschnitt der Tafel mit allen Werkzeugen in einer vereinfachten Leiste), Fernbedienung mit Laserpointer auf der
// Seitenminiatur, Dokumentenkamera, Notizen je Seite und Anmeldung mit Passkey samt Freigabe der Tafel.
// Die gewöhnliche Oberfläche der App ist in diesem Modus ausgeblendet (css/kopplung.css, html[data-handy]).
import './symbole.js';
import { symbol } from '../oberflaeche/symbole.js';
import { alleWerkzeuge, alleAktionen } from '../werkzeuge/register.js';
import { farbe as stilFarbe, STAERKEN } from '../ansicht/stile.js';
import { zeichneSeite } from '../ansicht/zeichner.js';
import { mitNachschlag } from '../modell/typen-mass.js';
import { mitMassstaeben } from '../modell/typen-zeiger.js';
import { neuesDokument } from '../modell/dokument.js';
import { HandySitzung, liesSitzung } from './sitzung-handy.js';
import { serverAdresse, ANLEITUNG } from './konfig.js';
import { fehlerSchluessel } from './protokoll.js';
import { verkleinere } from './foto.js';
import { kontoStatus, beiKonto, abmelden, kontoLoeschen } from './konto.js';
import { frage } from '../oberflaeche/meldung.js';
import { istPasskeyMoeglich, registriere, melde as meldeAn } from './passkey.js';

const NOTIZEN = 'geotafel.notizen';
const ANSICHTEN = ['zeichnen', 'fern', 'kamera', 'notizen', 'konto'];
const ICONS = { zeichnen: 'stift', fern: 'kopplung-fern', kamera: 'kopplung-kamera', notizen: 'kopplung-notiz', konto: 'kopplung-konto' };
const QUICK_MIN = [1, 2, 5, 10];
const LASER_MS = 40;

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}

/// Knopf mit Symbol UND Beschriftung, Mindestgröße über CSS (--ziel)
function knopf(k, symbolName, text, fn, klasse = 'knopf') {
  const b = el('button', klasse);
  b.type = 'button';
  b.innerHTML = symbol(symbolName);
  const s = el('span', 'handy-text', text);
  b.append(s);
  b.setAttribute('aria-label', text);
  if (fn) b.addEventListener('click', fn);
  return b;
}

function liesNotizen() {
  try { return JSON.parse(localStorage.getItem(NOTIZEN) || '{}') || {}; } catch (e) { return {}; }
}
function schreibeNotiz(dokId, seiteId, text) {
  const a = liesNotizen();
  if (!a[dokId]) a[dokId] = {};
  if (text) a[dokId][seiteId] = text; else delete a[dokId][seiteId];
  try { localStorage.setItem(NOTIZEN, JSON.stringify(a)); } catch (e) { /* voll */ }
}

export function handyEinrichten(k, fragment, opt = {}) {
  const server = serverAdresse();
  const t = k.t;
  document.documentElement.dataset.handy = '1';
  const sitzung = new HandySitzung(k, { server, WebSocketKlasse: opt.WebSocketKlasse });
  let ansicht = 'zeichnen';
  let folgen = true;                  // Ausschnitt folgt der Tafel, bis das Handy selbst zoomt oder schiebt
  let tafelAnsicht = null;
  let foto = null;                    // { datei, drehung, vorschauUrl }
  let kontoMeldung = '';
  let kontoLaeuft = false;
  let freigabeMeldung = '';

  // ein leeres Dokument, bis die Tafel ihre Tafel schickt: nichts aus dem lokalen Speicher bleibt sichtbar
  k.setzeDokument(neuesDokument(), null);

  const wurzel = el('div', 'handy');
  wurzel.setAttribute('role', 'region');
  wurzel.setAttribute('aria-label', t('kopplung.handy.titel'));
  k.app.appendChild(wurzel);

  // MARK: Kopf

  const kopf = el('header', 'handy-kopf');
  const punkt = el('span', 'handy-punkt');
  punkt.setAttribute('aria-hidden', 'true');
  const statusText = el('span', 'handy-status');
  statusText.setAttribute('role', 'status');
  statusText.setAttribute('aria-live', 'polite');
  const zahlBox = el('div', 'handy-zahl');
  const zahlWert = el('strong', 'handy-zahl-wert');
  const zahlBeschr = el('span', 'handy-zahl-text');
  zahlBox.append(zahlBeschr, zahlWert);
  kopf.append(punkt, statusText, zahlBox);
  wurzel.append(kopf);

  const meldung = el('div', 'handy-meldung');         // Hinweise: Fehler, nicht eingerichtet, Warten
  meldung.hidden = true;
  wurzel.append(meldung);

  // MARK: Zeichenblock (Leiste über der Tafel)

  const zeichnen = el('div', 'handy-zeichnen');
  const optionen = el('div', 'handy-optionen');
  const leiste = el('div', 'handy-leiste');
  leiste.setAttribute('role', 'toolbar');
  const aktionen = el('div', 'handy-aktionen');
  const ansichtKnopf = knopf(k, 'einpassen', t('kopplung.handy.ausschnitt'), () => { folgen = true; wendeAnsichtAn(); });
  ansichtKnopf.classList.add('handy-ansicht');
  zeichnen.append(aktionen, optionen, leiste);

  function baueAktionen() {
    aktionen.textContent = '';
    const r = knopf(k, 'rueck', t('ui.rueck'), () => k.rueckgaengig(), 'knopf handy-klein');
    const v = knopf(k, 'vor', t('ui.vor'), () => k.wiederholen(), 'knopf handy-klein');
    const plus = knopf(k, 'plus', t('kopplung.handy.groesser'), () => { folgen = false; k.ansicht.zoome(1.25); }, 'knopf handy-klein');
    const minus = knopf(k, 'minus', t('kopplung.handy.kleiner'), () => { folgen = false; k.ansicht.zoome(0.8); }, 'knopf handy-klein');
    aktionen.append(r, v, minus, plus, ansichtKnopf);
  }

  function baueLeiste() {
    leiste.textContent = '';
    const wz = alleWerkzeuge();
    for (const d of wz) {
      const b = knopf(k, d.symbol || d.id, t('werkzeug.' + d.id), () => { k.setzeWerkzeug(d.id); }, 'knopf handy-werkzeug');
      b.dataset.werkzeug = d.id;
      b.setAttribute('aria-pressed', String(k.zustand.werkzeug === d.id));
      leiste.append(b);
    }
    for (const a of alleAktionen()) {
      if (a.gruppe !== 'instrumente' || a.leiste === false) continue;
      const b = knopf(k, a.symbol || a.id, t('werkzeug.' + a.id), () => { a.ausfuehren(k); baueOptionen(); }, 'knopf handy-werkzeug handy-instrument');
      b.dataset.aktion = a.id;
      leiste.append(b);
    }
  }

  function baueOptionen() {
    optionen.textContent = '';
    const d = alleWerkzeuge().find((x) => x.id === k.zustand.werkzeug);
    for (const b of leiste.querySelectorAll('[data-werkzeug]')) b.setAttribute('aria-pressed', String(b.dataset.werkzeug === k.zustand.werkzeug));
    for (const b of leiste.querySelectorAll('[data-aktion]')) {
      const a = alleAktionen().find((x) => x.id === b.dataset.aktion);
      b.setAttribute('aria-pressed', String(!!(a && a.aktiv && a.aktiv(k))));
    }
    if (!d) return;
    const st = k.stil(d.id, d.stil || {});
    const opts = d.optionen || [];
    if (opts.includes('farbe') && d.farben) {
      const g = el('div', 'handy-farben');
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', t('kopplung.handy.farbe'));
      for (const f of d.farben) {
        const b = el('button', 'handy-farbe');
        b.type = 'button';
        b.style.background = stilFarbe(f, k.seite().tafel, k.einstellungen.palette);
        b.setAttribute('aria-label', t('kopplung.handy.farbe') + ': ' + f);
        b.setAttribute('aria-pressed', String(st.farbe === f));
        b.addEventListener('click', () => { k.setzeStil(d.id, { farbe: f }); baueOptionen(); });
        g.append(b);
      }
      optionen.append(g);
    }
    if (opts.includes('staerke')) {
      const g = el('div', 'handy-staerken');
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', t('kopplung.handy.staerke'));
      const werte = d.marker ? { fein: 3, mittel: 5, dick: 9 } : (d.staerken || STAERKEN);
      for (const [name, w] of Object.entries(werte)) {
        const b = el('button', 'handy-staerke');
        b.type = 'button';
        b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="4" y1="12" x2="20" y2="12" stroke="currentColor" stroke-width="' +
          (name === 'fein' ? 1.5 : name === 'mittel' ? 3.5 : 6.5) + '" stroke-linecap="round"/></svg>';
        b.setAttribute('aria-label', t('kopplung.handy.staerke') + ': ' + name);
        b.setAttribute('aria-pressed', String(Math.abs((st.staerke || 0) - w) < 1e-6));
        b.addEventListener('click', () => { k.setzeStil(d.id, { staerke: w }); baueOptionen(); });
        g.append(b);
      }
      optionen.append(g);
    }
    optionen.hidden = !optionen.childNodes.length;
  }

  k.an('werkzeug', baueOptionen);
  k.an('stil', baueOptionen);

  // Zoomen oder Schieben mit den Fingern beendet das Mitfahren mit der Tafel
  k.an('kamera', () => { if (!anwende) folgen = false; });
  let anwende = false;

  function wendeAnsichtAn() {
    if (!tafelAnsicht || !k.zeichner.breite) return;
    const n = tafelAnsicht;
    anwende = true;
    try {
      if (n.b && n.h) k.kamera.einpassen([n.x, n.y, n.x + n.b, n.y + n.h], k.zeichner.breite, k.zeichner.hoehe, 8);
      else k.kamera.setze({ x: n.x, y: n.y, z: n.z });
    } finally { anwende = false; }
  }

  // MARK: Fernbedienung

  const fern = el('section', 'handy-seite handy-fern');
  const fernRaster = el('div', 'handy-raster');
  const werkzeugWahl = el('label', 'handy-wahl');
  const pad = el('div', 'handy-pad');
  const padCanvas = el('canvas', 'handy-pad-canvas');
  padCanvas.setAttribute('role', 'img');
  const padHinweis = el('p', 'handy-hinweis');
  pad.append(padCanvas, padHinweis);
  fern.append(fernRaster, werkzeugWahl, pad);
  let seitenAnzeige = null;

  function baueFern() {
    fernRaster.textContent = '';
    const bef = (name, extra) => () => sitzung.sendeBefehl(name, extra);
    const zeile = (...knoepfe) => { const z = el('div', 'handy-zeile'); z.append(...knoepfe); fernRaster.append(z); return z; };
    seitenAnzeige = el('span', 'handy-seitenanzeige');
    zeile(knopf(k, 'links', t('kopplung.fern.zurueck'), bef('seite_zurueck')), seitenAnzeige,
      knopf(k, 'rechts', t('kopplung.fern.vor'), bef('seite_vor')));
    zeile(knopf(k, 'rueck', t('ui.rueck'), bef('rueckgaengig')), knopf(k, 'vor', t('ui.vor'), bef('wiederholen')));
    zeile(knopf(k, 'minus', t('kopplung.handy.kleiner'), bef('zoom', { f: 0.8 })), knopf(k, 'plus', t('kopplung.handy.groesser'), bef('zoom', { f: 1.25 })),
      knopf(k, 'einpassen', t('kopplung.fern.einpassen'), bef('einpassen')));
    zeile(knopf(k, 'vollbild', t('kopplung.fern.vollbild'), bef('vollbild')), knopf(k, 'abdecken', t('kopplung.fern.aufdecken'), bef('aufdecken')));
    const uhr = zeile(knopf(k, 'stoppuhr', t('kopplung.fern.stoppuhr'), bef('stoppuhr')));
    for (const m of QUICK_MIN) uhr.append(knopf(k, 'stoppuhr', t('kopplung.fern.minuten', m), bef('stoppuhr', { sekunden: m * 60 }), 'knopf handy-klein'));
    // Werkzeug an der Tafel
    werkzeugWahl.textContent = '';
    const s = el('select');
    s.setAttribute('aria-label', t('kopplung.fern.werkzeug'));
    for (const d of alleWerkzeuge()) {
      const o = el('option', '', t('werkzeug.' + d.id));
      o.value = d.id;
      s.append(o);
    }
    s.addEventListener('change', () => sitzung.sendeBefehl('werkzeug', { id: s.value }));
    werkzeugWahl.append(el('span', '', t('kopplung.fern.werkzeug')), s);
    padHinweis.textContent = t('kopplung.fern.laser');
    padCanvas.setAttribute('aria-label', t('kopplung.fern.laser'));
    zeichnePad();
    seiteAnzeigen();
  }

  function seiteAnzeigen() {
    if (!seitenAnzeige) return;
    seitenAnzeige.textContent = t('kopplung.fern.seite', k.zustand.seitenIndex + 1, k.zustand.dok.seiten.length);
  }

  // Seitenminiatur = der sichtbare Ausschnitt der Tafel; ein Finger darauf steuert den Laserpunkt
  let padSicht = null;
  let padPlan = 0;
  function zeichnePad() {
    if (ansicht !== 'fern' || padPlan) return;
    padPlan = requestAnimationFrame(() => {
      padPlan = 0;
      const seite = k.seite();
      const breite = Math.max(200, Math.floor(pad.clientWidth || 300));
      const n = tafelAnsicht;
      let sicht;
      if (n && n.b && n.h) sicht = [n.x, n.y, n.x + n.b, n.y + n.h];
      else {
        const g = k.zeichner ? k.kamera.sicht(k.zeichner.breite, k.zeichner.hoehe) : [0, 0, 400, 300];
        sicht = g;
      }
      const hoehe = Math.max(120, Math.round(breite * (sicht[3] - sicht[1]) / (sicht[2] - sicht[0])));
      const hoeheB = Math.min(hoehe, Math.round(window.innerHeight * 0.5));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      padCanvas.width = Math.round(breite * dpr);
      padCanvas.height = Math.round(hoeheB * dpr);
      padCanvas.style.width = breite + 'px';
      padCanvas.style.height = hoeheB + 'px';
      const ctx = padCanvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // das Seitenverhältnis des Ausschnitts bleibt erhalten: Rand mit dem Papier füllen
      const m = Math.min(padCanvas.width / (sicht[2] - sicht[0]), padCanvas.height / (sicht[3] - sicht[1]));
      const ax = (padCanvas.width / m - (sicht[2] - sicht[0])) / 2, ay = (padCanvas.height / m - (sicht[3] - sicht[1])) / 2;
      mitMassstaeben(seite.massstaebe, () => mitNachschlag(seite.objekte, () =>
        zeichneSeite(ctx, seite, padCanvas.width, padCanvas.height, { palette: k.einstellungen.palette, ausschnitt: sicht })));
      padSicht = { m, x0: sicht[0] - ax, y0: sicht[1] - ay, dpr };
    });
  }

  function padWelt(e) {
    const r = padCanvas.getBoundingClientRect();
    if (!padSicht) return null;
    const px = (e.clientX - r.left) * padSicht.dpr, py = (e.clientY - r.top) * padSicht.dpr;
    return [padSicht.x0 + px / padSicht.m, padSicht.y0 + py / padSicht.m];
  }
  {
    let letzter = 0, aktiv = false;
    const sende = (e, ignoriereTakt) => {
      const w = padWelt(e);
      const jetzt = Date.now();
      if (!w || (!ignoriereTakt && jetzt - letzter < LASER_MS)) return;
      letzter = jetzt;
      sitzung.sendeLaser(w[0], w[1]);
    };
    padCanvas.addEventListener('pointerdown', (e) => { aktiv = true; padCanvas.setPointerCapture(e.pointerId); sende(e, true); e.preventDefault(); });
    padCanvas.addEventListener('pointermove', (e) => { if (aktiv) sende(e, false); });
    const ende = () => { if (!aktiv) return; aktiv = false; sitzung.sendeLaserAus(); };
    padCanvas.addEventListener('pointerup', ende);
    padCanvas.addEventListener('pointercancel', ende);
  }

  // MARK: Kamera

  const kamera = el('section', 'handy-seite handy-kamera');
  const eingabe = el('input');
  eingabe.type = 'file';
  eingabe.accept = 'image/*';
  eingabe.setAttribute('capture', 'environment');
  eingabe.className = 'handy-datei';
  eingabe.setAttribute('aria-label', t('kopplung.kamera.aufnehmen'));
  const kameraInhalt = el('div', 'handy-kamera-inhalt');
  kamera.append(kameraInhalt);

  function baueKamera(status = '') {
    kameraInhalt.textContent = '';
    kameraInhalt.append(el('p', 'handy-hinweis', t('kopplung.kamera.text')));
    const label = el('label', 'knopf haupt handy-gross');
    label.innerHTML = symbol('kopplung-kamera');
    label.append(el('span', 'handy-text', t('kopplung.kamera.aufnehmen')));
    eingabe.hidden = false;
    label.append(eingabe);
    kameraInhalt.append(label);
    if (foto) {
      const bild = el('img', 'handy-vorschau');
      bild.alt = t('kopplung.kamera.vorschau');
      bild.src = foto.url;
      kameraInhalt.append(bild);
      const z = el('div', 'handy-zeile');
      z.append(
        knopf(k, 'kopplung-drehen', t('kopplung.kamera.drehen'), async () => { foto.drehung = (foto.drehung + 1) % 4; await machVorschau(); }),
        knopf(k, 'haken', t('kopplung.kamera.senden'), senden, 'knopf haupt'),
        knopf(k, 'schliessen', t('kopplung.kamera.verwerfen'), () => { verwerfeFoto(); baueKamera(); }),
      );
      kameraInhalt.append(z);
    }
    if (status) { const p = el('p', 'handy-hinweis handy-ok', status); p.setAttribute('role', 'status'); kameraInhalt.append(p); }
  }

  function verwerfeFoto() {
    if (foto && foto.url) URL.revokeObjectURL(foto.url);
    foto = null;
    eingabe.value = '';
  }

  async function machVorschau() {
    try {
      const v = await verkleinere(foto.datei, foto.drehung);
      foto.ergebnis = v;
      if (foto.url) URL.revokeObjectURL(foto.url);
      foto.url = URL.createObjectURL(new Blob([v.bytes], { type: v.mime }));
      baueKamera();
    } catch (e) {
      verwerfeFoto();
      baueKamera(t('kopplung.kamera.fehler'));
    }
  }

  eingabe.addEventListener('change', async () => {
    const d = eingabe.files && eingabe.files[0];
    if (!d) return;
    verwerfeFoto();
    foto = { datei: d, drehung: 0, url: null, ergebnis: null };
    await machVorschau();
  });

  function senden() {
    if (!foto || !foto.ergebnis) return;
    if (!sitzung.verbunden) { baueKamera(t('kopplung.kamera.nichtVerbunden')); return; }
    const v = foto.ergebnis;
    sitzung.sendeFoto(v.bytes, v.breite, v.hoehe, v.mime);
    verwerfeFoto();
    baueKamera(t('kopplung.kamera.gesendet'));
  }

  // MARK: Notizen

  const notizen = el('section', 'handy-seite handy-notizen');
  const notizKopf = el('div', 'handy-zeile');
  const notizSeite = el('span', 'handy-seitenanzeige');
  const notizFeld = el('textarea', 'handy-notiz');
  notizFeld.setAttribute('aria-label', t('kopplung.notiz.titel'));
  notizFeld.rows = 10;
  const notizHinweis = el('p', 'handy-hinweis');
  notizen.append(notizKopf, notizFeld, notizHinweis);
  let notizTimer = 0;
  let notizSeiteId = null;

  function ladeNotiz() {
    const s = k.seite();
    notizSeiteId = s.id;
    const text = (liesNotizen()[k.zustand.dok.id] || {})[s.id] || '';
    if (notizFeld.value !== text) notizFeld.value = text;
    notizSeite.textContent = t('kopplung.fern.seite', k.zustand.seitenIndex + 1, k.zustand.dok.seiten.length);
  }
  function baueNotizen() {
    notizKopf.textContent = '';
    notizKopf.append(knopf(k, 'links', t('kopplung.fern.zurueck'), () => { k.geheZuSeite(k.zustand.seitenIndex - 1); }),
      notizSeite, knopf(k, 'rechts', t('kopplung.fern.vor'), () => { k.geheZuSeite(k.zustand.seitenIndex + 1); }));
    notizHinweis.textContent = t('kopplung.notiz.text');
    notizFeld.placeholder = t('kopplung.notiz.leer');
    ladeNotiz();
  }
  notizFeld.addEventListener('input', () => {
    const dokId = k.zustand.dok.id, seiteId = notizSeiteId, text = notizFeld.value;
    schreibeNotiz(dokId, seiteId, text);
    clearTimeout(notizTimer);
    notizTimer = setTimeout(() => sitzung.sendeNotiz(seiteId, text), 600);
  });
  sitzung.beiNotiz = (n) => {
    schreibeNotiz(k.zustand.dok.id, n.seite, n.text);
    if (n.seite === notizSeiteId) ladeNotiz();
  };
  k.an('seite', () => { ladeNotiz(); seiteAnzeigen(); if (tafelAnsicht) zeichnePad(); });
  k.an('dokument', () => { ladeNotiz(); seiteAnzeigen(); });
  k.an('objekte', () => zeichnePad());

  // MARK: Konto

  const konto = el('section', 'handy-seite handy-konto');

  function fehlerText(e) {
    if (e && (e.kennung === 'abgebrochen')) return t('kopplung.konto.abgebrochen');
    if (e && e.kennung === 'netz') return t('kopplung.fehler.netz');
    if (e && e.kennung === 'nicht_moeglich') return t('kopplung.konto.nichtMoeglich');
    return t(fehlerSchluessel(e && e.kennung));
  }

  function baueKonto() {
    konto.textContent = '';
    const s = kontoStatus();
    konto.append(el('h2', 'handy-titel', t('kopplung.konto.titel')));
    const p = el('p', 'handy-hinweis', s.angemeldet ? t('kopplung.konto.angemeldet', s.konto || '') : t('kopplung.konto.abgemeldet'));
    p.setAttribute('role', 'status');
    konto.append(p);
    if (!server) {
      konto.append(el('p', 'handy-hinweis', t('koppeln.nicht')));
      return;
    }
    if (!istPasskeyMoeglich()) konto.append(el('p', 'handy-hinweis handy-fehler', t('kopplung.konto.nichtMoeglich')));
    const z = el('div', 'handy-zeile handy-spalte');
    if (!s.angemeldet) {
      z.append(knopf(k, 'kopplung-konto', t('kopplung.konto.anmelden'), () => tue(async () => { await meldeAn(server); }), 'knopf haupt'));
      const feld = el('input');
      feld.type = 'password';
      feld.autocomplete = 'off';
      feld.setAttribute('aria-label', t('kopplung.konto.einladung'));
      feld.placeholder = t('kopplung.konto.einladung');
      feld.className = 'handy-eingabe';
      feld.id = 'handy-einladung';
      z.append(feld, knopf(k, 'plus', t('kopplung.konto.registrieren'), () => {
        if (!feld.value.trim()) { kontoMeldung = t('kopplung.konto.einladungFehlt'); baueKonto(); return; }
        tue(async () => { await registriere(server, feld.value.trim()); });
      }));
    } else {
      z.append(knopf(k, 'schliessen', t('kopplung.konto.abmelden'), async () => { await abmelden(server); freigabeMeldung = ''; kontoMeldung = ''; baueKonto(); }, 'knopf'));
      // Konto und alles, was der Server dazu hält, endgültig löschen (nach Rückfrage)
      z.append(knopf(k, 'loeschen', t('kopplung.konto.loeschen'), async () => {
        const ja = await frage({ titel: t('kopplung.konto.loeschen'), text: t('kopplung.konto.loeschenFrage'), ja: t('kopplung.konto.loeschen'), gefaehrlich: true });
        if (!ja) return;
        tue(async () => { await kontoLoeschen(server); kontoMeldung = t('kopplung.konto.geloescht'); });
      }, 'knopf'));
    }
    konto.append(z);
    if (kontoLaeuft) konto.append(el('p', 'handy-hinweis', t('kopplung.konto.laeuft')));
    if (kontoMeldung) { const m = el('p', 'handy-hinweis handy-fehler', kontoMeldung); m.setAttribute('role', 'alert'); konto.append(m); }

    // Freigabe der Tafel (7.3): Vergleichszahl prüfen, dann bestätigen
    konto.append(el('h2', 'handy-titel', t('kopplung.freigabe.titel')));
    if (!sitzung.verbunden) konto.append(el('p', 'handy-hinweis', t('kopplung.freigabe.keine')));
    else {
      konto.append(el('p', 'handy-hinweis', t('kopplung.freigabe.text')));
      const zb = el('p', 'handy-zahl-gross');
      zb.append(el('span', '', t('kopplung.zahl')), el('strong', '', sitzung.zahl || '··'));
      konto.append(zb);
      const f = knopf(k, 'haken', t('kopplung.freigabe.bestaetigen'), () => tue(async () => {
        if (!kontoStatus().angemeldet) await meldeAn(server);     // Face ID / Touch ID
        await sitzung.freigabe();
        freigabeMeldung = t('kopplung.freigabe.fertig');
      }), 'knopf haupt');
      f.id = 'handy-freigabe';
      konto.append(f);
      if (freigabeMeldung) { const m = el('p', 'handy-hinweis handy-ok', freigabeMeldung); m.setAttribute('role', 'status'); konto.append(m); }
    }
    const ds = el('div', 'handy-zeile');
    ds.append(knopf(k, 'hilfe', t('kopplung.ds.knopf'), () => k.melde('datenschutz')),
      knopf(k, 'kopplung-trennen', t('kopplung.handy.trennen'), () => { sitzung.trenne(); wechsle('zeichnen'); aktualisiere(); }));
    konto.append(ds);
  }

  async function tue(fn) {
    kontoLaeuft = true;
    kontoMeldung = '';
    baueKonto();
    try { await fn(); } catch (e) { kontoMeldung = fehlerText(e); }
    kontoLaeuft = false;
    baueKonto();
  }
  beiKonto(() => { if (ansicht === 'konto') baueKonto(); });

  // MARK: Navigation

  const nav = el('nav', 'handy-nav');
  nav.setAttribute('aria-label', t('kopplung.handy.titel'));
  const navKnoepfe = {};
  for (const a of ANSICHTEN) {
    const b = knopf(k, ICONS[a], t('kopplung.nav.' + a), () => wechsle(a), 'handy-nav-knopf');
    b.dataset.ansicht = a;
    navKnoepfe[a] = b;
    nav.append(b);
  }
  wurzel.append(zeichnen, fern, kamera, notizen, konto, nav);

  function wechsle(a) {
    ansicht = a;
    zeichnen.hidden = a !== 'zeichnen';
    fern.hidden = a !== 'fern';
    kamera.hidden = a !== 'kamera';
    notizen.hidden = a !== 'notizen';
    konto.hidden = a !== 'konto';
    wurzel.dataset.ansicht = a;
    for (const [n, b] of Object.entries(navKnoepfe)) b.setAttribute('aria-current', n === a ? 'page' : 'false');
    if (a === 'fern') { seiteAnzeigen(); zeichnePad(); }
    if (a === 'notizen') baueNotizen();
    if (a === 'konto') baueKonto();
    if (a === 'kamera') baueKamera();
    if (a === 'zeichnen') { baueOptionen(); k.zeichner.plane('alles'); }
  }

  // MARK: Status

  function statusSchluessel() {
    if (!server) return 'kopplung.status.nicht';
    switch (sitzung.status) {
      case 'leer': return 'kopplung.status.kein';
      case 'verbinde': return 'kopplung.status.verbinde';
      case 'getrennt': return 'kopplung.status.getrennt';
      case 'ende': return 'kopplung.status.ende';
      case 'fehler': return 'kopplung.status.ende';
      default: return sitzung.tafelDa ? (sitzung.standErhalten ? 'kopplung.status.ok' : 'kopplung.status.lade') : 'kopplung.status.tafelFehlt';
    }
  }

  function aktualisiere() {
    const s = statusSchluessel();
    statusText.textContent = t(s);
    const gut = s === 'kopplung.status.ok';
    punkt.dataset.zustand = gut ? 'ok' : (['kopplung.status.nicht', 'kopplung.status.kein', 'kopplung.status.ende'].includes(s) ? 'aus' : 'warte');
    zahlBox.hidden = !(sitzung.zahl && sitzung.status !== 'ende');
    zahlBeschr.textContent = t('kopplung.zahl');
    zahlWert.textContent = sitzung.zahl;
    // Hinweiskasten
    let text = '';
    let link = null;
    if (!server) { text = t('koppeln.text'); link = ANLEITUNG; }
    else if (s === 'kopplung.status.kein') text = t('kopplung.handy.keinCode');
    else if (s === 'kopplung.status.ende') text = sitzung.fehler ? t(fehlerSchluessel(sitzung.fehler)) + ' ' + t('kopplung.handy.neuScannen') : t('kopplung.handy.neuScannen');
    meldung.hidden = !text;
    meldung.textContent = '';
    if (text) {
      meldung.append(el('p', '', text));
      if (link) { const a = el('a', 'handy-link', t('kopplung.anleitung')); a.href = link; a.target = '_blank'; a.rel = 'noopener noreferrer'; meldung.append(a); }
    }
    wurzel.dataset.status = gut ? 'ok' : 'warte';
    wurzel.classList.toggle('handy-wartet', !sitzung.standErhalten);
    // Freigabe aus dem Link: gleich die Freigabe zeigen
    if (sitzung.verbunden && sitzung.freigabeModus && !freigabeGezeigt) { freigabeGezeigt = true; wechsle('konto'); }
    if (ansicht === 'konto') baueKonto();
  }
  let freigabeGezeigt = false;

  sitzung.bei(aktualisiere);
  sitzung.beiAnsicht = (n) => {
    tafelAnsicht = n;
    if (typeof n.seite === 'number' && n.seite !== k.zustand.seitenIndex) k.geheZuSeite(n.seite);
    if (folgen) wendeAnsichtAn();
    zeichnePad();
  };

  function neuBauen() {
    wurzel.setAttribute('aria-label', t('kopplung.handy.titel'));
    baueAktionen(); baueLeiste(); baueOptionen(); baueFern();
    for (const [a, b] of Object.entries(navKnoepfe)) { b.querySelector('.handy-text').textContent = t('kopplung.nav.' + a); b.setAttribute('aria-label', t('kopplung.nav.' + a)); }
    if (ansicht === 'konto') baueKonto();
    if (ansicht === 'notizen') baueNotizen();
    if (ansicht === 'kamera') baueKamera();
    aktualisiere();
  }
  k.an('sprache', neuBauen);
  window.addEventListener('resize', () => { zeichnePad(); if (folgen) wendeAnsichtAn(); });
  neuBauen();
  wechsle('zeichnen');

  // MARK: Beitritt

  if (server) {
    const g = liesSitzung();
    const f = fragment || (g ? { raum: g.raum, schluessel: g.k, geraeteSchluessel: g.geraeteSchluessel } : null);
    if (f) {
      sitzung.beitreten(f).catch((e) => { console.error(e); });
    }
  }
  aktualisiere();
  return sitzung;
}
