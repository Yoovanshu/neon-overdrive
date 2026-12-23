/* ---------------------------- TIME OF DAY ---------------------------- */
// Modes: AUTO (night and day take turns), NIGHT (the original look), DAY. Switching plays a quick time-lapse through
// sunrise / sunset. Everything the renderer needs is derived from the clock in env().
const TOD_KEY = 'neon_time';
const TOD_DAY_HOUR = 14.5, TOD_NIGHT_HOUR = 0;
const TOD_MODES = ['auto', 'night', 'day'];
// AUTO: 2 min of night, a 1 min sunrise, 2 min of day, a 1 min sunset, and round again (seconds)
const TOD_HOLD = 120, TOD_SHIFT = 60, TOD_LOOP = 2 * (TOD_HOLD + TOD_SHIFT);
// [share of the minute, hour]: most of each minute goes on the hours where the light actually changes
const TOD_DAWN = [[0, 0], [0.1, 4.5], [0.65, 8.5], [1, TOD_DAY_HOUR]];
const TOD_DUSK = [[0, TOD_DAY_HOUR], [0.2, 15.5], [0.92, 19.5], [1, 24]];
function todAlong(keys, k) {
  let i = 1; while (i < keys.length - 1 && k > keys[i][0]) i++;
  const a = keys[i - 1], b = keys[i];
  return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (k - a[0]) / (b[0] - a[0])));
}
// the hour that lights the city s seconds into the AUTO loop: during the holds it is exactly the NIGHT or DAY setting
function todAuto(s) {
  if (s < TOD_HOLD) return TOD_NIGHT_HOUR;
  if ((s -= TOD_HOLD) < TOD_SHIFT) return todAlong(TOD_DAWN, s / TOD_SHIFT);
  if ((s -= TOD_SHIFT) < TOD_HOLD) return TOD_DAY_HOUR;
  return todAlong(TOD_DUSK, (s - TOD_HOLD) / TOD_SHIFT) % 24;
}
// the time shown on the HUD keeps ticking through the holds (night 22-04, sunrise 04-09, day 09-17, sunset 17-22)
const TOD_FACE = [[0, 22], [TOD_HOLD, 28], [TOD_HOLD + TOD_SHIFT, 33], [2 * TOD_HOLD + TOD_SHIFT, 41], [TOD_LOOP, 46]];
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

