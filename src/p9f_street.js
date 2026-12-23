/* ---------------------------- SECTION 9F: STREET LEGENDS ---------------------------- */
// Street Cred combos, rank & XP, open-world activities (speed traps, stunt jumps, drift zones, street races),
// the garage (tuning, underglow, valet ride), achievements, daily challenges, photo mode and settings.

/* ---------- settings (remembered) ---------- */
const SETTINGS_KEY = 'neon_settings_v1', ACH_KEY = 'neon_achv_v1', DAILY_KEY = 'neon_daily_v1';
const Settings = {
  units: 'kmh', cam: 1, shake: 1, speedfx: 1, sens: 1, steer: 1, grip: 1, mlook: 1, fps: 60, look: 'real', night: 1,
  defs: [
    { id: 'sens', label: 'Look sensitivity (mouse, trackpad, touch swipe)', range: [0.3, 2.5, 0.05] },
    { id: 'steer', label: 'Steering sensitivity', range: [0.5, 1.6, 0.05] },
    { id: 'grip', label: 'Grip / traction of your car', range: [0.7, 1.4, 0.05] },
    { id: 'mlook', label: 'Mouse look (click the game to steer the camera with the mouse)', opts: [1, 0], names: ['ON', 'OFF'] },
    { id: 'night', label: 'Night brightness', range: [0.6, 1.6, 0.05] },
    { id: 'look', label: 'City style', opts: ['real', 'neon'], names: ['REALISTIC', 'NEON NIGHTS'] },
    { id: 'fps', label: 'Frame rate (30 runs much cooler, same picture)', opts: [60, 30], names: ['60 FPS', '30 FPS · COOL'] },
    { id: 'units', label: 'Speed units', opts: ['kmh', 'mph'], names: ['KM/H', 'MPH'] },
    { id: 'cam', label: 'Camera distance', opts: [0.8, 1, 1.25], names: ['CLOSE', 'NORMAL', 'FAR'] },
    { id: 'shake', label: 'Camera shake', opts: [1, 0.5, 0], names: ['FULL', 'LOW', 'OFF'] },
    { id: 'speedfx', label: 'Speed effects (lines + FOV kick)', opts: [1, 0], names: ['ON', 'OFF'] }
  ],
  load() {
    try {
      const o = JSON.parse(lsGet(SETTINGS_KEY)); if (!o) return;
      for (const d of this.defs) {
        const v = o[d.id];
        if (d.range) { if (typeof v === 'number' && v >= d.range[0] && v <= d.range[1]) this[d.id] = v; }
        else if (d.opts.indexOf(v) >= 0) this[d.id] = v;
      }
    } catch (e) { /* defaults */ }
  },
  setRange(id, v) { const d = this.def(id); if (!d || !d.range) return; this[id] = clamp(Math.round(v / d.range[2]) * d.range[2], d.range[0], d.range[1]); this.save(); },
  save() { const o = {}; for (const d of this.defs) o[d.id] = this[d.id]; lsSet(SETTINGS_KEY, JSON.stringify(o)); },
  def(id) { return this.defs.find((d) => d.id === id); },
  cycle(id) { const d = this.def(id), i = d.opts.indexOf(this[id]); this[id] = d.opts[(i + 1) % d.opts.length]; this.save(); return this.name(id); },
  name(id) { const d = this.def(id); if (d.range) return this[id].toFixed(2) + '×'; const i = d.opts.indexOf(this[id]); return d.names[i < 0 ? 0 : i]; }
};
Settings.load();
const spdNum = (kmh) => Math.round(Settings.units === 'mph' ? kmh * 0.6214 : kmh);
const spdUnit = () => (Settings.units === 'mph' ? 'MPH' : 'KM/H');
const spdTxt = (kmh) => spdNum(kmh) + ' ' + spdUnit();

/* ---------- ranks ---------- */
const MAX_RANK = 50;
const RANK_TITLES = ['STREET RAT', 'CORNER RUNNER', 'WHEELMAN', 'NIGHT RIDER', 'CHROME JOCKEY', 'NEON PHANTOM', 'GRID GHOST', 'SKYLINE KING', 'MIDNIGHT LEGEND', 'OVERDRIVE'];
const xpFor = (n) => (n <= 1 ? 0 : Math.round(450 * Math.pow(n - 1, 1.55) / 50) * 50);
const rankTitle = (n) => RANK_TITLES[Math.min(RANK_TITLES.length - 1, Math.floor((n - 1) / 5))];

/* ---------- garage ---------- */
const TUNE = [
  { id: 'engine', name: 'ENGINE', desc: 'More torque and top speed', max: 5, price: [1200, 3000, 6500, 12000, 20000], rank: [1, 4, 9, 15, 22] },
  { id: 'nitro', name: 'NITROUS', desc: 'Faster boost, slower burn', max: 5, price: [900, 2400, 5000, 9000, 15000], rank: [1, 3, 8, 14, 20] },
  { id: 'grip', name: 'TYRES', desc: 'Grip and turn-in', max: 5, price: [800, 2000, 4500, 8500, 14000], rank: [1, 3, 7, 12, 18] },
  { id: 'brakes', name: 'BRAKES', desc: 'Stopping power', max: 3, price: [700, 2200, 5000], rank: [1, 5, 11] },
  { id: 'armor', name: 'ARMOUR', desc: 'Hull strength', max: 5, price: [1000, 2600, 5500, 10000, 17000], rank: [2, 6, 10, 16, 25] }
];
const GLOWS = [null, '#00f5ff', '#ff007f', '#ffbe00', '#b026ff', '#00ff88', '#ff2a4b', '#ffffff', 'rainbow'];
const GLOW_NAMES = ['OFF', 'CYAN', 'MAGENTA', 'AMBER', 'VIOLET', 'EMERALD', 'CRIMSON', 'WHITE', 'RAINBOW'];
const GLOW_KIT_PRICE = 1500;
function tunedSpec(base, lv) {
  const e = lv.engine | 0, n = lv.nitro | 0, gr = lv.grip | 0, b = lv.brakes | 0, a = lv.armor | 0;
  return Object.assign(Object.create(base), {
    engineForce: base.engineForce * (1 + 0.09 * e), maxSpeed: base.maxSpeed * (1 + 0.04 * e),
    nitroMaxSpeed: base.nitroMaxSpeed * (1 + 0.035 * e + 0.045 * n), nitroBurn: 1 - 0.12 * n,
    gripNormal: base.gripNormal * (1 + 0.06 * gr), turnRate: base.turnRate * (1 + 0.03 * gr), driftTurnRate: base.driftTurnRate * (1 + 0.02 * gr),
    brakeForce: base.brakeForce * (1 + 0.14 * b), maxHp: base.maxHp * (1 + 0.15 * a), armor: base.armor * (1 + 0.08 * a),
    tuned: true, base
  });
}

/* ---------- activities ---------- */
const MEDALS = ['', 'BRONZE', 'SILVER', 'GOLD'], MEDAL_COL = ['#7a8aa6', '#cd7f32', '#d8e2ee', '#ffd23f'];
const MEDAL_CASH = [0, 300, 600, 1000], MEDAL_XP = [0, 250, 500, 900];
const medalOf = (v, th) => (v >= th[2] ? 3 : v >= th[1] ? 2 : v >= th[0] ? 1 : 0);
const HW = [190, 230, 265], AV = [165, 205, 240];
const TRAPS = [
  { id: 't1', name: 'NORTH EXPRESSWAY', x: 6400, y: 240, hz: true, hw: 95, med: HW },
  { id: 't2', name: 'WEST EXPRESSWAY', x: 240, y: 9600, hz: false, hw: 95, med: HW },
  { id: 't3', name: 'SOUTH EXPRESSWAY', x: 4800, y: 14160, hz: true, hw: 95, med: HW },
  { id: 't4', name: 'EAST EXPRESSWAY', x: 14160, y: 4800, hz: false, hw: 95, med: HW },
  { id: 't5', name: 'DOWNTOWN MILE', x: 4400, y: 3200, hz: true, hw: 72, med: AV },
  { id: 't6', name: 'DOCKSIDE DASH', x: 5600, y: 6000, hz: false, hw: 72, med: AV },
  { id: 't7', name: 'MARINA STRAIGHT', x: 6000, y: 8800, hz: true, hw: 72, med: AV },
  { id: 't8', name: 'SKYLINE RUN', x: 8800, y: 2800, hz: false, hw: 72, med: AV }
];
const JUMP_MED = [60, 85, 105];   // metres
const ZONE_MED = [600, 1400, 2400];
const ZONE_TIME = 45;
const ZONES = [
  { id: 'z1', name: 'DOWNTOWN DRIFT RING', x: 4800, y: 3200 },
  { id: 'z2', name: 'CHINATOWN SLIDE', x: 5600, y: 800 },
  { id: 'z3', name: 'HARBOR HAIRPINS', x: 6400, y: 6400 },
  { id: 'z4', name: 'MARINA LOOP', x: 2400, y: 8800 },
  { id: 'z5', name: 'GARDENS GLIDE', x: 7200, y: 11200 }
];
for (const z of ZONES) { z.x0 = z.x - 95; z.y0 = z.y - 95; z.x1 = z.x + 895; z.y1 = z.y + 895; }
const RACES = [
  { id: 'r1', name: 'DOWNTOWN CIRCUIT', laps: 2, start: [2400, 2400], reward: 2000, cps: [[4000, 2400], [5600, 2400], [5600, 4000], [4000, 4000], [2400, 4000], [2400, 2400]] },
  { id: 'r2', name: 'CROSSTOWN SPRINT', laps: 1, start: [800, 5600], reward: 2600, cps: [[2400, 5600], [4800, 5600], [4800, 7200], [6400, 7200], [8800, 7200], [8800, 6400], [8800, 4800], [10400, 4800], [11200, 4800], [11200, 3200], [11200, 2400], [12800, 2400]] },
  { id: 'r3', name: 'SKYLINE EXPRESSWAY', laps: 1, start: [2400, 240], reward: 2300, cps: [[5600, 240], [8800, 240], [12000, 240], [14160, 240], [14160, 2400], [14160, 5600], [14160, 7200]] },
  { id: 'r4', name: 'MARINA SWITCHBACKS', laps: 2, start: [1600, 7200], reward: 2400, cps: [[3200, 7200], [3200, 8000], [4000, 8000], [4000, 9600], [3200, 9600], [3200, 8800], [1600, 8800], [1600, 7200]] }
];
const RIVALS = [['supercar', '#ffbe00', 'VEX', 1.03], ['muscle', '#ff2a4b', 'BRUISER', 0.97], ['sportbike', '#00ff88', 'ZIP', 1.08]];
const PLACE = ['1ST', '2ND', '3RD', '4TH'];

