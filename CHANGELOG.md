# Änderungen

## 1.6.4 – 19.12.2026

- **Tafeln in der Dateiansicht des verschlüsselten Sticks:** Die Tafeln liegen jetzt sichtbar im Ordner „Ablage ›
  Geotafel“, jede als Datei mit dem Namen der Tafel („Kräfte am Balken (…).geotafel“; ohne Titel „Tafel <Datum>“).
  Ein Klick auf die Datei öffnet sie in der Geotafel. Wird die Tafel umbenannt, heißt auch die Datei so; Tafeln im
  Papierkorb liegen im Unterordner „Papierkorb“. Wer eine Datei dort löscht, entfernt die Tafel vom Stick. Bereits
  gespeicherte Tafeln ziehen beim nächsten Start von selbst in den Ordner um.
- **Tafel-Datei öffnen:** „Tafel-Datei öffnen …“ liest auch eine Datei, die aus diesem Ordner auf den PC kopiert wurde.

## 1.6.3 – 19.12.2026

- **Tafeln auf dem verschlüsselten Stick:** Öffnet das Startprogramm eines verschlüsselten Sticks die Geotafel, sichert
  sie jede Tafel von selbst verschlüsselt auf dem Stick – ohne Dateiauswahl. In der Ecke steht „auf dem Stick gesichert ·
  Uhrzeit“. Beim nächsten Start, auch an einem anderen Rechner, liegen alle Tafeln wieder unter „Meine Tafeln“ (samt
  Papierkorb); endgültig Gelöschtes verschwindet auch vom Stick. Lässt sich der Stick nicht beschreiben (gesperrt,
  abgezogen), sagt die Anzeige „NICHT auf dem Stick gesichert“ und es wird weiter versucht.

## 1.6.2 – 19.12.2026

- **Jeder Start beginnt mit der grünen Tafel:** Die Geotafel öffnet jetzt immer eine frische Tafel in der gewählten
  Vorgabe (grün mit Punktraster). Die zuletzt benutzte Tafel bleibt unter „Meine Tafeln“ und lässt sich dort wieder
  öffnen. Wer lieber dort weitermacht, wo er aufgehört hat, schaltet in den Einstellungen „Immer mit leerer Tafel
  starten“ aus.

## 1.6.1 – 19.12.2026

- **Zweites Geodreieck direkt erreichbar:** In der Leiste des Geodreiecks steht der Knopf „2. Geodreieck“ – er holt das
  zweite für die Parallelverschiebung dazu und legt es wieder weg (bisher nur unter „Instrumente“).
- **Winkel am Geodreieck eintippen:** Der Knopf „Winkel“ fragt ohne Marke nach der Gradzahl und zeichnet das Segment
  (beide Schenkel mit Bogen); mit Marke – am Skalenrand gezogen – zeichnet er wie bisher sofort.
- **Gleich losziehen:** Wer Geodreieck oder Lineal einschaltet, während Hand, Auswahl oder ein anderes Werkzeug ohne
  Kantenfang gewählt ist, bekommt das Werkzeug „Strecke“ – der Strich an der Kante gelingt sofort. Die Zone an der
  Kante ist etwas breiter.

## 1.6.0 – 19.12.2026

- **Länge und Winkel eintippen (Polar-Eingabe wie im CAD):** Bei Strecke, Gerade, Halbgerade, Vieleck, Kreis, Winkel,
  Vektor, Pfeil, Mechanik und den neuen Werkzeugen steht eine kleine Zeile mit den Feldern „Länge“ (cm) und „Winkel“ (°).
  Ersten Punkt tippen, Werte eingeben, Eingabetaste – fertig. Ein einzelner Wert bindet nur die Länge oder nur die
  Richtung, der Rest folgt dem Zeiger. „5<30“ in einem Feld setzt beides; Ziffern, die man während des Zeichnens einfach
  tippt, landen im Feld Länge. Der Winkel zählt wahlweise ab der Waagerechten oder ab der letzten Strecke (dem ersten
  Schenkel, der vorigen Seite). Beim Kreis ist die Länge der Radius.
- **Winkel zeichnen:** neues Werkzeug – Scheitel, erster Schenkel, zweiter Schenkel (ziehen oder Länge und Winkel
  eintippen); gezeichnet werden beide Schenkel und der Winkelbogen mit Gradzahl. Die Strecke zeigt beim Ziehen
  zusätzlich den Winkel zur anliegenden Strecke an.
