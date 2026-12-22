import {CFG, SPRITES} from './00-settings.js';
import {$, S, esc, fmt, gain, save, setText} from './01-basics.js';
import {BOSS} from './03-boss.js';
import {INVUI, renderInventory, screenBody} from './06-upgrades-inventory-shop.js';
import {SCREEN, WIN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {clock, iconSize, itemOf, make} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {SOCKET} from './12-sockets.js';
import {WORKERINFO} from './12-workers.js';
import {CREW} from './12a-crew.js';
import {HEALTH} from './12d-health-layers-goals-collection.js';
import {BONUS} from './12h-bonus.js';
import {CRAFTERS, OFFLINE, SKILLS} from './13-skills-offline.js';
import {SHEET} from './14-ui-loop.js';
// ===== THE WORKSHOP'S STATIONS =====
// The Furnace, Anvil, Cooking, Crafting, Sawmill and Herbalist (made in CRAFTERS, 13-skills-offline.js): their rules
// and their screen. A slot's little window is SLOTPOP (11-bombs-crafting.js).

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
      who.step(at, rec => { const key = who.station + ':' + rec.id, m = made.get(key); m ? m.n++ : made.set(key, {c: who, rec, n: 1}); });
      this.wake(on, at);
      changed = true;
    }
    for(const c of fires) c.burn(now);
    if(this.wake(on, now)) changed = true;
    for(const {c, rec, n} of made.values()){ MADE.add(rec, c.station, n); SKILLS.add(c.skill, rec.xp * n); }   // (a little "+1" window, and its xp)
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
    ...o,
    recipe(id){ return o.recipes().find(b => b.id === id); },
    inputOf: recipe => recipe.input || recipe.ore,           // the furnace's recipes call it "ore"
    // Everything a recipe takes, as {item: how many} (most take one thing; Crafting can take several). Bars also
    // burn some coal (their "coal").
    // (Short of coal with charcoal to spare: one charcoal for every two coal instead.)
    needs(rec){
      const base = rec.inputs || {[this.inputOf(rec)]: rec.cost};
      if(!rec.coal) return base;
      const coal = (base.coal || 0) + rec.coal;
      if((S.inv.coal || 0) < coal && (S.inv.charcoal || 0) >= Math.ceil(rec.coal / 2)) return {...base, charcoal: Math.ceil(rec.coal / 2)};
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
    // the speed of the Worker running it.
    ms(rec){ return Math.round(rec.seconds * 1000 / (1 + CREW.speed(this.operator()) + (o.station === 'furnace' ? BONUS.of('bars') / 100 : 0))); },   // (o.prof: a station with its own proficiency, like the Sawmill)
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
    // Put up to n fuel items on the fire.
    addFuel(n){
      const F = o.fuel(), k = Math.min(n, S.inv[F.item] || 0);
      if(k <= 0) return;
      this.burn(Date.now());
      S.inv[F.item] -= k;
      S.cookFuel += k * F.secondsEach;
      renderInventory(); save(); this.render();
    },

    // Start one in this slot (or the first free one), if there's enough of the input.
    start(id, slot = -1){
      const rec = this.recipe(id);
      if(!this.operator()){ BOSS.note('Needs a worker', ''); return; }
      if(!rec || this.running().length >= o.slots() || this.canMake(rec) < 1) return;
      if(!(slot >= 0 && slot < o.slots()) || this.at(slot)) slot = this.freeSlot();
      if(o.fuel) this.burn(Date.now());
      const now = this.now();
      this.running().push({id, slot, start: now, end: now + this.ms(rec), repeat: false, used: this.use(rec)});
      renderInventory(); save(); this.render();
    },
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
      if(o.fuel && S.cookFuel <= 0){ const F = this.autoFuel(); if(F){ S.inv[F.item]--; S.cookFuel += F.secondsEach; } }
      const now = o.fuel ? S.cookClock : real;
      for(const job of this.running()){
        if(job.waiting || job.end > now + 0.5) continue;     // (half a millisecond: Cooking's clock is worked out in fractions)
        const rec = this.recipe(job.id);
        gain(rec.gives || rec.id);                           // (gives: a recipe that makes something else, e.g. charcoal)
        count(rec);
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

    // The station's screen: its skill, then the slots as squares in a row (what's being made, with a small
    // progress bar under each), the picked recipe (if any) and the Recipes button. Cooking has one more square,
    // above the middle one, for the fire: tap it to put a log on, with Auto fuel under it. Tap a slot: a little window opens under it
    // (SLOTPOP): what to make (empty), or what it's making with Repeat (busy; a yellow outline while it repeats).
    html(){
      const slots = [...Array(o.slots()).keys()].map(i => `
        <div class="cslotwrap"><button class="cslot" id="${o.station}-slot-${i}" data-cslot="${o.station}:${i}" aria-label="Slot ${i + 1}" style="background-image:url(${SPRITES.equipButton})"><img alt="" hidden></button>
        <div class="cbar"><i></i></div></div>`).join('');
      const fuelItem = o.fuel && itemOf(o.fuel().item);
      const fire = o.fuel ? `
        <div class="cfire"><div class="cslotwrap"><button class="cslot" data-fuel="${o.station}:1" aria-label="Add a ${esc(fuelItem.name.toLowerCase())}" style="background-image:url(${SPRITES.equipButton})">
          <img alt="" src="${fuelItem.icon}"${iconSize(fuelItem)}></button>
        <div class="cbar fire"><i id="${o.station}-firebar"></i></div><small id="${o.station}-fire"></small></div></div>
        <div class="cauto">${UI.buy('fireauto', 'Auto fuel', {value: o.station})}${UI.buy('fireleave', 'Leave', {value: o.station})}</div>` : '';
      const rec = this.selected && this.recipe(this.selected);
      const picked = rec ? `
        <div class="recipe">
          <img alt="" src="${rec.icon}"${iconSize(rec)}>
          <div class="rtext"><b>${esc(rec.name)}</b><small>${clock(this.ms(rec) / 1000)}</small></div>
          ${UI.buy('craft', `${esc(o.verb)}`, {value: `${o.station}:${rec.id}`, note: ''})}
        </div>` : '';
      const tabs = o.station === 'anvil' && SOCKET.open() ? SOCKET.tabs() : '';   // (the Anvil: Forge / Socket)
      if(tabs && SOCKET.tab === 'socket') return `<div class="furnace">${tabs}${SOCKET.html()}</div>`;
      return `<div class="furnace">${tabs}<div class="skillline" id="${o.station}-skill">${SKILLS.html(o.skill)}</div>
        ${fire}<div class="cslots">${slots}</div><p class="sockinfo cwait" id="${o.station}-wait" hidden></p>${this.operatorHtml()}
        ${picked}${UI.buy('recipes', 'Recipes', {value: `${o.station}`, wide: true})}</div>`;
    },

    // The button under the middle slot: who runs it (their picture, name and what they add), or a call for one.
    operatorHtml(){
      const who = this.operator(), sp = Math.round(CREW.speed(who) * 100);
      return `<button class="buy opbtn${who ? '' : ' need'}" data-oppick="${o.station}">${who ? `${WORKERINFO.icon(who.i, who.area)}<span>${esc(who.area === 'mine' ? WORKERINFO.label(who.i) : WORKERINFO.name(who.area, who.i))}</span>${sp ? `<small>+${sp}%</small>` : ''}` : '<span>Pick a worker</span>'}</button>
        ${who ? '' : '<p class="sockinfo">Needs a worker to run</p>'}`;
    },

    // A recipe picked in the Recipes list: it shows in the station's screen, ready to start.
    pick(id){
      this.selected = id;
      INVUI.for = null; INVUI.pick = null; renderInventory();
      if(SHEET.phone.matches) SHEET.setOpen(false);          // (slide the menu down so the screen shows)
      if(SCREEN.current !== o.station) SCREEN.open(o.station);
      screenBody().innerHTML = this.html(); this.render();
    },

    // Update the screen (10 times a second while it's open): progress, time left, buttons.
    render(){
      if(SCREEN.current !== o.station) return;
      const skillHtml = SKILLS.html(o.skill), skillEl = $(o.station + '-skill');
      if(skillEl && skillEl.innerHTML !== skillHtml) skillEl.innerHTML = skillHtml;   // its level and xp bar
      const now = this.now(), jobs = this.running(), waits = [], cold = o.fuel && S.cookFuel <= 0;
      if(o.fuel){                                            // the fire: how long it lasts (its bar: up to 10 logs' worth)
        const F = o.fuel(), have = S.inv[F.item] || 0;
        $(o.station + '-fire').textContent = S.cookFuel > 0 ? clock(S.cookFuel) : 'out';
        $(o.station + '-firebar').style.width = Math.min(100, S.cookFuel / (F.secondsEach * 10) * 100) + '%';
        const button = document.querySelector(`[data-fuel^="${o.station}:"]`);
        if(button){ button.disabled = have < 1; button.classList.toggle('lit', S.cookFuel > 0); }
        const A = this.auto(), auto = document.querySelector(`[data-fireauto="${o.station}"]`), leave = document.querySelector(`[data-fireleave="${o.station}"]`);
        if(auto){ setText(auto.firstChild, `Auto fuel: ${A.on ? 'on' : 'off'}`); setText(leave.firstChild, `Leave ${A.leave}`); leave.hidden = !A.on; }
      }
      for(let i = 0; i < o.slots(); i++){
        const el = $(o.station + '-slot-' + i), job = this.at(i), rec = job && this.recipe(job.id);
        if(!el) continue;
        const img = el.querySelector('img'), bar = el.parentElement.querySelector('.cbar');
        img.hidden = !rec; bar.classList.toggle('off', !rec);
        el.classList.toggle('repeat', !!job?.repeat);
        el.classList.toggle('waiting', !!job?.waiting || (!!rec && cold));
        if(!rec) continue;
        if(job.waiting){ const need = this.shortText(rec); if(need) waits.push(`${rec.name}: needs ${need}`); }
        if(img.getAttribute('src') !== rec.icon){
          img.src = rec.icon;
          img.style.width = `calc(${rec.iconW || 11}*var(--sp))`;    // (each picture at its own size)
          img.style.height = `calc(${rec.iconH || 12}*var(--sp))`;
        }
        bar.firstElementChild.style.width = job.waiting ? '0%' : Math.min(100, (now - job.start) / (job.end - job.start) * 100) + '%';
        el.title = rec.name + (job.waiting ? ' (waiting for ingredients)' : cold ? ' (needs fire)' : ' · ' + clock((job.end - now) / 1000) + ' left');
      }
      const wait = $(o.station + '-wait');                   // (under the slots: what the waiting jobs are short of)
      if(wait){ wait.hidden = !waits.length; setText(wait, [...new Set(waits)].join('\n')); }
      if(SLOTPOP.station === o.station) SLOTPOP.live();
      const full = jobs.length >= o.slots();
      for(const button of document.querySelectorAll(`[data-craft^="${o.station}:"]`)){
        const rec = this.recipe(button.dataset.craft.split(':')[1]), can = this.canMake(rec);
        // One input: "have/needed" (e.g. 250/100); several: how many you could make (e.g. "×2").
        button.lastChild.textContent = full ? 'slots full' : Object.keys(this.needs(rec)).length > 1 ? '×' + fmt(can) : fmt(S.inv[this.inputOf(rec)] || 0) + '/' + rec.cost;
        button.disabled = full || can < 1;
      }
    },
  };
}

