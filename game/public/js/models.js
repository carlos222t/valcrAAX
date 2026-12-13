// VALCRUX — procedural 3D models: map, weapons (with skins, charms, optics), the opponent, gadgets.
import * as THREE from 'three';
import { BOXES, SITES, BOUNDS, LABELS } from '/shared/map.js';
import { SPECIALS } from './specials.js';

const CORAL = 0xff4655;
const safeColor = (c, fb = '#888888') => (typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c)) ? c : fb;

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}
function speckle(g, w, h, n, alpha) {
  for (let i = 0; i < n; i++) { const v = Math.random() * 255 | 0; g.fillStyle = `rgba(${v},${v},${v},${alpha})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); }
}

// ---------------------------------------------------------------- textures
export const TEX = {};
function makeTextures() {
  TEX.concrete = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#3a3f47'; g.fillRect(0, 0, w, h); speckle(g, w, h, 3000, 0.06);
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    g.strokeStyle = 'rgba(255,255,255,.05)'; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    g.fillStyle = 'rgba(0,0,0,.25)'; [[20, 20], [w - 24, 20], [20, h - 24], [w - 24, h - 24]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); });
  });
  TEX.floor = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#2b2f35'; g.fillRect(0, 0, w, h); speckle(g, w, h, 4000, 0.05);
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.04)'; g.lineWidth = 1; g.strokeRect(4, 4, w - 8, h - 8);
  });
  TEX.crate = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#4a4f57'; g.fillRect(0, 0, w, h); speckle(g, w, h, 800, 0.08);
    g.strokeStyle = '#2a2e34'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.strokeStyle = 'rgba(255,70,85,.85)'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, h - 16); g.lineTo(w, h - 16); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 3; g.beginPath(); g.moveTo(8, 8); g.lineTo(w - 8, h - 8); g.stroke();
  });
  TEX.tall = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#5a4a3c'; g.fillRect(0, 0, w, h); speckle(g, w, h, 900, 0.08);
    for (let y = 0; y < h; y += 16) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y, w, 2); }
    g.strokeStyle = '#2a2420'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  });
}

// Box geometry with UVs in world metres (so textures tile evenly)
function worldBox(b, scale = 2) {
  const sx = b.max[0] - b.min[0], sy = b.max[1] - b.min[1], sz = b.max[2] - b.min[2];
  const g = new THREE.BoxGeometry(sx, sy, sz);
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    const [w, h] = nx > 0.5 ? [sz, sy] : ny > 0.5 ? [sx, sz] : [sx, sy];
    uv.setXY(i, uv.getX(i) * w / scale, uv.getY(i) * h / scale);
  }
  g.translate((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
  return g;
}

export function buildMap(scene) {
  makeTextures();
  const group = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ map: TEX.concrete, roughness: 0.92, metalness: 0.05 });
  const crateMat = new THREE.MeshStandardMaterial({ map: TEX.crate, roughness: 0.8, metalness: 0.15 });
  const tallMat = new THREE.MeshStandardMaterial({ map: TEX.tall, roughness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: CORAL, emissive: CORAL, emissiveIntensity: 0.6, roughness: 0.5 });
  for (const b of BOXES) {
    const outer = b.min[0] < -38 || b.max[0] > 38 || b.min[2] < -34 || b.max[2] > 34;
    const mat = b.kind === 'crate' ? crateMat : b.kind === 'tall' ? tallMat : wallMat;
    const m = new THREE.Mesh(worldBox(b, b.kind === 'wall' ? 3 : (b.max[1] - b.min[1])), mat);
    m.castShadow = !outer; m.receiveShadow = true;
    group.add(m);
    // coral trim strip along the top of interior walls
    if (b.kind === 'wall' && !outer && b.max[1] > 3) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(b.max[0] - b.min[0] + 0.04, 0.08, b.max[2] - b.min[2] + 0.04), trimMat);
      t.position.set((b.min[0] + b.max[0]) / 2, 2.6, (b.min[2] + b.max[2]) / 2); group.add(t);
    }
  }
  // floor
  const fw = BOUNDS.maxX - BOUNDS.minX, fd = BOUNDS.maxZ - BOUNDS.minZ;
  TEX.floor.repeat.set(fw / 3, fd / 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd), new THREE.MeshStandardMaterial({ map: TEX.floor, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; group.add(floor);
  // site decals
  for (const s of SITES) {
    const w = s.max[0] - s.min[0], d = s.max[1] - s.min[1];
    const tex = canvasTex(512, Math.round(512 * d / w), (g, cw, ch) => {
      g.strokeStyle = 'rgba(255,70,85,.9)'; g.lineWidth = 8; g.setLineDash([28, 16]); g.strokeRect(6, 6, cw - 12, ch - 12);
      g.fillStyle = 'rgba(255,70,85,.10)'; g.fillRect(6, 6, cw - 12, ch - 12);
      g.setLineDash([]); g.fillStyle = 'rgba(255,70,85,.55)'; g.font = `bold ${ch * 0.6}px Bebas Neue, Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(s.id, cw / 2, ch / 2 + ch * 0.04);
    }, false);
    const dm = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    dm.rotation.x = -Math.PI / 2; dm.position.set((s.min[0] + s.max[0]) / 2, 0.02, (s.min[1] + s.max[1]) / 2); group.add(dm);
  }
  // wall signs that point to the sites
  const sign = (text, x, y, z, ry) => {
    const tex = canvasTex(256, 96, (g, w, h) => { g.fillStyle = '#16181c'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff4655'; g.fillRect(0, 0, 10, h); g.fillStyle = '#e9edf2'; g.font = '56px Bebas Neue, Impact, sans-serif'; g.textBaseline = 'middle'; g.fillText(text, 26, h / 2 + 4); }, false);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), new THREE.MeshBasicMaterial({ map: tex }));
    m.position.set(x, y, z); m.rotation.y = ry; group.add(m);
  };
  sign('A SITE  ←', -8 - 0.02, 2.2, 22, -Math.PI / 2); sign('→  B SITE', 8.02, 2.2, 22, Math.PI / 2);
  sign('A  ↑', -28.02, 2.2, 0, -Math.PI / 2); sign('B  ↑', 28.02, 2.2, 0, Math.PI / 2);
  sign('← A', -8.02, 2.2, -4, -Math.PI / 2); sign('B →', 8.02, 2.2, -4, Math.PI / 2);
  sign('A LINK', -17.02, 2.2, -12, -Math.PI / 2); sign('B LINK', 17.02, 2.2, -12, Math.PI / 2);
  // lamps (emissive posts) for some light variety
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffc070, emissiveIntensity: 2 });
  [[-8.3, -8], [8.3, -8], [-8.3, 24], [8.3, 24], [-37.7, -6], [37.7, -6]].forEach(([x, z]) => {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.2, 0.2), lampMat); l.position.set(x, 3.4, z); group.add(l);
  });
  scene.add(group);
  return group;
}

// ---------------------------------------------------------------- skins
export function skinTexture(skin) {
  if (!skin || !Array.isArray(skin.colors) || !skin.colors.length) return null;
  const [a, b = a, c = b] = skin.colors.map(x => safeColor(x));
  return canvasTex(128, 128, (g, w, h) => {
    switch (skin.style) {
      case 'grad': { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, w, h); break; }
      case 'sheen': { const gr = g.createLinearGradient(0, 0, w, h * 0.4); gr.addColorStop(0, a); gr.addColorStop(0.45, b); gr.addColorStop(0.55, b); gr.addColorStop(1, a); g.fillStyle = gr; g.fillRect(0, 0, w, h); break; }
      case 'camo': { g.fillStyle = a; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? b : c; g.beginPath(); const x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 5; k++) g.lineTo(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 30); g.fill(); } break; }
      case 'stripes': { g.fillStyle = a; g.fillRect(0, 0, w, h); g.strokeStyle = b; g.lineWidth = 8; for (let x = -h; x < w + h; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h * 0.7, h); g.stroke(); } break; }
      default: g.fillStyle = a; g.fillRect(0, 0, w, h);
    }
    speckle(g, w, h, 300, 0.04);
  });
}

const RARITY_COLOR = { Common: '#b8c2cc', Uncommon: '#3fbf5f', Rare: '#3d8bff', Epic: '#a55cff', Legendary: '#ffc23d' };

