import * as THREE from 'three';
import { settings as styleSettings } from './style.js';
import { World } from './world.js';
import { Avatar } from './models.js';
import { SKIN_TONES } from './character.js';
import { Sky, istHours, formatIst } from './sky.js';
import { Ambient } from './ambient.js';
import { Network } from './network.js';
import { UI, formatTime } from './ui.js';
import { LANDMARKS, STATES, RACE_TRACKS, SPAWN, SPEEDS, trackLength, isWalkable } from './shared/world-data.js';
import { Npcs } from './npc.js';
import { MissionClient } from './missions.js';
import { Sound, Sparkles, Confetti, Dust, buzz } from './effects.js';
import { Shop } from './shop.js';
import { TouchControls } from './touch.js';
import { Treasure } from './treasure.js';
import { flushOffline } from './offline.js';
import { Townsfolk } from './townsfolk.js';
import { MISSION_STATE, STORY } from './shared/missions-data.js';

// URL options: ?low / ?high (graphics quality), ?hour=20 (fixed time of day for testing).
const params = new URLSearchParams(location.search);
// Graphics quality: 'high' (outlines, sharp shadows), 'medium' (phones), 'low' (old devices).
const IS_PHONE = window.matchMedia('(pointer: coarse)').matches;
const QUALITY = params.has('low') ? 'low' : params.has('high') ? 'high'
  : localStorage.getItem('bharat.quality') || (IS_PHONE ? 'medium' : 'high');
const LOW = QUALITY === 'low';
styleSettings.quality = QUALITY;
const HOUR_OVERRIDE = params.has('hour') ? Number(params.get('hour')) % 24 : null;
const COLORS = ['#ff9933', '#138808', '#1e6fd9', '#c2185b', '#7b1fa2', '#f5c518', '#00897b', '#e53935'];

// ---------- Scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: !LOW, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, { high: 2, medium: 1.5, low: 1 }[QUALITY]));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = !LOW;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('game').append(renderer.domElement);
const draw = (s, c) => renderer.render(s, c);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.5, 1200);
const sky = new Sky(scene, { shadows: !LOW, shadowSize: QUALITY === 'high' ? 2048 : 1024 });
const world = new World(scene);
const ambient = new Ambient(scene);
// ?debug exposes the scene for testing tools.

const npcs = new Npcs(scene);
const sound = new Sound();
const sparkles = new Sparkles(scene);
const dust = new Dust(scene);
const treasure = new Treasure(scene);
const townsfolk = new Townsfolk(scene, world, { high: 4, medium: 2, low: 0 }[QUALITY]);
const confetti = new Confetti(document.getElementById('confetti'));

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- State ----------
const me = {
  id: null, name: '', color: COLORS[0], avatar: null,
  pos: new THREE.Vector3(SPAWN.x, 0, SPAWN.z), dir: new THREE.Vector3(1, 0, 0),
  heading: -Math.PI / 2, speed: 0, mode: 'w', anim: 'idle', emote: null, emoteUntil: 0,
  y: 0, vy: 0, dustT: 0,
};
const cam = { yaw: Math.PI / 2, pitch: 0.28, dist: 7.5 }; // looking west at India Gate
// ?debug exposes the scene for testing tools.
if (params.has('debug')) window.__game = { scene, camera, world, cam, me, THREE, renderer };
const remotes = new Map(); // id -> { name, color, avatar, pos, target, targetR, anim, mode, speed }
let leaderboards = {};
let race = null; // { track, next, start }
let currentLandmark = null;
let currentState = null;
const passport = new Set(JSON.parse(localStorage.getItem('bharat.passport') || '[]'));
const keys = new Set();
const muted = new Set(JSON.parse(localStorage.getItem('bharat.muted-players') || '[]'));
// States whose map piece you have (main story).
let storyPieces = new Set();
function setPiecesFrom(done) {
  storyPieces = new Set(done.map((id) => MISSION_STATE[id]).filter(Boolean));
}

const ui = new UI({
  onChat: (text) => net.send({ t: 'chat', text }),
  onEmote: (e) => doEmote(e),
  onToggleRide: () => toggleRide(),
  onMeet: (id) => net.send({ t: 'teleport', player: id }),
  onTravel: (id) => net.send({ t: 'teleport', landmark: id }),
  onTravelState: (id) => net.send({ t: 'teleport', state: id }),
  onGoToRace: (id) => net.send({ t: 'teleport', race: id }),
  getPassport: () => passport,
  getPieces: () => storyPieces,
  getToken: () => localStorage.getItem(tokenKey()),
  isMuted: (name) => muted.has(name),
  onMute: (name) => {
    if (muted.has(name)) muted.delete(name); else muted.add(name);
    localStorage.setItem('bharat.muted-players', JSON.stringify([...muted]));
    ui.toast(muted.has(name) ? `🔇 ${name} is muted. You won't see their messages.` : `🔈 ${name} is unmuted.`);
    refreshPlayers();
  },
  onReport: (id, name) => {
    const reason = window.prompt(`Report ${name} to the moderators. What happened? (bad language, bullying, cheating, ...)`);
    if (reason === null) return;
    net.send({ t: 'report', player: id, reason });
  },
  getLeaderboards: () => leaderboards,
  onShopOpen: () => shop.render(),
});