- **Punkte immer treffen:** Auf Punktraster, Karo- und Millimeterpapier rasten alle Zeichenwerkzeuge (Strecke, Winkel, Vektor,
  Pfeil, Schaltzeichen, Mechanik, Zirkel) jetzt in jeder Vergrößerung auf dem nächsten Rasterpunkt ein (bisher nur in dessen Nähe). Punkte, Enden, Schnittpunkte und
  Linien haben weiter Vorrang; abschaltbar in den Einstellungen („Immer am Raster einrasten“).
- **Regelmäßiges Vieleck:** Dreieck bis 60-Eck, über Umkreis, Inkreis oder Seitenlänge; Eckenzahl mit Schnellwahl und
  − / +.
- **Schraffur wie im CAD:** neues Werkzeug – in eine geschlossene Figur tippen schraffiert sie, oder eine Fläche Punkt
  für Punkt umfahren. Elf Muster (schräg, gegenläufig, waagrecht, senkrecht, gekreuzt, kariert, Doppellinie,
  gestrichelt, Mauerwerk, Punkte), Winkel und Linienabstand frei wählbar – auch nachträglich in den Eigenschaften.
- **Symbolbibliothek Elektrotechnik:** 80 Schaltzeichen nach DIN EN 60617 in neun Gruppen mit Suche – unter anderem
  Batterie mit Plus- und Minuspol, mehrzellige Batterie, Gleich- und Wechselspannungsquelle, Generator (G, G=, G~, G3~),
  Solarzelle, Wattmeter (auch mit Strom- und Spannungspfad), Ohmmeter, Frequenzmesser, cos-φ-Messer, Galvanometer,
  Oszilloskop, Zähler, Potentiometer, NTC, PTC, VDR, LDR, Sicherung, Erde, Schutzleiter, Transformator, Elko, LED,
  Fotodiode, Z-Diode, Schottky-Diode, Thyristor, Diac, Triac, Transistoren (NPN, PNP, N- und P-MOSFET),
  Brückengleichrichter, Operationsverstärker, Öffner, Wechsler, Taster, Relais, Motoren (M, M=, M~, M3~), Lautsprecher,
  Summer und die Logikgatter UND, ODER, NICHT, NAND, NOR, XOR, XNOR. Vier Größen (10, 20, 30, 40 mm); die Anschlüsse
  liegen immer im 5-mm-Raster.
- **Mechanik (neu, neben den Schaltzeichen):** Festlager, Loslager (auch mit Rollen), Einspannung, Pendelstütze,
  Federlager, Gelenk, Bolzen, Kraftpfeil, Moment links- und rechtsdrehend, Kräftepaar, Schwerpunkt, feste und lose Rolle,
  Rad, Kiste, Wagen, Keil, Achsenkreuze und Drehsinn als Zeichen; dazu von Punkt zu Punkt: Balken, Träger, Stab, Seil,
  Feder, Dämpfer, Streckenlast, Dreieckslast, schraffierter Boden, Wirkungslinie, Mittellinie und „Kraft“ (Kraftvektor
  F₁, F₂ … mit Maßstab 1 cm ≙ 10 N). Lager rasten an Balkenenden ein; Längen und Winkel lassen sich eintippen.
- **Geodreieck und Winkelmesser:** neuer Knopf „Strich“ (Strecke mit eingetippter Länge ab dem Nullpunkt) und neuer
  Knopf „Winkel“ – der Winkel zur Marke wird als Segment gezeichnet: beide Schenkel mit Bogen und Gradzahl. Der
  Winkelmesser fragt ohne Marke nach der Gradzahl.
- **Zweites Geodreieck für die Parallelverschiebung:** Liegt eine Kante des einen Geodreiecks an einer Kante des
  anderen (oder am Lineal), gleitet es beim Verschieben an ihr entlang und behält seinen Winkel – so verschiebt man
  Kräfte, Vektoren und Zeiger parallel. Das Werkzeug Vektor zeichnet jetzt auch direkt an einer Instrumentkante entlang.
- **Formeln ohne LaTeX:** Das Formelfenster hat die Schreibweisen „Einfach“ und „LaTeX“. Einfach heißt: tippen wie im
  Formel-Editor einer Textverarbeitung – `U/I`, `(a+b)/(c+d)`, `sqrt(x)`, `x^2`, `R_1`, `U_eff`, `alpha`, `omega`,
  `*`, `<=`, `+-`, `sin(x)`, `vec(a)`, `wurzel(3; x)`. Die Knöpfe fügen passende Bausteine ein, die Vorschau zeigt sofort
  das Ergebnis. LaTeX bleibt unverändert möglich; eine einfach getippte Formel öffnet beim Bearbeiten wieder so.
