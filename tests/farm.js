#!/usr/bin/env node
// Farm check (the 3D view: the camera on a field or pen, taps on it): the tools (swipes that plant, water, manure and harvest a field), Replant, the seed stall, the plots (seasons, watering, manure, Prime crops, a Golden seed), the animal pens on the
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
    // Summer, from here on (the season comes from the date otherwise).
    await G(`SCREEN.message && SCREEN.close(); S.gold = 1e9; S.depth = Math.max(S.depth, 700); S.shop.surface = S.shop.farm = true;
      Object.assign(S.inv, {wheatSeed: 5, carrotSeed: 2, goldenSeed: 1, manure: 1, wheat: 40, carrot: 10, sunflower: 4});
      WORLD.season = () => CFG.forestWorld.seasons.find(s => s.id === 'summer'); save();`);
    await G(`SCREEN.open('farm')`); await page.waitForTimeout(600);
    // A tap on the farm at (x, y) on the ground: the camera on that field or pen first (as a first tap there would
    // do), then a tap where that spot is on screen.
    const tap = (x, y) => G(`(() => { const k = FARMING.areaAt({x: ${x}, y: ${y}}); if(k !== FARMING.sel) FARMING.select(k, true); FARMING.draw(0.45, 0.2);
      const p = FARMING.proj(${x}, ${y}), c = FARMING.canvas.getBoundingClientRect(), s = c.width / FARMING.W; FARMING.tap(c.left + p.x * s, c.top + p.y * s); })()`);
    const area = k => G(`FARMING.areas[${k}]`), a0 = await area(0);
    const plot = (i, j) => [a0.tx * 16 + i * 32 + 8, a0.ty * 16 + j * 32 + 8];

    // The camera: the whole farm first; Next / Prev / All; a first tap on a field or pen only moves the camera there
    expect(await G('FARMING.sel') === -1, 'it opens on the whole farm');
    await page.locator('#farmNext').click(); expect(await G('FARMING.sel') === 0, 'Next: the first field');
    await page.locator('#farmPrev').click(); await page.locator('#farmPrev').click(); expect(await G('FARMING.sel') === await G('FARMING.areas.length - 1'), 'Prev wraps round to the last pen');
    await page.locator('#farmAll').click(); expect(await G('FARMING.sel') === -1, 'All: the whole farm');
    await G(`FARMING.camS = null; FARMING.moveCam(0); FARMING.draw(0.45, 0.2)`);
    await G(`(() => { const a = FARMING.areas[1], p = FARMING.proj(a.tx * 16 + 40, a.ty * 16 + 20), c = FARMING.canvas.getBoundingClientRect(), s = c.width / FARMING.W; FARMING.tap(c.left + p.x * s, c.top + p.y * s); })()`);
    expect(await G('FARMING.sel') === 1 && !(await G('SLOTPOP.el')), 'a tap on a field from afar: the camera goes there (no window)');
    await page.waitForTimeout(1200);
    await page.screenshot({path: path.join(OUT, 'farm-field.png')});
    await page.locator('#farmAll').click(); await page.waitForTimeout(1200);
    await page.screenshot({path: path.join(OUT, 'farm-all.png')});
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
    expect(await G(`!S.farm.plots['0:0:0'] && FARMING.state('0:0:0') === 'empty'`), 'the plot is ready for the next seed (no clearing)');

    // The tools: real swipes over the first field (all 6 plots, in one go)
    await G(`FARMING.select(0, true); FARMING.draw(0.45, 0.2)`);
    const at = (i, j) => G(`(() => { const p = FARMING.proj(${a0.tx * 16 + 8} + ${i} * 32, ${a0.ty * 16 + 8} + ${j} * 32), c = FARMING.canvas.getBoundingClientRect(), s = c.width / FARMING.W; return [c.left + p.x * s, c.top + p.y * s]; })()`);
    const swipe = async (steps = 3) => { const path = []; for(const [i, j] of [[0, 0], [1, 0], [2, 0], [2, 1], [1, 1], [0, 1]]) path.push(await at(i, j));
      await page.mouse.move(...path[0]); await page.mouse.down(); for(const [x, y] of path.slice(1)) await page.mouse.move(x, y, {steps}); await page.mouse.up(); };
    const plots = what => G(`Object.values(S.farm.plots).filter(p => ${what}).length`);
    await G(`S.farm.plots = {}; S.farm.last = {}; S.farm.pick = null; S.inv.wheatSeed = 2; S.inv.manure = 4; S.gold = 1000; FARMING.drawBar()`);
    await page.locator('[data-farmtool="seed"]').click(); await page.waitForTimeout(400);
    expect(await page.locator('.stall [data-stallpick]').count() >= 13, 'no seed in hand yet: the seed tool opens the stall, with every seed');
    await page.screenshot({path: path.join(OUT, 'farm-stall.png')});
    await page.locator('[data-stallpick="wheatSeed"]').last().click(); await page.waitForTimeout(400);
    const price = await G(`STALL.cost('wheatSeed', 4)`);
    await swipe(1);
    expect(await plots(`p.crop === 'wheat'`) === 6, 'one swipe plants the whole field');
    expect(await G('S.inv.wheatSeed') === 0 && await G('S.gold') === 1000 - price, 'the 4 seeds it was short of were bought at the stall');
    await page.locator('[data-farmtool="water"]').click(); await swipe();
    expect(await plots('p.water') === 6, 'one swipe waters it');
    await page.locator('[data-farmtool="manure"]').click(); await swipe();
    expect(await plots('p.manure') === 4 && await G('S.inv.manure') === 0, 'manure goes on as many plots as there is');
    await page.locator('[data-farmtool="hand"]').click(); await swipe();
    expect(await plots('true') === 6, 'a harvest swipe leaves growing crops alone');
    await G('for(const p of Object.values(S.farm.plots)) p.end = Date.now() - 1'); await page.waitForTimeout(150);
    await page.screenshot({path: path.join(OUT, 'farm-ripe.png')});
    const wheat = await G('(S.inv.wheat || 0) + (S.inv.wheatPrime || 0)');
    await swipe(); expect(await plots('true') === 0 && await G(`FARMING.words.some(w => w.text === 'Combo 6')`), 'one swipe harvests it all, with a combo of 6');
    expect(await G('FARMING.sel') === 0, 'a swipe over plots doesn\'t move the camera');
    await page.waitForTimeout(1800); expect(await G('(S.inv.wheat || 0) + (S.inv.wheatPrime || 0)') >= wheat + 12, 'the crops are picked up');
    await page.locator('#farmReplant').click(); expect(await plots(`p.crop === 'wheat'`) === 6, 'Replant sows the field again');
    // Not buying as you plant, no seeds: nothing is planted and no gold is spent
    await G(`S.farm.plots = {}; S.farm.autoBuy = false; S.inv.wheatSeed = 0`); const gold = await G('S.gold');
    await page.locator('[data-farmtool="seed"]').click(); await swipe();
    expect(await plots('true') === 0 && await G('S.gold') === gold, 'Buy as you plant off: no seeds, nothing planted');
    await G(`S.farm.autoBuy = true; S.gold = 3`); await swipe();
    expect(await plots('true') === 0 && await G('S.gold') === 3, 'not enough gold: nothing planted');
    // The stall: prices, the special
    await G(`S.gold = 1e6; FARMING.setTool('hand')`);
    expect(await G(`STALL.usual('wheatSeed') < STALL.usual('carrotSeed') && CFG.seeds.every(s => STALL.usual(s.id) >= s.value * BONUS.mult('sell'))`), 'in season is cheaper, and no seed costs less than it sells for');
    for(const [day, kind] of [[1, 'a seed at a discount'], [3, 'Heirloom seeds']]){
      await G(`STALL.day = () => ${day}`);
      expect(await G(`(() => { const T = STALL.special(), n = T.left, had = S.inv[T.id] || 0; if(${day} === 1 && !(T.price <= STALL.usual(T.id))) return false; for(let k = 0; k < n; k++) if(!STALL.buy(T.id, 1, true)) return false;
        return S.inv[T.id] === had + n && STALL.special().left === 0 && (STALL.sells(T.id) || !STALL.buy(T.id, 1, true)); })()`), `the special: ${kind}, only so many a day`);
    }
    expect(await G(`(() => { S.farm.plots = {}; return FARMING.plantAt('0:0:0', 'heirloomSeed') && FARMING.inSeason(S.farm.plots['0:0:0'].crop) && FARMING.crops(S.farm.plots['0:0:0']).length >= 7; })()`), 'an Heirloom seed: a big harvest of a crop in season');
    // Seeds come from nowhere else
    expect(await G(`(() => { const ids = CFG.seeds.map(s => s.id), n = () => ids.reduce((t, id) => t + (S.inv[id] || 0), 0), had = n(), g = S.gold; S.inv.birdNest = 200; openNest(document.body, true); SLOTPOP.close();
      return n() === had && S.gold > g && !CHEST.pool().some(([it]) => it && ids.includes(it.id)); })()`), 'nests give gold and no seeds; chests have none either');
    expect(await G(`CFG.crops.every(c => [0, 1, 2, 3].every(k => CROPART.pic(c, k).width === CROPART.W))`), 'every crop has its 4 stages');
    await G(`S.farm.plots = {}; S.gold = 1e9; Object.assign(S.inv, {wheat: 40, wheatPrime: 0, carrot: 10, birdNest: 0})`);
    await G(`CFG.farm.prime.chance = 0.03`);

    // The pens: locked until bought on the Farm
    const pen0 = await G(`FARMING.areas.find(r => r.pen === 'chicken')`), penAt = [pen0.tx * 16 + 40, pen0.ty * 16 - 8];   // (on its fence: never on an animal)
    expect(!(await G('RANCH.owned()')) && !(await G(`CFG.stations.some(s => s.id === 'ranch')`)), 'no Ranch card; the pens start locked');
    await tap(...penAt); await page.waitForTimeout(300);
    expect(await page.locator('[data-ranchunlock]').isDisabled(), 'the pens need Farming, Cooking and oak beams first');
    await G("S.xp.farming = 1e5; S.xp.cooking = 1e5; S.inv.oakBeam = 45; S.gold = Math.max(S.gold, 2e4); SKILLS.memo = {}");
    await G('SLOTPOP.close()'); await page.waitForTimeout(200); await tap(...penAt); await page.waitForTimeout(300);
    await page.locator('[data-ranchunlock]').click(); await page.waitForTimeout(300);
    expect(await G('RANCH.owned()') && await G('S.inv.oakBeam') === 5, 'the pens bought on the Farm (using 40 oak beams)');
    await tap(...penAt); await page.waitForTimeout(300);
    await page.locator('[data-ranchbuy="chicken"]').click(); await page.waitForTimeout(500);
    await page.locator('[data-ranchbuy="chicken"]').last().click(); await page.waitForTimeout(500);
    expect(await G('S.ranch.chicken.list.length') === 2 && await G(`FARMING.herd('chicken').length`) === 2, 'two chickens walking in their pen');
    await page.locator('[data-ranchfeed="chicken|carrot"]').last().click(); await page.waitForTimeout(500);
    expect(await G('S.ranch.chicken.feed') === 'carrot', 'feed picked');
    await page.screenshot({path: path.join(OUT, 'farm-pen.png')});
    await G('SLOTPOP.close()'); await page.waitForTimeout(300);
    // Petting
    const h0 = await G('RANCH.happy(S.ranch.chicken)');
    await G(`(() => { const a = FARMING.areas.find(r => r.pen === 'chicken'); FARMING.draw(0.45, 0.2); const h = FARMING.hits.find(h => h.id === 'chicken'), c = FARMING.canvas.getBoundingClientRect(), s = c.width / FARMING.W;
      FARMING.tap(c.left + (h.x0 + h.x1) / 2 * s, c.top + (h.y0 + h.y1) / 2 * s); })()`); await page.waitForTimeout(200);
    expect(await G('RANCH.happy(S.ranch.chicken)') > h0 && await G('S.ranch.chicken.list.some(a => !HERD.canPet(a))'), 'petting makes them happier (once in a while)');
    // Time passes: eggs, manure, carrots eaten first; favourites make them happier
    await G(`S.ranch.chicken.clock -= 3600e3; RANCH.update()`);
    expect(await G('RANCH.waiting(CFG.ranch.animals[0])') === 12, 'an hour later: the pen is full of eggs (some may be golden)');
    expect(await G('S.inv.carrot') === 0, 'they ate the carrots they were given first');
    await G(`S.ranch.chicken.feed = null; S.ranch.chicken.list.forEach(a => a.happy = 50); S.ranch.chicken.goods = {}; S.ranch.chicken.clock -= 3600e3; RANCH.update()`);
    expect(await G('RANCH.happy(S.ranch.chicken)') > 50, 'their favourite (wheat) makes them happier');
    await G(`S.ranch.chicken.list.forEach(a => a.happy = 100); CFG.ranch.care.goldenChance = 1; S.ranch.chicken.goods = {}; S.ranch.chicken.clock -= 3600e3; RANCH.update()`);
    expect(await G('S.ranch.chicken.goods.goldenEgg') > 0, 'happy chickens lay golden eggs');
    await G(`CFG.ranch.care.goldenChance = 0.15; S.inv.wheat = 0; S.inv.wheatPrime = 0; S.inv.sunflower = 0; for(const c of CFG.crops) S.inv[c.id] = 0; for(const c of CFG.primeCrops) S.inv[c.id] = 0;
      S.ranch.chicken.goods = {}; S.ranch.chicken.list.forEach(a => a.happy = 50); S.ranch.chicken.clock -= 3600e3; RANCH.update()`);
    expect(await G('RANCH.happy(S.ranch.chicken)') < 50 && !(await G('S.ranch.chicken.goods.egg')), 'with no crops they go hungry and lay nothing');
    await G(`S.ranch.chicken.goods = {egg: 3, manure: 1}`); const eggs = await G('S.inv.egg || 0');
    await tap(...penAt); await page.waitForTimeout(300);
    await page.locator('[data-ranchcollect="chicken"]').last().click(); await page.waitForTimeout(300);
    expect(await G('S.ranch.chicken.goods.egg || 0') === 0 && await G('S.inv.egg') === eggs + 3, 'Collect takes what was waiting');
    await G('SLOTPOP.close()');
    // Winter: slow crops, hardy ones not; animals eat more
    await G(`WORLD.season = () => CFG.forestWorld.seasons.find(s => s.id === 'winter')`);
    expect(await G(`FARMING.growMs(itemOf('wheatSeed')) > itemOf('wheatSeed').grow * 1000 * 1.5 && FARMING.growMs(itemOf('cabbageSeed')) < itemOf('cabbageSeed').grow * 1000`), 'winter: wheat is slow, cabbage (hardy) is in season');
    await G(`S.inv.wheat = 10; S.ranch.chicken.goods = {}; S.ranch.chicken.clock = Date.now() - 0 - 1000 * CFG.ranch.animals[0].every / RANCH.speed(S.ranch.chicken) - 10; RANCH.update()`);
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
