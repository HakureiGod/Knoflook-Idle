#!/usr/bin/env node
// The fishing round check: builds the game, loads the v0.5 save and checks:
//   - every water has boats of its own, bought there; only the picked water's boats fish
//   - shiny and sparkling fish: counted, tickets, the log shows them
//   - the Waters window: a tab for each water and the little turning view
// Fails on any error the game throws. Screenshots go to tests/out/.
//
//   node tests/fishing-round.js            build, then check
//   node tests/fishing-round.js --no-build check the index.html that is already there
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'index.html'), PAGE = 'http://knoflook.test/';
const OUT = path.join(__dirname, 'out');
let failures = 0, current = '';
function expect(ok, why){ if(!ok){ failures++; console.log(`  FAIL ${current}: ${why}`); } else console.log(`  ok   ${current}: ${why}`); }
function hooked(){
  const html = fs.readFileSync(GAME, 'utf8'), at = html.indexOf('// ===== START =====');
  if(at < 0) throw new Error('index.html: "// ===== START =====" was not found');
  return html.slice(0, at) + 'window.__G = code => eval(code);\n' + html.slice(at);
}

(async () => {
  if(!process.argv.includes('--no-build')) execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['build.py'], {cwd: ROOT, stdio: 'inherit'});
  fs.mkdirSync(OUT, {recursive: true});
  const html = hooked(), save = fs.readFileSync(path.join(__dirname, 'saves', 'v0.5.json'), 'utf8');
  const browser = await chromium.launch(), page = await browser.newPage({viewport: {width: 420, height: 860}}), errors = [];
  page.on('pageerror', e => errors.push(current + ': ' + (e.stack || e.message)));
  await page.route(PAGE + '**', r => r.fulfill({contentType: 'text/html', body: html}));
  await page.route(/fonts\.(googleapis|gstatic)\.com|googleapis\.com|firebasedatabase\.app/, r => r.abort());
  await page.addInitScript(s => { if(!sessionStorage.seeded){ sessionStorage.seeded = 1; localStorage.clear(); localStorage.setItem('knoflook-idle-v1', s); } }, save);
  const G = code => page.evaluate(c => window.__G(c), code);
  const shot = name => page.screenshot({path: path.join(OUT, 'fr-' + name + '.png')});
  try{
    await page.goto(PAGE); await page.waitForFunction(() => window.__G, null, {timeout: 15000}); await page.waitForTimeout(1200);
    await G('SCREEN.message && SCREEN.close()'); await page.waitForTimeout(300);
    await G(`S.shop.fishing = true; S.shop.surface = true; S.xp.fishing = 1e7; FISHBOSS.gateOpen = () => true; S.miners.fishWorker = 2; S.miners.fishWorker_river = 1; render(); SCREEN.open('fishing'); 1`);
    await page.waitForTimeout(1500);

    current = 'graphics chip';
    expect(await G(`PONDGL.ok && !!document.getElementById('pondGL') && POND.horizon?.length > 0`), 'the lake is drawn on the graphics chip (WebGL), with the hills still hiding what is behind them');
    const lv = JSON.parse(await G(`(() => { S.gfx = 'auto'; PONDGL.level = 0; for(let i = 0; i < 100; i++) PONDGL.frame(40); const down = PONDGL.level; for(let i = 0; i < 2000; i++) PONDGL.frame(16); const up = PONDGL.level;
      S.gfx = 'low'; const low = PONDGL.quality(); S.gfx = 'high'; const high = PONDGL.quality(); S.gfx = 'auto'; return JSON.stringify({down, up, low, high}); })()`));
    expect(lv.down > 0 && lv.up === 0 && lv.low.cap && lv.low.q < 1 && lv.high.q === 1 && !lv.high.cap, 'Auto graphics steps down when slow and back up; Low and High ' + JSON.stringify(lv));

    current = 'safety';
    expect(await G(`(() => { POND.me.x = NaN; POND.yaw = NaN; POND.step(1 / 30); return Number.isFinite(POND.me.x) && Number.isFinite(POND.yaw) && /lost your place/.test(ERRLOG.text()); })()`), 'a lost place is put right (and noted in the error list)');
    expect(await G(`(() => { const d = POND.draw; POND.draw = () => { throw new Error('test'); }; let ok = true; try { POND.step(1 / 30); } catch(e){ ok = false; } POND.draw = d; POND.noGL = false; if(PONDGL.canvas) PONDGL.canvas.style.display = ''; ERRLOG.list = []; ERRLOG.show(); return ok; })()`), 'drawing breaking does not stop the fishing game');

    current = 'boats';
    await G(`for(let k = 0; k < 3; k++) ROSTER.make('fish', {food: 100}); POND.syncBoats(); 1`);   // (each boat needs a fed Fishing Worker: see JOBCREW)
    await page.waitForTimeout(200);
    const rows = () => G(`renderMiners(); [...document.querySelectorAll('#fishList .urow')].filter(r => !r.hidden && /fishWorker/.test(r.id)).map(r => r.id).join()`);
    expect(await G('POND.boats.length') === 2 && await rows() === 'm-fishWorker', "at the lake: the lake's 2 boats, and only its Boat to buy " + await rows());
    await G(`POND.setJob('0:net'); POND.travel('river'); 1`); await page.waitForTimeout(600);
    expect(await G('POND.boats.length') === 1 && await rows() === 'm-fishWorker_river', "at the river: its own boat, and its own Boat to buy " + await rows());
    expect(await G('POND.job(0)') === 'line' && await G('S.boatJobs[0]') === 'net', 'jobs are kept per water');
    await G(`SCREEN.open('mine'); 1`); await page.waitForTimeout(300);
    const got = await G(`(() => { const before = JSON.stringify(S.inv); POND.catchAway(900); return before !== JSON.stringify(S.inv); })()`);
    expect(got, "away from the fishing screen, the picked water's boats keep fishing");
    expect(await G(`(() => { const m = minerOf('fishWorker_river'), l = minerOf('fishWorker'); return m.water === 'river' && m.base > l.base; })()`), "the river's boats cost more than the lake's");

    current = 'rare fish';
    await G(`POND.travel('lake'); SCREEN.open('fishing'); 1`); await page.waitForTimeout(800);
    const t0 = await G('S.inv.fishTicket || 0');
    for(const v of ['shiny', 'sparkle']){
      await G(`(() => { POND.showcase = null; POND.line = null; POND.forceVariant = '${v}'; const f = POND.newFish({x: POND.me.x, d: POND.me.d + 10}); POND.fish.push(f); POND.landed({fish: f, from: {x: f.x, d: f.d}}); return 1; })()`);
      await page.waitForTimeout(400);
      expect(await G('POND.showcase?.look') === v, `a ${v} catch is shown off as one`);
    }
    await page.waitForTimeout(1600); await shot('1-sparkle');
    const n = await G(`Object.values(S.fishVariants.shiny).reduce((a, b) => a + b, 0) + Object.values(S.fishVariants.sparkle).reduce((a, b) => a + b, 0)`);
    expect(n === 2 && await G('S.inv.fishTicket || 0') >= t0 + 20, 'counted, with fish tickets');
    expect(await G(`(() => { const V = POND.variants(); return V.shiny.chance <= 1 / 300 && V.sparkle.chance < V.shiny.chance; })()`), 'they are very rare');
    expect(await G(`(() => { let s = 0; for(let i = 0; i < 20000; i++) if(POND.rollVariant()) s++; return s < 120; })()`), 'rolled for real: very few come up');
    const kind = await G(`Object.keys(S.fishVariants.shiny)[0]`);
    await G(`POND.showcase = null; SCREEN.close(); POND.showLog(); 1`); await page.waitForTimeout(400);
    expect(await G(`!!document.querySelector('[data-fishpage="${kind}"] .fsqvar')`), 'its square in the log has the gold dot');
    await page.click(`[data-fishpage="${kind}"]`); await page.waitForTimeout(400);
    expect(await G(`document.querySelectorAll('.fpvar img:not(.unseen)').length`) >= 1, 'its page shows the rare look');
    await shot('2-log');

    current = 'shop';
    await G(`(() => { const sh = POND.sceneryList().find(o => o.kind === 'shop'), q = POND.spot('porch', 'land'), m = POND.me; m.mode = 'land'; m.x = q.x; m.d = q.d + 30; m.heading = Math.PI; POND.yaw = Math.atan2(sh.x - m.x, -sh.y - m.d); POND.cam = null; return 1; })()`);
    await page.waitForTimeout(700);
    const hb = JSON.parse(await G(`JSON.stringify(POND.hits.find(h => h.shop) || null)`));
    expect(hb && hb.x1 - hb.x0 > 20, 'the shop is drawn in real 3D, and tapping it still works ' + JSON.stringify(hb));
    const a1 = await G(`(() => { POND.yaw += 0.05; POND.cam = null; return 1; })()`); await page.waitForTimeout(300);
    const hb2 = JSON.parse(await G(`JSON.stringify(POND.hits.find(h => h.shop) || null)`));
    expect(a1 && hb2 && Math.abs(hb2.x0 - hb.x0) < 25, 'a small turn moves it a little, smoothly ' + JSON.stringify(hb2));

    current = 'camera';
    const cam = JSON.parse(await G(`(() => { const m = POND.me, h0 = m.heading; POND.yaw = h0 + 1.2; POND.cam = null; for(let i = 0; i < 30; i++) POND.step(1 / 30); const kept = Math.abs(m.heading - h0) < 1e-6;
      POND.stick = 1; for(let i = 0; i < 90; i++) POND.step(1 / 30); POND.stick = 0; return JSON.stringify({kept, turned: Math.abs(Math.atan2(Math.sin(m.heading - POND.yaw), Math.cos(m.heading - POND.yaw))) < 0.3}); })()`));
    expect(cam.kept, 'turning the camera leaves you facing as you were');
    expect(cam.turned, 'moving with the stick turns you to the way the camera looks');

    current = 'emotes';
    const cover = await G(`(() => { SCREEN.close(); SLOTPOP.close?.(); const r = document.getElementById('emoteBtn').getBoundingClientRect(), el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return el?.closest('#emoteBtn') ? 'ok' : (el?.id || el?.className || 'none'); })()`);
    if(cover !== 'ok') console.log('  (covered by: ' + cover + ')');
    await page.waitForTimeout(400);
    await page.click('#emoteBtn'); await page.waitForTimeout(150);
    expect(await G(`document.querySelectorAll('#emotePick [data-emote]').length`) === 4, 'four emotes: happy, sad, angry, suspicious');
    await page.click('[data-emote=happy]'); await page.waitForTimeout(300);
    expect(await G(`!document.getElementById('emoteBubble').hidden && document.getElementById('emoteBubble').textContent === '😄'`), 'a bubble pops up over you with the emoji');
    await page.waitForTimeout(1700);
    expect(await G(`document.getElementById('emoteBubble').hidden`), 'and goes again after a moment');

    current = 'activities';
    await G(`SCREEN.close(); 1`); await page.waitForTimeout(300);
    const xs = JSON.parse(await G(`JSON.stringify([...document.querySelectorAll('.pondbtns .equipbtn, #orderBtn, #inboxBtn')].filter(b => !b.hidden && b.offsetParent).map(b => b.getBoundingClientRect().left).sort((a, b) => a - b))`));
    const gaps = xs.slice(1).map((x, i) => x - xs[i]);
    expect(gaps.length >= 5 && Math.max(...gaps) - Math.min(...gaps) <= 2, 'the buttons along the bottom are evenly spaced ' + gaps.map(Math.round).join(','));
    const act = JSON.parse(await G(`(() => { const r = {}; const s = POND.stones[0], m = POND.me; m.mode = 'land'; S.fishStones = 0; m.x = s.x; m.d = s.d; POND.stepStones(0.016); r.picked = S.fishStones === 1;
      S.fishStones = 2; const M = POND.map(); let at = null; for(let rr = 2; rr < M.rows - 2 && !at; rr++) for(let c = 2; c < M.cols - 2; c++){ const i = rr * M.cols + c; if(M.grid[i] !== 1 || M.block[i]) continue; if([1, 2, 3, 4, 5, 6].every(k => M.grid[(rr + k) * M.cols + c] === 2)){ at = [c, rr]; break; } }
      const p = POND.center(at[0], at[1]), q = POND.center(at[0], at[1] + 1); m.x = p.x; m.d = p.d; POND.yaw = Math.atan2(q.x - p.x, q.d - p.d); r.can = POND.actState() === 'skip';
      POND.startAim(); POND.aim.t = Math.acos(1 - 2 * 0.86) / (Math.PI * 2 * POND.stoneCfg().swing); POND.throwStone(); r.thrown = !!POND.skip && S.fishStones === 1;
      r.follows = !!POND.skipFocus(); for(let i = 0; i < 600 && POND.skip; i++) POND.stepSkip(1 / 60); r.done = !POND.skip; r.best = S.fishSkip?.best; r.skips = S.fishSkip?.skips;
      const B = POND.bench(); m.x = B.x + 4; m.d = B.d; r.sitBtn = POND.actState() === 'sit'; POND.sit(); r.sitting = m.sitting; const xp = S.xp.fishing; POND.sitXpT = 99; POND.sitT = 99; POND.stepBench(0.01); r.xp = S.xp.fishing > xp; r.rested = POND.restBite() < 1;
      POND.stick = 1; POND.move(0.016); POND.stick = 0; r.stood = !m.sitting;
      POND.P().messages.chance = 1; S.fishMsg = null; r.msg = POND.bottleMessage({x: m.x, d: m.d}) && !!S.fishMsg; const T = S.fishMsg, ch = S.inv.chest || 0; r.treasure = POND.castLanded({x: T.x, d: T.d}) && (S.inv.chest || 0) > ch && !S.fishMsg;
      return JSON.stringify(r); })()`));
    expect(act.picked, 'walking over a stone picks it up');
    expect(act.can && act.thrown, 'on the shore facing the water: Skip, then the stone flies');
    expect(act.follows && act.done && act.best > 5 && act.skips >= 2, 'the camera follows it; skips and distance are kept as your best ' + JSON.stringify(act));
    expect(act.sitBtn && act.sitting && act.xp && act.rested && act.stood, 'the bench: sit, a little XP, rested, and moving stands you up');
    expect(act.msg && act.treasure, 'a message in a bottle leads to treasure');
    await page.waitForTimeout(1500);

    current = 'waters';
    await G(`SLOTPOP.close?.(); SCREEN.close(); POND.showWaters(); 1`); await page.waitForTimeout(600);
    expect(await G(`document.querySelectorAll('.wtabs button').length`) === await G('POND.waters().length'), 'a tab for each water');
    const a = await G(`document.getElementById('waterView').toDataURL()`); await page.waitForTimeout(1200);
    expect(a !== await G(`document.getElementById('waterView').toDataURL()`), 'the view turns');
    await G(`POND.pickTab('waters:river'); 1`); await page.waitForTimeout(300);
    expect(await G(`document.querySelector('.wtabs .on').dataset.ptab`) === 'waters:river', 'a tab picks a water');
    await shot('3-waters');
  } catch(e){ failures++; console.log('  FAIL ' + current + ': ' + (e.stack || e.message)); }
  for(const e of errors){ failures++; console.log('  ERROR ' + e); }
  await browser.close();
  console.log(failures ? `${failures} problem(s).` : 'The fishing round works.');
  process.exit(failures ? 1 : 0);
})();
