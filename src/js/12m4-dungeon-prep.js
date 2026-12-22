import {CFG} from './00-settings.js';
import {ROSTER, S, esc, faceOf, fmt, save} from './01-basics.js';
import {buzz} from './02-mine.js';
import {WORKERS} from './05-mine-helpers.js';
import {renderInventory, screenBody} from './06-upgrades-inventory-shop.js';
import {UI} from './07a-ui-kit.js';
import {EQUIP} from './09-pond-tools-equipment.js';
import {itemOf} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {workerPicture} from './12-gacha.js';
import {WORKERINFO} from './12-workers.js';
import {CREW} from './12a-crew.js';
import {HEALTH} from './12d-health-layers-goals-collection.js';
import {itemPic} from './12e-finds-places.js';
import {DUNGEON} from './12m-dungeon.js';
import {DGMOVES} from './12m3-dungeon-moves.js';
import {DGSETS} from './12m5-dungeon-loadouts.js';
import {DGHALL} from './12o-dungeon-hall.js';
import {MSG} from './13a-messages.js';
// ----- THE DUNGEON'S GETTING-READY SCREEN (Enter / Daily open it; Start begins the run) -----
// Who comes along, the charms and gear, and which food to take (no more than CFG.dungeon.prep.food bits).
// plan: what you asked for ({daily, party: [Worker ids], food: {id: n}}). setup() works out from it what you can
// really have right now (someone is busy or hurt, food is used up, a curse forbids eating), and why. The screen
// shows that and the run starts with that, so the two can't differ.
// What you picked last is remembered: S.dungeon.last = {party, food} (not picked yet: the
// strongest Workers, the best food).
export const DGPREP = {
  plan: null,
  C(){ return CFG.dungeon.prep; },

  // ----- What you can have -----
  // How hard mine Worker i hits (medals count).
  hits(i){ return EQUIP.attack(i) * (1 + (CREW.at('mine', i).medals || 0) * CFG.dungeon.marks.medalAtk); },
  // The free mine Workers still standing (ids), strongest first: how hard they hit × how much they can take.
  strongest(){
    const score = i => this.hits(i) * HEALTH.now(i) / (1 - EQUIP.defence(i));
    return CREW.free('mine').filter(i => HEALTH.now(i) > 0).map(i => ({id: CREW.at('mine', i).id, n: score(i)}))
      .sort((a, b) => b.n - a.n).map(x => x.id);
  },
  room(){ return DUNGEON.partySize() - 1; },   // (how many Workers fit next to the miner)
  foods(){ return Object.keys(CFG.boss.heal).filter(id => S.inv[id] > 0).sort((a, b) => CFG.boss.heal[b] - CFG.boss.heal[a]); },
  count(food){ return Object.values(food).reduce((a, b) => a + b, 0); },
  // The food asked for, as far as you still have it; what's missing is made up with the best of the rest.
  pack(want, total = this.count(want)){
    const food = {}, add = (id, n) => { if(n > 0) food[id] = (food[id] || 0) + n; }, left = () => Math.min(total, this.C().food) - this.count(food);
    for(const [id, n] of Object.entries(want)) add(id, Math.min(n, S.inv[id] || 0, left()));
    for(const id of this.foods()) add(id, Math.min(S.inv[id] - (food[id] || 0), left()));
    return food;
  },
  // The curses this run will have: the day's own for the Daily, else the ones you picked.
  curses(daily){ return daily ? DUNGEON.today().curses : DUNGEON.data().curses; },

  // The run as it would start now: {daily, party, food, curses, noFood, stop (why it can't start), notes: [text]}.
  setup(P = this.plan){
    if(!P) return null;
    const name = id => { const w = ROSTER.byId(id); return w && CREW.index(w) >= 0 ? WORKERINFO.name(w.job, CREW.index(w)) : w?.name || ''; };
    const notes = [], able = this.strongest(), want = P.party.slice(0, this.room());
    const spare = able.filter(id => !want.includes(id)), party = [];
    for(const id of want){
      if(able.includes(id)){ party.push(id); continue; }
      const other = spare.shift(); if(other != null) party.push(other);
      if(name(id)) notes.push(`${name(id)} can't come${other != null ? `: ${name(other)} goes instead` : ''}`);
    }
    const curses = this.curses(P.daily), noFood = curses.some(id => DUNGEON.curse(id)?.noFood);
    const food = noFood ? {} : this.pack(P.food);
    if(!noFood && Object.entries(P.food).some(([id, n]) => (food[id] || 0) < n)) notes.push('Some of your food is used up');
    const D = DUNGEON.data(), B = CFG.dungeon.links.barricade;
    if(!P.daily && D.barricade && !DUNGEON.canBarricade()) notes.push(`No barricade: ${fmt(S.inv[B.log] || 0)}/${B.logs} oak logs`);
    const stop = HEALTH.now('miner') <= 0 ? 'The miner is knocked out' : '';
    if(stop) notes.unshift(stop);
    for(const m of DUNGEON.partyFor(party)){
      const hp = DUNGEON.hp(m), full = DUNGEON.full(m);
      if(hp > 0 && hp < full * this.C().hurt) notes.push(`${m.who === 'miner' ? 'The miner' : m.name} is hurt: ${fmt(hp)}/${fmt(full)} health`);
    }
    return {daily: P.daily, party, food, curses, noFood, stop, notes};
  },
  // What the run takes along, to see if it's still what the screen shows.
  key(U){ return JSON.stringify([U.party, U.food, U.curses, !U.daily && DUNGEON.barricadeOn() && DUNGEON.canBarricade()]); },

  // What to ask for to start with: your last picks (nothing picked yet: the strongest Workers, the best food).
  first(daily){
    const last = DUNGEON.data().last;
    return {daily, party: [...(last?.party || this.strongest().slice(0, this.room()))], food: {...(last?.food || this.pack({}, this.C().food))}};
  },

  // ----- What you do on it -----
  open(daily = false){
    if(DUNGEON.run) return;
    SLOTPOP.close(); DGHALL.look(null);
    if(HEALTH.now('miner') <= 0) return MSG.tip('The miner is too hurt', 'Heal up first', {icon: 'cookedFish'});
    if(daily && DUNGEON.data().daily === DUNGEON.today().key) return;
    this.plan = this.first(daily);
    DUNGEON.fill();
  },
  // Go again (the start screen): straight into a run with your last setup. Something to know first (someone is hurt,
  // food is used up ...)? Then the getting-ready screen opens, which says what.
  // (Also on the loot and defeat screens: those are closed first.)
  again(){
    if(DUNGEON.run?.phase === 'lost') DUNGEON.finish();
    DUNGEON.home = null;
    if(DUNGEON.run || !DUNGEON.data().last?.party) return;
    SLOTPOP.close(); this.plan = this.first(false);
    const U = this.setup(); if(U.notes.length) return DUNGEON.fill();
    this.shown = this.key(U); this.start();
  },
  // The start screen's line about it: who and what would come along ('' before your first run).
  lastLine(){
    if(!DUNGEON.data().last?.party) return '';
    const U = this.setup(this.first(false)), D = DUNGEON.data(), worn = D.worn.slice(0, DUNGEON.slots()).filter(Boolean).length;
    return `<div class="dagain"><span class="dminer small"></span>${U.party.map(id => WORKERINFO.icon(CREW.index(ROSTER.byId(id)))).join('')}
      <span>Food ${this.count(U.food)}/${this.C().food} · Charms ${worn}/${DUNGEON.slots()}${U.curses.length ? ` · Curses ${U.curses.length}` : ''}</span></div>`;
  },
  // Your new pick ('party' or 'food'), remembered for next time.
  // (also: another one that was changed along with it, see DGSETS.use)
  set(what, v, also){
    this.plan[what] = v; const last = DUNGEON.data().last ||= {};
    for(const k of [what, also]) if(k) last[k] = Array.isArray(this.plan[k]) ? [...this.plan[k]] : {...this.plan[k]};
    save(); DUNGEON.fill();
  },
  // A Worker in or out of the party (only as many as there's room for).
  pick(id){
    const U = this.setup(); if(!U) return;
    if(U.party.includes(id)) return this.set('party', U.party.filter(x => x !== id));
    if(U.party.length >= this.room()) return MSG.tip('The party is full', 'Tap someone to leave them home');
    this.set('party', [...U.party, id]);
  },
  best(){ if(this.plan) this.set('party', this.strongest().slice(0, this.room())); },
  // One more (n = 1) or one less (n = -1) of a food ("id:n").
  feed(v){
    const U = this.setup(); if(!U || U.noFood) return;
    const [id, d] = v.split(':'), n = +d, have = U.food[id] || 0, full = this.count(U.food) >= this.C().food;
    if(n > 0 && (full || have >= (S.inv[id] || 0))) return MSG.tip(full ? `Only ${this.C().food} bits of food` : 'No more of that', '', {icon: 'cookedFish'});
    const food = {...U.food, [id]: Math.max(0, have + n)}; if(!food[id]) delete food[id];
    this.set('food', food);
    if(n > 0 && SLOTPOP.el) this.count(food) < this.C().food ? this.choose() : SLOTPOP.close();   // (its window stays open until every slot is full)
  },
  // Every slot filled: what's in them stays, the best food in the empty ones.
  fillUp(){ const U = this.setup(); if(U && !U.noFood) this.set('food', this.pack(U.food, this.C().food)); },
  // An empty food slot: the cooked food you have left, to put in it.
  choose(anchor = screenBody().querySelector('[data-dgslot]')){
    const U = this.setup(); if(!U || !anchor) return;
    const left = this.foods().filter(id => S.inv[id] > (U.food[id] || 0));
    SLOTPOP.custom(anchor, 'Food', `<div class="poplist popin">${left.map(id => `<button class="poprow" data-dgfood="${id}:1">${itemPic(id, S.inv[id] - (U.food[id] || 0))}<span class="rtext"><b>${esc(itemOf(id)?.name || id)}</b><small>Heals ${CFG.boss.heal[id]}</small></span></button>`).join('')
      || '<p class="placenote">No more cooked food</p>'}</div>`);
  },
  // Healing the whole party with cooked food: who (the miner, everyone going, and anyone you picked who's injured: a
  // full meal gets them back at once) and what it takes: {hurt (how many aren't at full health), food: {id: n}, hp:
  // {who: health after it}}. The smallest helpings go first, and food packed for the run is only used when the rest
  // runs out.
  mending(){
    const U = this.setup(); if(!U) return null;
    const down = this.plan.party.filter(id => { const w = ROSTER.byId(id); return !U.party.includes(id) && w?.job === 'mine' && (w.injured > Date.now() || HEALTH.now(CREW.index(w)) <= 0); });
    const mine = U.party.filter(id => this.plan.party.includes(id)), others = U.party.filter(id => !mine.includes(id)).slice(down.length);   // (whoever stands in for them stays home then)
    const small = this.foods().reverse(), helpings = [...small.map(id => [id, S.inv[id] - (U.food[id] || 0)]), ...small.map(id => [id, U.food[id] || 0])];
    const out = {hurt: 0, food: {}, hp: {}};
    for(const who of ['miner', ...mine, ...down, ...others]){
      const m = {who}, full = DUNGEON.full(m), start = down.includes(who) ? 0 : DUNGEON.hp(m); if(start >= full) continue;
      out.hurt++; let hp = start; const ate = [];
      for(const h of helpings) while(h[1] > 0 && hp < full){ h[1]--; hp += CFG.boss.heal[h[0]]; ate.push(h); }
      if(down.includes(who) && hp < full){ for(const h of ate) h[1]++; continue; }   // (not enough to get them up: don't waste it)
      if(!ate.length) continue;
      out.hp[who] = Math.min(full, hp); for(const [id] of ate) out.food[id] = (out.food[id] || 0) + 1;
    }
    return out;
  },
  mend(){
    const X = this.mending(); if(!X || !Object.keys(X.hp).length) return;
    for(const [id, n] of Object.entries(X.food)) S.inv[id] -= n;
    for(const [key, hp] of Object.entries(X.hp)){
      const m = {who: key === 'miner' ? key : +key}, done = hp >= DUNGEON.full(m);
      DUNGEON.setHp(m, done ? null : hp); if(done && m.who !== 'miner') ROSTER.byId(m.who).injured = 0;
    }
    CREW.memo.clear(); WORKERS.colorKey = null; buzz(20, 'drop'); renderInventory(); save(); DUNGEON.fill();
  },
  // The line for it: what it would use, or nothing when everyone's fine.
  mendLine(){
    const X = this.mending(); if(!X.hurt) return '';
    const uses = Object.entries(X.food).map(([id, n]) => itemPic(id, n)).join('');
    return `<p class="dpnote dpmend"><span>${uses ? 'Heal the party' : 'No cooked food to heal with'}</span>${uses}${uses ? UI.buy('dgmend', 'Heal') : ''}</p>`;
  },
  // Heal just the miner, from the start screen.
  heal(who){ const i = DUNGEON.at({who}); if(i === -1) return; HEALTH.feed(i); DUNGEON.fill(); },
  start(){
    const U = this.setup(); if(!U || U.stop) return;
    if(this.key(U) !== this.shown){ DUNGEON.fill(); return MSG.tip('Something changed', 'Check your party and food'); }   // (since it was last drawn)
    (DUNGEON.data().last ||= {}).party ||= [...this.plan.party];   // (so Go again has someone to take, also if you never picked)
    DUNGEON.enter(U.daily, 1, U);
  },
  back(){ this.plan = null; DUNGEON.fill(); },
  // Health comes back, food gets used and Workers get jobs while you're looking: checked again every second.
  timer: 0,
  step(dt){ if(DUNGEON.run || DUNGEON.home || (this.timer += dt) < 1) return; this.timer = 0; DUNGEON.fill(); },

  // ----- The screen -----
  note(text, heal = ''){ return `<p class="dpnote"><span>${esc(text)}</span>${heal ? UI.buy('dgheal', 'Heal', {value: heal, off: !HEALTH.hasFood()}) : ''}</p>`; },
  // Keeps a row of things up to date ([{key, html, x}]): only what changed is drawn again, so a row stays where
  // you scrolled it and the pictures don't blink. (x: where along the stage it stands.)
  row(box, items){
    const old = new Map([...box.children].map(el => [el.dataset.key, el])), keys = new Set(items.map(it => String(it.key)));
    for(const [key, el] of old) if(!keys.has(key)) el.remove();
    items.forEach((it, k) => {
      let el = old.get(String(it.key));
      if(!el || el.drawn !== it.html){
        const t = document.createElement('template'); t.innerHTML = it.html.trim();
        const now = t.content.firstElementChild; now.dataset.key = it.key; now.drawn = it.html;
        if(el) el.replaceWith(now); el = now;
      }
      if(it.x != null) el.style.setProperty('--x', it.x + '%');
      if(box.children[k] !== el) box.insertBefore(el, box.children[k] || null);
    });
  },
  // A stage with the party on it (hopping; tap one to move them to the front or back row), the Workers to pick from, the loadout tiles, the food, and Start.
  fill(){
    const U = this.setup(), D = DUNGEON.data(), C = CFG.dungeon, body = screenBody(), party = DUNGEON.partyFor(U.party);
    if(!body.querySelector('.dprepwin')){
      body.innerHTML = `<div class="furnace dungeonwin dprepwin">
        <div class="dpart" data-part="title"></div><div class="dsets"></div><div class="dprep"></div><div class="dpart" data-part="notes"></div>
        <div class="dprow"><p class="lhead" data-part="workers"></p>${UI.buy('dgbest', 'Pick best')}</div><div class="dpicks"></div>
        <p class="lhead">Gear</p><div class="dtiles"></div>
        <div class="dprow"><p class="lhead" data-part="foodhead"></p><div data-part="fill"></div></div><div class="dpslots"></div><div class="dpart" data-part="nofood"></div>
        <div class="dpart" data-part="syn"></div><div class="ddoors" data-part="go"></div></div>`;
      DUNGEON.shown = null;   // (the other screens draw themselves again after this one)
    }
    this.shown = this.key(U);
    const part = (id, html) => { const el = body.querySelector(`[data-part=${id}]`); if(el.drawn !== html){ el.innerHTML = html; el.drawn = html; } };
    const row = (sel, items) => this.row(body.querySelector(sel), items);
    const bar = (hp, max) => `<span class="cbar"><i style="width:${Math.max(0, hp / max * 100)}%"></i></span>`;

    // The title; for the Daily also what's waiting there: its floor's slimes and its own curses.
    if(U.daily){
      const f = DUNGEON.today().floor, t = DUNGEON.trait(f), loot = U.curses.reduce((n, id) => n + (DUNGEON.curse(id).loot || 0), 0);
      part('title', `<p class="sockinfo wcap"><b>Daily challenge: floor ${f}</b></p>
        <p class="sockinfo dpday">${esc(DUNGEON.theme(f).name)}${t ? ` (<span data-info="trait:${t.id}">${esc(t.name)}</span>)` : ''}<br>
        Curses: ${U.curses.map(id => `<span class="bad" data-info="curse:${id}">${esc(DUNGEON.curse(id).name)}</span>`).join(', ')} (loot +${Math.round(loot * 100)}%)</p>`);
    } else part('title', '<p class="sockinfo wcap"><b>Get ready</b></p>');
    row('.dsets', DGSETS.items());
    part('notes', U.notes.map(n => this.note(n)).join('') + this.mendLine());

    row('.dprep', party.map((m, i) => { const w = m.who === 'miner' ? null : ROSTER.byId(m.who);
      const back = m.row === 'back', name = esc(m.name);
      return {key: m.who, x: (i + 1) / (party.length + 1) * 100, html: `<button class="dpf${back ? ' back' : ''}" data-dgrow="${m.who}" data-info="dgmark:${m.who}" aria-label="${name}: ${back ? 'back' : 'front'} row" style="--d:${(i * 0.37) % 1.3}s">${w ? `<img class="dworker" alt="" data-look="${w.look ?? 0}" data-face="${faceOf(w)}">` : '<span class="dminer small"></span>'}<i class="dpshadow"></i></button>`}; }));
    for(const img of body.querySelectorAll('.dprep .dworker:not([src])')) workerPicture(+img.dataset.look, +img.dataset.face || 0).then(src => { img.src = src; });

    const all = CREW.free('mine');
    part('workers', `Workers ${U.party.length}/${this.room()}`);
    row('.dpicks', all.length ? all.map(i => { const w = CREW.at('mine', i), name = esc(WORKERINFO.name('mine', i)), mv = DGMOVES.of({who: w.id});
      return {key: w.id, html: `<button class="dpick${U.party.includes(w.id) ? ' on' : ''}" data-dgpick="${w.id}" data-info="dgmark:${w.id}"${HEALTH.now(i) <= 0 ? ' disabled' : ''} aria-label="${name}">${WORKERINFO.icon(i)}<b>${name}</b>
        <small><i>Atk ${this.hits(i).toFixed(1)}</i> ${fmt(HEALTH.now(i))}/${fmt(HEALTH.full(i))}</small>${bar(HEALTH.now(i), HEALTH.full(i))}<small class="dpmove">${esc(mv?.name || '')}</small></button>`}; })
      : [{key: 'none', html: '<p class="placenote">No free mine Workers: the miner goes alone</p>'}]);

    // The loadout tiles. (The Daily has its own curses and no barricade, so those two aren't there.)
    const pic = src => `<img alt="" src="${src}" style="width:calc(9*var(--sp))">`, none = '<span class="dtnone">-</span>';
    const tile = (key, attrs, on, icons, label, badge = '') => ({key, html: `<button class="dtile${on ? ' on' : ''}" ${attrs}>${badge ? `<i class="dtbadge">${badge}</i>` : ''}<span class="dtic">${icons}</span><span>${label}</span></button>`});
    const worn = D.worn.slice(0, DUNGEON.slots()).map(id => DUNGEON.charm(id)).filter(Boolean), gear = C.gear.pieces.filter(p => DUNGEON.gearOf(p.id));
    const tiles = [tile('charms', 'data-dgcharms="1" aria-label="Charms"', worn.length, worn.map(c => pic(c.icon)).join('') || none, `Charms ${worn.length}/${DUNGEON.slots()}`),
      tile('gear', 'data-dggear="1" aria-label="Boss gear"', gear.length, gear.slice(0, 3).map(p => pic(DUNGEON.gearIcon(p))).join('') || none, `Gear ${gear.length}/${C.gear.pieces.length}`)];
    if(!U.daily){
      const bonus = DUNGEON.cursed('loot'), B = C.links.barricade, can = DUNGEON.canBarricade();
      tiles.push(tile('curses', 'data-dgcurses="1" aria-label="Curses"', D.curses.length, pic(DUNGEON.skullIcon()) + (D.curses.length ? `<b>${D.curses.length}</b>` : ''), 'Curses', bonus ? `+${Math.round(bonus * 100)}%` : ''),
        tile('barr', `data-dgbarr="1" data-info="dgbarr"${can || D.barricade ? '' : ' disabled'}`, D.barricade && can, pic(itemOf(B.log)?.icon || ''), 'Barricade', D.barricade && can ? 'ON' : ''));
    }
    row('.dtiles', tiles);

    const taken = this.count(U.food), foods = U.noFood ? [] : this.foods();
    part('foodhead', `Food ${taken}/${U.noFood ? 0 : this.C().food}`);
    part('fill', foods.length ? UI.buy('dgfill', 'Fill', {off: taken >= this.C().food || !foods.some(id => S.inv[id] > (U.food[id] || 0))}) : '');
    // The food slots: tap a full one to empty it, an empty one to choose what goes in.
    const packed = foods.flatMap(id => Array(U.food[id] || 0).fill(id));
    row('.dpslots', foods.length ? Array.from({length: this.C().food}, (_, k) => { const id = packed[k];
      return {key: k, html: id ? `<button class="dpslot on" data-dgfood="${id}:-1" data-info="item:${id}" aria-label="${esc(itemOf(id)?.name || id)}: take it out">${itemPic(id)}<small>+${CFG.boss.heal[id]}</small></button>`
        : '<button class="dpslot" data-dgslot="1" aria-label="Empty food slot">+</button>'}; }) : []);
    part('nofood', U.noFood ? '<p class="placenote">Hungry curse: no eating, food stays home</p>' : foods.length ? '' : '<p class="placenote">No cooked food: cook some to heal in the dungeon</p>');
    part('syn', `<p class="sockinfo dsynline">Synergies: ${DUNGEON.synLine(party)}</p>`);
    part('go', UI.buy('dungeon', 'Start', {value: 'start', off: !!U.stop}) + UI.buy('dungeon', 'Back', {value: 'back'}));
  },
};
