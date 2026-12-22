import {S} from './01-basics.js';
import {DRILLS} from './05-mine-helpers.js';
import {CREW} from './12a-crew.js';
import {FISHBOSS} from './12s3-fish-bosses.js';
import {CRAFTERS, SKILLS} from './13-skills-offline.js';
// ===== SAVE UPGRADES =====
// A save remembers which upgrades it has had: S.saveVersion. When an old save loads, load() runs the upgrades it
// hasn't had yet, in order, and then it's up to date (a new game starts up to date). To change what's saved in a
// way an old save can't just pick up with a default (renaming or moving something, or putting something right
// once): add an upgrade at the end of the list with the next number. Never change or remove one that's there.
//   v       its number (one more than the last)
//   when    the stage of loading it runs at (see load): 'read' straight after the save is read, before Workers and
//           stats are brought up to date; 'workers' once they are; 'ready' at the very end (everything can be used)
//   run(S, saved)  does it (S: the state being loaded; saved: the save as it was read, without any defaults)
// Things that are put right on every load, whatever the save's age (stacks over the cap, a Worker without a trait,
// settings that changed) stay in load().
const SAVE_UPGRADES = [
  {v: 1, when: 'read', what: 'Surface sold on its own: a Workshop owner keeps it',
   run(S, saved){ if(!saved.hasSurfaceShop && S.shop.furnace) S.shop.surface = 1; }},   // (the Workshop used to unlock the forest and the pond)
  {v: 2, when: 'read', what: 'Miners used to be called "gens"',
   run(S){ if(S.gens && !Object.keys(S.miners).length) S.miners = S.gens; delete S.gens; }},
  {v: 3, when: 'workers', what: 'No woodcutter any more: the old axe goes',
   run(S){ delete S.axe; delete S.axeWear; }},
  {v: 4, when: 'workers', what: 'Fishing bought on the Surface tab: saves that already fished keep it',
   run(S){ if(S.xp?.fishing > 0) S.shop.fishing = true; }},
  {v: 5, when: 'workers', what: 'Mining Power: 60 levels of +1/3 instead of 20 of +1 (3 levels for each old one)',
   run(S){ if(!S.power60){ S.power60 = true; if(S.miners.power) S.miners.power *= 3; if(S.bought.power) S.bought.power *= 3; } }},
  {v: 6, when: 'ready', what: 'Stations need a Worker: each busy station gets a free mine Worker (the least buffed)',
   run(S){ if(S.operators) return; S.operators = {};
     for(const [id, c] of Object.entries(CRAFTERS)) if(c.running().length){ const w = CREW.free('mine').at(-1); if(w != null) CREW.setOperator(id, {area: 'mine', i: w}); } }},
  {v: 7, when: 'ready', what: 'Drills need a rider: each Drill without one gets a free mine Worker (the least buffed first)',
   run(S){ if(S.ridersFilled) return; S.ridersFilled = true;
     DRILLS.riders().forEach((r, k) => { if(r == null){ const w = CREW.free('mine').at(-1); if(w != null){ DRILLS.seat(k, w); CREW.memo.clear(); } } }); }},
  {v: 8, when: 'ready', what: 'Boss fish open each water: waters a save could already go to stay open',
   run(){ FISHBOSS.keepOpen(); }},
  {v: 9, when: 'read', what: 'No more chum: any left is sold (40 gold each)',
   run(S){ if(S.inv?.chum > 0) S.gold = (S.gold || 0) + S.inv.chum * 40; if(S.inv) delete S.inv.chum; if(S.invNew) delete S.invNew.chum; }},
  {v: 10, when: 'ready', what: 'New unlock requirements: Workshop stations that were open under the old ones stay open',
   run(){ const open = S.stOpen ||= {}, lv = id => SKILLS.level(id);
     if(lv('smelting') >= 5) open.anvil = true;
     if(S.shop.surface){ open.cooking = open.crafting = open.sawmill = true; }
     if(lv('woodcutting') >= 10) open.herbalist = true; }},
  {v: 11, when: 'read', what: 'No more Expeditions: anyone away comes home, and the Shop item is gone',
   run(S){ delete S.expeds; if(S.shop) delete S.shop.expeditions; }},
  {v: 12, when: 'read', what: 'Harvested plots need no clearing any more: messy ones are empty',
   run(S){ const P = S.farm?.plots; for(const k in P || {}) if(P[k]?.dirty) delete P[k]; }},
  {v: 13, when: 'read', what: 'A third row of pens on the Farm (pigs, the farmyard): decorations below the pens move down with the edge',
   run(S){ const D = S.farm?.decor; if(!D) return;
     const rows = Math.ceil(Math.min(6, 4 + (S.farm.more || 0)) / 2) + 2, from = 3 + rows * 6;   // (the field rows and the two pen rows there were; each 6 tiles)
     S.farm.decor = Object.fromEntries(Object.entries(D).map(([key, id]) => { const [c, r] = key.split(':').map(Number); return [`${c}:${r >= from ? r + 6 : r}`, id]; })); }},
];
export const SAVE_VERSION = SAVE_UPGRADES.at(-1).v;   // (what a new game starts at)

// Run the upgrades of one stage of loading that this save hasn't had. After the 'ready' stage it's up to date.
export function upgradeSave(when, saved){
  const from = S.saveVersion || 0;
  for(const u of SAVE_UPGRADES) if(u.v > from && u.when === when) u.run(S, saved);
  if(when === 'ready') S.saveVersion = SAVE_VERSION;
}
