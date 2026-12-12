# Geotafel

Digitale Tafel für Mathematik und Elektrotechnik – für das interaktive Display, den Beamer, iPad, Mac und iPhone.

👉 **https://temmchen.github.io/geotafel/**

> Im Aufbau (Version 0.8.0). Die Funktionen kommen Phase für Phase dazu, siehe `CHANGELOG.md`.

## Was die Tafel kann (0.8.0)

- **Tafel und Seiten:** unendliche Zeichenfläche, verschieben und zoomen (zwei Finger, Mausrad, Knöpfe),
  „Einpassen“; Seitenleiste mit Miniaturen, neue Seite, duplizieren, umsortieren, Papierkorb.
- **Papier:** Karo 5 mm, Kästchen 1 cm, Millimeterpapier, Linien, Punkte, leer, Koordinatensystem,
  Polarkoordinaten, isometrisches Raster; fünf Tafelfarben; Vorlagen (Koordinatensystem, Zeigerdiagramm,
  Liniendiagramm 0…360°, Drehstrom-Stern, Arbeitsblatt-Rand).
- **Zeichnen:** Stift mit Glättung und Druckstärke, Textmarker, Teil- und Objektradierer, „Seite leeren“.
- **Auswahl:** antippen oder Rahmen aufziehen; verschieben, kopieren, duplizieren, löschen, sperren, nach vorne / hinten.
- **Rückgängig und Wiederholen** für alles, auch über viele Schritte.
- **Speichern:** automatisch im Browser; „Meine Tafeln“ mit Umbenennen, Duplizieren und Papierkorb.
- **Oberfläche:** Werkzeugleiste oben, unten, links oder rechts; Hell und Dunkel; Beamer-Modus; einfache Ansicht;
  Deutsch, Français, English; offline nutzbar und installierbar.

**Tastenkürzel:** P Stift, M Textmarker, E Radierer, V Auswahl, H Hand, Leertaste + Ziehen verschiebt,
L Strecke, K Kreis, W Winkel, T Text, F Formel, A Vektor, Z Zeiger, D Diagramm, O Drehzeiger, G Geodreieck, R Lineal, C Zirkel, Y Funktionsgraph, N Rechner, B Körper, X Laser, J Spotlight, U Abdecken, Q Handy koppeln,
Strg/⌘ + Z rückgängig, Strg/⌘ + Umschalt + Z wiederholen, Entf löscht die Auswahl, Bild ↑/↓ Seite,
+ / − zoomen, 0 einpassen, 1 auf 100 %.

**Adresse mit Zusätzen:** `?lang=fr` (Sprache), `?beamer=1` (Beamer-Modus), `?einfach=1` (einfache Ansicht).

- **Konstruieren:** Punkt, Strecke, Gerade, Halbgerade, Vieleck, Kreis (auch durch drei Punkte), Kreisbogen,
  Ellipse, Rechteck, Winkel – alles mit Fang an Punkten, Endpunkten, Schnittpunkten, Mittelpunkten und am Raster,
  mit Live-Maß in cm und Grad.
- **Geodreieck** wie auf Papier: mm-Skala, doppelte Winkelskala, Parallelen; verschieben, drehen (rastet bei 15°),
  an Linien anschmiegen, Linien an der Kante ziehen (auf den Millimeter), Winkel antragen, Senkrechte, Parallele.
- **Lineal** (verlängerbar bis 1 m), **Winkelmesser** (Halb- und Vollkreis), **Zirkel** (einstechen, Radius abgreifen
  oder eintippen, Bogen oder Kreis ziehen).
- **Messen (Bemaßung)** von Längen, Radien, Durchmessern und Winkeln, die beim Verschieben mitwandert; Konstruktionshilfen
  Mittelpunkt, Lot, Parallele, Mittelsenkrechte, Winkelhalbierende, Tangente; Hilfslinien ein- und ausblenden.

- **Beschriften:** Text, Formeln mit Knopfleiste (KaTeX, offline), Beschriftungen am Objekt, Pfeile aller Art
  einschließlich Zählpfeilen für Spannung und Strom, Stempel.
- **Bearbeiten:** antippen, Rahmen oder Lasso; verschieben, drehen, skalieren, gruppieren, ausblenden;
  Eigenschaften mit exakten Werten, Füllung, Schraffur, Deckkraft, Pfeilspitzen.
