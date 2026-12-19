// app.js – Start der App: Zustand, Darstellung, Eingabe und Werkzeuge verdrahten, URL-Parameter auswerten.
import { VERSION } from './version.js';
import {
  zustand, an, melde, aktuelleSeite, fuehreAus, rueckgaengig, wiederholen, stilVon, setzeStil, setzeWerkzeug,
  setzeEinstellung, setzeFluechtig, ladeEinstellungen, setzeDokument, geheZuSeite, setzeAuswahl,
} from './zustand.js';
import './modell/typen-basis.js';
import './ansicht/zeichner-basis.js';
import './modell/typen-geo.js';
import './ansicht/zeichner-geo.js';
import { einrichten as fangEinrichten } from './eingabe/fangen.js';
import { einrichten as instrumenteEinrichten } from './instrumente/basis.js';
import './instrumente/geodreieck.js';
import './instrumente/lineal.js';
import './instrumente/winkelmesser.js';
import './instrumente/zirkel.js';
import './werkzeuge/strecke.js';
import './werkzeuge/kreis.js';
import './werkzeuge/winkel.js';
import { setzeNachschlag, loesenOps } from './modell/typen-mass.js';
import './ansicht/zeichner-mass.js';
import './werkzeuge/hilfen.js';
import './werkzeuge/masse.js';
import { setzeVorstufe } from './zustand.js';
import { freieFlaeche, freieFlaecheNeu } from './instrumente/platte.js';
import { Kamera, PX_PRO_MM } from './ansicht/kamera.js';
import { TAFEL_NAMEN } from './ansicht/stile.js';
import { PAPIERE, setzeAbbild } from './ansicht/raster.js';
import { Zeichner } from './ansicht/zeichner.js';
import { Eingabe } from './eingabe/zeiger-ereignisse.js';
import { werkzeug } from './werkzeuge/register.js';
import { t, setzeSprache, waehleSprache, beiSprachwechsel } from './i18n.js';
import { gesamtGrenzen, grenzen, unbegrenzt } from './modell/objekte.js';
import { kannRueck, kannVor } from './zustand.js';
import './werkzeuge/stift.js';
import './werkzeuge/hand.js';
import './werkzeuge/radierer.js';
import './sprachen/alle.js';
import { einrichten as auswahlEinrichten } from './werkzeuge/auswahl.js';
import './modell/typen-gruppe.js';
import './ansicht/zeichner-gruppe.js';
import { einrichten as eigenschaftenEinrichten } from './panels/eigenschaften.js';
import './modell/typen-formel.js';
import './ansicht/zeichner-formel.js';
import { einrichten as formelEinrichten } from './werkzeuge/formel.js';
import { einrichten as textEinrichten } from './werkzeuge/text.js';
import { einrichten as griechischEinrichten } from './oberflaeche/griechisch-tasten.js';
import './werkzeuge/pfeil.js';
import './werkzeuge/stempel.js';
import './werkzeuge/schaltzeichen.js';
import { einrichten as tastaturEinrichten } from './eingabe/tastatur.js';
import { einrichten as themaEinrichten } from './oberflaeche/thema.js';
import { einrichten as leisteEinrichten } from './oberflaeche/leiste.js';
import { einrichten as kontextEinrichten } from './oberflaeche/kontextleiste.js';
import { einrichten as seitenEinrichten } from './panels/seiten.js';
import { einrichten as einstellungenEinrichten } from './panels/einstellungen.js';
import { einrichten as hilfeEinrichten } from './panels/hilfe.js';
import { einrichten as koppelnEinrichten } from './panels/koppeln.js';
import { einrichten as tafelnEinrichten } from './panels/tafeln.js';
import { einrichten as dateiEinrichten, zeigeStickStand } from './panels/datei.js';
import { einrichten as exportEinrichten } from './panels/export.js';
import { einrichten as meineAppsEinrichten } from './panels/meine-apps.js';
import { einrichten as ablaufEinrichten } from './panels/ablauf.js';
import './werkzeuge/vektor.js';
import { einrichten as vektorEinrichten } from './panels/vektor.js';
import { ergaenzeVerknuepfung } from './kern/verknuepfung.js';
import './modell/typen-zeiger.js';
import './ansicht/zeichner-zeiger.js';
import { einrichten as zeigerEinrichten } from './werkzeuge/zeiger.js';
import './modell/typen-diagramm.js';
import './ansicht/zeichner-diagramm.js';
import { einrichten as diagrammEinrichten } from './werkzeuge/diagramm.js';
import { einrichten as nativEinrichten } from './speicher/nativ.js';
import { einrichten as stickEinrichten } from './speicher/stick.js';
import { meldung as zeigeMeldung } from './oberflaeche/meldung.js';
import { einrichten as graphEinrichten } from './pakete/graph.js';
import { einrichten as achsenkreuzEinrichten } from './pakete/achsenkreuz.js';
import { einrichten as urheberEinrichten } from './oberflaeche/urheber.js';
import { einrichten as rechnerEinrichten } from './pakete/rechner.js';
import { einrichten as koerperEinrichten } from './pakete/koerper.js';
import { einrichten as praesentierenEinrichten } from './pakete/praesentieren.js';
import { einrichten as pdfimportEinrichten } from './pakete/pdfimport.js';
import { einrichten as einfuehrungEinrichten } from './pakete/einfuehrung.js';
import { einrichten as schaltungEinrichten } from './pakete/schaltung.js';
import { einrichten as tafelwahlEinrichten } from './pakete/tafelwahl.js';
import { einrichten as symboleEinrichten } from './pakete/symbole.js';
import { einrichten as kopplungEinrichten } from './pakete/kopplung.js';
import { einrichten as speichernEinrichten } from './speicher/autospeichern.js';
import { einrichten as aktualisierungEinrichten } from './oberflaeche/aktualisierung.js';

