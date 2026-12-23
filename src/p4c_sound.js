/* ---------------------------- SECTION 9: SOUND ENGINE ---------------------------- */
// Fully synthesised (no samples). Layered one-shots (transient + body + low end + tail), engines rendered from simulated
// cylinder firings, with gears / pops, stereo panning + distance filtering, a shared reverb, and a small groovebox for the radio.
// Mix: sfx / eng / amb / mus buses -> EQ -> glue compressor -> master -> limiter.
const MIDI = (n) => 440 * Math.pow(2, (n - 69) / 12);
const S0 = { g: 1, pan: 0, lp: 20000, d: 0 };

// engine character per vehicle. The engine loops are synthesised from individual cylinder firings pushed through
// exhaust-pipe resonances (see renderEngineLoop), so there are no oscillators and no sustained pure tones.
//   cyl / idle / max: firing pattern and rev range · thump: body of each pulse (Hz) · tau: pulse length (ms)
//   rasp: combustion noise · res: exhaust resonances [Hz, dB, Q] · lp: [off-throttle, on-throttle] brightness (Hz)
const PIPE_SPORT = [[115, 8, 2.2], [260, 6, 2.5], [620, 4, 2]], PIPE_BIG = [[78, 10, 2.5], [165, 8, 3], [390, 4, 2.5]];
const ENGINE_PROFILES = {
  sedan: { cyl: 4, idle: 850, max: 6000, thump: 95, tau: 7, rasp: 0.35, res: PIPE_SPORT, lp: [750, 2300], level: 1.0 },
  hatch: { cyl: 4, idle: 900, max: 6500, thump: 110, tau: 6, rasp: 0.4, res: PIPE_SPORT, lp: [800, 2500], level: 0.95 },
  suv: { cyl: 6, idle: 750, max: 5400, thump: 80, tau: 8, rasp: 0.35, res: PIPE_BIG, lp: [700, 2000], level: 1.05 },
  pickup: { cyl: 6, idle: 700, max: 5000, thump: 72, tau: 9, rasp: 0.45, res: PIPE_BIG, lp: [650, 1900], level: 1.05 },
  muscle: { cyl: 8, idle: 720, max: 6000, thump: 68, tau: 9, rasp: 0.55, res: PIPE_BIG, lp: [800, 2600], level: 1.15, lope: 1, pattern: [1, 0.62, 0.92, 0.55, 1, 0.7, 0.88, 0.6] },
  supercar: { cyl: 8, idle: 950, max: 8200, thump: 105, tau: 5.5, rasp: 0.45, res: PIPE_SPORT, lp: [1000, 3400], level: 1.05 },
  sport: { cyl: 6, idle: 900, max: 7200, thump: 100, tau: 6, rasp: 0.4, res: PIPE_SPORT, lp: [900, 3000], level: 1.0 },
  limo: { cyl: 8, idle: 650, max: 5000, thump: 62, tau: 10, rasp: 0.2, res: PIPE_BIG, lp: [550, 1500], level: 0.85 },
  diesel: { cyl: 6, idle: 600, max: 2700, thump: 66, tau: 10, rasp: 0.8, res: [[70, 9, 2.5], [180, 7, 3], [850, 5, 3]], lp: [900, 1900], level: 1.1, lope: 1, knock: 1 },
  tank: { cyl: 8, idle: 500, max: 2300, thump: 48, tau: 13, rasp: 0.9, res: [[52, 11, 3], [130, 8, 3], [600, 4, 3]], lp: [650, 1400], level: 1.3, lope: 1, knock: 1 },
  scooter: { cyl: 1, idle: 1800, max: 8000, thump: 160, tau: 4, rasp: 0.3, res: [[190, 7, 3], [520, 6, 3], [1100, 3, 2]], lp: [1100, 2800], level: 0.8 },
  sportbike: { cyl: 4, idle: 1500, max: 11000, thump: 135, tau: 4, rasp: 0.4, res: [[170, 6, 2], [430, 6, 2.5], [950, 3, 2]], lp: [1200, 3600], level: 0.9 },
  chopper: { cyl: 2, idle: 750, max: 4600, thump: 70, tau: 14, rasp: 0.5, res: PIPE_BIG, lp: [700, 2000], level: 1.15, lope: 1, phase: [0, 0.4375] }
};
for (const k in ENGINE_PROFILES) ENGINE_PROFILES[k].key = k;
function engineProfile(spec) {
  if (!spec) return ENGINE_PROFILES.sedan;
  const id = spec.id;
  if (ENGINE_PROFILES[id]) return ENGINE_PROFILES[id];
  if (id === 'valkyrie') return ENGINE_PROFILES.sport;
  if (id === 'kitsune') return ENGINE_PROFILES.sportbike;
  if (id === 'enforcer') return ENGINE_PROFILES.muscle;
  if (id === 'metrocab') return ENGINE_PROFILES.sedan;
  if (id === 'bus' || id === 'van' || id === 'mule' || id === 'apc' || id === 'armytruck') return ENGINE_PROFILES.diesel;
  if (spec.bike) return ENGINE_PROFILES.sportbike;
  return spec.mass > 2600 ? ENGINE_PROFILES.diesel : ENGINE_PROFILES.sedan;
}

// RBJ biquad run twice round the loop (the second pass is the steady state, so the loop stays seamless)
function loopFilter(x, sr, type, f, q, db) {
  const w = 2 * Math.PI * Math.min(f, sr * 0.45) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q), A = Math.pow(10, (db || 0) / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'peak') { b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; }
  else if (type === 'low') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  const n = x.length, y = new Float32Array(n); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = -Math.min(n, 2000); i < n; i++) {
    const s = x[i < 0 ? n + i : i], o = b0 * s + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = s; y2 = y1; y1 = o; if (i >= 0) y[i] = o;
  }
  return y;
}
// one seamless loop of a four-stroke engine at a fixed rpm, on (load 1) or off (load 0) the throttle
function renderEngineLoop(prof, rpm, load, sr, seed) {
  let s = seed | 0 || 1; const rnd = () => { s = (Math.imul(s, 48271) >>> 0) % 2147483647 || 1; return s / 2147483647; };
  const cycle = 120 / rpm, cycles = Math.max(4, Math.round(0.9 / cycle)), len = Math.round(cycles * cycle * sr), x = new Float32Array(len);
  const n = prof.cyl, gap = cycle / n, cylAmp = [];
  for (let i = 0; i < n; i++) cylAmp.push((prof.pattern ? prof.pattern[i % prof.pattern.length] : 1) * (0.88 + rnd() * 0.24));   // no two cylinders sound alike
  const tau = Math.min(prof.tau / 1000 * (load ? 1 : 1.25), gap * 0.75), plen = Math.min(len, Math.round(tau * 5 * sr)), jit = prof.lope && !load ? 0.26 : 0.09;
  for (let c = 0; c < cycles; c++) for (let i = 0; i < n; i++) {
    const ph = prof.phase ? prof.phase[i] : i / n, start = Math.round((c + ph) * cycle * sr + (rnd() - 0.5) * gap * sr * 0.018);
    const amp = cylAmp[i] * (1 + (rnd() - 0.5) * jit * 2) * (load ? 1 : 0.6), f0 = prof.thump * (0.97 + rnd() * 0.06);
    const att = (load ? 0.0007 : 0.0016) * sr, rasp = prof.rasp * (load ? 1 : 0.45);
    let lp = 0;
    for (let k = 0; k < plen; k++) {
      const t = k / sr, env = Math.exp(-t / tau) * (1 - Math.exp(-k / att));
      lp += ((rnd() * 2 - 1) - lp) * 0.32;                                        // soft combustion noise, no hiss
      let v = Math.sin(2 * Math.PI * f0 * t) + lp * rasp * 1.25;
      if (prof.knock && k < sr * 0.0022) v += (rnd() * 2 - 1) * 0.5 * (1 - k / (sr * 0.0022));   // diesel clatter
      x[((start + k) % len + len) % len] += v * env * amp;
    }
  }
  let y = x;
  for (const [f, db, q] of prof.res) y = loopFilter(y, sr, 'peak', f, q, db * (load ? 1 : 0.7));
  // drive the pipe a little harder on the throttle: that growl
  let pk = 1e-6; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(y[i]));
  const drive = load ? 2.1 : 1.1; for (let i = 0; i < len; i++) y[i] = Math.tanh(y[i] / pk * drive);
  y = loopFilter(y, sr, 'low', prof.lp[load], 0.7); y = loopFilter(y, sr, 'low', prof.lp[load] * 1.5, 0.6);
  y = loopFilter(y, sr, 'high', 32, 0.7);
  let e = 0; for (let i = 0; i < len; i++) e += y[i] * y[i];
  const g = 0.22 / Math.sqrt(e / len + 1e-12); for (let i = 0; i < len; i++) y[i] = Math.max(-0.98, Math.min(0.98, y[i] * g));
  return y;
}
const ENGINE_BANDS = 5;

// one engine: five rev bands, each recorded on and off the throttle; the two nearest the current rpm are blended
class EngineVoice {
  constructor(snd, prof, spatial, dest) {
    const c = snd.ctx; this.snd = snd; this.prof = prof; this.spatial = spatial; this.rpm = prof.idle; this.dead = false;
    this.out = c.createGain(); this.out.gain.value = 0;
    let last = this.out;
    if (spatial) {
      this.lpD = c.createBiquadFilter(); this.lpD.type = 'lowpass'; this.lpD.frequency.value = 12000; last.connect(this.lpD); last = this.lpD;
      if (snd.hasPan) { this.pan = c.createStereoPanner(); last.connect(this.pan); last = this.pan; }
    }
    last.connect(dest || snd.eng);
    this.flt = c.createBiquadFilter(); this.flt.type = 'lowpass'; this.flt.Q.value = 0.5; this.flt.frequency.value = 5000; this.flt.connect(this.out);
    const bank = snd.engineBank(prof), t = c.currentTime;
    this.bands = bank.map((b) => {
      // traffic only needs the on-throttle set (the filter closes it off when they coast)
      const make = (buf) => { const src = c.createBufferSource(), g = c.createGain(); src.buffer = buf; src.loop = true; g.gain.value = 0; src.connect(g); g.connect(this.flt); src.start(t, Math.random() * buf.duration); return { src, g }; };
      return { rpm: b.rpm, on: make(b.on), off: spatial ? null : make(b.off) };
    });
  }
  // rpm / throttle (0..1) / output level; t = schedule time (defaults to now)
  set(rpm, thr, level, t, tc) {
    const c = this.snd.ctx, now = t === undefined ? c.currentTime : t, p = this.prof, k = tc || 0.045;
    this.rpm = rpm;
    const n = this.bands.length, pos = clamp(Math.log(rpm / p.idle) / Math.log(p.max / p.idle), 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(pos)), f = pos - i;
    const open = clamp(thr, 0, 1), gOn = this.spatial ? 1 : Math.sin(open * Math.PI / 2), gOff = this.spatial ? 0 : Math.cos(open * Math.PI / 2) * 0.8;
    for (let b = 0; b < n; b++) {
      const B = this.bands[b], w = b === i ? Math.cos(f * Math.PI / 2) : (b === i + 1 ? Math.sin(f * Math.PI / 2) : 0), rate = clamp(rpm / B.rpm, 0.5, 2);
      B.on.g.gain.setTargetAtTime(w * gOn, now, k); B.on.src.playbackRate.setTargetAtTime(rate, now, k);
      if (B.off) { B.off.g.gain.setTargetAtTime(w * gOff, now, k); B.off.src.playbackRate.setTargetAtTime(rate, now, k); }
    }
    this.flt.frequency.setTargetAtTime(this.spatial ? 1200 + open * 2600 : 6000, now, k * 2);
    this.out.gain.setTargetAtTime(level * p.level * (0.7 + open * 0.3) * ENGINE_GAIN, now, k);
  }
  space(sp, doppler, t) {   // distance / pan / doppler for traffic voices
    const now = t === undefined ? this.snd.ctx.currentTime : t;
    if (this.lpD) this.lpD.frequency.setTargetAtTime(sp.lp, now, 0.1);
    if (this.pan) this.pan.pan.setTargetAtTime(sp.pan, now, 0.1);
    for (const B of this.bands) B.on.src.detune.setTargetAtTime(doppler || 0, now, 0.08);
  }
  stop(delay) {
    if (this.dead) return; this.dead = true;
    const c = this.snd.ctx, now = c.currentTime, e = now + (delay || 0.25);
    this.out.gain.cancelScheduledValues(now); this.out.gain.setTargetAtTime(0, now, 0.06);
    for (const B of this.bands) for (const l of [B.on, B.off]) if (l) { try { l.src.stop(e); } catch (x) { /* ok */ } }
    setTimeout(() => { try { this.out.disconnect(); } catch (x) { /* ok */ } }, (delay || 0.25) * 1000 + 100);
  }
}
const ENGINE_GAIN = 3.0;