// ---------- Networking ----------
const net = new Network({
  onStatus: (s) => {
    ui.setStatus(s === 'online');
    if (s === 'offline' && !me.id) document.getElementById('join-status').textContent = 'Cannot reach the server, retrying…';
  },
  onMessage: handleMessage,
});
const shop = new Shop({ net, sound });
const missions = new MissionClient({
  scene, net, sound, sparkles, confetti, ui, npcs,
  onCoins: (total, delta, reason) => shop.addCoins(total, delta, reason),
});
const touch = new TouchControls({ onAction: () => interact() });

function addRemote(info) {
  if (info.id === me.id || remotes.has(info.id)) return;
  const avatar = new Avatar(info.name, info.color, { style: info.style, skin: info.skin, equipped: info.equipped || {} });
  const pos = new THREE.Vector3(info.x ?? 0, 0, info.z ?? 0);
  avatar.group.position.copy(pos);
  scene.add(avatar.group);
  remotes.set(info.id, {
    name: info.name, color: info.color, avatar, pos, target: pos.clone(), targetR: 0, anim: 'idle', mode: 'w', speed: 0,
  });
}

function removeRemote(id) {
  const r = remotes.get(id);
  if (!r) return;
  r.avatar.dispose();
  remotes.delete(id);
}

function endRace() {
  race = null;
  ui.showRaceHud(null);
  world.showCheckpoint(null);
}

