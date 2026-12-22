import {CFG} from './00-settings.js';
import {GOLD, S, fmt, gain, money, save} from './01-basics.js';
import {buzz} from './02-mine.js';
import {drawCounters} from './04-movement.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {FARMING} from './09b-farm.js';
import {STALL} from './09b2-farm-stall.js';
import {CROSS} from './09b8-farm-hybrids.js';
import {FARMWX} from './09c-farm-weather.js';
import {itemOf} from './10-items-pictures.js';
import {itemPic} from './12e-finds-places.js';
import {SKILLS} from './13-skills-offline.js';
// ===== ROOM TO GROW (the Farm, see CFG.farm) =====
// What you can make better on the Farm, bought in the Farm book (see FARMBOOK):
//   Fields       after the first ones (free, from a Farming level) more for gold, in order: S.farm.more = how many
//   Soil         per field, a few levels: crops grow faster and come out Prime more often: S.farm.soil[field]
//   Sprinklers   per field: one waters the 4 plots around it as soon as they're planted: S.farm.sprinklers[field]
//   Tools        a wider watering can and scythe do more plots at a time: S.farm.tools = {water, hand}
// And two things that come from farming itself:
//   Rotation     another crop than the plot grew last time (S.farm.grew[plot]): one more at the harvest
//   Mastery      every plot of a crop harvested counts (S.farm.grown[crop]); each level a better chance of one more
export const GROW = {
  C: () => CFG.farm,
  data: () => STALL.data(),

  // ----- Paying: gold, and maybe things: {cost, items: {id: n}} -----
  can(p){ return S.gold >= p.cost && Object.entries(p.items || {}).every(([id, n]) => (S.inv[id] || 0) >= n); },
  pay(p){
    if(!this.can(p)) return false;
    S.gold -= p.cost; for(const [id, n] of Object.entries(p.items || {})) S.inv[id] -= n;
    return true;
  },
  price: p => `${money(p.cost)}${GOLD()}${Object.entries(p.items || {}).map(([id, n]) => ' ' + itemPic(id, n)).join('')}`,
  bought(){ drawCounters(); renderInventory(); save(); buzz(25); },

  // ----- Fields -----
  free(){ return this.C().areas.filter(a => !a.cost).length; },
  // Field k can be used: its Farming level reached, and bought if it costs something.
  open(k){ const a = this.C().areas[k]; return SKILLS.level('farming') >= a.level && (!a.cost || k < this.free() + (this.data().more || 0)); },
  // How many are laid out on the Farm: the free ones, those bought, and the next one for sale.
  shown(){ return Math.min(this.C().areas.length, this.free() + (this.data().more || 0) + 1); },
  forSale(k){ return !!this.C().areas[k]?.cost && !this.open(k) && SKILLS.level('farming') >= this.C().areas[k].level; },
  buyField(k){
    if(!this.forSale(k) || k !== this.free() + (this.data().more || 0) || !this.pay(this.C().areas[k])) return;
    this.data().more = (this.data().more || 0) + 1;
    FARMING.relayout(); FARMING.select(k); this.bought(); FARMING.say(`Field ${k + 1} is yours`);
  },

  // ----- Soil -----
  soil(k){ return this.data().soil?.[k] || 0; },
  nextSoil(k){ return this.C().soil[this.soil(k)]; },
  // What a soil level gives: {speed: % faster, prime: more chance of Prime}.
  soilGives(lv){ return lv ? this.C().soil[lv - 1] : {speed: 0, prime: 0}; },
  buySoil(k){
    const n = this.nextSoil(k); if(!n || !this.open(k) || !this.pay(n)) return;
    (this.data().soil ||= {})[k] = this.soil(k) + 1; FARMING.mapT = 0; this.bought();
  },

  // ----- Sprinklers: each stands between four plots (the first between the first two columns, and so on) -----
  sprinklers(k){ return this.data().sprinklers?.[k] || 0; },
  nextSprinkler(k){ return this.C().sprinkler[this.sprinklers(k)]; },
  sprinkled(key){ const [k, i] = key.split(':'), n = this.sprinklers(k); return n > 0 && +i <= n; },
  buySprinkler(k){
    const n = this.nextSprinkler(k); if(!n || !this.open(k) || !this.pay(n)) return;
    (this.data().sprinklers ||= {})[k] = this.sprinklers(k) + 1;
    for(const key in FARMING.plots()) if(key.split(':')[0] === String(k) && this.sprinkled(key)) FARMING.water(key);
    this.bought();
  },

  // ----- Covers, a beehive and a greenhouse for a field (see FARMWX) -----
  hive(k){ return !!this.data().hives?.[k]; },
  // What the next greenhouse costs.
  glassPrice(){ const G = this.C().glass, n = Object.keys(this.data().glass || {}).length; return {cost: G.cost * G.growth ** n, items: G.items}; },
  buyFor(what, k){                                           // ('covers', 'hives' or 'glass')
    const p = {covers: this.C().covers, hives: this.C().hive, glass: this.glassPrice()}[what];
    if(!this.open(k) || this.data()[what]?.[k] || !this.pay(p)) return;
    (this.data()[what] ||= {})[k] = 1; FARMING.mapT = 0; FARMWX.button(); this.bought();
  },
  nextFence(){ return this.C().wolf.fences[this.data().fence || 0]; },
  buyFence(){ const n = this.nextFence(); if(!n || !this.pay(n)) return; this.data().fence = (this.data().fence || 0) + 1; this.bought(); },

  // ----- Tools: how wide the watering can and the scythe (the hand) are -----
  tool(t){ return this.data().tools?.[t] || 0; },
  nextTool(t){ return this.C().tools[t]?.levels[this.tool(t)]; },
  buyTool(t){ const n = this.nextTool(t); if(!n || !this.pay(n)) return; (this.data().tools ||= {})[t] = this.tool(t) + 1; this.bought(); },
  // The plots a tool does at once: the one touched first; level 1: with the ones above and below it (its column);
  // level 2: the columns beside it too.
  reach(t, hit){
    const lv = this.tool(t), F = this.C(), list = [hit]; if(!lv) return list;
    for(let i = Math.max(0, hit.i - lv + 1); i <= Math.min(F.cols - 1, hit.i + lv - 1); i++) for(let j = 0; j < F.rows; j++)
      if(i !== hit.i || j !== hit.j) list.push({a: hit.a, i, j, key: `${hit.a.k}:${i}:${j}`, ...FARMING.plotAt(hit.a, i, j)});
    return list;
  },

  // ----- Rotation -----
  // Is this another crop than the plot grew last? (Older saves: what was planted there last.)
  rotates(key, crop){ const last = this.data().grew?.[key] ?? itemOf(this.data().last?.[key])?.crop; return !!last && last !== crop; },

  // ----- Mastery -----
  grown(crop){ return this.data().grown?.[crop] || 0; },
  level(crop){ return this.C().mastery.levels.filter(n => this.grown(crop) >= n).length; },
  mastered(crop){ return this.level(crop) >= this.C().mastery.levels.length; },
  nextLevel(crop){ return this.C().mastery.levels[this.level(crop)]; },   // (undefined: mastered)
  extra(crop){ return Math.random() < this.level(crop) * this.C().mastery.chance ? 1 : 0; },
  // A plot of a crop was harvested.
  harvested(key, crop){
    const D = this.data(), was = this.level(crop);
    CROSS.harvested(crop); this.bees(key, crop);
    (D.grew ||= {})[key] = crop; (D.grown ||= {})[crop] = this.grown(crop) + 1;
    if(this.level(crop) > was && FARMING.at == null) FARMING.say(this.mastered(crop) ? `${itemOf(crop).name} mastered!` : `${itemOf(crop).name} mastery ${this.level(crop)}`, 4);
  },
  // A field with a beehive: now and then honey, and one more of the crop.
  bees(key, crop){
    const H = this.C().hive; if(!this.hive(key.split(':')[0]) || FARMING.season() === 'winter') return;
    if(Math.random() < H.extra) gain(crop, 1);
    if(Math.random() < H.honey){ gain('honey', 1); const [k, i, j] = key.split(':'), a = FARMING.areas?.[k]; if(a && FARMING.at == null){ const p = FARMING.plotAt(a, +i, +j); (FARMING.words ||= []).push({x: p.x + 8, y: p.y, text: '+1 honey', t: -0.3}); } }
  },
  masteryText(crop){
    const lv = this.level(crop), next = this.nextLevel(crop);
    return next ? `Mastery ${lv} · ${fmt(this.grown(crop))}/${fmt(next)}` : `Mastered · ${fmt(this.grown(crop))} grown`;
  },
};
