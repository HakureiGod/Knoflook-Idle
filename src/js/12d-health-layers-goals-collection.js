import {CFG, SPRITES} from './00-settings.js';
import {$, ROSTER, S, esc, fmt, gain, money, randomInt, save, setHTML} from './01-basics.js';
import {M, buzz, hit, rand, tierOf} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {drawCounters} from './04-movement.js';
import {LAYER, SLIMES, WORKERS} from './05-mine-helpers.js';
import {renderInventory, screenBody} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {AREATOOL, awayFromMine} from './09-pond-tools-equipment.js';
import {iconSize, itemOf, make, pixelIcon, rarityPic} from './10-items-pictures.js';
import {CREW} from './12a-crew.js';
import {WTRAITS} from './12a2-traits.js';
import {TROPHIES} from './12f-combat.js';
import {BONUS} from './12h-bonus.js';
import {OFFLINE, SKILLS, minerHp} from './13-skills-offline.js';
import {MSG} from './13a-messages.js';
import {render} from './14-ui-loop.js';
// ===== HEALTH (see CFG.health) =====
// The miner and the mine's Workers keep the health a fight left them with (the miner's in S.hurt.miner, each
// Worker's in their record: hp, null = full). Out of fights it comes back by itself, slowly; the Heal buttons fill
// it with cooked food. A Worker knocked out outside a boss fight is injured (their record's injured = when they're
// back): they leave to rest and can't work (CREW.busy counts them) until then, or until they're healed with food.
export const HEALTH = {
  C: () => CFG.health,
  data(){ return S.hurt ||= {miner: null}; },
  rec: i => CREW.at('mine', i),
  injured(area, i){ return area === 'mine' && i != null && (CREW.at('mine', i)?.injured || 0) > Date.now(); },
  injuredList(area){ if(area !== 'mine') return []; const now = Date.now(); return ROSTER.list('mine').map((w, i) => w.injured > now ? i : -1).filter(i => i >= 0); },
  left(i){ return Math.max(0, ((this.rec(i)?.injured || 0) - Date.now()) / 1000); },
  injure(i){ const w = this.rec(i); if(!w) return; w.injured = Date.now() + this.C().injuredSeconds * 1000 * WTRAITS.mult(w, 'injury'); w.hp = 0; CREW.memo.clear(); save(); },
  fighting(){ return BOSS.active() || SLIMES.list.some(s => !s.dead); },
  full(who){ return who === 'miner' ? minerHp() : BOSS.wHp({wi: who}); },
  now(who){ const hp = who === 'miner' ? this.data().miner : this.rec(who)?.hp; return hp ?? this.full(who); },
  // Every frame: injuries that are over (back with full health), health coming back out of fights, and the bars
  // on whoever's still healing. The Workers on screen read and write their health in their record.
  timer: 0,
  step(dt){
    for(const w of WORKERS.list) if(!w._hpLinked){
      delete w.hp; w._hpLinked = true;
      Object.defineProperty(w, 'hp', {configurable: true, get: () => ROSTER.byId(w.id)?.hp ?? null,
        set: v => { const r = ROSTER.byId(w.id); if(r) r.hp = v; }});
    }
    const now = Date.now();
    for(const w of ROSTER.list('mine')) if(w.injured && w.injured <= now){ w.injured = 0; w.hp = null; CREW.memo.clear(); WORKERS.colorKey = null; }
    if(this.fighting()) return;
    const H = this.data();                                   // (full again counts as full: no bar)
    if(H.miner != null && H.miner >= minerHp()) H.miner = null;
    ROSTER.list('mine').forEach((w, i) => { if(w.hp != null && w.hp >= this.full(i)) w.hp = null; });
    this.timer += dt;
    while(this.timer >= this.C().regenEvery){ this.timer -= this.C().regenEvery; this.regen(1); }
    if(!awayFromMine()) BOSS.bars(SLIMES.minerDown > 0);
  },
  // n health back for everyone hurt (not the injured: they come back whole when their rest is over).
  regen(n){
    const H = this.data();
    if(H.miner != null && !(SLIMES.minerDown > 0)) H.miner = H.miner + n >= minerHp() ? null : H.miner + n;
    ROSTER.list('mine').forEach((w, i) => { if(w.hp == null || this.injured('mine', i)) return; w.hp = w.hp + n >= this.full(i) ? null : w.hp + n; });
  },
  catchUp(seconds){ this.regen(Math.floor(seconds / this.C().regenEvery)); },
  // The cooked food you have: [item, how much each heals], smallest helpings first.
  foods(){ const heal = CFG.boss.heal; return Object.keys(heal).sort((a, b) => heal[a] - heal[b]).filter(id => S.inv[id] > 0).map(id => [id, heal[id]]); },
  hasFood(){ return this.foods().length > 0; },
  // Heal with cooked food until full (who = 'miner' or a mine Worker's number); an injured Worker is back at once.
  feed(who){
    const H = this.data(), full = this.full(who);
    let hp = this.now(who), ate = 0;
    for(const [id, n] of this.foods()) while(S.inv[id] > 0 && hp < full){ S.inv[id]--; hp += n; ate++; }
    if(!ate) return MSG.tip('No cooked food', 'Cook fish or meat to heal', {icon: 'cookedFish'});
    const done = hp >= full;
    if(who === 'miner') H.miner = done ? null : hp;
    else { const w = this.rec(who); w.hp = done ? null : hp; if(done && w.injured){ w.injured = 0; CREW.memo.clear(); WORKERS.colorKey = null; } }
    renderInventory(); save(); render();
  },
};
// The miner's health lives in the save too (BOSS.hpMiner reads and writes it).
Object.defineProperty(BOSS, 'hpMiner', {configurable: true, get: () => HEALTH.data().miner ?? null, set: v => { HEALTH.data().miner = v; }});
// A bandage (drawn here, until there's a picture for it): on an injured Worker.
const BANDAGE = pixelIcon(['.OOOOO.', 'OWWRWWO', 'OWRRRWO', 'OWWRWWO', '.OOOOO.'], {O: '#000', W: '#f4efe6', R: '#d8343a'}, true);
export const bandagePic = () => `<img class="bandage" alt="Injured" title="Injured" src="${BANDAGE}" style="width:calc(7*var(--sp));height:calc(5*var(--sp))">`;

