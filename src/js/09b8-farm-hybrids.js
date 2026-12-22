import {CFG} from './00-settings.js';
import {S} from './01-basics.js';
import {BOSS} from './03-boss.js';
import {FARMING} from './09b-farm.js';
import {STALL} from './09b2-farm-stall.js';
import {GROW} from './09b3-farm-grow.js';
import {itemOf} from './10-items-pictures.js';
// ===== CROSSBREEDING (hybrid crops: those in CFG.crops with a mix) =====
// Plant a crop right beside (or above or below) its partner in the same field and it may come up as a hybrid of the
// two (CFG.farm.cross). Its plot keeps the seed you planted, but grows and gives the hybrid (plot.crop). The first one
// harvested makes it known (S.found): from then on the seed stall sells its seeds, the neighbours may ask for it, and
// the Farm log shows it. Trees and golden or heirloom seeds don't cross.
export const CROSS = {
  // Is a crop known (every normal one is; a hybrid once you've grown it)?
  known: crop => !crop.mix || !!S.found?.[crop.id],
  crops(){ return CFG.crops.filter(this.known); },
  seeds(){ return CFG.seeds.filter(s => this.known(itemOf(s.crop))); },
  of(a, b){ return a === b ? null : CFG.crops.find(c => c.mix?.includes(a) && c.mix.includes(b)) || null; },
  // What crops grow right next to a plot.
  beside(key){
    const [k, i, j] = key.split(':').map(Number);
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => FARMING.plots()[`${k}:${i + x}:${j + y}`]).filter(p => p && !FARMING.isTree(p)).map(p => FARMING.cropOf(p));
  },
  // A seed goes in the ground: the hybrid it turns into, or null.
  roll(key, seed){                                           // (more often with a beehive in the field)
    if(seed.mystery || seed.tree) return null;
    const could = this.beside(key).map(c => this.of(c, seed.crop)).filter(Boolean);
    return could.find(() => Math.random() < CFG.farm.cross * (GROW.hive(key.split(':')[0]) ? CFG.farm.hive.cross : 1)) || null;
  },
  // A plot was harvested: the first of a hybrid is news.
  harvested(crop){
    const c = itemOf(crop); if(this.known(c)) return;
    (S.found ||= {})[crop] = 1; STALL.data().pick ||= CFG.seeds.find(s => s.crop === crop)?.id;
    BOSS.note(`New crop: ${c.name}!`, 'The seed stall sells its seeds now');
  },
  // The Farm log's line for one you don't know yet: a hint once you know both its parents.
  hint(c){ return c.mix.every(id => S.found?.[id]) ? `Grow ${c.mix.map(id => itemOf(id).name.toLowerCase()).join(' next to ')}` : 'Not found yet'; },
};