function handleMessage(msg) {
  if (missions.handle(msg, performance.now())) return;
  switch (msg.t) {
    case 'welcome': {
      me.id = msg.id;
      localStorage.setItem(tokenKey(), msg.token);
      ui.setMode(mode);
      // A reconnect starts a fresh server session, so any mission in progress is reset.
      if (missions.isActive()) missions.handle({ t: 'mission_ended', reason: 'Reconnected: your mission was reset.' }, performance.now());
      missions.setDone(msg.profile.done);
      treasure.setTaken(msg.treasure);
      setPiecesFrom(msg.profile.done);
      // First time playing: tell the story.
      if (!localStorage.getItem('bharat.story-seen')) {
        localStorage.setItem('bharat.story-seen', '1');
        setTimeout(() => ui.togglePanel('story-panel'), 600);
      }
      me.pos.set(msg.self.x, 0, msg.self.z);
      for (const id of [...remotes.keys()]) removeRemote(id);
      for (const p of msg.players) addRemote(p);
      leaderboards = msg.leaderboards || {};
      if (!me.avatar) {
        me.avatar = new Avatar(me.name, me.color, { style: me.style, skin: me.skin });
        stopPreview();
        scene.add(me.avatar.group);
      }
      me.avatar.setEquipped(msg.profile.equipped);
      shop.setProfile(msg.profile);
      endRace();
      document.getElementById('join-screen').hidden = true;
      document.getElementById('hud').hidden = false;
      ui.addSystem(mode === 'solo'
        ? `Welcome, ${me.name}! You're exploring solo. Talk to people with a ! above their head for missions, and look for glowing coins.`
        : `Welcome, ${me.name}! ${msg.players.length} other player(s) online. Talk to people with a ! above their head for missions.`);
      refreshPlayers();
      break;
    }
    case 'join': addRemote(msg.player); refreshPlayers(); break;
    case 'leave': removeRemote(msg.id); refreshPlayers(); break;
    case 'snap':
      for (const [id, x, y, z, r, a, m] of msg.s) {
        const p = remotes.get(id);
        if (!p) continue;
        p.target.set(x, y, z);
        p.targetR = r;
        p.anim = a;
        p.mode = m;
      }
      break;
    case 'chat': {
      if (muted.has(msg.name) && msg.id !== me.id) break;
      ui.addChat(msg.name, msg.color, msg.text);
      const avatar = msg.id === me.id ? me.avatar : remotes.get(msg.id)?.avatar;
      avatar?.showBubble(msg.text, performance.now());
      break;
    }
    case 'system': ui.addSystem(msg.text); break;
    case 'emote': {
      const p = remotes.get(msg.id);
      if (p && p.pos.distanceTo(me.pos) < 60) {
        const label = { namaste: 'says Namaste 🙏', wave: 'waves at you 👋', dance: 'is dancing 💃' }[msg.e];
        ui.toast(`${msg.name} ${label}`);
      }
      break;
    }
    case 'correct': me.pos.set(msg.p[0], 0, msg.p[2]); me.speed = 0; break;
    case 'tp':
      me.pos.set(msg.p[0], 0, msg.p[2]);
      me.speed = 0;
      ui.toast(`🧭 Arrived at ${msg.to}`);
      break;
    case 'race_started': {
      const track = RACE_TRACKS.find((t) => t.id === msg.track);
      race = { track, next: 0, start: performance.now() };
      ui.showRaceHud(track);
      world.showCheckpoint(track.checkpoints[0], track.start);
      ui.toast(`🏁 ${track.name}: GO!`, true);
      break;
    }
    case 'race_cp':
      if (!race) break;
      race.next = msg.i;
      world.showCheckpoint(race.track.checkpoints[msg.i], race.track.checkpoints[msg.i - 1]);
      ui.toast(`Checkpoint ${msg.i}/${msg.total} · ${formatTime(msg.time)}`);
      break;
    case 'race_finish':
      endRace();
      ui.toast(`🏆 Finished in ${formatTime(msg.time)}${msg.rank ? ` · Rank #${msg.rank}` : ''}`, true);
      break;
    case 'race_cancelled': endRace(); ui.toast(msg.reason); break;
    case 'leaderboard':
      leaderboards[msg.track] = msg.entries;
      if (!document.getElementById('races-panel').hidden) ui.renderRaces();
      break;
    case 'coins': shop.addCoins(msg.coins, msg.delta, msg.reason); ui.toast(`🪙 +₹${msg.delta} · ${msg.reason}`); break;
    case 'profile':
      shop.setProfile(msg.profile);
      if (msg.bought) {
        sound.play('complete');
        sparkles.burst(me.pos.x, 1.5, me.pos.z, 30);
        ui.toast('🛍️ Bought and wearing it!', true);
      }
      break;
    case 'looks':
      if (msg.id === me.id) me.avatar?.setEquipped(msg.equipped);
      else remotes.get(msg.id)?.avatar.setEquipped(msg.equipped);
      break;
    case 'shop_error': sound.play('error'); ui.toast(msg.msg); break;
    case 'treasure': {
      const at = treasure.take(msg.id);
      if (at) sparkles.burst(at.x, 1.2, at.z, 22);
      ui.toast(`✨ Treasure ${msg.count} / ${msg.total} in this state`);
      break;
    }
    case 'story':
      storyPieces.add(msg.state);
      setTimeout(() => {
        ui.toast(`🧩 Map piece ${msg.pieces} / ${msg.total}: ${STATES.find((st) => st.id === msg.state)?.name ?? ''}`, true);
        if (msg.chapter) ui.addSystem(`📜 ${msg.chapter}`);
      }, 1500);
      break;
    case 'story_complete':
      shop.setProfile(msg.profile);
      shop.addCoins(msg.profile.coins, msg.reward, 'Map of India complete!');
      me.avatar?.setEquipped(msg.profile.equipped);
      setTimeout(() => {
        confetti.fire(320);
        sound.play('complete');
        ui.toast(STORY.finale, true);
        ui.addSystem(`📜 ${STORY.finale} You earned ₹${msg.reward} and the Golden explorer safa!`);
      }, 3000);
      break;
    case 'error':
      document.getElementById('join-status').textContent = msg.msg;
      document.getElementById('join-btn').disabled = false;
      ui.toast(msg.msg);
      break;
    default:
  }
}

function refreshPlayers() {
  ui.renderPlayers([...remotes.entries()].map(([id, r]) => ({
    id, name: r.name, color: r.color, dist: r.pos.distanceTo(me.pos),
  })));
}

// ---------- Join screen ----------
const nameInput = document.getElementById('name-input');
nameInput.value = localStorage.getItem('bharat.name') || '';
me.color = localStorage.getItem('bharat.color') || COLORS[0];
const picker = document.getElementById('color-picker');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.style.background = c;
  b.className = c === me.color ? 'selected' : '';
  b.addEventListener('click', () => {
    me.color = c;
    for (const x of picker.children) x.classList.remove('selected');
    b.classList.add('selected');
  });
  picker.append(b);
}
// Outfit style and skin tone.
me.style = localStorage.getItem('bharat.style') === 'f' ? 'f' : 'm';
me.skin = Math.min(4, Math.max(0, Number(localStorage.getItem('bharat.skin') ?? 2) | 0));
function pickerRow(id, options, isSelected, onPick) {
  const row = document.getElementById(id);
  options.forEach((opt) => {
    const b = document.createElement('button');
    if (opt.color) b.style.background = opt.color;
    if (opt.label) { b.textContent = opt.label; b.className = 'text'; }
    if (isSelected(opt)) b.classList.add('selected');
    b.addEventListener('click', () => {
      onPick(opt);
      for (const x of row.children) x.classList.remove('selected');
      b.classList.add('selected');
      updatePreview();
    });
    row.append(b);
  });
}
pickerRow('style-picker', [{ value: 'm', label: 'Kurta-pajama' }, { value: 'f', label: 'Anarkali & dupatta' }],
  (o) => o.value === me.style, (o) => { me.style = o.value; });
