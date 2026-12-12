# Prüfung der Bedienung (Blick eines Schülers, 12.12.2026)

Grundlage: Bildschirmfotos des Starts (Mac 1440 × 900, 4K-Display, iPhone, hell und dunkel, iPhone im
Beamer-Modus) und der fünf Tafelfarben aus `tests/browser/` (Ablage `tests/browser/ausgabe/`).

## Unklar oder unbequem

1. **Rückgängig liegt oben rechts, die Werkzeuge unten.** Am großen Display erreicht ein kleiner Schüler die
   Dauerleiste (Rückgängig, Seiten, Zoom) nicht; gerade Rückgängig braucht man ständig. Vorschlag: Rückgängig/
   Wiederholen zusätzlich in die untere Werkzeugleiste oder die Dauerleiste am 4K-Display unten.
2. **iPhone: Kontextleiste abgeschnitten.** Man sieht nur sechs Farben; dass rechts Stärke und Strichart folgen,
   verrät nichts (kein Pfeil, kein Verlauf am Rand). Vorschlag: Abschnitte als Aufklapper („Farbe“, „Stärke“)
   oder ein sichtbarer Hinweis zum Weiterwischen.
3. **iPhone: Radierer nur über „Zeichnen ^“.** Der kleine Pfeil am Gruppenknopf wird leicht übersehen; Radierer
   ist nach dem Stift das häufigste Werkzeug. Vorschlag: Radierer immer als eigenen Knopf zeigen.
4. **iPhone im Beamer-Modus:** der Menüknopf ragt rechts aus dem Bild und ist kaum zu treffen.
5. **iPhone: Hell/Dunkel, Zoom und Einpassen nur im Menü** – ohne Hinweis findet man sie nicht; die Anzeige
   „100 %“ fehlt ganz, so merkt man nicht, dass man versehentlich gezoomt hat.
6. **Dunkle Oberfläche, weiße Tafel:** gewollt, wirkt aber beim ersten Umschalten wie „hat nicht geklappt“, weil
   sich die große Fläche nicht ändert. Vorschlag: kurze Meldung „Tafelfarbe: Seitenleiste“.
7. **Ausgegraute Beschriftungen** (Rückgängig, Wiederholen, Vorige Seite) sind in hell sehr blass; man erkennt
   nicht, ob der Knopf fehlt oder nur gerade nicht geht.
8. **„Einklappen“ in der Werkzeugleiste** sieht aus wie ein Werkzeug (gleiche Form wie Stift, Hand …);
   ein Schüler tippt es aus Versehen an und sucht danach die Werkzeuge.
9. **Hand-Werkzeug:** auf Touch-Geräten verschieben zwei Finger ohnehin – der Knopf „Hand“ belegt Platz, den der
   Radierer bräuchte (vgl. Punkt 3).
10. **Strich mit Stiftdruck:** an Stellen mit Druckwechsel sieht man kleine Stufen/Knicke im Strich (Teilstücke
    mit eigener Breite) – auf der Kreidetafel gut sichtbar.
11. **Einstellungen:** die Wahlknöpfe (Sprache, Thema, Papier …) sind nur 40 px hoch, kleiner als alle anderen
    Knöpfe; am Display mit dem Finger knapp.
12. **Seitenleiste:** der Griff zum Verschieben einer Seite ist nur 36 px breit und ohne Beschriftung; dass man
    Seiten auch durch langes Drücken der Miniatur ziehen kann, erfährt man nirgends.
13. **Farbknöpfe ohne Text:** gut für Platz, aber farbenblinde Schüler sehen nur am Tooltip (Hover, gibt es am
    Display nicht), welche Farbe gewählt ist. Die Palette „Farbenblind“ steckt tief in den Einstellungen.
14. **Gut:** klare Symbole mit Beschriftung am Mac, aktives Werkzeug deutlich blau, Tinte auf allen fünf Tafeln
    kräftig (Kontrast 7,7:1 auf Kreidegrün bis 17,8:1 auf Weiß), dunkle Leisten am 4K-Display ruhig.


## Instrumente (0.3.0)

Gesehen auf Mac (1440 × 900), 4K-Display, iPhone, hell und dunkel, Internet- und Stick-Fassung.

- **Geodreieck:** ohne Anleitung verständlich. Die Knopfleiste unter der Hypotenuse ist beschriftet (Schenkel,
  Senkrechte, Parallele, Abstand, Spiegeln, 90° drehen, Sperren, Schließen), der runde Drehgriff über der Spitze
  ist klar als Griff zu erkennen, die Winkel-Plakette zeigt den Drehwinkel groß, die Marke beim Winkelantragen
  ist orange und gut sichtbar. Linien an der Kante zeigen ihre Länge live in cm.
- **Zirkel:** Nadel, Bleistiftschenkel und Drehgriff sind deutlich unterschieden; die Radius-Plakette
  „r = 4,0 cm“ mit eigenem Schloss steht am Bleistift. Die Knöpfe am Gelenk tragen seit 0.3.0 eine kurze
  Beschriftung („Schließen“, „Festhalten“/„Lösen“), weil zwei gleiche Schlösser (Zirkel und Radius) ohne Text
  nicht zu unterscheiden waren.
- **Lineal, Winkelmesser:** dieselbe Bedienung wie das Geodreieck (Drehgriff, Plakette, Leiste); das Verlängern
  des Lineals über die Rillen am rechten Ende ist ohne Hinweis nicht sofort zu finden – die Länge lässt sich
  aber auch in der Leiste eingeben.

Offen für später:
- iPhone: Unter 560 px Breite zeigt die Leiste am Geodreieck nur Symbole.
- Bei 1440 px und 4K kürzt die Werkzeugleiste einzelne Beschriftungen („Winkelmess…“).
- Stick-Fassung: Der Erst-Hinweis verdeckt die obere Leiste, bis er nach 20 s verschwindet oder geschlossen wird.