// ---------------------------------------------------------------- charms: detailed 3D trinkets on a short chain
const CM = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.2, ...o });
const CG = (c, k = 1) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k, roughness: 0.3 });
const extr = (pts, depth, bev = 0.0012) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2 }); g.translate(0, 0, -depth / 2); return g; };
const starPts = (R, r, n = 5) => Array.from({ length: n * 2 }, (_, i) => { const a = i * Math.PI / n - Math.PI / 2; const q = i % 2 ? r : R; return [Math.cos(a) * q, -Math.sin(a) * q]; });
const CHARM_MODELS = {
  'Dice Cube': g => { const c = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.026, 2, 2, 2), CM(0xf4f5f6, { roughness: 0.2 })); g.add(c); const pip = CM(0x1b1f24); [[0, 0, 0.0131], [0.007, 0.007, -0.0131], [-0.007, -0.007, -0.0131], [0.0131, 0.006, 0.006], [0.0131, -0.006, -0.006], [0.0131, 0, 0]].forEach(([x, y, z]) => { const p = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 6), pip); p.position.set(x, y, z); p.scale.set(Math.abs(x) > 0.013 ? 0.3 : 1, 1, Math.abs(z) > 0.013 ? 0.3 : 1); g.add(p); }); },
  'Soda Tab': g => { const m = CM(0xc9ced4, { metalness: 0.9, roughness: 0.25 }); const r = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.003, 8, 20), m); r.position.y = 0.008; g.add(r); const p = new THREE.Mesh(extr([[-0.012, -0.002], [0.012, -0.002], [0.014, -0.014], [0.008, -0.022], [-0.008, -0.022], [-0.014, -0.014]], 0.002), m); g.add(p); const h = new THREE.Mesh(new THREE.CircleGeometry(0.004, 12), CM(0x22262b)); h.position.set(0, -0.013, 0.0025); g.add(h); },
  'Paper Star': g => { g.add(new THREE.Mesh(extr(starPts(0.02, 0.009), 0.004, 0.002), CM(0xf7e7a1, { roughness: 0.7, flatShading: true }))); },
  'Tiny Bolt': g => { g.add(new THREE.Mesh(extr([[0.005, 0.02], [-0.012, -0.002], [-0.001, -0.002], [-0.006, -0.02], [0.012, 0.004], [0.001, 0.004]], 0.004), CM(0xffd33d, { metalness: 0.6, roughness: 0.25, emissive: 0x3a2a00 }))); },
  'Lucky Clover': g => { const l = CM(0x3fbf5f, { roughness: 0.6 }); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 10, 8), l); b.scale.set(1, 1, 0.35); b.position.set(Math.cos(a) * 0.009 + Math.cos(a + s * 1.2) * 0.004, Math.sin(a) * 0.009 + Math.sin(a + s * 1.2) * 0.004, 0); g.add(b); } } const st = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.02, 6), CM(0x237a39)); st.position.set(0.004, -0.018, 0); st.rotation.z = 0.4; g.add(st); },
  'Mini Cactus': g => { const c = CM(0x4caf50, { roughness: 0.7 }); const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.02, 4, 10), c); b.position.y = 0.004; g.add(b); for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.0035, 0.008, 4, 8), c); a.position.set(s * 0.01, 0.006 + s * 0.003, 0); g.add(a); } for (let i = 0; i < 10; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.0006, 0.004, 4), CM(0xf4f1d0)); const an = i * 2.4; sp.position.set(Math.cos(an) * 0.006, -0.006 + i * 0.0025, Math.sin(an) * 0.006); sp.rotation.z = -Math.cos(an) * 1.5; g.add(sp); } const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.007, 0.01, 14), CM(0xc0603a)); pot.position.y = -0.014; g.add(pot); },
  'Retro Cassette': g => { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.022, 0.005), CM(0xff7a59))); const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.008), CM(0xfff3d6)); lab.position.set(0, 0.005, 0.0026); g.add(lab); const win = new THREE.Mesh(new THREE.PlaneGeometry(0.016, 0.007), CM(0x221a18, { roughness: 0.1 })); win.position.set(0, -0.004, 0.0027); g.add(win); for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.0028, 0.0011, 6, 12), CM(0xffffff)); r.position.set(s * 0.0055, -0.004, 0.003); g.add(r); } },
  'Rubber Duck': g => { const y = CM(0xffd400, { roughness: 0.25 }); const b = new THREE.Mesh(new THREE.SphereGeometry(0.013, 14, 10), y); b.scale.set(1.2, 0.8, 1); b.position.y = -0.006; g.add(b); const h = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 14, 10), y); h.position.set(-0.006, 0.01, 0); g.add(h); const bk = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.009, 8), CM(0xff7a1a)); bk.rotation.z = Math.PI / 2; bk.position.set(-0.016, 0.009, 0); bk.scale.z = 0.5; g.add(bk); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0017, 6, 6), CM(0x111111)); e.position.set(-0.011, 0.013, s * 0.005); g.add(e); } const tl = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.008, 6), y); tl.position.set(0.017, -0.001, 0); tl.rotation.z = -0.9; g.add(tl); },
  'Crystal Shard': g => { const m = new THREE.MeshPhysicalMaterial({ color: 0x7fd4ff, transparent: true, opacity: 0.85, roughness: 0, clearcoat: 1, emissive: 0x1a5f8a, emissiveIntensity: 0.6, flatShading: true }); [[0, 0, 0, 0.012, 2.2, 0], [0.008, -0.006, 0, 0.007, 1.8, -0.5], [-0.007, -0.007, 0.002, 0.006, 1.7, 0.5]].forEach(([x, y, z, r, s, rz]) => { const c = new THREE.Mesh(new THREE.OctahedronGeometry(r, 0), m); c.position.set(x, y, z); c.scale.y = s; c.rotation.z = rz; g.add(c); }); },
  'Neon Ghost': g => { const m = new THREE.MeshStandardMaterial({ color: 0x5cf2ff, emissive: 0x5cf2ff, emissiveIntensity: 0.6, transparent: true, opacity: 0.55 }); const h = new THREE.Mesh(new THREE.SphereGeometry(0.012, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), m); h.position.y = 0.004; g.add(h); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.016, 14, 1, true), m); b.position.y = -0.004; g.add(b); for (let i = 0; i < 5; i++) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.0035, 0.006, 6), m); const a = i / 5 * Math.PI * 2; t.position.set(Math.cos(a) * 0.009, -0.015, Math.sin(a) * 0.009); t.rotation.x = Math.PI; g.add(t); } for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0025, 8, 6), CM(0x0a1a22)); e.position.set(s * 0.004, 0.006, 0.011); g.add(e); } },
  'Robot Head': g => { g.add(new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.02, 0.018), CM(0x9aa3ad, { metalness: 0.8, roughness: 0.3 }))); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.002, 12), CG(0xff4655, 1.5)); e.rotation.x = Math.PI / 2; e.position.set(s * 0.006, 0.003, 0.0095); g.add(e); const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.004, 10), CM(0x5b6470)); ear.rotation.z = Math.PI / 2; ear.position.set(s * 0.014, 0, 0); g.add(ear); } for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.004, 0.001), CM(0x22262b)); t.position.set(-0.0045 + i * 0.003, -0.005, 0.0095); g.add(t); } const an = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0008, 0.008, 6), CM(0x8b939c)); an.position.y = 0.014; g.add(an); const ball = new THREE.Mesh(new THREE.SphereGeometry(0.002, 8, 6), CG(0xff4655, 1.5)); ball.position.y = 0.019; g.add(ball); },
  'Koi Token': g => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.004, 24), CM(0xf4f1ea, { roughness: 0.3 })); c.rotation.x = Math.PI / 2; g.add(c); const rim = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0015, 6, 24), CM(0x3d8bff, { metalness: 0.7 })); g.add(rim); for (const s of [-1, 1]) { const f = new THREE.Mesh(extr([[-0.009, 0.004], [-0.002, -0.006], [0.006, -0.002], [0.009, -0.006], [0.009, 0.004], [0.006, 0.001], [-0.002, 0.008]], 0.0015, 0.0004), CM(0xff6a2a)); f.position.z = s * 0.0025; f.rotation.y = s < 0 ? Math.PI : 0; g.add(f); } },
  'Plasma Orb': g => { g.add(new THREE.Mesh(new THREE.SphereGeometry(0.011, 18, 14), CG(0xd59bff, 1.2))); const s = new THREE.Mesh(new THREE.SphereGeometry(0.014, 18, 14), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, roughness: 0, clearcoat: 1 })); g.add(s); const r = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0012, 6, 30), CG(0xb070ff, 0.8)); r.rotation.set(1.2, 0.3, 0); g.add(r); g.userData.spin = r; },
  'Storm Lantern': g => { const f = CM(0x3a3f46, { metalness: 0.8 }); for (const y of [0.011, -0.011]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.003, 6), f); p.position.y = y; g.add(p); } for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, b = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0008, 0.022, 4), f); b.position.set(Math.cos(a) * 0.009, 0, Math.sin(a) * 0.009); g.add(b); } g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.005), CG(0x7fd4ff, 2))); const roof = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.007, 6), f); roof.position.y = 0.016; g.add(roof); },
  'Pocket Galaxy': g => { const d = new THREE.Mesh(new THREE.SphereGeometry(0.015, 18, 12), new THREE.MeshPhysicalMaterial({ color: 0x120a2a, transparent: true, opacity: 0.7, roughness: 0, clearcoat: 1 })); g.add(d); const pts = []; for (let i = 0; i < 160; i++) { const arm = i % 2, t = Math.random(), a = t * 5 + arm * Math.PI, r = t * 0.011; pts.push(Math.cos(a) * r + (Math.random() - 0.5) * 0.002, (Math.random() - 0.5) * 0.0015, Math.sin(a) * r + (Math.random() - 0.5) * 0.002); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xc9b8ff, size: 0.0012 })); p.rotation.x = 0.5; g.add(p); g.userData.spin = p; },
  'Cyber Cat': g => { const b = CM(0x22252b, { metalness: 0.6 }); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.018, 0.014), b)); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.009, 4), b); e.position.set(s * 0.008, 0.012, 0); g.add(e); const ey = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.002, 0.001), CG(0xff3ecf, 1.8)); ey.position.set(s * 0.005, 0.002, 0.0072); g.add(ey); for (const w of [-1, 1]) { const wh = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.0004, 0.0004), CG(0x3df5c8, 1)); wh.position.set(s * 0.012, -0.003 + w * 0.0015, 0.007); g.add(wh); } } const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.0225, 0.0185, 0.0145)), new THREE.LineBasicMaterial({ color: 0xff3ecf })); g.add(edge); },
  // ---- legendaries: a soft glow + a few small twinkles
  'Golden Crown': g => { const gold = CM(0xffc23d, { metalness: 1, roughness: 0.18, emissive: 0x5a3a00 }); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.008, 24, 1, true), gold)); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, p = new THREE.Mesh(new THREE.ConeGeometry(0.0035, 0.012, 6), gold); p.position.set(Math.cos(a) * 0.013, 0.009, Math.sin(a) * 0.013); g.add(p); const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.0022), CG([0xff3355, 0x3d8bff, 0x3fbf5f][i % 3], 1.2)); gem.position.set(Math.cos(a) * 0.0135, 0, Math.sin(a) * 0.0135); g.add(gem); } return 0xffd23d; },
  'Dragon Heart': g => { const red = CM(0xc4162c, { metalness: 0.4, roughness: 0.25, emissive: 0x500008 }); for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.008, 14, 10), red); l.position.set(s * 0.006, 0.004, 0); g.add(l); } const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0115, 0.016, 16), red); tip.rotation.z = Math.PI; tip.position.y = -0.008; g.add(tip); const gold = CM(0xffb02e, { metalness: 1, roughness: 0.2 }); for (const s of [-1, 1]) { const w = new THREE.Mesh(extr([[0, 0], [0.016, 0.012], [0.02, 0.004], [0.015, 0.002], [0.018, -0.004], [0.01, -0.002]], 0.0015, 0.0005), gold); w.position.set(s * 0.01, 0.004, -0.002); w.scale.x = s; g.add(w); } return 0xff3b4a; },
  'Phoenix Feather': g => { const f = new THREE.Mesh(extr([[0.002, 0.022], [0.012, 0.008], [0.008, -0.01], [0.001, -0.022], [-0.006, -0.008], [-0.008, 0.006]], 0.0015, 0.0006), new THREE.MeshStandardMaterial({ color: 0xff7a1a, emissive: 0xff3a00, emissiveIntensity: 0.6, roughness: 0.5 })); g.add(f); const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.0007, 0.0007, 0.044, 6), CM(0xffe9a0, { emissive: 0x6a4a00 })); sp.rotation.z = 0.12; g.add(sp); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.0005, 0.0005), CG(0xffd23d, 1)); b.position.set(s * 0.004, -0.012 + i * 0.006, 0.0012); b.rotation.z = s * 0.6; g.add(b); } return 0xffa21a; },
  'Eclipse Relic': g => { const gold = CM(0xffc23d, { metalness: 1, roughness: 0.18 }); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0018, 8, 32), gold)); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = new THREE.Mesh(new THREE.ConeGeometry(0.0015, 0.005, 4), gold); r.position.set(Math.cos(a) * 0.0195, Math.sin(a) * 0.0195, 0); r.rotation.z = a - Math.PI / 2; g.add(r); } const sun = new THREE.Mesh(new THREE.CircleGeometry(0.012, 24), CG(0xffcf4d, 1.4)); g.add(sun); const moon = new THREE.Mesh(new THREE.CircleGeometry(0.0105, 24), CM(0x14121c)); moon.position.set(0.004, 0.002, 0.0008); g.add(moon); g.userData.moon = moon; return 0xffcf4d; },
  'Starfall Compass': g => { const gold = CM(0xe8c060, { metalness: 1, roughness: 0.2 }); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.005, 28), gold); c.rotation.x = Math.PI / 2; g.add(c); const face = new THREE.Mesh(new THREE.CircleGeometry(0.0125, 28), CM(0x14203a)); face.position.z = 0.0027; g.add(face); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, t = new THREE.Mesh(new THREE.BoxGeometry(0.0008, i % 2 ? 0.002 : 0.004, 0.0005), gold); t.position.set(Math.cos(a) * 0.0105, Math.sin(a) * 0.0105, 0.003); t.rotation.z = a - Math.PI / 2; g.add(t); } const n = new THREE.Group(); n.position.z = 0.0032; g.add(n); const nd = new THREE.Mesh(extr(starPts(0.009, 0.0025, 4), 0.0008, 0.0003), CG(0x9fe8ff, 1.6)); n.add(nd); g.userData.spin2 = n; const glass = new THREE.Mesh(new THREE.CircleGeometry(0.0125, 28), new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.15, roughness: 0, clearcoat: 1 })); glass.position.z = 0.0042; g.add(glass); return 0x9fe8ff; },
  'Aurora Prism': g => { const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, emissive: 0x40ffd0, emissiveIntensity: 0.5, transparent: true, opacity: 0.8, roughness: 0, clearcoat: 1, flatShading: true }); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.026, 3), m); g.add(p); const core = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.022, 6), CG(0xffffff, 1)); g.add(core); for (const y of [0.0135, -0.0135]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.002, 3), CM(0xc9d6e2, { metalness: 1, roughness: 0.2 })); cap.position.y = y; g.add(cap); } g.userData.hue = m; return 0x40ffd0; },
  'Molten Gem': g => { const m = new THREE.MeshStandardMaterial({ color: 0xff5a1a, emissive: 0xff3a00, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.3, flatShading: true }); const gm = new THREE.Mesh(new THREE.OctahedronGeometry(0.014, 1), m); gm.scale.y = 1.3; g.add(gm); const cage = CM(0x2a2422, { metalness: 0.8, roughness: 0.4 }); for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.0145, 0.0012, 6, 20, Math.PI), cage); b.rotation.y = i * Math.PI / 4; b.scale.y = 1.3; g.add(b); } g.userData.pulse = m; return 0xff5a1a; },
  'Winged Hourglass': g => { const gold = CM(0xffc23d, { metalness: 1, roughness: 0.2 }); for (const y of [0.014, -0.014]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.002, 16), gold); p.position.y = y; g.add(p); } for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2, r = new THREE.Mesh(new THREE.CylinderGeometry(0.0007, 0.0007, 0.028, 6), gold); r.position.set(Math.cos(a) * 0.008, 0, Math.sin(a) * 0.008); g.add(r); } const gl = new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.25, roughness: 0, clearcoat: 1 }); for (const s of [1, -1]) { const b = new THREE.Mesh(new THREE.ConeGeometry(0.0065, 0.012, 16, 1, true), gl); b.position.y = s * 0.006; b.rotation.x = s > 0 ? Math.PI : 0; g.add(b); } const sand = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.006, 16), CG(0xffd98a, 0.8)); sand.position.y = -0.009; g.add(sand); for (const s of [-1, 1]) { const w = new THREE.Mesh(extr([[0, 0], [0.012, 0.01], [0.018, 0.006], [0.014, 0.002], [0.017, -0.002], [0.008, -0.002]], 0.001, 0.0004), CM(0xf4f6ff, { emissive: 0x404858 })); w.position.set(s * 0.009, 0.002, 0); w.scale.x = s; g.add(w); } return 0xffe0a0; },
};
let _sparkTex = null;
function sparkTex() { if (_sparkTex) return _sparkTex; _sparkTex = canvasTex(32, 32, (g) => { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(15, 2, 2, 28); g.fillRect(2, 15, 28, 2); }, false); return _sparkTex; }
function charmMesh(charm) {
  const grp = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0xb8bec6, metalness: 0.95, roughness: 0.25 });
  // split-ring clip + 4 interlocking chain links
  const clip = new THREE.Mesh(new THREE.TorusGeometry(0.0045, 0.0011, 6, 14), metal); clip.rotation.y = Math.PI / 2; grp.add(clip);
  for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.0032, 0.0008, 5, 10), metal); l.scale.y = 1.5; l.position.y = -0.007 - i * 0.0075; l.rotation.y = i % 2 ? Math.PI / 2 : 0; grp.add(l); }
  const body = new THREE.Group(); body.position.y = -0.055; grp.add(body);
  const build = CHARM_MODELS[charm.name];
  let shine = null;
  if (build) shine = build(body) || null;
  else { const col = RARITY_COLOR[charm.rarity] || '#cccccc'; const t = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.005, 24), CM(col, { metalness: 0.7 })); t.rotation.x = Math.PI / 2; body.add(t); }
  if (charm.rarity === 'Legendary' && !shine) shine = 0xffd23d;
  // legendary: soft halo + a few small twinkles (kept subtle)
  const sparks = [];
  if (shine) {
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex(), color: shine, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.setScalar(0.06); body.add(halo); body.userData.halo = halo;
    for (let i = 0; i < 4; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(0.012); s.position.set((Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.03, 0.01); s.userData.ph = Math.random() * 10; body.add(s); sparks.push(s); }
  }
  grp.userData.tick = (t) => {
    const u = body.userData;
    if (u.spin) u.spin.rotation.y = t * 1.2;
    if (u.spin2) u.spin2.rotation.z = Math.sin(t * 0.7) * 0.6 + Math.sin(t * 2.3) * 0.1;
    if (u.moon) u.moon.position.x = 0.004 * Math.cos(t * 0.4);
    if (u.hue) u.hue.emissive.setHSL((t * 0.05) % 1, 0.9, 0.45);
    if (u.pulse) u.pulse.emissiveIntensity = 0.7 + Math.sin(t * 2.2) * 0.3;
    if (u.halo) u.halo.material.opacity = 0.16 + Math.sin(t * 1.6) * 0.06;
    for (const s of sparks) { const p = (t * 0.6 + s.userData.ph) % 3; s.material.opacity = p < 0.4 ? Math.sin(p / 0.4 * Math.PI) * 0.8 : 0; if (p > 2.9) s.position.set((Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.03, 0.01); }
  };
  return grp;
}

function scopeMesh(scope, bodyMat) {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x15181c, metalness: 0.6, roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: safeColor(scope.reticleColor, '#ff2d2d'), emissive: safeColor(scope.reticleColor, '#ff2d2d'), emissiveIntensity: 0.4, transparent: true, opacity: 0.35 });
  const mag = scope.magnification || 1;
  if (mag >= 2) { // tube optic
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 16), bodyMat); tube.rotation.x = Math.PI / 2; g.add(tube);
    const bell1 = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.04, 16), bodyMat); bell1.rotation.x = Math.PI / 2; bell1.position.z = -0.095; g.add(bell1);
    const bell2 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.03, 16), bodyMat); bell2.rotation.x = Math.PI / 2; bell2.position.z = 0.085; g.add(bell2);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.022, 16), glass); lens.position.z = -0.116; lens.rotation.y = Math.PI; g.add(lens);
    const ring = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.012), dark); ring.position.set(0, -0.025, -0.04); g.add(ring.clone()); ring.position.z = 0.04; g.add(ring);
    g.position.y = 0.035;
  } else { // reflex / holo
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.01, 0.06), dark); g.add(base);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.034, 0.008), bodyMat); frame.position.set(0, 0.02, -0.02); g.add(frame);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.022), glass); win.position.set(0, 0.022, -0.0155); g.add(win);
    g.position.y = 0.012;
  }
  return g;
}

