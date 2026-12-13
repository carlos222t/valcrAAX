// VALCRUX — legendary "special" skins that change the whole weapon shape (original designs).
// Each builder adds parts to ctx.grp (and the magazine to ctx.magGroup) and returns muzzle/rail/charm info.
// Weapon space: forward is -z, up is +y, origin near the grip.
import * as THREE from 'three';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.3, ...o });
const glow = (color, k = 1.6) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k });
const stripeTex = (a, b, n = 8) => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = a; g.fillRect(0, 0, 64, 64); g.fillStyle = b;
  for (let i = -64; i < 128; i += 64 / n * 2) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64 / n, 0); g.lineTo(i + 64 / n + 32, 64); g.lineTo(i + 32, 64); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
};
function mesh(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cylZ = (r1, r2, l, s = 12) => { const g = new THREE.CylinderGeometry(r1, r2, l, s); g.rotateX(Math.PI / 2); return g; };
const sph = (r, s = 12) => new THREE.SphereGeometry(r, s, Math.max(6, s - 4));
const cone = (r, h, s = 8) => new THREE.ConeGeometry(r, h, s);
const torusZ = (R, r) => new THREE.TorusGeometry(R, r, 8, 20);

// ---- shared dragon pieces (Wyrmfang AR and shotgun)
function dragonMats() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#5a0a0d'; g.fillRect(0, 0, 128, 128);
  for (let y = -8; y < 136; y += 12) for (let x = ((y / 12) % 2) * 8 - 16; x < 140; x += 16) {
    const gr = g.createRadialGradient(x, y - 4, 1, x, y, 11); gr.addColorStop(0, '#c4262c'); gr.addColorStop(0.7, '#8a0f14'); gr.addColorStop(1, '#2a0406');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, 9, 0, Math.PI); g.lineTo(x - 9, y - 6); g.lineTo(x + 9, y - 6); g.fill();
    g.strokeStyle = 'rgba(255,176,46,.25)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 8, 0.3, Math.PI - 0.3); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(3, 2);
  return { red: new THREE.MeshStandardMaterial({ map: t, roughness: 0.35, metalness: 0.45 }), redS: new THREE.MeshStandardMaterial({ color: 0x8a0f14, roughness: 0.4, metalness: 0.4 }),
    gold: std(0xffb02e, { metalness: 0.85, roughness: 0.25 }), horn: std(0x2a1a12, { metalness: 0.2, roughness: 0.5 }), bone: std(0xf1e6c8, { metalness: 0, roughness: 0.4 }), dark: std(0x2a0406),
    membrane: new THREE.MeshStandardMaterial({ color: 0x6a0a10, roughness: 0.6, transparent: true, opacity: 0.85, side: THREE.DoubleSide, emissive: 0x300004 }) };
}
const dTube = (parent, pts, r, mat) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 24, r, 8, false), mat); parent.add(m); return m; };
function dragonHead(parent, D, x, y, z, sc = 1, eye = 0xffd23d) { // full horned head on a pivot with a hinged jaw
  const head = new THREE.Group(); head.position.set(x, y, z); head.scale.setScalar(sc); parent.add(head);
  const skull = mesh(head, sph(0.042, 16), D.red, 0, 0.012, -0.03); skull.scale.set(1, 0.85, 1.25);
  mesh(head, box(0.052, 0.034, 0.1), D.redS, 0, 0.006, -0.1, -0.08);
  mesh(head, box(0.056, 0.012, 0.11), D.gold, 0, -0.012, -0.1);
  for (const sd of [-1, 1]) {
    mesh(head, sph(0.006, 8), D.dark, sd * 0.014, 0.022, -0.148);
    mesh(head, box(0.022, 0.01, 0.05), D.horn, sd * 0.024, 0.038, -0.055, 0.25, 0, sd * -0.3);
    mesh(head, sph(0.011, 10), glow(eye, 2.6), sd * 0.03, 0.026, -0.05);
    mesh(head, box(0.003, 0.014, 0.004), D.dark, sd * 0.04, 0.026, -0.052);
    dTube(head, [[sd * 0.025, 0.045, -0.02], [sd * 0.04, 0.08, 0.03], [sd * 0.045, 0.09, 0.09], [sd * 0.035, 0.07, 0.13]], 0.007, D.horn);
    for (let k = 0; k < 4; k++) mesh(head, cone(0.005, 0.03, 4), D.gold, sd * (0.04 + k * 0.004), -k * 0.012, k * 0.012, 0.6, 0, sd * 1.2);
  }
  for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) mesh(head, cone(0.004, 0.016, 4), D.bone, sd * 0.021, -0.02, -0.06 - i * 0.015, Math.PI);
  mesh(head, sph(0.015, 10), glow(0xff6a1a, 3), 0, -0.02, -0.06);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.022, -0.02); jaw.rotation.x = 0.22; head.add(jaw);
  mesh(jaw, box(0.046, 0.016, 0.11), D.redS, 0, -0.008, -0.07);
  mesh(jaw, box(0.03, 0.004, 0.08), std(0xc0405a, { roughness: 0.6 }), 0, 0.002, -0.06);
  for (let i = 0; i < 5; i++) for (const sd of [-1, 1]) mesh(jaw, cone(0.0035, 0.014, 4), D.bone, sd * 0.018, 0.01, -0.06 - i * 0.016);
  return { head, jaw };
}

