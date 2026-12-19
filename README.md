# Geotafel

**Digitale Tafel für Mathematik und Elektrotechnik** – für das interaktive Display im Klassenraum, den Beamer,
iPad, Mac und iPhone. Konstruieren wie auf Papier (Geodreieck, Zirkel, Lineal), Vektoren, Zeigerdiagramme,
Liniendiagramme, Funktionsgraphen und Körper; das Handy wird per QR-Code zum Zeichenblock und zur Fernbedienung.
Deutsch, Français, English.

👉 **https://temmchen.github.io/geotafel/**

<img src="qr-code.png" alt="QR-Code zur Geotafel" width="180">

| Hell | Dunkel |
| --- | --- |
| <img src="docs/bilder/hell.png" alt="Geotafel im hellen Thema: Zeigerdiagramm RLC in Reihe mit Ergebnissen" width="420"> | <img src="docs/bilder/dunkel.png" alt="Geotafel im dunklen Thema auf grüner Tafel: Drehstrom im Dreieck, Spannungen blau, Ströme rot" width="420"> |

Läuft im Browser ohne Anmeldung und ohne Installation, auch **offline** (Service Worker) und als einzelne Datei
vom **USB-Stick**. Auf dem iPhone/iPad: Safari → Teilen → „Zum Home-Bildschirm“.

## Inhalt

- **Tafel und Seiten:** unendliche Fläche, verschieben und zoomen (zwei Finger, Mausrad, Knöpfe), „Einpassen“;
  Seitenleiste mit Miniaturen, neue Seite, duplizieren, umsortieren, Papierkorb. **Papier:** Karo 5 mm,
  Kästchen 1 cm, Millimeterpapier, Linien, Punkte, leer, Koordinatensystem, Polar, isometrisch; fünf Tafelfarben.
- **Zeichnen:** Stift mit Glättung und Druckstärke (Apple Pencil, Stift am Display), Textmarker, Teil- und
  Objektradierer; beim Arbeiten mit dem Stift zählt der Handballen nicht als Strich.
- **Konstruieren:** Punkt, Strecke, Gerade, Halbgerade, Vieleck, Kreis (auch durch drei Punkte), Bogen, Ellipse,
  Rechteck, Winkel – mit Fang an Punkten, Schnittpunkten, Mittelpunkten und am Raster, Live-Maß in cm und Grad;
  Mittelpunkt, Lot, Parallele, Mittelsenkrechte, Winkelhalbierende, Tangente.
- **Instrumente:** **Geodreieck** wie auf Papier (mm-Skala, doppelte Winkelskala, drehen mit Rasten bei 15°,
  Linien an der Kante auf den Millimeter, Winkel antragen, Strich mit eingetippter Länge, Winkel als Segment),
  ein **zweites Geodreieck** für die Parallelverschiebung von Kräften, Vektoren und Zeigern, **Lineal** bis 1 m,
  **Winkelmesser**, **Zirkel** (einstechen, Radius abgreifen oder eintippen).
- **Zeichnen wie im CAD:** Länge und Winkel eintippen (Polar-Eingabe) bei allen Linienwerkzeugen, Winkel zeichnen,
  regelmäßige Vielecke bis zum 60-Eck, Schraffur mit elf Mustern, Punktfang am Raster in jeder Vergrößerung.
- **Messen:** Bemaßung von Längen, Radien, Durchmessern und Winkeln, die beim Verschieben mitwandert.
- **Beschriften:** Text, Formeln mit Knopfleiste (einfach getippt wie im Formel-Editor oder als LaTeX; KaTeX, offline), Beschriftungen am Objekt, Pfeile aller Art
  einschließlich Zählpfeilen für Spannung und Strom, Stempel.
- **Schaltzeichen** nach DIN EN 60617: Bibliothek mit 80 Zeichen und Suche – Widerstände, Spulen, Kondensatoren,
  Quellen (Batterie mit Plus und Minus, Gleich- und Wechselspannung, Generator), Halbleiter, Schalter, Messgeräte
  (Volt-, Ampere-, Watt-, Ohmmeter, Oszilloskop), Motoren, Logikgatter; alles rastet im 5-mm-Raster ein, Leitungen
  knicken rechtwinklig.
- **Mechanik:** Festlager, Loslager, Einspannung, Gelenk, Balken, Träger, Stab, Seil, Feder, Kräfte, Momente,
  Streckenlasten, Rollen, schraffierter Boden, Wirkungslinien – für Lagepläne und Freikörperbilder.
