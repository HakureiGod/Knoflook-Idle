#!/usr/bin/env node
// Boss fish check: builds the game, loads the v0.5 save, then goes water by water (CFG.fishing.waters): catches fill
// the boss bar, BOSS calls the boss fish, landing it pays its reward and opens the next water, where the game runs a
// few seconds without errors. Also: an old save that could already reach a water keeps it. Screenshots go to tests/out/
// (boss-<water>.png).
//
//   node tests/fish-bosses.js            build, then check
//   node tests/fish-bosses.js --no-build check the index.html that is already there
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'index.html'), URL = 'http://knoflook.test/';
const OUT = path.join(__dirname, 'out');
let failures = 0;
function expect(ok, why){ if(!ok){ failures++; console.log('  FAIL: ' + why); } else console.log('  ok: ' + why); }
function hooked(){
  const html = fs.readFileSync(GAME, 'utf8'), at = html.indexOf('// ===== START =====');
  return html.slice(0, at) + 'window.__G = code => eval(code);\n' + html.slice(at);
}
async function open(browser, html, storage){
  const page = await browser.newPage({viewport: {width: 420, height: 860}}), errors = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  page.on('console', m => { if(m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.route(URL + '**', r => r.fulfill({contentType: 'text/html', body: html}));
  await page.addInitScript(s => { if(!sessionStorage.seeded){ sessionStorage.seeded = 1; for(const k in s) localStorage.setItem(k, s[k]); } }, storage);
  await page.goto(URL);
  await page.waitForFunction(() => window.__G, null, {timeout: 15000});
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.__G('SCREEN.message && SCREEN.close()'));
  return {page, errors, G: code => page.evaluate(c => window.__G(c), code)};
}

(async () => {
  if(!process.argv.includes('--no-build')) execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['build.py'], {cwd: ROOT, stdio: 'inherit'});
  fs.mkdirSync(OUT, {recursive: true});
  const html = hooked(), browser = await chromium.launch();
  const save = fs.readFileSync(path.join(__dirname, 'saves', 'v0.5.json'), 'utf8');
  try{
    // An old save that could already go further keeps those waters (fishing xp raised before it loads).
    { const old = JSON.parse(save); old.xp = {...(old.xp || {}), fishing: 1e7}; old.fishDeepest = 400; delete old.saveVersion;
      const {page, errors, G} = await open(browser, html, {'knoflook-idle-v1': JSON.stringify(old)});
      expect(await G("['river', 'cave', 'mountain'].every(id => POND.waterOpen(CFG.fishing.waters.find(w => w.id === id)))"), 'an old save keeps the waters it could already reach');
      expect(await G("!POND.waterOpen(CFG.fishing.waters.find(w => w.id === 'sunken'))"), '…but the new waters wait for their bosses');
      for(const e of errors) expect(false, e); await page.close(); }

    const {page, errors, G} = await open(browser, html, {'knoflook-idle-v1': save});
    await G(`S.shop.fishing = true; S.xp.fishing = 1e9; S.fishDeepest = 400; S.fishBoat = 1; save();`);
    expect(await G("!POND.waterOpen(CFG.fishing.waters.find(w => w.id === 'river'))"), 'a fresh path: the river waits for the lake\'s boss');
    await G("SCREEN.open('fishing')"); await page.waitForTimeout(800);
    const ids = await G("CFG.fishing.waters.map(w => w.id)");
    const gold0 = await G('S.gold');
    for(let i = 0; i < ids.length; i++){
      const id = ids[i];
      if(i > 0){ await G(`POND.travel('${id}'); SCREEN.open('fishing')`); await page.waitForTimeout(1500); }
      expect(await G('POND.waterId()') === id, `at ${id}`);
      // Catch fish here until the bar is full (straight through the catch code, without the fight).
      await G(`for(let n = 0; n < 2000 && FISHBOSS.bar('${id}') < 1; n++){ const k = POND.roll(null); FISHBOSS.fill(k); }`);
      expect(await G(`FISHBOSS.bar('${id}') >= 1`), `${id}: the boss bar fills`);
      await G('FISHBOSS.hud()');
      expect(await G("!!document.querySelector('#pondBossBtn:not([hidden]) [data-fishboss]')"), `${id}: the BOSS button shows (bottom middle)`);
      if(id === 'lake'){ const b = await page.locator('#pondBossBtn').boundingBox(), vw = page.viewportSize().width, row = await page.locator('#baitBtn').boundingBox();
        expect(b && Math.abs(b.x + b.width / 2 - vw / 2) < 3 && b.y + b.height <= row.y + 1, 'lake: BOSS sits in the middle, above the row of buttons ' + JSON.stringify(b)); }
      await page.locator('#pondBossBtn [data-fishboss]').click();   // (tapping it: it used to set off the forest's boss instead)
      const f = await G('!!FISHBOSS.present()');
      expect(f, `${id}: the boss turns up`);
      await page.waitForTimeout(400);
      await page.screenshot({path: path.join(OUT, `boss-${id}.png`)});
      // Land it (the end of a won fight).
      await G(`{ const f = FISHBOSS.present(); POND.line = {state: 'reel', fish: f, from: {x: f.x, d: f.d}, progress: 1}; POND.landed(POND.line); POND.showcase = null; }`);
      expect(await G(`FISHBOSS.beaten('${id}') && FISHBOSS.bar('${id}') === 0 && !FISHBOSS.present()`), `${id}: landed, bar empty`);
      if(i + 1 < ids.length) expect(await G(`POND.waterOpen(CFG.fishing.waters.find(w => w.id === '${ids[i + 1]}'))`), `${ids[i + 1]} opens`);
    }
    expect(await G('S.gold') > gold0, 'bosses pay gold');
    expect(await G("BONUS.from('fish').some(([n]) => n === 'Boss fish')"), 'bosses give a lasting bonus');
    for(const e of errors) expect(false, e);
    await page.close();
  }finally{ await browser.close(); }
  console.log(failures ? `\n${failures} problem(s).` : '\nEvery boss fish works.');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
