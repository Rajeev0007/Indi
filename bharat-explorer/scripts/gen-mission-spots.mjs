// Picks where each state's mission-giver stands and where the mission items are hidden, using the
// real game world: every spot is on land, clear of buildings/trees and reachable on foot.
// Writes client/js/shared/mission-spots.js. Run after changing the map:  node scripts/gen-mission-spots.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// three.js builds geometry fine in Node; only the text labels need a tiny canvas stand-in.
globalThis.document = {
  createElement: () => ({
    width: 0, height: 0,
    getContext: () => ({ measureText: (t) => ({ width: t.length * 14 }), beginPath() {}, roundRect() {}, rect() {}, fill() {}, fillText() {} }),
  }),
};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const THREE = await import('three');
const { World } = await import('../client/js/world.js');
const { STATES, isWalkable } = await import('../client/js/shared/world-data.js');
const { stateArrival } = await import('../client/js/shared/india-data.js');
const { STATE_MISSIONS } = await import('../client/js/shared/state-missions.js');

const world = new World(new THREE.Scene());
world.buildAll();
const blocked = (x, z, r) => {
  const p = new THREE.Vector3(x, 0, z);
  world.resolve(p, r);
  return Math.hypot(p.x - x, p.z - z) > 1e-6;
};
const free = (x, z, r) => isWalkable(x, z) && !blocked(x, z, r);

// Cells reachable on foot from a start point, on a 2 m grid inside the state.
function reachableSet(state, start) {
  const C = 2;
  const R = state.radius + 40;
  const minX = state.x - R;
  const minZ = state.z - R;
  const N = Math.ceil((2 * R) / C);
  const seen = new Uint8Array(N * N);
  const ok = new Uint8Array(N * N);
  const idx = (i, j) => j * N + i;
  const si = Math.round((start.x - minX) / C);
  const sj = Math.round((start.z - minZ) / C);
  const q = [[si, sj]];
  seen[idx(si, sj)] = 1;
  ok[idx(si, sj)] = 1;
  for (let k = 0; k < q.length; k++) {
    const [i, j] = q[k];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a >= N || b >= N || seen[idx(a, b)]) continue;
      seen[idx(a, b)] = 1;
      if (free(minX + a * C, minZ + b * C, 0.45)) { ok[idx(a, b)] = 1; q.push([a, b]); }
    }
  }
  return (x, z) => {
    const i = Math.round((x - minX) / C);
    const j = Math.round((z - minZ) / C);
    return i >= 0 && j >= 0 && i < N && j < N && ok[idx(i, j)] === 1;
  };
}

const out = {};
const problems = [];
for (const [id, m] of Object.entries(STATE_MISSIONS)) {
  const s = STATES.find((st) => st.id === id);
  if (!s) { problems.push(`${id}: unknown state`); continue; }
  const arrival = stateArrival(s);
  // Mission-giver: just past the welcome arch, a little to the side of the path.
  let npc = null;
  for (let r = 0; r < 25 && !npc; r += 1) {
    for (let a = 0; a < Math.PI * 2 && !npc; a += Math.PI / 12) {
      const x = arrival.x + 10 + Math.cos(a) * r;
      const z = arrival.z - 12 + Math.sin(a) * r;
      if (free(x, z, 1.2)) npc = { x: Math.round(x), z: Math.round(z) };
    }
  }
  if (!npc) { problems.push(`${id}: no free spot for the mission-giver`); continue; }
  const canReach = reachableSet(s, npc);
  // Item candidates on rings around the landmark.
  const cands = [];
  for (let d = 55; d <= s.radius * 0.85; d += 12) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 18) {
      const x = Math.round(s.x + Math.cos(a) * d);
      const z = Math.round(s.z + Math.sin(a) * d);
      if (Math.hypot(x - npc.x, z - npc.z) < 35) continue;
      if (free(x, z, 2.2) && canReach(x, z)) cands.push({ x, z });
    }
  }
  // Pick 3 spots far apart from each other (deterministic greedy).
  const items = [];
  if (cands.length) {
    cands.sort((p, q) => Math.hypot(q.x - npc.x, q.z - npc.z) - Math.hypot(p.x - npc.x, p.z - npc.z));
    items.push(cands[Math.floor(cands.length / 2)]);
    while (items.length < 3) {
      let best = null;
      let bestD = -1;
      for (const c of cands) {
        const d = Math.min(...items.map((it) => Math.hypot(it.x - c.x, it.z - c.z)));
        if (d > bestD && Math.hypot(c.x - npc.x, c.z - npc.z) < 230) { bestD = d; best = c; }
      }
      if (!best || bestD < 40) break;
      items.push(best);
    }
  }
  if (items.length < 3) { problems.push(`${id}: only ${items.length} item spots`); continue; }
  // Timed missions: the timer allows about twice the time a running player (9 m/s) needs,
  // rounded up to 30 s, and never less than the time written in state-missions.js.
  let time = 0;
  if (m.time) {
    let pos = npc;
    let dist = 0;
    const left = [...items];
    while (left.length) {
      left.sort((p, q) => Math.hypot(p.x - pos.x, p.z - pos.z) - Math.hypot(q.x - pos.x, q.z - pos.z));
      const nxt = left.shift();
      dist += Math.hypot(nxt.x - pos.x, nxt.z - pos.z);
      pos = nxt;
    }
    dist += Math.hypot(npc.x - pos.x, npc.z - pos.z);
    time = Math.max(m.time, Math.ceil(((dist / 9) * 2.2) / 30) * 30);
  }
  out[id] = time ? { npc, items, time } : { npc, items };
}

// ---------- Daily treasure coins: 8 per state/UT, reachable on foot from the arrival point ----------
const { SPAWN } = await import('../client/js/shared/world-data.js');
const coins = {};
for (const s of STATES) {
  const start = s.id === 'delhi' ? SPAWN : stateArrival(s);
  const canReach = reachableSet(s.id === 'delhi' ? { ...s, radius: 520 } : s, start);
  const maxD = s.id === 'delhi' ? 480 : s.radius * 0.9;
  const cands = [];
  for (let d = 30; d <= maxD; d += 9) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
      const x = Math.round(s.x + Math.cos(a + d) * d);
      const z = Math.round(s.z + Math.sin(a + d) * d);
      if (free(x, z, 1.6) && canReach(x, z)) cands.push({ x, z });
    }
  }
  const picked = [];
  // Spread out: each new coin as far as possible from the others.
  if (cands.length) picked.push(cands[Math.floor(cands.length * 0.37)]);
  while (picked.length < 8 && cands.length) {
    let best = null;
    let bestD = -1;
    for (const c of cands) {
      const d = Math.min(...picked.map((p) => Math.hypot(p.x - c.x, p.z - c.z)));
      if (d > bestD) { bestD = d; best = c; }
    }
    if (!best || bestD < 15) break;
    picked.push(best);
  }
  if (picked.length < 8) problems.push(`${s.id}: only ${picked.length} coin spots`);
  coins[s.id] = picked;
}

const file = path.join(ROOT, 'client/js/shared/mission-spots.js');
const compact = (o) => JSON.stringify(o, null, 1).replace(/\n\s*/g, ' ');
fs.writeFileSync(file, `// Generated by scripts/gen-mission-spots.mjs. Do not edit by hand.\nexport const MISSION_SPOTS = ${compact(out)};\nexport const COIN_SPOTS = ${compact(coins)};\n`);
console.log(`Wrote spots for ${Object.keys(out).length} of ${Object.keys(STATE_MISSIONS).length} states to ${path.relative(ROOT, file)}`);
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