/* ---------- achievements ---------- */
const ACHIEVEMENTS = [
  ['combo1', 'STREET CRED', 'Bank your first combo', (S) => S.c.combos >= 1],
  ['mult5', 'CHAIN REACTION', 'Reach a x5 combo multiplier', (S) => S.c.bestMult >= 5],
  ['mult10', 'MAXED OUT', 'Reach the x10 multiplier', (S) => S.c.bestMult >= 10],
  ['combo10k', 'STYLE POINTS', 'Bank 10,000 cred in one combo', (S) => S.c.bestCombo >= 10000],
  ['combo50k', 'UNTOUCHABLE', 'Bank 50,000 cred in one combo', (S) => S.c.bestCombo >= 50000],
  ['nm50', 'THREAD THE NEEDLE', 'Pull off 50 near misses', (S) => S.c.nearMiss >= 50],
  ['nmcop', 'BRUSH WITH THE LAW', 'Near-miss a police car', (S) => S.c.copMiss >= 1],
  ['td1', 'TAKEDOWN', 'Ram a police car into a wreck', (S) => S.c.takedowns >= 1],
  ['td10', 'DEMOLITION SQUAD', 'Score 10 takedowns', (S) => S.c.takedowns >= 10],
  ['air10', 'FREQUENT FLYER', 'Land 10 stunt jumps', (S) => S.c.jumps >= 10],
  ['jumpgold', 'GRAVITY IS OPTIONAL', 'Gold medal on a stunt jump', (S) => S.medals('jumps') >= 1],
  ['jumpall', 'SKY KING', 'Gold on every stunt jump', (S, g) => S.medals('jumps') >= g.world.ramps.length],
  ['trap1', 'SAY CHEESE', 'Trip a speed trap', (S) => Object.keys(S.rec.traps).length >= 1],
  ['trapall', 'SPEED FREAK', 'Gold on every speed trap', (S) => S.medals('traps') >= TRAPS.length],
  ['zonegold', 'SMOKE SHOW', 'Gold in a drift zone', (S) => S.medals('zones') >= 1],
  ['zoneall', 'SIDEWAYS SENSEI', 'Gold in every drift zone', (S) => S.medals('zones') >= ZONES.length],
  ['race1', 'CHECKERED FLAG', 'Win a street race', (S) => S.racesWon() >= 1],
  ['raceall', 'KING OF THE STREETS', 'Win every street race', (S) => S.racesWon() >= RACES.length],
  ['kmh250', 'REDLINE', 'Hit 250 km/h', (S, g) => g.stats.data.topKmh >= 250],
  ['kmh300', 'TERMINAL VELOCITY', 'Hit 300 km/h (tune it)', (S, g) => g.stats.data.topKmh >= 300],
  ['rank10', 'RISING STAR', 'Reach rank 10', (S) => S.rank >= 10],
  ['rank25', 'HEADLINER', 'Reach rank 25', (S) => S.rank >= 25],
  ['rank50', 'LEGEND OF MIDNIGHT', 'Reach rank 50', (S) => S.rank >= 50],
  ['tune1', 'BOLT-ON', 'Buy your first upgrade', (S) => S.tuneTotal() >= 1],
  ['tunemax', 'FULLY LOADED', 'Max out an upgrade', (S) => TUNE.some((t) => S.tune[t.id] >= t.max)],
  ['tuneall', 'NO EXPENSE SPARED', 'Max out every upgrade', (S) => TUNE.every((t) => S.tune[t.id] >= t.max)],
  ['glow', 'UNDER THE NEON', 'Fit an underglow kit', (S) => S.glowKit],
  ['ride', 'MY RIDE', 'Pick a new valet ride at a garage', (S) => S.ride !== 'valkyrie'],
  ['cars10', 'CAR SPOTTER', 'Drive 10 different vehicles', (S) => S.seen.size >= 10],
  ['carsall', 'FULL GARAGE', 'Drive every vehicle in the city', (S) => S.seen.size >= Object.keys(VEHICLES).length],
  ['wanted5', 'MOST WANTED', 'Reach 5 stars', (S, g) => g.stats.data.maxWanted >= 5],
  ['escape4', 'GHOST PROTOCOL', 'Escape a 4-star chase', (S) => S.c.bestEscape >= 4],
  ['c12', 'HALFWAY THERE', 'Complete 12 jobs', (S, g) => g.missions.done.size >= 12],
  ['c24', 'NIGHT SHIFT LEGEND', 'Complete all 24 jobs', (S, g) => g.missions.done.size >= CONTRACTS.length],
  ['shards', 'DATA HOARDER', 'Collect all 30 data shards', (S, g) => g.shards.count >= g.shards.list.length],
  ['cash100k', 'SIX FIGURES', 'Hold $100,000', (S, g) => g.player.cash >= 100000],
  ['photo', 'SHUTTERBUG', 'Take a photo in photo mode', (S) => S.c.photos >= 1],
  ['daily', 'DAILY GRIND', 'Finish all three daily challenges', (S) => S.c.dailyAll >= 1],
  ['bail', 'STUNT DOUBLE', 'Bail out of a car above 150 km/h', (S) => S.c.bigBail >= 1]
];

/* ---------- daily challenges ---------- */
const DAILY_POOL = [
  { id: 'cred', ev: 'cred', n: [8000, 15000, 25000], t: (n) => 'Bank ' + n.toLocaleString() + ' cred' },
  { id: 'nm', ev: 'nearmiss', n: [15, 30, 50], t: (n) => 'Pull off ' + n + ' near misses' },
  { id: 'race', ev: 'racewin', n: [1, 1, 2], t: (n) => 'Win ' + (n > 1 ? n + ' street races' : 'a street race') },
  { id: 'trap', ev: 'trap', max: true, n: [190, 215, 240], t: (n) => 'Hit a speed trap at ' + spdTxt(n) + '+' },
  { id: 'jump', ev: 'jump', n: [2, 4, 6], t: (n) => 'Land ' + n + ' stunt jumps' },
  { id: 'drift', ev: 'drift', n: [3000, 6000, 10000], t: (n) => 'Drift ' + n.toLocaleString() + ' points in total' },
  { id: 'td', ev: 'takedown', n: [1, 3, 5], t: (n) => 'Take down ' + n + ' police car' + (n > 1 ? 's' : '') },
  { id: 'mult', ev: 'mult', max: true, n: [4, 6, 8], t: (n) => 'Reach a x' + n + ' combo multiplier' },
  { id: 'km', ev: 'km', n: [5, 10, 20], t: (n) => 'Drive ' + n + ' km' },
  { id: 'esc', ev: 'escape', max: true, n: [2, 3, 4], t: (n) => 'Escape a ' + n + '-star wanted level' },
  { id: 'cash', ev: 'cash', n: [5000, 10000, 20000], t: (n) => 'Earn $' + n.toLocaleString() },
  { id: 'zone', ev: 'zonemedal', max: true, n: [1, 2, 3], t: (n) => 'Score ' + MEDALS[n].toLowerCase() + ' or better in a drift zone' },
  { id: 'contract', ev: 'contract', n: [1, 1, 2], t: (n) => 'Complete ' + (n > 1 ? n + ' story jobs' : 'a story job'), ok: (g) => g.missions.done.size < CONTRACTS.length }
];
const DAILY_CASH = [1500, 3000, 5000], DAILY_XP = [800, 1600, 2600];
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const fmtRace = (s) => fmtTime(s) + '.' + Math.floor((Math.max(0, s) % 1) * 10);
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

class Street {
  constructor(g) {
    this.g = g;
    this.ach = new Set();
    try { const a = JSON.parse(lsGet(ACH_KEY)); if (Array.isArray(a)) for (const id of a) this.ach.add(id); } catch (e) { /* none */ }
    this.reset();
    this.loadDaily();
    this.buildUI();
    this.photo = new PhotoMode(g, this);
  }
  /* ===== career state ===== */
  reset() {
    this.xp = 0; this.rank = 1; this.cred = 0;
    this.tune = { engine: 0, nitro: 0, grip: 0, brakes: 0, armor: 0 };
    this.glow = 1; this.glowKit = false; this.ride = 'valkyrie'; this.seen = new Set();
    this.rec = { traps: {}, jumps: {}, zones: {}, races: {} };
    this.c = { combos: 0, bestMult: 0, bestCombo: 0, nearMiss: 0, copMiss: 0, takedowns: 0, jumps: 0, photos: 0, dailyAll: 0, bestEscape: 0, bigBail: 0, racesRun: 0 };
    this.combo = { pts: 0, chain: 0, timer: 0, tags: [], mult: 1 };
    this.race = null; this.zone = null; this.jump = null; this.trapCd = {}; this.speedT = 0; this.heatMax = 0; this.prevWanted = 0;
    this.cheated = false; this.lastEarned = null; this.lastPos = null; this.achT = 0; this.bannerT = 0; this.sprayed = -99; this.bannerQ = []; this.bannerLog = this.bannerLog || [];
  }
  serialize() {
    return { xp: this.xp, rank: this.rank, cred: this.cred, tune: this.tune, glow: this.glow, glowKit: this.glowKit, ride: this.ride, seen: [...this.seen], rec: this.rec, c: this.c };
  }
  load(o) {
    this.reset();
    if (!o || typeof o !== 'object') return;
    const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
    this.xp = Math.max(0, num(o.xp, 0)); this.cred = Math.max(0, num(o.cred, 0));
    this.rank = 1; while (this.rank < MAX_RANK && this.xp >= xpFor(this.rank + 1)) this.rank++;
    if (o.tune) for (const t of TUNE) this.tune[t.id] = clamp(num(o.tune[t.id], 0) | 0, 0, t.max);
    this.glow = clamp(num(o.glow, 1) | 0, 0, GLOWS.length - 1); this.glowKit = !!o.glowKit;
    if (o.ride && VEHICLES[o.ride] && !VEHICLES[o.ride].army) this.ride = o.ride;
    if (Array.isArray(o.seen)) for (const s of o.seen) if (VEHICLES[s]) this.seen.add(s);
    if (o.rec) for (const k of ['traps', 'jumps', 'zones', 'races']) if (o.rec[k] && typeof o.rec[k] === 'object') this.rec[k] = o.rec[k];
    if (o.c) for (const k in this.c) this.c[k] = num(o.c[k], 0);
  }
  tuneTotal() { let n = 0; for (const t of TUNE) n += this.tune[t.id]; return n; }
  medals(kind) {   // number of gold medals in a record group
    const r = this.rec[kind]; let n = 0;
    if (kind === 'traps') { for (const t of TRAPS) if (r[t.id] && medalOf(r[t.id], t.med) === 3) n++; }
    else if (kind === 'jumps') { for (const k in r) if (medalOf(r[k], JUMP_MED) === 3) n++; }
    else if (kind === 'zones') { for (const k in r) if (medalOf(r[k], ZONE_MED) === 3) n++; }
    return n;
  }
  racesWon() { let n = 0; for (const k in this.rec.races) if (this.rec.races[k] && this.rec.races[k].won) n++; return n; }
  busy() { return !!(this.race || this.zone); }
  ride0() { return this.ride && VEHICLES[this.ride] ? this.ride : 'valkyrie'; }

  /* ===== XP / rank ===== */
  addXP(n) {
    if (!(n > 0)) return;
    this.xp += Math.round(n);
    const r0 = this.rank;
    while (this.rank < MAX_RANK && this.xp >= xpFor(this.rank + 1)) this.rank++;
    if (this.rank > r0) this.rankUp(r0);
  }
  // one banner however many ranks a big payout jumps
  rankUp(r0) {
    const g = this.g, unlocks = [];
    let cash = 0;
    for (let r = r0 + 1; r <= this.rank; r++) { cash += r * 200; for (const t of TUNE) t.rank.forEach((q, i) => { if (q === r) unlocks.push(t.name + ' ' + (i + 1)); }); }
    g.player.addCash(cash, g);
    this.banner('RANK ' + this.rank + ' — ' + rankTitle(this.rank), '+$' + cash.toLocaleString() + (unlocks.length ? '  ·  GARAGE UNLOCKED: ' + unlocks.slice(0, 3).join(', ') + (unlocks.length > 3 ? ' +' + (unlocks.length - 3) + ' MORE' : '') : ''), '#ffd23f', 3.6);
    this.sfx('rank');
    this.ev('rank', this.rank);
  }

  /* ===== combos ===== */
  get mult() { return Math.min(10, 1 + Math.floor(this.combo.chain / 3)); }
  trick(pts, tag, col) {
    const g = this.g, pv = g.player.inVehicle;
    pts = Math.round(pts);
    if (!pv || g.state !== 'playing') { this.addXP(pts); this.cred += pts; if (g.player) g.floatText(g.player.pos.x, g.player.pos.y - 40, tag + ' +' + pts + ' XP', col || '#ffd23f'); return; }
    const C = this.combo;
    C.pts += pts; C.chain++; C.timer = 4;
    C.tags.unshift(tag); if (C.tags.length > 4) C.tags.length = 4;
    const m = this.mult;
    if (m > C.mult) { C.mult = m; this.c.bestMult = Math.max(this.c.bestMult, m); this.ev('mult', m); this.sfx('mult', m); }
    g.floatText(pv.x, pv.y - 46 - (C.chain % 3) * 16, tag + ' +' + pts, col || '#ffd23f');
    this.sfx('trick', C.chain);
    this.comboUI(true);
  }
  bankCombo() {
    const g = this.g, C = this.combo;
    if (C.pts <= 0) return;
    const total = Math.round(C.pts * this.mult), cash = Math.round(total * 0.08);
    this.cred += total; this.c.combos++; this.c.bestCombo = Math.max(this.c.bestCombo, total);
    if (cash > 0) g.player.addCash(cash, g);
    this.addXP(total); this.ev('cred', total);
    this.comboDone('+' + total.toLocaleString() + ' CRED  ·  +$' + cash.toLocaleString(), '#00ff88');
    this.sfx('bank');
    C.pts = 0; C.chain = 0; C.timer = 0; C.tags = []; C.mult = 1;
  }
  loseCombo(why) {
    const C = this.combo;
    if (C.pts <= 0) return;
    this.comboDone((why || 'WRECKED') + ' — COMBO LOST', '#ff2a4b');
    this.sfx('lost');
    C.pts = 0; C.chain = 0; C.timer = 0; C.tags = []; C.mult = 1;
  }

