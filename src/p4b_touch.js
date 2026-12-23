/* ---------------------------- TOUCH CONTROLS (iPad / tablets) ---------------------------- */
// On-screen controls that sit on top of the keyboard + mouse scheme (both stay active):
//   left floating joystick  -> Input.axisX / axisY   (analog steering + throttle in a car, analog speed on foot)
//   FIRE pad                -> tap = auto-aim fire, drag = manual aim (twin-stick). Drives Input.mouseDown / aimStick
//   action buttons          -> inject the same key codes the keyboard uses (Space, Shift, E, G, Q, 1-5, R, T, P, Tab)
//   empty screen drag       -> look around (same as right-mouse drag)
const TOUCH_PREF_KEY = 'neon_touch_ui_v2', TOUCH_LAYOUT_KEY = 'neon_touch_layout_v1', TOUCH_MOVE_KEY = 'neon_touch_move';
// how you move with touch: ORIGINAL = joystick on foot and pedals in a car; or one of the two everywhere
const TOUCH_MOVES = ['original', 'pedals', 'stick'];
const TOUCH_MOVE_NAMES = { original: 'ORIGINAL', pedals: 'PEDALS', stick: 'JOYSTICK' };
// keys that mean "I'm playing on a keyboard"
const TOUCH_GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyE', 'KeyM', 'Tab', 'Escape']);
// the best guess before the player has done anything: phones and tablets get touch, computers get keyboard + mouse
function guessTouch() {
  const n = window.navigator || {};
  if (/Android|iPhone|iPad|iPod/i.test(n.userAgent || '')) return true;
  if (/Mac/.test(n.platform || '')) return n.maxTouchPoints > 1;       // iPadOS calls itself a Mac, but has a touch screen
  return !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);   // Windows tablets yes, touchscreen laptops no
}
const TOUCH_PEDALS = ['steerL', 'steerR', 'gas', 'brake'];
const TOUCH_WEAPON_LABELS = ['BLADE', 'PULSE', 'SMG', 'EMP', 'FRAG'];

// keyboard wording -> touch wording (applied to toasts, mission text and prompts while touch controls are on)
function kt(s) {
  if (!Input.touchOn || !s) return s;
  return String(s)
    .replace(/AIM WITH THE MOUSE, LMB FIRES THE MAIN GUN/g, 'DRAG THE FIRE PAD TO AIM, TAP TO FIRE THE MAIN GUN')
    .replace(/Mouse aims the turret, LMB fires\./g, 'Drag the FIRE pad to aim the turret.')
    .replace(/\[E\]/g, '[USE]').replace(/\[TAB\]/g, '[JOBS]')
    .replace(/\(Q\)/g, '(VALET)').replace(/\bwith Q\b/g, 'with VALET')
    .replace(/AND PRESS T\b/g, 'AND TAP GIG').replace(/\(T\)/g, '(GIG)')
    .replace(/SPACE = CYBER-DASH/g, 'DASH = CYBER-DASH')
    .replace(/\bSPACE\b/g, 'DRIFT').replace(/\bLMB\b/g, 'FIRE');
}

class TouchControls {
  constructor(g) {
    this.g = g; this.enabled = false; this.held = {}; this.ptrs = {};
    this.mv = null; this.fp = null; this.lk = null; this.visible = false; this.u = 1; this.hudT = 0;
    this.pedals = false; this.editPedals = false; this.steerPtr = null;
    this.drive = 'original';                       // see TOUCH_MOVES
    this.pref = null; this.keyAt = -1e9;           // pref: '1' on, '0' off, null = follow the device
    try {
      const m = localStorage.getItem(TOUCH_MOVE_KEY); if (TOUCH_MOVES.includes(m)) this.drive = m;
      const t = localStorage.getItem(TOUCH_PREF_KEY); if (t === '1' || t === '0') this.pref = t;
    } catch (e) { /* private mode */ }
    this.guess = guessTouch();
    this.keyLegend = document.querySelector('#title-overlay .legend');
    this.build();
    this.bind();
    this.setEnabled(this.pref === null ? this.guess : this.pref === '1', false);
    this.layout();
  }

