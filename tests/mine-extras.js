#!/usr/bin/env node
// The mine's extras check: builds the game, loads the v0.5 save and tries each new thing in the mine:
//   - mystery doors: one appears, a tap opens it (the bars rise), every room and every choice gives what it says,
//     walking away, and a door that scrolls away goes
//   - milestones: reaching 500 m celebrates once (banner; its loot claimed in the Inbox), not again; an old save deeper down doesn't
//     catch up on all of them at once
//   - friends' flags: a flag shows at a friend's depth with their name, and passing it says so (once)
//   - the dig race: the week's shaft is the same every time, a run digs, gold adds time, dynamite clears a line,
//     the run ends and keeps your best, the daily reward comes once a day
//   - the login rewards window (first visit of the day), the Inbox button in the mine, INCOMPLETE labels
//   - the version shows as alpha
// Fails on any error the game throws. Screenshots go to tests/out/.
//
//   node tests/mine-extras.js            build, then check
//   node tests/mine-extras.js --no-build check the index.html that is already there
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'index.html'), PAGE = 'http://knoflook.test/';
const OUT = path.join(__dirname, 'out');
let failures = 0, current = '';
function expect(ok, why){ if(!ok){ failures++; console.log(`  FAIL ${current}: ${why}`); } else console.log(`  ok   ${current}: ${why}`); }
function hooked(){
  const html = fs.readFileSync(GAME, 'utf8'), at = html.indexOf('// ===== START =====');
  if(at < 0) throw new Error('index.html: "// ===== START =====" was not found');
  return html.slice(0, at) + 'window.__G = code => eval(code);\n' + html.slice(at);
}

