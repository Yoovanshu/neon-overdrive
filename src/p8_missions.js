
/* ---------------------------- SECTION 8: MISSIONS ---------------------------- */
const CONTRACTS = [
  { id: 1, key: 'wheelman', title: 'CONTRACT 01 — MIDNIGHT WHEELMAN', reward: 1200 },
  { id: 2, key: 'ghost', title: 'CONTRACT 02 — GHOST IN THE ALLEY', reward: 1500 },
  { id: 3, key: 'convoy', title: 'CONTRACT 03 — CHROME CONVOY', reward: 2000 },
  { id: 4, key: 'redline', title: 'CONTRACT 04 — REDLINE SYNDICATE', reward: 2500 },
  { id: 5, key: 'blackout', title: 'CONTRACT 05 — CITYWIDE BLACKOUT', reward: 4000 },
  { id: 6, key: 'deaddrop', title: 'CONTRACT 06 — DEAD DROP DASH', reward: 1800 },
  { id: 7, key: 'harborhit', title: 'CONTRACT 07 — HARBOR HIT', reward: 2200 },
  { id: 8, key: 'ringroad', title: 'CONTRACT 08 — RING ROAD GAUNTLET', reward: 2800 },
  { id: 9, key: 'getaway', title: 'CONTRACT 09 — GETAWAY DRIVER', reward: 3000 },
  { id: 10, key: 'gunship', title: 'CONTRACT 10 — GUNSHIP HUNTER', reward: 5000 },
  { id: 11, key: 'armory', title: 'CONTRACT 11 — ARMORY RAID', reward: 7500 },
  { id: 12, key: 'holdline', title: 'CONTRACT 12 — HOLD THE LINE', reward: 6500 },
  { id: 13, key: 'ambush', title: 'CONTRACT 13 — CONVOY AMBUSH', reward: 7000 },
  { id: 14, key: 'officers', title: 'CONTRACT 14 — OFFICER HUNT', reward: 8000 },
  { id: 15, key: 'tankhunt', title: 'CONTRACT 15 — TANK HUNT', reward: 9000 },
  { id: 16, key: 'martial', title: 'CONTRACT 16 — MARTIAL LAW', reward: 12000 },
  { id: 17, key: 'courier', title: 'CONTRACT 17 — NIGHT COURIER', reward: 3400 },
  { id: 18, key: 'autotheft', title: 'CONTRACT 18 — AUTO THEFT RING', reward: 4200 },
  { id: 19, key: 'derby', title: 'CONTRACT 19 — RUSTLINE DEMOLITION DERBY', reward: 4800 },
  { id: 20, key: 'driftking', title: 'CONTRACT 20 — DRIFT KING', reward: 3800 },
  { id: 21, key: 'bounty', title: 'CONTRACT 21 — BOUNTY CHASE', reward: 5500 },
  { id: 22, key: 'escort', title: 'CONTRACT 22 — VIP ESCORT', reward: 6200 },
  { id: 23, key: 'tankcmd', title: 'CONTRACT 23 — TANK COMMANDER', reward: 11000 },
  { id: 24, key: 'siege', title: 'CONTRACT 24 — FORT HALO SIEGE', reward: 15000 }
];
const DEPOT = { x: 12000, y: 10400 }, HOLD = { x: 6400, y: 8800 };
const DROP_DEST = { x: 8800, y: 2400 }, HIDEOUT = { x: 4000, y: 8800 };
const HALO_R = 90;
const BANK = { x: 3600, y: 3200 }, HARBOR_SAFE = { x: 6400, y: 6800 }, EXTRACT = { x: 3200, y: 1600 }, EAST_CHOP = { x: 6000, y: 3600 };
const COURIER_STOPS = [[4800, 2400], [2400, 2400], [2400, 4800], [4000, 6400], [6400, 5600], [8000, 4000], [9600, 2400], [7200, 1600]];
const DERBY_C = { x: 4000, y: 12000 }, DRIFT_C = { x: 11200, y: 3200 }, ESCORT_START = { x: 8800, y: 11200 }, ESCORT_DEST = { x: 9600, y: 2400 }, SIEGE = { x: 12800, y: 9200 };
const RACE_CPS = [[3200, 2400], [4000, 2400], [4800, 2400], [4800, 3200], [4800, 4000], [4000, 4000], [3200, 4000], [3200, 3200]];

class MissionManager {
  constructor() {
    this.active = null; this.stage = 0; this.t = 0; this.done = new Set();
    this.title = 'NO ACTIVE JOB'; this.text = ''; this.target = null;
    this.markers = []; this.gig = null; this.beaconCool = 0; this.waves = 0;
    this.racers = []; this.cp = 0; this.convoy = null; this.terms = []; this.hackedCount = 0; this.countdown = 0;
    this.raceDone = false; this.holdMsg = '';
    this.army = []; this.wave = 0; this.waveT = 0; this.away = 0;
    this.tracked = JOBS[0].id; this.hits = []; this.ringCps = []; this.cpIdx = 0; this.lockT = 0; this.heliSeen = false;
    this.mv = []; this.theft = null; this.drift = null; this.rivals = []; this.hunters = []; this.escort = null; this.fugitive = null; this.tank = null; this.cmd = []; this.reinf = false;
  }
  reset(g) { this.cleanup(g); this.tracked = JOBS[0].id; this.done.clear(); this.active = null; this.title = 'NO ACTIVE JOB'; this.text = ''; this.target = null; this.gig = null; this.markers = []; }
  cleanup(g) {
    for (const r of this.racers) { const i = g.vehicles.indexOf(r); if (i >= 0) g.vehicles.splice(i, 1); }
    this.racers = [];
    for (const e of this.army) { if (e instanceof Vehicle) { const i = g.vehicles.indexOf(e); if (i >= 0 && !e.destroyed) g.vehicles.splice(i, 1); } else { const i = g.footCops.indexOf(e); if (i >= 0) g.footCops.splice(i, 1); } }
    this.army = [];
    for (const v of this.hits) { const i = g.vehicles.indexOf(v); if (i >= 0 && !v.destroyed) g.vehicles.splice(i, 1); }
    this.hits = [];
    if (this.convoy && this.convoy.driver !== 'player') { const i = g.vehicles.indexOf(this.convoy); if (i >= 0 && !this.convoy.destroyed) g.vehicles.splice(i, 1); }
    if (this.convoy) this.convoy.tag = null;
    this.convoy = null; this.terms = [];
    for (const v of this.mv) { if (v.driver === 'player') { v.tag = null; continue; } const i = g.vehicles.indexOf(v); if (i >= 0 && !v.destroyed) g.vehicles.splice(i, 1); }
    this.mv = []; this.theft = null; this.drift = null; this.rivals = []; this.hunters = []; this.escort = null; this.fugitive = null; this.tank = null; this.cmd = []; this.reinf = false;
    g.police.lockWanted = 0;
  }
  giveSupplies(g) {
    const pl = g.player;
    pl.owned[2] = pl.owned[3] = pl.owned[4] = true; pl.ammo[2] = Math.max(pl.ammo[2], 240); pl.ammo[3] = Math.max(pl.ammo[3], 8); pl.ammo[4] = Math.max(pl.ammo[4], 8);
    pl.armor = Math.max(pl.armor, 100); pl.hp = Math.min(pl.maxHp, pl.hp + 50);
    g.toast('CREW SUPPLY CRATE: ARMOR, SMG, EMP + FRAGS FULL');
  }
  freePoint(g, cx, cy, r) {
    for (let k = 0; k < 40; k++) {
      const a = Math.random() * 6.28, d = Math.random() * r, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      let ok = true;
      for (const b of g.world.spatial.queryRect(x - 14, y - 14, 28, 28)) if (b.type !== 'water' && circleVsAABB(x, y, 12, b)) { ok = false; break; }
      if (ok) return { x, y };
    }
    return { x: cx, y: cy };
  }
  spawnNear(g, cx, cy, minD, maxD) {
    for (let k = 0; k < 4; k++) { const sp = g.world.randomLaneSpawn(cx, cy, minD, maxD); if (sp) return sp; }
    const a = Math.random() * 6.28, d = (minD + maxD) / 2, p = this.freePoint(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 60);
    return { x: p.x, y: p.y, angle: a };
  }
  soldier(g, x, y, role) { const c = new FootCop(x, y, true).makeArmy(role); g.footCops.push(c); this.army.push(c); return c; }
  armyVeh(g, kind, x, y, ang, mode, ai) {
    const v = new Vehicle(kind, x, y, ang);
    v.driver = 'ai'; v.aiMode = mode; v.army = true; v.sirenOn = false; v.nitro = 0;
    v.ai = ai || { path: null, pi: 0, pathT: 0, rayT: 0, direct: false };
    g.vehicles.push(v); return v;
  }
  squad(g, cx, cy, r, rifles, heavies, officers) {
    for (let i = 0; i < rifles; i++) { const p = this.freePoint(g, cx, cy, r); this.soldier(g, p.x, p.y, 'rifle'); }
    for (let i = 0; i < heavies; i++) { const p = this.freePoint(g, cx, cy, r); this.soldier(g, p.x, p.y, 'heavy'); }
    for (let i = 0; i < officers; i++) { const p = this.freePoint(g, cx, cy, r * 0.5); this.soldier(g, p.x, p.y, 'officer'); }
  }
  pickNode(g, districts) {
    const c = g.world.roadNodes.filter((n) => n.type === 'ave' && districts.includes(g.world.getDistrictName(n.x, n.y)));
    return c[(Math.random() * c.length) | 0] || g.world.roadNodes[0];
  }
  spawnConvoy(g) {
    const N = g.world.roadNodes, ids = g.world.highwayNodeIds;
    const i0 = ids.findIndex((id) => N[id].x === HIGHWAY_NEAR && N[id].y === 8800), n = N[ids[i0]], m = N[ids[(i0 + 1) % ids.length]];
    const ang = Math.atan2(m.y - n.y, m.x - n.x), rx = -Math.sin(ang), ry = Math.cos(ang);
    ['armytruck', 'apc', 'armytruck', 'apc'].forEach((k, i) => {
      const t = 0.1 + i * 0.07;
      const v = this.armyVeh(g, k, lerp(n.x, m.x, t) + rx * 45, lerp(n.y, m.y, t) + ry * 45, ang, 'convoy', { from: n.id, to: m.id, cruise: 300, lane: 45, noLights: true });
      this.army.push(v);
    });
  }
  spawnOfficers(g) {
    this.officers = [];
    for (let i = 0; i < 3; i++) {
      const n = this.pickNode(g, [DISTRICTS.AIR, DISTRICTS.MARINA, DISTRICTS.FORT, DISTRICTS.BEACH, DISTRICTS.GARDENS, DISTRICTS.SLUMS]);
      this.squad(g, n.x, n.y, 140, 4, 1, 0);
      const p = this.freePoint(g, n.x, n.y, 60), o = this.soldier(g, p.x, p.y, 'officer'); this.officers.push(o);
    }
  }
  trackedContract() { return CONTRACTS.find((c) => c.id === this.tracked) || null; }
  // the story decides which job is next
  advanceTrack() { const n = JOBS.find((j) => !this.done.has(j.id)); if (n) this.tracked = n.id; }
  setTrack(id, g) {
    if (this.done.has(id) || id !== this.tracked) return;
    g.gps.wp = null; g.gps.tgtKey = null;
    g.toast('GPS SET — FOLLOW THE YELLOW LINE');
    g.sound.click(1100);
  }
  spawnHits(g) {
    const N = g.world.roadNodes.filter((n) => n.type === 'ave' && n.x >= 4800 && n.x <= 7200 && n.y >= 5600 && n.y <= 7200);
    for (let i = 0; i < 4; i++) {
      const n = N[(Math.random() * N.length) | 0], m = g.world.roadNodes[n.links[(Math.random() * n.links.length) | 0]];
      const t = 0.3 + Math.random() * 0.4, ang = Math.atan2(m.y - n.y, m.x - n.x);
      const v = new Vehicle(i % 2 ? 'metrocab' : 'valkyrie', lerp(n.x, m.x, t) - Math.sin(ang) * LANE_OFFSET, lerp(n.y, m.y, t) + Math.cos(ang) * LANE_OFFSET, ang);
      v.driver = 'ai'; v.aiMode = 'flee'; v.tag = 'hit'; v.accent = '#ff2a4b'; v.bodyColor = '#220a12'; v.maxHp = v.hp = 85;
      v.ai = { from: n.id, to: m.id, cruise: 300 + Math.random() * 80, noLights: true };
      g.vehicles.push(v); this.hits.push(v);
    }
  }
  freeValetReplacement() { return this.active && this.active.key === 'ghost'; }

