#!/usr/bin/env node
// Dev tools check: builds the game, loads the v0.5 save, opens the Dev tools from Settings, turns dev mode on (a copy
// of the save in the dev slot), runs every tool (unlocks, jumps to every area, region, ledge, ground, water and
// Dungeon boss, items, Workers and traits, time, weather, season, skip time, speeds, settings tweaks and switches),
// shows every tab, then turns dev mode off again. Fails on any error the game throws, and if the real save changed
// at all while dev mode was on. Screenshots of the tabs go to tests/out/ (not kept in git).
//
//   node tests/dev.js            build, then check
//   node tests/dev.js --no-build check the index.html that is already there
//
// The password isn't in the repo: set KNOFLOOK_DEV_PASS to check the password box too (otherwise the check unlocks
// the tools directly and only tries a wrong password).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'index.html'), URL = 'http://knoflook.test/';
const OUT = path.join(__dirname, 'out'), REAL = 'knoflook-idle-v1', SLOT = 'knoflook-idle-dev';

let failures = 0, current = '';
function expect(ok, why){ if(!ok){ failures++; console.log(`  FAIL ${current}: ${why}`); } }

function hooked(){
  const html = fs.readFileSync(GAME, 'utf8'), at = html.indexOf('// ===== START =====');
  if(at < 0) throw new Error('index.html: "// ===== START =====" was not found');
  return html.slice(0, at) + 'window.__G = code => eval(code);\n' + html.slice(at);
}

