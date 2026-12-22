#!/usr/bin/env node
// Things that happen (the Farm): weather and covers, wolves at night, the greenhouse, beehives, pigs, the barn and
// the windmill, the harvest festival and the Farm show. Screenshots: tests/out/events-*.png.
//   node tests/farm-events.js [--no-build]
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
      Object.assign(S.inv, {potatoSeed: 20, tomatoSeed: 20, appleSapling: 5, wheatSeed: 20, goldenSeed: 5, manure: 10, wheat: 100, potato: 50, wool: 20, oakPlank: 100, granite: 50, oakBeam: 50, ironBar: 60}); S.farm = {plots: {}}; WORLD.season = () => CFG.forestWorld.seasons.find(s => s.id === (window.seasonNow || 'summer')); save(); SCREEN.open('farm')`);
    await page.waitForTimeout(500);
    const hit = key => { const [k, i, j] = key.split(':'); return `{a: FARMING.areas[${k}], i: ${i}, j: ${j}, key: '${key}', ...FARMING.plotAt(FARMING.areas[${k}], ${i}, ${j})}`; };
    const text = () => page.locator('.slotpop').last().innerText();
    const shot = name => page.screenshot({path: path.join(OUT, `events-${name}.png`)});

    const click = async sel => { await page.locator(`.slotpop ${sel}`).last().click(); await page.waitForTimeout(150); };
    const end = key => G(`S.farm.plots['${key}'].end`), plant = (key, id) => G(`FARMING.plantAt('${key}', '${id}')`);
    const season = id => G(`window.seasonNow = '${id}'; 1`), weather = kind => G(`Object.assign(WORLD.data(), {weather: {kind: '${kind}', left: 1e6}}); 1`);
    const night = on => G(`WORLD.data().time = CFG.forestWorld.day * 5 + CFG.forestWorld.day * ${on ? 0.65 : 0.1}; 1`);
    await night(false); await weather('clear'); await G(`FARMING.select(0, true)`);

    // ---- Weather ----
    await plant('0:0:0', 'wheatSeed'); await plant('1:0:0', 'wheatSeed'); await plant('0:1:0', 'appleSapling');
    await G(`for(const p of Object.values(S.farm.plots)){ p.ms = 1e6; p.end = Date.now() + 1e6; }`);
    await weather('storm'); await page.waitForTimeout(400);
    let a = await end('0:0:0'), t = await end('0:1:0'); await page.waitForTimeout(1500);
    const slowed = await end('0:0:0') - a; expect(slowed > 450 && slowed < 1300, `in a storm crops grow at half speed (${Math.round(slowed)} ms in 1500)`);
    expect(await end('0:1:0') === t, "trees don't mind"); await shot('storm');
    await page.click('#farmCover'); await page.waitForTimeout(200); a = await end('0:0:0'); const b = await end('1:0:0'); await page.waitForTimeout(500);
    expect(await end('0:0:0') === a && await end('1:0:0') > b, 'the Cover button covers the field in view, not the others');
    expect(await page.locator('#farmCover').isHidden(), 'and is gone then');
    await G(`FARMING.select(-1, true)`); await page.waitForTimeout(100); await page.click('#farmCover'); expect(await G(`FARMWX.covered(1)`), 'from afar it covers every field'); await G(`FARMING.select(0, true)`);
    await weather('clear'); await page.waitForTimeout(400); expect(await G(`!FARMWX.covered(0)`), 'covers come off when it is over');
    await season('winter'); await weather('rain'); await page.waitForTimeout(300); expect(await G(`FARMWX.kind() === null`), "snow doesn't water");
    await weather('clear'); await night(true); await page.waitForTimeout(300);
    expect(await G(`FARMWX.kind() === 'frost' && FARMWX.minds({seed: 'wheatSeed', crop: 'wheat'}) && !FARMWX.minds({seed: 'cabbageSeed', crop: CFG.crops.find(c => !c.mix && c.seasons.includes('winter')).id})`), 'clear winter nights bring frost, which hardy crops can take');
    await G(`GROW.buyFor('covers', 0)`); expect(await G(`FARMWX.covered(0) && !FARMWX.covered(1) && S.inv.wool === 15`), 'bought covers roll out by themselves');
    await season('summer'); await night(false); await weather('rain'); await page.waitForTimeout(6000);
    expect(await G(`!!S.farm.plots['0:0:0'].water && !!S.farm.plots['1:0:0'].water`), 'rain waters the crops'); await weather('clear');

    // ---- Greenhouse and beehive ----
    await G(`GROW.buyFor('glass', 2)`); expect(await G(`FARMWX.glass(2) && GROW.glassPrice().cost === CFG.farm.glass.cost * 2`), 'a greenhouse is bought for a field; the next costs more');
    await season('winter'); await G(`S.farm.plots = {}`); await plant('2:0:0', 'wheatSeed'); await plant('1:0:0', 'wheatSeed');
    const [warm, cold] = await G(`[S.farm.plots['2:0:0'].ms, S.farm.plots['1:0:0'].ms]`); expect(warm < cold / 2, `in winter wheat grows as in season there (${warm / 1000} s, outside ${cold / 1000} s)`);
    await season('summer'); await G(`GROW.buyFor('hives', 0); CFG.farm.hive.honey = CFG.farm.hive.extra = 1`); await plant('0:0:0', 'wheatSeed');
    await G(`S.farm.plots['0:0:0'].end = 0; FARMING.harvest(${hit('0:0:0')})`); expect(await G(`S.inv.honey === 1`), 'a field with a beehive gives honey');
    expect(await G(`(CFG.farm.cross = 0.5, FARMING.plantAt('0:0:0', 'potatoSeed'), Array.from({length: 30}, () => CROSS.roll('0:1:0', itemOf('tomatoSeed'))).every(Boolean))`), 'and hybrids twice as often'); await G(`CFG.farm.cross = 0`);

    // ---- Pigs, barn, windmill ----
    expect(await G(`FARMING.areas.filter(a => a.pen).map(a => a.pen).join() === 'chicken,cow,sheep,slime,pig,yard'`), 'a pig pen and the farmyard are laid out under the other pens');
    await G(`RANCH.buy('pig'); RANCH.pen('pig').clock -= 3 * 1200e3; RANCH.update()`);
    expect(await G(`Object.keys(RANCH.pen('pig').goods).some(id => /truffle/i.test(id))`), 'a pig digs up truffles');
    const cap = await G(`RANCH.cap(RANCH.animal('pig'))`); await G(`FARMING.select(FARMING.areas.findIndex(a => a.pen === 'yard'), true); FARMYARD.open()`); await page.waitForTimeout(400);
    await click('[data-farmyard="barn"]'); expect(await G(`RANCH.cap(RANCH.animal('pig'))`) === cap * 1.5, 'a barn: pens hold half as much again');
    await click('[data-farmyard="mill"]'); await G(`FARMING.drops = []; S.inv.wheat = 100; S.farm.keep = {wheat: 90}`); await G(`FARMYARD.open()`); await page.waitForTimeout(300);
    await click('[data-farmyard="flour|10"]'); expect(await G(`S.inv.wheat === 90 && S.farm.mill.left === 5`), 'the mill leaves the wheat you keep back'); await shot('yard');
    await G(`S.farm.mill.at -= 1e6`); await page.waitForTimeout(300); expect(await G(`S.inv.flour === 5 && !S.farm.mill.what`), 'and grinds the rest into flour, by the clock');
    await G(`SLOTPOP.close(); S.inv.feed = 3; RANCH.pen('pig').list[0].happy = 50`);
    expect(await G(`RANCH.nextFood(RANCH.animal('pig'), RANCH.pen('pig')) === 'feed' && RANCH.eat(RANCH.animal('pig'), RANCH.pen('pig'), RANCH.pen('pig').list[0]) && RANCH.pen('pig').list[0].happy === 50 + CFG.ranch.care.primeUp`), 'animals eat feed first, and love it');
    expect(await G(`['honeyCake', 'trufflePasta'].every(id => itemOf(id) && CFG.boss.heal[id] && Object.keys(itemOf(id).inputs).every(k => itemOf(k)))`), 'two new meals use what is new');

    // ---- Wolves ----
    await G(`FARMING.select(FARMING.areas.findIndex(a => a.pen === 'pig'), true)`); await page.waitForTimeout(300);
    const wolf = by => G(`WOLF.come(); WOLF.at.by = ${JSON.stringify(by)}; 1`), happy = () => G(`RANCH.pen('pig').list[0].happy`), gone = async () => { for(let n = 0; n < 150 && await G(`!!WOLF.at`); n++) await page.waitForTimeout(100); };
    let h = await happy(); await wolf(null); await G(`WOLF.at.x = FARMING.penBox(FARMING.areas.find(a => a.pen === 'pig')).ix - 20; 1`); await page.waitForTimeout(300); await shot('wolf');
    for(let n = 0; n < 3; n++){
      const at = await G(`(() => { const c = FARMING.canvas.getBoundingClientRect(), z = c.width / FARMING.W, b = FARMING.hits.find(x => x.id === 'wolf'); return [c.left + (b.x0 + b.x1) / 2 * z, c.top + (b.y0 + b.y1) / 2 * z]; })()`);
      await page.mouse.click(...at); await page.waitForTimeout(120);
    }
    expect(await G(`WOLF.at?.phase === 'flee' && S.farm.wolves.kept === 1`) && await happy() === h, 'three taps chase a wolf off'); await gone();
    await wolf('fence'); await gone(); expect(await G(`S.farm.wolves.kept === 2`) && await happy() === h, 'a fence that holds keeps it out');
    await wolf(null); await gone(); expect(await happy() === h - 15 && await G(`S.farm.wolves.scared === 1 && RANCH.pen('pig').list.length === 1`), 'nobody there: it scares the animals, but takes none');
    await G(`SCREEN.close?.(); FARM.hide?.()`); await G(`CFG.farm.wolf.chance = 1; S.farm.wolves.night = -1; S.farm.fence = 3; CFG.farm.wolf.fences[2].keeps = 1; 1`);
    await G(`WOLF.come()`); await gone(); expect(await G(`S.farm.wolves.kept >= 3 && S.farm.wolves.scared === 1`), 'also when you are elsewhere'); await G(`CFG.farm.wolf.chance = 0`);
    expect(await G(`!JOBCREW.does('watch') && (JOBCREW.toggle('watch'), JOBCREW.does('watch')) && JOBCREW.does('pens')`), 'the night watch is off until you turn it on');

    // ---- Festival and show ----
    await G(`SCREEN.open('farm'); S.farm.fest = null; FARMFEST.data(); 1`);
    const F = await G(`JSON.stringify({kind: FARMFEST.goalOf(S.farm.fest.n).count, goal: S.farm.fest.goal})`).then(JSON.parse);
    await G(`FARMFEST.count('${F.kind}', ${F.goal}); FARMFEST.count('nothing', 99); FARMBOOK.open('fair')`); await page.waitForTimeout(400); await shot('fair');
    expect(await G(`S.farm.fest.have`) === F.goal, `the festival counts what this season asks (${F.goal})`);
    const seeds = await G(`S.inv.heirloomSeed || 0`); await click('[data-farmfair="claim"]'); expect(await G(`S.farm.fest.got === 1 && S.inv.heirloomSeed`) === seeds + 2, 'its first step pays out');
    await G(`S.farm.fest.n--; S.found; FARMFEST.data(); 1`); expect(await G(`S.farm.fest.have === 0 && (S.inv.rareTicket || 0) >= 1`), 'what you had not claimed is given when the season ends');
    await G(`Object.assign(RANCH.pen('pig').list[0], {stars: 5, happy: 100}); CFG.farm.show.rivals = [5, 6]; FARMBOOK.open('fair')`); await page.waitForTimeout(300);
    const grew = await G(`BONUS.of('crops')`); await click('[data-farmfair="pick"]'); await click('[data-farmfair="animal|pig|0"]');
    expect(await G(`S.farm.show.place === 0 && S.farm.ribbons[0] === 1 && FARMSHOW.entered()`) && await G(`BONUS.of('crops')`) === grew + 2, 'the best animal wins a gold ribbon, and its bonus');
    await G(`FARMSHOW.enter('animal|pig|0')`); expect(await G(`S.farm.ribbons[0] === 1`), 'once a season');

    // ---- Older saves ----
    const moved = await G(`(() => { const s = {farm: {plots: {}, more: 1, decor: {'3:10': 'lamp', '3:33': 'bush'}}}; SAVE_UPGRADES.find(u => u.v === 13).run(s); return JSON.stringify(s.farm.decor); })()`);
    expect(moved === '{"3:10":"lamp","3:39":"bush"}', 'decorations below the pens make room for the new row');
    await G(`save()`); await page.reload(); await page.waitForFunction(() => window.__G); await page.waitForTimeout(800);
    expect(await G(`S.farm.barn === 1 && S.farm.glass[2] === 1 && S.farm.ribbons[0] === 1`), 'it is all still there after opening the game again');
    for(const e of errors) expect(false, e);
  }finally{ await browser.close(); }
  console.log(failures ? `\n${failures} problem(s).` : '\nThe Farm\'s weather, wolves and fair work.');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
