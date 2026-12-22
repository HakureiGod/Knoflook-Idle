import {CFG, SPRITES} from './00-settings.js';
import {DEVMODE} from './00c-dev-mode.js';
import {$, GOLD, MOTION, S, fmt, freshState, load, money, onNextFrame, save, setHTML, setState, setText} from './01-basics.js';
import {AREAS} from './01c-areas.js';
import {WORLD} from './01d-world.js';
import {BARS, COINS, M, ORE_FLY, buzz, dig, resetShaft, stepBars, tierCache} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {AUTO, CAM, MOVE, drawCounters, layout} from './04-movement.js';
import {DRILLPOP, DRILLS, LAYER, SLIMES, WORKERS} from './05-mine-helpers.js';
import {INVUI, SELL_HOLD, buildMiners, buildShop, buildWorkshop, buyMiner, buyShop, buySpeed, fitInvNames, invSeen, invToggle, openShop, renderInventory, renderMiners, renderShop, sellAll, sellOne, setBuyAmount, shopNeeds, showWorkshopTab, stationForSale, stationInfo, stationReady} from './06-upgrades-inventory-shop.js';
import {FULL, SCREEN, SIDEMENU, WIN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {FOREST} from './08-forest.js';
import {FORAGE, REGION, forestHud} from './08b-forest-life.js';
import {POND} from './08c-pond.js';
import {PONDGL} from './08c5-pond-gl.js';
import {FWORLD} from './08d-forest-world.js';
import {FCREW} from './08e-forest-crew.js';
import {AREATOOL, AXES, BASE, BIT, EQUIP, PLACES, ROD, TOOLS} from './09-pond-tools-equipment.js';
import {FARMING} from './09b-farm.js';
import {STALL} from './09b2-farm-stall.js';
import {FARMBOOK, FARMLOG, FARMORDERS} from './09b4-farm-book.js';
import {DECOR} from './09b5-farm-decor.js';
import {HERD} from './09b6-farm-animals.js';
import {DOG} from './09b7-farm-dog.js';
import {BENCH} from './09c-bench.js';
import {FARMYARD} from './09c3-farm-yard.js';
import {FAIR} from './09c4-farm-fair.js';
import {BOMBS, SLOTPOP} from './11-bombs-crafting.js';
import {STATIONS} from './11b-stations.js';
import {FIND, WORKSHOP} from './11d-workshop-tab.js';
import {STATIONUP} from './11e-station-upgrades.js';
import {CHEST, openNest} from './12-chests.js';
import {GACHA} from './12-gacha.js';
import {SOCKET} from './12-sockets.js';
import {WORKERINFO} from './12-workers.js';
import {CREW} from './12a-crew.js';
import {WTRAITS} from './12a2-traits.js';
import {JOBCREW} from './12a3-job-workers.js';
import {ORDERS} from './12b-orders.js';
import {BOOSTS} from './12c-boosts.js';
import {COLLECTION, GOALS, HEALTH, LAYERRULE} from './12d-health-layers-goals-collection.js';
import {FINDS, RANCH} from './12e-finds-places.js';
import {BLOCK, BOUNTIES, COMBAT_LOOP} from './12f-combat.js';
import {CREWCHIP, CREWWIN} from './12g-crew-window.js';
import {INBOX} from './12i-inbox.js';
import {ASC, AWAY, CREWTOOLS, DAILY, MAPS} from './12j-away-daily-ascension.js';
import {DUNGEON} from './12m-dungeon.js';
import {DGEVENT} from './12m2-dungeon-events.js';
import {DGMOVES} from './12m3-dungeon-moves.js';
import {DGPREP} from './12m4-dungeon-prep.js';
import {DGSETS} from './12m5-dungeon-loadouts.js';
import {HUNT} from './12p-hunt.js';
import {RAID} from './12q-raid.js';
import {QUARRY} from './12s-quarry.js';
import {SHORE} from './12s2-shore.js';
import {FISHBOSS} from './12s3-fish-bosses.js';
import {SLIMEPEN} from './12t-slime-pen.js';
import {ONLINE} from './12u-online.js';
import {ACCOUNT} from './12v-account.js';
import {FRIENDS} from './12w-friends.js';
import {MILESTONE, MINEX, MYSTERY} from './12y-mine-extras.js';
import {RACE} from './12z-dig-race.js';
import {CRAFTERS, LEVELUP, OFFLINE, OFFLOOT, SKILLS, areaSkill, showLevelRewards, showLevels} from './13-skills-offline.js';
import {MSG} from './13a-messages.js';
export function render(){
  MSG.place();
  EQUIP.memo.clear(); CREW.memo.clear();                    // (something may have changed: work them out afresh)
  WORKERINFO.render();
  ORDERS.tick(); ORDERS.update(); LEVELUP.update(); GOALS.update(); COLLECTION.update(); AREAS.update(); INBOX.render(); OFFLOOT.update(); CREWCHIP.update(); document.querySelector('.tabs [data-t="out"]')?.classList.toggle('blip', JOBCREW.cropReady());   // (a crop ready: the Surface tab's red blip)
  ASC.render(); SIDEMENU.update();
  if($('gold').dataset.shown !== fmt(Math.max(0, S.gold - COINS.pending))) drawCounters();
  renderMiners();
  renderShop();
  showWorkshopTab();
  BASE.update(); BASE.work(Date.now()); BASE.plan(); BOOSTS.hud(); AREATOOL.update(); forestHud();
  if(SCREEN.current === 'bounties'){ const k = BOUNTIES.data().list.map(b => BOUNTIES.have(b) + (b.done ? 'd' : '')).join(); if(BOUNTIES.key !== k){ BOUNTIES.key = k; BOUNTIES.fill(); } }   // (progress while it's open)
  ROD.update(); BIT.update();
  // The level of the activity on screen (top middle of the play area; top left in the mine, over depth and gold).
  const skill = areaSkill(), hud = $('skillHud');
  hud.hidden = !skill || FOREST.open();                     // (the forest shows it in its own view)
  hud.classList.toggle('topleft', skill === 'mining');
  // Centred, but on narrow screens nudged left so it never runs into the side menu's tab. (Measured only when
  // its text or the screen size changed: measuring forces the page to lay itself out again.)
  // (In the mine just "Lvl 30" with the bar under it, without the activity's name.) (A level-up message on its way there: it waits for it.)
  if(skill && !MSG.holds(skill)){ const html = skill === 'mining' ? SKILLS.html(skill).replace(/^<b>.*?<\/b>/, '').replace('Lv ', 'Lvl ') : SKILLS.html(skill), key = html + innerWidth; if(hud.dataset.key !== key){ hud.dataset.key = key;
    if(hud.innerHTML !== html) hud.innerHTML = html;
    hud.style.marginLeft = '';
    const overlap = skill === 'mining' ? 0 : hud.getBoundingClientRect().right - $('sideTab').getBoundingClientRect().left + 4;
    if(overlap > 0) hud.style.marginLeft = -overlap + 'px';
    } }
  STATIONS.update(Date.now()); for(const crafter of Object.values(CRAFTERS)) crafter.render();
  // Station entries with requirements (the Anvil needs Smelting 5; Cooking and Crafting need Surface): greyed out until they're met.
  for(const st of CFG.stations) if(st.req && $('w-' + st.id)){
    const row = $('w-' + st.id), ready = stationReady(st), sale = stationForSale(st);
    row.classList.toggle('locked', !ready && !sale);
    const info = row.querySelector('.ds span');
    if(info) setText(info, ready || sale ? '' : '\nRequires:\n' + shopNeeds(st) + (st.cost ? `\nThen ${fmt(st.cost)} gold` : ''));   // (cards in a grid have no text)
    if(row.matches('[data-stinfo]')) continue;              // (a Surface card: always tappable; its window says what's missing)
    const button = row.matches('[data-station]') ? row : row.querySelector('[data-station]');
    button.disabled = sale ? S.gold < st.cost : !ready;
    const label = sale ? `<span>${fmt(st.cost)}${GOLD()}</span><small>buy</small>` : '<span>Open</span>';   // (for sale: a Buy button)
    if(!row.matches('[data-station]') && button.dataset.label !== label){ button.dataset.label = label; button.innerHTML = label; }
  }
  WORKSHOP.update();                                         // the Workshop's cards and board
  // Cards in a grid (the Workshop and Surface tabs): their level.
  for(const st of CFG.stations){
    const lv = $('w-' + st.id)?.querySelector('.stlv'); if(!lv) continue;
    setText(lv, stationReady(st) ? (st.skill ? 'Lv ' + SKILLS.level(st.skill) : '') : stationForSale(st) ? 'For sale' : 'Locked');   // (locked: e.g. needs Surface)
  }
  // Woodcutting's and Fishing's entries show their level.
  for(const st of CFG.stations) if(st.skill && $('w-' + st.id)?.querySelector('.mwin-title small'))
    setText($('w-' + st.id).querySelector('.mwin-title small'), 'Lv ' + SKILLS.level(st.skill));
  if(!$('settingsScreen').hidden){                               // the stats, only while the Settings window is open
    const minutes = Math.floor((Date.now() - S.started) / 60000);
    setHTML($('stats'), [
      ['Depth', fmt(S.depth)],
      ['Gold', money(S.gold)],
      ['Taps', fmt(S.taps)],
      ['Playing for', minutes < 60 ? minutes + ' min' : (minutes / 60).toFixed(1) + ' h'],
      ...Object.entries(CFG.skills).map(([id, k]) => [k.name, 'Lv ' + SKILLS.level(id)]),
    ].map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`).join(''));
  }
}

// ===== THE MENU SHEET ON PHONES =====
// On narrow screens the menu slides up and down. Tap a tab to open it on that tab, tap the open tab
// to close it, or drag the grip or the tab bar.
export const SHEET = {
  el: document.querySelector('.side'),
  phone: matchMedia('(max-width: 759px)'),   // true on narrow screens
  isOpen: false,
  drag: null,          // details of a drag in progress
  ignoreClick: false,  // a drag shouldn't also count as a tap on a tab

  // How much stays visible when closed: from the menu's top edge down to the bottom of the tab buttons,
  // plus the phone's home-bar space. (The rounded top with the handle sits above the menu, so it always shows.)
  updatePeek(){
    const tabs = document.querySelector('.tabs');
    const homeBar = parseFloat(getComputedStyle(document.querySelector('main')).paddingBottom) - 16 || 0;
    const shown = tabs.getBoundingClientRect().bottom - this.el.getBoundingClientRect().top;
    document.documentElement.style.setProperty('--peek', Math.ceil(shown) + Math.max(0, homeBar) + 'px');
  },
  setOpen(open){ if(open !== this.isOpen) MOTION.hold(300); this.isOpen = open; this.el.classList.toggle('open', open); },   // (it slides for .25s)
  closedOffset(){ return this.el.offsetHeight - parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--peek')); },

  // A finger or mouse goes down on the grip or tab bar.
  down(e){
    if(!this.phone.matches) return;
    this.drag = {startY: e.clientY, startOffset: this.isOpen ? 0 : this.closedOffset(), offset: null, moved: false,
                 id: e.pointerId, lastY: e.clientY, speed: 0, lastTime: performance.now()};
  },
  // It moves: once it has moved more than 6 units, the sheet follows it.
  move(e){
    const d = this.drag;
    if(!d || e.pointerId !== d.id) return;
    const dy = e.clientY - d.startY;
    if(!d.moved && Math.abs(dy) > 6){ d.moved = true; this.el.classList.add('dragging'); }
    if(!d.moved) return;
    const now = performance.now();
    d.speed = (e.clientY - d.lastY) / Math.max(1, now - d.lastTime);
    d.lastY = e.clientY; d.lastTime = now;
    d.offset = Math.min(this.closedOffset(), Math.max(0, d.startOffset + dy));
    this.el.style.transform = `translateY(${d.offset}px)`;
  },
  // It lets go: snap open or closed (a quick flick decides, otherwise whether it's past halfway).
  up(e){
    const d = this.drag;
    if(!d || e.pointerId !== d.id) return;
    this.drag = null;
    if(!d.moved) return;
    this.ignoreClick = true;
    setTimeout(() => this.ignoreClick = false, 50);
    this.el.classList.remove('dragging');
    this.el.style.transform = '';
    this.setOpen(Math.abs(d.speed) > 0.4 ? d.speed < 0 : d.offset < this.closedOffset() / 2);
  },
};

// ===== BUTTONS, TAPS AND OTHER INPUT =====

// Tapping (or pressing Space/Enter on) the shaft digs.
$('tap').addEventListener('pointerdown', e => { e.preventDefault(); if(!MYSTERY.tapAt(e.clientX, e.clientY) && !DRILLPOP.down(e.clientX, e.clientY) && !SLIMES.tapAt(e.clientX, e.clientY)) dig(); });   // (a mystery door: opens it; holding a Drill: its window)
$('tap').addEventListener('pointerdown', () => BLOCK.down());   // (a fight: holding raises the shield)
$('tap').addEventListener('pointermove', e => DRILLPOP.move(e.clientX, e.clientY));
for(const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('tap').addEventListener(ev, () => { DRILLPOP.cancelHold(); BLOCK.up(); });
$('tap').addEventListener('keydown', e => { if(e.key === ' ' || e.key === 'Enter'){ e.preventDefault(); dig(); } });

// Sell buttons react to being pressed down (so holding works)...
document.addEventListener('pointerdown', e => {
  const sellButton = e.target.closest('[data-sell]');
  if(!sellButton) return;
  e.preventDefault();
  // The inventory is redrawn after every sale, which replaces the button being held. On a phone the finger's
  // "let go" would then go to the old, removed button and never arrive here, so the selling would never stop.
  // Catching the finger on the inventory list itself (which stays) makes sure the "let go" always arrives.
  try { $('invList').setPointerCapture(e.pointerId); } catch(_){}
  SELL_HOLD.start(sellButton.dataset.sell);
});
for(const event of ['pointerup', 'pointercancel', 'blur']) addEventListener(event, () => SELL_HOLD.stop());
$('invList').addEventListener('lostpointercapture', () => SELL_HOLD.stop());

// ...everything else reacts to a normal click. One listener for the whole page checks what was clicked.
// Every tap on a button or window is looked up here: [what was tapped, what to do]. Most are a data-…
// attribute (its value comes in as v, e.g. "furnace:copperBar"); "#…" is a button's id. The first match wins.
const TAPS = [
  ['openchest', v => CHEST.open(v || 'chest')],
  ['lbboard', v => ONLINE.pick(v)],                                         // the Leaderboard window (12u-online.js)
  ['lbjoin', () => ONLINE.join()],
  ['lbname', () => ONLINE.setName()],
  ['mdpick', v => MYSTERY.choose(v)],                                       // a mystery door's room (12y-mine-extras.js)
  ['mdclose', () => MYSTERY.close()],
  ['racego', () => RACE.start()],
  ['dailyclose', () => SCREEN.shut()],                                      // the login rewards window (DAILY)                                           // the dig race (12z-dig-race.js)
  ['ontab', v => ONLINE.pickTab(v)],
  ['fradd', () => FRIENDS.add()],                                            // friends (12w-friends.js)
  ['fryes', v => FRIENDS.accept(v)],
  ['frno', v => FRIENDS.decline(v)],
  ['frdel', v => FRIENDS.remove(v)],
  ['frshare', () => FRIENDS.share()],
  ['lbrename', () => ONLINE.rename()],
  ['lbleave', () => ONLINE.leave()],
  ['lbrefresh', () => ONLINE.refresh()],
  ['acctgoogle', () => ACCOUNT.show(ACCOUNT.signedIn() ? 'link' : 'start')],   // signing in and the save online (12v-account.js)
  ['acctguest', () => ACCOUNT.guest()],
  ['acctoffline', () => ACCOUNT.playOffline()],
  ['acctclose', () => ACCOUNT.hide()],
  ['acctload', () => ACCOUNT.useOnline()],
  ['acctkeep', () => ACCOUNT.keepThis()],
  ['acctsignout', () => ACCOUNT.signOut()],
  ['acctsave', () => ACCOUNT.saveNow()],
  ['usemap', () => MAPS.use()],
  ['daily', () => DAILY.claim()],
  ['#ascBtn', () => ASC.open()],
  ['lhelp', (v, el) => UI.toggleHelp(el)],                                   // a list window's ? button: its help (see UI.top)
  ['ascend', () => ASC.ascend()],
  ['ascperk', v => ASC.buy(v)],
  ['ascfriend', v => ASC.pickFriend(+v)],
  ['healall', () => CREWTOOLS.healAll()],
  ['bestgear', () => CREWTOOLS.bestGear()],
  ['rollworker', v => GACHA.recruit(v || 'workerTicket')],
  ['useboost', v => BOOSTS.use(v)],
  ['usebomb', () => BOMBS.useItem()],                                       // a bomb from the Inventory: in the mine
  ['fview', v => FOREST.view(v)],
  ['fcamp', (v, el) => FWORLD.openCamp(el)],                     // the forest's camp button (or the camp itself): build it up
  ['fcampbuy', v => FWORLD.build(+v)],
  ['flmsend', v => FWORLD.send(v)],
  ['fboss', () => FWORLD.bossStart()],                            // the forest's BOSS button: call the region boss
  ['fvquest', v => FWORLD.quest(v)],                              // a quest giver: hand it over / collect
  ['fvtool', v => FWORLD.buyTool(v)],                             // the trader: a forest tool
  ['fvtrade', v => FWORLD.trade(+v)],                             // a trader in the forest: swap
  ['fvguide', () => FWORLD.guide()],                              // a lost traveller: a Worker takes them home
  ['ffeed', () => FWORLD.feed()],                                 // an animal: feed it (to make a friend)                               // a landmark's window: send the nearest Worker there
  ['fcrew', () => { CREWWIN.filter = 'forest'; WORKERINFO.open(); }],                // the forest's crew button: the Crew window, forest Workers                                          // View in a forest Worker's window: the camera follows them
  ['#regionBtn', (v, el) => REGION.pick(el)],
  ['region', v => REGION.go(v)],
  ['opennest', (v, el) => openNest(el, v === 'all')],
  ['opengeode', (v, el) => FINDS.openGeode(el, v === 'all')],              // a geode: crack it open (or all of them)
  ['plant', v => { const [key, id] = v.split('|'); FARMING.plant(key, id); }],   // the Farm: a seed picked for a plot
  ['rider', v => { const [k, i] = v.split(':'); DRILLS.setRider(k, +i); }],      // a Worker picked to ride a Drill
  ['riderlist', (v, el) => { const k = +v; DRILLPOP.close(); DRILLS.pickRider(el, k); }],   // a Drill's Rider button
  ['#gachaDone', () => GACHA.canPay(GACHA.last) && GACHA.room() ? GACHA.recruit(GACHA.last) : SCREEN.shut()],
  ['#chestDone', () => S.inv[CHEST.kind || 'chest'] > 0 ? CHEST.open(CHEST.kind) : SCREEN.shut()],
  ['shop', v => buyShop(v)],
  ['sellall', v => sellAll(v)],
  ['sell', (v, el, e) => { if(e.detail === 0) sellOne(v); }],               // (keyboard only: taps are handled on press)
  ['equip', v => EQUIP.pick(v)],                                            // Equip (an item) or Remove ('none') for a slot
  ['invcancel', () => EQUIP.cancel()],                                      // (only while choosing for an equipment slot)
  ['invpick', v => invToggle(v)],                                           // an inventory window: open / close
  ['miner', (v, el) => buyMiner(v, el)],
  ['speed', v => buySpeed(v)],
  ['station', v => SCREEN.open(v)],
  ['stinfo', (v, el) => stationInfo(v, el)],                                 // a Surface card: its window
  ['stgo', v => { const st = CFG.stations.find(x => x.id === v); if(st && stationForSale(st)){ SCREEN.open(v); stationInfo(v, SLOTPOP.anchor); } else { SLOTPOP.close(); SCREEN.open(v); } }],   // Go! (or Buy)
  ['fuel', v => { const [k, n] = v.split(':'); CRAFTERS[k].addFuel(+n); }],  // "cooking:10": 10 logs on the fire
  ['tool', v => { const [k, id] = v.split(':'); TOOLS[k].pick(id); }],       // "rod:bambooRod" ("rod:none" = no rod)
  ['#equipBtn', () => AREATOOL.open()],                                     // the Equipment button: the area's own (see AREATOOL)
  ['eqbest', () => EQUIP.best(EQUIP.tab)],
  ['axepick', (v, el) => WORKERINFO.axePicker(+v, el)],                  // the Axes window: a forest Worker's axe
  ['axebest', () => AXES.best()],
  ['#shopBtn', () => openShop()],
  ['eqtiers', () => EQUIP.showTiers()],
  ['eqworkers', (v, el) => EQUIP.workerPicker(el)],                         // Equipment: Change worker
  ['wpick', v => EQUIP.showWorker(+v)],
  ['wconfirm', () => EQUIP.confirmWorker()],
  ['eqback', () => EQUIP.fill()],
  ['eqtab', v => EQUIP.setTab(v)],                                          // Equipment: Miner / Workers
  ['eqslot', v => EQUIP.choose(v)],                                         // a slot: choose for it in the Inventory
  ['bitpick', (v, el) => { const k = +v; DRILLPOP.close(); DRILLS.pickBit(el, k); }],   // a Drill's window: its bit
  ['drillbit', v => { const [k, id] = v.split(':'); DRILLS.fitBit(+k, id); }],
  ['rideroff', v => { DRILLPOP.close(); DRILLS.riderOff(+v); }],
  ['#expBtn', () => WORKERINFO.open()],
  ['#orderBtn', () => ORDERS.openBoard()],
  ['jobtab', v => ORDERS.pickTab(v)],                                         // Orders & bounties: a tab
  ['#levelsBtn', () => showLevels()],
  ['#lvupBtn', () => LEVELUP.open()],
  ['#colBtn', () => COLLECTION.open()],
  ['#lootBtn', () => OFFLOOT.open()],
  ['#inboxBtn', () => INBOX.open()],
  ['recentloot', () => INBOX.openRecent()],
  ['msclaim', v => MILESTONE.claim(+v)],                                         // the Inbox: claim a mining milestone                                    // the Inbox: the Recent Loot window
  ['invtab', v => { invSeen(); INVUI.tab = v; INVUI.pick = null; renderInventory(); $('invList').scrollTop = 0; }],   // an Inventory tab
  ['#crewChip', () => CREWCHIP.open()],
  ['inboxgo', v => v === 'goals' ? (SCREEN.shut(), GOALS.open()) : WORKERINFO.open()],   // (the Inbox: go there)
  ['#goalChip', () => GOALS.open()],
  ['wtoffer', (v, el) => WTRAITS.offerPop(v, el)],                          // the Inbox: an earned trait to keep or let go
  ['wtpick', v => WTRAITS.decide(v)],
  ['goalclaim', v => GOALS.claim(+v)],
  ['buytrap', () => HUNT.buyTrap()],
  ['hground', (v, el) => HUNT.openGrounds(el)],                           // the Hunting grounds: pick a ground
  ['hgroundpick', v => HUNT.pickGround(v)],
  ['htrap', (v, el) => HUNT.openTraps(el)],                               //   the traps (buy one)
  ['hsneak', () => HUNT.toggleSneak()],
  ['qledge', (v, el) => QUARRY.openLedges(el)], ['qledgepick', v => QUARRY.pickLedge(v)],   // the Mountain quarry: pick a ledge
  ['qcrew', (v, el) => QUARRY.openCrew(el)], ['qcollect', () => QUARRY.collect()],          //   the crew and their cart
  ['qcrewpick', v => { const [a, i] = v.split(':'); QUARRY.toggleCrew(a, +i); }],
  ['qboss', () => QUARRY.summon()],                                         //   summon the ledge's boss
  ['qblast', () => QUARRY.blast()],                                         //   set off a blasting charge
  ['qyard', (v, el) => QUARRY.openYard(el)], ['qyardbuild', v => QUARRY.build(v)],   //   the quarry yard: build up a building
  ['raid', (v, el) => v === 'summon' ? RAID.summon() : RAID.openShop(el)],   // the Raid window: summon, the shop
  ['raidbuy', v => RAID.buy(v)],
  ['raidheal', v => RAID.heal(v)],
  ['boatjob', v => POND.setJob(v)],
  ['ftrade', v => POND.trade(v)],                                           // the lake's fishing shop: trade fish for a ticket
  ['ftank', v => POND.tankClick(v)], ['fbench', v => POND.benchMake(v)],   // the fish log's aquarium; the Tackle window's bait bench
  ['fishboss', () => FISHBOSS.summon()],                                    // the lake: call this water's boss fish (not 'fboss': that's the forest's)
  ['shoreopen', () => SHORE.show()], ['shorebuild', v => SHORE.build(v)], ['shoresmoke', v => SHORE.smoke(v)],   // the lake's Shore window: open, build, smoke a fish
  ['fshop', v => POND.buy(v)],                                              // the lake's fishing shop: buy                                         // the lake: a boat's job
  ['raidsup', (v, el) => RAID.openSupplies(el)],                          //   the supply chest
  ['raidstock', v => RAID.stock(v)], ['raidtake', v => RAID.take(v)],      //     put in, take back
  ['raidcrews', (v, el) => RAID.openCrews(el)],                           //   who's in each crew, and their roles
  ['raidwho', v => { CREWWIN.armed = null; CREWWIN.tab = 'main'; CREWWIN.detail(+v, RAID.crewAnchor); }],   //     a Worker: their window                                          //   heal a knocked-out crew                                   //   sneaking on / off                                        // the Hunting grounds: another trap
  ['ranchbuy', v => RANCH.buy(v)], ['ranchcollect', v => RANCH.collect(v)], // the Farm's pens: an animal; its products
  ['ranchfeed', v => RANCH.setFeed(v)], ['ranchunlock', () => RANCH.unlock()],   //   what a pen eats; buying the pens
  ['stallopen', () => STALL.open()],                                        // the Farm's seed stall
  ['stallbuy', v => { const [id, n] = v.split('|'); STALL.buy(id, +n); }],
  ['stallpick', v => STALL.pick(v)],
  ['stallauto', () => STALL.toggleAuto()],
  ['farmcare', v => FARMING.care(v)],                                       // the Farm: water or manure a growing plot
  ['slimepen', v => SLIMEPEN.tap(v)],                                       //   the slime pen: a net, collect gel, let one go
  ['dgspeed', () => DUNGEON.faster()],
  ['dgdoor', v => DUNGEON.go(v)],
  ['dgmap', (v, el) => DUNGEON.openMap(el)],
  ['dgbag', (v, el) => DUNGEON.openBag(el)],
  ['dgrow', v => DUNGEON.swapRow(v)],
  ['dgeat', v => DUNGEON.eat(v)],
  ['dgpick', v => DGPREP.pick(v)],
  ['dgslot', (v, el) => DGPREP.choose(el)],                      // getting ready: an empty food slot
  ['dgmend', () => DGPREP.mend()],                               //   heal the whole party
  ['dgset', v => DGSETS.use(+v)], ['dgsetedit', (v, el) => DGSETS.edit(el)],   // loadouts: use one (or save in an empty one); the Edit window
  ['dgsetsave', v => DGSETS.save(+v)], ['dgsetclear', v => DGSETS.clear(+v)],
  ['dgfill', () => DGPREP.fillUp()],                             //   fill every food slot
  ['dgbest', () => DGPREP.best()],                               // getting ready: the strongest Workers
  ['dgheal', v => DGPREP.heal(v)],                               //   heal someone with cooked food
  ['dgfood', v => DGPREP.feed(v)],
  ['dgbless', v => DUNGEON.bless(v === 'yes')],
  ['dgbuy', v => DUNGEON.buy(v)],
  ['dgcurse', v => DUNGEON.toggleCurse(v)],
  ['dgfame', v => DUNGEON.fameStep(v)],
  ['dggear', (v, el) => DUNGEON.openGear(el)],                    // the boss gear row: the pieces and set bonuses
  ['dgtorch', v => DGEVENT.torch(+v)], ['dgwatch', () => DGEVENT.watch()],   // the torch puzzle: a torch; watch the order again
  ['dgchest', v => DGEVENT.chest(+v)], ['dglost', v => DGEVENT.lost(v === 'yes')],   // mimic chests: pick one; a lost miner: take along / leave
  ['dgmoves', () => DGMOVES.toggleAuto()],                        // Auto moves on / off (Workers' fight moves)
  ['dgsecret', () => DUNGEON.openSecret()],                       // a cracked wall: the miner breaks it open                          // the hall of fame's arrows: next / previous banner
  ['dgbarr', () => DUNGEON.toggleBarricade()],                   // the barricade (forest logs) for the next run                     // a curse on the Dungeon's start screen: picked / not
  ['dgmiles', (v, el) => DUNGEON.openMiles(el)],                 // the next milestone: the list of them all
  ['dgcharm', v => DUNGEON.toggleCharm(v)],                        // the Charms window: wear one / take it off
  ['dgcharms', (v, el) => DUNGEON.openCharms(el)], ['dgcurses', (v, el) => DUNGEON.openCurses(el)],   // the start screen's Charms / Curses tiles
  ['dungeon', (v, el) => v === 'enter' ? DGPREP.open() : v === 'again' ? DGPREP.again() : v === 'daily' ? DGPREP.open(true) : v === 'start' ? DGPREP.start() : v === 'back' ? DGPREP.back() : v === 'fame' ? DUNGEON.toggleFame(el) : v === 'leave' ? DUNGEON.leave() : v === 'done' ? DUNGEON.done() : DUNGEON.finish()],                                      // the Goals window: claim a finished one
  ['heal', v => HEALTH.feed(v === 'miner' ? 'miner' : +v)],                // a Heal button (cooked food): the miner, or a Worker
  ['wequip', v => { SLOTPOP.close(); EQUIP.tab = 'workers'; EQUIP.wi = +v; EQUIP.open(); }],   // a Worker's window: their equipment, tapped
  ['lvup', v => LEVELUP.spend(v)],                                         // Level up: a token on a stat ("mine:hp")
  ['oppick', (v, el) => CREW.pick(v, el)],                                  // a station: who runs it
  ['opset', v => { const [st, who] = v.split('|'); CREW.choose(st, who); }],                                        // Workers window: every area's Workers
  ['order', (v, el) => ORDERS.detail(+v, el)],                              // an order: what it wants and gives
  ['orderdo', v => ORDERS.deliver(+v)],
  // The Crew window (see CREWWIN): a tab, a Worker's card (their window), and the buttons in it.
  ['cwfilter', v => { CREWWIN.filter = v; SLOTPOP.close(); CREWWIN.fill(); }],
  ['cwdetail', (v, el) => { CREWWIN.armed = null; CREWWIN.tab = 'main'; CREWWIN.detail(+v, el); }],
  ['cwmove', v => { const [id, to] = v.split(':'); CREWWIN.move(+id, to); }],
  ['cwup', v => CREWWIN.upgrade(+v)],
  ['cwtab', v => CREWWIN.showTab(v)],                                           // a tab in a Worker's window
  ['cwretire', v => CREWWIN.retire(+v)],
  ['cwrole', v => { const [id, r] = v.split(':'); CREWWIN.role(+id, r); }],
  ['cwheal', v => CREWWIN.heal(+v)],
  ['cwfeed', v => CREWWIN.feed(+v)],
  ['offcollect', () => OFFLOOT.collect()],
  ['coltab', v => COLLECTION.showTab(v)],
  ['jcfeedall', v => JOBCREW.feedAll(v)],
  ['jcseed', v => { const [k, id] = v.split('|'); SLOTPOP.close(); JOBCREW.setSeed(id, k); }],
  ['jcfield', (v, el) => JOBCREW.pickSeed(el, v)],                           // a field's crop for the Farm Workers
  ['jcpantry', v => { JOBCREW.stock(v); FCREW.stocked(); }],
  // The forest's crew: which trees, how many logs to stop at, the pantry, an axe for everyone (see FCREW)
  ['ftrees', (v, el) => FCREW.openTrees(el)], ['ftree', v => FCREW.toggle(v)], ['fkeep', v => FCREW.nextKeep(v)], ['fpantry', (v, el) => FCREW.openPantry(el)], ['faxeall', () => FCREW.equipAll()], ['fbasket', () => { FORAGE.collect(); SLOTPOP.close(); }], ['flevel', () => showLevelRewards('woodcutting')],
  ['jcdoes', v => JOBCREW.toggle(v)],
  ['farmbook', v => FARMBOOK.open(v)],                                      // the Farm book: a tab; its buttons
  ['farmorder', v => { FARMORDERS.deliver(+v); FARMBOOK.open(); }], ['farmordergo', v => { FARMORDERS.dismiss(+v); FARMBOOK.open(); }],
  ['farmgrow', v => FARMBOOK.buy(v)], ['farmlog', () => { FARMLOG.claim(); FARMBOOK.open(); }], ['farmdecor', v => DECOR.start(v)],
  ['farmkeepopen', () => FARMING.openKeep()],                               // how many of each crop the animals leave alone
  ['farmkeep', v => RANCH.setKeep(v)], ['herd', v => HERD.act(v)], ['dog', v => DOG.act(v)], ['farmyard', v => FARMYARD.act(v)], ['farmfair', v => FAIR.act(v)],
  ['faxelist', v => WORKERINFO.axePicker(+v, SLOTPOP.anchor)],                    // a forest Worker: choose their axe
  ['faxe', v => { const [i, id] = v.split(':'); WORKERINFO.setForestAxe(+i, id, SLOTPOP.anchor); }],
  ['bounty', v => BOUNTIES.claim(+v)],                                      // the bounty board: claim a reward
  ['benchopen', () => { SCREEN.shut(); BENCH.show(); }],                    // the Workers window: the Bench screen
  ['bout', v => { const [i, to] = v.split(':'); BENCH.takeOut(+i, to); }],   // the Bench: back to work
  ['bretire', v => BENCH.retire(+v)],
  ['basedeliver', () => BASE.deliver()],                                     // the Base: put in what a part needs
  ['basebuilders', (v, el) => BASE.pickBuilders(el)],
  ['basebuilder', v => { const [a, i] = v.split(':'); BASE.toggleBuilder(a, +i); }],                           // (twice)
  ['anviltab', v => { SOCKET.tab = v; SLOTPOP.close(); SOCKET.redraw(); }],   // the Anvil: Forge / Socket
  ['sockpick', (v, el) => SOCKET.choose(v, el)],
  ['sockchoose', v => { const [kind, id] = v.split(':'); SOCKET.pick(kind, id); }],
  ['sockconfirm', () => SOCKET.confirm()],
  ['cslot', (v, el) => { const [k, i] = v.split(':'); CRAFTERS[k].tapSlot(+i, el); }],   // a station's slot: its little window, or (free) the one to use next
  ['wsbest', v => CREW.pickBest(v)], ['wsagain', v => { CRAFTERS[v].restart(); render(); }], ['wsall', () => WORKSHOP.restartAll()], ['wsfuel', v => { CRAFTERS[v].addFuel(10); render(); }],   // the Workshop tab's board
  ['upshow', v => { if(STATIONUP.station === v && SLOTPOP.el) SLOTPOP.close(); else STATIONUP.show(v); }], ['upbuy', v => STATIONUP.buy(v)], ['upfind', v => STATIONUP.find(v)], ['upopen', v => STATIONUP.open(v)],   // a station's upgrades
  ['wsfind', (v, el) => FIND.from(v, el)], ['crfind', (v, el) => FIND.from(v, el)], ['findgo', v => FIND.go(v)], ['findmine', () => FIND.mine()], ['makethis', v => FIND.make(v)],   // where an ingredient comes from, and making something for an order (crfind before crpick: it sits inside it)
  ['crvar', v => { const [k, id] = v.split(':'); CRAFTERS[k].variant(id); }],   // a station's window: what to make it from (before crpick: it sits inside it)
  ['crpick', v => { const [k, id] = v.split(':'); CRAFTERS[k].pick(id); }], ['crfilter', v => { const [k, f] = v.split(':'); CRAFTERS[k].setFilter(f); }], ['crcan', v => CRAFTERS[v].toggleCan()],
  ['cramount', v => { const [k, a] = v.split(':'); CRAFTERS[k].setAmount(a); }], ['crall', v => CRAFTERS[v].toggleAll()], ['crstart', v => CRAFTERS[v].startPicked()],
  ['poprepeat', v => { const [k, i] = v.split(':'); CRAFTERS[k].toggleRepeat(+i); SLOTPOP.fill(); }],
  ['popcancel', v => { const [k, i] = v.split(':'); CRAFTERS[k].cancel(+i); SLOTPOP.close(); }],
  ['fireauto', v => CRAFTERS[v].toggleAuto()], ['fireleave', v => CRAFTERS[v].nextLeave()],   // Cooking: Auto fuel, and how much fuel to leave
  ['repeat', v => { const [k, i] = v.split(':'); CRAFTERS[k].toggleRepeat(+i); }],
].map(([key, run]) => [key[0] === '#' ? key : `[data-${key}]`, key[0] === '#' ? null : key, run]);

// A folding window (Shop or Upgrades) tapped, not on a button: it opens (any other one shuts) or shuts.
function foldRow(row){
  const open = !row.classList.contains('open');
  for(const x of document.querySelectorAll('.srow.open, .urow.open')) x.classList.remove('open');
  row.classList.toggle('open', open);
}

document.addEventListener('click', e => {
  const t = e.target;
  const row = !t.closest('button') && t.closest('[data-srow], [data-urow]');
  if(row) return foldRow(row);
  for(const [sel, key, run] of TAPS){
    const el = t.closest(sel);
    if(el) return run(key && el.dataset[key], el, e);
  }
});

// The station screen's Close button, and Escape on a keyboard.
$('screenClose').addEventListener('click', () => FULL.on ? FULL.set(false) : SCREEN.shut());   // (shrinks away; full screen: back to normal first)
$('screenFull').addEventListener('click', () => FULL.set(true));                                   // (the forest / the Dungeon: full screen)
// The mouse wheel: over a list that only scrolls sideways (like the Workers), it scrolls that list.
document.addEventListener('wheel', e => {
  if(!e.deltaY || e.deltaX) return;                                  // (a trackpad already goes sideways by itself)
  for(let el = e.target; el && el !== document.body; el = el.parentElement){
    if(el.scrollHeight > el.clientHeight + 1 && getComputedStyle(el).overflowY !== 'hidden') return;   // (it scrolls up and down: as usual)
    if(el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)){
      el.scrollLeft += e.deltaY; e.preventDefault(); return;
    }
  }
}, {passive: false});

// Taps outside things (seen first, before anything else gets the tap): windows (see WIN.outside), and
document.addEventListener('pointerdown', e => {
  const t = e.target;
  WIN.outside(e);
  // phones: the slid-open menu slides closed (a tap on the mine then only closes it: no dig).
  if(SHEET.phone.matches && SHEET.isOpen && !SHEET.el.contains(t)){
    SHEET.setOpen(false);
    if(t.closest('#tap')){ e.stopPropagation(); e.preventDefault(); }
  }
}, true);
addEventListener('keydown', e => {
  if(e.key !== 'Escape') return;
  if(!$('screen').hidden || !$('settingsScreen').hidden){ SCREEN.shut(); closeSettings(); }
  else { FOREST.hide(); POND.hide(); for(const p of PLACES) p.hide(); }                       // with no window open, Escape goes back to the mine
});


// Settings: the two Vibration buttons turn the tap buzz and the drop buzzes on and off (saved).
function showVibration(){
  $('vibBtn').textContent = S.noVibrate ? 'Off' : 'On';
  $('vibDropBtn').textContent = S.noDropVibrate ? 'Off' : 'On';
}
// Graphics (the fishing lake): Auto, High or Low (S.gfx; PONDGL.quality).
const showGfx = () => { $('gfxBtn').textContent = {auto: 'Auto', high: 'High', low: 'Low'}[S.gfx || 'auto']; };
showGfx();
$('gfxBtn').addEventListener('click', () => { S.gfx = {auto: 'high', high: 'low', low: 'auto'}[S.gfx || 'auto']; if(S.gfx === 'auto') PONDGL.level = 0; showGfx(); save(); });
$('vibBtn').addEventListener('click', () => { S.noVibrate = !S.noVibrate; showVibration(); save(); buzz(30, 'tap'); });          // (a little buzz to show it's on)
$('vibDropBtn').addEventListener('click', () => { S.noDropVibrate = !S.noDropVibrate; showVibration(); save(); buzz(30, 'drop'); });
if(S.noVibrate && S.noDropVibrate === undefined) S.noDropVibrate = true;   // (saves from when one button did both)
showVibration();

// The Settings button opens (or closes) the Settings window over the play area.
// Settings shrinks away when closed (and grows open, below).
const closeSettings = () => WIN.closeBig($('settingsScreen'));
$('settingsBtn').addEventListener('click', () => {
  if(!$('settingsScreen').hidden) return closeSettings();
  WIN.openBig($('settingsScreen'));
  render();                                                  // fill in the stats straight away
  showVibration(); showGfx();
});
$('settingsClose').addEventListener('click', () => closeSettings());

// The "Buy amount" switch.
// The Upgrades' Miner / Worker switch: the miner's own upgrades, or the helpers for the mine.
$('genList').dataset.cat = 'miner';
$('useg').addEventListener('click', e => {
  const button = e.target.closest('button');
  if(!button) return;
  for(const b of $('useg').children) b.classList.toggle('on', b === button);
  $('genList').dataset.cat = button.dataset.ucat;
});
$('seg').addEventListener('click', e => {
  const button = e.target.closest('button');
  if(!button) return;
  setBuyAmount(button.dataset.n === 'max' ? 'max' : +button.dataset.n);
  for(const b of $('seg').children) b.classList.toggle('on', b === button);
  render();
});

// The tabs: show the matching panel (and on phones, open or close the sheet).
for(const tab of document.querySelectorAll('[role=tab]')) tab.addEventListener('click', () => {
  if(SHEET.ignoreClick) return;
  if(SHEET.phone.matches){
    const alreadyOpen = tab.getAttribute('aria-selected') === 'true';
    if(SHEET.isOpen && alreadyOpen){ SHEET.setOpen(false); return; }
    SHEET.setOpen(true);
  }
  if(tab.dataset.t !== 'inv' && INVUI.shownNew.length){ invSeen(); renderInventory(); }   // (leaving the Inventory: what you saw isn't new any more)
  for(const t of document.querySelectorAll('[role=tab]')) t.setAttribute('aria-selected', t === tab);
  for(const panel of document.querySelectorAll('.panel')) panel.hidden = panel.id !== 'p-' + tab.dataset.t;
  if(tab.dataset.t === 'inv') fitInvNames();
  render();
});

// Dragging the phone sheet.
for(const el of [document.querySelector('.grip'), document.querySelector('.tabs')])
  el.addEventListener('pointerdown', e => SHEET.down(e));
addEventListener('pointermove', e => SHEET.move(e));        // follow the finger anywhere once a drag has started
addEventListener('pointerup', e => SHEET.up(e));
addEventListener('pointercancel', e => SHEET.up(e));
document.querySelector('.grip').addEventListener('click', () => { if(!SHEET.ignoreClick) SHEET.setOpen(!SHEET.isOpen); });
// The work waits for the next frame (see onNextFrame in SMALL HELPERS),
// so a size change made here can't set the watcher off again in the same frame.
new ResizeObserver(onNextFrame(() => SHEET.updatePeek())).observe(document.querySelector('.tabs'));

// The save code: turn the save into text you can copy, and back.
$('exp').addEventListener('click', () => {
  save();
  $('saveTxt').value = btoa(unescape(encodeURIComponent(JSON.stringify(S))));
  $('saveNote').textContent = 'Code ready.';
});
$('copy').addEventListener('click', async () => {
  if(!$('saveTxt').value) $('exp').click();
  try{ await navigator.clipboard.writeText($('saveTxt').value); $('saveNote').textContent = 'Copied.'; }
  catch(_){ $('saveTxt').select(); $('saveNote').textContent = 'Select the code and copy it by hand.'; }
});
// Load a save (from a code or a file): it goes through load(), so an old one gets its upgrades (see SAVE_UPGRADES).
function loadSave(data){
  if(typeof data?.depth !== 'number' && typeof data?.gems !== 'number') throw 0;   // not a save from this game
  localStorage.setItem(CFG.saveKey, JSON.stringify(data));
  load();
  save();
  resetShaft(); renderInventory(); render();
}
$('imp').addEventListener('click', () => {
  try{ loadSave(JSON.parse(decodeURIComponent(escape(atob($('saveTxt').value.trim()))))); $('saveNote').textContent = 'Save loaded.'; }
  catch(_){ $('saveNote').textContent = 'That code did not work.'; }
});
// A save file: the save as it's kept (JSON), named with the date, downloaded; Open file loads one back.
$('saveFile').addEventListener('click', () => {
  save();
  const a = document.createElement('a'), day = new Date().toISOString().slice(0, 10);
  a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], {type: 'application/json'}));
  a.download = `knoflook-save-${day}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  $('saveNote').textContent = 'Save file made.';
});
$('openFile').addEventListener('click', () => $('saveFileIn').click());
$('saveFileIn').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = ''; if(!file) return;
  try{ loadSave(JSON.parse(await file.text())); $('saveNote').textContent = 'Save loaded.'; }
  catch(_){ $('saveNote').textContent = 'That file did not work.'; }
});