  start(c, g) {
    this.cleanup(g);
    this.active = c; this.startedAt = g.time; this.stage = 0; this.t = 0; this.waves = 0; this.cp = 0; this.hackedCount = 0; this.raceDone = false;
    g.sound.missionStart();
    g.story.onStart(c);
    if (c.key === 'blackout') {
      g.police.lockWanted = 5; g.police.setWanted(5, g);
      this.stage = 0; this.t = 75;
    } else if (c.key === 'deaddrop') {
      this.t = 155; g.police.setWanted(2, g);
    } else if (c.key === 'harborhit') {
      this.t = 180; this.spawnHits(g);
    } else if (c.key === 'ringroad') {
      this.t = 130; this.cpIdx = 0;
      const ids = g.world.highwayNodeIds, N = g.world.roadNodes;
      const i0 = Math.max(0, ids.findIndex((id) => N[id].x === HIGHWAY_NEAR && N[id].y === 4000));
      this.ringCps = [];
      for (let k = 2; k <= ids.length; k += 2) { const n = N[ids[(i0 + k) % ids.length]]; this.ringCps.push({ x: n.x, y: n.y }); }
    } else if (c.key === 'getaway') {
      this.t = 205; this.lockT = 55;
    } else if (c.key === 'armory') {
      this.t = 310; this.giveSupplies(g);
      this.squad(g, DEPOT.x, DEPOT.y, 330, 12, 4, 1);
      for (const [dx, dy] of [[-160, 40], [150, -50]]) { const p = this.freePoint(g, DEPOT.x + dx, DEPOT.y + dy, 60); this.army.push(this.armyVeh(g, 'apc', p.x, p.y, Math.random() * 6.28, 'army')); }
    } else if (c.key === 'holdline') {
      this.t = 100; this.wave = 0; this.waveT = 4; this.away = 0; this.giveSupplies(g);
    } else if (c.key === 'ambush') {
      this.t = 210; this.spawnConvoy(g);
    } else if (c.key === 'officers') {
      this.t = 320; this.giveSupplies(g); this.spawnOfficers(g);
    } else if (c.key === 'tankhunt') {
      this.t = 280; this.giveSupplies(g);
      const n = this.pickNode(g, [DISTRICTS.AIR, DISTRICTS.SKY, DISTRICTS.BEACH]);
      this.squad(g, n.x, n.y, 180, 6, 2, 0);
      const tk = this.armyVeh(g, 'tank', n.x + 30, n.y, 0, 'army'); this.army.push(tk); this.tank = tk;
      for (const dx of [-170, 170]) { const p = this.freePoint(g, n.x + dx, n.y + 40, 40); this.army.push(this.armyVeh(g, 'apc', p.x, p.y, 0, 'army')); }
    } else if (c.key === 'martial') {
      this.t = 140; this.wave = 0; this.waveT = 6; this.giveSupplies(g);
      g.police.lockWanted = 5; g.police.setWanted(5, g);
    } else if (c.key === 'courier') {
      this.t = 80; this.cpIdx = 0; this.ringCps = COURIER_STOPS.map(([x, y]) => ({ x, y }));
    } else if (c.key === 'autotheft') {
      this.t = 340; this.theft = { cars: [], idx: 0 };
      for (const [k, x, y] of [['supercar', 4000, 3200], ['muscle', 6400, 6400], ['limo', 2400, 2400]]) {
        const v = new Vehicle(k, x + 260, y + LANE_OFFSET, 0);
        v.driver = null; v.aiMode = 'parked'; v.parkBrake = true; v.tag = 'theft'; v.accent = '#ffbe00'; v.maxHp = v.hp = Math.max(v.maxHp, 150);
        g.vehicles.push(v); this.mv.push(v); this.theft.cars.push(v);
      }
    } else if (c.key === 'derby') {
      this.t = 170; this.rivals = [];
      ['muscle', 'pickup', 'sedan', 'hatch', 'suv', 'muscle'].forEach((k) => {
        const sp = this.spawnNear(g, DERBY_C.x, DERBY_C.y, 450, 1000);
        const v = new Vehicle(k, sp.x, sp.y, sp.angle);
        v.driver = 'ai'; v.aiMode = 'hunt'; v.tag = 'derby'; v.accent = '#ff2a4b'; v.bodyColor = '#220a12'; v.maxHp = v.hp = 100;
        v.ai = { hold: true, speed: 430 + Math.random() * 130 };
        g.vehicles.push(v); this.mv.push(v); this.rivals.push(v);
      });
    } else if (c.key === 'driftking') {
      this.t = 130; this.drift = { score: 0, goal: 2400 };
    } else if (c.key === 'bounty') {
      this.t = 200;
      const n = this.pickNode(g, [DISTRICTS.SKY]), m = g.world.roadNodes[n.links[0]], ang = Math.atan2(m.y - n.y, m.x - n.x);
      const v = new Vehicle('supercar', lerp(n.x, m.x, 0.4) - Math.sin(ang) * LANE_OFFSET, lerp(n.y, m.y, 0.4) + Math.cos(ang) * LANE_OFFSET, ang);
      v.driver = 'ai'; v.aiMode = 'flee'; v.tag = 'bounty'; v.accent = '#ff007f'; v.bodyColor = '#1a0a18'; v.maxHp = v.hp = 260; v.nitro = 0;
      v.ai = { from: n.id, to: m.id, cruise: 460, noLights: true };
      g.vehicles.push(v); this.mv.push(v); this.fugitive = v;
    } else if (c.key === 'escort') {
      this.t = 300; this.wave = 0; this.waveT = 8; this.away = 0; this.hunters = [];
      const N = g.world.roadNodes, n0 = g.world.getNearestRoadNode(ESCORT_START.x, ESCORT_START.y), n1 = g.world.getNearestRoadNode(ESCORT_DEST.x, ESCORT_DEST.y);
      const path = findRoadPath(N, n0.id, n1.id) || [], nx = path[1] || n0, ang = Math.atan2(nx.y - n0.y, nx.x - n0.x);
      const v = new Vehicle('limo', n0.x + Math.cos(ang) * 90, n0.y + Math.sin(ang) * 90, ang);
      v.driver = 'ai'; v.aiMode = 'escort'; v.tag = 'escort'; v.accent = '#ffbe00'; v.maxHp = v.hp = 520; v.nitro = 0;
      v.ai = { path, pi: 1, cruise: 290, hold: true, from: n0.id, to: nx.id };
      g.vehicles.push(v); this.mv.push(v); this.escort = v;
    } else if (c.key === 'tankcmd') {
      this.t = 280; this.wave = 0; this.waveT = 4; this.stage = 0;
      const pl = g.player;
      if (pl.inVehicle) pl.exitVehicle(g);
      const p = this.freePoint(g, pl.x + 40, pl.y + 40, 60), tk = new Vehicle('tank', p.x, p.y, 0);
      tk.army = false; tk.driver = null; tk.aiMode = 'parked'; tk.tag = 'tankcmd'; tk.maxHp = tk.hp = 800; tk.accent = '#00f5ff'; tk.bodyColor = '#1c2a24'; tk.nitro = 0;
      g.vehicles.push(tk); this.mv.push(tk); this.tank = tk;
      pl.enterVehicle(tk, g);
      g.toast('CREW LOANER: ARMY TANK — AIM WITH THE MOUSE, LMB FIRES THE MAIN GUN');
    } else if (c.key === 'siege') {
      this.t = 370; this.giveSupplies(g); this.cmd = []; this.reinf = false;
      this.squad(g, SIEGE.x, SIEGE.y, 380, 14, 5, 1);
      for (const [dx, dy] of [[-210, -120], [190, 150]]) {
        const p = this.freePoint(g, SIEGE.x + dx, SIEGE.y + dy, 70), v = this.armyVeh(g, 'armytruck', p.x, p.y, Math.random() * 6.28, 'parked');
        v.tag = 'command'; v.maxHp = v.hp = 520; v.parkBrake = true; v.accent = '#ff2a4b'; this.army.push(v); this.cmd.push(v);
      }
      for (const [dx, dy, k] of [[-300, 120, 'apc'], [280, -140, 'apc'], [0, 260, 'tank']]) { const p = this.freePoint(g, SIEGE.x + dx, SIEGE.y + dy, 70); this.army.push(this.armyVeh(g, k, p.x, p.y, Math.random() * 6.28, 'army')); }
    } else if (c.key === 'gunship') {
      this.t = 240; this.heliSeen = false;
      const pl = g.player;
      pl.owned[2] = true; pl.ammo[2] = Math.max(pl.ammo[2], 180); pl.owned[3] = true; pl.ammo[3] = Math.max(pl.ammo[3], 6); pl.owned[4] = true; pl.ammo[4] = Math.max(pl.ammo[4], 6);
      g.toast('CREW SUPPLY CRATE: SMG, EMP + FRAGS LOADED');
      g.police.lockWanted = 4; g.police.setWanted(4, g); g.police.heliCooldown = 0;
      if (!g.police.heli) g.police.spawnHeli(g);
    }
  }
  fail(reason, g) {
    g.toast('JOB FAILED — ' + reason);
    g.sound.missionFail();
    g.story.onFail(this.active, reason);
    this.cleanup(g);
    this.active = null; this.beaconCool = 3;
    if (g.police.wantedLevel > 0 && g.police.lockWanted === 0) { /* leave wanted */ }
  }
  complete(g) {
    const c = this.active;
    this.done.add(c.id);
    g.player.addCash(c.reward, g);
    if (g.street) g.street.onContract(c);
    g.toast(c.title.split('—')[1].trim() + ' COMPLETE  +$' + c.reward.toLocaleString());
    g.sound.missionComplete();
    if (g.showResult) g.showResult(c, g.time - (this.startedAt || g.time), this.done.size);
    g.floatText(g.player.pos.x, g.player.pos.y - 40, '+$' + c.reward.toLocaleString(), '#00ff88');
    this.cleanup(g);
    this.active = null; this.beaconCool = 4; this.advanceTrack();
    g.story.onComplete(c);
    if (g.save) g.save.write();
  }
  onPlayerDied(g) { if (this.active) this.fail('RUNNER DOWN', g); this.gig = null; }

