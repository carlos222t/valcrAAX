// VALCRUX — shared map + geometry. Used by the browser client AND the Node server.
// Map "Borgo Sole": an original compact layout, shrunk by MAP_SCALE (a sunny old Roman quarter, emptied by fighting). Units are metres. y is up.
// Attackers start in the south (z > 0); defenders start in the north (z < 0).

export const MAP_NAME = 'Borgo Sole';
// The layout below is written in 'design' units and shrunk by MAP_SCALE (cover objects keep their real size).
export const MAP_SCALE = 0.8;
const S = MAP_SCALE;
export const BOUNDS = { minX: -38 * S, maxX: 38 * S, minZ: -34 * S, maxZ: 34 * S };
export const WALL_H = 6;

export const PLAYER = {
  radius: 0.4,
  height: 1.8,
  crouchHeight: 1.25,
  eye: 1.62,
  crouchEye: 1.1,
  runSpeed: 5.4,
  walkSpeed: 2.7,
  crouchSpeed: 2.1,
  jumpVel: 5.2,
  gravity: 15,
};

const boxes = [];
function box(x0, z0, x1, z1, h = WALL_H, kind = 'wall', y0 = 0) {
  x0 *= S; z0 *= S; x1 *= S; z1 *= S;
  boxes.push({ min: [Math.min(x0, x1), y0, Math.min(z0, z1)], max: [Math.max(x0, x1), y0 + h, Math.max(z0, z1)], kind });
}
// centered helper for cover: center x,z, size sx,sz, height h
function cover(cx, cz, sx, sz, h, kind = 'crate') { cx *= S; cz *= S; boxes.push({ min: [cx - sx / 2, 0, cz - sz / 2], max: [cx + sx / 2, h, cz + sz / 2], kind }); }

// --- Outer boundary
box(-39, -35, 39, -34); box(-39, 34, 39, 35); box(-39, -35, -38, 35); box(38, -35, 39, 35);

// --- Spawn alcoves: 6 per side, 3 m wide, 4 m deep. Spawn at the back of each alcove.
export const ALCOVE_X = [-24, -19.5, -15, 15, 19.5, 24];
const solidSegs = (() => {
  const gaps = ALCOVE_X.map(c => [c - 1.5, c + 1.5]);
  const segs = []; let x = -38;
  for (const [a, b] of gaps) { segs.push([x, a]); x = b; }
  segs.push([x, 38]);
  return segs;
})();
for (const [a, b] of solidSegs) { box(a, 30, b, 34); box(a, -34, b, -30); }

// --- Middle buildings (split by short connectors)
box(-28, 5, -8, 25);   // West block north part ("Kiln House")
box(-28, -6, -8, 2);   // West block south part — gap z 2..5 is "Ember Cut" (A lane <-> mid)
box(8, 12, 28, 25);    // East block ("Cooling Tower")
box(8, -6, 28, 9);     // gap z 9..12 is "Vent Cut" (mid <-> B lane)
box(-3.5, 8, 3.5, 14); // Mid pillar ("Anvil")
// --- North side
box(-28, -25, -8, -21); // walls in front of defender hall
box(8, -25, 28, -21);
box(-20, -17, -17, -6); // A site / courtyard divider  (gap z -21..-17 = "A Link")
box(17, -17, 20, -6);   // B site / courtyard divider  (gap = "B Link")

// --- Cover: crates (low = crouch cover, tall = full cover)
// A site
cover(-33, -15, 2.4, 2.4, 1.3); cover(-25, -11, 1.6, 3, 1.1); cover(-36, -9, 2, 2, 2.4, 'tall'); cover(-23, -19, 2, 2, 2.4, 'tall');
// B site
cover(33, -14, 2.4, 2.4, 1.3); cover(25, -10, 3, 1.6, 1.1); cover(36, -19, 2, 2, 2.4, 'tall'); cover(23, -8.5, 2, 2, 2.4, 'tall');
// Courtyard
cover(-10, -14, 2, 2, 1.2); cover(10, -17, 2, 2, 2.4, 'tall'); cover(0, -11, 4, 1, 1.1);
// A lane
cover(-35, 18, 1.6, 1.6, 1.2); cover(-31, 9, 2, 2, 2.4, 'tall'); cover(-36, -1, 1.6, 1.6, 1.1);
// B lane
cover(35, 16, 2, 2, 2.4, 'tall'); cover(31, 4, 1.6, 1.6, 1.2); cover(35.5, -3, 1.6, 1.6, 1.1);
// Mid
cover(-6.2, 20, 1.5, 1.5, 1.2); cover(6.2, 1, 1.5, 1.5, 1.2);
// Halls
cover(0, 27.5, 2.4, 1.4, 1.2); cover(0, -27.5, 2.4, 1.4, 1.2);

