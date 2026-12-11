#!/usr/bin/env node
// Areas check: builds the game, loads the v0.5 save with every Surface area bought and plenty of gold, then opens each
// area in turn (the forest, the lake, the farm, the ranch, the hunting grounds, the Dungeon with a run going, the raid
// with its boss summoned, the quarry, the Base and every Workshop station), lets it run a few seconds and fails on any
// error the game throws. Screenshots go to tests/out/ (not kept in git) so a change can be looked at.
//
//   node tests/areas.js            build, then check
//   node tests/areas.js --no-build check the knoflook-idle.html that is already there
//
// Needs the same as tests/save-loading.js (Node, Playwright with Chromium, Python 3).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'knoflook-idle.html'), URL = 'http://knoflook.test/';
const OUT = path.join(__dirname, 'out');

// Every area: how to open it (code run inside the game) and how long to let it run.
const AREAS = [
  {id: 'mine',     open: ''},
  {id: 'forest',   open: "SCREEN.open('woodcutting')"},
  {id: 'lake',     open: "SCREEN.open('fishing')"},
  {id: 'farm',     open: "SCREEN.open('farm')"},
  {id: 'ranch',    open: "SCREEN.open('ranch')"},
  {id: 'hunting',  open: "SCREEN.open('hunting')"},
  {id: 'dungeon',  open: "SCREEN.open('dungeon'); DUNGEON.enter()"},
  {id: 'raid',     open: "SCREEN.open('raid'); S.inv.cookedFish = 20; RAID.summon()"},
  {id: 'quarry',   open: "SCREEN.open('quarry')"},
  {id: 'base',     open: "BASE.show ? BASE.show() : 0"},
  // Time away with every area working: forest Workers, boats, a raid boss (each area's away catch-up).
  {id: 'away', open: "S.miners.woodWorker = 2; ROSTER.touch(); FOREST.show(); OFFLINE.remember(); OFFLINE.catchUp(3 * 3600)"},
  ...['furnace', 'anvil', 'cooking', 'crafting', 'sawmill', 'herbalist'].map(id => ({id, open: `SCREEN.open('${id}')`})),
];

// The save: v0.5 with everything bought (set after loading, through the test hook, so the game's own upgrades run).
const UNLOCK = `
  S.gold = 1e9; S.depth = Math.max(S.depth, 800);
  for(const st of CFG.stations) S.shop[st.id] = true;
  for(const s of CFG.shop) S.shop[s.id] = true;
  for(const k of Object.keys(S.xp || {})) S.xp[k] = Math.max(S.xp[k], 1e6);
  S.inv.oakLog = 500; S.inv.fishTicket = 50; S.inv.cookedFish = 20; S.inv.bomb = 5;
  save();`;

let failures = 0, current = '';
function expect(ok, why){ if(!ok){ failures++; console.log(`  FAIL ${current}: ${why}`); } }

// The built page with a test hook: window.__G(code) runs code inside the game's module.
function hooked(){
  const html = fs.readFileSync(GAME, 'utf8'), at = html.indexOf('// ===== START =====');
  if(at < 0) throw new Error('knoflook-idle.html: "// ===== START =====" was not found');
  return html.slice(0, at) + 'window.__G = code => eval(code);\n' + html.slice(at);
}

async function open(browser, html, storage){
  const page = await browser.newPage({viewport: {width: 420, height: 860}}), errors = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  page.on('console', m => { if(m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.route(URL + '**', r => r.fulfill({contentType: 'text/html', body: html}));
  await page.addInitScript(s => { if(!sessionStorage.seeded){ sessionStorage.seeded = 1; for(const k in s) localStorage.setItem(k, s[k]); } }, storage);
  await page.goto(URL);
  const started = await page.waitForFunction(() => window.__G, null, {timeout: 15000}).then(() => true, () => false);
  return {page, errors, started};
}

(async () => {
  if(!process.argv.includes('--no-build')){
    console.log('Building…');
    execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['build.py'], {cwd: ROOT, stdio: 'inherit'});
  }
  fs.mkdirSync(OUT, {recursive: true});
  const html = hooked(), browser = await chromium.launch();
  const save = fs.readFileSync(path.join(__dirname, 'saves', 'v0.5.json'), 'utf8');
  try{
    // Unlock everything once, keep that save for every area.
    current = 'unlock';
    let unlocked;
    { const {page, errors, started} = await open(browser, html, {'knoflook-idle-v1': save});
      if(!started) throw new Error('the game did not start: ' + errors.join('\n'));
      await page.waitForTimeout(1000);
      await page.evaluate(code => window.__G(code), UNLOCK);
      unlocked = await page.evaluate(() => localStorage.getItem('knoflook-idle-v1'));
      for(const e of errors) expect(false, e);
      await page.close(); }

    for(const a of AREAS){
      current = a.id; console.log(`Area: ${a.id}`);
      const {page, errors, started} = await open(browser, html, {'knoflook-idle-v1': unlocked});
      if(!started){ expect(false, 'the game did not start'); for(const e of errors) expect(false, e); await page.close(); continue; }
      await page.waitForTimeout(1200);   // (the welcome back message, offline progress)
      await page.evaluate(() => window.__G('SCREEN.message && SCREEN.close()'));
      if(a.open) await page.evaluate(code => window.__G(code), a.open).catch(e => errors.push('opening: ' + e.message));
      await page.waitForTimeout(3000);
      await page.screenshot({path: path.join(OUT, a.id + '.png')});
      for(const e of errors) expect(false, e);
      await page.close();
    }
  }finally{ await browser.close(); }
  console.log(failures ? `\n${failures} problem(s).` : '\nEvery area ran without errors.');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
