// Practice vs bot with no server: runs the same Match and Bot code in the browser
// behind an object that looks like a WebSocket.
import { Match } from '/shared/sim.js';
import { Bot } from '/server/bot.js';

const TICK = 1 / 30;

export function createLocalSocket() {
  const id = 'p1';
  let match = null, timer = null, last = 0, acc = 0;
  const bots = new Map();
  const socket = { readyState: 0, onopen: null, onmessage: null, onclose: null };
  // copy through JSON and deliver later, as a real connection would
  const deliver = (msg) => {
    const data = JSON.stringify(msg);
    setTimeout(() => { if (socket.readyState === 1 && socket.onmessage) socket.onmessage({ data }); }, 0);
  };
  const tick = () => {
    const now = performance.now();
    acc += Math.min(0.25, (now - last) / 1000); last = now;
    while (acc >= TICK) { acc -= TICK; match.tick(TICK); }
  };
  const start = (hello) => {
    match = new Match({
      mode: 'practice',
      send: (to, msg) => { const bot = bots.get(to); if (bot) bot.onMessage(msg); else if (to === id) deliver(msg); },
    });
    const name = String(hello.name || 'Player').replace(/[^\w \-]/g, '').slice(0, 16) || 'Player';
    deliver({ t: 'joined', you: id, code: 'LOCAL', mode: 'practice' });
    match.addPlayer(id, { name, loadout: hello.loadout });
    bots.set('bot', null);
    const player = match.addPlayer('bot', { name: 'Sentinel', bot: true });
    bots.set('bot', new Bot(match, player, { skill: Math.max(0, Math.min(1, Number(hello.skill ?? 0.5))) }));
    last = performance.now();
    timer = setInterval(tick, 1000 / 60);
  };
  socket.send = (raw) => {
    const m = JSON.parse(raw);
    if (!match) { if (m.t === 'hello') start(m); return; }
    if (m.t === 'ping') return deliver({ t: 'pong', ts: m.ts });
    match.handle(id, m);
  };
  socket.close = () => {
    if (socket.readyState === 3) return;
    socket.readyState = 3; clearInterval(timer);
    setTimeout(() => socket.onclose && socket.onclose(), 0);
  };
  setTimeout(() => { if (socket.readyState === 0) { socket.readyState = 1; socket.onopen && socket.onopen(); } }, 0);
  return socket;
}
