'use strict';
/* =====================================================================
   NEON OVERDRIVE // MIDNIGHT CITY  —  single-file vanilla build
   ===================================================================== */

/* ---------------------------- SECTION 2: CONSTANTS ---------------------------- */
const AVENUE_COORDS = Array.from({ length: 17 }, (_, i) => 800 * (i + 1));   // 17 x 17 avenue grid
const NAV = AVENUE_COORDS.length;
const WORLD_SIZE = AVENUE_COORDS[NAV - 1] + 800;   // 11200 x 11200 city
const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.05;
const CELL_SIZE = 250; // SpatialHash grid bucket size

const COLORS = {
  asphalt: '#070911',
  asphaltLine: '#1b233a',
  sidewalk: '#111626',
  alleyFloor: '#0c101d',
  water: '#030b17',
  cyan: '#00f5ff',
  magenta: '#ff007f',
  amber: '#ffbe00',
  violet: '#b026ff',
  crimson: '#ff2a4b',
  emerald: '#00ff88'
};

// Note: width = longitudinal length along heading (angle=0 -> +X); length = transverse width
const VEHICLES = {
  valkyrie: {
    id: 'valkyrie', name: 'VALKYRIE-7 DRIFT COUPE',
    width: 46, length: 24, mass: 1200,
    engineForce: 109, reverseForce: 140, brakeForce: 330,
    maxSpeed: 790, nitroMaxSpeed: 1080,
    gripNormal: 8.6, gripDrift: 1.85, turnRate: 3.35, driftTurnRate: 4.25,
    maxHp: 100, armor: 1.0, canEnterAlleys: false, siren: false,
    accentColor: '#00f5ff', bodyColor: '#141928'
  },
  enforcer: {
    id: 'enforcer', name: 'NCPD ENFORCER V8',
    width: 48, length: 25, mass: 1550,
    engineForce: 99, reverseForce: 140, brakeForce: 324,
    maxSpeed: 810, nitroMaxSpeed: 1020,
    gripNormal: 9.2, gripDrift: 2.3, turnRate: 3.2, driftTurnRate: 3.9,
    maxHp: 145, armor: 1.35, canEnterAlleys: false, siren: true,
    accentColor: '#ff2a4b', bodyColor: '#090c14'
  },
  kitsune: {
    id: 'kitsune', name: 'KITSUNE-R CYBER-BIKE',
    width: 32, length: 13, mass: 420,
    engineForce: 142, reverseForce: 120, brakeForce: 341,
    maxSpeed: 850, nitroMaxSpeed: 1140,
    gripNormal: 10.5, gripDrift: 2.8, turnRate: 4.1, driftTurnRate: 4.8,
    maxHp: 60, armor: 0.7, canEnterAlleys: true, siren: false, // Narrow enough for 34px bollard gaps!
    accentColor: '#ff007f', bodyColor: '#1e1024'
  },
  mule: {
    id: 'mule', name: 'MULE-X ARMORED SWAT',
    width: 64, length: 30, mass: 3200,
    engineForce: 53, reverseForce: 110, brakeForce: 261,
    maxSpeed: 610, nitroMaxSpeed: 760,
    gripNormal: 7.5, gripDrift: 3.1, turnRate: 2.2, driftTurnRate: 2.6,
    maxHp: 280, armor: 2.4, canEnterAlleys: false, siren: true,
    accentColor: '#ffbe00', bodyColor: '#161b24'
  },
  metrocab: {
    id: 'metrocab', name: 'METROCAB HYBRID',
    width: 46, length: 24, mass: 1350,
    engineForce: 64, reverseForce: 130, brakeForce: 301,
    maxSpeed: 690, nitroMaxSpeed: 900,
    gripNormal: 8.8, gripDrift: 2.2, turnRate: 3.1, driftTurnRate: 3.8,
    maxHp: 110, armor: 1.0, canEnterAlleys: false, siren: false,
    accentColor: '#ffbe00', bodyColor: '#26200d'
  }
};


