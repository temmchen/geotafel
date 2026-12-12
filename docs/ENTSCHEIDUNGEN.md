# Entscheidungen

## Name „Geotafel“ (12.12.2026)

Geprüft am 12.12.2026: Auf GitHub gibt es kein Repository mit diesem Namen, die Websuche zeigt kein gleichnamiges
Produkt und keine gleichnamige Marke im Bildungsbereich. Der Name bleibt.

## Technik

- Reine ES-Module ohne Build-Schritt, ohne Framework (läuft direkt von GitHub Pages).
- Weltkoordinaten in Millimetern, y nach unten.
- Versionsnummer nur in `js/version.js`; `sw.js` und das Manifest führen dieselbe Nummer.

## Passkey-Domäne

`github.io` steht auf der Public Suffix List. Die Passkey-Domäne (RP-ID) ist deshalb `temmchen.github.io` und gilt
für alle Apps unter dieser Adresse. Ein späterer Wechsel auf eine eigene Domain bedeutet neue Passkeys.

## Kopplungs-Server (12.12.2026)

Gefragt ist ein kleiner Server für WebSocket-Räume (Handy ↔ Tafel), Passkeys und kurzlebige Sitzungstokens. Die App
selbst bleibt statisch auf GitHub Pages. Verglichen wurden drei Wege. Belegt ist nur, was in den lokal installierten
Paketen (wrangler, workers-types, workerd) und im lokalen Testlauf nachprüfbar war; Preise und Kontingente ändern sich
und stehen deshalb nur als Hinweis da, die Zahlen bitte vor dem Einsatz beim Anbieter nachlesen.

| | Cloudflare Workers + Durable Objects | Supabase | eigener Node-Server |
| --- | --- | --- | --- |
| Gratis-Kontingent | Es gibt einen kostenlosen Tarif mit Tagesgrenzen; Durable Objects laufen dort nur mit SQLite-Speicher (so ist die Migration `new_sqlite_classes` angelegt). Zahlen nicht aus den Paketen belegt, vor Einsatz prüfen. | Es gibt einen kostenlosen Tarif für kleine Projekte; Projekte können bei Nichtnutzung pausiert werden (aus der Erinnerung, nicht aus den Paketen belegt). Gleichzeitige WebSocket-Verbindungen („Realtime“) sind begrenzt. | Kein Kontingent, aber ein Rechner mit fester Adresse, Zertifikat und Dauerbetrieb nötig (Kosten und Pflege liegen bei Tom). |
| Datenstandort / Datenschutz | Durable Objects lassen sich per Rechtsraum auf die EU festlegen (`jurisdiction('eu')` in den Typen vorhanden, Standardwert `JURISDICTION=eu`; lokal nicht prüfbar, weil workerd es nicht umsetzt). Der Worker selbst läuft nahe beim Nutzer. Es werden nur Raum-ID, Größe und Zeit sichtbar; Inhalte sind Ende-zu-Ende-verschlüsselt. Anbieter in den USA: Auftragsverarbeitung prüfen. | Projektregion wählbar (z. B. EU). Ob Supabase Passkeys fertig anbietet, wurde nicht geprüft; der Weg des Protokolls (Einladungscode, Tafel-Freigabe) bliebe in jedem Fall eigener Code. | Volle Kontrolle über Standort (z. B. Server in Luxemburg), keine Dritten. |
| Aufwand | Gering: ein Worker, drei kleine Klassen, `wrangler deploy`. WebSocket-Ruhezustand (Hibernation) und Alarme sind eingebaut; lokal ohne Konto testbar (`wrangler dev --local`, 36 automatische Tests). | Mittel bis hoch: Räume und Einmalcode müssten auf Realtime-Kanäle und Datenbankregeln abgebildet werden; Ratenbegrenzung und Größenlimits kaum selbst steuerbar. | Mittel: WebSocket-Räume einfach, aber Betrieb (Updates, TLS, Neustart, Überwachung, Abschalten) dauerhaft bei Tom; schlecht für „nur Apps, keine Server“. |

**Entscheidung: Cloudflare Workers + Durable Objects.** Gründe: (1) die Aufgabe passt genau zum Modell „ein Objekt je
Raum“ mit WebSocket-Ruhezustand – ohne Dauerbetrieb, ohne eigenen Rechner; (2) alles Verlangte (Einmalcode, Alarme für
Fristen, Ratenbegrenzung, Größenlimits) lässt sich mit Bordmitteln und serverseitig prüfbar umsetzen; (3) lokal und ohne
Konto automatisch testbar; (4) der Server sieht wegen der Ende-zu-Ende-Verschlüsselung keine Inhalte, der Datenschutz
hängt also nicht am Standort allein; Rechtsraum EU ist trotzdem gesetzt. Offene Punkte: Kontingentzahlen vor dem ersten
Einsatz nachlesen; Rechtsraum-Einstellung beim ersten Bereitstellen prüfen (bei Fehlermeldung `JURISDICTION` in
`server/wrangler.jsonc` auf `""` setzen).

**Passkeys:** Die Prüfung (Challenge, Ursprung, RP-ID, Anwesenheit, Zähler) übernimmt `@simplewebauthn/server`
(Version 14, MIT-Lizenz); die Registrierung ist ohne Anbieterbeglaubigung (`attestation: none`), Benutzerprüfung
(Face ID) wird angefordert, aber nicht erzwungen. Ein Passkey gilt für RP-ID `temmchen.github.io`; ein späterer Wechsel
auf eine eigene Domain macht neue Passkeys nötig.