  /* ===== hooks from the rest of the game ===== */
  onEnter(v) {
    const g = this.g;
    if (!v.spec.tuned) {
      const base = v.spec; v.spec = tunedSpec(base, this.tune);
      const k = v.spec.maxHp / base.maxHp; v.maxHp = v.spec.maxHp; v.hp = Math.min(v.maxHp, v.hp * k);
    }
    if (!this.seen.has(v.specId)) {
      this.seen.add(v.specId);
      if (g.state === 'playing' && this.seen.size > 1) { g.toast('NEW RIDE: ' + VEHICLES[v.specId].name + ' — ' + this.seen.size + '/' + Object.keys(VEHICLES).length + ' DRIVEN'); this.addXP(200); }
    }
  }
  onExit(v, speed, bail) {
    if (v && v.spec.tuned) { const base = v.spec.base; v.hp = v.hp / v.maxHp * base.maxHp; v.maxHp = base.maxHp; v.spec = base; }
    if (bail && speed * 0.25 >= 150) { this.c.bigBail++; this.trick(350, 'STUNT BAIL', '#ffbe00'); }
    this.bankCombo();
    if (this.zone) this.endZone();
  }
  retune() { const v = this.g.player.inVehicle; if (!v) return; if (v.spec.tuned) { const base = v.spec.base; v.hp = v.hp / v.maxHp * base.maxHp; v.maxHp = base.maxHp; v.spec = base; } this.onEnter(v); }
  onCrash(impact) {
    if (impact > 240 && this.combo.pts > 0 && this.g.player.inVehicle && this.g.player.inVehicle.airTimer <= 0) this.loseCombo('WRECKED');
  }
  onCollision(a, b, impact) {
    const pv = this.g.player.inVehicle; if (!pv) return;
    const o = a === pv ? b : (b === pv ? a : null); if (!o) return;
    o._nmHit = this.g.time;
    if (impact > 110) o._ramT = this.g.time;
  }
  onDestroyed(v, src) {
    const g = this.g, pv = g.player.inVehicle;
    if (v === pv || v.isPersonal) return;          // (the blast can take your own car with it: the ram still counts)
    const rammed = v._ramT !== undefined && g.time - v._ramT < 2.5, byPlayer = rammed || g.isPlayerSource(src) || v.lastAttacker === 'player';
    if (!byPlayer) return;
    if (v.isRacer) { this.trick(700, 'RIVAL WRECKED', '#ff007f'); return; }
    if (v.isPolice || v.army) {
      if (rammed) { this.c.takedowns++; this.ev('takedown', 1); this.trick(900, 'TAKEDOWN', '#ff2a4b'); g.slowMo(0.9); g.addTrauma(0.35); this.banner('TAKEDOWN!', 'Takedowns: ' + this.c.takedowns, '#ff2a4b', 1.4); }
      else this.trick(350, 'COP CAR DOWN', '#ff2a4b');
    } else if (rammed) this.trick(150, 'WRECKED IT', '#ffbe00');
  }
  onDrift(v) {
    if (v.driver !== 'player') return;
    if (this.zone) { this.zone.score += Math.max(0, v.driftScore - this.zone.last); this.zone.last = 0; }   // bank the tail of the slide
    if (v.driftScore < 150) return;
    this.ev('drift', v.driftScore);
    this.trick(v.driftScore * 0.6, 'DRIFT ' + Math.round(v.driftScore), '#ff007f');
  }
  onLaunch(v, r) { if (v.driver === 'player') this.jump = { r, x: v.x, y: v.y, t: this.g.time }; }
  onLanded(v) {
    const g = this.g, J = this.jump;
    if (v.driver !== 'player' || !J) return;
    this.jump = null;
    const m = Math.hypot(v.x - J.x, v.y - J.y) / PX_PER_M;
    if (m < 20 || g.time - J.t > 3) return;
    this.c.jumps++; this.ev('jump', 1);
    const id = J.r.id || 'j', prev = this.rec.jumps[id] || 0, pm = medalOf(prev, JUMP_MED), nm = medalOf(m, JUMP_MED);
    if (m > prev && !this.cheated) this.rec.jumps[id] = Math.round(m * 10) / 10;
    this.trick(300 + m * 6, 'BIG AIR ' + Math.round(m) + 'M', '#00f5ff');
    this.medalReward(pm, nm);
    this.banner('STUNT JUMP — ' + (J.r.name || 'RAMP'), Math.round(m) + ' m' + (nm ? '  ·  ' + MEDALS[nm] : '') + (m > prev && prev > 0 ? '  ·  NEW BEST' : (prev ? '  ·  BEST ' + Math.round(Math.max(prev, m)) + ' m' : '')), MEDAL_COL[nm] || '#00f5ff', 2.6);
  }
  onContract(c) { this.addXP(Math.round(c.reward / 2)); this.ev('contract', 1); }
  onShard() { this.addXP(150); }
  onPlayerDied() { this.loseCombo('DOWN'); if (this.race) this.endRace(false, 'RACE LOST — YOU WENT DOWN'); if (this.zone) this.zone = null; }
  medalReward(pm, nm) {
    const g = this.g;
    for (let t = pm + 1; t <= nm; t++) { g.player.addCash(MEDAL_CASH[t], g); this.addXP(MEDAL_XP[t]); }
    if (nm > pm) this.sfx('medal', nm);
  }

  /* ===== per-step update (sim) ===== */
  update(dt) {
    const g = this.g, p = g.player, pv = p.inVehicle;
    if (g.state !== 'playing') return;
    // combo timer: paused while sliding or flying so a long drift never times out the chain
    const C = this.combo;
    if (C.pts > 0) {
      if (!pv) this.bankCombo();
      else if (!(pv.isDrifting || pv.airTimer > 0)) { C.timer -= dt; if (C.timer <= 0) this.bankCombo(); }
    }
    if (pv && !pv.destroyed) {
      this.nearMisses(pv);
      const kmh = pv.speed * 0.25;
      if (kmh > 220 && pv.airTimer <= 0) { this.speedT += dt; if (this.speedT > 1.5) { this.speedT = 0; this.trick(60 + (kmh - 220) * 2, 'TOP SPEED', '#00f5ff'); } } else this.speedT = Math.max(0, this.speedT - dt);
      this.traps(pv);
      if (!this.race) this.zones(pv, dt);
      if (this.lastPos) { const m = Math.hypot(pv.x - this.lastPos.x, pv.y - this.lastPos.y); if (m < 60) this.ev('km', m / PX_PER_M / 1000); }
      this.lastPos = { x: pv.x, y: pv.y };
    } else { this.lastPos = null; if (this.zone) this.endZone(); }
    // heat escapes
    const W = g.police.wantedLevel;
    if (W > 0) this.heatMax = Math.max(this.heatMax, W);
    if (this.prevWanted > 0 && W === 0 && !p.dead && g.time - this.sprayed > 1) {
      if (this.heatMax >= 2) { this.c.bestEscape = Math.max(this.c.bestEscape, this.heatMax); this.ev('escape', this.heatMax); this.trick(400 * this.heatMax, 'HEAT ESCAPED ' + '★'.repeat(this.heatMax), '#00ff88'); }
      this.heatMax = 0;
    }
    if (W === 0) this.heatMax = 0;
    this.prevWanted = W;
    // cash earned (for the daily)
    const earned = g.stats.data.earned;
    if (this.lastEarned !== null && earned > this.lastEarned) this.ev('cash', earned - this.lastEarned);
    this.lastEarned = earned;
    this.raceStep(dt);
    this.startPads(pv);
    this.achT -= dt; if (this.achT <= 0) { this.achT = 1; this.checkAch(); }
  }
  nearMisses(pv) {
    const g = this.g, sp = pv.speed, fx = Math.cos(pv.angle), fy = Math.sin(pv.angle);
    for (const o of g.vehicles) {
      if (o === pv || o.destroyed || o.airTimer > 0 || o.driver === 'player') continue;
      const dx = o.x - pv.x, dy = o.y - pv.y;
      const S = o._nm;
      if (dx > 170 || dx < -170 || dy > 170 || dy < -170) { if (S) this.resolveMiss(o, S); continue; }
      const d = Math.hypot(dx, dy) - (pv.radius + o.radius) * 0.62;
      if (!S) {
        const rel = Math.hypot(pv.vx - o.vx, pv.vy - o.vy);
        if (d < 22 && rel > 240 && sp > 280 && !(o._nmLast && g.time - o._nmLast < 3) && !(o._nmHit && g.time - o._nmHit < 1)) {
          o._nm = { t: g.time, min: d, oncoming: fx * Math.cos(o.angle) + fy * Math.sin(o.angle) < -0.5 && o.speed > 60, cop: o.isPolice };
        }
      } else {
        S.min = Math.min(S.min, d);
        if (d > 62) this.resolveMiss(o, S);
      }
    }
  }
  resolveMiss(o, S) {
    const g = this.g;
    o._nm = null;
    if (o._nmHit && o._nmHit >= S.t - 0.05) return;   // touched it: no bonus
    o._nmLast = g.time;
    let pts = 120, tag = 'NEAR MISS';
    if (S.min < 8) { pts += 80; tag = 'CLOSE CALL'; }
    if (S.oncoming) { pts *= 1.5; tag = 'ONCOMING ' + tag; }
    if (S.cop) { pts += 100; tag = 'SKIMMED A COP'; this.c.copMiss++; }
    this.c.nearMiss++; this.ev('nearmiss', 1);
    this.trick(pts, tag, S.cop ? '#ff2a4b' : '#00f5ff');
    this.sfx('whoosh');
  }
  traps(pv) {
    const g = this.g;
    for (const t of TRAPS) {
      const along = t.hz ? pv.x - t.x : pv.y - t.y, across = t.hz ? pv.y - t.y : pv.x - t.x;
      if (Math.abs(across) > t.hw || Math.abs(along) > 40) continue;
      if (this.trapCd[t.id] && g.time - this.trapCd[t.id] < 3) continue;
      this.trapCd[t.id] = g.time;
      const kmh = Math.round(pv.speed * 0.25);
      if (kmh < 60) continue;
      const prev = this.rec.traps[t.id] || 0, pm = medalOf(prev, t.med), nm = medalOf(kmh, t.med);
      if (!this.cheated) { if (kmh > prev) this.rec.traps[t.id] = kmh; this.ev('trap', kmh); this.medalReward(pm, nm); }
      if (kmh >= t.med[0]) this.trick(kmh * 2, 'SPEED TRAP ' + spdNum(kmh), '#ffd23f');
      this.banner('SPEED TRAP — ' + t.name, spdTxt(kmh) + (nm ? '  ·  ' + MEDALS[nm] : '  ·  ' + spdTxt(t.med[0]) + ' FOR BRONZE') + (kmh > prev && prev > 0 ? '  ·  NEW BEST' : (prev ? '  ·  BEST ' + spdTxt(Math.max(prev, kmh)) : '')), MEDAL_COL[nm], 2.4);
      this.sfx('trap');
      g.particles.ring(pv.x, pv.y, '#ffd23f', 18, 0.5);
    }
  }
  zones(pv, dt) {
    const g = this.g, Z = this.zone;
    const inZ = (z) => pv.x > z.x0 && pv.x < z.x1 && pv.y > z.y0 && pv.y < z.y1;
    if (!Z) {
      if (g.missions.active) return;
      for (const z of ZONES) if (inZ(z)) { this.zone = { z, score: 0, t: 0, out: 0, last: pv.driftScore }; this.banner('DRIFT ZONE — ' + z.name, 'Drift as much as you can in ' + ZONE_TIME + ' s · ' + ZONE_MED[0] + ' for bronze', '#ff007f', 2.2); this.sfx('start'); break; }
      return;
    }
    if (pv.driftScore < Z.last) Z.last = pv.driftScore;
    if (pv.isDrifting || pv.driftScore > Z.last) { Z.score += Math.max(0, pv.driftScore - Z.last); }
    Z.last = pv.driftScore;
    Z.t += dt;
    Z.out = inZ(Z.z) ? 0 : Z.out + dt;
    if (Z.out > 1.2 || Z.t >= ZONE_TIME) this.endZone();
  }
  endZone() {
    const Z = this.zone; this.zone = null;
    if (!Z) return;
    const sc = Math.round(Z.score), id = Z.z.id, prev = this.rec.zones[id] || 0, pm = medalOf(prev, ZONE_MED), nm = medalOf(sc, ZONE_MED);
    if (sc < 50) { this.banner('DRIFT ZONE — ' + Z.z.name, 'No drift scored. Hold DRIFT through the corners.', '#7a8aa6', 2); return; }
    if (!this.cheated) { if (sc > prev) this.rec.zones[id] = sc; if (nm) this.ev('zonemedal', nm); this.medalReward(pm, nm); }
    this.addXP(sc * 0.5);
    this.banner('DRIFT ZONE — ' + Z.z.name, sc.toLocaleString() + ' pts' + (nm ? '  ·  ' + MEDALS[nm] : '  ·  ' + ZONE_MED[0] + ' FOR BRONZE') + (sc > prev && prev > 0 ? '  ·  NEW BEST' : (prev ? '  ·  BEST ' + Math.max(prev, sc).toLocaleString() : '')), MEDAL_COL[nm] || '#ff007f', 2.8);
  }

