// VALCRUX — game client. The server is authoritative for hits, damage, health, lives and the Core;
// the client handles movement (validated by the server), aiming, rendering, HUD and sound.
import * as THREE from 'three';
import { PLAYER, BOUNDS, BOXES, SITES, SETUP_LIMIT, stepPlayer, dirFromYawPitch, raycastWorld, siteAt } from '/shared/map.js';
import { WEAPONS, PRIMARIES, ABILITIES, RULES, GAME_TO_MENU, KNIFE_SPEED } from '/shared/weapons.js';
import { Sound } from './audio.js';
import { createLocalSocket } from './local.js';
import * as M from './models.js';
const GUN_SCOPES = M.GUN_SCOPES;
import { setWaterLevel, setupHands, animateHands, knifeDrawStyle, knifeDrawPose, knifeInspectPose, buildArm, setHandsFrozen } from './reloadanim.js';
import { buildRomeMap, romeAtmosphere } from './mapvisuals.js';

const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const readJSON = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? fb; } catch { return fb; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const fmtTime = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const WEAPON_LABEL = { ar: 'AR', sniper: 'SNIPER', smg: 'SMG', shotgun: 'SHOTGUN', pistol: 'SILENCED PISTOL', knife: 'KNIFE' };

// ============================================================ settings + loadout
const settings = { masterVolume: 80, musicVolume: 60, mouseSensitivity: 1, fullscreen: false, ...readJSON('valcrux.settings.v1', {}) };
function readMenuLoadout() {
  const m = location.hash.match(/lo=([^&]+)/);
  if (m) {
    try {
      const json = decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))));
      const lo = JSON.parse(json); writeJSON('valcrux.loadout.v1', lo); history.replaceState(null, '', location.pathname); return lo;
    } catch {}
  }
  return readJSON('valcrux.loadout.v1', null);
}
const menuLoadout = readMenuLoadout();
const GUNS = ['ar', 'sniper', 'smg', 'shotgun', 'pistol', 'knife'];
// owned items: the menu sends its owned catalog; fall back to what is equipped
const owned = { skins: [], charms: [], scopes: [], knives: [] };
(function collectOwned() {
  const add = (k, it, extra = {}) => { if (it && it.id && !owned[k].some(o => o.id === it.id)) owned[k].push({ ...it, ...extra }); };
  if (menuLoadout && menuLoadout.owned) { for (const k of ['skins', 'charms', 'scopes', 'knives']) (menuLoadout.owned[k] || []).forEach(it => add(k, it)); }
  if (menuLoadout && menuLoadout.guns) for (const [mk, g] of Object.entries(menuLoadout.guns)) { add(mk === 'knife' ? 'knives' : 'skins', g.skin, { weapon: mk }); add('charms', g.charm); add('scopes', g.scope); }
})();
const fingerprint = menuLoadout ? JSON.stringify(menuLoadout.guns || {}) : '';
let saved = readJSON('valcrux.gameLoadout.v1', null);
if (!saved || saved.fp !== fingerprint) saved = { fp: fingerprint, guns: { shotgun: saved && saved.guns ? saved.guns.shotgun : null } };
const custom = {};
for (const g of GUNS) {
  const fromMenu = menuLoadout && menuLoadout.guns ? menuLoadout.guns[GAME_TO_MENU[g]] : null;
  const base = { skin: fromMenu ? fromMenu.skin : null, charm: fromMenu && g !== 'knife' ? fromMenu.charm : null, scope: fromMenu && g !== 'pistol' && g !== 'knife' ? fromMenu.scope : null };
  custom[g] = { ...base, ...(saved.guns[g] || {}) };
}
const saveCustom = () => { saved.guns = { ...custom }; writeJSON('valcrux.gameLoadout.v1', saved); };
const XH_DEFAULT = { color: '#3df5c8', len: 6, thick: 2, gap: 4, alpha: 1, dot: false, outline: true, dyn: true };
const crosshair = { ...XH_DEFAULT, ...readJSON('valcrux.crosshair.v1', {}) };
let startPrimary = menuLoadout && menuLoadout.primary ? ({ ak: 'ar', sniper: 'sniper', smg: 'smg' }[menuLoadout.primary.weapon] || 'ar') : 'ar';

// ============================================================ renderer + scene
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.autoClear = false;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1c2430);
scene.fog = new THREE.Fog(0x1c2430, 45, 130);
const BASE_FOV = 78;
const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.03, 300);
camera.rotation.order = 'YXZ';
scene.add(camera);
const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x3a3028, 1.3); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe6c8, 2.2);
sun.position.set(-30, 60, 20); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 10, far: 140 });
sun.shadow.bias = -0.0006;
scene.add(sun);
// sky dome gradient
const sky = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 12), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {}, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 top = vec3(0.10,0.13,0.19); vec3 hor = vec3(0.55,0.30,0.28); vec3 c = mix(hor, top, smoothstep(-0.05, 0.5, h)); gl_FragColor = vec4(c,1.0); }',
}));
scene.add(sky);
buildRomeMap(scene); romeAtmosphere(scene, renderer, sun, hemi, sky);

// first-person view model: its own scene + camera, drawn on top
const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(62, 1, 0.01, 10);
vmScene.add(new THREE.HemisphereLight(0xdde6ff, 0x302820, 1.6));
const vmLight = new THREE.DirectionalLight(0xffffff, 1.6); vmLight.position.set(1, 2, 1); vmScene.add(vmLight);
const vmRoot = new THREE.Group(); vmScene.add(vmRoot);
const abilityVM = buildAbilityVM(); vmScene.add(abilityVM.root);
const plantVM = M.buildCore(); plantVM.scale.setScalar(0.32); plantVM.visible = false; vmScene.add(plantVM);
const defuseVM = (() => { const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.16), new THREE.MeshStandardMaterial({ color: 0x2a2f36, metalness: 0.6, roughness: 0.4 })); g.add(body);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.008, 0.07, 8), new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x34e0ff, emissiveIntensity: 2 })); tip.rotation.x = Math.PI / 2; tip.position.z = -0.11; g.add(tip);
  const hand = buildArm(new THREE.Vector3(0.3, -0.6, 1), 1, 'v'); hand.position.set(0, -0.02, 0.05); g.add(hand);
  g.visible = false; g.userData.tip = tip; return g; })();
vmScene.add(defuseVM);
const muzzleLight = new THREE.PointLight(0xffb060, 0, 3); vmScene.add(muzzleLight);
const muzzleFlash = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
vmScene.add(muzzleFlash);
const worldFlashLight = new THREE.PointLight(0xffb060, 0, 8); scene.add(worldFlashLight);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  vmCam.aspect = w / h; vmCam.updateProjectionMatrix();
  const sc = $('scope'); sc.width = w; sc.height = h;
}
addEventListener('resize', resize); resize();

// ============================================================ sound
const snd = new Sound();
snd.setVolumes(settings.masterVolume / 100, settings.musicVolume / 100);
const unlockAudio = () => { snd.init(); };
addEventListener('pointerdown', unlockAudio); addEventListener('keydown', unlockAudio);

// ============================================================ state
const me = { pos: [0, 0, 0], vel: [0, 0, 0], onGround: true, crouch: false, yaw: 0, pitch: 0, eyeH: PLAYER.eye };
const G = {
  screen: 'lobby', myId: null, mode: null, code: null, snap: null, opName: 'Opponent',
  weapon: 'pistol', primary: null, mag: { pistol: 12, primary: 0 }, lastFire: -9, lastLocalShot: -9,
  reload: null, switchT: 0, ads: false, adsK: 0, punch: 0, punchYaw: 0, shotsInRow: 0,
  armed: null, armT: 0, armK: 0, useT: -9, usedK: null, flashUntil: 0, flashDur: 1, buyOpen: false, using: false, wasGround: true, stepT: 0,
  sendT: 0, now: 0, lastSnapAt: 0, deadSince: 0, phase: 'waiting', role: null, alive: false, abilities: {},
  coreBeepT: 0,
};
const keys = new Set();
let mouseDown = [false, false, false], firedThisPress = false;
let locked = false;

// ============================================================ lobby UI
$('name').value = (readJSON('valcrux.name', null) || 'Player');
let lobbyGun = startPrimary;
const RAR_COL = { Common: '#b8c2cc', Uncommon: '#3fbf5f', Rare: '#3d8bff', Epic: '#a55cff', Legendary: '#ffc23d' };
function renderLobby() {
  $('gunTabs').innerHTML = GUNS.map(g => `<button class="tab ${g === lobbyGun ? 'sel' : ''}" data-g="${g}">${WEAPON_LABEL[g]}</button>`).join('');
  const c = custom[lobbyGun];
  const optList = (slot, items, cur, none) => [`<button class="opt ${!cur ? 'sel' : ''}" data-slot="${slot}" data-id="">${none}</button>`]
    .concat(items.map(it => `<button class="opt ${cur && cur.id === it.id ? 'sel' : ''}" style="--rc:${RAR_COL[it.rarity] || '#5b6470'}" data-slot="${slot}" data-id="${it.id}">${escapeHtml(it.name)}</button>`)).join('');
  const menuKey = GAME_TO_MENU[lobbyGun];
  const skins = lobbyGun === 'knife' ? owned.knives : owned.skins.filter(s => lobbyGun === 'shotgun' || !s.weapon || s.weapon === menuKey);
  $('optSkin').innerHTML = optList('skin', skins, c.skin, 'Factory');
  $('optCharm').innerHTML = lobbyGun === 'knife' ? '<span class="note">Knives don\'t carry charms.</span>' : optList('charm', owned.charms, c.charm, 'None');
  $('optScope').innerHTML = `<span class="note">${lobbyGun === 'knife' ? '—' : 'Iron sights (no scopes)'}</span>`;
  $('loNote').textContent = !menuLoadout ? 'No main-menu loadout found — open the shop in the main menu to unpack skins, charms and optics.'
    : lobbyGun === 'shotgun' ? 'The Shotgun is new: it has no shop items of its own yet, so it can wear any skin you own.'
    : (owned.skins.length + owned.charms.length + owned.scopes.length === 0 ? 'Unpack items in the main-menu shop to customize more.' : '');
  $('loSrc').textContent = menuLoadout ? 'FROM YOUR MAIN-MENU LOADOUT' : 'DEFAULT LOADOUT';
  buildPreviewGun();
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
$('gunTabs').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) { lobbyGun = b.dataset.g; snd.ui(); renderLobby(); } });
['optSkin', 'optCharm', 'optScope'].forEach(id => $(id).addEventListener('click', e => {
  const b = e.target.closest('[data-slot]'); if (!b) return;
  const slot = b.dataset.slot, list = slot === 'skin' && lobbyGun === 'knife' ? owned.knives : owned[slot + 's'];
  custom[lobbyGun][slot] = b.dataset.id ? list.find(x => x.id === b.dataset.id) || null : null;
  saveCustom(); snd.ui(); renderLobby();
}));
// gun preview
const pvRenderer = new THREE.WebGLRenderer({ canvas: $('preview'), antialias: true, alpha: true });
const pvScene = new THREE.Scene(), pvCam = new THREE.PerspectiveCamera(30, 560 / 340, 0.01, 10);
pvCam.position.set(0.15, 0.15, 1.45); pvCam.lookAt(0, 0, 0);
pvScene.add(new THREE.HemisphereLight(0xffffff, 0x303030, 2)); const pvL = new THREE.DirectionalLight(0xffffff, 2); pvL.position.set(1, 1, 2); pvScene.add(pvL);
let pvGun = null;
function buildPreviewGun() {
  if (pvGun) pvScene.remove(pvGun.group);
  pvGun = M.buildGun(lobbyGun, custom[lobbyGun]);
  const box = new THREE.Box3().setFromObject(pvGun.group), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
  pvGun.group.position.sub(ctr); const holder = new THREE.Group(); holder.add(pvGun.group);
  holder.scale.setScalar(0.85 / Math.max(size.z, 0.3)); pvGun.holder = holder;
  pvScene.add(holder); pvGun.group = holder;
}
// crosshair editor
const XH_COLORS = ['#3df5c8', '#ffffff', '#ff4655', '#ffe14d', '#38f04b', '#34e0ff', '#ff3ecf', '#ff9a2e'];
function bindCrosshairUI() {
  $('xhColors').innerHTML = XH_COLORS.map(c => `<button class="sw ${c === crosshair.color ? 'sel' : ''}" style="background:${c}" data-c="${c}"></button>`).join('');
  const map = { xhLen: 'len', xhThick: 'thick', xhGap: 'gap', xhAlpha: 'alpha' };
  for (const [id, k] of Object.entries(map)) { const el = $(id); el.value = crosshair[k]; el.nextElementSibling.textContent = crosshair[k]; }
  $('xhDot').checked = crosshair.dot; $('xhOutline').checked = crosshair.outline; $('xhDyn').checked = crosshair.dyn;
  drawCrosshair($('xhPreview'), 0);
}
$('xhColors').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { crosshair.color = b.dataset.c; writeJSON('valcrux.crosshair.v1', crosshair); bindCrosshairUI(); snd.ui(); } });
for (const [id, k] of Object.entries({ xhLen: 'len', xhThick: 'thick', xhGap: 'gap', xhAlpha: 'alpha' })) $(id).addEventListener('input', e => { crosshair[k] = +e.target.value; e.target.nextElementSibling.textContent = crosshair[k]; writeJSON('valcrux.crosshair.v1', crosshair); drawCrosshair($('xhPreview'), 0); });
for (const [id, k] of Object.entries({ xhDot: 'dot', xhOutline: 'outline', xhDyn: 'dyn' })) $(id).addEventListener('change', e => { crosshair[k] = e.target.checked; writeJSON('valcrux.crosshair.v1', crosshair); drawCrosshair($('xhPreview'), 0); });
$('botSkill').addEventListener('input', e => { const v = +e.target.value; $('botSkillOut').textContent = v < 0.3 ? 'Easy' : v < 0.7 ? 'Normal' : 'Hard'; });

