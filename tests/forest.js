#!/usr/bin/env node
// Forest check: builds the game, loads the v0.5 save with three Workers in the forest, and checks that the crew keeps
// working: they spend their time chopping and stay together, take a spare axe when theirs breaks (and say so when there's
// none), eat from the shared pantry and never crops, leave trees that are off or that you have enough logs of, work by the
// clock while the game is closed, and say in one line what's in the way. Then what an ascension keeps, and a save from
// before all this. (You in it yourself: tests/forest-you.js.) Buttons are pressed with real taps. Screenshots go to tests/out/ (forest-*.png).
//
//   node tests/forest.js            build, then check
//   node tests/forest.js --no-build check the index.html that is already there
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
    const shot = name => page.screenshot({path: path.join(OUT, `forest-${name}.png`)});
    // Play the forest on by so many seconds, unseen.
    const play = s => G(`(() => { const draw = FOREST.draw; FOREST.draw = () => {}; OFFLINE.quiet = true; for(let k = 0; k < ${s} * 10; k++) FOREST.step(0.1); OFFLINE.quiet = false; FOREST.draw = draw; return 1; })()`);
    // Fresh Workers with this in the Inventory (and nothing else of it).
    const fresh = (inv, axe = null) => G(`(() => { SLOTPOP.close(); for(const it of [...AXE.list(), ...CFG.wood, ...CFG.crops, ...CFG.cooking]) S.inv[it.id] = 0; Object.assign(S.inv, ${JSON.stringify(inv)});
      if(S.farm) S.farm.pantry = 0; S.forestWorld.crew = {}; ROSTER.list('forest').forEach(w => Object.assign(w, {axe: ${JSON.stringify(axe)}, axeWear: 0, worn: 0, stamina: 100})); FOREST.newArea(); FCREW.checkIn = 0; return 1; })()`);
    await G(`SCREEN.message && SCREEN.close(); S.gold = 1e9; S.depth = 800; for(const st of CFG.stations) S.shop[st.id] = true; for(const s of CFG.shop) S.shop[s.id] = true;
      for(const id of Object.keys(CFG.skills)) S.xp[id] = 3e4; for(let i = 0; i < 3; i++) ROSTER.make('forest', {look: i}); ROSTER.touch(); FWORLD.data(); save(); render(); 1`);

    console.log('Work');
    await fresh({ironAxe: 9, cookedFish: 50});
    const busy = await G(`(() => { const draw = FOREST.draw; FOREST.draw = () => {}; OFFLINE.quiet = true; let all = 0, chop = 0, far = 0;
      for(let k = 0; k < 9000; k++){ FOREST.step(0.1); for(const w of FOREST.workers){ all++; if(w.mode === 'chop' && w.chop > 0) chop++; if(w.mode === 'regroup') far++; } }
      OFFLINE.quiet = false; FOREST.draw = draw; return {chop: chop / all, far: far / all, logs: S.inv.oakLog + S.inv.willowLog}; })()`);
    expect(busy.chop > 0.4 && busy.far < 0.15 && busy.logs > 100, `they mostly chop, and stay together ${JSON.stringify(busy)}`);

    console.log('Axes');
    await fresh({ironAxe: 1, copperAxe: 3});
    await play(2);
    expect(await G(`ROSTER.list('forest').map(w => w.axe).sort().join()`) === 'copperAxe,copperAxe,ironAxe', 'without an axe they take the best spare, each their own');
    await G(`(() => { const i = ROSTER.list('forest').findIndex(w => w.axe === 'ironAxe'); ROSTER.list('forest')[i].axeWear = 1e3; AXEWEAR.wear(i); return 1; })()`);
    expect(await G(`S.inv.ironAxe === 0 && [0, 1, 2].every(i => WORKERINFO.forestAxe(i)?.id === 'copperAxe')`), 'a broken axe is replaced by a spare of another kind');
    await G(`ROSTER.list('forest')[0].axeWear = 1e3; AXEWEAR.wear(0); 1`);
    expect(await G(`S.inv.copperAxe === 2 && !WORKERINFO.forestAxe(0) && !!WORKERINFO.forestAxe(1) && !!WORKERINFO.forestAxe(2)`), 'with no spare left only that Worker stops, nobody else loses theirs');
    await G(`FOREST.show(); 1`); await page.waitForTimeout(500);
    expect(/has no axe/.test(await page.textContent('#forestStatus span')), 'the status line says who has no axe');
    await shot('no-axe');
    await tap('#forestStatus .buy');
    expect(await page.evaluate(() => /Anvil/.test(document.querySelector('.findwin')?.textContent || '')), 'Find shows where an axe comes from');
    await G(`SLOTPOP.close(); S.inv.silverAxe = 0; WORKERINFO.setForestAxe(0, 'none'); S.inv.ironAxe = 1; 1`); await page.waitForTimeout(1500);
    expect(await G(`!WORKERINFO.forestAxe(0) && FCREW.state().id === 'axe'`), 'a Worker told to have no axe stays without one');
    await tap('#forestStatus .buy');
    expect(await G(`WORKERINFO.forestAxe(0)?.id === 'ironAxe' && FCREW.state().id !== 'axe'`), 'Equip gives them one');

    console.log('Food');
    await fresh({ironAxe: 9, strawberry: 20, cookedFish: 5});
    await G(`S.farm ||= {plots: {}}; S.farm.pantry = 100; ROSTER.list('forest')[0].stamina = 49; STAMINA.use(0, 1, CFG.trees[0]); 1`);
    expect(await G(`S.farm.pantry < 100 && S.inv.cookedFish === 5 && S.inv.strawberry === 20 && STAMINA.of(0) > 99`), 'they eat from the shared pantry first');
    await G(`S.farm.pantry = 0; ROSTER.list('forest')[0].stamina = 49; STAMINA.use(0, 1, CFG.trees[0]); 1`);
    expect(await G(`S.inv.cookedFish === 4 && S.inv.strawberry === 20`), 'with that empty, cooked food, but never crops');
    await tap('#forestFood');
    await tap('[data-jcpantry=""]');
    expect(await G(`S.inv.cookedFish === 0 && JOBCREW.pantry() > 0`) && await page.evaluate(() => /Pantry [1-9]/.test(document.querySelector('.fpantry').textContent)), 'the Pantry window fills it');
    await shot('pantry');
    await G(`SLOTPOP.close(); S.farm.pantry = 0; ROSTER.list('forest')[0].stamina = 0; 1`); await page.waitForTimeout(300);
    expect(/no food/.test(await page.textContent('#forestStatus span')), 'the status line says the food is gone');

    console.log('Trees');
    await fresh({ironAxe: 9, cookedFish: 90});
    await tap('[data-ftrees]'); await tap('[data-ftree="oak"]');
    expect(await G(`!FCREW.wants(CFG.trees[0]) && FCREW.wants(CFG.trees[1])`), 'a kind of tree can be switched off');
    await shot('trees');
    await play(300);
    expect(await G(`S.inv.oakLog === 0 && S.inv.willowLog > 0`), 'then only the others are chopped');
    await tap('[data-fkeep="willowLog"]');
    expect(await G(`FCREW.limit('willowLog') === 100`), 'Stop at: an amount of logs to stop at');
    await G(`SLOTPOP.close(); S.inv.willowLog = 100; 1`); await page.waitForTimeout(300);
    expect(await G(`FCREW.state().id === 'full'`) && await page.textContent('#forestStatus .buy') === 'Trees', 'enough of everything: the status line says so');
    await G(`S.inv.willowLog = 60; 1`); await page.waitForTimeout(300);
    expect(await page.textContent('#forestStatus span') === 'Chopping willow', 'and they go on once logs are used');

    console.log('Time away');
    const away = async hours => { await G(`SCREEN.close(); FOREST.workers.forEach(w => { w.mode = 'roam'; }); S.forestWorld.crew.at = Date.now() - ${hours} * 3600e3; FCREW.catchUp(); 1`); return G(`({logs: S.inv.oakLog + S.inv.willowLog, axes: S.inv.ironAxe})`); };
    await fresh({ironAxe: 30, cookedFish: 300}); const one = await away(1);
    await fresh({ironAxe: 30, cookedFish: 300}); const four = await away(4);
    await fresh({ironAxe: 30, cookedFish: 300}); const day = await away(24);
    expect(one.logs > 30 && four.logs > one.logs * 2.5 && day.logs < four.logs * 1.4, `it counts by the clock, up to the time-away limit ${JSON.stringify([one, four, day])}`);
    expect(four.axes < 30 && await G(`S.inv.cookedFish < 300`), 'and takes axes and food');
    await G(`FOREST.show(); 1`); await page.waitForTimeout(500);
    expect(await page.evaluate(() => /Away: [\d,.K]+ logs/.test(document.body.textContent)) && await G(`!S.forestWorld.crew.got`), 'the Forest tells what it brought, once');
    await shot('away');
    await fresh({ironAxe: 1, cookedFish: 300}); await G(`ROSTER.list('forest').forEach(w => { w.axeWear = 70; }); 1`);
    const few = await away(4);
    expect(few.logs < 40 && few.axes === 0, `out of axes they stop ${JSON.stringify(few)}`);
    await fresh({ironAxe: 30, cookedFish: 300, oakLog: 0}); await G(`S.forestWorld.crew = {off: {willow: true}, keep: {oakLog: 100}}; 1`); await away(4);
    expect(await G(`S.inv.oakLog >= 100 && S.inv.oakLog < 104 && S.inv.willowLog === 0`), 'and they keep to the trees and amounts you chose');

    console.log('Saves');
    await G(`S.forestWorld.crew = {off: {willow: true}, keep: {oakLog: 250}}; save(); 1`); await start();
    expect(await G(`S.forestWorld.crew.off.willow === true && S.forestWorld.crew.keep.oakLog === 250`), 'your choices are saved');
    await G(`SCREEN.message && SCREEN.close(); delete S.forestWorld.crew; ROSTER.list('forest').forEach(w => { w.axe = null; }); S.inv.ironAxe = 9; save(); 1`); await start(); await page.waitForTimeout(1500);
    expect(await G(`FCREW.on(CFG.trees[0]) && FCREW.limit('oakLog') === YARD.cap('oakLog') && !!WORKERINFO.forestAxe(0)`), 'a save from before: every tree on, and everyone gets an axe');
    expect(!errors.length, 'no errors ' + errors.join('\n'));
  } finally { await browser.close(); }
  console.log(failures ? `${failures} FAILED` : 'Forest: all fine.');
  process.exit(failures ? 1 : 0);
})();
