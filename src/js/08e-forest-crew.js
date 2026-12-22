import {CFG} from './00-settings.js';
import {$, S, esc, fmt, gain, save} from './01-basics.js';
import {woodcuttingUnlocked} from './06-upgrades-inventory-shop.js';
import {UI} from './07a-ui-kit.js';
import {FOREST} from './08-forest.js';
import {AXEWEAR, REGION, STAMINA, YARD} from './08b-forest-life.js';
import {FWORLD} from './08d-forest-world.js';
import {AXE} from './09-pond-tools-equipment.js';
import {iconSize, itemOf} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {WORKERINFO} from './12-workers.js';
import {CREW} from './12a-crew.js';
import {WTRAITS} from './12a2-traits.js';
import {JOBCREW} from './12a3-job-workers.js';
import {STATS} from './12f-combat.js';
import {AWAY} from './12j-away-daily-ascension.js';
import {CRAFTERS, OFFLINE, OFFLOOT, SKILLS} from './13-skills-offline.js';
import {MSG} from './13a-messages.js';
import {render} from './14-ui-loop.js';
// ===== THE FOREST CREW: WHICH TREES, SPARE AXES, THE STATUS LINE AND TIME AWAY (CFG.forestLife.crew) =====
// What the forest Workers go by. How they walk and chop is FOREST.stepWorkers; their condition and axes are STAMINA
// and AXEWEAR. Saved in S.forestWorld.crew: {off: {tree kind: true}, keep: {log: stop at}, at (when they last worked, by
// the clock), got: {item: n} (what time away brought, told when the Forest opens)}.
export const FCREW = {
  C: () => CFG.forestLife.crew,
  data(){ const D = FWORLD.data(); return D.crew ||= {}; },

  // ---- Which trees ----
  limit(log){ const n = this.data().keep?.[log]; return n ? Math.min(n, YARD.cap(log)) : YARD.cap(log); },
  on(kind){ return !this.data().off?.[kind.id]; },
  wants(kind){ return this.on(kind) && (S.inv[kind.log] || 0) < this.limit(kind.log); },
  nothingWanted(){ return !REGION.kinds().some(k => this.wants(k)); },
  // How much less a tree suits Worker w for being far from the one the camera follows (in steps): the crew stays together.
  apart(w, t){
    const lead = FOREST.focus(); if(!lead || lead === w) return 0;
    return Math.max(0, Math.hypot(t.x - lead.x, t.y - lead.y) / 16 - this.C().near) * 3;
  },
  // The Trees window: every kind your level has reached, switched on or off, and how many logs to stop at.
  openTrees(anchor){
    const here = REGION.kinds();
    SLOTPOP.custom(anchor, 'Trees', `<div class="poplist popin ftrees">${CFG.trees.filter(k => SKILLS.level('woodcutting') >= k.level).map(k => {
      const it = itemOf(k.log), n = this.data().keep?.[k.log] || 0, on = this.on(k);
      return `<div class="poprow${on ? '' : ' eqoff'}"><img alt="" src="${it.icon}"${iconSize(it)}><span class="rtext"><b>${esc(k.name)}</b><small>${fmt(S.inv[k.log] || 0)}/${fmt(this.limit(k.log))}${here.includes(k) ? '' : ' · not in this region'}</small></span>
        ${UI.buy('ftree', on ? 'On' : 'Off', {value: k.id})}${UI.buy('fkeep', n ? 'Stop at ' + fmt(n) : 'No limit', {value: k.log})}</div>`; }).join('')}
      <p class="placenote">Workers leave a tree standing when it's off, or when you have enough of its logs.</p></div>`);
  },
  toggle(id){ const off = this.data().off ||= {}; if(off[id]) delete off[id]; else off[id] = true; save(); this.openTrees(SLOTPOP.anchor); this.hud(); },
  nextKeep(log){ const K = this.C().keep, keep = this.data().keep ||= {}; keep[log] = K[(K.indexOf(keep[log] || 0) + 1) % K.length]; save(); this.openTrees(SLOTPOP.anchor); this.hud(); },

  // ---- The pantry (shared with the Farm and the boats: JOBCREW) ----
  openPantry(anchor){ SLOTPOP.custom(anchor, 'Pantry', `<div class="popin fpantry">${JOBCREW.pantryHtml()}<p class="sockinfo"><small>Shared by your Forest, Farm and Fishing Workers. When it's empty, Forest Workers eat the cooked food in your Inventory.</small></p></div>`); },
  stocked(){ if(document.querySelector('.fpantry')) this.openPantry(SLOTPOP.anchor); this.hud(); },

  // ---- Axes ----
  // Forest Worker i without an axe takes the best spare they may use. False: there is none (or you chose No axe).
  equip(i){
    const r = WORKERINFO.rec(i, 'forest'); if(r.axe === 'none') return false;
    const best = this.spare(i); if(best) r.axe = best.id;
    return !!best;
  },
  spare(i){ return AXE.list().filter(t => AXE.ok(t) && WORKERINFO.axesFree(t.id, i) > (WORKERINFO.rec(i, 'forest').axe === t.id ? 1 : 0)).sort((a, b) => b.chop - a.chop)[0] || null; },
  equipAll(){ for(const i of CREW.home('forest')){ const r = WORKERINFO.rec(i, 'forest'); if(r.axe === 'none') r.axe = null; if(!WORKERINFO.forestAxe(i)) this.equip(i); } save(); render(); this.hud(); },
  // The axe to make when there's no spare: the best you have everything for, or else the simplest.
  toMake(){
    const ok = AXE.list().filter(t => AXE.ok(t)).sort((a, b) => b.chop - a.chop), anvil = CRAFTERS.anvil;
    return ok.find(t => { const rec = anvil.recipe(t.id); return rec && !anvil.short(rec).length; }) || ok.at(-1);
  },
  checkIn: 0,
  step(dt){
    if((this.checkIn -= dt) > 0) return; this.checkIn = 1;
    for(const i of CREW.home('forest')) if(!WORKERINFO.forestAxe(i)) this.equip(i);
  },

  // ---- What the crew is doing, or what's in the way: {id, text, button} ----
  state(){
    const crew = CREW.home('forest'), name = i => WORKERINFO.name('forest', i), find = (station, id) => UI.buy('wsfind', 'Find', {value: `${station}::${id}`});
    if(!crew.length) return {id: 'nobody', bad: true, text: 'No Workers here', button: UI.buy('fcrew', 'Crew')};
    if(FWORLD.fight) return {id: 'fight', text: 'Fighting the boss'};
    const bare = crew.filter(i => !WORKERINFO.forestAxe(i));
    if(bare.length){
      const text = bare.length > 1 ? `${bare.length} Workers have no axe` : `${name(bare[0])} has no axe`;
      return {id: 'axe', bad: true, text, button: bare.some(i => this.spare(i)) ? UI.buy('faxeall', 'Equip') : find('anvil', this.toMake().id)};
    }
    if(!STAMINA.meals() && crew.some(i => STAMINA.of(i) <= 0)) return {id: 'food', bad: true, text: 'Tired: no food left', button: find('cooking', 'cookedFish')};
    if(this.nothingWanted()) return {id: 'full', bad: true, text: REGION.kinds().some(k => this.on(k)) ? 'Enough logs for now' : 'All trees are off', button: UI.buy('ftrees', 'Trees')};
    const last = crew.find(i => AXEWEAR.left(i) <= this.C().spare && !this.spare(i));
    if(last != null) return {id: 'last', bad: true, text: `${name(last)}: last axe, ${AXEWEAR.left(last)} trees left`, button: find('anvil', this.toMake().id)};
    return {id: 'work', text: 'Chopping ' + REGION.kinds().filter(k => this.wants(k)).map(k => k.name.toLowerCase()).join(', ')};
  },
  // The line at the bottom of the view (only drawn again when it changes, so a tap never lands on a button just replaced).
  hud(){
    const el = $('forestStatus'); if(!el) return;
    const st = this.state(), html = `<span>${esc(st.text)}</span>${st.button || ''}`;
    if(el.dataset.h !== html){ el.dataset.h = html; el.dataset.state = st.id; el.classList.toggle('bad', !!st.bad); el.innerHTML = html; }
  },

  // ---- Time away ----
  // By the clock, like the Farm Workers (JOBCREW.catchUp): after a gap (the game closed, or its tab hidden) each Worker
  // goes on tree by tree at the away share of playing, up to the time-away limit. Food, axes, the trees you chose and
  // the log caps count as always. Straight to your Inventory.
  awayRate(){ return Math.min(this.C().awayMost, this.C().away * OFFLOOT.speed() * 100 / CFG.offline.speed); },
  catchUp(){
    if(!woodcuttingUnlocked()) return;
    const D = this.data(), now = Date.now(), gap = (now - (D.at ?? now)) / 1000; D.at = now;
    if(gap >= CFG.offline.minSeconds) this.work(Math.min(gap, AWAY.maxHours() * 3600) * this.awayRate());
  },
  // Each Worker chops for so many seconds, played out tree by tree without walking about (whoever is furthest behind goes next).
  work(seconds){
    const F = CFG.forest, D = this.data(), crew = CREW.home('forest').map(i => ({i, t: 0})), quiet = OFFLINE.quiet, got = D.got ||= {};
    const take = (id, n) => { const k = CFG.wood.some(l => l.id === id) ? YARD.add(id, n) : (gain(id, n), n); if(k > 0) got[id] = (got[id] || 0) + k; };
    const R = REGION.current().trees, forage = REGION.current().forage;
    OFFLINE.quiet = true;
    try{
      while(crew.length){
        const w = crew.reduce((a, b) => b.t < a.t ? b : a), stop = () => crew.splice(crew.indexOf(w), 1);
        if(w.t >= seconds){ stop(); continue; }
        if(!WORKERINFO.forestAxe(w.i)) this.equip(w.i);
        const axe = WORKERINFO.forestAxe(w.i), kinds = REGION.kinds().filter(k => this.wants(k));
        if(!axe || !kinds.length){ stop(); continue; }
        let roll = Math.random() * kinds.reduce((n, k) => n + (R[k.id] || 1), 0);
        const kind = kinds.find(k => (roll -= R[k.id] || 1) < 0) || kinds[0];
        const speed = axe.chop * Math.max(0.2, 1 + (STATS.of('forest', w.i, 'power') + STATS.of('forest', w.i, 'speed')) / 100) * FWORLD.chopMult();
        const chop = kind.chop / speed;
        w.t += chop / STAMINA.use(w.i, chop, kind) + this.C().between;
        if(w.t > seconds && Math.random() < (w.t - seconds) / (chop + this.C().between)){ stop(); continue; }   // (the tree they were at: its share of a tree)
        SKILLS.add('woodcutting', CFG.logXp * kind.xp);
        WTRAITS.count(WORKERINFO.rec(w.i, 'forest'), 'trees');
        FWORLD.felled();
        take(kind.log, FOREST.roll(F.logDrops));
        if(Math.random() < CFG.nest.nestChance) take('birdNest', 1);
        if(Math.random() < CFG.nest.chestChance) take('chest', 1);
        if(Math.random() < F.rocksPerChunk / F.treesPerChunk) take(F.rockGives, FOREST.roll(F.rockDrops));
        if(Math.random() < F.bushesPerChunk / F.treesPerChunk) take(forage[Math.floor(Math.random() * forage.length)], FOREST.roll(F.bushDrops));
      }
    } finally { OFFLINE.quiet = quiet; }
    if(FOREST.open()) this.report();
  },
  // What time away brought, told once (and, with nobody here, that Workers have to come first).
  report(){
    const D = this.data(), got = Object.entries(D.got || {}); D.got = null;
    const logs = got.filter(([id]) => CFG.wood.some(l => l.id === id));
    if(logs.length) MSG.tip(`Away: ${fmt(logs.reduce((n, [, k]) => n + k, 0))} logs`, logs.map(([id, n]) => `${fmt(n)} ${itemOf(id).name}`).join(', '), {icon: logs[0][0], good: true});
    else if(!CREW.count('forest')) MSG.tip('No Workers here yet', 'Move Workers to the Forest in the Crew window');   // (only Workers chop)
  },
};
