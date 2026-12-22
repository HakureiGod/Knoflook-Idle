#!/usr/bin/env node
// Save-loading check: builds the game, opens it in a headless browser, and loads each old save in tests/saves/
// to make sure it still loads without errors (GAME.md: old saves must keep loading).
//
//   node tests/save-loading.js            build, then check
//   node tests/save-loading.js --no-build check the index.html that is already there
//
// Needs Node and Playwright with Chromium (npm i -D playwright && npx playwright install chromium), and Python 3
// for the build.
//
// The saves:
//   v0.5.json                made by the v0.5 build (commit cdcab10): two mine Workers from before traits, a
//                            Workshop, some ores and xp
//   ranch-before-farm.json   the v0.5 save with the Farm and the Ranch bought from before the Ranch became the Farm's
//                            pens: chickens and a cow with products waiting (the old "stock"), a growing plot
//   crystal-idle-legacy.json a very old save under the old name "crystal-idle-v1": "gens" for miners, ticket
//                            shards, the woodcutter's axe, Mining Power from before 60 levels, no Surface shop entry
// To add a save: copy it from the browser (localStorage, key knoflook-idle-v1) into tests/saves/ and add it to SAVES.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'index.html'), URL = 'http://knoflook.test/';
const read = f => JSON.parse(fs.readFileSync(path.join(__dirname, 'saves', f), 'utf8'));

// Each save: the file, the storage key it's put under, and what must be true of S once it's loaded.
const SAVES = [
  {file: 'v0.5.json', key: 'knoflook-idle-v1', check(S, saved){
    expect(S.depth >= saved.depth, `depth went down: ${S.depth} < ${saved.depth}`);   // (Auto mine keeps digging)
    expect(S.gold >= saved.gold, `gold went down: ${S.gold} < ${saved.gold}`);
    expect(S.inv.copper >= saved.inv.copper, 'copper was lost');
    expect(S.shop.furnace, 'the Workshop was lost');
    const names = (S.workers || []).map(w => w.name);
    expect(names.includes('Old Bert'), `Worker "Old Bert" is missing (Workers: ${names.join(', ') || 'none'})`);
    for(const w of S.workers) expect(w.traits && Object.keys(w.traits).length, `${w.name} got no trait`);
    expect(S.saveVersion >= 7, `the save upgrades did not all run (saveVersion ${S.saveVersion})`);
    expect(S.operators && S.ridersFilled, 'the station and Drill Worker upgrades did not run');
  }},
  {file: 'ranch-before-farm.json', key: 'knoflook-idle-v1', check(S, saved){
    expect(S.shop.ranch && S.shop.farm, 'the Farm or its pens were lost');
    expect(S.ranch.chicken.list?.length === 2 && S.ranch.cow.list?.length === 1, 'animals were lost');
    expect(S.ranch.chicken.stock === undefined && S.ranch.chicken.goods?.egg >= 3, `the waiting eggs did not move into goods (${JSON.stringify(S.ranch.chicken)})`);
    expect(S.ranch.cow.goods?.milk >= 1, 'the waiting milk was lost');
    expect(S.ranch.chicken.list.every(a => a.name && a.color && a.happy >= 0 && a.happy <= 100), 'an animal without a name, color or happiness');
    expect(S.farm.plots['0:0:0']?.seed === 'wheatSeed', 'the growing plot was lost');
    expect(Object.values(saved.farm.plots).some(p => p.dirty) && !Object.values(S.farm.plots).some(p => p.dirty), 'a harvested plot is still messy');
  }},
  {file: 'crystal-idle-legacy.json', key: 'crystal-idle-v1', check(S, saved){
    expect(S.depth >= saved.depth, `depth went down: ${S.depth} < ${saved.depth}`);   // (time away can dig deeper)
    expect(S.gens === undefined && S.miners.automine === 2, 'old "gens" did not become miners');
    expect(S.workers?.filter(w => w.job === 'mine').length === 2, 'the two old Workers did not become roster records');
    expect(!S.inv.ticketShard && S.inv.workerTicket >= 1, 'ticket shards did not become worker tickets');
    expect(S.axe === undefined, 'the old axe is still in the save');
    expect(S.shop.surface, 'a Workshop owner lost the Surface');
    expect(Number.isInteger(S.gold) && S.gold >= 9000, `gold is ${S.gold}`);
    expect(S.saveVersion >= 7, `the save upgrades did not all run (saveVersion ${S.saveVersion})`);
  }},
];

