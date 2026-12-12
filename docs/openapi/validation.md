# Prüfstand der Open-API-Vorbereitung

Stand: 13.12.2026. Branch: `work/openapi-parallel` auf `svnxubuntu1`, Workdir
`/home/michaelsommer/dev/starline/ioBroker.starline`. Grundlage ist der aktuelle
Community-Stand plus die gesicherte Testgrundlage `738620e`. Die funktionierende
Legacy-Implementierung stammt aus dem installierten Fork `b39d61a05297`.
Releaseversion und Abhängigkeiten wurden für die neue Funktion nicht geändert.

## Ergebnis

| Prüfung | Ergebnis |
|---|---|
| Verhaltenstests | 58 erfolgreich, einschließlich Authentifizierung, Quota, Mapping, parallelem Routing und Shutdown |
| Paketprüfungen | 50 erfolgreich |
| TypeScript-Prüfung von Laufzeit und Tests | Erfolgreich |
| ESLint für `lib/openapi` und `main.test.js` | Erfolgreich |
| Offizielles Admin-JSONConfig-Schema | Gültig |
| Isolierter ioBroker-Adapterstart | Erfolgreich, 1 Integrationstest |
| Paketvorschau | Neue Laufzeitmodule und Konfiguration enthalten; keine Unit-Testdateien oder Entwicklungs-Secrets |
| `git diff --check` | Erfolgreich |
| Vergleich mit installierter Legacy-Implementierung | 13 Funktionen/Deklarationen strukturell unverändert, nach Normalisierung der dokumentierten Typ-/Loggingkorrekturen; neue Lifecycle-Weichen separat getestet |
| Gesamtlint des Repositories | Weiterhin 784 Meldungen im übernommenen Legacy-/Widget-Code; vor einem Community-PR gesondert bereinigen |

Die Prüfungen liefen mit Node 24.24.0 in einem kurzlebigen Entwicklungscontainer.
Der Starttest verwendet ein isoliertes Testsystem, leere Zugangsdaten und
deaktivierte Open API. Es wurden keine Fahrzeugkommandos über die neue API gesendet.

## Grenzen und nächster Schritt

Die Authentifizierung, SMS-/CAPTCHA-Oberfläche, parallelen Kontositzungen und
Gerätedaten sind ohne freigeschaltete App noch nicht am echten Konto geprüft.
Der neue Teil ist standardmäßig deaktiviert und bietet ausschließlich lesende
Fahrzeugdaten. Die alte Verbindung bleibt standardmäßig eingeschaltet. Ein
gemeinsamer Adapterneustart betrifft weiterhin beide Verbindungen.

Die produktive Installation wurde nicht mit diesem Branch aktualisiert und nicht
neu gestartet. Beim abschließenden Lesecheck war der Container `healthy` und
`starline.0.info.connection` war `true`. Die installierte `main.js` blieb unverändert
(SHA256 `6f9de22365563f8e5b2da413ee20b21173dc17663a68c8089ae596f50677d0a6`).

Nach Freigabe der Entwickler-App zuerst nur Anmeldung und Leseabruf prüfen,
anschließend die Daten anhand des [Funktionsvergleichs](comparison.md) und des
[State-Vergleichs](state-comparison.md) abgleichen. Schreibbefehle und die Umstellung
vorhandener Automationen sind eigene spätere Schritte.
