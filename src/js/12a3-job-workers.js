import {CFG} from './00-settings.js';
import {ROSTER, S, esc, fmt, owned, save} from './01-basics.js';
import {BOSS} from './03-boss.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {UI} from './07a-ui-kit.js';
import {POND} from './08c-pond.js';
import {FARMING} from './09b-farm.js';
import {iconSize, itemOf} from './10-items-pictures.js';
import {HEALTH} from './12d-health-layers-goals-collection.js';
import {CREWWIN} from './12g-crew-window.js';
import {SKILLS} from './13-skills-offline.js';
import {render} from './14-ui-loop.js';
// ===== JOBCREW: Workers on the Farm and on the boats =====
// Workers are moved here from the mine (their window in the Workers screen, Manage). Each has a food meter (w.food)
// that runs down while they're here; with it empty they stop. Fed with cooked food (Feed, in their window).
// - Farm Workers: one job every few seconds: plant the seed you picked (the Farm tab of the Workers screen, or the
//   Farm's seed button) in an empty plot, clear a harvested one, water a growing one; from a Farming level on they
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
    if(!ate) return BOSS.note(f >= max ? 'Not hungry' : 'No cooked food', f >= max ? '' : 'Cook fish or meat to feed them');
    w.food = Math.min(max, f);
    renderInventory(); save(); render();
  },
  feedAll(job){ const foodless = !HEALTH.hasFood(); for(const w of ROSTER.list(job)) if(this.food(w) < this.max() && HEALTH.hasFood()) this.feed(w); if(foodless) BOSS.note('No cooked food', 'Cook fish or meat to feed them'); CREWWIN.refresh(); },
  foodHtml(w){
    const f = this.food(w), m = this.max();
    return `<p class="wbarline">Food ${Math.ceil(f)}/${m}${f > 0 ? '' : ' <span class="bad">hungry</span>'}</p><span class="cbar wfood"><i style="width:${f / m * 100}%"></i></span>`;
  },
  doing(w){
    if(!this.fed(w)) return 'Hungry: not working';
    return w.job === 'farm' ? (w.last || 'Looking after the crops') : 'Out on a boat';
  },

  // ---- The seed the Farm Workers plant ----
  seed(){ return S.farm?.seed || null; },
  setSeed(id){ (S.farm ||= {plots: {}}).seed = id || null; save(); CREWWIN.refresh(); FARMING.seedBtn?.(); },
  seeds(){ return CFG.seeds.filter(s => S.inv[s.id] > 0 || s.id === this.seed()); },
  canHarvest(){ return SKILLS.level('farming') >= this.C().farm.harvestLevel; },
  // The top of the Workers screen's Farm or Fishing tab: what they need, the seed picker, Feed all.
  tabHtml(job){
    const all = `<div class="wbtns crewtools">${UI.buy('jcfeedall', 'Feed all', {value: job, off: !ROSTER.list(job).length || !HEALTH.hasFood()})}</div>`;
    if(job === 'fish') return `${all}<p class="sockinfo"><small>Each fed Worker here crews one of the boats you've bought. Fed: ${this.fedCount('fish')}.</small></p>`;
    const cur = this.seed(), list = this.seeds();
    const btns = list.map(s => `<button class="buy${s.id === cur ? ' on' : ''}" data-jcseed="${s.id}"><img alt="" src="${s.icon}"${iconSize(s, true)}><small>${esc(s.name)} ×${fmt(S.inv[s.id] || 0)}</small></button>`).join('');
    return `${all}<p class="sockinfo"><small>Fed Farm Workers plant ${cur ? esc(itemOf(cur)?.name || cur) : 'the seed you pick'}, clear and water${this.canHarvest() ? ', and harvest' : ` (harvesting too from Farming Lv ${this.C().farm.harvestLevel})`}.</small></p>
      <div class="wbtns jcseeds">${btns || '<div class="stub">No seeds yet.</div>'}</div>`;
  },

  // ---- Every frame (wherever you are) ----
  tick(dt){
    const per = this.C().food.perMinute / 60 * dt;
    for(const job of this.jobs) for(const w of ROSTER.list(job)) if(this.fed(w)) w.food = Math.max(0, this.food(w) - per);
    if(!S.shop.farm) return;
    const every = this.C().farm.every;
    ROSTER.list('farm').forEach((w, k) => {
      if(!this.fed(w)) return;
      w.farmT = (w.farmT ?? k * 0.7) - dt;
      if(w.farmT > 0) return;
      w.farmT = every;
      const did = this.farmJob();
      if(did) w.last = did;
    });
  },
  // One job on the Farm (the first plot that needs one): harvest, clear, plant, water. Returns what was done.
  farmJob(){
    FARMING.layout();
    const plots = FARMING.plots(), keys = [];
    for(const a of FARMING.areas) if(!a.pen && FARMING.areaOpen(a.k)) for(let j = 0; j < CFG.farm.rows; j++) for(let i = 0; i < CFG.farm.cols; i++) keys.push({a, i, j, key: `${a.k}:${i}:${j}`});
    const find = st => keys.find(h => FARMING.state(h.key) === st);
    let h;
    if(this.canHarvest() && (h = find('ready'))){ FARMING.autoHarvest({...h, ...FARMING.plotAt(h.a, h.i, h.j)}); return 'Harvesting'; }
    if((h = find('dirty'))){ delete plots[h.key]; FARMING.mapT = 0; save(); return 'Clearing a plot'; }
    const seed = this.seed();
    if(seed && S.inv[seed] > 0 && (h = find('empty'))){ FARMING.plantAt(h.key, seed); return 'Planting'; }
    h = keys.find(x => FARMING.state(x.key) === 'growing' && !plots[x.key].water);
    if(h){ FARMING.water(h.key); return 'Watering'; }
    return '';
  },
  // A crop ready to pick (the Surface button's red blip).
  cropReady(){ return !!S.shop.farm && Object.keys(S.farm?.plots || {}).some(k => FARMING.state(k) === 'ready'); },
};
