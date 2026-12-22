#!/usr/bin/env node
// Workshop check: builds the game, loads the v0.5 save with every station open and run by a Worker, and checks that no
// station loses work: a repeat (and Make more) waits for ingredients and says what it needs, each job keeps its own
// slot, Cancel gives the ingredients back, the fire feeds itself, stations feed each other over hours away, and an
// older save's jobs carry on. Buttons are pressed with real taps. Screenshots go to tests/out/ (workshop-*.png).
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
    const stock = inv => G(`for(const c of Object.values(CRAFTERS)) S[c.key] = []; S.opIdle = {}; S.cookFuel = 0; S.cookLast = Date.now();
      for(const id of ['copper', 'iron', 'tin', 'silver', 'coal', 'charcoal', 'copperBar', 'ironBar', 'silverBar', 'oakLog', 'oakPlank', 'fish', 'cookedFish', 'ironSword']) S.inv[id] = 0;
      Object.assign(S.inv, ${JSON.stringify(inv)}); save(); 1`);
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
    for(const [k, id] of [[2, 'silverBar'], [0, 'copperBar'], [1, 'ironBar']]){ await tap(`[data-cslot="furnace:${k}"]`); await tap(`[data-popstart="furnace:${id}"]`); }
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
    expect(await G('S.inv.oakLog === 20 && S.cookFuel === 0') && Math.abs(cooked - 40 * 60 / sec) <= 1, `it burns down to the 20 logs it leaves (${cooked} fish)`);
    await tap('[data-fireleave]'); expect(await G('S.cookAuto.leave') === 100, 'Leave: a tap picks another amount');
    await tap('[data-fireauto]'); await G('S.cookAuto.leave = 0; 1'); await pass(600);
    expect(await G('!S.cookAuto.on && S.inv.oakLog === 20'), 'switched off, no log goes on');
    await tap('[data-fuel]'); expect(await G('S.inv.oakLog === 19 && S.cookFuel > 0'), 'and one by hand still does');
    await G('S.cookAuto.on = true; S.cookFuel = 0; S.inv.charcoal = 5; 1'); await page.waitForTimeout(300);
    expect(await G('S.inv.charcoal === 4 && S.inv.oakLog === 19'), 'charcoal goes on before logs');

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
