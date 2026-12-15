# Architektur der Geotafel

Reine ES-Module, kein Build-Schritt, kein Framework, keine fremden Dienste. Kommentare und Bezeichner auf Deutsch.

## Schichten

| Schicht | Ordner | Regel |
| --- | --- | --- |
| Rechenkern | `js/kern/` | reine Funktionen ohne DOM, mit JavaScriptCore testbar |
| Dokumentmodell | `js/modell/` | reines JSON; Änderungen nur über Operationen |
| Zustand | `js/zustand.js` | gemeinsamer Zustand, Ereignisse `an` / `melde`, `fuehreAus(op)` |
| Darstellung | `js/ansicht/` | drei Canvas-Ebenen: Grund, Inhalt, Aktiv |
| Eingabe | `js/eingabe/` | Pointer Events, Gesten, Tastatur |
| Werkzeuge | `js/werkzeuge/`, `js/instrumente/` | melden sich in `werkzeuge/register.js` an |
| Oberfläche | `js/oberflaeche/`, `js/panels/` | Leisten, Fenster, Dialoge (DOM) |
| Speicher | `js/speicher/` | IndexedDB, Export, Import |

## Koordinaten

Welt in Millimetern, y nach unten. `Kamera` (`js/ansicht/kamera.js`): `x`, `y` = Weltpunkt links oben, `z` = Zoom
(1 = 100 % = Echtgröße), `massstab` = Bildschirmpixel je mm, `zuWelt(sx, sy)`, `zuSchirm(wx, wy)`, `zoome(f, sx, sy)`,
`verschiebe(dsx, dsy)`, `einpassen(grenzen, breite, hoehe)`. Fangradien und Griffgrößen immer in Bildschirmpixeln
(`px / kamera.massstab` = mm).

## Dokument

```
Dokument { format: 1, app: 'geotafel', version, id, titel, seiten: [Seite], massstaebe: {}, papierkorb: [] }
Seite    { id, papier, tafel, objekte: [Objekt], name?, lineatur?, ansicht?: { x, y, z } }
Objekt   { id, typ, stil: { farbe, staerke (mm), art, deckkraft?, fuellung? }, gesperrt?, versteckt?, … }
```

Farben sind Palettennamen (`tinte`, `rot`, `blau`, `gruen`, `orange`, `violett`, `tuerkis`, `grau`, `gelb`, `rosa`)
oder `#rrggbb`; `ansicht/stile.js` übersetzt sie je Tafelfarbe. Stricharten: `voll`, `strich`, `punkt`, `strichpunkt`.

Grundtypen (`modell/typen-basis.js`): `strich { punkte: [x0, y0, x1, y1, …], druck?, marker? }`,
`strecke { von: [x, y], bis: [x, y] }`, `text { x, y, text, groesse, fett?, kursiv? }`.

Geometrie (`modell/typen-geo.js`): `punkt { x, y, name?, form }`, `gerade { von, bis }`, `halbgerade { von, bis }`,
`polygon { punkte, geschlossen }`, `kreis { mitte, r }`, `bogen { mitte, r, start, ende }`,
`ellipse { mitte, rx, ry, drehung }`, `rechteck { x, y, b, h, drehung? }`,
`winkel { scheitel, a, b, ueberstumpf?, name?, stellen?, radius? }`. Winkel im Modell in Bogenmaß, mathematisch
positiv wie am Bildschirm gesehen: Richtung von M nach P = `atan2(-(P.y − M.y), P.x − M.x)`; ein Bogen läuft von
`start` gegen den Uhrzeigersinn bis `ende`.

Fang und Schnittpunkte: Typen melden zusätzlich `fangPunkte(o)`, `fangLinien(o)`, wahlweise `fangGrenzen(o)` und
`unbegrenzt: true` (siehe Kopf von `modell/objekte.js`, `kern/schnitt.js`, `kern/fang.js`). Werkzeuge fangen mit
`k.fang(e, opt)` bzw. `k.fangBei(x, y, opt)` und räumen mit `k.fangAus()` auf; Live-Maße mit
`k.zeigeMass(text, x, y)` / `k.massAus()` (alles in `eingabe/fangen.js`).

