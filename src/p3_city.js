
/* ---------------------------- SECTION 4: CITY WORLD ---------------------------- */
const DISTRICTS = {
  DOWNTOWN: 'DOWNTOWN NEON CORE',
  MARKET: 'NIGHT MARKET // CHINATOWN',
  CORP: 'CORPORATE PLAZA & HELIPADS',
  HARBOR: 'INDUSTRIAL HARBOR & DOCKS',
  CANAL: 'CANAL PROMENADE',
  OUT: 'OVERDRIVE OUTSKIRTS',
  SKY: 'SKYLINE HEIGHTS & PARKS',
  MARINA: 'SUNSET MARINA',
  AIR: 'AIRFIELD & SKYPORT',
  BEACH: 'NEON BEACH & PIERS',
  FORT: 'FORT HALO // ARMY ZONE',
  SLUMS: 'RUSTLINE DISTRICT',
  GARDENS: 'EMERALD GARDENS'
};
const DISTRICT_STYLE = {
  [DISTRICTS.DOWNTOWN]: { wall: '#0a0f1f', roof: '#141b32', floor: '#0a0e1b', trims: ['#00f5ff', '#ff007f', '#b026ff', '#00f5ff'], map: '#16345a' },
  [DISTRICTS.MARKET]:   { wall: '#1a0e1c', roof: '#27132a', floor: '#120a16', trims: ['#ff007f', '#ffbe00', '#ff007f', '#b026ff'], map: '#5a1a44' },
  [DISTRICTS.CORP]:     { wall: '#0c1626', roof: '#182740', floor: '#0b1220', trims: ['#00f5ff', '#7ad7ff', '#00f5ff', '#b026ff'], map: '#164a5a' },
  [DISTRICTS.HARBOR]:   { wall: '#15171a', roof: '#1e2327', floor: '#0d0f12', trims: ['#ffbe00', '#ff7a00', '#ffbe00', '#00f5ff'], map: '#5a4a16' },
  [DISTRICTS.CANAL]:    { wall: '#0b1424', roof: '#14213a', floor: '#0a1220', trims: ['#00f5ff', '#b026ff', '#00f5ff', '#ff007f'], map: '#16405a' },
  [DISTRICTS.OUT]:      { wall: '#10131d', roof: '#1a1e2c', floor: '#0b0e17', trims: ['#ff007f', '#ffbe00', '#00f5ff', '#b026ff'], map: '#28285a' },
  [DISTRICTS.SKY]:      { wall: '#0d1428', roof: '#1a2440', floor: '#0b1424', trims: ['#00ff88', '#00f5ff', '#7ad7ff', '#b026ff'], map: '#1a5a4a' },
  [DISTRICTS.MARINA]:   { wall: '#10192a', roof: '#1c2a44', floor: '#0b1522', trims: ['#ff7a00', '#ffbe00', '#00f5ff', '#ff007f'], map: '#5a3a1e' },
  [DISTRICTS.AIR]:      { wall: '#15191f', roof: '#232a34', floor: '#0c0f14', trims: ['#00f5ff', '#ffffff', '#ffbe00', '#00f5ff'], map: '#3a4a5a' },
  [DISTRICTS.BEACH]:    { wall: '#1a1830', roof: '#2a2448', floor: '#14122a', trims: ['#ff007f', '#00f5ff', '#ffbe00', '#ff7a00'], map: '#6a3a6a' },
  [DISTRICTS.FORT]:     { wall: '#1a2216', roof: '#262f20', floor: '#0e130c', trims: ['#ffbe00', '#ff2a4b', '#00ff88', '#ffbe00'], map: '#3f4f2a' },
  [DISTRICTS.SLUMS]:    { wall: '#181513', roof: '#221d19', floor: '#0e0c0b', trims: ['#ff7a00', '#ff2a4b', '#ffbe00', '#b026ff'], map: '#5a3a28' },
  [DISTRICTS.GARDENS]:  { wall: '#0e1c1a', roof: '#17302c', floor: '#0a1613', trims: ['#00ff88', '#7ad7ff', '#00f5ff', '#ffbe00'], map: '#1f6a48' }
};
const NEONS = ['#00f5ff', '#ff007f', '#ffbe00', '#b026ff', '#00ff88'];