// ---- extended fleet (traffic, rivals, army) ----
// engineForce = pull from rest, brakeForce = stopping power (both in game units per second squared)
const VX = (id, name, w, l, mass, eng, maxS, o) => Object.assign({
  id, name, width: w, length: l, mass, engineForce: eng, reverseForce: 120, brakeForce: 290,
  maxSpeed: maxS, nitroMaxSpeed: maxS * 1.28, gripNormal: 8.8, gripDrift: 2.2, turnRate: 3.1, driftTurnRate: 3.8,
  maxHp: 110, armor: 1.0, canEnterAlleys: false, siren: false, accentColor: '#7ad7ff', bodyColor: '#1b2236'
}, o || {});
Object.assign(VEHICLES, {
  sedan:     VX('sedan', 'AURORA SEDAN', 46, 24, 1300, 68, 700, { brakeForce: 307, reverseForce: 130, maxHp: 105, accentColor: '#7ad7ff', bodyColor: '#1b2236' }),
  hatch:     VX('hatch', 'PIXEL HATCH', 40, 22, 1050, 67, 660, { brakeForce: 307, reverseForce: 130, maxHp: 90, turnRate: 3.4, accentColor: '#ff007f', bodyColor: '#241a2c' }),
  suv:       VX('suv', 'TERRA SUV', 50, 27, 1900, 61, 650, { brakeForce: 290, reverseForce: 130, maxHp: 150, armor: 1.4, gripNormal: 8.2, turnRate: 2.8, accentColor: '#00ff88', bodyColor: '#12201c' }),
  pickup:    VX('pickup', 'HAULER PICKUP', 54, 26, 1850, 59, 640, { brakeForce: 284, reverseForce: 125, maxHp: 140, armor: 1.35, turnRate: 2.8, accentColor: '#ffbe00', bodyColor: '#2a2216' }),
  van:       VX('van', 'COURIER VAN', 56, 27, 2300, 48, 560, { brakeForce: 267, reverseForce: 110, maxHp: 170, armor: 1.5, turnRate: 2.5, accentColor: '#00f5ff', bodyColor: '#222a34' }),
  muscle:    VX('muscle', 'BRAWLER V8', 50, 25, 1650, 114, 800, { brakeForce: 312, reverseForce: 140, maxHp: 120, gripNormal: 7.8, gripDrift: 1.7, turnRate: 3.0, accentColor: '#ff2a4b', bodyColor: '#1a1216' }),
  supercar:  VX('supercar', 'PHANTOM GT', 46, 23, 1100, 146, 880, { brakeForce: 364, reverseForce: 140, maxHp: 90, armor: 0.9, gripNormal: 9.6, gripDrift: 2.0, turnRate: 3.5, driftTurnRate: 4.4, accentColor: '#b026ff', bodyColor: '#10101a' }),
  limo:      VX('limo', 'REGENT LIMO', 64, 25, 2400, 54, 600, { brakeForce: 273, reverseForce: 110, maxHp: 130, armor: 1.3, turnRate: 2.3, accentColor: '#ffbe00', bodyColor: '#0c0c12' }),
  bus:       VX('bus', 'CITY TRANSIT BUS', 84, 31, 6200, 37, 420, { brakeForce: 227, reverseForce: 90, maxHp: 420, armor: 3.0, turnRate: 1.6, driftTurnRate: 1.9, gripNormal: 7.2, accentColor: '#00f5ff', bodyColor: '#1c2a3a' }),
  scooter:   VX('scooter', 'VESPER SCOOTER', 24, 11, 260, 58, 520, { brakeForce: 307, reverseForce: 110, maxHp: 40, armor: 0.6, turnRate: 4.4, driftTurnRate: 4.9, gripNormal: 10, gripDrift: 3, canEnterAlleys: true, bike: true, accentColor: '#00ff88', bodyColor: '#241a1a' }),
  sportbike: VX('sportbike', 'ZEPHYR SPORTBIKE', 34, 13, 380, 156, 900, { brakeForce: 341, reverseForce: 120, maxHp: 55, armor: 0.65, turnRate: 4.2, driftTurnRate: 4.9, gripNormal: 10.5, gripDrift: 2.8, canEnterAlleys: true, bike: true, accentColor: '#00f5ff', bodyColor: '#10161e' }),
  chopper:   VX('chopper', 'IRON REAPER CHOPPER', 38, 14, 520, 96, 720, { brakeForce: 307, reverseForce: 120, maxHp: 75, armor: 0.8, turnRate: 3.6, driftTurnRate: 4.2, gripNormal: 9.5, gripDrift: 2.6, canEnterAlleys: true, bike: true, accentColor: '#ff7a00', bodyColor: '#181010' }),
  apc:       VX('apc', 'ARMY APC', 66, 34, 5200, 45, 520, { brakeForce: 244, reverseForce: 95, maxHp: 420, armor: 2.6, turnRate: 1.9, driftTurnRate: 2.2, gripNormal: 7.8, accentColor: '#ffbe00', bodyColor: '#252e1d', army: true, turret: true }),
  tank:      VX('tank', 'ARMY TANK', 76, 40, 9000, 55, 330, { brakeForce: 250, reverseForce: 90, maxHp: 900, armor: 3.2, turnRate: 1.3, driftTurnRate: 1.5, gripNormal: 9.5, accentColor: '#ff2a4b', bodyColor: '#20281a', army: true, turret: true }),
  armytruck: VX('armytruck', 'ARMY TRUCK', 70, 30, 4200, 43, 480, { brakeForce: 239, reverseForce: 95, maxHp: 260, armor: 2.0, turnRate: 2.0, accentColor: '#ffbe00', bodyColor: '#262f1e', army: true })
});
VEHICLES.kitsune.bike = true;
// road vehicles take 40% more punishment before they wreck; army hardware is left as it was, so missions stay the same
for (const k in VEHICLES) if (!VEHICLES[k].army) VEHICLES[k].maxHp = Math.round(VEHICLES[k].maxHp * 1.4);