Instrumente (`instrumente/basis.js`): `registriereInstrument({ id, standard, zeichne, griff, kanten?, fangLinien?,
tastendruck?, mitte? })`, Zustand über `k.instrumente.zustand(id)` / `k.instrumente.setze(id, felder)`, Umrechnung
`zuWelt(z, lx, ly)` / `zuLokal(z, x, y)`. Werkzeuge mit `kantenfang: true` fragen `k.kante(e)` und zeichnen dann
entlang der Kante (Muster: `werkzeuge/stift.js`).

Bemaßung (`modell/typen-mass.js`): Typ `mass { art, an?, an2?, punkte, versatz, einheit, stellen }`. Ein Maß mit
`an` berechnet seine Lage bei jedem Zeichnen aus dem Bezugsobjekt; dafür setzt app.js `setzeNachschlag(fn)`,
Miniaturen fremder Seiten zeichnen in `mitNachschlag(objekte, fn)`. Wird ein Bezugsobjekt gelöscht, hängt eine
Vorstufe (`setzeVorstufe` in zustand.js) `loesenOps` vor die Operation: das Maß bleibt als freies Maß stehen.

Flache Instrumente (Geodreieck, Lineal, Winkelmesser) teilen sich die Bedienung in `instrumente/platte.js`
(verschieben, Drehgriff, Plakette mit Eingabe, Knopfleiste, Sperren, Anschmiegen); die reinen Rechnungen stehen in
`kern/instrument-geometrie.js`, die des Zirkels in `kern/zirkel.js`. Ein Tipp auf einen Instrument-Griff erreicht
das Werkzeug darunter nicht.

Neuer Objekttyp = zwei Anmeldungen:

- `registriereTyp(typ, { grenzen(o), treffer(o, x, y, tol), verschoben(o, dx, dy) })` in `js/modell/` (rein);
- `registriereZeichner(typ, fn(ctx, o, u))` in `js/ansicht/` – `ctx` steht in Weltkoordinaten (mm); nur Pfad-, Text-
  und Transformationsbefehle des Canvas benutzen. `u = { massstab, tafel, dunkel, farbe(name), sicht, export }`.

## Operationen

Jede Änderung ist eine Operation (`modell/operationen.js`): `hinzufuegen`, `entfernen`, `aendern` (Felder ersetzen,
`null` entfernt ein Feld), `ordnen`, `seite_neu`, `seite_entfernen`, `seite_aendern`, `seite_verschieben`,
`dok_aendern`, `gruppe`. `fuehreAus(op)` aus `zustand.js` wendet sie an, legt die Umkehrung in den Verlauf
(je Seite ein Stapel, mindestens 200 Schritte) und meldet die Ereignisse. **Das Dokument nie direkt verändern.**
Mehrere Änderungen, die ein Schritt sein sollen, als `gruppe` ausführen. Während des Ziehens nur in der aktiven Ebene
zeichnen und am Ende eine Operation ausführen. Wo das Dokument schon während des Ziehens geändert werden muss
(Radieren), `fuehreAus(op, kette)` mit derselben `kette` (z. B. `neueId()` je Zug) aufrufen – direkt aufeinander
folgende Operationen einer Kette sind ein einziger Rückgängig-Schritt.

## Ereignisse (`an(name, fn)`, `melde(name, daten)`)

`dokument`, `operation { op, umkehr, quelle }`, `objekte { seite }`, `seiten`, `seite`, `werkzeug { alt, neu }`,
`stil { werkzeug }`, `auswahl`, `einstellungen { name, wert }`, `kamera`, `kontextmenue (Eingabeereignis)`,
`doppeltipp (Eingabeereignis)`, `sprache`. Wünsche an die Oberfläche: `seitenleiste`, `tafeln-oeffnen`,
`einstellungen-oeffnen`, `hilfe`, `koppeln` (jeweils ohne Daten; das zuständige Fenster öffnet oder schließt sich).