// --- Extra street cover (Borgo Sole): burnt cars, sandbag walls, newsstand kiosks, fountains, wine barrels
// A lane
cover(-33, 4, 1.9, 4.2, 1.4, 'car'); cover(-30, 22, 3, 0.8, 1.1, 'sandbag'); cover(-35.5, 26, 2.5, 1.5, 2.2, 'kiosk');
// B lane
cover(33, 9, 1.9, 4.2, 1.4, 'car'); cover(30.5, 21, 3, 0.8, 1.1, 'sandbag'); cover(36, 23, 1.5, 2.5, 2.2, 'kiosk');
// Mid
cover(0, 19.5, 3, 3, 1.0, 'fountain'); cover(-4, 1, 4.2, 1.9, 1.4, 'car'); cover(4.5, 5.5, 1, 1, 1.2, 'barrel'); cover(-5.5, -3.5, 1, 1, 1.2, 'barrel');
// Piazza
cover(0, -16.5, 3, 3, 1.0, 'fountain'); cover(-13, -9, 1.5, 2.6, 2.2, 'kiosk'); cover(13.5, -11, 1.5, 2.6, 2.2, 'kiosk'); cover(6, -8.5, 4.2, 1.9, 1.4, 'car');
// A site
cover(-29, -18.5, 3, 0.8, 1.1, 'sandbag'); cover(-27.5, -13.5, 1, 1, 1.2, 'barrel'); cover(-36.4, -13.5, 1.4, 2.4, 2.2, 'kiosk');
// B site
cover(29, -18.5, 3, 0.8, 1.1, 'sandbag'); cover(27.5, -13, 1, 1, 1.2, 'barrel'); cover(36.4, -12, 1.4, 2.4, 2.2, 'kiosk');
// Halls
cover(-18, -27.5, 1, 1, 1.2, 'barrel'); cover(18, -27.5, 1, 1, 1.2, 'barrel'); cover(-18, 27.5, 2.4, 0.8, 1.1, 'sandbag'); cover(18, 27.5, 2.4, 0.8, 1.1, 'sandbag');

// --- Extra walls: broken stone walls that break up long sight lines and make more corners
const RUIN_H = 3.2;
box(-38, 12.5, -34.5, 13.5, RUIN_H, 'ruin'); box(34.5, 12.5, 38, 13.5, RUIN_H, 'ruin');   // across the lanes
box(-8, 16, -6, 17, RUIN_H, 'ruin'); box(5, 15, 8, 16, RUIN_H, 'ruin');                   // mid, off the blocks
box(-7, -19, -6, -15, RUIN_H, 'ruin'); box(6, -14, 7, -11, RUIN_H, 'ruin');               // piazza
box(-32, -11.5, -31, -8.5, RUIN_H, 'ruin'); box(31, -11.5, 32, -8.5, RUIN_H, 'ruin');     // on the sites
box(-5, -30, -4, -28.3, RUIN_H, 'ruin'); box(4, -30, 5, -28.3, RUIN_H, 'ruin');           // defender hall
box(-5, 28.3, -4, 30, RUIN_H, 'ruin'); box(4, 28.3, 5, 30, RUIN_H, 'ruin');               // attacker hall

export const BOXES = boxes;

// --- Core sites (plant zones)
export const SITES = [
  { id: 'A', min: [-37 * S, -20.5 * S], max: [-21 * S, -7 * S], center: [-29 * S, -14 * S] },
  { id: 'B', min: [21 * S, -20.5 * S], max: [37 * S, -7 * S], center: [29 * S, -14 * S] },
];