  /* ---- event hooks ---- */
  onHack(t, g) {
    if (!this.active || this.active.key !== 'ghost' || this.stage !== 1) return;
    if (!this.terms.includes(t)) return;
    this.hackedCount++;
    if (this.hackedCount === 2) { g.police.reportCrime(2, t.x, t.y, true); g.toast('SECURITY ALERT — NCPD DISPATCHED'); }
    if (this.hackedCount >= 3) { this.stage = 2; g.toast('ALL TERMINALS HACKED — SUMMON YOUR CAR (Q)'); if (g.player.inVehicle && g.player.inVehicle === g.player.personalCar) this.stage = 3; }
  }
  onValetArrived(v) { if (this.active && this.active.key === 'ghost' && this.stage === 2) { this.stage = 3; window.GAME.toast('CAR READY — REACH THE EXTRACTION PAD'); } }
  onCarjack(v) { if (this.convoy === v && this.active && this.stage <= 2) { this.stage = 3; } }
  onDrift(v, g) {
    if (!this.active || this.active.key !== 'driftking' || this.stage !== 1 || v.driftScore < 150) return;
    if (Math.hypot(v.x - DRIFT_C.x, v.y - DRIFT_C.y) > 950) { g.toast('OUT OF THE DRIFT ZONE — NO SCORE'); return; }
    this.drift.score += v.driftScore;
    g.sound.click(1300);
  }
  onPlayerEnter(v) {
    if (this.active && this.active.key === 'autotheft' && this.theft && v === this.theft.cars[this.theft.idx]) { const G = window.GAME; G.police.reportCrime(2, v.x, v.y, true); G.toast('GRAND THEFT — NCPD ALERTED. DELIVER IT TO A CHOP-SHOP'); }
    if (this.convoy === v && this.active && this.active.key === 'convoy' && this.stage <= 2) { this.stage = 3; window.GAME.toast('CONVOY HIJACKED — DELIVER TO THE EAST CHOP-SHOP'); }
    if (this.active && this.active.key === 'ghost' && this.stage === 2 && v === window.GAME.player.personalCar) this.stage = 3;
  }
  onPlayerExit(v) {
    if (this.gig && this.gig.vehicle === v) { this.gig = null; window.GAME.toast('GIG ENDED'); }
  }
  onVehicleDestroyed(v, g) {
    if (this.convoy === v && this.active && this.active.key === 'convoy') this.fail('CONVOY DESTROYED', g);
    if (this.gig) {
      if (this.gig.vehicle === v) { this.gig = null; g.toast('GIG ENDED — VEHICLE LOST'); }
      else if (this.gig.type === 'vig' && this.gig.target === v) this.vigDone(g, true);
    }
  }

