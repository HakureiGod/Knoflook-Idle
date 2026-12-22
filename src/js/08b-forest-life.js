import {CFG} from './00-settings.js';
import {$, S, esc, gain, money, owned, randomInt, save, setText} from './01-basics.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {FOREST} from './08-forest.js';
import {FWORLD} from './08d-forest-world.js';
import {itemOf} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {WORKERINFO} from './12-workers.js';
import {CREW} from './12a-crew.js';
import {WTRAITS} from './12a2-traits.js';
import {CREWWIN} from './12g-crew-window.js';
import {OFFLINE, SKILLS} from './13-skills-offline.js';
import {MSG} from './13a-messages.js';
// ===== THE FOREST: FOOD, LOG CAPS, AXES WEARING OUT, FINDS AND REGIONS (CFG.forestLife) =====
// What keeps the forest from running by itself forever: each kind of log piles up to its cap (then those trees
// are left standing), axes wear out, and forest Workers need food. The Region picker is top left.

// ---- Log caps ----
export const YARD = {
  logs: () => CFG.wood.filter(l => l.id !== 'rock'),
  // How many of a kind of log you can have: the base cap, plus the Log piles upgrade, times the camp's Storage.
  cap(id){ const up = CFG.woodUpgrades.find(m => m.logCap); return Math.round((CFG.forestLife.logs.cap + (up ? owned(up.id) * up.logCap.perLevel : 0)) * FWORLD.storeMult()); },
  full(id){ return (S.inv[id] || 0) >= this.cap(id); },
  // Every kind of log that can grow in this region is full: nothing to chop.
  allFull(){ return REGION.kinds().every(k => this.full(k.log)); },
  // Gaining logs in the forest: only up to the cap (the rest is lost).
  add(id, n){ const room = Math.max(0, this.cap(id) - (S.inv[id] || 0)), k = Math.min(n, room); if(k > 0) gain(id, k); return k; },
};

// ---- Regions ----
export const REGION = {
  list: () => CFG.forestLife.regions,
  current(){ return this.list().find(r => r.id === S.forestRegion && SKILLS.level('woodcutting') >= r.level && FWORLD.regionOpen(r)) || this.list()[0]; },
  open(r){ return SKILLS.level('woodcutting') >= r.level && FWORLD.regionOpen(r); },   // (its level reached, and the boss before it beaten)
  // The kinds of tree that can grow here (those your level has reached), with how likely each is.
  kinds(){ const R = this.current(), open = CFG.trees.filter(t => R.trees[t.id] && SKILLS.level('woodcutting') >= t.level); return open.length ? open : [CFG.trees[0]]; },
  pickKind(){
    const R = this.current(), open = CFG.trees.filter(t => R.trees[t.id] && SKILLS.level('woodcutting') >= t.level);
    if(!open.length) return CFG.trees[0].id;
    let w = Math.random() * open.reduce((n, t) => n + R.trees[t.id], 0);
    return (open.find(t => (w -= R.trees[t.id]) < 0) || open[0]).id;
  },
  pick(anchor){
    const lv = SKILLS.level('woodcutting'), cur = this.current().id;
    SLOTPOP.custom(anchor, 'Forest region', `<div class="poplist popin">${this.list().map(r => {
      const trees = Object.keys(r.trees).map(id => CFG.trees.find(t => t.id === id)?.name).join(', ');
      const L = this.list(), prev = L[L.indexOf(r) - 1], boss = prev && FWORLD.bossOf(prev.id);
      const why = !FWORLD.regionOpen(r) ? `Beat the ${boss?.name || 'boss'} in ${prev.name}` : lv < r.level ? 'Woodcutting ' + r.level : trees;
      return `<button class="poprow${r.id === cur ? ' on' : ''}" data-region="${r.id}"${this.open(r) ? '' : ' disabled'}><span class="rtext"><b>${esc(r.name)}</b><small>${esc(why)}</small></span></button>`; }).join('')}</div>`);
  },
  go(id){
    const r = this.list().find(x => x.id === id);
    SLOTPOP.close();
    if(!r || !this.open(r) || S.forestRegion === id || FWORLD.fight) return;
    S.forestRegion = id; save();
    FOREST.forage = [];
    FOREST.newArea();                                        // (a new field, everyone in it)
    this.label();
  },
  label(){ setText($('regionName'), this.current().name); },
};