// --- Spawns
export const SPAWN_Z = 33.2 * S;
export const SPAWNS = {
  atk: ALCOVE_X.map(x => ({ x: x * S, z: SPAWN_Z, yaw: 0 })),        // yaw 0 looks toward -z (north)
  def: ALCOVE_X.map(x => ({ x: x * S, z: -SPAWN_Z, yaw: Math.PI })), // looks south
};
// Area each side may move in during the buy/setup phase
export const SETUP_LIMIT = { atk: { minZ: 25.6 * S }, def: { maxZ: -6.5 * S } };

export const LABELS = [
  { text: 'A', x: -23.2, z: -11.2 }, { text: 'B', x: 23.2, z: -11.2 },
  { text: 'A LANE', x: -26.4, z: 8 }, { text: 'MID', x: 0, z: 1.6 }, { text: 'B LANE', x: 26.4, z: 8 },
  { text: 'VICOLO', x: -14.4, z: 2.8 }, { text: 'ARCO', x: 14.4, z: 8.4 },
  { text: 'PIAZZA', x: 0, z: -12 }, { text: 'ATK HALL', x: 0, z: 20.8 }, { text: 'DEF HALL', x: 0, z: -20.8 },
];

// ---------------------------------------------------------------- geometry
export function siteAt(x, z) {
  for (const s of SITES) if (x >= s.min[0] && x <= s.max[0] && z >= s.min[1] && z <= s.max[1]) return s;
  return null;
}

// Ray vs axis-aligned box (slab method). Returns {t, n} or null.
export function rayBox(o, d, b, maxT) {
  let tmin = 0, tmax = maxT, nAxis = -1, nSign = 0;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < b.min[i] || o[i] > b.max[i]) return null;
    } else {
      const inv = 1 / d[i];
      let t1 = (b.min[i] - o[i]) * inv, t2 = (b.max[i] - o[i]) * inv, s = -1;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; }
      if (t1 > tmin) { tmin = t1; nAxis = i; nSign = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
  }
  if (nAxis < 0) return { t: 0, n: [0, 1, 0] }; // origin inside
  const n = [0, 0, 0]; n[nAxis] = nSign;
  return { t: tmin, n };
}

// Raycast the static world (boxes + floor). d must be normalized.
export function raycastWorld(o, d, maxT = 200) {
  let best = { t: maxT, n: null, hit: false };
  for (const b of BOXES) {
    const r = rayBox(o, d, b, best.t);
    if (r && r.t < best.t) best = { t: r.t, n: r.n, hit: true };
  }
  if (d[1] < -1e-6) { const t = -o[1] / d[1]; if (t >= 0 && t < best.t) best = { t, n: [0, 1, 0], hit: true }; }
  return best;
}

// Ray vs sphere: returns entry t or null
export function raySphere(o, d, c, r, maxT) {
  const ox = o[0] - c[0], oy = o[1] - c[1], oz = o[2] - c[2];
  const b = ox * d[0] + oy * d[1] + oz * d[2];
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  if (cc <= 0) return 0; // inside
  const disc = b * b - cc;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t >= 0 && t <= maxT ? t : null;
}

// Is the straight line a->b blocked by walls/cover (or by smokes, if given)?
export function lineBlocked(a, b, smokes = null) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  if (len < 1e-6) return false;
  d[0] /= len; d[1] /= len; d[2] /= len;
  for (const bx of BOXES) { const r = rayBox(a, d, bx, len); if (r && r.t < len - 1e-4) return true; }
  if (smokes) for (const s of smokes) if (raySphere(a, d, s.pos, s.radius, len) !== null) return true;
  return false;
}

// ---------------------------------------------------------------- player physics (shared by client + bot)
function overlaps(px, py, pz, r, h, b) {
  return px + r > b.min[0] && px - r < b.max[0] && pz + r > b.min[2] && pz - r < b.max[2] && py + h > b.min[1] && py < b.max[1];
}
export function positionFree(x, y, z, h = PLAYER.height, r = PLAYER.radius) {
  for (const b of BOXES) if (overlaps(x, y, z, r, h, b)) return false;
  return true;
}

