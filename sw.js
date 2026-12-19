// sw.js – Service Worker der Geotafel: lädt beim Installieren alle Dateien einer Version vorab (offline im
// Klassenraum) und liefert sie danach aus diesem versionierten Zwischenspeicher.
// Muster aus eigener App temmchen/fx991 (sw.js, MIT), angepasst: Eine neue Version (VERSION erhöhen) wird im
// Hintergrund komplett geladen und wartet. Sie übernimmt erst, wenn kein Fenster der App mehr offen ist – die
// laufende Seite wird nie neu geladen (kein skipWaiting, solange eine Seite offen ist).
// Auf temmchen.github.io teilen sich mehrere Apps den Ursprung: nur Zwischenspeicher mit „geotafel-“ anfassen
// und nur Anfragen innerhalb des eigenen Bereichs (scope) beantworten.
// Die Dateiliste pflegt `node tests/sw-liste.mjs --schreiben`.
const VERSION = '1.6.3';
const PREFIX = 'geotafel-';
const CACHE = PREFIX + VERSION;

/// Alle Dateien der App (relativ zu sw.js)
const FILES = [
  './',
  // DATEIEN-ANFANG
  'index.html',
  'manifest.webmanifest',
  'qr-code.png',
  'qr-code.svg',
  'css/ablauf.css',
  'css/app.css',
  'css/diagramm.css',
  'css/druck.css',
  'css/eigenschaften.css',
  'css/einfuehrung.css',
  'css/export.css',
  'css/formel.css',
  'css/graph.css',
  'css/koerper.css',
  'css/kopplung.css',
  'css/meine-apps.css',
  'css/panels.css',
  'css/pdfimport.css',
  'css/praesentieren.css',
  'css/rechner.css',
  'css/schaltung.css',
  'css/seiten.css',
  'css/symbole.css',
  'css/tafeln.css',
  'css/text.css',
  'css/themen.css',
  'css/vektor.css',
  'css/werkzeugleiste.css',
  'css/zeiger.css',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon.svg',
  'icons/maskable-512.png',
  'js/ansicht/griechisch.js',
  'js/ansicht/kamera.js',
  'js/ansicht/raster.js',
  'js/ansicht/schraffur.js',
  'js/ansicht/stile.js',
  'js/ansicht/zeichner-abdeckung.js',
  'js/ansicht/zeichner-achsenkreuz.js',
  'js/ansicht/zeichner-basis.js',
  'js/ansicht/zeichner-bild.js',
  'js/ansicht/zeichner-diagramm.js',
  'js/ansicht/zeichner-formel.js',
  'js/ansicht/zeichner-geo.js',
  'js/ansicht/zeichner-graph.js',
  'js/ansicht/zeichner-gruppe.js',
  'js/ansicht/zeichner-koerper.js',
  'js/ansicht/zeichner-mass.js',
  'js/ansicht/zeichner-mechanik.js',
  'js/ansicht/zeichner-pfeile.js',
  'js/ansicht/zeichner-schaltzeichen.js',
  'js/ansicht/zeichner-text.js',
  'js/ansicht/zeichner-vektor.js',
  'js/ansicht/zeichner-zeiger.js',
  'js/ansicht/zeichner.js',
  'js/app.js',
  'js/eingabe/fangen.js',
  'js/eingabe/geisterklick.js',
  'js/eingabe/polar.js',
  'js/eingabe/tastatur.js',
  'js/eingabe/zeiger-ereignisse.js',
  'js/export/drucken.js',
  'js/export/pdf-zeichner.js',
  'js/export/pdf.js',
  'js/export/png.js',
  'js/i18n.js',
  'js/instrumente/basis.js',
  'js/instrumente/geodreieck.js',
  'js/instrumente/lineal.js',
  'js/instrumente/platte.js',
  'js/instrumente/winkelmesser.js',
  'js/instrumente/zirkel.js',
  'js/kern/abdeckung.js',
  'js/kern/ablauf.js',
  'js/kern/achsenkreuz.js',
  'js/kern/analyse.js',
  'js/kern/ausdruck.js',
  'js/kern/auswahl.js',
  'js/kern/beschriftung.js',
  'js/kern/diagramm.js',
  'js/kern/fang.js',
  'js/kern/flaeche.js',
  'js/kern/formel-einfach.js',
  'js/kern/formelsatz.js',
  'js/kern/formerkennung.js',
  'js/kern/geometrie.js',
  'js/kern/glaetten.js',
  'js/kern/graph.js',
  'js/kern/hilfe-daten.js',
  'js/kern/hilfe-motive.js',
  'js/kern/hilfskonstruktion.js',
  'js/kern/instrument-geometrie.js',
  'js/kern/koerper.js',
  'js/kern/komplex.js',
  'js/kern/konstruktion.js',
  'js/kern/lasso.js',
  'js/kern/mass.js',
  'js/kern/pdfseiten.js',
  'js/kern/polar.js',
  'js/kern/praesentieren.js',
  'js/kern/radieren.js',
  'js/kern/rechner.js',
  'js/kern/regression.js',
  'js/kern/rotation.js',
  'js/kern/satz.js',
  'js/kern/schaltung-objekte.js',
  'js/kern/schaltung-rechenweg.js',
  'js/kern/schaltung.js',
  'js/kern/schnitt.js',
  'js/kern/symbolbib.js',
  'js/kern/transformation.js',
  'js/kern/umgebung.js',
  'js/kern/vektor.js',
  'js/kern/verknuepfung.js',
  'js/kern/vorlagen-uebersicht.js',
  'js/kern/zahlformat.js',
  'js/kern/zeiger-vorlagen.js',
  'js/kern/zeiger.js',
  'js/kern/zirkel.js',
  'js/kopplung/abgleich.js',
  'js/kopplung/b64.js',
  'js/kopplung/befehle.js',
  'js/kopplung/datenschutz.js',
  'js/kopplung/foto.js',
  'js/kopplung/handy-ui.js',
  'js/kopplung/kanal.js',
  'js/kopplung/konfig.js',
  'js/kopplung/konto.js',
  'js/kopplung/krypto.js',
  'js/kopplung/passkey.js',
  'js/kopplung/protokoll.js',
  'js/kopplung/qr.js',
  'js/kopplung/sitzung-handy.js',
  'js/kopplung/sitzung-tafel.js',
  'js/kopplung/symbole.js',
  'js/kopplung/sync.js',
  'js/kopplung/tafel-ui.js',
  'js/kopplung/transport.js',
  'js/meine-apps.json',
  'js/modell/dokument.js',
  'js/modell/format.js',
  'js/modell/objekte.js',
  'js/modell/operationen.js',
  'js/modell/typen-abdeckung.js',
  'js/modell/typen-achsenkreuz.js',
  'js/modell/typen-basis.js',
  'js/modell/typen-bild.js',
  'js/modell/typen-diagramm.js',
  'js/modell/typen-formel.js',
  'js/modell/typen-geo.js',
  'js/modell/typen-graph.js',
  'js/modell/typen-gruppe.js',
  'js/modell/typen-koerper.js',
  'js/modell/typen-mass.js',
  'js/modell/typen-mechanik.js',
  'js/modell/typen-pfeil.js',
  'js/modell/typen-schaltzeichen.js',
  'js/modell/typen-stempel.js',
  'js/modell/typen-text.js',
  'js/modell/typen-vektor.js',
  'js/modell/typen-zeiger.js',
  'js/modell/verlauf.js',
  'js/modell/vorlagen.js',
  'js/oberflaeche/aktualisierung.js',
  'js/oberflaeche/fenster.js',
  'js/oberflaeche/griechisch-tasten.js',
  'js/oberflaeche/hilfe-animation.js',
  'js/oberflaeche/kontextleiste.js',
  'js/oberflaeche/leiste.js',
  'js/oberflaeche/meldung.js',
  'js/oberflaeche/menue.js',
  'js/oberflaeche/symbole.js',
  'js/oberflaeche/thema.js',
  'js/oberflaeche/urheber.js',
  'js/pakete/achsenkreuz.js',
  'js/pakete/einfuehrung.js',
  'js/pakete/graph.js',
  'js/pakete/koerper.js',
  'js/pakete/kopplung.js',
  'js/pakete/pdfimport.js',
  'js/pakete/praesentieren.js',
  'js/pakete/rechner.js',
  'js/pakete/schaltung.js',
  'js/pakete/symbole.js',
  'js/pakete/tafelwahl.js',
  'js/panels/ablauf.js',
  'js/panels/achsenkreuz.js',
  'js/panels/datei.js',
  'js/panels/diagramm-eingabe.js',
  'js/panels/eigenschaften.js',
  'js/panels/einstellungen.js',
  'js/panels/export.js',
  'js/panels/formel-eingabe.js',
  'js/panels/graph.js',
  'js/panels/hilfe.js',
  'js/panels/koerper.js',
  'js/panels/koppeln.js',
  'js/panels/meine-apps.js',
  'js/panels/namen-eingabe.js',
  'js/panels/rechner.js',
  'js/panels/rotation.js',
  'js/panels/schaltung-einfuegen.js',
  'js/panels/schaltung.js',
  'js/panels/seiten.js',
  'js/panels/stoppuhr.js',
  'js/panels/symbolbib.js',
  'js/panels/tafel-wahl.js',
  'js/panels/tafeln.js',
  'js/panels/tour.js',
  'js/panels/vektor.js',
  'js/panels/vorlagen-uebersicht.js',
  'js/panels/zeiger-eingabe.js',
  'js/panels/zeiger-vorlagen.js',
  'js/speicher/autospeichern.js',
  'js/speicher/bilder.js',
  'js/speicher/indexeddb.js',
  'js/speicher/nativ.js',
  'js/speicher/pdf-import.js',
  'js/speicher/stick.js',
  'js/sprachen/ablauf.js',
  'js/sprachen/achsenkreuz.js',
  'js/sprachen/alle.js',
  'js/sprachen/auswahl.js',
  'js/sprachen/beschriften.js',
  'js/sprachen/datei.js',
  'js/sprachen/diagramm.js',
  'js/sprachen/einfuehrung.js',
  'js/sprachen/export.js',
  'js/sprachen/formel.js',
  'js/sprachen/graph.js',
  'js/sprachen/instrumente.js',
  'js/sprachen/koerper.js',
  'js/sprachen/konstruieren.js',
  'js/sprachen/kopplung.js',
  'js/sprachen/liste.js',
  'js/sprachen/masse.js',
  'js/sprachen/meine-apps.js',
  'js/sprachen/oberflaeche.js',
  'js/sprachen/panels.js',
  'js/sprachen/pdfimport.js',
  'js/sprachen/praesentieren.js',
  'js/sprachen/rechner.js',
  'js/sprachen/schaltung.js',
  'js/sprachen/schaltzeichen.js',
  'js/sprachen/seiten.js',
  'js/sprachen/speicher.js',
  'js/sprachen/symbole.js',
  'js/sprachen/vektor.js',
  'js/sprachen/zeichnen.js',
  'js/sprachen/zeiger.js',
  'js/sprachen/zirkel.js',
  'js/version.js',
  'js/werkzeuge/abdecken.js',
  'js/werkzeuge/auswahl.js',
  'js/werkzeuge/bild.js',
  'js/werkzeuge/diagramm.js',
  'js/werkzeuge/formel.js',
  'js/werkzeuge/graph.js',
  'js/werkzeuge/hand.js',
  'js/werkzeuge/hilfen.js',
  'js/werkzeuge/koerper-hilfe.js',
  'js/werkzeuge/koerper.js',
  'js/werkzeuge/kreis.js',
  'js/werkzeuge/laser.js',
  'js/werkzeuge/lebendig.js',
  'js/werkzeuge/masse.js',
  'js/werkzeuge/mechanik.js',
  'js/werkzeuge/pfeil.js',
  'js/werkzeuge/punkt.js',
  'js/werkzeuge/radierer.js',
  'js/werkzeuge/register.js',
  'js/werkzeuge/schaltzeichen.js',
  'js/werkzeuge/spotlight.js',
  'js/werkzeuge/stempel.js',
  'js/werkzeuge/stift.js',
  'js/werkzeuge/strecke.js',
  'js/werkzeuge/text.js',
  'js/werkzeuge/vektor.js',
  'js/werkzeuge/vieleck.js',
  'js/werkzeuge/winkel.js',
  'js/werkzeuge/zeigen.js',
  'js/werkzeuge/zeiger.js',
  'js/zustand.js',
  'vendor/katex/LICENSE',
  'vendor/katex/fonts/KaTeX_AMS-Regular.woff2',
  'vendor/katex/fonts/KaTeX_Caligraphic-Bold.woff2',
  'vendor/katex/fonts/KaTeX_Caligraphic-Regular.woff2',
  'vendor/katex/fonts/KaTeX_Fraktur-Bold.woff2',
  'vendor/katex/fonts/KaTeX_Fraktur-Regular.woff2',
  'vendor/katex/fonts/KaTeX_Main-Bold.woff2',
  'vendor/katex/fonts/KaTeX_Main-BoldItalic.woff2',
  'vendor/katex/fonts/KaTeX_Main-Italic.woff2',
  'vendor/katex/fonts/KaTeX_Main-Regular.woff2',
  'vendor/katex/fonts/KaTeX_Math-BoldItalic.woff2',
  'vendor/katex/fonts/KaTeX_Math-Italic.woff2',
  'vendor/katex/fonts/KaTeX_SansSerif-Bold.woff2',
  'vendor/katex/fonts/KaTeX_SansSerif-Italic.woff2',
  'vendor/katex/fonts/KaTeX_SansSerif-Regular.woff2',
  'vendor/katex/fonts/KaTeX_Script-Regular.woff2',
  'vendor/katex/fonts/KaTeX_Size1-Regular.woff2',
  'vendor/katex/fonts/KaTeX_Size2-Regular.woff2',
  'vendor/katex/fonts/KaTeX_Size3-Regular.woff2',
  'vendor/katex/fonts/KaTeX_Size4-Regular.woff2',
  'vendor/katex/fonts/KaTeX_Typewriter-Regular.woff2',
  'vendor/katex/katex.min.css',
  'vendor/katex/katex.mjs',
  'vendor/pdfjs/LICENSE',
  'vendor/pdfjs/pdf.min.mjs',
  'vendor/pdfjs/pdf.worker.min.mjs',
  'vendor/pdfjs/standard_fonts/FoxitDingbats.pfb',
  'vendor/pdfjs/standard_fonts/FoxitFixed.pfb',
  'vendor/pdfjs/standard_fonts/FoxitFixedBold.pfb',
  'vendor/pdfjs/standard_fonts/FoxitFixedBoldItalic.pfb',
  'vendor/pdfjs/standard_fonts/FoxitFixedItalic.pfb',
  'vendor/pdfjs/standard_fonts/FoxitSerif.pfb',
  'vendor/pdfjs/standard_fonts/FoxitSerifBold.pfb',
  'vendor/pdfjs/standard_fonts/FoxitSerifBoldItalic.pfb',
  'vendor/pdfjs/standard_fonts/FoxitSerifItalic.pfb',
  'vendor/pdfjs/standard_fonts/FoxitSymbol.pfb',
  'vendor/pdfjs/standard_fonts/LICENSE_FOXIT',
  'vendor/pdfjs/standard_fonts/LICENSE_LIBERATION',
  'vendor/pdfjs/standard_fonts/LiberationSans-Bold.ttf',
  'vendor/pdfjs/standard_fonts/LiberationSans-BoldItalic.ttf',
  'vendor/pdfjs/standard_fonts/LiberationSans-Italic.ttf',
  'vendor/pdfjs/standard_fonts/LiberationSans-Regular.ttf',
  'vendor/pdfjs/wasm/LICENSE_JBIG2',
  'vendor/pdfjs/wasm/LICENSE_OPENJPEG',
  'vendor/pdfjs/wasm/LICENSE_PDFJS_JBIG2',
  'vendor/pdfjs/wasm/LICENSE_PDFJS_OPENJPEG',
  'vendor/pdfjs/wasm/LICENSE_PDFJS_QCMS',
  'vendor/pdfjs/wasm/LICENSE_QCMS',
  'vendor/pdfjs/wasm/jbig2.wasm',
  'vendor/pdfjs/wasm/openjpeg.wasm',
  'vendor/pdfjs/wasm/qcms_bg.wasm',
  // DATEIEN-ENDE
];