- **Start auf der grünen Tafel mit Punkten:** Neue Tafeln beginnen auf der grünen Tafel mit Punktraster (bisher weiß,
  kariert). Wer lieber etwas anderes hat, wählt es unter „Tafel wählen“ – das gilt dann für alle weiteren neuen Tafeln.

## 1.5.1 – 18.12.2026

- **Achsenkreuz – Ausgleichskurve von selbst:** Es genügt, die Messpunkte als „x y“ je Zeile einzutippen. Die Punkte
  werden sofort gezeichnet, die Achsen passen sich an die Punkte an (abschaltbar) und die am besten passende
  Ausgleichskurve wird durchgelegt – linear, quadratisch, kubisch, exponentiell, Potenz oder logarithmisch. Gewählt
  wird nach dem korrigierten Bestimmtheitsmaß; unter praktisch gleich guten Kurven gewinnt die einfachste. Eine feste
  Art lässt sich weiterhin wählen.
- Gleichungen der Ausgleichskurven ohne Rechenrauschen („x² + 1“ statt „1·x² + 1,8·10⁻¹⁵·x + 1“).

## 1.5.0 – 18.12.2026

- **Achsenkreuz als Funktionsplotter:** im Fenster „Achsenkreuz“ lassen sich bis zu sechs Funktionen eintragen
  (f, g, h, p, q, r), mit Knöpfen für die Standardfunktionen (x, x², x³, √x, 1/x, |x|, eˣ, ln x, lg x, sin x, cos x,
  tan x). Die Kurven werden auch auf logarithmischen Achsen gezeichnet; darunter steht die Legende.
- **Trigonometrie:** neue Art mit x-Achse in Vielfachen von π (π/2, π, 3π/2 …) und vordefinierten Bereichen
  (0 … 2π, −2π … 2π, 0 … 4π, −π … π) oder in Grad (0° … 360°, 0° … 720°); der Sinus ist vorgewählt.
- **Messpunkte und Ausgleichskurve:** Punkte als „x y“ je Zeile eintragen; daraus rechnet die Geotafel eine lineare,
  quadratische, kubische, exponentielle, Potenz- oder logarithmische Ausgleichskurve mit Gleichung und R² und zeichnet
  sie mit den Punkten ein.

## 1.4.0 – 18.12.2026

- **Achsenkreuz einfügen** (Gruppe „Einfügen“ und Menü): leeres Koordinatenkreuz zum Hineinzeichnen – linear,
  halblogarithmisch (x oder y logarithmisch) oder doppeltlogarithmisch. Linear: Bereich, Teilung und Maßstab je Achse,
  mit Schnellwahl „1 cm ≙ 1 / 2 / 5 / 10“. Logarithmisch: erste und letzte Zehnerpotenz und die Länge einer Dekade.
  Achsennamen frei, Gitterlinien abschaltbar, Vorschau im Fenster. Punkte und Striche rasten an den Gitterlinien ein
  (auch an den Zwischenlinien 2 … 9 der Dekaden); Doppeltipp mit dem Auswahl-Werkzeug ändert es nachträglich.
- **Immer mit leerer Tafel starten:** neuer Schalter in den Einstellungen (Abschnitt Seiten). Die zuletzt benutzte
  Tafel bleibt unter „Meine Tafeln“; eine noch leere Tafel wird weiterbenutzt.
- **Urhebervermerk:** „© Tom BLEYER · Version“ steht dezent und dauerhaft in einer Ecke der Tafel.

## 1.3.2 – 18.12.2026

- **Tafel wählen:** neue Kachel „Grüne Tafel mit Punktraster“.

## 1.3.1 – 18.12.2026

- **Abgleich der App im Hintergrund:** Ist die Tafel nicht sichtbar (Fenster verdeckt, App gewechselt), wird eine
  Änderung jetzt sofort gesichert und an die App gemeldet. Bisher hing beides an Zeitgebern, die der Browser im
  Hintergrund beliebig lange bremst – die Tafel kam dann erst nach vielen Sekunden oder beim nächsten Öffnen im
  iCloud-Bereich an. Beim Wegwechseln wird erst gesichert, dann gemeldet.

## 1.3.0 – 17.12.2026

