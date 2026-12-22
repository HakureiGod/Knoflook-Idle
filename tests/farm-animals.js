#!/usr/bin/env node
// The Farm's animals one by one: an old save's herds become named animals, petting (tap and swipe), stars, breeding
// (color mixes, quality, resting, growing up), names, a new home, the colors in the Farm log, and the farm dog (herding,
// bringing goods, also while away). Screenshots: tests/out/animals-*.png.
//   node tests/farm-animals.js [--no-build]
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
    // ---- An old save's pens: only how many and one happiness ----
    await G(`WORLD.data().time = 60; S.ranch = {chicken: {n: 4, clock: Date.now(), goods: {egg: 2}, happy: 80, pet: 5}, cow: {n: 1, clock: Date.now(), goods: {}, happy: 40}}; save()`);
    expect(await G(`(() => { const P = RANCH.pen('chicken'), L = P.list; return L.length === 4 && L.every(a => a.name && a.happy === 80 && a.pet === 5 && a.stars === 1 && RANCH.animal('chicken').colors.some(c => c.id === a.color && c.odds)) && new Set(L.map(a => a.name)).size === 4 && P.n === undefined && P.goods.egg === 2; })()`), 'an old save: four chickens, each with its own name and color, as happy as before, their eggs still there');
    expect(await G(`RANCH.pen('sheep').list.length === 0 && RANCH.pen('cow').list[0].happy === 40`), 'the other pens too');
    // (from here: known colors)
    await G(`const L = RANCH.pen('chicken').list; L.length = 0; for(const c of ['white', 'black', 'brown']) L.push(HERD.make('chicken', {color: c, happy: 60})); S.farm.colors = {'chicken:white': 1, 'chicken:black': 1, 'chicken:brown': 1}; FARMING.select(FARMING.areas.findIndex(a => a.pen === 'chicken'), true)`);
    await page.waitForTimeout(500);
    const spots = () => G(`(() => { FARMING.draw(0.45, 0.2); const c = FARMING.canvas.getBoundingClientRect(), z = c.width / FARMING.W; return FARMING.hits.filter(h => h.id === 'chicken').map(h => [c.left + (h.x0 + h.x1) / 2 * z, c.top + (h.y0 + h.y1) / 2 * z]); })()`);
    const press = async sel => { await page.locator(`.slotpop ${sel}`).last().click(); await page.waitForTimeout(350); };

    // ---- Petting ----
    await G(`FARMING.herd('chicken').forEach((m, k) => Object.assign(m, {x: 14 + k * 24, y: 24, tx: null, wait: 99}))`);
    let at = await spots(); await page.mouse.click(...at[0]); await page.waitForTimeout(100);
    expect(await G(`HERD.list('chicken').filter(a => a.happy === 72).length === 1 && HERD.list('chicken').filter(a => a.happy === 60).length === 2`), 'a tap pets that one only');
    at = (await spots()).sort((a, b) => a[0] - b[0]);
    await page.mouse.move(at[0][0] - 12, at[0][1]); await page.mouse.down(); for(const p of at) await page.mouse.move(...p, {steps: 6}); await page.mouse.up();
    expect(await G(`HERD.list('chicken').every(a => a.happy === 72) && FARMING.areas[FARMING.sel].pen === 'chicken'`), 'a swipe pets them all, once each');
    await page.waitForTimeout(200); await page.screenshot({path: path.join(OUT, 'animals-pen.png')});

    // ---- Their windows ----
    at = await spots(); await page.mouse.click(...at[0]); await page.waitForTimeout(350);
    expect(await page.locator('#herdName').count() === 1, 'a tap on one just petted opens its window');
    await press('[data-herd^="back|"]'); await page.screenshot({path: path.join(OUT, 'animals-list.png')});
    expect(await page.locator('.slotpop [data-herd^="open|chicken|"]').count() === 3, 'the pen lists each of them');
    await press('[data-herd="open|chicken|0"]'); await page.locator('#herdName').last().fill('Sir <b>Cluck'); await press('[data-herd="name|chicken|0"]');
    expect(await G(`HERD.list('chicken')[0].name`) === 'Sir <b>Cluck' && /Sir <b>Cluck/.test(await page.locator('.slotpop').innerText()), 'a new name (shown as it was typed)');

    // ---- Breeding ----
    await G(`S.inv.wheat = 4; S.inv.corn = 0; for(const c of CFG.primeCrops) S.inv[c.id] = 0`);
    expect(await G(`HERD.breed('chicken', 0, 1)`) === null, 'not without enough of a favourite crop');
    await G(`S.inv.wheat = 50; HERD.list('chicken')[1].happy = 50`); expect(await G(`HERD.breed('chicken', 0, 1) === null && HERD.breed('chicken', 0, 0) === null`), 'not with an unhappy one, or alone');
    await G(`HERD.list('chicken')[1].happy = 90; CFG.ranch.breed.mix = 1; CFG.ranch.breed.up = 1; HERD.open('chicken', 0)`);
    await press('[data-herd="pair|chicken|0"]'); await page.screenshot({path: path.join(OUT, 'animals-pair.png')}); await press('[data-herd="breed|chicken|0|1"]');
    await page.screenshot({path: path.join(OUT, 'animals-young.png')});
    expect(await G(`(() => { const a = HERD.list('chicken').at(-1); return HERD.list('chicken').length === 4 && a.color === 'blue' && a.stars === 2 && S.inv.wheat === 45 && S.farm.colors['chicken:blue'] === 1 && !HERD.grown('chicken', a); })()`), 'white and black: a blue one, a star more, for 5 wheat; the color is in the log');
    expect(/new color/i.test(await page.locator('.slotpop').innerText()), 'and it says so');
    expect(await G(`/Resting/.test(HERD.why('chicken', HERD.list('chicken')[0])) && HERD.why('chicken', HERD.list('chicken').at(-1)) === 'Still young' && HERD.breed('chicken', 0, 1) === null`), 'the parents rest, the young one is too young');
    expect(await G(`(() => { CFG.ranch.breed.mix = 0; CFG.ranch.breed.up = 0; const L = HERD.list('chicken'), seen = new Set(), stars = new Set(); L[0].stars = 3; for(let k = 0; k < 60; k++){ L[0].rest = L[1].rest = 0; S.inv.wheat = 50; const y = HERD.breed('chicken', 0, 1).young; seen.add(y.color); stars.add(y.stars); L.pop(); } return [...seen].sort().join() + ' ' + [...stars].sort().join(); })()`) === 'black,white 1,3', 'otherwise it takes after one of its parents, in color and in quality');
    await G(`const L = HERD.list('chicken'); while(L.length < 6) L.push(HERD.make('chicken', {color: 'white'})); L[0].rest = L[1].rest = 0`); expect(await G(`HERD.breed('chicken', 0, 1) === null`), 'not in a full pen');
    await G(`HERD.list('chicken').splice(4)`);

    // ---- Making things: the young wait, stars give extra ----
    const hour = `const P = RANCH.pen('chicken'); P.goods = {}; S.inv.wheat = 500; P.clock = Date.now() - 1000 * CFG.ranch.animals[0].every / RANCH.speed(P) - 10; RANCH.update();`;
    await G(`HERD.list('chicken').forEach(a => { a.happy = 60; a.stars = 1; }); ${hour}`); expect(await G(`S.ranch.chicken.goods.egg`) === 3, 'one round: an egg from each of the three grown ones, none from the young one');
    await G(`HERD.list('chicken').at(-1).born = Date.now() - 61 * 60000; HERD.list('chicken').forEach(a => a.happy = 60); ${hour}`); expect(await G(`S.ranch.chicken.goods.egg`) === 4, 'an hour later it has grown up and joins in');
    await G(`CFG.ranch.stars.extra = 0.25; HERD.list('chicken').forEach(a => { a.happy = 60; a.stars = 5; }); ${hour}`); expect(await G(`S.ranch.chicken.goods.egg`) === 8, 'more stars: an extra one');

    // ---- A new home ----
    await G(`HERD.list('chicken').at(-1).stars = 2; FARMING.openPen('chicken'); HERD.open('chicken', 3)`); await page.waitForTimeout(300); const g0 = await G(`S.gold`);
    await press('[data-herd="sell|chicken|3"]'); expect(await G(`HERD.list('chicken').length`) === 4, 'finding one a new home asks first'); await press('[data-herd="sold|chicken|3"]');
    expect(await G(`HERD.list('chicken').length === 3 && S.gold === ${g0} + 600 && FARMING.herd('chicken').length === 3 && FARMING.herd('chicken').every((m, k) => HERD.list('chicken').includes(m.who))`), 'then it goes, for gold (blue and 2 stars: 4 times a quarter of its price)');

    // ---- The Farm log ----
    expect(await G(`FARMLOG.total() === CFG.crops.length * 2 + CFG.ranch.animals.length * 5 && FARMLOG.count() === FARMLOG.list().filter(c => S.found[c.id]).length + 4 && /brown with blue/.test(HERD.logHtml())`), 'the colors count in the Farm log, with a hint for the next one');
    await G(`FARMBOOK.open('log')`); await page.waitForTimeout(350); await page.screenshot({path: path.join(OUT, 'animals-log.png')});

    // ---- The farm dog ----
    await G(`S.gold = 10`); expect(await G(`(DOG.buy(), !DOG.owned())`), 'no dog without the gold');
    await G(`S.gold = 1e6; DOG.buy()`); expect(await G(`!DOG.owned() && S.gold === 1e6`), 'or below its Farming level');
    await G(`S.xp.farming = 1e6; FARMBOOK.open('fields')`); await page.waitForTimeout(350); await press('[data-dog="buy"]');
    expect(await G(`DOG.owned() && S.gold === 1e6 - CFG.farm.dog.cost`), 'the dog bought in the Farm book');
    await G(`SLOTPOP.close(); RANCH.pen('chicken').goods = {egg: 5}; HERD.list('chicken').forEach(a => a.happy = 60); S.inv.egg = 0`);
    await page.waitForFunction(() => window.__G('DOG.at && DOG.at.t > 1'), null, {timeout: 20000}); await page.screenshot({path: path.join(OUT, 'animals-dog.png')});
    await page.waitForFunction(() => window.__G('S.inv.egg >= 5'), null, {timeout: 12000}); expect(await G(`S.farm.dog.brought >= 5 && !S.ranch.chicken.goods.egg`), 'it goes to the pen, herds them and brings the eggs');
    // (away 3 hours, then longer than the time-away limit)
    const away = h => G(`(() => { const P = RANCH.pen('chicken'), D = S.farm.dog; S.inv.wheat = 5000; S.inv.egg = S.inv.goldenEgg = 0; P.goods = {}; HERD.list('chicken').forEach(a => { a.stars = 1; a.happy = 60; }); P.clock = Date.now() - ${h} * 3600e3; if(D) D.seen = P.clock; RANCH.update(); return (S.inv.egg || 0) + (S.inv.goldenEgg || 0); })()`);
    const three = await away(3), limit = await G(`AWAY.maxHours()`), full = await away(limit), more = await away(limit * 3);
    expect(three > 6 * 3 && full > three && Math.abs(more - full) <= full * 0.25, `away it empties full pens (${three} eggs in 3 hours), up to the time-away limit (${full} in ${limit} hours, ${more} in ${limit * 3})`);
    await G(`const D = S.farm.dog; delete S.farm.dog; window.dogWas = D`); expect(await away(3) === 0 && await G(`RANCH.waiting(CFG.ranch.animals[0])`) >= 18, 'without it they wait when the pen is full'); await G(`S.farm.dog = window.dogWas`);
    await G(`DOG.tap()`); await page.waitForTimeout(350); await press('[data-dog="coat"]'); await page.locator('#dogName').last().fill('Rex'); await press('[data-dog="name"]');
    expect(await G(`S.farm.dog.name === 'Rex' && S.farm.dog.coat === 1`), 'its own name and coat');

    // ---- Saved ----
    await G(`save()`); const kept = await G(`JSON.stringify([S.ranch.chicken.list, S.farm.colors, S.farm.dog.name])`);
    await page.reload(); await page.waitForFunction(() => window.__G); await page.waitForTimeout(500);
    expect(await G(`JSON.stringify(S.ranch.chicken.list.map(a => [a.name, a.color, a.stars])) + JSON.stringify([S.farm.colors, S.farm.dog.name])`) === JSON.stringify(JSON.parse(kept)[0].map(a => [a.name, a.color, a.stars])) + JSON.stringify(JSON.parse(kept).slice(1)), 'it is all still there after opening the game again');
    for(const e of errors) expect(false, e);
  }finally{ await browser.close(); }
  console.log(failures ? `\n${failures} problem(s).` : "\nThe Farm's animals work.");
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