pickerRow('skin-picker', SKIN_TONES.map((c, i) => ({ value: i, color: c })),
  (o) => o.value === me.skin, (o) => { me.skin = o.value; });
picker.addEventListener('click', () => updatePreview());

// Big 3D preview of your character on the title screen. Drag to turn it.
const preview = (() => {
  const canvas = document.getElementById('character-preview');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const s = new THREE.Scene();
  s.add(new THREE.HemisphereLight('#fff6e8', '#b89a70', 2.2));
  const sun = new THREE.DirectionalLight('#fff1d6', 3.2);
  sun.position.set(2, 4, 5);
  const rim = new THREE.DirectionalLight('#ffb070', 2.4);
  rim.position.set(-3, 2, -3);
  s.add(sun, rim);
  // A glowing round stage under the character.
  const stage = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.82, 0.08, 48), new THREE.MeshToonMaterial({ color: '#ff9933', emissive: '#ff6f3c', emissiveIntensity: 0.35 }));
  stage.position.y = -0.04;
  s.add(stage);
  const c = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
  const p = { renderer: r, scene: s, camera: c, avatar: null, active: true, yaw: 0.5, dragging: null, anim: 'idle', animUntil: 0 };
  const resize = () => {
    const w = canvas.clientWidth || 300;
    const h = canvas.clientHeight || 400;
    r.setSize(w, h, false);
    c.aspect = w / h;
    // Fit the whole character in tall or wide boxes.
    const fit = Math.max(1, 0.75 / c.aspect);
    c.position.set(0, 1.1, 4.4 * fit);
    c.lookAt(0, 0.95, 0);
    c.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);
  canvas.addEventListener('pointerdown', (e) => { p.dragging = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (p.dragging !== null) { p.yaw += (e.clientX - p.dragging) * 0.012; p.dragging = e.clientX; } });
  const end = () => { p.dragging = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  // Tap the character for a greeting.
  canvas.addEventListener('click', () => { p.anim = ['wave', 'namaste', 'dance'][Math.floor(Math.random() * 3)]; p.animUntil = performance.now() + 2500; });
  return p;
})();
function updatePreview() {
  if (!preview.active) return;
  if (preview.avatar) preview.avatar.dispose();
  preview.avatar = new Avatar(nameInput.value.trim() || 'You', me.color, { style: me.style, skin: me.skin });
  preview.avatar.label.visible = false;
  preview.scene.add(preview.avatar.group);
  preview.anim = 'wave';
  preview.animUntil = performance.now() + 1500;
}
updatePreview();
function stopPreview() {
  preview.active = false;
  if (preview.avatar) preview.avatar.dispose();
  preview.renderer.dispose();
}
function renderPreview(dt, now) {
  if (!preview.active || !preview.avatar) return;
  if (preview.dragging === null) preview.yaw += dt * 0.35;
  preview.avatar.group.rotation.y = preview.yaw;
  preview.avatar.update(now < preview.animUntil ? preview.anim : 'idle', dt, now);
  preview.renderer.render(preview.scene, preview.camera);
}