// ---- Condition (forest Workers): one bar for tiredness and axe wear ----
export const STAMINA = {
  C: () => CFG.forestLife.stamina,
  of(i){ const r = WORKERINFO.rec(i, 'forest'); return r.stamina ?? this.C().max; },
  foods: () => [...CFG.cooking, ...CFG.crops].filter(f => S.inv[f.id] > 0).sort((a, b) => a.value - b.value),
  gives: f => Math.round(10 + f.value * 0.5),
  meals(){ return [...CFG.cooking, ...CFG.crops].reduce((n, f) => n + (S.inv[f.id] || 0), 0); },
  // A second of chopping by forest Worker i: their condition goes down (and their axe wears with it); under
  // eatBelow they eat (the cheapest first). How fast they work now: 1, or "tired" with none left.
  use(i, dt){
    const C = this.C(), r = WORKERINFO.rec(i, 'forest');
    const was = r.stamina ?? C.max;
    r.stamina = Math.max(0, was - C.drain * dt);
    this.drained = (this.drained || 0) + (was - r.stamina);   // (counted, for the time away: see OFFLINE)
    this.wear(i, C.drain * dt);
    while(r.stamina < C.eatBelow){ const f = this.foods()[0]; if(!f) break; S.inv[f.id]--; r.stamina = Math.min(C.max, r.stamina + this.gives(f)); this.ate = true; }
    return r.stamina > 0 ? 1 : C.tired;
  },
  // Condition used by forest Worker i (n points): their axe wears that much (one tree's wear every wearEvery).
  wear(i, n){
    const ax = WORKERINFO.forestAxe(i), r = WORKERINFO.rec(i, 'forest'); if(!ax) return;
    r.worn = (r.worn || 0) + n * (ax.chop || 1);
    while(r.worn >= this.C().wearEvery && WORKERINFO.forestAxe(i)){ r.worn -= this.C().wearEvery; AXEWEAR.wear(i); }
  },
  html(i){ const C = this.C(), s = Math.round(this.of(i));
    return `<p class="wprof">Condition ${s}/${C.max}${s <= 0 ? ' (tired!)' : ''}</p><span class="cbar stambar"><i style="width:${s / C.max * 100}%"></i></span>`; },
};

// ---- Axes wearing out ----
export const AXEWEAR = {
  // One tree's wear on forest Worker i's axe (it comes from their condition: see STAMINA). Worn out: that axe is
  // gone from the Inventory (another of the same kind, if you have one spare, takes its place).
  wear(who){
    const ax = WORKERINFO.forestAxe(who), r = WORKERINFO.rec(who, 'forest'); if(!ax) return;
    if((r.axeWear = (r.axeWear || 0) + WTRAITS.mult(r, 'axeWear')) >= ax.lasts){ S.inv[ax.id] = Math.max(0, (S.inv[ax.id] || 0) - 1); r.axeWear = 0; this.broke(`${WORKERINFO.name('forest', who)}'s ${ax.name.toLowerCase()}`); }
  },
  broke(what){ if(!OFFLINE.quiet) MSG.tip(`${what} broke!`, 'Make or equip another axe'); },
  left(who){ const ax = WORKERINFO.forestAxe(who); return ax ? Math.ceil(ax.lasts - (WORKERINFO.rec(who, 'forest').axeWear || 0)) : 0; },   // (traits wear in parts: Clumsy, Lumberjack)
};

// ---- Finds on the forest floor ----
export const FORAGE = {
  next: 5,
  step(dt){
    const F = CFG.forestLife.forage, list = FOREST.forage ||= [];
    for(const f of list) f.t += dt;
    if(OFFLINE.quiet || !FOREST.open()) return;               // (they only turn up while you're looking)
    if((this.next -= dt) > 0 || list.length >= F.max) return;
    this.next = (F.every[0] + Math.random() * (F.every[1] - F.every[0])) * FWORLD.forageMult();   // (faster in the rain; see FWORLD)
    const kinds = FWORLD.forageKinds(REGION.current().forage), spot = FOREST.randomDry(FOREST.focusSpot(), 6 * 16);
    if(spot) list.push({x: spot.x, y: spot.y, item: kinds[randomInt(kinds.length)], t: 0});
  },
  // A find tapped (see FOREST.tap): picked up.
  take(f){
    FOREST.forage = (FOREST.forage || []).filter(o => o !== f);
    gain(f.item, 1); save(); renderInventory();
    FOREST.popAt(f.x, f.y, itemOf(f.item));
  },
};

// The food count (bottom left: cooked food and crops, what forest Workers eat), and the region's name.
export function forestHud(){
  if(!FOREST.open() || !$('forestFood')) return;
  setText($('forestFood').lastChild, money(STAMINA.meals()));
  $('forestFood').classList.toggle('none', !STAMINA.meals() && owned('woodWorker') > 0);
  REGION.label();
  const crew = $('forestCrew'); if(crew) setText(crew.lastChild, `${CREW.count('forest')}/${CREWWIN.cap('forest')}`);   // (the crew button: Workers here / room)
}
