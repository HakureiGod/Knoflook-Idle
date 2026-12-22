#!/usr/bin/env node
// Messages check (MSG): a level up's plate (several levels at once as one, what it unlocks, the counter that waits for
// it), a new layer's band, the big moments' bands (bosses, raid, collection), cards (stacking, the same one again), tips (one at a time, low, clear of the buttons and the cards), and that nothing runs off the screen or over the
// counters, in every play area, on a large and a small phone. Screenshots: tests/out/msg-*.png.
//   node tests/messages.js [--no-build]
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'index.html'), URL = 'http://knoflook.test/', OUT = path.join(__dirname, 'out');
let failures = 0;
const expect = (ok, why) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${why}`); if(!ok) failures++; };
const AREAS = {forest: "SCREEN.open('woodcutting')", lake: "SCREEN.open('fishing')", farm: "SCREEN.open('farm')", hunting: "SCREEN.open('hunting')",
  dungeon: "SCREEN.open('dungeon'); DUNGEON.enter()", raid: "SCREEN.open('raid')", quarry: "SCREEN.open('quarry')", furnace: "SCREEN.open('furnace')", base: 'BASE.show()'};

(async () => {
  if(!process.argv.includes('--no-build')) execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['build.py'], {cwd: ROOT, stdio: 'inherit'});
  fs.mkdirSync(OUT, {recursive: true});
  const raw = fs.readFileSync(GAME, 'utf8'), at = raw.indexOf('// ===== START =====');
  const html = raw.slice(0, at) + 'window.__G = code => eval(code);\n' + raw.slice(at);
  const save = fs.readFileSync(path.join(__dirname, 'saves', 'v0.5.json'), 'utf8'), browser = await chromium.launch(), errors = [];
  const open = async viewport => {
    const page = await browser.newPage({viewport});
    page.on('pageerror', e => errors.push(e.stack || e.message));
    await page.route(URL + '**', r => r.fulfill({contentType: 'text/html', body: html}));
    await page.addInitScript(s => { if(!sessionStorage.seeded){ sessionStorage.seeded = 1; localStorage.setItem('knoflook-idle-v1', s); } }, save);
    await page.goto(URL); await page.waitForFunction(() => window.__G, null, {timeout: 15000}); await page.waitForTimeout(3200);   // (past the Welcome back card)
    const G = code => page.evaluate(c => window.__G(c), code);
    await G('SCREEN.message && SCREEN.close(); S.milestone = 1e6; S.rumor = null; 0');
    return {page, G};
  };
  const quiet = 'clearTimeout(MSG.big?.timer); MSG.queue = []; if(MSG.big) MSG.done(MSG.big); for(const c of [...MSG.cards]) MSG.drop(c); if(MSG.tipOn) MSG.dropTip(true); 0';
  // Every message inside the screen, its words inside its box; clear: also under the counters.
  const fits = page => page.evaluate(() => {
    const W = innerWidth, under = Math.max(...['gold', 'threatC'].map(id => document.getElementById(id).getBoundingClientRect().bottom)), bad = [];
    for(const m of document.querySelectorAll('.msg:not(.go)')){ const r = m.getBoundingClientRect();
      if(r.left < 0 || r.right > W + 1) bad.push('off the screen: ' + m.textContent);
      if(document.getElementById('screen').hidden && r.top < under) bad.push('over the counters: ' + m.textContent);
      for(const e of m.querySelectorAll('span, b, small')){ const q = e.getBoundingClientRect(); if(q.left < r.left - 1 || q.right > r.right + 1) bad.push('out of its box: ' + e.textContent); } }
    return bad.join(' / '); });
  // The tip in the lower half, clear of the other messages, and of the buttons too when no window is open.
  const low = page => page.evaluate(async () => {
    await Promise.all((document.querySelector('.mtip')?.getAnimations() || []).map(a => a.finished));   // (it slides up as it comes)
    const t = document.querySelector('.mtip')?.getBoundingClientRect(), s = document.querySelector('.stage').getBoundingClientRect(); if(!t) return 'no tip';
    const hits = r => r.height && r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top, bad = [];
    if(t.top < s.top + s.height / 2 - 1 || t.bottom > s.bottom) bad.push('not low on the screen');
    for(const m of document.querySelectorAll('#msgs .msg:not(.go)')) if(hits(m.getBoundingClientRect())) bad.push('over ' + m.textContent);
    if(document.getElementById('screen').hidden) for(const b of document.querySelectorAll('.stage button:not(#tap)')) if(hits(b.getBoundingClientRect())) bad.push('over the button ' + (b.id || b.textContent));
    return bad.join(' / '); });
  const mine = async (size, viewport) => {
    const {page, G} = await open(viewport), say = (ok, why) => expect(ok, `${size}: ${why}`);
    await G(quiet);
    await G(`(() => { for(const l of [28, 29, 30]) levelUp('mining', l); })()`); await page.waitForTimeout(1500);
    const p = await page.evaluate(() => [...document.querySelectorAll('.mplate')].map(e => e.textContent));
    say(p.length === 1 && /2730/.test(p[0]) && /Platinum ore/.test(p[0]) && /Quarry/.test(p[0]), 'three levels at once: one plate, 27 to 30, with what they unlock');
    await G(`BOSS.note('Bounty done!', 'Break 40 blocks'); 0`); await page.waitForTimeout(400);
    say(await page.locator('.mcard').count() === 1, 'a card beside it doesn\'t wait'); say(!(await fits(page)), 'all of it fits ' + await fits(page));
    await page.screenshot({path: path.join(OUT, `msg-level-${size}.png`)});
    await G(quiet); await page.waitForTimeout(300);
    // A real level up: the counter keeps the old level until the plate lands in it
    const lv = await G(`SKILLS.level('mining')`);
    await G(`SKILLS.add('mining', (SKILLS.info('mining').need - SKILLS.info('mining').have) / (BONUS.mult('xp') * AWAY.mult()) + 1)`); await page.waitForTimeout(700);
    const hud = () => page.evaluate(() => document.getElementById('skillHud').textContent);
    say((await hud()).includes(`Lvl ${lv} `), 'the counter waits for the plate');
    await page.waitForFunction(() => !document.querySelector('.mplate'), null, {timeout: 8000});
    await page.waitForFunction(want => document.getElementById('skillHud').textContent.includes(want), `Lvl ${lv + 1} `, {timeout: 4000}).catch(() => 0);
    say((await hud()).includes(`Lvl ${lv + 1} `), 'then shows the new level');
    // Cards
    await G(quiet); await page.waitForTimeout(250);
    await G(`for(let i = 0; i < 6; i++) BOSS.note('No cooked food', 'Cook fish or meat to heal'); 0`); await page.waitForTimeout(250);
    say(await page.locator('.mcard').count() === 1, 'the same card six times: one card');
    await G(`for(let i = 0; i < 6; i++) BOSS.note('Card ' + i, ''); 0`); await page.waitForTimeout(400);
    say(await page.locator('.mcard').count() === await G('CFG.messages.cards'), 'never more than so many');
    say(await page.evaluate(() => { const r = document.querySelector('.mcard').getBoundingClientRect(); return !document.elementFromPoint(r.left + 9, r.top + 9)?.closest('.msgs'); }), 'taps go through');
    // Tips: one at a time, the newest
    await G(quiet); await page.waitForTimeout(250);
    await G(`MSG.tip('The party is full', 'Tap someone to leave them home'); MSG.tip('No cooked food', 'Cook fish or meat to heal', {icon: 'cookedFish'}); 0`); await page.waitForTimeout(300);
    say(/^No cooked food/.test(await page.locator('.mtip').innerText()) && !(await low(page)), 'a tip takes the place of the last one, low on the screen ' + await low(page));
    await page.screenshot({path: path.join(OUT, `msg-tip-${size}.png`)});
    await page.waitForFunction(() => !document.querySelector('.mtip'), null, {timeout: 5000}).then(() => say(true, 'and goes by itself'), () => say(false, 'and goes by itself'));
    // Every layer's band
    await G(quiet); await page.waitForTimeout(250);
    await G('LAYER.next(); 0'); await page.waitForTimeout(1500);
    say(/Layer 2/.test(await page.evaluate(() => document.querySelector('.mband.layer1')?.textContent || '')), 'a new layer: its band');
    let bad = '';
    for(let n = 2; n <= 8; n++){
      await G(quiet); await page.waitForTimeout(260);
      await G(`S.layer = ${n - 1}; LAYER.next(); 0`); await page.waitForTimeout(1200);
      bad += await fits(page); if(n === 3) await page.screenshot({path: path.join(OUT, `msg-layer-${size}.png`)});
    }
    say(!bad, 'every layer\'s name and rule fit ' + bad);
    await page.close();
  };
  const areas = async (size, viewport, ids) => {
    for(const id of ids){
      const {page, G} = await open(viewport);
      await G(`S.gold = 1e9; S.depth = 800; S.layerTop = 790; for(const st of [...CFG.stations, ...CFG.shop]) S.shop[st.id] = true; for(const k of Object.keys(CFG.skills)) (S.xp ||= {})[k] = 1e6; SKILLS.memo = {}; S.inv.cookedFish = 20; 0`);
      await G(AREAS[id] + '; 0'); await page.waitForTimeout(900); await G(quiet); await page.waitForTimeout(250);
      await G(`BOSS.note('Greenwood boss beaten!', 'Pinewood is open (Woodcutting 20)'); levelUp('smithing', 20); 0`);
      await page.waitForFunction(() => document.querySelectorAll('.mcard:not(.go)').length === 2, null, {timeout: 4000}).catch(() => 0);
      const n = await page.locator('.mcard:not(.go)').count(); await G(`MSG.tip('No cooked food', 'Cook fish or meat to heal', {icon: 'cookedFish'}); clearTimeout(MSG.tipOn.timer); for(const c of MSG.cards) clearTimeout(c.timer); 0`);   // (they stay: the Lake draws slowly here)
      const bad = await low(page) + await fits(page);
      expect(n === 2 && !bad, `${size}: ${id}: messages show and fit ${bad}`);
      await page.screenshot({path: path.join(OUT, `msg-${id}-${size}.png`)});
      await page.close();
    }
  };
  // Big moments: a gold band with what you won, in the place it happens; a card when you're elsewhere
  const WINS = {
    mine: ['0', "S.depth = 100; BOSS.defeat()", /Mine boss.*gold.*Mining xp.*trophy/is], forest: [AREAS.forest, "FWORLD.fight = {boss: {id: 'greenwood', name: 'Ancient treant'}, x: 100, y: 100}; FWORLD.bossEnd(true)", /Ancient treant/i],
    quarry: [AREAS.quarry, 'QUARRY.boss = {x: 50, y: 50}; QUARRY.win()', /golem.*gold/is], raid: [AREAS.raid, 'RAID.data().horn = 1e9; RAID.summon(); RAID.boss().dmg = {mine: 5, forest: 5, hunt: 5, dungeon: 9}; RAID.win()', /First win.*gold.*raid token/is],
    dungeon: ["SCREEN.open('dungeon'); DUNGEON.enter(false, 10)", 'DGBOSS.beaten(DUNGEON.run)', /Boss of floor 10/i], milestone: ["SCREEN.open('dungeon'); DUNGEON.enter(false, 25)", 'DUNGEON.milestone(DUNGEON.run)', /Floor 25.*charm slot/is],
    lake: [AREAS.lake, "const w = POND.water_(), f = {trophy: {boss: w.id}, kind: itemOf('fish')}, l = []; FISHBOSS.landed(f, 42, l); POND.card(itemOf('fish'), 'A fish', 'A new record!', null, false); f.win()", /Boss landed.*gold/is],
    collection: ['0', "S.found = {}; COLLECTION.update(); for(const it of COLLECTION.items('ores')) S.found[it.id] = 1; COLLECTION.update()", /Collection complete.*Ores/is]};
  const wins = async (size, viewport) => {
    await Promise.all([0, 1].map(async part => { for(const id of Object.keys(WINS).filter((_, i) => i % 2 === part)){
      const [go, code, want] = WINS[id], {page, G} = await open(viewport);
      await G(`S.depth = 800; S.layerTop = 790; for(const st of [...CFG.stations, ...CFG.shop]) S.shop[st.id] = true; for(const k of Object.keys(CFG.skills)) (S.xp ||= {})[k] = 1e6; SKILLS.memo = {}; COLLECTION.update(); 0`);
      await G(go + '; 0'); await page.waitForTimeout(700); await G(quiet); await page.waitForTimeout(250);
      await G(`(() => { ${code}; })()`); await page.waitForTimeout(1500);
      const text = await page.evaluate(() => document.querySelector('.mband.win')?.innerText || ''), bad = await fits(page);
      expect(want.test(text) && !bad, `${size}: big moment, ${id}: ${text.replace(/\s+/g, ' ')} ${bad}`);
      await page.screenshot({path: path.join(OUT, `msg-win-${id}-${size}.png`)});
      if(id === 'mine'){ await G(quiet); await G(`MSG.win('Boss beaten', 'Far away', {gold: 5}, 'x', false)`); await page.waitForTimeout(200); expect(await page.locator('.mband').count() === 0 && /Far away/.test(await page.locator('.mcard').first().textContent()), `${size}: a win elsewhere is a card`); }
      await page.close();
    } }));
  };
  const L = {width: 420, height: 860}, s = {width: 360, height: 640}, ids = Object.keys(AREAS);
  try{ await Promise.all([mine('large', L), mine('small', s), areas('large', L, ids), areas('small', s, ids)]); await Promise.all([wins('large', L), wins('small', s)]); } finally { await browser.close(); }
  for(const e of errors) expect(false, e);
  console.log(failures ? `\n${failures} problem(s).` : '\nMessages work.');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
