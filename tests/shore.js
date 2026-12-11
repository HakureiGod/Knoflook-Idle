#!/usr/bin/env node
// Shore check: builds the game, loads the v0.5 save with the lake bought, pays for every level of the Shore's four
// buildings (CFG.fishing.shore) and checks what each one does: the pier's squares in the lake's map, the Boathouse's
// room for boats, the lighthouse's view, a Smokery rack turning a fish into smoked fish (also by the clock), and that
// it all survives a reload. Screenshots go to tests/out/ (shore-lake.png, shore-window.png).
//
//   node tests/shore.js            build, then check
//   node tests/shore.js --no-build check the knoflook-idle.html that is already there
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'knoflook-idle.html'), URL = 'http://knoflook.test/';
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
