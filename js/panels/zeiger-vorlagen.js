// zeiger-vorlagen.js – Assistent „Vorlagen für Zeigerdiagramme“: Vorlage wählen, Werte eingeben (Komma oder Punkt),
// Ergebnis live sehen, einfügen. Das Ergebnis ist eine normale, bearbeitbare Zeichnung (Zeiger, Phasenbogen,
// Ergebnistext, Legende): auf einer leeren Seite in der Mitte der Ansicht, sonst auf einer neuen Seite dahinter.
// Maßstäbe der Seite und alle Objekte (bzw. die neue Seite) sind EINE Operation.
//   oeffneZeigerVorlagen(k, { regel?: 'u-i' | 'i-u', vorlage?: id, werte?: { Feld: Wert } })
import { t } from '../i18n.js';
import { liesZahl } from '../kern/zahlformat.js';
import { VORLAGEN, FELDER, vorlage, standardWerte, berechne, vorlageObjekte, ergebnisText } from '../kern/zeiger-vorlagen.js';
import { baueDialog, knopfEl, feldEl, zahlFeld, wahlFeld, schalterFeld, zahlText, setzeFormel } from './zeiger-eingabe.js';
import { neueSeite } from '../modell/dokument.js';
import { markiereSatz } from '../kern/satz.js';
import { gesamtGrenzen } from '../modell/objekte.js';
import { mitMassstaeben } from '../modell/typen-zeiger.js';

let vd = null;
let kontext = null;
let auftrag = {};
const werte = new Map();      // Vorlage → zuletzt eingegebene Werte (für diese Sitzung)

function el(tag, klasse) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  return e;
}

function baue() {
  const d = baueDialog({ klasse: 'gt-zd-vorlagen', titel: 'zeiger.vorlage.titel' });
  const wahl = wahlFeld('vorlage', VORLAGEN.map((v) => [v.id, 'zeiger.vorlage.' + v.id]));
  const felder = el('div', 'gt-zd-gruppe gt-zd-werte');
  const hinweis = el('p', 'gt-zd-hinweis');
  const ergebnis = el('div', 'gt-zd-ergebnis');
  ergebnis.setAttribute('aria-live', 'polite');
  const ergTitel = el('h3');
  ergTitel.dataset.t = 'zeiger.vorlage.ergebnis';
  const ergListe = el('ul');
  ergebnis.append(ergTitel, ergListe);
  const meldung = el('p', 'gt-zd-meldung');
  meldung.setAttribute('role', 'status');
  const ort = el('p', 'gt-zd-hinweis');
  ort.dataset.t = 'zeiger.vorlage.hinweis.seite';
  d.inhalt.append(feldEl('zeiger.vorlage.wahl', wahl).zeile, felder, hinweis, ergebnis, meldung, ort);
  const nein = knopfEl('gt-zd-aktion', 'schliessen', 'zeiger.eingabe.abbrechen', () => d.abbrechen());
  const ja = knopfEl('gt-zd-aktion gt-zd-ja', 'haken', 'zeiger.vorlage.einfuegen');
  ja.type = 'submit';
  d.fuss.append(nein, ja);
  d.el.addEventListener('submit', (e) => { e.preventDefault(); einfuegen(); });
  wahl.addEventListener('change', () => { zeigeFelder(wahl.value); rechne(); d.lege(); });
  vd = { d, wahl, felder, hinweis, ergebnis, ergListe, meldung, ja, eingaben: {} };
}

function zeigeFelder(id) {
  const v = vorlage(id);
  vd.felder.textContent = '';
  vd.eingaben = {};
  const w = { ...standardWerte(id), ...(werte.get(id) || {}) };
  for (const name of v.felder) {
    const def = FELDER[name];
    let e;
    if (def.art === 'wahl') {
      e = wahlFeld(name, def.werte.map((x) => [x, 'zeiger.vorlage.wahl.' + x]));
      e.value = w[name];
      vd.felder.appendChild(feldEl('zeiger.vorlage.feld.' + name, e).zeile);
      e.addEventListener('change', rechne);
    } else if (def.art === 'schalter') {
      const s = schalterFeld(name, 'zeiger.vorlage.feld.' + name);
      e = s.eingabe;
      e.checked = !!w[name];
      vd.felder.appendChild(s.zeile);
      e.addEventListener('change', rechne);
    } else {
      e = zahlFeld(name);
      e.value = w[name] === '' || w[name] === undefined ? '' : zahlText(w[name]);
      const einheit = el('span', 'gt-zd-einheit');
      einheit.textContent = def.einheit;
      vd.felder.appendChild(feldEl('zeiger.vorlage.feld.' + name, e, einheit).zeile);
      e.addEventListener('input', rechne);
    }
    vd.eingaben[name] = e;
  }
  vd.hinweis.dataset.t = id === 'leistung' ? 'zeiger.vorlage.hinweis.leistung' : '';
  vd.hinweis.textContent = id === 'leistung' ? t('zeiger.vorlage.hinweis.leistung') : '';
  vd.hinweis.hidden = id !== 'leistung';
  vd.d.texte();
}

