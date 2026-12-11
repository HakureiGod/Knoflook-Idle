import {CFG} from './00-settings.js';
import {POND} from './08c-pond.js';
import {BASE} from './09-pond-tools-equipment.js';
import {COLLECTION} from './12d-health-layers-goals-collection.js';
import {RELICS} from './12e-finds-places.js';
import {TROPHIES} from './12f-combat.js';
import {ASC} from './12j-away-daily-ascension.js';
// ===== LASTING BONUSES =====
// Everything that gives a lasting bonus (collection sets, relics, boss trophies, Base parts) says so the same way:
// bonus: {kind: amount} (see CFG.bonusKinds). BONUS.of(kind) adds up all of them you have, and BONUS.text(bonus)
// writes one out ("+10% coins from blocks"). Timed boosts are different (they multiply, for a while): BOOSTS.
export const BONUS = {
  // Everything you have of one kind, added up (a percentage for % kinds, else a plain number).
  of(kind){
    let v = TROPHIES.bonus(kind) + ASC.bonus(kind);        // (trophies, ascension perks)
    for(const st of CFG.collection.sets) if(st.bonus[kind] && COLLECTION.complete(st.id)) v += st.bonus[kind];
    for(const r of CFG.relics) if(r.bonus[kind] && RELICS.found(r.id)) v += r.bonus[kind];
    for(const p of CFG.base.parts) if(p.bonus[kind] && BASE.built(p.id)) v += p.bonus[kind];
    v += POND.medalBonus(kind) + POND.tankBonus(kind) + POND.journalBonus(kind);   // (the fish log's medals, the aquarium, journal pages)
    return v;
  },
  // Where a kind comes from: [[source, amount], ...] (only those that give some), for "hold for details" (INFO).
  sources(kind){
    const add = (name, list, has) => [name, list.reduce((s, x) => s + (x.bonus?.[kind] && has(x) ? x.bonus[kind] : 0), 0)];
    return [['Trophies', TROPHIES.bonus(kind)], add('Collection', CFG.collection.sets, st => COLLECTION.complete(st.id)), add('Relics', CFG.relics, r => RELICS.found(r.id)),
            add('Base', CFG.base.parts, p => BASE.built(p.id)), ['Ascension', ASC.bonus(kind)], ['Fish medals', POND.medalBonus(kind)], ['Aquarium', POND.tankBonus(kind)], ['Fishing journal', POND.journalBonus(kind)]].filter(([, n]) => n);
  },
  // As a multiplier: 1 + the % (for "10% more" kinds).
  mult(kind){ return 1 + this.of(kind) / 100; },
  // A bonus written out: "+10% coins from blocks" (several kinds: one after another).
  text(bonus){ return Object.entries(bonus || {}).map(([k, n]) => CFG.bonusKinds[k] ? CFG.bonusKinds[k](n) : `${k} +${n}`).join(', '); },
};