const WEAPONS = [
  { id: 'blade', name: 'CYBER-BLADE', type: 'melee', damage: 65, cooldown: 0.28, range: 54, spread: 0, speed: 0, infinite: true, price: 0, color: '#00f5ff' },
  { id: 'pistol', name: '9MM PULSE', type: 'bullet', damage: 24, cooldown: 0.22, range: 680, spread: 0.04, speed: 1450, infinite: true, price: 0, color: '#00f5ff' },
  { id: 'smg', name: 'VECTOR SMG', type: 'bullet', damage: 16, cooldown: 0.085, range: 560, spread: 0.13, speed: 1380, infinite: false, maxAmmo: 240, clipAdd: 90, price: 350, color: '#ff007f' },
  { id: 'emp', name: 'EMP LAUNCHER', type: 'emp', damage: 20, cooldown: 0.95, range: 620, spread: 0.02, speed: 920, blastRadius: 155, disableTime: 5.5, infinite: false, maxAmmo: 12, clipAdd: 4, price: 750, color: '#b026ff' },
  { id: 'grenade', name: 'PLASMA FRAG', type: 'grenade', damage: 160, cooldown: 1.1, range: 480, spread: 0, speed: 640, blastRadius: 140, infinite: false, maxAmmo: 8, clipAdd: 3, price: 500, color: '#ffbe00' }
];

const AVENUE_W = 136;
const HIGHWAY_W = 180;
const HIGHWAY_NEAR = 240;
const HIGHWAY_FAR = WORLD_SIZE - 240;
const INNER_MIN = HIGHWAY_NEAR + 90, INNER_MAX = HIGHWAY_FAR - 90;
const LANE_OFFSET = 37.5;      // outer lane centre distance from avenue centreline
const ALLEY_W = 64;
const BOLLARD_SIZE = 10;
const BOLLARD_MARGIN = 12;     // extra clearance added to standard car transverse width vs bollards
const PX_PER_M = 10;

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* ---------------------------- SECTION 3: MATH / COLLISION ---------------------------- */
const MathUtils = {
  clamp(v, min, max) { return v < min ? min : (v > max ? max : v); },
  lerp(a, b, t) { return a + (b - a) * t; },
  normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  },
  angleDiff(from, to) { return MathUtils.normalizeAngle(to - from); },
  dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); },
  distSq(x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1; return dx * dx + dy * dy; },
  rand(a, b) { return a + Math.random() * (b - a); },
  pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
};
const { clamp, lerp, normalizeAngle, angleDiff } = MathUtils;

