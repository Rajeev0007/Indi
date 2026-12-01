// Pre-deploy check: `npm run check`.
// 1. Every JavaScript file parses.  2. The server starts.  3. The web page, three.js and /health load.
// 4. Two players can join, see each other, chat, and play the first steps of a mission.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${!ok && extra ? ` :: ${extra}` : ''}`);
  if (!ok) failed++;
};

// 1. Syntax.
const files = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && !['node_modules', 'data', 'dist'].includes(e.name)) walk(p);
    else if (e.isFile() && /\.(m?js)$/.test(e.name)) files.push(p);
  }
};
for (const d of ['client', 'server', 'desktop', 'scripts']) walk(path.join(ROOT, d));
const bad = [];
for (const f of files) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { bad.push(`${path.relative(ROOT, f)}: ${e.stderr}`); }
}
check(`all ${files.length} JavaScript files parse`, bad.length === 0, bad.join('\n'));

// 2. Start the server with a throw-away data folder.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bharat-check-'));
const server = spawn(process.execPath, ['server/server.js'], {
  cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir }, stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
server.stdout.on('data', (d) => { log += d; });
server.stderr.on('data', (d) => { log += d; });
const stop = () => { server.kill('SIGTERM'); };
process.on('exit', stop);

let up = false;
for (let i = 0; i < 50 && !up; i++) {
  await sleep(100);
  try { up = (await fetch(`${BASE}/health`)).ok; } catch { /* not yet */ }
}
check('server starts and /health answers', up, log);
if (!up) process.exit(1);

// 3. Files.
const page = await fetch(`${BASE}/`);
check('game page loads', page.ok && (await page.text()).includes('Bharat Explorer'));
const three = await fetch(`${BASE}/vendor/three/three.module.js`, { headers: { 'accept-encoding': 'gzip' } });
check('three.js is installed and served (run "npm install" if this fails)', three.ok);
const traversal = await fetch(`${BASE}/%2e%2e/package.json`);
check('files outside the game folder are not served', traversal.status === 404 || traversal.status === 403);

// 4. Multiplayer.
function client() {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  const msgs = [];
  ws.onmessage = (e) => msgs.push(JSON.parse(e.data));
  const c = {
    ws, msgs, x: 0, z: 0,
    send: (m) => ws.send(JSON.stringify(m)),
    last: (t) => [...msgs].reverse().find((m) => m.t === t),
    async walkTo(x, z) {
      while (Math.hypot(x - c.x, z - c.z) > 0.5) {
        const d = Math.hypot(x - c.x, z - c.z);
        const s = Math.min(d, 1.8);
        c.x += ((x - c.x) / d) * s;
        c.z += ((z - c.z) / d) * s;
        c.send({ t: 'state', p: [c.x, 0, c.z], r: 0, a: 'run', m: 'w' });
        await sleep(66);
      }
      await sleep(200);
    },
  };
  c.ready = new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  return c;
}
const a = client();
const b = client();
await Promise.all([a.ready, b.ready]);
a.send({ t: 'join', name: 'CheckA' });
await sleep(200);
b.send({ t: 'join', name: 'CheckB' });
await sleep(400);
const wa = a.last('welcome');
const wb = b.last('welcome');
check('two players join and see each other', wa && wb && wb.players.some((p) => p.id === wa.id));
a.send({ t: 'chat', text: 'namaste' });
await sleep(700);
check('chat reaches the other player', b.msgs.some((m) => m.t === 'chat' && m.text === 'namaste'));
a.send({ t: 'chat', text: 'you chutiya www.spam.com' });
await sleep(700);
const filtered = [...b.msgs].reverse().find((m) => m.t === 'chat')?.text || '';
check('chat filter hides bad words and links', !/chutiya|spam\.com/.test(filtered), filtered);
const manifest = await fetch(`${BASE}/manifest.webmanifest`);
check('installable app files are served', manifest.ok && (await fetch(`${BASE}/sw.js`)).ok && (await fetch(`${BASE}/icons/icon-512.png`)).ok);
check('privacy policy and terms are served', (await fetch(`${BASE}/privacy.html`)).ok && (await fetch(`${BASE}/terms.html`)).ok);
const { NPCS: ALL_NPCS } = await import('../client/js/shared/missions-data.js');
check('every state and union territory has a mission (36)', new Set(ALL_NPCS.map((n) => n.state)).size === 36);

const { NPCS, MISSIONS } = await import('../client/js/shared/missions-data.js');
const ramesh = NPCS.find((n) => n.id === 'ramesh');
a.x = wa.self.x;
a.z = wa.self.z;
await a.walkTo(ramesh.x + 2, ramesh.z + 2);
a.send({ t: 'talk', npc: 'ramesh' });
await sleep(300);
check('talking to Ramesh offers a mission', a.last('dialog')?.status === 'offer');
a.send({ t: 'mission_accept', id: 'delhi-darshan' });
await sleep(300);
check('mission starts', a.last('mission_state')?.step === 0);
const step = MISSIONS['delhi-darshan'].steps[0];
await a.walkTo(step.x, step.z);
await sleep(300);
check('walking to India Gate completes the first step', a.last('mission_state')?.step === 1);
check('first visit to Delhi paid coins', a.msgs.some((m) => m.t === 'coins' && m.delta > 0));

a.ws.close();
b.ws.close();
await sleep(200);
stop();
await sleep(500);
check('progress was saved to DATA_DIR', fs.existsSync(path.join(dataDir, 'profiles.json')));
check('server logged no errors', !/error/i.test(log.replace(/data in .*/g, '')), log);
fs.rmSync(dataDir, { recursive: true, force: true });

console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed. Ready to deploy.');
process.exit(failed ? 1 : 0);