let failures = 0, current = '';
function expect(ok, why){ if(!ok){ failures++; console.log(`  FAIL ${current}: ${why}`); } }

// The built page, with a test hook: the game's code is a module, so S and friends aren't on window by themselves.
function hooked(){
  const html = fs.readFileSync(GAME, 'utf8');
  const start = html.indexOf('<script type="module">'), end = html.indexOf('</script>', start);
  if(start < 0 || end < 0) throw new Error('index.html: the game\'s <script type="module"> was not found');
  return html.slice(0, end) + '\nwindow.__G = {get S(){ return S; }, save, CFG};\n' + html.slice(end);
}

// Open the game (with these things in storage first) and gather every error it throws.
async function open(browser, html, storage = {}){
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  page.on('console', m => { if(m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.route(URL + '**', r => r.fulfill({contentType: 'text/html', body: html}));
  await page.addInitScript(s => { if(!sessionStorage.seeded){ sessionStorage.seeded = 1; for(const k in s) localStorage.setItem(k, s[k]); } }, storage);
  await page.goto(URL);
  // (the hook is set at the end of the game's code, so it's only there once start-up got all the way through)
  const started = await page.waitForFunction(() => window.__G, null, {timeout: 15000}).then(() => true, () => false);
  if(!started) errors.unshift('the game did not finish starting');
  else await page.waitForTimeout(3000);   // (let the game run: the loop, offline progress, the first draws)
  return {page, errors, started};
}

(async () => {
  if(!process.argv.includes('--no-build')){
    console.log('Building…');
    execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['build.py'], {cwd: ROOT, stdio: 'inherit'});
  }
  const html = hooked(), browser = await chromium.launch();
  try{
    current = 'new game'; console.log('A new game');
    { const {page, errors, started} = await open(browser, html);
      for(const e of errors) expect(false, e);
      if(!started) throw new Error('A new game did not start: stopping here.');
      const S = await page.evaluate(() => window.__G.S);
      expect(S && S.depth === 0 && S.gold >= 0, 'a new game did not start');
      expect(S.saveVersion >= 7, 'a new game did not start with the latest save version'); await page.close(); }

    for(const t of SAVES){
      current = t.file; console.log(`Old save: ${t.file} (under ${t.key})`);
      const saved = read(t.file);
      const {page, errors, started} = await open(browser, html, {[t.key]: JSON.stringify(saved)});
      for(const e of errors) expect(false, e);
      if(!started){ await page.close(); continue; }
      const S = await page.evaluate(() => window.__G.S);
      t.check(S, saved);
      // It saves again under today's name, and that save reads back (the next load starts from it).
      const back = await page.evaluate(() => { window.__G.save(); return localStorage.getItem(window.__G.CFG.saveKey); });
      let again = null; try{ again = JSON.parse(back); }catch(_){}
      expect(again && again.depth === S.depth, 'the game did not save it again under ' + (await page.evaluate(() => window.__G.CFG.saveKey)));
      if(t.key !== 'knoflook-idle-v1') expect(await page.evaluate(k => localStorage.getItem(k) === null, t.key), `the old save under ${t.key} was not moved`);
      await page.close();
    }
  }finally{ await browser.close(); }
  console.log(failures ? `\n${failures} problem(s).` : '\nAll saves loaded.');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