// MARK: Installieren: alles frisch vom Server holen (am HTTP-Cache vorbei). Scheitert das (Netz weg), bleibt
// die bisherige Version aktiv. Ist kein Fenster offen (erste Installation, App geschlossen), gleich übernehmen.

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })));
    const fenster = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!fenster.length) await self.skipWaiting();
  })());
});

// MARK: Aktivieren: alte eigene Versionen löschen; noch nicht gesteuerte Seiten (erste Installation) übernehmen,
// ohne sie neu zu laden

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// MARK: Anfragen

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  const scopePath = new URL(self.registration.scope).pathname;
  if (!url.pathname.startsWith(scopePath)) return;          // andere Apps auf demselben Server
  if (req.headers.has('range')) return;

  if (req.mode === 'navigate') {
    const rel = url.pathname.slice(scopePath.length);
    // Start der App (auch ./?lang=fr, ./?beamer=1) → gespeichertes index.html
    if (rel === '' || rel === 'index.html') event.respondWith(appShell(event));
    else event.respondWith(networkFirst(event));
    return;
  }
  event.respondWith(cacheFirst(event));
});

/// index.html dieser Version aus dem Zwischenspeicher (Suchteil ignorieren); fehlt es, aus dem Netz
async function appShell(event) {
  const cache = await caches.open(CACHE);
  const cached = (await cache.match('index.html', { ignoreSearch: true }))
    || (await cache.match('./', { ignoreSearch: true }));
  if (cached) return plain(cached);
  try {
    const res = await fetch('index.html', { cache: 'no-cache' });
    if (res && res.ok) {
      if (res.type === 'basic') event.waitUntil(cache.put('index.html', res.clone()).catch(() => {}));
      return plain(res);
    }
  } catch (e) { /* weiter unten */ }
  try {
    return await fetch(event.request);
  } catch (e) {
    return offlinePage();
  }
}