- **Formerkennung** (Schalter beim Stift): am Ende des Strichs kurz ruhig halten – aus dem Strich wird eine Strecke,
  ein Kreis, eine Ellipse, ein Rechteck, ein Dreieck oder ein Pfeil.
- **Ablauf abspielen:** die Seite entsteht Schritt für Schritt neu, in der Reihenfolge des Zeichnens – mit
  Schieberegler, Schrittknöpfen oder automatisch.
- **Meine Apps:** die eigenen Web-Apps (Taschenrechner-Trainer, Oszilloskop, Digitaltechnik …) als Kacheln; sie
  öffnen im Fenster auf der Tafel, der Laser zeigt darüber.
- **Vektoren:** Rasterfang, Kopf-an-Fuß, Summe (auch als Parallelogramm und animiert), Differenz, Vielfaches,
  Skalarprodukt, Normalenvektor, Kräfte mit Maßstab; parallel verschieben, auf Wunsch verknüpft.
- **Zeiger:** Eingabe in Betrag/Winkel oder Re/Im mit Einheit, Maßstab je Größe mit Legende, Phasenwinkel;
  **Vorlagen** (R, L, C, RL/RC/RLC in Reihe und parallel, Dreiecke, Kompensation, **Drehstrom Stern und Dreieck**
  mit Spannungen blau und Strömen rot – danach frei änderbar); **Schaltung eingeben** (z. B. `R1 + (L1 || C1)`):
  richtige Zeiger je Zweig und die **komplexe Rechnung Schritt für Schritt**; rotierender Zeiger mit gekoppeltem
  Liniendiagramm.
- **Diagramme:** Achsen nach DIN 461, Sinusgrößen, Funktionen, Messwerte aus Tabelle oder CSV mit Ausgleichskurve
  und R², Kennlinien, Impulsdiagramm, Säulen und Kreis.
- **Funktionsgraph:** mehrere Funktionen mit Parametern und Schiebereglern, Wertetabelle, Nullstellen, Extrema,
  Wendepunkte, Schnittpunkte, Tangente, Normale, Fläche.
- **Rechner:** wissenschaftlich mit komplexen Zahlen in j (Komponenten- und Polarform), Verlauf, „Auf die Tafel“.
- **Körper:** Würfel bis Kugel, frei drehbar oder als Schrägbild, verdeckte Kanten gestrichelt, Netz aufklappen.
- **Präsentieren:** Laserpointer, Zeigehand, Spotlight, Lupe, Abdecken (Schritt für Schritt aufdecken),
  Stoppuhr und Countdown; nichts davon landet im Export. **Beamer-Modus** mit dickeren Linien.
- **Bilder, PDF und Export:** Bilder einfügen und zuschneiden, **PDF-Arbeitsblätter importieren** (jede Seite eine
  Tafelseite), Export als PNG und als PDF aller Seiten, Druckansicht A4, Tafel als Datei sichern und öffnen.
- **Bedienung:** Werkzeugleiste oben, unten, links oder rechts; **einfache Ansicht** (nur Stift, Textmarker,
  Radierer, Geodreieck, Zirkel); Hilfe mit kleiner Animation je Werkzeug; Tour beim ersten Start; hell und dunkel.

**Tastenkürzel:** P Stift · M Textmarker · E Radierer · V Auswahl · H Hand · L Strecke · K Kreis · W Winkel ·
T Text · F Formel · A Vektor · Z Zeiger · D Diagramm · O Drehzeiger · Y Funktionsgraph · N Rechner · B Körper ·
G Geodreieck · R Lineal · C Zirkel · X Laser · S Spotlight · U Abdecken · Q Handy koppeln · Strg/⌘ Z rückgängig ·
Strg/⌘ ⇧ Z wiederholen · Entf löscht · Strg/⌘ D dupliziert · Bild ↑/↓ Seite · 0 einpassen · 1 auf 100 % ·
Leertaste + Ziehen verschiebt · Esc beendet. Die vollständige Liste steht in der **Hilfe** (Knopf oben rechts).

**Adresse mit Zusätzen:** `?lang=fr` bzw. `?lang=en` (Sprache), `?beamer=1` (Beamer-Modus), `?einfach=1`
(einfache Ansicht).

## Für Lehrkräfte

1. **Dreieck aus drei Seiten:** Mit `L` eine Strecke ziehen, bis das Live-Maß 6,0 cm zeigt. Zirkel `C` am ersten
   Endpunkt einstechen, Radius 5 cm eintippen, Bogen ziehen; am zweiten Endpunkt mit 4 cm wiederholen. Der
   Schnittpunkt der Bögen rastet ein – Strecken dorthin ziehen und mit **Bemaßung** die Winkel messen.
