import {CFG} from './00-settings.js';
import {$, S, esc, fmt, gain, save} from './01-basics.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {WIN} from './07-windows.js';
import {iconSize, itemOf, make} from './10-items-pictures.js';
import {stationScreen} from './11c-station-screen.js';
import {STATIONUP} from './11e-station-upgrades.js';
import {CREW} from './12a-crew.js';
import {HEALTH} from './12d-health-layers-goals-collection.js';
import {BONUS} from './12h-bonus.js';
import {CRAFTERS, OFFLINE, SKILLS} from './13-skills-offline.js';
import {MSG} from './13a-messages.js';
// ===== THE WORKSHOP'S STATIONS =====
// The Furnace, Anvil, Cooking, Crafting, Sawmill and Herbalist (made in CRAFTERS, 13-skills-offline.js): their rules
// (their screen: 11c-station-screen.js; a slot's little window: SLOTPOP, 11-bombs-crafting.js).

// All stations move on together, by the clock: every finished thing in the order it happened, whichever station made
// it, so after hours away the Sawmill's planks were there for the Anvil when it needed them. A job that ran out of
// ingredients waits in its slot; after everything that happens, the waiting ones start again if they can (the one
// that waited longest first).
export const STATIONS = {
  update(now){
    const on = [], made = new Map();
    let changed = false;
    for(const c of Object.values(CRAFTERS)){
      if(!c.manned()){ c.hold(now); continue; }              // (nobody there, or they're resting: everything waits)
      if(S.opIdle) delete S.opIdle[c.station];
      for(const job of c.running()) if(!c.recipe(job.id)){ c.remove(job); changed = true; }   // (a recipe that's gone)
      on.push(c);
    }
    const fires = on.filter(c => c.fuel);
    for(const c of fires) S.cookLast ||= now;
    for(;;){
      let at = Infinity, who = null;
      for(const c of on){ const t = c.next(); if(t < at){ at = t; who = c; } }
      if(!(at <= now)) break;
      for(const c of fires) c.burn(at);
      who.step(at, (rec, n = 1, xp = true) => { const key = who.station + ':' + rec.id + xp, m = made.get(key); m ? m.n += n : made.set(key, {c: who, rec, n, xp}); });
      this.wake(on, at);
      changed = true;
    }
    for(const c of fires) c.burn(now);
    if(this.wake(on, now)) changed = true;
    for(const {c, rec, n, xp} of made.values()){ MADE.add(rec, c.station, n); if(xp) SKILLS.add(c.skill, rec.xp * n); }   // (a little "+1" window, and its xp; extras from the station's bonus give none)
    if(changed){ renderInventory(); save(); }
  },
  wake(on, at){
    const waiting = on.flatMap(c => c.running().filter(j => j.waiting).map(job => ({c, job})));
    let any = false;
    for(const {c, job} of waiting.sort((a, b) => a.job.since - b.job.since)) if(c.wake(job, at)) any = true;
    return any;
  },
};

// Something finished at a station (Furnace, Anvil, Cooking, Crafting, Sawmill): a little window in the bottom
// left corner with just the item's picture and "+1", for a moment. More of the same while it shows: its
// number goes up; other things stack above it.
const MADE = {
  shown: new Map(),    // item id -> {el, n, timer}
  add(item, station, n = 1){
    if(OFFLINE.quiet) return;                                // (made while away: the Welcome back window lists it)
    const key = station + ':' + item.id, title = CFG.stations.find(s => s.id === station)?.name || '';
    let t = this.shown.get(key);
    if(!t){
      t = {n: 0, el: make('div', 'row mwin made', {title: `${title}: ${item.name}`, innerHTML: `<div class="madein"><img alt="${esc(item.name)}" src="${item.icon}"${iconSize(item, true)}><span></span></div>`}, $('madeBox'))};
      this.shown.set(key, t);
      WIN.grow(t.el, true, () => {}, WIN.popMs);
    } else t.el.animate([{transform: 'scale(1.15)'}, {transform: 'scale(1)'}], {duration: 200});
    t.n += n;
    t.el.querySelector('.madein span').textContent = `+${t.n}`;
    clearTimeout(t.timer);
    t.timer = setTimeout(() => { this.shown.delete(key); WIN.unpop(t.el); }, 2500);
  },
};