## Kontext `k`

Jedes Modul der Oberfläche exportiert `einrichten(k)`; `app.js` ruft es beim Start auf. Werkzeuge bekommen `k` bei
jedem Aufruf. Inhalt von `k`:

`version`, `zustand`, `einstellungen`, `kamera`, `zeichner`, `app` (Element `#app`), `flaeche` (Element der Tafel),
`seite()` (aktuelle Seite), `stil(werkzeugId, standard)`, `setzeStil(werkzeugId, felder)`, `setzeWerkzeug(id)`,
`setzeEinstellung(name, wert)`, `setzeDokument(dok, tafelId)`, `setzeAuswahl(ids)`, `geheZuSeite(index)`,
`fuehreAus(op)`, `rueckgaengig()`, `wiederholen()`, `kannRueck()`, `kannVor()`, `plane(ebene = 'aktiv')`,
`an`, `melde`, `eingabe`, `t(schluessel, …)`,
`ansicht: { einpassen(), hundert(), zoome(faktor), prozent() }`.

Einstellungen stehen in `zustand.einstellungen` (Namen und Standardwerte in `zustand.js`), geändert wird nur mit
`setzeEinstellung`.

## Werkzeuge

`registriereWerkzeug({ id, gruppe, taste?, einfach?, optionen?, farben?, stil?, zeiger?, beginn(e, k), zug(e, k),
ende(e, k), abbruch(k), schweben(e, k), tipp(e, k), zeichneAktiv(ctx, u, k), aktiviert(k), deaktiviert(k) })`.
`registriereAktion({ id, gruppe, taste?, einfach?, ausfuehren(k), aktiv?(k) })` für Knöpfe ohne Modus.
`optionen` nennt die Standardregler der Kontextleiste (`'farbe'`, `'staerke'`, `'art'`); der Stil dazu steht in
`k.stil(id, def.stil)` und wird mit `k.setzeStil(id, felder)` geändert. Weitere Regler liefert
`eigeneOptionen(k) → [{ art: 'wahl' | 'regler' | 'schalter' | 'knopf', id, text (Sprachschlüssel),
werte?: [{ wert, text, symbol? }], min?, max?, schritt?, symbol?, aus?, lies(k), setze(k, wert) }]` (bei `'knopf'`
ruft die Leiste `setze(k)` auf; `symbol` ist ein Symbolname, `aus` ein Wahrheitswert oder `aus(k)` – wahr =
deaktiviert, nachgeführt bei `stil`, `auswahl` und `objekte`).
Eingabeereignis `e = { id, art: 'stift' | 'finger' | 'maus', sx, sy, x, y, druck, t, umschalt, alt, strg, gross,
punkte: [{ x, y, druck, t }] }` (x, y in mm). In `zeichneAktiv` steht `ctx` in CSS-Pixeln; `u.inWelt(ctx)` stellt
auf Weltkoordinaten um. Vorrang vor dem Werkzeug (Instrumente): Funktion in `k.eingabe.vorrang` eintragen, die zu
einem Ereignis einen Griff `{ zug(e), ende(e), abbruch(), geste?() }` oder `null` liefert.

## Oberfläche

- Symbole: `symbol(name)` aus `js/oberflaeche/symbole.js` liefert ein eigenes SVG (Zeichenkette, `currentColor`);
  zu jeder Werkzeug- und Aktionskennung gibt es ein Symbol gleichen Namens.
- Fenster: `fenster({ id, titel, inhalt, breite?, hoehe?, klasse? })` aus `js/oberflaeche/fenster.js` liefert
  `{ el, inhalt, oeffnen(), schliessen(), umschalten(), offen }` – verschiebbar, einklappbar, andockbar; Lage und
  Größe werden je `id` gemerkt. `titel` ist ein Sprachschlüssel.
