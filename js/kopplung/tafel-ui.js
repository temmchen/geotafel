// tafel-ui.js – Fenster „Handy koppeln“ an der Tafel (Abschnitt 7.2, 7.3, 7.9): großer QR-Code mit Link laut
// Protokoll (Code läuft nach 2 Minuten ab und wird selbst erneuert), „iPhone verbunden“, Vergleichszahl, Trennen,
// Inaktivität, „Mit Handy anmelden“ (Freigabe der Tafel für ein Konto) und Abmelden.
// Ohne Server (konfig.js leer) oder auf dem Stick bleibt es beim freundlichen Hinweis mit Link zur Anleitung –
// ohne Wartezeit und ohne Fehlermeldung.
import './symbole.js';
import { fenster } from '../oberflaeche/fenster.js';
import { symbol } from '../oberflaeche/symbole.js';
import { meldung } from '../oberflaeche/meldung.js';
import { uebersetze } from '../i18n.js';
import { istStick } from '../kern/umgebung.js';
import { serverAdresse, appAdresse, ANLEITUNG } from './konfig.js';
import { qrMatrix, qrSvg } from './qr.js';
import { fehlerSchluessel } from './protokoll.js';
import { TafelSitzung, INAKTIV_WERTE, liesEinstellung, schreibeEinstellung } from './sitzung-tafel.js';
import { kontoStatus, beiKonto, abmelden } from './konto.js';

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}

function knopf(symbolName, text, fn, klasse = 'knopf') {
  const b = el('button', klasse);
  b.type = 'button';
  b.innerHTML = symbol(symbolName);
  b.append(el('span', '', text));
  if (fn) b.addEventListener('click', fn);
  return b;
}

