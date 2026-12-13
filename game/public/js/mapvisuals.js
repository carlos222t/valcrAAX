// VALCRUX — "Borgo Sole": a sunny old-Roman-quarter look for the shared layout. Warm plaster buildings,
// cobbles, trattorias with awnings and tables, string lights and laundry — all left behind after fighting
// swept through: bullet-pocked walls, scorch marks, rubble, torn awnings, toppled chairs, smoke on the horizon.
// Visual only: collision and line of sight come from shared/map.js and are unchanged.
import * as THREE from 'three';
import { BOXES, SITES, BOUNDS, positionFree, MAP_SCALE as S } from '/shared/map.js';

let seed = 1337;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const range = (a, b) => a + rnd() * (b - a);

function tex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function grain(g, w, h, n, a, dark = true) {
  for (let i = 0; i < n; i++) { const v = dark ? (Math.random() * 90) | 0 : 200 + (Math.random() * 55) | 0; g.fillStyle = `rgba(${v},${v * 0.9 | 0},${v * 0.8 | 0},${a})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); }
}
function bulletHoles(g, w, h, n) {
  const cx = Math.random() * w, cy = Math.random() * h;
  for (let i = 0; i < n; i++) {
    const x = cx + (Math.random() - 0.5) * w * 0.35, y = cy + (Math.random() - 0.5) * h * 0.3, r = 2 + Math.random() * 3;
    g.fillStyle = 'rgba(255,240,220,.35)'; g.beginPath(); g.arc(x, y, r + 3, 0, 7); g.fill();
    g.fillStyle = 'rgba(40,30,25,.85)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
}
function crack(g, x, y, len) {
  g.strokeStyle = 'rgba(60,40,30,.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y);
  for (let i = 0; i < 6; i++) { x += (Math.random() - 0.5) * len * 0.5; y += len * 0.18; g.lineTo(x, y); } g.stroke();
}
function scorch(g, x, y, r) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(20,15,12,.75)'); gr.addColorStop(1, 'rgba(20,15,12,0)');
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}
function brickPatch(g, x, y, w, h) {
  g.fillStyle = '#9a4a32'; g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(230,200,170,.6)'; g.lineWidth = 1;
  for (let yy = y; yy < y + h; yy += 7) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x + w, yy); g.stroke();
    for (let xx = x + ((yy / 7) % 2) * 8; xx < x + w; xx += 16) { g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx, yy + 7); g.stroke(); } }
}

const PLASTER = ['#e7b36a', '#d9774c', '#efd59a', '#e69d7b', '#f1c98c', '#c9844f', '#e8c3a0'];
const SHUTTER = ['#3f6b45', '#2f5a4a', '#7a3b2a', '#4b5f7a'];

function upperTex(base, dmg) {
  return tex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h); grain(g, w, h, 2500, 0.07); grain(g, w, h, 600, 0.08, false);
    g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, h - 10, w, 6); // string course
    const sc = pick(SHUTTER), x0 = w * 0.36, x1 = w * 0.64, y0 = h * 0.2, y1 = h * 0.72;
    g.fillStyle = '#f2e6d2'; g.fillRect(x0 - 8, y0 - 8, x1 - x0 + 16, y1 - y0 + 16); // stone frame
    const broken = dmg > 0 && Math.random() < 0.5;
    g.fillStyle = broken ? '#14110f' : '#2a3440'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    if (broken) { g.fillStyle = 'rgba(160,190,210,.5)'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + 18, y0); g.lineTo(x0, y0 + 30); g.fill(); scorch(g, w / 2, y0 - 6, 50); }
    else { g.fillStyle = 'rgba(160,200,230,.35)'; g.fillRect(x0 + 4, y0 + 4, 10, y1 - y0 - 8); }
    // shutters (one may hang off a hinge)
    g.fillStyle = sc; g.fillRect(x0 - 30, y0, 24, y1 - y0);
    if (dmg > 1 && Math.random() < 0.6) { g.save(); g.translate(x1 + 6, y0); g.rotate(0.35); g.fillRect(0, 0, 24, y1 - y0); g.restore(); }
    else g.fillRect(x1 + 6, y0, 24, y1 - y0);
    g.strokeStyle = 'rgba(0,0,0,.3)'; for (let y = y0 + 6; y < y1; y += 8) { g.beginPath(); g.moveTo(x0 - 30, y); g.lineTo(x0 - 6, y); g.stroke(); }
    // flower box
    g.fillStyle = '#8a4b2a'; g.fillRect(x0 - 4, y1 + 8, x1 - x0 + 8, 12);
    for (let i = 0; i < 9; i++) { g.fillStyle = i % 3 ? '#3f8a3a' : (dmg > 1 ? '#6b5a3a' : '#e0283a'); g.beginPath(); g.arc(x0 + 4 + i * ((x1 - x0) / 8), y1 + 6, 5, 0, 7); g.fill(); }
    if (dmg > 0) { bulletHoles(g, w, h, 6 + dmg * 6); crack(g, Math.random() * w, 0, 50); }
    if (dmg > 1) { brickPatch(g, Math.random() * w * 0.6, h * 0.75, 70, 40); bulletHoles(g, w, h, 10); }
  });
}
function lowerTex(base, kind) {
  return tex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h); grain(g, w, h, 2500, 0.08);
    g.fillStyle = '#d8ccb4'; g.fillRect(0, h - 34, w, 34); // travertine base course
    g.strokeStyle = 'rgba(0,0,0,.18)'; for (let x = 0; x < w; x += 42) g.strokeRect(x, h - 34, 42, 34);
    const x0 = w * 0.28, x1 = w * 0.72, top = h * 0.3;
    g.fillStyle = '#eadfc9'; g.beginPath(); g.moveTo(x0 - 10, h - 34); g.lineTo(x0 - 10, top + 50); g.arc(w / 2, top + 50, (x1 - x0) / 2 + 10, Math.PI, 0); g.lineTo(x1 + 10, h - 34); g.fill();
    g.fillStyle = '#1b1612'; g.beginPath(); g.moveTo(x0, h - 34); g.lineTo(x0, top + 50); g.arc(w / 2, top + 50, (x1 - x0) / 2, Math.PI, 0); g.lineTo(x1, h - 34); g.fill();
    if (kind === 0) { // shop window with warm, empty interior + a chalkboard menu
      g.fillStyle = 'rgba(255,190,110,.35)'; g.fillRect(x0 + 6, top + 40, x1 - x0 - 12, h - top - 80);
      g.fillStyle = '#2b2b2b'; g.fillRect(x1 + 16, h - 110, 34, 60); g.fillStyle = '#e8e8e8'; for (let i = 0; i < 4; i++) g.fillRect(x1 + 20, h - 102 + i * 12, 22 - i * 3, 3);
    } else if (kind === 1) { // wooden door
      g.fillStyle = pick(['#5a3420', '#3f6b45', '#6b2a22']); g.fillRect(x0 + 4, top + 50, x1 - x0 - 8, h - top - 86);
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.strokeRect(x0 + 14, top + 60, x1 - x0 - 28, 50); g.strokeRect(x0 + 14, top + 120, x1 - x0 - 28, 50);
    } else { // boarded up after the fighting
      for (let i = 0; i < 5; i++) { g.save(); g.translate(w / 2, top + 70 + i * 30); g.rotate((Math.random() - 0.5) * 0.4); g.fillStyle = i % 2 ? '#a07a4e' : '#8a6640'; g.fillRect(-(x1 - x0) / 2 - 6, -9, x1 - x0 + 12, 18); g.restore(); }
      g.fillStyle = '#e0283a'; g.font = 'bold 22px Impact, sans-serif'; g.fillText('CHIUSO', x0 + 8, top + 36);
    }
    bulletHoles(g, w, h, 5 + (Math.random() * 10 | 0)); scorch(g, Math.random() * w, h - 40, 40);
  });
}
const cobbleTex = () => tex(512, 512, (g, w, h) => {
  g.fillStyle = '#5a534c'; g.fillRect(0, 0, w, h);
  const s = 32;
  for (let y = 0; y < h; y += s) for (let x = (y / s % 2) * s / 2 - s; x < w; x += s) {
    const v = 120 + (Math.random() * 50 | 0); g.fillStyle = `rgb(${v},${v - 8},${v - 16})`;
    g.beginPath(); g.roundRect(x + 2, y + 2, s - 4, s - 4, 6); g.fill();
    g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x + 5, y + 4, s - 12, 4);
  }
  grain(g, w, h, 3000, 0.06);
  for (let i = 0; i < 3; i++) { const x = Math.random() * w, y = Math.random() * h; scorch(g, x, y, 60); g.fillStyle = 'rgba(30,25,20,.5)'; for (let k = 0; k < 8; k++) g.fillRect(x + (Math.random() - 0.5) * 50, y + (Math.random() - 0.5) * 50, 6, 6); }
});
const crateTex = () => tex(128, 128, (g, w, h) => {
  g.fillStyle = '#c2955c'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 21) { g.fillStyle = 'rgba(80,50,20,.35)'; g.fillRect(0, y, w, 3); }
  grain(g, w, h, 600, 0.12); g.strokeStyle = '#7a5530'; g.lineWidth = 7; g.strokeRect(3, 3, w - 6, h - 6);
  g.fillStyle = 'rgba(160,30,30,.75)'; g.font = 'bold 24px Impact, sans-serif'; g.textAlign = 'center'; g.fillText(pick(['POMODORI', 'VINO', 'LIMONI', 'OLIO']), w / 2, h / 2 + 8);
  bulletHoles(g, w, h, 3);
});
const stoneTex = () => tex(128, 128, (g, w, h) => {
  g.fillStyle = '#e3d8c2'; g.fillRect(0, 0, w, h); grain(g, w, h, 1400, 0.09);
  g.strokeStyle = 'rgba(120,100,80,.35)'; g.lineWidth = 2; for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(150,130,100,.4)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 5); } // travertine pores
  bulletHoles(g, w, h, 4); crack(g, Math.random() * w, 0, 30);
});
const awningTex = (c) => tex(128, 64, (g, w, h) => { for (let x = 0; x < w; x += 16) { g.fillStyle = (x / 16) % 2 ? '#f4efe6' : c; g.fillRect(x, 0, 16, h); } g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(0, h - 8, w, 8); });
const clothTex = tex(64, 64, (g, w, h) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#f4efe6' : '#c8202e'; g.fillRect(x * 8, y * 8, 8, 8); } });
function signTex(text) {
  return tex(512, 96, (g, w, h) => {
    g.fillStyle = '#1f3a2c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9b45a'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#f3e2b0'; g.font = 'italic bold 52px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2);
  }, false);
}
const smokeTex = tex(128, 256, (g, w, h) => {
  for (let i = 0; i < 40; i++) { const y = h - (i / 40) * h, r = 20 + i * 1.2, x = w / 2 + Math.sin(i * 0.4) * 14;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(70,66,64,${0.35 - i * 0.006})`); gr.addColorStop(1, 'rgba(70,66,64,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
}, false);

