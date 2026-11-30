// HTTP server for the web client + WebSocket endpoint at /ws for multiplayer.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { acceptUpgrade } from './ws.js';
import { Game } from './game.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLIENT_DIR = path.join(ROOT, 'client');
const THREE_DIR = path.join(ROOT, 'node_modules', 'three', 'build');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

if (!fs.existsSync(path.join(THREE_DIR, 'three.module.js'))) {
  console.warn('three.js is not installed. Run "npm install" in the bharat-explorer folder.');
}

// Where profiles and leaderboards are saved. On hosting, point DATA_DIR at a persistent volume.
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'server', 'data');
const game = new Game({ dataDir: DATA_DIR });

function serveStatic(res, baseDir, relPath) {
  const filePath = path.resolve(baseDir, '.' + path.sep + relPath);
  if (filePath !== baseDir && !filePath.startsWith(baseDir + path.sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  fs.stat(filePath, (err, stat) => {
    if (err) return res.writeHead(404).end('Not found');
    const target = stat.isDirectory() ? path.join(filePath, 'index.html') : filePath;
    fs.stat(target, (err2) => {
      if (err2) return res.writeHead(404).end('Not found');
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(target)] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-cache',
      });
      fs.createReadStream(target).pipe(res);
    });
  });
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    return res.writeHead(400).end('Bad request');
  }
  if (pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, players: game.playerCount }));
  }
  if (pathname.startsWith('/vendor/three/')) {
    return serveStatic(res, THREE_DIR, pathname.slice('/vendor/three/'.length));
  }
  serveStatic(res, CLIENT_DIR, pathname);
});

server.on('upgrade', (req, socket) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const origin = req.headers.origin;
  if (pathname !== '/ws' || (ALLOWED_ORIGINS.length && !ALLOWED_ORIGINS.includes(origin))) {
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    return;
  }
  const conn = acceptUpgrade(req, socket);
  if (conn) game.addConnection(conn);
});

server.listen(PORT, HOST, () => {
  console.log(`Bharat Explorer server running at http://localhost:${PORT} (data in ${DATA_DIR})`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    game.stop();
    server.close();
    process.exit(0);
  });
}