/* ---------- crash sounds, synthesised once into buffers ----------
   A crash is mostly weight: a deep thud, the dull crumple of bodywork or masonry, then grit settling. Everything here
   is noise or a fast-falling low thump. No held pitches anywhere, because ringing tones sound like cutlery. */
const CRASH_TIERS = {
  bump:  { dur: 0.45, thump: 1.0, body: 0.8, crunch: 0.4,  grains: 7,   span: 0.035, cut: 800,  glass: 0,  debris: 0,  drive: 1.1 },
  crash: { dur: 0.95, thump: 1.4, body: 1.2, crunch: 0.95, grains: 46,  span: 0.2,   cut: 1500, glass: 6,  debris: 6,  drive: 1.5 },
  smash: { dur: 1.5,  thump: 1.6, body: 1.4, crunch: 1.1,  grains: 110, span: 0.42,  cut: 1800, glass: 30, debris: 16, drive: 1.9 },
  pole:  { dur: 0.8,  thump: 1.4, body: 1.1, crunch: 0.5,  grains: 14,  span: 0.08,  cut: 1100, glass: 3,  debris: 4,  drive: 1.4 },   // a post going over: a dull bonk, not a bell
  wood:  { dur: 0.8,  thump: 1.0, body: 0.9, crunch: 1.1,  grains: 40,  span: 0.16,  cut: 1600, glass: 0,  debris: 10, drive: 1.5 },   // a trunk splintering
  light: { dur: 0.5,  thump: 0.5, body: 0.9, crunch: 0.8,  grains: 12,  span: 0.16,  cut: 1100, glass: 0,  debris: 5,  drive: 1.2 }    // bins, benches, tables
};
function crashRng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function lowPass(data, sr, f, passes) {
  const a = Math.exp(-Math.PI * 2 * f / sr);
  for (let k = 0; k < passes; k++) { let y = 0; for (let i = 0; i < data.length; i++) { y = data[i] + (y - data[i]) * a; data[i] = y; } }
  return data;
}
function synthCrash(sr, tierName, kind, seed) {
  const T = CRASH_TIERS[tierName], R = crashRng(seed), n = Math.floor(sr * T.dur), out = new Float32Array(n), car = kind === 'car', TAU = Math.PI * 2;
  // a burst of noise between two corner frequencies, starting at t0 seconds and dying away with time constant tau
  const burst = (t0, len, tau, lo, hi, amp) => {
    const i0 = Math.floor(t0 * sr), aH = Math.exp(-TAU * hi / sr), aL = Math.exp(-TAU * lo / sr), gain = amp * Math.sqrt(sr / (2 * (hi - lo))) * 0.55;
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < len * sr && i0 + i < n; i++) {
      const w = R() * 2 - 1; a = w + (a - w) * aH; b = a + (b - a) * aH; c = b + (c - b) * aL;
      out[i0 + i] += (b - c) * gain * Math.exp(-i / (tau * sr)) * Math.min(1, i / (0.0012 * sr));
    }
  };
  // 1. the weight: two bursts of very low noise. Noise, not tones, so there is no pitch that could ring
  const tk = T.thump * (car ? 0.5 : 0.62);      // kept modest: small speakers cannot play it, and it would eat the rest
  burst(0, 0.4, 0.05 + R() * 0.015, 35, 140, tk);
  burst(0.003, 0.25, 0.028, 70, 260, tk * 0.8);
  // 2. the dull whump of a body giving way (this is the part small speakers can play)
  burst(0, 0.5, 0.07 + R() * 0.02, 120, car ? 520 : 400, T.body * 2.75);
  // 3. crumple: overlapping short bursts, thick at first and thinning out
  for (let g = 0; g < T.grains; g++) {
    const t0 = -Math.log(1 - R() * 0.96) / 3.2 * T.span, amp = (0.3 + 0.7 * R()) * Math.exp(-t0 / (T.span * 0.8)) * T.crunch * 1.6;
    const lo = 160 + R() * 480, hi = lo + 250 + R() * R() * T.cut;
    burst(t0, 0.05, 0.003 + R() * R() * 0.014, lo, hi, amp);
  }
  if (tierName === 'wood') for (let k = 0; k < 3; k++) burst(k * 0.028 + R() * 0.012, 0.04, 0.007, 420, 1900, 1.2 - k * 0.3);   // snaps
  // 4. bits settling
  for (let g = 0; g < T.debris; g++) { const t0 = 0.08 + R() * (T.dur - 0.2); burst(t0, 0.03, 0.004 + R() * 0.008, 180, 800 + R() * 500, (0.08 + R() * 0.14) * (1 - t0 / T.dur)); }
  // punch (soft clip), then take the edge off
  let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(out[i]));
  const k = T.drive * 2.2 / (pk || 1);
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * k);
  lowPass(out, sr, T.cut * 1.7, 1);
  // 5. glass on the hard ones: tiny hissy fragments, kept quiet, no pitched tinkles
  for (let g = 0; g < T.glass; g++) { const t0 = 0.012 + Math.pow(R(), 1.8) * T.dur * 0.45; burst(t0, 0.02, 0.0015 + R() * 0.004, 2200, 4800, (0.012 + R() * 0.022) * Math.exp(-t0 * 2.5)); }
  pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(out[i]));
  const norm = 0.9 / (pk || 1), fade = Math.floor(sr * 0.04);
  for (let i = 0; i < n; i++) out[i] *= norm * (i > n - fade ? (n - i) / fade : 1);
  return out;
}
// bodywork dragging along something: rough, gritty noise that catches and slips. No resonances, so nothing sings.
function synthScrape(sr, seed) {
  const R = crashRng(seed), n = Math.floor(sr * 1.7), fade = Math.floor(sr * 0.2), raw = new Float32Array(n + fade), rumble = new Float32Array(n + fade);
  let env = 0.5, target = 0.5, left = 0;
  const sm = Math.exp(-1 / (sr * 0.004));
  for (let i = 0; i < raw.length; i++) {
    if (left-- <= 0) { left = Math.floor(sr * (0.006 + R() * 0.03)); target = 0.15 + R() * R() * 1.0; }
    env = target + (env - target) * sm;
    raw[i] = (R() * 2 - 1) * env * (R() < 0.001 ? 4 : 1);
    rumble[i] = (R() * 2 - 1) * env;
  }
  lowPass(raw, sr, 1300, 2); lowPass(rumble, sr, 170, 2);
  { const low = lowPass(raw.slice(), sr, 240, 1); for (let i = 0; i < raw.length; i++) raw[i] = raw[i] - low[i] + rumble[i] * 1.6; }
  const out = raw.slice(0, n);
  for (let i = 0; i < fade; i++) { const q = i / fade; out[i] = raw[i] * Math.sqrt(q) + raw[n + i] * Math.sqrt(1 - q); }
  let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(out[i]));
  for (let i = 0; i < n; i++) out[i] *= 0.8 / (pk || 1);
  return out;
}

class SoundEngine {
  constructor() {
    this.ctx = null; this.master = null; this.muted = false; this.started = false; this.paused = false;
    this.station = 3; this.nextStep = 0; this.step = 0; this.radioT = 0;
    this.live = 0; this.g = null; this.vol = 0.9; this.hasPan = false;
    this.plr = null; this.traffic = new Map(); this.trafficT = 0; this.lastGear = 1; this.shiftT = 0; this.prevThr = 0; this.prevNitro = false;
    this.lastCrash = -1; this.rainAcc = 0; this.ambT = 6; this.stepAcc = 0; this.musBase = 0.19; this.stepSide = 1;
    try { const v = parseFloat(localStorage.getItem('neon_volume')); if (v >= 0 && v <= 1) this.vol = v; } catch (e) { /* private mode */ }
  }
  get ok() { return !!(this.ctx && this.master); }
  get noiseBuf() { return this.nb && this.nb.white; }

