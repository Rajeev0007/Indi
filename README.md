# Indi: Bharat Explorer

A multiplayer open-world game set in India. Explore all 28 states and 8 union territories, take on missions from local characters, earn coins, shop at the bazaar, race auto-rickshaws, and meet other players live. It runs in any web browser (desktop and phone), as an Android app that also plays **offline**, and as a desktop app.

| | |
|---|---|
| ![Taj Mahal concept](docs/mockups/taj-mahal-mockup.png) | ![Characters concept](docs/mockups/characters-mockup.png) |

*Concept mockups. The game itself is 3D.*

## Quick start

```bash
cd bharat-explorer
npm install
npm run check     # every line should say PASS
npm start         # open http://localhost:3000
```

## Documentation

- **[DEPLOY.md](DEPLOY.md)**: how to put the game online, step by step (what you need, Railway, Render, Fly.io, your own server, domains, desktop app, updates, backups, troubleshooting).
- **[android/README.md](android/README.md)**: install and test the Android app (APK). Download: [android-latest release](https://github.com/Rajeev0007/Indi/releases/tag/android-latest).
- **[bharat-explorer/README.md](bharat-explorer/README.md)**: what's in the game, controls, and how the code is organised.

## Repository layout

```
bharat-explorer/   The game: browser client, Node.js multiplayer server, desktop app, Dockerfile
android/           Android app (APK) that opens the game from your server
docs/mockups/      Concept images
.github/workflows/ Automatic checks on every pull request
DEPLOY.md          Deployment guide
```
