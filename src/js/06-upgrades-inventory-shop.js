import {CFG, SPRITES} from './00-settings.js';
import {$, GOLD, MOTION, ROSTER, ROSTER_JOBS, S, esc, fmt, money, owned, save, setText, workerIcons} from './01-basics.js';
import {buzz, showDamage, tapDamage} from './02-mine.js';
import {AUTO, drawCounters} from './04-movement.js';
import {DRILLS} from './05-mine-helpers.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {FOREST} from './08-forest.js';
import {YARD} from './08b-forest-life.js';
import {POND} from './08c-pond.js';
import {FWORLD} from './08d-forest-world.js';
import {AREATOOL, EQUIP} from './09-pond-tools-equipment.js';
import {GEAR, ITEMS, iconSize, itemOf} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {GACHA} from './12-gacha.js';
import {BONUS} from './12h-bonus.js';
import {SKILLS} from './13-skills-offline.js';
import {SHEET, render} from './14-ui-loop.js';
let buyAmount = 1;   // the "Buy amount" switch: 1, 10 or 'max'
export function setBuyAmount(n){ buyAmount = n; }

// One miner (Upgrades entry) by its id, or the one with that setting (e.g. minerOf('auto')).
export function minerOf(key){ return [...CFG.miners, ...CFG.woodUpgrades, ...CFG.fishUpgrades].find(m => m.id === key || m[key]); }
// How many of miner m you may own now (its capLevels by Mining level, else its max), and the next step up.
// (minLevel: none at all before that Mining level)
export const capOf = m => SKILLS.level('mining') < (m.minLevel || 0) ? 0
  : (m.capLevels ? m.capLevels.filter(([lv]) => SKILLS.level('mining') >= lv).reduce((n, [, k]) => Math.max(n, k), 0) : m.max)
    + (m.id === 'worker' ? BONUS.of('mineRoom') : 0)    // (the Base's Barracks: more room)
    + (m.id === 'fishWorker' ? BONUS.of('boatRoom') : 0);   // (the lake's Boathouse: more boats)
export const nextCap = m => SKILLS.level('mining') < (m.minLevel || 0) ? [m.minLevel, m.max] : m.capLevels?.find(([lv]) => SKILLS.level('mining') < lv) || null;
// How many more of miner m you may own.
export const roomFor = m => m.max ? Math.max(0, capOf(m) - owned(m.id)) : Infinity;
// How many more of miner m may be bought: the room, and for Workers no more than buyMax in all (after that: tickets).
const buyRoom = m => Math.min(roomFor(m), m.buyMax != null ? Math.max(0, m.buyMax - owned(m.id)) : Infinity);
const ticketsOnly = m => m.buyMax != null && buyRoom(m) === 0 && roomFor(m) > 0;   // (room, but only for recruits)

// How many of miner m you have ever bought (spent ones included).
export const boughtCount = id => S.bought[id] || 0;

// The price of n more of miner m: {gold}. Gold prices grow by priceGrowth (or the miner's own growth) for every
// one ever bought (or, priceBy 'owned', for every one you have now), rounded up to whole gold.
const priceStep = m => m.priceBy === 'owned' ? owned(m.id) : boughtCount(m.id);
export function priceOf(m, n){
  let gold = 0;
  if(m.base){
    const r = m.growth || CFG.priceGrowth, first = m.base * r ** priceStep(m);
    gold = Math.ceil(first * (r ** n - 1) / (r - 1) - 1e-9);   // the sum of n growing prices
  }
  return {gold};
}

// Can you pay that price? (A Drill also needs a free Worker to ride it.) And paying it.
export const canPay = (m, price) => S.gold >= price.gold && (!m.rider || DRILLS.free().length > 0);
export function pay(m, price){ S.gold -= price.gold; drawCounters(); }

// The most of miner m you can afford right now.
function mostAffordable(m){
  let n = m.rider ? Math.min(1, buyRoom(m)) : buyRoom(m);   // (Drills: one at a time, each with its rider)
  if(m.base){
    const r = m.growth || CFG.priceGrowth, first = m.base * r ** priceStep(m);
    n = Math.min(n, Math.max(0, Math.floor(Math.log(S.gold * (r - 1) / first + 1) / Math.log(r))));
  }
  while(n > 0 && !canPay(m, priceOf(m, n))) n--;             // rounding up can make the last one too dear
  return n;
}

// How many the buy button would buy.
const amountToBuy = m => m.rider ? 1 : Math.max(1, Math.min(buyAmount === 'max' ? mostAffordable(m) : buyAmount, buyRoom(m)));

// Put a window for each miner on the page (once, at the start).
export const ALL_UPGRADES = () => [...CFG.miners, ...CFG.woodUpgrades, ...CFG.fishUpgrades];   // every buyable upgrade: mining, woodcutting, fishing
export function buildMiners(){
  const windows = list => list.map(m => `
    <div class="row mwin urow" id="m-${m.id}" data-urow="${m.id}" data-cat="${m.auto || m.power ? 'miner' : 'helper'}">
      <div class="mwin-title"><span>${esc(m.name)}</span><small></small></div>
      ${pictureBox(m)}
      <div><div class="ds">${esc(m.desc).replace(/\. /g, '.\n')}<span></span></div></div>
      <span class="rprice"></span>   <!-- the price (tap the window to show its Buy button) -->
      <div class="buys"><div class="buysin">
        ${UI.buy('miner', '', {value: `${m.id}`, note: ''})}
      </div></div>
    </div>`).join('');
  $('genList').innerHTML = windows(CFG.miners);
  $('woodList').innerHTML = windows(CFG.woodUpgrades);       // woodcutting's own list
  $('fishList').innerHTML = windows(CFG.fishUpgrades);       // and the pond's
}

