import {CFG} from './00-settings.js';
import {S, esc, fmt, gain, save} from './01-basics.js';
import {WORLD} from './01d-world.js';
import {buzz} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {drawCounters} from './04-movement.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {UI} from './07a-ui-kit.js';
import {FARMING} from './09b-farm.js';
import {GROW} from './09b3-farm-grow.js';
import {FARMBOOK, FARMLOG} from './09b4-farm-book.js';
import {HERD} from './09b6-farm-animals.js';
import {FARMWX} from './09c-farm-weather.js';
import {WOLF} from './09c2-farm-wolves.js';
import {iconSize, itemOf} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {RANCH} from './12e-finds-places.js';
import {BONUS} from './12h-bonus.js';
// ===== THE FAIR (the Farm book's last tab): the harvest festival and the Farm show, new every season =====
// Festival (CFG.farm.festival): each season something to do so many times (more with more fields), in three steps with
// a reward each. What you've earned but not claimed when the season ends is given to you then.
//   S.farm.fest = {n (which season), goal, have, got (steps claimed)}
// Show (CFG.farm.show): once a season, enter an animal or a few Prime crops against three neighbours. The best three
// get a ribbon; a gold one gives a lasting bonus, and makes the neighbours try harder.
//   S.farm.show = {n (the season you last entered), name, score, place, rivals: [[who, score], ...]}, S.farm.ribbons = [gold, silver, bronze]
const seasonNo = () => Math.floor(Date.now() / (86400000 * WORLD.C().seasonDays));
const fairPay = r => { S.gold += r.gold || 0; for(const [id, n] of Object.entries(r.items || {})) gain(id, n); drawCounters(); renderInventory(); };
export const FARMFEST = {
  C: () => CFG.farm.festival,
  goalOf: n => CFG.farm.festival.goals[WORLD.C().seasons[n % WORLD.C().seasons.length].id],
  data(){
    const D = GROW.data(), n = seasonNo();
    if(D.fest?.n !== n){
      const old = D.fest, fields = CFG.farm.areas.filter((a, k) => GROW.open(k)).length;
      D.fest = {n, goal: Math.ceil(this.goalOf(n).n * fields / 3 / 5) * 5, have: 0, got: 0};
      let gave = 0; if(old) while(this.reached(old)){ fairPay(this.C().steps[old.got++]); gave++; }
      if(gave) BOSS.note('The harvest festival is over', `${gave} reward${gave > 1 ? 's' : ''} you hadn't claimed yet`);
    }
    return D.fest;
  },
  need(F, k = F.got){ return Math.ceil(F.goal * this.C().steps[k].at); },
  reached(F){ return F.got < this.C().steps.length && F.have >= this.need(F); },
  ready(){ return !!S.shop.farm && this.reached(this.data()); },
  // Something was done on the Farm: 'plots' or 'season' (a plot harvested; of a crop in season), 'prime', 'goods'.
  count(kind, n = 1){ const F = this.data(); if(this.goalOf(F.n).count === kind) F.have += n; },
  harvested(items, crop){
    this.count('plots'); if(FARMING.inSeason(crop)) this.count('season');
    const n = items.filter(id => itemOf(id).prime).length; if(n) this.count('prime', n);
  },
  claim(){ const F = this.data(); if(!this.reached(F)) return; fairPay(this.C().steps[F.got++]); save(); buzz(40, 'drop'); },
  html(){
    const F = this.data(), G = this.goalOf(F.n), done = F.got >= this.C().steps.length, k = Math.min(F.got, this.C().steps.length - 1);
    return `<p class="lhead">Harvest festival</p><p class="sockinfo">${G.says}. ${FARMING.seasonLeft()} left</p>
      <p class="wbarline">${fmt(F.have)}/${fmt(F.goal)}</p><span class="cbar offbar pantrybar"><i style="width:${Math.min(100, F.have / F.goal * 100)}%"></i></span>
      ${done ? '<p class="sockinfo good">Every reward claimed! A new goal comes next season.</p>' : `<div class="stallrow"><div class="poprow"><span class="rtext"><b>Reward at ${fmt(this.need(F, k))}</b><small>${FARMLOG.gives(this.C().steps[k])}</small></span></div>${UI.buy('farmfair', 'Claim', {value: 'claim', off: !this.reached(F)})}</div>`}`;
  },
};
export const FARMSHOW = {
  C: () => CFG.farm.show,
  ribbons: () => S.farm?.ribbons || [0, 0, 0],
  entered(){ return S.farm?.show?.n === seasonNo(); },
  bonus(kind){ return kind === 'crops' ? Math.min(this.C().most, this.ribbons()[0]) * this.C().crops : 0; },   // (see BONUS)
  // How good something is, 0 to 100 or so.
  animal(id, a){ return Math.round(a.stars * 14 + a.happy * 0.2 + ((HERD.color(id, a).worth || 1) - 1) * 3); },
  crop(id){ return Math.round(30 + Math.min(38, Math.log2(itemOf(id).value) * 4.4) + GROW.level(id) * 6); },
  // What you could enter, the best first: {v (for its button), name, pic, score}.
  entries(){
    const animals = !RANCH.owned() ? [] : CFG.ranch.animals.flatMap(A => HERD.list(A.id).map((a, k) => ({v: `animal|${A.id}|${k}`, name: a.name, sub: `${HERD.color(A.id, a).name} ${A.one.toLowerCase()}`, pic: HERD.img(A.id, a.color, false), score: this.animal(A.id, a), ok: HERD.grown(A.id, a)})).filter(e => e.ok));
    const crops = CFG.crops.filter(c => (S.inv[c.id + 'Prime'] || 0) >= this.C().primes).map(c => { const it = itemOf(c.id + 'Prime'); return {v: `crop|${c.id}`, name: it.name, sub: `takes ${this.C().primes}`, pic: `<img alt="" src="${it.icon}"${iconSize(it, true)}>`, score: this.crop(c.id)}; });
    return [...animals, ...crops].sort((a, b) => b.score - a.score);
  },
  pick(){
    const L = this.entries().slice(0, 10);
    SLOTPOP.custom(document.getElementById('farmBook'), 'Enter the show', `<div class="poplist popin"><p class="sockinfo"><small>One entry each season. Stars, happiness and rare colors count for animals; for crops, what they're worth and their mastery.</small></p>
      ${L.map(e => `<button class="poprow" data-farmfair="${e.v}">${e.pic}<span class="rtext"><b>${esc(e.name)}</b><small>${e.sub} · ${e.score} points</small></span></button>`).join('') || `<div class="stub">Nothing to enter yet: raise an animal, or grow ${this.C().primes} of a Prime crop</div>`}
      ${UI.buy('farmfair', 'Back', {value: 'back', wide: true})}</div>`);
  },
  enter(v){
    const e = this.entries().find(x => x.v === v); if(!e || this.entered()) return;
    const [kind, id] = v.split('|'), C = this.C(), D = GROW.data(), R = [...this.ribbons()], who = [...CFG.farm.orders.who].sort(() => Math.random() - 0.5).slice(0, 3);
    if(kind === 'crop') S.inv[id + 'Prime'] -= C.primes;
    const rivals = who.map(w => [w, Math.round(C.rivals[0] + Math.min(5, R[0]) * C.harder + Math.random() * (C.rivals[1] - C.rivals[0]))]).sort((a, b) => b[1] - a[1]);
    const place = rivals.filter(r => r[1] > e.score).length;
    D.show = {n: seasonNo(), name: e.name, score: e.score, place, rivals}; if(place < 3){ R[place]++; D.ribbons = R; }
    fairPay(C.prizes[place]); save(); buzz(place ? 30 : 80, 'drop'); FARMBOOK.open('fair');
  },
  html(){
    const W = S.farm?.show, R = this.ribbons(), done = this.entered(), names = ['First place! A gold ribbon', 'Second place: a silver ribbon', 'Third place: a bronze ribbon', 'Fourth place. Better luck next season'];
    return `<p class="lhead">Farm show</p>${done ? `<p class="sockinfo${W.place ? '' : ' good'}">${names[W.place]}</p>
        ${[...W.rivals.map(([w, n]) => [esc(w), n]), [`<b class="good">You, with ${esc(W.name)}</b>`, W.score, 1]].sort((a, b) => b[1] - a[1] || (b[2] || 0) - (a[2] || 0)).map(([w, n], k) => `<div class="phrow"><span>${k + 1}. ${w}</span><span>${n}</span></div>`).join('')}
        <p class="sockinfo"><small>You won ${FARMLOG.gives(this.C().prizes[W.place])}. The next show: next season.</small></p>`
      : `<p class="sockinfo">Your best animal or Prime crop against three neighbours. First prize: ${FARMLOG.gives(this.C().prizes[0])}</p>${UI.buy('farmfair', 'Choose what to enter', {value: 'pick', wide: true})}`}
      <p class="sockinfo"><small>Ribbons: ${R[0]} gold, ${R[1]} silver, ${R[2]} bronze. Each gold one: ${BONUS.text({crops: this.C().crops})} (${this.C().most} count).</small></p>`;
  },
};
export const FAIR = {
  ready: () => !!S.shop.farm && (FARMFEST.ready() || (!FARMSHOW.entered() && FARMSHOW.entries().length > 0)),
  html(){
    const W = S.farm?.wolves;
    return `${FARMFEST.html()}${FARMSHOW.html()}<p class="lhead">Weather and wolves</p><p class="sockinfo">${FARMWX.text()}</p>
      ${RANCH.owned() ? `<p class="sockinfo"><small>${Math.round(WOLF.safe() * 100)}% of the wolves are kept out for you${W ? ` · ${fmt(W.kept)} sent off, ${fmt(W.scared)} got in` : ''}. Fences: in the Fields tab.</small></p>` : ''}`;
  },
  act(v){
    if(v === 'pick') return FARMSHOW.pick();
    if(v === 'claim') FARMFEST.claim(); else if(v !== 'back') return FARMSHOW.enter(v);
    FARMBOOK.open('fair');
  },
};