  /* ---------- DOM ---------- */
  build() {
    const root = this.root = document.createElement('div');
    root.id = 'touch-ui'; root.hidden = true;
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    const mk = (tag, cls, parent, id) => { const e = document.createElement(tag); if (cls) e.className = cls; if (id) e.id = id; (parent || root).appendChild(e); return e; };

    this.look = mk('div', 'tc-look', root, 'tc-look');
    this.moveZone = mk('div', 'tc-movezone', root, 'tc-movezone');
    this.base = mk('div', 'tc-stick', root, 'tc-stick');
    this.knob = mk('div', 'tc-knob', this.base);
    mk('span', 'tc-stick-lbl', this.base).textContent = 'MOVE';

    // FIRE pad (aim stick)
    this.pad = mk('div', 'tc-pad', root, 'tc-fire');
    this.padKnob = mk('div', 'tc-padknob', this.pad);
    const pl = mk('span', 'tc-padlbl', this.pad); pl.textContent = 'FIRE';
    this.padSub = mk('small', 'tc-padsub', this.pad); this.padSub.textContent = 'TAP AUTO · DRAG AIM';

    // hold / tap buttons that inject keyboard codes
    this.btns = {};
    const key = (id, label, sub, cls, code) => {
      const b = mk('div', 'tc-btn ' + cls, root, 'tc-' + id);
      b.innerHTML = '<b>' + label + '</b><small>' + (sub || '') + '</small>';
      b.dataset.key = code; this.btns[id] = b;
      const down = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } b.classList.add('on'); this.press(code, id); };
      const up = (e) => { if (!b.classList.contains('on')) return; b.classList.remove('on'); this.release(code, id); };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
      return b;
    };
    const fn = (id, label, sub, cls, f) => {
      const b = mk('div', 'tc-btn ' + cls, root, 'tc-' + id);
      b.innerHTML = '<b>' + label + '</b><small>' + (sub || '') + '</small>'; this.btns[id] = b;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('on'); f(e); });
      const up = () => b.classList.remove('on');
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
      return b;
    };
    // driving pedals: two steering buttons for the left thumb, gas and brake / reverse for the right
    key('gas', '▲', 'GAS', 'round pedal', 'ArrowUp');
    key('brake', '▼', 'BRAKE / REV', 'round pedal', 'ArrowDown');
    for (const [id, label, sub] of [['steerL', '◀', 'LEFT'], ['steerR', '▶', 'RIGHT']]) {
      const b = mk('div', 'tc-btn round pedal', root, 'tc-' + id);
      b.innerHTML = '<b>' + label + '</b><small>' + sub + '</small>'; this.btns[id] = b;
      // the thumb can rock from one arrow to the other without lifting: whichever centre is nearer is pressed
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (this.steerPtr !== null) return; try { b.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } this.steerPtr = e.pointerId; this.moveSteer(e); });
      b.addEventListener('pointermove', (e) => { if (e.pointerId === this.steerPtr) this.moveSteer(e); });
      const up = (e) => { if (e.pointerId === this.steerPtr) this.releaseSteer(); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    }
    key('use', 'USE', 'ENTER', 'round big', 'KeyE');
    key('drift', 'DRIFT', 'SPACE', 'round', 'Space');
    key('nitro', 'NITRO', 'SHIFT', 'round', 'ShiftLeft');
    key('frag', 'FRAG', '8', 'round small', 'KeyG');
    key('valet', 'VALET', 'CALL CAR', 'round small', 'KeyQ');
    this.weaponRow = mk('div', 'tc-weapons', root, 'tc-weapons');
    this.wbtns = [];
    for (let i = 0; i < 5; i++) {
      const b = mk('div', 'tc-btn chip wchip', this.weaponRow, 'tc-w' + (i + 1));
      b.innerHTML = '<b>' + (i + 1) + '</b><small>' + TOUCH_WEAPON_LABELS[i] + '</small>';
      const code = 'Digit' + (i + 1);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('on'); this.press(code, 'w' + (i + 1)); });
      const up = () => { if (!b.classList.contains('on')) return; b.classList.remove('on'); this.release(code, 'w' + (i + 1)); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
      this.wbtns.push(b);
    }
    // utility column (left)
    this.util = mk('div', 'tc-util', root, 'tc-util');
    const chip = (id, label, sub, f) => {
      const b = mk('div', 'tc-btn chip', this.util, 'tc-' + id);
      b.innerHTML = '<b>' + label + '</b><small>' + sub + '</small>'; this.btns[id] = b;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('on'); f(e); });
      const up = () => b.classList.remove('on');
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    };
    chip('menu', 'MENU', 'PAUSE', () => this.g.toggleControls()); root.appendChild(this.btns.menu);   // its own corner, easy to find
    chip('map', 'MAP', 'GPS', () => this.g.toggleMap());
    chip('track', 'JOBS', 'STORY', () => this.tap('Tab'));
    chip('radio', 'RADIO', 'CAR', () => this.tap('KeyR'));
    chip('gig', 'GIG', 'TAXI', () => this.tap('KeyT'));
    chip('mute', 'MUTE', 'AUDIO', () => this.tap('KeyP'));
    chip('time', 'TIME', 'NIGHT', () => this.g.cycleTime());
    chip('drive', TOUCH_MOVE_NAMES[this.drive], 'SWITCH', () => this.cycleMove());

    // small always-available switch (visible only while the touch UI is off)
    this.chip = document.createElement('button');
    this.chip.id = 'touch-toggle-chip'; this.chip.type = 'button'; this.chip.hidden = true;
    this.chip.textContent = 'TOUCH CONTROLS: OFF  [J]';
    this.chip.addEventListener('click', () => this.choose('1'));

    const gameRoot = document.getElementById('game-root');
    gameRoot.insertBefore(root, document.getElementById('title-overlay'));
    gameRoot.appendChild(this.chip);

    // menu / title toggles
    this.toggleBtns = [document.getElementById('btn-touch-toggle'), document.getElementById('btn-touch-toggle2')].filter(Boolean);
    for (const b of this.toggleBtns) b.addEventListener('click', () => this.toggle());
    this.moveBtns = [];
    for (const tb of this.toggleBtns) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tc-movebtn';
      b.addEventListener('click', () => this.cycleMove());
      tb.after(b); this.moveBtns.push(b);
    }
    this.moveLabels();
    const us = document.getElementById('btn-unstuck');
    if (us) us.addEventListener('click', () => { if (this.g.state === 'playing') { this.g.toggleControls(false); this.g.unstuckPlayer(); } });
    this.tlLegend = document.getElementById('touch-legend');
    this.initEditor();
  }

  /* ---------- key injection (same codes the keyboard produces) ---------- */
  press(code) {
    this.held[code] = (this.held[code] || 0) + 1;
    if (!Input.keys.has(code)) Input.pressed.add(code);
    Input.keys.add(code);
  }
  release(code) {
    this.held[code] = Math.max(0, (this.held[code] || 1) - 1);
    if (this.held[code] === 0) setTimeout(() => { if (!this.held[code]) Input.keys.delete(code); }, 70);   // never shorter than a couple of frames
  }
  tap(code) { this.press(code); this.release(code); }
  releaseAll() {
    for (const c of Object.keys(this.held)) { this.held[c] = 0; Input.keys.delete(c); }
    this.endStick(); this.endPad(); this.endLook(); this.releaseSteer();
    for (const b of this.root.querySelectorAll('.tc-btn.on')) b.classList.remove('on');
  }

  /* ---------- driving pedals ---------- */
  moveSteer(e) {
    const d = (id) => { const r = this.btns[id].getBoundingClientRect(); return Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)); };
    const want = d('steerL') <= d('steerR') ? 'steerL' : 'steerR';
    if (want === this.steerOn) return;
    this.dropSteer();
    this.steerOn = want; this.btns[want].classList.add('on'); this.press(want === 'steerL' ? 'ArrowLeft' : 'ArrowRight');
    Input.lastDevice = 'touch';
  }
  dropSteer() { if (!this.steerOn) return; this.btns[this.steerOn].classList.remove('on'); this.release(this.steerOn === 'steerL' ? 'ArrowLeft' : 'ArrowRight'); this.steerOn = null; }
  releaseSteer() { this.dropSteer(); this.steerPtr = null; }
  cycleMove() {
    this.drive = TOUCH_MOVES[(TOUCH_MOVES.indexOf(this.drive) + 1) % TOUCH_MOVES.length];
    try { localStorage.setItem(TOUCH_MOVE_KEY, this.drive); } catch (e) { /* private mode */ }
    this.moveLabels();
    if (this.g.toast) this.g.toast({ original: 'ORIGINAL: JOYSTICK ON FOOT · PEDALS IN A CAR', pedals: 'PEDALS EVERYWHERE: ◀ ▶ ▲ ▼', stick: 'JOYSTICK EVERYWHERE' }[this.drive]);
  }
  moveLabels() {
    const name = TOUCH_MOVE_NAMES[this.drive];
    if (this.btns.drive) this.btns.drive.firstChild.textContent = name;
    for (const b of this.moveBtns || []) { b.textContent = '[ MOVEMENT: ' + name + ' ]'; b.hidden = !this.enabled; }
  }
  wantsPedals(g) { return this.drive === 'pedals' || (this.drive === 'original' && !!(g.player && g.player.inVehicle)); }
  // swap between the joystick and the pedal set, letting go of whatever was held on the one being hidden
  setPedals(on) {
    if (on === this.pedals) return;
    this.pedals = on;
    if (on) this.endStick();
    else {
      this.releaseSteer();
      for (const [id, code] of [['gas', 'ArrowUp'], ['brake', 'ArrowDown']]) if (this.btns[id].classList.contains('on')) { this.btns[id].classList.remove('on'); this.release(code); }
    }
    this.root.classList.toggle('pedals', on);
    this.layoutDirty = true;
  }

  /* ---------- pointer handling: stick / fire pad / look ---------- */
  bind() {
    const R = () => 62 * this.u;           // stick travel radius (px)
    // ----- move stick (floating: re-centres where the thumb lands)
    const mz = this.moveZone;
    mz.addEventListener('pointerdown', (e) => {
      if (this.mv) return;
      e.preventDefault(); try { mz.setPointerCapture(e.pointerId); } catch (x) { /* ok */ }
      const r = this.root.getBoundingClientRect(), z = mz.getBoundingClientRect(), half = 75 * this.u * this.kOf('stick');
      const ox = Math.min(Math.max(e.clientX - r.left, z.left - r.left + half * 0.7), Math.max(z.left - r.left + half * 0.7, z.right - r.left - half * 0.7));
      const oy = Math.min(Math.max(e.clientY - r.top, z.top - r.top + half * 0.7), Math.max(z.top - r.top + half * 0.7, z.bottom - r.top - half * 0.7));
      this.mv = { id: e.pointerId, ox: r.left + ox, oy: r.top + oy };
      Object.assign(this.base.style, { left: ox + 'px', top: oy + 'px', bottom: 'auto' });
      this.base.classList.add('active');
      this.moveStick(e);
    });
    mz.addEventListener('pointermove', (e) => { if (this.mv && e.pointerId === this.mv.id) this.moveStick(e); });
    const mend = (e) => { if (this.mv && e.pointerId === this.mv.id) this.endStick(); };
    mz.addEventListener('pointerup', mend); mz.addEventListener('pointercancel', mend); mz.addEventListener('lostpointercapture', mend);

    // ----- FIRE pad
    const pd = this.pad;
    pd.addEventListener('pointerdown', (e) => {
      if (this.fp) return;
      e.preventDefault(); try { pd.setPointerCapture(e.pointerId); } catch (x) { /* ok */ }
      const b = pd.getBoundingClientRect();
      this.fp = { id: e.pointerId, cx: b.left + b.width / 2, cy: b.top + b.height / 2 };
      pd.classList.add('on');
      Input.fireBtn = true; Input.mouseDown = true; Input.clicked = true; Input.lastDevice = 'touch';
      this.movePad(e);
    });
    pd.addEventListener('pointermove', (e) => { if (this.fp && e.pointerId === this.fp.id) this.movePad(e); });
    const pend = (e) => { if (this.fp && e.pointerId === this.fp.id) this.endPad(); };
    pd.addEventListener('pointerup', pend); pd.addEventListener('pointercancel', pend); pd.addEventListener('lostpointercapture', pend);

    // ----- look-around (drag anywhere that is not a control)
    const lk = this.look;
    const apart = () => Math.hypot(this.lk.x - this.lk2.x, this.lk.y - this.lk2.y) || 1;
    lk.addEventListener('pointerdown', (e) => {
      if (this.lk && this.lk2) return;
      e.preventDefault(); try { lk.setPointerCapture(e.pointerId); } catch (x) { /* ok */ }
      const f = { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (this.lk) { this.lk2 = f; this.pinchD = apart(); return; }      // second finger: pinch the camera
      this.lk = f; Input.rmb = true; Input.lastDevice = 'touch';
    });
    lk.addEventListener('pointermove', (e) => {
      const a = this.lk, b = this.lk2, f = a && e.pointerId === a.id ? a : (b && e.pointerId === b.id ? b : null);
      if (!f) return;
      const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
      if (!b) { Input.dragX += dx * 1.25; Input.swipeY += dy * 0.8; return; }   // sideways turns the view, up / down tilts it
      const d = apart(); Input.zoomBy += Math.log(this.pinchD / d); this.pinchD = d;       // fingers apart = closer
    });
    const lend = (e) => {
      if (this.lk2 && e.pointerId === this.lk2.id) this.lk2 = null;
      else if (this.lk && e.pointerId === this.lk.id) { if (this.lk2) { this.lk = this.lk2; this.lk2 = null; } else this.endLook(); }
    };
    lk.addEventListener('pointerup', lend); lk.addEventListener('pointercancel', lend); lk.addEventListener('lostpointercapture', lend);

    // any physical mouse movement hands aiming back to the mouse
    window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') Input.lastDevice = 'mouse'; });
    window.addEventListener('pointerdown', (e) => { Input.lastDevice = e.pointerType === 'mouse' ? 'mouse' : 'touch'; });
    window.addEventListener('keydown', (e) => { if (e.code === 'KeyJ' && !e.repeat && !/INPUT|TEXTAREA/.test((e.target && e.target.tagName) || '')) this.flip(); });
    // AUTO mode: follow the input actually in use (touchscreen laptop, iPad with a keyboard or trackpad)
    window.addEventListener('pointerdown', (e) => {
      const hit = (sel) => !!(e.target && e.target.closest && e.target.closest(sel));
      if (hit('#btn-touch-toggle, #btn-touch-toggle2, #touch-toggle-chip, #btn-touch-layout, .tc-movebtn')) return;   // those choose for themselves
      if (e.pointerType === 'mouse' && hit('button, input, select, a')) return;     // only a click into the game itself counts
      this.follow(e.pointerType === 'mouse' ? 'keys' : 'touch');
    }, true);
    window.addEventListener('keydown', (e) => {
      if (!e.isTrusted || e.metaKey || e.ctrlKey || e.altKey || !TOUCH_GAME_KEYS.has(e.code)) return;
      if (/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) return;      // typing a cheat on the on-screen keyboard
      this.keyAt = performance.now(); this.follow('keys');
    }, true);
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    window.addEventListener('resize', () => this.layout());
    window.addEventListener('orientationchange', () => setTimeout(() => this.layout(), 120));
    // iOS: stop pinch-zoom / double-tap zoom / rubber-banding from stealing touches
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault());
    document.addEventListener('touchmove', (e) => { if (this.enabled && this.visible) e.preventDefault(); }, { passive: false });
    // iOS only unlocks Web Audio from touchend / click
    const unlock = () => this.g.sound.unlock();
    window.addEventListener('touchend', unlock, { passive: true }); window.addEventListener('click', unlock);
  }
  moveStick(e) {
    const dx = e.clientX - this.mv.ox, dy = e.clientY - this.mv.oy, R = 62 * this.u * this.kOf('stick'), len = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, len / R), dz = 0.14, m = k < dz ? 0 : (k - dz) / (1 - dz);
    Input.axisX = dx / len * m; Input.axisY = dy / len * m; Input.lastDevice = 'touch';
    const kx = dx / len * Math.min(len, R), ky = dy / len * Math.min(len, R);
    this.knob.style.transform = 'translate(' + kx + 'px,' + ky + 'px)';
  }
  endStick() {
    this.mv = null; Input.axisX = 0; Input.axisY = 0;
    this.knob.style.transform = '';
    this.base.classList.remove('active');
    this.base.style.left = this.base.style.top = this.base.style.bottom = '';
    this.applyItem('stick');
  }
  movePad(e) {
    const dx = e.clientX - this.fp.cx, dy = e.clientY - this.fp.cy, R = 58 * this.u * this.kOf('fire'), len = Math.hypot(dx, dy) || 1;
    const manual = len > R * 0.3;
    Input.aimStick = manual;
    if (manual) { Input.aimX = dx / len; Input.aimY = dy / len; }
    const kx = dx / len * Math.min(len, R), ky = dy / len * Math.min(len, R);
    this.padKnob.style.transform = 'translate(' + kx + 'px,' + ky + 'px)';
    this.pad.classList.toggle('manual', manual);
  }
  endPad() {
    if (!this.fp) return;
    this.fp = null; Input.fireBtn = false; Input.aimStick = false; Input.mouseDown = false;
    this.pad.classList.remove('on', 'manual'); this.padKnob.style.transform = '';
  }
  endLook() { this.lk2 = null; if (!this.lk) return; this.lk = null; Input.rmb = false; }

  /* ---------- enable / disable ---------- */
  flip() { if (!this.editing) this.choose(this.enabled ? '0' : '1'); }     // J key: always a visible change
  // menu button: AUTO -> the other one -> the detected one (held) -> AUTO
  toggle() {
    if (this.editing) return;
    const other = this.guess ? '0' : '1';
    this.choose(this.pref === null ? (this.enabled ? '0' : '1') : (this.pref === other ? (this.guess ? '1' : '0') : null));
  }
  choose(pref) {
    this.pref = pref;
    try { if (pref === null) localStorage.removeItem(TOUCH_PREF_KEY); else localStorage.setItem(TOUCH_PREF_KEY, pref); } catch (e) { /* private mode */ }
    this.setEnabled(pref === null ? this.guess : pref === '1', true);
  }
  follow(kind) {
    if (this.pref !== null || this.editing) return;
    const touch = kind === 'touch';
    if (touch === this.enabled) return;
    // someone on a keyboard who swipes the screen to look around keeps their keyboard layout
    if (touch && performance.now() - this.keyAt < 2500) return;
    this.setEnabled(touch, false);
    if (this.g.state === 'playing' && this.g.toast) this.g.toast(touch ? 'TOUCH CONTROLS ON' : 'KEYBOARD / CONTROLLER IN USE — TOUCH CONTROLS HIDDEN');
  }
  setEnabled(on, save) {
    this.enabled = !!on; Input.touchOn = this.enabled;
    document.body.classList.toggle('touch-on', this.enabled);
    if (!this.enabled) { this.releaseAll(); this.root.hidden = true; this.visible = false; }
    const state = (this.pref === null ? 'AUTO · ' : '') + (this.enabled ? 'ON' : 'OFF');
    for (const b of this.toggleBtns) b.textContent = '[ TOUCH CONTROLS: ' + state + ' ]';
    this.chip.textContent = 'TOUCH CONTROLS: ' + (this.enabled ? 'ON' : 'OFF') + '  [J]';
    this.moveLabels();
    this.refreshLegends();
    { const lb = document.getElementById('btn-touch-layout'); if (lb) lb.hidden = !this.enabled; }
    if (save && this.g && this.g.toast) this.g.toast((this.enabled ? 'TOUCH CONTROLS ON — KEYBOARD STILL WORKS' : 'TOUCH CONTROLS OFF') + (this.pref === null ? ' (AUTOMATIC)' : ''));
  }
  refreshLegends() {
    const cl = document.getElementById('controls-legend');
    if (this.tlLegend) this.tlLegend.hidden = !this.enabled;
    if (this.keyLegend) this.keyLegend.hidden = this.enabled;
    if (cl) cl.innerHTML = (this.enabled ? this.tlLegend : this.keyLegend).innerHTML;
    const rs = document.getElementById('btn-resume'), cm = document.getElementById('btn-close-map');
    if (rs) rs.textContent = this.enabled ? '[ RESUME ]' : '[ RESUME — ESC ]';
    if (cm) cm.textContent = this.enabled ? '[ CLOSE MAP ]' : '[ CLOSE MAP — M ]';
    const sub = document.getElementById('controls-sub');
    if (sub) sub.textContent = this.enabled ? 'Paused — tap RESUME to continue' : 'Paused — press ESC to resume';
  }

  /* ---------- per-frame ---------- */
  layout() {
    const W = window.innerWidth, H = window.innerHeight;
    this.u = Math.min(1.2, Math.max(0.62, Math.min(W, H * 1.45) / 1180 * (H > W ? 1.22 : 1)));   // a bit larger in portrait where thumbs have less room
    this.root.style.setProperty('--u', this.u.toFixed(3));
    document.body.style.setProperty('--u', this.u.toFixed(3));
    this.root.classList.toggle('portrait', H > W);
    document.body.classList.toggle('tc-portrait', H > W);
    this.layoutDirty = true;
  }
  update(g, dt) {
    const show = this.enabled && (this.editing || (g.state === 'playing' && !g.mapOpen && !g.controlsOpen && !g.panel));
    if (show !== this.visible) { this.visible = show; this.root.hidden = !show; if (!show) this.releaseAll(); else this.layoutDirty = true; }
    this.setPedals(this.editing ? this.editPedals : this.wantsPedals(g));
    document.body.classList.toggle('tc-pedals', show && this.pedals);
    if (show && this.layoutDirty) { this.layoutDirty = false; this.applyLayout(); }
    // quick-switch pill: only when the touch UI is off and we're in the world
    this.chip.hidden = this.enabled || g.state !== 'playing' || g.mapOpen || g.controlsOpen || !!g.panel;
    if (!show) return;
    const p = g.player, v = p.inVehicle;
    const now = performance.now();
    if (now - this.hudT > 200) {
      this.hudT = now;
      // keep the utility column clear of the (variable height) mission box
      const tl = document.getElementById('hud-top-left');
      if (tl) this.root.style.setProperty('--util-top', Math.round(tl.getBoundingClientRect().bottom + 10) + 'px');
      // context labels
      const lab = (id, t, s) => { const b = this.btns[id], bb = b.firstChild, ss = b.lastChild; if (bb.textContent !== t) bb.textContent = t; if (ss.textContent !== s) ss.textContent = s; };
      let use = 'USE', sub = 'E';
      if (g.shop && g.shop.use) { use = g.shop.use; sub = g.shop.sub || ''; }
      else if (v) { use = 'EXIT'; sub = 'LEAVE CAR'; }
      else if (g.prompt) { const t = String(g.prompt.text).replace(/^\[E\]\s*/, ''); use = t.split(' ')[0]; sub = t.split(' ').slice(1).join(' ').slice(0, 10) || 'USE'; }
      lab('use', use, sub);
      lab('drift', v ? 'DRIFT' : 'DASH', v ? 'HANDBRAKE' : 'EVADE');
      lab('nitro', v ? 'NITRO' : 'SPRINT', 'HOLD');
      lab('frag', 'FRAG', String(p.ammo[4] | 0));
      lab('gas', '▲', v ? 'GAS' : 'FORWARD');
      lab('brake', '▼', v ? 'BRAKE / REV' : 'BACK');
      lab('valet', 'VALET', v ? '—' : 'CALL CAR');
      { const tb = this.btns.time.lastChild; if (tb.textContent !== g.tod.label) tb.textContent = g.tod.label; }
      this.btns.use.classList.toggle('hot', !!(g.prompt || (g.shop && g.shop.use)));
    }
    for (let i = 0; i < 5; i++) {
      const b = this.wbtns[i];
      b.classList.toggle('cur', p.cur === i); b.classList.toggle('locked', !p.owned[i]);
      b.classList.toggle('shop', !!(g.shop && g.shop.type === 'arms'));
    }
  }

  /* ---------- layout editor: drag / resize every control, saved per orientation ---------- */
  initEditor() {
    this.items = { steerL: this.btns.steerL, steerR: this.btns.steerR, gas: this.btns.gas, brake: this.btns.brake, use: this.btns.use, drift: this.btns.drift, nitro: this.btns.nitro, frag: this.btns.frag, valet: this.btns.valet, fire: this.pad, stick: this.base, weapons: this.weaponRow, util: this.util };
    this.itemNames = { steerL: 'STEER LEFT', steerR: 'STEER RIGHT', gas: 'GAS', brake: 'BRAKE / REVERSE', use: 'USE', drift: 'DRIFT / DASH', nitro: 'NITRO / SPRINT', frag: 'FRAG', valet: 'VALET', fire: 'FIRE PAD', stick: 'MOVE STICK', weapons: 'WEAPON STRIP', util: 'MENU COLUMN' };
    for (const id in this.items) this.items[id].classList.add('tc-ed-item');
    this.lay = { land: {}, port: {}, landP: {}, portP: {} };        // the pedal set keeps its own positions
    try { const o = JSON.parse(localStorage.getItem(TOUCH_LAYOUT_KEY)); if (o && o.land && o.port) Object.assign(this.lay, o); } catch (e) { /* none / private mode */ }
    this.editing = false; this.sel = null; this.drag = null; this.pts = new Map();
    const mk = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; parent.appendChild(e); return e; };
    this.edit = mk('div', 'tc-edit', this.root); this.edit.hidden = true;
    const bar = this.editBar = mk('div', 'tc-editbar', this.root); bar.hidden = true;
    mk('div', 'ed-title', bar).textContent = 'Touch layout — drag to move · pinch or − / + to resize';
    this.edSel = mk('div', 'ed-sel', bar);
    const b = (label, cls, f) => { const x = mk('button', cls || '', bar); x.type = 'button'; x.textContent = label; x.addEventListener('click', (e) => { e.preventDefault(); f(); }); return x; };
    this.edMinus = b('−', '', () => this.scaleSel(-0.1)); this.edPlus = b('+', '', () => this.scaleSel(0.1));
    this.edReset = b('Reset this', '', () => { if (!this.sel) return; delete this.lay[this.orient()][this.sel]; this.applyLayout(); this.afterEdit(); });
    b('Reset all', '', () => { this.lay[this.orient()] = {}; this.applyLayout(); this.afterEdit(); });
    this.edSet = b('', 'set', () => { this.editPedals = !this.editPedals; this.select(null); this.setPedals(this.editPedals); this.labelSet(); this.layoutDirty = false; this.applyLayout(); this.afterEdit(true); });
    b('Done', 'done', () => { if (this.g) this.g.endLayoutEdit(); });
    const E = this.edit;
    E.addEventListener('contextmenu', (e) => e.preventDefault());
    E.addEventListener('pointerdown', (e) => {
      e.preventDefault(); try { E.setPointerCapture(e.pointerId); } catch (x) { /* ok */ }
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pts.size === 2 && this.sel) {            // second finger: pinch the selected control
        const [a, c] = [...this.pts.values()]; this.pinch = { d0: Math.hypot(a.x - c.x, a.y - c.y) || 1, s0: this.kOf(this.sel) }; this.drag = null; this.root.classList.add('dragging'); return;
      }
      if (this.pts.size > 1) return;
      const id = this.hitItem(e.clientX, e.clientY); this.select(id);
      if (!id) return;
      const r = this.items[id].getBoundingClientRect();
      this.drag = { id: e.pointerId, item: id, dx: e.clientX - (r.left + r.width / 2), dy: e.clientY - (r.top + r.height / 2) };
      this.root.classList.add('dragging');
    });
    E.addEventListener('pointermove', (e) => {
      if (!this.pts.has(e.pointerId)) return;
      this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch && this.pts.size >= 2 && this.sel) { const [a, c] = [...this.pts.values()]; this.setScale(this.sel, this.pinch.s0 * Math.hypot(a.x - c.x, a.y - c.y) / this.pinch.d0); return; }
      if (this.drag && e.pointerId === this.drag.id) this.setCenter(this.drag.item, e.clientX - this.drag.dx, e.clientY - this.drag.dy);
    });
    const up = (e) => {
      this.pts.delete(e.pointerId);
      if (this.pts.size < 2) this.pinch = null;
      if (this.drag && e.pointerId === this.drag.id) this.drag = null;
      if (!this.pts.size) { this.root.classList.remove('dragging'); this.afterEdit(); }
    };
    E.addEventListener('pointerup', up); E.addEventListener('pointercancel', up); E.addEventListener('lostpointercapture', up);
  }
  orient() { return (window.innerHeight > window.innerWidth ? 'port' : 'land') + (this.pedals ? 'P' : ''); }
  labelSet() { this.edSet.textContent = this.editPedals ? 'Show joystick set' : 'Show pedal set'; }
  kOf(id) { const L = this.lay && this.lay[this.orient()][id]; return L && L.s ? L.s : 1; }
  saveLayout() { try { localStorage.setItem(TOUCH_LAYOUT_KEY, JSON.stringify(this.lay)); } catch (e) { /* private mode */ } }
  hitItem(x, y) {
    // small buttons first, so a button sitting over a big control is the one you grab
    for (const id of ['steerL', 'steerR', 'gas', 'brake', 'use', 'drift', 'nitro', 'frag', 'valet', 'fire', 'stick', 'weapons', 'util']) {
      const r = this.items[id].getBoundingClientRect(), pad = 10;
      if (r.width && x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) return id;
    }
    return null;
  }
  select(id) {
    this.sel = id;
    for (const k in this.items) this.items[k].classList.toggle('tc-ed-sel', k === id);
    this.edMinus.disabled = this.edPlus.disabled = this.edReset.disabled = !id;
    this.describe();
  }
  describe(warn) {
    const t = this.sel ? this.itemNames[this.sel] + ' · ' + Math.round(this.kOf(this.sel) * 100) + '%' + (this.lay[this.orient()][this.sel] ? '' : ' · default spot') : 'Tap a control to select it';
    this.edSel.textContent = (warn ? '⚠ ' + warn + ' — ' : '') + t + '  ·  ' + (window.innerHeight > window.innerWidth ? 'portrait' : 'landscape') + (this.pedals ? ' pedals' : ' joystick') + ' layout';
    this.edSel.classList.toggle('warn', !!warn);
  }
  // position one control: saved centre (as a fraction of the screen) + size, or the stylesheet default
  applyItem(id) {
    const el = this.items && this.items[id]; if (!el) return;
    const L = this.lay[this.orient()][id];
    if (!L) {
      el.style.removeProperty('--k');
      if (!(id === 'stick' && this.mv)) { el.style.left = el.style.top = el.style.right = el.style.bottom = ''; }
      if (id === 'weapons' || id === 'util') el.style.transform = '';
      if (id === 'stick') this.placeZone(null);
      return;
    }
    el.style.setProperty('--k', String(L.s || 1));
    if (id === 'stick' && this.mv) return;                 // thumb is on it right now; it snaps home on release
    const W = window.innerWidth, H = window.innerHeight, w = el.offsetWidth, h = el.offsetHeight;
    const cx = clamp(L.x * W, w / 2, W - w / 2), cy = clamp(L.y * H, h / 2, H - h / 2);
    Object.assign(el.style, { left: (cx - w / 2) + 'px', top: (cy - h / 2) + 'px', right: 'auto', bottom: 'auto' });
    if (id === 'weapons' || id === 'util') el.style.transform = 'none';
    if (id === 'stick') this.placeZone({ cx, cy, w });
  }
  // the floating-stick touch area follows a moved stick
  placeZone(c) {
    const z = this.moveZone.style;
    if (!c) { z.left = z.top = z.width = z.height = z.right = z.bottom = ''; return; }
    const W = window.innerWidth, H = window.innerHeight, S = Math.max(260, c.w * 2.4);
    const l = clamp(c.cx - S / 2, 0, Math.max(0, W - S)), t = clamp(c.cy - S / 2, 0, Math.max(0, H - S));
    Object.assign(z, { left: l + 'px', top: t + 'px', width: Math.min(S, W) + 'px', height: Math.min(S, H) + 'px', right: 'auto', bottom: 'auto' });
  }
  applyLayout() { if (!this.items) return; for (const id in this.items) this.applyItem(id); if (this.editing) this.afterEdit(true); }
  setCenter(id, cx, cy) {
    const o = this.orient(), L = this.lay[o][id] || (this.lay[o][id] = { s: this.kOf(id) });
    const el = this.items[id], W = window.innerWidth, H = window.innerHeight, w = el.offsetWidth, h = el.offsetHeight;
    L.x = clamp(cx, w / 2, W - w / 2) / W; L.y = clamp(cy, h / 2, H - h / 2) / H;
    this.applyItem(id);
  }
  setScale(id, k) {
    const o = this.orient(), el = this.items[id], r = el.getBoundingClientRect();
    const L = this.lay[o][id] || (this.lay[o][id] = { x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height / 2) / window.innerHeight });
    if (L.x === undefined) { L.x = (r.left + r.width / 2) / window.innerWidth; L.y = (r.top + r.height / 2) / window.innerHeight; }
    L.s = clamp(Math.round(k * 100) / 100, 0.6, 1.8);
    this.applyItem(id); this.describe();
  }
  scaleSel(d) { if (this.sel) { this.setScale(this.sel, this.kOf(this.sel) + d); this.afterEdit(); } }
  afterEdit(noSave) {
    // flag controls that overlap each other
    const ids = Object.keys(this.items), R = ids.map((id) => this.items[id].getBoundingClientRect()), bad = new Set();
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = R[i], b = R[j];
      if (a.width && b.width && a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2) { bad.add(ids[i]); bad.add(ids[j]); }
    }
    for (const id of ids) this.items[id].classList.toggle('tc-ed-bad', bad.has(id));
    this.overlaps = bad.size;
    this.describe(bad.size ? 'Some controls overlap' : '');
    this.placeBar();
    if (!noSave) this.saveLayout();
  }
  // park the editor bar wherever it covers the fewest controls: top (default), middle or bottom
  placeBar() {
    const bar = this.editBar; if (bar.hidden) return;
    const was = bar.style.top;
    bar.style.transition = 'none'; bar.style.top = '';        // measure the true default spot, not a mid-slide one
    const H = window.innerHeight, bh = bar.offsetHeight, br = bar.getBoundingClientRect();
    const rects = Object.keys(this.items).map((id) => this.items[id].getBoundingClientRect());
    let best = null;
    for (const t of [br.top, (H - bh) / 2, H - bh - 14]) {
      let a = 0;
      for (const r of rects) a += Math.max(0, Math.min(br.right, r.right) - Math.max(br.left, r.left)) * Math.max(0, Math.min(t + bh, r.bottom + 8) - Math.max(t, r.top - 8));
      if (!best || a < best.a - 1) best = { t, a };
    }
    bar.style.top = was; void bar.offsetWidth; bar.style.transition = '';   // then slide from where it was
    bar.style.top = best.t !== br.top ? Math.max(0, Math.round(best.t)) + 'px' : '';
    this.barSpot = best.t === br.top ? 'top' : (best.t > H / 2 ? 'bottom' : 'middle');
  }
  beginEdit() {
    this.releaseAll(); this.editing = true; this.root.classList.add('editing');
    this.editPedals = this.wantsPedals(this.g);     // edit the set you're using
    this.setPedals(this.editPedals); this.labelSet();
    this.edit.hidden = false; this.editBar.hidden = false; this.root.hidden = false; this.visible = true;
    this.applyLayout(); this.select(null); this.afterEdit(true);
  }
  endEdit() {
    this.editing = false; this.drag = null; this.pinch = null; this.pts.clear(); this.select(null);
    this.root.classList.remove('editing', 'dragging'); this.edit.hidden = true; this.editBar.hidden = true; this.editBar.style.top = '';
    for (const id in this.items) this.items[id].classList.remove('tc-ed-bad');
    this.saveLayout(); this.layoutDirty = true;
  }
}