class TimeOfDay {
  constructor() {
    this.mode = 'auto'; this.tween = false; this.target = 0; this.a = 0;   // a = seconds into the AUTO loop (it opens on night)
    try { const m = localStorage.getItem(TOD_KEY); if (TOD_MODES.indexOf(m) >= 0) this.mode = m; } catch (e) { /* private mode */ }
    this.t = this.mode === 'day' ? TOD_DAY_HOUR : TOD_NIGHT_HOUR;
    this.compute();
  }
  setMode(m, save) {
    if (TOD_MODES.indexOf(m) < 0) return;
    this.mode = m;
    if (m === 'auto') this.a = this.day > 0.5 ? TOD_HOLD + TOD_SHIFT : 0;   // carry on from whatever is on screen
    this.target = m === 'day' ? TOD_DAY_HOUR : (m === 'night' ? TOD_NIGHT_HOUR : todAuto(this.a));
    this.tween = true;
    if (save !== false) { try { localStorage.setItem(TOD_KEY, m); } catch (e) { /* ok */ } }
  }
  cycle() { this.setMode(TOD_MODES[(TOD_MODES.indexOf(this.mode) + 1) % 3]); return this.mode; }
  get label() { return this.mode === 'night' ? 'NIGHT' : (this.mode === 'day' ? 'DAY' : 'AUTO'); }
  get clock() { const x = this.mode === 'auto' && !this.tween ? todAlong(TOD_FACE, this.a) % 24 : this.t, h = Math.floor(x) % 24, m = Math.floor((x - Math.floor(x)) * 60); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); }
  // dt = simulation frame time; raw = real elapsed time (the time-lapse uses it so it takes ~2 s even on a slow device)
  update(dt, paused, raw) {
    const td = raw === undefined ? dt : Math.min(raw, 0.3);
    if (this.tween) {                                   // time-lapse forward to the target hour (sunrise / sunset on the way)
      const d = ((this.target - this.t) % 24 + 24) % 24;
      if (d < 0.02) { this.t = this.target % 24; this.tween = false; }
      else this.t = (this.t + Math.min(d, 7.5 * td)) % 24;
    } else if (this.mode === 'auto' && !paused) { this.a = (this.a + td) % TOD_LOOP; this.t = todAuto(this.a); }
    this.compute();
  }
  compute() {
    const el = Math.sin((this.t - 6) / 24 * Math.PI * 2);          // sun height: +1 noon, 0 at 06:00 / 18:00, -1 midnight
    this.el = el;
    this.day = sstep(-0.18, 0.20, el);
    this.tw = Math.exp(-Math.pow((el - 0.04) / 0.17, 2));          // twilight strength
    const e = Math.asin(Math.max(-1, Math.min(1, el))), az = Math.PI * (this.t - 6) / 12;
    let x = Math.cos(az) * Math.cos(e), y = Math.sin(e), z = 0.42 * Math.cos(e);
    const l = Math.hypot(x, y, z) || 1; this.sun = [x / l, y / l, z / l];       // true sun direction (can be below the horizon)
  }
  // everything the renderer needs for this frame. oc = overcast (rain 0..1), ak = rain ambient dimming, flash = lightning
  env(rain, flash) {
    const d = this.day, tw = this.tw, oc = Math.min(1, rain), sunUp = Math.max(0, this.el);
    // light direction: moon (original) at night, sun by day (kept above the horizon so dusk still lights the street)
    const moon = [-0.35, 0.8, 0.4], sd = [this.sun[0], Math.max(this.sun[1], 0.16), this.sun[2]];
    const sl = Math.hypot(sd[0], sd[1], sd[2]), sunDir = mix3(moon, [sd[0] / sl, sd[1] / sl, sd[2] / sl], d), ml = Math.hypot(sunDir[0], sunDir[1], sunDir[2]);
    const warm = sstep(0.6, 0.1, this.el);                           // low sun = orange
    const sunCol = mix3(mix3([1.06, 0.93, 0.74], [1.0, 0.58, 0.28], warm), [0.8, 0.84, 0.9], oc * 0.8);
    const sunK = d * sstep(-0.04, 0.3, this.el) * (1 - 0.8 * oc) * 1.3;
    const nb = (typeof Settings !== 'undefined' && Settings.night) || 1;       // the player's night-brightness slider
    const lightC = mix3([0.11 * nb, 0.15 * nb, 0.27 * nb], [sunCol[0] * sunK, sunCol[1] * sunK, sunCol[2] * sunK], d);
    const ak = 1 - 0.25 * rain;
    const real = typeof Settings !== 'undefined' && Settings.look === 'real';
    const nAmb = [(real ? 0.29 : 0.2) * nb * ak + flash * 0.3, (real ? 0.35 : 0.235) * nb * ak + flash * 0.32, (real ? 0.58 : 0.4) * nb * ak + flash * 0.5];    // cool moonlit blue
    let dAmb = mix3([0.55, 0.63, 0.82], [0.58, 0.61, 0.66], oc);
    dAmb = mix3(dAmb, [0.66, 0.52, 0.52], tw * 0.55);
    const amb = mix3(nAmb, dAmb, d);
    const ambG = mix3([nAmb[0] * 0.35, nAmb[1] * 0.35, nAmb[2] * 0.35], mix3([0.42, 0.39, 0.35], [0.36, 0.37, 0.4], oc), d);
    // fog / horizon colour
    // the sky and distant haze stay a deep blue whatever the slider says: brightness comes from the light on the street
    const nFog = [(real ? 0.042 : 0.06) - 0.025 * rain + flash * 0.25, (real ? 0.046 : 0.05) - 0.012 * rain + flash * 0.27, (real ? 0.112 : 0.14) - (real ? 0.05 : 0.06) * rain + flash * 0.4];
    let dFog = mix3([0.62, 0.77, 0.96], [0.56, 0.6, 0.66], oc);
    dFog = mix3(dFog, [0.98, 0.62, 0.42], tw * 0.55 * (1 - oc * 0.6));
    const fogC = mix3(nFog, dFog, d);
    const zen = mix3(mix3([0.012, 0.018, 0.055], [0.15, 0.38, 0.84], d), mix3([0.1, 0.12, 0.26], [0.42, 0.47, 0.54], d), oc * 0.7);
    return {
      day: d, tw, oc, sun: this.sun, sunDir: [sunDir[0] / ml, sunDir[1] / ml, sunDir[2] / ml], lightC, amb, ambG, fogC, zen,
      fogD: 0.00052 + 0.0004 * rain - d * 0.00027, wet: (real ? 0.66 + 0.34 * rain : 0.7 + 0.3 * rain) * (1 - d) + (0.1 + 0.9 * rain) * d,
      bloomK: (0.85 + 0.25 * rain) * (1 - d) + 0.4 * d, bloomThr: 0.62 * (1 - d) + 0.93 * d,
      neonK: 1 - d * 0.62, winK: 1 - d * 0.84, lampK: 1 - d * 0.96, nightK: 1 - d,
      shadowK: d * sstep(-0.02, 0.25, this.el) * (1 - 0.85 * oc),
      gamma: (1 - d) * clamp(0.93 - 0.07 * nb, 0.8, 0.9) + d * (0.86 + 0.07 * sstep(0.2, 0.7, this.el))     // below 1 gently lifts shadows
    };
  }
}