- Kontextmenü: `zeigeMenue(sx, sy, punkte)` aus `js/oberflaeche/menue.js` mit
  `punkte = [{ text (fertiger Text), symbol?, fn, gefaehrlich?, aus? }]` (sx, sy relativ zum Fenster);
  `{ trenner: true }` setzt eine Trennlinie zwischen Gruppen.
- Meldungen: `meldung(text, { dauer?, aktion?: { text, fn } })` und
  `frage({ titel, text, ja, nein?, gefaehrlich? }) → Promise<boolean>` aus `js/oberflaeche/meldung.js`.
- Farben der Oberfläche als CSS-Variablen aus `css/themen.css` (am `<html>` steht `data-thema="hell|dunkel"`,
  `data-leiste`, `data-beamer`, `data-einfach`): `--flaeche`, `--flaeche-2`, `--schrift`, `--schrift-leise`, `--rand`,
  `--akzent`, `--akzent-schrift`, `--gefahr`, `--schatten`, `--radius`, `--ziel` (Mindestgröße der Bedienelemente:
  48 px, im Beamer-Modus 64 px). Jedes Modul hat seine eigene CSS-Datei und verwendet nur diese Variablen.
- Bedienelemente sind `<button>` mit `aria-label`, Symbol **und** kurzer Beschriftung, sichtbarem Fokus; kein Hover
  nötig; `prefers-reduced-motion` beachten.

## Sprachen

`t('schluessel', …werte)` aus `js/i18n.js`. Je Bereich eine Datei `js/sprachen/<bereich>.js` mit
`export default { de: {…}, fr: {…}, en: {…} }` – jeder Schlüssel in allen drei Sprachen. Schlüssel beginnen mit dem
Bereich (`seiten.neu`). Werkzeuge: `werkzeug.<id>` (Name) und `werkzeug.<id>.hilfe` (Kurzanleitung, ein bis zwei
Sätze). Zahlen für die Anzeige immer über `js/kern/zahlformat.js` (`zahl`, `mitEinheit`, `laengeCm`, `winkelGrad`).

## Tests

Einheitentests in `tests/*.test.mjs` mit `tests/harness.mjs` (`run`, `check`, `near`), Start:
`/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tests/run.mjs`.
Nur Module ohne DOM testen (`js/kern/`, `js/modell/`, `js/ansicht/kamera.js`, `js/i18n.js`).

## Vektoren, Zeiger, Diagramme (P4, Vertrag vorab festgelegt)

Winkel im Modell immer in Bogenmaß, mathematisch positiv wie am Bildschirm gesehen (y nach unten beachten:
Richtung (dx, dy) hat den Winkel `atan2(−dy, dx)`). Längen auf der Tafel in mm.

- `vektor { von: [x, y], bis: [x, y], name?, anzeige?: { spalte, betrag, winkel, komponenten, ortsvektor },
  massstab?: { mm, wert, einheit } (Kräfte: 10 mm ≙ 10 N), verknuepft?: <Kennung der Gruppe verknüpfter
  Repräsentanten>, stil }`. Alle Repräsentanten mit gleichem `verknuepft` haben dieselben Komponenten
  (bis − von); wer einen ändert, ändert alle in EINER Operation (Gruppe).
  Umgesetzt (F7): Typ in `modell/typen-vektor.js`, Zeichner `ansicht/zeichner-vektor.js`, Rechenkern
  `kern/vektor.js`, Werkzeug `werkzeuge/vektor.js` (Taste A), Fenster „Vektoren“ `panels/vektor.js` (Ereignis
  `vektor-fenster`, ohne Daten umschalten, `{ offen: true | false }`), Texte `sprachen/vektor.js`, Stil `css/vektor.css`.
  Zusätzliche Felder: `spitze?: 'pfeil' | 'offen' | 'gross'`, `hilfe?: true` (Hilfsvektor einer Operation, blass).
  `name` steht ohne Pfeil im Modell („a“, „AB“, „F_1“, „a+b“); jede Buchstabenfolge bekommt beim Zeichnen ihren Pfeil.
  Die Rastereinheit steckt im Maßstab: auf Karo- und Punktpapier bekommt ein neuer Vektor
  `massstab: { mm: 5, wert: 1, einheit: '' }`, ohne `massstab` gilt 10 mm ≙ 1; Komponenten zur Anzeige sind
  `(bis − von) · wert / mm` mit y nach oben.