/* ---------------------------- SCREEN: full-screen button, landscape prompt for phones ---------------------------- */
const PORTRAIT_OK_KEY = 'neon_portrait_ok';
const FS_ICON = { enter: 'M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5', exit: 'M8 3v5H3M21 8h-5V3M16 21v-5h5M3 16h5v5' };
class ScreenMode {
  constructor(g) {
    const $ = (id) => document.getElementById(id), n = window.navigator || {}, el = document.documentElement;
    const mm = (q) => !!(window.matchMedia && matchMedia(q).matches);
    this.g = g; this.el = el; this.placedAt = 0;
    this.phone = mm('(pointer: coarse)') && Math.min(screen.width, screen.height) < 600;     // tablets are big enough either way
    this.ios = /iPhone|iPad|iPod/.test(n.userAgent || '') || (/Mac/.test(n.platform || '') && n.maxTouchPoints > 1);
    this.installed = n.standalone === true || mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)');   // opened from a home-screen icon
    this.request = el.requestFullscreen || el.webkitRequestFullscreen;
    this.can = !!this.request && !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
    this.offer = !this.installed && (this.can || this.ios);     // iPhone browsers cannot do it: they get the home-screen steps
    this.portraitOk = false; try { this.portraitOk = localStorage.getItem(PORTRAIT_OK_KEY) === '1'; } catch (e) { /* private mode */ }
    this.btn = $('fs-btn'); this.menuBtn = $('btn-fullscreen'); this.nudge = $('rotate-nudge'); this.help = $('fs-help');
    for (const b of [this.btn, this.menuBtn]) {
      if (!b) continue;
      b.addEventListener('pointerdown', (e) => e.preventDefault());        // never take keyboard focus: SPACE must stay the handbrake
      b.addEventListener('click', () => { this.toggle(); b.blur(); });
    }
    if (this.menuBtn) this.menuBtn.hidden = !this.offer;
    document.body.classList.toggle('has-fs', this.offer);
    $('fs-help-ok').addEventListener('click', () => { this.help.hidden = true; });
    $('rn-full').hidden = !(this.can && !this.ios && screen.orientation && screen.orientation.lock);
    $('rn-full').addEventListener('click', () => this.enter());
    $('rn-portrait').addEventListener('click', () => this.allowPortrait());
    // Android phones: starting the game goes full screen and sideways by itself
    for (const id of ['btn-deploy', 'btn-newgame']) $(id).addEventListener('click', () => {
      const wantsUpright = this.portraitOk && window.innerHeight > window.innerWidth;
      if (this.phone && this.can && !this.ios && !this.installed && !wantsUpright && !this.inFull) this.enter();
    });
    const later = () => setTimeout(() => this.sync(), 150);
    window.addEventListener('resize', () => this.sync());
    window.addEventListener('orientationchange', later);
    for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => { this.label(); later(); });
    this.label(); this.sync();
  }
  get inFull() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  enter() {
    const turn = () => { if (this.phone && !this.portraitOk) { try { const l = screen.orientation.lock('landscape'); if (l) l.catch(() => {}); } catch (e) { /* not supported */ } } };
    try { const p = this.request.call(this.el, { navigationUI: 'hide' }); if (p && p.then) p.then(turn, () => {}); else turn(); } catch (e) { /* refused */ }
  }
  toggle() {
    if (!this.can) { this.help.hidden = false; return; }
    if (!this.inFull) { this.enter(); return; }
    try { const p = (document.exitFullscreen || document.webkitExitFullscreen).call(document); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ok */ }
  }
  label() {
    const on = this.inFull, text = on ? 'EXIT FULL SCREEN' : 'FULL SCREEN';
    this.btn.querySelector('path').setAttribute('d', on ? FS_ICON.exit : FS_ICON.enter);
    this.btn.querySelector('span').textContent = text; this.btn.title = text; this.btn.setAttribute('aria-label', text);
    if (this.menuBtn) this.menuBtn.textContent = '[ ' + text + ' ]';
  }
  allowPortrait() {
    this.portraitOk = true; try { localStorage.setItem(PORTRAIT_OK_KEY, '1'); } catch (e) { /* ok */ }
    const resume = this.pausedByMe; this.sync();
    if (resume) this.g.toggleControls(false);
  }
  sync() {
    const want = this.phone && !this.portraitOk && window.innerHeight > window.innerWidth;
    if (want === !this.nudge.hidden) return;
    this.nudge.hidden = !want; this.pausedByMe = false;
    const g = this.g;                     // the city must not carry on behind the message
    if (want && g.state === 'playing' && !g.frozen) { g.toggleControls(true); this.pausedByMe = true; }
  }
  // where the corner button sits: bottom right on the menus, under the radar while playing
  update(g) {
    if (!this.offer) return;
    const playing = g.state === 'playing' && !g.frozen;
    const show = playing || (!g.panel && document.getElementById('stats-panel').hidden && (g.state === 'attract' || g.controlsOpen));
    if (this.btn.hidden === show) this.btn.hidden = !show;
    if (this.btn.classList.contains('in-game') !== playing) { this.btn.classList.toggle('in-game', playing); this.btn.style.top = this.btn.style.right = ''; this.placedAt = 0; }
    const now = performance.now();
    if (!playing || now - this.placedAt < 300) return;
    this.placedAt = now;
    const w = document.getElementById('hud-weather').getBoundingClientRect();
    if (!w.width) return;
    const tall = window.innerHeight > window.innerWidth;      // upright: below the weather label; otherwise beside it
    this.btn.style.top = Math.round(tall ? w.bottom + 8 : w.top) + 'px';
    this.btn.style.right = Math.round(window.innerWidth - (tall ? w.right : w.left - 8)) + 'px';
  }
}