(async () => {
  if(!process.argv.includes('--no-build')){
    console.log('Building…');
    execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['build.py'], {cwd: ROOT, stdio: 'inherit'});
  }
  fs.mkdirSync(OUT, {recursive: true});
  const html = hooked(), browser = await chromium.launch();
  const save = fs.readFileSync(path.join(__dirname, 'saves', 'v0.5.json'), 'utf8');
  const page = await browser.newPage({viewport: {width: 420, height: 860}}), errors = [];
  page.on('pageerror', e => errors.push(current + ': ' + (e.stack || e.message)));
  page.on('console', m => { if(m.type() === 'error') errors.push(current + ': console: ' + m.text()); });
  await page.route(URL + '**', r => r.fulfill({contentType: 'text/html', body: html}));
  await page.addInitScript(s => { if(!sessionStorage.seeded){ sessionStorage.seeded = 1; localStorage.clear(); localStorage.setItem('knoflook-idle-v1', s); } }, save);
  const G = code => page.evaluate(c => window.__G(c), code);
  const ready = async () => { await page.waitForFunction(() => window.__G, null, {timeout: 15000}); await page.waitForTimeout(1200); await G('SCREEN.message && SCREEN.close()'); };
  const shot = name => page.screenshot({path: path.join(OUT, 'dev-' + name + '.png')});
  try{
    await page.goto(URL); await ready();

    current = 'password';
    await G('SIDEMENU.set(true)'); await page.waitForTimeout(400);
    await page.click('#settingsBtn'); await page.waitForTimeout(400);
    expect(await page.isVisible('#devPass'), 'no password box in Settings');
    await page.fill('#devPass', 'not the password'); await page.click('#devGo');
    expect((await page.textContent('#devPassNote')).includes('Wrong'), 'a wrong password was not refused');
    expect(!(await G('DEVMODE.st.unlocked')), 'a wrong password unlocked the tools');
    if(process.env.KNOFLOOK_DEV_PASS){
      await page.fill('#devPass', process.env.KNOFLOOK_DEV_PASS); await page.click('#devGo'); await page.waitForTimeout(300);
      expect(await G('DEVMODE.st.unlocked'), 'the right password did not unlock the tools');
    } else await G("DEVMODE.set('unlocked', true); DEV.settingsBox(); DEV.open()");
    await page.waitForTimeout(400);
    expect(await page.isVisible('#devWin'), 'the Dev tools window did not open');
    await shot('mode-off');
    // The other tabs refuse to work with dev mode off.
    await G("DEV.act('tab', 'items')");
    expect((await page.textContent('#devWin')).includes('Turn dev mode on first'), 'tools work outside dev mode');
    const goldBefore = await G('S.gold'); await G("DEV.act('gold', '1000')");
    expect(await G('S.gold') === goldBefore, 'gold was given outside dev mode');
    await G("DEV.act('tab', 'mode')");

    current = 'dev mode on';
    await page.click('[data-dev=modeOn][data-v=copy]');
    await page.waitForTimeout(500); await ready();
    expect(await G('DEVMODE.on'), 'dev mode is not on after the reload');
    expect(await G('CFG.saveKey') === SLOT, 'the dev save slot is not in use');
    expect(await page.isVisible('#devBadge'), 'no DEV badge');
    const real = await page.evaluate(k => localStorage.getItem(k), REAL);
    expect(real && JSON.parse(real).depth === JSON.parse(await page.evaluate(k => localStorage.getItem(k), SLOT)).depth, 'the dev slot is not a copy of the save');

    // Every tool.
    const ACTIONS = [
      ['unlock all', "DEV.open(); DEV.act('all')"],
      ['depth', "DEV.act('depth', '250'); DEV.act('depth', 'boss'); DEV.act('depth', '1000'); DEV.act('depth', '120'); if(S.depth !== 120 || S.bossesBeaten !== 1 || S.layer !== 2) throw new Error('the depth jump did not land')"],
      ['skills', "DEV.act('skills', '50'); document.getElementById('dev-sk-mining') && 0"],
      ['shop toggles', "DEV.act('own', 'quarry'); DEV.act('own', 'quarry'); DEV.act('boat')"],
      ['animals', "DEV.tab = 'unlock'; DEV.fill(); document.getElementById('dev-an-cow').value = 3; DEV.act('animals', 'cow')"],
      ['shore', "DEV.act('shore', 'pier:3'); DEV.act('shore', 'smokery:2')"],
      ['base', "DEV.tab = 'unlock'; DEV.fill(); document.getElementById('dev-base').value = 2; DEV.act('base')"],
      ['ascension', "DEV.tab = 'unlock'; DEV.fill(); DEV.act('asc')"],
      ['gold', "DEV.act('gold', '1000000000')"],
      ['items', "DEV.tab = 'items'; DEV.fill(); for(const g of DEV.ITEM_GROUPS) if(CFG[g]?.length){ DEV.act('group', g); DEV.act('giveAll', '10'); } DEV.act('give', 'bomb:5')"],
      ['workers', "DEV.tab = 'crew'; DEV.fill(); document.getElementById('dev-wRarity').value = 'legendary'; document.getElementById('dev-wTrait').value = CFG.workerTraits.rare[0].id; DEV.act('worker', '5'); DEV.act('maxUp', 'all'); DEV.act('heal')"],
      ['traits', "const w = ROSTER.all()[0]; DEV.fill(); const sel = document.querySelector('[data-devsel=born][data-v=\"' + w.id + '\"]'); sel.value = CFG.workerTraits.born[1].id; DEV.change(sel); const e = document.querySelector('[data-devsel=earn][data-v=\"' + w.id + '\"]'); e.value = CFG.workerTraits.earned[0].id; DEV.change(e); DEV.act('unearn', w.id + ':' + CFG.workerTraits.earned[0].id)"],
      ['world', "for(const p of ['Dawn', 'Day', 'Dusk', 'Night']) DEV.act('time', p); DEV.act('weather', 'rain'); DEV.act('season', 'winter'); DEV.act('season', '')"],
      ['skip time', "DEV.act('skip', '3600'); SCREEN.message && SCREEN.close()"],
      ['speeds', "DEV.act('speed', '4'); DEV.act('xp', '10')"],
      ['tweaks', "DEV.tab = 'tweaks'; DEV.fill(); DEV.act('cfgGo', 'dungeon.timer'); const i = document.querySelector('[data-devcfg=\"dungeon.timer.normal\"]'); i.value = 30; DEV.change(i); DEV.act('cfgGo', 'stations'); DEV.act('cfgGo', 'stations.0'); DEV.act('cfgGo', '')"],
      ['toggles', "for(const [id] of DEV.TOGGLES) DEV.act('toggle', id)"],
    ];
    for(const [name, code] of ACTIONS){
      current = name;
      await G('$("devWin") || DEV.open()');
      await G(code).catch(e => errors.push(name + ': ' + e.message));
      await page.waitForTimeout(400);
    }
    current = 'checks';
    expect(await G("SKILLS.level('mining')") === 50, 'skills were not set');
    expect(await G('S.gold') >= 1e9, 'gold was not given');
    expect(await G("CFG.dungeon.timer.normal") === 30, 'the settings tweak did not apply');
    expect(await G("WTRAITS.of(ROSTER.all()[0]).id") === await G('CFG.workerTraits.born[1].id'), 'the born trait did not change');
    expect(await G("ROSTER.all().filter(w => w.perks?.rarity === 'legendary' && w.traits.born === CFG.workerTraits.rare[0].id).length") >= 5, 'the new Workers are wrong');

    // Every place to go (with the switches on: no harm, no timer).
    const GO = [
      ...['woodcutting', 'fishing', 'farm', 'hunting', 'dungeon', 'raid', 'quarry'].map(id => ['area ' + id, `DEV.act('area', '${id}')`]),
      ...(await G('CFG.forestLife.regions.map(r => r.id)')).map(id => ['region ' + id, `DEV.act('region', '${id}')`]),
      ['region boss', `DEV.act('regionBoss', CFG.forestLife.regions[0].id)`],
      ...(await G('QUARRY.ledges().map(l => l.id)')).map(id => ['ledge ' + id, `DEV.act('ledgeBoss', '${id}')`]),
      ...(await G('CFG.hunt.grounds.map(g => g.id)')).map(id => ['ground ' + id, `DEV.act('ground', '${id}')`]),
      ...(await G('POND.waters().map(w => w.id)')).map(id => ['water ' + id, `DEV.act('water', '${id}')`]),
      ['dungeon floor 37', "DEV.act('floor', '37')"],
      ...[10, 20, 30, 40, 50, 60, 70].map(f => ['dungeon boss ' + f, `DEV.act('floor', '${f}')`]),
      ['raid', "DEV.act('raidGo')"],
    ];
    for(const [name, code] of GO){
      current = name;
      await G(code).catch(e => errors.push(name + ': ' + e.message));
      await page.waitForTimeout(900);
      if(name === 'dungeon boss 10'){
        expect(await G("DUNGEON.run?.room") === 'boss', 'a boss floor did not start in the boss room');
        await shot('dungeon-boss');
      }
      if(name === 'ledge ' + 'foothills') expect(await G("QUARRY.ledge().id") === 'foothills', 'the quarry ledge was not picked');
    }
    await G('SCREEN.close(); FOREST.hide?.(); POND.hide?.()');

    // Every tab draws, and a screenshot of each.
    for(const [id] of await G('DEV.TABS')){
      current = 'tab ' + id;
      await G(`DEV.open(); DEV.act('tab', '${id}')`);
      await page.waitForTimeout(300);
      expect(!(await page.textContent('#devWin')).includes('hit a problem'), 'the tab failed to draw');
      await shot(id);
    }

    current = 'real save untouched';
    expect(await page.evaluate(k => localStorage.getItem(k), REAL) === real, 'the real save changed while dev mode was on');

    current = 'dev mode off';
    await G("DEV.act('tab', 'mode')");
    await page.click('[data-dev=modeOff]');
    await page.waitForTimeout(500); await ready();
    expect(!(await G('DEVMODE.on')), 'dev mode is still on');
    expect(await G('CFG.saveKey') === REAL, 'not back on the real save');
    expect(await G('CFG.dungeon.timer.normal') === 120, 'a tweak stayed on outside dev mode');
    expect(await G('S.depth') === JSON.parse(real).depth, 'the real save did not come back');
    expect(!(await page.isVisible('#devBadge')), 'the DEV badge stayed');
  }finally{
    for(const e of errors) expect(false, e);
    await browser.close();
  }
  console.log(failures ? `\n${failures} problem(s).` : '\nThe Dev tools worked, and the real save was not touched.');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
