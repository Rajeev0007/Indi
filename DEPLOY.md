# How to deploy Bharat Explorer (step by step)

This guide takes you from nothing to a live game link that anyone can open, plus a downloadable desktop app. Follow the parts in order. You don't need to know how to program.

**Contents**

1. [What you need](#1-what-you-need)
2. [Run the game on your own computer](#2-run-the-game-on-your-own-computer)
3. [Put the game online (choose one host)](#3-put-the-game-online-choose-one-host)
   - [Option A: Railway (recommended)](#option-a-railway-recommended)
   - [Option B: Render (free, for testing)](#option-b-render-free-for-testing)
   - [Option C: Fly.io (cheapest always-on)](#option-c-flyio-cheapest-always-on)
   - [Option D: your own server (VPS)](#option-d-your-own-server-vps)
4. [Use your own domain name](#4-use-your-own-domain-name)
   - [Moderation, privacy policy and the admin page](#moderation-privacy-policy-and-the-admin-page)
   - [Install it like a phone app](#install-it-like-a-phone-app)
5. [Build the downloadable desktop app](#5-build-the-downloadable-desktop-app)
6. [Updating the game later](#6-updating-the-game-later)
7. [Backups](#7-backups)
8. [Settings reference](#8-settings-reference)
9. [Troubleshooting](#9-troubleshooting)
10. [Production checklist](#10-production-checklist)

---

## 1. What you need

| Thing | Why | Cost |
|---|---|---|
| A **GitHub account** (you have one: this repository) | Hosts read the code from here | Free |
| **Node.js 22** (LTS) on your computer, from [nodejs.org](https://nodejs.org) | To run and test the game locally | Free |
| **Git** on your computer, from [git-scm.com](https://git-scm.com) (optional) | To download and update the code. You can also use GitHub's "Download ZIP" | Free |
| An account on **one hosting service** (see part 3) | Keeps the game server online 24/7 so people can meet | Free to about $5/month |
| A **debit/credit card** | Most hosts need one, even for small plans | |
| A **domain name** (optional), for example from GoDaddy, Namecheap, Hostinger or Cloudflare | A nice address like `bharatexplorer.in` | About ₹500 to ₹1,000 per year |

The game server needs only about **256 to 512 MB of memory** for up to 100 players. Every hosting option below is enough.

**Important about players meeting:** everyone must connect to the **same server**. That's why the game has to be hosted online. If each person runs it on their own computer, they will each be alone.

---

## 2. Run the game on your own computer

Do this first, to make sure everything works before you deploy.

1. Install **Node.js 22** from [nodejs.org](https://nodejs.org) (choose "LTS"). Check it worked: open a terminal (on Windows, "Command Prompt" or "PowerShell") and type:
   ```bash
   node -v
   ```
   You should see `v22.something`.
2. Download the code:
   ```bash
   git clone https://github.com/Rajeev0007/Indi.git
   cd Indi/bharat-explorer
   ```
   (Without Git: on the GitHub page click **Code → Download ZIP**, unzip it, and open a terminal in the `bharat-explorer` folder.)
3. Install the 3D library (three.js):
   ```bash
   npm install
   ```
4. Run the automatic checks. Every line should say `PASS`:
   ```bash
   npm run check
   ```
5. Start the game:
   ```bash
   npm start
   ```
6. Open **http://localhost:3000** in Chrome, Edge or Firefox. Open it in a **second tab** too, with a different name, and you'll see the two players meet.
7. To let someone on the **same Wi-Fi** join, find your computer's local IP address (Windows: `ipconfig`, Mac: System Settings → Wi-Fi → Details) and have them open `http://YOUR-IP:3000`.
8. Stop the server with **Ctrl + C**.

If anything here fails, see [Troubleshooting](#9-troubleshooting) before deploying.

---

## 3. Put the game online (choose one host)

All four options run the same code. Choose a region **close to India** (Mumbai or Singapore) so movement feels instant for Indian players.

| | Railway | Render | Fly.io | Own server (VPS) |
|---|---|---|---|---|
| Difficulty | Easy | Easiest | Medium (command line) | Hardest |
| Cost | $5/month plan (includes $5 of usage) | Free (sleeps when idle) | Pay as you go, roughly $2 to $5/month | $4 to $6/month |
| Region near India | Singapore | Singapore | Mumbai or Singapore | Mumbai/Bangalore |
| Saves player progress | Yes (volume) | Only on paid plans | Yes (volume) | Yes |
| Best for | **Real players** | Trying it out | Low cost, always on | Full control |

### Option A: Railway (recommended)

1. Go to [railway.com](https://railway.com) and **sign in with GitHub**. Choose the **Hobby** plan and add your card.
2. Click **New Project → Deploy from GitHub repo**. Allow Railway to access the **Rajeev0007/Indi** repository and select it.
3. Railway will try to build the whole repository. Tell it where the game is: open the new service → **Settings → Source → Root Directory** and enter:
   ```
   bharat-explorer
   ```
   Railway now finds the `Dockerfile` and builds it automatically.
4. Still in **Settings**, set **Region** to **Southeast Asia (Singapore)**.
5. **Save player progress:** in the project, right-click the service (or use **+ New → Volume**) → **Attach volume**, and set the **mount path** to:
   ```
   /data
   ```
   The game is already set up to save into `/data` and to fix the volume's permissions itself.
6. **Get your link:** **Settings → Networking → Generate Domain**. Railway gives you an address like `bharat-explorer-production.up.railway.app`.
7. Wait for the deploy to show **Active** (about 1 to 3 minutes), then open the link. Share it with friends.
8. Optional settings in **Variables**: `MAX_PLAYERS` (default 100) and `ALLOWED_ORIGINS` (see [Settings reference](#8-settings-reference)). You don't need to set `PORT`; Railway does that.

Railway redeploys automatically every time new code reaches the `main` branch on GitHub.

### Option B: Render (free, for testing)

> On Render's free plan the server **goes to sleep after 15 minutes with no players** and takes about a minute to wake up for the next visitor. Free servers also have **no disk**, so coins and items reset whenever the server restarts. Good for testing, not for real players.

1. Go to [render.com](https://render.com) and sign in with GitHub.
2. Click **New → Web Service** and pick the **Rajeev0007/Indi** repository.
3. Fill in:
   - **Root Directory:** `bharat-explorer`
   - **Language / Runtime:** `Docker` (it finds the Dockerfile). If you prefer Node: Runtime `Node`, Build Command `npm install`, Start Command `npm start`.
   - **Region:** Singapore
   - **Instance Type:** Free (or Starter for always-on)
4. Click **Create Web Service**. When it says **Live**, open the `onrender.com` link at the top.
5. **To keep progress on a paid plan:** add a **Disk** (Settings → Disks) with mount path `/data`. If you chose the Node runtime instead of Docker, also add the variable `DATA_DIR` = `/data`.
6. **Health check:** in Settings, set **Health Check Path** to `/health`.

### Option C: Fly.io (cheapest always-on)

1. Install the Fly command-line tool: [fly.io/docs/flyctl/install](https://fly.io/docs/flyctl/install/), then sign up and log in:
   ```bash
   fly auth signup     # or: fly auth login
   ```
2. In the `bharat-explorer` folder:
   ```bash
   fly launch --no-deploy
   ```
   - Give the app a name (for example `bharat-explorer`).
   - Choose region **bom** (Mumbai). If Mumbai has no capacity, use **sin** (Singapore).
   - Say **No** to adding databases.
3. Create a volume for saved progress (use the same region as above):
   ```bash
   fly volumes create bharat_data --size 1 --region bom
   ```
4. Open the generated `fly.toml` and make sure it has these sections (add the ones that are missing):
   ```toml
   [http_service]
     internal_port = 3000
     force_https = true
     auto_stop_machines = "off"
     min_machines_running = 1

   [mounts]
     source = "bharat_data"
     destination = "/data"
   ```
   `auto_stop_machines = "off"` keeps the world running so players can always meet.
5. Deploy:
   ```bash
   fly deploy
   ```
6. Open the game with `fly open`. Your address is `https://YOUR-APP-NAME.fly.dev`.

### Option D: your own server (VPS)

Use any Ubuntu 24.04 server, for example DigitalOcean (Bangalore), AWS Lightsail (Mumbai) or Hostinger VPS (India). The smallest plan is enough.

1. Point your domain at the server: in your domain provider's DNS settings, add an **A record** for `play.yourdomain.com` with the server's IP address.
2. Connect to the server (`ssh root@SERVER-IP`) and install Node.js 22, Git and Caddy:
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
   apt-get install -y nodejs git caddy
   ```
   If `caddy` isn't found, follow [caddyserver.com/docs/install](https://caddyserver.com/docs/install) for Ubuntu.
3. Create a user for the game and download it:
   ```bash
   useradd --system --create-home --home-dir /opt/bharat bharat
   sudo -u bharat git clone https://github.com/Rajeev0007/Indi.git /opt/bharat/Indi
   cd /opt/bharat/Indi/bharat-explorer && sudo -u bharat npm install --omit=dev
   sudo -u bharat npm run check
   mkdir -p /var/lib/bharat && chown bharat:bharat /var/lib/bharat
   ```
4. Run it as a service that starts on boot. Create `/etc/systemd/system/bharat.service`:
   ```ini
   [Unit]
   Description=Bharat Explorer game server
   After=network.target

   [Service]
   User=bharat
   WorkingDirectory=/opt/bharat/Indi/bharat-explorer
   Environment=NODE_ENV=production
   Environment=PORT=3000
   Environment=HOST=127.0.0.1
   Environment=DATA_DIR=/var/lib/bharat
   ExecStart=/usr/bin/node server/server.js
   Restart=always
   RestartSec=3

   [Install]
   WantedBy=multi-user.target
   ```
   Then:
   ```bash
   systemctl daemon-reload && systemctl enable --now bharat
   systemctl status bharat      # should say "active (running)"
   ```
5. Add free HTTPS with Caddy. Replace the contents of `/etc/caddy/Caddyfile` with:
   ```
   play.yourdomain.com {
     reverse_proxy 127.0.0.1:3000
   }
   ```
   Then `systemctl reload caddy`. Caddy gets an HTTPS certificate automatically, and WebSockets work through it.
6. Open the firewall for the web only: `ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw enable`.
7. Open `https://play.yourdomain.com`.

---

## 4. Use your own domain name

- **Railway:** Settings → Networking → **Custom Domain**, enter `play.yourdomain.com`, then add the **CNAME** record it shows at your domain provider.
- **Render:** Settings → **Custom Domains** → Add, then add the CNAME record it shows.
- **Fly.io:** `fly certs add play.yourdomain.com`, then add the records it prints.
- **VPS:** already done in Option D step 1 and step 5.

HTTPS certificates are created automatically on all four. DNS changes can take from a few minutes to a few hours to work.

After this, set the variable `ALLOWED_ORIGINS` to `https://play.yourdomain.com` (comma-separate several addresses) so other websites can't embed or connect to your server.

### Moderation, privacy policy and the admin page

Do these before you share the game publicly, especially if children will play.

1. **Set your contact details** for the privacy policy and terms (required under India's DPDP Act). Add these variables on your host:
   - `CONTACT_NAME` = your name or your team's name
   - `CONTACT_EMAIL` = an email address you check

   They appear automatically on `/privacy.html` and `/terms.html`. Read both pages once, and have them checked by a lawyer if the game becomes a business.
2. **Turn on the moderator page:** add the variable `ADMIN_TOKEN` with a long secret password (at least 16 characters; a password manager can generate one). Redeploy.
3. Open `https://YOUR-GAME-ADDRESS/admin.html` and sign in with that password. There you can:
   - see who is online, **kick** or **ban** them, or give coins
   - read **reports** from players, including the reported player's last messages, and ban from there
   - send an **announcement** to everyone (for example "Server restart in 5 minutes")
   - see and remove **bans**

   After 5 wrong passwords, the page locks that internet address out for 10 minutes. Never share the password or put it in the code.
4. **What players have:** a chat filter for English and Hindi swear words and links, a 🔇 **Mute** button and a ⚑ **Report** button next to each name in "Online now", and rude names are replaced automatically. To block more words, set `BLOCKED_WORDS` to a comma-separated list, for example `word1,word2`.

### Install it like a phone app

The game is an installable web app (PWA). Once it's online with HTTPS:

- **Android (Chrome):** open the game, then tap the **⋮ menu → Install app** (or "Add to Home screen").
- **iPhone/iPad (Safari):** tap **Share → Add to Home Screen**.
- **Windows/Mac (Chrome or Edge):** click the install icon at the right of the address bar.

It then opens full-screen with its own icon, like a normal app. There is also a real Android **APK**, which works **offline (Solo)** without any server: see [android/README.md](android/README.md). Updates arrive automatically. To publish on the Google Play Store later, you can wrap the same web app with Google's free **Bubblewrap** tool (a "Trusted Web Activity"), which needs a Google Play developer account (one-time $25).

---

## 5. Build the downloadable desktop app

The desktop app is a window that opens your online game, so desktop and browser players are in the same world.

1. Deploy the game first (part 3) and copy its address.
2. Edit `bharat-explorer/desktop/config.json` and put your address in:
   ```json
   { "serverUrl": "https://play.yourdomain.com" }
   ```
3. On the kind of computer you want the installer for (Windows for `.exe`, Mac for `.dmg`, Linux for `.AppImage`):
   ```bash
   cd bharat-explorer/desktop
   npm install
   npm start          # try it: a window opens with the game
   npm run dist       # builds the installer
   ```
4. The installer is in `bharat-explorer/desktop/dist/`. Upload it somewhere people can download it, for example a **GitHub Release**: on the repository page, **Releases → Draft a new release**, attach the file, and publish.

Notes:
- Windows may show "Windows protected your PC" for unsigned apps. Users click **More info → Run anyway**. To remove the warning you need a code-signing certificate (paid).
- macOS apps must be signed and notarized with an Apple Developer account ($99/year) to open without warnings.

---

## 6. Updating the game later

1. Make changes (or ask your AI assistant to), and get them into the `main` branch on GitHub, ideally through a pull request.
2. **Railway / Render** redeploy automatically within a few minutes.
3. **Fly.io:** run `fly deploy` again in `bharat-explorer`.
4. **VPS:**
   ```bash
   cd /opt/bharat/Indi && sudo -u bharat git pull
   cd bharat-explorer && sudo -u bharat npm install --omit=dev && systemctl restart bharat
   ```

Player progress is kept during updates as long as you set up the volume/disk. The server saves everything when it shuts down. Players who are online see "Reconnecting…" for a few seconds and then continue; a mission in progress at that moment restarts.

GitHub runs the checks in `.github/workflows/check.yml` on every pull request, including building the Docker image. Merge only when they are green.

If you change the map (landmarks, trees, houses) or add a state mission in `client/js/shared/state-missions.js`, run `node scripts/gen-mission-spots.mjs` in `bharat-explorer` before committing. It picks new safe spots for the mission characters and items. The GitHub check fails if you forget.

---

## 7. Backups

All player progress is in small files in the data folder: `profiles.json` (coins, items, missions, story), `leaderboard.json` (race records), `bans.json` (banned players) and `reports.jsonl` (player reports, kept 90 days).

- **Railway:** open the volume and use **Backups** to schedule them.
- **Fly.io:** `fly volumes snapshots list` (snapshots are taken daily automatically).
- **VPS:** add a daily copy, for example `crontab -e` and add:
  ```
  0 3 * * * cp /var/lib/bharat/profiles.json /var/lib/bharat/profiles-$(date +\%a).json
  ```
  This keeps one backup per weekday.

To restore, stop the server, put the backup file back as `profiles.json`, and start the server.

---

## 8. Settings reference

Set these as environment variables (on Railway/Render: **Variables / Environment**).

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `3000` | Port the server listens on. Hosts set this for you. |
| `HOST` | `0.0.0.0` | Network address to listen on. Use `127.0.0.1` behind Caddy/nginx on a VPS. |
| `DATA_DIR` | `/data` in Docker, otherwise `server/data` | Where progress is saved. Must be a persistent volume/disk in production. |
| `MAX_PLAYERS` | `100` | Maximum players online at once. |
| `MAX_CONNECTIONS_PER_IP` | `8` | Maximum open game connections from one address (stops one person flooding the server). Raise it for schools or offices where many players share one internet connection. |
| `ALLOWED_ORIGINS` | (any) | Comma-separated website addresses allowed to connect, e.g. `https://play.yourdomain.com`. The desktop app uses the same address as the website, so it keeps working. |
| `ADMIN_TOKEN` | (off) | Password for the moderator page `/admin.html`. At least 16 characters. The page is disabled if this is not set. |
| `CONTACT_NAME` | (blank) | Your name, shown on the privacy policy and terms pages. |
| `CONTACT_EMAIL` | (blank) | Your contact email, shown on the privacy policy and terms pages. |
| `BLOCKED_WORDS` | (none) | Extra words for the chat filter, comma-separated. |

Useful addresses on your server:
- `/` the game
- `/health` returns `{"ok":true,"players":3,...}`. Use it with a free uptime monitor such as UptimeRobot or Better Stack to get an email if the game goes down.

---

## 9. Troubleshooting

| Problem | Fix |
|---|---|
| Blank page, or the browser console says `three.module.js` 404 | three.js isn't installed. Run `npm install` in `bharat-explorer`. On a host, check the build log for npm errors. |
| Page loads but says **"Reconnecting…"** forever | WebSockets are blocked. Make sure you open the `https://` address the host gave you. On a VPS, check Caddy is running (`systemctl status caddy`). If you set `ALLOWED_ORIGINS`, it must exactly match the address in the browser bar, including `https://`. |
| Coins and items disappear after an update | No persistent volume. Attach a volume/disk at `/data` (Railway, Fly) or set `DATA_DIR` to the disk's path. The server log shows `WARNING: cannot write to DATA_DIR` if it can't save. |
| Railway or Render build fails with "Dockerfile not found" | Set **Root Directory** to `bharat-explorer`. |
| Render: the first visit takes a minute | The free plan sleeps when nobody plays. Upgrade to a paid instance to keep it awake. |
| Fly.io: "no capacity available in bom" | Use region `sin` (Singapore) for both the app and the volume. |
| "Server is full" | Raise `MAX_PLAYERS`, and give the server more memory if you go above a few hundred. |
| Friends in the same school/office can't all join | Raise `MAX_CONNECTIONS_PER_IP`. |
| It's slow on old phones | Open the game with `?low` at the end of the address, for example `https://play.yourdomain.com/?low`. |
| Desktop app shows "Cannot reach the game server" | Check the address in `desktop/config.json` opens in a browser, then rebuild the app. |
| `/admin.html` says "Admin is disabled" | Set `ADMIN_TOKEN` (16+ characters) and redeploy. |
| `/admin.html` says "Wrong admin password" even with the right one | After 5 wrong tries the page locks for 10 minutes. Wait, then try again. |
| A player lost their progress on a new phone | In the game, open **📜 Story** on the old device, copy the **save code**, then on the new device tap **"Have a save code?"** on the start screen. |
| The installed app shows an old version | Close and reopen it; updates load on the next start. |

To see what the server is doing: Railway → **Deployments → View logs**; Render → **Logs**; Fly → `fly logs`; VPS → `journalctl -u bharat -f`.

---

## 10. Production checklist

Before sharing the link widely:

- [ ] `npm run check` passes on your computer, and the GitHub checks are green.
- [ ] You played on the live link from a computer **and** a phone.
- [ ] A volume/disk is attached at `/data` (Railway/Fly) or `DATA_DIR` points at one, and the log has no `cannot write to DATA_DIR` warning.
- [ ] Coins survive a redeploy (earn some, redeploy, reload the page).
- [ ] The region is Mumbai or Singapore.
- [ ] HTTPS works (padlock in the browser bar).
- [ ] `ALLOWED_ORIGINS` is set to your game's address.
- [ ] An uptime monitor watches `/health`.
- [ ] Backups are on (part 7).
- [ ] `desktop/config.json` points at the live address before you build the desktop app.
- [ ] `CONTACT_NAME` and `CONTACT_EMAIL` are set, and you've read `/privacy.html` and `/terms.html`.
- [ ] `ADMIN_TOKEN` is set and you can sign in to `/admin.html`.
- [ ] You tried installing the game as an app on a phone.