- **Tafel wählen:** neuer Knopf in der Werkzeugleiste (auch im Menü und im Kontextmenü auf freier Fläche). Große
  Kacheln mit Vorschau stellen die Seite um oder legen eine neue an:
  - **Notizen:** Notizblatt liniert, Papier liniert, gelber Notizblock, Heft kariert, Punktraster, Blanko.
  - **Tafeln:** grüne Tafel (leer, mit Kästchen, mit Linien), schwarze Tafel, blaue Tafel, Schiefertafel, Whiteboard.
  - **Mathematik und Technik:** Kästchen 1 cm, Millimeterpapier, Koordinatensystem (auch auf grüner Tafel),
    Polarpapier, isometrisch.
  Nach einer Notiz- oder Tafel-Kachel ist der Stift gewählt; die Wahl gilt auch für weitere neue Seiten.
- **Zwei neue Tafelfarben:** Tafelblau und Notizgelb (auch in der Seitenleiste und in den Einstellungen).
- **Hand als eigener Knopf:** Das Hand-Werkzeug (Taste H) steht jetzt immer sichtbar in der Leiste – damit bewegt
  man sich frei über das endlose Blatt. Wie bisher geht das auch mit zwei Fingern, der Leertaste oder der mittleren
  Maustaste.
- **Schreiben wie auf einem Notizblatt:** Im Fenster „Tafel wählen“ lässt sich „Nur der Stift schreibt – der Finger
  verschiebt“ einschalten: Der Apple Pencil schreibt, der Finger bewegt das Blatt. Das Blatt ist endlos; der Export
  (Menü › Exportieren, PNG „Ganze Seite“ oder PDF „passend“) nimmt alles Geschriebene.

## 1.2.2 – 17.12.2026

- **Start auf PCs mit gesperrtem Speicher:** Auf Rechnern, deren Browser den Speicher der Seite sperrt (Einstellung
  „alle Cookies blockieren“, viele Schul- und Firmen-PCs, strenge Datenschutz-Einstellungen), blieb die Geotafel
  eine leere Seite. Jetzt startet sie auch dort – ohne gemerkte Einstellungen und mit dem Hinweis, dass die Tafel
  nur im Arbeitsspeicher liegt.
- **Datenbank antwortet nicht:** Reagiert der Browser-Speicher nicht (beschädigtes Profil, ein anderer Tab
  blockiert), startet die Tafel nach vier Sekunden im Arbeitsspeicher, statt nie fertig zu werden.
- **Hinweis statt leerer Seite:** Kann die Tafel gar nicht starten (sehr alter Browser, Dateien nicht ladbar,
  `index.html` aus einer heruntergeladenen Kopie per Doppelklick geöffnet), steht jetzt ein Hinweis mit der
  richtigen Adresse und einem Knopf „Neu laden“ da (DE/FR/EN). Für den Doppelklick gibt es die Stick-Fassung
  `stick/Geotafel.html`.

## 1.2.1 – 17.12.2026

- **Einrasten beim Verschieben neu gebaut** – es greift jetzt bei allen Objekten, nicht nur bei Vektoren und Strecken:
  - **Raster:** Bei sichtbarem Raster liegt ein verschobenes Objekt danach wie ein gezeichnetes auf dem Raster
    (waagrecht und senkrecht getrennt, im ganzen Fangradius). Vorher rastete es nur ganz nahe am Rasterpunkt ein –
    meist blieb das Objekt neben dem Raster liegen.
  - **Kreise** rasten auch mit ihren vier Scheitelpunkten an Punkten und Endpunkten ein (der Kreis läuft dann durch
    den Punkt), nicht nur mit dem Mittelpunkt.
  - **Linien an Punkte:** Eine verschobene Strecke, Gerade oder ein Kreis legt sich mit der Linie an einen fremden
    Punkt oder Endpunkt (bisher nur umgekehrt: eigener Punkt auf fremde Linie).
  - **Texte, Formeln, Stempel und Maße** stellen sich mit ihrem Rahmen in eine Flucht mit anderen solchen Objekten
    (Kante an Kante, Mitte an Mitte, Ecke auf Ecke); gestrichelte Linien zeigen die Flucht. Neben einem Punkt bleibt
    ein Text frei – Beschriftungen kleben nicht.
  - **Körper-Werkzeug:** Ein mit dem Körper-Werkzeug verschobener Körper rastet jetzt ebenso ein.
  - Freihandstriche bleiben bewusst frei. Mit gedrückter Alt-Taste ist jede Bewegung frei; abschaltbar unter
    Einstellungen › Eingabe („Einrasten beim Verschieben“, Raster über „Raster-Fang“).

