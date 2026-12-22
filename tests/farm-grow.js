#!/usr/bin/env node
// Room to grow (the Farm): buying fields, soil, sprinklers and wider tools, crop rotation and mastery, the neighbours'
// orders, the Farm log, decorations and the free camera. Screenshots: tests/out/grow-*.png.
//   node tests/farm-grow.js [--no-build]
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
    await G(`SCREEN.message && SCREEN.close(); S.gold = 1e7; S.depth = Math.max(S.depth, 700); S.shop.surface = S.shop.farm = S.shop.ranch = true; S.xp.farming = 0; SKILLS.memo = {};
      Object.assign(S.inv, {wheatSeed: 200, carrotSeed: 50, manure: 100, ironBar: 100}); S.farm = {plots: {}}; WORLD.season = () => CFG.forestWorld.seasons.find(s => s.id === 'summer'); save(); SCREEN.open('farm')`);
    await page.waitForTimeout(500);
    const book = async tab => { await G(`FARMBOOK.open('${tab}')`); await page.waitForTimeout(350); };
    const press = async sel => { await page.locator(`.slotpop ${sel}`).last().click(); await page.waitForTimeout(120); };

    // ---- Fields ----
    expect(await G(`FARMING.areas.filter(a => !a.pen).length === 4 && !GROW.open(3) && !GROW.forSale(3)`), 'the fourth field is laid out, locked until its Farming level');
    await G(`S.xp.farming = 1e7`);
    await G(`S.farm.plots['2:0:0'] = {seed: 'wheatSeed', crop: 'wheat', end: Date.now() + 1e6, ms: 1e6}; S.farm.decor = {['0:' + (FARMING.areas[4].ty)]: 'lamp', '0:0': 'bush'}`);
    const penRow = await G(`FARMING.areas[4].ty`), gold0 = await G(`S.gold`);
    await book('fields'); await page.screenshot({path: path.join(OUT, 'grow-fields.png')});
    await press('[data-farmgrow="field|3"]');
    expect(await G(`GROW.open(3) && S.gold === ${gold0} - CFG.farm.areas[3].cost && FARMING.sel === 3`), 'Field 4 bought: paid for, and the camera goes there');
    const down = await G(`FARMING.areas.find(a => a.pen).ty`) - penRow;
    expect(down > 0 && await G(`S.farm.decor['0:' + (${penRow} + ${down})] === 'lamp' && S.farm.decor['0:0'] === 'bush'`), 'the pens move down, and what stood beside them too');
    expect(await G(`!!S.farm.plots['2:0:0'] && !GROW.open(4) && GROW.forSale(4)`), 'growing crops stay; the next field is for sale');
    await G(`GROW.buyField(5)`); expect(await G(`!GROW.open(5) && S.farm.more === 1`), 'fields are bought in order');
    await G(`(() => { const g = S.gold; S.gold = 10; GROW.buyField(4); S.gold = g; })()`); expect(await G(`S.farm.more === 1`), 'not without the gold');

    // ---- Soil, sprinklers ----
    await G(`S.farm.plots = {}; S.farm.last = {}; FARMING.plantAt('0:0:0', 'wheatSeed'); FARMING.plantAt('1:0:0', 'wheatSeed')`);
    const ms0 = await G(`S.farm.plots['0:0:0'].ms`), man = await G(`S.inv.manure`);
    await book('fields'); await press('[data-farmgrow="soil|0"]'); await press('[data-farmgrow="sprinkler|0"]');
    expect(await G(`GROW.soil(0) === 1 && S.inv.manure === ${man} - CFG.farm.soil[0].items.manure`), 'better soil costs gold and manure');
    expect(await G(`S.farm.plots['0:0:0'].water === 1 && !S.farm.plots['1:0:0'].water`), 'a new sprinkler waters what grows beside it, only in its field');
    await G(`S.farm.plots = {}; for(const i of [0, 1, 2]) FARMING.plantAt('0:' + i + ':1', 'wheatSeed')`);
    expect(await G(`S.farm.plots['0:0:1'].water === 1 && S.farm.plots['0:1:1'].water === 1 && !S.farm.plots['0:2:1'].water`), 'one sprinkler waters the first two columns as they are planted');
    expect(await G(`S.farm.plots['0:0:1'].ms`) < ms0 && await G(`FARMING.primeChance({...S.farm.plots['0:0:1'], soil: 1}) > FARMING.primeChance({...S.farm.plots['0:0:1'], soil: 0})`), 'better soil: faster, and more Prime');
    await G(`GROW.buySprinkler(0)`); expect(await G(`S.farm.plots['0:2:1'].water === 1 && !GROW.nextSprinkler(0)`), 'the second one waters the rest');
    await page.waitForTimeout(400); await page.screenshot({path: path.join(OUT, 'grow-sprinklers.png')});

    // ---- Wider tools ----
    const hit = (i, j) => `{a: FARMING.areas[0], i: ${i}, j: ${j}, key: '0:${i}:${j}', ...FARMING.plotAt(FARMING.areas[0], ${i}, ${j})}`;
    expect(await G(`[GROW.reach('hand', ${hit(0, 0)}).length, (S.farm.tools = {hand: 1}, GROW.reach('hand', ${hit(0, 0)}).length), (S.farm.tools.hand = 2, GROW.reach('hand', ${hit(0, 0)}).length), GROW.reach('hand', ${hit(1, 0)}).length].join()`) === '1,2,4,6', 'a scythe does 1 plot, then a column, then the columns beside it');
    await G(`S.farm.tools = {hand: 2, water: 1}; S.farm.sprinklers = {}; S.farm.plots = {}; for(const i of [0, 1, 2]) for(const j of [0, 1]) FARMING.plantAt('0:' + i + ':' + j, 'wheatSeed'); FARMING.tool = 'water'; FARMING.useTool(${hit(1, 0)})`);
    expect(await G(`Object.values(S.farm.plots).filter(p => p.water).length`) === 2, 'the wider watering can waters two plots');
    await G(`for(const p of Object.values(S.farm.plots)) p.end = 0; FARMING.tapPlot(${hit(1, 1)})`);
    expect(await G(`Object.keys(S.farm.plots).length`) === 0, 'one tap with the best scythe harvests the field');

    // ---- Rotation and mastery ----
    expect(await G(`S.farm.grown.wheat === 6 && S.farm.grew['0:1:1'] === 'wheat'`), 'what was harvested is counted');
    await G(`FARMING.plantAt('0:0:0', 'wheatSeed'); FARMING.plantAt('0:1:0', 'carrotSeed')`);
    expect(await G(`!S.farm.plots['0:0:0'].rot && S.farm.plots['0:1:0'].rot === 1`), 'another crop than last time: crop rotation');
    expect(await G(`(() => { const r = Math.random; Math.random = () => 0.999; const p = S.farm.plots['0:1:0'], a = FARMING.crops(p).length, b = FARMING.crops({...p, rot: 0}).length; Math.random = r; return a - b; })()`) === 1, 'it gives one more');
    expect(await G(`(() => { S.farm.grown.wheat = 9; const a = GROW.level('wheat'); GROW.harvested('0:0:0', 'wheat'); return a === 0 && GROW.level('wheat') === 1 && /mastery 1/.test(FARMING.toast.text); })()`), 'mastery goes up at 10 plots');
    expect(await G(`(() => { S.farm.grown.wheat = 500; return GROW.mastered('wheat') && !GROW.nextLevel('wheat'); })()`), 'and is done at 500');

    // ---- Farm orders ----
    await page.waitForFunction(() => window.__G('!FARMING.drops.length'));      // (the crops harvested above are still landing)
    await G(`S.farm.orders = null; FARMORDERS.tick()`);
    expect(await G(`FARMORDERS.data().slots.filter(Boolean).length`) === 1, 'a first order comes at once');
    await G(`FARMORDERS.data().next = Date.now() - 3 * 3600e3; FARMORDERS.tick()`);
    expect(await G(`FARMORDERS.data().slots.every(Boolean) && new Set(S.farm.orders.slots.map(o => o.item)).size === 3 && S.farm.orders.next > Date.now()`), 'after being away they are all full, each asking for something else');
    expect(await G(`Array.from({length: 300}, () => FARMORDERS.make()).every(o => itemOf(o.item) && o.n > 0 && o.gold > 0 && o.item !== 'egg')`), 'orders ask for real things, and no eggs without chickens');
    await G(`S.farm.orders.slots[0] = {who: 'Old Marta', item: 'wheat', n: 5, gold: 77, xp: 3, extra: 'heirloomSeed'}; S.inv.wheat = 4`);
    await book('orders'); expect(await page.locator('.slotpop [data-farmorder="0"]').last().isDisabled(), 'too few: it can\'t be delivered');
    await G(`S.inv.wheat = 9`); await book('orders'); await page.screenshot({path: path.join(OUT, 'grow-orders.png')});
    const g1 = await G(`S.gold`), h1 = await G(`S.inv.heirloomSeed || 0`); await press('[data-farmorder="0"]');
    expect(await G(`S.inv.wheat === 4 && S.gold === ${g1} + 77 && S.inv.heirloomSeed === ${h1} + 1 && S.farm.orders.slots[0] === null`), 'delivered: the crops go, gold and the extra come');
    await press('[data-farmordergo="1"]'); expect(await G(`S.farm.orders.slots[1] === null`), 'one you don\'t want can be skipped');

    // ---- The Farm log ----
    await G(`for(const c of [...CFG.crops, ...CFG.primeCrops]) delete S.found[c.id]; for(const c of CFG.crops.slice(0, 4)) S.found[c.id] = 1`);
    await G(`FARMLOG.claim()`); expect(await G(`FARMLOG.taken()`) === 0, 'no reward before 5 crops');
    await G(`for(const c of CFG.crops.slice(0, 10)) S.found[c.id] = 1`); await book('log'); await page.screenshot({path: path.join(OUT, 'grow-log.png')});
    const speed = await G(`BONUS.of('crops')`); await press('[data-farmlog]'); await press('[data-farmlog]');
    expect(await G(`FARMLOG.taken()`) === 2 && await G(`BONUS.of('crops')`) === speed + 3 && await page.locator('.slotpop [data-farmlog]').last().isDisabled(), 'rewards at 5 and 10 claimed; crops grow faster for good');

    // ---- Decorations ----
    await G(`S.farm.decor = {}`); await book('decor'); await page.screenshot({path: path.join(OUT, 'grow-decor.png')});
    const g2 = await G(`S.gold`); await press('[data-farmdecor="lamp"]'); await page.waitForTimeout(900);
    expect(await page.locator('#farmAll').textContent() === 'Done' && !(await page.locator('#farmStall').isVisible()), 'placing: only a Done button');
    // (a free tile that's on screen, with two more beside it)
    const spot = await G(`(() => { const c = FARMING.canvas.getBoundingClientRect(), s = c.width / FARMING.W, on = (x, y) => { const p = FARMING.proj(x * 16 + 8, y * 16 + 8), X = c.left + p.x * s, Y = c.top + p.y * s; return DECOR.fits(x, y) && document.elementFromPoint(X, Y) === FARMING.canvas ? [X, Y] : null; };
      for(let y = 0; y < FARMING.h / 16; y++) for(let x = 0; x < FARMING.w / 16; x++) if(on(x, y) && on(x + 2, y)) return {key: x + ':' + y, a: on(x, y), b: on(x + 2, y)}; })()`);
    await page.mouse.click(...spot.a); expect(await G(`S.farm.decor['${spot.key}'] === 'lamp' && S.gold === ${g2} - 2500`), 'a tap places a lamp');
    await page.mouse.click(...spot.a); expect(await G(`!S.farm.decor['${spot.key}'] && S.gold === ${g2}`), 'a tap on it takes it away, and the gold comes back');
    await page.mouse.move(...spot.a); await page.mouse.down(); await page.mouse.move(...spot.b, {steps: 8}); await page.mouse.up();
    expect(await G(`Object.keys(S.farm.decor).length`) === 3, 'a swipe places a row');
    expect(await G(`(() => { const a = FARMING.areas[0]; return !DECOR.use({x: a.tx * 16 + 8, y: a.ty * 16 + 8}); })()`), 'not on a field');
    await G(`WORLD.data().time = WORLD.C().day * 0.7`); await page.waitForTimeout(300); await page.screenshot({path: path.join(OUT, 'grow-lamps.png')}); await G(`WORLD.data().time = 60`);
    await page.locator('#farmAll').click(); expect(await G(`DECOR.hand === null && FARMING.free === null`), 'Done: back to the whole farm');

    // ---- The free camera ----
    await G(`FARMING.select(0, true)`);
    const box = await page.locator('#farmCanvas').boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    const under = (x, y) => G(`VIEW3D.unproject(FARMING, ...FARMING.onScreen(${x}, ${y}))`), near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 1.5;
    await page.mouse.move(cx + 20, cy); const w0 = await under(cx + 20, cy);
    for(let k = 0; k < 4; k++) await page.mouse.wheel(0, -100); await page.waitForTimeout(100);
    expect(await G(`FARMING.free.z > 1.3`) && near(w0, await under(cx + 20, cy)), 'the wheel zooms in on what\'s under the mouse');
    await page.locator('#farmAll').click(); await page.waitForTimeout(700); expect(await G(`FARMING.free === null`), 'All goes back');
    const touch = await page.context().newCDPSession(page), send = (type, ...pts) => touch.send('Input.dispatchTouchEvent', {type, touchPoints: pts.map(([x, y], id) => ({x, y, id}))});
    const plots = await G(`JSON.stringify(S.farm.plots)`), t0 = await under(cx, cy);
    await send('touchStart', [cx - 30, cy]); await send('touchStart', [cx - 30, cy], [cx + 30, cy]);
    for(let k = 1; k <= 5; k++) await send('touchMove', [cx - 30 - k * 8, cy + k * 4], [cx + 30 + k * 8, cy + k * 4]);
    await page.waitForTimeout(150);                       // (the last finger movement comes a frame later)
    expect(await G(`FARMING.free.z > 1.8`) && near(t0, await under(cx, cy + 20)), 'two fingers pinch and drag: the ground stays under them');
    await send('touchEnd'); expect(await G(`!FARMING.down && !FARMING.look && FARMING.sel === -1`) && await G(`JSON.stringify(S.farm.plots)`) === plots, 'and it does nothing else');

    // ---- Saved ----
    await G(`save()`); const kept = await G(`JSON.stringify([S.farm.more, S.farm.soil, S.farm.tools, S.farm.grown, S.farm.decor, S.farm.logTaken])`);
    await page.reload(); await page.waitForFunction(() => window.__G); await page.waitForTimeout(800);
    expect(await G(`JSON.stringify([S.farm.more, S.farm.soil, S.farm.tools, S.farm.grown, S.farm.decor, S.farm.logTaken])`) === kept, 'it is all still there after opening the game again');
    for(const e of errors) expect(false, e);
  }finally{ await browser.close(); }
  console.log(failures ? `\n${failures} problem(s).` : '\nRoom to grow on the Farm works.');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