/// Dateien dieser Version aus dem Zwischenspeicher; nur was fehlt, kommt aus dem Netz (und wird eingelagert)
async function cacheFirst(event) {
  const req = event.request;
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req, { ignoreSearch: true });
  if (cached) return cached;
  try {
    const res = await fetch(req);
    if (res && res.ok && res.type === 'basic') event.waitUntil(cache.put(req, res.clone()).catch(() => {}));
    return res;
  } catch (e) {
    return Response.error();
  }
}

/// andere Seiten im Bereich: Netz zuerst, sonst Zwischenspeicher
async function networkFirst(event) {
  try {
    return await fetch(event.request);
  } catch (e) {
    const cache = await caches.open(CACHE);
    return (await cache.match(event.request, { ignoreSearch: true })) || offlinePage();
  }
}

/// Safari liefert umgeleitete Antworten nicht für Navigationen aus → ohne „redirected“ neu verpacken
function plain(res) {
  if (!res.redirected) return res;
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

function offlinePage() {
  const html = '<!doctype html><html lang="de"><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'
    + '<title>Geotafel · offline</title>'
    + '<body style="margin:0;padding:48px 20px;font:17px/1.45 -apple-system,system-ui,sans-serif;background:#1d2b25;color:#f2f4ef">'
    + '<h1 style="font-size:22px">Geotafel</h1>'
    + '<p>Bitte einmal mit Internetverbindung öffnen. Danach funktioniert die Tafel auch ohne Netz.</p>'
    + '<p lang="fr">Veuillez l’ouvrir une fois avec une connexion Internet. Ensuite, le tableau fonctionne aussi hors ligne.</p>'
    + '<p lang="en">Please open it once with an internet connection. After that, the board also works offline.</p>'
    + '</body></html>';
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