/// liest die Felder; leere Zahlenfelder bleiben leer (''), falsche Zahlen werden NaN
function lies() {
  const id = vd.wahl.value;
  const w = {};
  for (const [name, e] of Object.entries(vd.eingaben)) {
    const def = FELDER[name];
    if (def.art === 'wahl') w[name] = e.value;
    else if (def.art === 'schalter') w[name] = e.checked;
    else w[name] = e.value.trim() === '' ? '' : liesZahl(e.value);
  }
  return { id, w };
}

function rechne() {
  const { id, w } = lies();
  werte.set(id, w);
  vd.ergListe.textContent = '';
  const falsch = Object.entries(w).some(([n, v]) => typeof v === 'number' && Number.isNaN(v) && FELDER[n].art === undefined);
  const erg = falsch ? { fehler: 'zeiger.eingabe.fehler' } : berechne(id, w);
  if (erg.fehler) {
    vd.meldung.textContent = t(erg.fehler);
    vd.meldung.classList.add('fehler');
    vd.ja.disabled = true;
    vd.ergebnis.hidden = true;
    return null;
  }
  vd.meldung.textContent = '';
  vd.meldung.classList.remove('fehler');
  vd.ja.disabled = false;
  vd.ergebnis.hidden = false;
  for (const e of erg.ergebnisse) {
    const li = el('li');
    setzeFormel(li, ergebnisText(e));
    vd.ergListe.appendChild(li);
  }
  return erg;
}

function einfuegen() {
  const erg = rechne();
  if (!erg) return;
  const k = kontext;
  const seite = k.seite();
  const leer = !seite.objekte.length;
  const mitte = k.kamera.zuWelt(k.zeichner.breite / 2, k.zeichner.hoehe / 2);
  const { objekte, massstaebe } = vorlageObjekte(erg, { mitte, massstaebe: leer ? seite.massstaebe : {}, regel: auftrag.regel, phiText: auftrag.phiText });
  // als Satz markieren: Doppeltipp auf Ergebnis oder Legende öffnet die Vorlage später mit diesen Werten wieder
  markiereSatz(objekte, { art: 'vorlage', vorlage: vd.wahl.value, werte: werte.get(vd.wahl.value) || {} });
  vd.d.schliessen();
  if (leer) {
    const ops = [{ art: 'seite_aendern', id: seite.id, felder: { massstaebe } }];
    for (const o of objekte) ops.push({ art: 'hinzufuegen', seite: seite.id, objekt: o });
    k.fuehreAus({ art: 'gruppe', ops });
    if (k.ansicht && k.ansicht.zeige) k.ansicht.zeige(mitMassstaeben(massstaebe, () => gesamtGrenzen(objekte)));
    return;
  }
  // neue Seite dahinter mit Papier und Tafel der aktuellen
  const i = k.zustand.seitenIndex;
  const felder = { papier: seite.papier, tafel: seite.tafel, massstaebe, objekte };
  if (seite.lineatur) felder.lineatur = seite.lineatur;
  k.fuehreAus({ art: 'gruppe', ops: [{ art: 'seite_neu', seiteObj: neueSeite(felder), index: i + 1 }] });
  k.geheZuSeite(i + 1);
  if (k.ansicht && k.ansicht.einpassen) k.ansicht.einpassen();
}

export function oeffneZeigerVorlagen(k, opt = {}) {
  if (!vd) baue();
  kontext = k;
  auftrag = opt;
  if (opt.vorlage && vorlage(opt.vorlage)) vd.wahl.value = opt.vorlage;
  // vorgegebene Werte (z. B. aus der Vorlagen-Übersicht: Drehstrom in Dreieck) überschreiben die zuletzt eingegebenen
  if (opt.werte && vorlage(vd.wahl.value)) werte.set(vd.wahl.value, { ...standardWerte(vd.wahl.value), ...(werte.get(vd.wahl.value) || {}), ...opt.werte });
  zeigeFelder(vd.wahl.value);
  const r = k.flaeche.getBoundingClientRect();
  vd.d.oeffnen(r.left + r.width / 2, r.top + r.height / 3);
  rechne();
  vd.d.lege();
  requestAnimationFrame(() => { try { vd.wahl.focus({ preventScroll: true }); } catch (e) { vd.wahl.focus(); } });
}

export function zeigerVorlagenOffen() {
  return !!(vd && vd.d.offen());
}
