import {CFG, SPRITES} from './00-settings.js';
import {$, S, esc, fmt, gain, randomInt, save} from './01-basics.js';
import {buzz} from './02-mine.js';
import {renderInventory, stationReady} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {clock, iconSize, itemOf, pixelIcon} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {makerOf} from './11c-station-screen.js';
import {CHEST} from './12-chests.js';
import {BOUNTIES} from './12f-combat.js';
import {SKILLS} from './13-skills-offline.js';
import {render} from './14-ui-loop.js';
// ===== ORDERS =====
// See CFG.orders. One set of orders for the whole game, the same in every play area: S.orders.all = {slots:
// [order or null ×3], next: when the next one comes}. An order: {item, n, rewards: [{id, n}]}. What can be asked
// for: anything your stations can make (Furnace, Anvil, Sawmill, Crafting, Cooking), from tiers you've reached.
export const ORDERS = {
  wanted(){
    const from = [['furnace', CFG.bars], ['anvil', CFG.smithing], ['sawmill', CFG.sawmill], ['crafting', CFG.crafting], ['cooking', CFG.cooking.filter(d => !d.smoked)]];
    return from.filter(([id]) => stationReady(CFG.stations.find(s => s.id === id))).flatMap(([, list]) => list.filter(it => CHEST.tierOpen(it)));
  },
  open(){ return SKILLS.level('mining') >= CFG.orders.level; },
  // (older saves kept orders per area: the mine's carry on as everyone's)
  state(){ const o = (S.orders ||= {}); return o.all ||= o.mine || {slots: Array(CFG.orders.slots).fill(null), next: Date.now()}; },

  // A new order.
  make(){
    const O = CFG.orders, list = this.wanted();
    if(!list.length) return null;
    const item = list[randomInt(list.length)], worth = O.worth[0] + Math.random() * (O.worth[1] - O.worth[0]);
    const n = Math.max(1, Math.min(O.most, Math.round(worth / Math.max(1, item.value))));
    const bars = CFG.bars.filter(b => b.value >= O.barMin && CHEST.tierOpen(b));
    const pickOne = () => {
      let roll = Math.random() * Object.values(O.weights).reduce((a, b) => a + b, 0), kind = 'gem';
      for(const [k, w] of Object.entries(O.weights)) if((roll -= w) < 0){ kind = k; break; }
      return kind === 'gem' ? CFG.gems[randomInt(CFG.gems.length)].id : kind === 'bar' ? (bars[randomInt(bars.length)] || CFG.bars[0]).id : kind;
    };
    const rewards = [], count = O.rewards[0] + randomInt(O.rewards[1] - O.rewards[0] + 1);
    for(let k = 0; k < count; k++){
      const id = pickOne(), had = rewards.find(r => r.id === id), add = O.stack[0] + Math.floor(Math.random() ** 2 * (O.stack[1] - O.stack[0] + 1));   // (big stacks rarer)
      if(had) had.n = Math.min(O.stack[1], had.n + add); else rewards.push({id, n: add});   // (the same thing again: one stack, at most 5)
    }
    return {item: item.id, n, rewards};
  },
  // Every second or so: new orders where it's time (several at once after being away, as far as there's room).
  tick(){
    const now = Date.now(), every = CFG.orders.every * 60000;
    if(!this.open() || !this.wanted().length) return;
    const st = this.state();
    while(st.next <= now){
      const k = st.slots.indexOf(null);
      if(k < 0){ st.next = now + every; break; }             // (all full: the next one comes "every" after one is free)
      st.slots[k] = this.make(); st.next += every;
    }
  },
  // The Orders & bounties button (lower left, right of the crew button): one window with two tabs, Orders (from the
  // Mining level) and the Bounty board. It glows while an order can be delivered or a bounty claimed.
  update(){
    const btn = $('orderBtn'), orders = this.open() && this.state().slots.some(o => o && (S.inv[o.item] || 0) >= o.n);
    btn.hidden = false;
    btn.classList.toggle('ready', orders || BOUNTIES.data().list.some(b => !b.done && BOUNTIES.have(b) >= b.n));
    if(!btn.querySelector('.iblip')) btn.insertAdjacentHTML('beforeend', '<i class="iblip"></i>');
    const seen = S.jobsSeen ||= this.entries();                 // (an old save: what's there now counts as seen)
    btn.classList.toggle('blip', this.entries().some(e => !seen.includes(e)));
    if(SCREEN.current === 'orders') this.live();
  },
  tab: 'orders',       // the tab the button opens (the last one looked at)
  // Every order and bounty there is now, as a short name: one you haven't seen yet (since you last opened the
  // window) gives the button a red blip.
  entries(){ return [...(this.open() ? this.state().slots.map((o, k) => o && `o${k}:${o.item}:${o.n}`).filter(Boolean) : []), 'b' + BOUNTIES.data().day]; },
  seen(){ S.jobsSeen = this.entries(); $('orderBtn').classList.remove('blip'); },
  openBoard(){ if(this.tab === 'orders' && this.open()) this.show(); else BOUNTIES.show(); },
  // The two tabs on top of both windows (Orders only once they're unlocked).
  tabs(cur){ return `<div class="seg anviltabs jobtabs">${[['orders', 'Orders', !this.open()], ['bounties', 'Bounties']].map(([id, name, off]) =>
    `<button data-jobtab="${id}" class="${cur === id ? 'on' : ''}"${off ? ' disabled' : ''}>${name}${off ? ` <small>(Mining Lv ${CFG.orders.level})</small>` : ''}</button>`).join('')}</div>`; },
  pickTab(t){ this.tab = t; if(t === 'orders') this.show(); else BOUNTIES.show(); },

  // The Orders window: 3 slots, each an order's picture and how many (or empty, with the time to the next one).
  show(){
    if(!this.open()) return;
    this.tick();
    this.tab = 'orders'; this.seen();
    SCREEN.panel('Orders & bounties', `<div class="furnace">${this.tabs('orders')}<div class="oslots" id="oslots"></div><p class="sockinfo" id="onext">&nbsp;</p></div>`);
    SCREEN.current = 'orders';
    $('screen').classList.add('compact');
    this.fill();
  },
  fill(){
    const box = $('oslots'); if(!box) return;
    box.innerHTML = this.state().slots.map((o, k) => {
      if(!o) return `<div class="oslot empty"><small>Empty</small></div>`;
      const it = itemOf(o.item), have = S.inv[o.item] || 0;
      return `<button class="oslot${have >= o.n ? ' done' : ''}" data-order="${k}" style="background-image:url(${SPRITES.equipButton})"><img alt="${esc(it.name)}" src="${it.icon}"${iconSize(it)}><small>${fmt(Math.min(have, o.n))}/${fmt(o.n)}</small></button>`;
    }).join('');
    this.live();
  },
  live(){
    const el = $('onext'); if(!el) return;
    const st = this.state(), left = Math.max(0, (st.next - Date.now()) / 1000);
    el.textContent = st.slots.includes(null) ? `Next order in ${clock(left)}` : 'All slots full';
    if(st.slots.some(o => o) && !$('oslots').querySelector('.oslot')) this.fill();
  },
  // How many of an item the stations are making now (repeat: no end to it).
  coming(id){ return makerOf(id)?.running().reduce((n, j) => n + (makerOf(id).recipe(j.id) && (makerOf(id).recipe(j.id).gives || j.id) === id ? (j.repeat ? Infinity : (j.waiting ? 0 : 1) + (j.more || 0)) : 0), 0) || 0; },
  // An order tapped: what it wants and what it gives, and Deliver.
  detail(k, anchor){
    const o = this.state().slots[k]; if(!o) return;
    const it = itemOf(o.item), have = S.inv[o.item] || 0;
    const row = (item, n, extra = '') => `<div class="poprow"><img alt="" src="${item.icon}"${iconSize(item)}><span class="rtext"><b>${n}× ${esc(item.name)}</b>${extra}</span></div>`;
    // Not enough yet: a button to the station that makes it, with the recipe and the number still missing filled in.
    const maker = have < o.n && makerOf(o.item), place = maker && CFG.stations.find(s => s.id === maker.station), coming = maker ? this.coming(o.item) : 0, left = o.n - have - coming;
    const make = !maker || !stationReady(place) ? '' : left > 0 ? UI.buy('makethis', `Make ${fmt(left)} at the ${esc(place.name)}`, {value: `${maker.station}:${o.item}:${left}`, wide: true}) : UI.buy('findgo', `Open the ${esc(place.name)}`, {value: maker.station, wide: true, note: 'on its way'});
    SLOTPOP.custom(anchor, 'Order', `<div class="poplist popin"><p class="sockinfo">Wanted</p>${row(it, fmt(o.n), `<small>You have ${fmt(have)}${coming ? `, ${coming === Infinity ? 'more' : fmt(coming)} being made` : ''}</small>`)}
      <p class="sockinfo">Rewards</p>${o.rewards.map(r => row(itemOf(r.id), r.n)).join('')}</div>
      ${UI.buy('orderdo', 'Deliver', {value: `${k}`, off: !(have >= o.n), wide: true})}${make}`);
  },
  deliver(k){
    const st = this.state(), o = st.slots[k];
    if(!o || (S.inv[o.item] || 0) < o.n) return;
    S.inv[o.item] -= o.n;
    for(const r of o.rewards) gain(r.id, r.n);
    st.slots[k] = null;
    if(st.next < Date.now()) st.next = Date.now() + CFG.orders.every * 60000;   // (it was full: the clock starts now)
    SLOTPOP.close(); buzz(40, 'drop');
    save(); renderInventory(); render(); this.fill();
  },
};
// The button's picture: a clipboard (drawn here, in the meantime): Orders and the Bounty board.
$('orderIcon').src = pixelIcon(['..OOOOOO..', '.OBOKKOBO.', 'OBWWWWWWBO', 'OBWKKKKWBO', 'OBWWWWWWBO', 'OBWKKKWWBO', 'OBWWWWWWBO', 'OBWKKKKWBO', 'OBWWWWWWBO', 'OBWKKWWWBO', 'OBBBBBBBBO', 'OOOOOOOOOO'],
  {O: '#000', B: '#9a6b3a', W: '#f4eee0', K: '#3a3a4a'}, true);
Object.assign($('orderIcon').style, {width: 'calc(10*var(--sp))', height: 'calc(12*var(--sp))', left: 'calc(8*var(--sp))', top: 'calc(6*var(--sp))'});
$('orderBtn').style.backgroundImage = `url(${SPRITES.equipButton})`;
