# GoTimer

Stoppuhr, Intervalltimer und Sätze als statische PWA, Teil der Go-Apps. Kein Build-Schritt.

Lokal starten: `python3 -m http.server 8321` und http://localhost:8321 öffnen.

`core.js` und `style.css` sind Kopien des gemeinsamen Kerns (ActivityPWAs/_core).

## Datenformat (alle Go-Apps)
`{ "format": "gosuite", "formatVersion": 1, "app": "...", "appVersion": "...", "exportedAt": "ISO-Datum", "test": false, "data": {} }`

Neue Felder nur ergänzen, nie umbenennen. Bei Brüchen `formatVersion` erhöhen und alte Versionen beim Import umwandeln.

## Neue Version
Version in `app.js`, `_core/make.py` und `CHANGELOG.md` erhöhen, `python3 _core/make.py` ausführen, Git-Tag `vX.Y.Z` setzen.

## Rollback
`git revert` der Änderungen seit dem letzten guten Tag, Version erhöhen, pushen. Vorher in der App exportieren.