// ===== LAYER RULES (see CFG.realms.rules) =====
// What's different in the layer you're in: its rule, its rich ore and its boss (those are used where they apply:
// slimes, encounters, gems, ores, coins, the boss). Here: crystals shattering, lava splashing and the darkness.
export const LAYERRULE = {
  // The rule of layer n (the one you're in, if not given); after the last, from the second one again.
  // Which of CFG.realms.rules layer n uses, and that rule (the layer you're in, if not given); after the last, from
  // the second one again.
  index(n = S.layer || 1){ const R = CFG.realms.rules; return n <= R.length ? n - 1 : 1 + (n - 2) % (R.length - 1); },
  rule(n = S.layer || 1){ return CFG.realms.rules[this.index(n)] || {}; },
  // Is block (r, c) lava? (a normal block of this layer, picked the same every time)
  lava(r, c){ const L = this.rule().lava; return !!L && r >= (S.layerTop ?? 0) && !tierOf(r, c) && rand(r, c, 91) < L; },
  // Block (r, c) just broke.
  broke(r, c){
    const R = this.rule();
    // Lava: it splashes onto whoever stands on that column (each loses lavaDamage health, less their defence).
    if(this.lava(r, c) && !OFFLINE.quiet && BOSS.watching()){
      const x0 = 6 + c * M.cell, x1 = x0 + M.cell;
      for(const t of BOSS.targets()) if(t.cx >= x0 && t.cx < x1 && !t.air) BOSS.hurt(t, R.lavaDamage || 1, t.cx);
    }
    // Crystals: it may crack the blocks either side of it (one hit each; cracks don't crack further).
    if(R.shatter && !this.cracking && r === S.depth && !BOSS.active()){
      this.cracking = true;
      for(const c2 of [c - 1, c + 1]) if(c2 >= 0 && c2 < CFG.cols && S.line?.[c2] > 0 && Math.random() < R.shatter){
        hit(c2, 1);
        const el = M.rows.get(r)?.[c2];
        if(el && !OFFLINE.quiet) el.animate([{filter: 'brightness(2.2) saturate(0)'}, {filter: 'none'}], {duration: 220});
      }
      this.cracking = false;
    }
  },
  // Every frame: the darkness (a layer with "dark": only so many lines below the one being dug can be seen).
  step(){
    const dark = this.rule().dark;
    if(!dark){ if(this.el){ this.el.remove(); this.el = null; } return; }
    if(!this.el) this.el = make('div', 'darkness', {}, M.world);
    const top = (S.depth + 1 + dark) * M.cell;
    if(this.el._top !== top || this.el._cell !== M.cell){
      this.el._top = top; this.el._cell = M.cell;
      Object.assign(this.el.style, {top: top - M.cell + 'px', height: 40 * M.cell + 'px', width: CFG.cols * M.cell + 12 + 'px'});
    }
  },
};

