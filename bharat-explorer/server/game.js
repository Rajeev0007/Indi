// Authoritative game state: players, chat, teleports, races and leaderboards.
import fs from 'node:fs';
import path from 'node:path';
import {
  WORLD, SPAWN, LANDMARKS, STATES, RACE_TRACKS, MAX_SPEED, EMOTES, ANIMS, trackLength, isWalkable, arrivalPoint,
} from '../client/js/shared/world-data.js';
import {
  NPCS, MISSIONS, SHOP, SLOTS, PICKUP_RADIUS, NPC_TALK_RADIUS, RETURN_RADIUS, REWARDS,
} from '../client/js/shared/missions-data.js';
import { ProfileStore } from './profiles.js';

const TICK_RATE = 15;
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS || 100);
const COLORS = /^#[0-9a-f]{6}$/i;
const MAX_RACE_MS = 15 * 60 * 1000;

const now = () => Date.now();
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
const round = (n) => Math.round(n * 100) / 100;
const clampX = (x) => Math.max(WORLD.minX, Math.min(WORLD.maxX, x));
const clampZ = (z) => Math.max(WORLD.minZ, Math.min(WORLD.maxZ, z));

export class Game {
  constructor({ dataDir }) {
    this.players = new Map();
    this.nextId = 1;
    this.leaderboardFile = path.join(dataDir, 'leaderboard.json');
    this.leaderboards = this._loadLeaderboards();
    this._saveTimer = null;
    this.profiles = new ProfileStore(path.join(dataDir, 'profiles.json'));
    this._tick = setInterval(() => this.tick(), 1000 / TICK_RATE);
    this._heartbeat = setInterval(() => this.heartbeat(), 20000);
  }

  stop() {
    clearInterval(this._tick);
    clearInterval(this._heartbeat);
    this.profiles.flush();
    if (this._saveTimer) this._saveLeaderboards();
  }

  get playerCount() {
    return this.players.size;
  }