function drawCrosshair(cv, spread) {
  const g = cv.getContext('2d'), w = cv.width, h = cv.height, cx = w / 2, cy = h / 2;
  g.clearRect(0, 0, w, h);
  const X = crosshair, gap = X.gap + (X.dyn ? spread : 0), t = X.thick;
  g.globalAlpha = X.alpha;
  const rects = [];
  if (X.len > 0) rects.push([cx - t / 2, cy - gap - X.len, t, X.len], [cx - t / 2, cy + gap, t, X.len], [cx - gap - X.len, cy - t / 2, X.len, t], [cx + gap, cy - t / 2, X.len, t]);
  if (X.dot) rects.push([cx - t / 2, cy - t / 2, t, t]);
  if (X.outline) { g.fillStyle = '#000'; rects.forEach(([x, y, a, b]) => g.fillRect(Math.round(x) - 1, Math.round(y) - 1, a + 2, b + 2)); }
  g.fillStyle = X.color; rects.forEach(([x, y, a, b]) => g.fillRect(Math.round(x), Math.round(y), a, b));
  g.globalAlpha = 1;
}

// ============================================================ networking
let ws = null;
function connect(mode, code) {
  const name = $('name').value.trim() || 'Player';
  writeJSON('valcrux.name', name);
  $('lobbyMsg').textContent = 'Connecting…';
  const cfg = window.VALCRUX_CONFIG || { online: true, server: '' };
  if (mode !== 'practice' && !cfg.online) { $('lobbyMsg').textContent = 'Online play is not set up on this site yet. Try Practice vs Bot.'; return; }
  const url = cfg.server || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
  try { ws = mode === 'practice' ? createLocalSocket() : new WebSocket(url); }
  catch { $('lobbyMsg').textContent = 'Could not reach the game server.'; return; }
  ws.onopen = () => {
    const lo = { primary: startPrimary, guns: custom, crosshair };
    ws.send(JSON.stringify({ t: 'hello', mode, code, name, loadout: lo, skill: +$('botSkill').value }));
  };
  ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } onMsg(m); };
  ws.onclose = () => { if (G.screen !== 'lobby') $('connLost').classList.remove('hidden'); else $('lobbyMsg').textContent = 'Could not connect. Is the server running (npm start)?'; ws = null; };
}
const send = (m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
$('btnPractice').onclick = () => { snd.init(); connect('practice'); };
$('btnCreate').onclick = () => { snd.init(); connect('create'); };
$('btnJoin').onclick = () => { snd.init(); const c = $('joinCode').value.trim().toUpperCase(); if (!c) { $('lobbyMsg').textContent = 'Type the room code first.'; return; } connect('join', c); };
$('joinCode').addEventListener('keydown', e => { if (e.key === 'Enter') $('btnJoin').click(); });
$('btnCancelWait').onclick = () => { if (ws) ws.close(); toLobby(); };

function toLobby() {
  G.screen = 'lobby';
  ['waiting', 'matchEnd', 'pause', 'buy', 'tac', 'dead'].forEach(id => $(id).classList.add('hidden'));
  $('hud').classList.add('hidden'); $('lobby').classList.remove('hidden'); $('lobbyMsg').textContent = '';
  if (document.pointerLockElement) document.exitPointerLock();
  clearWorldObjects();
  snd.musicOn(true);
}

// ============================================================ message handling
function onMsg(m) {
  switch (m.t) {
    case 'error': $('lobbyMsg').textContent = m.text; if (ws) ws.close(); break;
    case 'joined':
      G.myId = m.you; G.code = m.code; G.mode = m.mode; $('lobbyMsg').textContent = '';
      if (m.mode === 'online') { $('waitCode').textContent = m.code; $('waiting').classList.remove('hidden'); }
      break;
    case 'match_start': {
      const op = m.players.find(p => p.id !== G.myId); G.opName = op ? op.name : 'Opponent';
      $('nmOp').textContent = G.opName.toUpperCase(); $('nmMe').textContent = ($('name').value || 'You').toUpperCase();
      $('waiting').classList.add('hidden'); $('lobby').classList.add('hidden'); $('matchEnd').classList.add('hidden'); $('hud').classList.remove('hidden');
      G.screen = 'game'; G.primary = null; $('killfeed').innerHTML = '';
      requestLock();
      break;
    }
    case 'spawn':
      me.pos = [...m.pos]; me.vel = [0, 0, 0]; me.yaw = m.yaw; me.pitch = 0; me.crouch = false; me.onGround = true;
      G.role = m.role; G.alive = true; G.reload = null; G.ads = false; G.armed = null; G.flashUntil = 0; G.using = false;
      G.mag = { pistol: WEAPONS.pistol.mag, primary: G.primary ? WEAPONS[G.primary].mag : 0 };
      setWeapon(G.primary || 'pistol', true);
      $('dead').classList.add('hidden');
      clearWorldObjects();
      break;
    case 'round_start':
      $('report').classList.add('hidden');
      if (m.sudden || m.swapped) showBanner(m.sudden ? 'SUDDEN DEATH' : m.swapped ? 'SIDES SWAPPED' : `ROUND ${m.round}`, (m.sudden || m.swapped ? `Round ${m.round} — ` : '') + (m.attacker === G.myId ? 'You attack — carry the Core to site A or B' : 'You defend — stop the Core'), '', 3200);
      openBuy(true); snd.roundStart(); snd.musicOn(true);
      break;
    case 'live': openBuy(false); $('tac').classList.add('hidden'); snd.musicOn(false); break;
    case 'bought': G.primary = m.w; G.mag.primary = WEAPONS[m.w].mag; setWeapon(m.w); snd.buy(); openBuy(false); notice(`${WEAPON_LABEL[m.w]} EQUIPPED — PRESS B TO CHANGE`); break;
    case 's': onSnap(m); break;
    case 'correct': me.pos = [...m.pos]; me.vel = [0, 0, 0]; break;
    case 'shot': onShot(m); break;
    case 'hit': {
      const h = $('hitm'); h.className = m.kill ? 'kill' : m.head ? 'head' : ''; h.style.transition = 'none'; h.style.opacity = 1;
      requestAnimationFrame(() => { h.style.transition = 'opacity .35s'; h.style.opacity = 0; });
      snd.hitmarker(m.head, m.kill);
      break;
    }
    case 'hurt': {
      snd.hurt(m.head);
      const ang = Math.atan2(-(m.from[0] - me.pos[0]), -(m.from[2] - me.pos[2])) - me.yaw;
      const d = document.createElement('div'); d.className = 'dd'; d.style.transform = `rotate(${-ang}rad)`; $('dmgdir').appendChild(d); setTimeout(() => d.remove(), 1200);
      $('vignette').style.boxShadow = 'inset 0 0 160px rgba(255,0,20,.55)'; setTimeout(() => $('vignette').style.boxShadow = 'inset 0 0 160px rgba(255,0,20,0)', 250);
      G.punch += 1.2 * DEG;
      break;
    }
    case 'kill': {
      const mine = m.killer === G.myId;
      const kf = document.createElement('div'); kf.className = 'kf' + (mine ? ' me' : '');
      kf.innerHTML = `<b>${escapeHtml(m.kn)}</b><span class="w">${WEAPON_LABEL[m.w] || m.w}</span><b>${escapeHtml(m.vn)}</b>${m.head ? '<span class="hs">HEADSHOT</span>' : ''}`;
      $('killfeed').prepend(kf); setTimeout(() => kf.remove(), 6000);
      if (m.victim !== G.myId) playKill(m, mine);
      if (m.victim === G.myId) { G.alive = false; G.armed = null; G.killedBy = m.kn.toUpperCase(); G.deadSince = performance.now(); $('deadTxt').textContent = `ELIMINATED BY ${G.killedBy}`; $('dead').classList.remove('hidden'); G.ads = false; openBuy(false); }
      break;
    }
    case 'planted': notice(`Core planted · Site ${m.site}`); snd.planted(); break; // small notice, not a big banner
    case 'round_end': {
      const won = m.winner === G.myId, sc = m.scores || {}, mine = sc[G.myId] || 0, theirs = Object.entries(sc).find(([k]) => k !== G.myId)?.[1] || 0;
      showBanner(won ? 'ROUND WON' : 'ROUND LOST', `${m.reason} · ${mine} – ${theirs} · next round loading…`, (won ? 'win' : 'lose') + ' compact', (m.next || 5) * 1000);
      $('dead').classList.add('hidden'); G.armed = null;
      snd.roundEnd(won); G.using = false; send({ t: 'use', on: false });
      break;
    }
    case 'match_end': showMatchEnd(m); $('report').classList.add('hidden'); break;
    case 'round_report': showReport(m); break;
    case 'death': break;
    case 'respawn':
      me.pos = [...m.pos]; me.vel = [0, 0, 0]; me.yaw = m.yaw; me.pitch = 0; me.crouch = false; me.onGround = true;
      G.alive = true; G.reload = null; G.ads = false; G.armed = null; G.using = false; G.flashUntil = 0;
      G.mag = { pistol: WEAPONS.pistol.mag, primary: G.primary ? WEAPONS[G.primary].mag : 0 };
      $('dead').classList.add('hidden'); snd.goLive();
      notice(m.extra ? 'RESPAWNED' : 'RESPAWNED — THIS WAS YOUR EXTRA LIFE');
      break;
    case 'sfx': onSfx(m); break;
    case 'flashed': G.flashUntil = performance.now() / 1000 + m.dur; G.flashDur = m.dur; snd.ringing(m.dur); break;
    case 'slowed': notice('SNARE LINE — YOU ARE SLOWED AND REVEALED', true); break;
    case 'deny': notice(m.why || 'Cannot use that here', true); snd.deny(); break;
    case 'ab_ok': if (m.k === 'trip') snd.tripPlace(); break;
    case 'notice': notice(m.text, m.warn); break;
  }
}

function onSnap(s) {
  G.snap = s; G.lastSnapAt = performance.now();
  G.phase = s.ph;
  if (s.me) {
    G.role = s.me.role; G.alive = s.me.alive; G.abilities = s.me.ab || {};
    if (s.me.prim && !G.primary) G.primary = s.me.prim;
    // adopt the server's ammo when we haven't fired recently
    if (performance.now() / 1000 - G.lastLocalShot > 0.3 && !G.reload) G.mag = { ...s.me.mag };
    if (G.reload && !s.me.rl && performance.now() / 1000 > G.reload.end - 0.05) { G.mag = { ...s.me.mag }; G.reload = null; }
    if (s.me.w !== G.weapon && performance.now() / 1000 - G.switchT > 0.6) setWeapon(s.me.w, true);
  }
}

function onSfx(m) {
  const p = m.p;
  switch (m.k) {
    case 'step': snd.step(p); break;
    case 'smoke': snd.smoke(p); break;
    case 'flash_throw': snd.flashThrow(p); break;
    case 'flash_pop': snd.flashPop(p); spawnBurst(p, 0xfff0c0, 14, 6); break;
    case 'trip_trigger': snd.tripTrigger(p); break;
    case 'gadget_break': snd.gadgetBreak(p); spawnBurst(p, 0x34e0ff, 10, 3); break;
    case 'dart_fire': snd.dartFire(p); break;
    case 'dart_stick': snd.dartStick(p); break;
    case 'dart_pulse': snd.dartPulse(p); spawnPulse(p); break;
    case 'plant_start': snd.plantStart(p); break;
    case 'plant_tick': snd.plantTick(p, m.pr || 0); break;
    case 'defuse_tick': snd.defuseTick(p, m.pr || 0); if (G.snap && G.snap.core && G.snap.core.pos) spawnBurst([G.snap.core.pos[0], 0.35, G.snap.core.pos[2]], 0x9fe8ff, 6, 2); break;
    case 'defuse_start': snd.defuseStart(p); break;
    case 'defuse_half': snd.defuseHalf(p); break;
    case 'defused': snd.defused(); break;
    case 'detonate': snd.detonate(p); spawnBurst(p, 0xff4655, 60, 14); break;
  }
}

function notice(text, warn) {
  const n = $('notice'); n.textContent = text; n.className = 'on' + (warn ? ' warn' : '');
  clearTimeout(notice.t); notice.t = setTimeout(() => n.className = '', 2600);
}
function showBanner(big, sub, cls = '', ms = 2600) {
  $('banBig').textContent = big; $('banSub').textContent = sub || ''; const b = $('banner'); b.className = 'on ' + cls;
  clearTimeout(showBanner.t); showBanner.t = setTimeout(() => b.className = cls, ms);
}
function showMatchEnd(m) {
  const won = m.winner === G.myId;
  $('meTitle').textContent = won ? 'VICTORY' : 'DEFEAT'; $('meTitle').className = won ? 'win' : 'lose';
  $('meSub').textContent = m.reason.toUpperCase();
  const st = m.stats || {};
  $('meStats').innerHTML = '<tr><th>PLAYER</th><th>KILLS</th><th>DEATHS</th><th>HEADSHOTS</th><th>DAMAGE</th></tr>' +
    Object.entries(st).map(([id, s]) => `<tr><td>${escapeHtml(s.name)}${id === G.myId ? ' (you)' : ''}</td><td>${s.kills}</td><td>${s.deaths}</td><td>${s.headshots}</td><td>${s.damage}</td></tr>`).join('');
  $('rematchNote').textContent = '';
  $('matchEnd').classList.remove('hidden'); openBuy(false);
  if (document.pointerLockElement) document.exitPointerLock();
  snd.roundEnd(won);
  G.screen = 'over';
}
$('btnRematch').onclick = () => { send({ t: 'rematch' }); $('rematchNote').textContent = G.mode === 'practice' ? '' : 'Waiting for your opponent to accept…'; };
$('btnLobby').onclick = () => { if (ws) ws.close(); toLobby(); };
$('btnMenu').onclick = () => { location.href = '/'; };
$('btnLeave').onclick = () => { if (ws) ws.close(); toLobby(); };
$('btnResume').onclick = () => requestLock();

// ============================================================ buy menu
function renderBuy() {
  const stat = (w) => { const W = WEAPONS[w]; return w === 'shotgun' ? `10 pellets · <b>150</b> under 5 m · 90 at 5–10 m<br>45 at 10–18 m · 20 beyond · mag <b>${W.mag}</b>` : `Head <b>${W.head}</b> · Body <b>${W.body}</b><br>${W.auto ? 'Full-auto' : 'Semi-auto'} · mag <b>${W.mag}</b>`; };
  $('buyGrid').innerHTML = PRIMARIES.map((w, i) => `<button class="wcard ${G.primary === w ? 'sel' : ''}" data-w="${w}"><div class="k">${i + 1}</div><div class="nm">${WEAPON_LABEL[w]}</div><div class="st">${stat(w)}</div></button>`).join('');
  $('buyRole').textContent = G.role === 'atk' ? '· ATTACKING' : '· DEFENDING';
  $('buySetup').textContent = G.role === 'def' ? 'Defenders may move up to the sites to set up.' : 'Attackers wait in the south hall until GO.';
}
function openBuy(on) { G.buyOpen = on; $('buy').classList.toggle('hidden', !on); if (on) renderBuy(); }
$('buyGrid').addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b) send({ t: 'buy', w: b.dataset.w }); });