export function einrichten(k) {
  const t = k.t;
  const server = serverAdresse();
  const eingerichtet = !!server && !istStick();
  const inhalt = el('div', 'koppeln');
  const f = fenster({ id: 'koppeln', titel: 'koppeln.titel', inhalt, breite: 420, hoehe: 640, klasse: 'fenster-koppeln' });
  let sitzung = null;
  let qrZusatz = false;               // QR-Code auch bei verbundenem Handy zeigen („Weiteres Handy“)
  let zaehler = 0;

  function nichtEingerichtet() {
    inhalt.textContent = '';
    const kopf = el('div', 'koppeln-kopf');
    const sym = el('span', 'koppeln-symbol');
    sym.setAttribute('aria-hidden', 'true');
    sym.innerHTML = symbol('handy');
    kopf.append(sym, el('h3', 'einst-ueberschrift', t('koppeln.nicht')));
    inhalt.append(kopf);
    if (istStick()) inhalt.append(el('p', 'einst-text', t('datei.stick.nichtVerfuegbar')));
    else {
      inhalt.append(el('p', 'einst-text', t('koppeln.text')));
      const p = el('p', 'einst-text');
      const a = el('a', 'koppeln-link', t('kopplung.anleitung'));
      a.href = ANLEITUNG;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      p.append(a);
      inhalt.append(p);
    }
    const z = el('div', 'dialog-knoepfe');
    z.append(knopf('hilfe', t('kopplung.ds.knopf'), () => k.melde('datenschutz')), knopf('haken', t('ui.ok'), () => f.schliessen(), 'knopf haupt'));
    inhalt.append(z);
  }

  function zeit(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function statusText() {
    if (!sitzung || sitzung.status === 'leer') return t('kopplung.tafel.bereit');
    if (sitzung.status === 'startet') return t('kopplung.tafel.startet');
    if (sitzung.status === 'fehler') return t(fehlerSchluessel(sitzung.fehler));
    if (sitzung.status === 'ende') return sitzung.fehler === 'inaktiv' ? t('kopplung.tafel.inaktiv') : t('kopplung.tafel.ende');
    const n = sitzung.handys.length;
    if (!n) return t('kopplung.tafel.wartet');
    const namen = sitzung.handys.map((h) => h.name || t('kopplung.tafel.handy'));
    return namen.length === 1 ? t('kopplung.tafel.verbunden', namen[0]) : t('kopplung.tafel.verbundenMehr', n);
  }

  function zeichne() {
    if (!eingerichtet) { nichtEingerichtet(); return; }
    inhalt.textContent = '';
    const kopf = el('div', 'koppeln-kopf');
    const sym = el('span', 'koppeln-symbol');
    sym.setAttribute('aria-hidden', 'true');
    sym.innerHTML = symbol('handy');
    kopf.append(sym);
    const st = el('p', 'koppeln-status', statusText());
    st.setAttribute('role', 'status');
    st.setAttribute('aria-live', 'polite');
    if (sitzung && sitzung.status === 'verbunden') st.dataset.ok = '1';
    kopf.append(st);
    inhalt.append(kopf);

    const aktiv = sitzung && sitzung.aktiv;
    // QR-Code: solange kein Handy da ist (oder auf Wunsch für ein weiteres)
    if (aktiv && sitzung.link && (!sitzung.handys.length || qrZusatz)) {
      const box = el('div', 'koppeln-qr');
      const bild = el('div', 'koppeln-qr-bild');
      try { bild.innerHTML = qrSvg(qrMatrix(sitzung.link), { beschriftung: t('kopplung.tafel.qrBeschr') }); } catch (e) { bild.textContent = t('kopplung.fehler.unbekannt'); }
      const rest = el('p', 'koppeln-rest');
      rest.id = 'koppeln-rest';
      box.append(bild, rest);
      box.append(el('p', 'einst-text', sitzung.freigabeModus ? t('kopplung.tafel.anmeldenText') : t('kopplung.tafel.scannen')));
      inhalt.append(box);
      zaehleRest();
    }

    // verbundene Handys
    if (aktiv && sitzung.handys.length) {
      const liste = el('ul', 'koppeln-geraete');
      for (const h of sitzung.handys) {
        const li = el('li', 'koppeln-geraet');
        const info = el('div', 'koppeln-geraet-info');
        info.append(el('strong', '', t('kopplung.tafel.verbunden', h.name || t('kopplung.tafel.handy'))));
        const z = el('span', 'koppeln-zahl');
        z.append(el('span', '', t('kopplung.zahl') + ' '), el('b', '', h.zahl || '··'));
        info.append(z);
        li.append(info, knopf('kopplung-trennen', t('kopplung.tafel.trennen'), () => sitzung.trenne(h.geraet)));
        liste.append(li);
      }
      inhalt.append(liste);
      inhalt.append(el('p', 'einst-text', t('kopplung.tafel.zahlHinweis')));
    }

    // Knöpfe
    const z = el('div', 'koppeln-knoepfe');
    if (!aktiv) z.append(knopf('kopplung-qr', t('kopplung.tafel.neu'), () => starte(false), 'knopf haupt'));
    else {
      if (sitzung.handys.length && !qrZusatz) z.append(knopf('plus', t('kopplung.tafel.weiteres'), () => { qrZusatz = true; zeichne(); }));
      z.append(knopf('kopplung-konto', sitzung.freigabeModus ? t('kopplung.tafel.nurKoppeln') : t('kopplung.tafel.anmelden'),
        () => { sitzung.freigabeModus = !sitzung.freigabeModus; zeichne(); }));
      z.append(knopf('schliessen', sitzung.handys.length ? t('kopplung.tafel.alleTrennen') : t('kopplung.tafel.beenden'), () => { sitzung.schliesse(); qrZusatz = false; }));
    }
    inhalt.append(z);

    // Konto
    const s = kontoStatus();
    if (s.angemeldet) {
      const kz = el('div', 'koppeln-konto');
      kz.append(el('p', 'einst-text', t('kopplung.konto.angemeldetTafel', s.konto || '')),
        knopf('schliessen', t('kopplung.konto.abmelden'), async () => { await abmelden(server); meldung(t('kopplung.konto.abgemeldetTafel'), { dauer: 4000 }); zeichne(); }));
      inhalt.append(kz);
    }

    // Einstellung Inaktivität
    const ez = el('label', 'koppeln-inaktiv');
    ez.append(el('span', '', t('kopplung.inaktiv')));
    const sel = el('select');
    sel.setAttribute('aria-label', t('kopplung.inaktiv'));
    for (const m of INAKTIV_WERTE) {
      const o = el('option', '', t('kopplung.minuten', m));
      o.value = String(m);
      if (m === liesEinstellung().inaktivMin) o.selected = true;
      sel.append(o);
    }
    sel.addEventListener('change', () => schreibeEinstellung({ inaktivMin: Number(sel.value) }));
    ez.append(sel);
    inhalt.append(ez);

    const fuss = el('div', 'dialog-knoepfe');
    fuss.append(knopf('hilfe', t('kopplung.ds.knopf'), () => k.melde('datenschutz')), knopf('haken', t('ui.ok'), () => f.schliessen(), 'knopf haupt'));
    inhalt.append(fuss);
  }

  function zaehleRest() {
    const marke = ++zaehler;
    const tick = () => {
      if (marke !== zaehler) return;
      const r = document.getElementById('koppeln-rest');
      if (!r || !sitzung || !sitzung.aktiv) return;
      r.textContent = t('kopplung.tafel.gueltig', zeit(sitzung.codeBis - Date.now()));
      setTimeout(tick, 1000);
    };
    tick();
  }

  async function starte(freigabe) {
    if (sitzung && sitzung.aktiv) return;
    if (sitzung) sitzung.raeumeAuf();
    sitzung = new TafelSitzung(k, { server, app: appAdresse() });
    let bisher = 0;
    sitzung.bei((s) => {
      const n = s.handys.length;
      if (n > bisher) { if (!f.offen) meldung(t('kopplung.tafel.verbunden', s.handys[n - 1].name || t('kopplung.tafel.handy')), { dauer: 3500 }); qrZusatz = false; }
      else if (n < bisher && !f.offen) meldung(t('kopplung.tafel.getrennt'), { dauer: 3000 });
      bisher = n;
      if (f.offen) zeichne();
    });
    k.kopplung.sitzung = () => sitzung;
    zeichne();
    await sitzung.starte({ freigabe });
  }

  uebersetze(inhalt);
  k.an('sprache', () => { zeichne(); });
  beiKonto(() => { if (f.offen) zeichne(); });
  k.an('koppeln', () => {
    f.umschalten();
    if (!f.offen) return;
    if (eingerichtet && (!sitzung || !sitzung.aktiv)) starte(false);
    else zeichne();
  });
  // beim Schließen der Seite: Raum zumachen
  window.addEventListener('pagehide', () => { if (sitzung) sitzung.beiSeitenende(); });
  zeichne();
  return f;
}