// ---------- Solo (offline) or online ----------
// Inside the Android app the game files are built in, so "online" means opening a game server's address.
const IN_APP = Boolean(window.BharatApp) || location.hostname === 'appassets.androidplatform.net';
const BUNDLED = location.hostname === 'appassets.androidplatform.net' || location.protocol === 'file:';
let mode = localStorage.getItem('bharat.mode') || (BUNDLED ? 'solo' : 'online');
const serverInput = document.getElementById('server-input');
serverInput.value = localStorage.getItem('bharat.server') || (window.BharatApp?.defaultServer?.() || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
// The app comes back here with ?error=... when an online server could not be reached.
const startError = new URLSearchParams(location.search).get('error');
if (startError) document.getElementById('join-status').textContent = startError;
function setMode(m) {
  mode = m;
  document.getElementById('mode-solo').classList.toggle('selected', m === 'solo');
  document.getElementById('mode-online').classList.toggle('selected', m === 'online');
  document.getElementById('mode-solo').setAttribute('aria-checked', String(m === 'solo'));
  document.getElementById('mode-online').setAttribute('aria-checked', String(m === 'online'));
  // On a hosted website the server is this website; elsewhere ask for its address.
  document.getElementById('server-row').hidden = !(m === 'online' && BUNDLED);
  document.getElementById('join-btn').textContent = m === 'solo' ? 'Start exploring' : 'Join the world';
}
document.getElementById('mode-solo').addEventListener('click', () => setMode('solo'));
document.getElementById('mode-online').addEventListener('click', () => setMode('online'));
setMode(mode);

// "mygame.up.railway.app" or "192.168.1.5:3000" -> full address, or '' if it doesn't look valid.
function normaliseServer(input) {
  let v = (input || '').trim();
  if (!v) return '';
  if (!/^https?:\/\//i.test(v)) v = (/^(localhost|10\.|172\.|192\.168\.)/.test(v) ? 'http://' : 'https://') + v;
  try {
    const u = new URL(v);
    return `${u.protocol}//${u.host}/`;
  } catch {
    return '';
  }
}
// Separate save codes for solo and online, so solo coins never mix with a server's.
const tokenKey = () => (mode === 'solo' ? 'bharat.offline-token' : 'bharat.token');

function join() {
  sound.unlock();
  me.name = nameInput.value.trim().slice(0, 16) || 'Yatri';
  localStorage.setItem('bharat.name', me.name);
  localStorage.setItem('bharat.color', me.color);
  localStorage.setItem('bharat.style', me.style);
  localStorage.setItem('bharat.skin', String(me.skin));
  localStorage.setItem('bharat.mode', mode);
  const status = document.getElementById('join-status');
  if (mode === 'online' && BUNDLED) {
    const url = normaliseServer(serverInput.value);
    if (!url) {
      status.textContent = 'Enter your game server address, e.g. mygame.up.railway.app or 192.168.1.5:3000';
      serverInput.focus();
      return;
    }
    localStorage.setItem('bharat.server', serverInput.value.trim());
    status.textContent = 'Opening the online world…';
    if (window.BharatApp?.openServer) {
      window.BharatApp.openServer(url);
      return;
    }
    net.serverUrl = url;
  }
  document.getElementById('join-btn').disabled = true;
  status.textContent = mode === 'solo' ? 'Loading India…' : 'Connecting…';
  net.connect(() => ({
    name: me.name,
    color: me.color,
    style: me.style,
    skin: me.skin,
    token: localStorage.getItem(tokenKey()) || undefined,
    p: me.id ? [me.pos.x, 0, me.pos.z] : undefined, // resume position after a reconnect
  }), mode === 'solo' ? 'offline' : 'online');
}
document.getElementById('join-btn').addEventListener('click', join);
// Continue on a new device with the save code from the Story panel.
document.getElementById('restore-link').addEventListener('click', (e) => {
  e.preventDefault();
  const code = (window.prompt(`Paste your ${mode === 'solo' ? 'solo' : 'online'} save code (from 📜 Story on your other device):`) || '').trim();
  if (!code) return;
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(code)) {
    document.getElementById('join-status').textContent = 'That save code does not look right. Check it and try again.';
    return;
  }
  localStorage.setItem(tokenKey(), code);
  document.getElementById('join-status').textContent = '✅ Save code added. Press the button below to continue your game.';
});
nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
// Graphics quality buttons in the Controls panel (takes effect after reloading).
for (const b of document.querySelectorAll('[data-quality]')) {
  b.classList.toggle('selected', b.dataset.quality === QUALITY);
  b.addEventListener('click', () => {
    localStorage.setItem('bharat.quality', b.dataset.quality);
    location.reload();
  });
}
for (const id of ['help-link', 'btn-help']) {
  document.getElementById(id).addEventListener('click', (e) => {
    e.preventDefault();
    const panel = document.getElementById('help-panel');
    panel.hidden = !panel.hidden;
  });
}

// ---------- Input ----------
window.addEventListener('keydown', (e) => {
  if (!me.id || ui.isTyping()) return;
  sound.unlock();
  if (missions.isDialogOpen() && missions.dialogKey(e.code)) { e.preventDefault(); return; }
  if (e.key === 'Enter') { e.preventDefault(); ui.focusChat(); return; }
  if (e.repeat) { keys.add(e.code); return; }
  keys.add(e.code);
  switch (e.code) {
    case 'KeyV': toggleRide(); break;
    case 'KeyR': toggleRace(); break;
    case 'Digit1': doEmote('namaste'); break;
    case 'Digit2': doEmote('wave'); break;
    case 'Digit3': doEmote('dance'); break;
    case 'KeyP': ui.togglePanel('passport-panel'); break;
    case 'KeyL': ui.togglePanel('races-panel'); break;
    case 'KeyM': ui.togglePanel('map-panel'); break;
    case 'KeyB': ui.togglePanel('shop-panel'); break;
    case 'KeyK': ui.togglePanel('story-panel'); break;
    case 'KeyE': interact(); break;
    case 'KeyJ': missions.abandon(); break;
    case 'Space': e.preventDefault(); jump(); break;
    case 'KeyF': togglePhoto(); break;
    case 'Escape':
      for (const p of document.querySelectorAll('.panel')) p.hidden = true;
      if (photo) togglePhoto();
      break;
    default:
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

// Camera: drag with one finger or the mouse to look around, pinch with two fingers to zoom.
const pointers = new Map(); // pointerId -> { x, y }
let pinchDist = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  sound.unlock();
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  renderer.domElement.setPointerCapture(e.pointerId);
});
const endPointer = (e) => { pointers.delete(e.pointerId); pinchDist = 0; };
renderer.domElement.addEventListener('pointerup', endPointer);
renderer.domElement.addEventListener('pointercancel', endPointer);
renderer.domElement.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x;
  const dy = e.clientY - p.y;
  p.x = e.clientX;
  p.y = e.clientY;
  if (pointers.size >= 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchDist) cam.dist = THREE.MathUtils.clamp(cam.dist * (pinchDist / d), 4, 45);
    pinchDist = d;
    return;
  }
  const sens = e.pointerType === 'touch' ? 0.008 : 0.005;
  cam.yaw -= dx * sens;
  cam.pitch = THREE.MathUtils.clamp(cam.pitch + dy * sens * 0.8, 0.05, 1.35);
});
document.getElementById('btn-mute').addEventListener('click', (e) => {
  e.currentTarget.textContent = sound.toggle() ? '🔇' : '🔊';
});
document.getElementById('btn-mute').textContent = sound.muted ? '🔇' : '🔊';