ladeEinstellungen();

// MARK: URL-Parameter (gelten für diesen Aufruf, ohne die gespeicherten Einstellungen zu ändern)

const url = new URLSearchParams(location.search);
{
  const e = zustand.einstellungen;
  if (url.get('beamer') === '1') setzeFluechtig('beamer', true);
  if (url.get('einfach') === '1') setzeFluechtig('einfach', true);
  if (['hell', 'dunkel', 'system'].includes(url.get('thema'))) setzeFluechtig('thema', url.get('thema'));
  if (TAFEL_NAMEN.includes(url.get('tafel'))) setzeFluechtig('tafel', url.get('tafel'));
  if (PAPIERE.includes(url.get('papier'))) setzeFluechtig('papier', url.get('papier'));
  // das leere Startdokument bekommt Papier und Tafelfarbe der Einstellungen
  aktuelleSeite().tafel = e.tafel;
  aktuelleSeite().papier = e.papier;
}
setzeSprache(waehleSprache(url.get('lang'), zustand.einstellungen.sprache, navigator.language));
beiSprachwechsel(() => melde('sprache'));

const flaeche = document.getElementById('flaeche');
const kamera = new Kamera();
kamera.pxProMm = zustand.einstellungen.pxProMm || PX_PRO_MM;

const zeichner = new Zeichner(flaeche, {
  kamera,
  seite: aktuelleSeite,
  palette: () => zustand.einstellungen.palette,
  beamer: () => !!zustand.einstellungen.beamer,
});

/// Kontext für Werkzeuge, Instrumente und Fenster
export const k = {
  version: VERSION,
  zustand,
  get einstellungen() { return zustand.einstellungen; },
  kamera,
  zeichner,
  app: document.getElementById('app'),
  flaeche,
  url,
  t,
  seite: aktuelleSeite,
  stil: stilVon,
  setzeStil,
  setzeWerkzeug,
  setzeEinstellung,
  setzeDokument,
  setzeAuswahl,
  geheZuSeite,
  fuehreAus,
  rueckgaengig,
  wiederholen,
  kannRueck,
  kannVor,
  ansicht: {
    einpassen() {
      const g = gesamtGrenzen(aktuelleSeite().objekte);
      // in den Teil der Tafel, den keine Leiste verdeckt
      if (g) kamera.einpassenIn(g, freieFlaeche(k), 48);
      else kamera.setze({ x: -12, y: -12, z: 1 });
    },
    /// bringt den Weltbereich g = [x0, y0, x1, y1] ganz in den von Leisten freien Teil (nach dem nächsten Bild,
    /// wenn die Kontextleiste steht): verschiebt nur so weit wie nötig; passt er nicht, wird verkleinert
    /// opt.meide: Element (offenes Fenster), neben dem der Bereich liegen soll
    zeige(g, opt = {}) {
      if (!g) return;
      const tu = () => {
        freieFlaecheNeu();
        const F = [...freieFlaeche(k)], r = 14;
        if (opt.meide && !opt.meide.hidden && opt.meide.getBoundingClientRect) {
          const m = opt.meide.getBoundingClientRect(), f = flaeche.getBoundingClientRect();
          const l = m.left - f.left, re = m.right - f.left;
          // nur wenn daneben genug Platz bleibt (sonst läge das Fenster ohnehin über allem)
          if (l - F[0] >= F[2] - re && l - F[0] > 240) F[2] = Math.min(F[2], l);
          else if (F[2] - re > 240) F[0] = Math.max(F[0], re);
        }
        const [a, b] = kamera.zuSchirm(g[0], g[1]), [c, d] = kamera.zuSchirm(g[2], g[3]);
        if (a >= F[0] + r && b >= F[1] + r && c <= F[2] - r && d <= F[3] - r) return;
        if (c - a > F[2] - F[0] - 2 * r || d - b > F[3] - F[1] - 2 * r) { kamera.einpassenIn(g, F, 24); return; }
        const dx = a < F[0] + r ? F[0] + r - a : c > F[2] - r ? F[2] - r - c : 0;
        const dy = b < F[1] + r ? F[1] + r - b : d > F[3] - r ? F[3] - r - d : 0;
        kamera.verschiebe(dx, dy);
      };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(tu)); else tu();
    },
    hundert() { kamera.zoomeAuf(1, zeichner.breite / 2, zeichner.hoehe / 2); },
    zoome(faktor) { kamera.zoome(faktor, zeichner.breite / 2, zeichner.hoehe / 2); },
    prozent() { return Math.round(kamera.z * 100); },
  },
  plane: (was = 'aktiv') => zeichner.plane(was),
  an,
  melde,
  eingabe: null,
};