// ============================================================ pointer lock + input
function requestLock() { if (G.screen !== 'game') return; try { const p = canvas.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => canvas.requestPointerLock()); } catch { canvas.requestPointerLock(); } if (settings.fullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().then(() => navigator.keyboard && navigator.keyboard.lock && navigator.keyboard.lock()).catch(() => {}); }
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  const tacOpen = !$('tac').classList.contains('hidden');
  $('pause').classList.toggle('hidden', locked || G.screen !== 'game' || tacOpen || (G.buyOpen && !locked && G.buyClickMode));
  if (!locked && !tacOpen) { keys.clear(); mouseDown = [false, false, false]; if (G.using) { G.using = false; send({ t: 'use', on: false }); } }
});
canvas.addEventListener('click', () => { if (G.screen === 'game' && !locked) requestLock(); });
addEventListener('beforeunload', (e) => { if (G.screen === 'game') { e.preventDefault(); e.returnValue = ''; } });

document.addEventListener('mousemove', (e) => {
  if (!locked) return;
  const zoomK = camera.fov / BASE_FOV;
  const s = 0.0022 * settings.mouseSensitivity * zoomK;
  me.yaw -= e.movementX * s; me.pitch = clamp(me.pitch - e.movementY * s, -1.5, 1.5);
});
document.addEventListener('mousedown', (e) => {
  if (!locked) return;
  if (G.weapon === 'knife' && e.button === 2 && !G.armed) { knifeAttack(true); return; }
  if (G.armed) { if (e.button === 0) useAbility(G.armed, -1); else if (e.button === 2) { if (G.armed === 'flash') useAbility('flash', 1); else disarm(); } return; }
  mouseDown[e.button] = true;
  if (e.button === 0) firedThisPress = false;
  if (e.button === 2 && G.weapon !== 'knife') G.ads = true;
});
document.addEventListener('mouseup', (e) => { mouseDown[e.button] = false; if (e.button === 2) G.ads = false; });
document.addEventListener('contextmenu', (e) => { if (G.screen === 'game') e.preventDefault(); });
document.addEventListener('wheel', (e) => { if (!locked || !G.alive) return; disarm(); const order = [G.primary, 'pistol', 'knife'].filter(Boolean); const i = order.indexOf(G.weapon); setWeapon(order[(i + (e.deltaY > 0 ? 1 : order.length - 1)) % order.length]); });

const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'KeyR', 'KeyQ', 'KeyE', 'KeyC', 'KeyX', 'KeyF', 'KeyB', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyZ']);
document.addEventListener('keydown', (e) => {
  if (G.screen !== 'game') return;
  const tacOpen = !$('tac').classList.contains('hidden');
  if (tacOpen) {
    if (e.code === 'KeyQ' || e.code === 'Escape') closeTac(true);
    else if (!e.repeat) keys.add(e.code); // keep moving while the smoke map is open
    e.preventDefault(); return;
  }
  if (!locked) return;
  if (GAME_KEYS.has(e.code) || e.ctrlKey) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  const live = G.alive && (G.phase === 'live' || G.phase === 'buy');
  switch (e.code) {
    case 'KeyR': startReload(); break;
    case 'KeyY': if (G.weapon === 'knife' && G.alive) { G.inspectT = performance.now() / 1000; G.caneMode = G.caneBroken ? 'replace' : 'break'; if (vm && vm.draw) vm.draw.replace = G.caneBroken; } break;
    case 'KeyB': if (G.phase === 'buy') openBuy(!G.buyOpen); break;
    case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4':
      if (!(G.buyOpen && G.phase === 'buy')) disarm();
      if (G.buyOpen && G.phase === 'buy') { send({ t: 'buy', w: PRIMARIES[+e.code.slice(5) - 1] }); }
      else if (e.code === 'Digit1' && G.primary) setWeapon(G.primary); else if (e.code === 'Digit2') setWeapon('pistol'); else if (e.code === 'Digit3') setWeapon('knife');
      break;
    case 'KeyQ': if (live) armAbility('smoke'); break;
    case 'KeyE': if (live) armAbility('flash'); break;
    case 'KeyC': if (live) armAbility('trip'); break;
    case 'KeyX': if (live) armAbility('dart'); break;
    case 'KeyF': if (live) { G.using = true; send({ t: 'use', on: true }); } break;
  }
});
document.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (e.code === 'KeyF' && G.using) { G.using = false; send({ t: 'use', on: false }); }
});

function throwFlash(curve) { send({ t: 'ab', k: 'flash', c: curve, y: me.yaw, x: me.pitch }); }
// Abilities: press the key to bring it up (animation), then click (or press the key again) to use it.
function armAbility(k) {
  if (G.phase !== 'live') { snd.deny(); notice('Abilities unlock when the round starts'); return; }
  if ((G.abilities[k] || 0) <= 0) { snd.deny(); return; }
  if (G.armed === k) { useAbility(k, -1); return; }
  G.armed = k; G.armT = performance.now() / 1000; G.ads = false; snd.arm(k);
}
function disarm() { if (G.armed) { G.armed = null; snd.ui(); } }
function useAbility(k, curve) {
  const now = performance.now() / 1000;
  if (now - G.armT < 0.35) return; // still raising
  G.armed = null; G.useT = now; G.usedK = k;
  if (k === 'smoke') send({ t: 'ab', k: 'smoke', y: me.yaw, x: me.pitch }); // thrown like a grenade
  else if (k === 'flash') throwFlash(curve);
  else if (k === 'trip') send({ t: 'ab', k: 'trip', y: me.yaw });
  else if (k === 'dart') send({ t: 'ab', k: 'dart', y: me.yaw, x: me.pitch });
  snd.useAbility(k);
}

// ============================================================ tactical map (smoke placement)
const tacCv = $('tacMap');
function tacLayout() {
  const W = BOUNDS.maxX - BOUNDS.minX, H = BOUNDS.maxZ - BOUNDS.minZ;
  const s = Math.min((innerWidth * 0.8) / W, (innerHeight * 0.78) / H);
  tacCv.width = Math.round(W * s); tacCv.height = Math.round(H * s);
  return s;
}
let tacScale = 10, tacHover = null;
function openTac() {
  if ((G.abilities.smoke || 0) <= 0) { snd.deny(); return; }
  tacScale = tacLayout(); tacHover = null;
  $('tac').classList.remove('hidden');
  document.exitPointerLock();
  drawTac();
}
function closeTac(relock) { $('tac').classList.add('hidden'); if (relock) requestLock(); }
const tacToWorld = (x, y) => [BOUNDS.minX + x / tacScale, BOUNDS.minZ + y / tacScale];
function drawTac() {
  const g = tacCv.getContext('2d');
  drawTopDown(g, tacScale, { labels: true });
  const R = ABILITIES.smoke.range, cx = (me.pos[0] - BOUNDS.minX) * tacScale, cy = (me.pos[2] - BOUNDS.minZ) * tacScale;
  g.strokeStyle = 'rgba(52,224,255,.8)'; g.setLineDash([8, 6]); g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R * tacScale, 0, 7); g.stroke(); g.setLineDash([]);
  if (tacHover) {
    const [wx, wz] = tacToWorld(tacHover[0], tacHover[1]); const ok = Math.hypot(wx - me.pos[0], wz - me.pos[2]) <= R;
    g.fillStyle = ok ? 'rgba(180,190,200,.55)' : 'rgba(255,70,85,.35)'; g.beginPath(); g.arc(tacHover[0], tacHover[1], ABILITIES.smoke.radius * tacScale, 0, 7); g.fill();
  }
}
tacCv.addEventListener('mousemove', (e) => { const r = tacCv.getBoundingClientRect(); tacHover = [e.clientX - r.left, e.clientY - r.top]; drawTac(); });
tacCv.addEventListener('mousedown', (e) => {
  e.preventDefault();
  if (e.button === 2) { closeTac(true); return; }
  const r = tacCv.getBoundingClientRect(); const [wx, wz] = tacToWorld(e.clientX - r.left, e.clientY - r.top);
  if (Math.hypot(wx - me.pos[0], wz - me.pos[2]) > ABILITIES.smoke.range) { snd.deny(); return; }
  send({ t: 'ab', k: 'smoke', x: wx, z: wz }); closeTac(true);
});
$('tac').addEventListener('contextmenu', e => e.preventDefault());

// ============================================================ minimap / top-down drawing
function drawTopDown(g, s, { labels = false, mini = false } = {}) {
  const W = g.canvas.width, H = g.canvas.height;
  g.clearRect(0, 0, W, H);
  g.fillStyle = mini ? 'rgba(20,23,27,.6)' : '#1a1d22'; g.fillRect(0, 0, W, H);
  const tx = (x) => (x - BOUNDS.minX) * s, tz = (z) => (z - BOUNDS.minZ) * s;
  for (const st of SITES) { g.fillStyle = 'rgba(255,70,85,.16)'; g.fillRect(tx(st.min[0]), tz(st.min[1]), (st.max[0] - st.min[0]) * s, (st.max[1] - st.min[1]) * s); }
  for (const b of BOXES) {
    g.fillStyle = b.kind === 'wall' ? '#5a626d' : b.kind === 'tall' ? '#7a6a5a' : '#454c55';
    g.fillRect(tx(b.min[0]), tz(b.min[2]), (b.max[0] - b.min[0]) * s, (b.max[2] - b.min[2]) * s);
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const st of SITES) { g.fillStyle = 'rgba(255,70,85,.9)'; g.font = `${Math.max(12, s * 5)}px Bebas Neue, Impact`; g.fillText(st.id, tx(st.center[0]), tz(st.center[1])); }
  if (labels) { g.fillStyle = 'rgba(233,237,242,.55)'; g.font = `${Math.max(10, s * 1.5)}px Oswald, sans-serif`; for (const l of M.LABELS) if (l.text.length > 1) g.fillText(l.text, tx(l.x), tz(l.z)); }
  const snap = G.snap;
  if (snap) {
    for (const sm of snap.sm) { g.fillStyle = 'rgba(190,198,206,.75)'; g.beginPath(); g.arc(tx(sm.p[0]), tz(sm.p[2]), sm.r * s, 0, 7); g.fill(); }
    for (const t of snap.tr) { g.strokeStyle = t.own ? '#34e0ff' : '#ff4655'; g.lineWidth = 2; g.beginPath(); g.moveTo(tx(t.a[0]), tz(t.a[2])); g.lineTo(tx(t.b[0]), tz(t.b[2])); g.stroke(); }
    for (const d of snap.dt) { g.fillStyle = d.own ? '#34e0ff' : '#ff4655'; g.fillRect(tx(d.p[0]) - 2, tz(d.p[2]) - 2, 4, 4); }
    if (snap.core && snap.core.pos) { g.fillStyle = (performance.now() % 600) < 300 ? '#ff4655' : '#ffd0d4'; g.beginPath(); g.arc(tx(snap.core.pos[0]), tz(snap.core.pos[2]), 4, 0, 7); g.fill(); }
    if (snap.op && snap.op.p && snap.op.alive) {
      const x = tx(snap.op.p[0]), z = tz(snap.op.p[2]);
      g.fillStyle = '#ff4655'; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, z, 5, 0, 7); g.fill(); g.stroke();
      if (snap.op.rev && !snap.op.vis) { g.strokeStyle = 'rgba(255,70,85,.8)'; g.beginPath(); g.arc(x, z, 9 + (performance.now() / 80) % 6, 0, 7); g.stroke(); }
    }
  }
  // me
  const x = tx(me.pos[0]), z = tz(me.pos[2]);
  g.save(); g.translate(x, z); g.rotate(-me.yaw);
  g.fillStyle = 'rgba(52,224,255,.18)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 26, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6); g.fill();
  g.fillStyle = '#34e0ff'; g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(0, 2); g.lineTo(-5, 5); g.closePath(); g.fill();
  g.restore();
}
const mini = $('minimap');
const MINI_S = 2.9;
mini.width = Math.round((BOUNDS.maxX - BOUNDS.minX) * MINI_S); mini.height = Math.round((BOUNDS.maxZ - BOUNDS.minZ) * MINI_S);