## 1.2.0 – 16.12.2026

- **Einrasten beim Verschieben und Kopieren:** Wer mit dem Auswahlwerkzeug Objekte verschiebt (auch „Verschieben“ und
  „Kopie verschieben“ aus dem Kontextmenü), spürt jetzt den Fang: Endpunkte, Ecken und Punkte rasten an den Punkten
  anderer Objekte ein, sonst auf einer Linie, sonst am Raster. So setzt man einen Vektor parallel verschoben genau
  Kopf an Fuß an den anderen (Vektorsumme) oder legt eine Kopie exakt an. Die orange Markierung zeigt die Stelle.
  Am Raster rastet es nur nahe am Rasterpunkt, dazwischen bleibt die Bewegung frei; mit gedrückter Alt-Taste ganz
  frei. Abschaltbar unter Einstellungen › Eingabe › „Einrasten beim Verschieben“.
- **Bild / PDF einfügen** steht jetzt immer als eigener Knopf in der Werkzeugleiste (vorher im Aufklapper „Einfügen“),
  dazu im Menü und im Kontextmenü auf freier Fläche („Bild oder PDF hier einfügen …“ – das Bild landet an der
  angetippten Stelle). Die Dateiauswahl nimmt Bilder **und PDF**: Bilder kommen auf die aktuelle Seite, bei einer PDF
  wird jede Seite eine Tafelseite.
- **Bildschirmfoto einfügen:** neuer Punkt „Aus Zwischenablage einfügen (Bildschirmfoto)“ im Menü und im Kontextmenü –
  für iPad und iPhone, wo es kein ⌘ + V gibt. Mit der Tastatur geht weiter Strg/⌘ + V; auch eine kopierte PDF-Datei
  wird so importiert.
- **Griechische Buchstaben in jedem Textfeld:** Sobald man Text eingibt (Text und Beschriftung auf der Tafel, Namen,
  Einheiten, Titel …), erscheint neben dem Feld der Knopf **αβγ**. Er öffnet eine Tafel mit allen Buchstaben samt
  Varianten und Großbuchstaben; ein Tipp setzt den Buchstaben an der Schreibmarke ein. Getippte LaTeX-Namen wie
  \alpha, \varphi oder \Omega werden beim Weiterschreiben zum Zeichen. Reine Zahlenfelder bleiben ohne Knopf.

## 1.1.6 – 16.12.2026

- Radierer: Auch der Teilradierer (Grundeinstellung) entfernt jetzt berührte **Maße** und **Punkte** ganz. Strecken,
  Kreise und andere Konstruktionen bleiben wie bisher; die entfernt weiter der Objektradierer.
- Apple Pencil: Langes Halten (0,7 s) öffnet bei Auswahl, Bemaßung, Punkt, Text, Formel, Zeiger und Vektor das
  Kontextmenü wie die rechte Maustaste. Beim Zeichnen bleibt das aus, damit ruhiges Ansetzen kein Menü öffnet.
- iPad-App: **Drücken am Apple Pencil Pro** öffnet das Kontextmenü an der Stiftspitze, bei jedem Werkzeug. Die
  Einstellung des iPad für das Drücken (Kurzbefehl oder Ignorieren) wird beachtet.

## 1.1.5 – 16.12.2026

- Griechische Buchstaben wie in LaTeX: Auf der Tafel (Bemaßung, Winkel, Punktnamen, Beschriftungen, Zeiger) stehen
  Kleinbuchstaben kursiv in der LaTeX-Schrift, Großbuchstaben aufrecht. φ (\varphi, mit Schleife) und ϕ (\phi, mit
  Strich) sind zwei verschiedene Zeichen, ebenso ε/ϵ, θ/ϑ, ρ/ϱ, π/ϖ, σ/ς.
- Namensfenster: alle griechischen Buchstaben samt Varianten, unter jedem Knopf der LaTeX-Name (phi, varphi …);
  getippte Befehle wie \varphi oder \alpha werden sofort zum Zeichen.
- Formel-Werkzeug: Knöpfe für \phi, \epsilon, \theta, \eta, \sigma, \psi, \kappa, \nu, \xi, \chi, \zeta, \varrho,
  \Phi, \Psi, \Gamma, \Lambda, \Theta, \Pi dazu, jeder mit seinem Namen. Eingegebenes ϕ wird jetzt \phi (vorher
  \varphi), θ wird \theta und ϑ \vartheta.