// Wiping: the first tap asks for a second one within 3 seconds.
let wipeAskedAt = 0;
$('wipe').addEventListener('click', () => {
  if(Date.now() - wipeAskedAt > 3000){ wipeAskedAt = Date.now(); $('wipe').textContent = 'Tap again to wipe'; return; }
  setState(freshState()); COINS.clear(); ORE_FLY.clear(); tierCache.clear();
  save();
  resetShaft(); renderInventory(); render();
  SCREEN.close();
  $('wipe').textContent = 'Wipe save';
});

// Save when the page is hidden or closed.
// Back to the tab: catch up on the time it was hidden (browsers pause the game while hidden).
// Every window and little window shut at once (leaving the game, or coming back to it).
function closeAllWindows(){
  SLOTPOP.close(); DRILLPOP.close();
  if(!$('screen').hidden) SCREEN.close();
  WIN.closeBig($('settingsScreen'), true);
}
document.addEventListener('visibilitychange', () => {
  closeAllWindows();
  if(document.hidden){ OFFLINE.hiddenAt = Date.now(); save(); }
  else {
    BARS.live = false;                                       // (no empty bars for blocks dug while away)
    if(BOSS.lost) BOSS.retry(true);                          // (left on the defeat screen: back to the fight, not the red screen)
    const away = OFFLINE.hiddenAt ? (Date.now() - OFFLINE.hiddenAt) / 1000 : 0;
    if(away >= CFG.offline.minSeconds) CAM.lower();          // start looking further up the shaft...
    if(OFFLINE.hiddenAt) OFFLINE.catchUp(away);
    if(OFFLINE.hiddenAt) BOSS.fresh();                       // (in a boss fight: it starts over)
    CAM.afterCatchUp();                                      // ...and glide down later
    OFFLINE.hiddenAt = 0; render();
    BARS.quiet();                                            // and no bars at all until something is hit
  }
});
addEventListener('pagehide', save);

