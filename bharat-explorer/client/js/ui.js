// HUD: chat, online players, toasts, passport, race leaderboards, minimap and the India map.
import { LANDMARKS, ROADS, RACE_TRACKS, WORLD, STATES, DELHI_HALF } from './shared/world-data.js';
import { INDIA_OUTLINE, ISLAND_LAND } from './shared/india-data.js';
import { terrainFor } from './states.js';
import { STORY, NPCS } from './shared/missions-data.js';

const $ = (id) => document.getElementById(id);
const MINIMAP_RANGE = 1200; // metres shown across the minimap

export function formatTime(ms) {
  const total = ms / 1000;
  const m = Math.floor(total / 60);
  const s = (total % 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
}

function el(tag, props = {}, children = []) {
  const e = document.createElement(tag);
  Object.assign(e, props);
  for (const c of children) e.append(c);
  return e;
}

export class UI {
  constructor(handlers) {
    this.h = handlers;
    this.chatLog = $('chat-log');
    this.chatInput = $('chat-input');
    this.minimap = $('minimap');
    this.mctx = this.minimap.getContext('2d');

    this.chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const text = this.chatInput.value.trim();
        if (text) handlers.onChat(text);
        this.chatInput.value = '';
        this.chatInput.blur();
        this.collapseChatSoon();
      } else if (e.key === 'Escape') {
        this.chatInput.blur();
        this.collapseChatSoon(0);
      }
    });
    for (const btn of document.querySelectorAll('[data-emote]')) {
      btn.addEventListener('click', () => handlers.onEmote(btn.dataset.emote));
    }
    $('btn-ride').addEventListener('click', () => handlers.onToggleRide());
    $('btn-passport').addEventListener('click', () => this.togglePanel('passport-panel'));
    $('btn-races').addEventListener('click', () => this.togglePanel('races-panel'));
    $('btn-map').addEventListener('click', () => this.togglePanel('map-panel'));
    $('btn-shop').addEventListener('click', () => this.togglePanel('shop-panel'));
    $('btn-chat').addEventListener('click', () => this.focusChat());
    this.chatInput.addEventListener('blur', () => this.collapseChatSoon());
    $('btn-story').addEventListener('click', () => this.togglePanel('story-panel'));
    $('save-code-show').addEventListener('click', () => {
      const shown = $('save-code').dataset.shown === '1';
      $('save-code').textContent = shown ? '••••••••' : this.h.getToken() || '(not saved yet)';
      $('save-code').dataset.shown = shown ? '0' : '1';
      $('save-code-show').textContent = shown ? 'Show' : 'Hide';
    });
    $('save-code-copy').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(this.h.getToken() || '');
        this.toast('💾 Save code copied');
      } catch {
        this.toast('Could not copy. Press Show and copy it by hand.');
      }
    });
    // Small screens: tap "Online now" to show or hide the list.
    document.querySelector('#players-panel h3').addEventListener('click', () => $('players-panel').classList.toggle('open'));
    const map = $('india-map');
    map.addEventListener('mousemove', (e) => { this._hoverState = this._stateAt(map, e)?.id ?? null; });
    map.addEventListener('mouseleave', () => { this._hoverState = null; });
    map.addEventListener('click', (e) => {
      const s = this._stateAt(map, e);
      if (s) {
        handlers.onTravelState(s.id);
        $('map-panel').hidden = true;
      }
    });
    for (const btn of document.querySelectorAll('.panel .close')) {
      btn.addEventListener('click', () => { btn.closest('.panel').hidden = true; });
    }
  }

  isTyping() {
    return document.activeElement === this.chatInput;
  }

  // The chat floats as a few fading lines; it opens into a box while typing.
  focusChat() {
    clearTimeout(this._chatTimer);
    $('chat').classList.remove('collapsed');
    this.chatInput.focus();
  }

  collapseChatSoon(ms = 2500) {
    clearTimeout(this._chatTimer);
    this._chatTimer = setTimeout(() => {
      if (!this.isTyping()) $('chat').classList.add('collapsed');
    }, ms);
  }

  setMode(mode) {
    this.mode = mode;
    this.setStatus(true);
    $('players-panel').hidden = mode === 'solo';
  }

  togglePanel(id) {
    const panel = $(id);
    const show = panel.hidden;
    for (const p of document.querySelectorAll('.panel')) p.hidden = true;
    panel.hidden = !show;
    if (show && id === 'passport-panel') this.renderPassport();
    if (show && id === 'races-panel') this.renderRaces();
    if (show && id === 'shop-panel') this.h.onShopOpen?.();
    if (show && id === 'story-panel') this.renderStory();
  }

  isMapOpen() {
    return !$('map-panel').hidden;
  }

  setStatus(online) {
    const s = $('conn-status');
    if (this.mode === 'solo') {
      s.textContent = 'Solo';
      s.className = 'solo';
      return;
    }
    s.textContent = online ? 'Online' : 'Reconnecting…';
    s.className = online ? 'ok' : 'bad';
  }

  setClock(text) { $('clock').textContent = text; }
  setLocation(text) {
    if (text !== this._location) $('location').textContent = this._location = text;
  }
  setRideActive(on) { $('btn-ride').classList.toggle('active', on); }

  setPrompt(text) {
    const p = $('prompt');
    p.hidden = !text;
    p.textContent = text || '';
  }

  addChat(name, color, text) {
    const line = el('div', {}, [
      el('b', { textContent: name + ': ', style: `color:${color}` }),
      document.createTextNode(text),
    ]);
    this._appendChat(line);
  }

  addSystem(text) {
    this._appendChat(el('div', { className: 'sys', textContent: text }));
  }

  _appendChat(line) {
    this.chatLog.append(line);
    while (this.chatLog.children.length > 80) this.chatLog.firstChild.remove();
    this.chatLog.scrollTop = this.chatLog.scrollHeight;
  }

  toast(text, big = false) {
    const t = el('div', { className: 'toast' + (big ? ' big' : ''), textContent: text });
    $('toasts').append(t);
    setTimeout(() => t.remove(), 4000);
  }

  // place is a Delhi landmark or a state/union territory.
  showLandmark(place, newStamp) {
    const card = $('landmark-card');
    const rows = [el('h3', { textContent: (newStamp ? '🏅 ' : '') + place.name })];
    if (place.kind) {
      rows.push(
        el('div', { className: 'muted', textContent: place.kind }),
        el('div', {}, [el('b', { textContent: 'Capital: ' }), document.createTextNode(place.capital)]),
        el('div', {}, [el('b', { textContent: 'Famous for: ' }), document.createTextNode(place.landmark)]),
      );
    }
    rows.push(el('p', { textContent: place.info }));
    card.replaceChildren(...rows);
    card.hidden = false;
    clearTimeout(this._cardTimer);
    this._cardTimer = setTimeout(() => { card.hidden = true; }, 9000);
  }

  // players: [{ id, name, color, dist }]
  renderPlayers(players) {
    $('online-count').textContent = String(players.length + 1);
    const list = $('players-list');
    const items = players
      .sort((a, b) => a.dist - b.dist)
      .map((p) => {
        const go = el('button', { textContent: 'Meet', title: `Travel to ${p.name}` });
        go.addEventListener('click', () => this.h.onMeet(p.id));
        const muted = this.h.isMuted(p.name);
        const mute = el('button', { textContent: muted ? '🔈' : '🔇', title: muted ? `Unmute ${p.name}` : `Mute ${p.name} (hide their chat)`, className: 'icon' });
        mute.addEventListener('click', () => this.h.onMute(p.name));
        const report = el('button', { textContent: '⚑', title: `Report ${p.name} to the moderators`, className: 'icon' });
        report.addEventListener('click', () => this.h.onReport(p.id, p.name));
        const dist = p.dist < 25 ? '👋 nearby' : p.dist < 1000 ? `${Math.round(p.dist)} m` : `${(p.dist / 1000).toFixed(1)} km`;
        return el('li', {}, [
          el('span', { className: 'dot', style: `background:${p.color}` }),
          el('span', { className: 'name', textContent: p.name }),
          el('span', { className: 'dist', textContent: dist }),
          go, mute, report,
        ]);
      });
    if (!items.length) items.push(el('li', { className: 'muted', textContent: 'No one else yet. Share the link with friends!' }));
    list.replaceChildren(...items);
  }

  renderPassport() {
    const visited = this.h.getPassport();
    const row = (id, title, subtitle, onTravel) => {
      const travel = el('button', { textContent: 'Travel' });
      travel.addEventListener('click', () => {
        onTravel();
        $('passport-panel').hidden = true;
      });
      return el('li', {}, [
        el('span', { className: 'stamp', textContent: visited.has(id) ? '🏅' : '⬜' }),
        el('span', { className: 'grow' }, [el('div', { textContent: title }), el('div', { className: 'muted', textContent: subtitle })]),
        travel,
      ]);
    };
    const section = (title, list) => {
      const done = list.filter((p) => visited.has(p.id)).length;
      return el('li', { className: 'section' }, [el('b', { textContent: `${title} (${done}/${list.length})` })]);
    };
    const states = STATES.filter((s) => s.kind === 'State');
    const uts = STATES.filter((s) => s.kind === 'Union Territory');
    const stateRow = (s) => row(s.id, s.name, s.landmark, () => this.h.onTravelState(s.id));
    $('passport-list').replaceChildren(
      section('States', states), ...states.map(stateRow),
      section('Union Territories', uts), ...uts.map(stateRow),
      section('Delhi landmarks', LANDMARKS), ...LANDMARKS.map((lm) => row(lm.id, lm.name, 'Delhi', () => this.h.onTravel(lm.id))),
    );
  }

  // Main story: the Map of India, one piece per state/UT mission.
  renderStory() {
    const pieces = this.h.getPieces();
    $('story-title').textContent = STORY.title;
    $('story-intro').replaceChildren(...STORY.intro.map((t) => el('p', { textContent: t })));
    $('story-bar').style.width = `${(pieces.size / STATES.length) * 100}%`;
    $('story-count').textContent = pieces.size >= STATES.length
      ? `🇮🇳 Complete! ${pieces.size} / ${STATES.length} pieces`
      : `🧩 ${pieces.size} / ${STATES.length} map pieces`;
    $('save-code').textContent = '••••••••';
    $('save-code').dataset.shown = '0';
    $('save-code-show').textContent = 'Show';
    const sorted = [...STATES].sort((a, b) => Number(pieces.has(a.id)) - Number(pieces.has(b.id)) || a.name.localeCompare(b.name));
    $('story-list').replaceChildren(...sorted.map((s) => {
      const npc = NPCS.find((n) => n.state === s.id);
      const travel = el('button', { textContent: 'Travel' });
      travel.addEventListener('click', () => {
        this.h.onTravelState(s.id);
        $('story-panel').hidden = true;
      });
      return el('li', { className: pieces.has(s.id) ? 'got' : '' }, [
        el('span', { className: 'stamp', textContent: pieces.has(s.id) ? '🧩' : '⬜' }),
        el('span', { className: 'grow' }, [
          el('div', { textContent: s.name }),
          el('div', { className: 'muted', textContent: npc ? `Ask ${npc.name} (${npc.role})` : '' }),
        ]),
        travel,
      ]);
    }));
  }

  renderMap(me, others) {
    const canvas = $('india-map');
    const ctx = canvas.getContext('2d');
    const { scale, px, pz } = this._mapTransform(canvas);
    ctx.fillStyle = '#2f6f9f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#9fae6c';
    ctx.beginPath();
    INDIA_OUTLINE.forEach((p, i) => (i === 0 ? ctx.moveTo(px(p.x), pz(p.z)) : ctx.lineTo(px(p.x), pz(p.z))));
    ctx.closePath();
    ctx.fill();
    for (const isl of ISLAND_LAND) {
      ctx.beginPath();
      ctx.arc(px(isl.x), pz(isl.z), Math.max(3, isl.r * scale), 0, Math.PI * 2);
      ctx.fill();
    }
    const visited = this.h.getPassport();
    ctx.font = '10px system-ui';
    ctx.textAlign = 'center';
    for (const s of STATES) {
      const pieces = this.h.getPieces();
      ctx.fillStyle = pieces.has(s.id) ? '#ffd54a' : visited.has(s.id) ? '#3ccf4e' : '#ff9933';
      ctx.strokeStyle = '#1a1a1a';
      ctx.beginPath();
      ctx.arc(px(s.x), pz(s.z), s.id === this._hoverState ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    for (const o of others) {
      ctx.fillStyle = o.color;
      ctx.beginPath();
      ctx.arc(px(o.x), pz(o.z), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px(me.x), pz(me.z), 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1;
    const hover = STATES.find((s) => s.id === this._hoverState);
    $('map-caption').textContent = hover
      ? `${hover.name} (${hover.kind}) · ${hover.landmark} · click to travel`
      : 'Hover a dot to see the state, click to travel there. Orange = not visited, green = visited, gold = map piece collected.';
  }

  _mapTransform(canvas) {
    const pad = 12;
    const minX = WORLD.minX; const maxX = WORLD.maxX; const minZ = WORLD.minZ; const maxZ = WORLD.maxZ;
    const scale = Math.min((canvas.width - pad * 2) / (maxX - minX), (canvas.height - pad * 2) / (maxZ - minZ));
    const ox = (canvas.width - (maxX - minX) * scale) / 2;
    const oz = (canvas.height - (maxZ - minZ) * scale) / 2;
    return { scale, px: (x) => ox + (x - minX) * scale, pz: (z) => oz + (z - minZ) * scale };
  }

  _stateAt(canvas, e) {
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const { px, pz } = this._mapTransform(canvas);
    let best = null;
    let bestD = 12;
    for (const s of STATES) {
      const d = Math.hypot(px(s.x) - mx, pz(s.z) - my);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  renderRaces() {
    const boards = this.h.getLeaderboards();
    const blocks = [];
    for (const track of RACE_TRACKS) {
      const entries = boards[track.id] || [];
      const go = el('button', { textContent: 'Go to start' });
      go.addEventListener('click', () => this.h.onGoToRace(track.id));
      const rows = entries.map((e, i) => el('tr', {}, [
        el('td', { textContent: `${i + 1}.` }),
        el('td', { textContent: e.name }),
        el('td', { textContent: formatTime(e.time) }),
        el('td', { textContent: e.mode === 'ride' ? '🛺' : '🏃' }),
      ]));
      if (!rows.length) rows.push(el('tr', {}, [el('td', { className: 'muted', textContent: 'No times yet. Be the first!' })]));
      blocks.push(
        el('h3', { textContent: track.name }),
        go,
        el('table', {}, [el('tbody', {}, rows)]),
      );
    }
    $('races-list').replaceChildren(...blocks);
  }

  showRaceHud(track) {
    $('race-hud').hidden = !track;
    if (track) $('race-name').textContent = track.name;
  }

  updateRaceHud(ms, cpText) {
    $('race-timer').textContent = formatTime(ms);
    $('race-cp').textContent = cpText;
  }

  // Local map centred on the player, covering MINIMAP_RANGE metres across.
  drawMinimap(me, yaw, others, checkpoint) {
    const ctx = this.mctx;
    const size = this.minimap.width;
    const scale = size / MINIMAP_RANGE;
    const px = (x) => size / 2 + (x - me.x) * scale;
    const pz = (z) => size / 2 + (z - me.z) * scale;
    const visible = (x, z, r = 0) => Math.abs(x - me.x) < MINIMAP_RANGE / 2 + r && Math.abs(z - me.z) < MINIMAP_RANGE / 2 + r;

    ctx.fillStyle = '#2f6f9f';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#9fae6c';
    ctx.beginPath();
    INDIA_OUTLINE.forEach((p, i) => (i === 0 ? ctx.moveTo(px(p.x), pz(p.z)) : ctx.lineTo(px(p.x), pz(p.z))));
    ctx.closePath();
    ctx.fill();
    for (const isl of ISLAND_LAND) {
      if (!visible(isl.x, isl.z, isl.r)) continue;
      ctx.beginPath();
      ctx.arc(px(isl.x), pz(isl.z), isl.r * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of STATES) {
      if (s.id === 'delhi' || !visible(s.x, s.z, s.radius)) continue;
      ctx.fillStyle = terrainFor(s.id).ground;
      ctx.beginPath();
      ctx.arc(px(s.x), pz(s.z), s.radius * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9933';
      ctx.beginPath();
      ctx.arc(px(s.x), pz(s.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (visible(0, 0, DELHI_HALF)) {
      ctx.fillStyle = '#3d7ea6';
      ctx.fillRect(px(515), pz(-DELHI_HALF), 70 * scale, DELHI_HALF * 2 * scale);
      ctx.fillStyle = '#3b3b3e';
      for (const r of ROADS) ctx.fillRect(px(r.x - r.w / 2), pz(r.z - r.d / 2), Math.max(1, r.w * scale), Math.max(1, r.d * scale));
      ctx.fillStyle = '#ff9933';
      for (const lm of LANDMARKS) {
        ctx.beginPath();
        ctx.arc(px(lm.x), pz(lm.z), 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.font = 'bold 10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      for (const t of RACE_TRACKS) ctx.fillText('🏁', px(t.start.x), pz(t.start.z) + 4);
    }
    if (checkpoint) {
      // Clamp to the edge so the next checkpoint is always shown.
      const cx = Math.max(6, Math.min(size - 6, px(checkpoint.x)));
      const cz = Math.max(6, Math.min(size - 6, pz(checkpoint.z)));
      ctx.strokeStyle = '#ff9933';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cz, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const o of others) {
      if (!visible(o.x, o.z)) continue;
      ctx.fillStyle = o.color;
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px(o.x), pz(o.z), 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Self: arrow pointing in the camera's forward direction.
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.rotate(-yaw);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
