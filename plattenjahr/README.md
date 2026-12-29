# Plattenjahr – ohne Karten spielen

Ein eigenständiges Musik-Zeitstrahl-Spiel für 1 bis 10 Handys: Song hören, Jahr einordnen, Einspruch einlegen.
Diese Web-App ersetzt die gedruckten Karten und Joker. Jedes Handy hält die eigene Zeitreihe.

**Spielen:** https://ldeh94.github.io/uno/plattenjahr/

- **Raum öffnen** in der Android-App (spielt die Songs über Spotify Premium) oder im Browser (zeigt je Song einen QR-Code für die App).
- **Mitspielen** mit QR-Code, Link oder 5-stelligem Raumcode, auf iPhone und Android, ohne Installation und ohne Spotify.
- Bricht eine Verbindung ab, verbindet sich das Handy selbst neu. Lädt das Gerät mit dem Raum neu: „Letztes Spiel fortsetzen“.

## Technik

- `engine.js` Regeln, läuft nur beim Host. Mitspieler bekommen den laufenden Song erst beim Aufdecken geschickt.
- `songs.js` 410 Songs: Jahr, Interpret, Titel, Spotify-ID, deutsch (103). Gemischt werden rund 30 % deutsche gezogen.
- Direktverbindung per WebRTC. [PeerJS](https://peerjs.com) 1.5.5 (MIT) liegt bei, sein öffentlicher Server vermittelt nur den Aufbau.
- Ausweichweg (`relay.js`): Kommt nach 4 Sekunden keine Direktverbindung zustande, laufen die Nachrichten über öffentliche MQTT-Vermittler (Eclipse, EMQX, HiveMQ). Sie sind mit AES-GCM verschlüsselt, der Schlüssel entsteht aus dem Raumcode.
- `qrcode.js`: qrcode-generator (MIT). Schriften: Bowlby One und Figtree (SIL OFL).
- Test: `node tests/engine.test.js`