document.getElementById('btn-jump').addEventListener('click', () => jump());
document.getElementById('touch-jump').addEventListener('pointerdown', (e) => { e.stopPropagation(); jump(); });

// Photo mode: hide the HUD, frame a shot, save it.
let photo = false;
function togglePhoto() {
  photo = !photo;
  document.body.classList.toggle('photo', photo);
  document.getElementById('photo-bar').hidden = !photo;
  for (const p of document.querySelectorAll('.panel')) p.hidden = true;
}
function savePhoto() {
  const url = renderer.domElement.toDataURL('image/jpeg', 0.92);
  const flash = document.createElement('div');
  flash.id = 'flash';
  document.body.append(flash);
  setTimeout(() => flash.remove(), 600);
  sound.play('shutter');
  const name = `bharat-explorer-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.jpg`;
  if (window.BharatApp?.savePhoto) {
    ui.toast(window.BharatApp.savePhoto(url.split(',')[1], name) ? '📷 Saved to your Pictures' : 'Could not save the photo');
    return;
  }
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  ui.toast('📷 Photo saved');
}
document.getElementById('btn-photo').addEventListener('click', () => togglePhoto());
document.getElementById('photo-exit').addEventListener('click', () => togglePhoto());
document.getElementById('photo-save').addEventListener('click', () => savePhoto());

// E key / touch button: talk to a nearby character, continue a dialog, or start a race.
function interact() {
  if (!me.id) return;
  sound.unlock();
  if (missions.isDialogOpen()) { missions.dialogKey('KeyE'); return; }
  const npc = npcs.nearest(me.pos);
  if (npc) { missions.talk(npc); return; }
  const track = RACE_TRACKS.find((t) => Math.hypot(me.pos.x - t.start.x, me.pos.z - t.start.z) < 12);
  if (track || race) toggleRace();
}
renderer.domElement.addEventListener('wheel', (e) => {
  cam.dist = THREE.MathUtils.clamp(cam.dist * (1 + e.deltaY * 0.001), 4, 45);
}, { passive: true });

function toggleRide() {
  me.mode = me.mode === 'r' ? 'w' : 'r';
  me.speed = 0;
  ui.setRideActive(me.mode === 'r');
  ui.toast(me.mode === 'r' ? '🛺 Riding an auto-rickshaw (Shift = boost)' : '🚶 Walking');
}

function toggleRace() {
  if (race) { net.send({ t: 'race_cancel' }); return; }
  const track = RACE_TRACKS.find((t) => Math.hypot(me.pos.x - t.start.x, me.pos.z - t.start.z) < 12);
  if (track) net.send({ t: 'race_start', track: track.id });
  else ui.toast('Go to a 🏁 start line to race (press L to see races).');
}

function doEmote(e) {
  if (!me.id) return;
  me.emote = e;
  me.emoteUntil = performance.now() + 3000;
  net.send({ t: 'emote', e });
}

