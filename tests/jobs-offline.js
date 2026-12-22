#!/usr/bin/env node
// Workers on the Farm and the boats (JOBCREW: food, Feed, planting the picked seed, watering, harvesting later on,
// boats needing fed Workers, their own Workers tabs, the Surface tab's blip), the isometric Farm view, the offline
// loot stash (OFFLOOT: slow offline pace, the cap, Welcome back only when full, its side button and blip, Collect),
// the Inbox without treasure maps and goals, and the Collection's tabs. Screenshots: tests/out/jobs-*.png.
//   node tests/jobs-offline.js [--no-build]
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
    await page.waitForTimeout(800);
    const G = code => page.evaluate(c => window.__G(c), code);
    await G(`SCREEN.message && SCREEN.close(); S.gold = 1e9; S.depth = Math.max(S.depth, 700); S.shop.surface = S.shop.farm = S.shop.fishing = true;
      Object.assign(S.inv, {wheatSeed: 6, cookedFish: 30}); WORLD.season = () => CFG.forestWorld.seasons.find(s => s.id === 'summer'); S.offLoot = null; save(); render();`);

    // ---- Farm Workers ----
    expect(await G(`CREWWIN.jobs().includes('farm') && CREWWIN.jobs().includes('fish')`), 'the Workers screen has Farm and Fishing tabs');
    expect(await G(`CREWWIN.cap('farm') >= 1`), 'the Farm has room for a Worker');
    const moved = await G(`(() => { const w = ROSTER.list('mine')[0]; CREWWIN.move(w.id, 'farm'); return ROSTER.list('farm').length; })()`);
    expect(moved === 1, 'a Worker moves from the mine to the Farm');
    expect(await G(`JOBCREW.food(ROSTER.list('farm')[0]) === 0 && JOBCREW.farmJob() !== undefined && (JOBCREW.tick(30), Object.keys(FARMING.plots()).length === 0)`), 'hungry, they do nothing');
    await G(`JOBCREW.feed(ROSTER.list('farm')[0]); JOBCREW.setSeed('wheatSeed', 0)`);
    expect(await G(`JOBCREW.food(ROSTER.list('farm')[0]) > 0 && S.inv.cookedFish < 30`), 'Feed: cooked food fills their food meter');
    await G(`for(let k = 0; k < 60; k++) JOBCREW.tick(1)`);
    const plots = await G(`JSON.stringify(Object.values(FARMING.plots()))`);
    expect(plots.includes('wheatSeed'), 'fed, they plant the picked seed');
    expect(plots.includes('"water":1'), 'and water what grows');
    expect(await G(`(() => { const w = ROSTER.list('farm')[0], f = w.food; JOBCREW.tick(60); return w.food < f; })()`), 'their food runs down while they work');
    // ripe: the Surface tab's blip; no harvesting before the level, then harvesting
    await G(`for(const k in FARMING.plots()) if(FARMING.plots()[k].seed) FARMING.plots()[k].end = 0; render()`);
    expect(await G(`JOBCREW.cropReady() && document.querySelector('.tabs [data-t="out"]').classList.contains('blip')`), 'a ripe crop: the Surface tab has a red blip');
    expect(await G(`(() => { S.xp.farming = 0; for(let k = 0; k < 20; k++) JOBCREW.tick(1); return Object.keys(FARMING.plots()).some(k => FARMING.state(k) === 'ready'); })()`), 'below the harvest level they leave ripe crops');
    const wheat = await G(`S.inv.wheat || 0`);
    await G(`S.xp.farming = 1e7; for(let k = 0; k < 30; k++) JOBCREW.tick(1)`);
    expect(await G(`S.inv.wheat || 0`) > wheat, 'from the harvest level on they harvest too (crops straight to you)');

    // ---- A crop per field, manure, the pens, walking about, the pantry, time away ----
    const reset = `S.farm.plots = {}; S.farm.workAt = Date.now(); JOBCREW.walks.clear();`;
    await G(`${reset} S.gold = 1e6; FARMING.layout(); JOBCREW.setSeed('wheatSeed', 0); JOBCREW.setSeed('carrotSeed', 1); JOBCREW.setSeed('', 2); S.inv.manure = 3; S.inv.wheat = S.inv.carrot = 0; ROSTER.list('farm')[0].food = 100;
      for(let k = 0; k < 40 * 4; k++) JOBCREW.tick(1)`);
    expect(await G(`['0:wheat', '1:carrot'].every(v => { const [k, c] = v.split(':'), L = Object.keys(S.farm.plots).filter(p => p[0] === k); return L.length === 6 && L.every(p => S.farm.plots[p].crop === c); }) && !Object.keys(S.farm.plots).some(p => p[0] === '2')`), 'each field gets its own crop, and "Nothing" stays empty');
    expect(await G(`S.inv.manure === 0 && Object.values(S.farm.plots).filter(p => p.manure).length === 3`), 'they use manure');
    expect(await G(`(() => { const f = S.farm.fields; delete S.farm.fields; S.farm.seed = 'cornSeed'; const r = JOBCREW.seed(1) === 'cornSeed'; S.farm.fields = f; S.farm.seed = null; return r; })()`), 'an older save: the one seed counts for every field');
    await G(`S.shop.ranch = true; S.ranch.chicken = {n: 2, clock: Date.now(), goods: {egg: 12}, happy: 60}; S.inv.egg = 0; for(let k = 0; k < 12; k++) JOBCREW.tick(1)`);
    expect(await G(`S.inv.egg === 12 && RANCH.ready('chicken') === 0`), 'they empty a full pen');
    await G(`S.ranch.chicken.goods = {egg: 12}; JOBCREW.toggle('pens'); for(let k = 0; k < 12; k++) JOBCREW.tick(1)`);
    expect(await G(`RANCH.ready('chicken') === 12`), 'turned off, they leave the pens alone');
    expect(await G(`(() => { const n = RANCH.collectAll(); return n === 12 && RANCH.readyAll() === 0; })()`), 'Collect empties every pen');
    await G(`JOBCREW.toggle('pens'); S.inv.wheat = 30; S.inv.corn = 0; for(const c of CFG.crops) if(c.id !== 'wheat') S.inv[c.id] = 0; S.farm.keep = {wheat: 25}; S.ranch.chicken = {n: 2, clock: Date.now() - 4 * 3600e3, goods: {}, happy: 60}; RANCH.update()`);
    expect(await G(`S.inv.wheat === 25 && !RANCH.nextFood(CFG.ranch.animals[0], S.ranch.chicken)`), 'Keep some back: the animals leave those alone');
    await G(`RANCH.pen('chicken').list.length = 0; S.farm.keep = {}; ${reset} SCREEN.open('farm')`); await page.waitForTimeout(400);
    const from = await G(`(() => { const w = ROSTER.list('farm')[0]; w.farmT = 0; JOBCREW.tick(0.05); JOBCREW.tick(0.05); const W = JOBCREW.walks.get(w.id); return !!W.job && W.moving && Object.keys(S.farm.plots).length === 0; })()`);
    expect(from, 'on the Farm they walk to the plot first');
    await G(`for(let k = 0; k < 200; k++) JOBCREW.tick(0.05)`);
    expect(await G(`Object.keys(S.farm.plots).length > 0`), 'and plant when they get there');
    await G(`SCREEN.close(); S.farm.pantry = 0; S.inv.cookedFish = 400; JOBCREW.stock()`);
    expect(await G(`JOBCREW.pantry() === CFG.jobCrew.food.pantry && S.inv.cookedFish < 400`), 'the pantry fills up with cooked food');
    expect(await G(`(() => { const w = ROSTER.list('farm')[0]; w.food = 0; JOBCREW.tick(0.01); return w.food > 99 && JOBCREW.pantry() === CFG.jobCrew.food.pantry - 100; })()`), 'a hungry Worker eats from it');
    // The game closed for a night.
    await G(`${reset} S.inv.wheat = S.inv.carrot = 0; S.inv.wheatSeed = 0; S.farm.report = 0; S.farm.workAt = Date.now() - 9 * 3600e3`);
    const night = await G(`(() => { const T = Date.now(); JOBCREW.catchUp(); return {ms: Date.now() - T, wheat: S.inv.wheat, carrot: S.inv.carrot, plots: Object.keys(S.farm.plots).length, pantry: JOBCREW.pantry(), at: FARMING.at, quiet: OFFLINE.quiet}; })()`);
    expect(night.wheat > 30 && night.carrot > 30 && night.plots >= 10, `after a night away, crops are harvested and replanted (${night.wheat} wheat, ${night.carrot} carrots, ${night.plots} plots)`);
    expect(night.pantry < 1900 && night.at === null && !night.quiet, 'they ate from the pantry meanwhile');
    expect(night.ms < 1000, 'catching up is quick');
    const again = await G(`S.inv.wheat`); await G(`JOBCREW.catchUp()`);
    expect(await G(`S.inv.wheat`) === again, 'and only once');
    await G(`S.farm.pantry = 0; ROSTER.list('farm')[0].food = 0; ${reset} S.farm.workAt = Date.now() - 9 * 3600e3; JOBCREW.catchUp()`);
    expect(await G(`Object.keys(S.farm.plots).length === 0`), 'with no food they do nothing while away');

    // ---- Fishing Workers: a boat needs one, fed ----
    await G(`S.miners.fishWorker = 2; S.fishWater = 'lake'; render()`);
    expect(await G(`POND.crew()`) === 0, 'boats with nobody fed in them stay moored');
    await G(`(() => { const w = ROSTER.list('mine')[0]; CREWWIN.move(w.id, 'fish'); JOBCREW.feed(ROSTER.list('fish')[0]); })()`);
    expect(await G(`POND.crew()`) === 1, 'one fed Fishing Worker: one boat goes out');
    expect(await G(`CREWWIN.cap('fish') === 2`), 'Fishing has room for one Worker a boat');

    // ---- Workers screen tabs ----
    await G(`CREWWIN.filter = 'farm'; WORKERINFO.open()`); await page.waitForTimeout(300);
    expect(await G(`!!document.querySelector('[data-cwfilter="farm"]') && !!document.querySelector('[data-jcfield="0"]')`), 'the Farm tab: its Workers and a crop for each field');
    await page.screenshot({path: path.join(OUT, 'jobs-workers.png')});
    await G(`document.querySelector('[data-cwdetail]').click()`); await page.waitForTimeout(200);
    expect(await G(`!!document.querySelector('[data-cwfeed]') && /Food/.test(document.querySelector('.wwin').textContent)`), 'a Farm Worker\'s window: food meter and Feed');
    await G(`SLOTPOP.close(); SCREEN.close()`);

    // ---- The Farm is isometric ----
    await G(`SCREEN.open('farm')`); await page.waitForTimeout(600);
    expect(await G(`Math.abs(FARMING.camYaw - Math.PI / 4) < 1e-6`), 'the Farm view is turned isometric');
    expect(await G(`(() => { const p = FARMING.proj(100, 100), q = VIEW3D.unproject(FARMING, p.x, p.y); return Math.abs(q.x - 100) < 0.5 && Math.abs(q.y - 100) < 0.5; })()`), 'a tap finds the right spot on the turned ground');
    await page.screenshot({path: path.join(OUT, 'jobs-farm-iso.png')});
    await G(`FARM.hide()`);

    // ---- Offline loot stash ----
    await G(`for(let k = 0; k < 6; k++) ROSTER.make('mine')`);
    const before = await G(`JSON.stringify({gold: S.gold, coal: S.inv.coal || 0})`);
    await G(`SCREEN.close(); OFFLINE.remember(); OFFLINE.catchUp(3 * 3600)`);
    const after = await G(`JSON.stringify({gold: S.gold, coal: S.inv.coal || 0})`);
    expect(before === after, 'loot dug while away goes into the stash, not straight to you');
    expect(await G(`S.offLoot.secs === 3 * 3600 && OFFLOOT.any()`), 'the stash fills up');
    expect(await G(`$('screen').hidden || !/Welcome back/.test($('screen').textContent)`), 'not full: no Welcome back window');
    expect(await G(`$('lootBtn').classList.contains('blip')`), 'the Offline loot button has a red blip');
    expect(await G(`Math.abs(OFFLOOT.speed() - CFG.offline.speed / 100) < 1e-9 && CFG.offline.speed === 0.6`), 'offline goes at 0.6% of playing');
    expect(await G(`(() => { const s = ASC.level; ASC.level = id => id === 'nightShift' ? 2 : id === 'away' ? 1 : 0; const r = OFFLOOT.speed() > 0.006 && OFFLOOT.cap() > CFG.offline.maxHours * 3600; ASC.level = s; return r; })()`), 'ascension perks make it faster and the stash bigger');
    await G(`OFFLINE.remember(); OFFLINE.catchUp(10 * 3600)`); await page.waitForTimeout(300);
    expect(await G(`OFFLOOT.full() && /Welcome back/.test(document.body.textContent) && !!document.querySelector('[data-offcollect]')`), 'full: Welcome back shows the stash');
    await page.screenshot({path: path.join(OUT, 'jobs-offline-full.png')});
    // (real taps, not .click(): a window that closes on the way down never gets the tap)
    const g0 = await G(`S.gold`), tapOn = async sel => { const b = await page.locator(sel).first().boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
    await page.waitForFunction(() => window.__G('performance.now() > welcomeEnd && !$("screen").classList.contains("growing")'), null, {timeout: 60000});
    await tapOn('#screen .away .awayline'); await page.waitForTimeout(700);
    expect(await G(`!$('screen').hidden && OFFLOOT.any()`), 'a tap on the list leaves the window open');
    await tapOn('[data-offcollect]'); await page.waitForTimeout(100);
    expect(await G(`S.gold`) >= g0 && await G(`!OFFLOOT.any() && S.offLoot.secs === 0 && !$('lootBtn').classList.contains('blip')`), 'Collect: the loot is yours and the stash is empty');
    await G(`S.offLoot = {secs: 60, gold: 500, items: Object.fromEntries(ITEMS().slice(0, 60).map(o => [o.id, 1]))}; S.gold = 0; OFFLOOT.open()`); await page.waitForTimeout(900);
    await tapOn('[data-offcollect]'); await page.waitForTimeout(100);
    expect(await G(`S.gold >= 500 && !OFFLOOT.any() && $('screen').hidden`), 'Collect works from the side menu\'s window too, in view under a long list');
    await G(`S.offLoot = {secs: OFFLOOT.cap(), gold: 500, items: {}}; OFFLOOT.welcome()`); await page.waitForTimeout(3000);
    await tapOn('#screenClose'); await page.waitForTimeout(900);
    expect(await G(`$('screen').hidden && !SCREEN.message && OFFLOOT.any()`), 'the X closes Welcome back and keeps the loot');
    await G(`S.offLoot = null`);

    // ---- Inbox and Collection ----
    await G(`S.inv.treasureMap = 2; S.inv.chest = 0; S.inv.nightCrate = 0; S.inv.geode = 0; S.inv.birdNest = 0; S.msPending = []; INBOX.open()`); await page.waitForTimeout(200);
    expect(await G(`!document.querySelector('#screen [data-usemap]') && !document.querySelector('#screen [data-inboxgo="goals"]')`), 'the Inbox has no treasure maps or goals');
    expect(await G(`(INBOX.render(), !$('inboxBtn').classList.contains('blip'))`), 'treasure maps don\'t blip the Inbox');
    await G(`SCREEN.close(); COLLECTION.open()`); await page.waitForTimeout(200);
    expect(await G(`document.querySelectorAll('[data-coltab]').length === CFG.collection.sets.length && document.querySelectorAll('.colset').length === 1`), 'the Collection: a tab for every set, one set at a time');
    await G(`document.querySelector('[data-coltab="fish"]').click()`);
    expect(await G(`/Fish/.test(document.querySelector('.colset .colhead').textContent)`), 'a tab shows its set');
    await page.screenshot({path: path.join(OUT, 'jobs-collection.png')});
    for(const e of errors) expect(false, e);
  }finally{ await browser.close(); }
  console.log(failures ? `\n${failures} problem(s).` : '\nFarm and boat Workers, the offline stash, the Inbox and the Collection work.');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