  /* ===== street races ===== */
  raceAt(x, y) { for (const R of RACES) { const s = this.raceGrid(R); if (Math.hypot(x - s.cx, y - s.cy) < 95) return R; } return null; }
  raceGrid(R) {
    const sx = R.start[0], sy = R.start[1], c0 = R.cps[0], l = Math.hypot(c0[0] - sx, c0[1] - sy) || 1, dx = (c0[0] - sx) / l, dy = (c0[1] - sy) / l;
    return { sx, sy, dx, dy, rx: -dy, ry: dx, a: Math.atan2(dy, dx), cx: sx - dx * 70, cy: sy - dy * 70 };
  }
  startPads(pv) {
    // garage prompt is set by the game; here: race start pads
    const g = this.g;
    if (this.race || !pv || g.shop || g.missions.active) return;
    const R = this.raceAt(pv.x, pv.y);
    if (!R) return;
    const best = this.rec.races[R.id], bt = best && best.best ? '  ·  BEST ' + fmtRace(best.best) : '';
    const blocked = g.police.wantedLevel > 0 ? '  — LOSE THE HEAT FIRST' : '';
    g.shop = { type: 'race', use: 'RACE', sub: 'START', text: '[E] START RACE: ' + R.name + ' (' + (R.laps > 1 ? R.laps + ' LAPS' : 'SPRINT') + ', 3 RIVALS, $' + R.reward.toLocaleString() + ')' + bt + blocked, onUse: () => this.startRace(R) };
  }
  startRace(R) {
    const g = this.g, p = g.player, pv = p.inVehicle;
    if (!pv || this.race || g.missions.active) return;
    if (g.police.wantedLevel > 0) { g.toast('LOSE THE HEAT BEFORE YOU RACE'); return; }
    const G = this.raceGrid(R);
    if (this.zone) this.zone = null;
    this.bankCombo();
    // clear the grid of parked traffic
    g.vehicles = g.vehicles.filter((v) => v === pv || v.isPersonal || !(v.isCivil || v.driver === null) || Math.hypot(v.x - G.sx, v.y - G.sy) > 420);
    const slot = (back, side) => ({ x: G.sx - G.dx * back + G.rx * side, y: G.sy - G.dy * back + G.ry * side });
    const pole = slot(40, 22);
    pv.x = pole.x; pv.y = pole.y; pv.angle = G.a; pv.vx = pv.vy = 0; pv.yawRate = 0; pv.nitro = Math.max(pv.nitro, 60);
    p.x = pv.x; p.y = pv.y;
    const list = []; for (let l = 0; l < R.laps; l++) for (const c of R.cps) list.push({ x: c[0], y: c[1] });
    const rivals = RIVALS.map((r, i) => {
      const s = [slot(40, -22), slot(120, 22), slot(120, -22)][i];
      const v = new Vehicle(r[0], s.x, s.y, G.a);
      v.driver = 'ai'; v.aiMode = 'streetracer'; v.isRacer = true; v.accent = r[1]; v.racerName = r[2]; v.nitro = 100;
      v.ai = { cp: 0, path: null, pi: 0, skill: r[3] * (0.97 + 0.03 * Math.min(4, this.racesWonFor(R))), hold: true };
      v.maxHp = v.hp = v.spec.maxHp * 2.2;     // race-prepped: survives the odd wall tap, still takes a determined takedown
      g.vehicles.push(v); return v;
    });
    this.race = { R, list, cp: 0, state: 'count', t: 3.2, pole, a: G.a, rivals, finished: [], startT: 0, outT: 0, lastBeep: 4 };
    this.c.racesRun++;
    this.banner(R.name, (R.laps > 1 ? R.laps + ' laps' : 'Sprint') + ' · ' + list.length + ' checkpoints · first past the post wins', '#ff007f', 2);
    g.sound.missionStart();
  }
  racesWonFor(R) { const r = this.rec.races[R.id]; return r && r.wins ? r.wins : 0; }
  raceStep(dt) {
    const g = this.g, X = this.race; if (!X) return;
    const pv = g.player.inVehicle;
    if (X.state === 'count') {
      if (pv) { pv.x = X.pole.x; pv.y = X.pole.y; pv.angle = X.a; pv.vx = pv.vy = 0; pv.yawRate = 0; g.player.x = pv.x; g.player.y = pv.y; }
      X.t -= dt;
      const n = Math.ceil(X.t);
      if (n !== X.lastBeep && n >= 0) { X.lastBeep = n; if (n > 0 && n <= 3) { this.banner(String(n), X.R.name, '#ffbe00', 0.9, true); this.sfx('count'); } }
      if (X.t <= 0) { X.state = 'run'; X.startT = g.time; for (const v of X.rivals) if (v.ai) v.ai.hold = false; this.banner('GO!', X.R.name, '#00ff88', 0.9, true); this.sfx('go'); }
      return;
    }
    if (X.state !== 'run') return;
    if (!pv) { X.outT += dt; if (X.outT > 8) { this.endRace(false, 'RACE ABANDONED'); return; } } else X.outT = 0;
    if (pv) {
      const cp = X.list[X.cp];
      if (Math.hypot(cp.x - pv.x, cp.y - pv.y) < 100) {
        X.cp++;
        if (X.cp >= X.list.length) { this.finishRace(); return; }
        g.sound.checkpoint();
      }
    }
    for (const v of X.rivals) if (v.ai && !v.ai.done && v.destroyed) v.ai.done = 'out';
  }
  driveRacer(v, dt, g) {
    const ai = v.ai, X = this.race;
    if (!X || !ai || ai.hold || ai.done) { AI.holdStill(v); return; }
    const L = X.list;
    if (ai.cp >= L.length) { ai.done = true; return; }
    const cpt = L[ai.cp];
    if (Math.hypot(cpt.x - v.x, cpt.y - v.y) < 100) {
      ai.cp++; ai.path = null;
      if (ai.cp >= L.length) { ai.done = true; X.finished.push(v); if (X.state === 'run') g.floatText(v.x, v.y - 30, v.racerName + ' FINISHED', '#ff007f'); }
      return;
    }
    if (!ai.path || ai.pi >= ai.path.length) {
      const n0 = AI.nodeAhead(v, g), n1 = this.nodeAt(g, cpt.x, cpt.y);
      ai.path = findRoadPath(g.world.roadNodes, n0.id, n1.id) || []; ai.pi = AI.pathStart(v, ai.path);
      if (!ai.path.length) ai.path = [{ x: cpt.x, y: cpt.y }];
    }
    const wp = ai.path[Math.min(ai.pi, ai.path.length - 1)], nx0 = ai.path[ai.pi + 1] || L[ai.cp + 1];
    const turn0 = nx0 ? Math.abs(angleDiff(Math.atan2(wp.y - v.y, wp.x - v.x), Math.atan2(nx0.y - wp.y, nx0.x - wp.x))) : 0;
    if (Math.hypot(wp.x - v.x, wp.y - v.y) < (turn0 > 0.6 ? 62 : 100) && ai.pi < ai.path.length) { ai.lx = wp.x; ai.ly = wp.y; ai.pi++; }   // sharp turn: turn in at the junction, not before it
    const w2 = ai.path[Math.min(ai.pi, ai.path.length - 1)], nx = ai.path[ai.pi + 1] || L[ai.cp + 1], d2 = Math.hypot(w2.x - v.x, w2.y - v.y);
    let ts = 640 * ai.skill;
    if (nx) {
      // brake on a physical curve so the car actually arrives at corner speed (a proportional brake alone arrives hot)
      const turn = Math.abs(angleDiff(Math.atan2(w2.y - v.y, w2.x - v.x), Math.atan2(nx.y - w2.y, nx.x - w2.x)));
      if (turn > 0.6) { const vc = 150 + v.spec.gripNormal * 7.5 - (turn > 2 ? 60 : 0); ts = Math.min(ts, AI.reach(v, d2 - 70, vc)); }
    }
    // still swinging round a corner: don't floor it until the nose points down the new road
    const hd = Math.abs(angleDiff(v.angle, Math.atan2(w2.y - v.y, w2.x - v.x)));
    if (hd > 0.28) ts = Math.min(ts, Math.max(165, 430 - hd * 250));
    if (ai.cp > X.cp + 1) ts *= 0.84; else if (ai.cp < X.cp - 1) ts *= 1.16;     // keep it a race
    // traffic or the player right in front: ease off and swing out to pass (other rivals are fair game for bumping)
    // hold the right-hand side of the road (out of oncoming traffic) except right at a junction
    const sdx = w2.x - (ai.lx === undefined ? v.x : ai.lx), sdy = w2.y - (ai.ly === undefined ? v.y : ai.ly), sl = Math.hypot(sdx, sdy) || 1;
    const lane = d2 > 140 ? 20 : 0;
    let tx = w2.x - sdy / sl * lane, ty = w2.y + sdx / sl * lane;
    const od = this.blockerAhead(v, g, 90 + v.speed * 0.5, false), rd = this.blockerAhead(v, g, 70 + v.speed * 0.4, true);
    if (rd < od) ts = Math.min(ts, Math.max(120, AI.reach(v, rd - 30, 110)));      // another rival right ahead: don't rear-end it
    if (od < Infinity) {
      ts = Math.min(ts, Math.max(150, AI.reach(v, od - 30, 140)));
      if (d2 > 220) { const ux = Math.cos(v.angle), uy = Math.sin(v.angle); tx = v.x + ux * 170 + uy * 30; ty = v.y + uy * 170 - ux * 30; }   // overtake on the left
    }
    const straight = Math.abs(angleDiff(v.angle, Math.atan2(w2.y - v.y, w2.x - v.x))) < 0.15;
    const nitro = straight && od === Infinity && ts > 560 && (v.nitro > 40 || (v.nitroActive && v.nitro > 6));
    AI.drive(v, dt, g, tx, ty, ts, { drift: false, nitro, gain: 2.8 });
    if (ai.stuckCount > 3) { ai.stuckCount = 0; g.recoverVehicle(v, { x: wp.x, y: wp.y }); }
  }
  blockerAhead(v, g, range, racers) {
    const fx = Math.cos(v.angle), fy = Math.sin(v.angle);
    let best = Infinity;
    for (const o of g.vehicles) {
      if (o === v || o.airTimer > 0 || (racers === false && o.isRacer)) continue;
      const dx = o.x - v.x, dy = o.y - v.y;
      if (dx > range || dx < -range || dy > range || dy < -range) continue;
      const f = dx * fx + dy * fy; if (f < 4 || f > range) continue;
      if (Math.abs(-dx * fy + dy * fx) < v.spec.length * 0.5 + o.spec.length * 0.5 + 8) best = Math.min(best, f - v.spec.width * 0.5);
    }
    return best;
  }
  nodeAt(g, x, y) { let best = null, bd = Infinity; for (const n of g.world.roadNodes) { const d = Math.abs(n.x - x) + Math.abs(n.y - y); if (d < bd) { bd = d; best = n; } } return best; }
  racePos() {
    const X = this.race, g = this.g; if (!X) return 1;
    const prog = (cp, x, y) => cp * 100000 - (X.list[Math.min(cp, X.list.length - 1)] ? Math.hypot(X.list[Math.min(cp, X.list.length - 1)].x - x, X.list[Math.min(cp, X.list.length - 1)].y - y) : 0);
    const pv = g.player.inVehicle || g.player.pos, me = prog(X.cp, pv.x, pv.y);
    let pos = 1;
    for (const v of X.rivals) { if (!v.ai || v.ai.done === 'out' || v.destroyed) continue; if (v.ai.done === true || prog(v.ai.cp, v.x, v.y) > me) pos++; }
    return pos;
  }
  finishRace() {
    const g = this.g, X = this.race, R = X.R, secs = g.time - X.startT;
    const place = 1 + X.finished.length;
    const rec = this.rec.races[R.id] || (this.rec.races[R.id] = { best: 0, won: false, wins: 0 });
    const newBest = !rec.best || secs < rec.best;
    if (newBest && !this.cheated) rec.best = Math.round(secs * 100) / 100;
    const share = [1, 0.4, 0.2, 0][place - 1] || 0, firstWin = place === 1 && !rec.won;
    const cash = Math.round(R.reward * share * (firstWin ? 1.5 : 1));
    if (place === 1 && !this.cheated) { rec.won = true; rec.wins = (rec.wins || 0) + 1; this.ev('racewin', 1); }
    if (cash) g.player.addCash(cash, g);
    this.addXP([1500, 800, 400, 150][place - 1] || 150);
    this.banner(PLACE[place - 1] + ' PLACE — ' + R.name, 'TIME ' + fmtRace(secs) + (newBest ? ' · NEW BEST' : ' · BEST ' + fmtRace(rec.best)) + (cash ? ' · +$' + cash.toLocaleString() + (firstWin ? ' (FIRST WIN BONUS)' : '') : ''), place === 1 ? '#ffd23f' : (place <= 3 ? '#d8e2ee' : '#7a8aa6'), 4.5);
    if (place === 1) g.sound.missionComplete(); else g.sound.checkpoint();
    this.endRace(true);
    if (g.save) g.save.write();
  }
  endRace(finished, why) {
    const g = this.g, X = this.race; if (!X) return;
    this.race = null;
    if (!finished && why) { this.banner(why, X.R.name, '#ff2a4b', 2.4); g.sound.missionFail(); }
    // rivals rejoin traffic
    for (const v of X.rivals) {
      if (v.destroyed || v.driver !== 'ai') continue;
      const n = this.nodeAt(g, v.x, v.y);
      v.aiMode = 'civil'; v.isCivil = true; v.isRacer = false;
      v.ai = { from: n.id, to: n.links[0], cruise: 360, lane: LANE_OFFSET, look: 130 };
    }
  }
  navTarget() {
    const X = this.race; if (!X || X.state !== 'run') return null;
    const c = X.list[X.cp]; return c ? { x: c.x, y: c.y, key: 'race' + X.cp } : null;
  }
  pushMarkers(M) {
    const X = this.race;
    if (X) {
      for (let i = X.cp; i < Math.min(X.list.length, X.cp + 2); i++) {
        const c = X.list[i], last = i === X.list.length - 1;
        M.push({ x: c.x, y: c.y, r: 85, color: i === X.cp ? '#00ff88' : '#ffbe00', label: last ? 'FINISH' : 'CP ' + (i + 1) + '/' + X.list.length });
      }
      return;
    }
    const pos = this.g.player.pos;
    for (const R of RACES) {
      const G = this.raceGrid(R);
      if (Math.abs(G.cx - pos.x) > 4000 || Math.abs(G.cy - pos.y) > 4000) continue;
      const r = this.rec.races[R.id];
      M.push({ x: G.cx, y: G.cy, r: 80, color: r && r.won ? '#ffd23f' : '#ff007f', label: 'RACE · ' + R.name + (r && r.best ? ' · ' + fmtRace(r.best) : '') });
    }
  }