// ============================================================ weapons (view model)
let vm = null; // { gun, base, weapon }
const vmCache = {};
function getVM(w) {
  if (!vmCache[w]) {
    const gun = M.buildGun(w, custom[w] || {});
    const holder = new THREE.Group(); holder.add(gun.group);
    // aim-down-sights clearance: how high and wide the gun is in front of the grip, so bulky skins (dragon, toy globe...)
    // sit low and a little to the side instead of covering what you're aiming at
    gun.group.updateMatrixWorld(true);
    let top = gun.sightHeight, side = 0; const bb = new THREE.Box3();
    gun.group.traverse(o => { if (!o.isMesh || o.isSprite) return; let p = o; while (p && p !== gun.group) { if (p === gun.charmPivot) return; p = p.parent; } bb.setFromObject(o); if (bb.isEmpty()) return; if ((bb.min.z + bb.max.z) / 2 < 0.02) { top = Math.max(top, bb.max.y); side = Math.max(side, -bb.min.x, bb.max.x); } });
    gun.adsY = top + 0.025;                                         // the whole gun stays just below the crosshair
    gun.adsX = Math.min(0.06, Math.max(0, side - 0.03) * 0.6);
    vmCache[w] = { gun, holder, weapon: w, charmVel: 0, charmAng: 0 };
    setupHands(vmCache[w], w, custom[w] && custom[w].skin ? custom[w].skin.id : null);
    if (w === 'knife') vmCache[w].draw = knifeDrawStyle(custom[w] && custom[w].skin ? custom[w].skin.id : null, gun.model);
  }
  return vmCache[w];
}
function setWeapon(w, silent = false) {
  if (!w || (w !== 'pistol' && w !== 'knife' && w !== G.primary)) return;
  if (vm && vm.weapon === w && G.weapon === w) return;
  const changed = G.weapon !== w;
  G.weapon = w; G.reload = null; G.shotsInRow = 0;
  if (changed && !silent) { send({ t: 'switch', slot: w === 'pistol' ? 'secondary' : w === 'knife' ? 'knife' : 'primary' }); snd.swap(); }
  G.switchT = performance.now() / 1000; G.inspectT = -9;
  if (vm) vmRoot.remove(vm.holder);
  vm = getVM(w); vmRoot.add(vm.holder);
}
function startReload() {
  if (!G.alive || G.reload || G.weapon === 'knife') return;
  const W = WEAPONS[G.weapon], slot = G.weapon === 'pistol' ? 'pistol' : 'primary';
  if (G.mag[slot] >= W.mag) return;
  const empty = G.mag[slot] === 0, total = empty ? W.reloadEmpty : W.reload, now = performance.now() / 1000;
  G.reload = { start: now, end: now + total, total, weapon: G.weapon, empty };
  if (custom[G.weapon] && custom[G.weapon].skin && custom[G.weapon].skin.model === 'starlance') snd.ufoHum();
  if (custom[G.weapon] && custom[G.weapon].skin && custom[G.weapon].skin.model === 'bonereaper') snd.rockDrops(total);
  if (custom[G.weapon] && custom[G.weapon].skin && custom[G.weapon].skin.model === 'gildedflintlock') snd.revolverReload(total);
  G.ads = false;
  send({ t: 'reload' }); if (!(custom[G.weapon] && custom[G.weapon].skin && custom[G.weapon].skin.model === 'gildedflintlock')) snd.reload(G.weapon, total, empty);
}

function knifeAttack(heavy) {
  const now = performance.now() / 1000, W = WEAPONS.knife;
  if (!G.alive || G.phase !== 'live' || G.armed || G.using || now - G.switchT < 0.3) return;
  if (now < (G.nextSlash || 0)) return;
  G.nextSlash = now + (heavy ? W.heavyInterval : W.interval);
  G.slashT = now; G.slashHeavy = heavy; G.slashSide = -(G.slashSide || 1);
  send({ t: 'fire', y: me.yaw, x: me.pitch, heavy });
  snd.gun('knife');
}
function tryFire(now) {
  if (G.weapon === 'knife') { knifeAttack(false); return; }
  const W = WEAPONS[G.weapon], slot = G.weapon === 'pistol' ? 'pistol' : 'primary';
  if (!G.alive || G.phase !== 'live' || G.armed || G.using || performance.now() / 1000 - G.useT < 0.45) return;
  if (G.reload || now - G.switchT < 0.35) return;
  if (now - G.lastFire < W.interval) return;
  if (!W.auto && firedThisPress) return;
  firedThisPress = true;
  if (G.mag[slot] <= 0) { snd.dry(); startReload(); return; }
  G.mag[slot]--; G.lastFire = now; G.lastLocalShot = now;
  const scoped = G.ads && G.adsK > 0.6;
  send({ t: 'fire', y: me.yaw, x: me.pitch, sc: scoped });
  const shotModel = custom[G.weapon] && custom[G.weapon].skin && custom[G.weapon].skin.model;
  if (shotModel === 'starlance') snd.alienShot(); else if (shotModel === 'gildedflintlock') snd.revolverShot(); else if (shotModel === 'neonpulse') snd.rayShot(); else snd.gun(G.weapon);
  if (vmCache[G.weapon]) vmCache[G.weapon].lastShot = performance.now() / 1000; // lets skins react to shots (bee squints)
  // feel: view punch + gun kick
  const idx = Math.min(G.shotsInRow, W.pattern.length - 1);
  G.shotsInRow++;
  G.punch += W.kick * DEG * (W.auto ? 0.6 : 1);
  G.punchYaw += (W.pattern[idx][0] - (idx > 0 ? W.pattern[idx - 1][0] : 0)) * DEG * 0.4;
  G.kickZ = (G.kickZ || 0) + (W.id === 'sniper' || W.id === 'shotgun' ? 0.09 : 0.035);
  const toy = custom[G.weapon] && custom[G.weapon].skin && custom[G.weapon].skin.model === 'toyblaster';
  const skM = custom[G.weapon] && custom[G.weapon].skin && custom[G.weapon].skin.model, ray = skM === 'neonpulse', rev = skM === 'gildedflintlock';
  muzzleFlash.material.color.set(toy ? 0x9fd8ff : ray ? 0x5cf2ff : 0xffd080); muzzleLight.color && muzzleLight.color.set(toy ? 0x7fc0ff : ray ? 0x34e0ff : 0xffc070);
  muzzleLight.intensity = toy ? 0.6 : ray ? 2.5 : rev ? 4 : W.silenced ? 0.5 : 3; muzzleFlash.material.opacity = toy ? 0.6 : ray ? 0.9 : rev ? 1 : W.silenced ? 0.25 : 1; // revolver: full flash; ray gun: cyan glow muzzleFlash.rotation.z = Math.random() * 6;
  worldFlashLight.intensity = W.silenced ? 0.3 : 2.5; worldFlashLight.position.set(...me.pos); worldFlashLight.position.y += 1.6;
  if (G.mag[slot] === 0) setTimeout(() => startReload(), 250);
  if (W.id === 'sniper') setTimeout(() => { G.ads = G.ads && mouseDown[2]; }, 10);
}

// ============================================================ world objects (opponent, gadgets, effects)
const avatar = M.buildAvatar(); avatar.visible = false; scene.add(avatar);
// red reveal outline (Seeker Dart / Snare Line): a slightly larger back-face shell on every body part.
// Seen directly it reads as an outline; behind walls it draws on top as a red silhouette.
const outlineMat = new THREE.MeshBasicMaterial({ color: 0xff1f35, side: THREE.BackSide, transparent: true, opacity: 0.95, depthWrite: false });
const outlineParts = [];
avatar.traverse(o => { if (o.isMesh && !o.material.isMeshBasicMaterial) outlineParts.push(o); });
for (const part of outlineParts) { const sh = new THREE.Mesh(part.geometry, outlineMat); sh.scale.setScalar(1.18); sh.renderOrder = 10; sh.visible = false; part.add(sh); part.userData.shell = sh; }
function setOutline(on, throughWalls, t) {
  outlineMat.depthTest = !throughWalls;
  outlineMat.opacity = throughWalls ? 0.45 + Math.sin(t * 8) * 0.15 : 0.95;
  for (const p of outlineParts) p.userData.shell.visible = on;
}
const opState = { pos: new THREE.Vector3(), target: new THREE.Vector3(), yaw: 0, pitch: 0, crouch: false, speed: 0, seenAt: 0, gun: null };
// buy-phase barriers: glowing walls you can see but not cross until the round goes live
const barrierTex = (() => {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, 'rgba(255,70,85,.55)'); gr.addColorStop(1, 'rgba(255,70,85,.04)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(255,120,130,.5)'; g.lineWidth = 6; for (let x = -128; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 64, 0); g.stroke(); }
  g.fillStyle = 'rgba(255,200,205,.9)'; g.fillRect(0, 122, 128, 6);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
})();
const barriers = new THREE.Group(); barriers.visible = false; scene.add(barriers);
{
  const W = BOUNDS.maxX - BOUNDS.minX, H = 3.2;
  const mat = new THREE.MeshBasicMaterial({ map: barrierTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  barrierTex.repeat.set(W / 3, 1);
  for (const z of [SETUP_LIMIT.atk.minZ - PLAYER.radius, SETUP_LIMIT.def.maxZ + PLAYER.radius]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat); m.position.set(0, H / 2, z); barriers.add(m);
  }
}
const coreModel = M.buildCore(); coreModel.visible = false; scene.add(coreModel);
const smokes = new Map(), cans = new Map(), orbs = new Map(), trips = new Map(), darts = new Map();
const fx = []; // transient effects {obj, life, max, update}
const decals = [];
const decalMat = new THREE.MeshBasicMaterial({ color: 0x0b0c0e, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
function clearWorldObjects() {
  for (const m of [smokes, cans, orbs, trips, darts]) { for (const o of m.values()) scene.remove(o); m.clear(); }
  for (const f of fx) scene.remove(f.obj); fx.length = 0;
  for (const d of decals) scene.remove(d); decals.length = 0;
  coreModel.visible = false;
}
function syncMap(map, list, build, update) {
  const seen = new Set();
  for (const it of list) {
    seen.add(it.id);
    let o = map.get(it.id);
    if (!o) { o = build(it); map.set(it.id, o); scene.add(o); }
    update && update(o, it);
  }
  for (const [id, o] of map) if (!seen.has(id)) { scene.remove(o); map.delete(id); }
}
function addTracer(from, to, color = 0xffe1a0, life = 0.07) {
  const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...from), new THREE.Vector3(...to)]);
  const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
  scene.add(l); fx.push({ obj: l, life, max: life, update: (f) => { l.material.opacity = 0.9 * f.life / f.max; } });
}
function spawnBurst(p, color, n = 8, speed = 3) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; vel.push([(Math.random() - 0.5) * speed, Math.random() * speed * 0.8, (Math.random() - 0.5) * speed]); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.07, transparent: true, depthWrite: false }));
  scene.add(pts);
  fx.push({ obj: pts, life: 0.5, max: 0.5, update: (f, dt) => { const a = geo.attributes.position.array; for (let i = 0; i < n; i++) { vel[i][1] -= 9 * dt; a[i * 3] += vel[i][0] * dt; a[i * 3 + 1] += vel[i][1] * dt; a[i * 3 + 2] += vel[i][2] * dt; } geo.attributes.position.needsUpdate = true; pts.material.opacity = f.life / f.max; } });
}
// toy blaster: a stream of water droplets arcing to the target, then a splash
const dropTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const gr = g.createRadialGradient(13, 12, 1, 16, 16, 15); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(140,200,255,.95)'); gr.addColorStop(1, 'rgba(40,120,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
function waterShot(from, end, kind) {
  const n = 22, geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), seeds = [];
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...end), dist = a.distanceTo(b), T = Math.min(0.2, 0.04 + dist / 160);
  for (let i = 0; i < n; i++) seeds.push({ d: i / n * 0.35, j: [(Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.06] });
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: dropTex, size: 0.09, transparent: true, depthWrite: false, color: 0xbfe4ff }));
  scene.add(pts); let tt = 0, splashed = false;
  fx.push({ obj: pts, life: T + 0.35, max: T + 0.35, update: (f, dt) => {
    tt += dt; const arr = geo.attributes.position.array;
    for (let i = 0; i < n; i++) { const u = Math.max(0, Math.min(1, (tt - seeds[i].d * T) / T)); const p = a.clone().lerp(b, u); const sp = 0.012; arr[i * 3] = p.x + seeds[i].j[0] * sp; arr[i * 3 + 1] = p.y + seeds[i].j[1] * sp; arr[i * 3 + 2] = p.z + seeds[i].j[2] * sp; } // straight line to the target
    geo.attributes.position.needsUpdate = true; pts.material.opacity = Math.min(1, f.life / 0.2);
    if (!splashed && tt >= T) { splashed = true; spawnBurst(end, 0x8fd0ff, kind === 'body' || kind === 'head' ? 16 : 10, 2.6); }
  } });
}
function spawnPulse(p) {
  const m = M.buildPulse(); m.position.set(...p); scene.add(m);
  fx.push({ obj: m, life: 0.9, max: 0.9, update: (f) => { const k = 1 - f.life / f.max; m.scale.setScalar(0.3 + k * 9); m.material.opacity = 0.6 * (1 - k); } });
}
function addDecal(p, n) {
  if (!n) return;
  const d = new THREE.Mesh(new THREE.CircleGeometry(0.035, 8), decalMat);
  d.position.set(p[0] + n[0] * 0.01, p[1] + n[1] * 0.01, p[2] + n[2] * 0.01);
  d.lookAt(d.position.x + n[0], d.position.y + n[1], d.position.z + n[2]);
  scene.add(d); decals.push(d); if (decals.length > 80) scene.remove(decals.shift());
}
const tmpV = new THREE.Vector3();
function onShot(m) {
  const mine = m.by === G.myId;
  if (m.w === 'knife') {
    if (!mine && m.aud) snd.gun('knife', m.o, 3);
    if (m.hit[0] === 'body' || m.hit[0] === 'head') { spawnBurst(m.e[0], 0xff3040, 10, 2.5); if (mine) snd.knifeHit(m.hit[0] === 'head'); }
    else if (m.hit[0] === 'wall') spawnBurst(m.e[0], 0xffe0a0, 6, 2);
    return;
  }
  let from;
  if (mine) {
    // start tracers near the gun muzzle (screen-space right/down)
    tmpV.set(0.14, -0.12, -0.5).applyQuaternion(camera.quaternion).add(camera.position); from = [tmpV.x, tmpV.y, tmpV.z];
    const vmE = vmCache[m.w]; // start exactly where the nozzle is on screen (hip or aiming)
    if (vmE && vmE.gun.muzzle) {
      const nd = vmE.gun.muzzle.getWorldPosition(new THREE.Vector3()).project(vmCam);
      if (nd.z < 1 && Math.abs(nd.x) < 1.2 && Math.abs(nd.y) < 1.2) { const d = new THREE.Vector3(nd.x, nd.y, 0.5).unproject(camera).sub(camera.position).normalize(); from = camera.position.clone().addScaledVector(d, 0.6).toArray(); }
    }
  } else {
    from = m.o;
    if (m.aud || m.vis) { const d = Math.hypot(m.o[0] - me.pos[0], m.o[2] - me.pos[2]); snd.gun(m.w, m.o, d); }
    if (m.vis) { worldFlashLight.intensity = 2.5; worldFlashLight.position.set(...m.o); }
  }
  m.e.forEach((end, i) => {
    const kind = m.hit[i];
    const wet = mine && custom[m.w] && custom[m.w].skin && custom[m.w].skin.model === 'toyblaster';
    if (wet) waterShot(from, end, kind);
    else if (mine || m.vis) addTracer(from, end, mine ? 0xffe1a0 : 0xff9a80, m.w === 'shotgun' ? 0.05 : 0.07);
    if (kind === 'wall') {
      spawnBurst(end, 0xcfc6b8, 4, 2);
      const d = [end[0] - m.o[0], end[1] - m.o[1], end[2] - m.o[2]], L = Math.hypot(...d) || 1;
      const r = raycastWorld(m.o, d.map(c => c / L), L + 0.1); addDecal(end, r.n);
    } else if (kind === 'body' || kind === 'head') spawnBurst(end, 0xff3040, 7, 2.5);
  });
}

