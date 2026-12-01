# Bharat Explorer

A multiplayer open-world game set in India. Players explore all 28 states and 8 union territories, walk or ride an auto-rickshaw, meet other players who are online, chat, race, and collect passport stamps at landmarks.

The same game runs in the browser and as a downloadable desktop app. Both connect to one game server, so browser and desktop players see each other in the same world.

## What's in the game

- **Play Solo (offline) or Online**: Solo runs the full game on your device with no internet or server (progress saved on the device). Online connects to your game server so you meet other players. Choose on the title screen.
- **New look**: cel-shaded ("toon") graphics, outlined characters with expressive faces, gradient sky with sun glow, drifting clouds and stars, painted ground textures, soft shadows, and a modern glass interface.
- **More to do**: jump (Space / ⤴) with squash-and-stretch and dust, running dust, a camera that widens at speed, **daily treasure** (8 glowing coins hidden in every state, back every day), **townsfolk** who stroll around and greet you in the local language, **📷 photo mode**, phone vibration, and a graphics-quality switch.
- **Missions**: people with a **!** over their head give quests. Press E (or tap 💬) to talk. Each mission has a story, objectives shown in a tracker with a direction arrow and distance, glowing items to collect, and some have a timer:
  - *Delhi Darshan* (Ramesh the chaiwala, next to where you start): visit India Gate, the Red Fort and Connaught Place. ₹100.
  - *The Lost Royal Jewel* (Rajasthan): find 3 royal scrolls and the hidden ruby in 5 minutes. ₹150.
  - *Backwater Spice Run* (Kerala): collect 4 spice sacks and reach the houseboat jetty in 4 minutes. ₹150.
  - *Seva at the Langar* (Punjab): bring 5 wheat bundles to the Golden Temple langar. ₹150.
  Plus **one mission in every other state and union territory** (36 in total), each with a local character and story: a tea garden worker in Assam, a Mumbai dabbawala, a monk in Tawang, a jasmine seller in Madurai, a coral guard in the Andamans, and more. Some are timed.
  Finished missions can be replayed for half the reward. The server checks every step, so coins can't be faked.
- **Main story, "Bharat ka Naksha" (K)**: a map of India was torn into 36 pieces. Every mission gives that state's piece. Story chapters unlock as you collect them, and completing the map gives ₹1,000 and the Golden explorer safa, which can't be bought.
- **Safe chat**: swear words (English and Hindi) and links are filtered, rude names are replaced, and every player can 🔇 mute or ⚑ report others. Moderators use `/admin.html` to read reports, kick, ban and send announcements.
- **Save code**: continue on another phone or computer with the save code from the Story panel.
- **Installable app**: add it to your phone's home screen like a normal app.
- **Loads fast**: only the states near you are built, so it starts quickly and runs on cheaper phones.
- **Coins and the bazaar (B)**: earn coins from missions, your first visit to each state (₹25) and races (₹30, plus ₹50 for a record). Buy a Gandhi topi, jasmine gajra, Rajasthani or blue pagdi, sunglasses, a marigold garland, or a new paint job for your auto-rickshaw. Other players see what you wear.
- **Your progress is saved** on the server (coins, items, finished missions) and comes back when you return on the same browser.
- **Feel**: characters turn to face you, wave and bow; typing dialog text; sparkles when you pick things up; confetti and a fanfare when you finish; animated coin counter; sound effects (🔊 button to mute).
- **Phones and tablets**: on-screen joystick (push to the edge to run), a big action button, drag to look, pinch to zoom, and a layout that fits small screens.
- **All of India**: one scaled-down map of India (about 30 km across, simplified official outline) with all 28 states and 8 union territories. Each one has its famous landmark, its own landscape (desert, snow mountains, tea gardens, palms, backwaters), a "Welcome to ..." arch and an info card with the capital and a fact. Examples: Taj Mahal (Uttar Pradesh), Golden Temple (Punjab), Hawa Mahal (Rajasthan), Gateway of India (Maharashtra), Meenakshi Temple (Tamil Nadu), Kerala backwaters, Dal Lake (Jammu and Kashmir), Cellular Jail (Andaman and Nicobar Islands).
- **Getting around**: ride between neighbouring states over land, or use Travel from the passport or the India map (M). You can't walk into the sea; the island territories are reached by Travel.
- **Map of Delhi** (about 1.2 km x 1.2 km, low-poly): India Gate, Kartavya Path, Rashtrapati Bhavan, Red Fort, Qutub Minar, Lotus Temple, Connaught Place, the Yamuna, a ring road and city blocks with rooftop water tanks.
- **Real-time multiplayer**: see everyone online moving live, with name tags. The "Online now" list shows each player's distance, and **Meet** takes you to them.
- **Chat and emotes**: chat bubbles above heads, plus 🙏 Namaste, 👋 Wave and 💃 Dance.
- **Auto-rickshaw**: press V to ride, Shift to boost.
- **Races**: Delhi Ring Road Race (3.8 km) and Kartavya Path Sprint (0.5 km). The server checks checkpoints and times and keeps a top-10 leaderboard.
- **Travel passport**: walk into a landmark to get its stamp and a short fact. You can also travel to any landmark from the passport.
- **Real IST day and night**: the sky follows the current time in India. Lamps and India Gate floodlights turn on at night.
- **Street life**: auto-rickshaws drive the ring road and cows wander the roads and lawns.