const eingabe = new Eingabe(flaeche, {
  kamera,
  zeichner,
  get einstellungen() { return zustand.einstellungen; },
  werkzeug: () => werkzeug(zustand.werkzeug),
  kontext: k,
  melde,
});
k.eingabe = eingabe;

// aktive Ebene: das Werkzeug zeichnet seinen entstehenden Zustand
zeichner.aktiv.push((ctx, u) => {
  const w = werkzeug(zustand.werkzeug);
  if (w && w.zeichneAktiv) w.zeichneAktiv(ctx, u, k);
});

// MARK: Ausschnitt je Seite

function ladeAusschnitt() {
  const a = aktuelleSeite().ansicht;
  kamera.beiAenderung = null;
  if (a) kamera.setze(a);
  else kamera.setze({ x: -12, y: -12, z: 1 });
  kamera.beiAenderung = kameraBewegt;
  zeichner.plane('alles');
  melde('kamera');
}

function kameraBewegt() {
  aktuelleSeite().ansicht = kamera.zustand();
  zeichner.kameraBewegt();
  melde('kamera');
}

// MARK: Ereignisse → Darstellung

/// Weltgrenzen, die eine Operation berührt – nur für Hinzufügen und Entfernen begrenzter Objekte; sonst null
function bereichVon(op, umkehr, seiteId) {
  if (!umkehr) return null;
  if (op.art === 'gruppe') {
    if (umkehr.art !== 'gruppe' || umkehr.ops.length !== op.ops.length) return null;
    let g = null;
    const n = op.ops.length;
    for (let i = 0; i < n; i++) {
      const b = bereichVon(op.ops[i], umkehr.ops[n - 1 - i], seiteId);
      if (!b) return null;
      g = g ? [Math.min(g[0], b[0]), Math.min(g[1], b[1]), Math.max(g[2], b[2]), Math.max(g[3], b[3])] : b;
    }
    return g;
  }
  if (op.seite !== seiteId) return null;
  const o = op.art === 'hinzufuegen' ? op.objekt : (op.art === 'entfernen' ? umkehr.objekt : null);
  if (!o || unbegrenzt(o)) return null;
  return grenzen(o);
}