// ---------------------------------------------------------------- built-in optics: every gun has its own
export const GUN_SCOPES = {
  pistol:  { name: 'Pinpoint micro dot', magnification: 1.1, reticle: 'dot', reticleColor: '#ff3030' },
  smg:     { name: 'Halo holo sight', magnification: 1.3, reticle: 'halo', reticleColor: '#35e6ff' },
  shotgun: { name: 'Ghost-ring irons', magnification: 1.15, reticle: 'ghost', reticleColor: '#7dff6a' },
  ar:      { name: 'Wedge prism 2x', magnification: 2.2, reticle: 'chevron', reticleColor: '#ffb21f', frame: 'square' },
  sniper:  { name: 'Longreach 5x', magnification: 5, reticle: 'mil', reticleColor: '#111111', frame: 'circle' },
};
// builds the optic for a weapon; returns { obj, eyeY } (eyeY = line of sight height above the mount)
function builtinScope(weapon) {
  const g = new THREE.Group();
  const M = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
  const Bx = (w, h, d) => new THREE.BoxGeometry(w, h, d), Cz = (r1, r2, l, s = 20) => { const c = new THREE.CylinderGeometry(r1, r2, l, s); c.rotateX(Math.PI / 2); return c; };
  const black = new THREE.MeshStandardMaterial({ color: 0x15181c, metalness: 0.6, roughness: 0.35 });
  const gun = new THREE.MeshStandardMaterial({ color: 0x2a2f36, metalness: 0.7, roughness: 0.3 });
  const glow = c => new THREE.MeshBasicMaterial({ color: c });
  const lensMat = c => new THREE.MeshPhysicalMaterial({ color: c, transparent: true, opacity: 0.45, roughness: 0, metalness: 0.2, clearcoat: 1 });
  switch (weapon) {
    case 'sniper': { // long tube, sunshade, turrets, gold power band, two rings, flip-up caps
      M(Cz(0.017, 0.017, 0.2), gun, 0, 0.04, 0);
      M(Cz(0.028, 0.017, 0.05), gun, 0, 0.04, -0.125); M(Cz(0.028, 0.028, 0.06), black, 0, 0.04, -0.18);   // objective bell + sunshade
      M(Cz(0.017, 0.022, 0.035), gun, 0, 0.04, 0.115); M(Cz(0.023, 0.023, 0.03), black, 0, 0.04, 0.145);  // eyepiece
      for (let i = 0; i < 5; i++) M(Cz(0.0235, 0.0235, 0.003), gun, 0, 0.04, 0.133 + i * 0.006);           // diopter grip ridges
      M(Cz(0.0185, 0.0185, 0.012), new THREE.MeshStandardMaterial({ color: 0xc9a13a, metalness: 0.9, roughness: 0.25 }), 0, 0.04, 0.075); // power band
      M(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 16), black, 0, 0.065, -0.005);                      // elevation turret
      M(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 16), black, 0.025, 0.04, -0.005, 0, 0, Math.PI / 2); // windage turret
      for (let i = 0; i < 3; i++) M(new THREE.TorusGeometry(0.0112, 0.0012, 4, 16), gun, 0, 0.06 + i * 0.006, -0.005, Math.PI / 2);
      M(new THREE.CylinderGeometry(0.007, 0.007, 0.012, 12), black, -0.022, 0.04, 0.03, 0, 0, Math.PI / 2); // parallax knob
      for (const z of [-0.06, 0.05]) { M(new THREE.TorusGeometry(0.019, 0.004, 6, 18), black, 0, 0.04, z); M(Bx(0.012, 0.024, 0.014), black, 0, 0.012, z); M(new THREE.CylinderGeometry(0.003, 0.003, 0.03, 8), gun, 0, 0.022, z, 0, 0, Math.PI / 2); }
      M(new THREE.CircleGeometry(0.026, 20), lensMat(0x3f7cff), 0, 0.04, -0.209, 0, Math.PI);
      M(new THREE.CircleGeometry(0.02, 20), lensMat(0x80b0ff), 0, 0.04, 0.161);
      M(Cz(0.03, 0.03, 0.006), black, 0, 0.072, -0.205, -1.3);                                             // flipped-up front cap
      return { obj: g, eyeY: 0.04 };
    }
    case 'ar': { // angular wedge prism with a hood, fibre-optic strip and side knob
      M(Bx(0.036, 0.03, 0.09), gun, 0, 0.03, 0);
      const wedge = M(Bx(0.036, 0.022, 0.05), gun, 0, 0.05, -0.012, 0.35);
      M(Bx(0.044, 0.04, 0.03), black, 0, 0.035, -0.06);                                                   // front hood
      M(Bx(0.032, 0.03, 0.02), black, 0, 0.032, 0.055);                                                   // eye cup
      M(Bx(0.03, 0.03, 0.002), lensMat(0xffb85a), 0, 0.035, -0.076);
      M(Bx(0.024, 0.022, 0.002), lensMat(0xffd59a), 0, 0.033, 0.066);
      M(new THREE.CylinderGeometry(0.003, 0.003, 0.07, 8), glow(0xffa21a), 0, 0.064, -0.005, Math.PI / 2 + 0.35); // amber fibre strip
      M(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 12), black, 0.024, 0.03, 0.01, 0, 0, Math.PI / 2);   // brightness knob
      for (let i = 0; i < 6; i++) M(Bx(0.002, 0.004, 0.012), gun, 0.03, 0.03 + Math.cos(i) * 0.007, 0.01 + Math.sin(i) * 0.007);
      M(Bx(0.03, 0.012, 0.08), black, 0, 0.008, 0); M(new THREE.CylinderGeometry(0.005, 0.005, 0.012, 8), gun, -0.02, 0.008, -0.02, 0, 0, Math.PI / 2); // mount + thumb screw
      return { obj: g, eyeY: 0.035 };
    }
    case 'smg': { // open holographic box: hood frame, glowing halo on the window, battery cap, buttons
      M(Bx(0.04, 0.012, 0.085), black, 0, 0.006, 0);
      M(Bx(0.006, 0.042, 0.06), gun, 0.021, 0.033, -0.008); M(Bx(0.006, 0.042, 0.06), gun, -0.021, 0.033, -0.008); // side walls
      M(Bx(0.048, 0.006, 0.065), gun, 0, 0.056, -0.008);                                                   // roof
      const win = M(new THREE.PlaneGeometry(0.034, 0.03), lensMat(0x7fe8ff), 0, 0.034, -0.03, 0, Math.PI);
      M(new THREE.TorusGeometry(0.008, 0.0009, 6, 24), glow(0x35e6ff), 0, 0.034, -0.031);
      M(new THREE.CylinderGeometry(0.009, 0.009, 0.03, 14), black, 0, 0.012, 0.04, 0, 0, Math.PI / 2);     // battery tube
      M(new THREE.CylinderGeometry(0.0095, 0.0095, 0.004, 14), gun, 0.017, 0.012, 0.04, 0, 0, Math.PI / 2);
      M(Bx(0.008, 0.004, 0.006), glow(0x35e6ff), 0.008, 0.014, 0.03); M(Bx(0.008, 0.004, 0.006), black, -0.008, 0.014, 0.03); // buttons
      return { obj: g, eyeY: 0.034 };
    }
    case 'shotgun': { // rear ghost ring with protective ears + front blade with a green bead
      M(Bx(0.03, 0.008, 0.02), black, 0, 0.004, 0.08);
      M(new THREE.TorusGeometry(0.008, 0.0028, 8, 20), gun, 0, 0.026, 0.08);
      M(Bx(0.004, 0.03, 0.012), black, 0.014, 0.02, 0.08); M(Bx(0.004, 0.03, 0.012), black, -0.014, 0.02, 0.08); // ears
      M(Bx(0.004, 0.022, 0.012), black, 0, 0.015, -0.47); M(new THREE.SphereGeometry(0.0035, 10, 8), glow(0x7dff6a), 0, 0.027, -0.47); // front post + bead
      return { obj: g, eyeY: 0.026 };
    }
    case 'pistol': { // tiny open reflex sitting on the slide
      M(Bx(0.026, 0.006, 0.034), black, 0, 0.003, 0);
      const hood = M(Bx(0.026, 0.02, 0.004), gun, 0, 0.016, -0.014, -0.25);
      M(Bx(0.004, 0.018, 0.012), gun, 0.011, 0.012, -0.008); M(Bx(0.004, 0.018, 0.012), gun, -0.011, 0.012, -0.008);
      M(new THREE.PlaneGeometry(0.018, 0.014), lensMat(0x9fd0ff), 0, 0.017, -0.0115, -0.25, Math.PI);
      M(new THREE.SphereGeometry(0.0016, 8, 6), glow(0xff3030), 0, 0.009, 0.01);                          // emitter
      return { obj: g, eyeY: 0.017 };
    }
  }
  return null;
}