  addConnection(conn) {
    let player = null;
    // Connections that never join would otherwise stay open forever.
    const joinTimer = setTimeout(() => { if (!player) conn.close(1008); }, 15000);
    conn.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
      try {
        if (!player) {
          if (msg.t === 'join') {
            player = this.join(conn, msg);
            if (player) clearTimeout(joinTimer);
          }
          return;
        }
        this.handle(player, msg);
      } catch (err) {
        // A bad message must never take the whole server down.
        console.error(`Error handling "${String(msg.t).slice(0, 20)}" message:`, err);
      }
    });
    conn.on('close', () => {
      clearTimeout(joinTimer);
      if (player) this.leave(player);
    });
  }

  join(conn, msg) {
    if (this.players.size >= MAX_PLAYERS) {
      conn.send(JSON.stringify({ t: 'error', msg: 'Server is full, try again later.' }));
      conn.close(1013);
      return null;
    }
    const name = clean(msg.name, 16) || 'Yatri';
    const color = COLORS.test(msg.color) ? msg.color : '#ff9933';
    const style = msg.style === 'f' ? 'f' : 'm';
    const skin = Number.isInteger(msg.skin) && msg.skin >= 0 && msg.skin <= 4 ? msg.skin : 2;
    const id = 'p' + this.nextId++;
    const angle = Math.random() * Math.PI * 2;
    let x = SPAWN.x + Math.cos(angle) * 6;
    let z = SPAWN.z + Math.sin(angle) * 6;
    // A reconnecting client may resume at its last position (clamped to the map).
    if (Array.isArray(msg.p) && msg.p.length === 3 && msg.p.every(isNum) && isWalkable(msg.p[0], msg.p[2])) {
      x = clampX(msg.p[0]);
      z = clampZ(msg.p[2]);
    }
    const [token, profile] = this.profiles.open(msg.token);
    const player = {
      id, name, color, style, skin, conn, token, profile,
      mission: null, lastShopAt: 0, lastTalkAt: 0,
      x, y: 0, z,
      r: 0, a: 'idle', m: 'w',
      lastStateAt: now(), lastChatAt: 0, lastEmoteAt: 0, lastTeleportAt: 0,
      race: null,
    };
    this.players.set(id, player);

    this.send(player, {
      t: 'welcome',
      id,
      self: this._publicInfo(player),
      players: [...this.players.values()].filter((p) => p !== player).map((p) => this._publicInfo(p)),
      leaderboards: this.leaderboards,
      token,
      profile,
    });
    this.broadcast({ t: 'join', player: this._publicInfo(player) }, player);
    this.broadcast({ t: 'system', text: `${name} joined the game` }, player);
    console.log(`[join] ${name} (${id}) - ${this.players.size} online`);
    return player;
  }

  leave(player) {
    this.players.delete(player.id);
    this.broadcast({ t: 'leave', id: player.id });
    this.broadcast({ t: 'system', text: `${player.name} left` });
    console.log(`[leave] ${player.name} (${player.id}) - ${this.players.size} online`);
  }

  handle(p, msg) {
    switch (msg.t) {
      case 'state': return this.onState(p, msg);
      case 'chat': return this.onChat(p, msg);
      case 'emote': return this.onEmote(p, msg);
      case 'teleport': return this.onTeleport(p, msg);
      case 'race_start': return this.onRaceStart(p, msg);
      case 'race_cancel': return this.cancelRace(p, 'Race cancelled');
      case 'talk': return this.onTalk(p, msg);
      case 'mission_accept': return this.onMissionAccept(p, msg);
      case 'mission_abandon': return this.endMission(p, 'Mission abandoned');
      case 'buy': return this.onBuy(p, msg);
      case 'equip': return this.onEquip(p, msg);
      default:
    }
  }

  onState(p, msg) {
    const t = now();
    if (t - p.lastStateAt < 25) return; // ignore floods (>40/s)
    const pos = msg.p;
    if (!Array.isArray(pos) || pos.length !== 3 || !pos.every(isNum) || !isNum(msg.r)) return;

    const x = clampX(pos[0]);
    const z = clampZ(pos[2]);
    const dt = Math.max(t - p.lastStateAt, 50) / 1000;
    const dist = Math.hypot(x - p.x, z - p.z);
    p.lastStateAt = t;

    // Movement faster than the speed limit (plus network jitter allowance), or into the sea, is rejected.
    if (dist > MAX_SPEED * dt * 1.5 + 3 || !isWalkable(x, z)) {
      this.send(p, { t: 'correct', p: [p.x, p.y, p.z] });
      return;
    }
    p.x = x;
    p.z = z;
    p.y = 0;
    p.r = msg.r;
    p.a = ANIMS.includes(msg.a) ? msg.a : 'idle';
    p.m = msg.m === 'r' ? 'r' : 'w';
    if (p.race) this._checkRace(p, t);
    if (p.mission) this._checkMission(p, t);
    this._checkFirstVisit(p);
  }

  onChat(p, msg) {
    const t = now();
    if (t - p.lastChatAt < 600) return;
    const text = clean(msg.text, 200);
    if (!text) return;
    p.lastChatAt = t;
    this.broadcast({ t: 'chat', id: p.id, name: p.name, color: p.color, text });
  }

  onEmote(p, msg) {
    const t = now();
    if (!EMOTES.includes(msg.e) || t - p.lastEmoteAt < 1000) return;
    p.lastEmoteAt = t;
    this.broadcast({ t: 'emote', id: p.id, name: p.name, e: msg.e }, p);
  }

  onTeleport(p, msg) {
    const t = now();
    if (t - p.lastTeleportAt < 3000) {
      return this.send(p, { t: 'system', text: 'Wait a moment before travelling again.' });
    }
    if (p.mission && MISSIONS[p.mission.id].time) {
      return this.send(p, { t: 'system', text: 'You are on a timed mission. Finish it or abandon it (press J) before travelling.' });
    }
    let target = null;
    let label = '';
    if (typeof msg.player === 'string') {
      const other = this.players.get(msg.player);
      if (!other || other === p) return;
      target = { x: other.x, z: other.z };
      label = other.name;
    } else if (typeof msg.landmark === 'string') {
      const lm = LANDMARKS.find((l) => l.id === msg.landmark);
      if (!lm) return;
      target = arrivalPoint(lm);
      label = lm.name;
    } else if (typeof msg.state === 'string') {
      const st = STATES.find((s) => s.id === msg.state);
      if (!st) return;
      target = arrivalPoint(st);
      label = st.id === 'delhi' ? 'Delhi' : `${st.landmark}, ${st.name}`;
    } else if (typeof msg.race === 'string') {
      const track = RACE_TRACKS.find((tr) => tr.id === msg.race);
      if (!track) return;
      target = { x: track.start.x, z: track.start.z };
      label = `${track.name} start line`;
    } else {
      return;
    }
    // Land a few metres away so players don't stand inside each other, but never in the sea.
    const angle = Math.random() * Math.PI * 2;
    const nx = target.x + Math.cos(angle) * 4;
    const nz = target.z + Math.sin(angle) * 4;
    const ok = isWalkable(nx, nz);
    p.x = ok ? nx : target.x;
    p.z = ok ? nz : target.z;
    p.lastTeleportAt = t;
    p.lastStateAt = t;
    if (p.race) this.cancelRace(p, 'Race cancelled because you travelled');
    this.send(p, { t: 'tp', p: [round(p.x), 0, round(p.z)], to: label });
  }

  onRaceStart(p, msg) {
    const track = RACE_TRACKS.find((tr) => tr.id === msg.track);
    if (!track) return;
    if (Math.hypot(p.x - track.start.x, p.z - track.start.z) > 12) {
      return this.send(p, { t: 'system', text: `Go to the start line of ${track.name} first.` });
    }
    p.race = { track, next: 0, startedAt: now() };
    this.send(p, { t: 'race_started', track: track.id, total: track.checkpoints.length });
  }

  cancelRace(p, reason) {
    if (!p.race) return;
    p.race = null;
    this.send(p, { t: 'race_cancelled', reason });
  }

  _checkRace(p, t) {
    const { track } = p.race;
    if (t - p.race.startedAt > MAX_RACE_MS) return this.cancelRace(p, 'Race timed out');
    const cp = track.checkpoints[p.race.next];
    if (Math.hypot(p.x - cp.x, p.z - cp.z) > track.radius) return;

    p.race.next++;
    const time = t - p.race.startedAt;
    if (p.race.next < track.checkpoints.length) {
      this.send(p, { t: 'race_cp', i: p.race.next, total: track.checkpoints.length, time });
      return;
    }
    p.race = null;
    // Reject impossible times (faster than the speed limit allows).
    if (time < (trackLength(track) / MAX_SPEED) * 1000 * 0.9) {
      return this.send(p, { t: 'race_cancelled', reason: 'Time rejected by the server' });
    }
    const rank = this._recordTime(track.id, { name: p.name, time, mode: p.m === 'r' ? 'ride' : 'foot' });
    this.send(p, { t: 'race_finish', track: track.id, time, rank });
    this.giveCoins(p, REWARDS.raceFinish + (rank === 1 ? REWARDS.raceRecord : 0), rank === 1 ? 'New race record!' : 'Race finished');
    this.broadcast({ t: 'leaderboard', track: track.id, entries: this.leaderboards[track.id] });
    if (rank === 1) this.broadcast({ t: 'system', text: `🏆 ${p.name} set a new record on ${track.name}!` });
  }

  _recordTime(trackId, entry) {
    const list = this.leaderboards[trackId] || [];
    const existing = list.find((e) => e.name === entry.name);
    if (existing && existing.time <= entry.time) {
      return list.indexOf(existing) + 1 || null;
    }
    const next = list.filter((e) => e.name !== entry.name);
    next.push({ ...entry, at: new Date().toISOString() });
    next.sort((a, b) => a.time - b.time);
    this.leaderboards[trackId] = next.slice(0, 10);
    this._scheduleSave();
    const idx = this.leaderboards[trackId].findIndex((e) => e.name === entry.name);
    return idx >= 0 ? idx + 1 : null;
  }

  tick() {
    if (this.players.size === 0) return;
    const s = [];
    for (const p of this.players.values()) {
      s.push([p.id, round(p.x), round(p.y), round(p.z), round(p.r), p.a, p.m]);
    }
    const data = JSON.stringify({ t: 'snap', s });
    for (const p of this.players.values()) {
      // Skip clients that are not keeping up instead of buffering without limit.
      if (p.conn.bufferedAmount < 512 * 1024) p.conn.send(data);
    }
  }

  heartbeat() {
    const cutoff = now() - 45000;
    for (const p of this.players.values()) {
      if (p.conn.lastSeen < cutoff) p.conn.terminate();
      else p.conn.ping();
    }
  }

  send(p, msg) {
    p.conn.send(JSON.stringify(msg));
  }

  broadcast(msg, except = null) {
    const data = JSON.stringify(msg);
    for (const p of this.players.values()) if (p !== except) p.conn.send(data);
  }

  _publicInfo(p) {
    return {
      id: p.id, name: p.name, color: p.color, style: p.style, skin: p.skin, equipped: p.profile.equipped, x: round(p.x), z: round(p.z),
    };
  }

  // ---------- Coins ----------
  giveCoins(p, amount, reason) {
    p.profile.coins += amount;
    this.profiles.save();
    this.send(p, { t: 'coins', coins: p.profile.coins, delta: amount, reason });
  }

  _checkFirstVisit(p) {
    for (const s of STATES) {
      if (Math.hypot(p.x - s.x, p.z - s.z) >= s.radius || p.profile.visited.includes(s.id)) continue;
      p.profile.visited.push(s.id);
      this.giveCoins(p, REWARDS.firstVisit, `First visit: ${s.name}`);
    }
  }

  // ---------- Missions ----------
  _npcNear(p, npcId) {
    const npc = NPCS.find((n) => n.id === npcId);
    if (!npc) return null;
    // A little extra range allows for network delay.
    return Math.hypot(p.x - npc.x, p.z - npc.z) <= NPC_TALK_RADIUS + 3 ? npc : null;
  }

  onTalk(p, msg) {
    const t = now();
    if (t - p.lastTalkAt < 300) return;
    p.lastTalkAt = t;
    const npc = this._npcNear(p, msg.npc);
    if (!npc) return;
    const mission = MISSIONS[npc.mission];
    let status;
    if (p.mission?.id === npc.mission) {
      if (mission.steps[p.mission.step].type === 'return') return this._completeMission(p);
      status = 'active';
    } else if (p.mission) {
      status = 'busy';
    } else {
      status = p.profile.done.includes(npc.mission) ? 'replay' : 'offer';
    }
    this.send(p, { t: 'dialog', npc: npc.id, mission: npc.mission, status });
  }

  onMissionAccept(p, msg) {
    const mission = typeof msg.id === 'string' && Object.hasOwn(MISSIONS, msg.id) ? MISSIONS[msg.id] : null;
    if (!mission || p.mission) return;
    if (!this._npcNear(p, mission.npc)) return;
    if (p.race) this.cancelRace(p, 'Race cancelled because you started a mission');
    p.mission = { id: msg.id, step: 0, got: [], startedAt: now() };
    this._sendMission(p);
  }

  endMission(p, reason, failed = false) {
    if (!p.mission) return;
    const id = p.mission.id;
    p.mission = null;
    this.send(p, { t: failed ? 'mission_failed' : 'mission_ended', id, reason });
  }

  _sendMission(p) {
    const m = p.mission;
    const def = MISSIONS[m.id];
    const timeLeft = def.time ? def.time * 1000 - (now() - m.startedAt) : 0;
    this.send(p, { t: 'mission_state', id: m.id, step: m.step, got: m.got, timeLeft });
  }

  _advance(p) {
    p.mission.step++;
    p.mission.got = [];
    this._sendMission(p);
  }

  _checkMission(p, t) {
    const m = p.mission;
    const def = MISSIONS[m.id];
    if (def.time && t - m.startedAt > def.time * 1000) return this.endMission(p, 'Time is up!', true);
    const step = def.steps[m.step];
    if (step.type === 'goto') {
      if (Math.hypot(p.x - step.x, p.z - step.z) <= step.r + 1) this._advance(p);
    } else if (step.type === 'collect') {
      step.points.forEach((pt, i) => {
        if (m.got.includes(i) || Math.hypot(p.x - pt.x, p.z - pt.z) > PICKUP_RADIUS + 1) return;
        m.got.push(i);
        this.send(p, { t: 'mission_pickup', id: m.id, i, count: m.got.length, total: step.points.length });
      });
      if (m.got.length === step.points.length) this._advance(p);
    } else if (step.type === 'return') {
      const npc = NPCS.find((n) => n.id === def.npc);
      if (Math.hypot(p.x - npc.x, p.z - npc.z) <= RETURN_RADIUS + 1) this._completeMission(p);
    }
  }

  _completeMission(p) {
    const id = p.mission.id;
    const def = MISSIONS[id];
    const replay = p.profile.done.includes(id);
    const reward = replay ? Math.floor(def.reward / 2) : def.reward;
    p.mission = null;
    if (!replay) p.profile.done.push(id);
    p.profile.coins += reward;
    this.profiles.save();
    this.send(p, { t: 'mission_complete', id, reward, coins: p.profile.coins, replay });
    this.broadcast({ t: 'system', text: `🎉 ${p.name} completed "${def.title}"!` }, p);
  }

  // ---------- Shop ----------
  onBuy(p, msg) {
    const t = now();
    if (t - p.lastShopAt < 300) return;
    p.lastShopAt = t;
    const item = SHOP.find((i) => i.id === msg.item);
    if (!item) return;
    const prof = p.profile;
    if (prof.owned.includes(item.id)) return this.send(p, { t: 'shop_error', msg: 'You already own this.' });
    if (prof.coins < item.price) return this.send(p, { t: 'shop_error', msg: `You need ₹${item.price - prof.coins} more.` });
    prof.coins -= item.price;
    prof.owned.push(item.id);
    prof.equipped[item.slot] = item.id;
    this.profiles.save();
    this.send(p, { t: 'profile', profile: prof, bought: item.id });
    this.broadcast({ t: 'looks', id: p.id, equipped: prof.equipped });
  }

  onEquip(p, msg) {
    const t = now();
    if (t - p.lastShopAt < 200) return;
    p.lastShopAt = t;
    const prof = p.profile;
    if (typeof msg.slot === 'string' && SLOTS.includes(msg.slot) && msg.item === null) {
      delete prof.equipped[msg.slot];
    } else {
      const item = SHOP.find((i) => i.id === msg.item);
      if (!item || !prof.owned.includes(item.id)) return;
      prof.equipped[item.slot] = item.id;
    }
    this.profiles.save();
    this.send(p, { t: 'profile', profile: prof });
    this.broadcast({ t: 'looks', id: p.id, equipped: prof.equipped });
  }

  _loadLeaderboards() {
    const boards = Object.fromEntries(RACE_TRACKS.map((t) => [t.id, []]));
    try {
      const saved = JSON.parse(fs.readFileSync(this.leaderboardFile, 'utf8'));
      for (const id of Object.keys(boards)) if (Array.isArray(saved[id])) boards[id] = saved[id];
    } catch { /* first run */ }
    return boards;
  }

  _scheduleSave() {
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => this._saveLeaderboards(), 1000);
  }

  // Write to a temporary file, then rename, so a crash never leaves a half-written file.
  _saveLeaderboards() {
    clearTimeout(this._saveTimer);
    this._saveTimer = null;
    try {
      fs.mkdirSync(path.dirname(this.leaderboardFile), { recursive: true });
      const tmp = this.leaderboardFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.leaderboards, null, 2));
      fs.renameSync(tmp, this.leaderboardFile);
    } catch (err) {
      console.error('Could not save leaderboard:', err.message);
    }
  }
}