const dTubeS = (parent, pts, r, mat) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 20, r, 8, false), mat); parent.add(m); return m; };
export const SPECIALS = {
  // ---------------- Shotgun version of Wyrmfang: a two-headed dragon pump gun
  wyrmfangShotgun({ grp, magGroup }) {
    const D = dragonMats();
    // receiver: thick scaled chest with gold belly plates and a double spine row
    for (let i = 0; i < 5; i++) { const seg = mesh(grp, sph(0.05 - i * 0.002, 14), D.red, 0, 0.004, 0.06 - i * 0.055); seg.scale.set(0.82, 0.9, 1.3); }
    for (let i = 0; i < 5; i++) mesh(grp, box(0.05, 0.008, 0.05), D.gold, 0, -0.044, 0.06 - i * 0.055, 0.12);
    for (let i = 0; i < 5; i++) for (const sd of [-1, 1]) { const sp = mesh(grp, cone(0.008, 0.05 - i * 0.004, 5), D.gold, sd * 0.016, 0.055, 0.06 - i * 0.055, -0.5, 0, sd * 0.25); sp.scale.z = 0.6; }
    mesh(grp, box(0.002, 0.02, 0.05), D.dark, 0.042, 0.01, -0.05);                         // ejection port (a scar in the scales)
    // two long necks are the barrels, wrapped in gold bands, splitting apart toward the heads
    const necks = [-1, 1].map(sd => {
      const n = dTube(grp, [[sd * 0.012, 0.02, -0.17], [sd * 0.015, 0.024, -0.32], [sd * 0.022, 0.03, -0.46], [sd * 0.035, 0.04, -0.55]], 0.016, D.redS);
      for (let i = 0; i < 6; i++) { const z = -0.2 - i * 0.06, x = sd * (0.012 + Math.max(0, -z - 0.3) * 0.08); mesh(grp, new THREE.TorusGeometry(0.0165, 0.003, 6, 16), D.gold, x, 0.022 + Math.max(0, -z - 0.3) * 0.06, z); }
      for (let i = 0; i < 7; i++) { const z = -0.2 - i * 0.05; mesh(grp, cone(0.004, 0.02, 4), D.gold, sd * (0.013 + Math.max(0, -z - 0.3) * 0.08), 0.04 + Math.max(0, -z - 0.3) * 0.06, z, -0.6); }
      return n;
    });
    const heads = [-1, 1].map(sd => { const h = dragonHead(grp, D, sd * 0.038, 0.042, -0.56, 0.72, sd < 0 ? 0xffd23d : 0x7dffb0); h.head.rotation.y = sd * 0.12; h.side = sd; return h; });
    // tube magazine under the necks + a pump made of overlapping belly plates (moves on reload)
    mesh(grp, cylZ(0.013, 0.013, 0.36, 12), D.horn, 0, -0.022, -0.35);
    mesh(grp, cylZ(0.015, 0.015, 0.03, 12), D.gold, 0, -0.022, -0.54);
    for (let i = 0; i < 7; i++) mesh(magGroup, cylZ(0.028 - (i % 2) * 0.002, 0.026, 0.024, 14), i % 2 ? D.gold : D.redS, 0, -0.014, -0.24 - i * 0.02);
    for (const sd of [-1, 1]) mesh(magGroup, cone(0.005, 0.03, 4), D.horn, sd * 0.03, -0.03, -0.3, 0, 0, sd * 1.9); // claws gripping the pump
    // folded wings along the receiver
    for (const sd of [-1, 1]) {
      const wing = new THREE.Group(); wing.position.set(sd * 0.042, 0.035, 0.06); wing.rotation.set(0, sd * 0.2, sd * 0.4); grp.add(wing);
      [[0, 0.08, 0.16], [0, 0.05, 0.21], [0, 0.02, 0.23]].forEach(t => dTube(wing, [[0, 0, 0], [0, t[1] * 0.6, t[2] * 0.4], t], 0.004, D.gold));
      const shp = new THREE.Shape(); shp.moveTo(0, 0); [[0.16, 0.08], [0.19, 0.055], [0.21, 0.05], [0.22, 0.025], [0.23, 0.02], [0.16, 0]].forEach(([x, y]) => shp.lineTo(x, y)); shp.lineTo(0, 0);
      const mem = new THREE.Mesh(new THREE.ShapeGeometry(shp), D.membrane); mem.rotation.y = -Math.PI / 2; wing.add(mem);
    }
    // stock: the tail thickens into a shoulder stock, ending in a bony clubbed butt
    const tc = new THREE.CatmullRomCurve3([[0, 0.0, 0.1], [0, -0.02, 0.18], [0, -0.045, 0.26], [0, -0.06, 0.33]].map(p => new THREE.Vector3(...p)));
    for (let i = 0; i <= 12; i++) { const p = tc.getPoint(i / 12), sg = mesh(grp, sph(0.04 + i * 0.002, 12), D.red, p.x, p.y, p.z); sg.scale.set(0.8, 1.15, 1); }
    mesh(grp, box(0.05, 0.12, 0.02), D.bone, 0, -0.06, 0.36); for (let i = 0; i < 3; i++) mesh(grp, cone(0.008, 0.03, 4), D.bone, 0, -0.01 - i * 0.04, 0.37, Math.PI / 2);
    for (let i = 0; i < 6; i++) mesh(grp, cone(0.006, 0.03, 4), D.gold, 0, 0.04 - i * 0.004, 0.14 + i * 0.035, -0.9);
    // grip: scaled leg with a claw curled around the trigger
    mesh(grp, box(0.04, 0.09, 0.045), D.dark, 0, -0.07, 0.06, 0.35);
    mesh(grp, new THREE.TorusGeometry(0.025, 0.004, 6, 14, Math.PI * 1.2), D.horn, 0, -0.05, 0.0, 0, Math.PI / 2, Math.PI * 0.9);
    return { muzzleZ: -0.66, railY: 0.07, railZ: -0.05, charmAt: [0.036, -0.03, 0.08], parts: { heads } };
  },
  // ---------------- AR
  // ---------------- AR
  wyrmfang({ grp, magGroup }) { // a detailed dragon: scaled serpent body, horned head on a neck, wings, tail, clawed magazine
    const scales = (() => { // overlapping scale pattern with darker edges
      const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
      g.fillStyle = '#5a0a0d'; g.fillRect(0, 0, 128, 128);
      for (let y = -8; y < 136; y += 12) for (let x = ((y / 12) % 2) * 8 - 16; x < 140; x += 16) {
        const gr = g.createRadialGradient(x, y - 4, 1, x, y, 11); gr.addColorStop(0, '#c4262c'); gr.addColorStop(0.7, '#8a0f14'); gr.addColorStop(1, '#2a0406');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, 9, 0, Math.PI); g.lineTo(x - 9, y - 6); g.lineTo(x + 9, y - 6); g.fill();
        g.strokeStyle = 'rgba(255,176,46,.25)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 8, 0.3, Math.PI - 0.3); g.stroke();
      }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(3, 2); return t; })();
    const red = new THREE.MeshStandardMaterial({ map: scales, roughness: 0.35, metalness: 0.45 });
    const redS = new THREE.MeshStandardMaterial({ color: 0x8a0f14, roughness: 0.4, metalness: 0.4 });
    const gold = std(0xffb02e, { metalness: 0.85, roughness: 0.25 }), horn = std(0x2a1a12, { metalness: 0.2, roughness: 0.5 }), bone = std(0xf1e6c8, { metalness: 0, roughness: 0.4 });
    const dark = std(0x2a0406), membrane = new THREE.MeshStandardMaterial({ color: 0x6a0a10, roughness: 0.6, transparent: true, opacity: 0.85, side: THREE.DoubleSide, emissive: 0x300004 });
    const tube = (pts, r, mat, parent = grp) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 24, r, 8, false), mat); parent.add(m); return m; };
    // body: tapering chain of scaled segments + gold belly plates
    for (let i = 0; i < 9; i++) { const z = 0.16 - i * 0.065, r = 0.045 - Math.abs(i - 3) * 0.003; const seg = mesh(grp, sph(r, 14), red, 0, 0.005 + Math.sin(i * 0.8) * 0.004, z); seg.scale.set(0.85, 0.95, 1.35); }
    for (let i = 0; i < 8; i++) mesh(grp, box(0.045 - i * 0.002, 0.008, 0.05), gold, 0, -0.04 + i * 0.001, 0.14 - i * 0.065, 0.12);
    // double row of back spines, curved and shrinking toward the tail
    for (let i = 0; i < 9; i++) for (const sd of [-1, 1]) { const sp = mesh(grp, cone(0.008, 0.05 - i * 0.003, 5), gold, sd * 0.016, 0.05, 0.15 - i * 0.065, -0.5, 0, sd * 0.25); sp.scale.z = 0.6; }
    // neck rising into the head pivot
    tube([[0, 0.01, -0.38], [0, 0.02, -0.42], [0, 0.03, -0.45]], 0.032, redS);
    const head = new THREE.Group(); head.position.set(0, 0.03, -0.45); grp.add(head);
    const skull = mesh(head, sph(0.042, 16), red, 0, 0.012, -0.03); skull.scale.set(1, 0.85, 1.25);
    const snout = mesh(head, box(0.052, 0.034, 0.1), redS, 0, 0.006, -0.1); snout.rotation.x = -0.08;
    mesh(head, box(0.056, 0.012, 0.11), gold, 0, -0.012, -0.1);                         // upper gum ridge
    for (const sd of [-1, 1]) {
      mesh(head, sph(0.006, 8), dark, sd * 0.014, 0.022, -0.148);                       // nostrils
      mesh(head, box(0.022, 0.01, 0.05), horn, sd * 0.024, 0.038, -0.055, 0.25, 0, sd * -0.3); // brow ridge
      mesh(head, sph(0.011, 10), glow(0xffd23d, 2.6), sd * 0.03, 0.026, -0.05);         // eye
      mesh(head, box(0.003, 0.014, 0.004), dark, sd * 0.04, 0.026, -0.052);             // slit pupil
      tube([[sd * 0.025, 0.045, -0.02], [sd * 0.04, 0.08, 0.03], [sd * 0.045, 0.09, 0.09], [sd * 0.035, 0.07, 0.13]], 0.007, horn, head); // swept-back horns
      for (let k = 0; k < 4; k++) mesh(head, cone(0.005, 0.03, 4), gold, sd * (0.04 + k * 0.004), 0.0 - k * 0.012, 0.0 + k * 0.012, 0.6, 0, sd * 1.2); // cheek frill
    }
    for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) mesh(head, cone(0.004, 0.016, 4), bone, sd * 0.021, -0.02, -0.06 - i * 0.015, Math.PI); // upper teeth
    mesh(head, sph(0.015, 10), glow(0xff6a1a, 3), 0, -0.02, -0.06);                     // fire in the throat
    const jaw = new THREE.Group(); jaw.position.set(0, -0.022, -0.02); jaw.rotation.x = 0.22; head.add(jaw);
    mesh(jaw, box(0.046, 0.016, 0.11), redS, 0, -0.008, -0.07);
    mesh(jaw, box(0.03, 0.004, 0.08), std(0xc0405a, { roughness: 0.6 }), 0, 0.002, -0.06); // tongue
    for (let i = 0; i < 5; i++) for (const sd of [-1, 1]) mesh(jaw, cone(0.0035, 0.014, 4), bone, sd * 0.018, 0.01, -0.06 - i * 0.016);
    // wings folded along the stock: bone fingers with membrane between them
    for (const sd of [-1, 1]) {
      const wing = new THREE.Group(); wing.position.set(sd * 0.04, 0.04, 0.12); wing.rotation.set(0, sd * 0.25, sd * 0.45); grp.add(wing);
      const tips = [[0, 0.1, 0.2], [0, 0.06, 0.26], [0, 0.02, 0.28]];
      tips.forEach(t => tube([[0, 0, 0], [0, t[1] * 0.6, t[2] * 0.4], t], 0.004, gold, wing));
      const shp = new THREE.Shape(); shp.moveTo(0, 0); [[0.2, 0.1], [0.23, 0.07], [0.26, 0.06], [0.27, 0.03], [0.28, 0.02], [0.2, 0.0]].forEach(([x, y]) => shp.lineTo(x, y)); shp.lineTo(0, 0);
      const mem = new THREE.Mesh(new THREE.ShapeGeometry(shp), membrane); mem.rotation.y = -Math.PI / 2; wing.add(mem);
    }
    // tail curling down and around behind the grip
    const tailPts = [[0, 0.0, 0.2], [0, -0.02, 0.26], [0, -0.08, 0.27], [0, -0.13, 0.22], [0, -0.12, 0.16], [0.0, -0.09, 0.15]];
    const tc = new THREE.CatmullRomCurve3(tailPts.map(p => new THREE.Vector3(...p)));
    for (let i = 0; i <= 14; i++) { const p = tc.getPoint(i / 14); mesh(grp, sph(0.032 * (1 - i / 17), 10), red, p.x, p.y, p.z); }
    mesh(grp, cone(0.012, 0.04, 4), gold, 0, -0.08, 0.15, Math.PI * 0.6);
    // grip: a scaled leg; magazine: a clawed foot gripping a gold egg-cell
    mesh(grp, box(0.04, 0.09, 0.045), dark, 0, -0.07, 0.04, 0.35);
    mesh(magGroup, sph(0.03, 12), gold, 0, -0.12, -0.17).scale.set(0.8, 1.3, 0.8);
    mesh(magGroup, box(0.03, 0.08, 0.04), redS, 0, -0.07, -0.16, -0.3);
    for (let k = 0; k < 3; k++) { const c = mesh(magGroup, cone(0.006, 0.05, 5), horn, -0.014 + k * 0.014, -0.13, -0.2 + (k === 1 ? -0.01 : 0), Math.PI * 0.85); c.rotation.z = (k - 1) * 0.3; }
    return { muzzleZ: -0.6, railY: 0.07, railZ: -0.05, charmAt: [0.035, -0.03, 0.02], parts: { jaw, head } };
  },
  toyblaster({ grp, magGroup }) { // chunky toy water blaster with a screw-on water ball on top that drains as you shoot
    const P = (c, o = {}) => std(c, { metalness: 0, roughness: 0.32, ...o });
    const orange = P(0xff8a1a), orangeD = P(0xd9630a), blue = P(0x2f7dff), yellow = P(0xffd23d), green = P(0x2bd46a), pink = P(0xff3ecf), white = P(0xf6f7fb), grey = P(0x5b6470);
    // main body: two rounded halves with a contrasting seam, chunky molded panels and screws
    const body = mesh(grp, new THREE.CapsuleGeometry(0.048, 0.26, 8, 16), orange, 0, 0, -0.1, Math.PI / 2); body.scale.set(1.0, 1.15, 1);
    mesh(grp, box(0.1, 0.006, 0.3), orangeD, 0, 0, -0.1);                                             // seam line
    for (const sd of [-1, 1]) {
      mesh(grp, new THREE.CapsuleGeometry(0.02, 0.12, 4, 10), yellow, sd * 0.046, 0.005, -0.1, Math.PI / 2).scale.set(0.35, 1, 1); // side bumper strips
      for (const z of [0.0, -0.12, -0.22]) mesh(grp, cylZ(0.005, 0.005, 0.003, 10), grey, sd * 0.05, -0.022, z).rotation.set(0, Math.PI / 2, 0); // screws
      mesh(grp, new THREE.CircleGeometry(0.014, 20), white, sd * 0.0505, 0.018, -0.02, 0, sd * Math.PI / 2);  // round sticker
      mesh(grp, new THREE.CircleGeometry(0.009, 5), pink, sd * 0.051, 0.018, -0.02, 0, sd * Math.PI / 2);      // star on sticker
      mesh(grp, box(0.006, 0.01, 0.05), green, sd * 0.05, -0.03, -0.24);                                       // vents
    }
    // pressure gauge on the side
    const gauge = mesh(grp, cylZ(0.014, 0.014, 0.008, 18), white, -0.055, 0.02, -0.16); gauge.rotation.set(0, Math.PI / 2, 0);
    mesh(grp, box(0.002, 0.012, 0.002), pink, -0.06, 0.024, -0.16, 0, 0, 0.6);
    // pump handle under the front (classic toy pump)
    mesh(grp, cylZ(0.012, 0.012, 0.16, 12), grey, 0, -0.045, -0.3);
    const pump = mesh(grp, new THREE.CapsuleGeometry(0.026, 0.07, 6, 12), green, 0, -0.048, -0.3, Math.PI / 2);
    for (let i = 0; i < 4; i++) mesh(grp, new THREE.TorusGeometry(0.027, 0.003, 6, 18), yellow, 0, -0.048, -0.27 - i * 0.02);
    // nozzle: stacked rings ending in a triple-hole tip
    mesh(grp, cylZ(0.022, 0.018, 0.12, 16), yellow, 0, 0.004, -0.4);
    for (let i = 0; i < 3; i++) mesh(grp, new THREE.TorusGeometry(0.022, 0.004, 6, 18), blue, 0, 0.004, -0.36 - i * 0.035);
    mesh(grp, cylZ(0.03, 0.024, 0.035, 18), green, 0, 0.004, -0.475);
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; mesh(grp, new THREE.CircleGeometry(0.005, 10), std(0x0a2a5a), Math.cos(a) * 0.012, 0.004 + Math.sin(a) * 0.012, -0.4935, 0, Math.PI); }
    // sight fin on top front
    mesh(grp, box(0.006, 0.03, 0.05), pink, 0, 0.06, -0.3, 0.3);
    // water ball on top: clear globe with screw collar; water inside drains as you shoot
    const ball = new THREE.Group(); ball.position.set(0, 0.07, -0.08); grp.add(ball);
    const collar = mesh(grp, cylZ(0.026, 0.026, 0.02, 20), blue, 0, 0.055, -0.08); collar.rotation.set(0, 0, 0); collar.rotation.x = 0; collar.geometry.rotateX(-Math.PI / 2);
    for (let i = 0; i < 3; i++) mesh(ball, new THREE.TorusGeometry(0.02, 0.0022, 6, 20), grey, 0, -0.006 + i * 0.005, 0, Math.PI / 2); // screw thread on the neck
    mesh(ball, new THREE.CylinderGeometry(0.019, 0.022, 0.02, 18), white, 0, 0.0, 0);
    const R = 0.052;
    mesh(ball, sph(R, 24), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, roughness: 0, clearcoat: 1, depthWrite: false }), 0, 0.012 + R, 0);
    const waterMat = new THREE.MeshPhysicalMaterial({ color: 0x3aa0ff, transparent: true, opacity: 0.75, roughness: 0.05, emissive: 0x0a3a7a, emissiveIntensity: 0.4 });
    const water = mesh(ball, sph(R * 0.93, 22), waterMat, 0, 0.012 + R, 0);
    const bubbles = []; for (let i = 0; i < 5; i++) bubbles.push(mesh(ball, sph(0.004, 6), std(0xe8f6ff, { transparent: true, opacity: 0.7 }), (Math.random() - 0.5) * 0.04, 0.03 + Math.random() * 0.05, (Math.random() - 0.5) * 0.04));
    mesh(ball, new THREE.TorusGeometry(R * 0.7, 0.003, 6, 24), pink, 0, 0.012 + R, 0, Math.PI / 2);         // decorative band
    // trigger + guard + grip with finger grooves
    mesh(grp, new THREE.TorusGeometry(0.025, 0.006, 8, 18, Math.PI), green, 0, -0.06, 0.02, 0, Math.PI / 2, Math.PI);
    mesh(grp, box(0.01, 0.025, 0.01), yellow, 0, -0.06, 0.012, 0.3);
    mesh(grp, box(0.042, 0.1, 0.046), green, 0, -0.085, 0.06, 0.3);
    for (let i = 0; i < 3; i++) mesh(grp, new THREE.TorusGeometry(0.012, 0.004, 6, 12, Math.PI), orangeD, 0, -0.06 - i * 0.025, 0.035 + i * 0.008, 0, Math.PI / 2, -Math.PI / 2);
    // chunky stock with a hole
    const st = mesh(grp, new THREE.TorusGeometry(0.045, 0.018, 10, 24), pink, 0, -0.02, 0.2, 0, Math.PI / 2, 0); st.scale.set(1, 0.8, 1.2);
    mesh(grp, box(0.04, 0.11, 0.025), pink, 0, -0.02, 0.27);
    // small reserve canister under the body (what the reload uses as its "mag" anchor)
    mesh(magGroup, cylZ(0.022, 0.022, 0.06, 14), blue, 0, -0.06, -0.16, Math.PI / 2);
    return { muzzleZ: -0.5, railY: null, railZ: 0, charmAt: [0.05, -0.03, 0.0], parts: { ball, water, waterMat, bubbles, R, pump } };
  },
  // ---------------- Sniper
  starlance({ grp, magGroup }) { // alien precision rifle: pearl bio-shell, glowing veins, floating coils, forked emitter, loading pod
    const pearl = new THREE.MeshPhysicalMaterial({ color: 0xeef2ff, roughness: 0.25, metalness: 0, clearcoat: 1, iridescence: 0.6, sheen: 1, sheenColor: new THREE.Color(0xb48bff), emissive: 0x2a2440, emissiveIntensity: 0.5 });
    const navy = std(0x1b1f4a, { metalness: 0.6, roughness: 0.3 }), vio = glow(0xa64bff, 2), cyan = glow(0x5cf2ff, 1.8), dark = std(0x0c0b18, { metalness: 0.7, roughness: 0.3 });
    // body: smooth lathed hull, wider at the chamber, tapering to the front
    const prof = [[0.0, 0.22], [0.026, 0.2], [0.04, 0.12], [0.046, 0.0], [0.042, -0.1], [0.03, -0.2], [0.022, -0.26], [0.0, -0.27]].reverse().map(([r, z]) => new THREE.Vector2(r, z));
    const hull = mesh(grp, new THREE.LatheGeometry(prof, 28), pearl, 0, 0.0, -0.02, Math.PI / 2); hull.scale.set(1, 1, 0.8);
    mesh(grp, box(0.05, 0.008, 0.26), navy, 0, -0.036, -0.02);                                          // dark keel
    // glowing veins that wrap the hull
    for (const sd of [-1, 1]) for (let v = 0; v < 2; v++) {
      const pts = []; for (let i = 0; i <= 12; i++) { const z = 0.16 - i * 0.034, r = (0.044 - Math.abs(z + 0.03) * 0.08) * 1.15; const a = sd * (0.6 + v * 0.7) + Math.sin(i * 0.9 + v) * 0.25; pts.push(new THREE.Vector3(Math.sin(a) * r, Math.cos(a) * r * 0.8, z)); }
      mesh(grp, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0022, 5, false), v ? cyan : vio);
    }
    // hexagonal armour scales on the flanks
    for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) mesh(grp, new THREE.CylinderGeometry(0.007, 0.007, 0.003, 6), std(0x8a7dff, { metalness: 0.4, roughness: 0.3, emissive: 0x3a2a80, emissiveIntensity: 0.6 }), sd * 0.043, -0.008 + j * 0.018, 0.08 - i * 0.05 - j * 0.02, 0, 0, Math.PI / 2);
    // loading pod on the left flank (the UFO drops rounds in here): glowing slot with a lip
    const pod = new THREE.Group(); pod.position.set(-0.045, 0.004, -0.05); grp.add(pod);
    mesh(pod, box(0.012, 0.03, 0.07), navy); mesh(pod, box(0.003, 0.012, 0.055), cyan, -0.0065, 0, 0);
    for (const z of [-0.03, 0.03]) mesh(pod, box(0.014, 0.034, 0.006), pearl, 0, 0, z);
    // long barrel: segmented sleeve with floating energy coils
    mesh(grp, cylZ(0.011, 0.014, 0.5, 16), pearl, 0, 0.01, -0.5);
    for (let i = 0; i < 6; i++) mesh(grp, cylZ(0.0155, 0.0155, 0.01, 16), navy, 0, 0.01, -0.3 - i * 0.075);
    const rings = []; for (let i = 0; i < 4; i++) { const r = mesh(grp, new THREE.TorusGeometry(0.03 - i * 0.003, 0.0035, 8, 28), vio, 0, 0.01, -0.36 - i * 0.12); rings.push(r); for (let k = 0; k < 3; k++) { const n = mesh(r, sph(0.004, 8), cyan, Math.cos(k * 2.09) * (0.03 - i * 0.003), Math.sin(k * 2.09) * (0.03 - i * 0.003), 0); } }
    // forked emitter at the muzzle with a captured star between the prongs
    for (const sd of [-1, 1]) { const pr = dTubeS(grp, [[sd * 0.008, 0.01, -0.73], [sd * 0.03, 0.016, -0.78], [sd * 0.026, 0.02, -0.84], [sd * 0.012, 0.016, -0.87]], 0.005, pearl); }
    const star = mesh(grp, new THREE.OctahedronGeometry(0.018), glow(0xfff1a6, 2.6), 0, 0.012, -0.82);
    mesh(grp, sph(0.03, 16), new THREE.MeshBasicMaterial({ color: 0xa64bff, transparent: true, opacity: 0.15, depthWrite: false }), 0, 0.012, -0.82);
    // side fins and dorsal spine
    for (const sd of [-1, 1]) { const f = new THREE.Shape(); f.moveTo(0, 0); f.lineTo(0.12, 0.01); f.lineTo(0.16, 0.05); f.lineTo(0.06, 0.025); f.lineTo(0, 0.02); const fm = mesh(grp, new THREE.ExtrudeGeometry(f, { depth: 0.003, bevelEnabled: false }), pearl, sd * 0.045, -0.02, 0.0, 0, Math.PI / 2, 0); fm.scale.setScalar(0.5); fm.rotation.z = -sd * 0.4; }
    for (let i = 0; i < 6; i++) mesh(grp, cone(0.005, 0.02 - i * 0.002, 4), vio, 0, 0.045, 0.1 - i * 0.045, -0.5);
    // crescent stock with a glowing inner edge, tri-claw grip
    mesh(grp, new THREE.TorusGeometry(0.09, 0.016, 10, 28, Math.PI), pearl, 0, -0.02, 0.24, 0, Math.PI / 2, Math.PI / 2);
    mesh(grp, new THREE.TorusGeometry(0.075, 0.003, 6, 28, Math.PI), cyan, 0, -0.02, 0.24, 0, Math.PI / 2, Math.PI / 2);
    mesh(grp, box(0.035, 0.09, 0.04), navy, 0, -0.07, 0.07, 0.35);
    for (let k = 0; k < 3; k++) mesh(grp, cone(0.005, 0.03, 4), pearl, (k - 1) * 0.012, -0.12, 0.09, Math.PI * 0.85);
    // energy cell magazine under the chamber
    mesh(magGroup, cylZ(0.016, 0.016, 0.07, 14), dark, 0, -0.055, -0.05); mesh(magGroup, cylZ(0.012, 0.012, 0.072, 14), vio, 0, -0.055, -0.05);
    return { muzzleZ: -0.86, railY: 0.05, railZ: -0.03, charmAt: [0.035, -0.035, 0.1], parts: { rings, star, pod } };
  },
  bonereaper({ grp, magGroup }) { // skeletal rifle, every bone joined: spine -> skull (barrel out of the mouth), ribs -> sternum, scythe arm, femur grip, pelvis stock
    // aged-bone texture: ivory base, pores, hairline cracks and darker stains (also used as a bump map)
    const bc = document.createElement('canvas'); bc.width = bc.height = 256; const bx = bc.getContext('2d');
    bx.fillStyle = '#e6dcc0'; bx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2200; i++) { const v = 150 + Math.random() * 90 | 0; bx.fillStyle = 'rgba(' + v + ',' + (v - 10) + ',' + (v - 35) + ',' + (0.15 + Math.random() * 0.3) + ')'; bx.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2); }
    for (let i = 0; i < 14; i++) { bx.fillStyle = 'rgba(120,95,55,' + (0.05 + Math.random() * 0.1) + ')'; bx.beginPath(); bx.ellipse(Math.random() * 256, Math.random() * 256, 10 + Math.random() * 30, 4 + Math.random() * 10, Math.random() * 3, 0, 7); bx.fill(); }
    bx.strokeStyle = 'rgba(70,55,35,.55)'; bx.lineWidth = 0.8; for (let i = 0; i < 18; i++) { let x = Math.random() * 256, y = Math.random() * 256; bx.beginPath(); bx.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 30; y += Math.random() * 14; bx.lineTo(x, y); } bx.stroke(); }
    const bt = new THREE.CanvasTexture(bc); bt.wrapS = bt.wrapT = THREE.RepeatWrapping; bt.colorSpace = THREE.SRGBColorSpace;
    const bone = new THREE.MeshStandardMaterial({ map: bt, bumpMap: bt, bumpScale: 0.6, roughness: 0.78, color: 0xffffff });
    const boneD = new THREE.MeshStandardMaterial({ map: bt, bumpMap: bt, bumpScale: 0.6, roughness: 0.85, color: 0xc9b896 });
    const disc = std(0x8a7a5e, { roughness: 0.9 }), dark = std(0x1c1714, { roughness: 0.6 }), rust = std(0x5a3a2a, { metalness: 0.6, roughness: 0.6 }), steel = std(0x9aa0a8, { metalness: 0.9, roughness: 0.25 });
    const red = glow(0xff3b4a, 2.5), cloth = std(0x2a1f2a, { roughness: 1 });
    const knob = (p, r, m = bone) => mesh(grp, sph(r, 12), m, ...p);
    // ---- spine: vertebrae with discs between them so it reads as one continuous column (z +0.2 -> -0.58)
    const SY = 0.006;
    for (let i = 0; i < 18; i++) { const z = 0.2 - i * 0.044, r = 0.017 - i * 0.00025;
      mesh(grp, cylZ(r, r, 0.034, 12), i % 2 ? boneD : bone, 0, SY, z);
      mesh(grp, cylZ(r * 0.85, r * 0.85, 0.012, 12), disc, 0, SY, z - 0.022);                          // disc fills the gap
      mesh(grp, cone(0.0045, 0.022, 5), bone, 0, SY + r + 0.008, z + 0.006, -0.55);                     // spinous process, attached at the top
      if (i < 7) for (const sd of [-1, 1]) mesh(grp, cone(0.004, 0.02, 5), boneD, sd * (r + 0.008), SY, z, 0, 0, sd * -Math.PI / 2); }
    // ---- rib cage: each rib starts on the spine and ends on the sternum
    const STY = -0.038;
    mesh(grp, cylZ(0.006, 0.007, 0.2, 8), boneD, 0, STY, -0.01);                                       // sternum
    for (let i = 0; i < 5; i++) for (const sd of [-1, 1]) { const z = 0.07 - i * 0.034, pts = [];
      for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI; pts.push([sd * Math.sin(a) * 0.042, (SY + STY) / 2 + Math.cos(a) * (SY - STY) / 2, z - Math.sin(a) * 0.006]); }
      dTubeS(grp, pts, 0.0034, bone); }
    // ---- bone maw on the upper-left flank (rocks go in here); a collar ties it into the ribs
    const maw = new THREE.Group(); maw.position.set(-0.03, 0.022, -0.03); maw.rotation.z = 0.75; grp.add(maw);
    mesh(maw, cylZ(0.018, 0.022, 0.06, 12), dark, 0, -0.006, 0); mesh(maw, new THREE.TorusGeometry(0.021, 0.004, 6, 16).rotateX(Math.PI / 2).scale(1, 1, 1.6), boneD, 0, -0.004, 0);
    const lids = []; for (const sd of [-1, 1]) { const lid = new THREE.Group(); lid.position.set(sd * 0.02, 0, 0); maw.add(lid); mesh(lid, box(0.02, 0.006, 0.06), bone, -sd * 0.01, 0.002, 0); for (let t = 0; t < 4; t++) mesh(lid, cone(0.003, 0.01, 4), bone, -sd * 0.019, -0.004, -0.022 + t * 0.015, Math.PI); lids.push(lid); }
    // ---- skull: back of the cranium sits on the end of the spine; barrel leaves through the mouth
    const skull = new THREE.Group(); skull.position.set(0, 0.016, -0.615); grp.add(skull);
    const cr = mesh(skull, sph(0.04, 20), bone, 0, 0.008, 0.012); cr.scale.set(0.92, 0.86, 1.1);
    mesh(skull, box(0.05, 0.026, 0.042), bone, 0, -0.018, -0.024);                                    // upper jaw / cheekbones
    for (const sd of [-1, 1]) { mesh(skull, box(0.008, 0.012, 0.03), boneD, sd * 0.03, -0.006, -0.012); }  // zygomatic arches
    const eyes = []; for (const sd of [-1, 1]) { mesh(skull, sph(0.012, 10), dark, sd * 0.016, 0.004, -0.03); eyes.push(mesh(skull, sph(0.006, 8), red, sd * 0.016, 0.004, -0.036)); }
    mesh(skull, cone(0.006, 0.014, 3), dark, 0, -0.008, -0.044, -Math.PI / 2);
    for (let t = 0; t < 6; t++) mesh(skull, box(0.005, 0.008, 0.004), bone, -0.0125 + t * 0.005, -0.032, -0.045);
    const jaw = new THREE.Group(); jaw.position.set(0, -0.032, 0.0); skull.add(jaw);
    mesh(jaw, box(0.046, 0.01, 0.044), boneD, 0, -0.006, -0.022); for (const sd of [-1, 1]) mesh(jaw, box(0.006, 0.026, 0.012), boneD, sd * 0.022, 0.006, 0.0); // jaw + hinge struts up to the skull
    for (let t = 0; t < 6; t++) mesh(jaw, box(0.005, 0.007, 0.004), bone, -0.0125 + t * 0.005, 0.002, -0.04);
    for (const sd of [-1, 1]) { // ram horns: grow from the temples and curl back down onto the neck
      const hp = [[sd * 0.028, 0.03, 0.0], [sd * 0.05, 0.05, 0.03], [sd * 0.062, 0.035, 0.07], [sd * 0.05, 0.005, 0.07], [sd * 0.034, 0.002, 0.045]];
      dTubeS(skull, hp, 0.0075, boneD); dTubeS(skull, hp.slice(2), 0.0055, bone); }
    // ---- barrel: steel core wrapped in bone rings, from inside the mouth to a finger-claw muzzle
    mesh(grp, cylZ(0.008, 0.009, 0.2, 10), rust, 0, -0.014, -0.71);
    for (let i = 0; i < 5; i++) mesh(grp, new THREE.TorusGeometry(0.0105, 0.003, 6, 14), boneD, 0, -0.014, -0.66 - i * 0.026);
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.4, c = Math.cos(a), sn = Math.sin(a); dTubeS(grp, [[c * 0.008, -0.014 + sn * 0.008, -0.79], [c * 0.017, -0.014 + sn * 0.017, -0.81], [c * 0.009, -0.014 + sn * 0.009, -0.835]], 0.0026, bone); knob([c * 0.009, -0.014 + sn * 0.009, -0.835], 0.0028); }
    // ---- scythe: bone arm out of the sternum, steel collar, blade sweeping forward under the barrel
    dTubeS(grp, [[0, STY, -0.09], [0, STY - 0.012, -0.13], [0, -0.068, -0.17]], 0.006, boneD); knob([0, -0.068, -0.17], 0.009, boneD);
    mesh(grp, cylZ(0.011, 0.011, 0.016, 10), rust, 0, -0.068, -0.178);
    const sc = new THREE.Shape(); sc.moveTo(0, 0.006); sc.quadraticCurveTo(0.15, -0.055, 0.28, -0.004); sc.quadraticCurveTo(0.16, -0.03, 0.0, -0.008); sc.lineTo(0, 0.006);
    const bg = new THREE.ExtrudeGeometry(sc, { depth: 0.003, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.001, bevelSegments: 1 }); bg.translate(0, 0, -0.0015); bg.rotateY(Math.PI / 2);
    mesh(grp, bg, steel, 0, -0.066, -0.18);
    // ---- cloth wraps on the spine and a chain hanging from one of them
    for (const z of [-0.12, -0.42]) { const w = mesh(grp, new THREE.TorusGeometry(0.019, 0.006, 6, 16), cloth, 0, SY, z); w.scale.set(1, 1, 1.6); }
    for (let i = 0; i < 6; i++) mesh(grp, new THREE.TorusGeometry(0.005, 0.0013, 5, 10), rust, 0.02, SY - 0.018 - i * 0.008, -0.42, 0, i % 2 ? Math.PI / 2 : 0);
    // ---- grip: a femur hanging from the sternum, finger bones wrapped round it, claw trigger
    dTubeS(grp, [[0, STY, 0.06], [0, -0.07, 0.075], [0, -0.115, 0.095]], 0.0095, bone); knob([0, -0.118, 0.097], 0.014); knob([0, STY - 0.004, 0.058], 0.011);
    for (let i = 0; i < 4; i++) { const y = -0.058 - i * 0.016, z = 0.07 + i * 0.006; dTubeS(grp, [[0.009, y, z + 0.004], [0.0, y - 0.003, z - 0.012], [-0.009, y, z + 0.004]], 0.0028, boneD); }
    dTubeS(grp, [[0, STY - 0.004, 0.04], [0, -0.056, 0.035], [0, -0.06, 0.046]], 0.0022, bone);         // trigger claw
    dTubeS(grp, [[0, STY - 0.004, 0.012], [0, -0.07, 0.02], [0, -0.075, 0.06], [0, -0.06, 0.075]], 0.0022, boneD); // guard bone
    // ---- stock: sacrum on the end of the spine, pelvis wings, a hip ring as the butt
    mesh(grp, box(0.03, 0.03, 0.05), bone, 0, SY - 0.004, 0.235);
    for (const sd of [-1, 1]) { const w = mesh(grp, sph(0.034, 14), boneD, sd * 0.03, -0.008, 0.25); w.scale.set(0.35, 0.95, 1.1); }
    const ring = mesh(grp, new THREE.TorusGeometry(0.036, 0.011, 8, 22), bone, 0, -0.035, 0.27, 0, Math.PI / 2, 0); ring.scale.set(1, 1.1, 0.7);
    mesh(grp, box(0.05, 0.012, 0.03), boneD, 0, -0.075, 0.272);                                            // butt pad
    // ---- scope posts: two claws rising from the spine to the scope rail
    for (const z of [0.0, 0.11]) { dTubeS(grp, [[0, SY + 0.014, z], [0, SY + 0.034, z - 0.006], [0, 0.056, z]], 0.0055, boneD); knob([0, 0.056, z], 0.007, boneD); }
    // bone magazine (reload anchor) tucked under the ribs
    mesh(magGroup, box(0.02, 0.03, 0.05), boneD, 0, STY - 0.012, -0.04);
    return { muzzleZ: -0.84, railY: 0.035, railZ: 0.06, charmAt: [0.035, -0.035, 0.1], parts: { eyes, lids, maw, jaw, skull } };
  },
  hiveswarm({ grp, magGroup }) { // a realistic honeybee: face looks back at you, fuzzy thorax, striped abdomen, veined wings, stinger nozzle
    const gold = std(0xc98a1c, { roughness: 0.9 }), goldL = std(0xe0a83a, { roughness: 0.85 }), brown = std(0x2b1a0a, { roughness: 0.8 }), chitin = std(0x120c06, { roughness: 0.35, metalness: 0.2 });
    const fuzzM = std(0xd9a441, { roughness: 1 }), fuzzD = std(0x3a2810, { roughness: 1 });
    const _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _m = new THREE.Matrix4();
    const hairs = (parent, c, r, n, len, mat, keep = () => true) => { // short fuzzy hairs sticking out of a body part
      const im = new THREE.InstancedMesh(new THREE.ConeGeometry(0.0012, len, 3).translate(0, len / 2, 0), mat, n); let i = 0;
      for (let tries = 0; i < n && tries < n * 6; tries++) { const d = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); if (!keep(d)) continue;
        _q.setFromUnitVectors(_up, d.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, 0)).normalize()); _m.compose(new THREE.Vector3(c[0] + d.x * r[0], c[1] + d.y * r[1], c[2] + d.z * r[2]), _q, new THREE.Vector3(1, 0.6 + Math.random() * 0.8, 1)); im.setMatrixAt(i++, _m); }
      im.count = i; parent.add(im); return im; };
    // ---- abdomen: overlapping striped segments tapering to the front (the gun's barrel end)
    const segs = [[0.0, 0.04, gold], [-0.035, 0.045, brown], [-0.07, 0.045, gold], [-0.105, 0.042, brown], [-0.14, 0.038, gold], [-0.172, 0.032, brown], [-0.2, 0.024, gold], [-0.222, 0.015, brown]];
    segs.forEach(([z, r, m], i) => { const sg = mesh(grp, sph(r, 20), m, 0, -0.004, z - 0.02); sg.scale.set(1, 0.92, 0.75); if (m === gold) hairs(grp, [0, -0.004, z - 0.02], [r * 1.0, r * 0.92, r * 0.75], 40, 0.004, fuzzM, d => Math.abs(d.z) < 0.6); });
    // ---- thorax: big fuzzy ball with a dark shield on top
    const TH = [0, 0.006, 0.05];
    mesh(grp, sph(0.038, 20), fuzzD, ...TH).scale.set(1, 0.95, 1.05);
    const shield = mesh(grp, new THREE.SphereGeometry(0.03, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), chitin, TH[0], TH[1] + 0.012, TH[2]); shield.scale.set(1, 0.9, 1.1);
    hairs(grp, TH, [0.04, 0.038, 0.042], 180, 0.007, fuzzM, d => d.y > -0.4);
    hairs(grp, TH, [0.04, 0.038, 0.042], 50, 0.006, fuzzD, d => d.y <= -0.4);
    // ---- head facing back toward the player
    const head = new THREE.Group(); head.position.set(0, 0.022, 0.1); head.rotation.x = -0.65; grp.add(head); // face tilted up toward you
    const hs = mesh(head, sph(0.03, 20), brown, 0, 0, 0); hs.scale.set(1.15, 1.05, 0.8);
    hairs(head, [0, 0.008, 0], [0.034, 0.03, 0.024], 70, 0.005, fuzzM, d => d.y > 0.1 || d.z < -0.2);
    mesh(head, sph(0.012, 12), goldL, 0, -0.006, 0.022).scale.set(1.1, 1.2, 0.5);                       // clypeus (face plate)
    for (let i = 0; i < 3; i++) mesh(head, sph(0.0028, 8), std(0x050505, { roughness: 0.05 }), (i - 1) * 0.007, 0.024 - Math.abs(i - 1) * 0.003, 0.012); // ocelli on top
    const looks = [], lids = [];
    for (const sd of [-1, 1]) { // big compound eyes with lids and a moving pupil
      const eg = new THREE.Group(); eg.position.set(sd * 0.024, 0.004, 0.01); eg.rotation.y = sd * 0.45; eg.scale.set(0.62, 1, 0.78); head.add(eg);
      mesh(eg, new THREE.IcosahedronGeometry(0.018, 3), new THREE.MeshStandardMaterial({ color: 0x7a5426, roughness: 0.2, metalness: 0.15, flatShading: true }));
      const lk = new THREE.Group(); eg.add(lk); looks.push(lk);
      mesh(lk, sph(0.0075, 12), std(0x020202, { roughness: 0.05 }), 0, 0, 0.0172);
      mesh(lk, sph(0.0022, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0.003, 0.004, 0.0185);
      const lid = mesh(eg, new THREE.SphereGeometry(0.0192, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5a3d16, roughness: 1, side: THREE.DoubleSide })); lid.rotation.x = -0.35; lids.push(lid);
    }
    const mands = []; for (const sd of [-1, 1]) { const mg = new THREE.Group(); mg.position.set(sd * 0.008, -0.024, 0.016); head.add(mg); mesh(mg, cone(0.0035, 0.016, 5), chitin, sd * -0.003, -0.007, 0.002, 0, 0, sd * 0.5); mands.push(mg); }
    dTubeS(head, [[0, -0.026, 0.012], [0, -0.036, 0.016], [0, -0.044, 0.012]], 0.0018, chitin);                 // tucked tongue
    const ants = []; for (const sd of [-1, 1]) { const ag = new THREE.Group(); ag.position.set(sd * 0.008, 0.016, 0.022); head.add(ag); dTubeS(ag, [[0, 0, 0], [sd * 0.003, 0.016, 0.005], [sd * 0.01, 0.026, 0.016], [sd * 0.02, 0.03, 0.032]], 0.0017, chitin); ants.push(ag); }
    // ---- wings: two veined pairs on the thorax, swept toward the stinger
    const wc = document.createElement('canvas'); wc.width = 128; wc.height = 48; const wg = wc.getContext('2d');
    wg.fillStyle = 'rgba(220,235,245,0.35)'; wg.beginPath(); wg.ellipse(64, 24, 62, 20, 0, 0, 7); wg.fill();
    wg.strokeStyle = 'rgba(60,40,20,0.85)'; wg.lineWidth = 1.5; wg.beginPath(); wg.ellipse(64, 24, 62, 20, 0, 0, 7); wg.stroke();
    wg.beginPath(); wg.moveTo(2, 24); wg.lineTo(126, 22); wg.moveTo(10, 20); wg.quadraticCurveTo(60, 6, 110, 12); wg.moveTo(30, 24); wg.lineTo(50, 40); wg.moveTo(60, 23); wg.lineTo(80, 38); wg.moveTo(55, 23); wg.lineTo(70, 9); wg.moveTo(85, 22); wg.lineTo(100, 34); wg.stroke();
    const wTex = new THREE.CanvasTexture(wc), wMat = new THREE.MeshStandardMaterial({ map: wTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.1, metalness: 0.2 });
    const wings = [];
    for (const sd of [-1, 1]) for (const [len, w, zz, yaw] of [[0.085, 0.032, 0.06, 0.9], [0.06, 0.024, 0.045, 1.15]]) {
      const pv = new THREE.Group(); pv.position.set(sd * 0.018, TH[1] + 0.03, zz); grp.add(pv);
      const pg = new THREE.PlaneGeometry(len, w); pg.translate(len / 2, 0, 0); const wm = new THREE.Mesh(pg, wMat); wm.rotation.x = -Math.PI / 2; pv.add(wm);
      pv.rotation.set(0, sd > 0 ? -yaw : Math.PI + yaw, 0); pv.userData.rz = sd * 0.18; pv.userData.sd = sd; wings.push(pv);
    }
    // ---- six jointed legs folded under the body; hind legs carry pollen baskets
    for (const sd of [-1, 1]) [[0.075, 0.6], [0.05, 0.9], [0.025, 1.3]].forEach(([z, sp], i) => {
      const pts = [[sd * 0.02, TH[1] - 0.025, z], [sd * 0.045, TH[1] - 0.04, z - 0.005], [sd * 0.04, TH[1] - 0.07, z - 0.02 * sp], [sd * 0.03, TH[1] - 0.085, z - 0.04 * sp]];
      dTubeS(grp, pts, 0.0028 - i * 0.0002, chitin); hairs(grp, pts[1], [0.006, 0.006, 0.006], 10, 0.004, fuzzD);
      if (i === 2) mesh(grp, sph(0.009, 10), std(0xf2c230, { roughness: 1 }), sd * 0.042, TH[1] - 0.06, z - 0.03).scale.set(0.8, 1, 1.4);
    });
    // ---- stinger nozzle (comes off in the reload)
    const stinger = new THREE.Group(); stinger.position.set(0, -0.004, -0.27); grp.add(stinger);
    mesh(stinger, cone(0.006, 0.06, 8), chitin, 0, 0, -0.02, -Math.PI / 2);
    for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) mesh(stinger, cone(0.0012, 0.005, 3), chitin, sd * 0.004 * (1 - i * 0.2), 0, -0.02 - i * 0.008, 0, 0, sd * 2.2);
    // honeycomb grip and wax comb magazine
    const hexG = new THREE.CylinderGeometry(0.024, 0.024, 0.09, 6); mesh(grp, hexG, std(0xb8860b, { roughness: 0.5 }), 0, -0.075, 0.035, 0.3);
    mesh(magGroup, box(0.022, 0.07, 0.05), std(0xe9c25a, { roughness: 0.6 }), 0, -0.075, -0.06);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) mesh(magGroup, new THREE.CylinderGeometry(0.006, 0.006, 0.024, 6).rotateZ(Math.PI / 2), std(0xc98a1c, { roughness: 0.4 }), 0, -0.05 - r * 0.016, -0.075 + c * 0.014 + (r % 2) * 0.007);
    return { muzzleZ: -0.31, railY: 0.05, railZ: -0.05, charmAt: [0.045, -0.03, 0.0], parts: { stinger, bee: { looks, lids, mands, ants, wings } } };
  },

  arcadezapper({ grp, magGroup }) { // retro arcade cabinet blaster: screen, buttons, joystick, antenna
    const purple = std(0x5b2bd6, { metalness: 0.1 }), screen = glow(0x2bff62, 1.2);
    mesh(grp, box(0.07, 0.09, 0.3), purple, 0, 0, -0.06);
    const screenMat = screen; for (const s of [-1, 1]) mesh(grp, new THREE.PlaneGeometry(0.16, 0.05), screen, s * 0.0355, 0.01, -0.07, 0, s * Math.PI / 2);
    [[0xff3b4a, -0.18], [0xffd23d, -0.14], [0x3d8bff, -0.1]].forEach(([c, z]) => mesh(grp, new THREE.CylinderGeometry(0.01, 0.01, 0.01, 12), glow(c, 1), 0.02, 0.05, z));
    mesh(grp, new THREE.CylinderGeometry(0.004, 0.004, 0.05), std(0x111111), -0.015, 0.07, 0.02);
    mesh(grp, sph(0.013), glow(0xff3b4a, 1), -0.015, 0.1, 0.02);
    mesh(grp, cylZ(0.006, 0.006, 0.12), std(0xaaaaaa, { metalness: 0.9 }), 0, 0.02, -0.27);
    mesh(grp, sph(0.018), glow(0xff3ecf, 2), 0, 0.02, -0.34);
    mesh(grp, box(0.04, 0.085, 0.04), std(0x1b1f25), 0, -0.07, 0.03, 0.3);
    mesh(magGroup, box(0.035, 0.12, 0.04), std(0xffd23d, { metalness: 0 }), 0, -0.1, -0.12);
    return { muzzleZ: -0.36, railY: 0.06, railZ: -0.1, charmAt: [0.04, -0.03, 0.05], parts: { screenMat } };
  },
  // ---------------- Silenced pistol
  neonpulse({ grp, magGroup }) { // retro ray pistol: pearl shell + chrome, glass tesla bulb with a live coil, ribbed cooling jacket, bell emitter with a needle and Y-fins, gauge, bottom-loaded energy cell
    const pearl = new THREE.MeshPhysicalMaterial({ color: 0xf4f7ff, roughness: 0.22, metalness: 0.1, clearcoat: 1, emissive: 0x1a2230, emissiveIntensity: 0.4 });
    const chrome = std(0xd8dde6, { metalness: 0.75, roughness: 0.18, emissive: 0x20242c, emissiveIntensity: 0.4 }), dark = std(0x1b1f25, { metalness: 0.5, roughness: 0.4 });
    const cyan = glow(0x34e0ff, 2.2), cyanSoft = new THREE.MeshBasicMaterial({ color: 0x7ff0ff, transparent: true, opacity: 0.18, depthWrite: false });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xcff8ff, transparent: true, opacity: 0.25, roughness: 0, clearcoat: 1, depthWrite: false });
    const BY = 0.022, L = (pts, mat, z, segs = 28) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs); g.rotateX(-Math.PI / 2); return mesh(grp, g, mat, 0, BY, z); };
    // ---- body: lathed pearl hull, fat at the back, waisted at the middle
    L([[0.0, -0.06], [0.02, -0.058], [0.028, -0.04], [0.03, -0.01], [0.026, 0.02], [0.021, 0.05], [0.022, 0.075], [0.0, 0.08]], pearl, 0.0);
    mesh(grp, torusZ(0.0305, 0.0028), chrome, 0, BY, -0.012); mesh(grp, torusZ(0.0225, 0.0025), chrome, 0, BY, -0.052);
    for (const sd of [-1, 1]) mesh(grp, box(0.003, 0.004, 0.11), cyan, sd * 0.029, BY, 0.0);                 // glowing side strips
    // ---- tesla bulb on top: glass dome, chrome collar, coil and a crackling filament inside
    const bulbZ = 0.012, bulbY = BY + 0.034;
    mesh(grp, cylZ(0.016, 0.018, 0.012, 20).rotateX(Math.PI / 2), chrome, 0, bulbY - 0.008, bulbZ);
    mesh(grp, new THREE.SphereGeometry(0.019, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), glass, 0, bulbY, bulbZ);
    const coil = new THREE.Group(); coil.position.set(0, bulbY - 0.004, bulbZ); grp.add(coil);
    const cp = []; for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 10; cp.push([Math.cos(a) * 0.0075, i / 60 * 0.018, Math.sin(a) * 0.0075]); } dTubeS(coil, cp, 0.0011, chrome);
    const core = mesh(coil, sph(0.0045, 12), glow(0x9ff6ff, 3), 0, 0.012, 0);
    const halo = mesh(coil, sph(0.012, 12), cyanSoft, 0, 0.01, 0);
    // ---- ribbed cooling jacket over the barrel
    for (let i = 0; i < 7; i++) mesh(grp, torusZ(0.017 - i * 0.0006, 0.0032), i % 2 ? chrome : dark, 0, BY, -0.075 - i * 0.012);
    mesh(grp, cylZ(0.012, 0.014, 0.09, 18), dark, 0, BY, -0.11);
    // ---- emitter: stepped chrome bell, glowing inner ring, central needle, three swept fins in a Y
    L([[0.013, 0.0], [0.02, -0.012], [0.024, -0.026], [0.03, -0.034], [0.026, -0.036], [0.018, -0.03], [0.012, -0.02]], chrome, -0.155);
    const ring = mesh(grp, torusZ(0.021, 0.0025), cyan, 0, BY, -0.188);
    mesh(grp, cone(0.0028, 0.05, 10), chrome, 0, BY, -0.195, -Math.PI / 2); mesh(grp, sph(0.003, 10), glow(0xffffff, 3), 0, BY, -0.22);
    for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 3, f = new THREE.Shape(); f.moveTo(0, 0); f.lineTo(0.03, 0.0); f.quadraticCurveTo(0.045, 0.012, 0.05, 0.03); f.quadraticCurveTo(0.03, 0.022, 0.0, 0.012); f.lineTo(0, 0);
      const fg = new THREE.ExtrudeGeometry(f, { depth: 0.0025, bevelEnabled: true, bevelSize: 0.0008, bevelThickness: 0.0008, bevelSegments: 1 }); fg.translate(0, 0, -0.00125);
      const fm = new THREE.Mesh(fg, pearl); const pv = new THREE.Group(); pv.position.set(0, BY, -0.15); pv.rotation.z = a; grp.add(pv); fm.rotation.set(0, Math.PI / 2, 0); fm.position.set(0, 0.016, 0); pv.add(fm); }
    // ---- side gauge with a needle, rear sight fin, charging knob on the back (pulled during reload)
    const gauge = mesh(grp, cylZ(0.009, 0.009, 0.004, 18), chrome, 0.03, BY + 0.004, 0.035); gauge.rotation.set(0, Math.PI / 2, 0);
    mesh(grp, new THREE.CircleGeometry(0.0075, 18), std(0x0b1620, { emissive: 0x0a3040, emissiveIntensity: 1 }), 0.0325, BY + 0.004, 0.035, 0, Math.PI / 2);
    const needle = new THREE.Group(); needle.position.set(0.033, BY + 0.004, 0.035); grp.add(needle); mesh(needle, box(0.0006, 0.006, 0.0008), glow(0xff5a5a, 2), 0, 0.003, 0);
    mesh(grp, box(0.003, 0.012, 0.03), chrome, 0, BY + 0.03, 0.06, 0.4);
    const lever = new THREE.Group(); lever.position.set(0, BY + 0.006, 0.052); grp.add(lever); mesh(lever, cylZ(0.003, 0.003, 0.02, 10), chrome, 0, 0, 0.008); mesh(lever, sph(0.0065, 14), cyan, 0, 0, 0.02);
    // ---- trigger guard, trigger, sculpted grip with finger grooves and a chrome heel
    dTubeS(grp, [[0, BY - 0.027, -0.02], [0, BY - 0.045, -0.012], [0, BY - 0.05, 0.004], [0, BY - 0.04, 0.02]], 0.0028, chrome);
    dTubeS(grp, [[0, BY - 0.026, -0.004], [0, BY - 0.036, -0.002], [0, BY - 0.042, 0.006]], 0.0022, dark);
    const grip = new THREE.Group(); grip.position.set(0, BY - 0.03, 0.035); grip.rotation.x = 0.28; grp.add(grip);
    const gp = mesh(grip, new THREE.CapsuleGeometry(0.017, 0.07, 6, 16), pearl, 0, -0.04, 0); gp.scale.set(0.85, 1, 1.05);
    for (let i = 0; i < 3; i++) mesh(grip, torusZ(0.006, 0.0025).rotateY(Math.PI / 2), dark, 0, -0.025 - i * 0.017, -0.017);
    mesh(grip, box(0.03, 0.006, 0.03), chrome, 0, -0.087, 0.002);
    // ---- energy cell, loaded from the bottom of the grip (drops out during reload)
    const cellG = new THREE.Group(); cellG.position.copy(grip.position); cellG.rotation.copy(grip.rotation); magGroup.add(cellG);
    mesh(cellG, cylZ(0.009, 0.009, 0.05, 14).rotateX(Math.PI / 2), glass, 0, -0.06, 0); const cellCore = mesh(cellG, cylZ(0.006, 0.006, 0.046, 12).rotateX(Math.PI / 2), cyan, 0, -0.06, 0);
    mesh(cellG, cylZ(0.0105, 0.0105, 0.007, 14).rotateX(Math.PI / 2), chrome, 0, -0.088, 0);
    return { muzzleZ: -0.225, railY: null, charmAt: [0.022, -0.1, 0.05], parts: { cyan, coil, core, halo, ring, needle, lever, cellCore } };
  },
  gildedflintlock({ grp, magGroup }) { // 1880s single-action revolver: engraved gilded frame, blued barrel, fluted 6-shot cylinder, loading gate, walnut plow grip
    const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; };
    const scroll = tex(256, 256, (g, w, h) => { g.fillStyle = '#d9a63a'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(90,55,10,.8)'; g.lineWidth = 1.4;
      for (let i = 0; i < 26; i++) { const x = Math.random() * w, y = Math.random() * h, r = 6 + Math.random() * 14; g.beginPath(); for (let a = 0; a < 9; a += 0.2) { const rr = r * (1 - a / 10); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.stroke(); g.beginPath(); g.moveTo(x + r, y); g.quadraticCurveTo(x + r * 2, y - r, x + r * 3, y + r * 0.3); g.stroke(); } // engraved scrollwork
      g.fillStyle = 'rgba(255,240,190,.25)'; for (let i = 0; i < 400; i++) g.fillRect(Math.random() * w, Math.random() * h, 1, 1); });
    const walnutT = tex(128, 256, (g, w, h) => { g.fillStyle = '#5a3216'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.strokeStyle = 'rgba(' + (30 + Math.random() * 40 | 0) + ',15,5,.5)'; g.lineWidth = 0.6 + Math.random() * 1.5; g.beginPath(); let x = Math.random() * w; g.moveTo(x, 0); for (let y = 0; y < h; y += 16) { x += (Math.random() - 0.5) * 6; g.lineTo(x, y); } g.stroke(); }
      g.strokeStyle = 'rgba(20,10,4,.45)'; g.lineWidth = 1; for (let d = -h; d < w + h; d += 7) { g.beginPath(); g.moveTo(d, 40); g.lineTo(d + 120, 200); g.stroke(); g.beginPath(); g.moveTo(d + 120, 40); g.lineTo(d, 200); g.stroke(); } }); // checkered panel
    const gold = new THREE.MeshStandardMaterial({ map: scroll, bumpMap: scroll, bumpScale: 0.8, metalness: 0.45, roughness: 0.32, color: 0xffffff, emissive: 0x3a2808, emissiveIntensity: 0.6 });
    const blued = std(0x2c3650, { metalness: 0.5, roughness: 0.28 }), steelD = std(0x4a4e56, { metalness: 0.5, roughness: 0.35 }), brass = std(0xd9b050, { metalness: 0.5, roughness: 0.3, emissive: 0x2a1c04, emissiveIntensity: 0.5 });
    const walnut = new THREE.MeshStandardMaterial({ map: walnutT, bumpMap: walnutT, bumpScale: 0.5, roughness: 0.55, metalness: 0.05 }), hole = std(0x050505, { roughness: 0.9 });
    const prof = (pts, depth, mat, x = 0) => { const sh = new THREE.Shape(); sh.moveTo(-pts[0][0], pts[0][1]); sh.splineThru(pts.slice(1).map(([z, y]) => new THREE.Vector2(-z, y))); sh.closePath(); const gg = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2, curveSegments: 24 }); gg.translate(0, 0, -depth / 2); gg.rotateY(Math.PI / 2); const m = new THREE.Mesh(gg, mat); m.position.x = x; grp.add(m); return m; };
    const BY = 0.02;                                                                                  // bore height
    // ---- barrel: blued round barrel, muzzle crown, blade front sight, gilded bands
    mesh(grp, cylZ(0.0085, 0.0088, 0.235, 18), blued, 0, BY, -0.185);
    mesh(grp, cylZ(0.0089, 0.0089, 0.004, 18), gold, 0, BY, -0.302); mesh(grp, new THREE.CircleGeometry(0.004, 14), hole, 0, BY, -0.3045, 0, Math.PI);
    mesh(grp, box(0.0025, 0.007, 0.012), gold, 0, BY + 0.011, -0.29);
    for (const z of [-0.085, -0.23]) mesh(grp, cylZ(0.0093, 0.0093, 0.005, 18), gold, 0, BY, z);
    // ---- ejector rod housing on the right side, rod with a button head (slides back during reload)
    mesh(grp, cylZ(0.0042, 0.0042, 0.12, 12), blued, 0.0095, BY - 0.009, -0.13); mesh(grp, box(0.003, 0.006, 0.12), blued, 0.006, BY - 0.006, -0.13);
    const rod = new THREE.Group(); grp.add(rod); mesh(rod, cylZ(0.0016, 0.0016, 0.13, 8), steelD, 0.0104, BY - 0.006, -0.125); mesh(rod, sph(0.0045, 12), gold, 0.0125, BY - 0.009, -0.18).scale.set(1, 1, 0.6);
    // ---- frame: gilded and engraved; top strap with sight groove, recoil shield, base pin
    mesh(grp, box(0.024, 0.042, 0.012), gold, 0, BY - 0.001, -0.067);                                   // front of frame holding the barrel
    mesh(grp, box(0.019, 0.007, 0.072), gold, 0, BY + 0.024, -0.03); mesh(grp, box(0.004, 0.003, 0.07), hole, 0, BY + 0.0275, -0.03); // top strap + groove
    mesh(grp, box(0.026, 0.05, 0.016), gold, 0, BY - 0.003, 0.004);                                     // recoil shield
    mesh(grp, box(0.022, 0.01, 0.075), gold, 0, BY - 0.024, -0.03);                                     // bottom strap under the cylinder
    mesh(grp, cylZ(0.0025, 0.0025, 0.012, 8), steelD, 0, BY - 0.004, -0.079); mesh(grp, cylZ(0.0035, 0.0035, 0.003, 10), gold, 0.0, BY - 0.004, -0.086);
    for (const z of [-0.06, -0.03, 0.006]) mesh(grp, cylZ(0.0022, 0.0022, 0.002, 10), steelD, 0.0122, BY - 0.012, z).rotation.set(0, Math.PI / 2, 0); // frame screws
    // ---- fluted six-shot cylinder (turns during reload)
    const cyl = new THREE.Group(); cyl.position.set(0, BY - 0.004, -0.031); grp.add(cyl);
    mesh(cyl, cylZ(0.0195, 0.0195, 0.04, 30), blued);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6, c = Math.cos(a), sn = Math.sin(a);
      const fl = mesh(cyl, cylZ(0.0042, 0.0042, 0.028, 10), steelD, c * 0.0198, sn * 0.0198, 0); fl.scale.set(1, 1, 1);    // flutes cut between chambers
      const ca = a + Math.PI / 6; mesh(cyl, new THREE.CircleGeometry(0.0045, 14), hole, Math.cos(ca) * 0.0115, Math.sin(ca) * 0.0115, -0.0201, 0, Math.PI); // chamber mouths
      mesh(cyl, cylZ(0.0047, 0.0047, 0.002, 12), brass, Math.cos(ca) * 0.0115, Math.sin(ca) * 0.0115, 0.0201);      // cartridge rims at the back
      mesh(cyl, box(0.002, 0.0015, 0.004), steelD, Math.cos(ca) * 0.0196, Math.sin(ca) * 0.0196, 0.012).rotation.z = ca; } // bolt stops
    // ---- loading gate (right side, behind the cylinder) swings open for loading
    const gate = new THREE.Group(); gate.position.set(0.013, BY - 0.018, 0.012); grp.add(gate); mesh(gate, box(0.004, 0.016, 0.012), gold, 0.0, 0.008, 0);
    // ---- hammer with a checkered spur; trigger and a brass trigger guard
    const hammer = new THREE.Group(); hammer.position.set(0, BY + 0.012, 0.016); grp.add(hammer);
    mesh(hammer, box(0.007, 0.024, 0.008), steelD, 0, 0.008, 0.002, -0.35); const spur = mesh(hammer, box(0.01, 0.006, 0.016), steelD, 0, 0.02, 0.01, 0.25); for (let i = 0; i < 4; i++) mesh(hammer, box(0.011, 0.0012, 0.0012), hole, 0, 0.0232, 0.004 + i * 0.004, 0.25);
    dTubeS(grp, [[0, BY - 0.026, 0.0], [0, BY - 0.04, 0.006], [0, BY - 0.048, 0.016], [0, BY - 0.044, 0.03], [0, BY - 0.03, 0.034]], 0.0026, brass); // trigger guard
    dTubeS(grp, [[0, BY - 0.024, 0.01], [0, BY - 0.034, 0.014], [0, BY - 0.04, 0.02]], 0.0018, steelD); // trigger
    // ---- plow-handle grip: walnut panels between a gilded backstrap and front strap, gold butt and escutcheon
    const gp = [[0.018, BY - 0.026], [0.026, BY - 0.05], [0.034, BY - 0.075], [0.046, BY - 0.094], [0.066, BY - 0.096], [0.072, BY - 0.082], [0.064, BY - 0.055], [0.052, BY - 0.02], [0.034, BY - 0.012]];
    prof(gp, 0.028, walnut);
    dTubeS(grp, [[0, BY + 0.0, 0.022], [0, BY - 0.012, 0.036], [0, BY - 0.04, 0.056], [0, BY - 0.07, 0.068], [0, BY - 0.088, 0.072]], 0.0042, gold); // backstrap
    dTubeS(grp, [[0, BY - 0.03, 0.022], [0, BY - 0.06, 0.03], [0, BY - 0.09, 0.044]], 0.0035, gold);                                            // front strap
    const butt = mesh(grp, cylZ(0.006, 0.006, 0.03, 12), gold, 0, BY - 0.096, 0.058); butt.rotation.set(0, 0, 0); butt.geometry.rotateX(0.35);
    for (const sd of [-1, 1]) mesh(grp, cylZ(0.0035, 0.0035, 0.002, 12), gold, sd * 0.0152, BY - 0.055, 0.047).rotation.set(0, Math.PI / 2, 0); // grip screw escutcheons
    mesh(magGroup, box(0.006, 0.006, 0.006), brass, 0, BY - 0.03, 0.02);                                   // tiny anchor (revolvers have no magazine)
    return { muzzleZ: -0.31, railY: null, charmAt: [0.016, BY - 0.07, 0.05], parts: { cyl, gate, hammer, rod } };
  },
  // ---------------- Knife
  candycane({ grp }) { // hooked candy-cane blade; inspecting it snaps the hook off and leaves a sharp broken shard
    const tex = stripeTex('#ffffff', '#e0182c', 6); tex.repeat.set(10, 1);
    const candy = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.05 });
    const shaftCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, -0.03), new THREE.Vector3(0, 0, -0.09), new THREE.Vector3(0, 0, -0.15)]);
    mesh(grp, new THREE.TubeGeometry(shaftCurve, 12, 0.012, 10, false), candy);
    const hook = new THREE.Group(); hook.position.set(0, 0, -0.15); grp.add(hook);
    const hookCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.002, -0.05), new THREE.Vector3(0, 0.035, -0.085), new THREE.Vector3(0, 0.07, -0.075), new THREE.Vector3(0, 0.08, -0.04)]);
    mesh(hook, new THREE.TubeGeometry(hookCurve, 30, 0.012, 10, false), candy);
    mesh(hook, sph(0.012), std(0xffffff), 0, 0.08, -0.04);
    // the broken end: a jagged, sharp point of hard candy (hidden until it breaks)
    const shard = new THREE.Group(); shard.position.set(0, 0, -0.15); shard.visible = false; grp.add(shard);
    const sharp = mesh(shard, new THREE.ConeGeometry(0.012, 0.07, 7), candy, 0, 0, -0.035, -Math.PI / 2); sharp.scale.set(1, 1, 0.75);
    [[0.006, 0.004, 0.025], [-0.006, -0.003, 0.018], [0.002, -0.007, 0.02]].forEach(([x, y, l]) => mesh(shard, new THREE.ConeGeometry(0.004, l, 4), std(0xffffff, { roughness: 0.2 }), x, y, -l / 2, -Math.PI / 2));
    mesh(shard, new THREE.CircleGeometry(0.0125, 10), std(0xffd6da, { roughness: 0.3 }), 0, 0, 0.001); // the crack face
    mesh(grp, box(0.024, 0.03, 0.11), std(0x1f8a3a, { metalness: 0 }), 0, -0.004, 0.03);
    mesh(grp, box(0.05, 0.02, 0.02), std(0xe0182c, { metalness: 0 }), 0, 0, -0.025);
    return { muzzleZ: -0.24, railY: null, charmAt: [0, 0, 0], parts: { hook, shard } };
  },
  frostfang({ grp }) { // faceted ice blade with a glowing frost core, ice serrations, snowflake guard, frosted grip, crystal pommel
    const ice = new THREE.MeshPhysicalMaterial({ color: 0xbfeaff, emissive: 0x2f9bff, emissiveIntensity: 0.5, transparent: true, opacity: 0.78, roughness: 0.05, metalness: 0.1, clearcoat: 1, flatShading: true });
    const iceDeep = new THREE.MeshStandardMaterial({ color: 0x5fb8ff, emissive: 0x1a6fd0, emissiveIntensity: 0.6, transparent: true, opacity: 0.85, roughness: 0.1, flatShading: true });
    const core = glow(0x9fe8ff, 1.8), silver = std(0xdfe6ee, { metalness: 0.95, roughness: 0.15 }), rime = std(0xf4fbff, { roughness: 0.9, metalness: 0 });
    // blade: a long main shard plus overlapping secondary facets
    const main = mesh(grp, new THREE.OctahedronGeometry(0.03, 0), ice, 0, 0, -0.15); main.scale.set(0.32, 0.85, 4.2);
    const facetA = mesh(grp, new THREE.OctahedronGeometry(0.022, 0), iceDeep, 0.003, 0.008, -0.11); facetA.scale.set(0.3, 0.7, 3.2); facetA.rotation.z = 0.25;
    const facetB = mesh(grp, new THREE.OctahedronGeometry(0.02, 0), ice, -0.003, -0.006, -0.19); facetB.scale.set(0.3, 0.6, 3); facetB.rotation.z = -0.3;
    mesh(grp, cylZ(0.0025, 0.001, 0.2, 6), core, 0, 0, -0.14);                                   // frost core running through the blade
    // ice serrations along the spine (they grow during the inspect)
    const spikes = [];
    for (let i = 0; i < 7; i++) { const sp = mesh(grp, cone(0.006 - i * 0.0005, 0.03 - i * 0.002, 4), ice, 0, 0.022 - i * 0.0015, -0.07 - i * 0.03, -0.9, 0, 0); spikes.push(sp); }
    for (let i = 0; i < 4; i++) mesh(grp, cone(0.003, 0.014, 4), iceDeep, 0, -0.022, -0.09 - i * 0.04, Math.PI + 0.8); // edge teeth
    // snowflake guard: 6 arms, each with little branches, around a crystal hub
    const flake = new THREE.Group(); flake.position.set(0, 0, -0.03); grp.add(flake);
    for (let i = 0; i < 6; i++) {
      const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 3; flake.add(arm);
      mesh(arm, box(0.004, 0.045, 0.006), silver, 0, 0.024, 0);
      for (const t of [0.018, 0.032]) for (const sd of [-1, 1]) mesh(arm, box(0.003, 0.014, 0.005), silver, sd * 0.005, t, 0, 0, 0, sd * 0.8);
      mesh(arm, new THREE.OctahedronGeometry(0.004, 0), iceDeep, 0, 0.048, 0);
    }
    mesh(flake, new THREE.OctahedronGeometry(0.01, 0), core, 0, 0, 0);
    // grip: leather wrap with frost forming on it
    mesh(grp, box(0.022, 0.028, 0.11), std(0x2b3a4a, { roughness: 0.8 }), 0, -0.004, 0.03);
    for (let i = 0; i < 6; i++) mesh(grp, box(0.024, 0.03, 0.006), std(0x1c2833), 0, -0.004, -0.015 + i * 0.018, 0.35);
    for (let i = 0; i < 10; i++) mesh(grp, sph(0.003, 5), rime, (Math.random() - 0.5) * 0.024, 0.012, -0.02 + Math.random() * 0.1);
    // pommel: cluster of crystals
    const pom = new THREE.Group(); pom.position.set(0, -0.004, 0.092); grp.add(pom);
    [[0, 0, 0.012, 0.014], [0.008, 0.006, 0.004, 0.009], [-0.007, 0.005, 0.006, 0.008], [0.002, -0.008, 0.006, 0.008]].forEach(([x, y, z, r]) => { const c = mesh(pom, new THREE.OctahedronGeometry(r, 0), ice, x, y, z); c.scale.z = 1.6; c.rotation.set(Math.random(), Math.random(), 0); });
    // tiny ice crystals that orbit the blade during the inspect
    const orbit = new THREE.Group(); orbit.position.z = -0.14; orbit.visible = false; grp.add(orbit);
    for (let i = 0; i < 8; i++) { const c = mesh(orbit, new THREE.OctahedronGeometry(0.005, 0), core, Math.cos(i * 0.785) * 0.045, Math.sin(i * 0.785) * 0.045, (i % 2 ? 0.03 : -0.03)); c.scale.z = 1.8; }
    return { muzzleZ: -0.28, railY: null, charmAt: [0, 0, 0], parts: { flake, spikes, orbit, ice, core } };
  },

};
