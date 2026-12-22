#!/usr/bin/env node
// Workshop check: builds the game, loads the v0.5 save with every station open and run by a Worker, and checks that no
// station loses work: a repeat (and Make more) waits for ingredients and says what it needs, each job keeps its own
// slot, Cancel gives the ingredients back, the fire feeds itself, stations feed each other over hours away, and an
// older save's jobs carry on. And the station's one screen: have and need, amounts, all slots, filters, Cooked fish, what
// things are for, and that it remembers. And the Workshop tab: what each card says, Restart all, Pick best, making things
// for an order, and where every ingredient comes from. Buttons are pressed with real taps. Screenshots go to tests/out/ (workshop-*.png).
//
//   node tests/workshop.js            build, then check
//   node tests/workshop.js --no-build check the index.html that is already there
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
    const tap = async sel => {                               // a real tap in the middle of it, once it has stopped moving
      const el = page.locator(sel).first(); await el.click({trial: true, timeout: 5000});
      const b = await el.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(450);
    };
    const shot = name => page.screenshot({path: path.join(OUT, `workshop-${name}.png`)});
    // Empty stations, this in the Inventory, and nothing else of it.
    const stock = async inv => { await G(`for(const c of Object.values(CRAFTERS)) S[c.key] = []; S.opIdle = {}; S.cookFuel = 0; S.cookLast = Date.now();
      for(const id of ['copper', 'iron', 'tin', 'silver', 'coal', 'charcoal', 'copperBar', 'ironBar', 'silverBar', 'oakLog', 'oakPlank', 'fish', 'cookedFish', 'ironSword']) S.inv[id] = 0;
      Object.assign(S.inv, ${JSON.stringify(inv)}); save(); 1`); await page.waitForTimeout(250); };   // (the window redraws first: its buttons may move)
    // The clock moves on this many seconds (the stations catch up as after being away).
    const pass = seconds => G(`(() => { const real = Date.now; const t = real() + ${seconds} * 1000; window.__shift = (window.__shift || 0) + ${seconds} * 1000;
      Date.now = () => real() + ${seconds} * 1000; STATIONS.update(t); return 1; })()`);
    await G(`S.gold = 1e9; S.depth = 800; for(const st of CFG.stations) S.shop[st.id] = true; for(const s of CFG.shop) S.shop[s.id] = true;
      for(const id of Object.keys(CFG.skills)) S.xp[id] = Math.max(S.xp[id] || 0, 3e4); (S.stOpen ||= {}).herbalist = true;
      for(let i = 0; i < 8; i++) ROSTER.make('mine', {look: i % 4}); ROSTER.touch(); SCREEN.close();
      for(const id of Object.keys(CRAFTERS)) CREW.setOperator(id, {area: 'mine', i: CREW.free('mine')[0]}); save(); render(); 1`);

    console.log('Slots');
    await stock({copper: 100, iron: 500, silver: 500, coal: 500});
    await G("SCREEN.open('furnace'); 1"); await page.waitForTimeout(700);
    for(const [k, id] of [[2, 'silverBar'], [0, 'copperBar'], [1, 'ironBar']]){ await tap(`[data-cslot="furnace:${k}"]`); await tap(`[data-crpick="furnace:${id}"]`); await tap('[data-crstart]'); }
    expect(await G("[0, 1, 2].map(k => CRAFTERS.furnace.at(k)?.id).join()") === 'copperBar,ironBar,silverBar', 'a recipe starts in the slot that was tapped');
    await tap('[data-cslot="furnace:1"]');
    expect(await page.evaluate(() => { const el = document.querySelector('.slotpop .mwin-title span'), b = el.getBoundingClientRect(); return document.elementFromPoint(b.x + 4, b.y + b.height / 2) === el; }), "the slot's window shows its title");
    await G('CRAFTERS.furnace.at(0).end = Date.now() - 1; 1'); await page.waitForTimeout(300);
    expect(await G('!CRAFTERS.furnace.at(0) && CRAFTERS.furnace.at(1).id === "ironBar"'), 'when one finishes, the others stay where they are');
    await tap('[data-poprepeat]');
    expect(await G('CRAFTERS.furnace.at(1).repeat && !CRAFTERS.furnace.at(2).repeat'), 'Repeat works on the job its window shows');
    await shot('slot');

    console.log('Cancel');
    const before = await G('[S.inv.iron, S.inv.coal].join()');
    await tap('[data-popcancel]');
    expect(before === '450,470' && await G('[S.inv.iron, S.inv.coal].join()') === '500,480' && await G('!CRAFTERS.furnace.at(1) && !!CRAFTERS.furnace.at(2)'), `Cancel gives everything back and frees the slot (${before} → ${await G('[S.inv.iron, S.inv.coal].join()')})`);
    await stock({copper: 10, charcoal: 9});
    await G("CRAFTERS.furnace.start('copperBar'); S.inv.coal = 50; CRAFTERS.furnace.cancel(0); 1");
    expect(await G('[S.inv.copper, S.inv.charcoal, S.inv.coal].join()') === '10,9,50', 'and exactly what it took (charcoal, not coal)');

    console.log('Waiting');
    await stock({copper: 25, coal: 500});
    await G("CRAFTERS.furnace.start('copperBar'); CRAFTERS.furnace.toggleRepeat(0); 1");
    await pass(600); await page.waitForTimeout(300);
    expect(await G('S.inv.copperBar === 2 && CRAFTERS.furnace.at(0)?.waiting === true'), 'a repeat that runs out waits in its slot');
    const says = await page.locator('#furnace-wait').textContent();
    expect(/^Copper bar: needs 5 copper/.test(says), `and says what it needs ("${says}")`);
    await tap('[data-cslot="furnace:0"]'); expect(await page.evaluate(() => { const l = document.querySelector('.slotpop .popin'); return l.scrollHeight <= l.clientHeight + 1; }), 'its window shows everything, down to Cancel');
    await shot('waiting'); await G('SLOTPOP.close(); 1');
    expect(await G("render(), !document.getElementById('w-furnace').classList.contains('active')"), 'its Workshop card is not Active then');
    await G('S.inv.copper += 10; 1'); await page.waitForTimeout(300);
    expect(await G('!CRAFTERS.furnace.at(0).waiting && S.inv.copper === 5'), 'it carries on by itself once there is enough');
    await pass(600); await G('CRAFTERS.furnace.toggleRepeat(0); 1');
    expect(await G('!CRAFTERS.furnace.at(0)'), 'Repeat off while it waits: the slot is free');
    await stock({copper: 30, coal: 500});
    await G("CRAFTERS.furnace.start('copperBar'); 1"); await tap('[data-cslot="furnace:0"]'); await page.locator('#popmore').fill('4'); await G('SLOTPOP.close(); 1');
    await pass(600);
    expect(await G('S.inv.copperBar === 3 && CRAFTERS.furnace.at(0).waiting && CRAFTERS.furnace.at(0).more === 2'), 'Make more waits too, and remembers how many are left');
    await G('S.inv.copper = 500; 1'); await page.waitForTimeout(200); await pass(600);
    expect(await G('S.inv.copperBar === 5 && !CRAFTERS.furnace.at(0)'), 'then makes exactly the rest');

    console.log('Hours away');
    await stock({ironBar: 500, oakLog: 2000, oakPlank: 2});
    await G("CRAFTERS.anvil.start('ironSword'); CRAFTERS.anvil.toggleRepeat(0); CRAFTERS.sawmill.start(CRAFTERS.sawmill.recipes()[0].id); CRAFTERS.sawmill.toggleRepeat(0); 1");
    const xp = await G('S.xp.smithing'); await pass(8 * 3600);
    const [swords, planks, made] = await G("[S.inv.ironSword, S.inv.oakPlank, 2 + 1000]");
    expect(swords === 250 && planks <= made, `the Sawmill feeds the Anvil over 8 hours (${swords} swords)`);
    expect(await G('S.xp.smithing') > xp + 249 * 40 && await G('S.inv.ironBar') === 0, 'with their xp, and no more than the bars there were');
    await stock({copper: 5000, coal: 5000});
    await G("CRAFTERS.furnace.start('copperBar'); CRAFTERS.furnace.toggleRepeat(0); window.__op = CREW.operator('furnace'); CREW.setOperator('furnace', null); STATIONS.update(Date.now()); 1");
    await pass(3600);
    expect(await G('S.inv.copperBar') === 0, 'nothing is made while nobody runs a station');
    await G("CREW.setOperator('furnace', window.__op); 1");

    console.log('The fire');
    await stock({fish: 5000, oakLog: 60});
    await G("S.cookAuto = undefined; SCREEN.open('cooking'); CRAFTERS.cooking.start('cookedFish'); CRAFTERS.cooking.toggleRepeat(0); 1"); await page.waitForTimeout(700);
    expect(await G('S.cookFuel > 0 && S.inv.oakLog === 59'), 'Auto fuel is on at first: a log goes on by itself');
    await shot('cooking');
    const sec = await G("CRAFTERS.cooking.ms(CRAFTERS.cooking.recipe('cookedFish')) / 1000");   // (before: hours of work can earn them a faster trait)
    await pass(8 * 3600);
    const cooked = await G('S.inv.cookedFish');
    // (Up to 2 short: the last one isn't done when the fire goes out, and the first one started before a trait earned by now made them faster.)
    expect(await G('S.inv.oakLog === 20 && S.cookFuel === 0') && cooked <= 40 * 60 / sec && cooked > 40 * 60 / sec - 2, `it burns down to the 20 logs it leaves (${cooked} fish)`);
    await tap('[data-fireleave]'); expect(await G('S.cookAuto.leave') === 100, 'Leave: a tap picks another amount');
    await tap('[data-fireauto]'); await G('S.cookAuto.leave = 0; 1'); await pass(600);
    expect(await G('!S.cookAuto.on && S.inv.oakLog === 20'), 'switched off, no log goes on');
    await tap('[data-fuel]'); expect(await G('S.inv.oakLog === 19 && S.cookFuel > 0'), 'and one by hand still does');
    await G('S.cookAuto.on = true; S.cookFuel = 0; S.inv.charcoal = 5; 1'); await page.waitForTimeout(300);
    expect(await G('S.inv.charcoal === 4 && S.inv.oakLog === 19'), 'charcoal goes on before logs');

    console.log('One screen');
    await stock({copper: 45, coal: 500, silver: 50, iron: 20});
    await G("S.stationPicks = undefined; SCREEN.open('furnace'); 1"); await page.waitForTimeout(700);
    const text = sel => page.locator(sel).first().innerText(), jobs = st => G(`CRAFTERS.${st}.running().map(j => [j.slot, j.id, j.repeat ? 'r' : (j.more || 0) + (j.waiting ? 0 : 1)].join(' ')).join()`);
    expect(/45\/10/.test(await text('[data-crpick="furnace:copperBar"] .needs')) && await page.locator('[data-crpick="furnace:ironBar"] .need.short').count() === 1, 'a recipe shows have and need, red when short');
    await tap('[data-crpick="furnace:copperBar"]'); await tap('[data-cramount="furnace:repeat"]'); await tap('[data-crall]'); await tap('[data-crstart]');
    expect(await jobs('furnace') === '0 copperBar r,1 copperBar r,2 copperBar r', 'three repeating slots in 4 taps');
    expect(/All slots are busy/.test(await text('[data-crstart]')), 'the start button says why it can\'t');
    await stock({copper: 45, coal: 500}); await tap('[data-cramount="furnace:10"]'); await page.waitForTimeout(200);
    expect(/10 × copper bar/.test(await text('[data-crstart]')) && /enough for 4 now/.test(await text('[data-crstart]')), `it says what it will do ("${(await text('[data-crstart]')).replace(/\s+/g, ' ')}")`);
    await tap('[data-crstart]');
    expect(await jobs('furnace') === '0 copperBar 4,1 copperBar 3,2 copperBar 3', '10 over all slots: 4, 3 and 3');
    await G('S.inv.copper += 55; 1'); await pass(3600);
    expect(await G('S.inv.copperBar === 10 && S.inv.copper === 0 && !CRAFTERS.furnace.running().length'), 'and exactly 10 are made');
    await stock({copper: 45, coal: 500}); await tap('[data-cramount="furnace:max"]'); await tap('[data-crall]'); await tap('[data-crstart]');
    expect(await jobs('furnace') === '0 copperBar 4', 'Max: as many as there is enough for, in one slot');
    await G("SCREEN.close(); SCREEN.open('furnace'); 1"); await page.waitForTimeout(500);
    expect(await page.locator('[data-crpick="furnace:copperBar"].on').count() === 1 && await page.locator('[data-cramount="furnace:max"].on').count() === 1, 'it remembers the recipe and the amount');
    // The Anvil: filters, and what a thing is for.
    await stock({ironBar: 9, oakPlank: 4, copperBar: 3, ironSword: 2});
    await G("SCREEN.open('anvil'); 1"); await page.waitForTimeout(600);
    const count = () => page.locator('#anvil-recs [data-crpick]').count(), all = await count();
    const kinds = []; for(const f of ['weapon', 'armor', 'tool', 'boss']){ await tap(`[data-crfilter="anvil:${f}"]`); kinds.push(await count()); }
    expect(all === await G('CFG.smithing.length') && kinds.every(n => n > 0) && kinds.reduce((a, b) => a + b) === all, `every Anvil recipe is under one filter (${kinds.join(' + ')} = ${all})`);
    await tap('[data-crfilter="anvil:weapon"]'); await tap('[data-crcan]');
    expect(await G("[...document.querySelectorAll('#anvil-recs [data-crpick]')].every(r => CRAFTERS.anvil.canMake(CRAFTERS.anvil.recipe(r.dataset.crpick.split(':')[1])) > 0)") && await count() > 0, 'Can make shows only those');
    await tap('[data-crpick="anvil:ironSword"]');
    expect(/30/.test(await text('.crec.on .cuse')) && /Combat Lv 10/.test(await text('.crec.on .cuse')) && /×2/.test(await text('.crec.on .lright')), 'a sword shows its attack, the level to wear it and how many you have');
    await shot('anvil');
    expect(await G('CRAFTERS.crafting.recipes().concat(...["furnace", "anvil", "cooking", "sawmill", "herbalist"].map(k => CRAFTERS[k].recipes())).every(r => itemUse(r) && !/undefined|NaN/.test(itemUse(r)))'), 'everything the stations make says what it is for');
    // Cooked fish: one entry, the fish picked inside it.
    await stock({fish: 3, oakLog: 30}); await G("S.inv.trout = 8; S.inv.pike = 2; SCREEN.open('cooking'); 1"); await page.waitForTimeout(600);
    expect(await G("[...document.querySelectorAll('#cooking-recs .rtext b')].filter(b => b.textContent === 'Cooked fish').length") === 1, 'Cooked fish is one recipe');
    await tap('[data-crpick="cooking:cookedFish"]'); expect(await G("CRAFTERS.cooking.current().id") === 'cookTrout', 'with the fish you have most of');
    await tap('[data-crvar="cooking:cookPike"]'); await shot('fish'); await tap('[data-crstart]');
    expect(await G("CRAFTERS.cooking.at(0).id === 'cookPike' && S.inv.pike === 1"), 'or the one you pick');
    // On a small phone the start button stays in reach.
    await page.setViewportSize({width: 360, height: 600}); await G("SCREEN.open('anvil'); 1"); await page.waitForTimeout(700);
    expect(await page.evaluate(() => { const b = document.querySelector('[data-crstart]').getBoundingClientRect(), el = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!el?.closest('[data-crstart]'); }), 'the start button is in view on a small phone');
    await page.setViewportSize({width: 420, height: 860});

    console.log('The Workshop tab');
    const card = id => text(`#w-${id} .stact`), row = id => text(`[data-wsrow="${id}"]`).then(t => t.replace(/\s+/g, ' '));
    const openTab = async () => { await G("SCREEN.close(); SLOTPOP.close(); SHEET.setOpen(false); 1"); await page.waitForTimeout(400); await tap('[data-t=work]'); await page.waitForTimeout(500); };
    await stock({copper: 100, coal: 500, ironBar: 100, oakPlank: 0, fish: 50, oakLog: 0});
    await G(`S.stationPicks = {}; S.cookAuto = {on: true, leave: 20}; window.__saw = CREW.operator('sawmill'); CREW.setOperator('sawmill', null);
      CRAFTERS.furnace.start('copperBar', {repeat: true}); S.smiths = [{id: 'ironSword', slot: 0, start: 0, end: 0, repeat: true, waiting: true, since: Date.now()}]; CRAFTERS.cooking.start('cookedFish', {n: 5}); 1`);
    await openTab();
    const words = []; for(const id of ['furnace', 'anvil', 'cooking', 'sawmill', 'crafting']) words.push(await card(id));
    expect(words.join() === 'Running,Waiting,No fire,Nobody,Idle', `the cards say how each station is doing (${words.join(', ')})`);
    expect(await page.locator('[data-wsrow="furnace"]').count() === 0 && /Iron sword needs .*oak plank.*Find/i.test(await row('anvil')) && /no fuel.*Find/i.test(await row('cooking')) && /Nobody.*Pick best/i.test(await row('sawmill')), 'the board says what each one needs, and leaves out the running one');
    await shot('tab');
    // Pick best: the fastest free Worker, someone on the bench too.
    await G("window.__ace = ROSTER.make('bench', {look: 2, perks: {rarity: 'epic', mods: {speed: 90}}}); ROSTER.touch(); CREW.memo.clear(); 1");
    const fastest = await G("(() => { const b = CREW.best(), at = CREW.at(b.area, b.i); return at.id === window.__ace.id || JSON.stringify([b, CREW.speedAt(b), CREW.speedAt(CREW.where(window.__ace.id))]); })()");
    await tap('[data-wsrow="sawmill"] [data-wsbest]');
    expect(fastest === true && await G("S.operators.sawmill === window.__ace.id && CREW.doing('bench', CREW.where(window.__ace.id).i) === 'Running the Sawmill'") && await card('sawmill') === 'Idle', `Pick best takes the fastest free Worker, from the bench too (${fastest})`);
    expect(await G("CREW.best() && CREW.at(CREW.best().area, CREW.best().i).id !== window.__ace.id"), 'and somebody running a station is not free');
    await G("S.inv.oakLog = 60; S.cookAuto.on = false; 1"); await page.waitForTimeout(400); await tap('[data-wsfuel]');
    expect(await G('S.inv.oakLog === 50 && S.cookFuel > 0') && await card('cooking') === 'Running', 'Add fuel lights the fire');
    // Restart all: the last thing started, as it was, in every idle station.
    await stock({copper: 45, coal: 500, oakLog: 60, fish: 10}); await G("S.stationPicks = {}; S.cookFuel = 0; S.cookAuto = {on: true, leave: 0}; SHEET.setOpen(false); SCREEN.open('furnace'); 1"); await page.waitForTimeout(700);
    await tap('[data-crpick="furnace:copperBar"]'); await tap('[data-cramount="furnace:10"]'); await tap('[data-crall]'); await tap('[data-crstart]');
    await G("SCREEN.close(); SCREEN.open('cooking'); 1"); await page.waitForTimeout(600); await tap('[data-crpick="cooking:cookedFish"]'); await tap('[data-cramount="cooking:repeat"]'); await tap('[data-crstart]');
    await G("CRAFTERS.furnace.pick('silverBar'); for(const c of Object.values(CRAFTERS)) S[c.key] = []; S.inv.copper = 45; S.inv.fish = 10; 1"); await openTab();
    expect(/Last: Copper bar ×10.*Again/i.test(await row('furnace')) && /on repeat.*Again/i.test(await row('cooking')), `idle ones say what was made last ("${await row('furnace')}")`);
    await shot('restart'); await tap('[data-wsall]');
    expect(await jobs('furnace') === '0 copperBar 4,1 copperBar 3,2 copperBar 3' && /^0 \w+ r$/.test(await jobs('cooking')) && await page.locator('[data-wsall]').count() === 0, 'Restart all starts both again, as they were');
    await G('S.smelts = []; S.inv.copper = 20; 1'); await page.waitForTimeout(300); await tap('[data-wsrow="furnace"] [data-wsagain]');
    expect(await G('CRAFTERS.furnace.running().length > 0'), 'Again does it for one');

    console.log('Orders and ingredients');
    await stock({ironBar: 9, oakPlank: 1, ironSword: 1});
    await G(`SHEET.setOpen(false); S.orders = {all: {slots: [{item: 'ironSword', n: 5, rewards: [{id: 'coal', n: 1}]}, null, null], next: Date.now() + 9e6}}; S.stationPicks.anvil = {filter: 'boss', can: true}; ORDERS.show(); 1`); await page.waitForTimeout(700);
    await tap('[data-order="0"]'); expect(/Make 4 at the Anvil/i.test(await text('[data-makethis]')), 'an order says how many are still to make'); await shot('order');
    await tap('[data-makethis]'); await page.waitForTimeout(500);
    expect(await G("SCREEN.current === 'anvil' && CRAFTERS.anvil.current().id === 'ironSword'") && /4/.test(await text('[data-cramount="anvil:n"].on')), 'and opens the Anvil with the sword and the 4 filled in');
    await tap('.crec.on [data-crfind]'); expect(/Oak plank/i.test(await text('.slotpop')) && /Made at the Sawmill/i.test(await text('.slotpop')), 'a missing ingredient: where it comes from'); await shot('find');
    await tap('.slotpop [data-makethis]'); await page.waitForTimeout(500);
    expect(await G("SCREEN.current === 'sawmill' && outOf(CRAFTERS.sawmill.current()) === 'oakPlank'"), 'and Make goes to the station that makes it');
    await tap('.crec.on [data-crfind]'); await tap('.slotpop [data-findgo]'); await page.waitForTimeout(900);
    expect(await G("SCREEN.current === 'forest'"), 'and on to the forest for the logs');
    await stock({oakPlank: 50, ironBar: 500}); await G("SCREEN.close(); CRAFTERS.anvil.prepare('ironSword', 4); SCREEN.open('anvil'); 1"); await page.waitForTimeout(700); await tap('[data-crstart]');
    expect(await G("CRAFTERS.anvil.running().length === 1 && CRAFTERS.anvil.at(0).more === 3 && CRAFTERS.anvil.amount() === '1' && ORDERS.coming('ironSword') === 4"), 'starting makes exactly those, and the number is not left on');
    const lost = await G(`[...new Set(Object.values(CRAFTERS).flatMap(c => c.recipes().flatMap(r => Object.keys(c.needs(r)))))].filter(id => { const p = FIND.places(id); return !p.length || p.some(x => /undefined|NaN/.test(x.text) || !(x.mine || CFG.stations.some(s => s.id === (x.make || x.go)))); }).join()`);
    expect(lost === '', `every ingredient has a place it comes from${lost ? ` (not: ${lost})` : ''}`);
    await G("SCREEN.close(); SHEET.setOpen(false); 1");

    console.log('Upgrades');
    await stock({copper: 1000, coal: 1000, copperBar: 10, oakPlank: 5});
    await G("S.stationLv = {}; S.stationPicks = {}; S.gold = 1e6; SCREEN.open('furnace'); 1"); await page.waitForTimeout(700);
    const slow = await G("CRAFTERS.furnace.ms(CRAFTERS.furnace.recipe('copperBar'))");
    await tap('[data-upshow]'); expect(await page.locator('[data-upbuy]').isDisabled() && /5\/20 Oak plank/i.test(await text('.upneed.short')), 'an upgrade says what is missing');
    await tap('[data-upfind]'); expect(/Made at the Sawmill/i.test(await text('.slotpop')) && /takes 20/i.test(await text('.slotpop')), 'and Find where it comes from'); await G('SLOTPOP.close(); 1');
    await tap('[data-upshow]'); await G('S.inv.oakPlank = 25; 1'); await page.waitForTimeout(400); await shot('upgrade');
    expect(await page.locator('[data-upbuy]').isEnabled(), 'with enough, the open window lets you buy it'); await tap('[data-upbuy]');
    const fast = await G("CRAFTERS.furnace.ms(CRAFTERS.furnace.recipe('copperBar'))"), was = 30000 / slow;
    expect(await G('S.stationLv.furnace === 1 && S.gold === 990000 && S.inv.oakPlank === 5 && S.inv.copperBar === 0') && Math.abs(30000 / fast - was - 0.15) < 0.01, `level 1 is paid for and 15% faster (${slow} to ${fast} ms)`);
    expect(await page.locator('.slotpop').count() === 1, 'one little window is left, for the next level');
    await G("S.inv.ironBar = 20; S.inv.willowBeam = 20; S.smelts = []; 1"); await page.waitForTimeout(400); await tap('[data-upbuy]'); await G('SLOTPOP.close(); 1'); await page.waitForTimeout(300);
    expect(await page.locator('.cslot[data-cslot^="furnace"]').count() === 4, 'level 2: a fourth slot');
    await tap('[data-crpick="furnace:copperBar"]'); await tap('[data-cramount="furnace:10"]'); if(!await page.locator('[data-crall].on').count()) await tap('[data-crall]'); await tap('[data-crstart]');
    expect(await jobs('furnace') === '0 copperBar 3,1 copperBar 3,2 copperBar 2,3 copperBar 2', 'All slots fills the new one too'); await pass(8 * 3600);
    expect(await G('S.inv.copperBar === 10 && !S.smelts.length'), 'and it works on while you are away');
    await G('S.xp.smelting = 0; S.gold = 1e9; Object.assign(S.inv, {silverBar: 99, mapleBeam: 99}); 1'); expect(await G("!STATIONUP.can('furnace')"), 'the skill level counts'); await G('S.xp.smelting = 3e4; 1');
    // The bonuses, each just before and just after level 3. (Chance: always, then never.)
    const bonus = await G(`(() => { const lv = (st, n) => { S.stationLv = {[st]: n}; }, out = {}, real = Math.random, C = CRAFTERS;
      const made = (st, id, item) => { S[C[st].key] = []; S.inv[item] = 0; const c = C[st], r = c.recipe(id); for(const [k, n] of Object.entries(c.needs(r))) S.inv[k] = n; c.start(id); c.running()[0].end = Date.now() - 1; STATIONS.update(Date.now()); return S.inv[item]; };
      lv('furnace', 2); out.coal = [C.furnace.needs(C.furnace.recipe('goldBar')).coal]; lv('furnace', 3); out.coal.push(C.furnace.needs(C.furnace.recipe('goldBar')).coal);
      lv('cooking', 2); out.fuel = [C.cooking.fuelSeconds(CFG.cookFuel)]; lv('cooking', 3); out.fuel.push(C.cooking.fuelSeconds(CFG.cookFuel));
      for(const [st, id, item] of [['anvil', 'ironHelmet', 'ironBar'], ['crafting', 'ironRod', 'ironBar'], ['sawmill', 'oakPlank', 'oakPlank'], ['herbalist', CFG.potions[0].id, CFG.potions[0].gives]]){
        out[st] = []; for(const [n, luck] of [[2, 0], [3, 0], [3, 0.99]]){ lv(st, n); Math.random = () => luck; try { out[st].push(made(st, id, item)); } finally { Math.random = real; } } }
      S.stationLv = {furnace: 2}; return JSON.stringify(out); })()`);
    expect(bonus === '{"coal":[20,15],"fuel":[60,120],"anvil":[0,1,0],"crafting":[0,1,0],"sawmill":[1,2,1],"herbalist":[1,2,1]}', `each station's own bonus at level 3 (${bonus})`);
    const loss = await G(`(() => { const v = id => itemOf(id).value, c = CRAFTERS.anvil; return CFG.smithing.filter(r => !r.extra && r.value <= Object.entries(c.needs(r)).reduce((s, [id, n]) => s + v(id) * n, 0)).map(r => r.name).join(); })()`);
    expect(loss === '', `gear sells for more than its ingredients${loss ? ` (not: ${loss})` : ''}`);
    await G("S.stationLv = {furnace: 9, anvil: 'x'}; 1"); expect(await G("CRAFTERS.furnace.slots() === 5 && !STATIONUP.next('furnace') && CRAFTERS.anvil.slots() === 3"), 'a strange level in a save does no harm');
    await openTab(); expect(await page.locator('#w-furnace .stpips i').count() === 5, 'the card shows its level'); await G("S.stationLv = {}; S.gold = 1e6; SHEET.setOpen(false); 1");

    console.log('Saves');
    // An older save: jobs without a slot, the middle one long finished.
    await stock({copper: 0});
    const old = await G(`(() => { const t = Date.now(); S.smelts = [{id: 'copperBar', start: t - 1e3, end: t + 9e6, repeat: true}, {id: 'ironBar', start: t - 9e4, end: t - 1, repeat: false}, {id: 'silverBar', start: t - 1e3, end: t + 9e6, repeat: false}];
      save(); return localStorage.getItem('knoflook-idle-v1'); })()`);
    expect(errors.length === 0, 'no errors' + (errors[0] ? ': ' + errors[0] : ''));
    const shift = await page.evaluate(() => window.__shift); await page.close();
    ({page, errors, G} = await open(browser, html.replace('window.__G =', `{ const real = Date.now; Date.now = () => real() + ${shift}; }\nwindow.__G =`), {'knoflook-idle-v1': old}));
    expect(await G('CRAFTERS.furnace.at(0)?.id === "copperBar" && CRAFTERS.furnace.at(0).repeat && !CRAFTERS.furnace.at(1) && CRAFTERS.furnace.at(2)?.id === "silverBar" && S.inv.ironBar === 1'), "an older save's jobs carry on, each in its own slot");
    expect(errors.length === 0, 'no errors after loading it' + (errors[0] ? ': ' + errors[0] : ''));
  } finally { await browser.close(); }
  console.log(failures ? `\n${failures} failed` : '\nThe Workshop works'); process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
