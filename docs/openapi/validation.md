# Prüfstand der Open-API-Vorbereitung

Stand: 13.12.2026. Branch: `work/openapi-parallel` auf `svnxubuntu1`, Workdir
`/home/michaelsommer/dev/starline/ioBroker.starline`. Grundlage ist der aktuelle
Community-Stand plus die gesicherte Testgrundlage `738620e`. Die funktionierende
Legacy-Implementierung stammt aus dem installierten Fork `b39d61a05297`.
Releaseversion und Abhängigkeiten wurden für die neue Funktion nicht geändert.

## Ergebnis

| Prüfung | Ergebnis |
|---|---|
| Verhaltenstests | 67 erfolgreich, einschließlich Authentifizierung, Quota, Mapping, parallelem Routing, Shutdown und neun Widgettests |
| Paketprüfungen | 50 erfolgreich |
| TypeScript-Prüfung von Laufzeit und Tests | Erfolgreich |
| ESLint für das gesamte Repository | Erfolgreich, keine Fehler oder Warnungen |
| Offizielles Admin-JSONConfig-Schema | Gültig |
| Isolierter ioBroker-Adapterstart | Erfolgreich, 1 Integrationstest |
| Paketvorschau | Neue Laufzeitmodule und Konfiguration enthalten; keine Unit-Testdateien oder Entwicklungs-Secrets |
| `git diff --check` | Erfolgreich |
| Strukturvergleich zur Vorbereitung `52eb4c6` | Beide vollständigen Syntaxbäume stimmen nach Normalisierung der unten beschriebenen Änderungen überein; Deklarationsbereiche zusätzlich manuell geprüft |

Die Prüfungen liefen mit Node 24.24.0 in einem kurzlebigen Entwicklungscontainer.
Der Starttest verwendet ein isoliertes Testsystem, leere Zugangsdaten und
deaktivierte Open API. Es wurden keine Fahrzeugkommandos über die neue API gesendet.

## Bereinigung von Legacy- und Widget-Code

Die zuvor 784 Lintmeldungen wurden durch Formatierung, passende `const`-/`let`-
Deklarationen, eigene Blöcke für die lokalen Variablen in `switch`-Zweigen und
Entfernen unbenutzten Codes behoben. Die Browserdateien haben einen eigenen
ESLint-Kontext mit den von VIS bereitgestellten Globals `vis`, `$` und
`systemDictionary`; Lintregeln wurden dafür nicht abgeschaltet. Die unbenutzten
Editorparameter heißen jetzt `_isCss`; Position und Anzahl der Argumente bleiben
erhalten.

Ein bestehender Gültigkeitsfehler wurde korrigiert: Der Widgethelfer `Visible`
las `arm` außerhalb dessen Funktionsbereichs. Der aktuelle Scharfschaltzustand
wird ihm jetzt ausdrücklich übergeben. So können Alarmanzeigen blinken und
normale Anzeigen ohne diesen Referenzfehler erscheinen. Es wurden keine
Befehlspfade, Datenpunktnamen, Fahrzeugparameter oder Pollingintervalle geändert.

Die neun Widgettests prüfen Anzeigen und Aktualisierungen, Alarmblinken,
Bedienbefehle einschließlich der bisherigen Webasto-Befehlsfolge, fehlende
Container, ungewählte Bindings und beide Editorcallbacks in einer simulierten
VIS-Umgebung. Sie ersetzen keinen visuellen Test im Browser. Der Strukturvergleich
normalisiert Deklarationsarten, die neuen `switch`-Blöcke, unbenutzten Code,
Parameternamen und die ausdrücklich korrigierte Übergabe von `arm`; er ist eine
zusätzliche Reviewhilfe und kein alleiniger Nachweis gleicher Laufzeitwirkung.
Gegen den vorherigen Widgetstand bestehen sieben der neun Tests; die beiden
Anzeigefälle mit aktivem Sichtbarkeitshelfer scheitern dort mit
`ReferenceError: arm is not defined`. Mit der Korrektur bestehen alle neun.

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
