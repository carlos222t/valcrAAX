// VALCRUX — authoritative match simulation. Runs on the Node server for BOTH online and practice.
// The server decides every hit, all damage, health, lives and the Core (objective) state.
import { BOXES, randomWalkablePoint, SPAWNS, SETUP_LIMIT, PLAYER, SITES, siteAt, rayBox, raySphere, raycastWorld, lineBlocked, positionFree,
  hitboxes, eyePos, bodyPoints, dirFromYawPitch, BOUNDS } from './map.js';
import { WEAPONS, PRIMARIES, ABILITIES, ABILITY_RECHARGE, RULES, KNIFE_SPEED, spreadFor, shotgunPelletDamage } from './weapons.js';

const DEG = Math.PI / 180;
const v3 = (a) => [a[0], a[1], a[2]];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const r2 = (n) => Math.round(n * 100) / 100;
const rp = (p) => [r2(p[0]), r2(p[1]), r2(p[2])];

function segIntersect2D(p1, p2, p3, p4) {
  const d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0]);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d;
  const u = ((p3[0] - p1[0]) * (p2[1] - p1[1]) - (p3[1] - p1[1]) * (p2[0] - p1[0])) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}
// distance between a ray (o,d,len) and a segment a-b (approx by sampling closest points analytically)
function raySegDist(o, d, len, a, b) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [o[0] - a[0], o[1] - a[1], o[2] - a[2]];
  const A = 1, B = d[0] * u[0] + d[1] * u[1] + d[2] * u[2], C = u[0] * u[0] + u[1] * u[1] + u[2] * u[2];
  const D = d[0] * w[0] + d[1] * w[1] + d[2] * w[2], E = u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
  const den = A * C - B * B;
  let s = den > 1e-9 ? (B * E - C * D) / den : 0, t = den > 1e-9 ? (A * E - B * D) / den : E / C;
  s = Math.max(0, Math.min(len, s)); t = Math.max(0, Math.min(1, t));
  const p = [o[0] + d[0] * s - (a[0] + u[0] * t), o[1] + d[1] * s - (a[1] + u[1] * t), o[2] + d[2] * s - (a[2] + u[2] * t)];
  return { dist: Math.hypot(p[0], p[1], p[2]), s };
}

export class Match {
  constructor({ send, mode = 'online', rng = Math.random, log = () => {} }) {
    this.send = send;           // (playerId, msg) => void
    this.mode = mode;
    this.rng = rng;
    this.log = log;
    this.players = new Map();
    this.now = 0;
    this.phase = 'waiting';
    this.phaseEnd = 0;
    this.round = 0;
    this.attackerId = null;
    this.smokes = []; this.cans = []; this.orbs = []; this.trips = []; this.darts = [];
    this.core = null;
    this.nextId = 1;
    this.winner = null;
    this.lastRoundResult = null;
    this.stateTimer = 0;
  }

