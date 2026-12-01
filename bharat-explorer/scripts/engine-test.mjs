// Fast test of the game engine (the same code runs on the server and offline in the app):
// plays every mission, collects every treasure coin, and checks the story, saving and rules.
// Run: node scripts/engine-test.mjs
import { Game } from '../client/js/shared/engine/game.js';
import { NPCS, MISSIONS, COINS, TREASURE, STORY } from '../client/js/shared/missions-data.js';
import { STATES, arrivalPoint } from '../client/js/shared/world-data.js';

let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${!ok && extra ? ` :: ${extra}` : ''}`);
  if (!ok) failed++;
};

class MemoryStorage {
  constructor() { this.files = {}; }
  read(n) { return this.files[n] ?? null; }
  write(n, t) { this.files[n] = t; }
}
function fakeConn() {
  const handlers = {};
  return {
    sent: [], handlers, ip: 'test', lastSeen: Date.now(), bufferedAmount: 0,
    on(e, f) { (handlers[e] ||= []).push(f); },
    send(t) { this.sent.push(JSON.parse(t)); },
    close() {}, terminate() {}, ping() {},
    last(t) { return [...this.sent].reverse().find((m) => m.t === t); },
    all(t) { return this.sent.filter((m) => m.t === t); },
  };
}

const storage = new MemoryStorage();
const game = new Game({ storage });
const conn = fakeConn();
const p = game.join(conn, { t: 'join', name: 'Tester' });
check('player joins', !!p && conn.last('welcome'));

// Move instantly (bypassing the speed check) and run the per-move checks.
function at(x, z) {
  p.x = x;
  p.z = z;
  if (p.mission) game._checkMission(p, Date.now());
  game._checkFirstVisit(p);
  game._checkTreasure(p);
}

const failures = [];
for (const npc of NPCS) {
  const m = MISSIONS[npc.mission];
  at(npc.x + 1, npc.z + 1);
  p.lastTalkAt = 0;
  game.onTalk(p, { npc: npc.id });
  if (conn.last('dialog')?.status !== 'offer') { failures.push(`${npc.id}: no offer`); continue; }
  game.onMissionAccept(p, { id: npc.mission });
  for (const step of m.steps) {
    if (step.type === 'collect') for (const pt of step.points) at(pt.x + 0.5, pt.z);
    else if (step.type === 'goto') at(step.x, step.z);
    else at(npc.x + 1, npc.z);
  }
  if (!conn.all('mission_complete').some((c) => c.id === npc.mission)) failures.push(`${m.title}: not completed`);
}
check(`all ${NPCS.length} missions complete`, failures.length === 0, failures.join(', '));
check('one map piece per state (36)', conn.all('story').length === 36 && conn.last('story').pieces === 36);
check('story finale once, with the golden safa', conn.all('story_complete').length === 1 && p.profile.equipped.head === STORY.finaleItem);

// Treasure: every coin in every state can be collected once a day.
const before = p.profile.coins;
for (const c of COINS) at(c.x, c.z);
const got = conn.all('treasure').length;
check(`all ${COINS.length} treasure coins can be collected`, got === COINS.length, `${got} collected`);
check('8 coins in every state and union territory', STATES.every((s) => COINS.filter((c) => c.state === s.id).length === TREASURE.perState));
const expected = COINS.length * TREASURE.value + STATES.length * 25;
check('treasure pays 5 each plus 25 per completed state', p.profile.coins - before === expected, `${p.profile.coins - before} vs ${expected}`);
for (const c of COINS.slice(0, 5)) at(c.x, c.z);
check('coins can not be collected twice in a day', conn.all('treasure').length === COINS.length);
p.profile.treasure.day = '2000-01-01';
at(COINS[0].x, COINS[0].z);
check('coins come back the next day', conn.all('treasure').length === COINS.length + 1);

// Jump height is limited.
p.lastStateAt = 0;
game.onState(p, { p: [p.x, 50, p.z], r: 0, a: 'jump', m: 'w' });
check('jump height is capped', p.y <= 3);

// Travel to every state.
let travelOk = true;
for (const s of STATES) {
  p.lastTeleportAt = 0;
  game.onTeleport(p, { state: s.id });
  const a = arrivalPoint(s);
  if (Math.hypot(p.x - a.x, p.z - a.z) > 5) travelOk = false;
}
check('travel to all 36 states and union territories', travelOk);

// Saving goes through the storage (device storage offline, files on the server).
game.profiles.flush();
const saved = JSON.parse(storage.read('profiles.json'));
check('progress is saved to storage', saved[conn.last('welcome').token]?.coins === p.profile.coins);
game.stop();
const again = new Game({ storage });
const c2 = fakeConn();
again.join(c2, { t: 'join', name: 'Tester', token: conn.last('welcome').token });
check('progress loads back (like reopening the app)', c2.last('welcome').profile.coins === p.profile.coins && c2.last('welcome').profile.done.length === 36);
again.stop();

console.log(failed ? `\n${failed} check(s) failed.` : '\nAll engine checks passed.');
process.exit(failed ? 1 : 0);