// ---------------------------------------------------------------- sniper scope, styled to match the skin
function sniperScope(theme) {
  const g = new THREE.Group();
  const M = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
  const Cz = (r1, r2, l, s = 20) => { const c = new THREE.CylinderGeometry(r1, r2, l, s); c.rotateX(Math.PI / 2); return c; };
  const S = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.5, roughness: 0.4, ...o });
  const glowM = (c, i = 2) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i });
  const lens = c => new THREE.MeshPhysicalMaterial({ color: c, transparent: true, opacity: 0.5, roughness: 0, clearcoat: 1, emissive: c, emissiveIntensity: 0.3 });
  const Y = 0.04;
  const rings = (mat) => { for (const z of [-0.06, 0.05]) { M(new THREE.TorusGeometry(0.019, 0.004, 6, 18), mat, 0, Y, z); M(new THREE.BoxGeometry(0.012, 0.024, 0.014), mat, 0, 0.012, z); } };
  if (theme.model === 'starlance') { // cosmic: white tube, floating violet halos, star turret caps, crescent sunshade
    const white = S(0xe8eeff, { metalness: 0.6, roughness: 0.2 }), navy = S(0x2b2f6b), vio = glowM(0xa64bff);
    M(Cz(0.016, 0.016, 0.22), white, 0, Y, 0); M(Cz(0.026, 0.016, 0.05), white, 0, Y, -0.13); M(Cz(0.016, 0.021, 0.04), white, 0, Y, 0.125);
    for (let i = 0; i < 3; i++) M(new THREE.TorusGeometry(0.026, 0.003, 6, 24), vio, 0, Y, -0.07 + i * 0.06);
    const sh = M(new THREE.TorusGeometry(0.03, 0.006, 8, 20, Math.PI), white, 0, Y, -0.165); sh.rotation.z = 0;      // crescent sunshade
    M(new THREE.OctahedronGeometry(0.012), glowM(0xfff1a6, 2.5), 0, Y + 0.03, 0); M(new THREE.OctahedronGeometry(0.01), glowM(0xfff1a6, 2.5), 0.03, Y, 0);
    rings(navy);
    M(new THREE.CircleGeometry(0.025, 24), lens(0xa64bff), 0, Y, -0.156, 0, Math.PI); M(new THREE.CircleGeometry(0.019, 24), lens(0xd8b8ff), 0, Y, 0.146);
    return { obj: g, eyeY: Y, scope: { magnification: 4, reticle: 'celestial', reticleColor: '#c48bff', edge: '#a64bff', tint: 'rgba(60,20,110,.18)' }, parts: { scopeRings: g.children.filter(o => o.geometry && o.geometry.type === 'TorusGeometry' && o.material === vio) } };
  }
  if (theme.model === 'bonereaper') { // bone tube with vertebrae, claw mounts, horned turret, glowing red eye lens
    const bone = S(0xefe6cf, { metalness: 0, roughness: 0.7 }), dark = S(0x2a2522), red = glowM(0xff3b4a, 2.2);
    M(Cz(0.015, 0.015, 0.2), bone, 0, Y, 0); M(Cz(0.027, 0.015, 0.05), bone, 0, Y, -0.125); M(Cz(0.015, 0.02, 0.035), bone, 0, Y, 0.115);
    for (let i = 0; i < 6; i++) { M(Cz(0.019, 0.019, 0.01, 10), bone, 0, Y, -0.08 + i * 0.03); M(new THREE.ConeGeometry(0.004, 0.016, 5), bone, 0, Y + 0.024, -0.08 + i * 0.03); } // vertebrae + spines
    M(new THREE.SphereGeometry(0.012, 10, 8), bone, 0, Y + 0.026, 0.02);                                             // knuckle turret
    for (const s of [-1, 1]) M(new THREE.ConeGeometry(0.004, 0.022, 6), bone, s * 0.009, Y + 0.04, 0.02, 0, 0, -s * 0.5); // horns
    for (const z of [-0.06, 0.05]) for (const s of [-1, 1]) M(new THREE.ConeGeometry(0.004, 0.04, 5), dark, s * 0.016, 0.02, z, 0, 0, s * 2.6); // claw mounts
    M(new THREE.CircleGeometry(0.026, 20), lens(0xff3b4a), 0, Y, -0.151, 0, Math.PI); M(new THREE.CircleGeometry(0.018, 20), lens(0xff8080), 0, Y, 0.133);
    M(new THREE.TorusGeometry(0.026, 0.003, 6, 20), red, 0, Y, -0.15);
    return { obj: g, eyeY: Y, scope: { magnification: 4, reticle: 'eye', reticleColor: '#ff3b4a', edge: '#efe6cf', tint: 'rgba(120,0,10,.16)' } };
  }
  // regular skin (or factory): tube wears the skin, rings and turrets match its colours
  const body = theme.skinMat || S(0x2a2f36, { metalness: 0.7, roughness: 0.3 });
  const cols = (theme.colors || []).map(c => safeColor(c)); const c1 = cols[1] || cols[0] || '#c9a13a', c0 = cols[0] || '#2a2f36';
  const trim = S(c1, { metalness: 0.85, roughness: 0.25 }), black = S(0x15181c, { metalness: 0.6 });
  M(Cz(0.017, 0.017, 0.2), body, 0, Y, 0); M(Cz(0.028, 0.017, 0.05), body, 0, Y, -0.125); M(Cz(0.028, 0.028, 0.05), black, 0, Y, -0.175);
  M(Cz(0.017, 0.022, 0.035), body, 0, Y, 0.115); M(Cz(0.023, 0.023, 0.03), black, 0, Y, 0.145);
  M(Cz(0.0185, 0.0185, 0.012), trim, 0, Y, 0.075); M(Cz(0.0285, 0.0285, 0.006), trim, 0, Y, -0.152);
  M(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 16), trim, 0, Y + 0.025, -0.005); M(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 16), trim, 0.025, Y, -0.005, 0, 0, Math.PI / 2);
  rings(black);
  M(new THREE.CircleGeometry(0.026, 20), lens(c1), 0, Y, -0.2, 0, Math.PI); M(new THREE.CircleGeometry(0.02, 20), lens(c1), 0, Y, 0.161);
  return { obj: g, eyeY: Y, scope: { magnification: 4, reticle: 'mil', reticleColor: theme.colors ? c1 : '#111111', edge: theme.colors ? c0 : null } };
}