class SpatialHash {
  constructor(cellSize = CELL_SIZE) {
    this.cell = cellSize;
    this.buckets = new Map();
  }
  insertAABB(obj) {
    const c = this.cell;
    const x0 = Math.floor(obj.x / c), x1 = Math.floor((obj.x + obj.w) / c);
    const y0 = Math.floor(obj.y / c), y1 = Math.floor((obj.y + obj.h) / c);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gy = y0; gy <= y1; gy++) {
        const key = gx + ',' + gy;
        let b = this.buckets.get(key);
        if (!b) { b = []; this.buckets.set(key, b); }
        b.push(obj);
      }
    }
  }
  queryRect(x, y, w, h) {
    const out = new Set();
    const c = this.cell;
    const x0 = Math.floor(x / c), x1 = Math.floor((x + w) / c);
    const y0 = Math.floor(y / c), y1 = Math.floor((y + h) / c);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gy = y0; gy <= y1; gy++) {
        const b = this.buckets.get(gx + ',' + gy);
        if (b) for (let i = 0; i < b.length; i++) if (!b[i].off) out.add(b[i]);      // .off: a tree that has been knocked down
      }
    }
    return out;
  }
}

function obbCorners(o) {
  const c = Math.cos(o.angle), s = Math.sin(o.angle);
  const hw = o.width * 0.5, hl = o.length * 0.5;
  const fx = c, fy = s, rx = -s, ry = c;
  return [
    { x: o.x + fx * hw + rx * hl, y: o.y + fy * hw + ry * hl },
    { x: o.x + fx * hw - rx * hl, y: o.y + fy * hw - ry * hl },
    { x: o.x - fx * hw - rx * hl, y: o.y - fy * hw - ry * hl },
    { x: o.x - fx * hw + rx * hl, y: o.y - fy * hw + ry * hl }
  ];
}
function projectPts(pts, ax, ay) {
  let mn = Infinity, mx = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d = pts[i].x * ax + pts[i].y * ay;
    if (d < mn) mn = d;
    if (d > mx) mx = d;
  }
  return [mn, mx];
}

// obb: {x,y,width,length,angle}; aabb: {x,y,w,h}
function resolveOBBvsAABB(obb, aabb) {
  const oc = obbCorners(obb);
  const ac = [
    { x: aabb.x, y: aabb.y }, { x: aabb.x + aabb.w, y: aabb.y },
    { x: aabb.x + aabb.w, y: aabb.y + aabb.h }, { x: aabb.x, y: aabb.y + aabb.h }
  ];
  const ca = Math.cos(obb.angle), sa = Math.sin(obb.angle);
  const axes = [[1, 0], [0, 1], [ca, sa], [-sa, ca]];
  let minOverlap = Infinity, bx = 0, by = 0;
  for (let i = 0; i < 4; i++) {
    const ax = axes[i][0], ay = axes[i][1];
    const p1 = projectPts(oc, ax, ay), p2 = projectPts(ac, ax, ay);
    const ov = Math.min(p1[1], p2[1]) - Math.max(p1[0], p2[0]);
    if (ov <= 0) return { hit: false };
    if (ov < minOverlap) { minOverlap = ov; bx = ax; by = ay; }
  }
  const dx = obb.x - (aabb.x + aabb.w * 0.5), dy = obb.y - (aabb.y + aabb.h * 0.5);
  if (dx * bx + dy * by < 0) { bx = -bx; by = -by; }
  return { hit: true, normal: { x: bx, y: by }, depth: minOverlap };
}

// Returns normal pushing obbA away from obbB
function resolveOBBvsOBB(A, B) {
  const ac = obbCorners(A), bc = obbCorners(B);
  const axes = [
    [Math.cos(A.angle), Math.sin(A.angle)], [-Math.sin(A.angle), Math.cos(A.angle)],
    [Math.cos(B.angle), Math.sin(B.angle)], [-Math.sin(B.angle), Math.cos(B.angle)]
  ];
  let minOverlap = Infinity, bx = 0, by = 0;
  for (let i = 0; i < 4; i++) {
    const ax = axes[i][0], ay = axes[i][1];
    const p1 = projectPts(ac, ax, ay), p2 = projectPts(bc, ax, ay);
    const ov = Math.min(p1[1], p2[1]) - Math.max(p1[0], p2[0]);
    if (ov <= 0) return { hit: false };
    if (ov < minOverlap) { minOverlap = ov; bx = ax; by = ay; }
  }
  const dx = A.x - B.x, dy = A.y - B.y;
  if (dx * bx + dy * by < 0) { bx = -bx; by = -by; }
  return { hit: true, normal: { x: bx, y: by }, depth: minOverlap };
}

