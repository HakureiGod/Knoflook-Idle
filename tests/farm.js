#!/usr/bin/env node
// Farm check: the plots (seasons, watering, manure, Prime crops, seeds back, a Golden seed), the animal pens on the
// Farm (buying them, animals, feed, petting, happiness, golden goods, manure, winter), the farm meals at Cooking and
// the raid's Well fed. Screenshots: tests/out/farm-*.png.
//   node tests/farm.js [--no-build]
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'index.html'), URL = 'http://knoflook.test/', OUT = path.join(__dirname, 'out');
let failures = 0;
const expect = (ok, why) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${why}`); if(!ok) failures++; };

(async () => {
  if(!process.argv.includes('--no-build')) execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['build.py'], {cwd: ROOT, stdio: 'inherit'});
  fs.mkdirSync(OUT, {recursive: true});
  const raw = fs.readFileSync(GAME, 'utf8'), at = raw.indexOf('// ===== START =====');
  const html = raw.slice(0, at) + 'window.__G = code => eval(code);\n' + raw.slice(at);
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
    // Summer, from here on (the season comes from the date otherwise).
    await G(`SCREEN.message && SCREEN.close(); S.gold = 1e9; S.depth = Math.max(S.depth, 700); S.shop.surface = S.shop.farm = true;
      Object.assign(S.inv, {wheatSeed: 5, carrotSeed: 2, goldenSeed: 1, manure: 1, wheat: 40, carrot: 10, sunflower: 4});
      WORLD.season = () => CFG.forestWorld.seasons.find(s => s.id === 'summer'); save();`);
    await G(`SCREEN.open('farm')`); await page.waitForTimeout(600);
    // A tap on the farm at (x, y) in art pixels.
    const tap = (x, y) => G(`(() => { const c = FARMING.canvas.getBoundingClientRect(), px = c.width / FARMING.w; FARMING.tap(c.left + (${x}) * px, c.top + (${y}) * px); })()`);
    const area = k => G(`FARMING.areas[${k}]`), a0 = await area(0);
    const plot = (i, j) => [a0.tx * 16 + i * 32 + 8, a0.ty * 16 + j * 32 + 8];

    // Seasons
    expect(await G(`FARMING.inSeason('wheat') && !FARMING.inSeason('carrot')`), 'wheat is in season in summer, carrots aren\'t');
    expect(await G(`FARMING.growMs(itemOf('wheatSeed')) < FARMING.growMs({...itemOf('wheatSeed'), crop: 'carrot'})`), 'in season grows faster');
    // Plant, water, manure
    await tap(...plot(0, 0)); await page.waitForTimeout(300);
    await page.locator('[data-plant="0:0:0|wheatSeed"]').click(); await page.waitForTimeout(300);
    expect(await G(`S.farm.plots['0:0:0']?.crop === 'wheat' && S.inv.wheatSeed === 4`), 'a seed planted');
    await tap(...plot(0, 0)); await page.waitForTimeout(300);
    const left = await G(`S.farm.plots['0:0:0'].end - Date.now()`);
    await page.locator('[data-farmcare="0:0:0|water"]').click(); await page.waitForTimeout(500);
    expect(await G(`S.farm.plots['0:0:0'].water && S.farm.plots['0:0:0'].end - Date.now()`) < left * 0.9, 'watering cuts the time left');
    await page.locator('[data-farmcare="0:0:0|manure"]').last().click(); await page.waitForTimeout(300);
    expect(await G(`S.farm.plots['0:0:0'].manure && S.inv.manure === 0`), 'manure used on the plot');
    await page.screenshot({path: path.join(OUT, 'farm-plot.png')});
    await G('SLOTPOP.close()');
    // A Golden seed: a crop in season, all Prime
    await tap(...plot(1, 0)); await page.waitForTimeout(300);
    await page.locator('[data-plant="0:1:0|goldenSeed"]').click(); await page.waitForTimeout(300);
    expect(await G(`FARMING.inSeason(S.farm.plots['0:1:0'].crop)`), 'a Golden seed grows a crop in season');
    // Harvest both (sure Prime chance for the wheat, to see Prime crops come out)
    await G(`CFG.farm.prime.chance = 1; for(const p of Object.values(S.farm.plots)) if(p.end) p.end = Date.now() - 1`);
    const goldCrop = await G(`S.farm.plots['0:1:0'].crop`), before = await G(`S.inv.wheatPrime || 0`);
    await tap(...plot(0, 0)); await tap(...plot(1, 0));
    await page.waitForTimeout(2500);
    expect(await G(`S.inv.wheatPrime || 0`) - before >= 3, 'a manured harvest gives Prime wheat, more of it');
    expect(await G(`S.inv['${goldCrop}Prime'] || 0`) >= 3, `the Golden seed gives Prime ${goldCrop}`);
    expect(await G(`S.farm.plots['0:0:0'].dirty`), 'the plot is left to clear');
    await G(`CFG.farm.prime.chance = 0.03`);

    // The pens: locked until bought on the Farm
    const pen0 = await G(`FARMING.areas.find(r => r.pen === 'chicken')`), penAt = [pen0.tx * 16 + 60, pen0.ty * 16 + 20];
    expect(!(await G('RANCH.owned()')) && !(await G(`CFG.stations.some(s => s.id === 'ranch')`)), 'no Ranch card; the pens start locked');
    await tap(...penAt); await page.waitForTimeout(300);
    await page.locator('[data-ranchunlock]').click(); await page.waitForTimeout(300);
    expect(await G('RANCH.owned()'), 'the pens bought on the Farm');
    await tap(...penAt); await page.waitForTimeout(300);
    await page.locator('[data-ranchbuy="chicken"]').click(); await page.waitForTimeout(500);
    await page.locator('[data-ranchbuy="chicken"]').last().click(); await page.waitForTimeout(500);
    expect(await G('S.ranch.chicken.n') === 2 && await G(`FARMING.herd('chicken').length`) === 2, 'two chickens walking in their pen');
    await page.locator('[data-ranchfeed="chicken|carrot"]').last().click(); await page.waitForTimeout(500);
    expect(await G('S.ranch.chicken.feed') === 'carrot', 'feed picked');
    await page.screenshot({path: path.join(OUT, 'farm-pen.png')});
    await G('SLOTPOP.close()'); await page.waitForTimeout(300);
    // Petting
    const h0 = await G('S.ranch.chicken.happy'), m = await G(`FARMING.herds.chicken[0]`);
    await tap(pen0.tx * 16 + m.x, pen0.ty * 16 + m.y - 3); await page.waitForTimeout(200);
    expect(await G('S.ranch.chicken.happy') > h0 && await G('!RANCH.canPet(S.ranch.chicken)'), 'petting makes them happier (once in a while)');
    // Time passes: eggs, manure, carrots eaten first; favourites make them happier
    await G(`S.ranch.chicken.clock -= 3600e3; RANCH.update()`);
    expect(await G('RANCH.waiting(CFG.ranch.animals[0])') === 12, 'an hour later: the pen is full of eggs (some may be golden)');
    expect(await G('S.inv.carrot') === 0, 'they ate the carrots they were given first');
    await G(`S.ranch.chicken.feed = null; S.ranch.chicken.happy = 50; S.ranch.chicken.goods = {}; S.ranch.chicken.clock -= 3600e3; RANCH.update()`);
    expect(await G('S.ranch.chicken.happy') > 50, 'their favourite (wheat) makes them happier');
    await G(`S.ranch.chicken.happy = 100; CFG.ranch.care.goldenChance = 1; S.ranch.chicken.goods = {}; S.ranch.chicken.clock -= 3600e3; RANCH.update()`);
    expect(await G('S.ranch.chicken.goods.goldenEgg') > 0, 'happy chickens lay golden eggs');
    await G(`CFG.ranch.care.goldenChance = 0.15; S.inv.wheat = 0; S.inv.wheatPrime = 0; S.inv.sunflower = 0; for(const c of CFG.crops) S.inv[c.id] = 0; for(const c of CFG.primeCrops) S.inv[c.id] = 0;
      S.ranch.chicken.goods = {}; S.ranch.chicken.happy = 50; S.ranch.chicken.clock -= 3600e3; RANCH.update()`);
    expect(await G('S.ranch.chicken.happy') < 50 && !(await G('S.ranch.chicken.goods.egg')), 'with no crops they go hungry and lay nothing');
    await G(`S.ranch.chicken.goods = {egg: 3, manure: 1}`); const eggs = await G('S.inv.egg || 0');
    await tap(...penAt); await page.waitForTimeout(300);
    await page.locator('[data-ranchcollect="chicken"]').last().click(); await page.waitForTimeout(300);
    expect(await G('S.ranch.chicken.goods.egg || 0') === 0 && await G('S.inv.egg') === eggs + 3, 'Collect takes what was waiting');
    await G('SLOTPOP.close()');
    // Winter: slow crops, hardy ones not; animals eat more
    await G(`WORLD.season = () => CFG.forestWorld.seasons.find(s => s.id === 'winter')`);
    expect(await G(`FARMING.growMs(itemOf('wheatSeed')) > itemOf('wheatSeed').grow * 1000 * 1.5 && FARMING.growMs(itemOf('cabbageSeed')) < itemOf('cabbageSeed').grow * 1000`), 'winter: wheat is slow, cabbage (hardy) is in season');
    await G(`S.inv.wheat = 10; S.ranch.chicken.goods = {}; S.ranch.chicken.clock = Date.now() - S.ranch.chicken.n * 0 - 1000 * CFG.ranch.animals[0].every / RANCH.speed(S.ranch.chicken) - 10; RANCH.update()`);
    expect(await G('S.inv.wheat') === 10 - 2 * 2 * 1, 'winter: each egg takes two crops');
    await page.waitForTimeout(500);
    await page.screenshot({path: path.join(OUT, 'farm-winter.png')});

    // Farm meals and the raid
    expect(await G(`['bread', 'breakfast', 'prizePie'].every(id => CFG.cooking.find(c => c.id === id)?.inputs && CFG.boss.heal[id] > 0)`), 'farm meals cook from several things and heal');
    expect(await G(`RAID.supplyItems().some(i => i.id === 'breakfast')`), 'a breakfast goes in the supply chest');
    expect(await G(`(() => { S.raid ||= {}; S.raid.fedUntil = Date.now() + 1e5; return RAID.fedOn(); })()`), 'Well fed works');
    for(const e of errors) expect(false, e);
  }finally{ await browser.close(); }
  console.log(failures ? `\n${failures} problem(s).` : '\nThe Farm works.');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
