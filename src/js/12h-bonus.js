import {CFG} from './00-settings.js';
import {POND} from './08c-pond.js';
import {BASE} from './09-pond-tools-equipment.js';
import {FARMLOG} from './09b4-farm-book.js';
import {FARMSHOW} from './09c4-farm-fair.js';
import {COLLECTION} from './12d-health-layers-goals-collection.js';
import {RELICS} from './12e-finds-places.js';
import {TROPHIES} from './12f-combat.js';
import {ASC} from './12j-away-daily-ascension.js';
// ===== LASTING BONUSES =====
// Everything that gives a lasting bonus (collection sets, relics, boss trophies, Base parts) says so the same way:
// bonus: {kind: amount} (see CFG.bonusKinds). BONUS.of(kind) adds up all of them you have, and BONUS.text(bonus)
// writes one out ("+10% coins from blocks"). Timed boosts are different (they multiply, for a while): BOOSTS.
export const BONUS = {
  // Where lasting bonuses come from: each source has a name (shown when you hold a bonus) and of(kind), what it gives
  // of that kind now. A new system that gives lasting bonuses: BONUS.add(name, kind => ...).
  sources: [
    {name: 'Trophies',        of: kind => TROPHIES.bonus(kind)},
    {name: 'Collection',      of: kind => BONUS.sum(CFG.collection.sets, kind, st => COLLECTION.complete(st.id))},
    {name: 'Relics',          of: kind => BONUS.sum(CFG.relics, kind, r => RELICS.found(r.id))},
    {name: 'Base',            of: kind => BONUS.sum(CFG.base.parts, kind, p => BASE.built(p.id))},
    {name: 'Ascension',       of: kind => ASC.bonus(kind)},
    {name: 'Fish medals',     of: kind => POND.medalBonus(kind)},
    {name: 'Aquarium',        of: kind => POND.tankBonus(kind)},
    {name: 'Farm log',        of: kind => FARMLOG.bonus(kind)},
    {name: 'Farm show',       of: kind => FARMSHOW.bonus(kind)},
    {name: 'Fishing journal', of: kind => POND.journalBonus(kind)},
  ],
  add(name, of){ this.sources.push({name, of}); },
  // The bonuses of a list of things that each say bonus: {kind: amount}, counting those you have.
  sum(list, kind, has){ return list.reduce((s, x) => s + (x.bonus?.[kind] && has(x) ? x.bonus[kind] : 0), 0); },
  // Everything you have of one kind, added up (a percentage for % kinds, else a plain number).
  of(kind){ return this.sources.reduce((v, src) => v + src.of(kind), 0); },
  // Where a kind comes from: [[source, amount], ...] (only those that give some), for "hold for details" (INFO).
  from(kind){ return this.sources.map(src => [src.name, src.of(kind)]).filter(([, n]) => n); },
  // As a multiplier: 1 + the % (for "10% more" kinds).
  mult(kind){ return 1 + this.of(kind) / 100; },
  // A bonus written out: "+10% coins from blocks" (several kinds: one after another).
  text(bonus){ return Object.entries(bonus || {}).map(([k, n]) => CFG.bonusKinds[k] ? CFG.bonusKinds[k](n) : `${k} +${n}`).join(', '); },
};
