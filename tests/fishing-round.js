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

    current = 'boats';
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
