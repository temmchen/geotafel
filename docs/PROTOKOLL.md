# Protokoll der Handy-Kopplung

Gilt für den Server (`server/`) und die App (`js/kopplung/`). Alle Inhalte sind Ende-zu-Ende-verschlüsselt; der
Server sieht nur Raum-ID, Geräte-Kennungen, Größe und Zeitpunkt der Nachrichten.

## Begriffe

- **Raum**: eine Kopplung einer Tafel mit Handys. Raum-ID = 16 Zufallsbytes, base64url (22 Zeichen).
- **Tafel**: das Gerät mit der großen Tafel (Display, Mac). Legt den Raum an und hält den **Schlüssel**.
- **Handy**: tritt mit dem Einmalcode bei.
- **Schlüssel `k`**: AES-256-GCM, auf der Tafel mit WebCrypto erzeugt, base64url (43 Zeichen). Er steht nur im
  Fragment des QR-Links und erreicht den Server nie.
- **Einmalcode `t`**: 16 Zufallsbytes base64url, vom Server erzeugt, **einmal gültig, 2 Minuten**.

## QR-Link

```
https://temmchen.github.io/geotafel/?handy=1#r=<Raum>&t=<Einmalcode>&k=<Schlüssel>
```

Die Server-Adresse steht in `js/kopplung/konfig.js` (`SERVER`; leer = „Kopplung nicht eingerichtet“), nie im Link.
Die App liest das Fragment, löscht es sofort aus der Adresszeile (`history.replaceState`) und verwirft es.

## HTTP-Schnittstelle (JSON, CORS nur für erlaubte Ursprünge)

Erlaubte Ursprünge (`ORIGINS`, kommagetrennt): `https://temmchen.github.io`, `http://localhost:<Port>`,
`http://127.0.0.1:<Port>`, `geotafel://app` (eigene App). Andere Ursprünge: 403 ohne CORS-Kopf.

| Weg | Anfrage | Antwort |
| --- | --- | --- |
| `POST /api/raum` | `{}` | `{ raum, tafelSchluessel, code, codeBis }` |
| `POST /api/raum/<raum>/code` | Kopf `Authorization: Bearer <tafelSchluessel>` | `{ code, codeBis }` (alter Code ungültig) |
| `GET /api/raum/<raum>/ws` | WebSocket-Upgrade | siehe unten |
| `POST /api/passkey/registrieren/optionen` | `{ einladung }` | `{ vorgang, optionen }` (WebAuthn-Optionen, JSON) |
| `POST /api/passkey/registrieren` | `{ vorgang, antwort }` | `{ token, konto, bis }` |
| `POST /api/passkey/anmelden/optionen` | `{}` | `{ vorgang, optionen }` |
| `POST /api/passkey/anmelden` | `{ vorgang, antwort }` | `{ token, konto, bis }` |
| `POST /api/freigabe` | Bearer `<token>`, `{ raum }` | `{ ok: true }` – Tafel des Raums bekommt ein eigenes Sitzungstoken |
| `POST /api/abmelden` | Bearer `<token>` | `{ ok: true }` (Token ungültig) |
| `POST /api/konto/loeschen` | Bearer `<token>` | `{ ok: true }` – Konto, Passkeys und alle Tokens gelöscht |
| `GET /api/status` | – | `{ ok: true, version }` |

Fehler: `{ fehler: '<kennung>' }` mit 400 (Eingabe), 401 (Token/Code), 403 (Ursprung/Einladung), 404, 409, 413
(zu groß), 429 (Ratenbegrenzung). Kennungen: `eingabe`, `ursprung`, `einladung`, `code_ungueltig`,
`code_abgelaufen`, `code_benutzt`, `raum_unbekannt`, `token`, `zu_gross`, `zu_viele`, `passkey`.

Sitzungstokens: 32 Zufallsbytes base64url, am Server gespeichert (widerrufbar), gültig 12 Stunden; nur als
Bearer-Token im Speicher der Seite, keine Cookies. Registrieren nur mit Einladungscode (Server-Geheimnis
`EINLADUNG`). RP-ID `RP_ID` (live `temmchen.github.io`, lokal `localhost`), Ursprünge wie oben (ohne `geotafel://app`).
Passkey-Prüfung serverseitig: Challenge (einmal, 5 Minuten), Ursprung, RP-ID, Benutzer anwesend, Zähler.

## WebSocket eines Raums

Nachrichten sind JSON-Texte. Zugangsdaten nie in der Adresse, sondern in der ersten Nachricht (innerhalb von 5 s,
sonst schließt der Server mit 4401).

Gerät → Server:

- `{ art: 'hallo', rolle: 'tafel', schluessel: <tafelSchluessel> }`
- `{ art: 'hallo', rolle: 'handy', code: <Einmalcode> }` – erster Beitritt
- `{ art: 'hallo', rolle: 'handy', geraeteSchluessel }` – Wiederverbinden
- `{ art: 'daten', an?: <Gerät> , iv, nutz }` – verschlüsselte Nutzdaten an ein Gerät oder (ohne `an`) an alle anderen
- `{ art: 'trennen', geraet? }` – Tafel entfernt ein Handy (ohne `geraet`: Raum schließen)
- `{ art: 'ping' }`

Server → Gerät:

- `{ art: 'willkommen', geraet, geraeteSchluessel?, geraete: [ { geraet, rolle } ] }` (`geraet`: `tafel`, `h1`, `h2` …)
- `{ art: 'beigetreten', geraet }`, `{ art: 'gegangen', geraet }`
- `{ art: 'daten', von, iv, nutz }`
- `{ art: 'freigabe', token, konto, bis }` (nur an die Tafel)
- `{ art: 'fehler', fehler }`, `{ art: 'pong' }`

Schließcodes: 4401 Zugang fehlt/falsch, 4403 entfernt, 4408 Inaktivität, 4410 Raum geschlossen, 4413 zu groß,
4429 zu viele Nachrichten.

Grenzen: Nachricht ≤ 256 KiB (Fotos in Teilen), ≤ 60 Nachrichten/s je Gerät, ≤ 8 Geräte je Raum, Raum endet nach
Inaktivität (`INAKTIV_MIN`, Standard 90) und spätestens nach 24 h; Anlegen von Räumen ≤ 20/min je IP, Passkey-Wege
≤ 30/min je IP.

## Verschlüsselung

`nutz` = base64url(AES-256-GCM(Klartext)), `iv` = base64url(12 Zufallsbytes, je Nachricht neu),
zusätzliche authentifizierte Daten (AAD) = UTF-8 von `<Raum>|<Absender>` (Absender = Geräte-Kennung, die der
Empfänger als `von` vom Server erhält). Klartext = JSON (unten). Entschlüsselung scheitert → Nachricht verwerfen.

**Vergleichszahl:** `SHA-256(Schlüssel-Bytes ‖ UTF-8("<Raum>|<Handy-Gerät>"))`, die ersten zwei Bytes als
Zahl mod 100, zweistellig („07“). Beide Geräte zeigen sie an.

## Nutzdaten (Klartext)

Jede Nachricht `{ typ, … }`:

| typ | Felder | Richtung |
| --- | --- | --- |
| `hallo` | `name` (z. B. „iPhone“), `version` | beide |
| `stand` | `dok` (Dokument), `seite` (Index), `uhr` (Lamport) | Tafel → Handy |
| `ops` | `ops: [Operation]`, `uhr`, `kette?` | beide |
| `strich` | `id`, `seite`, `stil`, `punkte: [x, y, druck, …]`, `fertig` | beide (Pakete alle 30–50 ms) |
| `befehl` | `name`: `seite_vor`, `seite_zurueck`, `rueckgaengig`, `wiederholen`, `werkzeug` (+`id`), `zoom` (+`f`), `einpassen`, `vollbild`, `aufdecken`, `stoppuhr` (+`sekunden`) | Handy → Tafel |
| `laser` | `x`, `y` (Welt, mm) oder `aus: true` | Handy → Tafel |
| `foto` | `id`, `teil`, `von`, `daten` (base64), `breite`, `hoehe`, `mime` | Handy → Tafel |
| `notiz` | `seite`, `text` | beide (nur auf dem Handy angezeigt) |
| `ansicht` | `x`, `y`, `z` | Tafel → Handy |

**Synchronisation:** Jede Operation trägt `uhr` (Lamport-Zähler) und `geraet`. Jedes Objekt merkt `version =
[uhr, geraet]`; bei gleichzeitigen Änderungen gewinnt je Objekt die größere Version (erst `uhr`, dann `geraet`).
Wiederverbinden: das Handy meldet seine letzte bekannte `uhr`, die Tafel schickt `stand` (Momentaufnahme) und danach
nur noch Operationen; Operationen mit bekannter Kennung werden nicht doppelt angewandt.

## Ergänzungen der Umsetzung (0.6.0)

- Zeiten (`codeBis`, `bis`) sind Unix-Millisekunden. Nur die Tafel sendet `trennen`. Höchstens 8 Handys (`h1` … `h8`)
  plus Tafel; ein neuntes bekommt `zu_viele` und Schließcode 4401. Ist die Tafel bei einer Freigabe nicht verbunden:
  409 `raum_unbekannt`. Ein Freigabe-Token der Tafel kann selbst nichts freigeben und läuft nie später ab als das
  Token des Handys. `ping` zählt nicht als Aktivität. `geotafel://app` ist für Passkeys nicht zugelassen (403).
- Weitere Grenzen: WebSocket-Aufbau ≤ 120/min je IP, ≤ 32 offene Verbindungen je Raum, HTTP-Körper ≤ 32 KiB.
- Nutzdaten: `stueck { id, nr, von, daten }` zerlegt große Nachrichten; `ansicht` mit optional `seite`, `b`, `h`;
  `stand` mit optional `versionen`, `bilder`, `notizen`; `ops` mit optional `bilder`; Handy-`hallo` mit optional
  `uhr`; `notiz.seite` ist die Seiten-ID; Foto-`daten` base64url.
- Link-Zusatz `f=1`: der QR-Code „Mit Handy anmelden“ (Geräte-Freigabe) statt einer Kopplung.
- In der App kommen Fernbefehle als Ereignisse `fern-laser`, `fern-aufdecken`, `fern-stoppuhr`, `fern-vollbild`,
  `fern-befehl` an; wer sie erledigt, setzt `daten.behandelt = true`, sonst greift der Ersatz des Pakets Kopplung.