  /* ---------- graph ---------- */
  unlock() {
    // iPad / iPhone: without this, Silent Mode mutes all game audio (music apps and videos still play, so it looks broken)
    try { const s = navigator.audioSession; if (s && s.type !== 'playback') s.type = 'playback'; } catch (e) { /* older Safari */ }
    if (this.started) { if (!this.paused) this.wake(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.start(new AC());
      this.wake();
    } catch (e) { this.ctx = null; this.started = false; }
  }
  // iOS also reports 'interrupted' (after a call, Siri or the lock screen), and needs a sound started inside the tap
  wake() {
    const c = this.ctx;
    if (!c || !c.resume || c.state === 'running' || c.state === 'closed') return;
    try {
      const p = c.resume(); if (p && p.catch) p.catch(() => {});
      const n = c.createBufferSource(); n.buffer = c.createBuffer(1, 1, c.sampleRate); n.connect(c.destination); n.start(0);
    } catch (e) { /* try again on the next tap */ }
  }
  // opts.beds === false builds only the buses (used for offline rendering of one-shots)
  start(ctx, opts) {
    opts = opts || {};
    const c = this.ctx = ctx; this.started = true; this.beds = opts.beds !== false;
    this.hasPan = typeof c.createStereoPanner === 'function';
    const sr = c.sampleRate;
    // noise tables (white / pink / brown)
    const mk = (fn) => { const b = c.createBuffer(1, sr * 4, sr), d = b.getChannelData(0); fn(d); return b; };
    this.nb = {
      white: mk((d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }),
      pink: mk((d) => { let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; } }),
      brown: mk((d) => { let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; } })
    };
    const cur = new Float32Array(2048); for (let i = 0; i < 2048; i++) { const x = i / 1024 - 1; cur[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); }
    this.softClip = cur;
    this.waves = {};
    // buses -> EQ -> glue -> master -> limiter
    this.mix = c.createGain();
    const hs = c.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = 6500; hs.gain.value = -3.5;
    const ls = c.createBiquadFilter(); ls.type = 'lowshelf'; ls.frequency.value = 110; ls.gain.value = 1.5;
    const glue = c.createDynamicsCompressor(); glue.threshold.value = -20; glue.knee.value = 14; glue.ratio.value = 3.2; glue.attack.value = 0.012; glue.release.value = 0.22;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : this.vol;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.09;
    this.mix.connect(hs); hs.connect(ls); ls.connect(glue); glue.connect(this.master); this.master.connect(lim); lim.connect(c.destination);
    const bus = (v, dest) => { const g = c.createGain(); g.gain.value = v; g.connect(dest || this.mix); return g; };
    this.sfx = bus(1); this.amb = bus(1);
    const engLP = c.createBiquadFilter(); engLP.type = 'lowpass'; engLP.frequency.value = 6800; engLP.Q.value = 0.5; engLP.connect(this.mix); this.eng = bus(1, engLP);
    this.musLP = c.createBiquadFilter(); this.musLP.type = 'lowpass'; this.musLP.frequency.value = 7000; this.musLP.connect(this.mix);
    this.mus = bus(this.musBase, this.musLP);
    this.musDrums = bus(1, this.mus); this.musBass = bus(1, this.mus); this.musPad = bus(1, this.mus); this.musLead = bus(1, this.mus);
    // shared reverb
    this.revIn = c.createGain(); const rhp = c.createBiquadFilter(); rhp.type = 'highpass'; rhp.frequency.value = 220;
    this.conv = c.createConvolver(); this.conv.buffer = this.makeIR(2.0, 2.6);
    const rout = c.createGain(); rout.gain.value = 0.6;
    this.revIn.connect(rhp); rhp.connect(this.conv); this.conv.connect(rout); rout.connect(this.mix);
    // music delay (dotted-8th style echo)
    this.mDelay = c.createDelay(1.2); this.mDelay.delayTime.value = 0.42; const fb = c.createGain(); fb.gain.value = 0.34;
    const dl = c.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2600;
    this.mDelay.connect(dl); dl.connect(fb); fb.connect(this.mDelay); dl.connect(this.mus);
    this.sat = c.createWaveShaper(); this.sat.curve = this.softClip; this.sat.oversample = '2x'; const satG = c.createGain(); satG.gain.value = 0.34; this.sat.connect(satG); satG.connect(this.sfx);
    if (opts.beds !== false) this.startBeds();
    if (opts.beds !== false && !(window.OfflineAudioContext && c instanceof window.OfflineAudioContext)) { this.prewarmEngines(); this.prewarmCrashes(); }
  }
  makeIR(sec, decay) {
    const c = this.ctx, sr = c.sampleRate, n = Math.floor(sr * sec), b = c.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n, a = 0.62 + 0.36 * t;               // progressively darker tail
        lp = lp * a + (Math.random() * 2 - 1) * (1 - a);
        d[i] = lp * Math.pow(1 - t, decay) * (i < sr * 0.012 ? i / (sr * 0.012) : 1) * 3.2;
      }
    }
    return b;
  }
  // the loops for one engine type: built in the background after audio starts, or on first use (a few ms per band)
  engineBand(prof, i, only) {
    this.banks = this.banks || {};
    const bank = this.banks[prof.key] || (this.banks[prof.key] = []);
    const sr = 24000, rpm = prof.idle * Math.pow(prof.max / prof.idle, i / (ENGINE_BANDS - 1)), B = bank[i] || (bank[i] = { rpm, on: null, off: null });
    const make = (load) => { const d = renderEngineLoop(prof, rpm, load, sr, 977 + i * 31 + load * 7 + prof.cyl), b = this.ctx.createBuffer(1, d.length, sr); b.getChannelData(0).set(d); return b; };
    if (!B.on && only !== 'off') B.on = make(1);
    if (!B.off && only !== 'on') B.off = make(0);
  }
  engineBank(prof) {
    for (let i = 0; i < ENGINE_BANDS; i++) this.engineBand(prof, i);
    return this.banks[prof.key];
  }
  // one band per timer tick, commonest vehicles first, so driving never stalls while a sound is being made
  prewarmEngines() {
    const order = ['sport', 'sedan', 'muscle', 'hatch', 'suv', 'sportbike', 'supercar', 'diesel', 'pickup', 'scooter', 'chopper', 'limo', 'tank'], queue = [];
    for (const k of order) for (let i = 0; i < ENGINE_BANDS; i++) queue.push([ENGINE_PROFILES[k], i, 'on'], [ENGINE_PROFILES[k], i, 'off']);
    const next = () => { const job = queue.shift(); if (!job || !this.ctx) return; this.engineBand(job[0], job[1], job[2]); setTimeout(next, 30); };
    setTimeout(next, 100);
  }
  engWave(kind) {
    if (this.waves[kind]) return this.waves[kind];
    const N = 28, re = new Float32Array(N), im = new Float32Array(N);
    for (let n = 1; n < N; n++) {
      let a;
      if (kind === 'smooth') a = 1 / Math.pow(n, 1.35) * (n % 2 === 0 ? 1.15 : 1);
      else if (kind === 'rich') a = 1 / Math.pow(n, 0.82) * (n % 2 === 0 ? 1.45 : 1) * (n > 14 ? 0.5 : 1);
      else if (kind === 'diesel') a = 1 / Math.pow(n, 1.0) * (n % 3 === 0 ? 0.35 : (n % 2 === 0 ? 0.85 : 1.25));
      else a = 1 / Math.pow(n, 0.62) * (n % 2 === 1 ? 1.35 : 0.8) * (n > 18 ? 0.4 : 1);   // whine
      im[n] = a;
    }
    return (this.waves[kind] = this.ctx.createPeriodicWave(re, im));
  }

  /* ---------- small helpers ---------- */
  at(when) { return this.ctx.currentTime + (when || 0); }
  setVolume(v) { this.vol = clamp(v, 0, 1); try { localStorage.setItem('neon_volume', String(this.vol)); } catch (e) { /* ok */ } if (this.master && !this.muted) this.master.gain.setTargetAtTime(this.vol, this.ctx.currentTime, 0.03); }
  pause(p) {
    this.paused = p;
    if (!this.ctx || !this.ctx.suspend) return;
    if (this.bench) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }   // sound test panel keeps audio alive while the game is paused
    if (p) this.ctx.suspend(); else this.ctx.resume();
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.vol, this.ctx.currentTime, 0.02);
    return this.muted;
  }
  atten(dist) { return clamp(1 - dist / 1400, 0, 1); }
  // world position -> gain / pan / low-pass relative to the camera
  spat(x, y) {
    const G = this.g;
    if (x === undefined || !G) return S0;
    const c = G.cam, dx = x - c.x, dy = y - c.y, d = Math.hypot(dx, dy);
    const right = dx * -Math.sin(c.yaw) + dy * Math.cos(c.yaw);
    return { g: Math.pow(clamp(1 - d / 1800, 0, 1), 1.5), pan: clamp(right / (d + 180) * 1.3, -1, 1), lp: 17000 - clamp(d / 1500, 0, 1) * 14500, d };
  }
  spatD(dist) { return dist === undefined ? S0 : { g: Math.pow(clamp(1 - dist / 1800, 0, 1), 1.5), pan: 0, lp: 17000 - clamp(dist / 1500, 0, 1) * 14500, d: dist }; }
  // output chain for a one-shot: gain -> [distance lowpass] -> [pan] -> sfx, with a reverb send
  vox(sp, wet, vol, dest) {
    const c = this.ctx, g = c.createGain(); g.gain.value = vol * sp.g;
    let last = g;
    if (sp.lp < 15000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(600, sp.lp); last.connect(f); last = f; }
    if (this.hasPan && sp.pan) { const p = c.createStereoPanner(); p.pan.value = sp.pan; last.connect(p); last = p; }
    last.connect(dest || this.sfx);
    if (wet > 0) { const s = c.createGain(); s.gain.value = wet; last.connect(s); s.connect(this.revIn); }
    return g;
  }
  track(src, extra) { this.live++; src.onended = () => { this.live--; if (extra) { try { extra.disconnect(); } catch (e) { /* ok */ } } }; }
  busy(n) { return this.live > (n || 90); }
  // pitched oscillator with attack + exponential decay
  note(type, f, t, dur, pk, dest, o) {
    if (this.live > 260) return null;   // hard safety cap on simultaneous voices
    o = o || {};
    const c = this.ctx, os = c.createOscillator(), g = c.createGain();
    os.type = type; os.frequency.setValueAtTime(f, t);
    if (o.f1) os.frequency.exponentialRampToValueAtTime(Math.max(8, o.f1), t + (o.fd || dur));
    if (o.det) os.detune.value = o.det;
    const a = o.a === undefined ? 0.004 : o.a;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.01, dur));
    os.connect(g); g.connect(dest); os.start(t); os.stop(t + dur + 0.03); this.track(os, g);
    return os;
  }
  // filtered noise burst. fl = { type, f, f1, q }
  hit(kind, t, dur, pk, dest, fl, o) {
    if (this.live > 260) return null;
    o = o || {};
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), buf = this.nb[kind || 'white'];
    s.buffer = buf; s.loop = true;
    f.type = fl.type; f.frequency.setValueAtTime(fl.f, t); if (fl.f1) f.frequency.exponentialRampToValueAtTime(Math.max(30, fl.f1), t + dur); f.Q.value = fl.q || 0.7;
    const a = o.a === undefined ? 0.002 : o.a;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.01, dur));
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 3); s.stop(t + dur + 0.04); this.track(s, g);
    return s;
  }
  // legacy primitives (still used by a couple of call sites)
  tone(freq, dur, type, vol, when, toFreq, dest) {
    if (!this.ok || this.busy()) return;
    this.note(type || 'sine', freq, this.at(when), dur, vol, dest || this.sfx, { f1: toFreq });
  }
  noise(dur, vol, filterType, freq, when, q) {
    if (!this.ok || this.busy()) return;
    this.hit('white', this.at(when), dur, vol, this.sfx, { type: filterType || 'lowpass', f: freq || 1000, q: q });
  }
  duck(amt, rel) {
    if (!this.ok) return;
    const now = this.ctx.currentTime;
    this.mus.gain.cancelScheduledValues(now); this.mus.gain.setTargetAtTime(this.musBase * amt, now, 0.012); this.mus.gain.setTargetAtTime(this.musBase, now + 0.2, rel || 0.5);
  }

  /* ---------- weapons ---------- */
  // kind: 'pistol' | 'smg' | 'rifle'. dist (legacy) or world x,y for panning + distance
  gunfire(kind, dist, x, y) {
    if (!this.ok || this.busy(70)) return;
    const sp = x !== undefined ? this.spat(x, y) : this.spatD(dist);
    if (sp.g < 0.02) return;
    const t = this.at(), v = 0.93 + Math.random() * 0.14, close = dist === undefined && x === undefined;
    let P;   // [crackVol, bodyVol, bodyHz, bodyDur, thumpVol, thumpHz, tailVol, wet]
    if (kind === 'smg') P = [0.55, 0.5, 1300, 0.09, 0.45, 190, 0.1, 0.22];
    else if (kind === 'rifle') P = [0.7, 0.7, 800, 0.16, 0.65, 130, 0.25, 0.42];
    else P = [0.75, 0.65, 950, 0.13, 0.6, 160, 0.2, 0.34];
    const vol = (kind === 'smg' ? 0.36 : (kind === 'rifle' ? 0.3 : 0.4)) * (close ? 1 : 0.9), o = this.vox(sp, P[7], vol);
    this.hit('white', t, 0.03, P[0], o, { type: 'highpass', f: 2600 * v, q: 0.6 }, { a: 0.0005 });                              // sharp crack
    this.hit('pink', t, P[3], P[1], o, { type: 'bandpass', f: P[2] * 1.9 * v, f1: P[2] * 0.55 * v, q: 0.9 }, { a: 0.001 });      // body, sweeping down
    this.note('sine', P[5] * 1.3 * v, t, 0.09, P[4], o, { f1: P[5] * 0.4, a: 0.001 });                                           // low thump
    this.hit('brown', t + 0.01, P[3] * 2.2, P[6], o, { type: 'lowpass', f: 700, q: 0.5 }, { a: 0.004 });                         // muzzle tail
  }
  // pulse weapon launch (EMP) and its detonation
  emp() {
    if (!this.ok) return;
    const t = this.at(), o = this.vox(S0, 0.3, 0.5);
    this.note('sine', 90, t, 0.2, 0.7, o, { f1: 40, a: 0.002 });
    this.note('sawtooth', 380, t, 0.28, 0.12, this.lpOut(o, 2400), { f1: 2000, a: 0.02 });
    this.hit('white', t + 0.03, 0.1, 0.12, o, { type: 'highpass', f: 5000 }, { a: 0.004 });
  }
  empBlast(x, y) {
    if (!this.ok || this.busy(70)) return;
    const sp = this.spat(x, y), t = this.at(), o = this.vox(sp, 0.35, 0.4);
    const am = this.ctx.createGain(); am.gain.value = 0.5; am.connect(o);
    const lfo = this.ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 38; const lg = this.ctx.createGain(); lg.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain); lfo.start(t); lfo.stop(t + 0.7); this.track(lfo, lg);
    this.hit('white', t, 0.55, 0.5, am, { type: 'bandpass', f: 5200, f1: 1200, q: 0.8 }, { a: 0.003 });
    this.note('sawtooth', 1300, t, 0.6, 0.18, this.lpOut(o, 2600), { f1: 55, a: 0.003 });
    this.note('sine', 70, t, 0.35, 0.6, o, { f1: 32 });
  }
  lpOut(dest, f) { const l = this.ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = f; l.connect(dest); return l; }
  throwSfx() { if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.12, 0.35); this.hit('pink', t, 0.18, 0.5, o, { type: 'bandpass', f: 500, f1: 1800, q: 1.1 }, { a: 0.03 }); this.note('triangle', 330, t, 0.1, 0.18, o, { f1: 520 }); }
  swing() { if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.1, 1.0); this.hit('pink', t, 0.16, 0.55, o, { type: 'bandpass', f: 700, f1: 3200, q: 1.3 }, { a: 0.045 }); }

  // x, y optional (world); dist legacy (distance from camera)
  explosion(dist, x, y) {
    if (!this.ok || this.busy(80)) return;
    const sp = x !== undefined ? this.spat(x, y) : this.spatD(dist === undefined ? 0 : dist * 0.7);
    if (sp.g < 0.02) return;
    const t = this.at() + Math.min(0.25, (sp.d || 0) / 7000), o = this.vox(sp, 0.55, 0.46);
    this.hit('white', t, 0.05, 0.9, o, { type: 'highpass', f: 1400 }, { a: 0.0008 });                                      // initial crack
    this.note('sine', 95, t, 1.5, 1.0, this.satOut(sp), { f1: 24, fd: 1.1, a: 0.004 });                                    // sub boom (soft-clipped)
    this.note('sine', 150, t, 0.5, 0.6, o, { f1: 45, a: 0.002 });
    this.hit('brown', t, 2.0, 1.0, o, { type: 'lowpass', f: 2200, f1: 110, q: 0.6 }, { a: 0.01 });                         // rumble
    this.hit('pink', t, 0.7, 0.55, o, { type: 'bandpass', f: 1500, f1: 300, q: 0.8 }, { a: 0.004 });                       // blast body
    const n = 14 + (Math.random() * 8 | 0);                                                                                // falling debris
    for (let i = 0; i < n; i++) { const dt = 0.12 + Math.random() * 1.3; this.hit('white', t + dt, 0.012 + Math.random() * 0.02, 0.22 * (1 - dt / 1.6), o, { type: 'bandpass', f: 1200 + Math.random() * 4500, q: 2 }, { a: 0.001 }); }
    if (sp.g > 0.3) this.duck(0.35, 0.8);
  }
  satOut(sp) { const g = this.ctx.createGain(); g.gain.value = 1.9 * sp.g; g.connect(this.sat); return g; }   // drive the sub through the soft clipper
  thunder() {
    if (!this.ok) return;
    const t = this.at(), sp = { g: 1, pan: Math.random() * 1.2 - 0.6, lp: 6000, d: 0 }, o = this.vox(sp, 0.7, 0.55, this.amb);
    this.hit('pink', t, 0.28, 0.5, o, { type: 'bandpass', f: 1400, f1: 400, q: 0.7 }, { a: 0.002 });                       // crack
    const s = this.ctx.createBufferSource(); s.buffer = this.nb.brown; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(90, t + 4.2); f.Q.value = 0.5;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1.0, t + 0.12);
    let tt = t + 0.12; const rolls = 5 + (Math.random() * 4 | 0);
    for (let i = 0; i < rolls; i++) { tt += 0.25 + Math.random() * 0.5; g.gain.linearRampToValueAtTime((0.4 + Math.random() * 0.6) * (1 - (tt - t) / 4.6), tt); }
    g.gain.linearRampToValueAtTime(0.0001, t + 4.6);
    s.connect(f); f.connect(g); g.connect(o); s.start(t, Math.random() * 2); s.stop(t + 4.7); this.track(s, g);
    this.note('sine', 52, t, 2.4, 0.5, o, { f1: 28, a: 0.15 });
  }

  /* ---------- crashes / world ---------- */
  crashBuf(data) { const b = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate); b.getChannelData(0).set(data); return b; }
  crashBank(tier, kind, i) {
    const key = tier + kind, B = this.crashB || (this.crashB = {}), bank = B[key] || (B[key] = []);
    return bank[i] || (bank[i] = this.crashBuf(synthCrash(this.ctx.sampleRate, tier, kind, 11 + i * 7 + tier.length * 101 + kind.length * 1009)));
  }
  scrapeBuf() { return this.scrB || (this.scrB = this.crashBuf(synthScrape(this.ctx.sampleRate, 5))); }
  prewarmCrashes() {
    const queue = [() => this.scrapeBuf()];
    for (let i = 0; i < 3; i++) for (const tier of ['bump', 'crash', 'smash']) for (const kind of ['wall', 'car']) queue.push(() => this.crashBank(tier, kind, i));
    for (let i = 0; i < 3; i++) for (const tier of ['pole', 'wood', 'light']) queue.push(() => this.crashBank(tier, 'wall', i));
    const next = () => { const job = queue.shift(); if (!job || !this.ctx) return; job(); setTimeout(next, 45); };
    setTimeout(next, 400);
  }
  // mag 0..1 (how hard), world position, kind 'wall' | 'car'. A light tap, a crunch and a full smash are different sounds.
  impact(mag, x, y, kind) {
    if (!this.ok || this.busy(90)) return;
    mag = clamp(mag, 0.03, 1);
    const sp = this.spat(x, y); if (sp.g < 0.03) return;
    const tier = mag < 0.2 ? 'bump' : mag < 0.55 ? 'crash' : 'smash', now = this.ctx.currentTime;
    if (now - this.lastCrash < (tier === 'bump' ? 0.18 : 0.09) && mag <= (this.lastMag || 0) * 1.35) return;   // one crash, not a machine gun
    this.lastCrash = now; this.lastMag = mag;
    const level = tier === 'bump' ? 0.17 + mag * 1.5 : tier === 'crash' ? 0.44 + mag * 0.66 : 0.7 + mag * 0.48;
    this.crashN = ((this.crashN || 0) + 1) % 3;
    const o = this.vox(sp, 0.02 + mag * 0.04, level), s = this.ctx.createBufferSource();
    s.buffer = this.crashBank(tier, kind === 'car' ? 'car' : 'wall', this.crashN);
    s.playbackRate.value = 0.9 + Math.random() * 0.2;
    s.connect(o); s.start(this.at()); this.track(s, o);
    if (mag > 0.6 && sp.g > 0.3) this.duck(0.55, 0.4);
  }
  // a street object giving way: 'pole' bonks, 'wood' cracks, 'light' clatters
  prop(kind, mag, x, y) {
    if (!this.ok || this.busy(90)) return;
    const sp = this.spat(x, y); if (sp.g < 0.03) return;
    const now = this.ctx.currentTime; if (now - (this.lastProp || 0) < 0.05) return;
    this.lastProp = now; this.propN = ((this.propN || 0) + 1) % 3;
    const light = kind === 'light', o = this.vox(sp, 0.04, light ? 0.34 + mag * 0.4 : 0.54 + mag * 0.55), s = this.ctx.createBufferSource();
    s.buffer = this.crashBank(light ? 'light' : kind, 'wall', this.propN);
    s.playbackRate.value = 0.9 + Math.random() * 0.2;
    s.connect(o); s.start(this.at()); this.track(s, o);
  }
  hydrant(x, y) {   // water under pressure
    if (!this.ok) return;
    const sp = this.spat(x, y); if (sp.g < 0.03) return;
    this.hit('white', this.at(), 4.5, 0.3, this.vox(sp, 0.1, 1), { type: 'bandpass', f: 2600, f1: 1700, q: 0.5 }, { a: 0.12 });
  }
  // the grinding loop: level 0..1, called every frame while you drive
  scrape(level) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    if (level > 0.02) {
      if (!this.scr) {
        const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); g.gain.value = 0;
        s.buffer = this.scrapeBuf(); s.loop = true; s.connect(g); g.connect(this.sfx); s.start(t, Math.random()); this.scr = { s, g };
      }
      this.scr.g.gain.setTargetAtTime(0.1 + level * 0.42, t, 0.025);
      this.scr.s.playbackRate.setTargetAtTime(0.7 + level * 0.55, t, 0.05);
      this.scr.until = t + 0.6;
    } else if (this.scr) {
      this.scr.g.gain.setTargetAtTime(0, t, 0.05);
      if (t > this.scr.until) { this.scr.s.stop(); this.scr.g.disconnect(); this.scr = null; }
    }
  }
  land(mag, x, y) {
    if (!this.ok) return;
    const sp = this.spat(x, y), t = this.at(), o = this.vox(sp, 0.2, 0.4);
    this.note('sine', 95, t, 0.28, 0.9 * clamp(mag, 0.3, 1), o, { f1: 38 });
    this.hit('pink', t, 0.22, 0.5 * clamp(mag, 0.3, 1), o, { type: 'lowpass', f: 900, f1: 200, q: 0.7 }, { a: 0.002 });
    this.note('sawtooth', 160, t + 0.04, 0.35, 0.05, this.lpOut(o, 700), { f1: 90 });                                       // suspension groan
  }
  door(x, y) {
    if (!this.ok) return;
    const sp = x === undefined ? S0 : this.spat(x, y), t = this.at(), o = this.vox(sp, 0.18, 0.35);
    this.note('sine', 120, t, 0.12, 0.8, o, { f1: 55, a: 0.002 });
    this.hit('pink', t, 0.09, 0.6, o, { type: 'lowpass', f: 900, q: 0.6 }, { a: 0.002 });
    this.hit('white', t + 0.07, 0.015, 0.22, o, { type: 'highpass', f: 3200 }, { a: 0.0005 });                              // latch
  }
  thud(x, y) {   // body / generic soft hit
    if (!this.ok) return;
    const sp = this.spat(x, y), t = this.at(), o = this.vox(sp, 0.03, 0.9);
    this.hit('pink', t, 0.13, 0.8, o, { type: 'lowpass', f: 320 }, { a: 0.002 });
    this.hit('pink', t, 0.05, 0.35, o, { type: 'bandpass', f: 430, q: 0.6 }, { a: 0.001 });
  }
  tireBurst(x, y) { if (!this.ok) return; const sp = this.spat(x, y), t = this.at(), o = this.vox(sp, 0.2, 0.4); this.hit('white', t, 0.03, 0.8, o, { type: 'highpass', f: 2000 }, { a: 0.0005 }); this.hit('pink', t, 0.35, 0.5, o, { type: 'bandpass', f: 4200, f1: 900, q: 0.8 }, { a: 0.003 }); this.note('sine', 90, t, 0.12, 0.6, o, { f1: 45 }); }
  bark(x, y) {
    if (!this.ok) return;
    const sp = this.spat(x, y); if (sp.g < 0.04) return; const t = this.at(), o = this.vox(sp, 0.18, 0.5), f = 260 + Math.random() * 90;
    for (let k = 0; k < 2; k++) { const tk = t + k * 0.19, os = this.note('sawtooth', f * 1.3, tk, 0.13, 0.5, this.formant(o, 700, 1300), { f1: f * 0.75, a: 0.008 }); }
  }
  formant(dest, f1, f2) {   // two parallel band-pass formants -> dest ; returns the input node
    const c = this.ctx, inp = c.createGain();
    for (const [f, q, g] of [[f1, 5, 1], [f2, 7, 0.6]]) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const gg = c.createGain(); gg.gain.value = g; inp.connect(b); b.connect(gg); gg.connect(dest); }
    return inp;
  }
  footstep(speed, wetGround) {
    if (!this.ok || this.busy(100)) return;
    this.stepSide = -this.stepSide;
    const sp = { g: 1, pan: this.stepSide * 0.12, lp: 20000 }, t = this.at(), o = this.vox(sp, 0.08, 0.2 + clamp(speed, 0, 1) * 0.28), v = 0.9 + Math.random() * 0.2;
    this.hit('pink', t, 0.055, 0.8, o, { type: 'bandpass', f: 520 * v, f1: 260, q: 0.9 }, { a: 0.002 });
    this.note('sine', 85 * v, t, 0.06, 0.35, o, { f1: 48 });
    if (wetGround > 0.25) this.hit('white', t + 0.005, 0.07, 0.25 * wetGround, o, { type: 'highpass', f: 2600 }, { a: 0.003 });
  }
  bird(x, y) {   // short chirp phrase for daytime ambience
    if (!this.ok) return; const sp = x === undefined ? S0 : this.spat(x, y); if (sp.g < 0.03) return;
    const t = this.at(), o = this.vox(sp, 0.3, 0.2, this.amb), base = 2500 + Math.random() * 2200, n = 2 + ((Math.random() * 4) | 0), gap = 0.075 + Math.random() * 0.04;
    for (let i = 0; i < n; i++) {
      const ti = t + i * gap, f = base * (1 + 0.1 * Math.sin(i * 1.9 + Math.random()));
      this.note('sine', f, ti, 0.055, 0.5, o, { f1: f * (1.12 + Math.random() * 0.4), a: 0.004 });
      this.note('sine', f * 2.01, ti, 0.04, 0.07, o, { f1: f * 2.4, a: 0.004 });
    }
  }
  honk(x, y, far) {
    if (!this.ok) return;
    const sp = x === undefined ? S0 : this.spat(x, y), t = this.at(), o = this.vox(sp, far ? 0.4 : 0.15, far ? 0.4 : 0.55, this.sfx), d = this.lpOut(o, 2400), f = 400 + Math.random() * 40;
    for (const r of [1, 1.26]) this.note('sawtooth', f * r, t, 0.34, 0.2, d, { a: 0.012, det: (Math.random() - 0.5) * 12 });
  }
  dash() { if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.14, 0.9); this.hit('pink', t, 0.26, 0.6, o, { type: 'bandpass', f: 500, f1: 3400, q: 1.0 }, { a: 0.05 }); this.note('sine', 700, t, 0.2, 0.06, o, { f1: 200 }); }

  /* ---------- UI + stingers ---------- */
  click(f) {
    if (!this.ok || this.busy(110)) return;
    const t = this.at(), fr = clamp(f || 880, 420, 1900), o = this.vox(S0, 0.06, 0.28);
    this.note('triangle', fr, t, 0.07, 0.5, o, { a: 0.002 });
    this.note('sine', fr * 2, t, 0.045, 0.16, o, { a: 0.002 });
  }
  bell(f, t, vol, dest) {   // inharmonic partials = bell / coin
    for (const [r, g, d] of [[1, 1, 0.5], [2.76, 0.45, 0.32], [5.4, 0.22, 0.18], [8.93, 0.1, 0.1]]) this.note('sine', f * r, t, d, vol * g, dest, { a: 0.001 });
  }
  cash() {   // money: a soft double flick, no ringing notes
    if (!this.ok) return;
    const t = this.at(), o = this.vox(S0, 0.04, 0.5);
    this.hit('pink', t, 0.05, 0.3, o, { type: 'bandpass', f: 1300, q: 0.7 }, { a: 0.004 });
    this.hit('pink', t + 0.075, 0.08, 0.4, o, { type: 'bandpass', f: 1800, q: 0.7 }, { a: 0.006 });
  }
  // a stunt point: one short puff of air
  tick(vol) {
    if (!this.ok || this.busy()) return;
    this.hit('pink', this.at(), 0.05, vol || 0.2, this.sfx, { type: 'bandpass', f: 900, q: 0.8 }, { a: 0.004 });
  }
  pluck(f, t, dur, vol, o) {
    o = o || {};
    const c = this.ctx, dest = o.dest || this.musLead, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = o.q || 3;
    const cut = o.cut || 1800; lp.frequency.setValueAtTime(cut * 4, t); lp.frequency.exponentialRampToValueAtTime(cut * 0.5, t + dur * 0.9);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    lp.connect(g); g.connect(dest);
    if (o.wet) { const s = c.createGain(); s.gain.value = o.wet; g.connect(s); s.connect(o.delay ? this.mDelay : this.revIn); }
    for (const [type, det, m] of [['sawtooth', -7, 1], ['sawtooth', 7, 1], ['square', 0, 0.5]]) {
      const os = c.createOscillator(), og = c.createGain(); os.type = type; os.frequency.value = f; os.detune.value = det; og.gain.value = m * 0.5; os.connect(og); og.connect(lp); os.start(t); os.stop(t + dur + 0.05); this.track(os, og);
    }
  }
  missionStart() { if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.4, 0.55); [57, 60, 64, 69].forEach((m, i) => this.pluck(MIDI(m), t + i * 0.09, 0.5, 0.18, { dest: o, cut: 2200, wet: 0.3 })); this.note('sine', 55, t, 0.6, 0.35, o, { f1: 45, a: 0.02 }); }
  missionComplete() {
    if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.5, 0.55);
    [60, 64, 67, 72, 76].forEach((m, i) => this.pluck(MIDI(m), t + i * 0.1, 0.9, 0.2, { dest: o, cut: 2600, wet: 0.4 }));
    for (const m of [48, 55, 60, 64]) this.note('sawtooth', MIDI(m), t + 0.3, 1.5, 0.05, this.lpOut(o, 900), { a: 0.25, det: (Math.random() - 0.5) * 14 });
  }
  missionFail() {
    if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.45, 0.5);
    [[64, 0], [58, 0.28]].forEach(([m, d]) => { this.note('sawtooth', MIDI(m), t + d, 0.9, 0.16, this.lpOut(o, 1200), { f1: MIDI(m) * 0.94, a: 0.01 }); this.note('sawtooth', MIDI(m) * 1.007, t + d, 0.9, 0.12, this.lpOut(o, 1200), { f1: MIDI(m) * 0.94, a: 0.01 }); });
    this.note('sine', 52, t, 1.3, 0.6, o, { f1: 38, a: 0.02 });
  }
  phone() { if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.25, 0.3); for (const [f, d] of [[880, 0], [1175, 0.13], [880, 0.46], [1175, 0.59]]) this.note('sine', f, t + d, 0.11, 0.3, o, { a: 0.004 }); }
  checkpoint() { if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.25, 0.3); this.note('sine', 1320, t, 0.25, 0.5, o, { a: 0.002 }); this.note('sine', 1980, t + 0.07, 0.3, 0.4, o, { a: 0.002 }); }
  wanted(n) {
    if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.25, 0.5);
    this.hit('white', t, 0.12, 0.35, o, { type: 'bandpass', f: 1700, q: 3 }, { a: 0.004 });                              // radio squelch
    for (let i = 0; i < Math.min(3, 1 + (n >> 1)); i++) { this.note('square', 1000, t + 0.14 + i * 0.16, 0.1, 0.12, this.lpOut(o, 3000), { a: 0.003 }); this.note('square', 760, t + 0.22 + i * 0.16, 0.08, 0.1, this.lpOut(o, 3000), { a: 0.003 }); }
    this.note('sine', 70, t, 0.4, 0.5, o, { f1: 45 });
  }
  wantedLost() { if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.4, 0.6); [67, 72, 79].forEach((m, i) => this.note('sine', MIDI(m), t + i * 0.11, 0.55, 0.3, o, { a: 0.004 })); }
  wasted() {
    if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.8, 0.5);
    this.note('sine', 70, t, 2.4, 0.9, o, { f1: 28, a: 0.01 });
    for (const m of [40, 47, 52]) this.note('sawtooth', MIDI(m), t, 2.6, 0.1, this.lpOut(o, 500), { f1: MIDI(m) * 0.8, a: 0.05, det: (Math.random() - 0.5) * 20 });
    this.hit('brown', t, 2.4, 0.5, o, { type: 'lowpass', f: 900, f1: 80 }, { a: 0.02 });
  }
  heal() { if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.3, 0.5); [72, 76, 79].forEach((m, i) => this.note('triangle', MIDI(m), t + i * 0.07, 0.3, 0.3, o, { a: 0.003 })); }

  /* ---------- continuous beds + vehicles ---------- */
  startBeds() {
    const c = this.ctx, t = c.currentTime, loop = (kind, dest, off) => { const s = c.createBufferSource(); s.buffer = this.nb[kind]; s.loop = true; s.connect(dest); s.start(t, off === undefined ? Math.random() * 3 : off); return s; };
    const flt = (type, f, q, dest) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; if (dest) b.connect(dest); return b; };
    const gn = (v, dest) => { const g = c.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; };
    const pn = (p, dest) => { if (!this.hasPan) { return dest; } const n = c.createStereoPanner(); n.pan.value = p; n.connect(dest); return n; };
    // rain: two decorrelated pink layers, panned wide
    this.rainG = gn(0, this.amb);
    for (const p of [-0.55, 0.55]) { const g = gn(1, this.rainG), lp = flt('lowpass', 8200, 0.5, null), hp = flt('highpass', 800, 0.5, lp); lp.connect(pn(p, g)); loop('pink', hp); }
    // city: low brown rumble + a very faint neon-sign hum
    this.cityG = gn(0.05, this.amb); loop('brown', flt('lowpass', 150, 0.5, this.cityG));
    const hum = this.humG = gn(0.0045, this.amb); for (const f of [100, 200, 300]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(hum); o.start(t); }
    // tyres: screech (two narrow bands of noise, wobbling), road roar, wind
    this.sqG = gn(0, this.eng);
    this.sqF = flt('bandpass', 820, 7, gn(1.3, this.sqG)); loop('pink', this.sqF);
    this.sqF2 = flt('bandpass', 1260, 9, gn(0.7, this.sqG)); loop('pink', this.sqF2);
    const sl = c.createOscillator(); sl.frequency.value = 7; const slg = gn(34, this.sqF.frequency); sl.connect(slg); sl.start(t);
    this.roadG = gn(0, this.eng); loop('pink', flt('lowpass', 420, 0.5, this.roadG));
    this.hissG = gn(0, this.eng); loop('pink', flt('bandpass', 2000, 0.6, this.hissG));
    this.windG = gn(0, this.eng); this.windF = flt('bandpass', 700, 0.5, this.windG); loop('pink', this.windF);
    // police siren (smooth wail / yelp) + helicopter
    this.sirG = gn(0, null); this.sirLP = flt('lowpass', 2300, 0.7, null); this.sirHP = flt('highpass', 380, 0.7, null);
    this.sirO = c.createOscillator(); this.sirO.setPeriodicWave(this.engWave('whine')); this.sirO.frequency.value = 900;
    this.sirLfo = c.createOscillator(); this.sirLfo.frequency.value = 0.33; this.sirLfg = gn(340, this.sirO.frequency); this.sirLfo.connect(this.sirLfg);
    this.sirO.connect(this.sirHP); this.sirHP.connect(this.sirLP); this.sirLP.connect(this.sirG);
    this.sirPan = this.hasPan ? c.createStereoPanner() : null; if (this.sirPan) { this.sirG.connect(this.sirPan); this.sirPan.connect(this.sfx); } else this.sirG.connect(this.sfx);
    this.sirO.start(t); this.sirLfo.start(t);
    this.heliG = gn(0, null); this.heliPan = this.hasPan ? c.createStereoPanner() : null; if (this.heliPan) { this.heliG.connect(this.heliPan); this.heliPan.connect(this.sfx); } else this.heliG.connect(this.sfx);
    const hn = c.createBufferSource(); hn.buffer = this.nb.pink; hn.loop = true; const hbp = flt('bandpass', 170, 1.0, null); const ham = gn(0.45, this.heliG);
    hn.connect(hbp); hbp.connect(ham); hn.start(t); this.heliLfo = c.createOscillator(); this.heliLfo.frequency.value = 11; this.heliLg = gn(0.45, ham.gain); this.heliLfo.connect(this.heliLg); this.heliLfo.start(t);
    const ht = c.createOscillator(); ht.type = 'sine'; ht.frequency.value = 44; const htg = gn(0.55, this.heliG); ht.connect(htg); ht.start(t);
    // nitro (player vehicle only): a low rushing roar
    this.nitroG = gn(0, this.eng); loop('pink', flt('lowpass', 1100, 0.6, this.nitroG));
    this.nextStep = c.currentTime + 0.1;
  }
  dopplerCents(v, cam, sp) {   // closing speed (game units / s) -> cents shift
    const dx = v.x - cam.x, dy = v.y - cam.y, d = Math.hypot(dx, dy) || 1;
    const rv = ((v.vx - (cam.vx || 0)) * dx + (v.vy - (cam.vy || 0)) * dy) / d / 14.6;   // m/s, + = receding
    return clamp(-1200 * Math.log2(1 + rv / 343), -380, 380);
  }
  // gear model -> rpm in [idle, max]. `st` keeps the current gear: upshifts are paced (one per 0.5 s) so the
  // fast-accelerating cars don't scream through five gears in a second; flat out in a low gear hits the rev limiter.
  rpmFor(v, prof, thr, st, dt) {
    const maxS = v.spec.maxSpeed, sp = Math.abs(v.forwardSpeed !== undefined ? v.forwardSpeed : v.speed), top = [0.17, 0.32, 0.5, 0.72, 1.0];
    let want = 0; while (want < 4 && sp > top[want] * maxS * 0.985) want++;
    st = st || { gear: want, hold: 0 };
    st.hold = Math.max(0, st.hold - (dt || 0)); let shifted = 0;
    if (want > st.gear) { if (st.hold <= 0) { st.gear++; st.hold = 0.5; shifted = 1; } }
    else if (want < st.gear) { st.gear = want; st.hold = 0.15; shifted = -1; }
    const gear = st.gear, lo = gear === 0 ? 0 : top[gear - 1] * maxS * 0.62, hi = top[gear] * maxS * 0.985;
    const inG = clamp((sp - lo) / Math.max(1, hi - lo), 0, 1.4);
    let rn = gear === 0 ? 0.1 + 0.9 * Math.pow(Math.min(inG, 1.1), 0.9) : 0.34 + 0.66 * Math.pow(Math.min(inG, 1.1), 0.85);
    if (sp < 18) rn = 0.04 + thr * 0.42;                     // idle / revving in neutral
    else if (gear === 0) rn = Math.max(rn, 0.12 + thr * 0.25);
    rn = clamp(rn + thr * 0.05, 0, 1.12);
    const limiter = rn > 0.99 && thr > 0.5;
    rn = Math.min(rn, 1);
    return { gear: gear + 1, rpm: prof.idle + (prof.max - prof.idle) * rn, rn, shifted, limiter };
  }
  update(dt, g) {
    if (!this.ok || this.paused) return;
    this.g = g;
    const c = this.ctx, now = c.currentTime, pv = g.player && g.player.inVehicle, cam = g.cam, rain = g.weather ? g.weather.rain : 0;
    const playing = g.state === 'playing' && pv && !pv.destroyed, attract = g.state === 'attract' && g.attractCar;
    const sv = playing ? pv : (attract ? g.attractCar : null);
    if (this.beds === false) return;
    this.scrape(playing && pv.scrapeAt !== undefined && g.time - pv.scrapeAt < 0.1 ? pv.scrape : 0);
    // ----- player / attract engine
    if (sv) {
      const prof = engineProfile(sv.spec);
      if (!this.plr || this.plr.v !== sv) {
        if (this.plr) this.plr.voice.stop(0.2);
        this.plr = { v: sv, voice: new EngineVoice(this, prof, false), st: { gear: 0, hold: 0 } }; this.shiftT = 0;
      }
      const thr = sv.throttle || 0, m = this.rpmFor(sv, prof, thr, this.plr.st, dt), V = this.plr.voice;
      if (m.shifted) { this.shiftT = 0.14; if (m.shifted > 0 && thr > 0.6 && prof.max > 5000 && Math.random() < 0.55) this.pop(sv); }
      this.shiftT = Math.max(0, this.shiftT - dt);
      const dip = this.shiftT > 0 ? 0.78 : 1, offThr = thr < 0.05;
      const target = m.rpm * dip * (m.limiter && Math.floor(now * 14) % 2 ? 0.94 : 1), k = target > V.rpm ? 9 : (offThr ? 3.2 : 5.5);
      const rpm = V.rpm + (target - V.rpm) * (1 - Math.exp(-dt * k));
      V.set(rpm, this.shiftT > 0 ? thr * 0.3 : thr, playing ? 0.042 : 0.02, undefined, 0.05);
      if (playing) {
        sv.gear = m.gear;
        // lift-off burble on V8 / sport engines
        if (this.prevThr > 0.7 && thr < 0.2 && m.rn > 0.55 && (prof.lope || prof.cyl >= 6) && Math.random() < 0.6) this.pop(sv);
        // nitro
        const nit = !!(sv.nitroActive && sv.nitro > 0 && thr > 0);
        this.nitroG.gain.setTargetAtTime(nit ? 0.16 : 0, now, nit ? 0.08 : 0.22);
        if (this.prevNitro && !nit) this.blowOff();
        this.prevNitro = nit;
        this.prevThr = thr;
      }
    } else {
      if (this.plr) { this.plr.voice.stop(0.3); this.plr = null; }
      this.nitroG.gain.setTargetAtTime(0, now, 0.1); this.prevNitro = false;
    }
    // ----- tyres / road / wind
    const spd = sv ? sv.speed : 0, wet = clamp(rain * 1.2, 0, 1);
    let sq = 0; if (sv && sv.isDrifting) sq = clamp(Math.abs(sv.lateralSpeed) / 340, 0, 1) * 0.12;
    else if (sv && sv.driftBlend > 0.2) sq = sv.driftBlend * 0.05;
    this.sqG.gain.setTargetAtTime(sq * (playing ? 1 : 0.4), now, 0.05);
    { const slide = clamp(Math.abs(sv ? sv.lateralSpeed : 0) / 380, 0, 1); this.sqF.frequency.setTargetAtTime(760 + slide * 220, now, 0.1); this.sqF2.frequency.setTargetAtTime(1180 + slide * 300, now, 0.1); }
    this.roadG.gain.setTargetAtTime(playing ? Math.pow(clamp(spd / 700, 0, 1), 1.2) * 0.06 : 0, now, 0.15);
    this.hissG.gain.setTargetAtTime(playing ? clamp(spd / 600, 0, 1) * wet * 0.045 : 0, now, 0.2);
    this.windG.gain.setTargetAtTime(playing ? Math.pow(clamp(spd / 800, 0, 1), 2) * 0.065 : 0, now, 0.2);
    this.windF.frequency.setTargetAtTime(500 + clamp(spd / 800, 0, 1) * 1100, now, 0.2);
    // ----- rain + city + drops
    this.rainG.gain.setTargetAtTime(rain * 0.05, now, 0.6);
    this.cityG.gain.setTargetAtTime(0.045 + Math.min(1, g.vehicles.length / 40) * 0.02, now, 1);
    this.rainAcc += dt * rain * 14;
    if (this.live > 120) this.rainAcc = 0;
    while (this.rainAcc >= 1) { this.rainAcc -= 1; const tt = now + Math.random() * 0.1, o = this.vox({ g: 1, pan: Math.random() * 2 - 1, lp: 20000 }, 0, 0.1 + Math.random() * 0.1, this.amb); this.hit('white', tt, 0.008 + Math.random() * 0.012, 0.9, o, { type: 'bandpass', f: 2600 + Math.random() * 5000, q: 3 }, { a: 0.0008 }); }
    // ----- footsteps (on foot)
    const pl = g.player;
    if (g.state === 'playing' && !pv && pl && !pl.dead && !pl.swimming) {
      const sp = Math.hypot(pl.vx, pl.vy);
      if (sp > 40 && pl.tuckT <= 0 && pl.dashT <= 0) { this.stepAcc += dt * (sp / 62); if (this.stepAcc >= 1) { this.stepAcc -= 1; this.footstep(clamp(sp / 330, 0, 1), rain); } } else this.stepAcc = Math.min(this.stepAcc, 0.5);
    }
    // ----- traffic engines (nearest few) with distance, pan and doppler
    this.trafficT -= dt;
    if (this.trafficT <= 0) {
      this.trafficT = 0.12;
      const maxN = 4, cand = [];
      for (const v of g.vehicles) {
        if (v === pv || v === (sv || null) || v.destroyed || v.sunk || v.driver === null) continue;
        const d = Math.hypot(v.x - cam.x, v.y - cam.y); if (d < 1500) cand.push([d, v]);
      }
      cand.sort((a, b) => a[0] - b[0]);
      const keep = new Set();
      for (let i = 0; i < Math.min(maxN, cand.length); i++) {
        const v = cand[i][1]; keep.add(v.id);
        let e = this.traffic.get(v.id);
        if (!e) { e = { voice: new EngineVoice(this, engineProfile(v.spec), true), v, st: { gear: 0, hold: 0 } }; this.traffic.set(v.id, e); }
        const prof = e.voice.prof, thr = v.throttle || 0, m = this.rpmFor(v, prof, thr, e.st, 0.12), sp = this.spat(v.x, v.y);
        const target = m.rpm, V = e.voice, rpm = V.rpm + (target - V.rpm) * (1 - Math.exp(-0.12 * (target > V.rpm ? 9 : 4)));
        V.set(rpm, thr, 0.03 * sp.g, undefined, 0.06); V.space(sp, this.dopplerCents(v, { x: cam.x, y: cam.y, vx: pl ? pl.vx : 0, vy: pl ? pl.vy : 0 }, sp));
      }
      for (const [id, e] of this.traffic) if (!keep.has(id)) { e.voice.stop(0.25); this.traffic.delete(id); }
    }
    // ----- police siren (nearest) + helicopter
    let nv = null, nd = Infinity;
    for (const v of g.vehicles) if (v.isPolice && !v.destroyed && v.sirenOn) { const d = Math.hypot(v.x - cam.x, v.y - cam.y); if (d < nd) { nd = d; nv = v; } }
    if (nv && nd < 1700) {
      const sp = this.spat(nv.x, nv.y), hot = g.police.losActive && g.police.wantedLevel >= 3;
      this.sirG.gain.setTargetAtTime(0.16 * sp.g, now, 0.08); this.sirLP.frequency.setTargetAtTime(Math.max(900, sp.lp * 0.14 + 700), now, 0.1);
      if (this.sirPan) this.sirPan.pan.setTargetAtTime(sp.pan, now, 0.1);
      this.sirLfo.frequency.setTargetAtTime(hot ? 2.9 : 0.33, now, 0.3); this.sirLfg.gain.setTargetAtTime(hot ? 220 : 340, now, 0.3);
      this.sirO.detune.setTargetAtTime(this.dopplerCents(nv, { x: cam.x, y: cam.y, vx: pl ? pl.vx : 0, vy: pl ? pl.vy : 0 }, sp), now, 0.1);
    } else this.sirG.gain.setTargetAtTime(0, now, 0.15);
    const h = g.police ? g.police.heli : null;
    if (h && h.hp > 0) { const sp = this.spat(h.x, h.y), near = clamp(1 - Math.hypot(h.x - cam.x, h.y - cam.y) / 2600, 0, 1); this.heliG.gain.setTargetAtTime(0.17 * Math.pow(near, 1.2), now, 0.2); if (this.heliPan) this.heliPan.pan.setTargetAtTime(sp.pan, now, 0.2); this.heliLfo.frequency.setTargetAtTime(h.disabled > 0 ? 6 : 11, now, 0.3); }
    else this.heliG.gain.setTargetAtTime(0, now, 0.4);
    // ----- daytime: birds, no neon hum
    const day = g.tod ? g.tod.day : 0;
    this.humG.gain.setTargetAtTime(0.0045 * (1 - day), now, 1.2);
    this.birdT = (this.birdT === undefined ? 2 : this.birdT) - dt;
    if (this.birdT <= 0 && day > 0.45 && rain < 0.25 && g.state === 'playing') {
      this.birdT = 1.6 + Math.random() * 5.5;
      const a = Math.random() * 6.283, d = 140 + Math.random() * 600; this.bird(cam.x + Math.cos(a) * d, cam.y + Math.sin(a) * d);
      if (Math.random() < 0.4) setTimeout(() => this.bird(cam.x + Math.cos(a + 1) * (d + 80), cam.y + Math.sin(a + 1) * (d + 80)), 250 + Math.random() * 500);
    }
    // ----- distant city life
    this.ambT -= dt;
    if (this.ambT <= 0 && g.state === 'playing') {
      this.ambT = 9 + Math.random() * 16;
      const a = Math.random() * 6.283, d = 900 + Math.random() * 700, x = cam.x + Math.cos(a) * d, y = cam.y + Math.sin(a) * d;
      if (Math.random() < 0.7) this.honk(x, y, true); else this.bark(x, y);
    }
    // ----- radio (only while driving)
    this.musLP.frequency.setTargetAtTime(pv ? 7000 : 1800, now, 0.2);
    if (this.demoRadioOn) { /* bench drives the radio */ } else if (playing) this.runRadio(g, now); else this.nextStep = Math.max(this.nextStep, now + 0.05);
    if (!playing && this.station === 2 && !this.demoRadioOn) this.staticBed(false); else if (playing && this.station === 2) this.staticBed(true);
  }
  pop(v) {   // exhaust backfire / burble
    if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.12, 0.35);
    this.hit('white', t, 0.05, 0.6, o, { type: 'bandpass', f: 700 + Math.random() * 500, q: 1.2 }, { a: 0.001 });
    this.note('sine', 120, t, 0.06, 0.5, o, { f1: 55 });
    if (Math.random() < 0.5) { this.hit('white', t + 0.07, 0.04, 0.4, o, { type: 'bandpass', f: 900, q: 1.2 }, { a: 0.001 }); }
  }
  blowOff() { if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.1, 0.4); this.hit('pink', t, 0.35, 0.45, o, { type: 'bandpass', f: 2200, f1: 800, q: 0.8 }, { a: 0.008 }); }

  splash(x, y) {
    if (!this.ok) return; const sp = this.spat(x, y), t = this.at(), o = this.vox(sp, 0.3, 0.55);
    this.hit('pink', t, 0.7, 0.8, o, { type: 'bandpass', f: 400, f1: 2400, q: 0.7 }, { a: 0.01 });
    this.hit('white', t + 0.03, 0.4, 0.4, o, { type: 'highpass', f: 2500 }, { a: 0.01 });
    this.note('sine', 120, t, 0.4, 0.7, o, { f1: 40 });
  }
  cannon(x, y) {   // main gun of a tank
    if (!this.ok || this.busy(80)) return;
    const sp = x !== undefined ? this.spat(x, y) : S0; if (sp.g < 0.02) return;
    const t = this.at(), o = this.vox(sp, 0.5, 0.5);
    this.hit('white', t, 0.04, 1.0, o, { type: 'highpass', f: 1800 }, { a: 0.0006 });
    this.note('sine', 120, t, 0.7, 1.0, this.satOut(sp), { f1: 30, fd: 0.5, a: 0.002 });
    this.hit('brown', t, 0.9, 0.8, o, { type: 'lowpass', f: 1500, f1: 120, q: 0.6 }, { a: 0.004 });
    this.hit('pink', t, 0.25, 0.6, o, { type: 'bandpass', f: 1200, f1: 350, q: 0.8 }, { a: 0.001 });
    if (sp.g > 0.4) this.duck(0.5, 0.5);
  }
  lockTone() { if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.05, 0.4); for (let i = 0; i < 3; i++) this.note('sine', 1480, t + i * 0.11, 0.07, 0.5, o, { a: 0.002 }); }
  missile(x, y) {
    if (!this.ok) return; const sp = this.spat(x, y), t = this.at(), o = this.vox(sp, 0.3, 0.5);
    this.hit('pink', t, 0.9, 0.8, o, { type: 'bandpass', f: 500, f1: 2600, q: 0.9 }, { a: 0.08 });
    this.hit('brown', t, 0.5, 0.6, o, { type: 'lowpass', f: 400 }, { a: 0.01 });
    this.note('sine', 220, t, 0.45, 0.4, o, { f1: 60 });
  }
  hurt() {
    if (!this.ok) return; const now = this.ctx.currentTime; if (now - (this.lastHurt || -1) < 0.14) return; this.lastHurt = now;
    const t = this.at(), o = this.vox(S0, 0.08, 0.5);
    this.note('sine', 150, t, 0.12, 0.8, o, { f1: 55, a: 0.001 }); this.hit('pink', t, 0.07, 0.6, o, { type: 'bandpass', f: 500, q: 0.8 }, { a: 0.001 });
  }
  tune() {   // station change: dial sweep + blip
    if (!this.ok) return; const t = this.at(), o = this.vox(S0, 0.05, 0.5);
    this.hit('white', t, 0.32, 0.35, o, { type: 'bandpass', f: 500, f1: 3600, q: 2 }, { a: 0.01 });
    this.note('sine', 1600, t + 0.3, 0.05, 0.25, o, { a: 0.002 });
  }
  // continuous bed for the scanner station
  staticBed(on) {
    if (!this.ok) return; const c = this.ctx, now = c.currentTime;
    if (on && !this.statG) {
      this.statG = c.createGain(); this.statG.gain.value = 0; const s = c.createBufferSource(); s.buffer = this.nb.white; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.45; s.connect(f); f.connect(this.statG); this.statG.connect(this.musLead); s.start(now, Math.random() * 2); this.statSrc = s;
    }
    if (this.statG) this.statG.gain.setTargetAtTime(on ? 0.07 : 0, now, 0.2);
  }
  /* ---------- sound test bench (called from the SOUND TEST panel) ---------- */
  demo(name) {
    if (!this.ok) this.unlock(); if (!this.ok) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const F = {
      pistol: () => this.gunfire('pistol'), smg: () => { for (let i = 0; i < 6; i++) setTimeout(() => this.gunfire('smg'), i * 85); },
      rifle: () => { for (let i = 0; i < 3; i++) setTimeout(() => this.gunfire('rifle'), i * 260); },
      cannon: () => this.cannon(), explosion: () => this.explosion(0), 'explosion (far)': () => this.explosion(0, 900, 400), emp: () => this.emp(), 'emp blast': () => this.empBlast(80, 0),
      thunder: () => this.thunder(), 'crash tap': () => this.impact(0.12, 40, 0, 'car'), 'crash small': () => this.impact(0.4, 40, 0, 'car'), 'crash big': () => this.impact(1, 40, 0, 'car'), 'crash wall': () => this.impact(0.8, 40, 0, 'wall'),
      'crash scrape': () => { const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), t = this.at(); s.buffer = this.scrapeBuf(); s.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.4, t + 0.08); g.gain.setValueAtTime(0.4, t + 1.1); g.gain.linearRampToValueAtTime(0, t + 1.4); s.connect(g); g.connect(this.sfx); s.start(t); s.stop(t + 1.45); }, 'jump landing': () => this.land(0.9, 0, 0), 'car door': () => this.door(0, 0),
      footsteps: () => { for (let i = 0; i < 6; i++) setTimeout(() => this.footstep(0.7, 0), i * 290); }, 'footsteps (rain)': () => { for (let i = 0; i < 6; i++) setTimeout(() => this.footstep(0.7, 0.9), i * 290); },
      honk: () => this.honk(), birds: () => { this.bird(); setTimeout(() => this.bird(), 500); setTimeout(() => this.bird(), 1100); }, dash: () => this.dash(), 'blade swing': () => this.swing(), 'tire burst': () => this.tireBurst(0, 0), splash: () => this.splash(0, 0), bark: () => this.bark(0, 0), hurt: () => this.hurt(),
      'ui click': () => this.click(880), cash: () => this.cash(), checkpoint: () => this.checkpoint(), 'mission start': () => this.missionStart(), 'mission complete': () => this.missionComplete(), 'mission fail': () => this.missionFail(),
      'wanted +': () => this.wanted(3), 'wanted lost': () => this.wantedLost(), wasted: () => this.wasted(), heal: () => this.heal(), 'missile lock': () => this.lockTone(), missile: () => this.missile(0, 0), 'radio tune': () => this.tune(),
      'engine: sedan': () => this.demoEngine('sedan'), 'engine: muscle V8': () => this.demoEngine('muscle'), 'engine: supercar': () => this.demoEngine('supercar'), 'engine: bus diesel': () => this.demoEngine('bus'), 'engine: tank': () => this.demoEngine('tank'), 'engine: scooter': () => this.demoEngine('scooter'), 'engine: sportbike': () => this.demoEngine('sportbike'), 'engine: chopper': () => this.demoEngine('chopper'),
      'radio 1 NIGHTCALL': () => this.demoRadio(0), 'radio 2 PHONK': () => this.demoRadio(1), 'radio 3 SCANNER': () => this.demoRadio(2), 'radio off': () => this.demoRadio(-1)
    };
    if (F[name]) F[name]();
  }
  demoList() { return ['pistol', 'smg', 'rifle', 'cannon', 'explosion', 'explosion (far)', 'emp', 'emp blast', 'thunder', 'crash tap', 'crash small', 'crash big', 'crash wall', 'crash scrape', 'jump landing', 'car door', 'footsteps', 'footsteps (rain)', 'honk', 'birds', 'dash', 'blade swing', 'tire burst', 'splash', 'bark', 'hurt', 'ui click', 'cash', 'checkpoint', 'mission start', 'mission complete', 'mission fail', 'wanted +', 'wanted lost', 'wasted', 'heal', 'missile lock', 'missile', 'radio tune', 'engine: sedan', 'engine: muscle V8', 'engine: supercar', 'engine: bus diesel', 'engine: tank', 'engine: scooter', 'engine: sportbike', 'engine: chopper', 'radio 1 NIGHTCALL', 'radio 2 PHONK', 'radio 3 SCANNER', 'radio off']; }
  demoEngine(id) {
    const spec = VEHICLES[id]; if (!spec) return; if (this.demoEng) { this.demoEng.stop(0.1); clearInterval(this.demoEngT); }
    const prof = engineProfile(spec), V = this.demoEng = new EngineVoice(this, prof, false), st = { gear: 0, hold: 0 }; let t = 0, rpm = prof.idle, shift = 0;
    this.demoEngT = setInterval(() => {
      t += 0.05;
      let sp, thr; if (t < 1.2) { sp = 0; thr = t > 0.5 ? 0.7 : 0; } else if (t < 6.5) { sp = spec.maxSpeed * Math.pow((t - 1.2) / 5.3, 0.8); thr = 1; } else { sp = spec.maxSpeed * (1 - (t - 6.5) / 2.5 * 0.5); thr = 0; }
      const m = this.rpmFor({ spec, forwardSpeed: sp, speed: sp, nitroActive: false }, prof, thr, st, 0.05);
      if (m.shifted) { shift = 0.14; if (m.shifted > 0 && thr > 0.6 && prof.max > 5000) this.pop(); } shift = Math.max(0, shift - 0.05);
      const target = m.rpm * (shift > 0 ? 0.78 : 1) * (m.limiter && Math.floor(t * 14) % 2 ? 0.94 : 1), k = target > rpm ? 9 : (thr < 0.05 ? 3.2 : 5.5); rpm += (target - rpm) * (1 - Math.exp(-0.05 * k));
      V.set(rpm, shift > 0 ? thr * 0.3 : thr, 0.042, undefined, 0.05);
      if (t > 9) { V.stop(0.3); clearInterval(this.demoEngT); this.demoEng = null; }
    }, 50);
  }
  demoRadio(i) {
    clearInterval(this.demoRadioT); this.demoRadioOn = i >= 0; this.setStation(i < 0 ? 3 : i);
    if (i === 2) this.staticBed(true); else this.staticBed(false);
    if (i >= 0) { this.musLP.frequency.value = 7000; this.demoRadioT = setInterval(() => { if (this.ctx && this.demoRadioOn) this.runRadio(this.g || { police: { wantedLevel: 0 } }, this.ctx.currentTime); }, 50); }
  }
  /* ---------- radio: small groovebox ---------- */
  setStation(i) { this.station = i; this.step = 0; this.talk = null; if (this.ctx) this.nextStep = this.ctx.currentTime + 0.05; this.staticBed(i === 2); }
  kick(t, v) { const o = this.musDrums; this.note('sine', 150, t, 0.3, v, o, { f1: 42, fd: 0.14, a: 0.001 }); this.hit('white', t, 0.012, v * 0.25, o, { type: 'highpass', f: 3500 }, { a: 0.0005 }); this.pump(t); }
  pump(t) { for (const b of [this.musBass, this.musPad]) { b.gain.setTargetAtTime(0.32, t, 0.004); b.gain.setTargetAtTime(1, t + 0.05, 0.1); } }
  snare(t, v) { const o = this.musDrums; this.hit('white', t, 0.17, v, o, { type: 'bandpass', f: 1900, q: 0.8 }, { a: 0.001 }); this.note('triangle', 190, t, 0.1, v * 0.5, o, { f1: 130, a: 0.001 }); this.revSend(o, t, 0.5); }
  clap(t, v) { const o = this.musDrums; for (let i = 0; i < 3; i++) this.hit('white', t + i * 0.011, 0.02, v * 0.6, o, { type: 'bandpass', f: 1500, q: 1 }, { a: 0.001 }); this.hit('white', t + 0.033, 0.2, v, o, { type: 'bandpass', f: 1300, q: 0.9 }, { a: 0.001 }); }
  hat(t, v, open) { this.hit('white', t, open ? 0.2 : 0.035, v, this.musDrums, { type: 'highpass', f: open ? 6500 : 7500, q: 0.5 }, { a: 0.001 }); }
  revSend(src, t, amt) { /* drums already feed the shared bus; reverb tail is added by a dedicated short hit */ this.hit('white', t, 0.12, amt * 0.08, this.revIn, { type: 'bandpass', f: 1800, q: 0.8 }, { a: 0.001 }); }
  bassNote(f, t, dur, v, o) {
    o = o || {}; const c = this.ctx, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = o.q || 4;
    lp.frequency.setValueAtTime(o.cut || 700, t); lp.frequency.exponentialRampToValueAtTime(120, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.setTargetAtTime(0.0001, t + dur * 0.7, dur * 0.12);
    lp.connect(g); g.connect(this.musBass);
    for (const [type, fm, m] of [['sawtooth', 1, 0.7], ['square', 1, 0.4], ['sine', 0.5, 0.9]]) { const os = c.createOscillator(), og = c.createGain(); os.type = type; os.frequency.value = f * fm; og.gain.value = m; os.connect(og); og.connect(lp); os.start(t); os.stop(t + dur + 0.1); this.track(os, og); }
  }
  padChord(notes, t, dur, v) {
    const c = this.ctx;
    for (const m of notes) for (const det of [-9, 9]) {
      const os = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain(); os.type = 'sawtooth'; os.frequency.value = MIDI(m); os.detune.value = det;
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(1500, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(600, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.28); g.gain.setTargetAtTime(0.0001, t + dur * 0.78, dur * 0.1);
      os.connect(lp); lp.connect(g); g.connect(this.musPad); os.start(t); os.stop(t + dur + 0.6); this.track(os, g);
    }
  }
  radioStep(st, s, t, sd, g) {
    if (st === 0) {            // NIGHTCALL: synthwave, A minor, 108 bpm
      const bar = Math.floor(s / 16) % 8, p = s % 16;
      const roots = [33, 29, 36, 31], tones = [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]], ci = bar % 4, r = roots[ci] + 12;
      if (p % 4 === 0) this.kick(t, 0.6);
      if (p === 4 || p === 12) { this.clap(t, 0.32); this.snare(t, 0.2); }
      if (p % 2 === 0) this.hat(t, p % 4 === 2 ? 0.1 : 0.06, false); if (p === 14) this.hat(t, 0.09, true);
      if (p % 2 === 0) this.bassNote(MIDI(p === 6 || p === 14 ? r + 12 : r), t, sd * 1.7, 0.26, { cut: 800 });
      if (p === 0) this.padChord(tones[ci], t, sd * 16, 0.028);
      const arp = [0, 1, 2, 1, 0, 1, 2, 1, 0, 2, 1, 2, 0, 1, 2, 1][p], an = tones[ci][arp] + 12 + (p % 8 === 6 ? 12 : 0);
      this.pluck(MIDI(an), t, sd * 2.2, p % 4 === 0 ? 0.1 : 0.06, { cut: 1700, wet: 0.45, delay: true, dest: this.musLead });
      if (bar >= 4) { const mel = { 0: 76, 6: 79, 10: 76, 12: 74 }[p]; if (mel !== undefined && bar % 4 !== 3) this.pluck(MIDI(mel + (ci === 1 ? -2 : 0)), t, sd * 3.5, 0.11, { cut: 2400, wet: 0.5, delay: true, q: 2 }); }
      if (bar === 7 && p >= 12) this.snare(t, 0.25);
    } else if (st === 1) {     // CYBER-PHONK: half-time trap, F minor, 140 bpm
      const bar = Math.floor(s / 16) % 8, p = s % 16, root = [29, 29, 32, 27][bar % 4];
      if (p === 0 || p === 6 || p === 10) this.kick(t, 0.65);
      if (p === 8) { this.clap(t, 0.42); this.snare(t, 0.22); }
      this.hat(t, 0.05 + (p % 4 === 0 ? 0.03 : 0) + Math.random() * 0.02, false);
      if (bar % 4 === 3 && p >= 12) { this.hat(t + sd * 0.5, 0.06, false); }
      if (p === 15 && bar % 2 === 1) this.hat(t, 0.1, true);
      if (p === 0 || p === 7 || p === 10) { const f = MIDI(root + (p === 7 ? 12 : 0)); this.bassNote(f, t, sd * (p === 0 ? 5 : 3), 0.34, { cut: 500, q: 1.5 }); }
      if (p === 0) this.padChord([root + 24, root + 27, root + 31], t, sd * 16, 0.02);
      if ([0, 3, 6, 8, 11, 14].includes(p)) this.cowbell(t, 0.07 + (p === 0 ? 0.03 : 0), [1, 1, 1.122, 1, 0.891, 1][[0, 3, 6, 8, 11, 14].indexOf(p)]);
      if ((p === 2 || p === 9) && bar % 2 === 0) this.chop(MIDI(root + 24 + (p === 9 ? 3 : 0)), t, sd * 2.2, 0.07);
      if (Math.random() < 0.08) this.hit('white', t, 0.004, 0.06, this.musLead, { type: 'highpass', f: 4000 }, { a: 0.0005 });   // vinyl tick
    } else if (st === 2) {     // NCPD SCANNER: static bed + chatter
      const hot = g.police.wantedLevel > 0;
      this.scanner(t, s, sd, hot);
    }
  }
  cowbell(t, v, m) { const o = this.musLead, f = 540 * (m || 1); const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 760 * (m || 1); bp.Q.value = 1.2; bp.connect(o); for (const fr of [f, f * 1.48]) this.note('square', fr, t, 0.22, v, bp, { a: 0.001 }); }
  chop(f, t, dur, v) { const c = this.ctx, g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.setTargetAtTime(0.0001, t + dur * 0.6, dur * 0.12); const fm = this.formant(g, 700, 1150); g.connect(this.musLead); const os = c.createOscillator(); os.type = 'sawtooth'; os.frequency.value = f; os.connect(fm); os.start(t); os.stop(t + dur + 0.2); this.track(os, g); const s = c.createGain(); s.gain.value = 0.3; g.connect(s); s.connect(this.revIn); }
  scanner(t, s, sd, hot) {
    const o = this.musLead;
    const chance = hot ? 0.14 : 0.06;
    if (s % 4 === 0 && !this.talk && Math.random() < chance) this.talk = { end: t + 1.2 + Math.random() * 2.6, pitch: 105 + Math.random() * 45, syl: 0 };
    if (this.talk) {
      const T = this.talk;
      if (!T.start) { T.start = t; this.hit('white', t, 0.07, 1.4, o, { type: 'bandpass', f: 1800, q: 3 }, { a: 0.002 }); }   // squelch open
      if (t < T.end) {
        if (Math.random() < 0.72) {
          const vows = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870]], vw = vows[(Math.random() * 5) | 0];
          const c = this.ctx, g = c.createGain(), pf = T.pitch * (1 + (Math.random() - 0.5) * 0.25), len = sd * (1.3 + Math.random() * 1.6), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.55;
          g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(2.2, t + 0.012); g.gain.setTargetAtTime(0.0001, t + len * 0.6, 0.02); bp.connect(g); g.connect(o);
          const fm = this.formant(bp, vw[0], vw[1]); const os = c.createOscillator(); os.type = 'sawtooth'; os.frequency.setValueAtTime(pf, t); os.frequency.linearRampToValueAtTime(pf * (0.9 + Math.random() * 0.2), t + len); os.connect(fm); os.start(t); os.stop(t + len + 0.06); this.track(os, g);
          if (Math.random() < 0.5) this.hit('white', t, len, 0.45, bp, { type: 'bandpass', f: 2000, q: 0.8 }, { a: 0.003 });
        }
      } else { this.hit('white', t, 0.09, 1.4, o, { type: 'bandpass', f: 1700, q: 3 }, { a: 0.002 }); this.note('sine', 1180, t + 0.1, 0.07, 0.5, o, { a: 0.002 }); this.talk = null; }   // squelch tail + roger beep
    }
    if (hot && s % 24 === 20) this.note('sine', 880, t, 0.14, 0.5, o, { a: 0.003 });
  }
  runRadio(g, now) {
    if (this.station === 3) return;
    const bpm = this.station === 0 ? 108 : (this.station === 1 ? 140 : 120), sd = 60 / bpm / 4;
    let guard = 0;
    while (this.nextStep < now + 0.16 && guard++ < 8) { this.radioStep(this.station, this.step, this.nextStep, sd, g); this.step++; this.nextStep += sd; }
  }
}