- Verknüpfte Repräsentanten (`kern/verknuepfung.js`, typunabhängig, rein): Ein Typ meldet mit
  `registriereVerknuepfbar(typ, { komponenten(o) → Zahlen, mitKomponenten(o, k) → Felder })`, was seine
  Komponenten sind (Vektor: `[dx, dy]` = bis − von in mm, Ort = `von`; Zeiger: `[betrag, winkel]`, Ort = `ursprung`;
  beide sind schon angemeldet). `verknuepfteOps(k | seite, objekt, neueKomponenten, felder?)` liefert die Gruppe, die
  objekt (plus `felder`, z. B. einen verschobenen Fuß) und alle Partner gleichen Typs und gleicher `verknuepft`-
  Kennung auf dieselben Komponenten setzt – EIN Rückgängig-Schritt. `ergaenzeVerknuepfung(seite, op)` ist als
  Vorstufe gedacht (in die Vorstufe von app.js einhängen): sie ergänzt fremde Änderungen (Drehen/Skalieren mit der
  Auswahl, Eigenschaften-Fenster) um die Partner. Weiter: `partner`, `gruppeVon`, `neueVerknuepfung`,
  `komponentenVon`, `gleicheKomponenten`. Verschieben ändert keine Komponenten und betrifft nur das eine Objekt.
- `zeiger { ursprung: [x, y], betrag, winkel, groesse: 'spannung' | 'strom' | 'impedanz' | 'leistung' | 'leitwert'
  | 'sonst', name, einheit, komplex?: true (unterstrichen), wert: 'effektiv' | 'scheitel', massstab: <Name>,
  verknuepft?, stil }` – `betrag` in der Einheit der Größe (V, A, Ω …), NICHT in mm; die Länge auf der Tafel ist
  `betrag / massstab.wert * massstab.mm`. Maßstäbe je Seite: `seite.massstaebe = { <Name>: { mm, wert, einheit,
  groesse } }` (Operation `seite_aendern`). Zeiger ohne passenden Maßstab: 10 mm ≙ 1 Einheit.
- `diagramm { x, y, b, h, achsen: { x: { von, bis, teilung, formel, einheit, log? }, y: { … } }, gitter,
  quadranten: 1 | 4, quellen: [ { art: 'sinus', scheitel, f | T, phi, gleich, name, farbe, einheit }
  | { art: 'funktion', term, name, farbe } | { art: 'werte', punkte: [[x, y]], darstellung, ausgleich? }
  | { art: 'kennlinie', vorlage, … } | { art: 'impuls', signale: [{ name, werte: [0|1] }] } ],
  markierungen?, legende?, stil }` – Koordinaten der Quellen in Achseneinheiten; der Zeichner rechnet in mm um.
  Der rotierende Zeiger fügt sein Standbild als `zeiger`-Objekte plus ein `diagramm` mit `sinus`-Quellen ein.

Erweiterungen des Diagramm-Vertrags (Umsetzung P4): `achsen.y2` (zweite y-Achse), `quelle.achse`, `art`/`daten`
(Säulen, Kreis), `legende`, `achse.stil`; `markierungen: { auto, punkte, masse, flaechen, linien }` – Einzelheiten im
Kopf von js/kern/diagramm.js. Ergebnisblöcke der Zeiger-Vorlagen sind Objekte vom Typ `zeigertext`.
