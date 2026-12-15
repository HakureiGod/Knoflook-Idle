#!/usr/bin/env node
// Shore check: builds the game, loads the v0.5 save with the lake bought, pays for every level of the Shore's four
// buildings (CFG.fishing.shore) and checks what each one does: the pier's squares in the lake's map, the Boathouse's
// room for boats, the lighthouse's view, a Smokery rack turning a fish into smoked fish (also by the clock), and that
// it all survives a reload. Screenshots go to tests/out/ (shore-lake.png, shore-window.png).
//
//   node tests/shore.js            build, then check
//   node tests/shore.js --no-build check the index.html that is already there
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'index.html'), URL = 'http://knoflook.test/';
const OUT = path.join(__dirname, 'out');
let failures = 0;
function expect(ok, why){ if(!ok){ failures++; console.log('  FAIL: ' + why); } else console.log('  ok: ' + why); }
function hooked(){
  const html = fs.readFileSync(GAME, 'utf8'), at = html.indexOf('// ===== START =====');
  return html.slice(0, at) + 'window.__G = code => eval(code);\n' + html.slice(at);
}
async function open(browser, html, storage){
  const page = await browser.newPage({viewport: {width: 420, height: 860}}), errors = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  page.on('console', m => { if(m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.route(URL + '**', r => r.fulfill({contentType: 'text/html', body: html}));
  await page.addInitScript(s => { if(!sessionStorage.seeded){ sessionStorage.seeded = 1; for(const k in s) localStorage.setItem(k, s[k]); } }, storage);
  await page.goto(URL);
  await page.waitForFunction(() => window.__G, null, {timeout: 15000});
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.__G('SCREEN.message && SCREEN.close()'));
  return {page, errors, G: code => page.evaluate(c => window.__G(c), code)};
}

(async () => {
  if(!process.argv.includes('--no-build')) execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['build.py'], {cwd: ROOT, stdio: 'inherit'});
  fs.mkdirSync(OUT, {recursive: true});
  const html = hooked(), browser = await chromium.launch();
  const save = fs.readFileSync(path.join(__dirname, 'saves', 'v0.5.json'), 'utf8');
  try{
    let {page, errors, G} = await open(browser, html, {'knoflook-idle-v1': save});
    expect(await G('SHORE.lvl("pier") === 0 && SHORE.lvl("smokery") === 0'), 'an old save starts with nothing built');
    await G(`S.gold = 1e9; for(const st of CFG.stations) S.shop[st.id] = true; for(const s of CFG.shop) S.shop[s.id] = true;
      S.xp.fishing = 1e7; for(const id of ['oakLog','willowLog','mapleLog','yewLog','elderLog','rock','granite','slate','marble','basalt']) S.inv[id] = 1000;
      S.inv.carp = 5; S.inv.fish = 5; save();`);
    await G("SCREEN.open('fishing')"); await page.waitForTimeout(800);
    const before = await G('POND.map().grid.filter(c => c === 3).length');
    const cap0 = await G("capOf(minerOf('fishWorker'))");
    await G('SHORE.show()');
    for(let k = 0; k < 3; k++) for(const id of ['pier', 'boathouse', 'lighthouse', 'smokery']) await G(`SHORE.build('${id}')`);
    expect(await G('SHORE.IDS.every(id => SHORE.lvl(id) === 3)'), 'every building reaches level 3');
    const after = await G('POND.map().grid.filter(c => c === 3).length');
    expect(after > before, `the pier adds bridge squares (${before} → ${after})`);
    expect(await G('POND.fish.every(f => POND.isWater(f.x, f.d))'), 'no fish left on the planks');
    expect(await G("capOf(minerOf('fishWorker'))") === cap0 + 3, 'the Boathouse makes room for 3 more boats');
    expect(await G('SHORE.boatTime() < 1 && SHORE.see() > 0 && POND.L.fog > CFG.fishing.lake.fog'), 'boats faster, see further, haze further');
    expect(await G("SHORE.scenery().length === 3"), 'three buildings stand at the lake');
    // The Smokery: a carp on a rack, finished by the clock.
    const logs = await G('S.inv.oakLog');
    await G("SHORE.smoke('carp')");
    expect(await G("S.shore.racks.filter(Boolean).length") === 5, 'carp go on the free racks (5 carp, 6 racks)');
    expect(await G('S.inv.oakLog') === logs - 5, 'each rack takes an oak log');
    await G('S.shore.racks.forEach(r => r && (r.end = Date.now() - 1)); SHORE.update()');
    expect(await G('S.inv.smokedFish') === 15, 'five carp smoke into 15 smoked fish');
    expect(await G("RAID.supplyItems().some(it => it.id === 'smokedFish') && !CRAFTERS.cooking.recipes?.().some?.(r => r.id === 'smokedFish')"), 'smoked fish goes in the raid chest, not made at Cooking');
    await G("SHORE.smoke('fish')"); await G('SHORE.fill()');
    await page.screenshot({path: path.join(OUT, 'shore-window.png')});
    await G('SCREEN.close(); SCREEN.open("fishing")'); await page.waitForTimeout(1500);
    await page.screenshot({path: path.join(OUT, 'shore-lake.png')});
    // The fishing screen's buttons (0.8.2): a bottom row, no rod, chum or camera button; Back to mine top left.
    expect(await G("['chumBtn', 'viewBtn', 'rodBtn'].every(id => !document.getElementById(id))"), 'no Chum, Camera or Rod button');
    const row = await page.evaluate(() => ['baitBtn', 'fishLogBtn', 'fishWaterBtn', 'fishInfoBtn', 'inboxBtn'].map(id => document.getElementById(id).getBoundingClientRect()).map(b => Math.round(b.bottom)));
    expect(row.every(y => Math.abs(y - row[4]) <= 1), 'the fishing buttons sit in one row with the Inbox ' + JSON.stringify(row));
    const bk = await page.evaluate(() => [document.getElementById('pondBack').getBoundingClientRect(), document.querySelector('.goldc').getBoundingClientRect()].map(b => [Math.round(b.left), Math.round(b.top), Math.round(b.bottom)]));
    expect(bk[0][0] < 20 && bk[0][1] < 20 && bk[0][2] <= bk[1][1] + 2, 'Back to mine at the top left, above the gold ' + JSON.stringify(bk));
    await G("POND.hint('test')"); const hy = await page.evaluate(() => [document.getElementById('pondHint').getBoundingClientRect().bottom, document.getElementById('baitBtn').getBoundingClientRect().top]);
    expect(hy[0] <= hy[1] + 2 && hy[0] > hy[1] - 120, 'the hint is at the bottom, just above the buttons ' + JSON.stringify(hy));
    expect(!(await G("'toggleView' in POND || 'throwChum' in POND")) && !(await G("!!itemOf('chum')")), 'first person and chum are gone');
    await G("S.inv.rodBamboo = 0; for(const r of ROD.list()) S.inv[r.id] = 0; S.inv[ROD.list()[1].id] = 1; S.inv[ROD.list()[0].id] = 1");
    expect(await G("ROD.current() === ROD.list()[1]"), 'the best rod you have is used by itself');
    await page.click('#fishLogBtn'); await page.waitForTimeout(400);
    expect(await G(`new Set([...document.querySelectorAll('.fishsq')].map(b => b.dataset.fishpage)).size`) === await G('CFG.fishItems.length') && !(await page.textContent('#screenBody')).includes('Biting well'), 'the log: a square for every fish, no info at the top');
    expect(await G(`document.querySelectorAll('.fishgroup').length`) >= 2 && /^Lake/.test(await G(`document.querySelector('.fishgroup').textContent`)), 'the log: sorted by water, a heading for each');
    await page.click('.fishsq'); await page.waitForTimeout(300); expect(await page.isVisible('.fishpage'), 'a square opens its fish page');
    await G('SLOTPOP.close(); SCREEN.shut()'); await page.waitForTimeout(400);
    await page.click('#fishWaterBtn'); await page.waitForTimeout(400); expect(await page.locator('.wtabs [data-ptab]').count() === await G('POND.waters().length') && await page.locator('#waterView').count() === 1, 'Waters: its own window, a tab for each water');
    await G('SCREEN.shut()'); await page.waitForTimeout(400);
    await page.click('#fishInfoBtn'); await page.waitForTimeout(400); expect(/market/i.test(await page.textContent('#screenBody')), 'Info: the forecast and market');
    await G('SCREEN.shut()'); await page.waitForTimeout(400);
    // 0.9.1: tabs, the shop's squares and the lantern, boats under bridges, only this area's numbers
    await G('POND.tab.shop = "trade"; POND.openShop()'); await page.waitForTimeout(400);
    expect(await G("POND.tab.shop") === 'buy' && await page.locator('.shopgrid .shopsq').count() > 4, 'the shop opens on Buy: squares');
    const rowsN = await page.evaluate(() => new Set([...document.querySelectorAll('.shopgrid .shopsq')].map(b => Math.round(b.getBoundingClientRect().top))).size);
    expect(rowsN === 2, 'two rows of squares, scrolling sideways (rows: ' + rowsN + ')');
    await G("S.inv.fishTicket = 100"); await page.click('[data-fshopitem="lantern"]'); await page.waitForTimeout(300);
    await page.locator('.slotpop [data-fshop="lantern"]').click(); await page.waitForTimeout(300);
    expect(await G('S.fishLantern') && await G('POND.tab.shop') === 'buy', 'the lantern bought from its square');
    await page.click('[data-ptab="shop:tasks"]'); await page.waitForTimeout(300); expect(await page.locator('.ptabs .on').textContent() === "Today's tasks", "the Today's tasks tab");
    await G('SCREEN.shut()'); await page.waitForTimeout(400);
    await G('POND.showLog()'); await page.waitForTimeout(400);
    expect(await page.locator('.ptabs button').count() >= 6 && await page.locator('.fishsq').count() > 0 && !(await page.textContent('#screenBody')).includes("This week's contest"), 'the fish log: the log, the rest on tabs');
    await page.click('[data-ptab="log:contest"]'); await page.waitForTimeout(300); expect((await page.textContent('#screenBody')).includes("This week's contest"), 'the Contest tab');
    await G('SCREEN.shut()'); await page.waitForTimeout(400);
    await G('POND.pickBait()'); await page.waitForTimeout(400);
    expect(await page.locator('.ptabs button').count() >= 4, 'Tackle: tabs');
    await page.click('[data-ptab="bait:hook"]'); await page.waitForTimeout(300); expect(await page.locator('[data-tackle^="hook:"]').count() > 0 && await page.locator('[data-tackle^="line:"]').count() === 0, 'the Hook tab shows hooks only');
    await G('SCREEN.shut()'); await page.waitForTimeout(400);
    expect(await G("POND.map().under.some(Boolean)") && !(await G("(() => { const c = POND.center(22, 33); return POND.walkable(c.x, c.d, 'boat'); })()")), 'boats can go under the river bridges, not through the pier');
    await G("FX.live.length = 0; FX.hit(document.getElementById('shaft'), 5)"); expect(await G('FX.live.length') === 0, "the mine's numbers don't show over the lake");
    // 0.10.0: activity spots, strikes, tension play, the weigh-in
    const sp = await G(`(() => { const m = POND.me, p = POND.center(14, 44); m.mode = 'boat'; m.x = p.x; m.d = p.d; POND.line = null; POND.spots = [];
      for(let k = 0; k < 40; k++){ const d = m.d + 60 + k * 3; if(POND.isWater(m.x, d)){ POND.spots.push({x: m.x, d, kind: 'bubbles', t: 3, life: 999, vx: 0, vd: 0}); break; } }
      const s = POND.spots[0]; POND.cast(s.x + 15, s.d); POND.line.t = 0; POND.stepLine(0.01); const near = POND.line.hot;
      POND.line = null; POND.cast(s.x + 1, s.d); POND.line.t = 0; POND.stepLine(0.01); return {near, gone: !POND.spots.length}; })()`);
    expect(sp.near === 'bubbles' && sp.gone, 'a cast near the bubbles is in them; right on top scatters them ' + JSON.stringify(sp));
    const strike = await G(`(() => { const P = POND.P(), f = POND.newFish({x: POND.me.x, d: POND.me.d + 20}); POND.fish.push(f); const go = t => { POND.line = {x: f.x, d: f.d, state: 'bite', t, fish: f}; POND.hook(); return POND.line; };
      const a = go(P.biteWindow), b = go(P.biteWindow * 0.2); return {perfectCalm: a.calm > 0, perfectProg: a.progress, lateProg: b.progress}; })()`);
    expect(strike.perfectCalm && strike.perfectProg > strike.lateProg, 'a perfect strike: a calm start, further in than a late one ' + JSON.stringify(strike));
    const tp = await G(`(() => { const c = POND.line; c.fs = null; c.calm = 0; POND.held = true; const run = ten => { c.progress = 0.4; c.tension = ten; POND.fight(c, 0.1); return c.progress - 0.4; };
      const sweet = run(0.5), loose = run(0.05); c.phase = 'pull'; c.fs = POND.P().fights.heavy; POND.held = false; c.progress = 0.6; c.tension = 0; c.slack = 0; c.pt = 9;
      for(let i = 0; i < 30 && POND.line; i++) POND.fight(c, 0.1); return {sweet, loose, lost: !POND.line}; })()`);
    expect(tp.sweet > tp.loose && tp.lost, 'reeling in the sweet band is faster; slack in a run throws the hook ' + JSON.stringify(tp));
    // the reel's drag: held near the top, the line climbs slowly instead of snapping at once
    const dg = await G(`(() => { const P = POND.P(), f = POND.newFish({x: POND.me.x, d: POND.me.d + 20}); POND.fish.push(f); POND.line = {x: f.x, d: f.d, state: 'bite', t: P.biteWindow, fish: f}; POND.hook(); const c = POND.line; Object.assign(c, {fs: null, calm: 0, progress: 0.5, tension: 0.85, slack: 0}); POND.held = true; for(let i = 0; i < 10; i++) POND.fight(c, 0.1); const r = {t: c.tension, on: POND.line === c, drag: c.dragging}; POND.held = false; POND.line = null; return r; })()`);
    expect(dg.on && dg.t < 1 && dg.drag, 'the reel\'s drag: a second held near the top doesn\'t snap the line ' + JSON.stringify(dg));
    await G(`(() => { const f = POND.newFish({x: POND.me.x, d: POND.me.d + 10}); POND.fish.push(f); POND.landed({fish: f, from: {x: f.x, d: f.d}}); return 1; })()`);
    expect(await G('POND.showcase && POND.showcase.t < 0.5'), 'a catch starts the weigh-in');
    await page.waitForTimeout(2200); expect(await G('!POND.showcase || !!POND.showcase.fanfare || !(POND.showcase.isNew || POND.showcase.record || POND.showcase.medal)'), 'and a fanfare for something special');
    for(const e of errors) expect(false, e);
    const saved = await page.evaluate(() => { window.__G('save()'); return localStorage.getItem('knoflook-idle-v1'); });
    await page.close();
    ({page, errors, G} = await open(browser, html, {'knoflook-idle-v1': saved}));
    expect(await G('SHORE.IDS.every(id => SHORE.lvl(id) === 3) && S.shore.racks.filter(Boolean).length === 5'), 'the shore and its racks are kept in the save');
    for(const e of errors) expect(false, e);
    await page.close();
  }finally{ await browser.close(); }
  console.log(failures ? `\n${failures} problem(s).` : '\nThe shore works.');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