/* The "Upgrade" button under a miner's buy button (miners with speedUp: the Drill).
   Each level makes it fire sooner, from pulseEvery (or hitEvery) seconds at level 0 down to
   speedUp.fastest at the top level. */
const speedLevel = id => S.speedUps[id] || 0;
// level = which Upgrade level to work it out for (normally the one you have).
export function hitInterval(m, level = speedLevel(m.id)){
  const u = m.speedUp, slowest = m.pulseEvery || m.hitEvery;
  if(!u) return slowest;
  const t = slowest - (slowest - u.fastest) * Math.min(level, u.max) / u.max;
  return Math.round(t * 100) / 100;                          // e.g. 9.58, not 9.575000001
}
const speedPrice = m => Math.ceil(m.speedUp.base * m.speedUp.growth ** speedLevel(m.id) - 1e-9);
export function buySpeed(id){
  const m = minerOf(id);
  if(!m?.speedUp || speedLevel(id) >= m.speedUp.max || S.gold < speedPrice(m)) return;
  S.gold -= speedPrice(m);
  S.speedUps[id] = speedLevel(id) + 1;
  drawCounters();
  save();
  render();
}

// The picture on the left of a window: its card, or the blank card with its name.
function pictureBox(item){
  if(item.card) return `<div class="ico card" style="background-image:url(${item.card})"></div>`;
  // No sprite of its own yet: the blank card with its name along the bottom (like the tab names), and its
  // small icon inside if it has one (the Drill). label = a shorter name for the card, if the name is too long.
  const icon = item.icon ? `<img class="cardicon" alt="" src="${item.icon}"
    style="left:calc(10*var(--sp));top:calc(3*var(--sp));width:calc(15*var(--sp));height:calc(24*var(--sp))">` : '';
  return `<div class="ico card blank">${icon}<span class="tablabel">${esc(item.label || item.name || '???')}</span></div>`;
}

// Update the miner windows: owned count, button price, and whether you can buy.
// An Upgrades window's extra lines (under its description), one per line; only touched when they change.
function setInfo(row, ...lines){
  const sp = row.querySelector('.ds span'), t = lines.filter(Boolean).join('\n');
  if(sp.textContent !== t) sp.textContent = t;
}
export function renderMiners(){
  let ownPrevious = true, anyBuyable = false, anyWoodBuyable = false, anyPondBuyable = false;
  for(const m of ALL_UPGRADES()){
    if(m === CFG.woodUpgrades[0] || m === CFG.fishUpgrades[0]) ownPrevious = true;   // the woodcutting and pond lists have their own order
    const row = $('m-' + m.id), button = row.querySelector('.buy');
    if(m.water){ const here = m.water === POND.waterId(); if(row.hidden === here) row.hidden = !here; if(!here) continue; }   // (each water's own boats)
    if(m.auto){
      // Auto mine: a level, and how often it digs now (and at the next level).
      const level = owned(m.id), now = AUTO.interval(level), next = AUTO.interval(level + 1);
      setText(row.querySelector('.mwin-title small'), 'Level: ' + level);
      setInfo(row, level === 0 ? `level 1: every ${next}s` : `every ${now}s` + (level < m.max ? ` (next: ${next}s)` : ''));
    } else if(m.logCap){
      // Log piles: a level, and how many of each log can pile up now (and at the next level).
      const level = owned(m.id), now = YARD.cap(), next = Math.round(now + m.logCap.perLevel * FWORLD.storeMult());
      setText(row.querySelector('.mwin-title small'), 'Level: ' + level);
      setInfo(row, `up to ${fmt(now)} of each log` + (level < m.max ? ` (next: ${fmt(next)})` : ''));
    } else if(m.power){
      // Mining Power: a level, and the damage per tap now (and at the next level).
      const level = owned(m.id), now = showDamage(tapDamage()), next = showDamage(tapDamage() + m.power.perLevel);
      setText(row.querySelector('.mwin-title small'), 'Level: ' + level);
      row.classList.toggle('locked', !capOf(m));                 // (dimmed until Mining level minLevel)
      setInfo(row, `${now} damage per tap` + (level < m.max ? ` (next: ${next})` : ''));
    } else {
      row.classList.toggle('locked', !ownPrevious && owned(m.id) === 0);   // dimmed until you own the one above it
      setText(row.querySelector('.mwin-title small'), 'Owned: ' + fmt(owned(m.id)));
      if(m.speedUp){
        // The Drill: its time per hit (still faster with any Upgrade levels bought earlier).
        const now = hitInterval(m);
        // (bits: each Drill has its own, picked by tapping the Drill; here just how many have one, and riders)
        const bitButton = row.querySelector('#bitBtn');
        if(bitButton) bitButton.hidden = true;
        const withBit = m.id === 'drill' ? DRILLS.bits().filter(Boolean).length : 0, ridden = m.id === 'drill' ? DRILLS.riding(true).length : 0;
        setInfo(row, `time per hit: ${now}s`, m.id === 'drill' && owned('drill') ? `${ridden}/${owned('drill')} with a rider${S.shop.furnace ? `, ${withBit} with a bit (tap a Drill)` : ''}` : '');
      } else {
        const step = nextCap(m);                              // (Workers: how many for now, and when more)
        setInfo(row, m.pond ? `catches a fish every ${CFG.fishing.boat.catchSeconds.join('-')}s` : m.forest ? `chops after ${m.roamSeconds}s of roaming` : m.pulseEvery ? `every ${hitInterval(m)}s each` : `1 hit every ${hitInterval(m)}s each`,
          m.capLevels && `${capOf(m)} at most` + (step ? ` (Mining Lv ${step[0]}: ${step[1]})` : ''));
      }
    }
    if(ticketsOnly(m)){                                      // (Workers past buyMax: recruited with worker tickets)
      setText(button.firstChild, 'Tickets');
      if(row.querySelector('.rprice')) setText(row.querySelector('.rprice'), 'Recruit with tickets');
      setText(button.lastChild, owned(m.id) + '/' + capOf(m));
      button.disabled = true;
    } else if(roomFor(m) === 0){
      const step = owned(m.id) < m.max && nextCap(m);         // (full for now: more at a higher Mining level)
      setText(button.firstChild, step ? 'Lv ' + step[0] : 'MAX');
      if(row.querySelector('.rprice')) setText(row.querySelector('.rprice'), step ? 'Mining Lv ' + step[0] : 'MAX');
      setText(button.lastChild, m.minLevel && !capOf(m) ? 'needs Mining' : owned(m.id) + '/' + capOf(m));
      button.disabled = true;
    } else {
      const n = amountToBuy(m), price = priceOf(m, n);
      const priceHtml = price.gold ? fmt(price.gold) + GOLD() : '';   // (gold with the spinning coin)
      if(button.firstChild.innerHTML !== priceHtml) button.firstChild.innerHTML = priceHtml;   // only when it changed
      const rp = row.querySelector('.rprice');
      if(rp && rp.innerHTML !== priceHtml) rp.innerHTML = priceHtml;
      setText(button.lastChild, m.rider && !DRILLS.free().length ? 'no free worker' : 'buy ' + n);
      button.disabled = !canPay(m, price);
    }
    const speedButton = row.querySelector('[data-speed]');
    if(speedButton){
      const level = speedLevel(m.id), u = m.speedUp;
      if(level >= u.max){
        setText(speedButton.firstChild, 'MAX');
        setText(speedButton.lastChild, 'upgrade ' + level + '/' + u.max);
        speedButton.disabled = true;
      } else {
        const html = fmt(speedPrice(m)) + GOLD();
        if(speedButton.firstChild.innerHTML !== html) speedButton.firstChild.innerHTML = html;
        setText(speedButton.lastChild, 'upgrade ' + (level + 1));
        speedButton.disabled = S.gold < speedPrice(m);
      }
      if(!speedButton.disabled) anyBuyable = true;
    }
    if(!button.disabled){ if(m.forest) anyWoodBuyable = true; else if(m.pond) anyPondBuyable = true; else anyBuyable = true; }
    if(!m.auto && !m.power) ownPrevious = owned(m.id) > 0;
  }
  // The faint red pulse on the tab: only for the upgrades of the screen you're on (none for woodcutting yet).
  document.querySelector('[data-t=gen]').classList.toggle('ready', FOREST.open() ? anyWoodBuyable : POND.open() ? anyPondBuyable : anyBuyable);
}