  /* ===== achievements & dailies ===== */
  checkAch() {
    const g = this.g;
    if (g.state !== 'playing' || this.cheated) return;
    for (const [id, name, desc, test] of ACHIEVEMENTS) {
      if (this.ach.has(id)) continue;
      let ok = false; try { ok = !!test(this, g); } catch (e) { ok = false; }
      if (!ok) continue;
      this.ach.add(id); lsSet(ACH_KEY, JSON.stringify([...this.ach]));
      this.addXP(400);
      this.achPop(name, desc);
    }
  }
  todayKey() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  loadDaily() {
    const key = this.todayKey();
    let d = null; try { d = JSON.parse(lsGet(DAILY_KEY)); } catch (e) { d = null; }
    if (!d || d.date !== key || !Array.isArray(d.picks)) d = this.rollDaily(key);
    this.daily = d;
  }
  rollDaily(key) {
    const r = rng32(hashStr('neon' + key)), pool = DAILY_POOL.slice(), picks = [];
    while (picks.length < 3 && pool.length) {
      const i = Math.floor(r() * pool.length), c = pool.splice(i, 1)[0];
      if (c.ok && this.g && !c.ok(this.g)) continue;
      const lvl = Math.floor(r() * 3);
      picks.push({ id: c.id, lvl, prog: 0, done: false });
    }
    return { date: key, picks, all: false };
  }
  dailyDef(p) { return DAILY_POOL.find((d) => d.id === p.id); }
  ev(kind, amt) {
    if (!this.daily || this.cheated) return;
    if (this.daily.date !== this.todayKey()) this.loadDaily();
    let changed = false;
    for (const p of this.daily.picks) {
      const d = this.dailyDef(p); if (!d || p.done || d.ev !== kind) continue;
      const target = d.n[p.lvl];
      p.prog = d.max ? Math.max(p.prog, amt) : p.prog + amt; changed = true;
      if (p.prog >= target) {
        p.done = true; p.prog = target;
        const g = this.g; g.player.addCash(DAILY_CASH[p.lvl], g); this.addXP(DAILY_XP[p.lvl]);
        this.achPop('DAILY CHALLENGE COMPLETE', d.t(target) + '  ·  +$' + DAILY_CASH[p.lvl].toLocaleString(), true);
      }
    }
    if (changed && !this.daily.all && this.daily.picks.length && this.daily.picks.every((p) => p.done)) {
      this.daily.all = true; this.c.dailyAll++; this.g.player.addCash(2500, this.g); this.addXP(2000);
      setTimeout(() => this.achPop('ALL DAILIES DONE', 'Bonus +$2,500 · come back tomorrow for new ones', true), 2400);
    }
    if (changed) { const now = Date.now(); if (!this.dSaveT || now - this.dSaveT > 1500 || kind !== 'km') { this.dSaveT = now; lsSet(DAILY_KEY, JSON.stringify(this.daily)); } }
  }

  /* ===== sound ===== */
  sfx(kind, n) {
    const S = this.g.sound; if (!S || !S.ok) return;
    try {
      // no pings here: these go off while you are hitting things, where a chime sounds like a bell
      if (kind === 'trick') S.tick(0.18);
      else if (kind === 'mult') S.tick(0.32);
      else if (kind === 'bank' || kind === 'lost') return;     // the money flick and the crash itself already say it
      else if (kind === 'whoosh') { S.noise(0.28, 0.22, 'bandpass', 1500, 0, 1.2); S.tone(900, 0.22, 'sine', 0.05, 0, 400); }
      else if (kind === 'trap') { S.tone(1500, 0.08, 'square', 0.08); S.tone(2000, 0.12, 'square', 0.07, 0.09); }
      else if (kind === 'medal') S.missionComplete();
      else if (kind === 'rank') S.missionComplete();
      else if (kind === 'count') S.tone(660, 0.18, 'square', 0.1);
      else if (kind === 'go') S.tone(1320, 0.4, 'square', 0.12);
      else if (kind === 'start') S.checkpoint();
      else if (kind === 'ach') { S.tick(0.35); S.cash(); }
    } catch (e) { /* audio is optional */ }
  }