class CityWorld {
  constructor() {
    this.rng = mulberry32(2026);
    this.buildings = []; this.bollards = []; this.waterZones = []; this.barriers = [];
    this.bridges = []; this.ramps = []; this.alleys = []; this.terminals = []; this.lasers = [];
    this.lanterns = []; this.blocks = []; this.lamps = []; this.ladders = []; this.highways = [];
    this.roadNodes = []; this.trees = []; this.trunks = []; this.runways = [];
    this.chopShops = [{ x: 2000, y: 2000 }, { x: 6000, y: 3600 }, { x: 3600, y: 6800 }, { x: 9200, y: 4400 }, { x: 2800, y: 8400 }, { x: 12400, y: 3600 }, { x: 6000, y: 12400 }];
    this.blackMarkets = [{ x: 5200, y: 1950 }, { x: 2800, y: 4350 }, { x: 6100, y: 6100 }, { x: 8400, y: 2000 }, { x: 5200, y: 9200 }, { x: 12400, y: 9200 }, { x: 8400, y: 12400 }];
    this.safehouses = [{ x: 1200, y: 6800 }, { x: 6800, y: 1200 }, { x: 9200, y: 9200 }, { x: 3600, y: 9200 }, { x: 12400, y: 6000 }, { x: 2000, y: 12400 }];
    this.beacons = [
      { id: 1, x: 6400, y: 2400, color: '#00f5ff' },
      { id: 2, x: 2000, y: 1600, color: '#ffbe00' },
      { id: 3, x: 4000, y: HIGHWAY_NEAR, color: '#00f5ff' },
      { id: 4, x: 2400, y: 3200, color: '#ffbe00' },
      { id: 5, x: 4000, y: 4000, color: '#ff2a4b' },
      { id: 6, x: 4800, y: 1600, color: '#ff007f' },
      { id: 7, x: 5600, y: 6400, color: '#ffbe00' },
      { id: 8, x: HIGHWAY_NEAR, y: 4000, color: '#00f5ff' },
      { id: 9, x: 3200, y: 5600, color: '#ff2a4b' },
      { id: 10, x: 9600, y: 6400, color: '#b026ff' },
      { id: 11, x: 8000, y: 6400, color: '#ff2a4b' },
      { id: 12, x: 6400, y: 8800, color: '#ffbe00' },
      { id: 13, x: HIGHWAY_NEAR, y: 8800, color: '#00f5ff' },
      { id: 14, x: 3200, y: 10400, color: '#ff2a4b' },
      { id: 15, x: 10400, y: 5600, color: '#ffbe00' },
      { id: 16, x: 5600, y: 5600, color: '#b026ff' },
      { id: 17, x: 1200, y: 6400, color: '#00f5ff' },
      { id: 18, x: 1600, y: 4000, color: '#ffbe00' },
      { id: 19, x: 4000, y: 12000, color: '#ff2a4b' },
      { id: 20, x: 11200, y: 3200, color: '#ff007f' },
      { id: 21, x: 8000, y: 1600, color: '#ff2a4b' },
      { id: 22, x: 8800, y: 11200, color: '#00f5ff' },
      { id: 23, x: 3200, y: 4000, color: '#b026ff' },
      { id: 24, x: 11200, y: 8000, color: '#ff2a4b' }
    ];
    this.spatial = new SpatialHash(CELL_SIZE);
    this.buildHighways();
    this.buildGraph();
    this.buildBlocks();
    for (const sh of this.safehouses) this.addBuilding(sh.x - 35, sh.y - 62, 70, 44, 50, DISTRICTS.OUT, { safehouse: true });
    this.buildCanal();
    this.buildRamps();
    this.buildBarriers();
    this.buildLamps();
    for (const b of this.buildings) this.spatial.insertAABB(b);
    for (const b of this.bollards) this.spatial.insertAABB(b);
    for (const b of this.waterZones) this.spatial.insertAABB(b);
    for (const b of this.barriers) this.spatial.insertAABB(b);
    for (const b of this.trunks) this.spatial.insertAABB(b);
  }