export function buyMiner(id, anchor){
  const m = ALL_UPGRADES().find(x => x.id === id);
  if(m.rider) return canPay(m, priceOf(m, 1)) && DRILLS.pickRider(anchor, 'new');   // (a Drill: first pick who rides it)
  const n = Math.min(buyAmount === 'max' ? mostAffordable(m) : buyAmount, buyRoom(m)), price = priceOf(m, n);
  if(n > 0 && canPay(m, price)){
    pay(m, price);
    if(ROSTER_JOBS[m.id]) for(let k = 0; k < n; k++) ROSTER.make(ROSTER_JOBS[m.id]);   // (Workers: new ones in the roster)
    else S.miners[m.id] = owned(m.id) + n;
    S.bought[m.id] = boughtCount(m.id) + n;
    render();
  }
}

// ===== INVENTORY TAB (your ores, selling) =====

// Rebuild the inventory windows (whenever ores change).
// What the Inventory shows (other files change these too, so they live in one object):
export const INVUI = {
  pick: null,         // the item tapped in the inventory (its window opens up with the Sell buttons), or null
  for: null,          // 'equip' while choosing for an equipment slot (the inventory lists what fits), otherwise null
  tab: 'materials',   // the Inventory's tab (see INVTABS)
  shownNew: [],       // new items (a dot) on show in the tab now: no longer new once you look elsewhere
};
// The Inventory's tabs: [id, name, the groups in it (by name, see invGroups)]. A group in none of them: Special.
const INVTABS = [['materials', 'Materials', ['Ores', 'Bars', 'Gems', 'Logs', 'Forest finds', 'Animal goods', 'Materials']],
                 ['gear', 'Gear', ['Equipment', 'Tools']], ['food', 'Food', ['Food', 'Seeds']], ['special', 'Special', []]];
const invTabOf = group => (INVTABS.find(([, , groups]) => groups.includes(group)) || INVTABS.at(-1))[0];
// New items: the dot goes once you've looked (another tab, or away from the Inventory) or tapped the item.
export function invSeen(){ for(const id of INVUI.shownNew) delete S.invNew?.[id]; INVUI.shownNew = []; }