function updateWorld(dt, nowS) {
  const s = G.snap; if (!s) return;
  barriers.visible = s.ph === 'buy';
  if (barriers.visible) barrierTex.offset.x = (nowS * 0.25) % 1;
  // opponent
  const op = s.op;
  if (op && op.p && op.alive) {
    opState.target.set(op.p[0], op.p[1], op.p[2]);
    if (!avatar.visible || opState.pos.distanceTo(opState.target) > 4) opState.pos.copy(opState.target);
    opState.pos.lerp(opState.target, Math.min(1, dt * 14));
    let dy = op.y - opState.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    opState.yaw += dy * Math.min(1, dt * 14); opState.pitch = op.x; opState.crouch = op.c;
    opState.speed = op.v ? Math.hypot(op.v[0], op.v[2]) : 0;
    avatar.visible = true; avatar.position.copy(opState.pos); avatar.rotation.y = opState.yaw;
    setOutline(!!op.rev, !!op.rev && !op.vis, nowS);
    const fe = avatar.userData.flashEyes; fe.visible = !!op.fl; if (op.fl) fe.scale.setScalar(1 + Math.sin(nowS * 14) * 0.08);
    M.animateAvatar(avatar, { speed: opState.speed, crouch: op.c || op.using, pitch: op.using ? -0.9 + Math.sin(nowS * 18) * 0.08 : op.x, dt });
    const u = avatar.userData;
    if (op.w && u.gunId !== op.w) { if (u.gun) u.gunHold.remove(u.gun); const g = M.buildGun(op.w, {}); u.gun = g.group; u.gunHold.add(u.gun); u.gunId = op.w; }
    u.coreOnBack.visible = op.role === 'atk' && s.core && s.core.st === 'carried';
    avatar.traverse(o => { if (o.material && o.material.emissive && o.material.userData.thermal === undefined) o.material.userData.thermal = o.material.emissiveIntensity; });
  } else avatar.visible = false;
  // the Core
  if (s.core && s.core.pos) {
    coreModel.visible = true; coreModel.position.set(...s.core.pos);
    const u = coreModel.userData, t = nowS;
    u.crystal.rotation.y = t * 2; u.crystal.position.y = 0.48 + Math.sin(t * 3) * 0.04;
    const urgent = s.tl < 10;
    const blink = (t * (urgent ? 4 : 1.5)) % 1 < 0.5; u.ring.material.emissiveIntensity = blink ? 3 : 0.6; u.light.intensity = blink ? 3 : 0.8;
    if (s.core.st === 'planted' && s.ph === 'live') {
      G.coreBeepT -= dt;
      if (G.coreBeepT <= 0) { G.coreBeepT = s.tl < 5 ? 0.18 : s.tl < 10 ? 0.4 : s.tl < 20 ? 0.75 : 1.2; snd.coreBeep(s.core.pos, s.tl < 10); }
    }
  } else coreModel.visible = false;
  // gadgets
  syncMap(smokes, s.sm, (it) => M.buildSmoke(it.r), (o, it) => { o.position.set(...it.p); const k = it.tl < 1 ? it.tl : 1; o.scale.setScalar(0.3 + 0.7 * Math.min(1, (ABILITIES.smoke.duration - it.tl) * 3) * (k < 1 ? 0.6 + 0.4 * k : 1)); o.rotation.y += dt * 0.05; });
  syncMap(cans, s.cans || [], () => { const c = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0x5b6470, metalness: 0.6, roughness: 0.4 })); c.add(b); const r = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.01, 6, 14), new THREE.MeshBasicMaterial({ color: 0x9fb3c8 })); r.rotation.x = Math.PI / 2; r.position.y = 0.05; c.add(r); return c; }, (o, it) => { if (o.position.lengthSq() === 0) o.position.set(...it.p); o.position.lerp(tmpV.set(...it.p), Math.min(1, dt * 20)); o.rotation.x += dt * 9; o.rotation.z += dt * 5; });
  syncMap(orbs, s.orbs, () => M.buildOrb(), (o, it) => { o.position.lerp(tmpV.set(...it.p), Math.min(1, dt * 20)); if (o.position.lengthSq() === 0) o.position.set(...it.p); });
  syncMap(trips, s.tr, (it) => M.buildTrip(it.a, it.b, it.own));
  syncMap(darts, s.dt, (it) => M.buildDart(it.own), (o, it) => {
    o.position.set(...it.p);
    if (it.n) o.lookAt(it.p[0] - it.n[0], it.p[1] - it.n[1], it.p[2] - it.n[2]);
    o.userData.lamp.visible = (nowS * 4) % 1 < 0.5;
  });
  // inside a smoke?
  let inSmoke = 0;
  for (const sm of s.sm) { const d = Math.hypot(camera.position.x - sm.p[0], camera.position.y - sm.p[1], camera.position.z - sm.p[2]); if (d < sm.r) inSmoke = Math.max(inSmoke, clamp((sm.r - d) / 0.8, 0, 1)); }
  $('smokeIn').style.opacity = (inSmoke * 0.97).toFixed(2);
}

