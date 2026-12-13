#!/usr/bin/env node
// The ascension check: builds the game, loads the v0.5 save deep enough to ascend, ascends and checks:
//   - the rise (a ray of light, everyone floating up), then the page loads again at depth 0
//   - the miner drops in and the Ascension window opens, with the game waiting until it's closed
//   - what's kept (the Workshop's and Surface's levels, the stations open, fishing) and what starts over (Mining,
//     ores, depth)
// Fails on any error the game throws. Screenshots go to tests/out/.
//
//   node tests/ascension.js            build, then check
//   node tests/ascension.js --no-build check the index.html that is already there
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
  const shot = name => page.screenshot({path: path.join(OUT, 'asc-' + name + '.png')});
  try{
    await page.goto(PAGE); await page.waitForFunction(() => window.__G, null, {timeout: 15000}); await page.waitForTimeout(1200);
    await G('SCREEN.message && SCREEN.close()'); await page.waitForTimeout(300);

    current = 'rise';
    await G(`S.depth = Math.max(S.depth, ASC.C().from); S.xp.woodcutting = 5000; S.xp.fishing = 3000; S.xp.mining = 99999; S.fishBoat = 1; S.miners.fishWorker = 2; S.miners.fishWorker_river = 1;
      S.fishLog = {bluegill: {n: 2, kg: 0.3}}; S.inv.fishTicket = 7; S.inv.copper = 50; S.stOpen = {anvil: true}; save()`);
    await G('ASC.open()'); await page.waitForTimeout(500);
    await page.click('[data-ascend]'); await page.waitForTimeout(200); await page.click('[data-ascend]'); await page.waitForTimeout(900);
    expect(await page.$('.ascfx .ascray') && await G("document.body.classList.contains('ascending')"), 'a ray of light, everyone rising');
    await shot('1-rise');

    current = 'arrive';
    await page.waitForEvent('load', {timeout: 10000}); await page.waitForFunction(() => window.__G, null, {timeout: 15000});
    expect(await page.$('.ascfx.white'), 'the page loads again behind white');
    expect(await G('ASC.paused'), 'the game waits');
    await page.waitForFunction(() => window.__G("SCREEN.current") === 'asc', null, {timeout: 5000}).catch(() => {});
    expect(await G("SCREEN.current") === 'asc', 'the miner drops in, then the Ascension window opens');
    await shot('2-window');
    const k = JSON.parse(await G(`JSON.stringify({depth: S.depth, wc: SKILLS.level('woodcutting'), fish: SKILLS.level('fishing'), mining: SKILLS.level('mining'), boat: S.fishBoat,
      log: !!S.fishLog?.bluegill, tickets: S.inv.fishTicket, copper: S.inv.copper || 0, anvil: !!S.stOpen?.anvil, count: S.asc.count, boats: S.miners.fishWorker, riverBoats: S.miners.fishWorker_river})`));
    expect(k.depth === 0 && k.mining === 1 && k.copper === 0 && k.count === 1, 'depth, Mining and ores start over ' + JSON.stringify(k));
    expect(k.wc > 20 && k.fish > 20 && k.boat && k.log && k.tickets === 7 && k.anvil && k.boats === 2 && k.riverBoats === 1, "the Workshop's and Surface's progress is kept " + JSON.stringify(k));
    await G('SCREEN.shut()'); await page.waitForTimeout(700);
    expect(!(await G('ASC.paused')), 'closing the window: the game goes on');
  } catch(e){ failures++; console.log('  FAIL ' + current + ': ' + (e.stack || e.message)); }
  for(const e of errors){ failures++; console.log('  ERROR ' + e); }
  await browser.close();
  console.log(failures ? `${failures} problem(s).` : 'Ascension works.');
  process.exit(failures ? 1 : 0);
})();