## 1.1.4 – 16.12.2026

- Bemaßung: neue Wahl **Beschriftung** in der Leiste – **Wert** (wie bisher „5,0 cm“), **Name = Wert** („a = 5,0 cm“)
  oder **Nur Name** („a“, „φ“, „x₁“). Mit Namen öffnet sich nach dem Ablegen ein kleines Fenster mit Vorschlag
  (a, b, c … für Längen, α, β … für Winkel, r und d für Radius und Durchmesser), Knöpfen für griechische Buchstaben und
  Vorschau; Index mit _ (x_1). Enter übernimmt, Esc verwirft das Maß, leerer Name zeigt den Wert. Namen stehen im
  Formelsatz auf der Tafel (Buchstaben kursiv, Index tiefgestellt).
- Eigenschaften eines Maßes oder Winkels: Feld **Name** mit Knopf **αβ** (griechische Buchstaben) und Wahl **Anzeige**
  (Wert, Name = Wert, Nur Name) – auch für schon gezeichnete Maße.
- Winkel-Werkzeug: Schalter **Nur Name (ohne Grad)** – der Winkel zeigt α, β … statt der Gradzahl.
- Zeiger: In den Einstellungen unter „Phasenwinkel beschriften“ lässt sich **nur φ** wählen – der Phasenbogen zwischen
  zwei Zeigern (und in den Vorlagen) zeigt dann φ statt „φ = 45,0°“.

## 1.1.3 – 15.12.2026

- Rechtsklick auf ein Objekt (bei jedem Werkzeug; am Mac auch ctrl + Klick, am Finger langes Drücken): neu im Menü
  **Verschieben**, **Drehen** und **Kopie verschieben**. Das Objekt hängt danach an der Maus – Verschieben folgt dem
  Zeiger, Drehen dreht um die Mitte (rastet bei 15°, Winkel wird angezeigt); ein Klick legt ab, Esc bricht ab. Mit dem
  Finger zählt der nächste Zug, auch neben dem Objekt. Die Kopie entsteht erst beim Ablegen. Je ein Rückgängig-Schritt.
- Rechtsklick im Rahmen einer Mehrfachauswahl (auch zwischen den Objekten) gilt der ganzen Auswahl.
- Das Menü ist in Gruppen mit Trennlinien geordnet; „Duplizieren“ bleibt in der Leiste des Auswahl-Werkzeugs und als
  Strg/⌘ + D.
- Geprüft in Safari, Firefox und Chrome/Edge, auch in der Stick-Fassung: Rechtsklick, ctrl + Klick am Mac und der Ablauf
  mit der echten Maus; das Menü des Browsers bleibt überall aus. Die Browser-Tests laufen jetzt zusätzlich in Firefox
  und im iPad-Profil.

## 1.1.2 – 13.12.2026

- Externer Monitor an der App: Wird die Tafel verkleinert abgebildet, bleibt das Raster mindestens einen Bildpunkt
  breit und wird etwas kräftiger gezeichnet (vorher verschwand es auf dunkler Tafel). Im Browser ändert sich nichts.

## 1.1.1 – 13.12.2026

- Handy-Kopplung eingerichtet: Der Kopplungs-Server läuft, „Handy koppeln“ (Taste Q) zeigt jetzt den QR-Code.
  Die Stick-Fassung bleibt ohne Kopplung.

## 1.1.0 – 12.12.2026

- Meine Apps: Fenster mit Kacheln für die eigenen Web-Apps (Liste in `js/meine-apps.json`), App im Fenster oder
  in neuem Tab, Laser über der App; der Rechner öffnet den fx-991-Trainer im Fenster.
- Formerkennung (Schalter beim Stift und in den Einstellungen): am Ende des Strichs kurz ruhig halten → Strecke,
  Kreis, Ellipse, Rechteck, Dreieck oder Pfeil; ohne Halten bleibt es Freihand.
- Konstruktionsablauf abspielen (Gruppe Konstruieren › „Ablauf abspielen“): Schieberegler, Schrittknöpfe und
  automatisches Abspielen in drei Tempi; die Zeichnung selbst bleibt unverändert.
- Schaltzeichen nach DIN EN 60617 (Gruppe Einfügen): Widerstand, Spule, Kondensator, Spannungs- und Stromquelle,
  Lampe, Schalter, Diode, Spannungs- und Strommesser, Masse, Knoten; alles rastet im 5-mm-Raster ein, Leitungen
  knicken rechtwinklig.

## 1.0.1 – 12.12.2026