// ---------- Update ----------
function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function updateLocal(dt, now) {
  let f = 0; let s = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) s += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) s -= 1;
  // Touch joystick (analog).
  f += touch.y;
  s += touch.x;
  const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.running;
  const riding = me.mode === 'r';

  let mx = -Math.sin(cam.yaw) * f + Math.cos(cam.yaw) * s;
  let mz = -Math.cos(cam.yaw) * f - Math.sin(cam.yaw) * s;
  const len = Math.hypot(mx, mz);
  const moving = len > 0.15;
  let targetSpeed = 0;
  if (moving) {
    mx /= len; mz /= len;
    targetSpeed = riding ? (boost ? SPEEDS.rideBoost : SPEEDS.ride) : (boost ? SPEEDS.run : SPEEDS.walk);
    me.heading = lerpAngle(me.heading, Math.atan2(mx, mz), Math.min(1, dt * (riding ? 3.5 : 12)));
  }
  me.speed += (targetSpeed - me.speed) * Math.min(1, dt * (riding ? 2 : 10));
  // Vehicles move where they point; people move where you steer.
  if (riding) me.dir.set(Math.sin(me.heading), 0, Math.cos(me.heading));
  else if (moving) me.dir.set(mx, 0, mz);
  const prevX = me.pos.x;
  const prevZ = me.pos.z;
  me.pos.addScaledVector(me.dir, me.speed * dt);
  world.resolve(me.pos, riding ? 1.3 : 0.4);
  // Stay on land: the sea around India is not walkable.
  if (!isWalkable(me.pos.x, me.pos.z)) {
    me.pos.x = prevX;
    me.pos.z = prevZ;
    me.speed = 0;
  }

  // Jumping and gravity.
  const airborne = me.y > 0 || me.vy > 0;
  if (airborne) {
    me.vy -= 26 * dt;
    me.y += me.vy * dt;
    if (me.y <= 0) {
      me.y = 0;
      if (me.vy < -6) { dust.puff(me.pos.x, me.pos.z, 14); sound.play('land'); me.avatar.squash = 1; }
      me.vy = 0;
    }
  }
  // Dust behind your feet while running or riding.
  me.dustT -= dt;
  if (!airborne && me.speed > (riding ? 12 : 7) && me.dustT <= 0) {
    me.dustT = riding ? 0.05 : 0.11;
    dust.puff(me.pos.x - me.dir.x * 0.6, me.pos.z - me.dir.z * 0.6, riding ? 3 : 2);
  }

  if (moving) me.emote = null;
  if (me.emote && now < me.emoteUntil) me.anim = me.emote;
  else if (me.y > 0.05 && !riding) me.anim = 'jump';
  else if (riding) me.anim = 'ride';
  else if (me.speed > 0.5) me.anim = boost && moving ? 'run' : 'walk';
  else me.anim = 'idle';

  me.avatar.setMode(me.mode);
  me.avatar.group.position.set(me.pos.x, me.y, me.pos.z);
  me.avatar.group.rotation.y = me.heading;
  me.avatar.update(me.anim, dt, now, me.speed);
}

function jump() {
  if (!me.id || me.y > 0 || me.vy > 0 || missions.isDialogOpen()) return;
  me.vy = me.mode === 'r' ? 7 : 9.5;
  me.y = 0.001;
  me.avatar.squash = -1;
  sound.play('jump');
}

function updateRemotes(dt, now) {
  for (const r of remotes.values()) {
    const before = r.pos.clone();
    if (r.pos.distanceTo(r.target) > 60) r.pos.copy(r.target); // teleported
    else r.pos.lerp(r.target, Math.min(1, dt * 10));
    r.speed = before.distanceTo(r.pos) / Math.max(dt, 1e-3);
    r.avatar.setMode(r.mode);
    r.avatar.group.position.copy(r.pos);
    if (r.pos.y > 0.05 && r.mode !== 'r') r.anim = 'jump';
    r.avatar.group.rotation.y = lerpAngle(r.avatar.group.rotation.y, r.targetR, Math.min(1, dt * 10));
    r.avatar.update(r.anim, dt, now, r.speed);
  }
}

let camDt = 0.016;
function updateCamera(t) {
  if (!me.id) {
    // Slow orbit around India Gate behind the join screen.
    const a = t * 0.05;
    camera.position.set(-250 + Math.cos(a) * 90, 35, Math.sin(a) * 90);
    camera.lookAt(-250, 20, 0);
    return;
  }
  const target = me.pos.clone().add(new THREE.Vector3(0, (me.mode === 'r' ? 2.4 : 1.7) + me.y * 0.5, 0));
  // Wider view when moving fast: gives a sense of speed.
  const fov = 58 + Math.min(me.speed / 30, 1) * 12;
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov += (fov - camera.fov) * Math.min(1, camDt * 4);
    camera.updateProjectionMatrix();
  }
  const want = new THREE.Vector3(
    target.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist,
    Math.max(1, target.y + Math.sin(cam.pitch) * cam.dist),
    target.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist,
  );
  // Smooth follow; snap after a teleport.
  if (camera.position.distanceTo(want) > 80) camera.position.copy(want);
  else camera.position.lerp(want, 1 - Math.exp(-camDt * 14));
  camera.lookAt(target);
}

const TOTAL_STAMPS = LANDMARKS.length + STATES.length;
const inside = (p) => Math.hypot(me.pos.x - p.x, me.pos.z - p.z) < p.radius;

function stamp(place) {
  const isNew = !passport.has(place.id);
  if (isNew) {
    passport.add(place.id);
    localStorage.setItem('bharat.passport', JSON.stringify([...passport]));
    ui.toast(`🏅 New passport stamp: ${place.name} (${passport.size}/${TOTAL_STAMPS})`, true);
  }
  ui.showLandmark(place, isNew);
}

