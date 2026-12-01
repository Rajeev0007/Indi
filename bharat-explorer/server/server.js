// HTTP server for the web client + WebSocket endpoint at /ws for multiplayer.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { acceptUpgrade } from './ws.js';
import { Game } from './game.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLIENT_DIR = path.join(ROOT, 'client');
const THREE_DIR = path.join(ROOT, 'node_modules', 'three', 'build');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
const MAX_CONNECTIONS_PER_IP = Number(process.env.MAX_CONNECTIONS_PER_IP || 8);
// Moderator password for /admin.html. Admin features are off unless this is set (16+ characters).
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
if (ADMIN_TOKEN && ADMIN_TOKEN.length < 16) console.error('WARNING: ADMIN_TOKEN must be at least 16 characters. Admin page disabled.');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest']);

if (!fs.existsSync(path.join(THREE_DIR, 'three.module.js'))) {
  console.error('three.js is not installed. Run "npm install" in the bharat-explorer folder, or players will see a blank screen.');
}

// Where profiles and leaderboards are saved. On hosting, point DATA_DIR at a persistent volume.
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'server', 'data');
try {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.accessSync(DATA_DIR, fs.constants.W_OK);
} catch (err) {
  console.error(`WARNING: cannot write to DATA_DIR ${DATA_DIR} (${err.code}). Player progress will NOT be saved.`);
}
const game = new Game({ dataDir: DATA_DIR });

// ---------- Static files (with caching and gzip) ----------
// Files never change while the server runs, so they are read, compressed and hashed once.
const fileCache = new Map(); // absolute path -> { body, gzip, etag, type }
function loadFile(file) {
  const hit = fileCache.get(file);
  if (hit) return hit;
  let body = fs.readFileSync(file);
  const ext = path.extname(file);
  // Fill in the contact details on the privacy policy and terms pages.
  if (/(privacy|terms)\.html$/.test(file)) {
    body = Buffer.from(body.toString('utf8')
      .replaceAll('[YOUR NAME]', escapeHtml(process.env.CONTACT_NAME || '[YOUR NAME]'))
      .replaceAll('[YOUR EMAIL]', escapeHtml(process.env.CONTACT_EMAIL || '[YOUR EMAIL]')));
  }
  const entry = {
    body,
    gzip: COMPRESSIBLE.has(ext) && body.length > 1024 ? zlib.gzipSync(body, { level: 9 }) : null,
    etag: `"${crypto.createHash('sha1').update(body).digest('base64url').slice(0, 20)}"`,
    type: MIME[ext] || 'application/octet-stream',
  };
  if (fileCache.size < 500) fileCache.set(file, entry);
  return entry;
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

function serveStatic(req, res, baseDir, relPath) {
  const filePath = path.resolve(baseDir, '.' + path.sep + relPath);
  if (filePath !== baseDir && !filePath.startsWith(baseDir + path.sep)) {
    res.writeHead(403, SECURITY_HEADERS).end('Forbidden');
    return;
  }
  let target = filePath;
  try {
    if (fs.statSync(target).isDirectory()) target = path.join(target, 'index.html');
    if (!fs.statSync(target).isFile()) throw new Error('not a file');
  } catch {
    res.writeHead(404, SECURITY_HEADERS).end('Not found');
    return;
  }
  let file;
  try {
    file = loadFile(target);
  } catch {
    res.writeHead(500, SECURITY_HEADERS).end('Server error');
    return;
  }
  const headers = {
    ...SECURITY_HEADERS,
    'Content-Type': file.type,
    ETag: file.etag,
    // Revalidate every load: deploys take effect immediately, unchanged files cost a tiny 304.
    'Cache-Control': 'no-cache',
    Vary: 'Accept-Encoding',
  };
  if (req.headers['if-none-match'] === file.etag) {
    res.writeHead(304, headers).end();
    return;
  }
  const gzip = file.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const body = gzip ? file.gzip : file.body;
  if (gzip) headers['Content-Encoding'] = 'gzip';
  headers['Content-Length'] = body.length;
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}

// ---------- Moderator API (/admin/api/...) ----------
function sendJson(res, status, data) {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
const adminFailures = new Map(); // ip -> { count, until }
function isAdmin(req, ip) {
  const f = adminFailures.get(ip);
  if (f && f.until > Date.now()) return false;
  const header = req.headers.authorization || '';
  const given = Buffer.from(header.startsWith('Bearer ') ? header.slice(7) : '');
  const want = Buffer.from(ADMIN_TOKEN);
  const ok = ADMIN_TOKEN.length >= 16 && given.length === want.length && crypto.timingSafeEqual(given, want);
  if (!ok) {
    const n = (f?.count || 0) + 1;
    // After 5 wrong passwords, lock this address out for 10 minutes.
    adminFailures.set(ip, { count: n, until: n >= 5 ? Date.now() + 10 * 60 * 1000 : 0 });
  } else {
    adminFailures.delete(ip);
  }
  return ok;
}
function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 10000) req.destroy();
    });
    req.on('end', () => {
      try { resolve(JSON.parse(data || '{}')); } catch { resolve(null); }
    });
    req.on('error', () => resolve(null));
  });
}
async function handleAdmin(req, res, pathname) {
  if (ADMIN_TOKEN.length < 16) return sendJson(res, 404, { error: 'Admin is disabled. Set ADMIN_TOKEN.' });
  if (!isAdmin(req, clientIp(req))) return sendJson(res, 401, { error: 'Wrong admin password.' });
  const action = pathname.slice('/admin/api/'.length);
  if (req.method === 'GET') {
    if (action === 'players') return sendJson(res, 200, game.listPlayers());
    if (action === 'reports') return sendJson(res, 200, game.mod.recentReports());
    if (action === 'bans') return sendJson(res, 200, game.mod.bans);
    return sendJson(res, 404, { error: 'Unknown action' });
  }
  const body = await readBody(req);
  if (!body || typeof body !== 'object') return sendJson(res, 400, { error: 'Bad JSON' });
  const str = (v) => (typeof v === 'string' && v.length <= 200 ? v : undefined);
  switch (action) {
    case 'ban': return sendJson(res, 200, { ok: game.banPlayer({ id: str(body.id), token: str(body.token), ip: str(body.ip), byIp: body.byIp === true }) });
    case 'unban': game.mod.unban({ token: str(body.token), ip: str(body.ip) }); return sendJson(res, 200, { ok: true });
    case 'kick': return sendJson(res, 200, { ok: game.kickPlayer(str(body.id)) });
    case 'announce': game.announce(str(body.text) || ''); return sendJson(res, 200, { ok: true });
    case 'coins': return sendJson(res, 200, { ok: game.giveCoinsTo(str(body.id), body.amount) });
    default: return sendJson(res, 404, { error: 'Unknown action' });
  }
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/admin/api/')) {
    if (req.method !== 'GET' && req.method !== 'POST') return res.writeHead(405, SECURITY_HEADERS).end();
    const pathname = req.url.split('?')[0];
    handleAdmin(req, res, pathname).catch((err) => {
      console.error('Admin error:', err);
      if (!res.headersSent) sendJson(res, 500, { error: 'Server error' });
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, SECURITY_HEADERS).end();
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    return res.writeHead(400, SECURITY_HEADERS).end('Bad request');
  }
  if (pathname.includes('\0')) return res.writeHead(400, SECURITY_HEADERS).end('Bad request');
  if (pathname === '/health') {
    res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ ok: true, players: game.playerCount, uptime: Math.round(process.uptime()) }));
  }
  if (pathname.startsWith('/vendor/three/')) {
    return serveStatic(req, res, THREE_DIR, pathname.slice('/vendor/three/'.length));
  }
  if (pathname === '/favicon.ico') return serveStatic(req, res, CLIENT_DIR, '/icons/icon-192.png');
  serveStatic(req, res, CLIENT_DIR, pathname);
});