2. **Winkel antragen:** Geodreieck `G` auf die Strecke legen (es schmiegt sich an), mit der Plakette auf 37°
   drehen und an der Kante entlang zeichnen. Mit `W` nachmessen.
3. **Vektoren addieren:** Mit `A` zwei Vektoren ziehen (Rasterfang), beide antippen und im Fenster *Vektoren*
   **Summe** wählen – als Parallelogramm oder Kopf an Fuß; Komponenten einblenden.
4. **Zeigerdiagramm RLC:** **Vorlagen** → *RLC in Reihe* → **Einfügen**, oder **Schaltung eingeben** mit eigenen
   Werten; Zeiger und Rechenweg erscheinen auf der Tafel. Der **Drehzeiger** `O` zeigt Zeiger und Liniendiagramm
   synchron (eigene Werte für Scheitelwert und φ eintragen), **Standbild auf die Tafel** hält einen Moment fest.
5. **Liniendiagramm aus Messwerten:** Diagramm `D` → *Messwerte* (Achsen „U in V“ und „I in mA“ sind vorbelegt),
   die Tabelle aus Excel einfügen, Ausgleichskurve *linear* mit R² einblenden.

Für den Test am Schul-Display gibt es die Checkliste **[docs/ABNAHME.md](docs/ABNAHME.md)**.

## Handy koppeln

**Q** zeigt einen QR-Code. Das Handy scannt ihn, beide Geräte zeigen dieselbe **Vergleichszahl** – danach ist das
Handy Zeichenblock (Striche erscheinen sofort an der Tafel), Fernbedienung (Seite vor/zurück, Werkzeuge, Laser,
Aufdecken, Stoppuhr) und **Dokumentenkamera** (Foto direkt auf die Tafel). Alles ist **Ende-zu-Ende-verschlüsselt**
(AES-256-GCM; der Schlüssel steht nur im QR-Code und erreicht den Server nie). Mit einem **Passkey** (Face ID)
lässt sich die Tafel vom Handy aus freigeben; beim Abmelden bleibt am Display nichts zurück.

Die Kopplung braucht einen kleinen eigenen Vermittlungsserver (Cloudflare Worker, im kostenlosen Kontingent).
Die Anleitung zum Einrichten steht in **[server/README_SERVER.md](server/README_SERVER.md)**. Solange er nicht
eingerichtet ist, zeigt „Handy koppeln“ einen freundlichen Hinweis – alles andere funktioniert ohne ihn.

## Für den USB-Stick

Die ganze Tafel steckt in einer einzigen Datei: **[stick/Geotafel.html](stick/Geotafel.html)** (dazu
`stick/LIESMICH.txt`). Beide auf den Stick kopieren, in der Schule doppelklicken – ohne Internet, ohne Anmeldung,
ohne Installation. Tafeln über *Menü › Tafel als Datei sichern* direkt auf den Stick legen und später mit
*Tafel-Datei öffnen* wieder holen; in Edge und Chrome sichert die Tafel danach bei jeder Änderung von selbst.
Handy-Kopplung und PDF-Import gibt es nur in der Online-Fassung.

```bash
node werkzeug/stick.mjs --schreiben            # Stick-Datei neu erzeugen
node werkzeug/stick.mjs --ziel /Volumes/STICK  # zusätzlich nach /Volumes/STICK/Geotafel/ kopieren
```

## Technik

Reine ES-Module ohne Build-Schritt und ohne Framework; Zeichnen auf Canvas mit drei Ebenen (Hintergrund,
Inhalt, aktiv), Pointer Events für Maus, Finger und Stift, jede Änderung als umkehrbare Operation. Einzelheiten in
[docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md), Entscheidungen in [docs/ENTSCHEIDUNGEN.md](docs/ENTSCHEIDUNGEN.md),
das Kopplungsprotokoll in [docs/PROTOKOLL.md](docs/PROTOKOLL.md).