// ---------------------------------------------------------------- weapons (original stylized designs)
// returns { group, muzzle, mag, charmPivot, sightHeight }
export function buildGun(weapon, custom = {}) {
  const grp = new THREE.Group();
  const skinTex = skinTexture(custom.skin);
  const skinMat = new THREE.MeshStandardMaterial(skinTex ? { map: skinTex, roughness: 0.45, metalness: 0.3 } : { color: 0x5b6470, roughness: 0.55, metalness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1f25, roughness: 0.5, metalness: 0.6 });
  const accent = new THREE.MeshStandardMaterial({ color: CORAL, emissive: CORAL, emissiveIntensity: 0.25, roughness: 0.4 });
  const add = (geo, mat, x, y, z, parent = grp) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (r, l, seg = 12) => { const g = new THREE.CylinderGeometry(r, r, l, seg); g.rotateX(Math.PI / 2); return g; };
  let muzzleZ = -0.5, magObj = null, railY = 0.05, railZ = -0.05, charmAt = [0.03, -0.02, 0.12];
  const magGroup = new THREE.Group(); grp.add(magGroup);
  const special = custom.skin && custom.skin.model && SPECIALS[custom.skin.model] ? (weapon === 'shotgun' && SPECIALS[custom.skin.model + 'Shotgun'] ? SPECIALS[custom.skin.model + 'Shotgun'] : SPECIALS[custom.skin.model]) : null; let specialParts = {};
  if (weapon === 'knife' && !special) {
    // blade: an extruded profile carrying the skin; dark grip and guard (original design)
    const sh = new THREE.Shape();
    sh.moveTo(0, 0); sh.lineTo(0.17, 0); sh.lineTo(0.215, 0.016); sh.lineTo(0.17, 0.034); sh.lineTo(0.02, 0.034); sh.lineTo(0, 0.03); sh.closePath();
    const bg = new THREE.ExtrudeGeometry(sh, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 1 });
    bg.translate(0, -0.017, -0.0025); bg.rotateY(Math.PI / 2);
    const bladeMat = skinMat.clone(); if (bladeMat.map) { bladeMat.map = bladeMat.map.clone(); bladeMat.map.repeat.set(5, 5); bladeMat.map.needsUpdate = true; } else { bladeMat.color.set(0xb8c0c8); bladeMat.metalness = 0.85; bladeMat.roughness = 0.25; }
    const blade = new THREE.Mesh(bg, bladeMat); blade.position.z = -0.03; grp.add(blade);
    add(B(0.012, 0.06, 0.014), dark, 0, 0, -0.03);             // guard
    add(B(0.024, 0.03, 0.11), dark, 0, -0.004, 0.03);           // grip
    add(B(0.026, 0.004, 0.11), accent, 0, 0.012, 0.03);         // coral grip line
    add(B(0.02, 0.026, 0.015), skinMat, 0, -0.004, 0.092);       // pommel
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0, -0.24); grp.add(muzzle);
    return { group: grp, muzzle, mag: magGroup, charmPivot: null, sightHeight: 0.05, scope: null };
  }
  let ownSight = null;
  if (special) {
    const r = special({ grp, magGroup }); specialParts = r.parts || {};
    muzzleZ = r.muzzleZ; railY = r.railY === undefined ? 0.05 : r.railY; railZ = r.railZ ?? -0.05; charmAt = r.charmAt || charmAt;
  } else {
    // ---------- detailed, realistic-looking regular guns (side profiles extruded + machined parts)
    const steel = new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.32, metalness: 0.9 });
    const poly = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.8, metalness: 0.1 });
    const rub = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.95, metalness: 0 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc9a13a, roughness: 0.3, metalness: 0.9 });
    // side profile from [z, y] points (z forward = negative), extruded w wide and centred on x
    const P = (pts, w, mat, x = 0, bev = 0.003, parent = grp) => {
      const sh = new THREE.Shape(); pts.forEach(([z, y], i) => i ? sh.lineTo(-z, y) : sh.moveTo(-z, y)); sh.closePath();
      const d = Math.max(0.002, w - bev * 2);
      const geo = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 6 });
      geo.translate(0, 0, -d / 2); geo.rotateY(Math.PI / 2);
      const m = new THREE.Mesh(geo, mat); m.position.x = x; parent.add(m); return m;
    };
    const Bx = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = grp) => { const m = add(B(w, h, d), mat, x, y, z, parent); m.rotation.set(rx, ry, rz); return m; };
    const Cyl = (r1, r2, l, mat, x, y, z, seg = 16, parent = grp) => { const g = new THREE.CylinderGeometry(r1, r2, l, seg); g.rotateX(Math.PI / 2); return add(g, mat, x, y, z, parent); };
    const rail = (z0, z1, y, w = 0.022) => { Bx(w, 0.006, z0 - z1, dark, 0, y, (z0 + z1) / 2); for (let z = z0 - 0.005; z > z1; z -= 0.01) Bx(w + 0.004, 0.004, 0.005, dark, 0, y + 0.005, z); };
    const ribs = (n, x, y, z0, dz, w, h, d, mat) => { for (let i = 0; i < n; i++) Bx(w, h, d, mat, x, y, z0 + i * dz); };
    const trig = (z, y) => { Bx(0.005, 0.022, 0.006, steel, 0, y - 0.012, z, 0.35); P([[z + 0.03, y], [z + 0.03, y - 0.03], [z - 0.04, y - 0.03], [z - 0.045, y]], 0.006, dark, 0, 0); };
    switch (weapon) {
      case 'ar': { // modern sporting rifle
        P([[0.10, 0.0], [0.10, 0.038], [0.075, 0.046], [-0.22, 0.046], [-0.22, 0.0]], 0.05, skinMat);                          // upper receiver
        P([[0.09, 0.0], [0.09, -0.028], [0.06, -0.036], [-0.11, -0.036], [-0.115, -0.07], [-0.2, -0.07], [-0.205, -0.02], [-0.21, 0]], 0.048, skinMat); // lower + magwell
        Bx(0.002, 0.016, 0.055, dark, 0.026, 0.024, -0.03); ribs(4, 0.0265, 0.024, -0.05, 0.012, 0.0015, 0.014, 0.002, steel);   // ejection port + dust cover ribs
        Cyl(0.008, 0.008, 0.03, steel, 0.03, 0.032, 0.045);                                                                       // forward assist
        Bx(0.03, 0.01, 0.03, dark, 0, 0.048, 0.1); Bx(0.04, 0.008, 0.01, dark, 0, 0.048, 0.115);                                 // charging handle
        Bx(0.004, 0.012, 0.012, steel, 0.026, -0.012, 0.035); Bx(0.004, 0.008, 0.012, steel, 0.026, -0.008, -0.1);              // selector, mag release
        trig(0.0, -0.036);
        P([[0.035, -0.03], [-0.015, -0.03], [0.012, -0.125], [0.058, -0.13], [0.064, -0.116]], 0.034, poly, 0, 0.004);           // pistol grip
        ribs(5, 0.019, -0.07, 0.008, 0.012, 0.002, 0.05, 0.004, rub);
        Cyl(0.014, 0.014, 0.2, dark, 0, 0.012, 0.19);                                                                            // buffer tube
        P([[0.14, 0.035], [0.3, 0.04], [0.31, -0.075], [0.275, -0.078], [0.2, -0.02], [0.14, -0.012]], 0.044, skinMat, 0, 0.005); // adjustable stock
        Bx(0.046, 0.12, 0.014, rub, 0, -0.018, 0.312); Bx(0.004, 0.02, 0.08, dark, 0, -0.02, 0.22);                              // butt pad, adjust lever
        const hg = Cyl(0.031, 0.031, 0.3, skinMat, 0, 0.012, -0.37, 8); hg.rotation.z = Math.PI / 8;                          // octagonal handguard
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) Bx(0.002, 0.008, 0.035, dark, s * 0.029, 0.012, -0.27 - i * 0.07); // M-slots
        Bx(0.034, 0.006, 0.3, skinMat, 0, -0.019, -0.37);
        rail(0.085, -0.52, 0.05);
        Cyl(0.009, 0.009, 0.17, steel, 0, 0.012, -0.6); Bx(0.024, 0.022, 0.024, dark, 0, 0.016, -0.545);                      // barrel + gas block
        Bx(0.004, 0.032, 0.006, dark, 0, 0.065, -0.54); Bx(0.02, 0.004, 0.006, dark, 0, 0.05, -0.54);                           // front sight post
        for (const s of [-1, 1]) Bx(0.003, 0.03, 0.008, dark, s * 0.009, 0.062, -0.54, 0, 0, -s * 0.2);
        Cyl(0.013, 0.013, 0.05, dark, 0, 0.012, -0.69); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) Bx(0.003, 0.012, 0.006, rub, s * 0.012, 0.016, -0.675 - i * 0.012); // muzzle brake
        Bx(0.026, 0.016, 0.03, dark, 0, 0.062, 0.055); add(new THREE.TorusGeometry(0.005, 0.0016, 6, 14), dark, 0, 0.072, 0.055);  // rear aperture sight
        // curved 30-round magazine
        for (let i = 0; i < 4; i++) { const sgm = Bx(0.03, 0.042, 0.06, dark, 0, -0.085 - i * 0.032, -0.158 - i * 0.012, -0.12 - i * 0.09, 0, 0, magGroup); }
        for (let i = 0; i < 4; i++) Bx(0.032, 0.002, 0.05, poly, 0, -0.07 - i * 0.032, -0.158 - i * 0.012, -0.12 - i * 0.09, 0, 0, magGroup);
        Bx(0.036, 0.01, 0.068, poly, 0, -0.208, -0.21, -0.44, 0, 0, magGroup); add(B(0.008, 0.006, 0.012), brass, 0, -0.06, -0.16, magGroup);
        muzzleZ = -0.72; railY = 0.05; railZ = -0.08; charmAt = [0.035, -0.03, 0.02]; ownSight = 0.072; break;
      }
      case 'smg': { // compact submachine gun
        P([[0.08, -0.035], [0.08, 0.025], [0.06, 0.042], [-0.19, 0.042], [-0.2, 0.03], [-0.2, -0.035]], 0.052, skinMat, 0, 0.006);   // rounded receiver
        Bx(0.003, 0.012, 0.11, dark, 0.026, 0.028, -0.08); Bx(0.014, 0.014, 0.012, steel, 0.032, 0.028, -0.03);                  // cocking slot + handle
        Bx(0.002, 0.014, 0.04, dark, 0.026, 0.008, 0.01);                                                                          // ejection port
        Cyl(0.02, 0.02, 0.12, dark, 0, 0.006, -0.25); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) Cyl(0.004, 0.004, 0.002, rub, s * 0.02, 0.006, -0.205 - i * 0.022, 8).rotation.set(0, Math.PI / 2, 0); // perforated shroud
        Cyl(0.009, 0.009, 0.05, steel, 0, 0.006, -0.32); Cyl(0.013, 0.011, 0.03, dark, 0, 0.006, -0.355);                        // barrel + compensator
        Bx(0.024, 0.02, 0.02, dark, 0, 0.05, -0.18); add(new THREE.TorusGeometry(0.008, 0.002, 6, 14), dark, 0, 0.062, -0.18);   // hooded front sight
        Bx(0.004, 0.014, 0.004, dark, 0, 0.058, -0.18);
        Cyl(0.014, 0.014, 0.02, dark, 0, 0.058, 0.05, 12).rotation.set(0, 0, Math.PI / 2); add(new THREE.TorusGeometry(0.004, 0.0015, 6, 12), steel, 0, 0.066, 0.05); // rotary diopter
        rail(0.04, -0.14, 0.046, 0.02);
        trig(-0.005, -0.035);
        P([[0.03, -0.03], [-0.02, -0.03], [0.008, -0.12], [0.05, -0.125], [0.058, -0.11]], 0.034, poly, 0, 0.004); ribs(5, 0.019, -0.07, 0.0, 0.012, 0.002, 0.05, 0.004, rub);
        P([[-0.15, -0.03], [-0.17, -0.03], [-0.165, -0.1], [-0.14, -0.1]], 0.03, poly, 0, 0.004);                                // vertical foregrip
        for (const s of [-1, 1]) Cyl(0.004, 0.004, 0.2, steel, s * 0.02, -0.005, 0.18, 8);                                       // folding wire stock
        Bx(0.05, 0.08, 0.012, rub, 0, -0.03, 0.285); Bx(0.044, 0.004, 0.004, steel, 0, 0.034, 0.08);
        // straight double-stack magazine with witness holes
        Bx(0.028, 0.16, 0.042, dark, 0, -0.11, -0.12, 0.06, 0, 0, magGroup); Bx(0.032, 0.012, 0.048, poly, 0, -0.192, -0.115, 0.06, 0, 0, magGroup);
        for (let i = 0; i < 4; i++) { const h = new THREE.Mesh(new THREE.CircleGeometry(0.003, 8), brass); h.position.set(0.0145, -0.06 - i * 0.03, -0.118 + i * 0.002); h.rotation.y = Math.PI / 2; magGroup.add(h); }
        muzzleZ = -0.38; railY = 0.05; railZ = -0.05; charmAt = [0.032, -0.03, 0.05]; ownSight = 0.064; break;
      }
      case 'sniper': { // bolt-action precision rifle on a chassis stock
        P([[0.38, 0.03], [0.38, -0.085], [0.33, -0.095], [0.2, -0.04], [0.13, -0.045], [0.1, -0.1], [0.06, -0.105], [0.07, -0.03], [-0.02, -0.025], [-0.32, -0.025], [-0.33, -0.005], [-0.33, 0.004], [0.08, 0.004], [0.2, 0.012], [0.25, 0.035]], 0.054, skinMat, 0, 0.006); // full stock with grip
        P([[0.31, 0.035], [0.22, 0.035], [0.22, 0.05], [0.31, 0.05]], 0.044, skinMat, 0, 0.005);                                  // cheek riser
        Bx(0.058, 0.13, 0.014, rub, 0, -0.03, 0.385);                                                                                // recoil pad
        Cyl(0.021, 0.021, 0.26, steel, 0, 0.016, -0.02); Cyl(0.017, 0.012, 0.05, steel, 0, 0.016, 0.13);                        // round action + bolt shroud
        Bx(0.003, 0.016, 0.07, dark, 0.02, 0.022, -0.04);                                                                          // ejection port
        const bh = Cyl(0.004, 0.004, 0.06, steel, 0.04, 0.012, 0.07, 10); bh.rotation.set(0, Math.PI / 2, -0.5); add(new THREE.SphereGeometry(0.011, 12, 10), poly, 0.07, -0.004, 0.07); // bolt handle + knob
        rail(0.1, -0.16, 0.04, 0.024);
        const bar = new THREE.CylinderGeometry(0.0105, 0.0145, 0.56, 16); bar.rotateX(Math.PI / 2); add(bar, steel, 0, 0.016, -0.43);   // tapered heavy barrel
        for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; Bx(0.002, 0.002, 0.36, dark, Math.cos(a) * 0.0125, 0.016 + Math.sin(a) * 0.0125, -0.42); } // fluting
        Bx(0.032, 0.026, 0.07, dark, 0, 0.016, -0.74); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) Bx(0.004, 0.016, 0.012, rub, s * 0.016, 0.016, -0.72 - i * 0.02); // muzzle brake ports
        trig(0.08, -0.03);
        for (const s of [-1, 1]) { Bx(0.008, 0.008, 0.16, dark, s * 0.012, -0.035, -0.24); Bx(0.012, 0.006, 0.014, rub, s * 0.012, -0.035, -0.165); } // folded bipod
        Bx(0.03, 0.012, 0.03, dark, 0, -0.028, -0.32);
        Bx(0.04, 0.05, 0.08, dark, 0, -0.05, -0.02, 0, 0, 0, magGroup); Bx(0.044, 0.008, 0.084, poly, 0, -0.077, -0.02, 0, 0, 0, magGroup); add(B(0.01, 0.006, 0.05), brass, 0, -0.025, -0.02, magGroup); // detachable box mag
        Cyl(0.005, 0.005, 0.01, steel, 0.028, -0.02, 0.32, 8).rotation.set(0, Math.PI / 2, 0); Cyl(0.005, 0.005, 0.01, steel, 0.028, -0.01, -0.28, 8).rotation.set(0, Math.PI / 2, 0); // sling studs
        muzzleZ = -0.78; railY = 0.05; railZ = -0.03; charmAt = [0.035, -0.035, 0.1]; break;
      }
      case 'shotgun': { // pump-action shotgun
        P([[0.08, -0.035], [0.08, 0.03], [0.05, 0.042], [-0.16, 0.042], [-0.17, 0.03], [-0.17, -0.035]], 0.056, skinMat, 0, 0.006);  // receiver
        Bx(0.002, 0.024, 0.06, dark, 0.029, 0.012, -0.06); Bx(0.002, 0.018, 0.05, dark, -0.029, -0.012, -0.05);                  // ejection + loading ports
        Cyl(0.017, 0.017, 0.5, steel, 0, 0.018, -0.42); Bx(0.008, 0.006, 0.48, dark, 0, 0.037, -0.42); for (let z = -0.2; z > -0.66; z -= 0.04) Bx(0.004, 0.006, 0.004, dark, 0, 0.032, z); // barrel + vent rib
        add(new THREE.SphereGeometry(0.004, 10, 8), brass, 0, 0.043, -0.66);                                                       // brass bead
        Cyl(0.014, 0.014, 0.4, dark, 0, -0.02, -0.36); Cyl(0.016, 0.016, 0.03, steel, 0, -0.02, -0.575);                         // tube magazine + cap
        Bx(0.012, 0.03, 0.02, dark, 0, 0.0, -0.57);                                                                                  // barrel clamp
        // ribbed pump forend (this is what the reload animates)
        Cyl(0.026, 0.026, 0.15, skinMat, 0, -0.012, -0.3, 16, magGroup); for (let i = 0; i < 8; i++) Cyl(0.0275, 0.0275, 0.006, poly, 0, -0.012, -0.24 - i * 0.017, 16, magGroup);
        trig(0.02, -0.035);
        P([[0.07, 0.025], [0.07, -0.035], [0.11, -0.065], [0.34, -0.095], [0.36, -0.1], [0.36, 0.025], [0.2, 0.012]], 0.046, skinMat, 0, 0.006); // classic stock with wrist
        Bx(0.05, 0.13, 0.016, rub, 0, -0.036, 0.365);
        for (let i = 0; i < 6; i++) Bx(0.048, 0.002, 0.03, poly, 0, -0.045 - i * 0.004, 0.1 + i * 0.006, 0.6);                    // checkering on the wrist
        for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.012, 10), new THREE.MeshStandardMaterial({ color: 0xc23b2a, roughness: 0.5 }), 0.03, -0.01 + i * 0.0, 0.15 - i * 0.016).rotation.z = Math.PI / 2; // shell saddle
        Bx(0.004, 0.034, 0.07, dark, 0.031, -0.005, 0.15);
        muzzleZ = -0.67; railY = 0.05; railZ = -0.02; charmAt = [0.036, -0.03, 0.08]; ownSight = 0.046; break;
      }
      default: { // suppressed service pistol
        P([[0.06, 0.004], [0.06, 0.036], [0.05, 0.044], [-0.14, 0.044], [-0.15, 0.036], [-0.15, 0.004]], 0.036, skinMat, 0, 0.004); // slide
        for (let i = 0; i < 7; i++) for (const s of [-1, 1]) Bx(0.002, 0.028, 0.003, dark, s * 0.018, 0.024, 0.045 - i * 0.006);  // rear serrations
        for (let i = 0; i < 5; i++) for (const s of [-1, 1]) Bx(0.002, 0.024, 0.003, dark, s * 0.018, 0.024, -0.12 + i * 0.006); // front serrations
        Bx(0.002, 0.014, 0.04, dark, 0.018, 0.03, -0.02); Bx(0.008, 0.006, 0.03, brass, 0.012, 0.03, -0.02);                      // ejection port + case
        Bx(0.024, 0.008, 0.01, dark, 0, 0.05, 0.05); Bx(0.004, 0.006, 0.01, rub, 0, 0.05, 0.05); Bx(0.004, 0.008, 0.008, dark, 0, 0.05, -0.135); // rear notch + front post
        add(new THREE.SphereGeometry(0.0015, 6, 6), new THREE.MeshBasicMaterial({ color: 0x8cff8c }), 0, 0.055, -0.135);
        P([[0.05, 0.004], [0.05, -0.016], [-0.13, -0.016], [-0.14, 0.004]], 0.032, poly, 0, 0.003);                                // frame
        rail(-0.06, -0.13, -0.024, 0.02);
        trig(-0.02, -0.016);
        P([[0.05, -0.012], [0.0, -0.012], [0.022, -0.12], [0.07, -0.122], [0.075, -0.1], [0.062, -0.012]], 0.032, poly, 0, 0.004); // grip
        for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) add(new THREE.SphereGeometry(0.0016, 4, 4), rub, 0.0165, -0.03 - i * 0.014, 0.038 + j * 0.01 - i * 0.004); // stippling
        Bx(0.008, 0.01, 0.014, dark, 0, 0.034, 0.068);                                                                             // hammer / beavertail
        Cyl(0.019, 0.019, 0.17, dark, 0, 0.022, -0.235); for (let i = 0; i < 6; i++) Cyl(0.0195, 0.0195, 0.003, rub, 0, 0.022, -0.17 - i * 0.025); // suppressor + rings
        Cyl(0.012, 0.012, 0.004, rub, 0, 0.022, -0.321);
        Bx(0.026, 0.07, 0.03, dark, 0, -0.095, 0.04, 0.22, 0, 0, magGroup); Bx(0.03, 0.008, 0.036, poly, 0, -0.133, 0.048, 0.22, 0, 0, magGroup);
        muzzleZ = -0.33; railY = null; charmAt = [0.022, -0.1, 0.05]; ownSight = 0.055;
      }
    }
  }
  // optic
  let sightHeight = ownSight ?? (weapon === 'pistol' ? 0.055 : 0.065);
  let scope = null; // only the sniper has a scope, styled to match its skin; other guns use iron sights
  if (weapon === 'sniper') {
    const sc = sniperScope({ model: special ? custom.skin.model : null, skinMat: skinTex ? skinMat : null, colors: custom.skin && custom.skin.colors });
    sc.obj.position.set(0, railY ?? 0.05, railZ ?? -0.03); grp.add(sc.obj);
    sightHeight = (railY ?? 0.05) + sc.eyeY; scope = sc.scope;
    if (sc.parts) Object.assign(specialParts, sc.parts);
  } else if (false) { // regular guns now carry their own detailed sights
    add(B(0.008, 0.025, 0.01), dark, 0, 0.055, -0.3); add(B(0.03, 0.02, 0.01), dark, 0, 0.05, 0.05); // iron sights
  }
  // charm
  let charmPivot = null;
  const FRONT = { ar: [-0.044, 0.02, -0.42], smg: [-0.034, 0.02, -0.2], sniper: [-0.05, 0.03, -0.46], shotgun: [-0.036, 0.0, -0.52], pistol: [-0.022, -0.028, -0.1] }; // left side, facing the player
  if (FRONT[weapon]) charmAt = FRONT[weapon]; // charms hang off the front side of the gun
  if (custom.charm) {
    // find the real surface of the gun at that spot (ray from the left side toward the centre) and mount a loop there
    grp.updateMatrixWorld(true);
    const solids = []; grp.traverse(o => { if (o.isMesh && o.geometry && o.geometry.type !== 'ShapeGeometry') solids.push(o); });
    const rc = new THREE.Raycaster(); let at = null;
    for (let dy = 0; dy <= 0.08 && !at; dy += 0.01) for (const z of [charmAt[2], charmAt[2] + 0.04, charmAt[2] - 0.04, charmAt[2] + 0.1]) {
      rc.set(new THREE.Vector3(-0.3, charmAt[1] - dy, z), new THREE.Vector3(1, 0, 0)); rc.far = 0.6;
      const h = rc.intersectObjects(solids, false)[0]; if (h) { at = h.point.clone(); break; }
    }
    if (!at) at = new THREE.Vector3(...charmAt);
    const mount = new THREE.Group(); mount.position.copy(at); grp.add(mount);
    const metal = new THREE.MeshStandardMaterial({ color: 0x23272d, metalness: 0.8, roughness: 0.35 });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.012, 0.016), metal); plate.position.x = -0.001; mount.add(plate);      // small mounting plate on the gun
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.005, 0.0014, 6, 14), metal); loop.position.set(-0.004, -0.007, 0); loop.rotation.y = Math.PI / 2; mount.add(loop); // ring the chain hangs from
    charmPivot = new THREE.Group(); charmPivot.position.set(at.x - 0.004, at.y - 0.012, at.z); charmPivot.add(charmMesh(custom.charm)); grp.add(charmPivot);
  }
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.01, muzzleZ); grp.add(muzzle);
  grp.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  return { group: grp, muzzle, mag: magGroup, charmPivot, sightHeight, scope, model: special ? custom.skin.model : null, parts: specialParts };
}