  /* ---- gigs ---- */
  toggleGig(g) {
    const v = g.player.inVehicle;
    if (this.gig) { this.gig = null; g.toast('GIG CANCELLED'); return; }
    if (!v) { g.toast('GET IN A METROCAB (TAXI) OR ENFORCER (VIGILANTE) AND PRESS T'); return; }
    if (v.specId === 'metrocab') {
      this.gig = { type: 'taxi', stage: 'pickup', vehicle: v, earn: 0, drift: 0, fares: 0 };
      this.newFare(g); g.toast('CYBER-TAXI ONLINE — PICK UP YOUR FARE');
    } else if (v.specId === 'enforcer') {
      this.gig = { type: 'vig', vehicle: v, target: null, streak: 0, timer: 0, wait: 1 };
      g.toast('VIGILANTE MODE — HUNT THE SYNDICATE');
    } else g.toast('T WORKS IN A METROCAB OR ENFORCER');
  }
  randomNodeAround(g, minD, maxD) {
    const p = g.player;
    for (let i = 0; i < 40; i++) {
      const n = g.world.roadNodes[(Math.random() * g.world.roadNodes.length) | 0];
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d > minD && d < maxD) return n;
    }
    return g.world.roadNodes[(Math.random() * g.world.roadNodes.length) | 0];
  }
  newFare(g) {
    const n = this.randomNodeAround(g, 600, 2200);
    const c = g.world.getNearestCurbPoint(n.x + 30, n.y + 30);
    this.gig.stage = 'pickup'; this.gig.pickup = c; this.gig.drift = 0;
  }
  vigSpawn(g) {
    const sp = g.world.randomLaneSpawn(g.player.x, g.player.y, 900, 1700);
    if (!sp) return;
    const v = new Vehicle('valkyrie', sp.x, sp.y, sp.angle);
    v.driver = 'ai'; v.aiMode = 'flee'; v.tag = 'syndicate'; v.accent = '#ff2a4b'; v.bodyColor = '#220a12';
    v.ai = { from: sp.from, to: sp.to, cruise: 470, noLights: true, drift: true };
    v.maxHp = v.hp = 90;
    g.vehicles.push(v);
    this.gig.target = v; this.gig.timer = 100;
    g.toast('SYNDICATE CAR SPOTTED — INTERCEPT');
  }
  vigDone(g, killed) {
    const gg = this.gig; if (!gg) return;
    if (killed) {
      const bounty = 300 + gg.streak * 150;
      g.player.addCash(bounty, g);
      g.floatText(g.player.pos.x, g.player.pos.y - 40, 'BOUNTY +$' + bounty, '#00ff88');
      gg.streak++;
    } else {
      gg.streak = 0; g.toast('TARGET ESCAPED');
      const i = g.vehicles.indexOf(gg.target); if (i >= 0) g.vehicles.splice(i, 1);
    }
    gg.target = null; gg.wait = 3;
  }

  /* ---- racers ---- */
  startRace(g) {
    const S = g.world.roadNodes[g.world.nodeIndex(2, 3)];
    const grid = [[-40, 20], [-90, -20], [-140, 20]];
    for (let i = 0; i < 3; i++) {
      const v = new Vehicle('valkyrie', S.x + grid[i][0] - 50, S.y + LANE_OFFSET - 14 + grid[i][1] * 0.5, 0);
      v.maxHp = v.hp = 280; v.driver = 'ai'; v.aiMode = 'racer'; v.tag = 'racer'; v.accent = ['#ff007f', '#ffbe00', '#b026ff'][i]; v.nitro = 80;
      v.ai = { cp: 0, path: null, pi: 0, hold: true, skill: 0.66 + i * 0.03, nitroT: 0, noStuckWarp: 0 };   // (eased: they no longer skid off at every corner)
      g.vehicles.push(v); this.racers.push(v);
    }
    this.cp = 0; this.countdown = 3.4; this.raceDone = false; this.raceGo = false;
  }
  driveRacer(v, dt, g) {
    const ai = v.ai;
    if (ai.hold) { AI.holdStill(v); return; }
    if (ai.cp >= RACE_CPS.length) { v.throttle = 0; v.brake = 0.5; return; }
    const cpt = RACE_CPS[ai.cp];
    if (Math.hypot(cpt[0] - v.x, cpt[1] - v.y) < 95) { ai.cp++; ai.path = null; if (ai.cp >= RACE_CPS.length) this.racerFinished(v, g); return; }
    if (!ai.path || ai.pi >= ai.path.length) {
      const n0 = g.world.getNearestRoadNode(v.x, v.y), n1 = g.world.getNearestRoadNode(cpt[0], cpt[1]);
      ai.path = findRoadPath(g.world.roadNodes, n0.id, n1.id); ai.pi = 0;
      if (ai.path.length > 1 && Math.hypot(ai.path[0].x - v.x, ai.path[0].y - v.y) < 60) ai.pi = 1;
    }
    const wp = ai.path[Math.min(ai.pi, ai.path.length - 1)];
    if (Math.hypot(wp.x - v.x, wp.y - v.y) < 100 && ai.pi < ai.path.length) ai.pi++;
    const w2 = ai.path[Math.min(ai.pi, ai.path.length - 1)];
    let ts = 600 * ai.skill;
    ts = AI.cornerLimit(v, w2, ai.path[ai.pi + 1], Math.hypot(w2.x - v.x, w2.y - v.y), ts);
    const pcp = this.cp;
    if (ai.cp > pcp + 1) ts *= 0.78; else if (ai.cp < pcp - 1) ts *= 1.18;
    const desired = Math.atan2(w2.y - v.y, w2.x - v.x);
    const straight = Math.abs(angleDiff(v.angle, desired)) < 0.15;
    ai.nitroT -= dt;
    const nitro = straight && v.nitro > 45 && ts > 520;
    AI.drive(v, dt, g, w2.x, w2.y, ts, { drift: false, nitro: nitro || (v.nitroActive && v.nitro > 8 && straight && ts > 520), gain: 2.8 });
    if (v.ai.stuckCount > 3) { v.ai.stuckCount = 0; g.recoverVehicle(v, { x: wp.x, y: wp.y }); }
  }
  racerFinished(v, g) {
    if (!this.active || this.active.key !== 'redline' || this.raceDone) return;
    this.raceDone = true;
    this.fail('A RIVAL TOOK THE LINE — FINISH FIRST NEXT TIME', g);
  }

  /* ---- per-frame ---- */
  update(dt, g) {
    const p = g.player, pp = p.pos;
    this.beaconCool = Math.max(0, this.beaconCool - dt);
    this.markers = [];
    // beacons: driving or walking into the glowing halo starts the contract automatically
    // only the next job of the story is marked on the streets
    const nj = this.active ? null : g.story.next();
    if (nj) {
      const b = g.story.beacon(nj.id), c = CONTRACTS[nj.id - 1];
      this.tracked = nj.id;
      this.markers.push({ x: b.x, y: b.y, r: HALO_R, color: STORY_COLOR, label: '▶ ' + CAST[nj.who].first.toUpperCase() + ' · ' + jobName(c), beacon: true, tracked: true });
      if (this.beaconCool <= 0 && g.state === 'playing' && !p.dead && !(g.street && g.street.race) && Math.hypot(pp.x - b.x, pp.y - b.y) < HALO_R) this.start(c, g);
    }
    this.target = null;
    if (this.active) this.updateActive(dt, g);
    else {
      const idle = g.story.idle();
      this.title = this.gig ? (this.gig.type === 'taxi' ? 'SIDE GIG — CYBER-TAXI' : 'SIDE GIG — VIGILANTE') : idle.title;
      if (!this.gig) {
        this.text = idle.text;
        if (nj) { const b = g.story.beacon(nj.id); this.target = { x: b.x, y: b.y }; }
      }
    }
    this.updateGig(dt, g);
  }

  updateActive(dt, g) {
    const p = g.player, pp = p.pos, c = this.active, d = (x, y) => Math.hypot(pp.x - x, pp.y - y);
    const sj = g.story.job(c.id);
    this.title = (sj ? 'JOB ' + sj.n + ' OF ' + JOBS.length + ' · ' : '') + jobName(c);
    const police = g.police;
    switch (c.key) {
      case 'wheelman': {
        if (this.stage === 0) {
          this.text = 'Drive to the Downtown Cyber-Bank.'; this.target = BANK;
          this.markers.push({ x: BANK.x, y: BANK.y, r: 140, color: '#ffbe00', label: 'CYBER-BANK' });
          if (d(BANK.x, BANK.y) < 140) { this.stage = 1; this.t = 45; this.waves = 0; police.lockWanted = 3; police.setWanted(3, g); g.toast('CREW IS DRILLING THE VAULT — HOLD THE BANK'); }
        } else if (this.stage === 1) {
          this.markers.push({ x: BANK.x, y: BANK.y, r: 240, color: '#ff2a4b', label: 'HOLD' });
          const inZone = d(BANK.x, BANK.y) < 260;
          if (inZone) this.t -= dt;
          this.text = (inZone ? 'Hold off the SWAT waves — ' : 'RETURN TO THE BANK — ') + Math.max(0, Math.ceil(this.t)) + 's left on the drill.';
          this.target = BANK;
          const el = 45 - this.t;
          if (this.waves < 2 && el > 12 + this.waves * 16) { this.waves++; police.spawnCop(g, 'mule'); police.spawnCop(g, 'enforcer'); g.toast('SWAT WAVE ' + this.waves + ' INBOUND'); }
          if (this.t <= 0) { this.stage = 2; police.lockWanted = 0; this.t = 0; g.toast('VAULT CRACKED — LOSE THE HEAT AND RUN'); }
        } else {
          const hot = police.wantedLevel > 0;
          this.text = hot ? 'Break line of sight and clear your Wanted Level.' : 'Reach the Harbor Safehouse.';
          this.target = hot ? null : HARBOR_SAFE;
          this.markers.push({ x: HARBOR_SAFE.x, y: HARBOR_SAFE.y, r: 110, color: '#00ff88', label: 'HARBOR SAFEHOUSE' });
          if (!hot && d(HARBOR_SAFE.x, HARBOR_SAFE.y) < 110) this.complete(g);
        }
        break;
      }
      case 'ghost': {
        if (this.stage === 0) {
          this.text = 'Slip into the Corporate Plaza alleys.'; this.target = { x: 2000, y: 1600 };
          this.markers.push({ x: 2000, y: 1600, r: 150, color: '#ffbe00', label: 'ALLEY ENTRY' });
          if (d(2000, 1600) < 150) {
            this.stage = 1;
            this.terms = g.world.terminals.slice().sort((a, b) => Math.hypot(a.x - 2000, a.y - 1600) - Math.hypot(b.x - 2000, b.y - 1600)).slice(0, 3);
            for (const t of this.terms) t.hacked = false;
            g.toast('HACK 3 DATA TERMINALS — DODGE THE LASERS (SPACE = CYBER-DASH)');
          }
        } else if (this.stage === 1) {
          const rem = this.terms.filter((t) => !t.hacked);
          this.text = 'Hold [E] to hack data terminals — ' + rem.length + ' remaining. Lasers cost HP and a star.';
          let best = null, bd = Infinity;
          for (const t of rem) { const dd = d(t.x, t.y); if (dd < bd) { bd = dd; best = t; } }
          if (best) this.target = { x: best.x, y: best.y };
          for (const t of this.terms) this.markers.push({ x: t.x, y: t.y, r: 22, color: t.hacked ? '#44506a' : '#00ff88', label: t.hacked ? '' : 'DATA' });
        } else if (this.stage === 2) {
          this.text = 'Summon your car with Q, then pull out.';
          if (p.inVehicle && p.inVehicle === p.personalCar) this.stage = 3;
        } else {
          this.text = p.inVehicle ? 'Reach the extraction pad.' : 'Get back in a vehicle and reach the extraction pad.';
          this.target = EXTRACT;
          this.markers.push({ x: EXTRACT.x, y: EXTRACT.y, r: 100, color: '#00ff88', label: 'EXTRACTION' });
          if (p.inVehicle && d(EXTRACT.x, EXTRACT.y) < 100) this.complete(g);
        }
        break;
      }
      case 'convoy': {
        if (this.stage === 0) {
          this.text = 'The convoy is on the Overdrive Highway. Find it.';
          // spawn on first frame of mission
          const pn = g.world.getNearestRoadNode(pp.x, pp.y);
          let hn = g.world.highwayNodeIds.map((id) => g.world.roadNodes[id]).sort((a, b) => Math.hypot(a.x - pp.x, a.y - pp.y) - Math.hypot(b.x - pp.x, b.y - pp.y))[2];
          const hn2 = g.world.roadNodes[hn.links.find((id) => g.world.roadNodes[id].type === 'hwy')];
          const v = new Vehicle('mule', hn.x + 120, hn.y + 45, 0);
          v.accent = '#ffbe00'; v.maxHp = v.hp = 350; v.driver = 'ai'; v.aiMode = 'convoy'; v.tag = 'convoy'; v.invuln = 0;
          v.ai = { from: hn.id, to: hn2.id, cruise: 400, noLights: true, noAvoid: false, lane: 45 };
          g.vehicles.push(v); this.convoy = v; this.stage = 1;
          g.toast('ARMORED CONVOY SPOTTED — DISABLE IT (EMP, RAMMING OR FIREPOWER)');
        } else {
          const v = this.convoy;
          if (!v || v.destroyed) { this.fail('CONVOY DESTROYED', g); break; }
          this.target = { x: v.x, y: v.y };
          this.markers.push({ x: v.x, y: v.y, r: 44, color: '#ffbe00', label: 'CONVOY ' + Math.max(0, Math.round(v.hp / v.maxHp * 100)) + '%' });
          if (this.stage === 1) {
            this.text = 'Disable the armored Mule: ram it, shoot it or fire an EMP.';
            if (v.driver === 'ai' && (v.disabled > 0 || v.hp / v.maxHp <= 0.6)) {
              // crew bails out; hull left for the taking
              const right = { x: -Math.sin(v.angle), y: Math.cos(v.angle) };
              const ped = new Pedestrian(v.x + right.x * 36, v.y + right.y * 36); ped.scare(v.x, v.y, 8); g.peds.push(ped);
              v.driver = null; v.aiMode = 'parked'; v.ai = null; v.parkBrake = true; v.disabled = 0;
              police.reportCrime(2, v.x, v.y, true);
              this.stage = 2; g.toast('CONVOY DISABLED — HIJACK IT [E]');
            }
          } else if (this.stage === 2) {
            this.text = 'Hijack the armored Mule [E].';
          } else {
            this.text = 'Deliver the Mule to the East Chop-Shop.'; this.target = EAST_CHOP;
            this.markers.push({ x: EAST_CHOP.x, y: EAST_CHOP.y, r: 130, color: '#ff007f', label: 'DROP-OFF' });
            if (p.inVehicle === v && d(EAST_CHOP.x, EAST_CHOP.y) < 130) this.complete(g);
          }
        }
        break;
      }
      case 'redline': {
        if (this.stage === 0) {
          this.text = 'Line up on the start grid in a car.'; this.target = { x: 2400, y: 3200 };
          if (!p.inVehicle) this.text = 'Get in a car — the race starts at the grid.';
          else if (d(2400, 3200) < 120) { this.stage = 1; this.startRace(g); g.toast('RACERS ON THE GRID — GET READY'); }
        } else if (this.stage === 1) {
          this.countdown -= dt;
          this.text = this.countdown > 0.4 ? 'Starting in ' + Math.ceil(this.countdown - 0.4) + '…' : 'GO!';
          this.target = { x: RACE_CPS[0][0], y: RACE_CPS[0][1] };
          if (this.countdown <= 0.4 && !this.raceGo) { this.raceGo = true; for (const r of this.racers) if (r.ai) r.ai.hold = false; g.toast('GO GO GO!'); }
          if (this.countdown <= 0) this.stage = 2;
        } else {
          const cpt = RACE_CPS[Math.min(this.cp, RACE_CPS.length - 1)];
          this.target = { x: cpt[0], y: cpt[1] };
          let ahead = 0;
          for (const r of this.racers) if (r.ai && r.ai.cp > this.cp) ahead++;
          this.text = 'Checkpoint ' + (this.cp + 1) + '/8 — position ' + (ahead + 1) + '/4.';
          for (let i = this.cp; i < Math.min(RACE_CPS.length, this.cp + 2); i++) this.markers.push({ x: RACE_CPS[i][0], y: RACE_CPS[i][1], r: 70, color: i === this.cp ? '#00ff88' : '#ffbe00', label: String(i + 1) });
          if (d(cpt[0], cpt[1]) < 90) {
            this.cp++; g.sound.checkpoint(); g.floatText(cpt[0], cpt[1] - 40, 'CHECKPOINT ' + this.cp, '#00ff88');
            if (this.cp >= RACE_CPS.length && !this.raceDone) { this.raceDone = true; this.complete(g); }
          }
          if (!p.inVehicle && this.cp > 0 && Math.random() < 0.0) { /* on-foot allowed */ }
        }
        break;
      }
      case 'deaddrop': {
        this.t -= dt; this.target = DROP_DEST;
        this.text = 'Deliver the package to the Skyline Heights drop — ' + Math.max(0, Math.ceil(this.t)) + 's. NCPD is already hunting you.';
        this.markers.push({ x: DROP_DEST.x, y: DROP_DEST.y, r: 110, color: '#ff007f', label: 'DROP-OFF' });
        if (d(DROP_DEST.x, DROP_DEST.y) < 110) this.complete(g);
        else if (this.t <= 0) this.fail('THE BUYER WALKED', g);
        break;
      }
      case 'harborhit': {
        this.t -= dt;
        const alive = this.hits.filter((v) => !v.destroyed && g.vehicles.includes(v));
        let best = null, bd = Infinity;
        for (const v of alive) { this.markers.push({ x: v.x, y: v.y, r: 46, color: '#ff2a4b', label: 'TARGET' }); const dd = d(v.x, v.y); if (dd < bd) { bd = dd; best = v; } }
        if (best) this.target = { x: best.x, y: best.y };
        this.text = 'Destroy the syndicate cars in the Harbor — ' + alive.length + ' left, ' + Math.max(0, Math.ceil(this.t)) + 's.';
        if (!alive.length) this.complete(g);
        else if (this.t <= 0) this.fail('THE SYNDICATE GOT AWAY', g);
        break;
      }
      case 'ringroad': {
        if (this.stage === 0) {
          this.text = p.inVehicle ? 'Hit the Ring Road!' : 'Get in a car — the Ring Road gauntlet starts when you move out.';
          if (p.inVehicle) { this.stage = 1; g.toast('GO! HIT EVERY CHECKPOINT AROUND THE HIGHWAY RING'); }
        } else {
          this.t -= dt;
          const cp = this.ringCps[this.cpIdx];
          this.target = { x: cp.x, y: cp.y };
          this.text = 'Ring Road checkpoint ' + (this.cpIdx + 1) + '/' + this.ringCps.length + ' — ' + Math.max(0, Math.ceil(this.t)) + 's left. Nitro helps.';
          for (let i = this.cpIdx; i < Math.min(this.ringCps.length, this.cpIdx + 2); i++) this.markers.push({ x: this.ringCps[i].x, y: this.ringCps[i].y, r: 120, color: i === this.cpIdx ? '#00ff88' : '#ffbe00', label: String(i + 1) });
          if (d(cp.x, cp.y) < 120) {
            this.cpIdx++; g.sound.checkpoint(); g.floatText(cp.x, cp.y, 'CHECKPOINT ' + this.cpIdx, '#00ff88'); this.t += 3;
            if (this.cpIdx >= this.ringCps.length) this.complete(g);
          } else if (this.t <= 0) this.fail('OUT OF TIME', g);
        }
        break;
      }
      case 'getaway': {
        if (this.stage === 0) {
          this.text = p.inVehicle ? 'The crew is in. Go!' : 'Get in a car — your crew is loading the van.';
          if (p.inVehicle) { this.stage = 1; police.lockWanted = 3; police.setWanted(3, g); g.toast('ALARM TRIPPED — 3 STARS. REACH THE MARINA HIDEOUT'); }
        } else {
          this.t -= dt; this.lockT -= dt; this.target = HIDEOUT;
          if (this.lockT <= 0 && police.lockWanted > 0) { police.lockWanted = 0; g.toast('THE HEAT IS EASING — SHAKE THEM!'); }
          this.text = 'Get the crew to the Sunset Marina hideout — ' + Math.max(0, Math.ceil(this.t)) + 's.' + (police.wantedLevel > 0 ? ' Cops on you.' : '');
          this.markers.push({ x: HIDEOUT.x, y: HIDEOUT.y, r: 120, color: '#00ff88', label: 'HIDEOUT' });
          if (p.inVehicle && d(HIDEOUT.x, HIDEOUT.y) < 120) { police.lockWanted = 0; police.setWanted(0, g); this.complete(g); }
          else if (this.t <= 0) this.fail('THE CREW BAILED', g);
        }
        break;
      }
      case 'gunship': {
        this.t -= dt;
        const h = police.heli;
        if (h) { this.heliSeen = true; this.target = { x: h.x, y: h.y }; this.markers.push({ x: h.x, y: h.y, r: 70, color: '#ff2a4b', label: 'GUNSHIP ' + Math.max(0, Math.round(h.hp / h.maxHp * 100)) + '%' }); }
        this.text = 'Bring down the NCPD gunship — SMG, EMP and frags are loaded. ' + Math.max(0, Math.ceil(this.t)) + 's.';
        if (this.heliSeen && !h) { police.lockWanted = 0; this.complete(g); }
        else if (this.t <= 0) this.fail('THE GUNSHIP ESCAPED', g);
        break;
      }
      case 'armory': {
        this.t -= dt;
        const soldiers = this.army.filter((e) => e instanceof FootCop && !e.dead), vehs = this.army.filter((e) => e instanceof Vehicle && !e.destroyed && g.vehicles.includes(e));
        let best = null, bd = Infinity;
        for (const e of [...soldiers, ...vehs]) { const dd = d(e.x, e.y); if (dd < bd) { bd = dd; best = e; } }
        this.target = best ? { x: best.x, y: best.y } : { x: DEPOT.x, y: DEPOT.y };
        if (bd > 700) this.target = { x: DEPOT.x, y: DEPOT.y };
        this.markers.push({ x: DEPOT.x, y: DEPOT.y, r: 330, color: '#ff2a4b', label: 'ARMY DEPOT' });
        this.text = 'Storm the Fort Halo depot: ' + soldiers.length + ' soldiers and ' + vehs.length + ' APCs left — ' + Math.max(0, Math.ceil(this.t)) + 's. Use cover and frags.';
        if (!soldiers.length && !vehs.length) this.complete(g);
        else if (this.t <= 0) this.fail('THE DEPOT HELD', g);
        break;
      }
      case 'holdline': {
        this.t -= dt; this.waveT -= dt; this.target = HOLD;
        this.markers.push({ x: HOLD.x, y: HOLD.y, r: 260, color: '#ffbe00', label: 'HOLD THE LINE' });
        if (this.waveT <= 0) {
          this.waveT = 16; this.wave++;
          const n = 4 + Math.min(4, this.wave);
          for (let i = 0; i < n; i++) { const sp = this.spawnNear(g, HOLD.x, HOLD.y, 420, 800); this.soldier(g, sp.x, sp.y, i % 4 === 3 ? 'heavy' : 'rifle'); }
          if (this.wave === 3 || this.wave === 6) { const sp = this.spawnNear(g, HOLD.x, HOLD.y, 500, 900); this.army.push(this.armyVeh(g, 'apc', sp.x, sp.y, sp.angle, 'army')); }
          g.toast('WAVE ' + this.wave + ' INBOUND'); g.sound.click(700);
        }
        const dd = d(HOLD.x, HOLD.y);
        this.away = dd > 300 ? this.away + dt : 0;
        this.text = 'Hold the intersection for ' + Math.max(0, Math.ceil(this.t)) + 's — wave ' + this.wave + '.' + (dd > 300 ? ' RETURN TO THE LINE (' + Math.max(0, Math.ceil(8 - this.away)) + 's)' : '');
        if (this.away > 8) this.fail('YOU ABANDONED THE LINE', g);
        else if (this.t <= 0) this.complete(g);
        break;
      }
      case 'ambush': {
        this.t -= dt;
        const vehs = this.army.filter((e) => e instanceof Vehicle && !e.destroyed && g.vehicles.includes(e));
        let best = null, bd = Infinity;
        for (const v of vehs) { this.markers.push({ x: v.x, y: v.y, r: 56, color: '#ff2a4b', label: v.specId === 'apc' ? 'APC' : 'TRUCK' }); const dd = d(v.x, v.y); if (dd < bd) { bd = dd; best = v; } }
        if (best) this.target = { x: best.x, y: best.y };
        this.text = 'Destroy the army convoy on the Ring Road — ' + vehs.length + ' vehicles left, ' + Math.max(0, Math.ceil(this.t)) + 's.';
        if (!vehs.length) this.complete(g);
        else if (this.t <= 0) this.fail('THE CONVOY GOT THROUGH', g);
        break;
      }
      case 'officers': {
        this.t -= dt;
        const alive = (this.officers || []).filter((o) => !o.dead);
        let best = null, bd = Infinity;
        for (const o of alive) { this.markers.push({ x: o.x, y: o.y, r: 60, color: '#ff2a4b', label: 'OFFICER' }); const dd = d(o.x, o.y); if (dd < bd) { bd = dd; best = o; } }
        if (best) this.target = { x: best.x, y: best.y };
        this.text = 'Eliminate the 3 army officers — ' + alive.length + ' left, ' + Math.max(0, Math.ceil(this.t)) + 's. Their squads shoot on sight.';
        if (!alive.length) this.complete(g);
        else if (this.t <= 0) this.fail('THE OFFICERS ESCAPED', g);
        break;
      }
      case 'tankhunt': {
        this.t -= dt;
        const tk = this.tank;
        if (tk && !tk.destroyed) { this.target = { x: tk.x, y: tk.y }; this.markers.push({ x: tk.x, y: tk.y, r: 70, color: '#ff2a4b', label: 'TANK ' + Math.max(0, Math.round(tk.hp / tk.maxHp * 100)) + '%' }); }
        this.text = 'Destroy the army tank — frags and the EMP launcher work best. ' + Math.max(0, Math.ceil(this.t)) + 's.';
        if (!tk || tk.destroyed) this.complete(g);
        else if (this.t <= 0) this.fail('THE TANK ROLLED ON', g);
        break;
      }
      case 'martial': {
        if (this.stage === 0) {
          this.t -= dt; this.waveT -= dt; police.lockWanted = 5;
          if (this.waveT <= 0) {
            this.waveT = 13; this.wave++;
            for (let i = 0; i < 5; i++) { const sp = this.spawnNear(g, pp.x, pp.y, 450, 850); this.soldier(g, sp.x, sp.y, i % 4 === 3 ? 'heavy' : 'rifle'); }
            const at = [3, 6, 9].includes(this.wave) ? 'apc' : (this.wave === 8 ? 'tank' : null);
            if (at) { const sp = this.spawnNear(g, pp.x, pp.y, 600, 1000); this.army.push(this.armyVeh(g, at, sp.x, sp.y, sp.angle, 'army')); }
          }
          this.text = 'MARTIAL LAW: survive the army, the police and the gunship — ' + Math.max(0, Math.ceil(this.t)) + 's.';
          if (this.t <= 0) { this.stage = 1; police.lockWanted = 0; g.toast('GET TO A SAFEHOUSE!'); }
        } else {
          let best = null, bd = Infinity;
          for (const s of g.world.safehouses) { const dd = d(s.x, s.y); if (dd < bd) { bd = dd; best = s; } }
          this.target = { x: best.x, y: best.y }; this.text = 'Reach the nearest Safehouse.';
          this.markers.push({ x: best.x, y: best.y, r: 110, color: '#00ff88', label: 'SAFEHOUSE' });
          if (bd < 110) this.complete(g);
        }
        break;
      }
      case 'courier': {
        if (this.stage === 0) {
          const first = this.ringCps[0];
          this.target = { x: first.x, y: first.y };
          this.text = 'Get in a car or on a bike [E]. The clock starts when you do.';
          if (p.inVehicle) this.stage = 1;
          break;
        }
        this.t -= dt;
        const cp = this.ringCps[this.cpIdx];
        this.target = { x: cp.x, y: cp.y };
        this.text = 'Night Courier — drop ' + (this.cpIdx + 1) + '/' + this.ringCps.length + ', ' + Math.max(0, Math.ceil(this.t)) + 's. Every drop adds 8s. Bikes slip through traffic.';
        for (let i = this.cpIdx; i < Math.min(this.ringCps.length, this.cpIdx + 2); i++) this.markers.push({ x: this.ringCps[i].x, y: this.ringCps[i].y, r: 100, color: i === this.cpIdx ? '#00ff88' : '#ffbe00', label: 'DROP ' + (i + 1) });
        if (d(cp.x, cp.y) < 110) {
          this.cpIdx++; this.t += 8; g.sound.checkpoint(); g.floatText(cp.x, cp.y - 30, 'DELIVERED ' + this.cpIdx + '/' + this.ringCps.length, '#00ff88');
          if (this.cpIdx >= this.ringCps.length) this.complete(g);
        } else if (this.t <= 0) this.fail('THE CLIENT CANCELLED', g);
        break;
      }
      case 'autotheft': {
        this.t -= dt;
        const th = this.theft, v = th.cars[th.idx], n = th.cars.length;
        if (!v || v.destroyed) { this.fail('THE CAR WAS WRECKED', g); break; }
        const left = Math.max(0, Math.ceil(this.t)) + 's';
        if (p.inVehicle !== v) {
          this.text = 'Steal the ' + v.spec.name + ' (' + (th.idx + 1) + '/' + n + ') — ' + left + '. Then deliver it to any Chop-Shop.';
          this.target = { x: v.x, y: v.y };
          this.markers.push({ x: v.x, y: v.y, r: 54, color: '#ffbe00', label: 'TARGET CAR' });
        } else {
          let best = null, bd = Infinity;
          for (const k of g.world.chopShops) { const dd = d(k.x, k.y); if (dd < bd) { bd = dd; best = k; } }
          this.text = 'Deliver the ' + v.spec.name + ' to the nearest Chop-Shop — ' + left + '.' + (police.wantedLevel > 0 ? ' Cops on you.' : '');
          this.target = { x: best.x, y: best.y };
          this.markers.push({ x: best.x, y: best.y, r: 120, color: '#ff007f', label: 'CHOP-SHOP' });
          if (bd < 120) {
            th.idx++; p.addCash(450, g); g.floatText(best.x, best.y - 40, 'CAR DELIVERED +$450', '#00ff88'); g.sound.cash();
            if (th.idx >= n) this.complete(g); else { v.tag = null; p.exitVehicle(g); g.toast('CAR ' + th.idx + '/' + n + ' SOLD — NEXT TARGET MARKED'); }
          }
        }
        if (this.t <= 0) this.fail('THE BUYER WALKED', g);
        break;
      }
      case 'derby': {
        if (this.stage === 0) {
          this.text = p.inVehicle ? 'The crowd is roaring…' : 'Get in a car — the derby starts the moment you do.';
          if (p.inVehicle) { this.stage = 1; for (const r of this.rivals) if (r.ai) r.ai.hold = false; g.toast('DEMOLITION DERBY — WRECK EVERY RIVAL!'); }
        } else {
          this.t -= dt;
          const alive = this.rivals.filter((v) => !v.destroyed && g.vehicles.includes(v));
          let best = null, bd = Infinity;
          for (const v of alive) { this.markers.push({ x: v.x, y: v.y, r: 46, color: '#ff2a4b', label: 'RIVAL ' + Math.max(0, Math.round(v.hp / v.maxHp * 100)) + '%' }); const dd = d(v.x, v.y); if (dd < bd) { bd = dd; best = v; } }
          if (best) this.target = { x: best.x, y: best.y };
          this.text = 'Wreck the rival derby cars — ' + alive.length + ' left, ' + Math.max(0, Math.ceil(this.t)) + 's. Ram them or shoot them.';
          if (!alive.length) this.complete(g);
          else if (this.t <= 0) this.fail('THE CROWD WANTS BLOOD', g);
        }
        break;
      }
      case 'driftking': {
        const dr = this.drift;
        this.markers.push({ x: DRIFT_C.x, y: DRIFT_C.y, r: 950, color: '#ff007f', label: 'DRIFT ZONE' });
        if (this.stage === 0) {
          this.target = { x: DRIFT_C.x, y: DRIFT_C.y };
          this.text = p.inVehicle ? 'Hit the Neon Beach strip…' : 'Get in a car — then drift inside the zone.';
          if (p.inVehicle && d(DRIFT_C.x, DRIFT_C.y) < 950) { this.stage = 1; g.toast('DRIFT KING — SLIDE (SPACE + STEER) TO BANK ' + dr.goal + ' POINTS'); }
        } else {
          this.t -= dt;
          const dv = p.inVehicle, inZone = !!dv && Math.hypot(dv.x - DRIFT_C.x, dv.y - DRIFT_C.y) < 950;
          const live = dv && inZone && dv.isDrifting ? Math.round(dv.driftScore) : 0;
          this.text = 'Drift score ' + Math.round(dr.score) + (live ? ' (+' + live + ' live)' : '') + ' / ' + dr.goal + ' — ' + Math.max(0, Math.ceil(this.t)) + 's.' + (inZone ? ' Slide with SPACE + steering.' : ' RETURN TO THE ZONE.');
          this.target = inZone ? null : { x: DRIFT_C.x, y: DRIFT_C.y };
          if (dr.score + live >= dr.goal) this.complete(g);
          else if (this.t <= 0) this.fail('NOT ENOUGH SMOKE', g);
        }
        break;
      }
      case 'bounty': {
        this.t -= dt;
        const f = this.fugitive;
        if (!f || f.destroyed) { this.complete(g); break; }
        this.target = { x: f.x, y: f.y };
        this.markers.push({ x: f.x, y: f.y, r: 54, color: '#ff007f', label: 'FUGITIVE ' + Math.max(0, Math.round(f.hp / f.maxHp * 100)) + '%' });
        this.text = 'Run down the fugitive PHANTOM GT — ' + Math.round(Math.hypot(f.x - pp.x, f.y - pp.y) / PX_PER_M) + ' m ahead, ' + Math.max(0, Math.ceil(this.t)) + 's. Ram, shoot, or use nitro.';
        if (this.t <= 0) this.fail('THE FUGITIVE ESCAPED', g);
        break;
      }
      case 'escort': {
        const L = this.escort;
        if (!L || L.destroyed) { this.fail('THE VIP IS DOWN', g); break; }
        this.markers.push({ x: ESCORT_DEST.x, y: ESCORT_DEST.y, r: 130, color: '#00ff88', label: 'SKYLINE GALA' });
        const dl = d(L.x, L.y);
        if (this.stage === 0) {
          this.target = { x: L.x, y: L.y };
          this.text = 'Reach the VIP limo at the Emerald Gardens gate.';
          this.markers.push({ x: L.x, y: L.y, r: 60, color: '#ffbe00', label: 'VIP' });
          if (dl < 320) { this.stage = 1; L.ai.hold = false; g.toast('THE VIP IS MOVING — STAY CLOSE AND KEEP THE LIMO ALIVE'); }
          break;
        }
        this.t -= dt; this.waveT -= dt;
        if (this.waveT <= 0 && this.wave < 5) {
          this.waveT = 22; this.wave++;
          for (let i = 0; i < 2; i++) {
            const sp = this.spawnNear(g, L.x, L.y, 650, 1100), k = ['muscle', 'sedan', 'pickup'][(Math.random() * 3) | 0];
            const v = new Vehicle(k, sp.x, sp.y, sp.angle);
            v.driver = 'ai'; v.aiMode = 'hunt'; v.huntTarget = L; v.tag = 'hunter'; v.accent = '#ff2a4b'; v.bodyColor = '#220a12'; v.maxHp = v.hp = 90;
            v.ai = { speed: 470 + Math.random() * 90 };
            g.vehicles.push(v); this.mv.push(v); this.hunters.push(v);
          }
          g.toast('HITMEN CLOSING IN — WAVE ' + this.wave); g.sound.click(700);
        }
        const hs = this.hunters.filter((v) => !v.destroyed && g.vehicles.includes(v));
        for (const h of hs) this.markers.push({ x: h.x, y: h.y, r: 40, color: '#ff2a4b', label: 'HITMAN' });
        this.markers.push({ x: L.x, y: L.y, r: 60, color: '#ffbe00', label: 'VIP ' + Math.max(0, Math.round(L.hp / L.maxHp * 100)) + '%' });
        this.target = hs.length && Math.hypot(hs[0].x - pp.x, hs[0].y - pp.y) < 700 ? { x: hs[0].x, y: hs[0].y } : { x: L.x, y: L.y };
        this.away = dl > 750 ? this.away + dt : 0;
        this.text = 'Escort the VIP to the Skyline gala — limo ' + Math.max(0, Math.round(L.hp / L.maxHp * 100)) + '%, ' + hs.length + ' hitmen, ' + Math.max(0, Math.ceil(this.t)) + 's.' + (dl > 750 ? ' CATCH UP (' + Math.max(0, Math.ceil(12 - this.away)) + 's)' : '');
        if (Math.hypot(L.x - ESCORT_DEST.x, L.y - ESCORT_DEST.y) < 140) { L.ai.hold = true; this.complete(g); }
        else if (this.away > 12) this.fail('YOU LOST THE VIP', g);
        else if (this.t <= 0) this.fail('THE VIP MISSED THE GALA', g);
        break;
      }
      case 'tankcmd': {
        const tk = this.tank;
        if (!tk || tk.destroyed) { this.fail('TANK LOST', g); break; }
        this.t -= dt;
        if (this.wave < 6) this.waveT -= dt;
        if (this.wave < 6 && this.waveT <= 0) {
          this.waveT = 18; this.wave++;
          for (let i = 0; i < 4; i++) { const sp = this.spawnNear(g, tk.x, tk.y, 650, 1100); this.soldier(g, sp.x, sp.y, i === 3 ? 'heavy' : 'rifle'); }
          const at = [2, 4, 6].includes(this.wave) ? 'apc' : (this.wave === 5 ? 'tank' : null);
          if (at) { const sp = this.spawnNear(g, tk.x, tk.y, 800, 1200); this.army.push(this.armyVeh(g, at, sp.x, sp.y, sp.angle, 'army')); }
          g.toast('ENEMY WAVE ' + this.wave + '/6 INBOUND'); g.sound.click(700);
        }
        const soldiers = this.army.filter((e) => e instanceof FootCop && !e.dead), vehs = this.army.filter((e) => e instanceof Vehicle && !e.destroyed && g.vehicles.includes(e));
        let best = null, bd = Infinity;
        for (const e of [...soldiers, ...vehs]) { const dd = d(e.x, e.y); if (dd < bd) { bd = dd; best = e; } }
        for (const v of vehs) this.markers.push({ x: v.x, y: v.y, r: 56, color: '#ff2a4b', label: v.specId === 'tank' ? 'TANK' : 'APC' });
        if (best) this.target = { x: best.x, y: best.y };
        this.text = 'Tank Commander — wave ' + this.wave + '/6, ' + (soldiers.length + vehs.length) + ' hostiles, hull ' + Math.max(0, Math.round(tk.hp / tk.maxHp * 100)) + '%, ' + Math.max(0, Math.ceil(this.t)) + 's. Mouse aims the turret, LMB fires.' + (p.inVehicle !== tk ? ' GET BACK IN THE TANK [E].' : '');
        if (this.wave >= 6 && !soldiers.length && !vehs.length) this.complete(g);
        else if (this.t <= 0) this.fail('THE LINE BROKE', g);
        break;
      }
      case 'siege': {
        this.t -= dt;
        const cmds = this.cmd.filter((v) => !v.destroyed && g.vehicles.includes(v));
        const soldiers = this.army.filter((e) => e instanceof FootCop && !e.dead), vehs = this.army.filter((e) => e instanceof Vehicle && !e.destroyed && g.vehicles.includes(e) && e.tag !== 'command');
        this.markers.push({ x: SIEGE.x, y: SIEGE.y, r: 380, color: '#ff2a4b', label: 'FORT HALO' });
        let best = null, bd = Infinity;
        for (const v of cmds) { this.markers.push({ x: v.x, y: v.y, r: 60, color: '#ffbe00', label: 'COMMAND TRUCK ' + Math.max(0, Math.round(v.hp / v.maxHp * 100)) + '%' }); const dd = d(v.x, v.y); if (dd < bd) { bd = dd; best = v; } }
        this.target = best ? { x: best.x, y: best.y } : { x: SIEGE.x, y: SIEGE.y };
        if (!this.reinf && this.t < 220) {
          this.reinf = true;
          for (let i = 0; i < 6; i++) { const p2 = this.freePoint(g, SIEGE.x, SIEGE.y, 420); this.soldier(g, p2.x, p2.y, i % 3 === 2 ? 'heavy' : 'rifle'); }
          const p3 = this.freePoint(g, SIEGE.x, SIEGE.y, 380); this.army.push(this.armyVeh(g, 'apc', p3.x, p3.y, 0, 'army'));
          g.toast('FORT RESERVES DEPLOYED'); g.sound.click(700);
        }
        this.text = 'Storm Fort Halo and destroy both command trucks — ' + cmds.length + ' left, ' + soldiers.length + ' soldiers, ' + vehs.length + ' armor, ' + Math.max(0, Math.ceil(this.t)) + 's.';
        if (!cmds.length) this.complete(g);
        else if (this.t <= 0) this.fail('THE FORT HELD', g);
        break;
      }
      case 'blackout': {
        if (this.stage === 0) {
          this.t -= dt;
          police.lockWanted = 5;
          this.text = 'Survive the manhunt — ' + Math.max(0, Math.ceil(this.t)) + 's. Cruisers, SWAT and the gunship are inbound.';
          if (this.t <= 0) { this.stage = 1; police.lockWanted = 0; g.toast('NOW BREAK LINE OF SIGHT AND DISAPPEAR'); }
        } else {
          this.text = 'Break line of sight and clear your Wanted Level.';
          if (police.wantedLevel === 0) this.complete(g);
        }
        break;
      }
    }
  }

  updateGig(dt, g) {
    const gg = this.gig; if (!gg) return;
    const p = g.player, v = p.inVehicle;
    if (gg.vehicle !== v) { this.gig = null; return; }
    if (gg.type === 'taxi') {
      if (!this.active) { this.title = 'SIDE GIG — CYBER-TAXI  $' + gg.earn; }
      if (gg.stage === 'pickup') {
        if (!this.active) { this.text = 'Pick up the passenger at the glowing marker.'; this.target = gg.pickup; }
        this.markers.push({ x: gg.pickup.x, y: gg.pickup.y, r: 55, color: '#ffbe00', label: 'FARE' });
        if (Math.hypot(v.x - gg.pickup.x, v.y - gg.pickup.y) < 62 && v.speed < 220) {
          const n = this.randomNodeAround(g, 1500, 4200);
          gg.drop = g.world.getNearestCurbPoint(n.x + 30, n.y - 30);
          gg.timer = Math.hypot(gg.drop.x - v.x, gg.drop.y - v.y) / 250 + 28; gg.maxT = gg.timer;
          gg.stage = 'drop'; gg.drift = 0;
          g.toast('PASSENGER ABOARD — DROP-OFF MARKED'); g.sound.honk();
        }
      } else {
        gg.timer -= dt; gg.drift += (v.isDrifting ? Math.abs(v.lateralSpeed) * dt * 0.45 : 0);
        if (!this.active) { this.text = 'Drop-off in ' + Math.max(0, Math.ceil(gg.timer)) + 's — drift and speed tip.'; this.target = gg.drop; }
        this.markers.push({ x: gg.drop.x, y: gg.drop.y, r: 55, color: '#00ff88', label: 'DROP-OFF' });
        if (Math.hypot(v.x - gg.drop.x, v.y - gg.drop.y) < 62 && v.speed < 260) {
          const tip = Math.round(clamp(gg.timer, 0, 40) * 4 + gg.drift * 0.08);
          const fare = 140 + tip; gg.earn += fare; gg.fares++;
          g.player.addCash(fare, g);
          g.floatText(v.x, v.y - 30, 'FARE +$' + fare + ' (TIP $' + tip + ')', '#00ff88');
          this.newFare(g);
        } else if (gg.timer <= 0) { g.toast('FARE LOST — TOO SLOW'); this.newFare(g); }
      }
    } else {
      if (!this.active) this.title = 'SIDE GIG — VIGILANTE  STREAK ' + gg.streak;
      if (gg.target) {
        const t = gg.target;
        gg.timer -= dt;
        if (!this.active) { this.text = 'Neutralize the syndicate car — ' + Math.max(0, Math.ceil(gg.timer)) + 's. Bounty $' + (300 + gg.streak * 150) + '.'; this.target = { x: t.x, y: t.y }; }
        this.markers.push({ x: t.x, y: t.y, r: 40, color: '#ff2a4b', label: 'TARGET' });
        if (t.destroyed) this.vigDone(g, true);
        else if (gg.timer <= 0) this.vigDone(g, false);
      } else {
        gg.wait -= dt;
        if (!this.active) this.text = 'Scanning for syndicate traffic…';
        if (gg.wait <= 0) this.vigSpawn(g);
      }
    }
  }
}
