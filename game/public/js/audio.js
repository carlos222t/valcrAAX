// VALCRUX — every sound is synthesized with the Web Audio API (no audio files).
export class Sound {
  constructor() {
    this.ctx = null; this.master = null; this.music = null; this.sfxBus = null;
    this.masterVol = 0.8; this.musicVol = 0.6;
    this.noise = null; this.musicNodes = null;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.masterVol;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(c.destination);
    this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
    this.music = c.createGain(); this.music.gain.value = this.musicVol * 0.35; this.music.connect(this.master);
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    c.listener.positionX && (c.listener.positionX.value = 0);
  }
  setVolumes(master, music) {
    this.masterVol = master; this.musicVol = music;
    if (this.master) this.master.gain.value = master;
    if (this.music) this.music.gain.value = music * 0.35;
  }
  get t() { return this.ctx ? this.ctx.currentTime : 0; }

  // listener follows the camera
  setListener(pos, fwd) {
    const L = this.ctx && this.ctx.listener; if (!L) return;
    if (L.positionX) {
      const t = this.ctx.currentTime;
      L.positionX.setTargetAtTime(pos[0], t, 0.02); L.positionY.setTargetAtTime(pos[1], t, 0.02); L.positionZ.setTargetAtTime(pos[2], t, 0.02);
      L.forwardX.setTargetAtTime(fwd[0], t, 0.02); L.forwardY.setTargetAtTime(fwd[1], t, 0.02); L.forwardZ.setTargetAtTime(fwd[2], t, 0.02);
      L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    } else { L.setPosition(...pos); L.setOrientation(...fwd, 0, 1, 0); }
  }
  // output node: positional (HRTF) when pos is given, otherwise straight to the mix
  out(pos, { ref = 3, roll = 1.3, max = 80 } = {}) {
    const c = this.ctx;
    if (!pos) return this.sfxBus;
    const p = c.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = roll; p.maxDistance = max;
    if (p.positionX) { p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2]; } else p.setPosition(...pos);
    p.connect(this.sfxBus);
    return p;
  }
  env(g, t, a, peak, dec, end = 0.0001) {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + dec);
  }
  noiseHit(dest, t, { dur = 0.1, peak = 0.5, type = 'lowpass', f = 2000, q = 0.7, a = 0.002, f2 = null } = {}) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain(); this.env(g, t, a, peak, dur);
    s.connect(fl).connect(g).connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + a + dur + 0.05);
  }
  tone(dest, t, { f = 440, f2 = null, dur = 0.2, peak = 0.2, type = 'sine', a = 0.004 } = {}) {
    const c = this.ctx, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain(); this.env(g, t, a, peak, dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + a + dur + 0.05);
  }
  ok() { return !!this.ctx; }

  // ---------------------------------------------------------------- weapons
  alienShot() { // warbling energy zap with a falling whoop and a shimmering tail
    if (!this.ok()) return; const t = this.t, o = this.sfxBus;
    this.tone(o, t, { f: 1800, f2: 220, dur: 0.35, peak: 0.28, type: 'sawtooth' });
    this.tone(o, t, { f: 900, f2: 1400, dur: 0.12, peak: 0.18, type: 'square' });
    for (let i = 0; i < 5; i++) this.tone(o, t + 0.05 + i * 0.05, { f: 2400 - i * 300, f2: 1200 - i * 150, dur: 0.06, peak: 0.08, type: 'sine' });
    this.noiseHit(o, t, { dur: 0.15, peak: 0.25, type: 'bandpass', f: 3000, f2: 600, q: 3 });
  }
  revolverShot() { // big black-powder boom: sharp crack, deep body, long rolling echo
    if (!this.ok()) return; const t = this.t, o = this.sfxBus;
    this.noiseHit(o, t, { dur: 0.05, peak: 0.9, type: 'highpass', f: 2500 });
    this.noiseHit(o, t, { dur: 0.3, peak: 0.8, type: 'lowpass', f: 900, f2: 120 });
    this.tone(o, t, { f: 120, f2: 38, dur: 0.35, peak: 0.6, type: 'sine' });
    for (let i = 1; i <= 3; i++) this.noiseHit(o, t + 0.12 * i, { dur: 0.35, peak: 0.22 / i, type: 'lowpass', f: 600 - i * 100 });
  }
  rayShot() { // classic sci-fi zap: fast falling sweep, ring-mod shimmer and a soft electric hum tail
    if (!this.ok()) return; const t = this.t, o = this.sfxBus;
    this.tone(o, t, { f: 2600, f2: 180, dur: 0.22, peak: 0.3, type: 'square' });
    this.tone(o, t, { f: 1300, f2: 90, dur: 0.25, peak: 0.22, type: 'sawtooth' });
    this.tone(o, t + 0.01, { f: 4200, f2: 900, dur: 0.12, peak: 0.1, type: 'sine' });
    this.tone(o, t + 0.05, { f: 120, f2: 110, dur: 0.18, peak: 0.08, type: 'triangle' });
    this.noiseHit(o, t, { dur: 0.06, peak: 0.15, type: 'bandpass', f: 3500, q: 4 });
  }
  revolverReload(total) { // cylinder swings out, empties jingle to the floor, speedloader clacks in, twist, cylinder snaps shut
    if (!this.ok()) return; const t = this.t, o = this.sfxBus;
    this.click(o, t + total * 0.06, 1900, 0.25);
    this.noiseHit(o, t + total * 0.17, { dur: 0.05, peak: 0.2, type: 'bandpass', f: 1200, q: 2 });
    for (let i = 0; i < 6; i++) this.tone(o, t + total * 0.3 + i * 0.035 + Math.random() * 0.03, { f: 3000 + Math.random() * 900, f2: 2400, dur: 0.07, peak: 0.06, type: 'triangle' });
    this.click(o, t + total * 0.54, 1500, 0.22); this.click(o, t + total * 0.58, 2600, 0.15);
    this.click(o, t + total * 0.79, 1400, 0.32); this.noiseHit(o, t + total * 0.8, { dur: 0.08, peak: 0.1, type: 'highpass', f: 3000 });
  }
  rockDrops(total) { // three stones clunking into the bone maw, then the jaw biting shut
    if (!this.ok()) return; const t = this.t, o = this.sfxBus;
    for (let i = 0; i < 3; i++) { const at = t + total * (0.18 + i * 0.2 + 0.2); this.noiseHit(o, at, { dur: 0.08, peak: 0.35, type: 'lowpass', f: 700 }); this.tone(o, at, { f: 140, f2: 60, dur: 0.1, peak: 0.25, type: 'triangle' }); }
    this.noiseHit(o, t + total * 0.84, { dur: 0.05, peak: 0.3, type: 'bandpass', f: 1800, q: 2 });
  }
  ufoHum() { // saucer arriving: wobbling hum + three soft "bloops" as the rounds drop
    if (!this.ok()) return; const t = this.t, o = this.sfxBus;
    for (let i = 0; i < 6; i++) this.tone(o, t + 0.3 + i * 0.12, { f: 320 + (i % 2) * 60, f2: 300 + (i % 2) * 80, dur: 0.14, peak: 0.08, type: 'triangle' });
    for (let i = 0; i < 3; i++) this.tone(o, t + 0.95 + i * 0.31, { f: 1200, f2: 500, dur: 0.09, peak: 0.12, type: 'sine' });
  }
  gun(w, pos = null, dist = 0) {
    if (!this.ok()) return; const t = this.t, o = this.out(pos, { ref: 6, roll: 0.9, max: 120 });
    const far = pos ? Math.min(1, dist / 50) : 0;
    if (w === 'knife') { this.noiseHit(o, t, { dur: 0.18, peak: 0.3, type: 'bandpass', f: 900, f2: 3500, q: 2 }); return; }
    if (w === 'pistol') { // suppressed: soft "thup" + slide click
      this.noiseHit(o, t, { dur: 0.07, peak: 0.35, type: 'bandpass', f: 1400, q: 1.2 });
      this.tone(o, t, { f: 180, f2: 70, dur: 0.06, peak: 0.25 });
      this.noiseHit(o, t + 0.04, { dur: 0.02, peak: 0.12, type: 'highpass', f: 4000 });
      return;
    }
    const P = {
      ar: { body: 0.13, crack: 4200, thump: 110, peak: 0.85 },
      smg: { body: 0.08, crack: 5200, thump: 150, peak: 0.6 },
      sniper: { body: 0.5, crack: 3000, thump: 70, peak: 1 },
      shotgun: { body: 0.32, crack: 2200, thump: 60, peak: 1 },
    }[w] || { body: 0.12, crack: 4000, thump: 100, peak: 0.7 };
    this.noiseHit(o, t, { dur: 0.03, peak: P.peak * (1 - far * 0.6), type: 'highpass', f: P.crack });
    this.noiseHit(o, t, { dur: P.body, peak: P.peak * 0.9, type: 'lowpass', f: 2600 - far * 1800, f2: 300 });
    this.tone(o, t, { f: P.thump * 1.8, f2: P.thump * 0.4, dur: P.body * 0.9, peak: P.peak * 0.7, type: 'sine' });
    if (w === 'sniper') { this.noiseHit(o, t + 0.05, { dur: 0.9, peak: 0.18, type: 'lowpass', f: 700, f2: 150 }); this.boltLater(t + 0.45); }
    if (w === 'shotgun') this.pumpLater(t + 0.35);
  }
  click(dest, t, f = 3000, peak = 0.25) { this.noiseHit(dest, t, { dur: 0.025, peak, type: 'bandpass', f, q: 3 }); this.tone(dest, t, { f: f * 0.4, dur: 0.02, peak: peak * 0.4, type: 'square' }); }
  boltLater(t) { const o = this.sfxBus; this.click(o, t, 2000, 0.2); this.click(o, t + 0.18, 2600, 0.22); }
  pumpLater(t) { const o = this.sfxBus; this.noiseHit(o, t, { dur: 0.08, peak: 0.2, type: 'bandpass', f: 900, q: 2 }); this.click(o, t + 0.16, 1800, 0.25); }
  knifeHit(head) { if (!this.ok()) return; const t = this.t; this.noiseHit(this.sfxBus, t, { dur: 0.1, peak: 0.5, type: 'lowpass', f: 900 }); this.tone(this.sfxBus, t, { f: 140, f2: 60, dur: 0.12, peak: 0.4 }); }
  dry() { if (!this.ok()) return; this.click(this.sfxBus, this.t, 4200, 0.15); }
  reload(w, total, empty) {
    if (!this.ok()) return; const t = this.t, o = this.sfxBus;
    if (w === 'shotgun') { const n = 4; for (let i = 0; i < n; i++) { this.noiseHit(o, t + 0.3 + i * (total - 0.7) / n, { dur: 0.05, peak: 0.2, type: 'bandpass', f: 1300, q: 2 }); this.click(o, t + 0.33 + i * (total - 0.7) / n, 2400, 0.15); } if (empty) this.pumpLater(t + total - 0.35); return; }
    this.click(o, t + 0.15, 1600, 0.22);                                   // mag release
    this.noiseHit(o, t + 0.25, { dur: 0.12, peak: 0.12, type: 'bandpass', f: 700, q: 1 }); // mag slides out
    this.noiseHit(o, t + total * 0.6, { dur: 0.08, peak: 0.18, type: 'bandpass', f: 900, q: 1.5 });
    this.click(o, t + total * 0.66, 2200, 0.3);                            // mag seats
    if (empty) { this.click(o, t + total * 0.86, 1500, 0.28); this.click(o, t + total * 0.9, 2800, 0.25); } // charge
  }
  swap() { if (!this.ok()) return; const t = this.t; this.noiseHit(this.sfxBus, t, { dur: 0.1, peak: 0.08, type: 'bandpass', f: 1200 }); this.click(this.sfxBus, t + 0.18, 2200, 0.15); }

  // ---------------------------------------------------------------- feedback
  hitmarker(head, kill) {
    if (!this.ok()) return; const t = this.t, o = this.sfxBus;
    if (head) { this.tone(o, t, { f: 2600, dur: 0.18, peak: 0.25, type: 'triangle' }); this.tone(o, t, { f: 3900, dur: 0.12, peak: 0.12 }); }
    else this.tone(o, t, { f: 1500, dur: 0.05, peak: 0.18, type: 'square' });
    if (kill) { this.tone(o, t + 0.06, { f: 520, f2: 1040, dur: 0.25, peak: 0.2, type: 'triangle' }); this.tone(o, t + 0.16, { f: 1560, dur: 0.3, peak: 0.12 }); }
  }
  hurt(head) {
    if (!this.ok()) return; const t = this.t, o = this.sfxBus;
    this.tone(o, t, { f: 120, f2: 50, dur: 0.18, peak: 0.5 });
    this.noiseHit(o, t, { dur: 0.08, peak: 0.25, type: 'lowpass', f: 800 });
    if (head) this.tone(o, t, { f: 3200, dur: 0.6, peak: 0.05 });
  }
  step(pos, own = false) {
    if (!this.ok()) return; const t = this.t, o = own ? this.sfxBus : this.out(pos, { ref: 7, roll: 1, max: 60 });
    const k = own ? 0.15 : 1.6; // enemy steps are loud and positional so you can tell where they are
    this.noiseHit(o, t, { dur: 0.08, peak: 0.6 * k, type: 'lowpass', f: 700 + Math.random() * 200 });          // heel thud
    this.noiseHit(o, t + 0.012, { dur: 0.05, peak: 0.35 * k, type: 'bandpass', f: 1600 + Math.random() * 500, q: 1.5 }); // scuff (carries on small speakers)
    this.noiseHit(o, t + 0.02, { dur: 0.03, peak: 0.18 * k, type: 'bandpass', f: 3200 + Math.random() * 800, q: 2 });
  }
  land() { if (!this.ok()) return; this.noiseHit(this.sfxBus, this.t, { dur: 0.1, peak: 0.15, type: 'lowpass', f: 400 }); }

  // ---------------------------------------------------------------- abilities
  smoke(pos) { if (!this.ok()) return; const t = this.t, o = this.out(pos, { ref: 5 }); this.tone(o, t, { f: 300, f2: 80, dur: 0.2, peak: 0.3 }); this.noiseHit(o, t + 0.05, { dur: 1.6, peak: 0.35, type: 'highpass', f: 1800, a: 0.05 }); }
  flashThrow(pos) { if (!this.ok()) return; const t = this.t, o = this.out(pos); this.noiseHit(o, t, { dur: 0.35, peak: 0.25, type: 'bandpass', f: 500, f2: 2500, q: 2 }); this.tone(o, t, { f: 300, f2: 900, dur: 0.4, peak: 0.08, type: 'sawtooth' }); }
  flashPop(pos) { if (!this.ok()) return; const t = this.t, o = this.out(pos, { ref: 8 }); this.noiseHit(o, t, { dur: 0.25, peak: 0.8, type: 'highpass', f: 2500 }); this.tone(o, t, { f: 1800, f2: 600, dur: 0.3, peak: 0.25, type: 'triangle' }); }
  ringing(dur) { if (!this.ok()) return; const t = this.t; this.tone(this.sfxBus, t, { f: 3700, dur: dur + 0.4, peak: 0.07, a: 0.05 }); }
  tripPlace() { if (!this.ok()) return; const t = this.t, o = this.sfxBus; this.tone(o, t, { f: 900, dur: 0.06, peak: 0.15, type: 'square' }); this.tone(o, t + 0.08, { f: 1350, dur: 0.1, peak: 0.15, type: 'square' }); }
  tripTrigger(pos) { if (!this.ok()) return; const t = this.t, o = this.out(pos, { ref: 6 }); for (let i = 0; i < 3; i++) this.tone(o, t + i * 0.12, { f: 1100, f2: 700, dur: 0.1, peak: 0.35, type: 'sawtooth' }); }
  gadgetBreak(pos) { if (!this.ok()) return; const t = this.t, o = this.out(pos); this.noiseHit(o, t, { dur: 0.2, peak: 0.4, type: 'highpass', f: 3000 }); this.tone(o, t, { f: 600, f2: 120, dur: 0.25, peak: 0.2, type: 'square' }); }
  dartFire(pos) { if (!this.ok()) return; const t = this.t, o = this.out(pos); this.noiseHit(o, t, { dur: 0.12, peak: 0.3, type: 'bandpass', f: 3000, f2: 800, q: 3 }); }
  dartStick(pos) { if (!this.ok()) return; const t = this.t, o = this.out(pos); this.click(o, t, 3500, 0.3); }
  dartPulse(pos) {
    if (!this.ok()) return; const t = this.t, o = this.out(pos, { ref: 10, roll: 0.7, max: 150 });
    this.tone(o, t, { f: 1250, dur: 0.6, peak: 0.45, type: 'sine' }); this.tone(o, t + 0.22, { f: 1250, dur: 0.5, peak: 0.12 }); this.tone(o, t, { f: 625, dur: 0.4, peak: 0.2, type: 'triangle' });
  }
  arm(k) { // equip: rising charge
    if (!this.ok()) return; const t = this.t, o = this.sfxBus;
    const f = { smoke: 300, flash: 520, trip: 700, dart: 900 }[k] || 500;
    this.noiseHit(o, t, { dur: 0.18, peak: 0.08, type: 'bandpass', f: 1200, q: 2 });
    this.tone(o, t, { f, f2: f * 2, dur: 0.3, peak: 0.1, type: 'triangle' });
  }
  useAbility(k) { // use: release whoosh
    if (!this.ok()) return; const t = this.t, o = this.sfxBus;
    this.noiseHit(o, t, { dur: 0.25, peak: 0.18, type: 'bandpass', f: 2200, f2: 600, q: 1.5 });
  }
  deny() { if (!this.ok()) return; const t = this.t; this.tone(this.sfxBus, t, { f: 220, dur: 0.12, peak: 0.2, type: 'square' }); this.tone(this.sfxBus, t + 0.13, { f: 180, dur: 0.15, peak: 0.2, type: 'square' }); }
  ui() { if (!this.ok()) return; this.tone(this.sfxBus, this.t, { f: 1800, f2: 1200, dur: 0.04, peak: 0.08, type: 'square' }); }
  buy() { if (!this.ok()) return; const t = this.t; this.tone(this.sfxBus, t, { f: 900, dur: 0.05, peak: 0.12, type: 'square' }); this.tone(this.sfxBus, t + 0.06, { f: 1500, dur: 0.12, peak: 0.12, type: 'triangle' }); }

  // ---------------------------------------------------------------- the Core
  coreBeep(pos, urgent) { if (!this.ok()) return; const o = this.out(pos, { ref: 6, roll: 0.8 }); this.tone(o, this.t, { f: urgent ? 2100 : 1700, dur: 0.08, peak: 0.3, type: 'square' }); }
  plantStart(pos) { if (!this.ok()) return; const t = this.t, o = this.out(pos); for (let i = 0; i < 4; i++) this.tone(o, t + i * 0.09, { f: 600 + i * 150, dur: 0.06, peak: 0.15, type: 'square' }); }
  planted() { if (!this.ok()) return; const t = this.t; [523, 659, 784, 1046].forEach((f, i) => this.tone(this.sfxBus, t + i * 0.08, { f, dur: 0.25, peak: 0.15, type: 'triangle' })); this.tone(this.sfxBus, t, { f: 80, f2: 40, dur: 0.8, peak: 0.4 }); }
  plantTick(pos, pr) { // keypad entry: rising beeps + key clicks, audible across the map
    if (!this.ok()) return; const t = this.t, o = this.out(pos, { ref: 14, roll: 0.6, max: 120 });
    this.tone(o, t, { f: 700 + pr * 900, dur: 0.07, peak: 0.35, type: 'square' });
    this.click(o, t + 0.12, 2600, 0.3); this.click(o, t + 0.2, 2900, 0.25);
  }
  defuseTick(pos, pr) { // tool grinding on the casing + a rising whir
    if (!this.ok()) return; const t = this.t, o = this.out(pos, { ref: 14, roll: 0.6, max: 120 });
    this.noiseHit(o, t, { dur: 0.2, peak: 0.35, type: 'bandpass', f: 2400 + pr * 1500, q: 6 });
    this.tone(o, t, { f: 180 + pr * 260, dur: 0.25, peak: 0.18, type: 'sawtooth' });
    this.click(o, t + 0.14, 3800, 0.2);
  }
  defuseStart(pos) { if (!this.ok()) return; const t = this.t, o = this.out(pos); this.noiseHit(o, t, { dur: 0.3, peak: 0.2, type: 'bandpass', f: 1500, q: 4 }); this.tone(o, t, { f: 1500, f2: 900, dur: 0.3, peak: 0.12, type: 'triangle' }); }
  defuseHalf(pos) { if (!this.ok()) return; const o = this.out(pos); this.tone(o, this.t, { f: 1046, dur: 0.15, peak: 0.25, type: 'triangle' }); this.tone(o, this.t + 0.1, { f: 1318, dur: 0.2, peak: 0.25, type: 'triangle' }); }
  defused() { if (!this.ok()) return; const t = this.t; [1318, 1046, 784, 523].forEach((f, i) => this.tone(this.sfxBus, t + i * 0.1, { f, dur: 0.3, peak: 0.15, type: 'triangle' })); }
  detonate(pos) { if (!this.ok()) return; const t = this.t, o = this.out(pos, { ref: 25, roll: 0.3 }); this.noiseHit(o, t, { dur: 2.5, peak: 1, type: 'lowpass', f: 1600, f2: 60, a: 0.01 }); this.tone(o, t, { f: 90, f2: 25, dur: 2.2, peak: 0.9 }); }

  // ---------------------------------------------------------------- round flow
  roundStart() { if (!this.ok()) return; const t = this.t; [392, 523, 659].forEach((f, i) => this.tone(this.sfxBus, t + i * 0.12, { f, dur: 0.35, peak: 0.14, type: 'sawtooth' })); }
  countBeep() { if (!this.ok()) return; this.tone(this.sfxBus, this.t, { f: 880, dur: 0.14, peak: 0.22, type: 'square' }); }
  goLive() { if (!this.ok()) return; const t = this.t; this.tone(this.sfxBus, t, { f: 784, dur: 0.12, peak: 0.2, type: 'square' }); this.tone(this.sfxBus, t + 0.14, { f: 1568, dur: 0.35, peak: 0.2, type: 'square' }); }
  roundEnd(win) {
    if (!this.ok()) return; const t = this.t;
    const notes = win ? [523, 659, 784, 1046] : [523, 466, 392, 311];
    notes.forEach((f, i) => this.tone(this.sfxBus, t + i * 0.14, { f, dur: 0.5, peak: 0.13, type: 'triangle' }));
  }

  // ---------------------------------------------------------------- ambient music (lobby/buy)
  musicOn(on) {
    if (!this.ok()) return;
    const c = this.ctx;
    if (on && !this.musicNodes) {
      const g = c.createGain(); g.gain.value = 0; g.connect(this.music);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; lp.Q.value = 2; lp.connect(g);
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 350; lfo.connect(lg).connect(lp.frequency); lfo.start();
      const oscs = [55, 82.4, 110.3, 164.8, 220.6].map((f, i) => { const o = c.createOscillator(); o.type = i % 2 ? 'sawtooth' : 'triangle'; o.frequency.value = f; o.detune.value = (Math.random() - 0.5) * 14; const og = c.createGain(); og.gain.value = 0.12 / (i + 1); o.connect(og).connect(lp); o.start(); return o; });
      g.gain.setTargetAtTime(0.5, c.currentTime, 1.5);
      this.musicNodes = { g, oscs, lfo };
    } else if (!on && this.musicNodes) {
      const n = this.musicNodes; this.musicNodes = null;
      n.g.gain.setTargetAtTime(0, c.currentTime, 0.6);
      setTimeout(() => { n.oscs.forEach(o => o.stop()); n.lfo.stop(); n.g.disconnect(); }, 3000);
    }
  }
}
