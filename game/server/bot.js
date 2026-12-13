// VALCRUX — practice bot. Runs inside the server and plays through the same Match API as a human.
import { stepPlayer, findPath, randomWalkablePoint, siteAt, SITES, SETUP_LIMIT, lineBlocked, eyePos, bodyPoints, PLAYER, raycastWorld, dirFromYawPitch } from '../shared/map.js';
import { WEAPONS } from '../shared/weapons.js';

const DEG = Math.PI / 180;
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const gauss = (rng) => (rng() + rng() + rng() - 1.5) / 1.5;

export class Bot {
  constructor(match, player, { skill = 0.5 } = {}) {
    this.m = match; this.p = player; this.skill = skill; this.rng = match.rng;
    player.brain = this;
    this.reset();
  }
  reset() {
    this.path = null; this.pi = 0; this.goal = null; this.goalKind = null;
    this.seenFor = 0; this.lostAt = -9; this.lastKnown = null; this.heard = null;
    this.burst = 0; this.pause = 0; this.aimErr = [0, 0]; this.stuck = 0; this.lastPos = null;
    this.wait = 0; this.round = -1; this.site = null; this.bought = false; this.lookAround = 0;
    this.usedSmoke = false; this.aimHead = false; this.strafe = 0; this.strafeT = 0; this.repath = 0;
    this.plantSpot = null; this.guard = null; this.hold = null;
  }
  hear(pos) { this.heard = { pos, at: this.m.now }; }
  // messages the server would send to a human arrive here
  onMessage(msg) {
    if (msg.t === 'sfx' && msg.p && ['step', 'flash_throw', 'dart_fire', 'plant_start'].includes(msg.k)) this.hear(msg.p);
    if (msg.t === 'shot' && msg.by !== this.p.id && msg.aud) this.hear(msg.o);
  }

  setGoal(pos, kind) {
    this.goal = pos; this.goalKind = kind;
    this.path = findPath(this.p.pos, pos); this.pi = 1;
  }

