# Prüfstand der Open-API-Vorbereitung

Stand: 13.12.2026. Branch: `work/openapi-parallel` auf `svnxubuntu1`, Workdir
`/home/michaelsommer/dev/starline/ioBroker.starline`. Grundlage ist der aktuelle
Community-Stand plus die gesicherte Testgrundlage `738620e`. Die funktionierende
Legacy-Implementierung stammt aus dem installierten Fork `b39d61a05297`.
Releaseversion und Abhängigkeiten wurden für die neue Funktion nicht geändert.

## Ergebnis

| Prüfung | Ergebnis |
|---|---|
| Verhaltenstests | 70 erfolgreich, einschließlich Authentifizierung, Quota, Mapping, parallelem Routing, Shutdown, Geräteinventaren und neun Widgettests |
| Paketprüfungen | 50 erfolgreich |
| TypeScript-Prüfung von Laufzeit und Tests | Erfolgreich |
| ESLint für das gesamte Repository | Erfolgreich, keine Fehler oder Warnungen |
| Offizielles Admin-JSONConfig-Schema | Gültig |
| Isolierter ioBroker-Adapterstart | Erfolgreich, 1 Integrationstest |
| Echter Open-API-Leseabruf | Anmeldung, Geräteerkennung und v3-Gerätedaten erfolgreich |
| Laufender Paralleltest in ioBroker | Beide Verbindungen verbunden, automatische Folgeabrufe bestätigt, keine bisherigen States verloren |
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

## Echter lesender Paralleltest am 13.12.2026

Nach Entwicklerfreigabe wurde eine persönliche App eingerichtet. AppID und Secret
wurden direkt aus dem Portal übernommen; neue App- und Benutzer-Secrets liegen
mit der ioBroker-Verschlüsselung und `protectedNative` in der Konfiguration.
Temporäre Klartextdateien wurden nach der Prüfung entfernt. Zugangsdaten,
Gerätekennungen und genaue Standortwerte sind nicht Bestandteil dieses Berichts.

Ein älteres Gerät fehlte in der Antwort von `deviceList`, wurde aber über den
ebenfalls offiziellen Endpunkt `user_info` geliefert. Die Erkennung führt jetzt
beide Inventare samt freigegebenen Geräten zusammen und entfernt doppelte IDs.
Die Kompatibilitätskorrektur ist in Commit `a055878` enthalten und mit drei
zusätzlichen Tests abgesichert.

Das geprüfte Paket wurde mit eigenen, per Lockfile installierten Laufzeitabhängigkeiten
in die vereinbarte ioBroker-Testinstallation übernommen. Zuvor wurden Adapterpaket
und Konfiguration gesichert. Nur die Instanz `starline.0` wurde kurz gestoppt und
neu gestartet; der ioBroker-Container wurde nicht neu gestartet. Beim anschließenden
Test war der Container `healthy`.

- Legacy und Open API meldeten gleichzeitig eine Verbindung und lieferten frische Daten.
- Alle 67 zuvor vorhandenen Legacy-States waren weiterhin vorhanden.
- Ein Gerät lieferte 64 verfügbare Werte in 81 neuen Fahrzeugdaten-States.
- Der automatische Open-API-Folgeabruf nach drei Minuten wurde bestätigt.
- Batteriespannung, Innentemperatur und Scharfschaltzustand stimmten im Vergleich
  mit der bisherigen Verbindung überein; toleriert wurden 0,25 V und 1 °C wegen
  unterschiedlicher Abrufzeitpunkte.
- Beide Koordinatenachsen stimmten innerhalb von 0,001 Grad mit den bisherigen
  Positionswerten überein. Das prüft die Achsenzuordnung, nicht die GPS-Messgenauigkeit.
- Motortemperatur, einzelne Heizungs-/Ereignisfelder und Elektrofahrzeugwerte wurden
  vom getesteten Gerät nicht geliefert und bleiben als unbekannt markiert.
- Die ersten 18 HTTP-Anfragen der vorbereitenden Proben wurden in den laufenden
  lokalen Budgetzähler übernommen.
- Die Kontrolle der StarLine-Logs zeigte nach der Umschaltung keine Warnungen oder Fehler.
- Die Admin-Oberfläche zeigte die getrennten Reiter und den Open-API-Status `CONNECTED`.

Der Test hat keine Fahrzeugbefehle ausgelöst. Die bestehenden Automationen und
Bedienbefehle wurden nicht auf neue States umgestellt. Die neue Verbindung bleibt
in der Testinstanz lesend aktiviert; bei einer neuen Installation ist sie weiterhin
standardmäßig aus. Der bisherige Verbindungsweg bleibt eingeschaltet. Ein gemeinsamer
Instanzneustart betrifft beide Verbindungen.

## Grenzen und nächster Schritt

SMS-/CAPTCHA-Bestätigung und langfristige Sitzungserneuerung sind weiterhin nur
mit simulierten Antworten geprüft, weil das echte Konto keine solche Challenge
verlangte. Die gelieferten Werte können gecacht sein und bestätigen nicht jede
in der Spezifikation beschriebene Gerätefunktion. Der Test ersetzt keinen visuellen
Widgettest und keinen Langzeittest.

Die Daten lassen sich nun anhand des [Funktionsvergleichs](comparison.md) und des
[State-Vergleichs](state-comparison.md) einzeln prüfen. Neue Schreibbefehle und die
Umstellung vorhandener Automationen sind eigene spätere Schritte.
