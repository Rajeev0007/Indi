# Bharat Explorer for Android (APK)

The Android app is a full-screen window onto your game server, like the desktop app. Phone players
meet browser and desktop players in the same world.

## Install the test APK

1. On your Android phone (Android 7.0 or newer), open
   **https://github.com/Rajeev0007/Indi/releases/tag/android-latest** and tap **BharatExplorer.apk**.
2. Open the downloaded file. Android asks to allow installing apps from your browser or Files app:
   tap **Settings → Allow from this source**, go back, and tap **Install**.
   (Google Play Protect may warn that the app is unknown. Tap **More details → Install anyway**.
   This happens with every app that isn't from the Play Store.)
3. Open **Bharat Explorer**.

## First start: connect to your game server

The app needs a running game server. It asks for the address once and remembers it.

- **Game hosted online** (Railway, Render, Fly.io, see `DEPLOY.md`): enter the address the host gave you,
  for example `bharat-explorer.up.railway.app`.
- **Game on your own computer** (quickest way to test):
  1. On the computer, in `bharat-explorer`: `npm install` then `npm start`.
  2. Find the computer's IP address. Windows: run `ipconfig` and look for **IPv4 Address**
     (e.g. `192.168.1.5`). Mac: System Settings → Wi-Fi → Details.
  3. In the app, enter `192.168.1.5:3000` (with your IP). Phone and computer must be on the **same Wi-Fi**.
  4. If it can't connect, allow **Node.js** through the Windows firewall (Windows asks the first time
     you run `npm start`; tick "Private networks").

To switch servers later, press **Back** in the game and choose **Change server**.

## Tips

- Use the on-screen joystick to move, drag to look around, pinch to zoom.
- On a slow phone, add `?low` to the address (e.g. `192.168.1.5:3000/?low`) for faster graphics.
- The game also works without the APK: open the address in Chrome and choose **⋮ → Install app**.

## How the APK is built

GitHub Actions (`.github/workflows/android.yml`) builds it on every change to `android/` and puts it on
the `android-latest` release. To build it yourself: install Android Studio, open the `android` folder,
and press **Run**, or run `gradle assembleDebug` (Gradle 8.14, JDK 17).

Optional: set a repository variable **`GAME_SERVER_URL`** (Settings → Secrets and variables → Actions →
Variables) to your game address, and re-run the workflow. New APKs then open your server straight away.

This is a **test build** signed with a debug key. For the Google Play Store you need a release key and
a Play developer account (one-time $25); ask before publishing and the build can be switched to a signed
release (AAB).