// ---------- WebSocket upgrades ----------
// Behind a hosting proxy (Railway, Render, Fly, Caddy, nginx) the real player address is the last
// entry the proxy appended to X-Forwarded-For.
function clientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff) {
    const parts = xff.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return req.socket.remoteAddress || 'unknown';
}
const connectionsPerIp = new Map();

server.on('upgrade', (req, socket) => {
  socket.on('error', () => socket.destroy());
  const reject = (status) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
  let pathname;
  try {
    pathname = new URL(req.url, 'http://localhost').pathname;
  } catch {
    return reject('400 Bad Request');
  }
  const origin = req.headers.origin;
  if (pathname !== '/ws' || (ALLOWED_ORIGINS.length && !ALLOWED_ORIGINS.includes(origin))) return reject('403 Forbidden');
  const ip = clientIp(req);
  const count = connectionsPerIp.get(ip) || 0;
  if (count >= MAX_CONNECTIONS_PER_IP) return reject('429 Too Many Requests');
  const conn = acceptUpgrade(req, socket);
  if (!conn) return;
  connectionsPerIp.set(ip, count + 1);
  conn.on('close', () => {
    const n = (connectionsPerIp.get(ip) || 1) - 1;
    if (n <= 0) connectionsPerIp.delete(ip);
    else connectionsPerIp.set(ip, n);
  });
  game.addConnection(conn, ip);
});

server.on('clientError', (err, socket) => {
  if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
  else socket.destroy();
});
server.keepAliveTimeout = 65000; // longer than typical proxy idle timeouts
server.headersTimeout = 66000;

server.listen(PORT, HOST, () => {
  console.log(`Bharat Explorer server running at http://localhost:${PORT} (data in ${DATA_DIR})`);
});

// ---------- Shutdown and crash safety ----------
let stopping = false;
function shutdown(code) {
  if (stopping) return;
  stopping = true;
  console.log('Shutting down, saving player progress...');
  game.stop(); // writes profiles and leaderboards to disk
  server.close();
  setTimeout(() => process.exit(code), 300);
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => shutdown(0));
process.on('uncaughtException', (err) => {
  console.error('Uncaught error:', err);
  shutdown(1); // save progress, then exit so the host restarts a clean process
});
process.on('unhandledRejection', (err) => console.error('Unhandled promise rejection:', err));