// Re-do the layout whenever the play area changes size.
new ResizeObserver(onNextFrame(() => layout(true))).observe($('tap'));   // waits a frame, like above

// ===== THE GAME LOOP =====
// The browser calls loop() about 60 times a second. dt = the seconds since the last call.
let lastTime = performance.now(), renderTimer = 0, saveTimer = 0;
function loop(now){
  requestAnimationFrame(loop);                               // ask for the next frame first, so one error can't stop the game
  if(now - lastTime < 13) return;                            // (a 90 or 120 Hz screen: frames skipped, about 60 steps a second at most)
  EQUIP.memo.clear(); CREW.memo.clear();                    // (worked-out stats and who's busy: kept for one frame only)
  const dt = Math.min((now - lastTime) / 1000, 1) * DEVMODE.speed();   // at most 1 second, e.g. after the tab was hidden (× the Dev tools' game speed)
  lastTime = now;
  ASC.step();
  const frozen = BOSS.frozen() || LAYER.busy || ASC.paused;   // (a boss fight waits while Welcome back is up; nothing digs while going through a door; after an ascension, until its window is closed)
  LAYER.step(dt);
  if(!frozen) AUTO.step(dt);
  BOSS.step(dt);
  EQUIP.step();                                              // (weapons in hand during a boss fight)
  if(!frozen) BOMBS.step(dt);                                // (a bomb waits too: it would break the ground under the door)
  if(!BOSS.lost && !frozen){ WORKERS.step(dt); DRILLS.step(dt); }   // (after losing a boss fight they've fallen away: on hold)
  stepBars(dt);
  MOVE.step(dt);
  WORLD.step(dt);                                            // (the time of day and the weather: see WORLD)
  AREAS.step(dt);                                            // (every play area: see AREAS)
  BENCH.step(dt); JOBCREW.tick(dt); AWAY.tick(dt); WTRAITS.tick(dt);
  COINS.step(dt); ORE_FLY.step(dt); SLIMES.step(dt); HEALTH.step(dt); LAYERRULE.step(); COMBAT_LOOP.step(dt);   // (roles, enemy behaviours, the block button, the threat meter)
  MINEX.step(dt);                                            // (mystery doors, milestones, friends' flags)
  renderTimer += dt; saveTimer += dt;
  if(renderTimer > 0.1){ renderTimer = 0; render(); }        // refresh the menu 10 times a second
  if(saveTimer > 10){ saveTimer = 0; save(); }               // save every 10 seconds
}