// ===== GOALS (see CFG.goals) =====
// A few short goals at a time (S.goals), shown under the gold counter. Each counts from when it was given (using
// the counts in S.tally); done ones are claimed in the Goals window, and a new one takes its place.
export const GOALS = {
  C: () => CFG.goals,
  count(keys){ return keys.reduce((n, k) => n + ((S.tally || {})[k] || 0), 0); },
  // What could be asked now: [kind, make()] for each kind that makes sense where you are.
  options(){
    const lv = SKILLS.level('mining'), r = (a, b) => a + randomInt(b - a + 1), five = n => Math.max(5, Math.round(n / 5) * 5), out = [];
    const ores = CFG.ores.filter(o => lv >= (o.level || 1) && S.depth >= (o.minDepth || 0));
    out.push(['depth', () => { const d = five(S.depth + r(20, 45)); return {text: `Reach depth ${fmt(d)}`, target: d, size: (d - S.depth) / 15}; }]);
    out.push(['blocks', () => { const n = five(r(40, 120)); return {text: `Break ${n} blocks`, keys: ['blocks'], target: n, size: n / 40}; }]);
    out.push(['ore', () => { const o = ores[randomInt(ores.length)], n = five(r(15, 50) / Math.max(1, (o.level || 1) / 8)); return {text: `Find ${n} ${o.name.replace(/ ore$/i, '')}`, keys: ['item:' + o.id], target: n, size: 1 + (o.level || 1) / 15, icon: o.id}; }]);
    if(S.shop?.furnace){
      const bars = CFG.bars.filter(b => { const o = CFG.ores.find(x => x.id === b.ore); return !o || ores.includes(o); });
      if(bars.length) out.push(['bar', () => { const b = bars[randomInt(bars.length)], n = r(3, 10); return {text: `Make ${n} ${b.name.toLowerCase()}s`, keys: ['item:' + b.id], target: n, size: 1.5 + n / 6, icon: b.id}; }]);
    }
    const logs = CFG.wood.map(w => 'item:' + w.id);
    if(this.count(logs) > 0) out.push(['logs', () => { const n = five(r(15, 40)); return {text: `Chop ${n} logs`, keys: logs, target: n, size: n / 15}; }]);
    const fish = CFG.fishItems.map(f => 'item:' + f.id);
    if(this.count(fish) > 0) out.push(['fish', () => { const n = r(4, 12); return {text: `Catch ${n} fish`, keys: fish, target: n, size: n / 4}; }]);
    if(S.depth >= 10) out.push(['slimes', () => { const n = r(3, 8); return {text: `Defeat ${n} slimes`, keys: ['slimes'], target: n, size: n / 3}; }]);
    if(S.depth >= CFG.encounter.minDepth) out.push(['encounter', () => ({text: 'Win an enemy encounter', keys: ['encounters'], target: 1, size: 3})]);
    if(BOSS.next() - S.depth <= 40 && !BOSS.active()) out.push(['boss', () => ({text: 'Beat the next boss', keys: ['bosses'], target: 1, size: 4})]);
    return out;
  },
  // A new goal, of a kind not already on the board: what it asks, where its count starts, and what it pays.
  make(){
    const C = this.C(), have = new Set((S.goals || []).map(g => g.kind));
    const opts = this.options().filter(([k]) => !have.has(k)), [kind, mk] = opts.length ? opts[randomInt(opts.length)] : this.options()[0];
    const g = {kind, ...mk()};
    g.base = g.keys ? this.count(g.keys) : 0;
    const size = Math.max(1, Math.min(5, g.size || 1));
    g.reward = {gold: Math.max(50, Math.round(C.gold * size * (1 + S.depth * C.goldPerDepth / 10) / 10) * 10)};
    const big = Math.min(size, 3) / 3;                       // (bigger goals: more likely to pay extra, at most the chances in CFG)
    if(Math.random() < C.chest * big) g.reward.chest = 1;
    if(Math.random() < C.tickets * big) g.reward.tickets = 1;
    if(Math.random() < C.token * big) g.reward.token = 1;
    delete g.size;
    return g;
  },
  list(){ const G = S.goals ||= []; while(G.length < this.C().count) G.push(this.make()); return G; },
  have(g){ return g.kind === 'depth' ? S.depth : this.count(g.keys) - g.base; },
  done(g){ return this.have(g) >= g.target; },
  claim(i){
    const G = this.list(), g = G[i];
    if(!g || !this.done(g)) return;
    const R = g.reward;
    S.gold += R.gold || 0; drawCounters();
    if(R.chest) gain('chest');
    if(R.tickets) gain('workerTicket', R.tickets);
    if(R.token){ const T = S.tokenBonus ||= {}; T.mine = (T.mine || 0) + R.token; }
    G.splice(i, 1, this.make());
    buzz(40, 'drop'); save(); renderInventory(); render(); this.fill();
  },
  rewardHtml(R){
    const coin = CFG.coins[CFG.coins.length - 1];
    return `<span class="greward"><img class="coin" alt="gold" src="${coin.icon || coin.img}">${money(R.gold)}${R.chest ? ` <img alt="Treasure chest" src="${itemOf('chest').icon}"${iconSize(itemOf('chest'), true)}>` : ''}${R.tickets ? ` <img alt="Worker ticket" src="${itemOf('workerTicket').icon}"${iconSize(itemOf('workerTicket'), true)}>` : ''}${R.token ? ' +1 level token' : ''}</span>`;
  },
  open(){ SCREEN.panel('Goals', ''); SCREEN.current = 'goals'; $('screen').classList.add('compact'); this.fill(); },
  fill(){
    if(SCREEN.current !== 'goals') return;
    this.shown = this.key();
    screenBody().innerHTML = `<div class="furnace goals">${this.list().map((g, i) => {
      const n = Math.min(g.target, Math.max(0, this.have(g))), done = this.done(g);
      return `<div class="goalrow${done ? ' done' : ''}"><b>${esc(g.text)}</b>
        <span class="goalprog"><span class="xpbar"><i style="width:${n / g.target * 100}%"></i></span><small>${fmt(n)}/${fmt(g.target)}</small></span>
        ${this.rewardHtml(g.reward)}
        ${UI.buy('goalclaim', `${done ? 'Claim' : 'Not yet'}`, {value: `${i}`, off: !(done)})}</div>`; }).join('')}</div>`;
  },
  key(){ return this.list().map(g => g.text + ':' + Math.min(g.target, this.have(g))).join('|'); },
  // (on every refresh) The goal window at the lower left: the first goal and how far along it is, or "Goal done!".
  // Only over the mine, and not during a boss fight (the food counter sits there then).
  update(){
    const chip = $('goalChip'), G = this.list(), ready = G.some(g => this.done(g));
    chip.hidden = AREATOOL.area() !== 'mine' || awayFromMine() || LAYER.busy || !!$('base') && !$('base').hidden || !$('food').parentElement.hidden;
    chip.classList.toggle('ready', ready);
    chip.classList.toggle('tint-treasure', ready);   // (the gold window)
    const g = G.find(x => this.done(x)) || G[0];
    setHTML(chip, ready ? '<div class="mwin-title"><span>Goal done!</span></div><small>Tap to claim</small>'
      : `<div class="mwin-title"><span>Goal</span></div><b>${esc(g.text)}</b><small>${fmt(Math.max(0, Math.min(g.target, this.have(g))))}/${fmt(g.target)}</small>`);
    // the "+1 item" windows go above it. (Measured only when the window changed: measuring makes the browser lay
    // the page out there and then, and a new page-wide value makes it work out every style again.)
    // (The goal window is in the middle now: what sits at the lower left is the crew button, so they go above that.)
    const crew = $('crewChip'), key = crew.hidden ? '' : 'crew';
    if(key !== this.liftKey){
      this.liftKey = key;
      const lift = crew.hidden ? '0px' : crew.offsetHeight + 4 + 'px';
      if(lift !== this.lift){ this.lift = lift; document.documentElement.style.setProperty('--goallift', lift); }
    }
    if(SCREEN.current === 'goals' && this.shown !== this.key()) this.fill();
  },
};