// ---------------------------------------------------------------- the opponent ("Warden" frame, original design)
export function buildAvatar() {
  // a person in tactical gear: skin, hair, face, jacket + vest, cargo pants, boots, gloved hands
  const root = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xc98e6a, roughness: 0.75 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x2b1d14, roughness: 0.9 });
  const jacket = new THREE.MeshStandardMaterial({ color: 0xe0582e, roughness: 0.7, emissive: 0x5a1a08, emissiveIntensity: 0.5 });
  const vest = new THREE.MeshStandardMaterial({ color: 0x3b4436, roughness: 0.8 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x8a7a5c, roughness: 0.85 });
  const boot = new THREE.MeshStandardMaterial({ color: 0x241d18, roughness: 0.8 });
  const glove = new THREE.MeshStandardMaterial({ color: 0x1f2226, roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15110e, roughness: 0.4 });
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const glow = new THREE.MeshStandardMaterial({ color: CORAL, emissive: CORAL, emissiveIntensity: 3 });
  const mk = (geo, mat, parent, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; parent.add(m); return m; };
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
  const hips = new THREE.Group(); root.add(hips); hips.position.y = 0.92;
  mk(new THREE.BoxGeometry(0.34, 0.16, 0.22), pants, hips, 0, 0, 0);
  mk(new THREE.BoxGeometry(0.36, 0.05, 0.24), dark, hips, 0, 0.07, 0); // belt
  const torso = new THREE.Group(); hips.add(torso);
  mk(cap(0.17, 0.3), jacket, torso, 0, 0.3, 0).scale.set(1.15, 1, 0.75);          // chest
  mk(new THREE.BoxGeometry(0.36, 0.34, 0.28), vest, torso, 0, 0.32, 0);           // plate carrier
  mk(new THREE.BoxGeometry(0.3, 0.025, 0.02), glow, torso, 0, 0.3, -0.145);       // team stripe
  for (const sx of [-0.09, 0, 0.09]) mk(new THREE.BoxGeometry(0.07, 0.1, 0.05), vest, torso, sx, 0.22, -0.16); // pouches
  mk(new THREE.BoxGeometry(0.22, 0.26, 0.12), vest, torso, 0, 0.32, 0.19);        // backpack
  mk(cap(0.05, 0.06), skin, torso, 0, 0.56, 0);                                   // neck
  const head = new THREE.Group(); head.position.y = 0.72; torso.add(head);
  mk(new THREE.SphereGeometry(0.115, 16, 12), skin, head, 0, 0, 0).scale.set(0.9, 1.08, 1);
  const hairCap = mk(new THREE.SphereGeometry(0.12, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), hair, head, 0, 0.015, 0.012); hairCap.scale.set(0.93, 1.05, 1.03);
  for (const sx of [-1, 1]) {
    mk(new THREE.SphereGeometry(0.018, 8, 6), white, head, sx * 0.04, 0.02, -0.098);
    mk(new THREE.SphereGeometry(0.01, 8, 6), dark, head, sx * 0.04, 0.02, -0.112);
    mk(new THREE.BoxGeometry(0.035, 0.008, 0.01), hair, head, sx * 0.04, 0.05, -0.105); // brows
    mk(new THREE.SphereGeometry(0.025, 8, 6), skin, head, sx * 0.105, 0, 0).scale.set(0.5, 1, 0.8); // ears
  }
  mk(new THREE.ConeGeometry(0.018, 0.04, 6), skin, head, 0, -0.005, -0.112, -Math.PI / 2); // nose
  mk(new THREE.BoxGeometry(0.04, 0.007, 0.01), new THREE.MeshStandardMaterial({ color: 0x8a4a3a }), head, 0, -0.05, -0.103); // mouth
  mk(new THREE.BoxGeometry(0.21, 0.025, 0.04), dark, head, 0, 0.09, -0.06, 0.4);   // headset band
  for (const sx of [-1, 1]) mk(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12), dark, head, sx * 0.11, 0.0, 0, 0, 0, Math.PI / 2);
  // shown while they are blinded by your Flare Orb: a white circle over the eyes
  const flashEyes = new THREE.Group(); flashEyes.position.set(0, 0.02, -0.13); flashEyes.visible = false; head.add(flashEyes);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false });
  flashEyes.add(new THREE.Mesh(new THREE.RingGeometry(0.075, 0.1, 32), ringMat));
  flashEyes.add(new THREE.Mesh(new THREE.CircleGeometry(0.075, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthTest: false })));
  flashEyes.children.forEach(m => { m.renderOrder = 20; m.rotation.y = Math.PI; });
  // legs: thigh, shin, boot
  const legs = [];
  for (const sd of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(0.1 * sd, -0.04, 0); hips.add(leg);
    mk(cap(0.075, 0.32), pants, leg, 0, -0.22, 0);
    mk(new THREE.BoxGeometry(0.08, 0.12, 0.09), pants, leg, 0.07 * sd, -0.22, 0); // cargo pocket
    const shin = new THREE.Group(); shin.position.y = -0.44; leg.add(shin);
    mk(cap(0.065, 0.3), pants, shin, 0, -0.2, 0);
    mk(new THREE.SphereGeometry(0.07, 8, 6), vest, shin, 0, 0, -0.05);            // knee pad
    mk(new THREE.BoxGeometry(0.12, 0.1, 0.25), boot, shin, 0, -0.42, -0.04);
    legs.push({ leg, shin });
  }
  // arms: shoulder → upper arm → forearm → hand, posed holding the weapon
  const arms = new THREE.Group(); arms.position.y = 0.46; torso.add(arms);
  const limb = (from, to, r, mat) => { const d = to.clone().sub(from), m = new THREE.Mesh(cap(r, d.length()), mat); m.position.copy(from).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); m.castShadow = true; arms.add(m); };
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  limb(V3(0.21, 0, 0), V3(0.2, -0.2, -0.1), 0.055, jacket); limb(V3(0.2, -0.2, -0.1), V3(0.07, -0.06, -0.33), 0.048, jacket);
  limb(V3(-0.21, 0, 0), V3(-0.18, -0.18, -0.15), 0.055, jacket); limb(V3(-0.18, -0.18, -0.15), V3(0.03, -0.02, -0.55), 0.048, jacket);
  mk(new THREE.SphereGeometry(0.045, 8, 6), glove, arms, 0.07, -0.06, -0.35); mk(new THREE.SphereGeometry(0.045, 8, 6), glove, arms, 0.03, -0.02, -0.57);
  for (const sx of [-1, 1]) mk(new THREE.SphereGeometry(0.075, 10, 8), jacket, arms, sx * 0.21, 0, 0); // shoulders
  const gunHold = new THREE.Group(); gunHold.position.set(0.05, 0.0, -0.45); arms.add(gunHold);
  const coreOnBack = mk(new THREE.CylinderGeometry(0.1, 0.1, 0.22, 6), glow, torso, 0, 0.35, 0.3); coreOnBack.visible = false;
  root.userData = { hips, torso, head, legs, arms, gunHold, coreOnBack, flashEyes, phase: 0, gun: null, gunId: null };
  return root;
}
export function animateAvatar(av, { speed = 0, crouch = false, pitch = 0, dt = 0.016 }) {
  const u = av.userData;
  u.phase += dt * speed * 2.2;
  const sw = Math.sin(u.phase) * Math.min(1, speed / 4) * 0.6;
  u.legs[0].leg.rotation.x = sw; u.legs[1].leg.rotation.x = -sw;
  u.legs[0].shin.rotation.x = Math.max(0, -sw) * 0.8 + (crouch ? 1.2 : 0); u.legs[1].shin.rotation.x = Math.max(0, sw) * 0.8 + (crouch ? 1.2 : 0);
  if (crouch) { u.legs[0].leg.rotation.x -= 0.9; u.legs[1].leg.rotation.x -= 0.9; }
  const targetY = crouch ? 0.58 : 0.92;
  u.hips.position.y += (targetY - u.hips.position.y) * Math.min(1, dt * 12);
  u.arms.rotation.x = pitch; u.head.rotation.x = pitch * 0.6;
}

