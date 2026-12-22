import {CFG} from './00-settings.js';
import {ROSTER, S, esc, fmt, owned, save} from './01-basics.js';
import {buzz} from './02-mine.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {UI} from './07a-ui-kit.js';
import {POND} from './08c-pond.js';
import {FARM} from './09-pond-tools-equipment.js';
import {FARMING} from './09b-farm.js';
import {STALL} from './09b2-farm-stall.js';
import {CROSS} from './09b8-farm-hybrids.js';
import {WOLF} from './09c2-farm-wolves.js';
import {clock, iconSize, itemOf} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {HEALTH} from './12d-health-layers-goals-collection.js';
import {RANCH} from './12e-finds-places.js';
import {CREWWIN} from './12g-crew-window.js';
import {AWAY} from './12j-away-daily-ascension.js';
import {OFFLINE, SKILLS} from './13-skills-offline.js';
import {MSG} from './13a-messages.js';
import {render} from './14-ui-loop.js';
// ===== JOBCREW: Workers on the Farm and on the boats =====
// Workers are moved here from the mine (their window in the Workers screen, Manage). Each has a food meter (w.food)
// that runs down while they're here; with it empty they stop. Fed with cooked food (Feed, in their
// window), or from the pantry you fill for them.
// - Farm Workers: one job every few seconds: plant the crop you picked for a field (the Farm tab of the Workers
//   screen) in an empty plot (bought at the seed stall as they go, see STALL), water a growing one; from a Farming level on they
//   harvest ripe plots too.
// - Fishing Workers: each one crews a boat you've bought; a boat with nobody fed in it stays moored (POND.crew).
// (Settings: CFG.jobCrew.)
export const JOBCREW = {
  jobs: ['farm', 'fish'],
  C: () => CFG.jobCrew,
  max(){ return this.C().food.max; },
  food(w){ return Math.max(0, Math.min(this.max(), w?.food || 0)); },
  fed(w){ return this.food(w) > 0; },
  // How many fit: the Farm's (more at some Farming levels); on the boats, one a boat (the most bought at any water).
  cap(job){
    if(job === 'farm'){ const F = this.C().farm; return F.cap + F.capLevels.filter(l => SKILLS.level('farming') >= l).length; }
    return Math.max(0, ...CFG.fishing.waters.map(x => owned(POND.crewId(x.id))));
  },
  fedCount(job){ return ROSTER.list(job).filter(w => this.fed(w)).length; },
  canFeed(w){ return this.food(w) < this.max() && HEALTH.hasFood(); },
  // Feed a Worker cooked food (smallest first) until their meter's full.
  feed(w){
    const per = this.C().food.perHeal, max = this.max();
    let f = this.food(w), ate = 0;
    for(const [id, n] of HEALTH.foods()) while(S.inv[id] > 0 && f < max){ S.inv[id]--; f += n * per; ate++; }
    if(!ate) return MSG.tip(f >= max ? 'Not hungry' : 'No cooked food', f >= max ? '' : 'Cook fish or meat to feed them', {icon: 'cookedFish'});
    w.food = Math.min(max, f);
    renderInventory(); save(); render();
  },
  feedAll(job){ const foodless = !HEALTH.hasFood(); for(const w of ROSTER.list(job)) if(this.food(w) < this.max() && HEALTH.hasFood()) this.feed(w); if(foodless) MSG.tip('No cooked food', 'Cook fish or meat to feed them', {icon: 'cookedFish'}); CREWWIN.refresh(); },
  foodHtml(w){
    const f = this.food(w), m = this.max();
    return `<p class="wbarline">Food ${Math.ceil(f)}/${m}${f > 0 ? '' : ' <span class="bad">hungry</span>'}</p><span class="cbar wfood"><i style="width:${f / m * 100}%"></i></span>`;
  },
  doing(w){
    if(!this.fed(w)) return 'Hungry: not working';
    return w.job === 'farm' ? (w.last || 'Looking after the crops') : 'Out on a boat';
  },

  // ---- The pantry: cooked food put by for the Farm and Fishing Workers ----
  // Counted in food points (S.farm.pantry, at most food.pantry). A Worker whose meter runs out fills it from there.
  data: () => (S.farm ||= {plots: {}}),
  pantry(){ return S.farm?.pantry || 0; },
  // Put cooked food in: up to n of one kind (id), or (no id) the cheapest first until it's full.
  stock(id, n = 10){
    const D = this.data(), F = this.C().food; let put = 0;
    for(const [food, heal] of HEALTH.foods()){
      if(id && food !== id) continue;
      for(let k = 0; S.inv[food] > 0 && this.pantry() < F.pantry && (!id || k < n); k++){ S.inv[food]--; D.pantry = Math.min(F.pantry, this.pantry() + heal * F.perHeal); put++; }
    }
    if(put){ renderInventory(); save(); buzz(15); }
    CREWWIN.refresh();
  },
  eat(w){ const D = S.farm, n = Math.min(this.max(), this.pantry()); if(n > 0){ D.pantry -= n; w.food = n; } },

  // ---- What the Farm Workers plant: a seed for each field (S.farm.fields), or one for them all (S.farm.seed: older saves) ----
  seed(k){ return S.farm?.fields?.[k] ?? S.farm?.seed ?? null; },   // ('': nothing there, you plant it yourself)
  setSeed(id, k){
    const D = this.data();
    if(k == null){ D.seed = id || null; delete D.fields; } else (D.fields ||= {})[k] = id || '';
    save(); CREWWIN.refresh();
  },
  pickSeed(anchor, k){
    const cur = this.seed(k), rows = CROSS.seeds().sort((a, b) => FARMING.inSeason(b.crop) - FARMING.inSeason(a.crop));
    SLOTPOP.custom(anchor, `Field ${+k + 1}`, `<div class="poplist popin"><button class="poprow${cur ? '' : ' on'}" data-jcseed="${k}|"><span class="rtext"><b>Nothing</b><small>You plant this field yourself</small></span></button>${rows.map(s => { const c = itemOf(s.crop);
      return `<button class="poprow${cur === s.id ? ' on' : ''}" data-jcseed="${k}|${s.id}"><img alt="" src="${c.icon}"${iconSize(c, true)}><span class="rtext"><b>${esc(c.name)}${S.inv[s.id] ? ' ×' + fmt(S.inv[s.id]) : ''}</b><small>${clock(FARMING.growMs(s) / 1000)} · ${FARMING.seasonNote(s.crop)}</small></span></button>`; }).join('')}</div>`);
  },
  does(what){ const on = S.farm?.does?.[what]; return what === 'watch' ? on === true : on !== false; },   // (manure, pens: on unless turned off; the night watch: off)
  toggle(what){ (this.data().does ||= {})[what] = !this.does(what); save(); CREWWIN.refresh(); },
  canHarvest(){ return SKILLS.level('farming') >= this.C().farm.harvestLevel; },
  // The pantry: how full it is, and buttons to fill it (first: a button before Stock up). The forest's Pantry window shows it too.
  pantryHtml(first = ''){
    const F = this.C().food, full = this.pantry() >= F.pantry;
    return `<div class="wbtns crewtools">${first}${UI.buy('jcpantry', 'Stock up', {value: '', off: full || !HEALTH.hasFood()})}</div>
      <p class="wbarline">Pantry ${fmt(Math.floor(this.pantry()))}/${fmt(F.pantry)}</p><span class="cbar offbar pantrybar"><i style="width:${this.pantry() / F.pantry * 100}%"></i></span>
      <div class="wbtns jcseeds">${HEALTH.foods().map(([id]) => { const it = itemOf(id); return `<button class="buy" data-jcpantry="${id}"${full ? ' disabled' : ''} aria-label="Put 10 ${esc(it.name)} in the pantry"><img alt="" src="${it.icon}"${iconSize(it, true)}><small>×${fmt(S.inv[id])}</small></button>`; }).join('')}</div>
      <p class="sockinfo"><small>Tap a food to put 10 in.</small></p>`;
  },
  // The top of the Workers screen's Farm or Fishing tab: what they need, the pantry, and (Farm) a crop for each field.
  tabHtml(job){
    const feed = this.pantryHtml(UI.buy('jcfeedall', 'Feed all', {value: job, off: !ROSTER.list(job).length || !HEALTH.hasFood()}))
      + `<p class="sockinfo"><small>Hungry Workers here eat from the pantry. A full Worker lasts ${Math.round(this.C().food.max / this.C().food.perMinute)} minutes.</small></p>`;
    if(job === 'fish') return `${feed}<p class="sockinfo"><small>Each fed Worker here crews one of the boats you've bought. Fed: ${this.fedCount('fish')}.</small></p>`;
    FARMING.layout();
    const fields = FARMING.areas.filter(a => !a.pen && FARMING.areaOpen(a.k)).map(a => { const s = itemOf(this.seed(a.k)), c = s && itemOf(s.crop);
      return `<button class="buy" data-jcfield="${a.k}"><span>Field ${a.k + 1}</span><small>${c ? `<img alt="" src="${c.icon}"${iconSize(c, true)}> ${esc(c.name)}` : 'Nothing'}</small></button>`; }).join('');
    return `${feed}<p class="lhead">What they plant</p><div class="wbtns jcfields">${fields}</div>
      <p class="lhead">They also</p><div class="wbtns jcfields">${UI.buy('jcdoes', 'Use manure', {value: 'manure', note: this.does('manure') ? 'on' : 'off'})}${UI.buy('jcdoes', 'Empty pens', {value: 'pens', note: this.does('pens') ? 'on' : 'off'})}${UI.buy('jcdoes', 'Night watch', {value: 'watch', note: this.does('watch') ? 'on: one guards the pens' : 'off'})}</div>
      <p class="sockinfo"><small>They water${this.canHarvest() ? ' and harvest' : `, and harvest from Farming Lv ${this.C().farm.harvestLevel}`}. While you're away they go on slower (a job a minute each), for up to ${AWAY.maxHours()} hours.</small></p>`;
  },

  // ---- Every frame (wherever you are) ----
  tick(dt){
    this.catchUp();
    const per = this.C().food.perMinute / 60 * dt;
    for(const job of this.jobs) for(const w of ROSTER.list(job)){
      if(this.fed(w)) w.food = Math.max(0, this.food(w) - per);
      if(!this.fed(w)) this.eat(w);
    }
    if(!S.shop.farm) return;
    const every = this.C().farm.every, seen = FARM.open(), list = ROSTER.list('farm'), guard = WOLF.guard();
    if(!seen) this.walks.clear(); else for(const id of this.walks.keys()) if(!list.some(w => w.id === id)) this.walks.delete(id);
    list.forEach((w, k) => {
      const W = seen ? this.walk(w, k) : null;
      if(!this.fed(w)){ if(W) W.job = null; return; }
      if(w === guard){ w.last = 'On watch for wolves'; if(W) WOLF.patrol(W, dt); return; }
      w.farmT = (w.farmT ?? k * 0.7) - dt;
      if(W?.job){                                            // (on the Farm you see them walk there first, and do it)
        if(!this.step(W, dt)) return;
        const did = this.perform(W.job); W.job = null; if(did) w.last = did;
        return;
      }
      if(w.farmT > 0) return;
      w.farmT = every;
      const job = this.pick(W);
      if(W) W.job = job; else if(job) w.last = this.perform(job) || w.last;
    });
  },
  // The next job on the Farm: plant (so a harvested plot is sown again at once), harvest, water, manure, or the pens (from: a Worker walking about: the nearest of
  // its kind, and none that someone else is on their way to). The plot that has been ripe longest goes first, so a quick crop
  // doesn't keep them from the other fields. null: nothing to do.
  pick(from){
    FARMING.layout();
    const plots = FARMING.plots(), taken = new Set([...this.walks.values()].map(W => W.job?.id)), keys = [];
    for(const a of FARMING.areas) if(!a.pen && FARMING.areaOpen(a.k)) for(let j = 0; j < CFG.farm.rows; j++) for(let i = 0; i < CFG.farm.cols; i++){
      const key = `${a.k}:${i}:${j}`; if(!taken.has(key)) keys.push({id: key, key, a, i, j, ...FARMING.plotAt(a, i, j), st: FARMING.state(key)});
    }
    if(from) keys.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
    const job = (kind, h) => h && {...h, kind};
    return job('plant', keys.find(h => h.st === 'empty' && this.seed(h.a.k) && STALL.has(this.seed(h.a.k))))
      || (this.canHarvest() && job('harvest', keys.filter(h => h.st === 'ready').sort((a, b) => plots[a.key].end - plots[b.key].end)[0]))
      || job('water', keys.find(h => h.st === 'growing' && !plots[h.key].water))
      || (this.does('manure') && S.inv.manure > 0 && job('manure', keys.find(h => h.st === 'growing' && !plots[h.key].manure)))
      || (this.does('pens') && RANCH.owned() && job('pen', FARMING.areas.filter(a => a.pen && !taken.has(a.pen) && RANCH.worthCollecting(a.pen)).map(a => ({id: a.pen, pen: a.pen, x: a.tx * 16 + 60, y: a.ty * 16 + 30}))[0]))
      || null;
  },
  // Do it, if it still needs doing. Returns what was done ('': nothing).
  perform(job){
    const st = job.key && FARMING.state(job.key), p = job.key && FARMING.plots()[job.key];
    if(job.kind === 'harvest' && st === 'ready'){ FARMING.autoHarvest(job); return 'Harvesting'; }
    if(job.kind === 'plant' && st === 'empty') return FARMING.plantAt(job.key, this.seed(job.a.k)) ? 'Planting' : '';
    if(job.kind === 'water' && st === 'growing' && !p.water){ FARMING.water(job.key); FARMING.splash(job, '#7cc8ff'); return 'Watering'; }
    if(job.kind === 'manure' && st === 'growing') return FARMING.manure(job) ? 'Adding manure' : '';
    if(job.kind === 'pen' && RANCH.take(job.pen)){ FARMING.changed(); return 'Collecting from the pens'; }
    return '';
  },
  farmJob(){ const job = this.pick(); return job ? this.perform(job) : ''; },

  // ---- Walking about on the Farm (only while you watch; not saved) ----
  walks: new Map(),                                          // (a Worker's id: {x, y, job, t (at work)})
  walk(w, k){
    if(!this.walks.has(w.id)){ const a = FARMING.areas?.find(r => r.pen); this.walks.set(w.id, {x: FARMING.w / 2 - 40 + k * 26, y: a ? a.ty * 16 - 24 : 60, job: null, t: 0}); }
    return this.walks.get(w.id);
  },
  // One frame on the way to their job (they stand just beside the plot). True once they've got there and done it.
  step(W, dt){
    const F = this.C().farm, tx = W.job.x - 5, ty = W.job.y + 14, dx = tx - W.x, dy = ty - W.y, d = Math.hypot(dx, dy), go = F.walk * dt;
    W.moving = d > go;
    if(W.moving){ W.x += dx / d * go; W.y += dy / d * go; W.t = 0; return false; }
    W.x = tx; W.y = ty; W.t += dt;
    return W.t >= F.work;
  },

  // ---- Time away ----
  // S.farm.workAt: when the Farm Workers last worked. After a gap (the game closed, or its tab hidden) they catch up,
  // by the clock like the crops and pens: each fed one a job every away seconds, for as long as the time-away limit
  // (AWAY.maxHours), eating from the pantry. Straight to your Inventory. (Before the pens' own time passes: see AREAS.)
  catchUp(){
    if(!S.shop.farm || this.busy) return;
    const D = this.data(), now = Date.now(), from = D.workAt ?? now; D.workAt = now;
    if(now - from < CFG.offline.minSeconds * 1000) return;
    const list = ROSTER.list('farm'); if(!list.some(w => this.fed(w)) && !(list.length && this.pantry() > 0)) return;
    const every = this.C().farm.away * 1000, until = Math.min(now, from + AWAY.maxHours() * 3600000), per = this.C().food.perMinute * every / 60000, done = {}, quiet = OFFLINE.quiet;
    this.busy = OFFLINE.quiet = true; this.walks.clear();
    try{
      for(let t = from + every; t <= until; t += every){
        FARMING.at = t; if(RANCH.owned()) RANCH.update(t);
        for(const w of list){
          if(this.fed(w)) w.food = Math.max(0, this.food(w) - per);
          if(!this.fed(w)) this.eat(w);
          if(!this.fed(w)) continue;
          const did = this.farmJob(); if(did){ done[did] = (done[did] || 0) + 1; w.last = did; }
        }
      }
    } finally { FARMING.at = null; OFFLINE.quiet = quiet; this.busy = false; }
    if(!Object.keys(done).length) return;
    D.report = (D.report || 0) + (done.Harvesting || 0);
    FARMING.changed(); if(FARM.open()) FARMING.report();
  },
  // A crop ready to pick (the Surface button's red blip).
  cropReady(){ return !!S.shop.farm && Object.keys(S.farm?.plots || {}).some(k => FARMING.state(k) === 'ready'); },
};
