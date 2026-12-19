// run.mjs – alle Einheitentests:
// /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tests/run.mjs
// Herkunft: eigene App temmchen/fx991 (tests/run.mjs, MIT), Dateiliste angepasst.
import { results, report } from './harness.mjs';

const files = [
  './version.test.mjs',   // Versionsnummer
  './kern-start.test.mjs', // Verlauf mit Kette
  './modell.test.mjs',     // Operationen, Verlauf, Grundtypen
  './kamera.test.mjs',     // Ausschnitt und Zoom
  './glaetten.test.mjs',   // Freihand glätten und vereinfachen
  './formerkennung.test.mjs', // Freihand → Strecke, Kreis, Ellipse, Rechteck, Dreieck, Pfeil
  './ablauf.test.mjs',     // Konstruktionsablauf abspielen
  './schaltzeichen.test.mjs', // Schaltzeichen: Raster, Anschlüsse, Leitungen
  './radieren.test.mjs',   // Teilradierer
  './zahlformat.test.mjs', // Zahlen und Einheiten
  './raster.test.mjs',     // Papierarten
  './vorlagen.test.mjs',   // Seitenvorlagen
  './format.test.mjs',     // Dateiformat und Migration
  './auswahl.test.mjs',    // Auswahl, Verschieben, Duplizieren
  './schnitt.test.mjs',    // Schnittpunkte
  './fang.test.mjs',       // Fang (Magnet)
  './typen-geo.test.mjs',  // Punkt, Gerade, Kreis, Bogen, Winkel …
  './zirkel.test.mjs',     // Zirkel: Bogen aus der Drehung
  './konstruktion.test.mjs', // Rechnungen der Konstruktionswerkzeuge
  './mass.test.mjs',       // Bemaßung
  './hilfskonstruktion.test.mjs', // Lot, Parallele, Tangente …
  './instrument-geometrie.test.mjs', // Geodreieck, Lineal, Winkelmesser
  './formel.test.mjs',     // Formelsatz: Komma, Makros, Knöpfe
  './text.test.mjs',       // Text und Beschriftung
  './pfeil.test.mjs',      // Pfeile und Zählpfeile
  './transformation.test.mjs', // Drehen, Skalieren, Gruppen
  './pdf.test.mjs',        // eigener PDF-Schreiber
  './bild.test.mjs',       // Bilder und Bildablage
  './vektor.test.mjs',     // Vektoren
  './verknuepfung.test.mjs', // verknüpfte Repräsentanten
  './komplex.test.mjs',    // komplexe Zahlen
  './zeiger.test.mjs',     // Zeiger und Vorlagen
  './sprachen-zeiger.test.mjs',
  './ausdruck.test.mjs',   // Funktionsterme
  './diagramm.test.mjs',   // Diagramme, Regression, CSV
  './rotation.test.mjs',   // rotierender Zeiger
  './nativ.test.mjs',      // Brücke zur App: Abgleich der Tafeln
  './stick-ablage.test.mjs', // Ablage der Tafeln auf dem verschlüsselten Schulstick
  './achsenkreuz.test.mjs',
  './graph.test.mjs',
  './rechner.test.mjs',
  './koerper.test.mjs',
  './praesentieren.test.mjs',
  './pdfimport.test.mjs',
  './einfuehrung.test.mjs',
  './schaltung.test.mjs',
  './kopplung.test.mjs',
  './zeichnen-cad.test.mjs', // Symbolbibliothek, Polar-Eingabe, Vieleck, Schraffur-Flächen, Mechanik, einfache Formel
  './sprachen.test.mjs',   // alle Texte in de, fr, en
];

for (const f of files) {
  try {
    await import(f);
  } catch (e) {
    results.fail.push(`[${f}] nicht ladbar: ${e && e.message ? e.message : e}`);
  }
}
const ok = report();
if (!ok && typeof quit === 'function') quit(1);
