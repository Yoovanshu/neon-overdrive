// the game inside a locked-down frame (no gamepad / fullscreen / pointer lock, no storage), like an embedded preview
//   node tframe.js <index.html>
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
(async () => {
  const html = fs.readFileSync(path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html')));
  const srv = http.createServer((q, r) => {
    r.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (q.url.startsWith('/game')) { r.setHeader('Permissions-Policy', 'gamepad=(), fullscreen=(), accelerometer=(), gyroscope=(), screen-wake-lock=()'); r.end(html); }
    else r.end('<body style="margin:0"><iframe src="/game" sandbox="allow-scripts" style="border:0;width:900px;height:560px"></iframe>');
  });
  await new Promise((ok) => srv.listen(0, ok));
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=document-user-activation-required'] });
  const p = await b.newPage({ viewport: { width: 900, height: 560 } }); await p.addInitScript(() => { try { for (const [k, v] of [['neon_gfx', 'high'], ['neon_portrait_ok', '1']]) if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* no storage */ } }); /* keep software-rendered tests light */
  const errs = {}; const note = (s) => { if (/ReadPixels/.test(s)) return; errs[s.slice(0, 200)] = (errs[s.slice(0, 200)] || 0) + 1; };
  p.on('console', (m) => { if (/error|warn/.test(m.type())) note(m.type() + ': ' + m.text()); }); p.on('pageerror', (e) => note('PAGEERROR: ' + e.message));
  await p.goto('http://localhost:' + srv.address().port + '/');
  const f = await (await p.waitForSelector('iframe')).contentFrame();
  await f.waitForFunction(() => window.GAME, null, { timeout: 90000 });
  await f.evaluate(() => GAME.quality.setMode('high'));      // no storage in this frame: the software renderer needs the lighter level
  await p.waitForTimeout(2000);
  await f.click('#btn-deploy'); await p.waitForTimeout(1500);
  const read = () => f.evaluate(() => { let gp; try { navigator.getGamepads(); gp = 'allowed'; } catch (e) { gp = 'blocked'; } let st; try { localStorage.length; st = 'ok'; } catch (e) { st = 'blocked'; }
    return { gamepad: gp, storage: st, state: GAME.state, draws: GAME.draws || 0, steps: GAME.fixedFrames || 0, audio: GAME.sound.ctx ? GAME.sound.ctx.state : 'none', y: Math.round(GAME.player.y) }; });
  const a = await read();
  await f.locator('canvas#game, canvas').first().click({ position: { x: 450, y: 280 } }).catch(() => {});
  await p.keyboard.down('KeyW'); await p.waitForTimeout(6000); await p.keyboard.up('KeyW');
  const c = await read();
  let pass = 0, fail = 0; const ok = (name, cond, extra) => { cond ? pass++ : fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' ' + JSON.stringify(extra) : '')); };
  ok('the frame really is locked down', a.gamepad === 'blocked' && a.storage === 'blocked', a);
  ok('game starts', c.state === 'playing', c);
  ok('frames are drawn', c.draws > a.draws + 3, { before: a.draws, after: c.draws });
  ok('simulation advances and the player walks', c.steps > a.steps + 10 && c.y !== a.y, { steps: c.steps - a.steps, y: [a.y, c.y] });
  ok('audio is running', c.audio === 'running', { audio: c.audio });
  ok('no console errors (bar the browser saying mouse capture is off here)', Object.keys(errs).every((k) => /Blocked pointer lock/.test(k)), errs);
  console.log('RESULT ' + pass + ' passed, ' + fail + ' failed');
  await b.close(); srv.close(); process.exit(fail ? 1 : 0);
})();