// state: {pos:[x,y,z], vel:[x,y,z], onGround, crouch}
// input: {wishX, wishZ (world-space unit-ish vector), speed, jump, limit:{minZ,maxZ}|null}
export function stepPlayer(st, inp, dt) {
  const P = PLAYER, r = P.radius;
  const h = st.crouch ? P.crouchHeight : P.height;
  // horizontal: snappy acceleration
  const accel = st.onGround ? 60 : 12;
  const tx = inp.wishX * inp.speed, tz = inp.wishZ * inp.speed;
  const ax = tx - st.vel[0], az = tz - st.vel[2];
  const al = Math.hypot(ax, az), maxd = accel * dt;
  if (al > maxd) { st.vel[0] += ax / al * maxd; st.vel[2] += az / al * maxd; } else { st.vel[0] = tx; st.vel[2] = tz; }
  if (inp.jump && st.onGround) { st.vel[1] = P.jumpVel; st.onGround = false; }
  st.vel[1] -= P.gravity * dt;

  const p = st.pos;
  // X
  let nx = p[0] + st.vel[0] * dt;
  for (const b of BOXES) if (overlaps(nx, p[1], p[2], r, h, b)) { nx = st.vel[0] > 0 ? b.min[0] - r - 1e-4 : b.max[0] + r + 1e-4; st.vel[0] = 0; }
  p[0] = nx;
  // Z
  let nz = p[2] + st.vel[2] * dt;
  for (const b of BOXES) if (overlaps(p[0], p[1], nz, r, h, b)) { nz = st.vel[2] > 0 ? b.min[2] - r - 1e-4 : b.max[2] + r + 1e-4; st.vel[2] = 0; }
  if (inp.limit) {
    if (inp.limit.minZ !== undefined && nz < inp.limit.minZ) { nz = inp.limit.minZ; st.vel[2] = 0; }
    if (inp.limit.maxZ !== undefined && nz > inp.limit.maxZ) { nz = inp.limit.maxZ; st.vel[2] = 0; }
  }
  p[2] = nz;
  // Y
  let ny = p[1] + st.vel[1] * dt; st.onGround = false;
  for (const b of BOXES) if (overlaps(p[0], ny, p[2], r, h, b)) {
    if (st.vel[1] <= 0) { ny = b.max[1]; st.onGround = true; } else { ny = b.min[1] - h - 1e-4; }
    st.vel[1] = 0;
  }
  if (ny <= 0) { ny = 0; st.vel[1] = 0; st.onGround = true; }
  p[1] = ny;
}

// Hitboxes for a player at pos (feet) with crouch flag
export function hitboxes(pos, crouch) {
  const headY = crouch ? 1.08 : 1.63, bodyTop = crouch ? 0.94 : 1.48, hw = 0.16, bw = 0.34;
  return {
    head: { min: [pos[0] - hw, pos[1] + headY - hw, pos[2] - hw], max: [pos[0] + hw, pos[1] + headY + hw, pos[2] + hw] },
    body: { min: [pos[0] - bw, pos[1], pos[2] - bw], max: [pos[0] + bw, pos[1] + bodyTop, pos[2] + bw] },
  };
}
export function eyePos(pos, crouch) { return [pos[0], pos[1] + (crouch ? PLAYER.crouchEye : PLAYER.eye), pos[2]]; }
// Points on a body used for visibility tests
export function bodyPoints(pos, crouch) {
  const top = crouch ? 1.1 : 1.6;
  return [[pos[0], pos[1] + top, pos[2]], [pos[0], pos[1] + top * 0.6, pos[2]], [pos[0], pos[1] + 0.25, pos[2]],
    [pos[0] + 0.3, pos[1] + top * 0.55, pos[2]], [pos[0] - 0.3, pos[1] + top * 0.55, pos[2]],
    [pos[0], pos[1] + top * 0.55, pos[2] + 0.3], [pos[0], pos[1] + top * 0.55, pos[2] - 0.3]];
}

export function dirFromYawPitch(yaw, pitch) {
  // yaw 0 -> looking toward -z ; positive yaw turns left (toward -x), like Three.js camera
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}