- **Bilder und Export:** Bilder einfügen und zuschneiden; PNG, PDF aller Seiten, Druckansicht A4.

- **Vektoren:** Rasterfang, Kopf-an-Fuß, Summe, Vielfaches, Skalarprodukt, Kräfte; parallel verschieben, auf Wunsch verknüpft.
- **Zeiger:** Eingabe mit Einheit, Vorlagen (RLC, Leistungsdreieck, Kompensation, Drehstrom), rotierender Zeiger mit
  Liniendiagramm.
- **Diagramme:** Achsen nach DIN 461, Messwerte aus Tabelle oder CSV mit Ausgleichskurve, Kennlinien, Impulsdiagramm.

- **Vorlagen und Schaltungen (Wechselstrom):** Knopf „Vorlagen“ mit Kacheln (Drehstrom Stern und Dreieck mit
  Spannungen und Strömen, R/L/C, RL/RC/RLC in Reihe und parallel, Dreiecke, Kompensation); „Schaltung eingeben“
  (z. B. `R1 + (L1 || C1)`) zeichnet die Zeiger – Spannungen blau, Ströme rot – und schreibt die komplexe Rechnung
  Schritt für Schritt daneben; Doppeltipp öffnet die Eingabe wieder zum Ändern.
- **Funktionsgraph:** Funktionen mit Parametern und Schiebereglern, Wertetabelle, Nullstellen, Extrema,
  Wendepunkte, Schnittpunkte, Tangente, Normale, Fläche – Ergebnisse wie in RPN42.
- **Rechner:** wissenschaftlich, mit komplexen Zahlen in j (Komponenten- und Polarform), Verlauf, „Auf die Tafel“.
- **Körper:** Würfel bis Kugel, frei drehbar oder als Schrägbild, verdeckte Kanten gestrichelt, Netz auf- und zuklappen.
- **Präsentieren:** Laserpointer, Zeigehand, Kreis-Hervorhebung, Spotlight, Lupe, Abdecken (Schritt für Schritt
  aufdecken), Stoppuhr und Countdown; nichts davon landet im Export.
- **PDF-Arbeitsblätter** importieren: jede Seite wird eine Tafelseite mit dem Blatt als Hintergrund.
- **Hilfe** mit kleiner Animation je Werkzeug, Tour beim ersten Start (unter 30 Sekunden), alle Tastenkürzel.
- **Handy koppeln** (QR-Code, Ende-zu-Ende-verschlüsselt): Zeichenblock, Fernbedienung, Laser, Dokumentenkamera,
  Notizen, Anmelden mit Passkey. Braucht den eigenen kleinen Server (`server/README_SERVER.md`); solange er nicht
  eingerichtet ist, arbeitet die Tafel ganz normal ohne ihn.

## Für den USB-Stick

Die ganze Tafel steckt in einer einzigen Datei: **[stick/Geotafel.html](stick/Geotafel.html)** (dazu
`stick/LIESMICH.txt`). Beide auf den Stick kopieren, in der Schule doppelklicken – ohne Internet, ohne Anmeldung,
ohne Installation. Tafeln über *Menü › Tafel als Datei sichern* direkt auf den Stick legen und später mit
*Tafel-Datei öffnen* wieder holen; in Edge und Chrome sichert die Tafel danach bei jeder Änderung von selbst.

```bash
node werkzeug/stick.mjs --schreiben            # Stick-Datei neu erzeugen
node werkzeug/stick.mjs --ziel /Volumes/STICK  # zusätzlich nach /Volumes/STICK/Geotafel/ kopieren
```

## Technik

Reine ES-Module ohne Build-Schritt und ohne Framework; lauffähig direkt von GitHub Pages oder lokal über einen
einfachen HTTP-Server.

## Tests

```bash
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tests/run.mjs
node tests/sw-liste.mjs
npx playwright test
```

Die Einheitentests laufen mit JavaScriptCore (auf jedem Mac vorhanden). Die Browser-Szenarien unter `tests/browser/`
brauchen einmalig `npm install` und `npx playwright install chromium webkit`.

## Datenschutz

Keine Tracker, keine Werbung, keine fremden Dienste. Alle Tafeln bleiben im Browser des Geräts. Für die
Handy-Kopplung sieht der eigene Server nur verschlüsselte Daten; Einzelheiten in `docs/DATENSCHUTZ.md`.

---

Ein Lernprojekt von **Tom Bleyer** (LTEtt) · Lizenz: MIT
