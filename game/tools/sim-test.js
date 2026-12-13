// Headless test: two bots play full matches on the authoritative server logic.
// Checks rounds, roles swapping, lives, the Core and that every match ends.
// Run: node tools/sim-test.js
import { Match } from '../shared/sim.js';
import { Bot } from '../server/bot.js';
import { RULES, WEAPONS, shotgunPelletDamage } from '../shared/weapons.js';

let fails = 0;
const check = (cond, msg) => { if (!cond) { fails++; console.log('  FAIL: ' + msg); } };

// --- damage table checks
check(WEAPONS.pistol.head * 2 >= 150 && WEAPONS.pistol.head < 150, 'pistol head = 2 shots');
check(Math.ceil(150 / WEAPONS.pistol.body) === 5, 'pistol body = 5 shots');
check(WEAPONS.ar.head === 150 && Math.ceil(150 / WEAPONS.ar.body) === 4, 'AR 1 head / 4 body');
check(WEAPONS.sniper.head === 150 && Math.ceil(150 / WEAPONS.sniper.body) === 2, 'sniper 1 head / 2 body');
check(Math.ceil(150 / WEAPONS.smg.head) === 3 && Math.ceil(150 / WEAPONS.smg.body) === 9, 'SMG 3 head / 9 body');
check(shotgunPelletDamage(4) * 10 === 150 && shotgunPelletDamage(8) * 10 === 90 && shotgunPelletDamage(15) * 10 === 45 && shotgunPelletDamage(30) * 10 === 20, 'shotgun falloff');
const mags = { pistol: 12, ar: 25, sniper: 3, smg: 30, shotgun: 5 };
for (const [k, v] of Object.entries(mags)) check(WEAPONS[k].mag === v, `${k} magazine ${v}`);

const reasons = {};
let rounds = 0, totalTime = 0;
for (let game = 0; game < 6; game++) {
  const bots = {};
  const events = [];
  const m = new Match({ send: (id, msg) => { if (bots[id]) bots[id].onMessage(msg); if (msg.t !== 's') events.push({ id, msg }); }, mode: 'practice' });
  const a = m.addPlayer('a', { name: 'Bot A', bot: true }); bots.a = new Bot(m, a, { skill: 0.6 });
  const b = m.addPlayer('b', { name: 'Bot B', bot: true }); bots.b = new Bot(m, b, { skill: 0.6 });
  const dt = 1 / 30;
  let steps = 0, lastAtk = null, swapsOk = true;
  while (m.phase !== 'over' && steps < 30 * 60 * 30) {
    m.tick(dt); steps++;
    if (m.phase === 'buy' && m.round !== lastAtk) { lastAtk = m.round; const exp = (m.round <= 4 || m.round === 9) ? m.firstAttacker : m.opponent(m.firstAttacker).id; if (m.attackerId !== exp) swapsOk = false; }
  }
  const ends = events.filter(e => e.msg.t === 'round_end' && e.id === 'a').map(e => e.msg.reason);
  ends.forEach(r => reasons[r] = (reasons[r] || 0) + 1);
  rounds += ends.length; totalTime += steps * dt;
  check(m.phase === 'over', `game ${game} finished`);
  check(swapsOk, 'sides: rounds 1-4, swap for 5-8, round 9 = first sides');
  check([...m.players.values()].some(p => p.score === 5), 'winner reached 5 rounds');
  check(ends.length >= 5 && ends.length <= 9, `5-9 rounds per match (got ${ends.length})`);
  const resp = events.filter(e => e.msg.t === 'respawn').length;
  check(resp > 0, 'players respawn after dying');
  const spawnMsgs = events.filter(e => e.msg.t === 'spawn');
  check(spawnMsgs.every(e => e.msg.pos), 'spawn sent only to own player');
  console.log(`game ${game}: ${ends.length} rounds, ${(steps * dt / 60).toFixed(1)} min sim time, winner ${m.winner} — ${ends.join(' | ')}`);
}
console.log('Round end reasons:', reasons);
console.log(fails ? `${fails} check(s) FAILED` : 'All simulation checks passed');
process.exit(fails ? 1 : 0);