// A crafting station (the Furnace, Cooking): recipes turn some of an input item into an output item over
// some time. Up to a few at once ("slots"); each can be set to repeat. o = {station, recipes, slots,
// key (where the running ones are saved in S), title, verb, activeWord}.
export function makeCrafter(o){
  return {
    ...o, ...stationScreen(o),
    name: () => CFG.stations.find(s => s.id === o.station).name,
    slots: () => o.slots() + STATIONUP.slots(o.station),    // (its own, and the ones bought: see STATIONUP)
    recipe(id){ return o.recipes().find(b => b.id === id); },
    inputOf: recipe => recipe.input || recipe.ore,           // the furnace's recipes call it "ore"
    // Everything a recipe takes, as {item: how many} (most take one thing; Crafting can take several). Bars also
    // burn some coal (their "coal").
    // (Short of coal with charcoal to spare: one charcoal for every two coal instead.)
    needs(rec){
      const base = rec.inputs || {[this.inputOf(rec)]: rec.cost};
      if(!rec.coal) return base;
      const burns = Math.round(rec.coal * (1 - STATIONUP.bonus(o.station, 'coal'))), coal = (base.coal || 0) + burns;
      if((S.inv.coal || 0) < coal && (S.inv.charcoal || 0) >= Math.ceil(burns / 2)) return {...base, charcoal: Math.ceil(burns / 2)};
      return {...base, coal};
    },
    // How many you could make with what you have.
    canMake(rec){ return Math.min(...Object.entries(this.needs(rec)).map(([id, n]) => Math.floor((S.inv[id] || 0) / n))); },
    // Take the ingredients for one (gives back what it took, so a cancelled job can return exactly that).
    use(rec){ const used = this.needs(rec); for(const [id, n] of Object.entries(used)) S.inv[id] -= n; return used; },
    // What's being made: a list of jobs {id (the recipe), slot (which slot it's in, for good), start, end, repeat,
    // more (how many more after this one), used (what this one took), waiting (short of ingredients: nothing being
    // made now, since when: since)}. (An older save's jobs have no slot yet: each gets the first free one.)
    running(){
      const jobs = Array.isArray(S[o.key]) ? S[o.key] : (S[o.key] = []);   // (a broken save: starts empty)
      for(const job of jobs) if(job.slot == null) job.slot = this.freeSlot();
      return jobs;
    },
    at(slot){ return this.running().find(j => j.slot === slot) || null; },
    freeSlot(){ const taken = S[o.key].map(j => j.slot); let k = 0; while(taken.includes(k)) k++; return k; },
    remove(job){ S[o.key] = this.running().filter(j => j !== job); },
    // Has it more to make after this one? (repeat, or "Make more")
    goesOn: job => job.repeat || job.more > 0,
    // What a recipe is short of now, as [[item, how many more]].
    short(rec){ return Object.entries(this.needs(rec)).map(([id, n]) => [id, n - (S.inv[id] || 0)]).filter(([, n]) => n > 0); },
    shortText(rec){ return this.short(rec).map(([id, n]) => `${fmt(n)} ${(itemOf(id)?.name || id).toLowerCase()}`).join(', '); },

    // The clock this station's times are on: real time, or (with fuel, i.e. Cooking) its own clock that
    // only moves on while the fire burns.
    now(){ return o.fuel ? S.cookClock : Date.now(); },
    // Who runs it (see CREW): a station needs a Worker to work at all.
    operator(){ return CREW.operator(o.station); },
    // How long one takes: the recipe's seconds, faster with Workers proficient in the station's skill and with
    // the speed of the Worker running it, and with the station's own upgrades.
    ms(rec){ return Math.round(rec.seconds * 1000 / (1 + CREW.speed(this.operator()) + STATIONUP.speed(o.station) + (o.station === 'furnace' ? BONUS.of('bars') / 100 : 0))); },   // (o.prof: a station with its own proficiency, like the Sawmill)
    // Nobody running it: everything waits (the time passing is added to every job, so none of it counts; the
    // fire doesn't burn either). Kept in the save (S.opIdle), so time away with nobody there doesn't count.
    hold(real){
      const idle = S.opIdle ||= {}, gap = real - (idle[o.station] ?? real);
      if(gap > 0 && !o.fuel) for(const j of this.running()){ j.start += gap; j.end += gap; }
      if(o.fuel) S.cookLast = real;
      idle[o.station] = real;
    },

    // ---- The fire (Cooking) ----
    // Move Cooking's clock on to the real time "real", as far as the fire lasts (it only burns while something is
    // cooking: a job waiting for ingredients doesn't burn it).
    burn(real){
      const seconds = Math.max(0, (real - (S.cookLast || real)) / 1000);
      S.cookLast = Math.max(real, S.cookLast || 0);
      if(!this.running().some(j => !j.waiting)) return;
      const lit = Math.min(seconds, S.cookFuel);
      S.cookFuel -= lit;
      if(S.cookFuel < 0.001) S.cookFuel = 0;
      S.cookClock += lit * 1000;
    },
    // Auto fuel (S.cookAuto): with the fire out and something cooking, the next charcoal or log goes on by itself,
    // as long as more than "leave" of it stay in the Inventory.
    auto(){ return S.cookAuto ||= {on: true, leave: CFG.cookAuto.leave[CFG.cookAuto.start]}; },
    autoFuel(){ const A = this.auto(); return A.on ? [CFG.charcoalFuel, CFG.cookFuel].find(F => (S.inv[F.item] || 0) > A.leave) || null : null; },
    toggleAuto(){ const A = this.auto(); A.on = !A.on; save(); this.render(); },
    nextLeave(){ const A = this.auto(), L = CFG.cookAuto.leave; A.leave = L[(L.indexOf(A.leave) + 1) % L.length]; save(); this.render(); },
    fuelSeconds: F => F.secondsEach * (STATIONUP.bonus(o.station, 'fuel') || 1),   // (how long one burns)
    // Put up to n fuel items on the fire.
    addFuel(n){
      const F = o.fuel(), k = Math.min(n, S.inv[F.item] || 0);
      if(k <= 0) return;
      this.burn(Date.now());
      S.inv[F.item] -= k;
      S.cookFuel += k * this.fuelSeconds(F);
      renderInventory(); save(); this.render();
    },

    // Start making a recipe. n: how many in all, or repeat: over and over. slot: where (or the first free one); all:
    // spread over every free slot. A slot there isn't enough for yet starts out waiting. Gives back whether it started.
    start(id, {slot = -1, n = 1, repeat = false, all = false} = {}){
      const rec = this.recipe(id);
      if(!this.operator()){ MSG.tip('Needs a worker'); return false; }
      const free = this.freeSlots();
      if(!rec || !free.length || this.canMake(rec) < 1) return false;
      const slots = this.spread(free.includes(slot) ? [slot, ...free.filter(k => k !== slot)] : free, n, repeat, all);
      if(o.fuel) this.burn(Date.now());
      const now = this.now();
      slots.forEach((k, at) => {
        const more = repeat ? 0 : Math.floor(n / slots.length) + (at < n % slots.length ? 1 : 0) - 1, job = {id, slot: k, start: now, end: now + this.ms(rec), repeat};
        if(this.canMake(rec) >= 1){ job.used = this.use(rec); if(more > 0) job.more = more; }
        else Object.assign(job, {waiting: true, since: Date.now(), more: repeat ? 0 : more + 1});
        this.running().push(job);
      });
      renderInventory(); save(); this.render();
      return true;
    },
    freeSlots(){ const taken = this.running().map(j => j.slot); return [...Array(this.slots()).keys()].filter(k => !taken.includes(k)); },
    spread: (free, n, repeat, all) => all ? free.slice(0, repeat ? free.length : Math.max(1, Math.min(free.length, n))) : free.slice(0, 1),
    // Stop the job in a slot: the one being made isn't finished, and everything it took comes back.
    cancel(slot){
      STATIONS.update(Date.now());                           // (just finished: that one still counts)
      const job = this.at(slot), rec = job && this.recipe(job.id);
      if(!job) return;
      if(!job.waiting && rec) for(const [id, n] of Object.entries(job.used || this.needs(rec))) S.inv[id] = Math.min(CFG.invCap, (S.inv[id] || 0) + n);
      this.remove(job);
      renderInventory(); save(); this.render();
    },
    toggleRepeat(slot){
      const job = this.at(slot);
      if(!job) return;
      job.repeat = !job.repeat;
      if(job.waiting && !this.goesOn(job)) this.remove(job);   // waiting and nothing more to make: gone
      save(); this.render();
    },

    // ---- How it's doing (the Workshop tab, WORKSHOP, asks this) ----
    // 'worker' (nobody runs it), 'resting' (they're hurt), 'idle' (nothing being made), 'waiting' (every job is short of
    // ingredients), 'fire' (Cooking: it's out, and no fuel goes on by itself) or 'running'.
    state(){
      if(!this.operator()) return 'worker';
      if(!this.manned()) return 'resting';
      const jobs = this.running();
      return !jobs.length ? 'idle' : jobs.every(j => j.waiting) ? 'waiting' : o.fuel && S.cookFuel <= 0 && !this.autoFuel() ? 'fire' : 'running';
    },
    // How far the job that finishes first is (0 to 1).
    progress(){
      const now = this.now(), job = this.running().filter(j => !j.waiting).sort((a, b) => a.end - b.end)[0];
      return job ? Math.max(0, Math.min(1, (now - job.start) / (job.end - job.start))) : 0;
    },

    // ---- Moving on (see STATIONS.update) ----
    // Can it work now? (Somebody runs it, and they aren't injured and resting.)
    manned(){ const op = this.operator(); return !!op && !HEALTH.injured(op.area, op.i); },
    // The real time of the next thing that happens here by itself: something finished, or fuel going on the fire.
    next(){
      let end = Infinity;
      for(const j of this.running()) if(!j.waiting && j.end < end) end = j.end;
      if(!o.fuel || end === Infinity) return end;
      const cook = Math.max(0, end - S.cookClock), lit = S.cookFuel * 1000;
      return cook <= lit ? S.cookLast + cook : this.autoFuel() ? S.cookLast + lit : Infinity;
    },
    // That moment has come: what's finished goes to the inventory (count(recipe) is told), and a job with more to make
    // waits for its next ingredients (it gets them at once if they're there: see wake).
    step(real, count){
      if(o.fuel && S.cookFuel <= 0){ const F = this.autoFuel(); if(F){ S.inv[F.item]--; S.cookFuel += this.fuelSeconds(F); } }
      const now = o.fuel ? S.cookClock : real;
      for(const job of this.running()){
        if(job.waiting || job.end > now + 0.5) continue;     // (half a millisecond: Cooking's clock is worked out in fractions)
        const rec = this.recipe(job.id);
        gain(rec.gives || rec.id);                           // (gives: a recipe that makes something else, e.g. charcoal)
        count(rec);
        // The station's own bonus: one more of it, or one of its bars back.
        if(Math.random() < STATIONUP.bonus(o.station, 'double')){ gain(rec.gives || rec.id); count(rec, 1, false); }
        const bar = Object.keys(job.used || this.needs(rec)).map(id => CFG.bars.find(b => b.id === id)).find(Boolean);
        if(bar && Math.random() < STATIONUP.bonus(o.station, 'back')){ gain(bar.id); count(bar, 1, false); }
        if(this.goesOn(job)){ job.waiting = true; job.since = real; delete job.used; } else this.remove(job);
      }
    },
    // A waiting job starts its next one, if there's enough for it now.
    wake(job, real){
      const rec = this.recipe(job.id);
      if(!this.goesOn(job) || this.canMake(rec) < 1) return false;
      job.used = this.use(rec);
      if(!job.repeat) job.more--;
      delete job.waiting; delete job.since;
      job.start = o.fuel ? S.cookClock : real; job.end = job.start + this.ms(rec);
      return true;
    },
  };
}