// ============================================================ HUD
function pips(el, n) { el.innerHTML = `<b class="bebas" style="font-size:24px;margin:0 4px">${n}</b>` + Array.from({ length: RULES.winScore }, (_, i) => `<i class="pip ${i < n ? 'on' : ''}"></i>`).join(''); }
const AB_ORDER = [['smoke', 'Q'], ['flash', 'E'], ['trip', 'C'], ['dart', 'X']];
function updateHUD(nowS) {
  const s = G.snap; if (!s) return;
  const m = s.me;
  pips($('pipsMe'), m.score || 0);
  if (!m.alive && s.ph === 'live') { $('dead').classList.remove('hidden'); $('deadTxt').textContent = (G.killedBy ? `ELIMINATED BY ${G.killedBy} — ` : '') + (m.resp > 0 ? `RESPAWNING IN ${Math.ceil(m.resp)}` : m.out ? 'OUT FOR THIS ROUND' : 'RESPAWNING…'); } $('roleMe').textContent = m.role === 'atk' ? 'ATTACK' : 'DEFEND'; $('roleMe').className = 'role ' + m.role; { const st = $('sideTag'), html = m.role === 'atk' ? 'YOU ARE ATTACKING<small>carry the Core to A or B</small>' : m.role === 'def' ? 'YOU ARE DEFENDING<small>stop the Core</small>' : ''; if (st.dataset.r !== m.role) { st.dataset.r = m.role; st.innerHTML = html; st.className = m.role; } }
  if (s.op) { pips($('pipsOp'), s.op.score || 0); $('roleOp').textContent = s.op.role === 'atk' ? 'ATTACK' : 'DEFEND'; $('roleOp').className = 'role ' + s.op.role; }
  // clock
  const planted = s.core && s.core.st === 'planted';
  const tl = Math.max(0, s.tl - (performance.now() - G.lastSnapAt) / 1000);
  $('clockT').textContent = fmtTime(tl);
  // last 3 seconds before the round goes live: one beep per second
  if (s.ph === 'buy' && tl > 0 && tl <= 3) { const sec = Math.ceil(tl); if (G.beepSec !== sec) { G.beepSec = sec; snd.countBeep(); } } else if (s.ph !== 'buy') G.beepSec = null;
  $('clockPh').textContent = s.ph === 'buy' ? 'BUY PHASE' : s.ph === 'live' ? (planted ? 'CORE ARMED' : `ROUND ${s.rd}`) : s.ph === 'post' ? 'NEXT ROUND IN' : s.ph.toUpperCase();
  $('clock').className = planted ? 'core' : '';
  $('buyTime').textContent = fmtTime(tl);
  // Core status
  let cs = '';
  if (s.core) {
    if (s.core.st === 'carried') cs = m.role === 'atk' ? '◆ YOU CARRY THE CORE' : 'ENEMY CARRIES THE CORE';
    else if (s.core.st === 'planted') cs = `◆ CORE PLANTED AT ${s.core.site} — ${Math.ceil(tl)}s` + (s.core.cp ? ' · DEFUSE 50% SAVED' : '') + (m.extra ? ' · EXTRA LIFE READY' : m.out ? '' : ' · NO EXTRA LIFE');
    else if (s.core.st === 'defused') cs = 'CORE DEFUSED'; else if (s.core.st === 'detonated') cs = 'CORE DETONATED';
  }
  $('coreStat').textContent = cs;
  // plant / defuse progress
  let prog = null;
  if (s.core && s.ph === 'live') {
    if (s.core.st === 'carried' && s.core.plant > 0) prog = { lbl: m.role === 'atk' ? 'PLANTING THE CORE' : 'ENEMY IS PLANTING', k: s.core.plant / RULES.plantTime, cp: false };
    if (s.core.st === 'planted' && (s.core.defuse > s.core.cp || (m.role === 'def' && G.using))) prog = { lbl: m.role === 'def' ? 'DEFUSING' : 'ENEMY IS DEFUSING', k: s.core.defuse / RULES.defuseTime, cp: true };
  }
  $('prog').classList.toggle('hidden', !prog || (m.role === 'atk' && s.core.st === 'planted' && !s.op?.vis) || (m.role === 'def' && s.core.st === 'carried'));
  if (prog) { $('progLbl').textContent = prog.lbl; $('progFill').style.width = (clamp(prog.k, 0, 1) * 100).toFixed(1) + '%'; $('progCp').classList.toggle('hidden', !prog.cp); }
  // hints
  let hint = '';
  if (m.alive && s.ph === 'live' && s.core) {
    if (m.role === 'atk' && s.core.st === 'carried' && siteAt(me.pos[0], me.pos[2])) hint = 'HOLD F TO PLANT';
    if (m.role === 'def' && s.core.st === 'planted' && s.core.pos && Math.hypot(me.pos[0] - s.core.pos[0], me.pos[2] - s.core.pos[2]) < RULES.defuseRadius) hint = 'HOLD F TO DEFUSE';
  }
  if (s.ph === 'buy' && m.alive && !G.buyOpen) hint = G.primary ? 'B: CHANGE WEAPON' : 'B: PICK WEAPON';
  if (G.armed) hint = { smoke: 'CLICK: THROW · RMB: CANCEL', flash: 'LMB: CURVE LEFT · RMB: CURVE RIGHT', trip: 'CLICK: PLACE · RMB: CANCEL', dart: 'CLICK: FIRE · RMB: CANCEL' }[G.armed];
  $('hint').textContent = hint; $('hint').classList.toggle('hidden', !hint);
  // health
  $('hpN').textContent = m.hp; $('hpBar').style.width = (m.hp / RULES.hp * 100) + '%'; $('health').classList.toggle('low', m.hp <= 50);
  $('slowTag').textContent = m.slow > 0 ? '· SLOWED' : '';
  $('revealTag').classList.toggle('hidden', !m.rev);
  // ammo
  const W = WEAPONS[G.weapon], slot = G.weapon === 'pistol' ? 'pistol' : 'primary';
  const melee = !!W.melee;
  $('wName').textContent = WEAPON_LABEL[G.weapon]; $('magN').textContent = melee ? '—' : G.mag[slot]; $('magMax').textContent = melee ? '—' : W.mag;
  $('ammo').classList.toggle('empty', !melee && G.mag[slot] === 0);
  $('rlBar').style.width = G.reload ? (clamp((nowS - G.reload.start) / G.reload.total, 0, 1) * 100) + '%' : '0%';
  // abilities
  $('abil').innerHTML = AB_ORDER.map(([k, key]) => {
    const A = ABILITIES[k], n = (m.ab && m.ab[k]) || 0, cd = m.abCd && m.abCd[k] ? Math.ceil(m.abCd[k]) : 0;
    return `<div class="ab ${n ? '' : 'off'} ${k === G.armed ? 'arm' : ''}" style="position:relative">${cd ? `<span style="position:absolute;right:5px;top:3px;font-size:11px;color:var(--cyan)">${cd}s</span>` : ''}<div class="k">${key}</div><div class="nm">${A.name.toUpperCase()}</div><div class="c">${Array.from({ length: A.uses }, (_, i) => `<i class="${i < n ? '' : 'u'}"></i>`).join('')}</div></div>`;
  }).join('');
  // flash
  const fl = G.flashUntil - nowS;
  $('flash').style.opacity = fl > 0 ? Math.min(1, fl / Math.max(0.3, G.flashDur) * 1.6).toFixed(2) : 0;
  if (G.buyOpen && s.ph !== 'buy') openBuy(false);
}

// ============================================================ scope overlay
const scopeCv = $('scope');
function drawReticle(g, id, color, cx, cy, R) {
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = Math.max(1.5, R / 120);
  const line = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  const circ = (r, fill) => { g.beginPath(); g.arc(cx, cy, r, 0, 7); fill ? g.fill() : g.stroke(); };
  switch (id) {
    case 'dot': case 'pulse': circ(R * 0.02 + 2, true); break;
    case 'halo': g.lineWidth = 2; circ(R * 0.28); circ(2.5, true); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; line(cx + Math.cos(a) * R * 0.28, cy + Math.sin(a) * R * 0.28, cx + Math.cos(a) * R * 0.36, cy + Math.sin(a) * R * 0.36); } break;
    case 'ghost': g.lineWidth = 3; g.strokeStyle = 'rgba(20,22,26,.75)'; circ(R * 0.42); g.lineWidth = 5; circ(R * 0.5); g.fillStyle = color; circ(3.5, true); break;
    case 'twin': g.beginPath(); g.arc(cx, cy, 3, 0, 7); g.arc(cx, cy + R * 0.05, 2, 0, 7); g.fill(); break;
    case 'post': g.fillRect(cx - 2, cy, 4, R * 0.5); break;
    case 'circledot': case 'ring': case 'frost': case 'void': case 'oracle': circ(R * 0.12); circ(2.5, true); break;
    case 'chevron': case 'dragon': line(cx - R * 0.06, cy + R * 0.05, cx, cy); line(cx, cy, cx + R * 0.06, cy + R * 0.05); break;
    case 'grid': for (let i = -3; i <= 3; i++) { line(cx + i * R * 0.08, cy - R * 0.24, cx + i * R * 0.08, cy + R * 0.24); line(cx - R * 0.24, cy + i * R * 0.08, cx + R * 0.24, cy + i * R * 0.08); } circ(2.5, true); break;
    case 'mil': case 'hawk': case 'falcon': case 'eye': case 'celestial': case 'nv': case 'thermal':
      line(cx - R, cy, cx + R, cy); line(cx, cy - R, cx, cy + R); // lines meet in the centre
      for (let i = 1; i <= 5; i++) { circ(0, true); g.fillRect(cx + i * R * 0.1 - 1.5, cy - 1.5, 3, 3); g.fillRect(cx - i * R * 0.1 - 1.5, cy - 1.5, 3, 3); g.fillRect(cx - 1.5, cy + i * R * 0.1 - 1.5, 3, 3); }
      if (id === 'falcon' || id === 'celestial' || id === 'eye') circ(R * 0.3);
      break;
    default: line(cx - R, cy, cx + R, cy); line(cx, cy - R, cx, cy + R); line(cx - R, cy - 1, cx + R, cy - 1);
  }
}
function drawScope(on, sc, tube) {
  scopeCv.classList.toggle('hidden', !on);
  canvas.style.filter = on && tube && sc && sc.filter === 'nv' ? 'sepia(1) hue-rotate(70deg) saturate(3.5) brightness(1.25)' : on && tube && sc && sc.filter === 'thermal' ? 'grayscale(1) contrast(1.6) brightness(.85)' : '';
  if (!on) return;
  const g = scopeCv.getContext('2d'), w = scopeCv.width, h = scopeCv.height, cx = w / 2, cy = h / 2;
  g.clearRect(0, 0, w, h);
  const color = sc && /^#[0-9a-f]{3,8}$/i.test(sc.reticleColor || '') ? sc.reticleColor : '#ff2d2d';
  if (tube) {
    const R = Math.min(w, h) * 0.46;
    if (sc.frame === 'square') { // prism: rounded-square window with a thick housing edge
      const s = R * 0.9, rr = R * 0.18; g.fillStyle = '#000'; g.beginPath(); g.rect(0, 0, w, h); g.moveTo(cx - s + rr, cy - s); g.arcTo(cx - s, cy - s, cx - s, cy + s, rr); g.arcTo(cx - s, cy + s, cx + s, cy + s, rr); g.arcTo(cx + s, cy + s, cx + s, cy - s, rr); g.arcTo(cx + s, cy - s, cx - s, cy - s, rr); g.closePath(); g.fill('evenodd');
      g.strokeStyle = 'rgba(40,30,20,.9)'; g.lineWidth = R * 0.05; g.strokeRect(cx - s, cy - s, s * 2, s * 2);
      drawReticle(g, 'chevron', color, cx, cy, R); g.font = `${Math.round(R * 0.05)}px monospace`; g.fillStyle = color; for (let i = 1; i <= 3; i++) { g.fillRect(cx - R * 0.03, cy + R * 0.12 * i, R * 0.06, 2); g.fillText(String(i * 2), cx + R * 0.05, cy + R * 0.12 * i + 4); }
      return;
    }
    g.fillStyle = '#000'; g.beginPath(); g.rect(0, 0, w, h); g.arc(cx, cy, R, 0, Math.PI * 2, true); g.fill();
    if (sc.tint) { g.fillStyle = sc.tint; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); }
    if (sc.edge) { g.strokeStyle = sc.edge; g.lineWidth = R * 0.035; g.globalAlpha = 0.85; g.beginPath(); g.arc(cx, cy, R * 0.985, 0, 7); g.stroke(); g.globalAlpha = 1; }
    const grd = g.createRadialGradient(cx, cy, R * 0.85, cx, cy, R); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.85)'); g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    drawReticle(g, sc ? sc.reticle : 'cross', color === '#ffffff' || color === '#111111' ? (color === '#111111' ? '#0a0a0a' : '#fff') : color, cx, cy, R);
  } else {
    drawReticle(g, sc ? sc.reticle : 'dot', color, cx, cy, 120);
  }
}

// ============================================================ main loop
let lastT = performance.now();
const sendInputs = () => send({ t: 'in', p: me.pos.map(v => Math.round(v * 1000) / 1000), v: me.vel.map(v => Math.round(v * 100) / 100), g: me.onGround, c: me.crouch, w: keys.has('ShiftLeft') || keys.has('ShiftRight'), y: Math.round(me.yaw * 1000) / 1000, x: Math.round(me.pitch * 1000) / 1000, sc: G.ads && G.adsK > 0.6 });