// ---------------------------------------------------------------- gadgets
export function buildCore() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.3, 6), new THREE.MeshStandardMaterial({ color: 0x1d2127, metalness: 0.6, roughness: 0.35 }));
  body.position.y = 0.15; g.add(body);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 8, 24), new THREE.MeshStandardMaterial({ color: CORAL, emissive: CORAL, emissiveIntensity: 2 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.3; g.add(ring);
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), new THREE.MeshStandardMaterial({ color: 0xff8a95, emissive: CORAL, emissiveIntensity: 2.5, transparent: true, opacity: 0.9 }));
  crystal.position.y = 0.48; g.add(crystal);
  const light = new THREE.PointLight(CORAL, 2, 6); light.position.y = 0.6; g.add(light);
  g.userData = { ring, crystal, light };
  return g;
}
export function buildSmoke(radius) {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0x9aa3ad, transparent: true, opacity: 0.97, side: THREE.DoubleSide, depthWrite: true });
  const core = new THREE.Mesh(new THREE.SphereGeometry(radius, 28, 18), mat); g.add(core);
  const puffMat = new THREE.MeshLambertMaterial({ color: 0xb4bcc4, transparent: true, opacity: 0.6, depthWrite: false });
  for (let i = 0; i < 9; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(radius * (0.35 + Math.random() * 0.2), 14, 10), puffMat);
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * 1.2;
    p.position.set(Math.cos(a) * radius * 0.75, Math.sin(e) * radius * 0.6, Math.sin(a) * radius * 0.75); g.add(p);
  }
  g.userData = { core };
  return g;
}
export function buildOrb() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), new THREE.MeshBasicMaterial({ color: 0xfff1c0 })));
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), new THREE.MeshBasicMaterial({ color: 0xff7a2e, transparent: true, opacity: 0.35, depthWrite: false })); g.add(halo);
  g.add(new THREE.PointLight(0xff9a40, 3, 9));
  return g;
}
export function buildTrip(a, b, own) {
  const g = new THREE.Group();
  const col = own ? 0x34e0ff : CORAL;
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), len = A.distanceTo(Bv);
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, len, 6), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 }));
  wire.position.copy(A).add(Bv).multiplyScalar(0.5);
  wire.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bv.clone().sub(A).normalize());
  g.add(wire);
  const anchorMat = new THREE.MeshStandardMaterial({ color: 0x22262c, emissive: col, emissiveIntensity: 0.6 });
  for (const p of [A, Bv]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.12), anchorMat); m.position.copy(p); g.add(m); }
  return g;
}
export function buildDart(own) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 8), new THREE.MeshStandardMaterial({ color: 0x2a2f36, metalness: 0.6 }));
  body.rotation.x = -Math.PI / 2; g.add(body);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: own ? 0x34e0ff : CORAL }));
  lamp.position.z = 0.12; g.add(lamp);
  g.userData = { lamp };
  return g;
}
export function buildPulse() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0x34e0ff, wireframe: true, transparent: true, opacity: 0.5, depthWrite: false }));
  return m;
}
export { LABELS };