(async () => {
  if(!process.argv.includes('--no-build')) execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['build.py'], {cwd: ROOT, stdio: 'inherit'});
  fs.mkdirSync(OUT, {recursive: true});
  const html = hooked(), save = fs.readFileSync(path.join(__dirname, 'saves', 'v0.5.json'), 'utf8');
  const browser = await chromium.launch(), page = await browser.newPage({viewport: {width: 420, height: 860}}), errors = [];
  page.on('pageerror', e => errors.push(current + ': ' + (e.stack || e.message)));
  await page.route(PAGE + '**', r => r.fulfill({contentType: 'text/html', body: html}));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.route(/googleapis\.com|firebasedatabase\.app/, r => r.abort());
  await page.addInitScript(s => { if(!sessionStorage.seeded){ sessionStorage.seeded = 1; localStorage.clear(); localStorage.setItem('knoflook-idle-v1', s); } }, save);
  const G = code => page.evaluate(c => window.__G(c), code);
  const shot = name => page.screenshot({path: path.join(OUT, 'mine-' + name + '.png')});
  const text = () => page.textContent('#screenBody');
  try{
    await page.goto(PAGE); await page.waitForFunction(() => window.__G, null, {timeout: 15000}); await page.waitForTimeout(1200);
    await G('SCREEN.message && SCREEN.close()'); await page.waitForTimeout(300);

    current = 'login rewards';
    await G('S.daily = {last: DAILY.today() - 1, step: 2}; window.__dailyTest = 1'); await page.waitForTimeout(2000);
    expect(await G("SCREEN.current") === 'daily' && /Claim day 3/.test(await text()), 'the first visit of the day opens the login rewards');
    expect(await page.locator('.dday').count() === 7 && await page.locator('.dday.done').count() === 2, 'the week: 7 days, 2 claimed');
    await shot('0-daily');
    const tk = await G('S.inv.chest || 0'); await page.click('[data-daily]'); await page.waitForTimeout(200);
    expect(await G('S.inv.chest || 0') === tk + 1 && /Come back tomorrow/.test(await text()), "claiming gives today's reward");
    await page.click('[data-dailyclose]'); await page.waitForTimeout(500);
    await G('S.daily.last = DAILY.today() - 1'); await page.waitForTimeout(2000);
    expect(await G("SCREEN.current") !== 'daily', 'only once a day');
    await G('window.__dailyTest = 0');

    current = 'inbox and labels';
    const ib = await page.locator('#inboxBtn').boundingBox();
    expect(ib && ib.x >= 280 && ib.y > 550 && await page.isVisible('#inboxBtn'), 'the Inbox button is at the lower right of the mine ' + JSON.stringify(ib));
    await page.click('#inboxBtn'); await page.waitForTimeout(300);
    expect(await G("SCREEN.current") === 'inbox', 'and opens the Inbox'); await G('SCREEN.shut()'); await page.waitForTimeout(400);
    expect(await page.locator('.stwip').count() === 4 && await page.evaluate(() => ['w-hunting', 'w-farm', 'w-raid', 'w-quarry'].every(id => document.querySelector('#' + id + ' .stwip'))), 'INCOMPLETE on Hunting, Farm, Raid and Quarry');

    current = 'version';
    expect(/^Version \d+\.\d+\.\d+ \(alpha\)$/.test(await page.textContent('#version')), `shows "${await page.textContent('#version')}"`);

    current = 'milestone';
    expect(await G('S.milestone') === 0, 'an old save at 100 m starts counting from its last 500 (0)');
    await G('S.depth = 120; S.line = freshLine(120); S.milestone = 0; layout(true)'); await page.waitForTimeout(200);   // (wherever time away left it)
    const chests0 = await G('S.inv.chest || 0');
    await G('S.depth = 501; S.line = freshLine(501); layout(true)');   // (just past the boss at 500)
    await page.waitForFunction(() => window.__G('S.milestone') === 500, null, {timeout: 3000}).catch(() => {});
    expect(await G('S.milestone') === 500, 'reaching 500 m celebrates');
    expect(await page.$('.milestone'), 'the banner shows');
    await page.waitForTimeout(500); await shot('1-milestone');
    await page.waitForTimeout(800);
    // (a chest found while mining in the meantime is fine: the milestone's own chests aren't given yet)
    const mc = await G("MILESTONE.rewards(500).items.find(([id]) => id === 'chest')?.[1] || 0");
    expect(await G('S.inv.chest || 0') - chests0 < mc && await G('JSON.stringify(S.msPending)') === '[500]', 'its rewards wait in the Inbox (not given yet)');
    expect(await G("$('inboxBtn').classList.contains('blip')"), 'the Inbox shows its blip');
    await page.click('#inboxBtn'); await page.waitForTimeout(400);
    const gold0 = await G('S.gold');
    await page.click('[data-msclaim="500"]'); await page.waitForTimeout(300);
    expect(await G('S.inv.chest || 0') > chests0 && await G('S.gold') > gold0 && await G('(S.msPending || []).length') === 0 && await G("S.inbox.some(e => /500 m milestone/.test(e.title) && /gold/.test(e.text))"), 'Claim: chests and gold, a line in Recent Loot');
    await G('SCREEN.shut()'); await page.waitForTimeout(300);
    await G('MILESTONE.check()'); expect(await G('(S.msPending || []).length') === 0, 'only once');
    await page.waitForTimeout(2500);
    expect(!(await page.$('.milestone')), 'the banner goes');

    current = 'mystery door';
    await G('MYSTERY.spawn(S.depth, 0)'); await page.waitForTimeout(400);
    expect(await page.$('.mdoor'), 'a door appears');
    await page.waitForFunction(() => { const r = document.querySelector('.mdoor').getBoundingClientRect(); return r.bottom < innerHeight - 120; }, null, {timeout: 8000}).catch(() => {});   // (the view pans back down after Welcome back)
    await shot('2-door');
    const box = await page.locator('.mdoor').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForFunction(() => window.__G("SCREEN.current === 'mystery'"), null, {timeout: 3000}).catch(() => {});
    expect(await G("SCREEN.current") === 'mystery' && !(await page.$('.mdoor')), 'tapping opens it (and the door goes)');
    await page.waitForTimeout(400); await shot('3-room');
    const rooms = await G('CFG.mystery.rooms.map(r => r.id)');
    for(const room of rooms) for(const choice of [...await G(`CFG.mystery.rooms.find(r => r.id === '${room}').choices.map(c => c.id)`), 'away']){
      await G(`MYSTERY.room = CFG.mystery.rooms.find(r => r.id === '${room}'); MYSTERY.result = null; SCREEN.panel('Mystery door', ''); SCREEN.current = 'mystery'; MYSTERY.fill()`);
      const before = await G('({gold: S.gold, inv: {...S.inv}, boosts: {...(S.boosts || {})}})');
      await page.click(`[data-mdpick="${choice}"]`); await page.waitForTimeout(100);
      const after = await G('({gold: S.gold, inv: {...S.inv}, boosts: {...(S.boosts || {})}})'), t = await text();
      const more = id => (after.inv[id] || 0) > (before.inv[id] || 0), boosted = e => (after.boosts[e] || 0) > (before.boosts[e] || 0);
      const ok = choice === 'away' ? after.gold === before.gold && /walk away/i.test(t)
        : room === 'vault' && choice === 'take' ? after.gold > before.gold && more('chest')
        : room === 'vault' ? (after.gold > before.gold && more('chest')) || (after.gold < before.gold && /CAVE-IN/.test(t))
        : room === 'shrine' && choice === 'bless' ? boosted('tap') && boosted('coins') && after.gold < before.gold
        : room === 'shrine' ? boosted('luck') && after.gold < before.gold
        : room === 'camp' && choice === 'help' ? more('workerTicket') : more('bomb') && more('geode');
      expect(ok, `${room} → ${choice}: ${t.replace(/\s+/g, ' ').slice(0, 90)}`);
    }
    await page.click('[data-mdclose]'); await page.waitForTimeout(500);
    expect(await G('SCREEN.current') !== 'mystery', 'Back to digging closes it');
    await G('MYSTERY.spawn(S.depth, 5); S.depth += 12; S.line = freshLine(S.depth); layout(true)'); await page.waitForTimeout(300);
    expect(!(await page.$('.mdoor')), 'a door left behind goes when it scrolls away');
    let spawned = 0; await G('S.doorLast = -1e9'); for(let k = 0; k < 400 && !spawned; k++){ await G('MYSTERY.maybe()'); spawned = await G('MYSTERY.door ? 1 : 0'); }
    expect(spawned, 'doors turn up by chance while digging'); await G('MYSTERY.remove()');

    current = 'friend flags';
    await G(`S.online = {...(S.online || {}), flags: [{uid: 'mira', name: 'Mira', depth: S.depth + 3}]}; S.flagsPassed = {}`); await page.waitForTimeout(300);
    expect(await page.$('.fflag'), "a flag at Mira's depth"); await shot('4-flag');
    await G('S.depth += 5; S.line = freshLine(S.depth); layout(true)'); await page.waitForTimeout(300);
    expect(await G("!!S.flagsPassed.mira"), 'passing it is noticed');
    expect(await page.evaluate(() => [...document.querySelectorAll('.levelup'), ...window.__G('LEVEL_NOTES.queue')].some(n => /Passed.Mira/i.test(n.textContent))), 'and says so');

    current = 'dig race';
    const a = await G('JSON.stringify(RACE.line(40))'), b = await G('JSON.stringify(RACE.line(40))');
    expect(a === b, "the week's shaft is the same every time");
    const kinds = await G("(() => { const n = {}; for(let r = 0; r < 300; r++) for(const x of RACE.line(r)) n[x.kind] = (n[x.kind] || 0) + 1; return n; })()");
    expect(kinds.gold && kinds.dynamite && kinds.stone && kinds.dirt, `special blocks turn up (${JSON.stringify(kinds)})`);
    await G('SIDEMENU.set(true)'); await page.waitForTimeout(300); await page.click('#raceBtn'); await page.waitForTimeout(400);
    expect(await G("SCREEN.current") === 'race' && /Start digging/.test(await text()), 'the window opens');
    expect(/Sign in to be on the leaderboard/.test(await text()), 'not signed in: says so');
    await shot('5-race');
    await page.click('[data-racego]'); await page.waitForTimeout(200);
    const cv = await page.locator('#raceCanvas').boundingBox();
    for(let k = 0; k < 120; k++){ const c = k % 6; await page.mouse.click(cv.x + (6 + c * 32 + 16) / 204 * cv.width, cv.y + cv.height * 0.45); }
    const dug = await G('RACE.run.row');
    expect(dug > 0, `taps dig down (${dug} m)`);
    await shot('6-racing');
    const t0 = await G('RACE.run.t'); await G("RACE.run.line = RACE.run.line.map(() => ({kind: 'gold', hp: 1, max: 1}))"); await G('RACE.tap(22)');
    expect(await G('RACE.run.t') > t0 + 2, 'a gold block adds time');
    const row0 = await G('RACE.run.row'); await G("RACE.run.line[0] = {kind: 'dynamite', hp: 1, max: 1}"); await G('RACE.tap(22)');
    expect(await G('RACE.run.row') === row0 + 1, 'dynamite clears the line');
    const c0 = await G('S.inv.chest || 0'); await G('RACE.run.t = 0'); await page.waitForTimeout(300);
    expect(!(await G('RACE.run')) && await G('S.race.best') >= dug, 'time up: the run ends and keeps your best');
    expect(await G('S.inv.chest || 0') === c0 + 1 && /reward/.test(await text()), "today's first run: a chest and coins");
    await page.click('[data-racego]'); await page.waitForTimeout(100); await G('RACE.run.row = 1; RACE.run.t = 0'); await page.waitForTimeout(300);
    expect(await G('S.inv.chest || 0') === c0 + 1, 'the reward only once a day');
    expect(await G('S.race.best') >= dug, 'a worse run keeps the best');
    await shot('7-race-done');
    await G('SCREEN.shut()'); await page.waitForTimeout(400);

    current = 'drills';
    await G('SCREEN.shut(); S.miners.drill = 2; S.bought.drill = 2; DRILLS.seat(0, 0); DRILLS.seat(1, 1); S.drillLevels = null; render()'); await page.waitForTimeout(1500);
    expect(await G('JSON.stringify(DRILLS.levels())') === '[{"lvl":1,"xp":0},{"lvl":1,"xp":0}]', 'every Drill starts at level 1');
    await G('for(let n = 0; n < DRILLS.need(1); n++) DRILLS.addXp(0)');
    expect(await G('DRILLS.level(0).lvl') === 2 && await G('DRILLS.level(1).lvl') === 1, 'passes level up that Drill only');
    expect(await G('DRILLS.speedOf(0) > 1 && DRILLS.damageOf(0) > 1 && DRILLS.speedOf(1) === 1'), 'a level makes it a little faster and harder');
    await G('save()'); expect(await G('JSON.parse(localStorage.getItem("knoflook-idle-v1")).drillLevels?.[0]?.lvl') === 2, 'levels are saved');
    const db = await G('(() => { const b = DRILLS.list[0].el.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()');
    await page.mouse.move(db[0], db[1]); await page.mouse.down(); await page.waitForTimeout(120); await page.mouse.up(); await page.waitForTimeout(500);
    expect(!(await G('!!DRILLPOP.el')), 'a tap on a Drill doesn\'t open its window');
    await G('DRILLS.list[0].hopIn = 99; DRILLS.list[0].timer = 99');   // (stands still while it's held)
    const db2 = await G('(() => { const b = DRILLS.list[0].el.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()');
    await page.mouse.move(db2[0], db2[1]); await page.mouse.down(); await page.waitForTimeout(650);
    expect(await G('!!DRILLPOP.el') && /Lv\. 2/.test(await page.textContent('.drillpop')), 'holding it does, with its level'); await page.mouse.up();
    await shot('8-drill'); await G('DRILLPOP.close()');

    current = 'items and fish';
    expect(await G('(() => { const c = {}; for(const it of ITEMS()) c[it.id] = (c[it.id] || 0) + 1; return Object.values(c).every(n => n === 1); })()'), 'no two items share an id (the two ambers)');
    expect(await G("itemOf('amber').name === 'Amber' && itemOf('copal').mineral"), 'Amber is the gem, Copal the quarry mineral');
    const fish = await G("CFG.fishItems.find(f => !(S.fishLog || {})[f.id]).id");
    await G(`gain('${fish}', 1)`);
    expect(!(await G(`COLLECTION.found('${fish}')`)), "a fish you didn't catch yourself isn't in the collection");
    await G(`POND.note('${fish}', null)`);
    expect(await G(`COLLECTION.found('${fish}')`), 'one you caught is');

    current = 'mine screen';
    const lvB = await page.locator('#skillHud').boundingBox(), dB = await page.locator('.depth').boundingBox(), cB = await page.locator('#crewChip').boundingBox();
    expect(lvB.x < 30 && lvB.y < 30 && dB.y > lvB.y + lvB.height - 2, 'the level is at the top left, depth under it');
    expect(cB && cB.x < 30 && cB.y > 550, 'the crew button is at the lower left ' + JSON.stringify(cB));
    await G('S.inv.chest = 1; INBOX.render()'); expect(await G("$('inboxBtn').classList.contains('blip')"), 'unopened treasure: the Inbox has a blip');
    await G('S.inv.chest = 0; S.inv.nightCrate = 0; S.inv.geode = 0; S.inv.birdNest = 0; S.inv.treasureMap = 0; INBOX.render()'); expect(!(await G("$('inboxBtn').classList.contains('blip')")), 'none: no blip');

    current = 'inbox, side menu, orders, bug report';
    await G("for(let i = 0; i < 12; i++) INBOX.add('Find ' + i, 'something'); S.inbox.push({t: Date.now(), title: 'Away for 2h', text: 'Nothing new'}); INBOX.away('1h', S.depth, 0, [])");
    expect(!(await G("S.inbox.some(e => e.title === 'Away for 1h')")), 'a time away with no rewards adds no line');
    await page.click('#inboxBtn'); await page.waitForTimeout(400);
    expect(await page.locator('.inboxwin .lhead', {hasText: 'Lately'}).count() === 0 && await page.isVisible('[data-recentloot]'), 'the Inbox has a Recent Loot button instead of Lately');
    await page.click('[data-recentloot]'); await page.waitForTimeout(400);
    const rl = await page.locator('.recentlist').boundingBox();
    expect(rl && rl.height < 430 && await G("$('screenBody').querySelector('.recentlist').scrollHeight > $('screenBody').querySelector('.recentlist').clientHeight"), 'Recent Loot: a short window that scrolls');
    expect(!(await page.textContent('.recentlist')).includes('Nothing new'), "times away with nothing aren't shown");
    expect(await page.isVisible('#screenClose'), 'with an X'); await G('SCREEN.shut()'); await page.waitForTimeout(400);
    await G("S.skills.mining = {xp: 1e9}; ORDERS.update()").catch(() => {});
    const oB = await page.locator('#orderBtn').boundingBox(), cB2 = await page.locator('#crewChip').boundingBox(), gB = await page.locator('#goalChip').boundingBox();
    const iB2 = await page.locator('#inboxBtn').boundingBox(), vw = page.viewportSize().width;
    expect(oB && oB.x < iB2.x && iB2.x - oB.x < 80 && Math.abs(oB.y - iB2.y) < 2, 'Orders & bounties sit left of the Inbox ' + JSON.stringify(oB));
    expect(!gB || Math.abs(gB.x + gB.width / 2 - vw / 2) < 3, 'the goal window is in the middle ' + JSON.stringify(gB));
    expect(!gB || (gB.x > cB2.x + cB2.width && gB.x + gB.width < oB.x), "and doesn't cover the buttons");
    expect(!(await G("!!document.getElementById('bountyBtn')")), 'no separate Bounty board button');
    await G("S.jobsSeen = []; ORDERS.update()"); expect(await G("$('orderBtn').classList.contains('blip')"), 'something new: a blip');
    await page.click('#orderBtn'); await page.waitForTimeout(400);
    expect(await page.locator('.jobtabs button').count() === 2 && !(await G("$('orderBtn').classList.contains('blip')")), 'one window with Orders and Bounties tabs; opening it clears the blip');
    await page.click('[data-jobtab="bounties"]'); await page.waitForTimeout(300);
    expect(await G("SCREEN.current") === 'bounties', 'the Bounties tab'); await G('SCREEN.shut()'); await page.waitForTimeout(400);
    current = 'parry';
    expect(!(await G("!!document.getElementById('blockBtn')")), 'no shield button');
    await G("BOSS.watching = () => true; BOSS.active = () => true; BLOCK.at = -1e9; BLOCK.shown = null");
    if(await G('BLOCK.fight()')){
      await page.mouse.move(200, 560); await page.mouse.down(); await page.waitForTimeout(80);
      expect(!(await G('BLOCK.raised()')), 'a tap is just a tap');
      await page.waitForTimeout(220); expect(await G('BLOCK.raised()'), 'holding raises the shield (block and parry)'); await page.mouse.up();
    } else expect(false, 'no fight to test in');
    current = 'unlocks';
    await G("S.stOpen = {}; S.shop.fishing = false; SKILLS.memo = {}");
    const cook = "CFG.stations.find(s => s.id === 'cooking')", fishSt = "CFG.stations.find(s => s.id === 'fishing')";
    expect(!(await G(`stationReady(${cook})`)) && /Fishing/.test(await G(`shopNeeds(${cook})`)), 'Cooking waits for Fishing (nothing to cook before)');
    await G("S.xp.woodcutting = Math.max(S.xp.woodcutting || 0, 2000); S.xp.crafting = Math.max(S.xp.crafting || 0, 300); S.inv.oakPlank = 5; SKILLS.memo = {}");
    expect(!(await G(`stationForSale(${fishSt})`)) && /Oak plank 5\/20/.test(await G(`shopNeeds(${fishSt})`)), 'Fishing needs 20 oak planks for its pier ' + await G(`shopNeeds(${fishSt})`));
    await G(`S.inv.oakPlank = 25; S.gold = Math.max(S.gold, 1e5); buyStation(${fishSt})`);
    expect(await G('S.shop.fishing') && await G('S.inv.oakPlank') === 5, 'buying it uses the planks up');
    expect(await G(`stationReady(${cook})`) && await G('S.stOpen.cooking'), 'then Cooking opens');
    await G("S.shop.fishing = false"); expect(await G(`stationReady(${cook})`), 'and stays open once opened'); await G("S.shop.fishing = true");
    expect(await G("shopNeeds(CFG.stations.find(s => s.id === 'quarry'))").then(t => /Fish bosses landed/.test(t)) && await G("shopNeeds(CFG.stations.find(s => s.id === 'raid'))").then(t => /Dungeon floor/.test(t)), 'the Quarry needs a fish boss, the Raid a Dungeon floor');
    current = 'windows';
    await G("SCREEN.panel('A', '<div class=furnace><p>First window with some text</p></div>')"); await page.waitForTimeout(500);
    await G("SCREEN.shut()"); await page.waitForTimeout(60);
    await G("SCREEN.panel('B', '<div class=furnace><p>Second window, full size</p></div>')"); await page.waitForTimeout(900);
    const wr = await page.evaluate(() => document.querySelector('#screen .mwin').getBoundingClientRect());
    expect(wr.width > 150 && wr.height > 60, 'a window opened while the last one was closing comes out full size ' + Math.round(wr.width) + 'x' + Math.round(wr.height));
    await G('SCREEN.shut()'); await page.waitForTimeout(500);
    await G("S.shop.surface = true; S.stOpen.woodcutting = true; SCREEN.open('woodcutting')"); await page.waitForTimeout(1200);
    const fw = await page.evaluate(() => { const v = document.querySelector('.fview').getBoundingClientRect(), b = document.getElementById('screenBody').getBoundingClientRect(), c = getComputedStyle(document.getElementById('forestCrew')).position; return {fit: v.width <= b.width + 1, c}; });
    expect(fw.fit && fw.c === 'absolute', "the forest's picture fits its window, its crew button floats over it " + JSON.stringify(fw));
    await G('SCREEN.shut()'); await page.waitForTimeout(500);
    current = 'mine screen 2';
    expect(/^Lvl \d+$/.test((await page.textContent('#skillHud')).trim()), 'the mine shows just "Lvl" and the number: ' + (await page.textContent('#skillHud')).trim());
    expect(await G("['lbSideBtn', 'friendsBtn'].every(id => $(id).closest('#sideBody'))"), 'Leaderboard and Friends buttons in the side menu');
    await G("$('friendsBtn').click()"); await page.waitForTimeout(300);
    expect(await G("SCREEN.current === 'online' && ONLINE.tab === 'friends'"), 'Friends opens the Online window on Friends'); await G('SCREEN.shut()'); await page.waitForTimeout(400);
    await G("$('bugTxt').value = 'x'; BUGREPORT.send()");
    expect(/more/.test(await page.textContent('#bugNote')), 'a bug report needs a few words');
  } catch(e){ failures++; console.log('  FAIL ' + current + ': ' + (e.stack || e.message)); }
  for(const e of errors){ failures++; console.log('  ERROR ' + e); }
  await browser.close();
  console.log(failures ? `${failures} problem(s).` : "The mine's extras work.");
  process.exit(failures ? 1 : 0);
})();