function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
  const nowS = t / 1000; G.now = nowS;
  if (G.screen === 'lobby') {
    if (pvGun) { pvGun.group.rotation.y = Math.sin(nowS * 0.6) * 0.5 - Math.PI / 2 + 0.25; pvRenderer.render(pvScene, pvCam); }
    return;
  }
  const s = G.snap;
  const canMove = G.alive && s && (s.ph === 'live' || s.ph === 'buy' || s.ph === 'post'); // free to move after a plant/defuse ends the round
  // ---------------- movement (client-side, validated by the server)
  if (canMove) {
    const crouchKey = keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyZ');
    const walkKey = keys.has('ShiftLeft') || keys.has('ShiftRight');
    if (me.crouch && !crouchKey) { // stand up only if there is room
      me.crouch = !(function free() { for (const b of BOXES) if (me.pos[0] + 0.4 > b.min[0] && me.pos[0] - 0.4 < b.max[0] && me.pos[2] + 0.4 > b.min[2] && me.pos[2] - 0.4 < b.max[2] && me.pos[1] + PLAYER.height > b.min[1] && me.pos[1] < b.max[1]) return false; return true; })();
    } else me.crouch = crouchKey;
    if (G.using) me.crouch = true; // planting / defusing: drop into a crouch instantly
    let fx2 = 0, fz = 0;
    if (keys.has('KeyW')) fz -= 1; if (keys.has('KeyS')) fz += 1; if (keys.has('KeyA')) fx2 -= 1; if (keys.has('KeyD')) fx2 += 1;
    const l = Math.hypot(fx2, fz) || 1; fx2 /= l; fz /= l;
    const cy = Math.cos(me.yaw), sy = Math.sin(me.yaw);
    const wishX = fx2 * cy + fz * sy, wishZ = -fx2 * sy + fz * cy;
    let speed = me.crouch ? PLAYER.crouchSpeed : walkKey ? PLAYER.walkSpeed : PLAYER.runSpeed;
    if (G.weapon === 'knife' && !me.crouch && !walkKey) speed *= KNIFE_SPEED;
    if (s.me.slow > 0) speed *= 0.45;
    if (G.ads) speed *= 0.75;
    if (G.using) speed = 0;
    const limit = s.ph === 'buy' ? SETUP_LIMIT[G.role] : null;
    const wasGround = me.onGround;
    stepPlayer(me, { wishX, wishZ, speed, jump: keys.has('Space') && !G.using, limit }, dt);
    if (!wasGround && me.onGround) snd.land();
    // own footsteps (quiet)
    const sp = Math.hypot(me.vel[0], me.vel[2]);
    if (me.onGround && sp > 3.3 && !walkKey && !me.crouch) { G.stepT -= dt; if (G.stepT <= 0) { G.stepT = 0.34; snd.step(null, true); } }
  } else { me.vel = [0, 0, 0]; }
  me.eyeH += ((me.crouch ? PLAYER.crouchEye : PLAYER.eye) - me.eyeH) * Math.min(1, dt * (G.using ? 30 : 14));
  // ---------------- firing
  if (locked && mouseDown[0] && canMove) tryFire(nowS);
  if (!mouseDown[0]) firedThisPress = false;
  const W = WEAPONS[G.weapon];
  if (nowS - G.lastFire > Math.max(0.32, W.interval * 2.2)) G.shotsInRow = 0;
  // recoil recovery
  const rec = Math.exp(-dt * (mouseDown[0] && W.auto ? 2 : W.recover));
  G.punch *= rec; G.punchYaw *= rec; G.kickZ = (G.kickZ || 0) * Math.exp(-dt * 14);
  // reload finishing locally
  if (G.reload && nowS >= G.reload.end) { const slot = G.weapon === 'pistol' ? 'pistol' : 'primary'; if (G.reload.weapon === G.weapon) G.mag[slot] = W.mag; G.reload = null; }
  // ---------------- send input @30Hz
  G.sendT -= dt; if (G.sendT <= 0 && ws) { G.sendT = 1 / 30; sendInputs(); }

  // ---------------- camera
  camera.position.set(me.pos[0], me.pos[1] + me.eyeH, me.pos[2]);
  camera.rotation.set(me.pitch + G.punch * 0.5, me.yaw + G.punchYaw * 0.5, 0);
  if (!G.alive && G.deadSince) { // your own death: knees give out and the view tips to the ground
    const d = clamp((performance.now() - G.deadSince) / 900, 0, 1), e = 1 - Math.pow(1 - d, 3);
    camera.position.y -= e * (me.eyeH - 0.25); camera.rotation.z = e * 1.2; camera.rotation.x += e * 0.35;
  }
  const sc = G.weapon === 'sniper' && vm && vm.gun ? vm.gun.scope : null; // only the sniper has a (skin-matched) scope
  const mag = sc ? sc.magnification : G.weapon === 'pistol' ? 1.1 : 1.2;
  if (G.weapon === 'knife') G.ads = false;
  const adsOn = G.ads && G.alive && !G.reload && canMove;
  G.adsK += ((adsOn ? 1 : 0) - G.adsK) * Math.min(1, dt * 14);
  const zoom = 1 + (Math.max(mag, 1.15) - 1) * G.adsK;
  const fov = 2 * Math.atan(Math.tan(BASE_FOV * DEG / 2) / zoom) / DEG;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const tube = sc && sc.magnification >= 2;
  drawScope(G.adsK > 0.85 && adsOn && !!sc, sc, tube);
  const scopedTube = G.adsK > 0.85 && adsOn && tube;

  // ---------------- view model animation
  if (vm) {
    const g = vm.gun, h = vm.holder;
    const sp = Math.hypot(me.vel[0], me.vel[2]);
    G.bob = (G.bob || 0) + dt * sp * 1.9;
    const bobK = me.onGround ? Math.min(1, sp / 5.4) : 0;
    const hip = G.weapon === 'pistol' ? new THREE.Vector3(0.13, -0.115, -0.32) : new THREE.Vector3(0.15, -0.14, -0.36), ads = new THREE.Vector3(g.adsX || 0, -(g.adsY || g.sightHeight), -0.3);
    const p = hip.clone().lerp(ads, G.adsK);
    p.x += Math.sin(G.bob) * 0.012 * bobK * (1 - G.adsK * 0.8); p.y += Math.abs(Math.cos(G.bob)) * 0.01 * bobK * (1 - G.adsK * 0.8);
    p.z += G.kickZ;
    let rx = G.kickZ * 1.6, rz = 0;
    // switch (raise) animation
    const sw = G.weapon === 'knife' ? 1 : clamp((nowS - G.switchT) / 0.35, 0, 1); p.y -= (1 - sw) * 0.25; rx -= (1 - sw) * 0.6;
    // reload animation: dip + tilt, magazine drops and returns
    // reload: hands do the work; each skin has its own routine (see reloadanim.js)
    const rk = G.reload && G.reload.weapon === G.weapon ? clamp((nowS - G.reload.start) / G.reload.total, 0, 1) : null;
    if (vm.gun.parts && vm.gun.parts.water) setWaterLevel(vm.gun.parts, (G.mag.primary || 0) / WEAPONS[G.weapon].mag); // water drains as you shoot
    const ra = animateHands(vm, rk, nowS);
    p.y += ra.y; rx += ra.rx; rz += ra.rz;
    if (vm.gun.model === 'toyblaster') { rz += G.adsK * 0.4; p.x -= G.adsK * 0.01; } // toy blaster tilts to the side when you aim
    const lower = Math.max(G.armK, G.actK || 0); p.y -= lower * 0.35; rx -= lower * 0.7;
    let ry = 0;
    if (G.weapon === 'knife') {
      // forward grip: low on the right, blade tipped up and angled in toward the centre
      p.x += 0.01; p.y -= 0.03; p.z -= 0.05; rx += 0.85; ry = 0.35; rz += -0.35;
      p.y += Math.sin(nowS * 2.2) * 0.004; // idle breathing sway
      const st = nowS - (G.slashT || -9), dur = G.slashHeavy ? 0.5 : 0.3;
      if (st < dur) { const u = st / dur, e = Math.sin(u * Math.PI); G.inspectT = -9;
        if (G.slashHeavy) { p.z -= e * 0.22; p.y += e * 0.03; rx -= e * 0.6; } // pull back, then thrust forward
        else { const sd = G.slashSide || 1; p.x -= sd * (u - 0.5) * 0.3; ry += sd * (u - 0.5) * 1.4; rz += sd * e * 0.6; p.z -= e * 0.08; } } // sweeping slash
      // unique pull-out per knife, and the inspect (Y)
      const dw = knifeDrawPose(vm.draw || knifeDrawStyle(null, null), clamp((nowS - G.switchT) / 0.7, 0, 1));
      if (vm.draw) vm.draw.replace = G.caneMode === 'replace';
      const ins = knifeInspectPose(vm.draw || knifeDrawStyle(null, null), (nowS - (G.inspectT || -9)) / 2.4);
      for (const o of [dw, ins]) { p.x += o.x; p.y += o.y; p.z += o.z; rx += o.rx; ry += o.ry; rz += o.rz; }
      g.group.rotation.set(dw.spinX + ins.spinX, dw.spinY + ins.spinY, dw.spinZ + ins.spinZ); g.group.scale.setScalar(dw.scale * ins.scale);
      g.group.position.set(dw.tossX + ins.tossX, dw.tossY + ins.tossY, dw.tossZ + ins.tossZ);
      // while the knife is in the air the hand stays open, ready to catch it
      if (!vm.catchHand) { vm.catchHand = buildArm(new THREE.Vector3(0.3, -1, 0.55), 1, 'v'); vm.catchHand.scale.setScalar(0.72); vm.catchHand.position.set(0, -0.004, 0.055); vm.holder.add(vm.catchHand); }
      vm.catchHand.visible = !!(dw.hideHand || ins.hideHand);
      if (vm.hands && vm.hands.right) vm.hands.right.visible = !(dw.hideHand || ins.hideHand);
      // Frostfang inspect: guard spins up, serrations grow, crystals orbit, frost burst
      const FP = g.parts || {};
      if (FP.flake && FP.spikes) {
        const iu = (nowS - (G.inspectT || -9)) / 2.4, on = iu > 0 && iu < 1;
        const charge = on ? Math.sin(clamp(iu / 0.85, 0, 1) * Math.PI) : 0;
        FP.flake.rotation.z += dt * (0.4 + charge * 12);
        FP.spikes.forEach((sp, i) => sp.scale.setScalar(1 + charge * (0.6 + 0.15 * Math.sin(nowS * 10 + i))));
        FP.orbit.visible = on && iu > 0.15 && iu < 0.85; FP.orbit.rotation.z = nowS * 5; FP.orbit.rotation.x = Math.sin(nowS * 2) * 0.4;
        FP.orbit.scale.setScalar(0.6 + charge * 0.6);
        FP.ice.emissiveIntensity = 0.5 + charge * 1.6; FP.core.emissiveIntensity = 1.8 + charge * 3;
        if (on && iu > 0.62 && !G.frostBurstDone) { G.frostBurstDone = true; spawnBurstVM(0xcff4ff, -0.05, 50); snd.knifeHit(); G.handsFrozen = !G.handsFrozen; G.freezeT = nowS; } // freeze / thaw your hands
        if (!on) G.frostBurstDone = false;
      }
      // Candy Cane: the inspect snaps the hook off; it stays a sharp broken shard for the rest of the game
      const P = g.parts || {};
      if (P.hook && P.shard) {
        const iu = (nowS - (G.inspectT || -9)) / 2.4;
        if (G.caneMode === 'replace' && G.caneBroken && iu >= 0.5 && iu < 1) { G.caneBroken = false; } // fresh cane in hand
        if (G.caneMode === 'break' && !G.caneBroken && iu >= 0.6 && iu < 1) { G.caneBroken = true; G.caneBreakT = nowS; snd.knifeHit(); spawnBurstVM(); }
        P.shard.visible = !!G.caneBroken;
        const ft = nowS - (G.caneBreakT || -9);
        if (G.caneBroken && ft < 0.6) { P.hook.visible = true; P.hook.position.set(-ft * 0.15, 0.05 * Math.sin(ft * 5) - ft * ft * 1.6, -0.15 - ft * 0.05); P.hook.rotation.set(ft * 8, ft * 3, ft * 5); } // the hook tumbles away
        else P.hook.visible = !G.caneBroken;
      }
    }
    ry += ra.ry; h.position.copy(p); h.rotation.set(rx, ry, rz);
    // charm swing (spring)
    if (g.charmPivot) {
      const ch = g.charmPivot.children[0]; if (ch && ch.userData.tick) ch.userData.tick(nowS);
      const target = -(G.lookDX || 0) * 8 + Math.sin(G.bob) * 0.15 * bobK;
      vm.charmVel += ((target - vm.charmAng) * 60 - vm.charmVel * 6) * dt; vm.charmAng += vm.charmVel * dt;
      g.charmPivot.rotation.z = clamp(vm.charmAng, -1.2, 1.2); g.charmPivot.rotation.x = clamp(G.kickZ * 8, -1, 1);
    }
    h.visible = G.alive && !scopedTube && !!s && s.ph !== 'post';
    // muzzle flash
    g.muzzle.getWorldPosition(muzzleFlash.position); muzzleLight.position.copy(muzzleFlash.position);
    muzzleFlash.material.opacity *= Math.exp(-dt * 40); muzzleLight.intensity *= Math.exp(-dt * 40);
    muzzleFlash.visible = h.visible;
  }
  const fk = clamp((nowS - (G.freezeT || -9)) / 0.8, 0, 1); setHandsFrozen(G.handsFrozen ? fk : 1 - fk);
  animateAbility(dt, nowS);
  animateObjective(dt, nowS);
  worldFlashLight.intensity *= Math.exp(-dt * 30);
  G.lookDX = 0;

  updateWorld(dt, nowS);
  for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.life -= dt; if (f.life <= 0) { scene.remove(f.obj); fx.splice(i, 1); } else f.update(f, dt); }

  // ---------------- HUD
  updateHUD(nowS);
  if (!$('tac').classList.contains('hidden')) drawTac(); // range circle follows you while you move
  const spreadPx = W ? clamp(Math.hypot(me.vel[0], me.vel[2]) * 1.2 + (me.onGround ? 0 : 10) + G.shotsInRow * 0.8, 0, 22) : 0;
  $('xh').style.display = (G.adsK > 0.5 && sc) || !G.alive || scopedTube || (G.weapon === 'sniper' && !G.ads) && false ? 'none' : '';
  drawCrosshair($('xh'), spreadPx);
  drawTopDown(mini.getContext('2d'), MINI_S, { mini: true });
  const fwd = dirFromYawPitch(me.yaw, me.pitch);
  snd.setListener([camera.position.x, camera.position.y, camera.position.z], fwd);

  // ---------------- render
  renderer.clear();
  renderer.render(scene, camera);
  renderer.clearDepth();
  vmCam.fov = 62 - G.adsK * 12; vmCam.updateProjectionMatrix();
  renderer.render(vmScene, vmCam);
}
document.addEventListener('mousemove', (e) => { if (locked) G.lookDX = (G.lookDX || 0) + e.movementX * 0.001; });

// ============================================================ boot
renderLobby(); bindCrosshairUI();
requestAnimationFrame(frame);
window.VALCRUX_GAME = { vmCache, vmCam, G, me, snd, setWeapon, knifeAttack, showReport, playKill: (m, mine) => playKill(m, mine) }; // handy for debugging in the console

