import {CFG} from './00-settings.js';
import {$, GOLD, S, esc, fmt, gain, money, save} from './01-basics.js';
import {buzz} from './02-mine.js';
import {drawCounters} from './04-movement.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {UI} from './07a-ui-kit.js';
import {FARMING} from './09b-farm.js';
import {CROSS} from './09b8-farm-hybrids.js';
import {clock, iconSize, itemOf} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {BONUS} from './12h-bonus.js';
// ===== THE SEED STALL (on the Farm, see CFG.farm.stall) =====
// The only place seeds come from (golden seeds: from raids). Every seed is sold for gold, crops in season cheaper;
// hybrids once you've grown one (see CROSS).
// Tap a seed to have it in hand (the seed tool), or buy some with the buttons beside it. Each day has a special:
// one seed at a discount, or now and then a few Heirloom seeds (a big harvest of a crop in season).
// With "Buy as you plant" on, planting something you have no seeds of buys them here, one at a time (your own
// planting, Replant and the Farm Workers').
// Saved: S.farm.pick (the seed in hand), S.farm.autoBuy (false: off), S.farm.special = {day, left}.
export const STALL = {
  C: () => CFG.farm.stall,
  data: () => (S.farm ||= {plots: {}}),
  sells: id => CROSS.seeds().some(s => s.id === id),
  plain: () => CFG.seeds.filter(s => !itemOf(s.crop).mix),      // (all but the hybrids')
  list: s => s.value * CFG.farm.stall.price * (s.tree ? CFG.farm.tree.price : 1),   // (a seed's usual price, out of season)
  autoBuy(){ return this.data().autoBuy !== false; },
  day(){ const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); },
  // Today's special: {id, price, left}.
  special(){
    const C = this.C(), day = this.day(), D = this.data(), heirloom = day % C.heirloom.every === 0;
    const id = heirloom ? 'heirloomSeed' : this.plain()[day * 5 % this.plain().length].id;
    if(D.special?.day !== day) D.special = {day, left: heirloom ? C.heirloom.left : C.specialLeft};
    return {id, left: D.special.left, price: heirloom ? C.heirloom.price : this.floor(id, this.list(itemOf(id)) * C.special)};
  },
  // (never less than it sells for, so buying to sell on gives nothing)
  floor: (id, price) => Math.max(Math.ceil(price), Math.ceil(itemOf(id).value * BONUS.mult('sell'))),
  usual(id){ const s = itemOf(id); return this.floor(id, this.list(s) * (FARMING.inSeason(s.crop) ? this.C().inSeason : 1)); },
  // What n of a seed cost now: today's special first, as many as are left (Infinity: not that many for sale).
  cost(id, n = 1){
    const T = this.special(), cheap = T.id === id ? Math.min(n, T.left) : 0;
    if(!this.sells(id)) return cheap === n ? n * T.price : Infinity;
    return cheap * Math.min(T.price, this.usual(id)) + (n - cheap) * this.usual(id);
  },
  // Buy n (quiet: the caller draws and saves). True if it worked.
  buy(id, n = 1, quiet){
    const cost = this.cost(id, n), T = this.special();
    if(!(cost <= S.gold)) return false;
    S.gold -= cost; gain(id, n);
    if(T.id === id) this.data().special.left -= Math.min(n, T.left);
    if(!quiet){ drawCounters(); renderInventory(); save(); buzz(15); FARMING.drawBar(); this.open(); }
    return true;
  },
  // Can this seed be planted now: you have one, or it can be bought as you plant.
  has(id){ return S.inv[id] > 0 || (this.autoBuy() && this.sells(id) && this.cost(id) <= S.gold); },
  // Take one to plant (bought if need be). True if there was one.
  take(id){
    if(!(S.inv[id] > 0) && !(this.has(id) && this.buy(id, 1, true))) return false;
    S.inv[id]--; return true;
  },
  pick(id){ this.data().pick = id; FARMING.setTool('seed'); SLOTPOP.close(); save(); },
  toggleAuto(){ this.data().autoBuy = !this.autoBuy(); save(); this.open(); },

  open(){
    const T = this.special(), cur = this.data().pick, scroll = SLOTPOP.el?.querySelector('.stall')?.scrollTop || 0;
    const row = (id, special) => {
      const s = itemOf(id), pic = s.mystery ? s : itemOf(s.crop), one = this.cost(id), ten = this.cost(id, 10), have = S.inv[id] || 0;
      const about = s.tree ? `Tree, ${clock(FARMING.growMs(s) / 1000)}` : s.mystery ? `A big harvest of a crop in season, in ${clock(FARMING.growMs(s) / 1000)}` : clock(FARMING.growMs(s) / 1000) + (FARMING.inSeason(s.crop) || FARMING.season() === 'winter' ? ' · ' + FARMING.seasonNote(s.crop) : '');
      return `<div class="stallrow${id === cur ? ' on' : ''}"><button class="poprow" data-stallpick="${id}"${have || this.sells(id) ? '' : ' disabled'}><img alt="" src="${pic.icon}"${iconSize(pic, true)}><span class="rtext"><b>${esc(pic.name)}${have ? ' ×' + fmt(have) : ''}</b><small>${about}${special ? ` · <span class="good">${T.left} left</span>` : ''}</small></span></button>
        ${UI.buy('stallbuy', money(one < Infinity ? one : T.price) + GOLD(), {value: id + '|1', off: !(one <= S.gold), note: '×1'})}${this.sells(id) ? UI.buy('stallbuy', money(ten) + GOLD(), {value: id + '|10', off: !(ten <= S.gold), note: '×10'}) : ''}</div>`;
    };
    const golden = S.inv.goldenSeed > 0 ? `<div class="stallrow${cur === 'goldenSeed' ? ' on' : ''}"><button class="poprow" data-stallpick="goldenSeed"><img alt="" src="${itemOf('goldenSeed').icon}"${iconSize(itemOf('goldenSeed'), true)}><span class="rtext"><b>Golden seed ×${fmt(S.inv.goldenSeed)}</b><small>A crop in season, all Prime</small></span></button></div>` : '';
    const seeds = CROSS.seeds().sort((a, b) => FARMING.inSeason(b.crop) - FARMING.inSeason(a.crop));
    SLOTPOP.custom($('farmStall'), 'Seed stall', `<div class="poplist popin stall">
      <p class="sockinfo">Tap a seed to plant it.</p>
      <p class="lhead">Today's special</p>${T.left > 0 || S.inv[T.id] > 0 ? row(T.id, true) : '<div class="stub">Sold out. A new one comes tomorrow.</div>'}
      <p class="lhead">Seeds</p>${golden}${T.id !== 'heirloomSeed' && S.inv.heirloomSeed > 0 ? row('heirloomSeed') : ''}${seeds.map(s => row(s.id)).join('')}
      ${UI.buy('stallauto', `Buy as you plant: ${this.autoBuy() ? 'on' : 'off'}`, {wide: true, note: 'Also for Replant and Farm Workers'})}</div>`);
    SLOTPOP.el.querySelector('.stall').scrollTop = scroll;
  },
};
