# Kopplungs-Server der Geotafel – Anleitung

Dieser kleine Server verbindet die Tafel mit dem Handy (QR-Kopplung) und prüft die Passkey-Anmeldung. Er sieht nie,
was gezeichnet oder geschrieben wird: Alle Inhalte sind Ende-zu-Ende-verschlüsselt, der Schlüssel steht nur im QR-Code.
Die Tafel selbst funktioniert auch **ganz ohne** Server; dann zeigt „Handy koppeln“ nur „Kopplung nicht eingerichtet“.

Technik: Cloudflare Worker mit Durable Objects (Begründung: `docs/ENTSCHEIDUNGEN.md`, Abschnitt „Kopplungs-Server“).

## 1. Voraussetzungen

- Node.js (ab Version 22) und ein Terminal.
- Im Ordner `server/` einmal `npm install` ausführen (holt wrangler und die Passkey-Bibliothek).

## 2. Cloudflare-Konto anlegen (macht Tom selbst)

1. Auf <https://dash.cloudflare.com/sign-up> ein kostenloses Konto anlegen und die E-Mail-Adresse bestätigen.
2. Ein Zahlungsmittel ist für den kostenlosen Tarif nicht nötig, solange nichts Kostenpflichtiges gewählt wird
   (Stand der Anleitung; bitte beim Anlegen kurz auf den Seiten des Anbieters prüfen).

## 3. Anmelden (macht Tom selbst)

```
cd server
npx wrangler login
```

Es öffnet sich der Browser; dort die Anmeldung bestätigen. Prüfen mit `npx wrangler whoami`.

## 4. Einladungscode als Geheimnis setzen

Nur wer diesen Code kennt, kann einen Passkey (ein Konto) anlegen. Einen langen, zufälligen Text wählen und **nirgends
in eine Datei des Projekts schreiben**:

```
npx wrangler secret put EINLADUNG
```

Der Befehl fragt den Wert ab (er erscheint nicht auf dem Bildschirm). Hinweis: Der Befehl legt den Worker beim ersten
Mal gegebenenfalls an; wenn er nachfragt, mit „ja“ bestätigen. Das Geheimnis liegt danach nur bei Cloudflare.
Mit `npx wrangler secret list` sieht man die Namen (nie die Werte).

Weitere Befehle: `npx wrangler secret delete EINLADUNG` (löschen), `npx wrangler secret bulk` (mehrere auf einmal).

## 5. Einstellungen prüfen (`wrangler.jsonc`, Abschnitt `vars`)

Öffentliche Werte, keine Geheimnisse:

| Name | Bedeutung | Standard |
| --- | --- | --- |
| `RP_ID` | Passkey-Domäne. Ein späterer Wechsel bedeutet **neue Passkeys**. | `temmchen.github.io` |
| `ORIGINS` | Erlaubte Ursprünge, kommagetrennt (`:*` = beliebiger Port). Wer keine lokalen Tests mehr braucht, entfernt die `localhost`/`127.0.0.1`-Einträge. | `https://temmchen.github.io`, `localhost`, `127.0.0.1`, `geotafel://app` |
| `INAKTIV_MIN` | Minuten ohne Nachrichten, danach endet der Raum (spätestens nach 24 h). | `90` |
| `JURISDICTION` | Datenstandort der Räume und Konten (`eu`). Falls das Bereitstellen deswegen scheitert, auf `""` setzen. | `eu` |

Weitere, nur für Tests gedachte Werte (nicht setzen): `CODE_SEKUNDEN` (120), `HALLO_SEKUNDEN` (5), `TOKEN_STUNDEN` (12),
`LIMIT_RAUM` (20/min), `LIMIT_PASSKEY` (30/min), `LIMIT_WS` (120/min).

## 6. Bereitstellen

```
npx wrangler deploy
```

(Vorab ohne Konto kann man mit `npx wrangler deploy --dry-run --outdir /tmp/ausgabe` prüfen, dass alles baut.)
Am Ende nennt wrangler die Adresse, z. B. `https://geotafel-kopplung.<dein-name>.workers.dev`.
Prüfen: `curl https://geotafel-kopplung.<dein-name>.workers.dev/api/status` → `{"ok":true,"version":"…"}`.

## 7. Adresse in die App eintragen

In `js/kopplung/konfig.js` die Zeile `export const SERVER = '';` ändern in
`export const SERVER = 'https://geotafel-kopplung.<dein-name>.workers.dev';` (ohne Schrägstrich am Ende), danach die
App wie üblich veröffentlichen. Leer lassen = „Kopplung nicht eingerichtet“.

## 8. Kosten

Cloudflare bietet für Workers und Durable Objects einen kostenlosen Tarif mit Tagesgrenzen an. Für den Einsatz im
Unterricht (wenige Räume, kleine Nachrichten) dürfte das reichen; die aktuellen Grenzen und Preise stehen auf den
Seiten des Anbieters (Workers → Pricing, Durable Objects → Pricing) und können sich ändern. Im Dashboard unter
„Workers & Pages“ sieht man den Verbrauch. Bei Überschreitung des kostenlosen Kontingents werden Anfragen abgelehnt
oder – nur bei einem bezahlten Tarif – berechnet; ohne bezahlten Tarif entstehen keine Kosten.

## 9. Abschalten und Löschen

- Nur die Kopplung abschalten: in `js/kopplung/konfig.js` `SERVER = ''` setzen und die App neu veröffentlichen.
- Einzelnes Konto samt Passkeys und Tokens löschen: in der App „Konto und alle Tafeln löschen“ (ruft
  `POST /api/konto/loeschen` auf).
- Den ganzen Server löschen: `npx wrangler delete` (entfernt den Worker; Durable-Object-Daten gehen mit). Vorher
  mit `npx wrangler delete --dry-run` ansehen, was betroffen ist. Das Konto selbst löscht man im Cloudflare-Dashboard.

## 10. Lokal testen (ohne Konto, ohne Netz)

```
cd server
npm test           # 36 automatische Tests gegen einen lokal gestarteten Server
cp .dev.vars.example .dev.vars   # einmal: Vorlage kopieren und eigenen Testwert eintragen
npm run lokal      # Server von Hand starten (http://localhost:8787), Testwerte aus .dev.vars
```

`.dev.vars` enthält nur Testwerte (Einladungscode, `RP_ID=localhost`) und steht in `.gitignore`; sie wird nie
veröffentlicht. Die Tests starten den Server selbst (`wrangler dev --local`) in einem Wegwerf-Ordner.

## Was der Server speichert

- Raum: Raum-ID, Hashes von Schlüsseln/Codes, Gerätenummern (h1 … h8), Zeitpunkte. Endet nach Inaktivität oder 24 h
  und wird dann gelöscht. Keine Inhalte.
- Konto: zufällige Konto-Kennung, öffentlicher Passkey-Schlüssel, Zähler, Hashes der Sitzungstokens (12 h gültig).
  Keine Namen, keine E-Mail-Adressen.
- Ratenbegrenzung: Zähler je Minute und IP, danach gelöscht.
- Protokolle: Der Server schreibt nichts mit (`observability` ist aus, kein `console.log`).