// ============================================================ ability hand devices (view model)
function buildAbilityVM() {
  const root = new THREE.Group(), dev = {};
  const glowMat = (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x2a2f36, metalness: 0.6, roughness: 0.4 });
  const hand = buildArm(new THREE.Vector3(0.3, -0.6, 1), 1, 'v'); hand.scale.setScalar(1.3); hand.position.set(-0.01, -0.03, 0.03); root.add(hand);
  const mk = (k, build) => { const g = new THREE.Group(); build(g); g.visible = false; root.add(g); dev[k] = g; };
  mk('smoke', g => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 14), metal); g.add(c); const r = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.008, 6, 16), glowMat(0x9fb3c8)); r.rotation.x = Math.PI / 2; r.position.y = 0.03; g.add(r); g.userData.glow = r; });
  mk('flash', g => { const o = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), glowMat(0xffa040)); g.add(o); const halo = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff7a2e, transparent: true, opacity: 0.3, depthWrite: false })); g.add(halo); g.userData.glow = o; g.userData.halo = halo; });
  mk('trip', g => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.07), metal); g.add(b); const l = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.005, 0.3), glowMat(0xff4655)); l.position.z = -0.17; g.add(l); g.userData.glow = l; });
  mk('dart', g => { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.16, 10), metal); t.rotation.x = Math.PI / 2; g.add(t); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.06, 8), glowMat(0x34e0ff)); tip.rotation.x = -Math.PI / 2; tip.position.z = -0.11; g.add(tip); g.userData.glow = tip; });
  root.userData = { dev };
  return { root, dev };
}
function animateAbility(dt, nowS) {
  const armed = G.armed && G.alive;
  G.armK += ((armed ? 1 : 0) - G.armK) * Math.min(1, dt * 10);
  const sinceUse = nowS - G.useT, using = sinceUse < 0.45;
  const k = armed ? G.armed : using ? G.usedK : null;
  for (const [id, g] of Object.entries(abilityVM.dev)) g.visible = id === k;
  const r = abilityVM.root;
  r.visible = !!k;
  if (!k) return;
  const g = abilityVM.dev[k];
  // raise from below with a twist while equipping
  const rise = armed ? clamp((nowS - G.armT) / 0.35, 0, 1) : 1, e = 1 - Math.pow(1 - rise, 3);
  r.position.set(0.12, -0.42 + e * 0.27, -0.32);
  r.rotation.set(0.3 * (1 - e), -0.4 * (1 - e), -0.6 * (1 - e));
  // idle: gentle bob + pulsing glow
  r.position.y += Math.sin(nowS * 3) * 0.006;
  if (g.userData.glow) g.userData.glow.material.emissiveIntensity = 1.5 + Math.sin(nowS * 8) * 0.8;
  if (g.userData.halo) g.userData.halo.scale.setScalar(1 + Math.sin(nowS * 10) * 0.15);
  g.rotation.y = k === 'smoke' || k === 'flash' ? nowS * 1.5 : 0;
  // use: throw / thrust forward, then drop away
  if (!armed && using) {
    const u = sinceUse / 0.45;
    if (k === 'flash' || k === 'smoke') { // the hand flicks forward and lowers; only the item flies off
      const flick = Math.sin(Math.min(1, u * 2.2) * Math.PI);
      r.position.z -= flick * 0.08; r.rotation.x = -flick * 0.5; r.position.y -= Math.max(0, u - 0.4) ** 2 * 0.8;
      const fu = Math.max(0, (u - 0.18) / 0.82);                                    // item leaves the hand right after the flick
      g.position.set(0, Math.sin(fu * Math.PI) * 0.15 + fu * 0.05, -fu * 1.6); g.rotation.x = -fu * 6; g.scale.setScalar(1 - fu * 0.5);
    }
    else { r.position.z -= Math.sin(u * Math.PI) * 0.12; r.position.y -= u * u * 0.3; r.rotation.x = Math.sin(u * Math.PI) * -0.3; g.scale.setScalar(1); }
  } else { g.scale.setScalar(1); g.position.set(0, 0, 0); g.rotation.x = 0; }
  if (!using || armed) for (const d of Object.values(abilityVM.dev)) if (d !== g || armed) { d.position.set(0, 0, 0); d.rotation.x = 0; }
}

// ============================================================ plant / defuse animations
function animateObjective(dt, nowS) {
  const s = G.snap, c = s && s.core, m = s && s.me;
  const planting = !!(c && m && m.alive && m.role === 'atk' && c.st === 'carried' && c.plant > 0 && G.using);
  const defusing = !!(c && m && m.alive && m.role === 'def' && c.st === 'planted' && G.using && c.defuse > c.cp - 0.01 && c.pos && Math.hypot(me.pos[0] - c.pos[0], me.pos[2] - c.pos[2]) < RULES.defuseRadius);
  G.actK = (G.actK || 0) + (((planting || defusing) ? 1 : 0) - (G.actK || 0)) * Math.min(1, dt * 12);
  plantVM.visible = planting || (G.actK > 0.05 && G.lastAct === 'plant');
  defuseVM.visible = defusing || (G.actK > 0.05 && G.lastAct === 'defuse');
  if (planting) G.lastAct = 'plant'; if (defusing) G.lastAct = 'defuse';
  if (plantVM.visible) {
    const pr = c ? clamp(c.plant / RULES.plantTime, 0, 1) : 1;
    // the Core is lowered to the floor while you key in the code
    plantVM.position.set(0, -0.42 + G.actK * 0.18 - pr * 0.14, -0.5 + pr * 0.05);
    plantVM.rotation.set(0.5, nowS * 0.6, 0);
    plantVM.position.y += Math.sin(nowS * 22) * 0.004; // tapping
    plantVM.userData.ring.material.emissiveIntensity = 1 + pr * 3;
  }
  if (defuseVM.visible) {
    const pr = c ? clamp(c.defuse / RULES.defuseTime, 0, 1) : 0;
    defuseVM.position.set(0.04 + Math.sin(nowS * 31) * 0.006, -0.45 + G.actK * 0.22 + Math.sin(nowS * 47) * 0.004, -0.42);
    defuseVM.rotation.set(-0.5 + Math.sin(nowS * 9) * 0.08, 0.15, Math.sin(nowS * 13) * 0.25);
    defuseVM.userData.tip.material.emissiveIntensity = 1.5 + Math.random() * 2 + pr;
  }
}

// ============================================================ after-round damage report (where your hits landed)
function bodySVG(r) {
  const max = Math.max(1, ...['head', 'body', 'legs'].map(k => r[k].dmg));
  const col = (k) => r[k].hits ? `rgba(255,70,85,${(0.3 + 0.7 * r[k].dmg / max).toFixed(2)})` : '#2b3038';
  return `<svg viewBox="0 0 64 120"><circle cx="32" cy="14" r="11" fill="${col('head')}"/>
    <path d="M16 30 H48 L52 68 H12 Z" fill="${col('body')}"/><rect x="4" y="32" width="9" height="32" fill="${col('body')}"/><rect x="51" y="32" width="9" height="32" fill="${col('body')}"/>
    <path d="M14 70 H31 V118 H18 Z M33 70 H50 L46 118 H33 Z" fill="${col('legs')}"/></svg>`;
}
function reportRows(r) {
  return '<div class="rp-rows">' + [['head', 'HEAD'], ['body', 'BODY'], ['legs', 'LEGS']].map(([k, n]) => `<div><span>${n}</span><b>${r[k].dmg}</b> <i>${r[k].hits} hit${r[k].hits === 1 ? '' : 's'}</i></div>`).join('') + '</div>';
}
function showReport(m) {
  const tot = (r) => r.head.dmg + r.body.dmg + r.legs.dmg;
  $('rpDealtT').textContent = tot(m.dealt); $('rpTakenT').textContent = tot(m.taken);
  $('rpDealt').innerHTML = bodySVG(m.dealt) + reportRows(m.dealt);
  $('rpTaken').innerHTML = bodySVG(m.taken) + reportRows(m.taken);
  $('report').classList.remove('hidden');
}

// ============================================================ kill animation
// The opponent's body crumples (backwards on a headshot, forwards otherwise), your weapon's skin sets off its own
// burst, and a kill mark pops on your crosshair. The body stays a moment, then sinks away.
const KILL_FX = {
  wyrmfang: { cols: [0xff6a1a, 0xffb02e, 0xff2a14], up: 4, n: 70, label: 'DRAGONFIRE' },
  toyblaster: { cols: [0x3d8bff, 0x9fd3ff, 0xffffff], up: 2.5, n: 60, label: 'SPLASHED' },
  starlance: { cols: [0xa64bff, 0xfff1a6, 0xffffff], up: 3, n: 60, label: 'STARFALL' },
  bonereaper: { cols: [0xefe6cf, 0xff3b4a, 0x2a2522], up: 1.5, n: 60, label: 'REAPED' },
  hiveswarm: { cols: [0xffb000, 0x15120a, 0xffd45c], up: 3, n: 70, label: 'SWARMED' },
  arcadezapper: { cols: [0xff3ecf, 0x2bff62, 0xffd23d, 0x3d8bff], up: 3, n: 70, label: 'GAME OVER' },
  neonpulse: { cols: [0x34e0ff, 0xffffff], up: 2, n: 60, label: 'DISCHARGED', ring: 0x34e0ff },
  gildedflintlock: { cols: [0xffc23d, 0xfff1a6], up: 3, n: 50, label: 'PLUNDERED' },
  candycane: { cols: [0xe0182c, 0xffffff, 0x1f8a3a], up: 3.5, n: 80, label: 'SWEET' },
  frostfang: { cols: [0xbfeaff, 0x2f9bff, 0xffffff], up: 2, n: 70, label: 'FROZEN', ring: 0x9fe8ff },
};
function playKill(m, mine) {
  const at = m.pos || [opState.pos.x, opState.pos.y, opState.pos.z];
  // corpse: a copy of the opponent that falls over
  const body = avatar.clone(true); body.visible = true;
  body.traverse(o => { if (o.userData && o.userData.shell) o.userData.shell.visible = false; });
  const fe = body.userData.flashEyes; body.traverse(o => { if (o !== body && o.parent && o.material && o.material.isMeshBasicMaterial) o.visible = false; });
  body.position.set(at[0], at[1], at[2]); body.rotation.y = opState.yaw; scene.add(body);
  avatar.visible = false;
  const back = m.head ? 1 : -1, spin = (Math.random() - 0.5) * 0.6;
  fx.push({ obj: body, life: 4.2, max: 4.2, update: (f) => {
    const t = f.max - f.life, fall = clamp(t / 0.7, 0, 1), e = fall * fall;
    body.rotation.order = 'YXZ'; body.rotation.x = back * e * 1.45; body.rotation.z = spin * e;
    body.position.y = at[1] - e * 0.15 - (t > 3 ? (t - 3) * 0.6 : 0); // sinks away at the end
    // a little bounce when it hits the floor
    if (t > 0.7 && t < 0.9) body.rotation.x = back * (1.45 - Math.sin((t - 0.7) / 0.2 * Math.PI) * 0.08);
  } });
  if (!mine) return;
  // themed burst from your weapon's skin
  const sk = custom[m.w] && custom[m.w].skin, k = KILL_FX[sk && sk.model] || { cols: [0xff4655, 0xffffff], up: 2.5, n: 40, label: m.head ? 'HEADSHOT' : 'ELIMINATED' };
  const chest = [at[0], at[1] + 1.1, at[2]];
  k.cols.forEach(c => spawnBurst(chest, c, Math.round(k.n / k.cols.length), k.up));
  if (k.ring || m.head) spawnPulse(chest);
  killMark(m.head, k.label);
}
function killMark(head, label) {
  let el = $('killMark');
  if (!el) {
    el = document.createElement('div'); el.id = 'killMark';
    el.innerHTML = '<svg viewBox="-50 -50 100 100"><circle r="30" fill="none" stroke-width="3"/><path d="M-14 -14 L14 14 M14 -14 L-14 14" stroke-width="6" stroke-linecap="round"/></svg><div class="km-l"></div>';
    document.body.appendChild(el);
    const st = document.createElement('style');
    st.textContent = '#killMark{position:fixed;left:50%;top:50%;width:90px;height:90px;margin:-45px 0 0 -45px;pointer-events:none;z-index:30;opacity:0}#killMark svg{width:100%;height:100%;stroke:#ff4655;filter:drop-shadow(0 0 8px rgba(255,70,85,.8))}#killMark.hs svg{stroke:#ffd23d;filter:drop-shadow(0 0 8px rgba(255,210,61,.9))}#killMark .km-l{position:absolute;top:96px;left:50%;transform:translateX(-50%);white-space:nowrap;font-family:"Bebas Neue",Impact,sans-serif;letter-spacing:.2em;font-size:20px;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.8)}#killMark.go{animation:kmPop 1.1s ease-out forwards}@keyframes kmPop{0%{opacity:0;transform:scale(1.8) rotate(-25deg)}15%{opacity:1;transform:scale(.9) rotate(0)}25%{transform:scale(1.05)}75%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(.85)}}';
    document.head.appendChild(st);
  }
  el.className = head ? 'hs' : ''; el.querySelector('.km-l').textContent = label;
  void el.offsetWidth; el.classList.add('go');
}

// a few sugar crumbs when the candy cane snaps
function spawnBurstVM(color = 0xffffff, z = -0.15, n = 18) {
  const v = vmCache.knife; if (!v) return;
  const p = new THREE.Vector3(0, 0, z); v.gun.group.localToWorld(p);
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { pos.set([p.x, p.y, p.z], i * 3); vel.push([(Math.random() - 0.5) * 0.6, Math.random() * 0.5, (Math.random() - 0.5) * 0.6]); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.006, transparent: true })); vmScene.add(pts);
  let life = 0.5; const tick = () => { life -= 0.016; const a = geo.attributes.position.array; for (let i = 0; i < n; i++) { vel[i][1] -= 0.03; a[i * 3] += vel[i][0] * 0.016; a[i * 3 + 1] += vel[i][1] * 0.016; a[i * 3 + 2] += vel[i][2] * 0.016; } geo.attributes.position.needsUpdate = true; pts.material.opacity = life * 2; if (life > 0) requestAnimationFrame(tick); else vmScene.remove(pts); }; tick();
}