// ===== COLLECTION BOOK (see CFG.collection) =====
// Everything you've ever had (S.found: {item id: 1, 'rarity:rare': 1 ...}), in sets: ores, gems, bars, fish, crops
// and Worker rarities. A finished set gives its bonus for good.
export const COLLECTION = {
  items(set){
    if(set === 'workers') return CFG.workerTicket.rarities.map(r => ({id: 'rarity:' + r.id, rarity: r.id, name: r.id[0].toUpperCase() + r.id.slice(1)}));
    return {ores: CFG.ores, gems: CFG.gems, bars: CFG.bars, fish: CFG.fishItems.filter(f => !f.winter && (f.waters || ['lake']).includes('lake')),   // (the lake's own fish: the other waters' don't reopen a finished set)
            crops: CFG.crops.filter(c => !c.mix), fossils: CFG.treasures.filter(t => t.fossil), relics: CFG.relics, animals: CFG.animalItems,
            elite: CFG.eliteLoot, trophies: TROPHIES.list()}[set] || [];
  },
  // (A fish counts once you've caught one yourself: it's in your fish log. Workers' catches don't count.)
  found: id => CFG.fishItems.some(f => f.id === id) ? !!(S.fishLog || {})[id] : !!(S.found || {})[id],
  complete(set){ const list = this.items(set); return list.length > 0 && list.every(it => this.found(it.id)); },
  // Started up: everything you already have (or had) counts as found.
  init(){
    const F = S.found ||= {};
    for(const [id, n] of Object.entries(S.inv || {})) if(n > 0) F[id] = 1;
    for(const k of Object.keys(S.tally || {})) if(k.startsWith('item:')) F[k.slice(5)] = 1;
    for(const id of Object.keys(S.fishLog || {})) F[id] = 1;
    for(const w of ROSTER.all()) if(w.perks?.rarity) F['rarity:' + w.perks.rarity] = 1;
    this.done = new Set(CFG.collection.sets.filter(st => this.complete(st.id)).map(st => st.id));
  },
  open(){ SCREEN.panel('Collection', ''); SCREEN.current = 'collection'; this.fill(); },
  fill(){
    if(SCREEN.current !== 'collection') return;
    this.shown = this.key();
    const sets = CFG.collection.sets; if(!sets.some(st => st.id === this.tab)) this.tab = sets[0].id;
    const count = st => { const l = this.items(st.id); return [l.filter(it => this.found(it.id)).length, l.length]; };
    const tabs = `<div class="coltabs">${sets.map(st => { const [n, t] = count(st); return `<button data-coltab="${st.id}" class="${st.id === this.tab ? 'on' : ''}${n === t ? ' full' : ''}">${esc(st.name)} <small>${n}/${t}</small></button>`; }).join('')}</div>`;
    screenBody().innerHTML = `<div class="furnace collection">${tabs}${sets.filter(st => st.id === this.tab).map(st => {
      const list = this.items(st.id), n = list.filter(it => this.found(it.id)).length, full = n === list.length;
      const pics = list.map(it => {
        const got = this.found(it.id), name = got ? it.name + (it.bonus || it.text ? ': ' + (it.text || BONUS.text(it.bonus)) : '') : '???';
        const pic = st.id === 'workers' ? rarityPic(it.rarity) : `<img alt="${esc(name)}" src="${it.icon}"${iconSize(it, true)}>`;
        return `<span class="colitem${got ? '' : ' unfound'}" title="${esc(name)}">${pic}</span>`; }).join('');
      return `<div class="colset${full ? ' full' : ''}"><p class="colhead"><b>${esc(st.name)}</b> <small>${n}/${list.length}</small></p>
        <div class="colgrid">${pics}</div><p class="colbonus">${full ? 'Complete: ' : 'When complete: '}${esc(BONUS.text(st.bonus))}</p></div>`; }).join('')}</div>`;
  },
  key(){ return Object.keys(S.found || {}).length + ':' + this.tab; },
  tab: null,           // (the set showing: each set has its own tab)
  showTab(id){ this.tab = id; this.fill(); },
  // (on every refresh) A set just finished: a note; the open window follows new finds.
  update(){
    const done = CFG.collection.sets.filter(st => this.complete(st.id));
    if(this.done) for(const st of done) if(!this.done.has(st.id)) MSG.win('Collection complete', st.name, null, `${BONUS.text(st.bonus)}, for good`);
    this.done = new Set(done.map(st => st.id));
    if(SCREEN.current === 'collection' && this.shown !== this.key()) this.fill();
  },
};
$('colBtn').style.backgroundImage = `url(${SPRITES.equipButton})`;   // (a blank button for now)
