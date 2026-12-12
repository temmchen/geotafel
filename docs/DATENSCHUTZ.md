# Datenschutz der Geotafel

Diese Seite beschreibt, was die Geotafel wo speichert, wie lange und wie man alles löscht. Derselbe Text steht in der
App (Hilfe › Datenschutz, in Deutsch, Französisch und Englisch). Die Geotafel arbeitet ohne Konto, ohne Tracker, ohne
Werbung, ohne Schriften oder Skripte von fremden Servern und ohne Cookies.

## 1. Deine Tafeln (immer lokal)

- Tafeln, Seiten, Bilder und Einstellungen liegen **nur im Browser** auf dem eigenen Gerät (IndexedDB und lokaler
  Speicher). Sie verlassen das Gerät nicht, solange keine Kopplung läuft.
- Löschen: „Meine Tafeln“ in der App, oder im Browser die Websitedaten der Geotafel entfernen.

## 2. Kopplung mit dem Handy (optional)

Die Kopplung gibt es nur, wenn ein Kopplungsserver eingerichtet ist (Anleitung: `server/README_SERVER.md`). Ohne Server
zeigt die App einen Hinweis und sendet nichts.

| Was | Wo | Wie lange |
|---|---|---|
| Alles, was zwischen Tafel und Handy geht (Striche, Fotos, Befehle, Notizen, Ansicht) | nur auf den beiden Geräten lesbar: Ende-zu-Ende mit AES-256-GCM, je Nachricht ein neuer IV | nur während der Kopplung |
| Schlüssel (32 Zufallsbytes) | entsteht auf der Tafel, steht nur im Fragment des QR-Links (`#…`, wird nie an einen Server gesendet), im Speicher der Tafel und im Sitzungsspeicher des Handys | Tafel: bis zum Trennen oder Neuladen; Handy: bis der Tab geschlossen wird |
| Raum-Kennung, Gerätekennungen, Größe und Zeitpunkt der Nachrichten, IP-Adresse beim Verbinden | auf dem Server (nötig zum Weiterleiten, nie die Inhalte) | der Raum endet beim Trennen, nach Inaktivität (Standard 90 Minuten, einstellbar) und spätestens nach 24 Stunden |
| Einmalcode im QR-Link | auf dem Server als Prüfwert | einmal benutzbar, läuft nach 2 Minuten ab; die Tafel erneuert ihn von selbst |
| Tafel des Handys | nur im Arbeitsspeicher des Handys, nie gespeichert (kein Autospeichern, keine Tafel-Kennung) | bis der Tab geschlossen wird |
| Notizen zu Seiten (nur Handy) | lokaler Speicher des Handys. Die gekoppelte Tafel hält sie nur im Arbeitsspeicher (verschlüsselt übertragen), damit sie nach einem Wiederverbinden zurückkommen; angezeigt werden sie nur am Handy, nie an der Tafel | Handy: bis zum Löschen (Abschnitt 4); Tafel: bis zum Trennen oder Neuladen |

Der Server hat den Schlüssel nie und kann die Inhalte nicht lesen. Beim Öffnen des QR-Links entfernt das Handy das
Fragment sofort aus der Adresszeile, damit es weder im Verlauf noch in Lesezeichen landet. Die zweistellige
Vergleichszahl, die auf Tafel und Handy gleich sein muss, macht eine Verbindung zu einem fremden Gerät sichtbar.

## 3. Anmeldung mit Passkey (optional)

- Gespeichert wird nur der **öffentliche Schlüssel** des Passkeys (kein Passwort, keine E-Mail, kein Name).
  Das Einrichten braucht einen Einladungscode, den man vom Betreiber bekommt.
- Eine Anmeldung gilt höchstens 12 Stunden. Das Sitzungstoken liegt nur im Speicher der Seite (nie im lokalen Speicher,
  nie in Cookies) und geht verloren, wenn die Seite neu geladen wird.
- „Abmelden“ widerruft das Token am Server und löscht alles, was das Gerät vom Konto und von der Kopplung hält.
  An einem fremden Display immer abmelden.
- „Mit Handy anmelden“ schaltet eine fremde Tafel für diese Sitzung frei. Dazu müssen Vergleichszahl und Bestätigung am
  Handy stimmen. Auf der fremden Tafel bleibt danach nichts außer dem Sitzungstoken im Speicher.
- Konto löschen: am angemeldeten Handy unter „Konto“ › „Konto löschen“. Der Server löscht dann sofort das Konto,
  den Passkey (öffentlichen Schlüssel) und alle Sitzungen; auf dem Gerät werden alle Kontodaten entfernt.

## 4. Alles löschen

- Kopplung beenden: „Trennen“ im Fenster „Handy koppeln“ (an der Tafel) oder „Trennen“ am Handy.
- Alle Spuren der Kopplung auf diesem Gerät: Hilfe › Datenschutz › „Alles zur Kopplung auf diesem Gerät löschen“.
  Das entfernt die Handy-Sitzung, die Notizen, die Einstellung zur Inaktivität und das Sitzungstoken.
- Tafeln und Bilder: siehe Abschnitt 1.

## 5. Was an Dritte geht

Nichts. Die Seite wird als statische Datei ausgeliefert. Es gibt keine Analyse, keine Werbung und keine eingebundenen
Dienste. Die einzige Verbindung nach außen ist die zum eingerichteten Kopplungsserver, und nur während einer Kopplung
oder Anmeldung.
