# Push und Polling

Geprüft am 13.12.2026 anhand der aktuellen
[offiziellen Spezifikation](https://developer.starline.ru/spec/openapi.json), des
[offiziellen Beispielprojekts](https://gitlab.com/starline/openapi) und der
[Home-Assistant-Dokumentation](https://www.home-assistant.io/integrations/starline/).
SHA256 der Spezifikation: `fd61027e9c2c96d6fd33f211515a2f501aefe5dbcd12354b5346fc18bd5705f4`.

Die Spezifikation beschreibt 42 HTTP-Operationen auf 38 Pfaden. Es ist kein
WebSocket-, SSE- oder Webhook-Abonnement für laufende Fahrzeugdaten beschrieben.
Auch die offiziellen Beispiele zeigen Anmeldung und einzelne HTTP-Datenabrufe.
Home Assistant verwendet ausdrücklich Cloud Polling mit einem Standardintervall
von drei Minuten, zusätzlich zu selteneren OBD-Abfragen.

Es gibt einen konkreten Hinweis auf einen weiteren Mechanismus: Die Antwort von
`auth.slid` beschreibt `realplexor_id` als Realplexor-Kanalkennung. Einzelne
Geräteantworten enthalten außerdem `rpl_channel`. Für einen verwendbaren Client
fehlen in der geprüften öffentlichen Dokumentation jedoch Serveradresse,
Abonnement-/Anmeldeverfahren, Nachrichtenformat und Angaben zum Anfragekontingent.
Ob dieser Mechanismus für persönliche Open-API-Anwendungen offiziell unterstützt
wird, bleibt mit StarLine zu klären. Aus der Dokumentationslücke folgt keine
Aussage darüber, welche internen oder gesonderten Schnittstellen StarLine betreibt.

Die ebenfalls auftauchenden Push-Tokens gehören laut Beschreibung zu mobilen
Anwendungen. Ihre Auflistung beschreibt keinen abonnierbaren Fahrzeugdatenkanal
für ioBroker.

Der Adapter verwendet deshalb weiterhin den belegten Leseweg mit drei Minuten
Abfrageintervall und persistentem Budget. Es werden nur die zuletzt vom Server
bereitgestellten Werte gelesen; Ereignisse zwischen zwei Abrufen können damit
übersehen werden. Ein von StarLine dokumentierter und freigegebener Push-Zugang
wäre eine geeignete spätere Ergänzung.