// circle vs AABB push-out (player, peds, cops)
function circleVsAABB(cx, cy, r, b) {
  const px = clamp(cx, b.x, b.x + b.w), py = clamp(cy, b.y, b.y + b.h);
  const dx = cx - px, dy = cy - py;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return null;
  if (d2 > 1e-6) { const d = Math.sqrt(d2); return { nx: dx / d, ny: dy / d, depth: r - d }; }
  const l = cx - b.x, rr = b.x + b.w - cx, t = cy - b.y, bt = b.y + b.h - cy;
  const m = Math.min(l, rr, t, bt);
  if (m === l) return { nx: -1, ny: 0, depth: m + r };
  if (m === rr) return { nx: 1, ny: 0, depth: m + r };
  if (m === t) return { nx: 0, ny: -1, depth: m + r };
  return { nx: 0, ny: 1, depth: m + r };
}

// point in oriented box
function pointInOBB(px, py, o, pad = 0) {
  const c = Math.cos(o.angle), s = Math.sin(o.angle);
  const dx = px - o.x, dy = py - o.y;
  const lx = dx * c + dy * s, ly = -dx * s + dy * c;
  return Math.abs(lx) <= o.width * 0.5 + pad && Math.abs(ly) <= o.length * 0.5 + pad;
}

// Liang-Barsky segment vs AABB -> entry t or -1
function segmentVsAABB(x1, y1, x2, y2, b) {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  const p = [-dx, dx, -dy, dy];
  const q = [x1 - b.x, b.x + b.w - x1, y1 - b.y, b.y + b.h - y1];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return -1;
    } else {
      const r = q[i] / p[i];
      if (p[i] < 0) { if (r > t1) return -1; if (r > t0) t0 = r; }
      else { if (r < t0) return -1; if (r < t1) t1 = r; }
    }
  }
  return t0;
}

function raycastSegment(x1, y1, x2, y2, spatialHash) {
  const minX = Math.min(x1, x2), minY = Math.min(y1, y2);
  const cands = spatialHash.queryRect(minX, minY, Math.abs(x2 - x1), Math.abs(y2 - y1));
  let bestT = Infinity;
  for (const b of cands) {
    if (b.solidForBullets === false) continue;
    const t = segmentVsAABB(x1, y1, x2, y2, b);
    if (t >= 0 && t < bestT) bestT = t;
  }
  if (bestT === Infinity) return { hit: false, x: x2, y: y2, t: 1 };
  return { hit: true, x: x1 + (x2 - x1) * bestT, y: y1 + (y2 - y1) * bestT, t: bestT };
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

// A* over road nodes: nodes[i] = {id,x,y,links:[ids]}
function findRoadPath(nodes, startId, goalId) {
  if (startId === goalId) return [{ x: nodes[startId].x, y: nodes[startId].y }];
  const open = [startId];
  const came = new Map();
  const g = new Map([[startId, 0]]);
  const f = new Map([[startId, Math.hypot(nodes[startId].x - nodes[goalId].x, nodes[startId].y - nodes[goalId].y)]]);
  const closed = new Set();
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (f.get(open[i]) < f.get(open[bi])) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (cur === goalId) {
      const path = [];
      let c = cur;
      while (c !== undefined) { path.push({ x: nodes[c].x, y: nodes[c].y }); c = came.get(c); }
      return path.reverse();
    }
    closed.add(cur);
    const n = nodes[cur];
    for (let i = 0; i < n.links.length; i++) {
      const nb = n.links[i];
      if (closed.has(nb)) continue;
      const tg = g.get(cur) + Math.hypot(n.x - nodes[nb].x, n.y - nodes[nb].y);
      if (!g.has(nb) || tg < g.get(nb)) {
        came.set(nb, cur);
        g.set(nb, tg);
        f.set(nb, tg + Math.hypot(nodes[nb].x - nodes[goalId].x, nodes[nb].y - nodes[goalId].y));
        if (!open.includes(nb)) open.push(nb);
      }
    }
  }
  return [{ x: nodes[startId].x, y: nodes[startId].y }];
}

if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    r = Math.min(typeof r === 'number' ? r : 0, w / 2, h / 2);
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
  };
}
