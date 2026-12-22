#!/usr/bin/env node
// Slime pen check: with the Farm's pens bought and slime nets in the Inventory, clears Dungeon floors (catch chance set to
// 1) until a slime is caught, leaves with the bag, and checks the slime is in the pen (not the Inventory), makes gel
// over time, and that Collect, a net and Let go work. Screenshots: tests/out/slime-pen-*.png.
//   node tests/slime-pen.js [--no-build]
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'index.html'), URL = 'http://knoflook.test/', OUT = path.join(__dirname, 'out');
let failures = 0;
const expect = (ok, why) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${why}`); if(!ok) failures++; };

(async () => {
  if(!process.argv.includes('--no-build')) execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['build.py'], {cwd: ROOT, stdio: 'inherit'});
  fs.mkdirSync(OUT, {recursive: true});
  const raw = fs.readFileSync(GAME, 'utf8'), at = raw.indexOf('// ===== START =====');
  // (no hybrids, giant crops, wolves or rain by chance: they'd change what a test counts)
  const html = raw.slice(0, at) + 'window.__G = code => eval(code);\nCFG.farm.cross = CFG.farm.giant.chance = CFG.farm.wolf.chance = CFG.forestWorld.weather.rain.weight = CFG.forestWorld.weather.storm.weight = 0;\n' + raw.slice(at);
  const save = fs.readFileSync(path.join(__dirname, 'saves', 'v0.5.json'), 'utf8');
  const browser = await chromium.launch(), errors = [];
  try{
    const page = await browser.newPage({viewport: {width: 420, height: 860}});
    page.on('pageerror', e => errors.push(e.stack || e.message));
    await page.route(URL + '**', r => r.fulfill({contentType: 'text/html', body: html}));
    await page.addInitScript(s => { if(!sessionStorage.seeded){ sessionStorage.seeded = 1; localStorage.setItem('knoflook-idle-v1', s); } }, save);
    await page.goto(URL);
    await page.waitForFunction(() => window.__G, null, {timeout: 15000});
    await page.waitForTimeout(1000);
    const G = code => page.evaluate(c => window.__G(c), code);
    await G(`SCREEN.message && SCREEN.close(); S.gold = 1e9; for(const st of CFG.stations) S.shop[st.id] = true; for(const s of CFG.shop) S.shop[s.id] = true; S.shop.ranch = true;
      for(const k of Object.keys(S.xp || {})) S.xp[k] = Math.max(S.xp[k], 1e6); S.inv.slimeNet = 3; CFG.slimePen.catchChance = 1; save();`);
    expect(await G('SLIMEPEN.pen().length') === 0, 'an old save starts with an empty pen');
    // Clear floors: knock the enemies out, let the fight notice.
    await G(`SCREEN.open('dungeon'); DUNGEON.enter()`);
    let caught = 0;
    for(let k = 0; k < 6 && !caught; k++){
      await G(`const R = DUNGEON.run; if(R.phase !== 'fight'){ const d = R.doors.find(x => x === 'fight' || x === 'elite') || R.doors[0]; DUNGEON.busy = 0; DUNGEON.go(d); }`);
      await page.waitForTimeout(300);
      await G(`DUNGEON.busy = 0; DGROOM.clock = 1e12; const R = DUNGEON.run; if(R.phase === 'fight'){ R.enemies.forEach(e => e.hp = 0); DUNGEON.decide(R); }`);
      caught = await G('(DUNGEON.run.bag.slimes || []).length');
    }
    expect(caught === 1, `a slime caught on a fight floor (${caught})`);
    expect(await G('S.inv.slimeNet') === 2, 'one net used');
    expect(await G('DUNGEON.run.bag.items.caughtSlime') === 1, 'shown in the bag');
    expect(/caught in a net/.test(await G('DUNGEON.run.log')), 'the room says so');
    await page.screenshot({path: path.join(OUT, 'slime-pen-dungeon.png')});
    await G('DUNGEON.leave(); DUNGEON.home = null; SCREEN.shut()');
    expect(await G('SLIMEPEN.pen().length') === 1, 'leaving puts it in the pen');
    expect(!(await G('S.inv.caughtSlime')), 'not in the Inventory');
    // Time passes: gel.
    await G(`for(const s of SLIMEPEN.pen()) s.clock -= 3600e3; SCREEN.open('farm')`);
    await page.waitForTimeout(800);
    expect(await G('SLIMEPEN.stock()') === await G('CFG.slimePen.cap'), 'an hour later: a full stock of gel');
    expect(await G(`FARMING.herd('slime').length`) === 1, 'the slime walks about in its pen on the Farm');
    await G(`const k = FARMING.areas.findIndex(r => r.pen === 'slime'), a = FARMING.areas[k]; FARMING.select(k, true); FARMING.draw(0.45, 0.2);
      const p = FARMING.proj(a.tx * 16 + 40, a.ty * 16 - 8), c = FARMING.canvas.getBoundingClientRect(), s = c.width / FARMING.W; FARMING.tap(c.left + p.x * s, c.top + p.y * s)`);
    await page.waitForTimeout(400);
    expect(/Slime pen/.test(await G('SLOTPOP.el?.innerText || ""')), "tapping the pen opens the slime pen's window");
    await page.screenshot({path: path.join(OUT, 'slime-pen-farm.png')});
    await page.locator('[data-slimepen="collect"]').click();
    expect(await G('S.inv.slimeGel') === await G('CFG.slimePen.cap'), 'Collect gives the gel');
    await page.waitForTimeout(600);   // (the window opens again after each button)
    await page.locator('[data-slimepen="net"]').click();
    expect(await G('S.inv.slimeNet') === 3, 'a net bought');
    await page.waitForTimeout(600);   // (the window opens again after each button)
    await page.locator('[data-slimepen="free"]').click();
    expect(await G('SLIMEPEN.pen().length') === 0, 'Let go empties the pen');
    expect(await G(`!!CFG.bait.find(b => b.item === 'slimeGel')`), 'gel is bait at the lake');
    // A lost run: the slime is lost too.
    await G(`SCREEN.open('dungeon'); DUNGEON.enter()`);
    await G(`DUNGEON.busy = 0; DGROOM.clock = 1e12; const R = DUNGEON.run; R.room = 'fight'; R.enemies.forEach(e => e.hp = 0); DUNGEON.decide(R);`);
    await G(`const R = DUNGEON.run; R.phase = 'lost'; DUNGEON.leave(); DUNGEON.finish && DUNGEON.run && DUNGEON.finish()`);
    expect(await G('SLIMEPEN.pen().length') === 0, 'a lost bag loses its slimes');
    for(const e of errors) expect(false, e);
  }finally{ await browser.close(); }
  console.log(failures ? `\n${failures} problem(s).` : '\nThe slime pen works.');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
