#!/usr/bin/env node
// Dungeon check: builds the game, loads the v0.5 save with the Dungeon open, and plays through what the Dungeon has
// beyond plain fights: every floor theme's boss (its special move and its own material), the puzzle and event rooms
// (the torch puzzle, mimic chests, the lost miner who joins you) and every Worker fight move. Fails on any error the
// game throws or anything that doesn't happen. Screenshots of each boss go to tests/out/ (not kept in git).
//
//   node tests/dungeon.js            build, then check
//   node tests/dungeon.js --no-build check the index.html that is already there
//
// Needs the same as tests/save-loading.js (Node, Playwright with Chromium, Python 3).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'), GAME = path.join(ROOT, 'index.html'), URL = 'http://knoflook.test/';
const OUT = path.join(__dirname, 'out');

let failures = 0, current = '';
function expect(ok, why){ if(!ok){ failures++; console.log(`  FAIL ${current}: ${why}`); } }

function hooked(){
  const html = fs.readFileSync(GAME, 'utf8'), at = html.indexOf('// ===== START =====');
  if(at < 0) throw new Error('index.html: "// ===== START =====" was not found');
  return html.slice(0, at) + 'window.__G = code => eval(code);\n' + html.slice(at);
}

// Code run inside the game before the checks: everything open, a full party, both milestone themes.
const SETUP = `
  S.gold = 1e9; S.depth = Math.max(S.depth, 800);
  for(const st of CFG.stations) S.shop[st.id] = true;
  for(const s of CFG.shop) S.shop[s.id] = true;
  for(const k of Object.keys(S.xp || {})) S.xp[k] = Math.max(S.xp[k], 1e6);
  while(CREW.count('mine') < 2) CREW.add('mine', {});
  const D = DUNGEON.data(); D.miles[50] = true; D.miles[150] = true;
  SCREEN.message && SCREEN.close(); SCREEN.open('dungeon'); save(); 'ok'`;

// Helpers kept in the page (window.T): a run standing between floors on floor f, the party kept alive, and fight
// steps run straight away (no walking in).
const HELPERS = `window.T = {
  at(f, doors){ if(!DUNGEON.run) DUNGEON.enter(); const R = DUNGEON.run; R.floor = f - 1; R.phase = 'cleared'; R.enemies = []; R.doors = doors; DUNGEON.busy = 0; return R; },
  go(room){ DUNGEON.busy = 0; DGROOM.clock += 1e6; DUNGEON.go(room); DUNGEON.busy = 0; DGROOM.clock += 1e6; return DUNGEON.run; },
  alive(){ for(const m of DUNGEON.run.party) DUNGEON.setHp(m, DUNGEON.full(m)); },
  steps(n, each){ const R = DUNGEON.run; for(let k = 0; k < n && R.phase === 'fight'; k++){ this.alive(); R.left = 999; R.t = 0; DUNGEON.busy = 0; DUNGEON.step(0.05); if(each && each(R)) break; } return R; },
}; 'ok'`;

const BOSSES = [  // floor, the boss, what its special move leaves behind
  {floor: 5,  id: 'slimeKing',    check: 'R.slams >= 4'},
  {floor: 15, id: 'mossMother',   check: 'R.enemies.some(e => e.sprout)'},
  {floor: 25, id: 'frostWarden',  check: 'R.slams >= 4'},
  {floor: 35, id: 'magmaTyrant',  check: 'R.burnHot > 0'},
  {floor: 45, id: 'umbralShade',  check: 'R.split && R.enemies.filter(e => e.boss).length === 2'},
  {floor: 55, id: 'crystalGolem', check: 'R.slams >= 4'},
  {floor: 65, id: 'vaultKeeper',  check: 'R.stolen > 0'},
];

