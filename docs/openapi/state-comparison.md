# Einzelvergleich der bisherigen States

Quelle: der installierte Fork-Stand b39d61a05297 und die offizielle OpenAPI-Spezifikation.
„Nicht gesetzt“ bedeutet: im aktuellen Detailparser kein passender Schreibaufruf gefunden; ein alter Datenpunkt kann dennoch in ioBroker existieren.
Neue lesende Ziele liegen unter `starline.0.openapi.devices.<Geräte-ID>.`.

| Alter Suffix | Vom Detailparser gesetzt | OpenAPI-Ziel/Quelle | Stand |
|---|---|---|---|
| `alias` | ja | `alias` | Im Prototyp abgebildet |
| `skey` | deklariert, aber im Detailparser nicht gesetzt | `` | Kein eindeutiges 1:1-Gegenstück gefunden |
| `balance` | deklariert, aber im Detailparser nicht gesetzt | `balance.entries` | Im Prototyp abgebildet |
| `battery` | ja | `common.battery` | Im Prototyp abgebildet |
| `device_id` | ja | `device_id` | Im Prototyp abgebildet |
| `fw_version` | ja | `firmware_version` | Im Prototyp abgebildet |
| `imei` | ja | `user_info.devices[].imei` | In Open API dokumentiert, noch nicht im Prototyp |
| `mayak_temp` | deklariert, aber im Detailparser nicht gesetzt | `common.mayak_temp` | Im Prototyp abgebildet |
| `mon_type` | ja | `user_info.devices[].mon_type` | In Open API dokumentiert, noch nicht im Prototyp |
| `type` | ja | `type` | Im Prototyp abgebildet |
| `_controls` | deklariert, aber im Detailparser nicht gesetzt | `` | Kein eindeutiges 1:1-Gegenstück gefunden |
| `reg` | deklariert, aber im Detailparser nicht gesetzt | `` | Kein eindeutiges 1:1-Gegenstück gefunden |
| `rpl_channel` | deklariert, aber im Detailparser nicht gesetzt | `` | Kein eindeutiges 1:1-Gegenstück gefunden |
| `sn` | ja | `sn` | Im Prototyp abgebildet |
| `ts_activity` | ja | `activity_ts` | Im Prototyp abgebildet |
| `shortParking` | deklariert, aber im Detailparser nicht gesetzt | `` | Kein eindeutiges 1:1-Gegenstück gefunden |
| `longParking` | deklariert, aber im Detailparser nicht gesetzt | `` | Kein eindeutiges 1:1-Gegenstück gefunden |
| `shared_for_me` | ja | `user_info.shared_devices / deviceList.roles` | Anderes Modell |
| `showInsuranceEvents` | ja | `` | Kein eindeutiges 1:1-Gegenstück gefunden |
| `ctemp` | ja | `common.ctemp` | Im Prototyp abgebildet |
| `etemp` | deklariert, aber im Detailparser nicht gesetzt | `common.etemp` | Im Prototyp abgebildet |
| `gps_lvl` | ja | `common.gps_lvl` | Im Prototyp abgebildet |
| `gsm_lvl` | ja | `common.gsm_lvl` | Im Prototyp abgebildet |
| `phone` | ja | `telephone` | Im Prototyp abgebildet |
| `status` | ja | `status` | Im Prototyp abgebildet |
| `car_state.add_sens_bpass` | ja | `state.add_sens_bpass` | Im Prototyp abgebildet |
| `car_state.alarm` | ja | `state.alarm` | Im Prototyp abgebildet |
| `car_state.arm` | ja | `state.arm` | Im Prototyp abgebildet |
| `car_state.door` | ja | `state.door` | Im Prototyp abgebildet |
| `car_state.hbrake` | ja | `state.hbrake` | Im Prototyp abgebildet |
| `car_state.hijack` | ja | `state.hijack` | Im Prototyp abgebildet |
| `car_state.hood` | ja | `state.hood` | Im Prototyp abgebildet |
| `car_state.ign` | ja | `state.ign` | Im Prototyp abgebildet |
| `car_state.out` | ja | `state.out` | Im Prototyp abgebildet |
| `car_state.pbrake` | ja | `state.pbrake` | Im Prototyp abgebildet |
| `car_state.r_start` | ja | `state.r_start` | Im Prototyp abgebildet |
| `car_state.run` | ja | `state.run` | Im Prototyp abgebildet |
| `car_state.shock_bpass` | ja | `state.shock_bpass` | Im Prototyp abgebildet |
| `car_state.tilt_bpass` | ja | `state.tilt_bpass` | Im Prototyp abgebildet |
| `car_state.trunk` | ja | `state.trunk` | Im Prototyp abgebildet |
| `car_state.valet` | ja | `state.valet` | Im Prototyp abgebildet |
| `car_state.webasto` | ja | `state.webasto` | Im Prototyp abgebildet |
| `car_alr_state.add_h` | ja | `alarm_state.add_h` | Im Prototyp abgebildet |
| `car_alr_state.add_l` | ja | `alarm_state.add_l` | Im Prototyp abgebildet |
| `car_alr_state.door` | ja | `alarm_state.door` | Im Prototyp abgebildet |
| `car_alr_state.hbrake` | ja | `alarm_state.hbrake` | Im Prototyp abgebildet |
| `car_alr_state.hijack` | ja | `alarm_state.hijack` | Im Prototyp abgebildet |
| `car_alr_state.hood` | ja | `alarm_state.hood` | Im Prototyp abgebildet |
| `car_alr_state.ign` | ja | `alarm_state.ign` | Im Prototyp abgebildet |
| `car_alr_state.pbrake` | ja | `alarm_state.pbrake` | Im Prototyp abgebildet |
| `car_alr_state.shock_h` | ja | `alarm_state.shock_h` | Im Prototyp abgebildet |
| `car_alr_state.shock_l` | ja | `alarm_state.shock_l` | Im Prototyp abgebildet |
| `car_alr_state.tilt` | ja | `alarm_state.tilt` | Im Prototyp abgebildet |
| `car_alr_state.trunk` | ja | `alarm_state.trunk` | Im Prototyp abgebildet |
| `services.control` | ja | `ctrls_library / roles / settings` | Anderes Modell |
| `services.settings` | ja | `ctrls_library / roles / settings` | Anderes Modell |
| `position.dir` | ja | `position.dir` | Im Prototyp abgebildet |
| `position.s` | ja | `position.s` | Im Prototyp abgebildet |
| `position.sat_qty` | ja | `position.sat_qty` | Im Prototyp abgebildet |
| `position.ts` | ja | `position.ts` | Im Prototyp abgebildet |
| `position.longitude` | ja | `position.longitude` | Im Prototyp abgebildet |
| `position.latitude` | ja | `position.latitude` | Im Prototyp abgebildet |