function updateLandmarks() {
  const state = STATES.find(inside) || null;
  const lm = state?.id === 'delhi' ? LANDMARKS.find(inside) || null : null;
  if (state !== currentState) {
    currentState = state;
    if (state) stamp(state);
  }
  if (lm !== currentLandmark) {
    currentLandmark = lm;
    if (lm) stamp(lm);
  }
  if (lm) ui.setLocation(`📍 ${lm.name}, Delhi`);
  else if (state) ui.setLocation(state.id === 'delhi' ? '📍 Delhi' : `📍 ${state.landmark}, ${state.name}`);
  else ui.setLocation('🧭 Travelling across India');
}

function updatePrompt(now) {
  if (missions.isDialogOpen()) {
    ui.setPrompt(null);
    touch.setActionLabel('▶ Next');
    return;
  }
  const npc = npcs.nearest(me.pos);
  if (npc && !race) {
    ui.setPrompt(`${touch.enabled ? 'Tap 💬' : 'Press E'} to talk to ${npc.name} (${npc.role})`);
    touch.setActionLabel('💬 Talk');
    return;
  }
  if (race) {
    touch.setActionLabel('✋ Quit race');
    ui.setPrompt(null);
    ui.updateRaceHud(now - race.start, `Checkpoint ${race.next + 1} / ${race.track.checkpoints.length}`);
    return;
  }
  const track = RACE_TRACKS.find((t) => Math.hypot(me.pos.x - t.start.x, me.pos.z - t.start.z) < 12);
  if (track) {
    ui.setPrompt(`${touch.enabled ? 'Tap 🏁' : 'Press R'} to start ${track.name} (${(trackLength(track) / 1000).toFixed(1)} km)`);
    touch.setActionLabel('🏁 Race');
    return;
  }
  touch.setActionLabel(null);
  let nearest = null;
  let best = 6;
  for (const r of remotes.values()) {
    const d = r.pos.distanceTo(me.pos);
    if (d < best) { best = d; nearest = r; }
  }
  ui.setPrompt(nearest ? `Press 1 to say Namaste to ${nearest.name} 🙏` : null);
}

// ---------- Loop ----------
const startTime = performance.now();
let lastFrame = startTime;
let lastSend = 0;
let lastMinimap = 0;
let lastSlow = 0;

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  const dt = Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;

  // Build nearby states before moving, so a fresh state's walls and trees already collide.
  world.updateStreaming(me.id ? me.pos : SPAWN);
  if (me.id && me.avatar) {
    updateLocal(dt, now);
    updateRemotes(dt, now);
    updateLandmarks();
    updatePrompt(now);
    if (now - lastSend > 66) {
      lastSend = now;
      net.send({
        t: 'state',
        p: [Math.round(me.pos.x * 100) / 100, Math.round(me.y * 100) / 100, Math.round(me.pos.z * 100) / 100],
        r: Math.round(me.heading * 1000) / 1000,
        a: me.anim,
        m: me.mode,
      });
    }
    missions.update(dt, now, me.pos, cam.yaw);
    if (now - lastMinimap > 100) {
      lastMinimap = now;
      const cp = race ? race.track.checkpoints[race.next] : missions.target();
      const others = [...remotes.values()].map((r) => ({ x: r.pos.x, z: r.pos.z, color: r.color }));
      const coinDots = [...treasure.shown.values()].map((g) => ({ x: g.position.x, z: g.position.z, color: '#ffd54a' }));
      ui.drawMinimap(me.pos, cam.yaw, [...coinDots, ...others], cp);
      if (ui.isMapOpen()) ui.renderMap(me.pos, others);
    }
  }
  if (now - lastSlow > 1000) {
    lastSlow = now;
    const hours = HOUR_OVERRIDE ?? istHours();
    ui.setClock(formatIst(hours) + (HOUR_OVERRIDE != null ? ' (fixed)' : ''));
    if (me.id) refreshPlayers();
  }

  ambient.update(Date.now(), dt);
  npcs.update(dt, now, me.id ? me.pos : new THREE.Vector3(-250, 0, 0), (d) => missions.markerStateFor(d));
  sparkles.update(dt);
  dust.update(dt);
  if (me.id) {
    treasure.update(dt, me.pos);
    townsfolk.update(dt, now, me.pos);
  }
  confetti.update(dt);
  shop.update(dt);
  camDt = dt;
  const center = me.id ? me.pos : new THREE.Vector3(-250, 0, 0);
  world.setNight(sky.update(HOUR_OVERRIDE ?? istHours(), center, dt));
  updateCamera((now - startTime) / 1000);
  renderPreview(dt, now);
  draw(scene, camera);
}
frame();

// Save solo progress straight away when the app or tab is hidden or closed.
document.addEventListener('visibilitychange', () => { if (document.hidden) flushOffline(); });
window.addEventListener('pagehide', () => flushOffline());

// Installable app: register the service worker (works on HTTPS and on localhost).
if (!BUNDLED && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