## Run it

Requires Node.js 20 or newer.

```bash
cd bharat-explorer
npm install        # installs three.js (the only dependency)
npm start          # http://localhost:3000
```

Open http://localhost:3000 in two browser tabs (or on two computers on the same network, using `http://<your-ip>:3000`) to see multiplayer working.

URL options:
- `?low` turns off shadows for slower PCs and phones.
- `?hour=21` fixes the time of day, for example to test night.

## Controls

| Key | Action |
|---|---|
| W A S D / arrows | Move |
| Shift | Run / boost |
| Mouse drag, wheel | Rotate and zoom the camera |
| V | Ride auto-rickshaw on/off |
| R | Start a race at a 🏁 start line, or quit a race |
| 1 / 2 / 3 | Namaste / wave / dance |
| Enter | Chat |
| M | India map (click a state to travel) |
| P / L | Passport / races and leaderboards |
| E | Talk to people, continue dialogs |
| J | Abandon the current mission |
| B | Bazaar (shop) |
| K | Story: the Map of India and your save code |
| Space | Jump |
| F | Photo mode |

On phones and tablets: joystick bottom-left, action button bottom-right, drag to look, pinch to zoom.

## Desktop app (downloadable)

The desktop app is an Electron window that loads the game from your server.

1. Set the server address in `desktop/config.json` (for example `https://your-game.onrender.com`).
2. Build:

```bash
cd desktop
npm install
npm start          # try it
npm run dist       # creates the installer in desktop/dist/
```

`npm run dist` builds for the OS you run it on: a `.exe` installer on Windows, `.dmg` on macOS, `.AppImage` on Linux. You can also set `GAME_SERVER_URL` to override the address without rebuilding.

## Put it online so people can meet

See **[DEPLOY.md](../DEPLOY.md)** for step-by-step instructions for Railway, Render, Fly.io and your own server, plus custom domains, the desktop app, updates, backups and troubleshooting.

Before deploying, run `npm run check`. It checks every file, starts the server, and plays the first steps of a mission with two simulated players.

## How it works

```
client/                 Browser game (three.js, no build step)
  index.html, style.css
  js/main.js            Game loop, input, movement, camera, network messages
  js/world.js           Builds the India map and Delhi, handles collisions
  js/states.js          Landmarks and landscapes for every state and union territory
  js/shared/india-data.js  All 36 states/UTs (capital, landmark, facts, position), India outline, land check
  js/models.js          Player avatar, auto-rickshaw, cow, name tags, chat bubbles
  js/character.js       Human character, outfits, animations, shop accessories
  js/npc.js             Mission-givers (face you, wave, markers)
  js/missions.js        Dialog, mission tracker, pickups and beacons
  js/shop.js            Bazaar panel and coin counter
  js/effects.js         Sound effects, sparkles, confetti
  js/touch.js           Joystick and touch buttons
  js/shared/missions-data.js  Missions, mission-givers, rewards, treasure and shop items (used by client AND server)
  js/shared/engine/     The game engine (players, missions, coins, shop, races, moderation). Runs on the
                        server for Online, and inside the page/app for Solo (offline)
  js/offline.js         Solo mode: connects the page to the built-in engine, saves on the device
  js/style.js           Cel-shaded materials, outlines, painted ground textures
  js/treasure.js, js/townsfolk.js   Daily treasure coins, strolling townsfolk
  js/shared/state-missions.js The mission and character for every state, and the main story text
  js/shared/mission-spots.js  Where characters and items are placed (generated, see below)
  admin.html            Moderator page (needs ADMIN_TOKEN)
  privacy.html, terms.html   Privacy policy and community rules
  manifest.webmanifest, sw.js, icons/   Installable app
  js/sky.js             IST day/night cycle
  js/ambient.js         Traffic and cows (computed from the clock, same for every player)
  js/network.js         WebSocket connection with auto-reconnect
  js/ui.js              HUD, chat, players list, passport, leaderboards, minimap
  js/shared/world-data.js  Landmarks, roads, race tracks, speed limits (used by client AND server)
server/
  server.js             Static files + WebSocket endpoint /ws + /health
  ws.js                 Small built-in WebSocket implementation (no npm dependency)
  game.js               The shared engine, saving to files in DATA_DIR (storage.js)
scripts/check.mjs       Pre-deploy checks (npm run check)
scripts/engine-test.mjs Plays every mission, collects all treasure, checks saving (node scripts/engine-test.mjs)
scripts/gen-mission-spots.mjs  Picks safe, reachable spots for mission characters and items
Dockerfile, docker-entrypoint.sh  Container image for hosting
desktop/                Electron app for the downloadable version
```

The server is authoritative for the things that matter for fairness. It rejects movement faster than the speed limit, detects race checkpoints itself, rejects impossible race times, and rate-limits chat, emotes and travel. Names and chat are length-limited and shown as plain text.

## Ideas for next steps

- More landmarks and cities inside each state (for example Varanasi ghats in Uttar Pradesh).
- Festival events on real dates (Holi, Diwali, Makar Sankranti kites).
- Accounts and a database (for example PostgreSQL) for passports, friends and race history.
- Private group trips and friend invites.
- 3D models made in Blender (glTF) for more realistic people, plus music for each state.
- Real map data from OpenStreetMap for streets and building footprints.