- „Seite leeren“ steht zusätzlich im Menü und in der Seitenübersicht (bisher nur beim Radierer).

## 1.0.0 – 12.12.2026

- Barrierefreiheit: gut sichtbarer Fokusrahmen in beiden Themen, kräftigere Ränder der Eingabefelder, Pfeiltasten
  in den Leisten, Fokus kehrt nach Esc zurück, Fehlermeldungen als Hinweis für Vorleseprogramme, Tour hält bei
  Fokus an, Beschreibung der Zeichenfläche.
- Leistung belegt: 5 000 Objekte bei 60 Bildern je Sekunde, Start unter 0,2 s, Dauertest ohne Speicherzuwachs;
  Rückgängig-Speicher entfernter Seiten wird aufgeräumt.
- Spotlight liegt auf der Taste S.
- Kein Text auf Zeigern: Namen sehr kurzer Zeiger weichen aus, im Fenster „Rotierender Zeiger“ liegen die Namen
  frei neben den Spitzen; im Standbild stehen φ/Δt und die Beschriftung der Zeitachse frei von Achsenwerten.
- Diagramme: Maßpfeile liegen im sichtbaren Bereich; Maßtexte, Markierungen, Effektivwert-Namen und die Legende
  suchen eine Stelle frei von Kurven, Linien, Achsenwerten und anderen Texten (Legende notfalls als Zeile oben).
- Eingefügte Vorlagen und Standbilder rücken ganz in den freien Bereich (nicht unter Leisten oder das Fenster);
  Fenster öffnen beim ersten Mal zwischen den Leisten.
- README in drei Sprachen mit QR-Code und Bildschirmfotos, Abläufe für Lehrkräfte, Checkliste `docs/ABNAHME.md`.

## 0.8.0 – 12.12.2026

- Funktionsgraph als Tafelobjekt: Funktionsliste, Parameter mit Schiebereglern, Wertetabelle, Nullstellen, Extrema,
  Wendepunkte, Schnittpunkte, Tangente, Normale, Fläche zwischen Kurven (Ergebnisse wie in RPN42).
- Rechner: Grundrechenarten bis Logarithmen, Grad/Bogenmaß, komplexe Zahlen in j, Ans, Verlauf, „Auf die Tafel“,
  Übernahme in Eingabefelder, fx-991-Trainer.
- Körper: zehn Körper, frei drehbar oder in Kavalierperspektive, verdeckte Kanten gestrichelt, Ecken und Kanten
  beschriftbar, Raumdiagonale, Körpernetz auf- und zuklappen.
- Präsentieren: Laserpointer, Zeigehand, Kreis-Hervorhebung, Spotlight, Lupe, Abdecken, Stoppuhr/Countdown;
  im Beamer-Modus dickere Linien und kräftigeres Raster.
- PDF-Arbeitsblätter importieren (pdf.js lokal).
- Vorlagen-Übersicht für Zeigerdiagramme (Drehstrom Stern/Dreieck mit Spannungen und Strömen u. a.) und
  „Schaltung eingeben“ mit ausführlicher komplexer Rechnung; nachträglich änderbar.
- Bemaßung als eigene Gruppe „Messen“, immer sichtbar.
- Einfache Ansicht nach Abschnitt 5 (Stift, Textmarker, Radierer, Geodreieck, Zirkel); Hilfe mit Animationen, Tour.
- Zeigerbeschriftungen weichen auch Pfeilspitzen aus, auch bei φ ≈ 0; Eckennamen der Körper liegen neben den Kanten;
  am Handy steht „Vorlagen“ vorne in der Leiste; ein PDF ersetzt eine leere Startseite.

## 0.6.0 – 12.12.2026 (Kopplung lokal)

- Handy koppeln per QR-Code mit Vergleichszahl, Ende-zu-Ende-Verschlüsselung (AES-256-GCM), Live-Zeichnen,
  Fernbedienung, Laser, Dokumentenkamera, Notizen; Passkey-Anmeldung und Freigabe fremder Tafeln.
- Kopplungs-Server (Cloudflare Worker) mit lokalen Tests; bereitgestellt wird er erst nach Einrichtung durch die
  Lehrkraft (`server/README_SERVER.md`).

## 0.5.0 – 12.12.2026

- Vektoren: ziehen mit Rasterfang und Kopf-an-Fuß, Namen a⃗, b⃗ …, Spaltenvektor, Betrag, Winkel, Komponenten;
  Summe (auch animiert und als Parallelogramm), Differenz, Gegenvektor, Vielfaches, Linearkombination,
  Winkel, Skalarprodukt, Normalenvektor; Kräfte mit Maßstab und schiefer Ebene.
