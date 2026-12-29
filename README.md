# Tiefsee-Station

3D-Browserspiel von Fast-Shift_J Studios: unter Wasser überleben, forschen und eine Station aus Modulen bauen. Allein oder mit bis zu vier Tauchern.

## Was es zu tun gibt

- **Vier Zonen:** Riff, Tangwald, Graben und darunter die Kristallgrotten mit eigenen Tieren und dem Wrack der „Meridian“.
- **U-Boot „Orka“:** entsteht am Bootsdock, hat vier Plätze und lässt sich mit Rumpf, Antrieb, Akku, Greifarm und Sonar ausbauen.
- **Notfälle:** Lecks und Stromausfälle in Stationen ab vier Modulen. Zu mehreren repariert ihr schneller. Abschaltbar unter „Menü“.
- **Erfolge und Tagesaufgabe:** gehören zur Person, liegen im Browser und schalten Bootsfarben frei.

Gespielt wird mit Tastatur und Maus, per Touch oder mit einem Gamepad. Die Belegung steht im Spiel unter „Menü“.

## Starten

```bash
npm install
```

```bash
npm run dev
```

`npm run dev` startet das Spiel samt Vermittler für den Mehrspieler auf http://localhost:8787. Zum Ausprobieren im WLAN: `npm run dev -- --ip 0.0.0.0`, dann auf dem iPad `http://<Rechner-Adresse>:8787` öffnen.

## Veröffentlichen (Cloudflare Workers)

```bash
npx wrangler login
```

```bash
npm run deploy
```

Der Worker heißt in `wrangler.jsonc` **tiefsee-station**. Unter diesem Namen überschreibt er kein anderes Projekt. Auf GitHub Pages läuft nur das Einzelspiel, weil dort der Vermittler fehlt.

## Mehrspieler

Titelbild → „Mit Freunden“ → „Raum erstellen“ → Link teilen. Der Link `https://<spiel>/?room=CODE` verbindet von selbst.

- Der Browser des Gastgebers rechnet die Partie. Mitspieler bewegen ihre Figur sofort selbst und fragen für alles andere beim Gastgeber an, der jede Anfrage prüft.
- **Gemeinsam:** Station, Lager, Rohstoffe der Welt, Lexikon, Ziele, Uhrzeit, Tiere. **Persönlich:** Sauerstoff, Energie, Nahrung, Gesundheit, Tasche, Ausrüstung.
- Ausgeruht wird gemeinsam: Die Zeit springt erst, wenn alle ruhen.
- Wer geht, wird vom Autopiloten ersetzt, der Rohstoffe ins Lager bringt. Unter demselben Namen bekommt man seinen Taucher zurück.
- Geht der Gastgeber, endet die Partie für alle. Gemeinsame Partien werden nicht gespeichert, nur die eigenen Erfolge zählen weiter.
- Im U-Boot steuert, wer auf Platz 1 sitzt. Die Lage des Boots gibt dieses Gerät vor, Hülle, Akku und Einbauten rechnet der Gastgeber.

### Dateien

| Datei | Aufgabe |
| --- | --- |
| `worker/index.ts` | Vermittler: ein Durable Object je Raumcode, leitet nur weiter |
| `js/net/relaySocket.js` | WebSocket mit automatischem HTTP-Ersatz |
| `js/net/room.js` | Raumcode, Beitritt, Zerlegen großer Nachrichten |
| `js/net/party.js` | Teilnehmer, Start, Weggang |
| `js/net/lobby.js` | Oberfläche auf dem Titelbild |
| `js/net/hostSession.js` | Partie beim Gastgeber, Snapshot und Lagemeldungen |
| `js/net/remoteSession.js` | Partie beim Mitspieler |
| `js/net/puppet.js` | Netzuhr und Überblendung |
| `js/net/codec.js` | Nachrichtenformat und `PROTOCOL` |
| `js/sim.js` | Spielregeln ohne Anzeige, von allen Rollen genutzt |
| `js/sub.js` | U-Boot: Modell, Plätze, Fahrwerte |
| `js/alarm.js` | Notfälle: Lecks, Wasserstand, Sicherungen |
| `js/cave.js` | Kristallgrotten: Hallen, Gänge, Pflanzen, Rohstoffe |
| `js/profile.js` | Erfolge und Tagesaufgabe |
| `js/bot.js` | Autopilot |
| `js/divers.js` | Figuren der anderen Taucher |

Bei jeder Änderung am Nachrichtenformat `PROTOCOL` in `js/net/codec.js` erhöhen. Unterschiedliche Versionen weisen sich dann beim Beitritt mit einem Hinweis ab.

## Tests

```bash
npm install --no-save playwright
```

```bash
npx playwright install chromium
```

```bash
npm test
```

Startet `wrangler dev --local` und spielt mit echten Browsern: nur WebSocket, nur HTTP, gemischt, vier Taucher plus abgewiesener fünfter, eigener Spielstand, gemeinsame Bootsfahrt mit Leck und Stromausfall. Ein einzelner Ablauf: `node tests/multiplayer.mjs boot`.
