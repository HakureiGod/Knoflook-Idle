import {CFG} from './00-settings.js';
import {ROSTER, S, esc, save} from './01-basics.js';
import {DRILLS, WORKERS} from './05-mine-helpers.js';
import {renderInventory, screenBody} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {EQUIP} from './09-pond-tools-equipment.js';
import {clock} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {STATIONS} from './11b-stations.js';
import {WORKERINFO} from './12-workers.js';
import {WTRAITS} from './12a2-traits.js';
import {HEALTH} from './12d-health-layers-goals-collection.js';
import {STATS} from './12f-combat.js';
import {DUNGEON} from './12m-dungeon.js';
import {QUARRY} from './12s-quarry.js';
import {CRAFTERS} from './13-skills-offline.js';
import {MSG} from './13a-messages.js';
import {render} from './14-ui-loop.js';
// ===== WORKERS: THE CREW =====
// The rules for who a Worker is and what they're doing, used by everything that has Workers in it (the mine,
// the forest, Drills, stations). Game rules first; the little picking window is at the end of CREW.
// (Their stats are the five everyone has: see STATS and CFG.combat. Their role: see ROLES.)

// ===== CREW: every Worker, wherever they are =====
// The game's way of asking about Workers: by their play area ('mine', 'forest' or 'bench') and their number there,
// which is just their place among the Workers with that job in the roster (see ROSTER), worked out fresh each time.
// Jobs that take a Worker off their feet remember them by id: riding a Drill (DRILLS),
// building the Base (BASE) and running a station (S.operators = {station: id}).
export const CREW = {
  // Where Workers can be: the two play areas they work in, and the bench (resting, not working: see BENCH).
  areas: ['mine', 'forest', 'bench', 'farm', 'fish'],   // (the Farm and the boats: see JOBCREW)
  miner: area => ({mine: 'worker', forest: 'woodWorker', bench: 'bench'})[area],
  count(area){ return ROSTER.list(area).length; },
  at(area, i){ return ROSTER.list(area)[i] || null; },        // (their record)
  index(w){ return w ? ROSTER.list(w.job).indexOf(w) : -1; },
  where(id){ const w = ROSTER.byId(id); return w ? {area: w.job, i: this.index(w)} : null; },
  ops(){ return S.operators ||= {}; },
  // Who runs a station ({area, i}, or null), and the station a Worker runs.
  operator(station){ const id = this.ops()[station]; return id == null ? null : this.where(id); },
  stationOf(area, i){ const w = this.at(area, i); return w ? Object.keys(this.ops()).find(st => this.ops()[st] === w.id) || null : null; },
  setOperator(station, who){ const w = who && this.at(who.area, who.i); if(w) this.ops()[station] = w.id; else delete this.ops()[station]; this.memo.clear(); WORKERS.colorKey = null; },
  // The Workers of an area who are busy (not on foot), worked out once per frame (asked for many times).
  memo: new Map(),
  busy(area){
    if(!this.memo.has(area)){
      const here = id => { const w = ROSTER.byId(id); return w && w.job === area ? this.index(w) : -1; };
      const ids = [...Object.values(this.ops()), ...(S.base?.builders || []), ...DUNGEON.ids(), ...QUARRY.ids()];   // (and a Dungeon run's party, and the quarry crew)
      const set = new Set(ids.map(here).filter(i => i >= 0));
      if(area === 'mine') for(const i of DRILLS.riding()) set.add(i);
      for(const i of HEALTH.injuredList(area)) set.add(i);
      this.memo.set(area, set);
    }
    return this.memo.get(area);
  },
  away(area){ return this.busy(area).size; },
  // Workers of an area on foot (in order), and those free for a job (the best buffed first).
  home(area){ const busy = this.busy(area); return [...Array(this.count(area)).keys()].filter(i => !busy.has(i)); },
  free(area){ const busy = this.busy(area), riders = area === 'mine' ? DRILLS.riding(true) : []; return WORKERINFO.byBuffs(area, this.count(area)).filter(i => !busy.has(i) && !riders.includes(i)); },
  // What a busy Worker is doing, in words (or '' when they're on foot).
  doing(area, i){
    const w = this.at(area, i);
    if(!w) return '';
    if(HEALTH.injured(area, i)) return 'Injured: resting ' + clock(Math.ceil(HEALTH.left(i)));
    if(area === 'mine' && DRILLS.riding(true).includes(i)) return DRILLS.battle() ? 'Off their drill, fighting' : DRILLS.riding().includes(i) ? 'Riding a drill' : 'Walking to their drill';
    if((S.base?.builders || []).includes(w.id)) return 'Building the Base';
    if(DUNGEON.ids().includes(w.id)) return 'In the Dungeon';
    if(QUARRY.ids().includes(w.id)) return 'At the quarry';
    const st = this.stationOf(area, i);
    return st ? 'Running the ' + (CFG.stations.find(s => s.id === st)?.name || st) : '';
  },
  // A Worker leaves an area (retired, lost, or moving to another): out of the roster and out of every job they
  // had. Gives back their record (and name), for moving them: add() puts the same Worker somewhere else.
  remove(area, i){
    const w = this.at(area, i);
    if(!w) return {rec: {}, name: null};
    for(const [st, id] of Object.entries(this.ops())) if(id === w.id) delete this.ops()[st];
    if(S.base?.builders) S.base.builders = S.base.builders.filter(id => id !== w.id);
    if(S.riders) S.riders = S.riders.map(id => id === w.id ? null : id);
    QUARRY.forget(w.id);
    const all = ROSTER.all(); all.splice(all.indexOf(w), 1);
    ROSTER.touch();
    if(EQUIP.wi >= this.count('mine')) EQUIP.wi = Math.max(0, this.count('mine') - 1);
    return {rec: w, name: w.name};
  },
  // Retire a Worker: they leave for good (to make room). Busy ones can't.
  retire(area, i){
    if(this.busy(area).has(i)) return false;
    const {name} = this.remove(area, i);
    MSG.tip(`${name} retired`, 'Thanks for the hard work!', {good: true});
    save(); renderInventory(); render();
    return true;
  },

  // A Worker joins an area, last: the same Worker moving (their record from remove()), or a new one (rec: what
  // they come with: look, perks, up...).
  add(area, {rec = {}, name} = {}){
    if(rec.id){ if(rec.job === 'bench' && area !== 'bench') WTRAITS.leftBench(rec); rec.job = area; if(name) rec.name = name; (S.workers ||= []).push(rec); ROSTER.touch(); return rec; }
    return ROSTER.make(area, name ? {...rec, name} : rec);
  },
  // A Worker's speed bonus for running a station (as a share): their speed stat.
  speed(who){
    if(!who) return 0;
    return Math.max(0, who.area === 'mine' ? EQUIP.total(who.i, 'speed') : STATS.of(who.area, who.i, 'speed')) / 100;
  },
  name(who){ return who.area === 'mine' ? WORKERINFO.label(who.i) : WORKERINFO.name(who.area, who.i); },
  // Who can run a station: Workers in the mine, the forest and on the bench. (On the Farm and the boats they have a job.)
  posts: ['mine', 'forest', 'bench'],
  // How fast they'd run a station (their traits as if they were already there).
  speedAt(who){ return WTRAITS.as('station', 1, () => this.speed(who)); },
  // The fastest free Worker for a station ({area, i}, or null). As fast: someone on the bench first (nobody leaves the mine for it).
  best(){
    let top = null, most = -1;
    for(const area of ['bench', 'mine', 'forest']) for(const i of this.free(area)){ const n = this.speedAt({area, i}); if(n > most){ most = n; top = {area, i}; } }
    return top;
  },
  pickBest(station){ const who = this.best(); if(who) this.choose(station, `${who.area}:${who.i}`); },
  // The window to pick who runs a station: Pick best, then every Worker who could, by area (busy ones can't; the one running it is lit).
  pick(station, anchor){
    const cur = this.operator(station), st = CFG.stations.find(s => s.id === station);
    const area = a => { const n = this.count(a); if(!n) return '';
      return `<p class="sockinfo">${esc({mine: 'Mine', forest: 'Forest', bench: 'Bench'}[a] || a)}</p>` + WORKERINFO.byBuffs(a, n).map(i => {
        const on = cur && cur.area === a && cur.i === i, doing = this.doing(a, i), sp = Math.round(this.speedAt({area: a, i}) * 100);
        const note = doing && !on ? doing : sp ? `+${sp}% speed` : 'No buffs';
        return `<button class="poprow${on ? ' on' : ''}${WORKERINFO.rarityClass(i, a)}" data-opset="${station}|${a}:${i}"${doing && !on ? ' disabled' : ''}>${WORKERINFO.icon(i, a)}<span class="rtext"><b>${esc(this.name({area: a, i}))}</b><small>${note}</small></span></button>`;
      }).join(''); };
    SLOTPOP.custom(anchor, (st?.name || station) + ': worker', `<div class="poplist popin">
      ${cur ? `<button class="poprow" data-opset="${station}|none"><span class="noimg"></span><span class="rtext"><b>Nobody</b><small>The station stops</small></span></button>` : ''}
      ${this.best() ? `<button class="poprow" data-wsbest="${station}"><span class="noimg"></span><span class="rtext"><b>Pick best</b><small>The fastest one who is free</small></span></button>` : ''}
      ${this.posts.map(area).join('')}${this.posts.some(a => this.count(a)) ? '' : '<div class="stub">No workers yet.</div>'}</div>`);
  },
  choose(station, v){
    SLOTPOP.close();
    if(v === 'none') this.setOperator(station, null);
    else { const [area, i] = v.split(':'), who = {area, i: +i};
      if(this.busy(area).has(who.i) && this.stationOf(area, who.i) !== station) return;
      STATIONS.update(Date.now());                 // (the time so far counts as it was)
      this.setOperator(station, who); }
    save(); render();
    const c = CRAFTERS[SCREEN.current]; if(c){ screenBody().innerHTML = c.html(); c.render(); }   // (the station's window, again)
  },
};