// ---------------------------------------------------------------- nav grid (for the bot)
export const NAV = (() => {
  const cell = 1, nx = Math.ceil(BOUNDS.maxX - BOUNDS.minX), nz = Math.ceil(BOUNDS.maxZ - BOUNDS.minZ);
  const walk = new Uint8Array(nx * nz);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = BOUNDS.minX + (i + 0.5) * cell, z = BOUNDS.minZ + (j + 0.5) * cell;
    walk[j * nx + i] = positionFree(x, 0.05, z, PLAYER.height, 0.55) ? 1 : 0;
  }
  return { cell, nx, nz, walk };
})();
const toCell = (x, z) => [Math.floor(x - BOUNDS.minX), Math.floor(z - BOUNDS.minZ)];
const cellCenter = (i, j) => [BOUNDS.minX + i + 0.5, BOUNDS.minZ + j + 0.5];
function nearestWalkable(i, j) {
  const { nx, nz, walk } = NAV;
  for (let r = 0; r < 6; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
    const a = i + di, b = j + dj;
    if (a >= 0 && b >= 0 && a < nx && b < nz && walk[b * nx + a]) return [a, b];
  }
  return [i, j];
}
// Is the straight floor segment walkable for a body (checked on the grid)?
function clearWalk(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.4);
  for (let k = 0; k <= n; k++) {
    const t = k / Math.max(1, n), x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    const [i, j] = toCell(x, z);
    if (i < 0 || j < 0 || i >= NAV.nx || j >= NAV.nz || !NAV.walk[j * NAV.nx + i]) return false;
  }
  return true;
}
export function findPath(from, to) {
  const { nx, nz, walk } = NAV;
  const s = nearestWalkable(...toCell(from[0], from[2])), g = nearestWalkable(...toCell(to[0], to[2]));
  const N = nx * nz, gScore = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const si = s[1] * nx + s[0], gi = g[1] * nx + g[0];
  const h = (i) => { const x = i % nx, z = (i / nx) | 0; return Math.hypot(x - g[0], z - g[1]); };
  const open = [[h(si), si]]; gScore[si] = 0;
  while (open.length) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
    const [, cur] = open.splice(bi, 1)[0];
    if (cur === gi) break;
    if (closed[cur]) continue; closed[cur] = 1;
    const cx = cur % nx, cz = (cur / nx) | 0;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue;
      const x = cx + dx, z = cz + dz;
      if (x < 0 || z < 0 || x >= nx || z >= nz) continue;
      const ni = z * nx + x;
      if (!walk[ni] || closed[ni]) continue;
      if (dx && dz && (!walk[cz * nx + x] || !walk[z * nx + cx])) continue; // no corner cutting
      const ng = gScore[cur] + (dx && dz ? 1.4142 : 1);
      if (ng < gScore[ni]) { gScore[ni] = ng; came[ni] = cur; open.push([ng + h(ni), ni]); }
    }
  }
  if (came[gi] < 0 && gi !== si) return null;
  const cells = []; for (let c = gi; c >= 0; c = came[c]) { cells.push(c); if (c === si) break; }
  cells.reverse();
  const pts = cells.map(c => cellCenter(c % nx, (c / nx) | 0));
  pts[pts.length - 1] = [to[0], to[2]];
  // string-pull
  const out = [pts[0]]; let k = 0;
  while (k < pts.length - 1) {
    let far = k + 1;
    for (let m = pts.length - 1; m > k + 1; m--) if (clearWalk(pts[k][0], pts[k][1], pts[m][0], pts[m][1])) { far = m; break; }
    out.push(pts[far]); k = far;
  }
  return out;
}
export function randomWalkablePoint(rng, filter) {
  for (let tries = 0; tries < 500; tries++) {
    const i = Math.floor(rng() * NAV.nx), j = Math.floor(rng() * NAV.nz);
    if (!NAV.walk[j * NAV.nx + i]) continue;
    const [x, z] = cellCenter(i, j);
    if (!filter || filter(x, z)) return [x, 0, z];
  }
  return [0, 0, 0];
}
