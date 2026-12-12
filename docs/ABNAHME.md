# Abnahme am Schul-Display

Checkliste für den Test am interaktiven Display im Klassenraum (4K, Touch). Jeder Punkt dauert ein bis drei Minuten.
Adresse: **https://temmchen.github.io/geotafel/** (oder `stick/Geotafel.html` vom USB-Stick). Ergebnis je Zeile
ankreuzen; bei „nein“ kurz notieren, was zu sehen war (am besten mit Foto).

| Nr. | Prüfung | Erwartet | ja | nein |
| --- | --- | --- | --- | --- |
| 1 | *Seitenübersicht (Knopf „1/1“ oben) › Papier:* Karo 5 mm, Tafelfarbe Kreidegrün; oben **Dunkel** wählen. | Raster und alle Knöpfe gut lesbar, auch aus der letzten Reihe. | ☐ | ☐ |
| 2 | Geodreieck `G` antippen, mit dem Finger an der Kante eine Strecke von 8,0 cm zeichnen. | Live-Maß zeigt 8,0 cm; mit **Bemaßung** nachgemessen ebenfalls 8,0 cm. | ☐ | ☐ |
| 3 | Geodreieck über die Plakette auf 37° drehen, Winkel antragen, mit `W` nachmessen. | Plakette zeigt 37,0°, gemessener Winkel 37,0°. | ☐ | ☐ |
| 4 | Mit dem Zirkel `C` ein Dreieck aus drei Seiten (6 cm, 5 cm, 4 cm) konstruieren. | Bögen schneiden sich, der Schnittpunkt rastet ein; die Seiten messen 6,0 / 5,0 / 4,0 cm. | ☐ | ☐ |
| 5 | Zwei Vektoren `A` ziehen, beide antippen, im Fenster *Vektoren* **Summe** als Parallelogramm; Komponenten einblenden. | Summenvektor und Parallelogramm erscheinen, Spaltenvektoren stimmen. | ☐ | ☐ |
| 6 | **Vorlagen** → *RLC in Reihe*; Drehzeiger `O` starten; **Standbild auf die Tafel**. | Zeiger drehen gleichmäßig, Liniendiagramm läuft synchron; Standbild liegt auf der Tafel. | ☐ | ☐ |
| 7 | **Vorlagen** → *Schaltung eingeben*: `R1 + (L1 || C1)` mit 47 Ω, 150 Ω, 170 Ω. | Zeiger je Zweig (Spannungen blau, Ströme rot), Rechenweg Schritt für Schritt; Doppeltipp öffnet die Eingabe wieder. | ☐ | ☐ |
| 8 | Diagramm `D` → *Messwerte*: eine Tabelle aus Excel einfügen, Achsen „U in V“ / „I in mA“, Ausgleichskurve linear. | Punkte und Gerade erscheinen, R² wird angezeigt, Achsen nach DIN 461. | ☐ | ☐ |
| 9 | Formel `F`: `Z = R + j(X_L − X_C)` (komplexes Z über die Knopfleiste) einfügen und an einen Zeiger hängen. | Formel sauber gesetzt; beim Verschieben des Zeigers wandert sie mit. | ☐ | ☐ |
| 10 | **Handy koppeln** `Q`: mit dem iPhone scannen, Vergleichszahl vergleichen, am Handy zeichnen, Foto einfügen, Laser vom Handy. *(Nur wenn der Server eingerichtet ist.)* | Gleiche Zahl auf beiden Geräten; Strich erscheint ohne spürbare Verzögerung; Foto auf der Tafel; roter Laserpunkt. | ☐ | ☐ |
| 11 | Mit Passkey (Face ID) anmelden, Tafel freigeben, abmelden. *(Nur mit Server.)* | Nach dem Abmelden bleibt am Display kein Konto und keine Sitzung zurück. | ☐ | ☐ |
| 12 | WLAN am Display ausschalten, Seite neu laden. | Tafel startet und funktioniert weiter (nur „Handy koppeln“ meldet, dass kein Netz da ist). | ☐ | ☐ |
| 13 | *Menü › Exportieren …*, Art **PDF**, Seiten **Alle**, **PDF sichern**, Datei öffnen. | Alle Seiten scharf (Vektor), Instrumente, Laser und Abdeckungen sind nicht im PDF. | ☐ | ☐ |
| 14 | Einen Arbeitsblatt-PDF importieren und darauf schreiben. | Jede PDF-Seite wird eine Tafelseite; der Stift schreibt darüber, das Blatt bleibt fest. | ☐ | ☐ |
| 15 | Mit Stift schreiben und dabei die Hand auf das Display legen. | Nur der Stift zeichnet; der Handballen hinterlässt keinen Strich. | ☐ | ☐ |
| 16 | Zwei Finger: verschieben und zoomen; dabei nichts gewählt. | Tafel folgt flüssig, ohne Ruckeln, ohne ungewollte Striche. | ☐ | ☐ |
| 17 | *Einstellungen › einfache Ansicht*. | Nur Stift, Textmarker, Radierer, Geodreieck, Zirkel, Farben, Seiten. | ☐ | ☐ |
| 18 | Beamer-Modus (`?beamer=1`) am Beamer. | Linien und Raster kräftiger, auch hinten gut sichtbar. | ☐ | ☐ |

**Grenzen, die bekannt sind:**

- Vollbild verlangt eine Berührung (der Browser erlaubt es nicht von selbst, auch nicht per Fernbefehl vom Handy).
- Passkeys gelten nur für die Adresse `temmchen.github.io`; in der Stick-Fassung gibt es keine Kopplung.
- Ein Update der Seite wird erst aktiv, wenn kein Fenster der Tafel mehr offen ist (eine laufende Stunde wird nie
  neu geladen).
- Im laufenden Fenster „Rotierender Zeiger“ bewegen sich Zeiger und Projektionslinien; bei mehr als vier Zeigern
  können Texte dort (Scheitelwerte, φ und Δt, Achsentitel) von einer Linie oder Kurve gekreuzt werden – zwischen
  so vielen Kurven bleibt keine freie Stelle. Das Standbild auf der Tafel ist davon frei.
- Achsenzahlen einer Achse in der Flächenmitte tragen einen Lichthof; Kurven laufen darunter hindurch. Texte, für
  die am Maßpfeil kein freier Platz ist, stehen an der nächsten freien Stelle.

Datum, Display-Modell, Browser und Version (*Hilfe*, unten) bitte oben notieren.