// animate = true when a window is opened or closed: the windows glide to their new places and sizes.
export function renderInventory(animate){
  const list = $('invList');
  // While Sell is being held, only change the numbers: rebuilding would replace the button under your finger.
  const held = SELL_HOLD.id && S.inv[SELL_HOLD.id] > 0 && list.querySelector(`.slot.open[data-invpick="${SELL_HOLD.id}"] .samt`);
  if(held){
    held.textContent = '×' + money(S.inv[SELL_HOLD.id]);   // the full number, e.g. ×12,345
    const total = list.querySelector('.slot.open .stotal'), item = itemOf(SELL_HOLD.id);
    if(total && item) total.innerHTML = fmt(sellValue(item) * S.inv[SELL_HOLD.id]) + GOLD();
    return;
  }
  const before = animate ? invRects() : null;
  document.querySelector('[role=tab][data-t="inv"]')?.classList.toggle('hasnew', Object.keys(S.invNew || {}).length > 0);   // (the Inventory tab: a dot)
  if(INVUI.for === 'equip') return EQUIP.renderPick(list, before);   // choosing for an equipment slot
  const have = ITEMS().filter(o => S.inv[o.id] > 0).sort((a, b) => a.value - b.value);   // cheapest first
  if(!have.length){ INVUI.pick = null; list.innerHTML = '<div class="empty">Your inventory is empty.</div>'; return; }
  if(INVUI.pick && !have.some(o => o.id === INVUI.pick)) INVUI.pick = null;   // sold out: nothing picked any more

  // The tabs (a dot: something new in it), then this tab's groups (Ores, Gems,
  // Bars ...), each under its own heading.
  const cats = invCategories(have), isNew = id => !!S.invNew?.[id];
  const tabs = INVTABS.map(([id, name]) => { const mine = cats.filter(([g]) => invTabOf(g) === id).flatMap(([, items]) => items);
    return `<button data-invtab="${id}" class="${INVUI.tab === id ? 'on' : ''}">${name}${mine.some(it => isNew(it.id)) ? '<i class="newdot"></i>' : ''}</button>`; }).join('');
  const shown = cats.filter(([g]) => invTabOf(g) === INVUI.tab);
  INVUI.shownNew = shown.flatMap(([, items]) => items.filter(it => isNew(it.id)).map(it => it.id));
  list.innerHTML = `<div class="seg anviltabs invtabs">${tabs}</div>` + (shown.map(([name, items]) =>
    `<h3 class="invcat">${esc(name)}</h3><div class="invgrid">${items.map(invTile).join('')}</div>`).join('') || '<div class="empty">Nothing here yet.</div>');
  fitInvNames();
  if(before) invGlide(before);
}

// A small window per item: its name, picture and amount (a dot: new). Tap one and it opens up across the whole
// row, adding its value and the Sell buttons (tap it again to close it).
function invTile(ore){
  const open = ore.id === INVUI.pick;
  return `
  <div class="slot${open ? ' open' : ''}${open && ore.socket ? ' wide' : ''}${tintOf(ore)}" data-invpick="${ore.id}">${S.invNew?.[ore.id] ? '<i class="newdot"></i>' : ''}
    <div class="mwin-title"><span>${esc(ore.name.replace(/ ore$/i, ''))}</span></div>   <!-- "Copper ore" shows as "Copper" -->
    <div class="item">
      <span class="pic"><img alt="${esc(ore.name)}" src="${ore.icon}"${iconSize(ore)}><span class="samt">×${money(S.inv[ore.id])}</span></span>
      ${open ? `<span class="sval">${fmt(ore.value)}${GOLD()}</span>` : ''}
    </div>
    ${open && EQUIP.isGear(ore) ? `<div class="sstat">${EQUIP.statsHtml(ore)}</div>` : ''}   <!-- equipment: its numbers -->
    ${open && (ore.id === 'chest' || ore.id === 'nightCrate') ? `<button class="buy wide openchest" data-openchest="${ore.id}"><span>Open</span></button>` : ''}   <!-- a chest or crate: open it -->
    ${open && ore.id === 'treasureMap' ? '<button class="buy wide openchest" data-usemap><span>Use</span><small>in the mine</small></button><p class="sockinfo">A golden vein, a guardian or a bonus layer.</p>' : ''}
    ${open && ore.id === 'birdNest' ? `<div class="nestbtns col"><button class="buy openchest" data-opennest><span>Open</span></button>${S.inv.birdNest > 1 ? '<button class="buy openchest" data-opennest="all"><span>Open all</span></button>' : ''}</div>` : ''}   <!-- a nest: see what's in it -->
    ${open && ore.id === 'geode' ? `<div class="nestbtns col"><button class="buy openchest" data-opengeode><span>Open</span></button>${S.inv.geode > 1 ? '<button class="buy openchest" data-opengeode="all"><span>Open all</span></button>' : ''}</div>` : ''}   <!-- a geode: crack it open -->
    ${open && GACHA.kind(ore.id) ? GACHA.buttons(ore.id) : ''}
    ${open && ore.id === 'bomb' ? '<button class="buy wide openchest" data-usebomb><span>Use</span><small>in the mine</small></button><p class="sockinfo"><small>Blasts the two lines under the miner, or hurts a boss block. Also a raid supply.</small></p>' : ''}
    ${open && CFG.boosts.includes(ore) ? `<button class="buy wide openchest" data-useboost="${ore.id}"><span>Use</span><small>${ore.seconds} seconds</small></button><p class="sockinfo"><small>${esc(ore.desc)}</small></p>` : ''}
    ${open ? `<div class="btnrow">
      <button class="sell" data-sell="${ore.id}">Sell</button>
      <button class="sell sellall" data-sellall="${ore.id}">Sell all</button>
      <span class="sval stotal">${fmt(sellValue(ore) * S.inv[ore.id])}${GOLD()}</span>   <!-- what Sell all gives -->
    </div>` : ''}
  </div>`;
}