// ===== START =====
load();
OFFLINE.remember();                                          // (before the first refresh finishes any smelting etc.)
const awaySeconds = (Date.now() - (S.lastSeen || Date.now())) / 1000;   // how long the game was closed
COLLECTION.init();                                           // (what you already have counts as found)
buildMiners();
buildShop();
buildWorkshop();
$('equipBtn').style.backgroundImage = `url(${SPRITES.equipButton})`;   // (your button picture; what's in it: see AREATOOL)
renderInventory();
render();
requestAnimationFrame(loop);
BARS.quiet();                                                // no bars at the start; after half a second, breaking a block shows its empty bar
if(awaySeconds >= CFG.offline.minSeconds) CAM.lower();       // back after a while: start looking further up the shaft
LAYER.resume();                                              // (layers: a door half gone through is finished)
setTimeout(() => { OFFLINE.catchUp(awaySeconds); BOSS.fresh(); BARS.quiet(); CAM.afterCatchUp(); }, 300);   // (a boss fight starts over)   // catch up on the time the game was closed (then no stray bars)

// ===== PIXEL SNAP: every art pixel the same size =====
// Your sprites only look right when each art pixel covers whole screen pixels. Things that are centred (a picture
// in the middle of a window, a row of buttons, a window in the middle of the screen) can land half a screen pixel
// off, and then some art-pixel rows and columns come out one screen pixel wider than the others: the sprite looks
// slightly bent. So whenever the menus change, every picture outside the mine shaft (an <img>, or anything with a
// pixel-art background: windows, buttons, the side panel) is nudged onto the screen-pixel grid, by less than half
// a screen pixel ("translate", which doesn't move anything else). The mine has its own snapping (snapPx).
const PIXSNAP = {
  shift: new WeakMap(),    // how far each one is nudged now: [x, y] in screen units
  queued: false,
  // Run once the page has settled (several changes in one go: once).
  queue(){ if(!this.queued){ this.queued = true; clearTimeout(this.later); this.later = 0; requestAnimationFrame(() => { this.queued = false; this.run(); }); } },
  // (something sliding or growing: once it's done, see MOTION)
  wait(){ clearTimeout(this.waitT); this.waitT = setTimeout(() => this.queue(), Math.max(0, MOTION.until - performance.now()) + 20); },
  // (menus that change by themselves, like counters and timers ticking: snapped at most 3 times a second, since
  // each snap measures the whole page; a tap, slide or scroll still snaps on the very next frame)
  later: 0,
  queueSoon(){ if(!this.queued && !this.later) this.later = setTimeout(() => { this.later = 0; this.queue(); }, 330); },
  art: new WeakMap(),      // element → [its classes and inline style when last looked up, is it pixel art?]
  isArt(el){
    if(el.tagName === 'IMG') return true;
    const key = el.className + '|' + (el.getAttribute('style') || ''), got = this.art.get(el);
    if(got && got[0] === key) return got[1];
    const cs = getComputedStyle(el);
    const art = cs.imageRendering === 'pixelated' && (cs.backgroundImage !== 'none' || cs.borderImageSource !== 'none');
    this.art.set(el, [key, art]);
    return art;
  },
  run(){
    if(MOTION.busy()) return this.wait();                   // (something sliding or growing: after it)
    const dpr = window.devicePixelRatio || 1, snap = v => Math.round(v * dpr) / dpr - v, writes = [];
    // Walk the page from the top, so a picture inside another one (a picture on a button) is snapped after it:
    // old/now = how far the pictures around it are nudged before/after this run.
    const walk = (parent, old, now) => {
      for(const el of parent.children){
        // (the mine, the forest etc.: their own snapping; anything the game moves itself every frame; scripts)
        if(el.id === 'tap' || el.tagName === 'SCRIPT' || el.tagName === 'CANVAS' || el.style.transform) continue;
        if(!el.offsetParent && getComputedStyle(el).position !== 'fixed'){ continue; }   // (hidden)
        if(this.isArt(el)){
          const r = el.getBoundingClientRect(), own = this.shift.get(el) || [0, 0];
          const x = r.left - own[0] - old[0] + now[0], y = r.top - own[1] - old[1] + now[1];   // where it would be now
          const s = [snap(x), snap(y)];
          if(Math.abs(s[0] - own[0]) > 0.001 || Math.abs(s[1] - own[1]) > 0.001) writes.push([el, s]);
          walk(el, [old[0] + own[0], old[1] + own[1]], [now[0] + s[0], now[1] + s[1]]);
        } else walk(el, old, now);
      }
    };
    FRAMES.run();                                            // (the frames drawn whole first: see FRAMES)
    walk(document.body, [0, 0], [0, 0]);
    // (all the measuring first, then all the moving: the page lays itself out once)
    for(const [el, s] of writes){ this.shift.set(el, s); el.style.translate = `${s[0]}px ${s[1]}px`; }
  },
};
// ===== FRAMES: each pixel frame drawn as one picture =====
// Windows, buttons, the side panel and the bottom menu are your frame pictures stretched with border-image: 9
// pieces (corners as they are, edges and middle stretched). Some browsers (Safari) leave thin lines where the
// pieces meet. So every framed element gets its whole frame drawn once at its exact size in screen pixels (the same
// pieces: corners and edges at exactly the art-pixel size, the middles stretched, all sharp) and shows that one
// picture instead (.pxframe). Redrawn when its size, its picture (a disabled button, an inventory colour) or the
// art-pixel size changes; the same size is drawn once.
const FRAMES = {
  sel: '.row.mwin, .sidebody, .buy, .slot, .sell, .side',
  made: new Map(),     // "picture|slices|edges|size" → the drawn frame (as a data: picture, which every phone browser shows)
  pics: new Map(),     // picture → its loaded Image
  sizes: new ResizeObserver(() => PIXSNAP.queue()),
  watched: new WeakSet(),
  pic(src){
    let img = this.pics.get(src);
    if(!img){ img = new Image(); img.onload = () => PIXSNAP.queue(); img.src = src; this.pics.set(src, img); }
    return img.complete && img.naturalWidth ? img : null;
  },
  // Draw picture img as a w×h frame (screen pixels): slices [top, right, bottom, left] of the picture (its pixels),
  // shown edges [top, right, bottom, left] wide (screen pixels), the middle too if fill.
  draw(img, sl, ed, w, h, fill){
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const W = img.naturalWidth, H = img.naturalHeight, [t, r, b, l] = sl, [T, R, B, L] = ed;
    const xs = [[0, l, 0, L], [l, W - l - r, L, w - L - R], [W - r, r, w - R, R]], ys = [[0, t, 0, T], [t, H - t - b, T, h - T - B], [H - b, b, h - B, B]];
    for(const [sy, sh, dy, dh] of ys) for(const [sx, sw, dx, dw] of xs){
      if(sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0) continue;
      if(!fill && sx === l && sy === t && sw === W - l - r && sh === H - t - b) continue;
      g.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    }
    return c.toDataURL();
  },
  run(){
    const px = M.px, dpr = window.devicePixelRatio || 1, k = Math.round(px * dpr), four = (v, n) => { const a = v.trim().split(/\s+/).map(n); return [a[0], a[1] ?? a[0], a[2] ?? a[0], a[3] ?? a[1] ?? a[0]]; };
    for(const el of document.querySelectorAll(this.sel)){
      if(!el.offsetWidth) continue;                          // (hidden)
      if(!this.watched.has(el)){ this.watched.add(el); this.sizes.observe(el); }
      const cs = getComputedStyle(el), src = cs.getPropertyValue('--fsrc').trim().replace(/^url\(["']?|["']?\)$/g, '');
      if(!src || src === 'none'){ el.classList.remove('pxframe'); continue; }
      const img = this.pic(src);
      if(!img){ el.classList.remove('pxframe'); continue; }   // (not loaded yet: the normal frame for now)
      const slice = cs.borderImageSlice, fill = /fill/.test(slice), sl = four(slice.replace('fill', ''), parseFloat);
      const bw = [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].map(parseFloat);
      const iw = four(cs.borderImageWidth, (v, i) => v);     // "1" (× the border) or a length
      // (edges: whole art pixels, each k screen pixels; the frame as big as the element in screen pixels)
      const ed = [0, 1, 2, 3].map(i => Math.round((/px$/.test(iw[i]) ? parseFloat(iw[i]) : parseFloat(iw[i]) * bw[i]) / px) * k);
      const w = Math.max(1, Math.round(el.offsetWidth * dpr)), h = Math.max(1, Math.round(el.offsetHeight * dpr));
      const key = [src.length, src.slice(-40), sl, ed, w, h, fill].join('|');
      if(el._frameKey === key) continue;
      el._frameKey = key;
      if(!this.made.has(key)){ if(this.made.size > 80) this.made.clear(); this.made.set(key, this.draw(img, sl, ed, w, h, fill)); }
      el.style.setProperty('--frame', `url(${this.made.get(key)})`);
      el.classList.add('pxframe');
    }
  },
};

// When to snap: after the menus change (not the mine, which changes all the time), after something slides into
// place or a list scrolls, and when the screen changes size.
const SNAP_SKIP = '#tap, .gcoin, .orefly, .pbar, .blk, .fxnum';
// (a change counts unless it's inside one of those, or only adds or removes some of them: damage numbers come and go)
const snapSkips = m => m.target.closest?.(SNAP_SKIP) || (m.type === 'childList' && [...m.addedNodes, ...m.removedNodes].every(n => n.nodeType === 1 && n.matches?.(SNAP_SKIP)) && m.addedNodes.length + m.removedNodes.length > 0);
new MutationObserver(list => { if(list.some(m => !snapSkips(m))) PIXSNAP.queueSoon(); })
  .observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'disabled']});
// (not for the mine's own moving things: flying coins and ores, block progress bars, blocks. Each coin picture
// that loads would otherwise make the whole page get measured, dozens of times a second.)
for(const ev of ['transitionend', 'animationend', 'scroll', 'load'])
  document.addEventListener(ev, e => { if(!e.target.closest?.(SNAP_SKIP)) PIXSNAP.queue(); }, {capture: true, passive: true});
addEventListener('resize', () => PIXSNAP.queue());
PIXSNAP.queue();

// Installed as an app (or on a website): the service worker keeps a copy of the game for playing offline (see
// app/sw.js). Opened as a plain file it isn't used.
if('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