  update(dt) {
    const m = this.m, p = this.p, now = m.now;
    if (m.round !== this.round) { this.reset(); this.round = m.round; }
    if (p.respawns !== this.respawns) { this.respawns = p.respawns; this.path = null; this.lastKnown = null; this.seenFor = 0; }
    if (!p.alive || (m.phase !== 'live' && m.phase !== 'buy')) { p.using = false; p.vel = [0, 0, 0]; return; }
    const enemy = m.opponent(p.id);
    if (m.phase === 'buy') {
      if (!this.bought && now > m.phaseEnd - 17 + this.rng() * 3) {
        this.bought = true;
        const r = this.rng(); m.handle(p.id, { t: 'buy', w: r < 0.45 ? 'ar' : r < 0.65 ? 'smg' : r < 0.85 ? 'shotgun' : 'sniper' });
      }
      p.vel = [0, 0, 0];
      return;
    }
    // reload when empty or idle with a low mag
    const slot = p.weapon === 'pistol' ? 'pistol' : 'primary', W = WEAPONS[p.weapon];
    if (p.mag[slot] === 0 && !p.reloadUntil) m.handle(p.id, { t: 'reload' });

    // ---- perception
    const blind = now < p.flashedUntil;
    let sees = false;
    if (enemy && enemy.alive && !blind) {
      const eye = eyePos(p.pos, p.crouch);
      const dx = enemy.pos[0] - p.pos[0], dz = enemy.pos[2] - p.pos[2];
      const yawTo = Math.atan2(-dx, -dz);
      const inFov = Math.abs(angDiff(yawTo, p.yaw)) < 75 * DEG || Math.hypot(dx, dz) < 5 || enemy.revealedUntil > now;
      if (inFov) for (const pt of bodyPoints(enemy.pos, enemy.crouch)) if (!lineBlocked(eye, pt, m.smokes)) { sees = true; break; }
    }
    if (p.lastHurtFrom) { this.heard = { pos: p.lastHurtFrom, at: now }; p.lastHurtFrom = null; }
    if (sees) { this.seenFor += dt; this.lastKnown = [...enemy.pos]; this.lostAt = now; }
    else { this.seenFor = 0; }

    let wishX = 0, wishZ = 0, speed = PLAYER.runSpeed;
    p.walk = false;
    const atk = p.role === 'atk', core = m.core;

    if (sees) {
      // ---- combat
      const reaction = 0.75 - this.skill * 0.35; // slower to react (easier)
      const tgt = enemy.pos, hitY = this.aimHead ? (enemy.crouch ? 1.08 : 1.63) : (enemy.crouch ? 0.7 : 1.1);
      const eye = eyePos(p.pos, p.crouch);
      const dx = tgt[0] - eye[0], dy = tgt[1] + hitY - eye[1], dz = tgt[2] - eye[2], hd = Math.hypot(dx, dz);
      if (this.seenFor < dt * 1.5) { const sloppy = 1.6 - this.skill * 0.7; this.aimErr = [gauss(this.rng) * 14 * DEG * sloppy, gauss(this.rng) * 8 * DEG * sloppy]; this.aimHead = this.rng() < 0.1 + this.skill * 0.25; }
      // error decays while tracking
      const decay = Math.exp(-dt * (1.1 + this.skill * 2.2)); // aim settles slowly
      this.aimErr[0] *= decay; this.aimErr[1] *= decay;
      const wantYaw = Math.atan2(-dx, -dz) + this.aimErr[0], wantPitch = Math.atan2(dy, hd) + this.aimErr[1];
      const turn = (170 + this.skill * 280) * DEG * dt;
      const dy0 = angDiff(wantYaw, p.yaw);
      p.yaw += Math.max(-turn, Math.min(turn, dy0));
      p.pitch += Math.max(-turn, Math.min(turn, wantPitch - p.pitch));
      // counter some recoil (pull down a little like a person would)
      // strafe a bit
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafeT = 0.4 + this.rng() * 0.6; this.strafe = this.rng() < 0.4 ? 0 : this.rng() < 0.5 ? -1 : 1; }
      const firing = this.seenFor > reaction && Math.abs(dy0) < 3 * DEG;
      if (this.seenFor < dt * 1.5) this.aimJitterT = 0;
      this.aimJitterT = (this.aimJitterT || 0) + dt; if (this.aimJitterT > 0.6) { this.aimJitterT = 0; this.aimErr[0] += gauss(this.rng) * 3 * DEG * (1.3 - this.skill); } // keeps wobbling off target
      if (firing && W.auto) { p.crouch = hd > 12; }
      if (!firing || !W.auto) {
        const right = [Math.cos(p.yaw), -Math.sin(p.yaw)];
        wishX = right[0] * this.strafe; wishZ = right[1] * this.strafe; speed = PLAYER.walkSpeed; p.walk = true;
      }
      // planting/defusing is interrupted by a visible enemy
      p.using = false;
      if (firing) {
        this.pause -= dt;
        if (this.pause <= 0 && now - p.lastShot >= W.interval) {
          const sc = W.id === 'sniper';
          m.handle(p.id, { t: 'fire', y: p.yaw, x: p.pitch - (W.auto ? Math.min(p.shotIndex, 8) * 0.45 * DEG * this.skill : 0), sc });
          this.burst++;
          const maxBurst = W.auto ? (hd > 15 ? 2 : 4) : 1;
          if (this.burst >= maxBurst) { this.burst = 0; this.pause = W.auto ? 0.55 + this.rng() * 0.3 : 0.45 + this.rng() * 0.45; }
        }
      }
    } else {
      p.crouch = false;
      this.burst = 0;
      if (p.mag[slot] < W.mag * 0.4 && !p.reloadUntil && now - this.lostAt > 1) m.handle(p.id, { t: 'reload' });
      // ---- objectives
      if (!this.site) this.site = SITES[Math.floor(this.rng() * SITES.length)];
      const inSite = siteAt(p.pos[0], p.pos[2]);
      let goal = null, kind = null;
      if (atk) {
        if (core.state === 'carried') {
          if (!this.plantSpot) this.plantSpot = randomWalkablePoint(this.rng, (x, z) => { const s = siteAt(x, z); return s && s.id === this.site.id; });
          goal = this.plantSpot; kind = 'plant';
          if (inSite && Math.hypot(p.pos[0] - goal[0], p.pos[2] - goal[2]) < 1.2) {
            if (!this.usedSmoke && p.abilities.smoke > 0) {
              this.usedSmoke = true;
              const toMid = [Math.sign(-this.site.center[0]) * 9, 0];
              m.handle(p.id, { t: 'ab', k: 'smoke', x: this.site.center[0] + toMid[0], z: this.site.center[1] + 2 });
            }
            p.using = true; goal = null;
          } else p.using = false;
        } else {
          // guard the planted Core from a nearby spot
          if (!this.guard) this.guard = randomWalkablePoint(this.rng, (x, z) => Math.hypot(x - core.pos[0], z - core.pos[2]) > 5 && Math.hypot(x - core.pos[0], z - core.pos[2]) < 10 && !lineBlocked([x, 1.6, z], [core.pos[0], 0.5, core.pos[2]]));
          goal = this.guard; kind = 'guard'; p.using = false;
        }
      } else {
        if (core.state === 'planted') {
          goal = [core.pos[0] + 0.4, 0, core.pos[2]]; kind = 'defuse';
          if (Math.hypot(p.pos[0] - core.pos[0], p.pos[2] - core.pos[2]) < 1.2) { p.using = true; goal = null; } else p.using = false;
        } else {
          p.using = false;
          if (this.heard && now - this.heard.at < 4 && Math.hypot(this.heard.pos[0] - p.pos[0], this.heard.pos[2] - p.pos[2]) < 30) {
            goal = null; this.faceToward(this.heard.pos, dt, 4);
          } else {
            if (!this.hold) this.hold = randomWalkablePoint(this.rng, (x, z) => { const s = siteAt(x, z); return s && s.id === this.site.id; });
            goal = this.hold; kind = 'hold';
          }
        }
      }
      // chase last known position briefly
      if (this.lastKnown && now - this.lostAt < 3 && kind !== 'defuse' && !(atk && core.state === 'carried' && inSite)) { goal = this.lastKnown; kind = 'chase'; }
      if (goal) {
        const gd = Math.hypot(goal[0] - p.pos[0], goal[2] - p.pos[2]);
        if (gd < 0.8) {
          if (kind === 'chase') this.lastKnown = null;
          this.lookAround += dt;
          if (kind === 'hold' || kind === 'guard') this.faceToward(atk ? [m.core.pos[0], 0, m.core.pos[2]] : [this.site.center[0], 0, this.site.center[1] + 14], dt, 2);
        } else {
          this.repath -= dt;
          if (!this.path || this.goal !== goal || this.repath <= 0) { this.setGoal(goal, kind); this.repath = 2; }
          if (this.path && this.pi < this.path.length) {
            const wp = this.path[this.pi];
            const dx = wp[0] - p.pos[0], dz = wp[1] - p.pos[2], d = Math.hypot(dx, dz);
            if (d < 0.6) this.pi++;
            else { wishX = dx / d; wishZ = dz / d; this.faceToward([p.pos[0] + dx, 0, p.pos[2] + dz], dt, 6); }
          }
        }
      }
      if (this.heard && now - this.heard.at < 1.5) this.faceToward(this.heard.pos, dt, 5);
    }
    // planting/defusing: stand still
    if (p.using) { wishX = 0; wishZ = 0; p.crouch = true; } // crouch to plant / defuse

    // ---- move with the same physics as a player
    if (now < p.slowedUntil) speed *= 0.45;
    if (p.crouch) speed = Math.min(speed, PLAYER.crouchSpeed);
    p.prevPos = [...p.pos];
    const limit = m.phase === 'buy' ? SETUP_LIMIT[p.role] : null;
    stepPlayer(p, { wishX, wishZ, speed, jump: false, limit }, dt);
    // unstick
    if (wishX || wishZ) {
      const moved = Math.hypot(p.pos[0] - p.prevPos[0], p.pos[2] - p.prevPos[2]);
      this.stuck = moved < speed * dt * 0.2 ? this.stuck + dt : 0;
      if (this.stuck > 0.7) { this.path = null; this.stuck = 0; this.repath = 0; }
    }
    m.afterMove(p, dt);
  }

  faceToward(pos, dt, rate) {
    const p = this.p, dx = pos[0] - p.pos[0], dz = pos[2] - p.pos[2];
    if (Math.hypot(dx, dz) < 0.1) return;
    const want = Math.atan2(-dx, -dz);
    p.yaw += angDiff(want, p.yaw) * Math.min(1, dt * rate);
    p.pitch += (0 - p.pitch) * Math.min(1, dt * rate);
  }
}
