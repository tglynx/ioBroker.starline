# Open API parallel zur bisherigen Verbindung vorbereiten

Der Branch `work/openapi-parallel` baut auf der gesicherten Testgrundlage auf und
enthält wieder die Legacy-Anbindung des installierten Forks. Community-Metadaten,
Abhängigkeiten und Releasewerkzeuge bleiben Grundlage; es wird kein Release
erstellt und die produktive Installation wird durch diese Vorbereitung nicht verändert.

Die Konfiguration hat zwei unabhängige Reiter. Beide Verbindungen laufen in
derselben Adapterinstanz; ein Instanz-Neustart startet beide Teile neu:

- **StarLine Web:** vorhandene Schlüssel `login`, `password`, `interval`;
  `legacyEnabled` ist standardmäßig true und darf während der Migration so bleiben.
- **Offizielle Open API:** eigener Aktivierungsschalter, eigene AppID/Secret und
  eigene Benutzeranmeldung. Standardmäßig aus. Neue Secrets werden per
  `encryptedNative` verschlüsselt und per `protectedNative` geschützt.

```mermaid
flowchart LR
    instance[starline.0] --> legacy[Webseiten-Verbindung]
    instance --> api[Offizielle Open API]
    legacy --> old[info.connection und Alias.*]
    api --> fresh[openapi.info.* und openapi.devices.ID.*]
```

Nach der Freigabe und einer gesonderten Testinstallation: Open-API-Zugangsdaten
eintragen, speichern und die Instanz neu starten. „Anmelden“ arbeitet mit der
gespeicherten Open-API-Konfiguration; ungespeicherte Formulareingaben werden
nicht als Zugangsdaten an den Backend-Button gesendet. Bei angefordertem SMS-Code
oder CAPTCHA die nur temporären Felder verwenden und die Anmeldung bestätigen.
Das aktuelle CAPTCHA lässt sich über den Button anzeigen. Codes werden nicht
in der Adapterkonfiguration gespeichert. Der echte Ablauf ist noch zu verifizieren.

`info.connection` bleibt die bisherige Verbindung. Der neue Status liegt unter
`openapi.info.connection` und `openapi.info.authStatus`. Daten verwenden stabile
Geräte-IDs, z.B. `openapi.devices.123.common.battery`, `state.arm` oder
`position.longitude`. Zeitstempel werden in Millisekunden abgebildet. Fehlende
Werte haben `null` und Qualität `0x02`. `lastUpdate` bedeutet erfolgreicher
Abruf, nicht automatisch eine neue Messung am Fahrzeug. Provider-Zeitstempel
sind zusätzlich vorhanden. Daten außerhalb der festen Feldliste werden verworfen.

Die Geräteerkennung führt die offiziellen Listen `deviceList` und `user_info`
zusammen, einschließlich freigegebener Geräte, und entfernt doppelte Geräte-IDs.
Bei einem realen älteren Gerät war `deviceList` leer, während `user_info` das Gerät
lieferte und der v3-Datenabruf funktionierte. Beide Listen werden nur bei der
Geräteerkennung abgefragt, nicht in jedem regelmäßigen Datenabruf.

Der neue Teil liest ausschließlich. Er erzeugt keine schreibbaren Fahrzeugbefehle
und übernimmt keine bisherigen Automationen. `openapi.refresh` fordert nur eine
Aktualisierung der neuen Daten an. Falls bereits ein alter Alias `openapi`
existiert, verweigert die neue Verbindung dessen Überschreiben.

Der lokale Zähler zählt alle neuen HTTP-Anfragen einschließlich Anmeldung in
rollierenden 24 Stunden, wird vor dem Senden gespeichert und übersteht Neustarts.
Standardbudget: 800, maximal konfigurierbar: 900. Das ist keine Messung des
StarLine-Gesamtverbrauchs anderer Instanzen oder Home Assistant. Deren Nutzung
muss bei der Reserve berücksichtigt werden. MFA, CAPTCHA und falsche Zugangsdaten
lösen keine automatische Anmeldeschleife aus.

Der [Stand zu Push und Polling](push-and-polling.md) beschreibt den noch offenen
Realplexor-Hinweis. Ein nutzbarer Push-Aboweg ist öffentlich nicht dokumentiert;
auch Home Assistant verwendet derzeit Cloud Polling.

Prüfungen in der separaten Workdir:

```sh
npm test
npm run check
npx eslint lib/openapi
npm run test:integration
```

Die Tests simulieren StarLine-Antworten. Der Starttest verwendet leere Zugangsdaten
und deaktivierte Open API. Er bestätigt keine echte API- oder Fahrzeugverbindung.
Der [Funktionsvergleich](comparison.md) unterscheidet Dokumentation, vorbereiteten
Prototyp und noch offene Geräteeigenschaften.