| Ordner / Datei | Aufgabe |
| --- | --- |
| `index.html`, `js/app.js`, `js/zustand.js` | Start, Kontext für Werkzeuge und Fenster, Einstellungen |
| `js/modell/` | Dokument, Seiten, Objekttypen, Operationen mit Rückgängig, Dateiformat mit Migration |
| `js/ansicht/` | Kamera, Raster, Zeichnen aller Objekte auf den drei Ebenen |
| `js/eingabe/` | Zeiger-Ereignisse (Maus, Finger, Stift, Handballen), Tastatur |
| `js/werkzeuge/`, `js/instrumente/` | Werkzeuge und Instrumente (Geodreieck, Lineal, Winkelmesser, Zirkel) |
| `js/kern/` | Rechenkerne ohne Oberfläche: Geometrie, Fang, Schnittpunkte, komplexe Zahlen, Zeiger, Schaltungen, Graph, Rechner, Körper |
| `js/panels/`, `js/oberflaeche/` | Fenster, Werkzeugleiste, Kontextleiste, Hilfe, Tour, Meldungen, Symbole |
| `js/pakete/` | Anschluss der größeren Bausteine (Graph, Rechner, Körper, Präsentieren, PDF-Import, Schaltung, Kopplung) |
| `js/kopplung/` | Handy-Kopplung: Protokoll, Verschlüsselung, QR-Code, Abgleich, Passkey, Handy-Oberfläche |
| `js/speicher/`, `js/export/` | Autospeichern, Meine Tafeln, Dateien, PDF-Import; Export PNG, PDF, Druck |
| `js/sprachen/` | alle Texte in Deutsch, Französisch, Englisch |
| `server/` | Vermittlungsserver der Kopplung (Cloudflare Worker und Durable Objects) mit eigenen Tests |
| `stick/`, `werkzeug/` | Stick-Fassung in einer Datei; Werkzeuge für Stick, QR-Code und Bildschirmfotos |
| `vendor/` | KaTeX und pdf.js, lokal mitgeliefert (siehe `THIRD_PARTY.md`) |
| `sw.js`, `manifest.webmanifest` | Offline und Installation; die Dateiliste pflegt `node tests/sw-liste.mjs --schreiben` |

## Tests

```bash
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tests/run.mjs
node tests/sw-liste.mjs
node --test tests/kopplung-node.test.mjs
npx playwright test
cd server && npm test
```

Die Einheitentests laufen mit JavaScriptCore (auf jedem Mac vorhanden) und decken Schnittpunkte, Fang, Instrumente,
Vektoren, komplexe Rechnung, Zeigervorlagen, Schaltungen, Regression, Graph, Rechner, Dateiformat, Rückgängig und
den Abgleich der Kopplung ab. Die Browser-Szenarien unter `tests/browser/` (Mac, 4K-Display mit Touch, iPhone,
Safari) brauchen einmalig `npm install` und `npx playwright install chromium webkit`.

## Datenschutz

Keine Tracker, keine Werbung, keine fremden Dienste, keine Cookies. Alle Tafeln bleiben im Browser des Geräts.
Für die Handy-Kopplung sieht der eigene Server nur verschlüsselte Daten und vergisst sie nach der Sitzung;
Einzelheiten in [docs/DATENSCHUTZ.md](docs/DATENSCHUTZ.md) und in der App unter *Hilfe › Datenschutz*.

---

## Section française

**Tableau numérique pour les mathématiques et l’électrotechnique** – pour l’écran interactif en classe, le
vidéoprojecteur, l’iPad, le Mac et l’iPhone. Constructions comme sur papier (équerre, compas, règle, rapporteur),
cotation des longueurs et des angles, vecteurs, **diagrammes de Fresnel** avec modèles (RLC, triphasé étoile et
triangle : tensions en bleu, courants en rouge) et **saisie d’un circuit** avec le calcul complexe détaillé,
diagrammes selon DIN 461, graphes de fonctions, calculatrice complexe, solides en 3D, outils de présentation
(pointeur laser, spot lumineux, cache), import de fiches PDF, export PNG/PDF. Le téléphone devient tablette à dessin et
télécommande par **QR-code** (chiffrement de bout en bout). Fonctionne hors ligne et depuis une **clé USB**
(un seul fichier). Interface en français, allemand et anglais.

👉 **https://temmchen.github.io/geotafel/?lang=fr**

## English

A **digital whiteboard for mathematics and electrical engineering** – for the interactive classroom display,
projector, iPad, Mac and iPhone. Constructions as on paper (set square, compass, ruler, protractor), dimensioning
of lengths and angles, vectors, **phasor diagrams** with templates (RLC, three-phase star and delta: voltages blue,
currents red) and **circuit input** with a step-by-step complex calculation, DIN 461 line charts, function graphs,
a complex-number calculator, 3D solids, presentation tools (laser pointer, spotlight, reveal), PDF worksheet import,
PNG/PDF export. Pair a phone by **QR code** (end-to-end encrypted) to use it as a drawing pad and remote. Works
offline and from a **USB stick** (a single file). Interface in English, German and French.

👉 **https://temmchen.github.io/geotafel/?lang=en**

---

Ein Lernprojekt von **Tom Bleyer** (LTEtt) · Lizenz: MIT