  // ------------------------------------------------------------ players
  addPlayer(id, { name = 'Player', loadout = null, bot = false } = {}) {
    const p = {
      id, name: String(name).slice(0, 16) || 'Player', bot, loadout,
      pos: [0, 0, 0], vel: [0, 0, 0], onGround: true, crouch: false, walk: false, yaw: 0, pitch: 0,
      hp: RULES.hp, alive: false, lives: RULES.lives, score: 0, role: null,
      respawnAt: 0, respawnMode: null, postLifeUsed: false, out: false, deathPos: null, respawns: 0,
      primary: null, weapon: 'pistol', mag: { pistol: WEAPONS.pistol.mag, primary: 0 },
      reloadUntil: 0, reloadTotal: 0, switchUntil: 0, lastShot: -9, shotIndex: 0,
      abilities: {}, slowedUntil: 0, revealedUntil: 0, flashedUntil: 0, scoped: false, using: false,
      footTimer: 0, lastInputAt: 0, prevPos: [0, 0, 0], visCache: new Map(), rematch: false,
      stats: { kills: 0, deaths: 0, headshots: 0, damage: 0 },
    };
    this.players.set(id, p);
    if (this.players.size === 2 && this.phase === 'waiting') this.startMatch();
    return p;
  }
  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    if (this.phase !== 'over' && this.phase !== 'waiting') {
      const other = this.opponent(id);
      if (other) { this.phase = 'over'; this.winner = other.id; this.send(other.id, { t: 'match_end', winner: other.id, reason: 'Opponent left the match' }); }
    }
  }
  opponent(id) { for (const [k, p] of this.players) if (k !== id) return p; return null; }
  others() { return [...this.players.values()]; }

  // ------------------------------------------------------------ match flow
  startMatch() {
    this.round = 0; this.winner = null;
    for (const p of this.players.values()) { p.lives = RULES.lives; p.score = 0; p.primary = null; p.rematch = false; p.stats = { kills: 0, deaths: 0, headshots: 0, damage: 0 }; }
    const ids = [...this.players.keys()];
    this.firstAttacker = ids[Math.floor(this.rng() * 2)];
    this.attackerId = this.firstAttacker;
    this.broadcast({ t: 'match_start', players: this.others().map(p => ({ id: p.id, name: p.name })) });
    this.startRound();
  }

  startRound() {
    this.round++;
    // rounds 1-4: first sides; rounds 5-8: swapped; round 9 (4-4): sudden death on the first sides
    const r = this.round, first = this.firstAttacker;
    this.attackerId = (r <= RULES.halfRounds || r > RULES.halfRounds * 2) ? first : this.opponent(first).id;
    this.smokes = []; this.cans = []; this.orbs = []; this.trips = []; this.darts = [];
    this.core = { state: 'carried', pos: null, plant: 0, defuse: 0, checkpoint: 0, explodeAt: 0 };
    for (const p of this.players.values()) {
      p.role = p.id === this.attackerId ? 'atk' : 'def';
      const list = SPAWNS[p.role];
      const s = list[Math.floor(this.rng() * list.length)];
      p.pos = [s.x, 0, s.z]; p.prevPos = v3(p.pos); p.vel = [0, 0, 0]; p.yaw = s.yaw; p.pitch = 0;
      p.hp = RULES.hp; p.alive = true; p.crouch = false; p.onGround = true; p.using = false; p.scoped = false;
      p.mag = { pistol: WEAPONS.pistol.mag, primary: p.primary ? WEAPONS[p.primary].mag : 0 };
      p.weapon = p.primary || 'pistol'; p.reloadUntil = 0; p.switchUntil = 0; p.shotIndex = 0;
      p.abRecharge = { smoke: [], flash: [], trip: [], dart: [] };
      p.abilities = { smoke: ABILITIES.smoke.uses, flash: ABILITIES.flash.uses, trip: ABILITIES.trip.uses, dart: ABILITIES.dart.uses };
      p.slowedUntil = 0; p.revealedUntil = 0; p.flashedUntil = 0; p.visCache.clear();
      p.report = { dealt: { head: { hits: 0, dmg: 0 }, body: { hits: 0, dmg: 0 }, legs: { hits: 0, dmg: 0 } }, taken: { head: { hits: 0, dmg: 0 }, body: { hits: 0, dmg: 0 }, legs: { hits: 0, dmg: 0 } } }; p.lastKill = null;
      p.respawnAt = 0; p.respawnMode = null; p.postLifeUsed = false; p.out = false; p.deathPos = null;
      // only YOU learn where you spawned
      this.send(p.id, { t: 'spawn', pos: p.pos, yaw: p.yaw, role: p.role, round: this.round });
    }
    this.phase = 'buy';
    this.phaseEnd = this.now + RULES.buyTime;
    this.broadcast({ t: 'round_start', round: this.round, attacker: this.attackerId, buyTime: RULES.buyTime, swapped: this.round === RULES.halfRounds + 1, sudden: this.round === RULES.halfRounds * 2 + 1 });
  }

  endRound(winnerId, reason) {
    if (this.phase !== 'live' && this.phase !== 'buy') return;
    const loser = this.opponent(winnerId), winner = this.players.get(winnerId);
    if (winner) winner.score++;
    for (const p of this.players.values()) p.using = false;
    this.lastRoundResult = { winner: winnerId, reason };
    for (const p of this.players.values()) if (p.lastKill) this.send(p.id, { t: 'round_report', ...p.lastKill, opName: this.opponent(p.id) ? this.opponent(p.id).name : 'Opponent' });
    this.broadcast({ t: 'round_end', winner: winnerId, reason, scores: Object.fromEntries(this.others().map(p => [p.id, p.score])), next: RULES.roundEndTime });
    if (winner && winner.score >= RULES.winScore) {
      this.phase = 'over'; this.winner = winnerId;
      this.broadcast({ t: 'match_end', winner: winnerId, reason: `First to ${RULES.winScore} rounds (${winner.score}–${loser ? loser.score : 0})`, stats: Object.fromEntries(this.others().map(p => [p.id, { name: p.name, ...p.stats }])) });
    } else {
      this.phase = 'post'; this.phaseEnd = this.now + RULES.roundEndTime;
    }
  }

  broadcast(msg) { for (const id of this.players.keys()) this.send(id, msg); }
  sfx(kind, pos, extra = {}, only = null) {
    const msg = { t: 'sfx', k: kind, p: pos ? rp(pos) : null, ...extra };
    for (const id of this.players.keys()) if (!only || only === id) this.send(id, msg);
  }

  // ------------------------------------------------------------ input handling
  handle(id, m) {
    const p = this.players.get(id);
    if (!p || !m || typeof m !== 'object') return;
    switch (m.t) {
      case 'in': return this.onInput(p, m);
      case 'fire': return this.onFire(p, m);
      case 'reload': return this.onReload(p);
      case 'switch': return this.onSwitch(p, m.slot);
      case 'buy': return this.onBuy(p, m.w);
      case 'use': p.using = !!m.on; return;
      case 'ab': return this.onAbility(p, m);
      case 'rematch':
        if (this.phase === 'over') { p.rematch = true; const o = this.opponent(id); if (o && (o.rematch || o.bot)) this.startMatch(); }
        return;
    }
  }

  canAct(p) { return p.alive && (this.phase === 'live' || this.phase === 'buy'); }
  maxSpeed(p) { return PLAYER.runSpeed * (p.weapon === 'knife' || this.now < (p.knifeGrace || 0) ? KNIFE_SPEED : 1) * (this.now < p.slowedUntil ? 0.45 : 1); }

  onInput(p, m) {
    if (!Array.isArray(m.p) || m.p.length !== 3 || !m.p.every(Number.isFinite)) return;
    if (Number.isFinite(m.y)) p.yaw = m.y;
    if (Number.isFinite(m.x)) p.pitch = Math.max(-1.55, Math.min(1.55, m.x));
    p.scoped = !!m.sc;
    if (!(this.canAct(p) || (p.alive && this.phase === 'post'))) return; // you can walk around in the few seconds after a round ends
    const dt = Math.max(0.016, Math.min(0.5, this.now - p.lastInputAt));
    p.lastInputAt = this.now;
    const np = m.p;
    const horiz = Math.hypot(np[0] - p.pos[0], np[2] - p.pos[2]);
    const allowed = this.maxSpeed(p) * dt * 1.35 + 0.35;
    const limit = this.phase === 'buy' ? SETUP_LIMIT[p.role] : null;
    let ok = horiz <= allowed && np[1] >= -0.01 && np[1] < 4 && positionFree(np[0], np[1] + 0.02, np[2], m.c ? PLAYER.crouchHeight : PLAYER.height, PLAYER.radius - 0.05);
    if (limit && ((limit.minZ !== undefined && np[2] < limit.minZ - 0.1) || (limit.maxZ !== undefined && np[2] > limit.maxZ + 0.1))) ok = false;
    if (!ok) { this.send(p.id, { t: 'correct', pos: rp(p.pos) }); return; }
    p.prevPos = v3(p.pos);
    p.pos = [np[0], np[1], np[2]];
    if (Array.isArray(m.v)) p.vel = [+m.v[0] || 0, +m.v[1] || 0, +m.v[2] || 0];
    p.onGround = !!m.g; p.crouch = !!m.c; p.walk = !!m.w;
    this.afterMove(p, dt);
  }

  // shared post-move logic (also used by the bot): footsteps + tripwires
  afterMove(p, dt) {
    const speed = Math.hypot(p.vel[0], p.vel[2]);
    if (p.onGround && speed > 2.9 && !p.walk && !p.crouch) {
      p.footTimer -= dt;
      if (p.footTimer <= 0) {
        p.footTimer = 0.34;
        const o = this.opponent(p.id);
        // footsteps only carry to a nearby opponent
        if (o && o.alive && Math.hypot(o.pos[0] - p.pos[0], o.pos[2] - p.pos[2]) < 16) this.send(o.id, { t: 'sfx', k: 'step', p: rp(p.pos) });
      }
    } else p.footTimer = Math.min(p.footTimer, 0.1);
    // tripwires (enemy's)
    for (const w of this.trips) {
      if (w.owner === p.id || !p.alive) continue;
      if (p.pos[1] > w.a[1] + 0.25) continue; // jumped over it
      if (segIntersect2D([p.prevPos[0], p.prevPos[2]], [p.pos[0], p.pos[2]], [w.a[0], w.a[2]], [w.b[0], w.b[2]])) {
        w.dead = true;
        p.slowedUntil = this.now + ABILITIES.trip.slow;
        p.revealedUntil = Math.max(p.revealedUntil, this.now + ABILITIES.trip.reveal);
        this.sfx('trip_trigger', p.pos);
        this.send(p.id, { t: 'slowed', dur: ABILITIES.trip.slow });
        this.send(w.owner, { t: 'notice', text: 'SNARE LINE TRIGGERED — ENEMY REVEALED' });
      }
    }
    this.trips = this.trips.filter(w => !w.dead);
  }

  onBuy(p, w) {
    if (this.phase !== 'buy' || !PRIMARIES.includes(w)) return;
    p.primary = w; p.mag.primary = WEAPONS[w].mag; p.weapon = w; p.reloadUntil = 0;
    this.send(p.id, { t: 'bought', w });
  }

  onSwitch(p, slot) {
    if (!p.alive) return;
    const w = slot === 'primary' ? p.primary : slot === 'knife' ? 'knife' : 'pistol';
    if (!w || w === p.weapon) return;
    if (p.weapon === 'knife') p.knifeGrace = this.now + 0.6; // still moving at knife speed for a moment
    p.weapon = w; p.reloadUntil = 0; p.switchUntil = this.now + 0.35; p.shotIndex = 0; // switching cancels a reload
  }

  onReload(p) {
    if (!p.alive || this.now < p.reloadUntil) return;
    const W = WEAPONS[p.weapon], slot = p.weapon === 'pistol' ? 'pistol' : 'primary';
    if (W.melee || p.mag[slot] >= W.mag) return;
    p.reloadTotal = p.mag[slot] === 0 ? W.reloadEmpty : W.reload;
    p.reloadUntil = this.now + p.reloadTotal;
    p.reloadWeapon = p.weapon;
    this.sfx('reload', p.pos, { w: p.weapon, empty: p.mag[slot] === 0, by: p.id }, p.id);
  }

  onFire(p, m) {
    if (!p.alive || this.phase !== 'live') return;
    if (p.using) return; // no shooting or slashing while planting / defusing
    if (this.now < p.reloadUntil || this.now < p.switchUntil) return;
    const W = WEAPONS[p.weapon], slot = p.weapon === 'pistol' ? 'pistol' : 'primary';
    if (W.melee) return this.onMelee(p, m, W);
    if (this.now - p.lastShot < W.interval * 0.85) return;
    if (p.mag[slot] <= 0) return;
    p.mag[slot]--;
    const gap = this.now - p.lastShot;
    if (gap > Math.max(0.32, W.interval * 2.2)) p.shotIndex = 0;
    p.lastShot = this.now;
    const idx = Math.min(p.shotIndex, W.pattern.length - 1);
    p.shotIndex++;
    const yaw = Number.isFinite(m.y) ? m.y : p.yaw, pitch = Number.isFinite(m.x) ? Math.max(-1.55, Math.min(1.55, m.x)) : p.pitch;
    const [pyaw, ppitch] = W.pattern[idx];
    const scoped = !!m.sc;
    let spread = spreadFor(W, { ...p, scoped });
    if (scoped && W.id !== 'sniper') spread *= 0.75;
    const eye = eyePos(p.pos, p.crouch);
    const rays = W.pellets || 1;
    const results = [];
    let totalDmg = 0, anyHead = false, victim = null; const parts = {};
    for (let i = 0; i < rays; i++) {
      let ry = yaw - pyaw * DEG, rx = pitch + ppitch * DEG;
      const a = this.rng() * Math.PI * 2, rr = Math.sqrt(this.rng()) * spread * DEG;
      ry += Math.cos(a) * rr; rx += Math.sin(a) * rr;
      if (W.pellets) { const a2 = this.rng() * Math.PI * 2, r3 = Math.sqrt(this.rng()) * W.pelletSpread * DEG; ry += Math.cos(a2) * r3; rx += Math.sin(a2) * r3; }
      const d = dirFromYawPitch(ry, rx);
      const res = this.traceShot(p, eye, d, W);
      results.push(res);
      if (res.victim) { victim = res.victim; totalDmg += res.dmg; anyHead = anyHead || res.head; const pt = this.partOf(res.victim, res.end, res.head); parts[pt] = parts[pt] || { hits: 0, dmg: 0 }; parts[pt].hits++; parts[pt].dmg += res.dmg; }
    }
    const shotMsg = { t: 'shot', by: p.id, w: W.id, o: rp(eye), e: results.map(r => rp(r.end)), hit: results.map(r => r.kind) };
    for (const o of this.players.values()) {
      if (o.id === p.id) { this.send(o.id, shotMsg); continue; }
      const audible = !W.silenced || dist(o.pos, p.pos) < 16;
      if (this.visibleTo(o, p) || audible) this.send(o.id, { ...shotMsg, vis: this.visibleTo(o, p), aud: audible });
    }
    if (victim && totalDmg > 0) this.applyDamage(p, victim, Math.round(totalDmg), anyHead, W.id, parts);
  }

  onMelee(p, m, W) {
    const heavy = !!m.heavy;
    if (this.now < (p.nextMelee || 0)) return;
    p.nextMelee = this.now + (heavy ? W.heavyInterval : W.interval) * 0.9;
    const yaw = Number.isFinite(m.y) ? m.y : p.yaw, pitch = Number.isFinite(m.x) ? Math.max(-1.55, Math.min(1.55, m.x)) : p.pitch;
    const eye = eyePos(p.pos, p.crouch), d = dirFromYawPitch(yaw, pitch);
    let best = raycastWorld(eye, d, W.range), kind = best.hit ? 'wall' : 'none', victim = null, head = false;
    for (const o of this.players.values()) {
      if (o.id === p.id || !o.alive) continue;
      // a little forgiving: test the ray and two slightly offset rays
      for (const off of [0, 0.12, -0.12]) {
        const dd = dirFromYawPitch(yaw + off, pitch), hb = hitboxes(o.pos, o.crouch);
        const th = rayBox(eye, dd, hb.head, best.t), tb = rayBox(eye, dd, hb.body, best.t);
        if (th && th.t <= best.t) { best = { t: th.t, hit: true }; kind = 'head'; victim = o; head = true; break; }
        if (tb && tb.t < best.t) { best = { t: tb.t, hit: true }; kind = 'body'; victim = o; head = false; break; }
      }
    }
    const end = [eye[0] + d[0] * best.t, eye[1] + d[1] * best.t, eye[2] + d[2] * best.t];
    const msg = { t: 'shot', by: p.id, w: 'knife', heavy, o: rp(eye), e: [rp(end)], hit: [kind] };
    for (const o of this.players.values()) this.send(o.id, o.id === p.id ? msg : { ...msg, vis: this.visibleTo(o, p), aud: dist(o.pos, p.pos) < 12 });
    if (victim) { const dmg = heavy ? (head ? W.heavyHead : W.heavyBody) : (head ? W.head : W.body); this.applyDamage(p, victim, dmg, head, 'knife', { [this.partOf(victim, end, head)]: { hits: 1, dmg } }); }
  }

  traceShot(shooter, eye, d, W) {
    const maxT = 200;
    let best = raycastWorld(eye, d, maxT), kind = best.hit ? 'wall' : 'none', victim = null, head = false, target = null;
    // enemy hitboxes
    for (const o of this.players.values()) {
      if (o.id === shooter.id || !o.alive) continue;
      const hb = hitboxes(o.pos, o.crouch);
      const th = rayBox(eye, d, hb.head, best.t), tb = rayBox(eye, d, hb.body, best.t);
      if (th && th.t <= best.t && (!tb || th.t <= tb.t + 0.05)) { best = { t: th.t, hit: true }; kind = 'head'; victim = o; head = true; }
      else if (tb && tb.t < best.t) { best = { t: tb.t, hit: true }; kind = 'body'; victim = o; head = false; }
    }
    // gadgets: tripwires and darts can be shot
    for (const w of this.trips) {
      const r = raySegDist(eye, d, best.t, w.a, w.b);
      if (r.dist < 0.14 && r.s < best.t) { best = { t: r.s, hit: true }; kind = 'gadget'; target = w; victim = null; }
    }
    for (const dt of this.darts) {
      const t = raySphere(eye, d, dt.pos, 0.28, best.t);
      if (t !== null && t < best.t) { best = { t, hit: true }; kind = 'gadget'; target = dt; victim = null; }
    }
    if (target) { target.dead = true; this.sfx('gadget_break', target.pos || target.a); }
    const end = [eye[0] + d[0] * best.t, eye[1] + d[1] * best.t, eye[2] + d[2] * best.t];
    let dmg = 0;
    if (victim) dmg = W.pellets ? shotgunPelletDamage(best.t) : head ? W.head : W.body;
    this.trips = this.trips.filter(w => !w.dead); this.darts = this.darts.filter(x => !x.dead);
    return { end, kind, victim, head, dmg };
  }

  // where on the body a hit landed (for the after-round damage report)
  partOf(victim, point, head) {
    if (head) return 'head';
    return point[1] - victim.pos[1] < (victim.crouch ? 0.5 : 0.8) ? 'legs' : 'body';
  }
  applyDamage(attacker, victim, dmg, head, weapon, parts = null) {
    if (!victim.alive) return;
    const dealt = Math.min(victim.hp, dmg);
    if (parts && attacker.report && victim.report) {
      const k = dmg > 0 ? dealt / dmg : 0; // only count damage that actually landed on remaining health
      for (const [pt, v] of Object.entries(parts)) for (const r of [attacker.report.dealt[pt], victim.report.taken[pt]]) { r.hits += v.hits; r.dmg += Math.round(v.dmg * k); }
    }
    victim.hp -= dmg;
    attacker.stats.damage += dealt;
    const killed = victim.hp <= 0;
    this.send(attacker.id, { t: 'hit', dmg: dealt, head, kill: killed });
    this.send(victim.id, { t: 'hurt', dmg: dealt, head, from: rp(attacker.pos) });
    if (victim.bot) victim.lastHurtFrom = v3(attacker.pos);
    if (killed) {
      victim.hp = 0; victim.alive = false; victim.using = false;
      attacker.stats.kills++; victim.stats.deaths++; if (head) attacker.stats.headshots++;
      this.broadcast({ t: 'kill', killer: attacker.id, victim: victim.id, w: weapon, head, kn: attacker.name, vn: victim.name, pos: rp(victim.pos) });
      this.onDeath(victim);
    }
  }

  // Before the plant everyone respawns in their spawn. After the plant each player has ONE extra life,
  // respawning near where they died (out of the enemy's sight). Used it and died again: out for the round.
  // the damage report only covers the fight that ended in the latest kill: freeze it, then start counting fresh
  newReport() { return { dealt: { head: { hits: 0, dmg: 0 }, body: { hits: 0, dmg: 0 }, legs: { hits: 0, dmg: 0 } }, taken: { head: { hits: 0, dmg: 0 }, body: { hits: 0, dmg: 0 }, legs: { hits: 0, dmg: 0 } } }; }
  snapshotKill() {
    for (const p of this.players.values()) if (p.report) { p.lastKill = p.report; p.report = this.newReport(); }
  }
  onDeath(v) {
    this.snapshotKill();
    v.deathPos = [...v.pos];
    if (this.core.state === 'planted') {
      if (!v.postLifeUsed) { v.postLifeUsed = true; v.respawnAt = this.now + RULES.respawnDelay; v.respawnMode = 'near'; }
      else { v.out = true; v.respawnAt = 0; }
    } else { v.respawnAt = this.now + RULES.respawnDelay; v.respawnMode = 'base'; }
    this.send(v.id, { t: 'death', resp: v.respawnAt ? RULES.respawnDelay : 0, out: v.out });
    this.checkRoundOver();
  }
  checkRoundOver() {
    if (this.phase !== 'live') return;
    const atk = this.players.get(this.attackerId), def = this.opponent(this.attackerId);
    if (!atk || !def) return;
    // defender out after the plant -> attacker wins; attacker out -> the defender must still defuse
    if (this.core.state === 'planted' && def.out) this.endRound(atk.id, 'Defender eliminated');
  }
  enemySees(enemy, pos) {
    if (!enemy || !enemy.alive) return false;
    const eye = eyePos(enemy.pos, enemy.crouch);
    return bodyPoints(pos, false).some(pt => !lineBlocked(eye, pt));
  }
  pickBaseSpawn(p) {
    const e = this.opponent(p.id);
    const safe = (s) => !e || !e.alive || (Math.hypot(e.pos[0] - s.x, e.pos[2] - s.z) > 12 && !this.enemySees(e, [s.x, 0, s.z]));
    const other = p.role === 'atk' ? 'def' : 'atk';
    let list = SPAWNS[p.role].filter(safe);
    if (!list.length) list = SPAWNS[other].filter(safe); // enemy is in your spawn: use the other spawn
    if (!list.length) list = SPAWNS[p.role];
    const s = list[Math.floor(this.rng() * list.length)];
    return { pos: [s.x, 0, s.z], yaw: list === SPAWNS[other] || SPAWNS[other].includes(s) ? s.yaw + Math.PI : s.yaw };
  }
  pickNearSpawn(p) {
    const e = this.opponent(p.id), core = this.core.pos, from = p.deathPos || p.pos;
    for (const [lo, hi] of [[8, 18], [6, 26], [4, 40]]) {
      const cands = [];
      for (let i = 0; i < 500 && cands.length < 24; i++) {
        const pt = randomWalkablePoint(this.rng);
        const d = Math.hypot(pt[0] - from[0], pt[2] - from[2]);
        if (d < lo || d > hi) continue;
        if (core && p.role === 'def' && Math.hypot(pt[0] - core[0], pt[2] - core[2]) > 22) continue; // close enough to defuse
        if (e && e.alive && (Math.hypot(pt[0] - e.pos[0], pt[2] - e.pos[2]) < 10 || this.enemySees(e, pt))) continue; // hidden from the enemy
        if (!positionFree(pt[0], 0.02, pt[2])) continue;
        cands.push(pt);
      }
      if (cands.length) {
        const pt = cands[Math.floor(this.rng() * cands.length)], look = core || from;
        return { pos: pt, yaw: Math.atan2(-(look[0] - pt[0]), -(look[2] - pt[2])) };
      }
    }
    return this.pickBaseSpawn(p);
  }
  respawn(p) {
    const s = p.respawnMode === 'near' ? this.pickNearSpawn(p) : this.pickBaseSpawn(p);
    p.pos = [...s.pos]; p.prevPos = [...s.pos]; p.vel = [0, 0, 0]; p.yaw = s.yaw; p.pitch = 0;
    p.hp = RULES.hp; p.alive = true; p.crouch = false; p.using = false; p.respawnAt = 0; p.respawns++;
    p.mag = { pistol: WEAPONS.pistol.mag, primary: p.primary ? WEAPONS[p.primary].mag : 0 };
    p.reloadUntil = 0; p.switchUntil = 0; p.shotIndex = 0; p.visCache.clear(); p.lastInputAt = this.now;
    this.send(p.id, { t: 'respawn', pos: rp(p.pos), yaw: p.yaw, extra: this.core.state === 'planted' && !p.postLifeUsed });
  }

  // ------------------------------------------------------------ abilities
  onAbility(p, m) {
    if (!p.alive || this.phase !== 'live') return; // nothing can be fired or thrown before the round goes live
    const k = m.k, A = ABILITIES[k];
    if (!A || !(p.abilities[k] > 0)) return;
    const deny = (why) => this.send(p.id, { t: 'deny', k, why });
    if (k === 'smoke' && Number.isFinite(m.y)) { // thrown canister: arcs, bounces, then pops into smoke where it lands
      const pitch = Number.isFinite(m.x) ? Math.max(-1.2, Math.min(1.2, m.x)) : p.pitch;
      const d = dirFromYawPitch(m.y, Math.min(1.2, pitch + 0.18));
      const eye = eyePos(p.pos, p.crouch);
      p.abilities.smoke--;
      this.cans.push({ id: this.nextId++, owner: p.id, pos: eye.map((c, i) => c + d[i] * 0.5), vel: d.map(c => c * 22), pop: this.now + 2.6, rest: 0 });
      this.sfx('flash_throw', p.pos);
    } else if (k === 'smoke') {
      const x = +m.x, z = +m.z;
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      if (Math.hypot(x - p.pos[0], z - p.pos[2]) > A.range + 0.5) return deny('Out of range');
      if (x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ) return deny('Out of bounds');
      p.abilities.smoke--;
      const s = { id: this.nextId++, owner: p.id, pos: [x, A.radius * 0.55, z], radius: A.radius, until: this.now + A.duration };
      this.smokes.push(s);
      this.sfx('smoke', s.pos);
    } else if (k === 'flash') {
      const curve = m.c < 0 ? -1 : 1;
      const yaw = Number.isFinite(m.y) ? m.y : p.yaw, pitch = Number.isFinite(m.x) ? m.x : p.pitch;
      const d = dirFromYawPitch(yaw, Math.max(-0.6, Math.min(0.9, pitch + 0.08)));
      const eye = eyePos(p.pos, p.crouch);
      p.abilities.flash--;
      this.orbs.push({ id: this.nextId++, owner: p.id, pos: [eye[0] + d[0] * 0.5, eye[1] + d[1] * 0.5, eye[2] + d[2] * 0.5], vel: d.map(c => c * A.speed), curve, pop: this.now + A.fuse });
      this.sfx('flash_throw', p.pos);
    } else if (k === 'trip') {
      const yaw = Number.isFinite(m.y) ? m.y : p.yaw;
      const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
      const fwd = [-Math.sin(yaw), 0, -Math.cos(yaw)];
      const o = [p.pos[0] + fwd[0] * 0.2, 0.4, p.pos[2] + fwd[2] * 0.2];
      const hr = raycastWorld(o, right, A.maxLen), hl = raycastWorld(o, right.map(c => -c), A.maxLen);
      if (!hr.hit || !hl.hit || hr.t + hl.t > A.maxLen) return deny('Stand in a doorway or gap (walls on both sides within 9 m)');
      p.abilities.trip--;
      const a = [o[0] - right[0] * (hl.t - 0.05), 0.4, o[2] - right[2] * (hl.t - 0.05)], b = [o[0] + right[0] * (hr.t - 0.05), 0.4, o[2] + right[2] * (hr.t - 0.05)];
      this.trips.push({ id: this.nextId++, owner: p.id, a, b, pos: [(a[0] + b[0]) / 2, 0.4, (a[2] + b[2]) / 2] });
      this.sfx('trip_place', p.pos, {}, p.id);
    } else if (k === 'dart') {
      const yaw = Number.isFinite(m.y) ? m.y : p.yaw, pitch = Number.isFinite(m.x) ? m.x : p.pitch;
      const d = dirFromYawPitch(yaw, pitch);
      const eye = eyePos(p.pos, p.crouch);
      p.abilities.dart--;
      this.darts.push({ id: this.nextId++, owner: p.id, pos: eye.map((c, i) => c + d[i] * 0.4), vel: d.map(c => c * A.speed), stuck: false, t0: 0, pulsed: 0 });
      this.sfx('dart_fire', p.pos);
    }
    if (p.abRecharge) p.abRecharge[k].push(this.now + ABILITY_RECHARGE); // the charge comes back in 15 s
    this.send(p.id, { t: 'ab_ok', k });
  }

  // ------------------------------------------------------------ visibility
  // Can `viewer` see `target` right now (walls, cover and smokes block)?
  canSee(viewer, target) {
    if (!viewer.alive || !target.alive) return false;
    const eye = eyePos(viewer.pos, viewer.crouch);
    const smokes = this.smokes;
    for (const pt of bodyPoints(target.pos, target.crouch)) if (!lineBlocked(eye, pt, smokes)) return true;
    return false;
  }
  visibleTo(viewer, target) {
    const c = viewer.visCache.get(target.id);
    if (c && c.at === this.now) return c.v;
    const v = this.canSee(viewer, target);
    viewer.visCache.set(target.id, { at: this.now, v, lastTrue: v ? this.now : (c ? c.lastTrue : -9) });
    return v;
  }

  // ------------------------------------------------------------ tick
  tick(dt) {
    this.now += dt;
    const now = this.now;
    if (this.phase === 'buy' && now >= this.phaseEnd) { this.phase = 'live'; this.phaseEnd = now + RULES.roundTime; this.broadcast({ t: 'live' }); }
    if (this.phase === 'post' && now >= this.phaseEnd) this.startRound();

    for (const p of this.players.values()) {
      if (p.reloadUntil && now >= p.reloadUntil) {
        if (p.reloadWeapon === p.weapon) { const slot = p.weapon === 'pistol' ? 'pistol' : 'primary'; p.mag[slot] = WEAPONS[p.weapon].mag; }
        p.reloadUntil = 0;
      }
      if (p.abRecharge) for (const k in p.abRecharge) { const q = p.abRecharge[k]; while (q.length && q[0] <= now) { q.shift(); p.abilities[k] = Math.min(ABILITIES[k].uses, p.abilities[k] + 1); } }
      if (!p.alive && p.respawnAt && now >= p.respawnAt && this.phase === 'live') this.respawn(p);
      if (p.bot && p.brain) p.brain.update(dt);
    }

    this.tickGadgets(dt);
    if (this.phase === 'live') this.tickObjective(dt);

    // state snapshots @20 Hz
    this.stateTimer -= dt;
    if (this.stateTimer <= 0) { this.stateTimer = 0.05; for (const p of this.players.values()) if (!p.bot) this.send(p.id, this.snapshot(p)); }
  }

  tickGadgets(dt) {
    const now = this.now;
    this.smokes = this.smokes.filter(s => s.until > now);
    // smoke canisters: gravity + bounces; pop when they come to rest or the fuse runs out
    for (const c of this.cans) {
      c.vel[1] -= 18 * dt;
      const step = c.vel.map(v => v * dt), len = Math.hypot(...step);
      if (len > 1e-5) {
        const d = step.map(v => v / len), hit = raycastWorld(c.pos, d, len + 0.08);
        if (hit.hit && hit.n) {
          c.pos = c.pos.map((v, i) => v + d[i] * Math.max(0, hit.t - 0.08));
          const n = hit.n, dot = c.vel[0] * n[0] + c.vel[1] * n[1] + c.vel[2] * n[2];
          c.vel = c.vel.map((v, i) => (v - 2 * dot * n[i]) * 0.45);           // bounce, losing energy
          if (n[1] > 0.5) { c.vel[0] *= 0.7; c.vel[2] *= 0.7; }
        } else c.pos = c.pos.map((v, i) => v + step[i]);
      }
      if (Math.hypot(...c.vel) < 1.2) c.rest += dt; else c.rest = 0;
      if (c.pos[1] < 0.05) c.pos[1] = 0.05;
      if (c.rest > 0.25 || now >= c.pop) {
        c.done = true;
        const A = ABILITIES.smoke, x = Math.max(BOUNDS.minX, Math.min(BOUNDS.maxX, c.pos[0])), z = Math.max(BOUNDS.minZ, Math.min(BOUNDS.maxZ, c.pos[2]));
        const sm = { id: this.nextId++, owner: c.owner, pos: [x, A.radius * 0.55, z], radius: A.radius, until: now + A.duration };
        this.smokes.push(sm); this.sfx('smoke', sm.pos);
      }
    }
    this.cans = this.cans.filter(c => !c.done);
    // flare orbs: fly on a curve, pop after the fuse (or on hitting a wall)
    for (const o of this.orbs) {
      const sp = Math.hypot(o.vel[0], o.vel[2]) || 1;
      const lat = [-o.vel[2] / sp * o.curve, 0, o.vel[0] / sp * o.curve]; // perpendicular: right for curve=+1, left for -1
      o.vel[0] += lat[0] * 26 * dt; o.vel[2] += lat[2] * 26 * dt;
      const s2 = Math.hypot(o.vel[0], o.vel[2]); o.vel[0] *= sp / s2; o.vel[2] *= sp / s2; // keep speed
      o.vel[1] -= 2 * dt;
      const step = o.vel.map(c => c * dt), len = Math.hypot(...step);
      const d = step.map(c => c / len);
      const hit = raycastWorld(o.pos, d, len);
      if (hit.hit) { o.pos = o.pos.map((c, i) => c + d[i] * Math.max(0, hit.t - 0.25)); o.pop = now; }
      else o.pos = o.pos.map((c, i) => c + step[i]);
      if (now >= o.pop) this.popFlash(o);
    }
    this.orbs = this.orbs.filter(o => !o.popped);
    // seeker darts
    const A = ABILITIES.dart;
    for (const d of this.darts) {
      if (!d.stuck) {
        d.vel[1] -= 4 * dt;
        const step = d.vel.map(c => c * dt), len = Math.hypot(...step), dir = step.map(c => c / len);
        const hit = raycastWorld(d.pos, dir, len);
        if (hit.hit) {
          d.pos = d.pos.map((c, i) => c + dir[i] * hit.t + (hit.n ? hit.n[i] * 0.12 : 0));
          d.stuck = true; d.t0 = now; d.normal = hit.n || [0, 1, 0];
          this.sfx('dart_stick', d.pos);
        } else d.pos = d.pos.map((c, i) => c + step[i]);
        if (d.pos[1] < -5) d.dead = true;
      } else {
        if (d.pulsed < A.pulses.length && now >= d.t0 + A.pulses[d.pulsed]) { d.pulsed++; this.pulseDart(d); }
        if (now >= d.t0 + A.pulses[A.pulses.length - 1] + 0.6) d.dead = true;
      }
    }
    this.darts = this.darts.filter(d => !d.dead);
  }

  popFlash(o) {
    o.popped = true;
    this.sfx('flash_pop', o.pos);
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const eye = eyePos(p.pos, p.crouch);
      if (lineBlocked(eye, o.pos, this.smokes)) continue;
      const to = [o.pos[0] - eye[0], o.pos[1] - eye[1], o.pos[2] - eye[2]], dl = Math.hypot(...to);
      const look = dirFromYawPitch(p.yaw, p.pitch);
      const cos = (to[0] * look[0] + to[1] * look[1] + to[2] * look[2]) / (dl || 1);
      const ang = Math.acos(Math.max(-1, Math.min(1, cos))) / DEG;
      // looking in the general direction (on screen) = full blind; turned away = not blinded at all
      let f = ang <= 60 ? 1 : ang >= 85 ? 0 : 1 - (ang - 60) / 25;
      f *= dl > 45 ? 0.4 : dl > 25 ? 0.75 : 1;
      const dur = Math.round(ABILITIES.flash.maxBlind * f * 100) / 100;
      if (dur > 0.05) { p.flashedUntil = Math.max(p.flashedUntil, this.now + dur); this.send(p.id, { t: 'flashed', dur }); }
    }
  }

  pulseDart(d) {
    this.sfx('dart_pulse', d.pos);
    const enemy = this.opponent(d.owner);
    if (!enemy || !enemy.alive) return;
    if (dist(enemy.pos, d.pos) > ABILITIES.dart.range) return;
    // reveal ONLY with a clear line of sight from the dart to the enemy's body (walls, cover and smokes block)
    let seen = false;
    for (const pt of bodyPoints(enemy.pos, enemy.crouch)) if (!lineBlocked(d.pos, pt, this.smokes)) { seen = true; break; }
    if (seen) {
      enemy.revealedUntil = Math.max(enemy.revealedUntil, this.now + ABILITIES.dart.reveal);
      this.send(d.owner, { t: 'notice', text: 'SEEKER DART: ENEMY REVEALED' });
      this.send(enemy.id, { t: 'notice', text: 'YOU WERE REVEALED', warn: true });
    }
  }

  tickObjective(dt) {
    const now = this.now, c = this.core;
    const atk = this.players.get(this.attackerId), def = this.opponent(this.attackerId);
    if (!atk || !def) return;
    if (c.state === 'carried') {
      const still = Math.hypot(atk.vel[0], atk.vel[2]) < 0.6 && atk.onGround;
      if (atk.alive && atk.using && still && siteAt(atk.pos[0], atk.pos[2])) {
        if (c.plant === 0) this.sfx('plant_start', atk.pos);
        c.plant += dt;
        c.tickT = (c.tickT || 0) - dt;
        if (c.tickT <= 0) { c.tickT = 0.32; this.sfx('plant_tick', atk.pos, { pr: r2(c.plant / RULES.plantTime) }); } // everyone hears it
        if (c.plant >= RULES.plantTime) {
          c.state = 'planted'; c.pos = [atk.pos[0], 0, atk.pos[2]]; c.site = siteAt(atk.pos[0], atk.pos[2]).id;
          c.explodeAt = now + RULES.coreTime; c.plant = RULES.plantTime;
          this.broadcast({ t: 'planted', pos: rp(c.pos), site: c.site });
          this.phaseEnd = c.explodeAt;
        }
      } else c.plant = 0;
      if (now >= this.phaseEnd) this.endRound(def.id, 'Time ran out before a plant');
    } else if (c.state === 'planted') {
      const still = Math.hypot(def.vel[0], def.vel[2]) < 0.6;
      const near = Math.hypot(def.pos[0] - c.pos[0], def.pos[2] - c.pos[2]) < RULES.defuseRadius && def.pos[1] < 1.4;
      if (def.alive && def.using && still && near) {
        if (c.defuse === c.checkpoint) this.sfx('defuse_start', c.pos);
        c.defuse += dt;
        c.tickT = (c.tickT || 0) - dt;
        if (c.tickT <= 0) { c.tickT = 0.28; this.sfx('defuse_tick', c.pos, { pr: r2(c.defuse / RULES.defuseTime) }); } // everyone hears it
        if (c.defuse >= RULES.defuseCheckpoint && c.checkpoint < RULES.defuseCheckpoint) { c.checkpoint = RULES.defuseCheckpoint; this.sfx('defuse_half', c.pos); }
        if (c.defuse >= RULES.defuseTime) { c.state = 'defused'; this.sfx('defused', c.pos); this.endRound(def.id, 'The Core was defused'); return; }
      } else c.defuse = c.checkpoint;
      if (now >= c.explodeAt) { c.state = 'detonated'; this.sfx('detonate', c.pos); this.endRound(atk.id, 'The Core detonated'); }
    }
  }

  // ------------------------------------------------------------ per-player snapshot (with visibility culling)
  snapshot(p) {
    const now = this.now, o = this.opponent(p.id), c = this.core;
    const slot = p.weapon === 'pistol' ? 'pistol' : 'primary';
    const s = {
      t: 's', ph: this.phase, tl: Math.max(0, r2(this.phaseEnd - now)), rd: this.round,
      me: {
        hp: p.hp, alive: p.alive, lives: p.lives, score: p.score, role: p.role, resp: p.respawnAt ? Math.max(0, r2(p.respawnAt - now)) : 0, out: p.out,
        extra: !!(c && c.state === 'planted' && !p.postLifeUsed), w: p.weapon, prim: p.primary, mag: p.mag,
        rl: p.reloadUntil ? r2(p.reloadUntil - now) : 0, rlT: p.reloadTotal, ab: p.abilities,
        abCd: p.abRecharge ? Object.fromEntries(Object.entries(p.abRecharge).map(([k, q]) => [k, q.length ? Math.max(0, r2(q[0] - now)) : 0])) : {},
        slow: Math.max(0, r2(p.slowedUntil - now)), rev: p.revealedUntil > now,
      },
      op: null,
      core: c ? { st: c.state, plant: r2(c.plant), defuse: r2(c.defuse), cp: c.checkpoint, pos: null, site: c.site || null } : null,
      sm: this.smokes.map(x => ({ id: x.id, p: rp(x.pos), r: x.radius, tl: r2(x.until - now) })),
      orbs: this.orbs.map(x => ({ id: x.id, p: rp(x.pos) })),
      cans: this.cans.map(x => ({ id: x.id, p: rp(x.pos) })),
      tr: [], dt: [],
    };
    if (o) {
      const vis = o.alive && p.alive && (this.visibleTo(p, o) || dist(p.pos, o.pos) < 2.5);
      const rev = o.alive && o.revealedUntil > now;
      s.op = { id: o.id, name: o.name, lives: o.lives, score: o.score, out: o.out, role: o.role, alive: o.alive, vis, rev };
      s.op.fl = o.flashedUntil > now; // blinded by a flash (drawn as a white circle over their eyes)
      if (vis || rev || (!p.alive && this.phase !== 'buy')) Object.assign(s.op, { p: rp(o.pos), y: r2(o.yaw), x: r2(o.pitch), c: o.crouch, w: o.weapon, v: rp(o.vel), using: o.using });
    }
    if (c) {
      if (c.state !== 'carried') s.core.pos = rp(c.pos);
      else if (p.role === 'atk') s.core.pos = null; // you carry it
    }
    for (const w of this.trips) {
      const mine = w.owner === p.id;
      if (mine || !lineBlocked(eyePos(p.pos, p.crouch), w.pos, this.smokes)) s.tr.push({ id: w.id, a: rp(w.a), b: rp(w.b), own: mine });
    }
    for (const d of this.darts) {
      const mine = d.owner === p.id;
      if (mine || !lineBlocked(eyePos(p.pos, p.crouch), d.pos, this.smokes)) s.dt.push({ id: d.id, p: rp(d.pos), own: mine, st: d.stuck, n: d.normal || null });
    }
    return s;
  }
}
