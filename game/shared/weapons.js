// VALCRUX — weapon stats shared by server (authoritative) and client (feel/visuals).
// Spray patterns: per shot index, [yawOffsetDeg, pitchOffsetDeg] relative to the crosshair.
// They are fixed (learnable). Slight random spread is added on top by the server.

function pattern(points) { return points; }

export const WEAPONS = {
  pistol: {
    id: 'pistol', name: 'Silenced Pistol', slot: 'secondary', auto: false, mag: 12,
    interval: 0.16, reload: 1.5, reloadEmpty: 2.0, head: 75, body: 30,
    spread: 0.35, moveSpread: 2.2, airSpread: 6, kick: 1.1, recover: 9, silenced: true,
    pattern: pattern([[0, 0], [0.1, 0.5], [-0.15, 0.9], [0.2, 1.2], [-0.2, 1.5]]),
  },
  ar: {
    id: 'ar', name: 'AR', menuKey: 'ak', slot: 'primary', auto: true, mag: 25,
    interval: 0.1, reload: 2.1, reloadEmpty: 2.7, head: 150, body: 38,
    spread: 0.25, moveSpread: 3.5, airSpread: 8, kick: 0.55, recover: 7,
    // climbs straight up, then sways right, then left
    pattern: pattern([[0, 0], [0.05, 0.45], [-0.05, 0.95], [0.1, 1.5], [0.05, 2.05], [0.15, 2.55], [0.35, 2.95], [0.65, 3.25], [0.95, 3.45],
      [1.2, 3.6], [1.35, 3.7], [1.2, 3.8], [0.85, 3.85], [0.4, 3.9], [-0.1, 3.95], [-0.6, 4.0], [-1.0, 4.05], [-1.3, 4.1], [-1.4, 4.15],
      [-1.25, 4.2], [-0.9, 4.25], [-0.5, 4.3], [-0.1, 4.3], [0.3, 4.35], [0.6, 4.35]]),
  },
  sniper: {
    id: 'sniper', name: 'Sniper', menuKey: 'sniper', slot: 'primary', auto: false, mag: 3,
    interval: 1.25, reload: 2.6, reloadEmpty: 3.3, head: 150, body: 75,
    spread: 4.0, scopedSpread: 0.0, moveSpread: 6, airSpread: 12, kick: 3.5, recover: 6, zoom: 4,
    pattern: pattern([[0, 0]]),
  },
  smg: {
    id: 'smg', name: 'SMG', menuKey: 'smg', slot: 'primary', auto: true, mag: 30,
    interval: 0.065, reload: 1.8, reloadEmpty: 2.3, head: 50, body: 17,
    spread: 0.45, moveSpread: 1.4, airSpread: 5, kick: 0.32, recover: 9,
    // tight start, zig-zag left/right while climbing less than the AR
    pattern: pattern([[0, 0], [0.05, 0.3], [-0.05, 0.6], [0.1, 0.9], [0.3, 1.15], [0.5, 1.35], [0.6, 1.5], [0.45, 1.65], [0.15, 1.75], [-0.2, 1.85],
      [-0.5, 1.95], [-0.7, 2.0], [-0.65, 2.05], [-0.4, 2.1], [-0.05, 2.15], [0.3, 2.2], [0.6, 2.25], [0.75, 2.3], [0.65, 2.35], [0.35, 2.4],
      [0.0, 2.45], [-0.35, 2.5], [-0.6, 2.5], [-0.7, 2.55], [-0.55, 2.6], [-0.25, 2.6], [0.1, 2.65], [0.4, 2.65], [0.6, 2.7], [0.55, 2.7]]),
  },
  shotgun: {
    id: 'shotgun', name: 'Shotgun', menuKey: 'shotgun', slot: 'primary', auto: false, mag: 5,
    interval: 0.85, reload: 2.3, reloadEmpty: 2.9, pellets: 10, pelletSpread: 4.2,
    spread: 0.0, moveSpread: 1.2, airSpread: 3, kick: 3.0, recover: 6,
    // damage of a FULL blast (all 10 pellets) by range; each pellet does 1/10
    falloff: [[5, 150], [10, 90], [18, 45], [Infinity, 20]],
    pattern: pattern([[0, 0]]),
  },
};
  // (knife added below)
export const PRIMARIES = ['ar', 'sniper', 'smg', 'shotgun'];
// menu loadout key -> game weapon id
export const MENU_TO_GAME = { ak: 'ar', sniper: 'sniper', smg: 'smg', pistol: 'pistol', shotgun: 'shotgun', knife: 'knife' };
export const GAME_TO_MENU = { ar: 'ak', sniper: 'sniper', smg: 'smg', pistol: 'pistol', shotgun: 'shotgun', knife: 'knife' };
// Melee: left-click slash, right-click heavy stab. Everyone carries one.
WEAPONS.knife = { id: 'knife', name: 'Combat Knife', slot: 'melee', melee: true, auto: true, mag: 0, interval: 0.45, heavyInterval: 1.0, range: 2.3,
  head: 75, body: 50, heavyHead: 150, heavyBody: 100, spread: 0, moveSpread: 0, airSpread: 0, kick: 0.4, recover: 9, pattern: [[0, 0]] };

export function shotgunPelletDamage(dist) {
  for (const [d, full] of WEAPONS.shotgun.falloff) if (dist <= d) return full / WEAPONS.shotgun.pellets;
  return 2;
}

// Spread (degrees) from the shooter's movement state
export function spreadFor(w, st) {
  let s = st.scoped && w.scopedSpread !== undefined ? w.scopedSpread : w.spread;
  const speed = Math.hypot(st.vel[0], st.vel[2]);
  if (!st.onGround) s += w.airSpread;
  else if (speed > 0.3) s += w.moveSpread * Math.min(1, speed / 5.4) * (speed > 3 ? 1 : 0.55);
  if (st.crouch && st.onGround) s *= 0.6;
  return s;
}

export const ABILITIES = {
  smoke: { key: 'Q', name: 'Ash Veil', uses: 2, range: 38, radius: 4.2, duration: 14 },
  flash: { key: 'E', name: 'Flare Orb', uses: 2, fuse: 0.85, speed: 18, maxBlind: 1.5 },
  trip: { key: 'C', name: 'Snare Line', uses: 2, maxLen: 9, slow: 3, reveal: 3 },
  dart: { key: 'X', name: 'Seeker Dart', uses: 1, speed: 45, pulses: [1.0, 3.0], range: 40, reveal: 2 },
};

export const ABILITY_RECHARGE = 15; // seconds until a used charge comes back
export const RULES = {
  hp: 150, lives: 3, buyTime: 20, roundTime: 100, plantTime: 4, coreTime: 45, defuseTime: 7, defuseCheckpoint: 3.5,
  roundEndTime: 5, plantRadius: 0, defuseRadius: 1.6,
  winScore: 5, halfRounds: 4, respawnDelay: 2, // first to 5 round wins; sides swap after round 4; round 9 = sudden death
};

export const KNIFE_SPEED = 1.15; // run 15% faster with the knife out
