# Bisherige StarLine-Anbindung und offizielle Open API

Verglichen werden der tatsächlich installierte Fork-Stand `b39d61a05297` und die
[offizielle Spezifikation](https://developer.starline.ru/spec/openapi.json), Stand
12.12.2026. „Dokumentiert“ ist keine Bestätigung für das eigene Gerät oder Konto.
Die bisherige Anbindung funktioniert laut erneutem Nutzertest wieder. Die Ursache
des vorherigen Ausfalls ist ungeklärt; der Umbau setzt keinen erneuten Ausfall voraus.

| Bereich | Bisheriger Fork | Open API laut Dokumentation | Stand im neuen Branch |
|---|---|---|---|
| Anmeldung | Webseitenlogin und PHPSESSID/userAgentId | Eigene AppID/Secret, StarLineID, eigene WebAPI-Sitzung, ggf. MFA/CAPTCHA | Separater Client und Einrichtungsdialog; mit simulierten Antworten prüfbar |
| Datenpunkte | `<Alias>.*`, teilweise vom Gerätenamen abhängig | Stabile numerische Geräte-ID | `openapi.devices.<ID>.*`; alte IDs bleiben bestehen |
| Batterie, Temperaturen, GSM/GPS | Detailabruf pro Gerät; einige deklarierte Werte werden nicht mehr geschrieben | `data.common.*`, Batterieeinheit ausdrücklich Prozent oder Volt | Lesendes Mapping; fehlende Werte sind unbekannt, echte 0/false bleiben erhalten |
| Motor-/Innentemperatur, SIM-Guthaben | `etemp` und `balance` sind deklariert, fehlen aber im aktuellen Detailparser | Temperaturen und mehrere Guthaben mit Währung/Zeitstempel | Lesend vorbereitet; tatsächliche Lieferbarkeit offen |
| Türen, Haube, Kofferraum, Alarm, Zündung | `car_state.*` und `car_alr_state.*` | `state.*` und `alarm_state.*` | Neuer, unabhängiger State-Baum |
| Position/Geschwindigkeit | `position.longitude/latitude`, Geschwindigkeit, GPS-Zeit | v3 `position.x/y`, Genauigkeit, Bewegung und ggf. Drehzahl | x→Längengrad, y→Breitengrad; Koordinaten und Zeitbasis am Fahrzeug verifizieren |
| Heizung und Valet | Bestehende schreibbare Befehle plus Status | `webasto`, `webasto_on/off`, `valet`; zeitliche Restwerte teilweise zusätzlich | Neue Statuswerte lesend; Fahrzeugbefehle bleiben zunächst bei Legacy |
| Andere Fahrzeugbefehle | Arm, Motorstart, Sensorbypass, Horn, Zusatzkanal, Positions-/Guthabenanforderung | Entsprechende Kommandos plus weitere geräteabhängige Kommandos | Befehlsbibliothek im Client abfragbar; keine neuen schreibbaren Fahrzeug-States |
| Befehlsbestätigung | 202/204 wird als Erfolg behandelt | Asynchrone Befehle mit cmd_id und separatem Statusabruf | Für spätere Schreibphase: angenommen und ausgeführt getrennt behandeln |
| Temperatur aktiv neu anfordern | `checktemp` nutzt `/device/batteryTemperature` | Kein gleichwertiger Befehl in den dokumentierten set_param/async-Enums gefunden | Temperaturwerte aus dem Cache lesen; aktive Anforderung bleibt offene Geräteprüfung |
| Abfragehäufigkeit | In der Oberfläche ab 10 Sekunden einstellbar | 1000 Anfragen/Tag je Benutzer über dessen Open-API-Anwendungen hinweg | Default 3 Minuten, eigenes rollierendes Budget 800, bei mehreren Geräten automatisch langsamer |
| OBD | Keine eigenen OBD-Datenpunkte im bisherigen Parser | Kraftstoff, Kilometerstand, Fehlercodes und Zeitstempel | v3-Kraftstoff/Kilometerstand lesend gemappt; separater Fehler-/Historienabruf noch nicht umgesetzt |
| Elektrofahrzeug | Nicht als eigene Datenpunkte vorgesehen | Ladezustand, Laden, SOH, Leistung je Gerät | Dokumentierte skalare v3-Werte gemappt; Geräteunterstützung offen |
| Zusätzliche Betriebswerte | Kleineres Statusmodell | Handsfree, Neutralstellung, Autorisierungs-/Fahrtfreigabe, Motorstunden, Heizungswerte/-timer | Dokumentierte v3-Skalare gemappt; unbekannte Werte werden nicht erfunden |
| Ereignisse und Fahrten | Keine eigene historische Abfrage | Ereignisse, Tracks, Fahrstilbewertung und Historien | Endpunkte inventarisiert, noch keine regelmäßige Abfrage oder State-Modellierung |
| Einstellungen/Klima | Begrenzter Webseitenumfang | Auto-Start, Webasto, Überwachung, Sensoren, Komfortoptionen, je Gerät | Dokumentiert; nicht verändert und nicht als Schreibfunktion freigegeben |
| IMEI und Monitoring-Typ | Bisher als Datenpunkte vorgesehen | Weiterhin über `user_info` dokumentiert, nicht im gewählten v3-Kernabruf | Noch nicht exportiert; zusätzliche Anreicherung kann folgen |
| Webseiten-/Transportdetails | z.B. skey, Realplexor-Kanäle, Portal-Anzeigen | Keine überall gleichnamige 1:1-Entsprechung nötig/gefunden | Keine Authentifizierungs- oder Sitzungsschlüssel als neue States |

## Was geht verloren, was ist neu?

Ein pauschaler Funktionsverlust für die Kernfunktionen ist aus der Dokumentation
nicht erkennbar. Offene Punkte sind die aktive Temperaturanforderung, einzelne
Webseitenmetadaten und die genaue Geräte-/Berechtigungsabdeckung. Das bisherige
kurze Polling lässt sich wegen des API-Budgets nicht einfach übernehmen. Auch
API-Daten sind teilweise gecachte Messungen und nicht bei jedem Abruf neu gemessen.

Zusätzlich zum bisherigen Adapter sind insbesondere OBD, Elektrofahrzeugdaten,
weitere Zustände/Timer, Ereignis-/Fahrthistorie und Einstellungen dokumentiert.
Davon ist ein Teil schon als lesendes v3-Mapping vorbereitet. Historien, separate
OBD-Fehler, Einstellungen und neue Fahrzeugbefehle sind bewusst weitere Schritte.

Der [Einzelvergleich](state-comparison.md) und die [CSV-Datei](state-comparison.csv)
zeigen jeden bisherigen deklarierten State. Das [Endpunktinventar](endpoint-inventory.json)
enthält die dokumentierten Methoden einschließlich Quell-Hash. Die Dokumentation
weist bei einzelnen Endpunkten abweichende Koordinatenbeschreibungen und bei
Befehlswerten widersprüchliche 0/1-Beschreibungen auf. Vor einer Schreibfreigabe
sind deshalb Bibliothek und Verhalten am eigenen Gerät zu prüfen.

## Nächste Prüfung am echten Konto

Nach Entwicklerfreigabe eigene Zugangsdaten eintragen und zunächst ausschließlich
lesen. Alte und neue Messungen samt Providerzeit, Einheiten, unbekannten Feldern
und Geräte-ID vergleichen. Erst danach Skripte oder Visualisierungen einzeln auf
die neuen IDs umstellen. Die Legacy-Verbindung erst nach bewusster Umstellung
abschalten. Gleichzeitige Sitzungen und die tatsächliche Abdeckung müssen am
Konto bestätigt werden; Unit- und Starttests können das nicht ersetzen.
