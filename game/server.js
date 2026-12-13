// VALCRUX game server: serves the main menu + game client over HTTP and runs matches over WebSocket.
// Start with:  npm start     then open  http://localhost:3000
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Match } from './shared/sim.js';
import { Bot } from './server/bot.js';
import { verifySpawns } from './tools/verify-spawns.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const TICK = 1 / 30;

// ---------------------------------------------------------------- static files
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };
const ROUTES = [
  ['/play/', path.join(__dirname, 'public')],
  ['/shared/', path.join(__dirname, 'shared')],
  ['/server/', path.join(__dirname, 'server')],
  ['/lib/three/', path.join(__dirname, 'node_modules', 'three', 'build')],
  ['/', path.join(__dirname, '..')], // the existing main menu (index.html, icon.png)
];
function serveFile(res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/play' || (url === '/' && !fs.existsSync(path.join(__dirname, '..', 'index.html')))) { res.writeHead(302, { Location: '/play/' }); res.end(); return; }
  if (url === '/health') { res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end('{"ok":true}'); return; }
  for (const [prefix, dir] of ROUTES) {
    if (!url.startsWith(prefix)) continue;
    let rel = url.slice(prefix.length) || 'index.html';
    if (prefix === '/' && rel !== 'index.html' && !/^[\w.-]+\.(png|ico|svg)$/.test(rel)) break; // only expose the menu files from the project root
    const file = path.normalize(path.join(dir, rel));
    if (!file.startsWith(dir)) break;
    return serveFile(res, file);
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found');
});

// ---------------------------------------------------------------- rooms
const rooms = new Map(); // code -> { code, match, clients: Map(id -> ws), bot }
let nextClient = 1;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode() {
  let c; do { c = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join(''); } while (rooms.has(c));
  return c;
}
function createRoom(mode) {
  const code = mode === 'practice' ? 'P' + newCode() : newCode();
  const room = { code, mode, clients: new Map(), bots: new Map() };
  room.match = new Match({
    mode,
    send: (id, msg) => {
      const bot = room.bots.get(id);
      if (bot) { bot.onMessage(msg); return; }
      const ws = room.clients.get(id);
      if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
    },
  });
  rooms.set(code, room);
  return room;
}
function closeRoomIfEmpty(room) {
  if (room.clients.size === 0) { rooms.delete(room.code); console.log(`room ${room.code} closed`); }
}

const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws) => {
  const id = 'p' + (nextClient++);
  let room = null;
  const reply = (m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!room) {
      if (m.t !== 'hello') return;
      const name = String(m.name || 'Player').replace(/[^\w \-]/g, '').slice(0, 16) || 'Player';
      if (m.mode === 'practice') {
        room = createRoom('practice');
        room.clients.set(id, ws);
        reply({ t: 'joined', you: id, code: room.code, mode: 'practice' });
        room.match.addPlayer(id, { name, loadout: m.loadout });
        const botId = 'bot';
        room.bots.set(botId, null);
        const bp = room.match.addPlayer(botId, { name: 'Sentinel', bot: true });
        room.bots.set(botId, new Bot(room.match, bp, { skill: Math.max(0, Math.min(1, Number(m.skill ?? 0.5))) }));
      } else if (m.mode === 'create') {
        room = createRoom('online');
        room.clients.set(id, ws);
        reply({ t: 'joined', you: id, code: room.code, mode: 'online' });
        room.match.addPlayer(id, { name, loadout: m.loadout });
      } else if (m.mode === 'join') {
        const code = String(m.code || '').toUpperCase().trim();
        const r = rooms.get(code);
        if (!r || r.mode !== 'online') return reply({ t: 'error', text: `No room with code ${code}` });
        if (r.match.players.size >= 2) return reply({ t: 'error', text: 'That room is full' });
        room = r;
        room.clients.set(id, ws);
        reply({ t: 'joined', you: id, code: room.code, mode: 'online' });
        room.match.addPlayer(id, { name, loadout: m.loadout });
      }
      if (room) console.log(`${name} (${id}) -> room ${room.code} [${room.mode}]`);
      return;
    }
    if (m.t === 'ping') return reply({ t: 'pong', ts: m.ts });
    room.match.handle(id, m);
  });
  ws.on('close', () => {
    if (!room) return;
    room.clients.delete(id);
    room.match.removePlayer(id);
    closeRoomIfEmpty(room);
  });
});

// ---------------------------------------------------------------- tick loop (fixed 30 Hz)
let last = performance.now(), acc = 0;
setInterval(() => {
  const now = performance.now();
  acc += Math.min(0.25, (now - last) / 1000); last = now;
  while (acc >= TICK) { acc -= TICK; for (const r of rooms.values()) r.match.tick(TICK); }
}, 1000 / 60);

// ---------------------------------------------------------------- start
const check = verifySpawns();
console.log(`Spawn line-of-sight check: ${check.ok ? 'OK' : 'FAILED'} (${check.rays} raycasts)`);
if (!check.ok) console.log(check.problems.slice(0, 10).join('\n'));

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`\nPort ${PORT} is already in use. Is the game server already running in another window?\n`);
  else console.error(e);
  process.exit(1);
});
server.listen(PORT, () => {
  const lan = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
  console.log('\n  VALCRUX server running');
  console.log(`  Main menu:  http://localhost:${PORT}/`);
  console.log(`  Game:       http://localhost:${PORT}/play/`);
  lan.forEach(ip => console.log(`  On your network: http://${ip}:${PORT}/`));
  console.log('  Press Ctrl+C to stop.\n');
});
