
/* ---------------------------- PARTICLES / INPUT ---------------------------- */
class ParticleSystem {
  constructor() { this.list = []; this.max = 900; }
  add(p) {
    if (this.list.length >= this.max) this.list.shift();
    p.life = p.max = p.life || 0.5;
    p.drag = p.drag === undefined ? 1.5 : p.drag;
    p.size = p.size || 2;
    p.add = !!p.add;
    this.list.push(p);
  }
  spark(x, y, vx, vy, color) {
    const a = Math.atan2(vy, vx) + (Math.random() - 0.5) * 1.2, s = 80 + Math.random() * 260;
    this.add({ x, y, vx: Math.cos(a) * s + vx * 0.2, vy: Math.sin(a) * s + vy * 0.2, life: 0.18 + Math.random() * 0.3, size: 1.6, color: color || '#ffd060', add: true, kind: 'spark', drag: 2.5 });
  }
  smoke(x, y, dark) {
    this.add({ x, y, vx: (Math.random() - 0.5) * 30, vy: -10 + (Math.random() - 0.5) * 30, life: 0.9 + Math.random() * 0.8, size: 5 + Math.random() * 6, color: dark ? '#10141a' : '#3a4150', kind: 'smoke', grow: 14, drag: 1.2 });
  }
  fire(x, y, big) {
    this.add({ x, y, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, life: 0.35 + Math.random() * 0.45, size: (big ? 8 : 4) + Math.random() * 4, color: Math.random() < 0.5 ? '#ff7a00' : '#ffbe00', add: true, kind: 'fire', grow: -6, drag: 2 });
  }
  flame(x, y, vx, vy) {
    this.add({ x, y, vx: vx + (Math.random() - 0.5) * 40, vy: vy + (Math.random() - 0.5) * 40, life: 0.22 + Math.random() * 0.2, size: 3 + Math.random() * 3, color: Math.random() < 0.5 ? '#00f5ff' : '#ff007f', add: true, kind: 'fire', grow: -8, drag: 2 });
  }
  debris(x, y, color) {
    const a = Math.random() * 6.28, s = 100 + Math.random() * 320;
    this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.7 + Math.random() * 0.9, size: 2 + Math.random() * 3, color: color || '#2a2f3a', kind: 'debris', drag: 1.8 });
  }
  ring(x, y, color, size, life) {
    this.add({ x, y, vx: 0, vy: 0, life: life || 0.4, size: size || 10, color, kind: 'ring', grow: (size || 10) * 5, add: true, drag: 0 });
  }
  blood(x, y) {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * 6.28, s = 40 + Math.random() * 140;
      this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.4, size: 2, color: Math.random() < 0.5 ? '#ff007f' : '#00f5ff', add: true, kind: 'spark', drag: 3 });
    }
  }
  update(dt) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      p.life -= dt;
      if (p.life <= 0) { L[i] = L[L.length - 1]; L.pop(); continue; }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.grow) p.size = Math.max(0.3, p.size + p.grow * dt);
    }
  }
}

const KEY_ALIAS = { ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD' };
const Input = {
  locked: false, lookDX: 0, lookDY: 0, zoomBy: 0, eatClick: false, dirty: true, swipeX: 0, swipeY: 0, padUntil: 0,
  keys: new Set(), pressed: new Set(), mouseX: 0, mouseY: 0, mouseWorld: { x: 0, y: 0 }, mouseDown: false, rmb: false, dragX: 0, wheel: 0, clicked: false,
  // touch layer (see TouchControls): analog move stick, aim stick + fire pad, and which device was used last
  axisX: 0, axisY: 0, aimX: 0, aimY: 0, aimStick: false, fireBtn: false, touchOn: false, lastDevice: 'mouse', padThr: 0, padBrk: 0,
  init(canvas) {
    const gameKeys = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'F9']);
    window.addEventListener('keydown', (e) => {
      if (gameKeys.has(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code); this.dirty = true;
    });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); this.dirty = true; });
    window.addEventListener('pointerdown', () => { this.dirty = true; }, true); window.addEventListener('wheel', () => { this.dirty = true; }, { passive: true, capture: true });
    window.addEventListener('blur', () => { this.keys.clear(); this.mouseDown = false; this.rmb = false; this.axisX = this.axisY = 0; this.aimStick = this.fireBtn = false; });
    // mouse look: while the pointer is locked to the game, raw mouse / trackpad motion turns the camera
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; if (!this.locked) this.mouseDown = false; });
    window.addEventListener('mousemove', (e) => {
      if (this.locked) { this.lookDX += e.movementX || 0; this.lookDY += e.movementY || 0; return; }
      const r = canvas.getBoundingClientRect(); this.mouseX = e.clientX - r.left; this.mouseY = e.clientY - r.top;
    });
    canvas.addEventListener('mousedown', (e) => { if (this.eatClick) { this.eatClick = false; return; } if (e.button === 0) { this.mouseDown = true; this.clicked = true; } if (e.button === 2) this.rmb = true; });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouseDown = false; if (e.button === 2) this.rmb = false; });
    window.addEventListener('mousemove', (e) => { if (this.rmb) this.dragX += e.movementX || 0; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey) { this.zoomBy += clamp(e.deltaY, -40, 40) * 0.01; return; }     // trackpad pinch: camera closer / farther
      // a mouse wheel clicks in notches (multiples of 120, vertical only); a trackpad sends a fine two-axis stream
      const notch = e.deltaMode !== 0 || (e.deltaX === 0 && !!e.wheelDeltaY && Math.abs(e.wheelDeltaY) % 120 === 0), now = performance.now();
      if (!notch || now < this.padUntil) { this.padUntil = now + 400; this.swipeX -= e.deltaX; this.swipeY -= e.deltaY; return; }
      this.wheel += Math.sign(e.deltaY);
    }, { passive: false });
    // Safari on a Mac reports a trackpad pinch as its own gesture events (touch screens are handled by the touch UI)
    let pinch = 1;
    window.addEventListener('gesturestart', (e) => { e.preventDefault(); pinch = 1; }, { passive: false });
    window.addEventListener('gesturechange', (e) => { e.preventDefault(); if (navigator.maxTouchPoints > 0 || !(e.scale > 0)) return; this.zoomBy += Math.log(pinch / e.scale); pinch = e.scale; this.dirty = true; }, { passive: false });
  },
  down(c) { return this.keys.has(c) || (KEY_ALIAS[c] !== undefined && this.keys.has(KEY_ALIAS[c])); },
  hit(c) { return this.pressed.has(c); },
  endFrame() { this.zoomBy = 0; this.pressed.clear(); this.wheel = 0; this.clicked = false; this.dragX = 0; this.lookDX = 0; this.lookDY = 0; this.swipeX = 0; this.swipeY = 0; }
};