// A window tapped open or closed: only that window (and the one that was open) is made again, not the whole list,
// then the windows glide to their new places. (Choosing gear, or holding Sell: the whole list, as before.)
export function invToggle(id){
  const list = $('invList'), was = INVUI.pick;
  INVUI.pick = INVUI.pick === id ? null : id;
  if(S.invNew?.[id]){ delete S.invNew[id]; return renderInventory(true); }   // (a new one, tapped: not new any more; its tab's dot too)
  if(INVUI.for === 'equip' || SELL_HOLD.id) return renderInventory(true);
  const ids = [...new Set([was, INVUI.pick].filter(Boolean))], have = ITEMS();
  const els = ids.map(x => list.querySelector(`.slot[data-invpick="${CSS.escape(x)}"]`)), ores = ids.map(x => have.find(o => o.id === x));
  if(els.some(e => !e) || ores.some(o => !o || !(S.inv[o.id] > 0))) return renderInventory(true);
  const before = invRects();
  els.forEach((el, k) => { el.outerHTML = invTile(ores[k]); });
  fitInvNames(ids);
  invGlide(before);
}

// An inventory window's colour: the same for everything in its group (see invGroups).
export const tintOf = it => { const t = invGroups().find(([, list]) => list.some(x => x.id === it.id))?.[2]; return t ? ' tint-' + t : ''; };
// The inventory window picture recoloured once (title bar and edges): one per colour, as CSS variables.
workerIcons();
function tintFrames(){
  const src = getComputedStyle(document.documentElement).getPropertyValue('--img-inventory-window').trim().replace(/^url\(["']?|["']?\)$/g, '');
  if(!src) return;
  const img = new Image();
  img.onload = () => {
    // Each colour: [hue, how much of the colour stays, how light] (hue null: grey).
    const tints = {treasure: [28, 1, 1], ore: [26, 0.6, 0.72], bar: [2, 1, 0.95], gear: [null, 0, 1]};
    for(const [name, [hue, sat, light]] of Object.entries(tints)){
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height), p = d.data;
      for(let i = 0; i < p.length; i += 4){
        const r = p[i] / 255, g = p[i + 1] / 255, b = p[i + 2] / 255, max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
        if(!p[i + 3] || max - min < 0.15) continue;           // (black, white and grey stay)
        const s2 = (max - min) / (1 - Math.abs(2 * l - 1)) * sat, l2 = l * light, h2 = hue || 0;
        const k = n => (n + h2 / 30) % 12, a = s2 * Math.min(l2, 1 - l2), f = n => l2 - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
        p[i] = f(0) * 255; p[i + 1] = f(8) * 255; p[i + 2] = f(4) * 255;
      }
      ctx.putImageData(d, 0, 0);
      document.documentElement.style.setProperty('--img-inv-' + name, `url(${c.toDataURL()})`);
    }
  };
  img.src = src;
}
tintFrames();

// The Inventory's groups, in order: [name, its items, the colour of their windows (see tintFrames; none: purple)].
function invGroups(){
  const gear = GEAR().filter(it => EQUIP.isGear(it)), tools = [...CFG.smithing.filter(it => !EQUIP.isGear(it)), ...CFG.crafting];
  return [['Treasure', [...CFG.specials, ...CFG.treasures, ...CFG.eliteLoot], 'treasure'], ['Gems', CFG.gems, 'treasure'], ['Animal goods', [...CFG.animalItems, ...CFG.slimeItems, ...CFG.farmGoods.filter(g => !g.golden)]], ['Boosts', CFG.boosts, 'treasure'], ['Ores', CFG.ores, 'ore'], ['Bars', CFG.bars, 'bar'],
          ['Equipment', gear, 'gear'], ['Tools', tools, 'gear'], ['Food', [...CFG.fishItems, ...CFG.meatItems, ...CFG.cooking, ...CFG.crops, ...CFG.primeCrops]], ['Seeds', [...CFG.seeds, ...CFG.farmGoods.filter(g => g.mystery)]], ['Forest finds', CFG.forage], ['Odd catches', CFG.oddItems], ['Logs', CFG.wood], ['Materials', [...CFG.lumber, ...CFG.stone, ...CFG.fuels]]];
}
function invCategories(items){
  const placed = new Set(), out = [];
  for(const [name, list] of invGroups()){
    const ids = new Set(list.map(it => it.id)), mine = items.filter(it => ids.has(it.id) && !placed.has(it.id));
    mine.forEach(it => placed.add(it.id));
    if(mine.length) out.push([name, mine]);
  }
  const rest = items.filter(it => !placed.has(it.id));
  if(rest.length) out.push(['Other', rest]);
  return out;
}


// Where each inventory window is on screen now, by item id.
function invRects(){
  const rects = {};
  for(const el of $('invList').querySelectorAll('.slot')) rects[el.dataset.invpick] = el.getBoundingClientRect();
  return rects;
}

// Make each window start where it was (place and size) and glide to where it is now.
export function invGlide(before){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  MOTION.hold(260);                                          // (the pixel snap waits until the windows are in place: see MOTION)
  for(const el of $('invList').querySelectorAll('.slot')){
    const was = before[el.dataset.invpick];
    if(!was) continue;
    const now = el.getBoundingClientRect(), dx = was.left - now.left, dy = was.top - now.top;
    const resized = Math.abs(was.width - now.width) > 1 || Math.abs(was.height - now.height) > 1;
    if(!resized && !dx && !dy) continue;
    const from = {transform: `translate(${dx}px, ${dy}px)`}, to = {transform: 'none'};
    if(resized){                                             // the one opening or closing: its size glides too
      Object.assign(from, {width: was.width + 'px', height: was.height + 'px'});
      Object.assign(to, {width: now.width + 'px', height: now.height + 'px'});
      el.classList.add('gliding');                           // (the plain frame while its size changes: see the CSS)
    }
    el.animate([from, to], {duration: 220, easing: 'ease-out'}).onfinish = () => el.classList.remove('gliding');
  }
}

// Names too long for a small window (ClearFont there): letters 1, then 2 pixels smaller.
// (Only works while the Inventory is showing, so opening the tab runs it again.)
// Closed windows in the same row: all as tall as the tallest closed one, so their bottoms line up.
// An opened window grows by itself; the others in its row keep their size.
// (All measured first, then all set: measuring after each change made the page be laid out once per row.)
function evenInvRows(){
  const slots = [...$('invList').querySelectorAll('.slot')];
  for(const el of slots) el.style.height = '';              // their own heights first
  const rows = new Map(), tall = new Map();                  // windows by how far down they sit; their heights
  for(const el of slots){ const top = el.offsetTop; tall.set(el, el.offsetHeight); if(!rows.has(top)) rows.set(top, []); rows.get(top).push(el); }
  const set = [];
  for(const row of rows.values()){
    const closed = row.filter(el => !el.classList.contains('open'));
    const tallest = Math.max(0, ...closed.map(el => tall.get(el)));
    if(closed.length > 1) for(const el of closed) set.push([el, tallest]);
  }
  for(const [el, h] of set) el.style.height = h + 'px';
}

// An opened one (BigFont) that still doesn't fit switches to ClearFont (fitsmall).
// ids: only those windows' names (a tap); none: all of them. Each try is put on every name still too long, then
// they're all measured: the page is laid out once per try, not once per name (that made tapping slow).
export function fitInvNames(ids){
  const list = $('invList');
  const titles = ids ? ids.map(id => list.querySelector(`.slot[data-invpick="${CSS.escape(id)}"] .mwin-title`)).filter(Boolean) : [...list.querySelectorAll('.slot .mwin-title')];
  const tries = [[], ['fit1'], ['fit2'], ['fitsmall'], ['fitsmall', 'fit1'], ['fitsmall', 'fit2']];
  let left = titles;
  for(let k = 0; k < tries.length && left.length; k++){
    for(const t of left){ t.classList.remove('fit1', 'fit2', 'fitsmall'); t.classList.add(...tries[k]); }
    // (still too long, and with tries left: closed windows stop at fit2, opened ones go on to ClearFont)
    left = left.filter(t => k < (t.parentElement.classList.contains('open') ? tries.length - 1 : 2) && t.firstElementChild.scrollWidth > t.clientWidth);
  }
  evenInvRows();
}

// What one of an item sells for (more with the Base's Storehouse).
// (and with relics and the collection book's sets)
const sellValue = it => Math.round(it.value * BONUS.mult('sell') * POND.marketMult(it.id));   // (fish: today's market)

// Sell one of an item. "later" = don't save yet (while holding the button).
export function sellOne(id, later){
  const ore = itemOf(id);
  if(!ore || !(S.inv[id] > 0)) return false;
  S.inv[id]--;
  S.gold += sellValue(ore);
  drawCounters();
  renderInventory();
  if(!later) save();
  return true;
}

// Sell the whole stack of an ore.
export function sellAll(id){
  const ore = itemOf(id), n = S.inv[id] || 0;
  if(!ore || n <= 0) return;
  S.inv[id] = 0;
  S.gold += sellValue(ore) * n;
  drawCounters();
  renderInventory();
  save();
}

// Holding a Sell button: sell one straight away, then keep selling, faster and faster, until you let go.
export const SELL_HOLD = {
  timer: null, id: null,
  start(id){
    this.stop();
    this.id = id;
    sellOne(id, true);
    let wait = CFG.sellHold.delay;
    const repeat = () => {
      if(!sellOne(id, true)) return this.stop();
      wait = Math.max(CFG.sellHold.fastest, wait * CFG.sellHold.speedUp);
      this.timer = setTimeout(repeat, wait);
    };
    this.timer = setTimeout(repeat, wait);
  },
  stop(){
    if(!this.id) return;
    clearTimeout(this.timer);
    this.timer = this.id = null;
    save();
    renderInventory();                                       // (redraw it properly now that the finger is off)
  },
};

// ===== SHOP TAB (one-time purchases with requirements) =====

// Progress the requirements look at, beyond depth and levels (see CFG.shop).
const fishBossesLanded = () => Object.values(S.fishBoss?.beaten || {}).filter(Boolean).length;
const bestFloor = () => S.dungeon?.best || 0;
const reqName = id => [...CFG.shop, ...CFG.stations].find(x => x.id === id)?.name || id;   // (a shop item or a bought station)

// Are item's requirements met?
export function shopReady(item){
  const req = item.req || {};
  return S.depth >= (req.depth || 0) && Object.entries(req.miners || {}).every(([id, n]) => owned(id) >= n)
    && (req.shop || []).every(id => S.shop[id])
    && Object.entries(req.levels || {}).every(([id, n]) => SKILLS.level(id) >= n)
    && (S.bossesBeaten || 0) >= (req.bosses || 0)
    && fishBossesLanded() >= (req.fishBosses || 0) && bestFloor() >= (req.floor || 0)
    && Object.entries(req.items || {}).every(([id, n]) => (S.inv[id] || 0) >= n);
}
// Its requirements in short (for the level-up and depth lists), leaving out the one that list is about:
// e.g. ["depth 200", "Woodcutting 10", "Crafting", "20 Oak plank"].
export function reqShort(item, skip = {}){
  const r = item.req || {};
  return [r.depth && !skip.depth && `depth ${fmt(r.depth)}`, ...Object.entries(r.levels || {}).filter(([k]) => k !== skip.level).map(([k, n]) => `${CFG.skills[k]?.name || k} ${n}`),
    ...(r.shop || []).map(reqName), r.bosses && `${r.bosses} boss${r.bosses === 1 ? '' : 'es'} beaten`, r.fishBosses && `${r.fishBosses} fish boss landed`,
    r.floor && `Dungeon floor ${r.floor}`, reqItemsText(item)].filter(Boolean);
}
// What it uses up when bought (its req.items), e.g. "20 Oak planks", or ''.
const reqItemsText = item => Object.entries(item.req?.items || {}).map(([id, n]) => `${fmt(n)} ${itemOf(id)?.name || id}`).join(', ');
// Buying it: the items it needs are used up.
const spendReqItems = item => { for(const [id, n] of Object.entries(item.req?.items || {})) S.inv[id] = Math.max(0, (S.inv[id] || 0) - n); };

// What's still needed, one per line, e.g. "Depth 12/150", "Mining Lv 4/15", "Surface".
export function shopNeeds(item){
  const req = item.req || {}, parts = [];
  if(req.depth) parts.push(`Depth ${fmt(Math.min(S.depth, req.depth))}/${fmt(req.depth)}`);
  for(const [id, n] of Object.entries(req.miners || {})){
    const m = minerOf(id);
    parts.push(`${m ? m.name : id}s ${fmt(Math.min(owned(id), n))}/${fmt(n)}`);
  }
  for(const [id, n] of Object.entries(req.levels || {}))
    parts.push(`${CFG.skills[id]?.name || id} Lv ${Math.min(SKILLS.level(id), n)}/${n}`);   // e.g. "Mining Lv 12/15"
  for(const id of req.shop || []) if(!S.shop[id]) parts.push(reqName(id));   // shop items (or stations) not bought yet
  if(req.bosses) parts.push(`Bosses beaten ${Math.min(S.bossesBeaten || 0, req.bosses)}/${req.bosses}`);
  if(req.fishBosses) parts.push(`Fish bosses landed ${Math.min(fishBossesLanded(), req.fishBosses)}/${req.fishBosses}`);
  if(req.floor) parts.push(`Dungeon floor ${Math.min(bestFloor(), req.floor)}/${req.floor}`);
  for(const [id, n] of Object.entries(req.items || {})) parts.push(`${itemOf(id)?.name || id} ${fmt(Math.min(S.inv[id] || 0, n))}/${fmt(n)}`);   // (used up when bought)
  return parts.join('\n');                                  // (the description shows each on its own line)
}

// Put a window for each shop item on the page (once, at the start).
export function buildShop(){
  if(!CFG.shop.length){ $('shopList').innerHTML = '<div class="empty">The shop is empty for now.</div>'; return; }
  $('shopList').innerHTML = CFG.shop.map(item => `
    <div class="row mwin srow" id="s-${item.id}" data-srow>
      <div class="mwin-title"><span>${esc(item.name)}</span></div>
      ${pictureBox(item)}
      <div class="sbody"><div class="sbin">   <!-- (folded away until tapped) -->
        <div class="ds"></div>
        ${UI.buy('shop', '', {value: `${item.id}`, note: ''})}
      </div></div>
    </div>`).join('') + '<div class="empty" id="shopDone" hidden>You have bought everything in the shop.</div>';
}

// Update the shop windows: locked, ready to buy, or bought.
// The Shop button opens the Shop in a window: its list (normally kept, hidden, in the menu) moves into the
// window, and back again (shopHome) when the window closes or shows something else.
export function openShop(){
  SCREEN.panel('Shop', '');
  SCREEN.current = 'shop';
  $('screenBody').appendChild($('shopList'));
  renderShop();
}
// The window's inside, ready to fill (the Shop's list taken back home first, so filling never wipes it out).
export function screenBody(){ shopHome(); return $('screenBody'); }
export function shopHome(){
  const list = $('shopList');
  if(list && list.parentElement !== $('p-shop')) $('p-shop').appendChild(list);
}
$('shopBtn').style.backgroundImage = `url(${SPRITES.shopButton})`;

export function renderShop(){
  for(const item of CFG.shop){
    const row = $('s-' + item.id);
    if(!row) continue;                                       // (never happens: just to be safe)
    const button = row.querySelector('.buy');
    const bought = !!S.shop[item.id], ready = shopReady(item);
    row.hidden = bought;                                     // bought: off the list
    row.classList.toggle('locked', !bought && !ready);       // greyed out until the requirements are met
    const uses = reqItemsText(item);
    setText(row.querySelector('.ds'), bought ? 'Bought.' : ready ? 'Unlocked: ready to buy.' + (uses ? '\nUses ' + uses : '') : 'Requires:\n' + shopNeeds(item));
    const label = bought ? 'Bought' : money(item.cost) + GOLD();
    if(button.firstChild.innerHTML !== label) button.firstChild.innerHTML = label;   // (only when it changes, so the coin keeps spinning)
    setText(button.lastChild, bought ? '' : ready ? 'buy' : 'locked');
    button.disabled = bought || !ready || S.gold < item.cost;
  }
  $('shopDone').hidden = CFG.shop.some(item => !S.shop[item.id]);   // everything bought: say so
}

export function buyShop(id){
  const item = CFG.shop.find(x => x.id === id);
  if(!item || S.shop[id] || !shopReady(item) || S.gold < item.cost) return;
  S.gold -= item.cost; spendReqItems(item);
  S.shop[id] = 1;
  drawCounters();
  save();
  render();
}

// ===== WORKSHOP AND SURFACE TABS, AND STATION SCREENS =====
// Buying the Workshop or Surface in the shop reveals its tab (right of the Shop tab): Workshop
// (Furnace, Cooking) or Surface (Woodcutting, Fishing, Hunting). Each lists its stations, then greyed-out
// placeholders. Pressing a station opens its own screen, while the mine keeps running behind it.

// Is a Workshop station unlocked? (Its requirements, like the shop's: depth and/or miners.)
// A station can be opened: its requirements met (and, with a cost, bought: then S.shop[its id] is set). One
// that's bought stays open (after an ascension too, when depth and levels start over).
// A free one, once open, stays open (S.stOpen), even if its requirements change in an update.
export const stationReady = st => {
  if(st.cost) return !!S.shop[st.id];
  if(S.stOpen?.[st.id]) return true;
  const ok = shopReady(st); if(ok) (S.stOpen ||= {})[st.id] = true;
  return ok;
};
export const stationForSale = st => st.cost && !S.shop[st.id] && shopReady(st);
export function buyStation(st){
  if(!stationForSale(st) || S.gold < st.cost) return;
  S.gold -= st.cost; spendReqItems(st); S.shop[st.id] = true;
  buzz(30, 'drop'); drawCounters(); save(); render();
}
export const woodcuttingUnlocked = () => !!S.shop.surface && stationReady(CFG.stations.find(st => st.id === 'woodcutting'));

// A Surface place's window (tap its card): its picture, what it is, and Go! (or what it still needs, or Buy).
export function stationInfo(id, anchor){
  const st = CFG.stations.find(x => x.id === id); if(!st) return;
  const ready = stationReady(st), sale = stationForSale(st);
  const btn = ready ? `<button class="buy wide gobtn" data-stgo="${id}"><span>Go!</span></button>`
    : sale ? `${reqItemsText(st) ? `<p class="sockinfo">Uses ${esc(reqItemsText(st))}</p>` : ''}${UI.buy('stgo', `${fmt(st.cost)}${GOLD()}`, {value: `${id}`, off: S.gold < st.cost, wide: true, note: 'buy'})}`
    : `<p class="sockinfo">Requires:<br>${esc(shopNeeds(st)).replace(/\n/g, '<br>')}${st.cost ? `<br>Then ${fmt(st.cost)} gold` : ''}</p>`;
  SLOTPOP.custom(anchor, st.name + (st.skill && ready ? ' · Lv ' + SKILLS.level(st.skill) : ''),
    `<div class="popin stdetail">${pictureBox(st)}<p class="ds">${esc(st.desc)}</p>${btn}</div>`);
}

// Fill in the Workshop and Surface lists once at start-up.
export function buildWorkshop(){
  for(const [tab, setup] of Object.entries(CFG.stationTabs)){
    const stations = CFG.stations.filter(st => st.tab === tab);
    if(setup.grid){                                          // just the cards, in a grid
      // (details: its level on top, and a tap opens its window with Go!; otherwise a tap opens it straight away)
      const info = '<span class="stinfo"><span class="stlv"></span><span class="stact"></span></span>';   // its level, and how it's doing (see WORKSHOP)
      const bar = setup.board ? '<span class="cbar stbar off"><i></i></span><span class="stpips"></span>' : '';
      const wip = st => st.incomplete ? '<span class="stwip">INCOMPLETE</span>' : '';   // (still being made: a label on top)
      const cards = stations.map(st => setup.details
        ? `<button class="stcard top" id="w-${st.id}" data-stinfo="${st.id}" aria-label="${esc(st.name)}">${info}${pictureBox(st)}${wip(st)}</button>`
        : `<button class="stcard" id="w-${st.id}" data-station="${st.id}" aria-label="${esc(st.name)}">${pictureBox(st)}${info}${bar}${wip(st)}</button>`), soon = [];
      while(cards.length + soon.length < setup.slots){
        const name = setup.locked[soon.length] || '???';
        soon.push(`<button class="stcard locked" disabled aria-label="${esc(name)}">${pictureBox({name})}</button>`);
      }
      $(tab + 'List').innerHTML = setup.board ? `<div class="stgrid">${cards.join('')}</div><div id="workBoard"></div><div class="stgrid">${soon.join('')}</div>`   // (the board: between the stations and what's still to come)
        : `<div class="stgrid">${cards.join('')}${soon.join('')}</div>`;
      continue;
    }
    const rows = stations.map(st => `
    <div class="row mwin" id="w-${st.id}">
      <div class="mwin-title"><span>${esc(st.name)}</span><small></small></div>
      ${pictureBox(st)}
      <div><div class="ds">${esc(st.desc)} <span></span></div></div>
      ${UI.buy('station', 'Open', {value: `${st.id}`})}
    </div>`);
    while(rows.length < setup.slots) rows.push(`
    <div class="row mwin locked">
      <div class="mwin-title"><span>${esc(setup.locked[rows.length - stations.length] || '???')}</span></div>
      ${pictureBox({name: setup.locked[rows.length - stations.length] || '???'})}
      <div><div class="ds">Coming soon.</div></div>
      <button class="buy" disabled><span>Locked</span></button>
    </div>`);
    $(tab + 'List').innerHTML = rows.join('');
  }
}

// Show the Workshop and Surface tabs once each is bought in the shop. If one disappears while
// open (after a wipe), go back to the Upgrades tab.
export function showWorkshopTab(){
  AREATOOL.update();                                         // (the Equipment button comes with the Workshop; per play area)
  for(const tab of document.querySelectorAll('[data-t=work], [data-t=out]')){
    const unlocked = !!S.shop[tab.dataset.t === 'work' ? 'furnace' : 'surface'];
    if(tab.hidden !== !unlocked){ tab.hidden = !unlocked; SHEET.updatePeek(); }
    if(unlocked || tab.getAttribute('aria-selected') !== 'true') continue;
    for(const t of document.querySelectorAll('[role=tab]')) t.setAttribute('aria-selected', t.dataset.t === 'gen');
    for(const panel of document.querySelectorAll('.panel')) panel.hidden = panel.id !== 'p-gen';
  }
}