let erledigt = false;
an('operation', ({ op, umkehr, quelle }) => {
  const seite = aktuelleSeite();
  if (quelle === 'lokal' && op.art === 'hinzufuegen' && typeof op.index !== 'number' && op.seite === seite.id) {
    zeichner.ergaenze(seite.objekte[seite.objekte.length - 1]);
    erledigt = true;
    return;
  }
  // kleine Änderung bei viel Inhalt: nur den betroffenen Bereich neu zeichnen
  const g = seite.objekte.length > 150 ? bereichVon(op, umkehr, seite.id) : null;
  if (g) { zeichner.planeBereich(g); erledigt = true; }
});
an('objekte', ({ seite }) => {
  if (erledigt) { erledigt = false; return; }
  if (seite === aktuelleSeite().id) zeichner.plane('inhalt');
});
an('seite', ladeAusschnitt);
an('seiten', () => zeichner.plane('alles'));
an('auswahl', () => zeichner.plane('aktiv'));
an('werkzeug', ({ alt, neu }) => {
  const a = werkzeug(alt), n = werkzeug(neu);
  if (a && a.deaktiviert) a.deaktiviert(k);
  if (n && n.aktiviert) n.aktiviert(k);
  flaeche.style.cursor = (n && n.zeiger) || 'default';
  zeichner.plane('aktiv');
});
an('einstellungen', ({ name, wert }) => {
  if (name === 'pxProMm') { kamera.pxProMm = wert || PX_PRO_MM; kameraBewegt(); }
  if (name === 'palette' || name === 'beamer') zeichner.plane('alles');   // Beamer: dickere Linien, kräftigeres Raster
});

flaeche.style.cursor = (werkzeug(zustand.werkzeug) || {}).zeiger || 'default';
ladeAusschnitt();

// MARK: Oberfläche und Speicher

setzeNachschlag((id) => aktuelleSeite().objekte.find((o) => o.id === id) || null);
// wird ein bemaßtes Objekt gelöscht, bleibt das Maß mit seinem letzten Stand als freies Maß stehen
setzeVorstufe((op) => {
  const seite = aktuelleSeite();
  op = ergaenzeVerknuepfung(seite, op);   // verknüpfte Repräsentanten (Vektoren, Zeiger) ändern sich mit
  const ids = [];
  const sammle = (o) => {
    if (o.art === 'gruppe') o.ops.forEach(sammle);
    else if (o.art === 'entfernen' && o.seite === seite.id) ids.push(o.id);
  };
  sammle(op);
  if (!ids.length) return op;
  const vor = loesenOps(seite, ids);
  return vor.length ? { art: 'gruppe', ops: [...vor, op] } : op;
});
fangEinrichten(k);
instrumenteEinrichten(k);
themaEinrichten(k);
auswahlEinrichten(k);
formelEinrichten(k);
textEinrichten(k);
griechischEinrichten(k);
tastaturEinrichten(k);
leisteEinrichten(k);
kontextEinrichten(k);
symboleEinrichten(k);      // Polar-Eingabe (Zeile im Leistenstapel) und Symbolbibliothek
eigenschaftenEinrichten(k);
seitenEinrichten(k);
einstellungenEinrichten(k);
hilfeEinrichten(k);
koppelnEinrichten(k);
try {
  await speichernEinrichten(k);     // lädt die zuletzt geöffnete Tafel
} catch (e) {
  console.error(e);
}
tafelnEinrichten(k);
dateiEinrichten(k);
exportEinrichten(k);
meineAppsEinrichten(k);
ablaufEinrichten(k);
vektorEinrichten(k);
zeigerEinrichten(k);
diagrammEinrichten(k);
graphEinrichten(k);
achsenkreuzEinrichten(k);
urheberEinrichten(k);
rechnerEinrichten(k);
koerperEinrichten(k);
praesentierenEinrichten(k);
pdfimportEinrichten(k);
einfuehrungEinrichten(k);
schaltungEinrichten(k);
tafelwahlEinrichten(k);
kopplungEinrichten(k);
// in der eigenen App (Mac, iPhone, iPad): Tafeln über die App mit iCloud abgleichen
if (window.webkit?.messageHandlers?.geotafel) nativEinrichten(k);
// auf dem verschlüsselten Schulstick: „Meine Tafeln“ verschlüsselt auf dem Stick ablegen und von dort wieder laden
else stickEinrichten(k, { nativ: nativEinrichten, zeige: zeigeStickStand, hinweis: zeigeMeldung });
aktualisierungEinrichten(k);

// Startzeit (ms seit Beginn des Ladens) bis zur ersten bedienbaren Tafel – für die Leistungsmessung (tests/browser/leistung.spec.js)
window.__bereitMs = Math.round(performance.now());
// Brücke für die App am externen Monitor: f = Bildpunkte des Monitors je CSS-Pixel (unter 1 = verkleinerte Abbildung),
// 1 oder nichts = normal. Das Raster bleibt dann mindestens einen Bildpunkt breit und wird kräftiger gezeichnet.
window.geotafelSetzeAbbild = (f) => { const w = setzeAbbild(Number(f)); zeichner.plane('alles'); return w; };
window.geotafelBereit = true;