// volume sliders + the SOUND TEST panel (title screen and pause menu)
function initSoundUI(game) {
  const snd = game.sound, $ = (id) => document.getElementById(id), panel = $('sound-test'), grid = $('snd-grid');
  const groups = [['WEAPONS', /^(pistol|smg|rifle|cannon|explosion|emp|missile|blade|tire)/], ['IMPACTS & WORLD', /^(crash|jump|car door|footsteps|honk|birds|dash|splash|bark|hurt|thunder)/], ['INTERFACE & EVENTS', /^(ui|cash|checkpoint|mission|wanted|wasted|heal|radio tune)/], ['ENGINES', /^engine/], ['RADIO', /^radio [123]|^radio off/]];
  const names = snd.demoList(), used = new Set();
  for (const [title, re] of groups) {
    const h = document.createElement('h4'); h.textContent = title; grid.appendChild(h);
    for (const n of names) if (!used.has(n) && re.test(n)) { used.add(n); const b = document.createElement('button'); b.type = 'button'; b.className = 'snd-btn'; b.textContent = n; b.addEventListener('click', () => snd.demo(n)); grid.appendChild(b); }
  }
  const open = () => { snd.unlock(); snd.bench = true; panel.hidden = false; snd.pause(game.mapOpen || game.controlsOpen); };
  const close = () => { snd.demoRadio(-1); if (snd.demoEng) { snd.demoEng.stop(0.1); clearInterval(snd.demoEngT); snd.demoEng = null; } snd.bench = false; panel.hidden = true; snd.pause(game.mapOpen || game.controlsOpen); };
  for (const id of ['btn-sound-test', 'btn-sound-test2']) { const b = $(id); if (b) b.addEventListener('click', open); }
  $('btn-sound-close').addEventListener('click', close);
  window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && !panel.hidden) { close(); Input.pressed.delete('Escape'); } });
  const sl = [$('snd-vol'), $('snd-vol2')].filter(Boolean);
  for (const el of sl) { el.value = Math.round(snd.vol * 100); el.addEventListener('input', () => { const v = el.value / 100; snd.setVolume(v); for (const o of sl) o.value = el.value; }); }
}