- Parallel verschieben von Vektoren und Zeigern, auf Wunsch verknüpft: Ändert man einen Repräsentanten,
  ändern sich alle in einem Schritt.
- Zeiger mit Eingabe (Betrag/Winkel oder Re/Im, Dezimalkomma), Maßstab je Größe mit Legende, Bezugszeiger,
  Phasenwinkel, Addition; Vorlagen für R, L, C, RL/RC/RLC in Reihe und parallel, Dreiecke, Kompensation, Drehstrom.
- Rotierender Zeiger mit gekoppeltem Liniendiagramm (ωt oder ms), Summenkurve, Standbild auf die Tafel.
- Diagramme mit Achsen nach DIN 461: Sinusgrößen, Funktionen, Wertetabellen und CSV mit Ausgleichskurve und R²,
  Kennlinien, Impulsdiagramm, Säulen und Kreis; Markierungen, Maßpfeile, Ablesehilfe.
- „Einpassen“ berücksichtigt die Leisten am Rand.
- Zeichnen mit dem Finger am iPhone und iPad: Ein Finger galt dort fälschlich als Handballen; Handballen werden nur
  noch verworfen, wenn mit dem Stift gearbeitet wird.

## 0.4.0 – 12.12.2026

- Text direkt auf der Tafel (Größe, fett, kursiv, Farbe); Beschriftungen hängen am Objekt und wandern mit.
- Formeln mit Live-Vorschau und Knopfleiste (Bruch, Wurzel, Hoch/Tief, Griechisch, Vektor, Scheitelwert,
  komplexe Größe, °, Ω …), Dezimalkomma, auch offline und auf dem Stick.
- Pfeile: einfach, Doppelpfeil, Maßpfeil, gebogen, Zählpfeile für Spannung und Strom, Hinweis mit Textkasten;
  Stempel (Häkchen, Kreuz, ?, !, ①②③, rechter Winkel).
- Bearbeiten: Lasso, drehen und skalieren mit Griffen, Gruppieren, Ausblenden, Kopieren zwischen Seiten und Tafeln;
  Eigenschaften-Fenster mit exakten Werten, Pfeilspitzen, Füllung, Schraffur und Deckkraft.
- Bilder einfügen (Datei, Zwischenablage, Ziehen), zuschneiden, drehen, in den Hintergrund sperren.
- Export als PNG (Ansicht, Seite, Auswahl), als PDF aller Seiten (Vektor) und Druckansicht A4.
- Datei-Befehle (Sichern, Öffnen, Exportieren) stehen im Menü.

## 0.3.0 – 12.12.2026

- Konstruktionswerkzeuge: Punkt, Strecke, Gerade, Halbgerade, Vieleck, Kreis, Kreisbogen, Ellipse, Rechteck, Winkel.
- Fang an Punkten, Endpunkten, Schnittpunkten, Mittelpunkten, Linien und am Raster; Live-Maße.
- Geodreieck, Lineal, Winkelmesser und Zirkel; Stift und Strecke zeichnen exakt an Instrumentkanten.
- Bemaßung (wandert mit) und Konstruktionshilfen; Hilfslinien ein- und ausblenden.
- Einstellungen: Millimeter-Fang, Drehrasten, Größe des Geodreiecks.
- Stick-Fassung: die ganze Tafel als eine Datei `stick/Geotafel.html`, startet per Doppelklick ohne Internet.
- Tafel als Datei sichern und öffnen (`.geotafel`); in Edge und Chrome sichert sie danach von selbst nach.

## 0.2.0 – 12.12.2026

- Unendliche Tafel mit Seiten, neun Papierarten, fünf Tafelfarben und Vorlagen.
- Stift mit Glättung und Druckstärke, Textmarker, Teil- und Objektradierer, Auswahl, Rückgängig und Wiederholen.
- Werkzeugleiste (oben, unten, links, rechts), Kontextleiste, schwebende Fenster, Einstellungen, Hilfe.
- Hell und Dunkel, Beamer-Modus, einfache Ansicht, Deutsch, Français, English.
- Automatisches Speichern im Browser, „Meine Tafeln“ mit Papierkorb, offline nutzbar.

## 0.1.0 – 12.12.2026

- Grundgerüst: Ordnerstruktur, Lizenz, Testrahmen, Versionsdatei.