  /* ===== UI ===== */
  buildUI() {
    const root = document.getElementById('game-root');
    const mk = (tag, id, cls, parent, html) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; if (html) e.innerHTML = html; (parent || root).appendChild(e); return e; };
    const tl = document.getElementById('hud-top-left'), cash = document.getElementById('hud-cash');
    this.rankEl = document.createElement('div'); this.rankEl.id = 'hud-rank';
    this.rankEl.innerHTML = '<b>R1</b><span>STREET RAT</span><i><u></u></i>';
    if (tl && cash) tl.insertBefore(this.rankEl, cash.nextSibling);
    this.hud = mk('div', 'sl-hud');
    this.comboEl = mk('div', 'sl-combo', '', this.hud, '<b class="m">x1</b><div><span class="p">0</span><small class="t"></small><i><u></u></i></div>');
    this.actEl = mk('div', 'sl-act', '', this.hud); this.actEl.hidden = true;
    this.bannerEl = mk('div', 'sl-banner', '', this.hud, '<b></b><span></span>');
    this.achEl = mk('div', 'sl-ach', '', this.hud, '<small>ACHIEVEMENT UNLOCKED</small><b></b><span></span>');
    this.panelEl = mk('div', 'sl-panel', 'overlay'); this.panelEl.hidden = true;
    this.panelEl.addEventListener('click', (e) => this.onPanelClick(e));
    this.panelEl.addEventListener('input', (e) => { const r = e.target.closest('[data-range]'); if (!r) return; Settings.setRange(r.dataset.range, +r.value); const lab = r.parentElement.querySelector('b'); if (lab) lab.textContent = Settings.name(r.dataset.range); });
    this.lastUI = {};
  }
  // results queue up so a rank-up never hides the speed-trap / jump result that caused it; countdowns jump the queue
  banner(big, small, col, dur, now) {
    const item = { big, small: small || '', col: col || '#00f5ff', dur: dur || 2.4 };
    this.bannerLog.push(big + ' | ' + item.small); if (this.bannerLog.length > 12) this.bannerLog.shift();
    if (now) this.bannerQ = [];
    if (!now && this.bannerT > 0.5) { if (this.bannerQ.length < 4) this.bannerQ.push(item); return; }
    this.showBanner(item);
  }
  showBanner(it) {
    const b = this.bannerEl; if (!b) return;
    b.firstChild.textContent = it.big; b.lastChild.textContent = it.small; b.style.setProperty('--c', it.col);
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    this.bannerT = it.dur;
  }
  achPop(name, desc, daily) {
    const a = this.achEl; if (!a) return;
    a.children[0].textContent = daily ? 'CHALLENGES' : 'ACHIEVEMENT UNLOCKED'; a.children[1].textContent = name; a.children[2].textContent = desc;
    a.classList.toggle('daily', !!daily);
    a.classList.remove('show'); void a.offsetWidth; a.classList.add('show');
    clearTimeout(this.achTO); this.achTO = setTimeout(() => a.classList.remove('show'), 4200);
    this.sfx('ach');
  }
  comboDone(text, col) {
    const el = this.comboEl;
    el.classList.add('done'); el.style.setProperty('--c', col);
    el.querySelector('.p').textContent = text; el.querySelector('.t').textContent = '';
    clearTimeout(this.comboTO); this.comboTO = setTimeout(() => { el.classList.remove('done', 'show'); }, 1800);
  }
  comboUI(force) {
    const C = this.combo, el = this.comboEl;
    if (C.pts <= 0) return;
    clearTimeout(this.comboTO); el.classList.remove('done'); el.classList.add('show'); el.style.removeProperty('--c');
    el.querySelector('.m').textContent = 'x' + this.mult;
    el.querySelector('.p').textContent = Math.round(C.pts).toLocaleString();
    el.querySelector('.t').textContent = C.tags.join(' · ');
    el.querySelector('u').style.width = clamp(C.timer / 4 * 100, 0, 100).toFixed(0) + '%';
  }
  // per-frame HUD (called from Game.frame)
  ui(dt) {
    const g = this.g, vis = g.state === 'playing' && !g.panel && !g.mapOpen;
    if (this.hud.hidden === vis) this.hud.hidden = !vis;
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) { this.bannerEl.classList.remove('show'); if (this.bannerQ.length) this.showBanner(this.bannerQ.shift()); } }
    if (!vis) return;
    if (this.combo.pts > 0) this.comboUI();
    // rank badge
    const key = this.rank + ':' + Math.floor(this.xp);
    if (this.lastUI.rank !== key) {
      this.lastUI.rank = key;
      const a = xpFor(this.rank), b = xpFor(this.rank + 1), f = this.rank >= MAX_RANK ? 1 : clamp((this.xp - a) / (b - a), 0, 1);
      this.rankEl.children[0].textContent = 'R' + this.rank; this.rankEl.children[1].textContent = rankTitle(this.rank);
      this.rankEl.querySelector('u').style.width = (f * 100).toFixed(1) + '%';
    }
    // live activity panel
    let act = '';
    const X = this.race;
    if (X) {
      const pos = this.racePos(), lapLen = X.R.cps.length, lap = Math.min(X.R.laps, Math.floor(X.cp / lapLen) + 1);
      act = '<b>' + esc(X.R.name) + '</b><span>' + (X.state === 'count' ? 'GET READY' : 'POS <em>' + pos + '/' + (1 + X.rivals.filter((v) => !v.destroyed && v.ai && v.ai.done !== 'out').length) + '</em>' + (X.R.laps > 1 ? ' · LAP ' + lap + '/' + X.R.laps : '') + ' · CP ' + Math.min(X.cp + 1, X.list.length) + '/' + X.list.length + ' · ' + fmtRace(Math.max(0, g.time - X.startT))) + '</span>';
      if (!g.player.inVehicle && X.state === 'run') act += '<span class="warn">GET BACK IN A CAR — ' + Math.max(0, Math.ceil(8 - X.outT)) + ' s</span>';
    } else if (this.zone) {
      const Z = this.zone, sc = Math.round(Z.score), nm = medalOf(sc, ZONE_MED), next = ZONE_MED[nm];
      act = '<b>DRIFT ZONE · ' + esc(Z.z.name) + '</b><span><em>' + sc.toLocaleString() + '</em> pts · ' + Math.max(0, Math.ceil(ZONE_TIME - Z.t)) + ' s' + (next ? ' · ' + MEDALS[nm + 1] + ' AT ' + next.toLocaleString() : ' · GOLD!') + '</span>';
    }
    if (act !== this.lastUI.act) { this.lastUI.act = act; this.actEl.innerHTML = act; this.actEl.hidden = !act; }
  }

  /* ===== map icons ===== */
  drawMap(c, s, big) {
    const px = (n) => n / s;
    for (const t of TRAPS) {
      const m = medalOf(this.rec.traps[t.id] || 0, t.med);
      c.fillStyle = m ? MEDAL_COL[m] : '#ffd23f'; const w = px(big ? 5 : 3.2);
      c.fillRect(t.x - w, t.y - w, w * 2, w * 2);
    }
    for (const r of this.g.world.ramps) {
      const m = medalOf(this.rec.jumps[r.id] || 0, JUMP_MED), cx = r.x + r.w / 2, cy = r.y + r.h / 2, w = px(big ? 6 : 4);
      c.fillStyle = m ? MEDAL_COL[m] : '#00f5ff'; c.beginPath(); c.moveTo(cx, cy - w); c.lineTo(cx + w, cy + w); c.lineTo(cx - w, cy + w); c.closePath(); c.fill();
    }
    c.lineWidth = px(big ? 2 : 1.6);
    for (const z of ZONES) { const m = medalOf(this.rec.zones[z.id] || 0, ZONE_MED); c.strokeStyle = m ? MEDAL_COL[m] : '#ff007f'; c.strokeRect(z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0); }
    for (const R of RACES) {
      const G = this.raceGrid(R), r = this.rec.races[R.id], w = px(big ? 6 : 4);
      c.fillStyle = '#ffffff'; c.fillRect(G.cx - w, G.cy - w, w * 2, w * 2);
      c.fillStyle = r && r.won ? '#ffd23f' : '#ff007f'; c.fillRect(G.cx - w, G.cy - w, w, w); c.fillRect(G.cx, G.cy, w, w);
      if (big) { c.font = 'bold ' + px(11) + 'px Courier New, monospace'; c.textAlign = 'center'; c.fillStyle = '#ffffff'; const tw = c.measureText(R.name).width / 2 + px(4); c.fillText(R.name, clamp(G.cx, tw, WORLD_SIZE - tw), Math.max(G.cy - px(10), px(14))); }
    }
    if (this.race) { const X = this.race; c.strokeStyle = '#00ff88'; c.lineWidth = px(big ? 2.5 : 2); for (let i = X.cp; i < Math.min(X.list.length, X.cp + 2); i++) { c.beginPath(); c.arc(X.list[i].x, X.list[i].y, px(big ? 8 : 6), 0, 6.283); c.stroke(); } }
  }

  /* ===== 3D: gates, zone posts, underglow ===== */
  render3d(R, B, A, PB, within, pulse, tm, E) {
    const g = this.g, bk = 1 - 0.55 * E.day;
    if (g.state === 'attract') return;
    for (const t of TRAPS) {
      if (!within(t.x, t.y, 2200)) continue;
      const m = medalOf(this.rec.traps[t.id] || 0, t.med), c = cachedRgb(m ? MEDAL_COL[m] : '#ffd23f');
      const ax = t.hz ? t.x : t.x - t.hw, ay = t.hz ? t.y - t.hw : t.y, bx = t.hz ? t.x : t.x + t.hw, by = t.hz ? t.y + t.hw : t.y;
      fxBeam(B, ax, ay, 0, 74, 3.2, 8, [c[0], c[1], c[2], 0.75 * bk], [c[0], c[1], c[2], 0.5 * bk]);
      fxBeam(B, bx, by, 0, 74, 3.2, 8, [c[0], c[1], c[2], 0.75 * bk], [c[0], c[1], c[2], 0.5 * bk]);
      fxWall(B, ax, ay, bx, by, 66, 74, [c[0], c[1], c[2], 0.9 * bk], [c[0], c[1], c[2], 0.9 * bk]);
      fxWall(B, ax, ay, bx, by, 0.4, 2.2, [1, 1, 1, 0.5 * pulse * bk], [1, 1, 1, 0]);
      if (E.day > 0.05) fxWall(A, ax, ay, bx, by, 66, 74, [c[0], c[1], c[2], 0.75 * E.day], [c[0], c[1], c[2], 0.75 * E.day]);
      R.addPt(PB, ax, 74, ay, 26, c, 0.9); R.addPt(PB, bx, 74, by, 26, c, 0.9);
    }
    for (const z of ZONES) {
      if (!within((z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2, 2400)) continue;
      const m = medalOf(this.rec.zones[z.id] || 0, ZONE_MED), c = cachedRgb(m ? MEDAL_COL[m] : '#ff007f'), on = this.zone && this.zone.z === z;
      for (const [x, y] of [[z.x0 + 20, z.y0 + 20], [z.x1 - 20, z.y0 + 20], [z.x1 - 20, z.y1 - 20], [z.x0 + 20, z.y1 - 20]]) {
        if (!within(x, y, 1900)) continue;
        fxBeam(B, x, y, 0, on ? 160 : 90, on ? 4 : 2.6, 8, [c[0], c[1], c[2], (on ? 0.8 : 0.55) * bk], [c[0], c[1], c[2], 0]);
        fxRing(B, x, y, 0.6, 12, 16, 18, [c[0], c[1], c[2], 0.6 * pulse * bk]);
      }
    }
    // underglow on your ride
    if (this.glowKit && this.glow > 0) {
      const pl = g.player;
      for (const v of new Set([pl.inVehicle, pl.personalCar])) {
        if (!v || v.destroyed || v.sunk || !within(v.x, v.y, 1600)) continue;
        const c = this.glowRgb(tm), L = v.spec.width / 2, Wd = v.spec.length / 2, y = (v.vgy || 0) + 0.7, k = (0.85 + 0.15 * pulse) * (1 - 0.6 * E.day);
        const ux = Math.cos(v.angle), uz = Math.sin(v.angle), r = Wd + 20;
        for (const f of [-0.55, 0, 0.55]) fxDisc(B, v.x + ux * L * f, v.y + uz * L * f, y + 0.03 * (f + 1), r, 20, [c[0], c[1], c[2], 0.3 * k], [c[0], c[1], c[2], 0]);
        fxGroundRect(B, v.x, v.y, y + 0.1, L * 0.85, Wd * 0.75, v.angle, [c[0], c[1], c[2], 0.16 * k]);
      }
    }
  }
  glowRgb(tm) {
    const G = GLOWS[this.glow];
    if (G === 'rainbow') { const h = (tm * 0.25) % 1, f = (n) => { const k = (n + h * 6) % 6; return 1 - Math.max(0, Math.min(1, Math.min(k, 4 - k))); }; return [f(5), f(3), f(1)]; }
    return cachedRgb(G || '#00f5ff');
  }
  lights(L, near, E) {
    const g = this.g, pl = g.player;
    if (g.state === 'attract') return;
    if (this.glowKit && this.glow > 0) {
      const c = this.glowRgb(g.time);
      for (const v of new Set([pl.inVehicle, pl.personalCar])) if (v && !v.destroyed && !v.sunk && near(v.x, v.y, 1400)) L.add(v.x, (v.vgy || 0) + 5, v.y, 150, c, 1.1 * (1 - 0.7 * E.day));
    }
  }
  // 2D overlay: labels over gates/ramps/zones + speed lines
  overlay(c, R, W, H) {
    const g = this.g;
    if (g.state !== 'playing' || g.panel) return;
    const cam = g.cam, lab = (x, y, h, text, col) => {
      const d = Math.hypot(x - cam.x, y - cam.y); if (d > 1500) return;
      const p = R.project(x, h, y); if (!p.vis) return;
      if ((p.x < 400 && p.y < 230) || (p.x > W - 210 && p.y < 240) || p.y > H - 120) return;   // keep clear of the HUD
      const s = clamp(1.25 - d / 2600, 0.7, 1.1);
      c.font = 'bold ' + Math.round(11 * s) + 'px Courier New, monospace'; c.textAlign = 'center';
      const tw = c.measureText(text).width + 12; c.fillStyle = 'rgba(3,6,14,0.7)'; c.fillRect(p.x - tw / 2, p.y - 12, tw, 17);
      c.fillStyle = col; c.fillText(text, p.x, p.y);
    };
    for (const t of TRAPS) { const b = this.rec.traps[t.id], m = medalOf(b || 0, t.med); lab(t.x, t.y, 96, 'SPEED TRAP' + (b ? ' · ' + spdTxt(b) : ' · ' + spdTxt(t.med[0]) + '+'), m ? MEDAL_COL[m] : '#ffd23f'); }
    for (const r of g.world.ramps) { const b = this.rec.jumps[r.id], m = medalOf(b || 0, JUMP_MED); lab(r.x + r.w / 2, r.y + r.h / 2, 60, 'STUNT JUMP' + (b ? ' · ' + Math.round(b) + ' m' : ' · ' + JUMP_MED[0] + ' m+'), m ? MEDAL_COL[m] : '#00f5ff'); }
    if (!this.race) for (const z of ZONES) { const b = this.rec.zones[z.id], m = medalOf(b || 0, ZONE_MED); lab(z.x0 + 20, z.y0 + 20, 110, 'DRIFT ZONE · ' + z.name + (b ? ' · ' + b.toLocaleString() : ''), m ? MEDAL_COL[m] : '#ff007f'); }
    // speed lines
    const v = g.player.inVehicle;
    if (Settings.speedfx && v && !v.destroyed) {
      const boost = v.nitroActive && v.nitro > 0 && v.throttle > 0;
      const k = clamp((v.speed - 560) / 520, 0, 1) * 0.85 + (boost ? 0.35 : 0);
      if (k > 0.04) {
        const cx = W / 2, cy = H * 0.46, diag = Math.hypot(W, H) / 2, n = Math.round(10 + 34 * k);
        c.lineWidth = 1.4; c.strokeStyle = boost ? 'rgba(120,240,255,' + (0.1 + 0.22 * k).toFixed(3) + ')' : 'rgba(220,235,255,' + (0.06 + 0.16 * k).toFixed(3) + ')';
        c.beginPath();
        for (let i = 0; i < n; i++) {
          const a = Math.random() * 6.283, r0 = diag * (0.48 + Math.random() * 0.4), len = (40 + Math.random() * 140) * k;
          c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len));
        }
        c.stroke();
      }
    }
  }

  /* ===== panels: garage, career, settings ===== */
  openPanel(kind, tab) {
    const g = this.g;
    if (g.state !== 'playing' && kind !== 'settings') return;
    this.panelFrom = g.controlsOpen ? 'menu' : null;
    if (g.controlsOpen) g.toggleControls(false);
    g.panel = kind; this.tab = tab || this.tab || 'overview';
    if (g.touch) g.touch.releaseAll();
    g.setPaused();
    this.renderPanel();
    this.panelEl.hidden = false;
  }
  closePanel() {
    const g = this.g;
    if (!g.panel) return;
    if (g.panel === 'photo') { this.photo.exit(); return; }
    g.panel = null; this.panelEl.hidden = true;
    if (this.panelFrom === 'menu' && g.state === 'playing') g.toggleControls(true);
    this.panelFrom = null;
    g.setPaused();
  }
  renderPanel() {
    const k = this.g.panel;
    if (k === 'garage') this.panelEl.innerHTML = this.garageHTML();
    else if (k === 'career') this.panelEl.innerHTML = this.careerHTML();
    else if (k === 'settings') this.panelEl.innerHTML = this.settingsHTML();
    else if (k === 'story') this.panelEl.innerHTML = this.g.story.logHTML();
  }
  onPanelClick(e) {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    e.preventDefault();
    const act = b.dataset.act, arg = b.dataset.arg, g = this.g;
    if (act === 'close') { this.closePanel(); return; }
    if (act === 'story') { g.story.action(arg); return; }
    if (act === 'tab') { this.tab = arg; this.renderPanel(); return; }
    if (act === 'repair') { g.doSpray(); this.retune(); }
    else if (act === 'buy') this.buyTune(arg);
    else if (act === 'glowkit') this.buyGlowKit();
    else if (act === 'glow') { this.glow = +arg; g.toast('UNDERGLOW: ' + GLOW_NAMES[this.glow]); g.sound.click(1200); }
    else if (act === 'ride') this.setRide();
    else if (act === 'set') { const n = Settings.cycle(arg); g.toast(Settings.def(arg).label.toUpperCase() + ': ' + n); g.sound.click(1000); }
    else if (act === 'photo') { this.closePanel(); this.photo.enter(); return; }
    this.renderPanel();
  }
  buyTune(id) {
    const g = this.g, t = TUNE.find((x) => x.id === id), lv = this.tune[id];
    if (!t || lv >= t.max) return;
    if (this.rank < t.rank[lv]) { g.toast(t.name + ' ' + (lv + 1) + ' NEEDS RANK ' + t.rank[lv]); return; }
    if (g.player.cash < t.price[lv]) { g.toast('NOT ENOUGH CASH — ' + t.name + ' ' + (lv + 1) + ' $' + t.price[lv].toLocaleString()); g.sound.click(300); return; }
    g.player.addCash(-t.price[lv]); this.tune[id] = lv + 1;
    this.retune(); this.addXP(250);
    g.toast(t.name + ' UPGRADED TO LEVEL ' + (lv + 1)); g.sound.cash();
    if (g.save) g.save.write();
  }
  buyGlowKit() {
    const g = this.g;
    if (this.glowKit) return;
    if (g.player.cash < GLOW_KIT_PRICE) { g.toast('UNDERGLOW KIT NEEDS $' + GLOW_KIT_PRICE.toLocaleString()); return; }
    g.player.addCash(-GLOW_KIT_PRICE); this.glowKit = true; this.glow = this.glow || 1;
    g.toast('UNDERGLOW KIT FITTED — PICK A COLOUR'); g.sound.cash();
    if (g.save) g.save.write();
  }
  setRide() {
    const g = this.g, p = g.player, v = p.inVehicle;
    if (!v || v.spec.army) { g.toast('DRIVE THE CAR YOU WANT INTO THE GARAGE'); return; }
    const old = p.personalCar;
    if (old && old !== v) old.isPersonal = false;
    v.isPersonal = true; p.personalCar = v; this.ride = v.specId;
    g.toast(VEHICLES[v.specId].name + ' IS NOW YOUR VALET RIDE'); g.sound.click(1300);
    if (g.save) g.save.write();
  }
  carStats(spec) {
    const k = (n) => Math.round(n);
    return { top: k(spec.maxSpeed * 0.25), boost: k(spec.nitroMaxSpeed * 0.25), grip: (spec.gripNormal).toFixed(1), brake: k(spec.brakeForce), hp: k(spec.maxHp) };
  }
  garageHTML() {
    const g = this.g, p = g.player, v = p.inVehicle, base = v ? (v.spec.base || v.spec) : VEHICLES[this.ride0()];
    const cur = this.carStats(tunedSpec(base, this.tune));
    const rows = TUNE.map((t) => {
      const lv = this.tune[t.id], maxed = lv >= t.max, need = maxed ? 0 : t.rank[lv], price = maxed ? 0 : t.price[lv];
      const next = maxed ? null : this.carStats(tunedSpec(base, Object.assign({}, this.tune, { [t.id]: lv + 1 })));
      const pips = Array.from({ length: t.max }, (_, i) => '<i class="' + (i < lv ? 'on' : '') + '"></i>').join('');
      const delta = !next ? 'MAXED' : t.id === 'engine' ? spdTxt(cur.top) + ' → ' + spdTxt(next.top) : t.id === 'nitro' ? 'BOOST ' + spdTxt(cur.boost) + ' → ' + spdTxt(next.boost) : t.id === 'grip' ? 'GRIP ' + cur.grip + ' → ' + next.grip : t.id === 'brakes' ? 'BRAKES ' + cur.brake + ' → ' + next.brake : 'HULL ' + cur.hp + ' → ' + next.hp;
      const btn = maxed ? '<button disabled>MAXED</button>' : this.rank < need ? '<button disabled>RANK ' + need + '</button>' : '<button data-act="buy" data-arg="' + t.id + '"' + (p.cash < price ? ' class="poor"' : '') + '>$' + price.toLocaleString() + '</button>';
      return '<div class="tune-row"><div><b>' + t.name + '</b><small>' + t.desc + '</small></div><div class="pips">' + pips + '</div><div class="delta">' + delta + '</div>' + btn + '</div>';
    }).join('');
    const glow = this.glowKit
      ? '<div class="swatches">' + GLOWS.map((c, i) => '<button data-act="glow" data-arg="' + i + '" class="sw' + (i === this.glow ? ' sel' : '') + '" style="--sw:' + (c === 'rainbow' ? 'linear-gradient(90deg,#ff2a4b,#ffbe00,#00ff88,#00f5ff,#b026ff)' : (c || 'transparent')) + '" title="' + GLOW_NAMES[i] + '">' + (c ? '' : 'OFF') + '</button>').join('') + '</div>'
      : '<button data-act="glowkit"' + (p.cash < GLOW_KIT_PRICE ? ' class="poor"' : '') + '>FIT UNDERGLOW KIT — $' + GLOW_KIT_PRICE.toLocaleString() + '</button>';
    const canRide = v && !v.spec.army && v.specId !== this.ride;
    return '<div class="glass sl-glass"><h1>NEON GARAGE</h1><div class="sub">' + esc(g.world.getDistrictName(p.pos.x, p.pos.y)) + ' · CASH $' + Math.floor(p.cash).toLocaleString() + ' · RANK ' + this.rank + ' ' + rankTitle(this.rank) + '</div>' +
      '<div class="sl-sec"><h3>' + esc(v ? VEHICLES[v.specId].name : 'ON FOOT') + '</h3>' + (v ? '<div class="sl-line">HULL ' + Math.round(v.hp) + '/' + Math.round(v.maxHp) + ' · TOP ' + spdTxt(cur.top) + ' · BOOST ' + spdTxt(cur.boost) + '</div>' : '') +
      '<div class="sl-btns"><button data-act="repair"' + (v ? '' : ' disabled') + '>REPAIR &amp; RESPRAY — $250 (WIPES HEAT IF UNSEEN)</button>' + (canRide ? '<button data-act="ride">MAKE THIS MY VALET RIDE</button>' : '') + '</div>' +
      '<div class="sl-line dim">Valet ride: ' + esc(VEHICLES[this.ride0()].name) + '</div></div>' +
      '<div class="sl-sec"><h3>PERFORMANCE <small>— fitted to every car you drive</small></h3>' + rows + '</div>' +
      '<div class="sl-sec"><h3>UNDERGLOW</h3>' + glow + '</div>' +
      '<button class="sl-close" data-act="close">[ BACK TO THE STREETS — ESC ]</button></div>';
  }
  careerHTML() {
    const g = this.g, tabs = [['overview', 'CAREER'], ['daily', 'DAILY'], ['records', 'RECORDS'], ['ach', 'ACHIEVEMENTS'], ['cars', 'GARAGE LOG']];
    const tab = tabs.some((t) => t[0] === this.tab) ? this.tab : 'overview';
    let body = '';
    const a = xpFor(this.rank), b = xpFor(this.rank + 1), f = this.rank >= MAX_RANK ? 1 : clamp((this.xp - a) / (b - a), 0, 1);
    if (tab === 'overview') {
      body = '<div class="sl-rankbig"><b>R' + this.rank + '</b><div><span>' + rankTitle(this.rank) + '</span><i><u style="width:' + (f * 100).toFixed(1) + '%"></u></i><small>' + (this.rank >= MAX_RANK ? 'MAX RANK' : Math.floor(this.xp - a).toLocaleString() + ' / ' + (b - a).toLocaleString() + ' XP TO RANK ' + (this.rank + 1)) + '</small></div></div>' +
        '<div class="sl-grid">' + [['Street cred banked', this.cred.toLocaleString()], ['Best combo', this.c.bestCombo.toLocaleString()], ['Best multiplier', 'x' + this.c.bestMult], ['Near misses', this.c.nearMiss], ['Takedowns', this.c.takedowns], ['Stunt jumps landed', this.c.jumps], ['Street races won', this.racesWon() + ' / ' + RACES.length], ['Achievements', this.ach.size + ' / ' + ACHIEVEMENTS.length], ['Vehicles driven', this.seen.size + ' / ' + Object.keys(VEHICLES).length], ['Upgrades fitted', this.tuneTotal() + ' / ' + TUNE.reduce((n, t) => n + t.max, 0)]].map(([k, v]) => '<div><span>' + k + '</span><b>' + v + '</b></div>').join('') + '</div>' +
        '<div class="sl-line dim">How to earn cred: near misses, drifts, big air, top speed, takedowns and escaping the cops all chain into a combo. Keep it going (x1 → x10), then it banks as XP and cash. A hard crash loses it.</div>';
    } else if (tab === 'daily') {
      if (this.daily.date !== this.todayKey()) this.loadDaily();
      const now = new Date(), mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), left = Math.max(0, (mid - now) / 1000);
      body = '<div class="sl-line">New challenges in ' + Math.floor(left / 3600) + 'h ' + Math.floor(left % 3600 / 60) + 'm. Finish all three for a $2,500 bonus.</div>' + this.daily.picks.map((p) => {
        const d = this.dailyDef(p); if (!d) return '';
        const n = d.n[p.lvl], fr = clamp(p.prog / n, 0, 1), shown = d.id === 'km' ? p.prog.toFixed(1) : (d.id === 'trap' ? spdNum(p.prog) : Math.floor(p.prog).toLocaleString());
        return '<div class="sl-daily' + (p.done ? ' done' : '') + '"><div><b>' + esc(d.t(n)) + '</b><small>' + ['EASY', 'MEDIUM', 'HARD'][p.lvl] + ' · $' + DAILY_CASH[p.lvl].toLocaleString() + ' + ' + DAILY_XP[p.lvl].toLocaleString() + ' XP</small></div><i><u style="width:' + (fr * 100).toFixed(0) + '%"></u></i><em>' + (p.done ? 'DONE' : (d.max ? (p.prog ? shown : '—') : shown + ' / ' + (d.id === 'trap' ? spdNum(n) : n.toLocaleString()))) + '</em></div>';
      }).join('');
    } else if (tab === 'records') {
      const md = (m) => m ? '<em style="color:' + MEDAL_COL[m] + '">' + MEDALS[m] + '</em>' : '<em class="dim">—</em>';
      body = '<h3>STREET RACES</h3>' + RACES.map((R) => { const r = this.rec.races[R.id]; return '<div class="sl-rec"><span>' + R.name + ' <small>' + (R.laps > 1 ? R.laps + ' LAPS' : 'SPRINT') + '</small></span><b>' + (r && r.best ? fmtTime(r.best) : '—') + '</b>' + (r && r.won ? '<em style="color:#ffd23f">WON ×' + r.wins + '</em>' : '<em class="dim">—</em>') + '</div>'; }).join('') +
        '<h3>SPEED TRAPS <small>' + TRAPS[0].med.map((x) => spdNum(x)).join(' / ') + ' expressway · ' + TRAPS[4].med.map((x) => spdNum(x)).join(' / ') + ' city (' + spdUnit() + ')</small></h3>' + TRAPS.map((t) => { const b = this.rec.traps[t.id]; return '<div class="sl-rec"><span>' + t.name + '</span><b>' + (b ? spdTxt(b) : '—') + '</b>' + md(medalOf(b || 0, t.med)) + '</div>'; }).join('') +
        '<h3>STUNT JUMPS <small>' + JUMP_MED.join(' / ') + ' m</small></h3>' + g.world.ramps.map((r) => { const b = this.rec.jumps[r.id]; return '<div class="sl-rec"><span>' + esc(r.name || r.id) + '</span><b>' + (b ? Math.round(b) + ' m' : '—') + '</b>' + md(medalOf(b || 0, JUMP_MED)) + '</div>'; }).join('') +
        '<h3>DRIFT ZONES <small>' + ZONE_MED.join(' / ') + ' pts in ' + ZONE_TIME + ' s</small></h3>' + ZONES.map((z) => { const b = this.rec.zones[z.id]; return '<div class="sl-rec"><span>' + z.name + '</span><b>' + (b ? b.toLocaleString() : '—') + '</b>' + md(medalOf(b || 0, ZONE_MED)) + '</div>'; }).join('');
    } else if (tab === 'ach') {
      body = '<div class="sl-ach-grid">' + ACHIEVEMENTS.map(([id, n, d]) => '<div class="' + (this.ach.has(id) ? 'got' : '') + '"><b>' + esc(n) + '</b><small>' + esc(d) + '</small></div>').join('') + '</div>';
    } else if (tab === 'cars') {
      body = '<div class="sl-line">Every vehicle you get behind the wheel of is logged here. Drive a car into a Chop-Shop garage to make it your valet ride.</div><div class="sl-cars">' + Object.keys(VEHICLES).map((id) => '<div class="' + (this.seen.has(id) ? 'got' : '') + (id === this.ride ? ' ride' : '') + '"><b>' + esc(VEHICLES[id].name) + '</b><small>' + (this.seen.has(id) ? 'TOP ' + spdTxt(VEHICLES[id].maxSpeed * 0.25) + (id === this.ride ? ' · VALET RIDE' : '') : 'NOT DRIVEN YET') + '</small></div>').join('') + '</div>';
    }
    return '<div class="glass sl-glass"><h1>STREET LEGEND</h1><div class="sl-tabs">' + tabs.map(([id, n]) => '<button data-act="tab" data-arg="' + id + '"' + (id === tab ? ' class="sel"' : '') + '>' + n + '</button>').join('') + '</div><div class="sl-body">' + body + '</div><button class="sl-close" data-act="close">[ CLOSE — ESC ]</button></div>';
  }
  settingsHTML() {
    return '<div class="glass sl-glass"><h1>SETTINGS</h1><div class="sub">Saved on this device</div>' + Settings.defs.map((d) => d.range
      ? '<div class="sl-set"><span>' + d.label + '</span><div class="sl-range"><input type="range" min="' + d.range[0] + '" max="' + d.range[1] + '" step="' + d.range[2] + '" value="' + Settings[d.id] + '" data-range="' + d.id + '" aria-label="' + d.label + '"><b>' + Settings.name(d.id) + '</b></div></div>'
      : '<div class="sl-set"><span>' + d.label + '</span><button data-act="set" data-arg="' + d.id + '">' + Settings.name(d.id) + '</button></div>').join('') +
      (this.g.state === 'playing' ? '<div class="sl-btns"><button data-act="photo">PHOTO MODE — C</button></div>' : '') + '<button class="sl-close" data-act="close">[ DONE — ESC ]</button></div>';
  }
}

