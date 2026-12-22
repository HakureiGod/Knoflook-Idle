#!/usr/bin/env node
// Forest check, you in it: builds the game, loads the v0.5 save with three Workers in the forest on a phone's screen, and
// plays your own blob with real taps: walking, chopping, good timing, rocks, a big tree and a region's boss together with
// the crew, the full screen with your level in it, and the finds basket at the camp. (The crew: tests/forest.js.)
// Screenshots go to tests/out/ (forest-you-*.png).
//
//   node tests/forest-you.js            build, then check
//   node tests/forest-you.js --no-build check the index.html that is already there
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
    const start = async () => { await page.goto(URL); await page.waitForFunction(() => window.__G, null, {timeout: 15000}); await page.waitForTimeout(800); };
    await start();
    const G = code => page.evaluate(c => window.__G(c), code);
    const tap = async sel => {                               // a real tap in the middle of it, once it has stopped moving
      const el = page.locator(sel).first(); await el.click({trial: true, timeout: 5000});
      const b = await el.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(350);
    };
    const shot = name => page.screenshot({path: path.join(OUT, `forest-you-${name}.png`)});
    // Fresh Workers with this in the Inventory (and nothing else of it).
    const fresh = (inv, axe = null) => G(`(() => { SLOTPOP.close(); for(const it of [...AXE.list(), ...CFG.wood, ...CFG.crops, ...CFG.cooking]) S.inv[it.id] = 0; Object.assign(S.inv, ${JSON.stringify(inv)});
      if(S.farm) S.farm.pantry = 0; S.forestWorld.crew = {}; ROSTER.list('forest').forEach(w => Object.assign(w, {axe: ${JSON.stringify(axe)}, axeWear: 0, worn: 0, stamina: 100})); FOREST.newArea(); FCREW.checkIn = 0; return 1; })()`);
    await G(`SCREEN.message && SCREEN.close(); S.gold = 1e9; S.depth = 800; for(const st of CFG.stations) S.shop[st.id] = true; for(const s of CFG.shop) S.shop[s.id] = true;
      for(const id of Object.keys(CFG.skills)) S.xp[id] = 3e4; for(let i = 0; i < 3; i++) ROSTER.make('forest', {look: i}); ROSTER.touch(); FWORLD.data(); save(); render(); 1`);

    console.log('You');
    await fresh({ironAxe: 9, cookedFish: 90}); await G(`S.forestWorld.camp = 0; FWORLD.data().weather = null; SCREEN.close(); 1`);
    await G(`FOREST.show(); 1`); await page.waitForTimeout(700);
    expect(await G(`FULL.on && FYOU.here() && !$('skillHud').offsetParent`) && /Lv \d+/.test(await page.textContent('#forestLevel')), 'on a phone it opens full screen, with you in it and your level in view');
    await tap('#forestLevel'); expect(await page.evaluate(() => !!document.querySelector('.rewards')), 'tapping the level lists what it gives');
    await G(`SCREEN.close(); FOREST.show(); 1`); await page.waitForTimeout(500);
    // An empty field with these in it, round you (dx, dy: from you), and no crew unless asked; a real tap on one (n), or on the ground.
    const field = (things, crew = false) => G(`(() => { SLOTPOP.close(); FYOU.stop(); FOREST.viewId = null; FOREST.pan = {x: 0, y: 0}; FORAGE.next = 1e9; FOREST.logs = []; FOREST.forage = []; FWORLD.animals = []; FWORLD.sparks = []; FWORLD.visitors = [];
      const m = FYOU.me; FOREST.walkable = () => true; FWORLD.landmarks = () => []; FOREST.trees = ${JSON.stringify(things)}.map(t => ({kind: 'oak', stump: false, chunk: FOREST.chunkAt(...FOREST.tileOf(m.x, m.y)).k, hits: 0, ...t, x: m.x + t.dx, y: m.y + t.dy}));
      if(!${crew}) FOREST.workers.forEach(w => { w.placed = false; w.target = null; }); FOREST.stepWorkers = ${crew} ? FOREST.stepReal : () => {}; return 1; })()`);
    // (no trees or water of its own in new ground)
    await G(`(() => { const make = FOREST.newChunk; FOREST.stepReal = FOREST.stepWorkers; FOREST.newChunk = function(...a){ const had = [...this.trees], ch = make.apply(this, a); this.trees = had; return ch; }; return 1; })()`);
    const at = what => G(`(() => { const b = FOREST.canvas.getBoundingClientRect(), k = b.width / FOREST.W, t = ${what}, h = FOREST.hits.find(o => t && (o.tree === t || (t.hp != null && o.boss))); return h ? [b.left + (h.x0 + h.x1) / 2 * k, b.top + (h.y0 * 0.4 + h.y1 * 0.6) * k] : null; })()`);
    const hit = async what => { const p = await at(what); if(p) await page.mouse.click(...p); return !!p; };
    const until = (code, ms = 15000) => page.waitForFunction(c => window.__G(c), code, {timeout: ms}).then(() => true, () => false);
    await field([{dx: 40, dy: -30}]); await page.waitForTimeout(300);
    const from = await G(`({x: FYOU.me.x, y: FYOU.me.y})`), ground = await G(`(() => { const b = FOREST.canvas.getBoundingClientRect(), k = b.width / FOREST.W, p = FOREST.proj(FYOU.me.x - 30, FYOU.me.y + 20); return [b.left + p.x * k, b.top + p.y * k]; })()`);
    await page.mouse.click(...ground);
    expect(await until(`!FYOU.me.route && Math.hypot(FYOU.me.x - ${from.x - 30}, FYOU.me.y - ${from.y + 20}) < 6`), 'tap the ground: you walk there');
    await field([{dx: 40, dy: -20}]); await page.waitForTimeout(600); await G(`S.inv.oakLog = 0; window.xp0 = S.xp.woodcutting; 1`);
    await hit(`FOREST.trees[0]`);
    expect(await until(`!FYOU.me.route && FYOU.target === FOREST.trees[0] && FOREST.trees[0].cut > 0.5`), 'tap a tree: you walk over and chop it');
    const early = await at(`FOREST.trees[0]`), c0 = await G(`FYOU.beat = 0; FOREST.trees[0].cut`);
    await page.mouse.click(...early); await page.waitForTimeout(60);
    expect(await G(`FYOU.combo === 0 && FYOU.beat < 0.4`) && await G(`FOREST.trees[0].cut`) - c0 < 1.2, 'a tap too early does nothing');
    await until(`FYOU.flash()`); const c1 = await G(`FOREST.trees[0].cut`); await shot('flash');
    await until(`FYOU.flash()`); await hit(`FOREST.trees[0]`); await page.waitForTimeout(60);
    expect(await G(`FYOU.combo === 1`) && await G(`FOREST.trees[0].cut`) - c1 > 1.8, 'a tap at the flash chops a good piece at once');
    await G(`FOREST.trees[0].cut = 19.9; 1`);
    expect(await until(`FOREST.trees[0].stump && S.inv.oakLog > 0`) && await G(`S.xp.woodcutting > window.xp0 && S.inv.ironAxe === 9`), 'it falls, and its logs come to you; your axe stays whole');
    await field([{dx: 30, dy: -10, rock: true}]); await G(`S.inv.rock = 0; 1`); await page.waitForTimeout(400); await hit(`FOREST.trees[0]`);
    expect(await until(`S.inv.rock > 0`), 'a rock breaks too');
    await G(`S.inv.ironAxe = 0; 1`); expect(await G(`FYOU.axe() === null && FYOU.power() < 1`), 'without an axe you chop by hand, slower'); await G(`S.inv.ironAxe = 9; 1`);

    console.log('Together');
    await field([{dx: 24, dy: -20, big: true}], true); await page.waitForTimeout(300);
    await G(`FOREST.workers.forEach((w, k) => Object.assign(w, {x: FYOU.me.x + 10 * k, y: FYOU.me.y, mode: 'roam', target: null, log: null, route: null, t: 9})); 1`); await hit(`FOREST.trees[0]`);
    expect(await until(`!FYOU.me.route && FYOU.target === FOREST.trees[0] && FOREST.trees[0].pair >= 2 && FOREST.trees[0].prog > 1`), 'you and Workers chop one big tree at full speed');
    await shot('big');
    await G(`FYOU.stop(); FOREST.trees[0].stump = true; S.forestRegion = 'greenwood'; S.forestWorld.bosses = {}; S.forestWorld.bossBar = {greenwood: 60}; ROSTER.list('forest').forEach(w => { w.stamina = 100; }); 1`); await page.waitForTimeout(500);
    await page.locator('.fbossbtn').first().click({force: true}); await page.waitForTimeout(300);
    expect(await G(`!!FWORLD.fight && FYOU.isBoss(FYOU.target)`), 'BOSS: you join the fight by yourself');
    await G(`FWORLD.fight.hp = FWORLD.fight.max = 9000; FOREST.workers.forEach(w => { w.hitIn = 1e9; }); 1`); await until(`!FYOU.me.route`); await until(`FYOU.flash()`);
    const hp = await G(`FWORLD.fight.hp`); expect(hp < 9000, 'you hit it'); await hit(`FWORLD.fight`); await page.waitForTimeout(60);
    expect(await G(`FYOU.combo > 0 && FWORLD.fight.hp < ${hp}`), 'and a tap at the right time hits harder'); await shot('boss');
    await G(`ROSTER.list('forest').forEach(w => { w.stamina = 0; }); 1`); await page.waitForTimeout(400);
    expect(await G(`!!FWORLD.fight`), 'with every Worker down you fight on');
    await G(`FWORLD.fight.hp = 1; 1`); expect(await until(`!FWORLD.fight && S.forestWorld.bosses.greenwood`), 'the boss is beaten');

    console.log('Basket');
    await G(`SCREEN.close(); S.forestWorld.basket = {at: Date.now() - 3600e3, items: {}}; S.forestWorld.camp = 0; FORAGE.gather(); 1`);
    expect(await G(`FORAGE.held() === 0`), 'no camp: no basket');
    await G(`S.forestWorld.camp = 1; S.forestWorld.basket.at = Date.now() - 1800e3; FORAGE.gather(); 1`);
    const some = await G(`FORAGE.held()`); await G(`S.forestWorld.basket.at = Date.now() - 86400e3; FORAGE.gather(); 1`);
    expect(some >= 3 && some <= 10 && await G(`FORAGE.held() === 10`), `finds gather by the clock, up to the basket's room (${some})`);
    await start(); await G(`SCREEN.message && SCREEN.close(); FOREST.show(); 1`); await page.waitForTimeout(800);
    expect(await page.textContent('#basketCount') === '10', 'saved, and the camp button counts them');
    const had = await G(`CFG.forage.reduce((n, f) => n + (S.inv[f.id] || 0), 0)`);
    await tap('#forestCamp'); await shot('basket'); await tap('[data-fbasket]');
    expect(await G(`FORAGE.held() === 0 && CFG.forage.reduce((n, f) => n + (S.inv[f.id] || 0), 0)`) >= had + 10, 'Collect empties it into the Inventory');

    expect(!errors.length, 'no errors ' + errors.join('\n'));
  } finally { await browser.close(); }
  console.log(failures ? `${failures} FAILED` : 'Forest, you: all fine.');
  process.exit(failures ? 1 : 0);
})();