// box with UVs sized so one texture tile = one bay (≈3.6 m wide) by tileH metres
function bayBox(x0, y0, z0, x1, y1, z1, tileH) {
  const sx = x1 - x0, sy = y1 - y0, sz = z1 - z0;
  const g = new THREE.BoxGeometry(sx, sy, sz), uv = g.attributes.uv, n = g.attributes.normal;
  const bays = (len) => Math.max(1, Math.round(len / 3.6));
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    if (ny > 0.5) { uv.setXY(i, uv.getX(i) * sx / 4, uv.getY(i) * sz / 4); continue; }
    const len = nx > 0.5 ? sz : sx;
    uv.setXY(i, uv.getX(i) * bays(len), uv.getY(i) * sy / tileH);
  }
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g;
}

export function buildRomeMap(scene) {
  seed = 1337;
  const group = new THREE.Group(); scene.add(group);
  const add = (geo, mat, x = 0, y = 0, z = 0, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; group.add(m); return m; };
  const uppers = PLASTER.map((c, i) => new THREE.MeshStandardMaterial({ map: upperTex(c, i % 3), roughness: 0.9 }));
  const lowers = PLASTER.map((c, i) => new THREE.MeshStandardMaterial({ map: lowerTex(c, i % 3), roughness: 0.9 }));
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb4582f, roughness: 0.85 });
  const corniceMat = new THREE.MeshStandardMaterial({ color: 0xf0e4cc, roughness: 0.8 });
  const crateMat = new THREE.MeshStandardMaterial({ map: crateTex(), roughness: 0.85 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex(), roughness: 0.8 });
  const isOuter = (b) => b.min[0] < -37.5 || b.max[0] > 37.5 || b.min[2] < -33.5 || b.max[2] > 33.5;

  // ---------------- buildings: every wall box becomes a row of narrow Roman houses of different colours/heights
  const faces = []; // street-facing ground-floor spots for awnings, tables, rubble
  for (const b of BOXES) {
    if (PROP_KINDS[b.kind]) { PROP_KINDS[b.kind](group, b); continue; }
    if (b.kind === 'crate' || b.kind === 'tall') {
      const m = add(bayBox(b.min[0], b.min[1], b.min[2], b.max[0], b.max[1], b.max[2], b.kind === 'tall' ? 1.2 : 1.1), b.kind === 'crate' ? crateMat : stoneMat);
      continue;
    }
    const outer = isOuter(b), alongX = (b.max[0] - b.min[0]) >= (b.max[2] - b.min[2]);
    const L = alongX ? b.max[0] - b.min[0] : b.max[2] - b.min[2];
    const n = Math.max(1, Math.round(L / range(6, 9)));
    for (let i = 0; i < n; i++) {
      const a0 = (alongX ? b.min[0] : b.min[2]) + L * i / n, a1 = a0 + L / n;
      const [x0, x1, z0, z1] = alongX ? [a0, a1, b.min[2], b.max[2]] : [b.min[0], b.max[0], a0, a1];
      const floors = outer ? 2 + (rnd() < 0.4 ? 1 : 0) : 1 + (rnd() < 0.5 ? 1 : 0);
      const H = 4 + floors * 4 + range(0, 0.8), ci = Math.floor(rnd() * PLASTER.length);
      add(bayBox(x0, 0, z0, x1, 4, z1, 4), lowers[ci], 0, 0, 0, false);
      add(bayBox(x0, 4, z0, x1, H, z1, 4), uppers[(ci + 2) % uppers.length], 0, 0, 0, !outer);
      add(new THREE.BoxGeometry(x1 - x0 + 0.5, 0.35, z1 - z0 + 0.5), corniceMat, (x0 + x1) / 2, H, (z0 + z1) / 2, false);
      const roof = add(new THREE.BoxGeometry(x1 - x0 + 0.3, 0.5, z1 - z0 + 0.3), roofMat, (x0 + x1) / 2, H + 0.42, (z0 + z1) / 2, false);
      if (rnd() < 0.25) { // shell-damaged roofline: a chunk missing and charred beams poking out
        roof.scale.x = 0.6; roof.position.x += (x1 - x0) * 0.2;
        for (let k = 0; k < 3; k++) { const beam = add(new THREE.BoxGeometry(0.18, 0.18, range(1.5, 3)), new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 1 }), x0 + 0.5 + k * 0.6, H + 0.4, (z0 + z1) / 2, false); beam.rotation.set(range(-0.6, 0.6), range(-1, 1), 0); }
      }
      // street-facing ground spots on both long sides
      const mid = [(x0 + x1) / 2, (z0 + z1) / 2];
      const sides = alongX ? [[0, -1, z0], [0, 1, z1]] : [[-1, 0, x0], [1, 0, x1]];
      for (const [dx, dz, edge] of sides) {
        const px = dx ? edge + dx * 0.02 : mid[0], pz = dz ? edge + dz * 0.02 : mid[1];
        if (positionFree(px + dx * 1.6, 0.05, pz + dz * 1.6, 1.8, 0.5)) faces.push({ x: px, z: pz, dx, dz, w: (alongX ? x1 - x0 : z1 - z0) });
      }
    }
  }

  // ---------------- cobbled streets
  const fw = BOUNDS.maxX - BOUNDS.minX + 2, fd = BOUNDS.maxZ - BOUNDS.minZ + 2, ct = cobbleTex(); ct.repeat.set(fw / 6, fd / 6);
  const floor = add(new THREE.PlaneGeometry(fw, fd), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.95 }), 0, 0, 0, false);
  floor.rotation.x = -Math.PI / 2;

  // ---------------- trattorias: awnings (some torn), signs, tables with checked cloths, toppled chairs, pots
  const NAMES = ['Trattoria', 'Osteria', 'Pizzeria', 'Caffè', 'Gelateria', 'Enoteca', 'Forno', 'Bottega', 'Taverna', 'Pasticceria'];
  const AWN = ['#c8202e', '#2f6b45', '#2d5a8a', '#d9772a', '#7a2a5a'];
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.8 }), ironMat = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.6, metalness: 0.6 });
  const potMat = new THREE.MeshStandardMaterial({ color: 0xb4582f, roughness: 0.9 }), leafMat = new THREE.MeshStandardMaterial({ color: 0x4f8a3a, roughness: 0.9 }), flowerMat = new THREE.MeshStandardMaterial({ color: 0xe0283a, emissive: 0x400008, roughness: 0.8 });
  const clothMat = new THREE.MeshStandardMaterial({ map: clothTex, roughness: 0.9 });
  function chair(x, z, rot, toppled) {
    const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = rot; group.add(c);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.42), woodMat); seat.position.y = 0.45; c.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.45, 0.05), woodMat); back.position.set(0, 0.7, 0.19); c.add(back);
    for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.04), woodMat); l.position.set(lx, 0.225, lz); c.add(l); }
    if (toppled) { c.rotation.z = Math.PI / 2; c.position.y = 0.22; }
    c.traverse(o => { if (o.isMesh) o.castShadow = true; });
  }
  let used = 0;
  faces.sort(() => rnd() - 0.5);
  for (const f of faces) {
    if (used > 26) break;
    const inSite = SITES.some(s => f.x > s.min[0] - 1 && f.x < s.max[0] + 1 && f.z > s.min[1] - 1 && f.z < s.max[1] + 1);
    used++;
    const ry = Math.atan2(f.dx, f.dz), out = (d) => [f.x + f.dx * d, f.z + f.dz * d];
    // awning: slanted striped canvas above head height
    const torn = rnd() < 0.3, aw = Math.min(3.4, f.w - 0.6);
    const am = new THREE.MeshStandardMaterial({ map: awningTex(pick(AWN)), roughness: 0.9, side: THREE.DoubleSide });
    const awn = new THREE.Mesh(new THREE.PlaneGeometry(aw, 1.5), am);
    const [axp, azp] = out(0.65); awn.position.set(axp, 3.15, azp); awn.rotation.order = 'YXZ'; awn.rotation.set(-Math.PI / 2 + (torn ? 1.15 : 0.45), ry, torn ? 0.35 : 0);
    if (torn) awn.position.y = 2.75;
    awn.castShadow = true; group.add(awn);
    // name board above the awning
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.5), new THREE.MeshStandardMaterial({ map: signTex(pick(NAMES)), roughness: 0.7 }));
    const [sx, sz] = out(0.04); sg.position.set(sx, 3.75, sz); sg.rotation.y = ry; if (rnd() < 0.25) sg.rotation.z = range(-0.25, 0.25); group.add(sg);
    // wall lantern
    const [lx, lz] = out(0.2); const lan = add(new THREE.BoxGeometry(0.16, 0.28, 0.16), new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffb860, emissiveIntensity: rnd() < 0.3 ? 0 : 1.2 }), lx + (f.dz ? aw / 2 + 0.3 : 0), 2.7, lz + (f.dx ? aw / 2 + 0.3 : 0), false);
    // tables only where there's room and not on a site
    if (!inSite && Math.abs(f.z) < 28.5 && rnd() < 0.7) { // never in the spawn alcoves
      const [tx, tz] = out(1.1);
      if (positionFree(tx, 0.05, tz, 1.0, 0.7)) {
        const top = add(new THREE.CylinderGeometry(0.45, 0.45, 0.04, 20), clothMat, tx, 0.76, tz);
        if (rnd() < 0.25) { top.rotation.z = 1.2; top.position.y = 0.4; } // knocked over
        else add(new THREE.CylinderGeometry(0.04, 0.04, 0.74, 8), ironMat, tx, 0.37, tz);
        const t = rnd() < 0.5; chair(tx + (f.dz ? 0.7 : 0), tz + (f.dx ? 0.7 : 0), ry + 1.57, t); chair(tx - (f.dz ? 0.7 : 0), tz - (f.dx ? 0.7 : 0), ry - 1.57, !t && rnd() < 0.4);
        if (rnd() < 0.6) add(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 8), new THREE.MeshStandardMaterial({ color: 0x2a4a22, roughness: 0.3 }), tx + 0.1, 0.89, tz); // wine bottle
      }
    }
    // potted geraniums by the door
    if (rnd() < 0.6) { const [px, pz] = out(0.35), side = f.dz ? 1 : 0; const p0 = [px + side * (aw / 2 - 0.2), pz + (1 - side) * (aw / 2 - 0.2)];
      add(new THREE.CylinderGeometry(0.22, 0.16, 0.4, 12), potMat, p0[0], 0.2, p0[1]); add(new THREE.SphereGeometry(0.24, 10, 8), leafMat, p0[0], 0.5, p0[1]);
      for (let k = 0; k < 4; k++) add(new THREE.SphereGeometry(0.06, 6, 5), flowerMat, p0[0] + range(-0.15, 0.15), 0.62, p0[1] + range(-0.15, 0.15), false); }
  }

  // ---------------- war damage: rubble at wall bases, craters, debris, abandoned scooters
  const rubMats = [new THREE.MeshStandardMaterial({ color: 0xd9a46a, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0x9a4a32, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0xcfc4ae, roughness: 1 })];
  const chunk = new THREE.DodecahedronGeometry(1, 0);
  for (const f of faces.slice(10, 34)) {
    const n = 5 + Math.floor(rnd() * 8), along = f.dz ? [1, 0] : [0, 1];
    const o = range(-f.w / 3, f.w / 3);
    for (let k = 0; k < n; k++) {
      const s = range(0.08, 0.3), m = add(chunk, pick(rubMats), f.x + f.dx * range(0.1, 0.8) + along[0] * (o + range(-0.6, 0.6)), s * 0.6, f.z + f.dz * range(0.1, 0.8) + along[1] * (o + range(-0.6, 0.6)), false);
      m.scale.set(s, s * 0.7, s); m.rotation.set(rnd() * 3, rnd() * 3, 0);
    }
  }
  const scorchMat = new THREE.MeshBasicMaterial({ map: tex(128, 128, (g) => { scorch(g, 64, 64, 64); scorch(g, 64, 64, 40); }, false), transparent: true, depthWrite: false });
  for (let k = 0; k < 18; k++) {
    const x = range(BOUNDS.minX + 2, BOUNDS.maxX - 2), z = range(BOUNDS.minZ + 2, BOUNDS.maxZ - 2);
    if (!positionFree(x, 0.05, z, 1, 0.5)) continue;
    const m = add(new THREE.PlaneGeometry(range(2, 4), range(2, 4)), scorchMat, x, 0.015, z, false); m.rotation.x = -Math.PI / 2; m.rotation.z = rnd() * 6; m.receiveShadow = false;
  }
  // paper & leaf debris
  const deb = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 0.16), new THREE.MeshStandardMaterial({ color: 0xece4d4, roughness: 1, side: THREE.DoubleSide }), 160);
  const dm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let k = 0; k < 160; k++) { const x = range(BOUNDS.minX, BOUNDS.maxX), z = range(BOUNDS.minZ, BOUNDS.maxZ); e.set(-Math.PI / 2 + range(-0.2, 0.2), rnd() * 6, 0); q.setFromEuler(e); dm.compose(new THREE.Vector3(x, 0.02, z), q, new THREE.Vector3(1, 1, 1)); deb.setMatrixAt(k, dm); deb.setColorAt(k, new THREE.Color(pick([0xece4d4, 0xd9c08a, 0xb98a4a, 0xe0d0b0]))); }
  group.add(deb);
  // abandoned, tipped-over scooters
  const scootCol = [0x7fc4b8, 0xe0283a, 0xf1d56a];
  [[-33, 24], [32, -2], [-4.5, -2], [5, 18]].map(([x, z]) => [x * S, z * S]).forEach(([x, z], i) => {
    if (!positionFree(x, 0.05, z, 1, 0.9)) return;
    const s = new THREE.Group(); s.position.set(x, 0.32, z); s.rotation.set(0, rnd() * 6, 1.35); group.add(s);
    const bm = new THREE.MeshStandardMaterial({ color: scootCol[i % 3], roughness: 0.4, metalness: 0.3 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.7, 4, 10), bm); body.rotation.z = Math.PI / 2; body.position.y = 0.35; s.add(body);
    for (const wx of [-0.55, 0.55]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.07, 6, 14), ironMat); w.position.set(wx, 0.2, 0); s.add(w); }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, 0.5), ironMat); bar.position.set(0.55, 0.8, 0); s.add(bar);
    s.traverse(o => { if (o.isMesh) o.castShadow = true; });
  });

  // ---------------- string lights and laundry strung across the streets (some lines snapped)
  const bulbs = []; const lineMat = new THREE.LineBasicMaterial({ color: 0x222222 });
  function strand(a, b, sag, broken) {
    const pts = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16; const p = new THREE.Vector3().lerpVectors(a, b, t); p.y -= Math.sin(t * Math.PI) * sag;
      if (broken && t > 0.5) { p.copy(b); p.y = b.y - (t - 0.5) * 2 * 3.2; p.x += (a.x - b.x) * 0.04 * (t - 0.5); p.z += (a.z - b.z) * 0.04 * (t - 0.5); }
      pts.push(p); }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
    return pts;
  }
  const streets = [ // [x0,z0,x1,z1] spans across lanes
    [-38, 14, -28, 14], [-38, -2, -28, -2], [-38, 26, -28, 26], [28, 18, 38, 18], [28, 3, 38, 3], [28, 26, 38, 26],
    [-8, 18, 8, 18], [-8, 4, 8, 4], [-8, -2, 8, -2], [-17, -18, -8, -24], [8, -24, 17, -18], [-8, -28, 8, -28], [-8, 28, 8, 28],
  ];
  streets.forEach(([x0, z0, x1, z1], i) => { x0 *= S; z0 *= S; x1 *= S; z1 *= S;
    const y = range(5, 6.5), broken = rnd() < 0.25;
    const pts = strand(new THREE.Vector3(x0, y, z0), new THREE.Vector3(x1, y, z1), 0.9, broken);
    if (i % 3 === 2) { // laundry
      pts.forEach((p, k) => { if (k % 3 || k === 0 || k === 16) return; const c = add(new THREE.PlaneGeometry(0.6, 0.8), new THREE.MeshStandardMaterial({ color: pick([0xffffff, 0x8ab4e8, 0xf1d56a, 0xe08a9a]), side: THREE.DoubleSide, roughness: 1 }), p.x, p.y - 0.42, p.z, false); c.rotation.y = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2; });
    } else pts.forEach((p, k) => { if (k % 2 === 0) bulbs.push([p, rnd() < 0.2]); });
  });
  const bulbOn = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffc070, emissiveIntensity: 2.2 }), bulbs.length);
  bulbs.forEach(([p, dead], k) => { dm.makeTranslation(p.x, p.y - 0.1, p.z); bulbOn.setMatrixAt(k, dm); bulbOn.setColorAt(k, new THREE.Color(dead ? 0x333333 : 0xffffff)); });
  group.add(bulbOn);

  // ---------------- skyline beyond the walls: a great dome, bell towers, umbrella pines, and smoke from the fighting
  const far = new THREE.MeshStandardMaterial({ color: 0xd8c2a0, roughness: 1, fog: true });
  const dome = add(new THREE.SphereGeometry(18, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9fb0b8, roughness: 0.8 }), 30, 26, -110, false);
  add(new THREE.CylinderGeometry(19, 19, 18, 24), far, 30, 17, -110, false);
  add(new THREE.CylinderGeometry(2, 2, 8, 10), far, 30, 47, -110, false);
  [[-70, -60], [85, 20], [-95, 40], [60, 95]].forEach(([x, z]) => { add(new THREE.BoxGeometry(6, 38, 6), far, x, 19, z, false); add(new THREE.ConeGeometry(4.6, 8, 4), new THREE.MeshStandardMaterial({ color: 0xa85a36 }), x, 42, z, false).rotation.y = Math.PI / 4; });
  const pineTrunk = new THREE.MeshStandardMaterial({ color: 0x5a4030 }), pineTop = new THREE.MeshStandardMaterial({ color: 0x3f6a34, roughness: 1 });
  for (let k = 0; k < 14; k++) { const a = rnd() * Math.PI * 2, r = range(60, 90), x = Math.cos(a) * r, z = Math.sin(a) * r;
    add(new THREE.CylinderGeometry(0.5, 0.7, 16, 6), pineTrunk, x, 8, z, false); const t = add(new THREE.SphereGeometry(7, 10, 6), pineTop, x, 17, z, false); t.scale.y = 0.4; }
  const smokeMat = new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, fog: false });
  [[-60, -90], [70, -70], [-90, 30], [40, 100], [100, -10]].forEach(([x, z]) => { const s = new THREE.Sprite(smokeMat); s.position.set(x, 30, z); s.scale.set(22, 60, 1); group.add(s); });

  // ---------------- site markings painted on the cobbles + marble street plaques pointing the way
  for (const s of SITES) {
    const w = s.max[0] - s.min[0], d = s.max[1] - s.min[1];
    const t = tex(512, Math.round(512 * d / w), (g, cw, ch) => {
      g.strokeStyle = 'rgba(255,70,85,.9)'; g.lineWidth = 8; g.setLineDash([28, 16]); g.strokeRect(6, 6, cw - 12, ch - 12);
      g.fillStyle = 'rgba(255,70,85,.10)'; g.fillRect(6, 6, cw - 12, ch - 12);
      g.setLineDash([]); g.fillStyle = 'rgba(255,70,85,.6)'; g.font = `bold ${ch * 0.6}px Bebas Neue, Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.id, cw / 2, ch / 2 + ch * 0.04);
    }, false);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set((s.min[0] + s.max[0]) / 2, 0.025, (s.min[1] + s.max[1]) / 2); group.add(m);
  }
  const plaque = (text, x, y, z, ry) => {
    x = Math.sign(x) * (Math.abs(x) - 0.03) * S + Math.sign(x) * 0.03; z *= S;
    const t = tex(256, 110, (g, w, h) => { g.fillStyle = '#efe8da'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8a7a60'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = '#8a1c1c'; g.font = '58px Bebas Neue, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4); }, false);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.82), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })); m.position.set(x, y, z); m.rotation.y = ry; group.add(m);
  };
  plaque('A ←', -8 - 0.03, 2.4, 22, -Math.PI / 2); plaque('→ B', 8.03, 2.4, 22, Math.PI / 2);
  plaque('A ↑', -28.03, 2.4, 0, -Math.PI / 2); plaque('B ↑', 28.03, 2.4, 0, Math.PI / 2);
  plaque('← A', -8.03, 2.4, -4, -Math.PI / 2); plaque('B →', 8.03, 2.4, -4, Math.PI / 2);
  plaque('A LINK', -17.03, 2.4, -12, -Math.PI / 2); plaque('B LINK', 17.03, 2.4, -12, Math.PI / 2);
  return group;
}

// bright Mediterranean afternoon with a little haze from distant fires
export function romeAtmosphere(scene, renderer, sun, hemi, sky) {
  scene.background = new THREE.Color(0xa9c8e8);
  scene.fog = new THREE.Fog(0xe6dccb, 70, 190);
  renderer.toneMappingExposure = 1.15;
  hemi.color.set(0xe4f0ff); hemi.groundColor.set(0xb59a7a); hemi.intensity = 1.7;
  sun.color.set(0xfff0d2); sun.intensity = 3.4; sun.position.set(-25, 70, 35);
  sky.material.fragmentShader = 'varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 top = vec3(0.33,0.58,0.90); vec3 hor = vec3(0.95,0.88,0.76); vec3 c = mix(hor, top, smoothstep(-0.02, 0.45, h)); gl_FragColor = vec4(c,1.0); }';
  sky.material.needsUpdate = true;
}

// ---------------- street cover props (their collision boxes live in shared/map.js)
const M_ = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
function put(group, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; group.add(m); return m; }
const dims = (b) => ({ cx: (b.min[0] + b.max[0]) / 2, cz: (b.min[2] + b.max[2]) / 2, sx: b.max[0] - b.min[0], sz: b.max[2] - b.min[2], h: b.max[1] - b.min[1] });
const PROP_KINDS = {
  car(group, b) { // burnt-out little city car
    const { cx, cz, sx, sz, h } = dims(b), along = sz > sx, L = Math.max(sx, sz), W = Math.min(sx, sz);
    const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = along ? Math.PI / 2 : 0; group.add(g);
    const shell = M_(0x3a2c24, { roughness: 1, metalness: 0.3 }), rust = M_(0x8a4a2a, { roughness: 1 }), soot = M_(0x151210, { roughness: 1 });
    put(g, new THREE.BoxGeometry(L, h * 0.55, W), shell, 0, 0.3 + h * 0.27, 0);
    put(g, new THREE.BoxGeometry(L * 0.55, h * 0.4, W * 0.9), rust, -L * 0.05, h * 0.78 + 0.03, 0);
    for (const sd of [-1, 1]) put(g, new THREE.PlaneGeometry(L * 0.5, h * 0.3), soot, -L * 0.05, h * 0.8, sd * W * 0.455, 0, sd > 0 ? 0 : Math.PI, 0); // blown-out windows
    for (const [wx, wz] of [[-L * 0.32, -W * 0.45], [L * 0.32, -W * 0.45], [-L * 0.32, W * 0.45], [L * 0.32, W * 0.45]]) put(g, new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12), soot, wx, 0.3, wz, Math.PI / 2);
    put(g, new THREE.BoxGeometry(0.06, 0.2, W * 0.8), M_(0x6a6a6a, { metalness: 0.6 }), L / 2, 0.45, 0); // bumper
  },
  sandbag(group, b) { // stacked sandbag wall
    const { cx, cz, sx, sz, h } = dims(b), along = sx < sz, L = Math.max(sx, sz), T = Math.min(sx, sz);
    const mat = M_(0xb8a274, { roughness: 1 }), rows = 3, per = Math.max(2, Math.round(L / 0.6));
    for (let r = 0; r < rows; r++) for (let i = 0; i < per - (r % 2); i++) {
      const u = -L / 2 + (i + 0.5 + (r % 2) * 0.5) * (L / per), y = 0.18 + r * (h / rows);
      const bag = put(group, new THREE.CapsuleGeometry(0.17, L / per - 0.3, 4, 8), mat, along ? cx : cx + u, y, along ? cz + u : cz, 0, 0, Math.PI / 2);
      if (along) bag.rotation.set(Math.PI / 2, 0, 0);
      bag.scale.set(1, 1, T / 0.4);
    }
  },
  kiosk(group, b) { // green newsstand with a little roof and racks of magazines
    const { cx, cz, sx, sz, h } = dims(b);
    const green = M_(0x2f5a3a, { roughness: 0.6 });
    put(group, new THREE.BoxGeometry(sx, h - 0.25, sz), green, cx, (h - 0.25) / 2, cz);
    put(group, new THREE.BoxGeometry(sx + 0.5, 0.12, sz + 0.5), M_(0x22402c), cx, h - 0.15, cz);
    put(group, new THREE.BoxGeometry(sx + 0.2, 0.25, sz + 0.2), M_(0xe8dcc0), cx, h - 0.33, cz);
    const cols = [0xe0283a, 0x3d8bff, 0xffd23d, 0xffffff, 0xff8a1a, 0x7a2a5a];
    for (const sd of [-1, 1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) {
      const alongX = sx > sz, L = alongX ? sx : sz, u = -L / 2 + 0.25 + i * (L - 0.5) / 3;
      const mag = put(group, new THREE.PlaneGeometry(0.22, 0.3), M_(cols[(i + r * 2 + (sd > 0 ? 1 : 0)) % cols.length], { roughness: 0.5 }),
        alongX ? cx + u : cx + sd * (sx / 2 + 0.01), 0.6 + r * 0.42, alongX ? cz + sd * (sz / 2 + 0.01) : cz + u, -0.1, alongX ? (sd > 0 ? 0 : Math.PI) : sd * Math.PI / 2, (Math.random() - 0.5) * 0.3);
      if (Math.random() < 0.2) mag.visible = false; // some torn off
    }
  },
  fountain(group, b) { // small travertine basin with a water spout (dry and cracked on one side)
    const { cx, cz, sx, h } = dims(b), stone = M_(0xe3d8c2, { roughness: 0.9 });
    put(group, new THREE.CylinderGeometry(sx / 2, sx / 2 + 0.08, h, 24), stone, cx, h / 2, cz);
    put(group, new THREE.CylinderGeometry(sx / 2 - 0.15, sx / 2 - 0.15, 0.04, 24), M_(0x6fa8c8, { roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.85 }), cx, h - 0.08, cz);
    put(group, new THREE.CylinderGeometry(0.16, 0.24, 1.2, 10), stone, cx, h + 0.6, cz);
    put(group, new THREE.SphereGeometry(0.3, 12, 8), stone, cx, h + 1.25, cz).scale.y = 0.5;
    put(group, new THREE.DodecahedronGeometry(0.25, 0), stone, cx + sx / 2 + 0.2, 0.15, cz + 0.4); // a chipped-off chunk
  },
  barrel(group, b) { // wine barrel with iron hoops
    const { cx, cz, sx, h } = dims(b), r = sx / 2 - 0.02;
    put(group, new THREE.CylinderGeometry(r * 0.88, r * 0.88, h, 16), M_(0x7a4a26), cx, h / 2, cz);
    put(group, new THREE.CylinderGeometry(r, r, h * 0.5, 16), M_(0x8a5630), cx, h / 2, cz);
    for (const y of [0.12, 0.5, 0.88]) put(group, new THREE.CylinderGeometry(r * (y === 0.5 ? 1.01 : 0.9), r * (y === 0.5 ? 1.01 : 0.9), 0.05, 16), M_(0x2a2622, { metalness: 0.6 }), cx, h * y, cz);
  },
};

// broken stone wall: plaster over brick, jagged top, chunks fallen at the base
PROP_KINDS.ruin = (group, b) => {
  const { cx, cz, sx, sz, h } = dims(b);
  const t = tex(256, 128, (g, w, hh) => {
    g.fillStyle = '#e2b47a'; g.fillRect(0, 0, w, hh); grain(g, w, hh, 1500, 0.08);
    brickPatch(g, 20 + Math.random() * 60, 20, 90, 60); brickPatch(g, 150, 60 + Math.random() * 20, 70, 40);
    bulletHoles(g, w, hh, 14); scorch(g, w * 0.6, hh * 0.3, 50); crack(g, w * 0.3, 0, 40);
  });
  const m = put(group, bayBox(b.min[0], 0, b.min[2], b.max[0], h, b.max[2], h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }), 0, 0, 0);
  const stone = M_(0xd9a46a, { roughness: 1 }), brick = M_(0x9a4a32, { roughness: 1 });
  const alongX = sx >= sz, L = Math.max(sx, sz);
  for (let i = 0; i < Math.round(L / 0.35); i++) { // jagged broken top
    const u = -L / 2 + (i + 0.5) * L / Math.round(L / 0.35), hh = 0.1 + Math.random() * 0.45;
    put(group, new THREE.BoxGeometry(alongX ? 0.34 : Math.min(sx, sz), hh, alongX ? Math.min(sx, sz) : 0.34), Math.random() < 0.5 ? stone : brick, alongX ? cx + u : cx, h + hh / 2, alongX ? cz : cz + u);
  }
  for (let i = 0; i < 6; i++) { const ch = put(group, new THREE.DodecahedronGeometry(0.12 + Math.random() * 0.15, 0), Math.random() < 0.5 ? stone : brick, cx + (Math.random() - 0.5) * (sx + 1), 0.1, cz + (Math.random() - 0.5) * (sz + 1)); ch.rotation.set(Math.random() * 3, Math.random() * 3, 0); }
};