(async () => {
  if(!process.argv.includes('--no-build')){
    console.log('Building…');
    execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['build.py'], {cwd: ROOT, stdio: 'inherit'});
  }
  fs.mkdirSync(OUT, {recursive: true});
  const html = hooked(), browser = await chromium.launch();
  const save = fs.readFileSync(path.join(__dirname, 'saves', 'v0.5.json'), 'utf8');
  const page = await browser.newPage({viewport: {width: 420, height: 860}}), errors = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  page.on('console', m => { if(m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.route(URL + '**', r => r.fulfill({contentType: 'text/html', body: html}));
  await page.addInitScript(s => { if(!sessionStorage.seeded){ sessionStorage.seeded = 1; localStorage.setItem('knoflook-idle-v1', s); } }, save);
  await page.goto(URL);
  const G = code => page.evaluate(c => window.__G(c), code);
  const flush = () => { for(const e of errors.splice(0)) expect(false, e); };
  try{
    if(!await page.waitForFunction(() => window.__G, null, {timeout: 15000}).then(() => true, () => false)) throw new Error('the game did not start: ' + errors.join('\n'));
    await page.waitForTimeout(1200);
    current = 'setup'; await G(SETUP); await G(HELPERS); flush();

    // ----- The start screen: four loadout tiles; the Curses tile's window picks curses -----
    current = 'start screen'; console.log('Start screen tiles');
    expect(await G(`(() => { DGPREP.back(); DUNGEON.fill(); return !screenBody().querySelector('.dtile') && !!screenBody().querySelector('[data-dungeon=enter]'); })()`), 'the start screen: the hallway and Enter');
    // ----- Getting ready: Enter opens it; pick Workers, take food (capped), Start takes the food along -----
    current = 'prep'; console.log('Getting ready');
    const pr = JSON.parse(await G(`(() => { S.inv.cookedFish = 9; S.inv.bread = 2; DGPREP.open(); const P = DGPREP.plan, b = screenBody();
      const r = {open: !!P && !!b.querySelector('.dprep'), figs: b.querySelectorAll('.dprep .dpf').length, party: P.party.length, taken: DGPREP.count(DGPREP.setup().food), cap: DGPREP.C().food};
      for(let i = 0; i < 10; i++) DGPREP.feed('cookedFish:1'); r.capped = DGPREP.count(DGPREP.setup().food);
      const id = P.party[0]; if(id != null){ DGPREP.pick(id); r.dropped = !DGPREP.plan.party.includes(id) && screenBody().querySelectorAll('.dprep .dpf').length === r.figs - 1; DGPREP.pick(id); }
      const fish = S.inv.cookedFish, take = P.food.cookedFish || 0; DGPREP.start(); const R = DUNGEON.run;
      r.started = !!R && R.party.length === r.party + 1; r.out = fish - S.inv.cookedFish === take && (R.food.cookedFish || 0) === take;
      R.phase = 'cleared'; R.enemies = []; DUNGEON.leave(); DUNGEON.home = null; r.back = S.inv.cookedFish === fish; return JSON.stringify(r); })()`));
    expect(pr.open && pr.figs === pr.party + 1, 'Enter opens getting ready, with the party on its stage ' + JSON.stringify(pr));
    expect(pr.taken <= pr.cap && pr.capped === pr.cap, 'food is capped at ' + pr.cap);
    expect(pr.dropped !== false, 'a Worker can be left home');
    expect(pr.started && pr.out && pr.back, 'Start: the food goes along, and what is left comes back');
    expect(await G(`(() => { DGPREP.open(); DUNGEON.fill(); const b = screenBody(); if(b.querySelectorAll('.dtile').length !== 4) return false;
      DUNGEON.openCurses(); DUNGEON.toggleCurse('tough'); const on = DUNGEON.data().curses.includes('tough') && !!SLOTPOP.el?.querySelector('.dcurse.on');
      DUNGEON.toggleCurse('tough'); SLOTPOP.close(); DUNGEON.openCharms(); const ok = !!SLOTPOP.el?.querySelector('.poplist'); SLOTPOP.close(); DGPREP.back(); return on && ok; })()`), 'the loadout tiles, while getting ready');
    flush();

    // ----- Getting ready remembers your picks and shows what the run really takes -----
    current = 'prep, honest'; console.log('Getting ready: remembers, warns, stays put');
    await G(`while(CREW.count('mine') < 9) CREW.add('mine', {}); for(const w of ROSTER.list('mine')){ w.hp = null; w.injured = 0; } CREW.memo.clear();
      window.P = {text: () => screenBody().textContent.replace(/\\s+/g, ' '), ids: () => CREW.free('mine').map(i => CREW.at('mine', i).id), party: () => DGPREP.setup().party}; 1`);
    const check = async (code, why) => { const got = await G(`(() => { ${code} })()`); expect(got === true, why + ' (' + JSON.stringify(got) + ')'); };
    await check(`DGPREP.open(); const ids = P.ids(), pick = ids.slice(-2); for(const id of P.party()) DGPREP.pick(id); pick.forEach(id => DGPREP.pick(id));
      DGPREP.back(); DGPREP.open(); return P.party().join() === pick.join() && P.party().every(id => screenBody().querySelector('[data-dgpick="' + id + '"].on')) || P.party();`, 'the party is remembered after Back');
    await check(`const was = P.party().join(); DGPREP.start(); const got = DUNGEON.run.party.slice(1).map(m => m.who).join(); DUNGEON.run.phase = 'lost'; for(const m of DUNGEON.run.party) DUNGEON.setHp(m, DUNGEON.full(m)); DUNGEON.finish();
      DGPREP.open(); return got === was && P.party().join() === was || [was, got, P.party()];`, 'and after a run');
    await check(`const [a, b] = P.party(); ROSTER.byId(a).injured = Date.now() + 1e6; CREW.memo.clear(); DUNGEON.fill(); const during = P.party(), said = /can't come: .+ goes instead/.test(P.text());
      ROSTER.byId(a).injured = 0; CREW.memo.clear(); DUNGEON.fill(); return !during.includes(a) && during.length === 2 && said && P.party().includes(a) || [during, said];`, 'someone who is hurt is swapped, and comes back');
    await check(`const w = ROSTER.byId(P.ids().at(-1)); w.equip ||= {}; w.medals = 500; DGPREP.best(); const ok = DGPREP.strongest(), top = P.party(); w.medals = 0; return top.join() === ok.slice(0, 2).join() && top.includes(w.id) || [top, ok];`, 'Pick best takes the strongest');
    await check(`S.inv.cookedFish = 9; S.inv.bread = 2; DGPREP.plan.food = {cookedFish: 5}; DUNGEON.fill(); SCREEN.close(); S.inv.cookedFish = 1; for(const id of DGPREP.foods()) if(id !== 'cookedFish') S.inv[id] = 0; SCREEN.open('dungeon');
      const n = DGPREP.count(DGPREP.setup().food), ok = n === 1 && P.text().includes('Food 1/5') && P.text().includes('used up'); S.inv.cookedFish = 9; S.inv.bread = 2; DUNGEON.fill(); return ok || [n, P.text()];`, 'food used up elsewhere is not shown as packed');
    await check(`const D = DUNGEON.data(); D.barricade = true; S.inv.oakLog = 30; DUNGEON.fill(); const t = screenBody().querySelector('[data-dgbarr]'), ok = !t.classList.contains('on') && P.text().includes('No barricade: 30/60'); S.inv.oakLog = 60; DUNGEON.fill();
      const on = screenBody().querySelector('[data-dgbarr]').classList.contains('on'); D.barricade = false; return ok && on || [ok, on];`, 'the barricade is only ON with enough logs');
    await check(`const D = DUNGEON.data(); DGPREP.feed('cookedFish:-1'); const want = JSON.stringify(DGPREP.plan.food); D.curses = ['hungry']; DUNGEON.fill(); const t = P.text(), ok = t.includes('no eating') && t.includes('Food 0/0'), fish = S.inv.cookedFish;
      DGPREP.start(); const R = DUNGEON.run, none = !Object.keys(R.food).length && S.inv.cookedFish === fish; R.phase = 'lost'; DUNGEON.finish(); D.curses = []; DGPREP.open(); return ok && none && JSON.stringify(DGPREP.plan.food) === want || [t, R.food];`, 'the Hungry curse packs no food, and the food pick is kept');
    await check(`const D = DUNGEON.data(); D.curses = ['swarm']; D.barricade = true; D.daily = null; DGPREP.back(); DGPREP.open(true); const day = DUNGEON.today(), t = P.text(), b = screenBody();
      const ok = day.curses.every(id => t.includes(DUNGEON.curse(id).name)) && t.includes(DUNGEON.theme(day.floor).name) && !b.querySelector('[data-dgcurses]') && !b.querySelector('[data-dgbarr]');
      DGPREP.start(); const R = DUNGEON.run, same = R.curses.join() === day.curses.join() && !R.barricade; R.phase = 'lost'; DUNGEON.finish(); D.curses = []; D.barricade = false; return ok && same || [t, R.curses];`, 'the Daily shows its own setup');
    await check(`DGPREP.open(); BOSS.hpMiner = 1; DUNGEON.fill(); const warn = /The miner is hurt: 1\\//.test(P.text()); screenBody().querySelector('[data-dgmend]').click(); const healed = HEALTH.now('miner') === HEALTH.full('miner') && !/is hurt/.test(P.text());
      DGPREP.back(); BOSS.hpMiner = 0; DUNGEON.fill(); const down = P.text().includes('knocked out') && screenBody().querySelector('[data-dungeon=enter]').disabled; screenBody().querySelector('[data-dgheal=miner]').click();
      return warn && healed && down && !screenBody().querySelector('[data-dungeon=enter]').disabled || [warn, healed, down, P.text()];`, 'low health warns, with a Heal button');
    await check(`DGPREP.open(); const p = screenBody().querySelector('.dpicks'), fig = screenBody().querySelector('.dprep .dpf'); p.scrollLeft = 150; const at = p.scrollLeft; DGPREP.pick(P.party()[0]); DGPREP.pick(P.ids().at(-1)); DGPREP.feed('cookedFish:-1');
      const ok = at > 0 && screenBody().querySelector('.dpicks').scrollLeft === at && screenBody().querySelector('.dprep .dpf') === fig; return ok || [at, screenBody().querySelector('.dpicks').scrollLeft];`, 'the Worker list stays where it was scrolled');
    await check(`const id = P.party()[0]; ROSTER.byId(id).injured = Date.now() + 1e6; CREW.memo.clear(); DGPREP.start(); const held = !DUNGEON.run; ROSTER.byId(id).injured = 0; CREW.memo.clear(); DGPREP.back(); return held;`, 'Start never takes a party the screen did not show');
    flush();

    // ----- Getting ready, part 2: Go again, rows, food slots, charms, Start in reach -----
    current = 'prep, part 2'; console.log('Getting ready: Go again, rows, food slots, charms');
    await G(`P.fit = () => { for(const w of ROSTER.list('mine')){ w.hp = null; w.injured = 0; } BOSS.hpMiner = null; CREW.memo.clear(); }; P.end = () => { const R = DUNGEON.run; if(R){ R.phase = 'lost'; P.fit(); DUNGEON.finish(); } }; P.q = s => screenBody().querySelector(s);
      P.fit(); S.inv.cookedFish = 9; S.inv.bread = 2; 1`);
    await check(`DUNGEON.data().last = null; DUNGEON.fill(); const none = !P.q('[data-dungeon=again]'); P.q('[data-dungeon=enter]').click(); const was = P.party().join(); DGPREP.start(); P.end();
      const b = P.q('[data-dungeon=again]'); if(!b) return 'no Go again'; b.click(); const R = DUNGEON.run, got = R?.party.slice(1).map(m => m.who).join(), n = R && DGPREP.count(R.food); P.end(); return none && got === was && n === 5 || [none, got, was, n];`, 'Go again starts the last setup in one tap, after a first run');
    await check(`BOSS.hpMiner = 1; DUNGEON.fill(); P.q('[data-dungeon=again]').click(); const ok = !DUNGEON.run && P.text().includes('The miner is hurt'); P.end(); P.fit(); DGPREP.back(); return ok;`, 'Go again shows the warnings first');
    await check(`DGPREP.open(); const D = DUNGEON.data(); D.rows = {}; DUNGEON.fill(); const ids = P.party(); for(const id of ids) P.q('.dpf[data-dgrow="' + id + '"]').click(); const back = screenBody().querySelectorAll('.dpf.back').length, syn = /Guard/.test(P.text()) && !/Vanguard/.test(P.text());
      DGPREP.start(); const rows = DUNGEON.run.party.map(m => m.row).join(); P.end(); D.rows = {}; return back === 2 && syn && rows === 'front,back,back' || [back, syn, rows];`, 'the stage moves people between the rows, and the run uses them');
    await check(`DGPREP.open(); const n = () => DGPREP.count(DGPREP.setup().food), slots = screenBody().querySelectorAll('.dpslot').length; while(P.q('.dpslot.on')) P.q('.dpslot.on').click(); const zero = n(); P.q('[data-dgslot]').click();
      for(let k = 0; k < 5; k++) SLOTPOP.el.querySelector('[data-dgfood="cookedFish:1"]').click(); const five = n(), shut = !SLOTPOP.el, fish = DGPREP.setup().food.cookedFish; P.q('.dpslot.on').click(); P.q('[data-dgfill]').click(); return slots === 5 && zero === 0 && five === 5 && shut && fish === 5 && n() === 5 || [slots, zero, five, shut, fish, n()];`, 'five food slots: empty, choose, Fill');
    await check(`const D = DUNGEON.data(), all = DUNGEON.C().charms.map(c => c.id), n = DUNGEON.slots(); all.forEach(id => D.charms[id] = true); D.worn = [null, all[5]]; P.q('[data-dgcharms]').click(); const tap = id => SLOTPOP.el.querySelector('[data-dgcharm="' + id + '"]').click();
      all.slice(0, 5).forEach(tap); const full = D.worn.length === n && D.worn[0] === all[5]; tap(all[5]); const off = !D.worn.includes(all[5]) && D.worn.length === n - 1; SLOTPOP.close(); D.worn = []; return full && off || [D.worn, full, off];`, 'charms in one list: never more than the slots');
    await check(`const w = P.ids()[0], t = P.q('[data-dgpick="' + w + '"]').textContent, mv = DGMOVES.of({who: w}).name; return /Atk \\d/.test(t) && /\\d+\\/\\d+/.test(t) && t.includes(mv) || t;`, 'Workers show attack, health and fight move');
    for(const [w, h] of [[360, 640], [360, 780], [420, 860], [390, 560]]) for(const full of [false, true]){
      await page.setViewportSize({width: w, height: h}); await G(`BOSS.hpMiner = 1; DUNGEON.data().barricade = true; S.inv.oakLog = 1; FULL.set(${full}, true); DUNGEON.fill(); 1`); await page.waitForTimeout(150);
      await check(`const b = P.q('[data-dungeon=start]').getBoundingClientRect(), s = screenBody().getBoundingClientRect(); const seen = y => !!document.elementFromPoint(b.left + b.width / 2, y)?.closest('[data-dungeon=start]'); return b.height > 10 && b.bottom <= s.bottom + 1 && seen(b.top + 2) && seen(b.bottom - 2) || [b.top, b.bottom, s.bottom];`, 'Start in reach at ' + w + '×' + h + (full ? ', full screen' : ''));
    }
    await page.setViewportSize({width: 420, height: 860}); await G(`FULL.set(false, true); DUNGEON.data().barricade = false; P.fit(); DGPREP.back(); 1`);
    flush();

    // ----- Getting ready, part 3: loadouts, healing the party, Go again after a run -----
    current = 'prep, part 3'; console.log('Getting ready: loadouts, heal the party, Go again after a run');
    await G(`P.fit(); S.inv.cookedFish = 9; S.inv.bread = 2; S.inv.oakLog = 60; { const D = DUNGEON.data(); D.loadouts = undefined; D.rows = {}; D.worn = []; D.curses = []; D.barricade = false; } DGPREP.open(); 1`);
    await check(`const D = DUNGEON.data(), ids = P.ids(), a = ids.slice(0, 2), b = ids.slice(-2), snap = () => JSON.stringify([P.party(), P.party().map(id => D.rows[id] || 'front'), D.worn, D.curses, D.barricade, DGPREP.setup().food]);
      DGPREP.set('party', [...b]); DUNGEON.swapRow(b[0]); D.worn = ['ward']; D.curses = ['swarm']; D.barricade = true; DGPREP.set('food', {cookedFish: 4}); P.q('[data-dgset="0"]').click(); const one = snap(), on1 = !!P.q('[data-dgset="0"].on');
      DGPREP.set('party', [...a]); DUNGEON.swapRow(b[0]); D.worn = []; D.curses = []; D.barricade = false; DGPREP.set('food', {bread: 2}); const off1 = !P.q('[data-dgset="0"].on'); P.q('[data-dgset="1"]').click(); const two = snap();
      P.q('[data-dgset="0"]').click(); const back1 = snap() === one && !!P.q('[data-dgset="0"].on'); P.q('[data-dgset="1"]').click(); const back2 = snap() === two; return on1 && off1 && back1 && back2 && one !== two || [on1, off1, back1, back2, one, two, snap()];`, 'two loadouts are saved and switched between');
    await check(`P.q('[data-dgsetedit]').click(); const inp = SLOTPOP.el.querySelector('[data-dgsetname="0"]'); inp.value = 'Gold <b>'; inp.dispatchEvent(new Event('change', {bubbles: true})); const named = P.q('[data-dgset="0"]').textContent === 'Gold <b>' && !P.q('[data-dgset="0"] b');
      const saver = SLOTPOP.el.querySelector('[data-dgsetsave="0"]'); saver.click(); const over = DGSETS.on(0) && DGSETS.list()[0].name === 'Gold <b>'; SLOTPOP.el.querySelector('[data-dgsetclear="1"]').click(); const gone = DGSETS.list()[1] === null; SLOTPOP.close(); return named && over && gone || [named, over, gone];`, 'a loadout can be named, saved over and emptied');
    await check(`const D = DUNGEON.data(); D.curses = ['tough']; DGSETS.save(0); D.curses = ['hungry']; D.daily = null; DGPREP.back(); DGPREP.open(true); P.q('[data-dgset="0"]').click(); const ok = D.curses.join() === 'hungry'; D.curses = []; DGPREP.back(); return ok;`, 'using a loadout for the Daily leaves your curses alone');
    await check(`const gone = P.ids()[0], L = DGSETS.list()[0]; L.party = [gone, 999999]; L.charms = ['nope']; DGPREP.open(); P.q('[data-dgset="0"]').click(); const U = DGPREP.setup(); return U.party.length === 2 && U.party.includes(gone) && !DUNGEON.data().worn.length || U;`, 'a loadout with a Worker or charm you no longer have still works');
    await check(`P.fit(); DGPREP.best(); DGPREP.set('food', {cookedFish: 5}); S.inv.cookedFish = 9; S.inv.bread = 20; const [a, b] = P.party(); DUNGEON.setHp({who: a}, 1); ROSTER.byId(b).injured = Date.now() + 1e6; ROSTER.byId(b).hp = 0; BOSS.hpMiner = 1; CREW.memo.clear(); DUNGEON.fill();
      const X = DGPREP.mending(), was = {...S.inv}; P.q('[data-dgmend]').click(); const used = Object.entries(X.food).every(([id, n]) => was[id] - S.inv[id] === n), all = ['miner', a, b].every(who => DUNGEON.hp({who}) === DUNGEON.full({who}));
      return X.hurt === 3 && used && all && P.party().join() === [a, b].join() && !P.q('[data-dgmend]') || [X, used, all, P.party(), [a, b]];`, 'Heal the party: uses what it says, and an injured pick is back');
    await check(`P.fit(); S.inv.bread = 0; for(const id of DGPREP.foods()) if(id !== 'cookedFish') S.inv[id] = 0; S.inv.cookedFish = 0; BOSS.hpMiner = 1; DUNGEON.fill(); const ok = P.text().includes('No cooked food to heal') && !P.q('[data-dgmend]'); S.inv.cookedFish = 9; S.inv.bread = 2; P.fit(); DGPREP.back(); return ok;`, 'no food: no Heal button');
    await check(`P.q('[data-dungeon=again]').click(); let R = DUNGEON.run; const first = !!R; for(const m of R.party) DUNGEON.setHp(m, 0); R.phase = 'lost'; DUNGEON.fill(); const b = P.q('[data-dungeon=again]'); b?.click(); const asks = !DUNGEON.run && /Heal the party/.test(P.text());
      P.q('[data-dgmend]').click(); P.q('[data-dungeon=start]').click(); R = DUNGEON.run; const second = !!R; R.phase = 'cleared'; R.enemies = []; R.doors = []; DUNGEON.leave(); const loot = !!DUNGEON.home && !!P.q('[data-dungeon=again]'); P.fit(); P.q('[data-dungeon=again]').click(); const third = !!DUNGEON.run && !DUNGEON.home; P.end();
      return first && !!b && asks && second && loot && third || [first, !!b, asks, second, loot, third];`, 'Go again on the defeat and loot screens');
    flush();

    // ----- A boss for each floor theme -----
    for(const B of BOSSES){
      current = B.id; console.log(`Boss: ${B.id} (floor ${B.floor})`);
      const got = await G(`(() => { T.at(${B.floor}, ['boss']); const R = T.go('boss'); R.bag.gold = 5000;
        const e = R.enemies[0]; if(!e) return 'no boss';
        if(e.bossId !== '${B.id}') return 'got ' + e.bossId;
        if('${B.id}' === 'umbralShade'){ e.hp = Math.floor(e.max * 0.45); }
        T.steps(400, R => { R.enemies.filter(x => x.boss).forEach(x => x.hp = Math.max(x.hp, x.max * 0.3)); return ${B.check}; });
        return (${B.check}) ? 'ok' : 'special move not seen: ' + R.log; })()`);
      expect(got === 'ok', got);
      await G('DUNGEON.fill(); DGROOM.draw()'); await page.waitForTimeout(300);
      await page.screenshot({path: path.join(OUT, `dungeon-${B.id}.png`)});
      const drop = await G(`(() => { const R = DUNGEON.run, drop = DGBOSS.get('${B.id}').drop; R.enemies.forEach(e => e.hp = 0); DUNGEON.decide(R);
        return R.phase === 'cleared' && R.bag.items[drop] > 0 ? 'ok' : 'no ' + drop + ' in the bag (' + R.phase + ')'; })()`);
      expect(drop === 'ok', drop);
      flush();
    }
    current = 'boss gear'; console.log('Boss gear recipes');
    expect(await G(`CFG.dungeon.bosses.every(b => CFG.smithing.some(r => r.inputs?.[b.drop]) && itemOf(b.drop)?.icon)`), 'a boss material without a recipe or picture');
    expect(await G(`EQUIP.stats(itemOf('frostBlade')).speed === 8`), 'boss gear extra stats not counted');
    await G(`T.alive(); DUNGEON.leave(); DUNGEON.done()`); flush();

    // ----- Puzzle and event rooms -----
    // (A look at each room first: tests/out/dungeon-room-*.png.)
    for(const [room, f] of [['puzzle', 8], ['mimic', 11], ['lost', 13]]){
      await G(`T.at(${f}, ['${room}']); T.go('${room}'); DUNGEON.fill(); 'ok'`); await page.waitForTimeout(1500);
      await page.screenshot({path: path.join(OUT, `dungeon-room-${room}.png`)});
    }
    current = 'torch puzzle'; console.log('Room: torch puzzle');
    expect(await G(`(() => { T.at(8, ['puzzle']); const R = T.go('puzzle'), E = R.event, gold = R.bag.gold;
      for(const k of E.order) DGEVENT.torch(k); return E.state === 'won' && R.bag.gold > gold && R.phase === 'event' && R.doors.length > 0; })()`), 'solving the puzzle');
    expect(await G(`(() => { T.at(9, ['puzzle']); const R = T.go('puzzle'), E = R.event;
      DGEVENT.torch(E.order[1]); return E.state === 'failed'; })()`), 'a wrong torch');
    await G('DUNGEON.fill(); DGROOM.draw()'); flush();

    current = 'mimic chests'; console.log('Room: mimic chests');
    expect(await G(`(() => { T.at(11, ['mimic']); const R = T.go('mimic'), E = R.event, k = E.mimics[0];
      DGEVENT.chest(k); if(R.phase !== 'fight' || !R.enemies[0]?.mimic) return false;
      T.steps(5); R.enemies.forEach(e => e.hp = 0); DUNGEON.decide(R); return R.phase === 'cleared' && R.doors.length > 0; })()`), 'a mimic fight');
    expect(await G(`(() => { T.at(12, ['mimic']); const R = T.go('mimic'), E = R.event, gold = R.bag.gold, k = [0, 1, 2].find(i => !E.mimics.includes(i));
      DGEVENT.chest(k); return E.state === 'open' && R.phase === 'event' && R.bag.gold > gold; })()`), 'a real chest');
    flush();

    current = 'lost miner'; console.log('Room: lost miner');
    expect(await G(`(() => { const R = T.at(3, ['fight']); return !DUNGEON.doorsFor(4, R).includes('lost') && !DGEVENT.allowed(R, 'lost', 4); })()`), 'the lost miner turned up too early');
    expect(await G(`(() => { T.at(13, ['lost']); const R = T.go('lost'); DGEVENT.lost(true);
      return R.bag.lost && !DGEVENT.allowed(R, 'lost', 20); })()`), 'taking the lost miner along');
    const joined = await G(`(() => { const name = DUNGEON.run.bag.lost.name, n = ROSTER.all().length, t = S.inv.epicTicket || 0;
      const dest = GACHA.dest; GACHA.dest = () => 'bench';   // (room for them)
      T.alive(); DUNGEON.leave(); DUNGEON.done(); GACHA.dest = dest;
      const w = ROSTER.all().find(x => x.name === name && x.rescued);
      return w && ROSTER.all().length === n + 1 && WTRAITS.of(w)?.rare ? 'ok' : 'they did not join with a rare trait'; })()`);
    expect(joined === 'ok', joined);
    flush();

    // ----- Fight moves -----
    current = 'fight moves'; console.log('Fight moves');
    const moves = await G(`(() => {
      const out = [], traits = Object.keys(CFG.dungeon.moves.byTrait);
      for(const t of traits){
        T.at(16, ['elite']); const R = T.go('elite'), m = R.party.find(x => x.who !== 'miner'); if(!m) return 'no Worker in the party';
        ROSTER.byId(m.who).traits.born = t; R.enemies.forEach(e => { e.hp = e.max = 1e6; });
        for(const x of R.party) DUNGEON.setHp(x, Math.ceil(DUNGEON.full(x) / 3));
        if(!DGMOVES.ready(R, m)) { out.push(t + ': not ready'); continue; }
        const before = JSON.stringify([R.enemies.map(e => [e.hp, !!e.dazed]), R.party.map(x => DUNGEON.hp(x)), R.taunt, R.shield, R.rally, R.bag.gold]);
        DUNGEON.swapRow(m.who);   // (a tap on their head, in a fight)
        const after = JSON.stringify([R.enemies.map(e => [e.hp, !!e.dazed]), R.party.map(x => DUNGEON.hp(x)), R.taunt, R.shield, R.rally, R.bag.gold]);
        if(!R.moved[m.who]) out.push(t + ': not marked used');
        if(before === after) out.push(t + ': did nothing');
        if(DGMOVES.ready(R, m)) out.push(t + ': ready twice in a floor');
      }
      // Auto moves: on their own go.
      T.at(17, ['fight']); const R = T.go('fight'); R.enemies.forEach(e => { e.hp = e.max = 1e6; }); DUNGEON.data().autoMoves = true;
      T.steps(60, R => R.party.some(x => R.moved[x.who]));
      if(!R.party.some(x => R.moved[x.who])) out.push('auto: nobody used a move');
      return out.length ? out.join('; ') : 'ok'; })()`);
    expect(moves === 'ok', moves);
    await G('DUNGEON.fill(); DGROOM.draw()'); await page.waitForTimeout(300);
    await page.screenshot({path: path.join(OUT, 'dungeon-moves.png')});
    await G(`T.alive(); DUNGEON.leave(); DUNGEON.done()`);
    flush();

    // ----- Saved and loaded mid-run -----
    current = 'reload'; console.log('Saved mid-run, loaded again');
    await G(`T.at(15, ['boss']); T.go('boss'); save(); 'ok'`);
    await page.reload(); await page.waitForFunction(() => window.__G, null, {timeout: 15000}); await page.waitForTimeout(1200);
    expect(await G(`(() => { SCREEN.message && SCREEN.close(); SCREEN.open('dungeon'); const R = DUNGEON.run; return R?.enemies[0]?.bossId === 'mossMother'; })()`), 'the boss run did not come back');
    await page.waitForTimeout(1500);
    flush();
  }finally{ await browser.close(); }
  console.log(failures ? `\n${failures} problem(s).` : '\nEvery Dungeon boss, room and move works.');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