/* ---------- photo mode ---------- */
const PHOTO_FILTERS = [
  ['NONE', ''], ['NOIR', 'grayscale(1) contrast(1.3) brightness(1.05)'], ['VAPOR', 'hue-rotate(-28deg) saturate(1.7) contrast(1.06)'],
  ['GOLDEN', 'sepia(.5) saturate(1.5) brightness(1.06)'], ['MATRIX', 'grayscale(1) sepia(1) hue-rotate(75deg) saturate(3.2) brightness(.95)'], ['VIVID', 'saturate(1.7) contrast(1.15)']
];
class PhotoMode {
  constructor(g, S) {
    this.g = g; this.S = S; this.on = false; this.filter = 0; this.ptrs = new Map();
    const bar = this.bar = document.createElement('div'); bar.id = 'photo-bar'; bar.hidden = true;
    bar.innerHTML = '<b>PHOTO MODE</b><button data-p="filter">FILTER: NONE</button><button data-p="zin">ZOOM +</button><button data-p="zout">ZOOM −</button><button data-p="fov">LENS: 58°</button><button data-p="time">TIME</button><button data-p="snap" class="snap">● SNAP</button><button data-p="exit">EXIT — C</button><small>Drag to orbit · wheel / pinch to zoom · arrows / WASD to orbit and tilt</small>';
    document.getElementById('game-root').appendChild(bar);
    bar.addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (b) { e.preventDefault(); this.cmd(b.dataset.p); } });
    const prev = this.prev = document.createElement('div'); prev.id = 'photo-prev'; prev.className = 'overlay'; prev.hidden = true;
    prev.innerHTML = '<div class="glass"><img alt="Your photo"><div class="sl-btns"><button class="dl" data-q="save">SAVE IMAGE</button><button data-q="back">KEEP SHOOTING</button></div><small>You can also right-click (or press and hold on iPad) the picture to save it.</small></div>';
    document.getElementById('game-root').appendChild(prev);
    prev.addEventListener('click', (e) => {
      const b = e.target.closest('[data-q]'); if (!b) return;
      e.preventDefault();
      if (b.dataset.q === 'back') prev.hidden = true; else this.save();
    });
    const cv = g.canvas;
    cv.addEventListener('pointerdown', (e) => { if (!this.on || !this.prev.hidden) return; this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } if (this.ptrs.size === 2) { const [a, b] = [...this.ptrs.values()]; this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, dist: this.dist }; } });
    cv.addEventListener('pointermove', (e) => {
      if (!this.on || !this.ptrs.has(e.pointerId)) return;
      const o = this.ptrs.get(e.pointerId), dx = e.clientX - o.x, dy = e.clientY - o.y; this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.ptrs.size >= 2 && this.pinch) { const [a, b] = [...this.ptrs.values()]; this.dist = clamp(this.pinch.dist * this.pinch.d / (Math.hypot(a.x - b.x, a.y - b.y) || 1), 40, 900); return; }
      this.yaw += dx * 0.006 * Settings.sens; this.tilt = clamp(this.tilt + dy * 0.004 * Settings.sens, 0.02, 1.35);
    });
    const up = (e) => { this.ptrs.delete(e.pointerId); if (this.ptrs.size < 2) this.pinch = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { if (!this.on) return; e.preventDefault(); this.yaw -= clamp(e.deltaX, -120, 120) * 0.004 * Settings.sens; this.dist = clamp(this.dist * Math.exp(clamp(e.deltaY, -120, 120) * 0.0012), 40, 900); }, { passive: false });
  }
  target() { const p = this.g.player; return p.inVehicle || p; }
  enter() {
    const g = this.g;
    if (this.on || g.state !== 'playing') return;
    if (g.controlsOpen) g.toggleControls(false);
    this.on = true; g.panel = 'photo';
    const c = g.cam;
    this.saved = { yaw: c.yaw, dist: c.dist, useDist: c.useDist, height: c.height, look: c.look, ty: c.ty, fov: c.fov, x: c.x, y: c.y };
    this.yaw = c.yaw; this.dist = 190; this.tilt = 0.38; this.fov = 58;
    g.hud.setVisible(false); if (g.touch) g.touch.releaseAll(); document.body.classList.add('photo-on');
    this.bar.hidden = false; this.applyFilter(); this.sync();
    g.setPaused();
  }
  exit() {
    const g = this.g;
    if (!this.on) return;
    this.on = false; g.panel = null; this.bar.hidden = true; this.prev.hidden = true; document.body.classList.remove('photo-on');
    Object.assign(g.cam, this.saved || {});
    g.canvas.style.filter = ''; if (g.renderer.fxCanvas) g.renderer.fxCanvas.style.filter = '';
    g.hud.setVisible(g.state === 'playing');
    g.setPaused();
  }
  applyFilter() {
    const f = PHOTO_FILTERS[this.filter][1];
    this.g.canvas.style.filter = f; if (this.g.renderer.fxCanvas) this.g.renderer.fxCanvas.style.filter = f;
  }
  sync() {
    const b = this.bar.querySelectorAll('button');
    b[0].textContent = 'FILTER: ' + PHOTO_FILTERS[this.filter][0]; b[3].textContent = 'LENS: ' + Math.round(this.fov) + '°';
  }
  cmd(p) {
    const g = this.g;
    if (p === 'filter') { this.filter = (this.filter + 1) % PHOTO_FILTERS.length; this.applyFilter(); }
    else if (p === 'zin') this.dist = clamp(this.dist * 0.8, 40, 900);
    else if (p === 'zout') this.dist = clamp(this.dist * 1.25, 40, 900);
    else if (p === 'fov') this.fov = this.fov >= 90 ? 30 : this.fov + 15;
    else if (p === 'time') g.cycleTime();
    else if (p === 'snap') this.snap();
    else if (p === 'exit') this.exit();
    this.sync();
  }
  // runs every frame while on (the world is frozen)
  update(dt) {
    if (!this.on) return;
    const g = this.g, c = g.cam, t = this.target();
    if (Input.down('ArrowLeft') || Input.down('KeyA')) this.yaw -= 1.6 * dt;
    if (Input.down('ArrowRight') || Input.down('KeyD')) this.yaw += 1.6 * dt;
    if (Input.down('ArrowUp') || Input.down('KeyW')) this.tilt = clamp(this.tilt + 0.8 * dt, 0.02, 1.35);
    if (Input.down('ArrowDown') || Input.down('KeyS')) this.tilt = clamp(this.tilt - 0.8 * dt, 0.02, 1.35);
    if (Input.down('Equal') || Input.down('KeyE')) this.dist = clamp(this.dist * (1 - 1.2 * dt), 40, 900);
    if (Input.down('Minus') || Input.down('KeyQ')) this.dist = clamp(this.dist * (1 + 1.2 * dt), 40, 900);
    const gy = (t.vgy || 0) + 12;
    c.x = t.x; c.y = t.y; c.yaw = this.yaw;
    let hd = this.dist * Math.cos(this.tilt);
    const eh = gy + 6 + this.dist * Math.sin(this.tilt);
    if (eh < 150) { const ray = raycastSegment(t.x, t.y, t.x - Math.cos(this.yaw) * hd, t.y - Math.sin(this.yaw) * hd, g.world.spatial); if (ray.hit) hd = Math.max(28, Math.hypot(ray.x - t.x, ray.y - t.y) - 16); }   // stay out of buildings
    c.dist = c.useDist = hd; c.height = eh;
    c.look = 0; c.ty = gy; c.fov = this.fov; c.shakeX = c.shakeY = 0; c.trauma = 0;
  }
  snap() {
    const g = this.g, R = g.renderer, src = g.canvas;
    try {
      R.render(g);
      const W = src.width, H = src.height, out = document.createElement('canvas'); out.width = W; out.height = H;
      const x = out.getContext('2d'), f = PHOTO_FILTERS[this.filter][1];
      if (f && 'filter' in x) x.filter = f;
      x.drawImage(src, 0, 0, W, H);
      if (R.fxCanvas) x.drawImage(R.fxCanvas, 0, 0, W, H);
      x.filter = 'none';
      const s = Math.max(1, W / 1200);
      x.font = 'bold ' + Math.round(14 * s) + 'px Courier New, monospace'; x.textAlign = 'right';
      x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillText('NEON OVERDRIVE // MIDNIGHT CITY', W - 16 * s + 1, H - 16 * s + 1);
      x.fillStyle = 'rgba(0,245,255,0.85)'; x.fillText('NEON OVERDRIVE // MIDNIGHT CITY', W - 16 * s, H - 16 * s);
      const url = out.toDataURL('image/png');
      this.lastShot = url;
      this.shotName = 'neon-overdrive-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.png';
      this.prev.querySelector('img').src = url;
      this.prev.hidden = false;
      this.S.c.photos++; this.S.checkAch();
      g.sound.click(1600);
    } catch (e) { g.toast('COULD NOT CAPTURE THE PHOTO'); }
  }
  save() {
    const g = this.g, url = this.lastShot; if (!url) return;
    const a = document.createElement('a'); a.href = url; a.download = this.shotName; document.body.appendChild(a); a.click(); a.remove();   // the plain index.html file
  }
}

