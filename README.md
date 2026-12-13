# PlayForge

PlayForge is a neon-arcade gaming platform with playable mini games, real-time online battles, friends, QR invites, achievements, and local/offline play.

It ships as:
- a web app (served by the PlayForge Node server)
- a Windows desktop app (`dist/PlayForge-1.0.0.exe`)
- an Android APK (`dist/PlayForge.apk`)

## Features

- **9 playable games**
  - Online + solo: Tic-Tac-Toe, Connect Four, Neon Pong, Reaction Duel, Rock Paper Scissors
  - Solo: Memory Matrix, Neon Snake, 2048 Neon, Trivia Blitz
- **Online battles** (server-authoritative): private rooms, room codes, quick match, rematch, chat, forfeit handling
- **Friends & social**: search users, friend requests, accept/decline, presence, challenge/invite friends
- **QR codes**: share profile/room invites as QR and scan QR codes in-app
- **Progression**: XP, levels, ranks, coins, achievements, daily reward, leaderboards, match history
- **Auth**: sign up / sign in (scrypt password hashing + bearer tokens)
- **Offline/local mode**: play solo games and keep local progress on-device without a server
- **Desktop shell**: Electron app that runs the bundled local server and stores data in the app userData folder
- **Android shell**: WebView app with bundled assets; can connect to a LAN/remote PlayForge server for online features

## Project layout

```text
server/            Express + Socket.IO backend, JSON store, game engines
web/               Frontend (vanilla ES modules SPA)
desktop/           Electron main process
android/           Android WebView project
scripts/           Asset generation and APK build scripts
tests/             Smoke + real-time integration tests
dist/              Build outputs (exe/apk)
```

## Run locally (web + server)

Prerequisites: Node.js 18+ (Node 20+ recommended).

```bash
npm install
npm start
```

Then open the printed local URL (default `http://127.0.0.1:3000`).

The server stores data in `data/db.json`.

## Tests

```bash
node tests/smoke.test.js
node tests/integration.test.js
```

- `smoke.test.js` checks core API flows (auth, friends, solo score, leaderboard, daily, meta).
- `integration.test.js` boots a real server and plays online games over Socket.IO (TTT/C4/RPS/Reaction/Pong), including rematch, chat, forfeit, quick match, and invites.

## Windows desktop build

The desktop app bundles the server and loads the local web client.

```bash
npm install
npm run dist:win
```

Output: `dist/PlayForge-1.0.0.exe` (portable).

Notes:
- Desktop player data is stored in the Electron userData folder (e.g. `%APPDATA%\PlayForge\data\db.json`).
- The app binds the local server to `127.0.0.1` on a free port.

## Android APK build

The APK bundles the web client for offline/solo play. For online battles/friends, set the server URL inside the app (Settings → Server / Connect).

This repo includes a no-Gradle build script (`scripts/build-apk.js`). It requires:
- JDK 17+ (`JAVA_HOME` or `.tools/jdk`)
- Android SDK command-line tools + platform/build-tools (`ANDROID_HOME`/`ANDROID_SDK_ROOT` or `.tools/android-sdk`)
  - `platforms;android-34`
  - `build-tools;34.0.0`

Build:

```bash
npm install
node scripts/build-apk.js
```

Output: `dist/PlayForge.apk`

Install:

```bash
adb install -r dist/PlayForge.apk
```

## Online mode on phone (LAN)

1. Start PlayForge on your PC (`npm start`).
2. Make sure phone and PC are on the same Wi-Fi.
3. Allow Node/Electron through Windows Firewall if prompted.
4. In the APK, open **Settings** and set the server to your PC LAN URL shown by the server (for example `http://192.168.1.50:3000`).

## Regenerating icons/thumbnails

```bash
npm run assets
```

This regenerates game thumbnails and app icons.

## Notes

- Real-time game state is authoritative on the server; clients send actions only.
- The JSON store uses atomic writes and is intended for lightweight/local use.
- If you build from this workspace's portable toolchain, use the Node binary in `.tools/node-v26.15.0-win-x64/`.
