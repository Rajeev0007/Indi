# Bharat Explorer for Android (APK)

The Android app has the whole game built in: play **Solo offline** anywhere, or go **Online** to meet
players on your game server (browser, desktop and phone players share the same world).

## Install the test APK

1. On your Android phone (Android 7.0 or newer), open
   **https://github.com/Rajeev0007/Indi/releases/tag/android-latest** and tap **BharatExplorer.apk**.
2. Open the downloaded file. Android asks to allow installing apps from your browser or Files app:
   tap **Settings → Allow from this source**, go back, and tap **Install**.
   (Google Play Protect may warn that the app is unknown. Tap **More details → Install anyway**.
   This happens with every app that isn't from the Play Store.)
3. Open **Bharat Explorer**.

## Play

The whole game is built into the app.

- **🏝️ Solo**: works **offline**, no internet or server needed. Missions, the Map of India story, treasure coins,
  the bazaar and races all work, and progress is saved on the phone.
- **🌐 Online**: meet other players. Choose Online, enter your game server's address once
  (for example `bharat-explorer.up.railway.app`, or `192.168.1.5:3000` for a computer on the same Wi-Fi), and play.
  Online progress is saved on the server and is separate from Solo progress.

Press **Back** for the menu: continue, main menu, or (when online) leave and play Solo.
Photos from **📷 Photo mode** are saved to **Pictures/BharatExplorer** (Android 10 and newer).

### Testing Online with the game on your computer

1. On the computer, in `bharat-explorer`: `npm install` then `npm start`.
2. Find the computer's IP address. Windows: run `ipconfig` and look for **IPv4 Address** (e.g. `192.168.1.5`).
   Mac: System Settings → Wi-Fi → Details.
3. In the app choose **Online** and enter `192.168.1.5:3000` (with your IP). Phone and computer must be on the **same Wi-Fi**.
4. If it can't connect, allow **Node.js** through the Windows firewall (tick "Private networks").

## Tips

- Use the on-screen joystick to move, drag to look around, pinch to zoom.
- On a slow phone, open **❔ Controls** and choose **Graphics → Fast**.
- The game also works without the APK: open the address in Chrome and choose **⋮ → Install app**.

## How the APK is built

GitHub Actions (`.github/workflows/android.yml`) builds it on every change to `android/` and puts it on
the `android-latest` release. To build it yourself: run `npm install` in `bharat-explorer` first (the
build copies the game and three.js into the app), then open the `android` folder in Android Studio and
press **Run**, or run `gradle assembleDebug` (Gradle 8.14, JDK 17).

Optional: set a repository variable **`GAME_SERVER_URL`** (Settings → Secrets and variables → Actions →
Variables) to your game address and re-run the workflow. New APKs then have the Online address filled in.

This is a **test build** signed with a debug key. For the Google Play Store you need a release key and
a Play developer account (one-time $25); ask before publishing and the build can be switched to a signed
release (AAB).