  /* ----- roads ----- */
  buildHighways() {
    const a = HIGHWAY_NEAR - HIGHWAY_W / 2, L = WORLD_SIZE - 2 * a;
    this.highways = [
      { x: a, y: a, w: L, h: HIGHWAY_W, horizontal: true },
      { x: a, y: WORLD_SIZE - a - HIGHWAY_W, w: L, h: HIGHWAY_W, horizontal: true },
      { x: a, y: a, w: HIGHWAY_W, h: L, horizontal: false },
      { x: WORLD_SIZE - a - HIGHWAY_W, y: a, w: HIGHWAY_W, h: L, horizontal: false }
    ];
  }
  nodeIndex(ci, cj) { return cj * NAV + ci; }
  buildGraph() {
    const C = AVENUE_COORDS, nodes = this.roadNodes;
    for (let cj = 0; cj < NAV; cj++) for (let ci = 0; ci < NAV; ci++) {
      nodes.push({ id: cj * NAV + ci, x: C[ci], y: C[cj], links: [], type: 'ave', ci, cj });
    }
    const link = (a, b) => {
      if (!nodes[a].links.includes(b)) nodes[a].links.push(b);
      if (!nodes[b].links.includes(a)) nodes[b].links.push(a);
    };
    for (let cj = 0; cj < NAV; cj++) for (let ci = 0; ci < NAV; ci++) {
      if (ci < NAV - 1) link(this.nodeIndex(ci, cj), this.nodeIndex(ci + 1, cj));
      if (cj < NAV - 1) link(this.nodeIndex(ci, cj), this.nodeIndex(ci, cj + 1));
    }
    const N = HIGHWAY_NEAR, F = HIGHWAY_FAR;
    const mids = [];
    for (let i = 2; i < NAV; i += 2) mids.push(AVENUE_COORDS[i]);
    const ring = [[N, N], ...mids.map((m) => [m, N]), [F, N], ...mids.map((m) => [F, m]), [F, F], ...mids.slice().reverse().map((m) => [m, F]), [N, F], ...mids.slice().reverse().map((m) => [N, m])];
    const ids = ring.map(([x, y]) => {
      const id = nodes.length;
      nodes.push({ id, x, y, links: [], type: 'hwy' });
      return id;
    });
    for (let i = 0; i < ids.length; i++) link(ids[i], ids[(i + 1) % ids.length]);
    // spurs to the avenue grid
    const nearestIdx = (v) => AVENUE_COORDS.indexOf(v);
    for (const id of ids) {
      const n = nodes[id];
      let ci = nearestIdx(n.x), cj = nearestIdx(n.y);
      if (n.y === N && ci >= 0) link(id, this.nodeIndex(ci, 0));
      else if (n.y === F && ci >= 0) link(id, this.nodeIndex(ci, NAV - 1));
      else if (n.x === N && cj >= 0) link(id, this.nodeIndex(0, cj));
      else if (n.x === F && cj >= 0) link(id, this.nodeIndex(NAV - 1, cj));
    }
    this.highwayNodeIds = ids;
  }
  getNearestRoadNode(x, y) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < this.roadNodes.length; i++) {
      const n = this.roadNodes[i];
      const d = (n.x - x) * (n.x - x) + (n.y - y) * (n.y - y);
      if (d < bd) { bd = d; best = i; }
    }
    return this.roadNodes[best];
  }
  getNearestCurbPoint(x, y) {
    let best = { x, y, d: Infinity };
    const consider = (px, py, ox, oy) => {
      const d = Math.hypot(x - px, y - py);
      if (d < best.d) best = { x: px + ox, y: py + oy, d };
    };
    for (const c of AVENUE_COORDS) {
      consider(c, clamp(y, HIGHWAY_NEAR, HIGHWAY_FAR), (x >= c ? 1 : -1) * LANE_OFFSET, 0);
      consider(clamp(x, HIGHWAY_NEAR, HIGHWAY_FAR), c, 0, (y >= c ? 1 : -1) * LANE_OFFSET);
    }
    for (const c of [HIGHWAY_NEAR, HIGHWAY_FAR]) {
      const s = c === HIGHWAY_NEAR ? 1 : -1;
      consider(c, clamp(y, HIGHWAY_NEAR, HIGHWAY_FAR), s * 45, 0);
      consider(clamp(x, HIGHWAY_NEAR, HIGHWAY_FAR), c, 0, s * 45);
    }
    return { x: best.x, y: best.y };
  }
  isOnRoad(x, y) {
    for (const c of AVENUE_COORDS) {
      if (Math.abs(x - c) < AVENUE_W / 2 || Math.abs(y - c) < AVENUE_W / 2) return true;
    }
    return x < INNER_MIN || x > INNER_MAX || y < INNER_MIN || y > INNER_MAX;
  }

  /* ----- districts ----- */
  getDistrictName(x, y) {
    if (x >= 1600 && x <= 6400 && y >= 4800 && y <= 5600) return DISTRICTS.CANAL;
    if (x >= 2400 && x <= 5600 && y >= 2400 && y <= 4800) return DISTRICTS.DOWNTOWN;
    if (x >= 4800 && x <= 7200 && y >= 800 && y <= 3200) return DISTRICTS.MARKET;
    if (x >= 800 && x <= 3200 && y >= 800 && y <= 3200) return DISTRICTS.CORP;
    if (x >= 4800 && x <= 7200 && y >= 5600 && y <= 7200) return DISTRICTS.HARBOR;
    if (x >= 7200 && x <= 10400 && y >= 800 && y <= 5600) return DISTRICTS.SKY;
    if (x >= 7200 && x <= 10400 && y > 5600 && y <= 10400) return DISTRICTS.AIR;
    if (y >= 7200 && y <= 10400 && x >= 800 && x < 7200) return DISTRICTS.MARINA;
    if (x > 10400 && y >= 800 && y <= 7200) return DISTRICTS.BEACH;
    if (x > 10400 && y > 7200) return DISTRICTS.FORT;
    if (x >= 7200 && x <= 10400 && y > 10400) return DISTRICTS.GARDENS;
    if (x >= 800 && x < 7200 && y > 10400) return DISTRICTS.SLUMS;
    return DISTRICTS.OUT;
  }

  /* ----- buildings ----- */
  addBuilding(x, y, w, h, height, district, extra) {
    const rng = this.rng, st = DISTRICT_STYLE[district];
    const props = [];
    const np = 1 + ((rng() * 3) | 0);
    for (let i = 0; i < np; i++) props.push({ fx: 0.12 + rng() * 0.55, fy: 0.12 + rng() * 0.55, fw: 0.1 + rng() * 0.14, fh: 0.1 + rng() * 0.14 });
    const trim = st.trims[(rng() * st.trims.length) | 0];
    const sign = rng() < 0.62 ? { side: (rng() * 4) | 0, t: 0.2 + rng() * 0.45, len: 0.28 + rng() * 0.3, color: NEONS[(rng() * 5) | 0], seed: (rng() * 100000) | 0 } : null;
    const b = {
      x, y, w, h, cx: x + w / 2, cy: y + h / 2, height, wall: st.wall, roof: st.roof, trim, props, sign,
      winColor: rng() < 0.5 ? '#00f5ff' : (rng() < 0.5 ? '#ffbe00' : '#ff007f'), district,
      type: 'building', solidForBullets: true, heli: false, container: false
    };
    if (extra) Object.assign(b, extra);
    this.buildings.push(b);
    return b;
  }
  addBollardRow(mx, my, edge) {
    for (const off of [-44, 0, 44]) {
      let cx = mx, cy = my;
      if (edge === 'N') { cx = mx + off; cy = my - 4; }        // set back off the road so traffic in the outer lane clears them
      else if (edge === 'S') { cx = mx + off; cy = my + 4; }
      else if (edge === 'W') { cx = mx - 4; cy = my + off; }
      else { cx = mx + 4; cy = my + off; }
      this.bollards.push({ x: cx - BOLLARD_SIZE / 2, y: cy - BOLLARD_SIZE / 2, w: BOLLARD_SIZE, h: BOLLARD_SIZE, type: 'bollard', solidForBullets: false });
    }
  }
  addAlley(x, y, w, h, vertical, district, laserChance, block) {
    const a = { x, y, w, h, vertical, district, block };
    this.alleys.push(a);
    if (this.rng() < laserChance) {
      this.lasers.push({ alley: a, vertical, phase: this.rng() * 6.28, speed: 0.55 + this.rng() * 0.5, period: 3.6, onTime: 2.2, active: false, x1: 0, y1: 0, x2: 0, y2: 0, cool: 0 });
    }
    return a;
  }
  addTerminal(x, y) {
    this.terminals.push({ x, y, hacked: false, progress: 0, id: this.terminals.length });
  }

  blockIndexAt(x, y) {
    const C = AVENUE_COORDS, half = AVENUE_W / 2;
    let bi = -1, bj = -1;
    for (let i = 0; i < NAV - 1; i++) {
      if (x >= C[i] + half && x <= C[i + 1] - half) bi = i;
      if (y >= C[i] + half && y <= C[i + 1] - half) bj = i;
    }
    return bi >= 0 && bj >= 0 ? bi + ',' + bj : null;
  }

  buildBlocks() {
    const C = AVENUE_COORDS, half = AVENUE_W / 2;
    const plaza = new Set();
    for (const p of [...this.chopShops, ...this.blackMarkets, ...this.safehouses]) {
      const k = this.blockIndexAt(p.x, p.y);
      if (k) plaza.add(k);
    }
    this.plazaKeys = plaza;
    for (let bi = 0; bi < NAV - 1; bi++) for (let bj = 0; bj < NAV - 1; bj++) {
      const x = C[bi] + half, y = C[bj] + half, w = C[bi + 1] - C[bi] - AVENUE_W, h = C[bj + 1] - C[bj] - AVENUE_W;
      this.genBlock(x, y, w, h, plaza.has(bi + ',' + bj));
    }
    // outer ring cells between highway and first/last avenue
    const iv = [[HIGHWAY_NEAR + 90, C[0] - half]];
    for (let i = 0; i < NAV - 1; i++) iv.push([C[i] + half, C[i + 1] - half]);
    iv.push([C[NAV - 1] + half, HIGHWAY_FAR - 90]);
    for (let a = 0; a < iv.length; a++) for (let b = 0; b < iv.length; b++) {
      if (!(a === 0 || a === iv.length - 1 || b === 0 || b === iv.length - 1)) continue;
      const x = iv[a][0], y = iv[b][0], w = iv[a][1] - iv[a][0], h = iv[b][1] - iv[b][0];
      this.genOuter(x, y, w, h);
    }
  }

  genOuter(x, y, w, h) {
    const rng = this.rng, d = DISTRICTS.OUT, m = 60;
    this.blocks.push({ x, y, w, h, district: d, floor: DISTRICT_STYLE[d].floor });
    if (w > h * 1.3) {
      const half = (w - 2 * m - 90) / 2;
      this.addBuilding(x + m, y + m, half, h - 2 * m, 40 + rng() * 50, d);
      this.addBuilding(x + m + half + 90, y + m, half, h - 2 * m, 40 + rng() * 50, d);
    } else if (h > w * 1.3) {
      const half = (h - 2 * m - 90) / 2;
      this.addBuilding(x + m, y + m, w - 2 * m, half, 40 + rng() * 50, d);
      this.addBuilding(x + m, y + m + half + 90, w - 2 * m, half, 40 + rng() * 50, d);
    } else {
      this.addBuilding(x + m, y + m, w - 2 * m, h - 2 * m, 45 + rng() * 45, d);
    }
  }

  genPark(x, y, w, h, d) {
    const rng = this.rng;
    this.blocks[this.blocks.length - 1].park = true;
    for (let k = 0, tries = 0; k < 24 && tries < 200; tries++) {
      const tx = x + 40 + rng() * (w - 80), ty = y + 40 + rng() * (h - 80);
      if (Math.abs(tx - (x + w / 2)) < 80 && Math.abs(ty - (y + h / 2)) < 70) continue;
      if (this.trees.some((t) => Math.hypot(t.x - tx, t.y - ty) < 46)) continue;
      this.trees.push({ x: tx, y: ty, s: 0.8 + rng() * 0.7, glow: rng() < 0.45, hue: rng() });
      this.trunks.push({ x: tx - 3, y: ty - 3, w: 6, h: 6, type: 'bollard', solidForBullets: false });
      k++;
    }
    this.addBuilding(x + w / 2 - 45, y + h / 2 - 35, 90, 70, 40, d);
  }
  genFort(x, y, w, h) {
    const rng = this.rng, d = DISTRICTS.FORT;
    this.addBuilding(x + 30, y + 30, w - 60, 110, 55 + rng() * 25, d);
    this.addBuilding(x + 30, y + h - 140, w - 60, 110, 55 + rng() * 25, d);
    this.addBuilding(x + w / 2 - 22, y + h / 2 - 22, 44, 44, 150 + rng() * 40, d);
  }
  genAirfield(x, y, w, h) {
    const rng = this.rng, d = DISTRICTS.AIR, flip = rng() < 0.5;
    this.addBuilding(x + 30, flip ? y + h - 250 : y + 30, w - 60, 220, 70 + rng() * 40, d);
    this.runways.push({ x, y: flip ? y + 70 : y + h - 170, w, h: 100 });
  }

  genBlock(x, y, w, h, isPlaza) {
    const rng = this.rng;
    const cx = x + w / 2, cy = y + h / 2;
    const d = this.getDistrictName(cx, cy);
    this.blocks.push({ x, y, w, h, district: d, floor: DISTRICT_STYLE[d].floor, plaza: isPlaza });
    if (isPlaza) {
      const s = 160;
      for (const [bx, by] of [[x, y], [x + w - s, y], [x, y + h - s], [x + w - s, y + h - s]]) {
        this.addBuilding(bx, by, s, s, 60 + rng() * 80, d);
      }
      return;
    }
    const parkP = { [DISTRICTS.SKY]: 0.3, [DISTRICTS.MARINA]: 0.34, [DISTRICTS.BEACH]: 0.28, [DISTRICTS.GARDENS]: 0.65 }[d];
    if (parkP !== undefined && rng() < parkP) { this.genPark(x, y, w, h, d); return; }
    if (d === DISTRICTS.FORT) { this.genFort(x, y, w, h); return; }
    if (d === DISTRICTS.AIR) { this.genAirfield(x, y, w, h); return; }
    if (d === DISTRICTS.DOWNTOWN || d === DISTRICTS.CORP || d === DISTRICTS.SKY || d === DISTRICTS.GARDENS) {
      const q = (w - ALLEY_W) / 2;
      const heliIdx = d === DISTRICTS.CORP ? (rng() * 4) | 0 : -1;
      [[x, y], [x + q + ALLEY_W, y], [x, y + q + ALLEY_W], [x + q + ALLEY_W, y + q + ALLEY_W]].forEach(([qx, qy], i) => {
        const ht = d === DISTRICTS.DOWNTOWN ? 150 + rng() * 150 : (d === DISTRICTS.SKY ? 110 + rng() * 140 : (d === DISTRICTS.GARDENS ? 60 + rng() * 90 : 70 + rng() * 100));
        const b = this.addBuilding(qx, qy, q, q, ht, d);
        if (i === heliIdx) b.heli = true;
      });
      const lc = d === DISTRICTS.CORP ? 0.85 : 0.3;
      const av = this.addAlley(x + q, y, ALLEY_W, h, true, d, lc, null);
      const ah = this.addAlley(x, y + q, w, ALLEY_W, false, d, lc, null);
      const mx = x + q + ALLEY_W / 2, my = y + q + ALLEY_W / 2;
      this.addBollardRow(mx, y, 'N'); this.addBollardRow(mx, y + h, 'S');
      this.addBollardRow(x, my, 'W'); this.addBollardRow(x + w, my, 'E');
      const arm = (rng() * 4) | 0;
      const tp = [[mx + 18, y + q * 0.5], [mx - 18, y + q + ALLEY_W + q * 0.5], [x + q * 0.5, my + 18], [x + q + ALLEY_W + q * 0.5, my - 18]][arm];
      this.addTerminal(tp[0], tp[1]);
      return;
    }
    if (d === DISTRICTS.MARKET || d === DISTRICTS.SLUMS) {
      const bs = (w - 2 * ALLEY_W) / 3, st = bs + ALLEY_W;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        this.addBuilding(x + i * st, y + j * st, bs, bs, d === DISTRICTS.MARKET ? 55 + rng() * 75 : 45 + rng() * 65, d);
      }
      for (let k = 1; k <= 2; k++) {
        const ax = x + k * bs + (k - 1) * ALLEY_W, ay = y + k * bs + (k - 1) * ALLEY_W;
        this.addAlley(ax, y, ALLEY_W, h, true, d, 0.22, null);
        this.addAlley(x, ay, w, ALLEY_W, false, d, 0.22, null);
        this.addBollardRow(ax + ALLEY_W / 2, y, 'N'); this.addBollardRow(ax + ALLEY_W / 2, y + h, 'S');
        this.addBollardRow(x, ay + ALLEY_W / 2, 'W'); this.addBollardRow(x + w, ay + ALLEY_W / 2, 'E');
        // lantern strings across the vertical alley and horizontal alley
        if (d === DISTRICTS.MARKET) for (const f of [0.2, 0.5, 0.8]) {
          this.lanterns.push({ x1: ax, y1: y + h * f, x2: ax + ALLEY_W, y2: y + h * f, color: rng() < 0.5 ? '#ff007f' : '#ffbe00' });
          this.lanterns.push({ x1: x + w * f, y1: ay, x2: x + w * f, y2: ay + ALLEY_W, color: rng() < 0.5 ? '#ffbe00' : '#ff007f' });
        }
      }
      const kx = x + bs + ALLEY_W / 2 + (rng() < 0.5 ? 0 : st), ky = y + bs + ALLEY_W / 2 + (rng() < 0.5 ? 0 : st);
      this.addTerminal(kx + 18, ky - 18);
      return;
    }
    if (d === DISTRICTS.HARBOR) {
      const pal = ['#ff7a00', '#00a0c8', '#c8282d', '#2a7a44', '#8a6a1a', '#5a2a8a'];
      const flip = rng() < 0.5;
      this.addBuilding(x + 20, flip ? y + h - 210 : y + 20, 260, 190, 60 + rng() * 25, d);
      this.addBuilding(x + w - 280, flip ? y + h - 210 : y + 20, 260, 190, 55 + rng() * 25, d);
      const rowY = flip ? [y + 60, y + 170] : [y + h - 90, y + h - 200];
      rowY.forEach((ry, r) => {
        const n = r === 0 ? 4 : 3, off = r === 0 ? 20 : 100;
        for (let i = 0; i < n; i++) {
          const col = pal[(rng() * pal.length) | 0];
          this.addBuilding(x + off + i * 160, ry, 100, 36, 22 + ((rng() * 2) | 0) * 16, d, { container: true, wall: col, roof: col, trim: '#ffbe00' });
        }
      });
      return;
    }
    if (d === DISTRICTS.CANAL) {
      const northH = 5100 - y, southY = 5300, southH = y + h - 5300, q = (w - ALLEY_W) / 2;
      for (const sx of [x, x + q + ALLEY_W]) {
        this.addBuilding(sx, y, q, northH, 60 + rng() * 55, d);
        this.addBuilding(sx, southY, q, southH, 60 + rng() * 55, d);
      }
      this.addAlley(x + q, y, ALLEY_W, northH, true, d, 0.15, null);
      this.addAlley(x + q, southY, ALLEY_W, southH, true, d, 0.15, null);
      this.addBollardRow(x + q + ALLEY_W / 2, y, 'N');
      this.addBollardRow(x + q + ALLEY_W / 2, y + h, 'S');
      this.addTerminal(x + q + ALLEY_W / 2 + 16, y + northH * 0.5);
      return;
    }
    // outskirts interior: 2x2 low buildings with drivable 140px streets
    const gap = 140, s = (w - gap) / 2;
    for (const bx of [x, x + s + gap]) for (const by of [y, y + s + gap]) {
      this.addBuilding(bx + 10, by + 10, s - 20, s - 20, 40 + rng() * 55, d);
    }
  }

  buildCanal() {
    const C = AVENUE_COORDS, half = AVENUE_W / 2;
    for (let bi = 1; bi <= 6; bi++) {
      this.waterZones.push({ x: C[bi] + half, y: 5120, w: C[bi + 1] - C[bi] - AVENUE_W, h: 160, type: 'water', solidForBullets: false });
    }
    for (let i = 1; i <= 7; i++) this.bridges.push({ x: C[i] - half, y: 5120, w: AVENUE_W, h: 160 });
    for (const wz of this.waterZones) {
      for (const lx of [wz.x + 120, wz.x + wz.w - 120]) {
        this.ladders.push({ x: lx, y: wz.y });
        this.ladders.push({ x: lx, y: wz.y + wz.h });
      }
    }
  }
  buildRamps() {
    const N = HIGHWAY_NEAR, F = HIGHWAY_FAR;
    this.ramps = [
      { id: 'j1', name: 'NORTH RING LEAP', x: 3600 - 90, y: N - 60, w: 180, h: 120, dir: 0 },
      { id: 'j2', name: 'SOUTH RING LEAP', x: 4400 - 90, y: F - 60, w: 180, h: 120, dir: Math.PI },
      { id: 'j3', name: 'EAST RING LEAP', x: F - 60, y: 3600 - 90, w: 120, h: 180, dir: Math.PI / 2 },
      { id: 'j4', name: 'WEST RING LEAP', x: N - 60, y: 4400 - 90, w: 120, h: 180, dir: -Math.PI / 2 },
      // city stunt ramps (v11): mid-block on long clear avenues, landing on the same avenue
      { id: 'j5', name: 'HARBOR LEAP', x: 6800 - 90, y: 5600 - 60, w: 180, h: 120, dir: 0 },
      { id: 'j6', name: 'SKYLINE SKIP', x: 9600 - 60, y: 3600 - 90, w: 120, h: 180, dir: Math.PI / 2 },
      { id: 'j7', name: 'MARINA DROP', x: 4400 - 90, y: 9600 - 60, w: 180, h: 120, dir: Math.PI },
      { id: 'j8', name: 'MARKET HOP', x: 7200 - 60, y: 2000 - 90, w: 120, h: 180, dir: Math.PI / 2 }
    ];
  }
  buildBarriers() {
    const S = WORLD_SIZE, t = 150;
    this.barriers = [
      { x: -500, y: -500, w: S + 1000, h: 500 + t, type: 'barrier', solidForBullets: true },
      { x: -500, y: S - t, w: S + 1000, h: 500 + t, type: 'barrier', solidForBullets: true },
      { x: -500, y: -500, w: 500 + t, h: S + 1000, type: 'barrier', solidForBullets: true },
      { x: S - t, y: -500, w: 500 + t, h: S + 1000, type: 'barrier', solidForBullets: true }
    ];
  }
  buildLamps() {
    const C = AVENUE_COORDS;
    for (let i = 0; i < NAV; i++) for (let j = 0; j < NAV; j++) {
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.lamps.push({ x: C[i] + sx * 60, y: C[j] + sy * 60 });
      if (i < NAV - 1) this.lamps.push({ x: (C[i] + C[i + 1]) / 2, y: C[j] + 60 });
      if (j < NAV - 1) this.lamps.push({ x: C[i] + 60, y: (C[j] + C[j + 1]) / 2 });
    }
  }

  /* ----- queries ----- */
  isInWater(x, y) {
    for (const w of this.waterZones) if (x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h) return true;
    return false;
  }
  isInAlley(x, y, pad = 0) {
    for (const a of this.alleys) if (x >= a.x - pad && x <= a.x + a.w + pad && y >= a.y - pad && y <= a.y + a.h + pad) return a;
    return null;
  }
  trafficAxisGreen(axisVertical, time) {
    const phase = Math.floor(time / 7) % 2;
    return axisVertical ? phase === 0 : phase === 1;
  }
  randomLaneSpawn(avoidX, avoidY, minD, maxD) {
    for (let tries = 0; tries < 40; tries++) {
      const n = this.roadNodes[(Math.random() * this.roadNodes.length) | 0];
      const m = this.roadNodes[n.links[(Math.random() * n.links.length) | 0]];
      const t = 0.2 + Math.random() * 0.6;
      const x = lerp(n.x, m.x, t), y = lerp(n.y, m.y, t);
      const d = Math.hypot(x - avoidX, y - avoidY);
      if (d < minD || d > maxD) continue;
      const ang = Math.atan2(m.y - n.y, m.x - n.x);
      const rx = -Math.sin(ang), ry = Math.cos(ang);
      const lane = n.type === 'hwy' && m.type === 'hwy' ? 45 : LANE_OFFSET;
      return { x: x + rx * lane, y: y + ry * lane, angle: ang, from: n.id, to: m.id };
    }
    return null;
  }
}
