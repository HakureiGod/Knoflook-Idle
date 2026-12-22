#!/usr/bin/env node
// New crops (the Farm): hybrids from two crops side by side, trees that fruit again and giant crops.
// Screenshots: tests/out/crops-*.png.
//   node tests/farm-crops.js [--no-build]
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
    await G(`SCREEN.message && SCREEN.close(); S.gold = 1e7; S.depth = Math.max(S.depth, 700); S.shop.surface = S.shop.farm = S.shop.ranch = true; S.xp.farming = 1e7; SKILLS.memo = {};
      Object.assign(S.inv, {potatoSeed: 20, tomatoSeed: 20, appleSapling: 5, wheatSeed: 20, goldenSeed: 5, manure: 10}); S.farm = {plots: {}}; WORLD.season = () => CFG.forestWorld.seasons.find(s => s.id === 'summer'); save(); SCREEN.open('farm')`);
    await page.waitForTimeout(500);
    const hit = key => { const [k, i, j] = key.split(':'); return `{a: FARMING.areas[${k}], i: ${i}, j: ${j}, key: '${key}', ...FARMING.plotAt(FARMING.areas[${k}], ${i}, ${j})}`; };
    const harvest = async key => { await G(`S.farm.plots['${key}'].end = 0; FARMING.harvest(${hit(key)})`); await page.waitForTimeout(200);
      for(let n = 0; n < 40 && await G(`FARMING.drops.length`); n++) await page.waitForTimeout(100); };
    const text = () => page.locator('.slotpop').last().innerText();
    const shot = name => page.screenshot({path: path.join(OUT, `crops-${name}.png`)});

    // ---- Hybrids ----
    await G(`for(const c of CFG.crops) if(c.mix) delete S.found[c.id]; CFG.farm.cross = 1; CFG.farm.giant.chance = 0; FARMING.select(0, true)`);
    expect(await G(`!STALL.sells('pomatoSeed') && STALL.sells('potatoSeed') && !CROSS.seeds().some(s => s.id === 'pomatoSeed')`), "a hybrid you haven't found isn't for sale, or for Workers to plant");
    expect(await G(`CFG.crops.filter(c => c.mix).every(c => c.mix.every(id => itemOf(id)) && CFG.seeds.some(s => s.crop === c.id) && itemOf(c.id + 'Prime'))`), 'every hybrid has its parents, its seeds and a Prime one');
    await G(`FARMING.plantAt('0:0:0', 'potatoSeed'); FARMING.plantAt('0:2:1', 'tomatoSeed'); FARMING.plantAt('0:1:0', 'tomatoSeed')`);
    expect(await G(`S.farm.plots['0:0:0'].crop === 'potato' && S.farm.plots['0:2:1'].crop === 'tomato'`), 'a crop with no partner beside it stays itself');
    expect(await G(`S.farm.plots['0:1:0'].crop === 'pomato' && S.farm.plots['0:1:0'].seed === 'tomatoSeed'`), 'a tomato planted beside a potato comes up as a hybrid');
    await G(`FARMING.tapPlot(${hit('0:1:0')})`); await page.waitForTimeout(300);
    expect(/\?\?\?/.test(await text()) && !/pomato/i.test(await text()), "its window doesn't give away what it is");
    await G(`SLOTPOP.close()`);
    const had = await G(`(S.inv.pomato || 0) + (S.inv.pomatoPrime || 0)`); await harvest('0:1:0');
    expect(await G(`(S.inv.pomato || 0) + (S.inv.pomatoPrime || 0)`) > had && await G(`!!S.found.pomato && !S.farm.plots['0:1:0']`), 'harvested: you have it, and it is known');
    expect(await G(`STALL.sells('pomatoSeed') && !STALL.sells('starMelonSeed')`), 'now the stall sells its seeds (and not those of others)');
    await G(`STALL.open()`); await page.waitForTimeout(300);
    expect(/pomato/i.test(await text()) && !/star melon/i.test(await text()), 'and it is in the stall window');
    await G(`SLOTPOP.close(); S.inv.pomatoSeed = 0; S.farm.autoBuy = true`); const gold = await G(`S.gold`);
    expect(await G(`FARMING.plantAt('0:0:1', 'pomatoSeed') && S.farm.plots['0:0:1'].crop === 'pomato' && S.gold < ${gold}`), 'its seed can be bought and grown again');
    await G(`S.farm.plots = {}; FARMING.plantAt('0:0:0', 'potatoSeed')`);
    expect(await G(`Array.from({length: 40}, () => CROSS.roll('0:1:0', itemOf('goldenSeed')) || CROSS.roll('0:1:0', itemOf('appleSapling'))).every(c => !c)`), "golden seeds and trees don't cross");
    await G(`CFG.farm.cross = 0; S.farm.plots = {}`);
    expect(await G(`Array.from({length: 60}, () => (S.farm.plots = {}, FARMING.plantAt('0:0:0', 'goldenSeed'), S.inv.goldenSeed = 5, itemOf(S.farm.plots['0:0:0'].crop))).every(c => !c.mix)`), 'golden seeds never give a hybrid away');
    expect(await G(`CFG.primeCrops.length === CFG.crops.length && FARMLOG.list().length >= 38`), 'the Farm log has room for them');
    await G(`S.found.pumpkin = S.found.carrot = 1; delete S.found.candyCorn; FARMBOOK.open('log')`); await page.waitForTimeout(300);
    expect(/pumpkin next to carrot/i.test(await text()) && /not found yet/i.test(await text()), 'the log hints at a hybrid once you know both its parents');
    await shot('log'); await G(`SLOTPOP.close(); S.farm.plots = {}`);

    expect(await G(`(() => { const [d, x] = [S.depth, S.xp.mining]; S.depth = 5000; S.xp.mining = 1e9; SKILLS.memo = {}; const n = CHEST.pool().filter(([it]) => it?.mix).length; S.depth = d; S.xp.mining = x; SKILLS.memo = {}; return n; })()`) === 0, 'chests never hold one');

    // ---- Trees ----
    await G(`FARMING.select(1, true); FARMING.plantAt('1:0:0', 'appleSapling')`); const first = await G(`S.farm.plots['1:0:0'].ms`);
    await G(`Object.assign(S.farm.plots['1:0:0'], {water: 1, manure: 1})`); const apples = await G(`(S.inv.apple || 0) + (S.inv.applePrime || 0)`); await harvest('1:0:0');
    expect(await G(`(S.inv.apple || 0) + (S.inv.applePrime || 0)`) > apples, 'a tree gives its fruit');
    expect(await G(`(p => p?.crop === 'apple' && p.ms < ${first} && !p.water && !p.manure && FARMING.state('1:0:0') === 'growing')(S.farm.plots['1:0:0'])`), 'then it stays and grows the next, a bit sooner, to be watered anew');
    await harvest('1:0:0'); expect(await G(`S.farm.plots['1:0:0'].again === 2`), 'and again');
    await G(`S.farm.plots['1:0:0'].end = 0; FARMING.autoHarvest(${hit('1:0:0')})`);
    expect(await G(`S.farm.plots['1:0:0']?.again === 3`), 'also when a Farm Worker picks it');
    await G(`FARMING.tapPlot(${hit('1:0:0')})`); await page.waitForTimeout(300); await shot('tree');
    const dig = page.locator('.slotpop [data-farmcare="1:0:0|dig"]').last();
    await dig.click(); await page.waitForTimeout(200); expect(await G(`!!S.farm.plots['1:0:0']`), 'Dig up asks once more first');
    await dig.click(); await page.waitForTimeout(200); expect(await G(`!S.farm.plots['1:0:0']`), 'then the tree is gone');

    // ---- Giants ----
    const fill = (f, crop, seed) => G(`for(const key of GIANT.keys(${f})) S.farm.plots[key] = {seed: '${seed}', crop: '${crop}', ms: 1000, end: Date.now() - 1000}`);
    await G(`S.farm.plots = {}; FARMING.select(2, true)`); await fill(2, 'pumpkin', 'pumpkinSeed');
    await G(`S.farm.giantTried = {}; GIANT.tick(); CFG.farm.giant.chance = 1; GIANT.tick()`);
    expect(await G(`!GIANT.at(2)`), 'a field that is all ripe tries once, not every second');
    await G(`S.farm.giantTried = {}; delete S.farm.plots['2:0:0']; GIANT.tick()`); expect(await G(`!GIANT.at(2)`), 'not while a plot is empty');
    await fill(2, 'apple', 'appleSapling'); await G(`GIANT.tick()`); expect(await G(`!GIANT.at(2)`), 'trees never merge');
    await fill(2, 'pumpkin', 'pumpkinSeed'); await G(`GIANT.tick()`); await page.waitForTimeout(300);
    expect(await G(`GIANT.at(2)?.crop === 'pumpkin' && !Object.keys(S.farm.plots).length`), 'a field all ripe with pumpkins merges into a giant one');
    expect(await G(`FARMING.state('2:1:1') === 'giant' && !FARMING.plantAt('2:1:1', 'wheatSeed')`), 'nothing else can be planted there'); await shot('giant');
    const pumpkins = () => G(`(S.inv.pumpkin || 0) + (S.inv.pumpkinPrime || 0)`), before = await pumpkins(), inside = await G(`Object.values(GIANT.at(2).goods).reduce((a, b) => a + b, 0)`);
    await G(`save()`); await page.reload(); await page.waitForFunction(() => window.__G); await page.waitForTimeout(800);
    expect(await G(`GIANT.at(2)?.hits === CFG.farm.giant.hits`), 'it is still there after opening the game again');
    await G(`SCREEN.message && SCREEN.close(); CFG.farm.giant.chance = CFG.farm.cross = 0; SCREEN.open('farm'); FARMING.select(2, true)`); await page.waitForTimeout(900);
    const spot = await G(`(() => { const c = FARMING.canvas.getBoundingClientRect(), z = c.width / FARMING.W, b = FARMING.giantBox; return [c.left + (b.x0 + b.x1) / 2 * z, c.top + (b.y0 + b.y1) / 2 * z]; })()`);
    await page.mouse.click(...spot); await page.waitForTimeout(150);
    expect(await G(`GIANT.at(2)?.hits < CFG.farm.giant.hits`), 'a tap chops at it');
    const mastery = await G(`S.farm.grown?.pumpkin || 0`), xp = await G(`S.xp.farming`);
    for(let n = 0; n < 14 && await G(`!!GIANT.at(2)`); n++){ await page.mouse.click(...spot); await page.waitForTimeout(90); }
    await page.waitForTimeout(1500);
    expect(await G(`!GIANT.at(2) && FARMING.state('2:0:0') === 'empty'`), 'enough chops and the field is free again');
    expect(await pumpkins() === before + inside, `all it held is yours (${inside} pumpkins)`);
    expect(await G(`S.farm.grown.pumpkin === ${mastery} + 6 && S.xp.farming > ${xp} && S.farm.giantCount.pumpkin === 1`), 'with the mastery and xp of the whole field');
    for(const e of errors) expect(false, e);
  }finally{ await browser.close(); }
  console.log(failures ? `\n${failures} problem(s).` : '\nThe Farm\'s new crops work.');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