/* ---------- mouse look: click the game to lock the pointer, then the mouse / trackpad turns the camera ---------- */
const CROSS_Y = 0.42;   // crosshair height on screen (fraction of height)
class MouseLook {
  constructor(g) {
    this.g = g; this.hintT = 0;
    const cv = g.canvas, root = document.getElementById('game-root');
    this.cross = document.createElement('div'); this.cross.id = 'crosshair'; this.cross.hidden = true; root.appendChild(this.cross);
    this.hint = document.createElement('div'); this.hint.id = 'ml-hint'; this.hint.hidden = true;
    this.hint.textContent = 'CLICK THE GAME TO LOOK & AIM WITH THE MOUSE  ·  ESC FREES THE POINTER';
    root.appendChild(this.hint);
    this.noLock = false; this.everLocked = false; this.drag = null;
    cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !Settings.mlook || g.state !== 'playing' || g.frozen || Input.locked || Input.touchOn) return;
      Input.eatClick = true;   // this click grabs the pointer (or starts a drag); it doesn't fire by itself
      if (this.noLock) this.startDrag(e); else this.lock();
    });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === cv) this.everLocked = true; });
    document.addEventListener('pointerlockerror', () => this.lockFailed());
    window.addEventListener('pointermove', (e) => {
      const d = this.drag; if (!d || e.pointerType !== 'mouse') return;
      if (!d.look && !d.fire && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) { d.look = true; clearTimeout(d.timer); }
      if (d.look) { Input.swipeX += e.clientX - d.x; Input.swipeY += e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; }
    });
    const end = (e) => {
      const d = this.drag; if (!d || e.pointerType !== 'mouse') return;
      this.drag = null; clearTimeout(d.timer);
      if (!d.look && !d.fire) { Input.clicked = true; Input.mouseDown = true; setTimeout(() => { if (!this.drag) Input.mouseDown = false; }, 70); }   // a plain click still fires
      else Input.mouseDown = false;
    };
    window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }
  // drag = look, click = fire, press and hold still = keep firing
  startDrag(e) {
    const d = this.drag = { x: e.clientX, y: e.clientY, look: false, fire: false, timer: 0 };
    d.timer = setTimeout(() => { if (this.drag === d && !d.look) { d.fire = true; Input.mouseDown = true; Input.clicked = true; } }, 180);
  }
  lock() {
    const cv = this.g.canvas;
    if (!cv.requestPointerLock) { this.lockFailed(); return; }
    try { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(() => this.lockFailed()); } catch (e) { this.lockFailed(); }
  }
  lockFailed() {
    Input.eatClick = false;
    if (this.everLocked || this.noLock) return;   // (a quick re-lock after ESC can be refused once: that's not a ban)
    this.noLock = true; this.hintT = 0;
    this.hint.textContent = 'DRAG (OR TWO-FINGER SWIPE) TO LOOK AROUND  ·  CLICK TO FIRE';
    this.g.toast('MOUSE CAPTURE IS BLOCKED HERE — DRAG TO LOOK INSTEAD');
  }
  update() {
    const g = this.g, active = g.state === 'playing' && !g.frozen;
    if (Input.locked && (!active || !Settings.mlook)) { try { document.exitPointerLock(); } catch (e) { /* ok */ } }
    const cross = Input.locked && active;
    if (this.cross.hidden === cross) this.cross.hidden = !cross;
    if (cross) this.cross.classList.toggle('car', !!g.player.inVehicle);
    const hint = Settings.mlook && active && !Input.locked && !Input.touchOn && Input.lastDevice === 'mouse' && this.hintT < 14;
    if (hint) this.hintT += g.realDt;
    if (this.hint.hidden === hint) this.hint.hidden = !hint;
  }
}
