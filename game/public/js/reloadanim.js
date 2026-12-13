// VALCRUX — first-person hands + reload animations. Every legendary special gets its own themed reload;
// regular skins get a magazine swap whose style (tilt side, flourish, taps, spin) is derived from the skin.
import * as THREE from 'three';

const glove = new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.8 });
const sleeve = new THREE.MeshStandardMaterial({ color: 0x3a4250, roughness: 0.7 });
const cuff = new THREE.MeshStandardMaterial({ color: 0xff4655, emissive: 0x551018, roughness: 0.5 });
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = (t) => t * t * (3 - 2 * t);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// A gloved tactical hand wrapped around a grip, with a long sleeve that runs off the edge of the screen.
// side: 1 = right hand, -1 = left. grip: 'v' (vertical pistol grip) or 'h' (horizontal handguard).
const knuckle = new THREE.MeshStandardMaterial({ color: 0x3b3f46, roughness: 0.5, metalness: 0.2 });
const leather = new THREE.MeshStandardMaterial({ color: 0x2c2620, roughness: 0.7 });
const sleeveDark = new THREE.MeshStandardMaterial({ color: 0x2f3642, roughness: 0.85 });
const watchFace = new THREE.MeshStandardMaterial({ color: 0x0f1316, emissive: 0x34e0ff, emissiveIntensity: 0.5, roughness: 0.2 });
const seg = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 8);
const jacketMat = new THREE.MeshStandardMaterial({ color: 0xe0582e, roughness: 0.85 });
let _skin = null;
function skinMat() { // painted skin: warm base, darker underside, tendon lines, faint veins and arm hair
  if (_skin) return _skin;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 256, 0); // around the arm: top lighter, underside darker/pinker
  grd.addColorStop(0, '#b97a58'); grd.addColorStop(0.25, '#d39a74'); grd.addColorStop(0.5, '#c88a66'); grd.addColorStop(0.75, '#c58466'); grd.addColorStop(1, '#b97a58');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(${120 + Math.random() * 60 | 0},${70 + Math.random() * 40 | 0},${50 + Math.random() * 30 | 0},.08)`; g.fillRect(Math.random() * 256, Math.random() * 128, 2, 2); } // pores/freckles
  g.strokeStyle = 'rgba(150,95,75,.35)'; g.lineWidth = 3; for (const x of [150, 175]) { g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 4, 40, x - 6, 80, x + 2, 128); g.stroke(); } // tendons
  g.strokeStyle = 'rgba(95,110,150,.28)'; g.lineWidth = 2; g.beginPath(); g.moveTo(200, 0); g.bezierCurveTo(190, 30, 215, 60, 205, 128); g.moveTo(205, 60); g.lineTo(225, 95); g.stroke(); // veins
  g.strokeStyle = 'rgba(60,40,30,.35)'; g.lineWidth = 0.7; for (let i = 0; i < 260; i++) { const x = Math.random() * 120 + 10, y = Math.random() * 128; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y + 4); g.stroke(); } // fine hair on top
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  _skin = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, side: THREE.DoubleSide });
  return _skin;
}
export function buildArm(dir, side = 1, grip = 'v') {
  const g = new THREE.Group();
  const hand = new THREE.Group(); g.add(hand); hand.scale.setScalar(1.55); // real-hand size relative to the grip
  if (grip === 'h') { hand.rotation.set(Math.PI / 2, 0, side * 0.2); hand.position.y = -0.02; } // palm cups the handguard from below
  const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m; };
  // palm + back of the hand (slightly rounded block) and knuckle armour
  add(hand, new THREE.BoxGeometry(0.03, 0.075, 0.06), glove, side * 0.012, 0, 0.012);
  add(hand, seg(0.016, 0.05), glove, side * 0.024, 0, 0.012, 0, 0, 0).scale.set(0.6, 1, 1.6);
  add(hand, new THREE.BoxGeometry(0.008, 0.07, 0.016), knuckle, side * 0.03, 0, -0.016);
  for (let i = 0; i < 4; i++) add(hand, new THREE.SphereGeometry(0.007, 8, 6), knuckle, side * 0.03, 0.026 - i * 0.017, -0.02);
  // four fingers, three joints each, curled around the grip (from the outside, across the front, to the far side)
  const lens = [0.019, 0.021, 0.02, 0.016];
  for (let i = 0; i < 4; i++) {
    const f1 = new THREE.Group(); f1.position.set(side * 0.022, 0.026 - i * 0.017, -0.026); f1.rotation.y = side * 0.5; hand.add(f1);
    add(f1, seg(0.0075, lens[i]), glove, 0, 0, -lens[i] / 2, Math.PI / 2);
    const f2 = new THREE.Group(); f2.position.z = -lens[i]; f2.rotation.y = side * 1.15; f1.add(f2);
    add(f2, seg(0.007, lens[i] * 0.75), glove, 0, 0, -lens[i] * 0.37, Math.PI / 2);
    const f3 = new THREE.Group(); f3.position.z = -lens[i] * 0.75; f3.rotation.y = side * 0.9; f2.add(f3);
    add(f3, seg(0.0065, lens[i] * 0.55), glove, 0, 0, -lens[i] * 0.27, Math.PI / 2);
    add(f3, new THREE.SphereGeometry(0.0062, 6, 5), knuckle, 0, 0, -lens[i] * 0.55); // fingertip grip pad
  }
  // thumb wraps around the other side and rests along the frame
  const t1 = new THREE.Group(); t1.position.set(side * -0.002, 0.03, 0.02); t1.rotation.set(-0.5, side * -0.9, 0); hand.add(t1);
  add(t1, seg(0.009, 0.025), glove, 0, 0, -0.016, Math.PI / 2);
  const t2 = new THREE.Group(); t2.position.z = -0.03; t2.rotation.y = side * -0.5; t1.add(t2);
  add(t2, seg(0.008, 0.02), glove, 0, 0, -0.012, Math.PI / 2);
  // wrist: strap, cuff and (left hand) a watch
  const wrist = new THREE.Group(); wrist.position.set(side * 0.02, grip === 'h' ? -0.03 : -0.01, grip === 'h' ? 0.02 : 0.075); wrist.scale.setScalar(1.0); g.add(wrist);
  wrist.quaternion.setFromUnitVectors(V(0, 0, 1), dir.clone().normalize());
  add(wrist, new THREE.CylinderGeometry(0.03, 0.028, 0.035, 14), glove, 0, 0, 0.0, Math.PI / 2);
  add(wrist, new THREE.BoxGeometry(0.064, 0.012, 0.02), leather, 0, 0.0, 0.006).rotation.z = 0.3; // velcro strap
  if (side < 0) { add(wrist, new THREE.CylinderGeometry(0.014, 0.014, 0.008, 16), watchFace, 0, 0.032, 0.035); add(wrist, new THREE.BoxGeometry(0.02, 0.006, 0.045), leather, 0, 0.03, 0.035); }
  // bare forearm (skin with shading, tendons, veins and fine hair) up to a rolled-up jacket sleeve,
  // then the sleeve runs on off the edge of the screen (no visible cut-off)
  add(wrist, new THREE.CylinderGeometry(0.031, 0.033, 0.03, 16), cuff, 0, 0, 0.03, Math.PI / 2); // glove cuff
  const fore = add(wrist, new THREE.CylinderGeometry(0.029, 0.04, 0.26, 20, 1, true), skinMat(), 0, 0, 0.17, Math.PI / 2);
  fore.scale.set(1, 1, 0.82); // forearms are a little flatter than round
  add(wrist, new THREE.SphereGeometry(0.009, 8, 6), skinMat(), side * 0.027, 0.004, 0.05); // wrist bone
  // rolled-up sleeve: a few thick folds of jacket fabric
  for (const [z, r] of [[0.3, 0.047], [0.325, 0.05], [0.352, 0.048]]) add(wrist, new THREE.TorusGeometry(r, 0.014, 8, 20), jacketMat, 0, 0, z, 0, 0, Math.random());
  add(wrist, new THREE.CylinderGeometry(0.046, 0.06, 1.2, 16), jacketMat, 0, 0, 0.95, Math.PI / 2);
  add(wrist, new THREE.BoxGeometry(0.004, 0.004, 1.1), new THREE.MeshStandardMaterial({ color: 0x8a2a10 }), side * 0.05, 0.0, 0.95); // seam
  add(wrist, new THREE.BoxGeometry(0.05, 0.035, 0.02), new THREE.MeshStandardMaterial({ color: 0x3b4436, roughness: 0.9 }), 0, 0.05, 0.5).rotation.x = 0.1; // shoulder-strap tab
  // frost that can grow over the hand and forearm (Frostfang inspect)
  const frost = new THREE.Group(); frost.visible = false; g.add(frost); FROST_GROUPS.push(frost);
  for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.006 + Math.random() * 0.006, 0), iceBitMat); c.position.set(side * (0.03 + Math.random() * 0.02), 0.035 - Math.random() * 0.07, -0.03 + Math.random() * 0.05); c.rotation.set(Math.random() * 3, Math.random() * 3, 0); c.scale.z = 1.8; frost.add(c); }
  const fw = new THREE.Group(); fw.position.copy(wrist.position); fw.quaternion.copy(wrist.quaternion); frost.add(fw);
  for (let i = 0; i < 12; i++) { const a = Math.random() * Math.PI * 2, z = 0.04 + Math.random() * 0.24; const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.006 + Math.random() * 0.008, 0), iceBitMat); c.position.set(Math.cos(a) * 0.036, Math.sin(a) * 0.036, z); c.rotation.set(Math.random() * 3, Math.random() * 3, 0); c.scale.z = 2; fw.add(c); }
  for (let i = 0; i < 4; i++) { const ic = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.03 + Math.random() * 0.02, 5), iceBitMat); ic.position.set((Math.random() - 0.5) * 0.02, -0.04, 0.06 + i * 0.05); ic.rotation.x = Math.PI; fw.add(ic); } // icicles
  g.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return g;
}

// ---------- frozen hands: tint every hand material icy and grow the frost crystals (amt 0..1)
const FROST_GROUPS = [];
const iceBitMat = new THREE.MeshStandardMaterial({ color: 0xdff6ff, emissive: 0x5fb8ff, emissiveIntensity: 0.6, transparent: true, opacity: 0.85, roughness: 0.05, flatShading: true });
const ICE = new THREE.Color(0xcfeaff), ICE_EM = new THREE.Color(0x2a6fb0);
let frozenAmt = 0;
export function setHandsFrozen(amt) {
  if (Math.abs(amt - frozenAmt) < 0.001 && amt !== 0 && amt !== 1) return;
  frozenAmt = amt;
  const mats = [glove, knuckle, leather, cuff, sleeve, sleeveDark, jacketMat, _skin].filter(Boolean);
  for (const m of mats) {
    if (!m.userData.base) m.userData.base = { c: m.color.clone(), e: m.emissive.clone(), r: m.roughness };
    const b = m.userData.base;
    m.color.copy(b.c).lerp(m === _skin ? new THREE.Color(0xa8d8ff) : ICE, amt * 0.75);
    m.emissive.copy(b.e).lerp(ICE_EM, amt * 0.5); m.roughness = b.r + (0.15 - b.r) * amt;
  }
  for (const f of FROST_GROUPS) { f.visible = amt > 0.02; f.scale.setScalar(Math.max(0.001, amt)); }
}

// ---------- props held in the free hand
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.4, ...o });
const glowM = (c, k = 2) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k });
const PROPS = {
  bullet() { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 10), std(0xd9a441, { metalness: 0.9 })); c.rotation.x = Math.PI / 2; g.add(c);
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.02, 10), std(0xb87333, { metalness: 0.9 })); t.rotation.x = -Math.PI / 2; t.position.z = -0.035; g.add(t); return g; },
  bottle() { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.07, 12), std(0x3d8bff, { transparent: true, opacity: 0.8, metalness: 0 })));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.02, 10), std(0xffd23d, { metalness: 0 })); cap.position.y = 0.045; g.add(cap); return g; },
  star() { return new THREE.Mesh(new THREE.OctahedronGeometry(0.026), glowM(0xfff1a6, 3)); },
  bone() { const g = new THREE.Group(), m = std(0xefe6cf, { metalness: 0, roughness: 0.7 });
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.07, 8), m); g.add(c);
    for (const y of [-0.035, 0.035]) for (const x of [-0.007, 0.007]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), m); b.position.set(x, y, 0); g.add(b); } return g; },
  stinger() { const c = std(0x120c06); const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.06, 8), c); m.rotation.x = -Math.PI / 2; m.position.z = -0.02; g.add(m); for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) { const b = new THREE.Mesh(new THREE.ConeGeometry(0.0012, 0.005, 3), c); b.position.set(sd * 0.004 * (1 - i * 0.2), 0, -0.02 - i * 0.008); b.rotation.z = sd * 2.2; g.add(b); } return g; },
  coin() { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.004, 20), std(0xffc23d, { metalness: 1, roughness: 0.2 })); m.rotation.z = Math.PI / 2; const g = new THREE.Group(); g.add(m); return g; },
  ramrod() { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.3, 6), std(0xffc23d, { metalness: 0.9 })); m.rotation.x = Math.PI / 2; m.position.z = 0.06; const g = new THREE.Group(); g.add(m); return g; },
  shell() { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.04, 10), std(0xc0262e, { metalness: 0.1 })); c.rotation.x = Math.PI / 2; g.add(c);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 10), std(0xd9a441, { metalness: 0.9 })); b.rotation.x = Math.PI / 2; b.position.z = 0.02; g.add(b); return g; },
};

// rest positions of the hands (gun space)
const REST = {
  ar: { r: V(0, -0.08, 0.05), l: V(0, -0.05, -0.22) }, smg: { r: V(0, -0.08, 0.04), l: V(0, -0.05, -0.15) },
  sniper: { r: V(0, -0.08, 0.08), l: V(0, -0.05, -0.3) }, shotgun: { r: V(0, -0.08, 0.06), l: V(0, -0.05, -0.25) },
  pistol: { r: V(0, -0.075, 0.03), l: V(-0.02, -0.095, 0.045) }, knife: { r: V(0, -0.004, 0.03), l: null },
};
const OFF = V(-0.18, -0.4, 0.15); // where the free hand goes to grab the next thing (below the screen)

// Themed reloads. target/approach are gun-space; remove = part that comes off first; extra animates the gun's own parts.
const SPECIAL = {
  wyrmfang: { prop: 'bullet', toss: true, tilt: [0.12, 0.45, -0.12] }, // toss a round up, the dragon snaps it out of the air
  toyblaster: { screw: true, prop: 'mag', tilt: [0.3, 0, -0.35] },
  starlance: { ufo: true, prop: 'mag', tilt: [0, 0, 0],
    extra(k, P, t) { (P.rings || []).forEach((r, i) => r.rotation.z = t * (k > 0.75 ? 14 : 2) * (i % 2 ? -1 : 1)); } },
  bonereaper: { rocks: true, prop: 'mag', tilt: [0, 0, 0] },
  hiveswarm: { prop: 'stinger', remove: 'stinger', target: V(0, -0.004, -0.27), approach: V(0, 0, -0.12), tilt: [0.1, 0.6, -0.3] },
  arcadezapper: { prop: 'coin', target: V(0.02, 0.06, -0.05), approach: V(0, 0.08, 0), tilt: [0.25, 0, -0.5], sink: true,
    extra(k, P, t) { if (P.screenMat) { const on = k > 0.78 && k < 0.98; P.screenMat.color.setHSL(on ? (t * 3) % 1 : 0.37, 1, 0.5); P.screenMat.emissive.copy(P.screenMat.color); } } },
  neonpulse: { cell: true, prop: 'mag', tilt: [0, 0, 0] },
  gildedflintlock: { revolver: true, prop: 'mag', tilt: [0, 0, 0] },
};

function hashStr(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

export function setupHands(vmEntry, weapon, skinId) {
  const g = vmEntry.gun, grp = g.group;
  const rest = REST[weapon] || REST.ar;
  grp.updateMatrixWorld(true);
  const mb = new THREE.Box3().setFromObject(g.mag);
  const magC = mb.isEmpty() ? V(0, -0.08, -0.1) : mb.getCenter(new THREE.Vector3());
  const right = buildArm(V(0.3, -1, 0.55), 1, 'v'); right.position.copy(rest.r); grp.add(right);
  if (weapon === 'knife') { right.scale.setScalar(0.72); right.position.z += 0.025; } // smaller grip so the guard and handle show
  let left = null; if (rest.l) { left = buildArm(weapon === 'pistol' ? V(-0.4, -1, 0.5) : V(-0.45, -1, 0.45), -1, weapon === 'pistol' ? 'v' : 'h'); left.position.copy(rest.l); grp.add(left); }
  const spec = (g.model && SPECIAL[g.model]) || null;
  const h = hashStr(skinId || 'factory');
  const style = { side: h & 1 ? 1 : -1, taps: (h >> 1) % 3, twirl: (h >> 3) % 3 === 0, lift: 0.02 + ((h >> 5) % 3) * 0.03, spin: (h >> 7) % 2 === 1 };
  let prop = null;
  if (spec && spec.prop !== 'mag') { prop = PROPS[spec.prop](); prop.visible = false; grp.add(prop); }
  if (weapon === 'shotgun') { prop = PROPS.shell(); prop.visible = false; grp.add(prop); }
  if (spec && spec.revolver) { // six empties that get punched out together + a speedloader with six fresh rounds
    const brass = new THREE.MeshStandardMaterial({ color: 0xd9b050, metalness: 0.5, roughness: 0.3, emissive: 0x2a1c04, emissiveIntensity: 0.5 }), lead = new THREE.MeshStandardMaterial({ color: 0x8a8d92, metalness: 0.4, roughness: 0.5 });
    const round = (bullet) => { const g2 = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0043, 0.0043, 0.028, 12), brass); c.rotation.x = Math.PI / 2; g2.add(c);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.0016, 12), brass); rim.rotation.x = Math.PI / 2; rim.position.z = 0.014; g2.add(rim);
      if (bullet) { const bl = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), lead); bl.rotation.x = -Math.PI / 2; bl.position.z = -0.014; bl.scale.y = 1.6; g2.add(bl); } return g2; };
    const empties = []; for (let i = 0; i < 6; i++) { const e = round(false); e.visible = false; grp.add(e); empties.push(e); }
    const loader = new THREE.Group(); loader.visible = false; grp.add(loader);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.01, 24), new THREE.MeshStandardMaterial({ color: 0x1b1d22, metalness: 0.6, roughness: 0.4 })); body.rotation.x = Math.PI / 2; body.position.z = 0.02; loader.add(body);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.012, 16), new THREE.MeshStandardMaterial({ color: 0xc9cdd4, metalness: 0.8, roughness: 0.25 })); knob.rotation.x = Math.PI / 2; knob.position.z = 0.031; loader.add(knob);
    const loaded = []; for (let i = 0; i < 6; i++) { const ca = i / 6 * Math.PI * 2 + Math.PI / 3, rr = round(true); rr.position.set(Math.cos(ca) * 0.0115, Math.sin(ca) * 0.0115, 0); loader.add(rr); loaded.push(rr); }
    vmEntry.rev = { empties, loader, knob, loaded };
  }
  if (spec && spec.rocks) { // three jagged stones the hand drops into the bone maw
    const rocks = []; for (let i = 0; i < 3; i++) { const g2 = new THREE.DodecahedronGeometry(0.016, 0); const p = g2.attributes.position; for (let j = 0; j < p.count; j++) p.setXYZ(j, p.getX(j) * (0.8 + ((j * 7 + i * 3) % 5) * 0.1), p.getY(j) * (0.8 + ((j * 3 + i) % 4) * 0.1), p.getZ(j)); g2.computeVertexNormals();
      const rk = new THREE.Mesh(g2, new THREE.MeshStandardMaterial({ color: [0x5d5650, 0x4a4440, 0x6a5f55][i], roughness: 0.95, flatShading: true }));
      const crack = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.012, 0.002), new THREE.MeshStandardMaterial({ color: 0xff3b4a, emissive: 0xff3b4a, emissiveIntensity: 2 })); crack.rotation.z = 0.5; rk.add(crack);
      rk.visible = false; grp.add(rk); rocks.push(rk); }
    vmEntry.rocks = rocks;
  }
  if (spec && spec.ufo) { // a little flying saucer that delivers the rounds
    const ufo = new THREE.Group(); ufo.visible = false; ufo.scale.setScalar(0.55); grp.add(ufo);
    const hullM = new THREE.MeshStandardMaterial({ color: 0xc9d2e0, metalness: 0.9, roughness: 0.2 });
    const disc = new THREE.Mesh(new THREE.SphereGeometry(0.05, 28, 12), hullM); disc.scale.set(1, 0.22, 1); ufo.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.004, 8, 32), new THREE.MeshStandardMaterial({ color: 0x5b6470, metalness: 0.9, roughness: 0.3 })); rim.rotation.x = Math.PI / 2; ufo.add(rim);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.022, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.5, roughness: 0, clearcoat: 1, emissive: 0x2a6a8a, emissiveIntensity: 0.6 })); dome.position.y = 0.008; ufo.add(dome);
    const pilot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), new THREE.MeshStandardMaterial({ color: 0x7dff6a, emissive: 0x2a6a20 })); pilot.position.y = 0.014; ufo.add(pilot);
    const lights = []; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, l = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: i % 2 ? 0x5cf2ff : 0xa64bff, emissiveIntensity: 2 })); l.position.set(Math.cos(a) * 0.042, -0.004, Math.sin(a) * 0.042); ufo.add(l); lights.push(l); }
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.1, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); beam.position.y = -0.055; ufo.add(beam);
    const slugs = []; for (let i = 0; i < 3; i++) { const sl = new THREE.Group(); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.03, 10), new THREE.MeshStandardMaterial({ color: 0xe8eeff, metalness: 0.8, roughness: 0.2 })); sl.add(c); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0055, 0.012, 10), new THREE.MeshStandardMaterial({ color: 0xa64bff, emissive: 0xa64bff, emissiveIntensity: 2 })); tip.position.y = 0.021; sl.add(tip); const band = new THREE.Mesh(new THREE.TorusGeometry(0.006, 0.0012, 6, 12), new THREE.MeshStandardMaterial({ color: 0x5cf2ff, emissive: 0x5cf2ff, emissiveIntensity: 2 })); band.rotation.x = Math.PI / 2; sl.add(band); sl.visible = false; grp.add(sl); slugs.push(sl); }
    vmEntry.ufo = { ufo, beam, lights, slugs };
  }
  vmEntry.hands = { right, left, rest, magC, spec, style, prop, weapon };
}

const lerpKeys = (k, keys) => {
  for (let i = 1; i < keys.length; i++) if (k <= keys[i][0]) { const [t0, a] = keys[i - 1], [t1, b] = keys[i]; return a.clone().lerp(b, smooth(clamp((k - t0) / (t1 - t0), 0, 1))); }
  return keys[keys.length - 1][1].clone();
};

// Returns extra gun rotation/offset; moves hands, magazine and props. k = reload progress 0..1, or null when idle.
// toy blaster: water inside the globe drops from the top as level goes 1 -> 0
export function setWaterLevel(P, level) {
  if (!P || !P.water) return; const l = Math.max(0.03, Math.min(1, level)), R = P.R * 0.93;
  P.water.scale.set(Math.sqrt(l) * 0.98 + 0.02, l, Math.sqrt(l) * 0.98 + 0.02); P.water.position.y = 0.012 + P.R - R * (1 - l);
  P.bubbles.forEach((b, i) => { b.visible = l > 0.2; });
}
// toy blaster: water sloshes inside the globe when the gun moves (spring on the holder's world motion)
const _wp = new THREE.Vector3(), _wq = new THREE.Quaternion(), _we = new THREE.Euler();
function sloshWater(vm, P, t) {
  const s = vm.slosh || (vm.slosh = { last: null, lt: t, vx: 0, vz: 0, ax: 0, az: 0, py: 0, pp: 0 });
  const dt = Math.max(0.001, Math.min(0.05, (t || 0) - s.lt)); s.lt = t || 0;
  vm.holder.getWorldQuaternion(_wq); _we.setFromQuaternion(_wq, 'YXZ'); vm.holder.getWorldPosition(_wp);
  const cam = vm.holder.parent; const yaw = _we.y, pitch = _we.x;
  if (s.last) {
    let dy = yaw - s.last.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const dx = _wp.x - s.last.x, dyP = _wp.y - s.last.y, dp = pitch - s.last.pitch;
    s.vz += (dy * 6 + dx * 30) ; s.vx += (dp * 6 - dyP * 30);          // kick from turning / moving
  }
  s.last = { yaw, pitch, x: _wp.x, y: _wp.y };
  const k = 90, d = 7;                                                  // spring back to level, damped wobble
  s.vz += (-k * s.az - d * s.vz) * dt; s.vx += (-k * s.ax - d * s.vx) * dt;
  s.az = Math.max(-0.7, Math.min(0.7, s.az + s.vz * dt)); s.ax = Math.max(-0.7, Math.min(0.7, s.ax + s.vx * dt));
  P.water.rotation.set(s.ax, 0, s.az);
  if (P.bubbles) P.bubbles.forEach((b, i) => { b.position.x = Math.sin(i * 2.1) * 0.015 - s.az * 0.02; });
}
// hive swarm bee: blinks and looks around when idle, squints and bites on each shot, watches the hand on reload
function beeFace(vm, B, k, t) {
  const st = vm.beeSt || (vm.beeSt = { nextBlink: t + 1.5, blinkT: -9, lookT: 0, look: [0, 0], target: [0, 0] });
  const shot = t - (vm.lastShot || -9);
  if (t > st.lookT) { st.target = [(Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.6]; st.lookT = t + 0.7 + Math.random() * 1.8; }
  const tgt = k != null ? [-0.45 + Math.sin(t * 3) * 0.12, -0.3] : shot < 0.3 ? [0, -0.15] : st.target;
  st.look[0] += (tgt[0] - st.look[0]) * 0.2; st.look[1] += (tgt[1] - st.look[1]) * 0.2;
  B.looks.forEach(l => l.rotation.set(-st.look[1], st.look[0], 0));
  if (t > st.nextBlink) { st.blinkT = t; st.nextBlink = t + 1.8 + Math.random() * 3; }
  const bu = (t - st.blinkT) / 0.18; let lid = bu >= 0 && bu < 1 ? Math.sin(bu * Math.PI) : 0;
  if (shot < 0.22) lid = Math.max(lid, 0.55 * (1 - shot / 0.22));          // squints at every shot
  B.lids.forEach(l => l.rotation.x = -0.35 + lid * (Math.PI / 2 + 0.35));
  const mo = shot < 0.15 ? 0.6 : k != null ? 0.15 + Math.abs(Math.sin(t * 14)) * 0.35 : Math.max(0, Math.sin(t * 1.3)) * 0.1;
  B.mands.forEach((m, i) => m.rotation.z = (i ? -1 : 1) * mo);
  B.ants.forEach((a, i) => { a.rotation.x = Math.sin(t * 2.2 + i) * 0.15 + (shot < 0.25 ? -0.5 : 0) + (k != null ? 0.35 : 0); a.rotation.z = (i ? -1 : 1) * Math.sin(t * 1.7 + i * 2) * 0.12; });
  const buzz = shot < 0.35 ? 1 : k != null ? 0.5 : 0.06;
  B.wings.forEach((w, i) => { w.rotation.z = w.userData.rz + Math.sin(t * (buzz > 0.3 ? 95 : 5) + i) * 0.3 * buzz * w.userData.sd; });
}
export function animateHands(vmEntry, k, t) {
  const H = vmEntry.hands; if (!H) return { y: 0, rx: 0, ry: 0, rz: 0 };
  const g = vmEntry.gun, P = g.parts || {}, L = H.left, spec = H.spec, st = H.style;
  if (vmEntry.rev && k == null) { vmEntry.rev.empties.forEach(e => e.visible = false); vmEntry.rev.loader.visible = false; if (P.cyl) { P.cyl.position.set(0, 0.016, -0.031); P.cyl.rotation.set(0, 0, 0); } if (P.gate) P.gate.rotation.z = 0; if (P.hammer) P.hammer.rotation.x = 0; if (P.rod) P.rod.position.z = 0; }
  if (vmEntry.rocks && k == null) { vmEntry.rocks.forEach(r2 => r2.visible = false); (P.lids || []).forEach(l => l.rotation.z = 0); if (P.jaw) P.jaw.rotation.x = 0; }
  if (vmEntry.ufo && L && k == null) { L.visible = true; vmEntry.ufo.ufo.visible = false; vmEntry.ufo.slugs.forEach(s => s.visible = false); }
  // idle
  g.mag.position.set(0, 0, 0); g.mag.rotation.set(0, 0, 0); g.mag.visible = true;
  if (H.prop) H.prop.visible = false;
  for (const key of ['stinger', 'star']) if (P[key]) P[key].visible = true;
  // living dragon heads: always looking around, breathing, snapping now and then
  if (P.water) sloshWater(vmEntry, P, t);
  if (P.bee) beeFace(vmEntry, P.bee, k, t || 0);
  if (P.coil && k == null) { const tt = t || 0; P.coil.rotation.y = tt * 2; const fl = Math.random() < 0.08 ? 1.8 : 1; P.core.scale.setScalar(fl); P.halo.scale.setScalar(1 + Math.sin(tt * 9) * 0.15 * fl); if (P.needle) P.needle.rotation.z = -1.2 + Math.sin(tt * 3) * 0.08; if (P.lever) P.lever.position.z = 0.052; if (vmEntry.gun.mag) { vmEntry.gun.mag.position.set(0, 0, 0); vmEntry.gun.mag.visible = true; } }
  if (P.ball && k == null) { P.ball.position.set(0, 0.07, -0.08); P.ball.rotation.set(0, 0, 0); if (P.bubbles) P.bubbles.forEach((b, i) => { b.position.y = 0.03 + (((t || 0) * 0.02 + i * 0.019) % 0.06); }); }
  if (P.head) { const tt = t || 0; P.head.rotation.set(Math.sin(tt * 1.3) * 0.12 + Math.sin(tt * 3.1) * 0.03, Math.sin(tt * 0.8) * 0.28, Math.sin(tt * 0.6) * 0.1); }
  if (P.jaw) { const tt = t || 0, snap = Math.max(0, Math.sin(tt * 0.9) - 0.85) * 4; P.jaw.rotation.x = 0.18 + Math.sin(tt * 2.2) * 0.06 + snap * 0.5; }
  if (P.heads) { const tt = t || 0; P.heads.forEach((h, i) => { const ph = i * 2.1; h.head.rotation.set(Math.sin(tt * 1.5 + ph) * 0.15, h.side * 0.12 + Math.sin(tt * 0.9 + ph) * 0.35, Math.sin(tt * 0.7 + ph) * 0.15); const snap = Math.max(0, Math.sin(tt * 1.1 + ph * 1.7) - 0.8) * 5; h.jaw.rotation.x = 0.15 + Math.sin(tt * 2.6 + ph) * 0.07 + snap * 0.45; }); }
  if (spec && spec.extra) spec.extra(k == null ? 1 : k, P, t);
  if (k == null) { if (L) L.position.copy(H.rest.l); return { y: 0, rx: 0, ry: 0, rz: 0 }; }
  const env = Math.sin(clamp(k, 0, 1) * Math.PI);
  const rl = H.rest.l || V(0, -0.05, -0.2), off = rl.clone().add(OFF);

  if (H.weapon === 'shotgun') { // feed shells one by one into the loading port
    const port = V(0, -0.05, -0.08), n = 6, u = (k * n) % 1, inner = k < 0.95;
    const pos = u < 0.5 ? off.clone().lerp(port.clone().add(V(0, -0.06, 0.02)), smooth(u / 0.5)) : port.clone().add(V(0, -0.06 + (u - 0.5) * 0.1, 0.02));
    if (L) L.position.copy(inner ? pos : rl);
    H.prop.visible = inner && u < 0.85; H.prop.position.copy(pos).add(V(0, 0.03, -0.01));
    if (k > 0.86 && !spec) { // rack the pump: back and forward, gun kicks up a little
      const pu = Math.sin(clamp((k - 0.86) / 0.12, 0, 1) * Math.PI), back = pu * 0.07;
      g.mag.position.z = back; if (L) L.position.copy(rl).add(V(0, 0, back));
      return { y: -env * 0.05, rx: env * 0.1 + pu * 0.12, ry: 0, rz: env * 0.5 * (1 - pu) };
    }
    return { y: -env * 0.05, rx: env * 0.1, ry: 0, rz: env * 0.5 };
  }

  if (spec && spec.cell && g.mag) { // energy cell drops out of the grip, a fresh one is slapped in, then the charge knob is pulled and the bulb flares
    const drop = k < 0.12 ? 0 : k < 0.3 ? smooth((k - 0.12) / 0.18) : k < 0.42 ? 1 : k < 0.6 ? 1 - smooth((k - 0.42) / 0.18) : 0;
    g.mag.position.set(0, -drop * 0.16, drop * 0.05); g.mag.visible = !(k > 0.3 && k < 0.36);         // old cell falls away, new one comes up from below
    if (P.cellCore) P.cellCore.material.emissiveIntensity = k < 0.36 ? 0.4 : 1 + (k > 0.6 ? 2 : 0);
    const pull = k > 0.66 && k < 0.82 ? Math.sin((k - 0.66) / 0.16 * Math.PI) : 0; if (P.lever) P.lever.position.z = 0.052 + pull * 0.022;
    const flare = k > 0.76 && k < 0.95 ? Math.sin((k - 0.76) / 0.19 * Math.PI) : 0;
    if (P.core) P.core.scale.setScalar(1 + flare * 1.5); if (P.halo) P.halo.scale.setScalar(1 + flare * 2.5); if (P.cyan) P.cyan.emissiveIntensity = 1 + (k > 0.6 ? 1.2 + flare * 4 : 0);
    if (P.needle) P.needle.rotation.z = k < 0.36 ? 1.2 : 1.2 - (k > 0.6 ? Math.min(1, (k - 0.6) / 0.3) * 2.4 : 0);
    const cellAt = V(0, -0.09 - drop * 0.16, 0.065 + drop * 0.05), knob = V(0, 0.028 + 0.02, 0.075 + pull * 0.022);
    const hand = k < 0.6 ? cellAt.clone().add(V(0.02, -0.03, 0.03)) : knob.clone().add(V(0.02, 0.02, 0.03));
    if (L) L.position.copy(k < 0.1 ? rl.clone().lerp(hand, smooth(k / 0.1)) : k > 0.86 ? hand.lerp(rl, smooth(clamp((k - 0.86) / 0.12, 0, 1))) : hand);
    const tl = k < 0.1 ? smooth(k / 0.1) : k > 0.88 ? 1 - smooth((k - 0.88) / 0.12) : 1;
    return { y: -tl * 0.01, rx: tl * (k < 0.6 ? 0.3 : -0.1), ry: 0, rz: tl * 0.35 };
  }

  if (spec && spec.revolver && vmEntry.rev && P.cyl) { // swing the cylinder out, punch all six empties at once, drop six fresh rounds in with a speedloader, flick it shut
    const BY = 0.02, RV = vmEntry.rev, home = V(0, BY - 0.004, -0.031), outP = V(-0.03, BY - 0.02, -0.031);
    const sw = k < 0.1 ? smooth(k / 0.1) : k < 0.74 ? 1 : k < 0.8 ? 1 - smooth((k - 0.74) / 0.06) : 0;
    P.cyl.position.copy(home.clone().lerp(outP, sw)); P.cyl.rotation.y = -sw * 0.25;
    P.cyl.rotation.z = k > 0.78 && k < 0.95 ? (k - 0.78) * 30 * (1 - (k - 0.78) / 0.17) : 0;        // spins as it snaps home
    const cc = P.cyl.position, chamber = i => { const ca = i / 6 * Math.PI * 2 + Math.PI / 3; return V(cc.x + Math.cos(ca) * 0.0115, cc.y + Math.sin(ca) * 0.0115, cc.z); };
    if (P.rod) P.rod.position.z = k > 0.14 && k < 0.26 ? Math.sin((k - 0.14) / 0.12 * Math.PI) * 0.03 : 0;  // thumb slams the ejector
    RV.empties.forEach((e, i) => { const u = (k - 0.18) / 0.28; e.visible = u > 0 && u < 1; if (!e.visible) return;
      const p = chamber(i); e.position.set(p.x - u * 0.03 * (1 + i % 3 * 0.3), p.y - u * u * 0.22, p.z + 0.006 + Math.min(u, 0.15) * 0.25); e.rotation.set(u * (4 + i), u * (2 + i * 0.5), 0); });
    const ld = RV.loader; ld.visible = k > 0.4 && k < 0.7;
    const seat = V(cc.x, cc.y, cc.z + 0.004), start = seat.clone().add(V(-0.05, -0.08, 0.1));
    const lu = k < 0.4 ? 0 : k < 0.54 ? smooth((k - 0.4) / 0.14) : 1;
    ld.position.copy(start.lerp(seat, lu)); if (k > 0.6) ld.position.z += (k - 0.6) / 0.1 * 0.06;       // pulls away after release
    ld.rotation.set(0, -sw * 0.25, 0); RV.knob.rotation.z = k > 0.55 && k < 0.6 ? (k - 0.55) / 0.05 * 1.5 : 0;  // twist to release
    RV.loaded.forEach(rr => rr.visible = k < 0.6);                                                    // rounds stay in the cylinder (its own rims show)
    const handAt = k < 0.34 ? V(0.02, BY - 0.012, -0.15).add(V(0.0, -0.02, 0.02)) : k < 0.72 ? ld.position.clone().add(V(-0.025, -0.02, 0.03)) : outP.clone().add(V(-0.03, -0.01, 0.02));
    if (L) L.position.copy(k < 0.1 ? rl.clone().lerp(handAt, smooth(k / 0.1)) : k > 0.84 ? handAt.lerp(rl, smooth(clamp((k - 0.84) / 0.14, 0, 1))) : handAt);
    const tl = k < 0.08 ? smooth(k / 0.08) : k > 0.86 ? 1 - smooth((k - 0.86) / 0.14) : 1;
    const muzzleUp = k > 0.12 && k < 0.36 ? 0.55 : -0.12;                                          // muzzle up so the empties fall out, down to load
    const flick = k > 0.74 && k < 0.82 ? Math.sin((k - 0.74) / 0.08 * Math.PI) * 0.25 : 0;           // wrist flick closes it
    return { y: -tl * 0.03, rx: tl * muzzleUp, ry: 0, rz: tl * 0.35 - flick };
  }

  if (spec && spec.rocks && vmEntry.rocks) { // tilt rifle, maw opens, hand drops 3 stones in one by one, maw bites shut
    const UP = V(-Math.sin(0.75), Math.cos(0.75), 0), mawP = V(-0.03, 0.022, -0.03), open = k < 0.12 ? smooth(k / 0.12) : k > 0.8 ? 1 - smooth(clamp((k - 0.8) / 0.08, 0, 1)) : 1;
    (P.lids || []).forEach((l, i) => l.rotation.z = (i ? -1 : 1) * open * 1.1);
    if (P.jaw) P.jaw.rotation.x = open * 0.35;
    (P.eyes || []).forEach(e => e.material.emissiveIntensity = 2.5 + open * 3 + (k > 0.8 && k < 0.9 ? 4 : 0));
    let handAt = mawP.clone().addScaledVector(UP, 0.065).add(V(-0.1, 0.02, 0.075));
    vmEntry.rocks.forEach((rk, i) => {
      const t0 = 0.18 + i * 0.2, u = (k - t0) / 0.2;         // pick (hand comes in holding it), release, fall
      if (u < 0 || u > 1) { rk.visible = false; return; } rk.visible = true;
      const hold = mawP.clone().addScaledVector(UP, 0.065).add(V(0, 0, 0.015));
      if (u < 0.45) { const from = hold.clone().add(V(-0.04, -0.03, 0.1)); rk.position.copy(from.lerp(hold, smooth(u / 0.45))); handAt = rk.position.clone().add(V(-0.1, 0.01, 0.07)); }
      else { const f = (u - 0.45) / 0.55; rk.position.copy(hold.clone().lerp(mawP, f * f)); if (f > 0.85) rk.visible = false; handAt = hold.clone().add(V(-0.1, 0.02, 0.075)); }
      rk.rotation.set(u * 6 + i, u * 4, i);
    });
    if (L) L.position.copy(k < 0.12 ? rl.clone().lerp(handAt, smooth(k / 0.12)) : k > 0.82 ? handAt.lerp(rl, smooth(clamp((k - 0.82) / 0.12, 0, 1))) : handAt);
    const tl = k < 0.1 ? smooth(k / 0.1) : k > 0.86 ? 1 - smooth((k - 0.86) / 0.14) : 1;
    return { y: tl * 0.01, rx: tl * 0.2, ry: 0, rz: -tl * 0.75 };
  }

  if (spec && spec.ufo && vmEntry.ufo) { // roll the rifle on its side; a saucer flies in and drops 3 rounds into the pod
    const U = vmEntry.ufo, port = V(-0.052, 0.004, -0.05);            // pod slot (gun space); after the roll, gun -x is "up" on screen
    const roll = k < 0.14 ? smooth(k / 0.14) : k > 0.86 ? 1 - smooth((k - 0.86) / 0.14) : 1;
    const hover = port.clone().add(V(-0.09, 0, 0)), enter = hover.clone().add(V(-0.25, 0, 0.5)), leave = hover.clone().add(V(-0.3, 0, -0.6));
    const fin = k < 0.16 ? 0 : k < 0.32 ? smooth((k - 0.16) / 0.16) : 1, fout = k < 0.76 ? 0 : smooth(clamp((k - 0.76) / 0.12, 0, 1));
    U.ufo.visible = k > 0.15 && k < 0.88;
    U.ufo.position.copy(enter.clone().lerp(hover, fin).lerp(leave, fout));
    U.ufo.position.x += Math.sin(t * 6) * 0.004; U.ufo.position.z += Math.cos(t * 5) * 0.004;   // hovering wobble
    U.ufo.rotation.set(0, t * 4, Math.PI / 2 + (1 - fin) * 0.4 - fout * 0.5);                     // spins, tilts on arrival/exit
    U.lights.forEach((l, i) => l.material.emissiveIntensity = 1 + ((Math.floor(t * 10) + i) % 4 === 0 ? 3 : 0));
    const beamOn = k > 0.34 && k < 0.74; U.beam.visible = beamOn; U.beam.material.opacity = beamOn ? 0.18 + Math.sin(t * 20) * 0.06 : 0;
    U.slugs.forEach((sl, i) => {                                                                     // each round drops down the beam into the pod
      const t0 = 0.36 + i * 0.12, u = (k - t0) / 0.1;
      sl.visible = u > 0 && u < 1; if (!sl.visible) return;
      sl.position.copy(hover.clone().lerp(port, u * u)); sl.position.z += (i - 1) * 0.015; sl.rotation.set(0, 0, Math.PI / 2 + u * 0.3);
    });
    if (L) { L.position.copy(rl); L.visible = roll < 0.35; }                  // support hand lets go while the rifle is on its side
    return { y: roll * 0.04, rx: roll * 0.1, ry: 0, rz: -roll * 0.95 };
  }

  if (spec && spec.screw && P.ball) { // unscrew the water ball, lift it away, bring a full one, screw it back on
    const rest = V(0, 0.07, -0.08), top = rest.clone().add(V(0, 0.11, 0));
    const lift = k < 0.12 ? 0 : k < 0.32 ? smooth((k - 0.12) / 0.2) * 0.04 : k < 0.6 ? 0.04 : k < 0.8 ? 0.04 * (1 - smooth((k - 0.6) / 0.2)) : 0; // rises while unscrewing / sinks while screwing
    const away = k < 0.32 ? 0 : k < 0.44 ? smooth((k - 0.32) / 0.12) : k < 0.5 ? 1 : k < 0.6 ? 1 - smooth((k - 0.5) / 0.1) : 0; // carried off-screen and back
    const offB = rest.clone().add(V(-0.25, -0.3, 0.2));
    const bp = rest.clone().add(V(0, lift, 0)).lerp(offB, away);
    P.ball.position.copy(bp);
    const twist = k < 0.32 ? smooth((k - 0.12) / 0.2) * Math.PI * 3 : k > 0.6 && k < 0.8 ? (1 - smooth((k - 0.6) / 0.2)) * Math.PI * 3 : 0;
    P.ball.rotation.y = k > 0.12 ? twist : 0;
    if (k > 0.47) setWaterLevel(P, 1);                                         // the new ball is full
    const hand = bp.clone().add(V(-0.06, 0.04, 0.0)); hand.x += Math.sin(twist * 2) * 0.006; // fingers on the side of the globe
    if (L) L.position.copy(k < 0.08 ? rl.clone().lerp(hand, smooth(k / 0.08)) : k > 0.86 ? hand.lerp(rl, smooth((k - 0.86) / 0.14)) : hand);
    const [tx, ty, tz] = spec.tilt;
    return { y: -env * 0.03, rx: env * tx, ry: env * ty, rz: env * tz };
  }

  if (spec && spec.toss) { // hand fetches a round, flicks it up; the head lunges, jaws snap shut on it, then it chews
    const toss = V(-0.07, -0.03, -0.34), up = toss.clone().add(V(0.01, 0.05, -0.02));
    const pos = k < 0.45 ? lerpKeys(k, [[0, rl], [0.22, off], [0.32, off], [0.42, toss], [0.45, up]]) : lerpKeys(k, [[0.45, up], [0.52, up.clone().add(V(0, -0.02, 0.02))], [0.8, rl]]);
    if (L) L.position.copy(pos);
    // head lunge (pivot at the neck) and jaw
    const lunge = k < 0.5 ? 0 : k < 0.64 ? smooth((k - 0.5) / 0.14) : k < 0.7 ? 1 : k < 0.88 ? 1 - smooth((k - 0.7) / 0.18) : 0;
    const th = lunge * 0.95;
    if (P.head) { P.head.rotation.x = th; if (k > 0.68 && k < 0.9) P.head.rotation.y = Math.sin((k - 0.68) * 90) * 0.1 * (1 - (k - 0.68) / 0.22); } // chew & shake
    if (P.jaw) P.jaw.rotation.x = k > 0.52 && k < 0.655 ? 0.22 + 0.75 * smooth(clamp((k - 0.52) / 0.08, 0, 1)) : k >= 0.655 && k < 0.68 ? -0.02 : k >= 0.68 && k < 0.86 ? 0.06 + Math.abs(Math.sin((k - 0.68) * 55)) * 0.18 : 0.22;
    // the round: in hand, then flying in an arc, caught in the mouth at k=0.655
    const mouth = V(0, 0.03 + 0.15 * Math.sin(0.95), -0.45 - 0.15 * Math.cos(0.95)).add(V(0, -0.01, 0));
    if (H.prop) {
      H.prop.visible = k > 0.32 && k < 0.655;
      if (k <= 0.45) { H.prop.position.copy(pos).add(V(0.015, 0.03, -0.02)); H.prop.rotation.set(-0.6, 0, 0); }
      else { const u = clamp((k - 0.45) / 0.205, 0, 1), a = up.clone().add(V(0.015, 0.03, -0.02));
        H.prop.position.copy(a).lerp(mouth, u); H.prop.position.y += Math.sin(u * Math.PI) * 0.16 + (u > 0.7 ? 0 : 0);
        H.prop.rotation.set(-0.6 + u * Math.PI * 5, u * 2, 0); } // tumbling through the air
    }
    const [tx, ty, tz] = spec.tilt, env = Math.sin(clamp(k, 0, 1) * Math.PI);
    return { y: -env * 0.03, rx: env * tx, ry: env * ty, rz: env * tz };
  }

  if (spec && spec.prop !== 'mag') {
    const tgt = spec.target, app = tgt.clone().add(spec.approach);
    const rem = spec.remove && P[spec.remove] ? P[spec.remove] : null;
    const keys = rem
      ? [[0, rl], [0.15, tgt], [0.33, off], [0.45, off], [0.62, app], [0.8, tgt], [1, rl]]
      : [[0, rl], [0.25, off], [0.45, off], [0.65, app], [0.82, tgt], [1, rl]];
    let pos = lerpKeys(k, keys);
    if (spec.ram && k > 0.65 && k < 0.85) pos.z += Math.abs(Math.sin((k - 0.65) / 0.2 * Math.PI * 3)) * 0.08; // pump the ramrod
    if (L) L.position.copy(pos);
    // the removed part rides in the hand, then the new one is carried in and snaps back on
    if (rem) { rem.visible = !(k > 0.15 && k < 0.8); }
    const carrying = rem ? (k > 0.15 && k < 0.33) || (k > 0.45 && k < 0.8) : (k > 0.4 && k < (spec.sink ? 0.86 : 0.82));
    if (H.prop) {
      H.prop.visible = carrying; H.prop.position.copy(pos).add(V(0, 0.035, -0.02)); H.prop.rotation.set(0, 0, 0);
      if (spec.sink && k > 0.75) H.prop.position.lerp(tgt, smooth(clamp((k - 0.75) / 0.1, 0, 1)));
      if (spec.pour && k > 0.62 && k < 0.82) H.prop.rotation.z = 2.2 * Math.sin((k - 0.62) / 0.2 * Math.PI);
      if (spec.ram) H.prop.position.copy(pos).add(V(0, 0.03, 0));
    }
    const [tx, ty, tz] = spec.tilt;
    return { y: -env * 0.04, rx: env * tx, ry: env * ty, rz: env * tz };
  }

  if (!spec) return regularReload(H, g, L, k, rl, off);
  // magazine swap (Neon Pulse cell): grab, pull down and out, come back with a fresh one, seat it
  const grab = H.magC.clone().add(V(0, -0.05, 0)), app = grab.clone().add(V(0, -0.12, 0.02));
  const keys = [[0, rl], [0.15, grab], [0.32, off], [0.45, off], [0.65, app], [0.78, grab]];
  let pos;
  if (k < 0.78) pos = lerpKeys(k, keys);
  else { // optional slaps on the bottom, then back to the handguard
    const u = (k - 0.78) / 0.22, taps = st.taps;
    pos = grab.clone(); if (taps && u < 0.6) pos.y -= Math.abs(Math.sin(u / 0.6 * Math.PI * taps)) * 0.04;
    if (u >= 0.6) pos.lerp(rl, smooth((u - 0.6) / 0.4));
  }
  if (L) L.position.copy(pos);
  const holding = k > 0.15 && k < 0.78;
  g.mag.visible = !(k > 0.3 && k < 0.47); // old one tossed, new one appears in hand
  if (holding) { const d = pos.clone().sub(grab); g.mag.position.copy(d); if (st.spin && k > 0.45 && k < 0.65) g.mag.rotation.z = (k - 0.45) / 0.2 * Math.PI * 2; }
  const twirl = st.twirl && k > 0.33 && k < 0.6 ? smooth((k - 0.33) / 0.27) * Math.PI * 2 * st.side : 0;
  return { y: -env * 0.06 + env * st.lift * 0.5, rx: env * 0.2, ry: 0, rz: env * 0.45 * st.side + twirl };
}

// ============================================================ regular skins: one detailed reload per gun type
// (every non-legendary skin of a gun reloads exactly the same way; only the colours differ)
function regularReload(H, g, L, k, rl, off) {
  const w = H.weapon, mc = H.magC, grab = mc.clone().add(V(0, -0.045, 0.005));
  const tiltKeys = (keys) => { for (let i = 1; i < keys.length; i++) if (k <= keys[i][0]) { const [t0, a] = keys[i - 1], [t1, b] = keys[i], u = smooth(clamp((k - t0) / (t1 - t0), 0, 1)); return a.map((v, j) => v + (b[j] - v) * u); } return keys[keys.length - 1][1]; };
  const dropMag = (t0, t1) => { // old mag falls free, tumbling, then is gone
    if (k > t0 && k < t1) { const u = (k - t0) / (t1 - t0); g.mag.position.set(-u * 0.04, -u * 0.05 - u * u * 0.35, u * 0.04); g.mag.rotation.set(u * 1.4, 0, -u * 0.8); g.mag.visible = u < 0.95; return true; }
    return false;
  };
  const carryMag = (pos) => { const d = pos.clone().sub(grab); g.mag.position.copy(d); g.mag.rotation.set(0.25 * Math.max(0, d.length() * 4 - 0.1), 0, 0); g.mag.visible = true; };
  let pos, tilt;
  if (w === 'ar' || w === 'smg') {
    const ch = w === 'ar' ? V(0.0, 0.055, 0.1) : V(0.035, 0.03, -0.03);          // charging handle (AR: rear top; SMG: side tube)
    const chBack = ch.clone().add(V(0, 0, w === 'ar' ? 0.06 : 0.05));
    pos = lerpKeys(k, [[0, rl], [0.1, grab], [0.16, grab], [0.32, off], [0.42, off], [0.56, grab.clone().add(V(0, -0.1, 0.03))], [0.63, grab.clone().add(V(0, -0.008, 0))],
      [0.66, grab], [0.69, grab.clone().add(V(0, -0.018, 0))], [0.71, grab], [0.79, ch], [0.84, chBack], [0.87, chBack], [0.9, ch], [1, rl]]);
    g.mag.visible = true; g.mag.position.set(0, 0, 0); g.mag.rotation.set(0, 0, 0);
    if (!dropMag(0.14, 0.38)) { if (k > 0.38 && k < 0.42) g.mag.visible = false; else if (k >= 0.42 && k < 0.66) carryMag(pos); }
    tilt = tiltKeys([[0, [0, 0, 0, 0]], [0.12, [-0.03, 0.18, 0, 0.55]], [0.6, [-0.05, 0.25, 0.05, 0.5]], [0.68, [-0.04, 0.32, 0, 0.45]], [0.76, [-0.02, 0.1, -0.25, -0.35]], [0.88, [-0.02, 0.18, -0.2, -0.4]], [1, [0, 0, 0, 0]]]);
  } else if (w === 'sniper') {
    const knob = V(0.07, -0.004, 0.07), up = knob.clone().add(V(-0.01, 0.04, 0)), back = up.clone().add(V(0, 0, 0.08));
    pos = lerpKeys(k, [[0, rl], [0.08, knob], [0.12, up], [0.18, back], [0.22, back], [0.3, grab], [0.36, off], [0.5, off], [0.64, grab.clone().add(V(0, -0.1, 0.02))], [0.7, grab], [0.73, grab.clone().add(V(0, -0.015, 0))], [0.75, grab], [0.81, back], [0.87, up], [0.9, knob], [1, rl]]);
    g.mag.visible = true; g.mag.position.set(0, 0, 0); g.mag.rotation.set(0, 0, 0);
    if (k > 0.28 && k < 0.36) carryMag(pos); else if (k >= 0.36 && k < 0.5) g.mag.visible = false; else if (k >= 0.5 && k < 0.7) carryMag(pos);
    tilt = tiltKeys([[0, [0, 0, 0, 0]], [0.1, [-0.02, 0.05, -0.1, -0.35]], [0.22, [-0.02, 0.05, -0.12, -0.4]], [0.32, [-0.04, 0.2, 0, 0.35]], [0.72, [-0.04, 0.22, 0.05, 0.4]], [0.8, [-0.02, 0.05, -0.1, -0.35]], [0.9, [-0.01, 0.08, -0.1, -0.3]], [1, [0, 0, 0, 0]]]);
  } else { // pistol: thumb the release, mag drops, slam a fresh one in, rack the slide
    const slide = V(0.0, 0.03, 0.05), slideBack = slide.clone().add(V(0, 0, 0.045));
    pos = lerpKeys(k, [[0, rl], [0.12, off], [0.4, off], [0.58, grab.clone().add(V(0, -0.1, 0.02))], [0.64, grab], [0.66, grab.clone().add(V(0, 0.01, 0))], [0.7, grab], [0.78, slide], [0.84, slideBack], [0.88, slideBack], [0.92, slide], [1, rl]]);
    g.mag.visible = true; g.mag.position.set(0, 0, 0); g.mag.rotation.set(0, 0, 0);
    if (!dropMag(0.06, 0.3)) { if (k >= 0.3 && k < 0.42) g.mag.visible = false; else if (k >= 0.42 && k < 0.64) carryMag(pos); }
    tilt = tiltKeys([[0, [0, 0, 0, 0]], [0.08, [0.0, 0.3, 0.15, 0.2]], [0.3, [-0.02, 0.15, 0.1, 0.25]], [0.62, [-0.03, 0.3, 0.05, 0.3]], [0.7, [-0.03, 0.35, 0.05, 0.3]], [0.8, [-0.01, 0.15, -0.3, -0.3]], [0.9, [-0.01, 0.2, -0.3, -0.35]], [1, [0, 0, 0, 0]]]);
  }
  if (L) L.position.copy(pos);
  return { y: tilt[0], rx: tilt[1], ry: tilt[2], rz: tilt[3] };
}

// ============================================================ knives: draw (unique per knife) + inspect
const KNIFE_SPECIAL_DRAW = {
  // baton twirl: comes up spinning end over end like a twirled cane, then the hook taps twice
  candycane: (u, o) => { const e = smooth(u); o.y = -(1 - e) * 0.3; o.spinZ = (1 - e) * Math.PI * 6; o.rx = u > 0.75 ? Math.sin((u - 0.75) / 0.25 * Math.PI * 2) * 0.25 : 0; },
  // frost forms: the blade grows out of nothing with a shivering spin
  frostfang: (u, o) => { const f = clamp(u / 0.75, 0, 1); o.tossY = (1 - f * f) * 0.55; o.tossX = (1 - f) * -0.05; o.spinX = (1 - f) * Math.PI * 3; o.hideHand = u < 0.75; if (u > 0.75) o.y -= Math.sin((u - 0.75) / 0.25 * Math.PI) * 0.03; }, // dropped from above, caught (hand dips with the weight)
};
export function knifeDrawStyle(skinId, model) {
  const h = hashStr('draw:' + (skinId || 'factory'));
  return { model, entry: h % 5, axis: (h >> 3) % 3, spins: 1 + ((h >> 5) % 3), toss: ((h >> 7) % 2) === 1, dir: (h >> 8) & 1 ? 1 : -1, wobble: (h >> 9) % 3 };
}
// u = 0..1 progress of the draw. Returns pose offsets for the holder and spins for the knife itself.
export function knifeDrawPose(st, u) {
  const o = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, spinX: 0, spinY: 0, spinZ: 0, scale: 1, hideHand: false, tossX: 0, tossY: 0, tossZ: 0 };
  if (u >= 1) return o;
  if (KNIFE_SPECIAL_DRAW[st.model]) { const keep = o.hideHand; KNIFE_SPECIAL_DRAW[st.model](u, o); if (st.model !== 'frostfang') o.hideHand = u < 0.6; return o; }
  const e = smooth(clamp(u / 0.75, 0, 1)), rest = 1 - e;
  // where it comes from
  [[0, -0.35, 0], [0.35, -0.1, 0], [-0.3, 0.2, 0], [0, 0.05, 0.35], [0.25, -0.3, -0.1]][st.entry].forEach((v, i) => { o['xyz'[i]] += v * rest; });
  // the spin (flip end over end / flat spin / barrel roll), several turns
  o['spin' + 'XYZ'[st.axis]] = rest * Math.PI * 2 * st.spins * st.dir;
  if (st.toss) { o.tossY += Math.sin(clamp(u / 0.75, 0, 1) * Math.PI) * 0.14; o.hideHand = u < 0.7; } else o.hideHand = u < 0.45;
  // a little settle at the end, different per knife
  if (u > 0.75) { const w = (u - 0.75) / 0.25, s = Math.sin(w * Math.PI * (st.wobble + 1)) * (1 - w);
    if (st.wobble === 0) o.rz += s * 0.3; else if (st.wobble === 1) o.rx += s * 0.25; else o.y += s * 0.02; }
  return o;
}
// inspect: bring the blade up, show one side, flip to the other, a flourish, then back
export function knifeInspectPose(st, u) {
  const o = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, spinX: 0, spinY: 0, spinZ: 0, scale: 1, hideHand: false, tossX: 0, tossY: 0, tossZ: 0 };
  if (u <= 0 || u >= 1) return o;
  if (st.model === 'frostfang') { // hold it up and it shakes harder and harder... then frost bursts over your hands
    const up = smooth(clamp(u / 0.12, 0, 1)) * (1 - smooth(clamp((u - 0.85) / 0.15, 0, 1)));
    o.x = -0.08 * up; o.y = 0.05 * up; o.z = 0.03 * up; o.rx = 0.45 * up; o.ry = -0.35 * up;
    if (u > 0.15 && u < 0.62) { const s = (u - 0.15) / 0.47, amp = 0.002 + s * s * 0.012; o.x += Math.sin(u * 310) * amp; o.y += Math.sin(u * 270 + 1) * amp; o.rz = Math.sin(u * 290) * amp * 6; }
    if (u >= 0.62 && u < 0.7) { const k = (u - 0.62) / 0.08; o.y -= Math.sin(k * Math.PI) * 0.02; } // the jolt as it freezes
    return o;
  }
  if (st.model === 'candycane') { // bring it up, flip it (a toss-and-catch twirl), then grab and snap it
    const up = smooth(clamp(u / 0.12, 0, 1)) * (1 - smooth(clamp((u - 0.88) / 0.12, 0, 1)));
    o.x = -0.09 * up; o.y = 0.06 * up; o.z = 0.04 * up; o.ry = -0.7 * up;
    if (st.replace) { // broken cane: toss it away over the shoulder, then pull out a fresh one
      if (u > 0.12 && u < 0.45) { const f = (u - 0.12) / 0.33; o.hideHand = true; o.tossX = f * 0.5; o.tossY = Math.sin(f * Math.PI * 0.8) * 0.25 - f * f * 0.2; o.tossZ = -f * 0.3; o.spinX = f * 9; o.spinZ = f * 5; o.scale = 1 - f * 0.3; }
      else if (u >= 0.45 && u < 0.55) o.scale = 0.001; // empty hand for a beat
      else if (u >= 0.55 && u < 0.8) { const f = smooth((u - 0.55) / 0.25); o.tossY = -(1 - f) * 0.3; o.spinY = (1 - f) * Math.PI * 2; }
      return o;
    }
    if (u > 0.15 && u < 0.42) { const f = (u - 0.15) / 0.27; o.spinZ = smooth(f) * Math.PI * 2; o.tossY = Math.sin(f * Math.PI) * 0.12; o.hideHand = f > 0.1 && f < 0.9; } // flipped up and caught
    if (u > 0.5 && u < 0.6) { const b = (u - 0.5) / 0.1; o.rz = -b * 0.35; o.rx = b * 0.2; }      // bending...
    if (u >= 0.6 && u < 0.7) { const b = 1 - (u - 0.6) / 0.1; o.rz = -0.35 * b + Math.sin(u * 120) * 0.04 * b; o.rx = 0.2 * b; } // ...SNAP
    return o;
  }
  // simple, calm inspect: bring the knife slightly out toward the centre, give it a small twist, ease back
  const out = smooth(clamp(u / 0.2, 0, 1)) * (1 - smooth(clamp((u - 0.8) / 0.2, 0, 1)));
  o.x = -0.04 * out; o.y = 0.025 * out; o.z = -0.02 * out; o.ry = -0.25 * out;
  o.rz = Math.sin(clamp((u - 0.15) / 0.7, 0, 1) * Math.PI) * 0.45;          // slow twist over and back
  o.rx = Math.sin(clamp((u - 0.15) / 0.7, 0, 1) * Math.PI * 2) * 0.06;
  return o;
}
