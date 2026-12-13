import {CFG, SPRITES, spriteSize} from './00-settings.js';
import {$, GOLD, S, dayNumber, esc, fmt, fullArea, gain, money, randomInt, save, seededRng, tally} from './01-basics.js';
import {COINS, M, ORE_FLY, buzz, rollCoins, tapDamage} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {MOVE, drawCounters} from './04-movement.js';
import {ENCOUNTER, LAYER, SLIMES, WORKERS} from './05-mine-helpers.js';
import {renderInventory, screenBody} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {AREATOOL, EQUIP, awayFromMine} from './09-pond-tools-equipment.js';
import {make, pixelIcon} from './10-items-pictures.js';
import {EXPED} from './12-workers-expeditions.js';
import {CREW} from './12a-crew.js';
import {WTRAITS} from './12a2-traits.js';
import {ORDERS} from './12b-orders.js';
import {LAYERRULE} from './12d-health-layers-goals-collection.js';
import {itemPic} from './12e-finds-places.js';
import {BONUS} from './12h-bonus.js';
import {INBOX} from './12i-inbox.js';
import {OFFLINE, SKILLS, minerHp} from './13-skills-offline.js';
import {render} from './14-ui-loop.js';
// ===== COMBAT (see CFG.combat) =====
// What makes fights more than a stat check:
//   STATS     the five stats everyone has (atk, def, hp, speed, power), and turning old saves' stats into them
//   ROLES     a Worker's role: Miner, Fighter, Guard or Medic
//   FX        damage numbers and hit feedback (flashes, shakes)
//   BLOCK     the shield button: block (half damage) or, timed well, parry (none, and a counter hit)
//   TRAITS    enemy behaviours (splitter, armoured, healer, thief, bomber) and elite enemies
//   THREAT    the threat meter: breaking blocks fills it, full = an enemy wave
//   TROPHIES  a trophy for each boss beaten the first time: a lasting stat for everyone
//   BOUNTIES  the bounty board (side menu): three daily jobs with rewards
export const COMBAT = () => CFG.combat;
export const STAT_NAMES = {atk: 'attack', def: 'defence', hp: 'HP', speed: 'speed', power: 'mining power'};
const statText = (stat, v) => `+${v}${stat === 'hp' ? '' : '%'} ${STAT_NAMES[stat]}`;

// Elite loot pictures (drawn placeholders, 11×12 like the ore pictures, until there are sprites).
(() => {
  const set = (id, rows, pal) => { const it = CFG.eliteLoot.find(e => e.id === id); if(it) it.icon = pixelIcon(rows, {O: '#000', W: '#fff', ...pal}); };
  const own = id => { const it = CFG.eliteLoot.find(e => e.id === id), pic = SPRITES[id]; if(it && pic) Object.assign(it, {icon: pic, ...spriteSize(id)}); };
  // Your sprites (each at its own size):
  for(const id of ['royalGel', 'slimeCrown', 'shadowEye']) own(id);
  set('prismCore',  ['....OOO....', '...OCWCO...', '..OCCWCCO..', '.OCCCCCCPO.', '..OCCCCPO..', '...OCCPO...', '....OPO....', '.....O.....'], {C: '#9fe8f0', P: '#5a9ad8'});
  set('emberHeart', ['.OOO.OOO...', 'OROROROR...', 'ORRRRRRRO..', 'ORYRRRRRO..', '.ORRRRRO...', '..ORRRO....', '...ORO.....', '....O......'].map(r => r.padEnd(11, '.')), {R: '#e0401a', Y: '#ffc94a'});
  set('voidFang',   ['OO.........', 'OVO........', 'OVVO.......', '.OVVO......', '.OVWVO.....', '..OVVVO....', '..OVVVVO...', '...OOOOOO..'], {V: '#4a2a6a', W: '#b88af0'});
  set('starShard',  ['.....O.....', '....OYO....', 'OOOOYWYOOOO', '.OYYYYYYYO.', '..OYYYYYO..', '.OYYOOOYYO.', 'OYOO...OOYO', 'OO.......OO'], {Y: '#ffe07a'});
})();

// ----- STATS -----
export const STATS = {
  ids: ['atk', 'def', 'hp', 'speed', 'power'],
  // A Worker's own, wherever they are ('mine', 'forest', 'bench'): ticket buffs, their upgrade levels and their trait.
  own(area, i, stat){
    const r = EXPED.rec(i, area), U = CFG.expeditions.workerUpgrade;
    return Math.round((r.perks?.mods?.[stat] || 0) * (1 + (r.up || 0) * U.perks)) + (r.up || 0) * (U[stat] || 0)   // (their buffs grow with their level)
      + WTRAITS.stat(r, area, stat);
  },
  // Everyone's: boss trophies and finished collection sets.
  team(stat){ return BONUS.of(stat); },
  // A Worker away from the mine (forest, bench): their own and everyone's (no gear or role there).
  of(area, i, stat){ return this.own(area, i, stat) + this.team(stat); },
  // Old saves: the stats there used to be (critical hits, attack speed) and proficiencies, turned into the five.
  // Critical hit chance and damage → attack, attack speed → speed; a Mining proficiency → mining power, a Combat
  // one → attack, any other → speed (running stations, chopping).
  migrate(){
    if(S.statsV >= 2) return;
    const fix = m => {
      if(!m) return;
      if(m.critRate) m.atk = (m.atk || 0) + Math.round(m.critRate * 0.6);
      if(m.critDmg) m.atk = (m.atk || 0) + Math.round(m.critDmg * 0.25);
      if(m.atkSpeed) m.speed = (m.speed || 0) + m.atkSpeed;
      delete m.critRate; delete m.critDmg; delete m.atkSpeed;
      for(const k of Object.keys(m)) if(!m[k]) delete m[k];
    };
    const fixPerks = p => {
      if(!p) return;
      fix(p.mods ||= {});
      if(p.prof){ const st = {mining: 'power', combat: 'atk'}[p.prof.skill] || 'speed'; p.mods[st] = (p.mods[st] || 0) + (p.prof.value || 0); delete p.prof; }
    };
    for(const p of S.workerPerks || []) fixPerks(p);
    for(const area of ['forest', 'bench']) for(const r of S.crew?.[area] || []) fixPerks(r?.perks);
    for(const w of S.workers || []) fixPerks(w.perks);      // (in case the roster came first)
    for(const sk of S.socketed || []) fix(sk.mods);
    S.statsV = 2;
  },
};

// ----- ROLES (see CFG.combat.roles) -----
// Each Worker's role is in their record (see ROSTER); Miner if none picked yet.
export const ROLES = {
  of(i){ return CREW.at('mine', i)?.role || 'miner'; },
  set(i, role){
    const w = CREW.at('mine', i);
    if(!COMBAT().roles[role] || !w) return;
    w.role = role;
    EQUIP.memo.clear(); save();
  },
  mod(i, stat){ return COMBAT().roles[this.of(i)]?.mods?.[stat] || 0; },
  // A role's little picture (drawn placeholders: a pickaxe, a sword, a shield, a red cross).
  pics: {
    miner:   pixelIcon(['.....OOO.', '....OSSSO', '...OSOOSO', '..OWO..O.', '.OWO.....', 'OWO......', 'OO.......'], {O: '#000', S: '#c8ccd4', W: '#9a5a2a'}, true),
    fighter: pixelIcon(['......OO', '.....OSO', '....OSO.', 'O..OSO..', 'OOOSO...', '.OYO....', 'OYOOO...', 'OO......'], {O: '#000', S: '#e4e8f0', Y: '#c9813a'}, true),
    guard:   pixelIcon(['OOOOOOO', 'OBBWBBO', 'OBBWBBO', 'OWWWWWO', 'OBBWBBO', '.OBWBO.', '..OOO..'], {O: '#000', B: '#2f63d8', W: '#d8dce4'}, true),
    medic:   pixelIcon(['.OOOOO.', 'OWWRWWO', 'OWWRWWO', 'ORRRRRO', 'OWWRWWO', 'OWWRWWO', '.OOOOO.'], {O: '#000', W: '#fff', R: '#e0303a'}, true),
  },
  size: {miner: [9, 7], fighter: [8, 8], guard: [7, 7], medic: [7, 7]},
  pic(role){ const [w, h] = this.size[role]; return `<img class="rolepic" alt="${esc(COMBAT().roles[role].name)}" src="${this.pics[role]}" style="width:calc(${w}*var(--sp));height:calc(${h}*var(--sp))">`; },
  // The role buttons in a Worker's window (w: their record; the picked one lit), and what it does. (A role only
  // matters in the mine, but it's kept wherever they go.)
  html(w){
    const R = COMBAT().roles, cur = w.role || 'miner';
    const mods = Object.entries(R[cur].mods || {}).map(([k, v]) => statText(k, v)).join(', ');
    return `<div class="wroles">${Object.keys(R).map(r => `<button class="rolebtn${r === cur ? ' on' : ''}" data-cwrole="${w.id}:${r}" data-info="role:${r}" title="${esc(R[r].name)}">${this.pic(r)}</button>`).join('')}</div>
      <p class="sockinfo"><b>${esc(R[cur].name)}</b>: ${esc(R[cur].does)}${mods ? ` (${mods})` : ''}</p>`;
  },
  // A Guard close enough to the miner to jump in front of a hit meant for them (or null).
  guardFor(t){
    const G = COMBAT().roles.guard;
    if(Math.random() >= G.guardChance) return null;
    return BOSS.targets().find(x => x.who !== 'miner' && this.of(x.who.wi) === 'guard' && !x.air && Math.abs(x.cx - t.cx) <= G.reach * M.cell) || null;
  },
  // Where a Guard digs: the standing block nearest the miner.
  guardBlock(standing){
    if(!standing.length) return -1;
    return standing.reduce((best, c) => Math.abs(c - S.col) < Math.abs(best - S.col) ? c : best, standing[0]);
  },
  // Every frame: Medics heal in a fight (a boss, slimes or an enemy wave), each every "every" seconds.
  step(dt){
    const fight = (BOSS.active() && !BOSS.lost) || SLIMES.fighting;
    if(!fight || !BOSS.watching()) return;
    const M2 = COMBAT().roles.medic;
    for(const w of WORKERS.list){
      if(this.of(w.wi) !== 'medic' || w.ko > 0) continue;
      w.medT = (w.medT ?? M2.every) - dt;
      if(w.medT > 0) continue;
      w.medT = M2.every;
      // whoever is most hurt (by share of their full health)
      const hurt = [];
      if(!(SLIMES.minerDown > 0) && BOSS.hpMiner != null && BOSS.hpMiner < minerHp()) hurt.push({el: M.miner, hp: BOSS.hpMiner, full: minerHp(), set: v => { BOSS.hpMiner = v; }});
      for(const x of WORKERS.list) if(!(x.ko > 0) && x.hp != null && x.hp < BOSS.wHp(x)) hurt.push({el: x.el, hp: x.hp, full: BOSS.wHp(x), set: v => { x.hp = v; }});
      if(!hurt.length) continue;
      const t = hurt.sort((a, b) => a.hp / a.full - b.hp / b.full)[0];
      const n = Math.round((M2.heal + M2.healShare * t.full) * WTRAITS.mult(CREW.at('mine', w.wi), 'heal'));   // (Field medic: more)
      const to = Math.min(t.full, t.hp + n); t.set(to); WTRAITS.count(CREW.at('mine', w.wi), 'healed', Math.max(0, Math.round(to - t.hp)));   // (see Field medic)
      FX.heal(t.el, n);
      w.el.animate([{filter: 'brightness(1)'}, {filter: 'brightness(1.8) sepia(1) hue-rotate(60deg)'}, {filter: 'brightness(1)'}], {duration: 300});
    }
  },
};

// ----- FX: damage numbers and hit feedback -----
export const FX = {
  live: [],
  // A number or word floating up from an element (or a spot on the screen). kind: 'dmg' (white: damage to an
  // enemy), 'crit' (yellow, with "!"), 'hurt' (red: damage taken), 'heal' (green), 'parry' (cyan), 'block' and
  // 'guard' (grey), 'break' (yellow), 'gold' (yellow).
  at(x, y, text, kind = 'dmg'){
    if(OFFLINE.quiet) return;
    const sp = M.px, el = make('div', 'fxnum k-' + kind, {textContent: text, style: {left: Math.round(x + (Math.random() - 0.5) * 8 * sp) + 'px', top: Math.round(y - 2 * sp) + 'px'}}, document.body);
    this.live.push(el);
    while(this.live.length > COMBAT().numbers.max) this.live.shift().remove();
    setTimeout(() => { el.remove(); this.live = this.live.filter(x => x !== el); }, 900);
  },
  pop(el, text, kind){
    if(OFFLINE.quiet || !el?.isConnected) return;
    const A = fullArea(); if(A && !A.contains(el)) return;   // (not the area on screen: no number)
    const b = el.getBoundingClientRect();
    if(b.width || b.height) this.at(b.left + b.width / 2, b.top, text, kind);
  },
  num: n => n >= 10 ? fmt(Math.round(n)) : String(Math.round(n * 10) / 10),
  // Damage to an enemy: white, or yellow with "!" (and a little shake) for a critical hit.
  hit(el, n, crit){ this.pop(el, this.num(n) + (crit ? '!' : ''), crit ? 'crit' : 'dmg'); if(crit) this.shake(); },
  hurt(el, n){ this.pop(el, '-' + this.num(n), 'hurt'); },
  heal(el, n){ this.pop(el, '+' + this.num(n), 'heal'); },
  // A hit on the boss: its number somewhere along the boss's top.
  boss(n, crit){
    if(fullArea()) return;                                   // (the mine's boss, with another area on screen)
    const el = BOSS.face && !BOSS.face.hidden ? BOSS.face : BOSS.el;
    if(!el?.isConnected) return;
    const b = el.getBoundingClientRect();
    this.at(b.left + b.width * (0.2 + Math.random() * 0.6), b.top + b.height * 0.3, this.num(n) + (crit ? '!' : ''), crit ? 'crit' : 'dmg');
    if(crit) this.shake();
  },
  // A short shake of the play area (a critical hit, a parry, a blast).
  shake(big){
    const stage = document.querySelector('.stage'), cls = big ? 'bossshake' : 'hitshake';
    stage.classList.remove(cls); void stage.offsetWidth; stage.classList.add(cls);
    clearTimeout(this.shakeT); this.shakeT = setTimeout(() => stage.classList.remove(cls), big ? 450 : 160);
  },
  // The miner was hurt: the edges of the screen flash red for a moment.
  edge(){ $('hurtEdge')?.animate([{opacity: 0.85}, {opacity: 0}], {duration: 380, easing: 'ease-out'}); },
  flash(el, filter = 'brightness(3)'){ el?.animate([{filter}, {filter: 'none'}], {duration: 160, easing: 'ease-out'}); },
};

// ----- BLOCK: the shield button (see CFG.combat.block) -----
export const BLOCK = {
  at: -1e9,            // when the shield was last raised (performance.now(), ms)
  last: null,          // the last hit the miner took with the shield down: {at, n, src} (a quick tap still parries it)
  shown: null,         // what the button showed last frame
  pic: pixelIcon(['..OOOOOOOOO..', '.OWWWWWWWWWO.', 'OWBBBBWBBBBWO', 'OWBBBBWBBBBWO', 'OWBBBBWBBBBWO', 'OWWWWWWWWWWWO', 'OWBBBBWBBBBWO',
                  'OWBBBBWBBBBWO', '.OWBBBWBBBWO.', '.OWBBBWBBBWO.', '..OWBBWBBWO..', '...OWBWBWO...', '....OWWWO....', '.....OWO.....', '......O......'],
                 {O: '#000', W: '#d8dce4', B: '#2f63d8'}, true),
  small: pixelIcon(['OOOOOOO', 'OBBWBBO', 'OBBWBBO', 'OWWWWWO', 'OBBWBBO', '.OBWBO.', '..OOO..'], {O: '#000', B: '#2f63d8', W: '#d8dce4'}, true),
  // Is there a fight on screen to block in? (A boss, or slimes about; not while the miner is down.)
  fight(){
    return BOSS.watching() && AREATOOL.area() === 'mine' && !awayFromMine() && !BOSS.lost && !LAYER.busy && !(SLIMES.minerDown > 0)
      && (BOSS.active() || SLIMES.list.some(s => !s.dead));
  },
  raised(now = performance.now()){ return now - this.at <= COMBAT().block.raise * 1000; },
  ready(now = performance.now()){ return now - this.at >= COMBAT().block.cooldown * 1000; },
  tap(){
    const now = performance.now(), B = COMBAT().block;
    if(!this.ready(now) || !this.fight()) return;
    this.at = now;
    buzz(10, 'tap');
    // A hit that landed just before the tap: still parried (its damage comes back).
    if(this.last && now - this.last.at <= B.late * 1000 && BOSS.hpMiner > 0){
      BOSS.hpMiner = Math.min(minerHp(), BOSS.hpMiner + this.last.n);
      this.parried(this.last.src);
    }
    this.last = null;
    this.draw(true);
  },
  // A hit on the miner (after their defence): what's left of it. 0 = parried, about half = blocked, all of it =
  // the shield was down (then a tap right after can still parry it).
  filter(n, src){
    const now = performance.now(), B = COMBAT().block, since = (now - this.at) / 1000;
    if(since <= B.perfect){ this.parried(src); return 0; }
    if(since <= B.raise){
      FX.pop(M.miner, 'BLOCK', 'block');
      const half = n / 2;
      return Math.floor(half) + (Math.random() < half % 1 ? 1 : 0);    // (half of 1 is 0 or 1, at random)
    }
    this.last = {at: now, n, src};
    return n;
  },
  // A parry: no damage, a flash and a little shake, and the attacker takes a counter hit (a slime, or the boss).
  parried(src){
    FX.pop(M.miner, 'PARRY', 'parry'); FX.flash(M.miner, 'brightness(3) saturate(0)'); FX.shake();
    tally('parries');
    const dmg = tapDamage() * EQUIP.attack('miner') * COMBAT().block.counter;
    if(src && typeof src === 'object' && SLIMES.list.includes(src) && !src.dead) SLIMES.hurt(src, dmg, 'miner');
    else if(!src && BOSS.active()){ BOSS.damage(dmg); EQUIP.xp('miner', dmg); }
  },
  // The miner's raised shield.
  draw(force){
    const now = performance.now(), on = this.fight();
    const state = !on ? 'off' : this.raised(now) ? 'up' : this.ready(now) ? 'ready' : 'cool';
    if(state === this.shown && !force) return;
    this.shown = state;
    M.miner.classList.toggle('shielded', state === 'up');
  },
  // Holding a finger on the mine during a fight (holdMs) raises the shield, as the button used to: taps still hit.
  holdMs: 200, hold: null,
  down(){ this.up(); if(this.fight()) this.hold = setTimeout(() => { this.hold = null; this.tap(); }, this.holdMs); },
  up(){ if(this.hold){ clearTimeout(this.hold); this.hold = null; } },
};
document.documentElement.style.setProperty('--shield-small', `url(${BLOCK.small})`);

// ----- TRAITS: enemy behaviours and elites (see CFG.combat.traits and .elite) -----
export const TRAITS = {
  // Each behaviour's little badge (drawn placeholders), shown beside the enemy's health bar.
  pics: {
    splitter: pixelIcon(['.......', '.OO.OO.', 'OGGOGGO', 'OGWOGWO', 'OGGOGGO', '.OO.OO.', '.......'], {O: '#000', G: '#7af06a', W: '#fff'}, true),
    armoured: pixelIcon(['OOOOOOO', 'OSSSSSO', 'OSWSSSO', 'OSSSSSO', '.OSSSO.', '..OSO..', '...O...'], {O: '#000', S: '#9aa0ac', W: '#fff'}, true),
    healer:   pixelIcon(['..OOO..', '..OGO..', 'OOOGOOO', 'OGGGGGO', 'OOOGOOO', '..OGO..', '..OOO..'], {O: '#000', G: '#3fd14a'}, true),
    thief:    pixelIcon(['..OOO..', '.OYYYO.', 'OYYOYYO', 'OYOOOYO', 'OYYOYYO', '.OYYYO.', '..OOO..'], {O: '#000', Y: '#f2c43a'}, true),
    bomber:   pixelIcon(['....OR.', '...O...', '.OOOO..', 'OKKKKO.', 'OKWKKO.', 'OKKKKO.', '.OOOO..'], {O: '#000', K: '#3a3a44', W: '#9a9aa8', R: '#ff6a2a'}, true),
  },
  open(depth){ return Object.entries(COMBAT().traits.kinds).filter(([, k]) => depth >= k.from).map(([id]) => id); },
  // A new slime: maybe an elite, maybe a behaviour. (Parts of a splitter stay plain.)
  dress(s){
    if(s.part) return;
    const E = COMBAT().elite, T = COMBAT().traits;
    let elite = false;
    if(s.enc){ if(ENCOUNTER.elitePending){ ENCOUNTER.elitePending = false; elite = true; } }
    else elite = S.depth >= 20 && Math.random() < E.chance;
    const open = this.open(S.depth);
    if(open.length && (elite || (S.depth >= T.from && Math.random() < T.chance))) s.trait = open[randomInt(open.length)];
    if(elite){
      s.elite = true; s.max = s.hp = Math.round(s.max * E.hp); s.dmg = Math.max(1, Math.round(s.dmg * E.damage));
      s.el.classList.add('elite');
      if(s.enc && ENCOUNTER.guardian){ s.max = s.hp = Math.round(s.max * CFG.maps.guardian.hp); s.el.classList.add('guardian'); }   // (a treasure map's guardian: tougher)
    }
    if(s.trait){
      if(s.trait === 'armoured') s.armour = T.kinds.armoured.hits;
      make('i', 'tbadge', {style: {backgroundImage: `url(${this.pics[s.trait]})`}}, s.el);
    }
  },
  // (each time its picture changes size) The badge beside the health bar, on whole art pixels.
  place(s, w){
    const b = s.el.querySelector('.tbadge');
    if(b) Object.assign(b.style, {left: (Math.floor(w / 2) - 8 - 8) * M.px + 'px', top: -7 * M.px + 'px', width: 7 * M.px + 'px', height: 7 * M.px + 'px'});
  },
  // A hit on it: armour takes the edge off until it breaks.
  damage(s, n){
    if(s.armour > 0){
      const K = COMBAT().traits.kinds.armoured;
      n *= K.cut; s.armour--;
      if(!s.armour){ s.el.querySelector('.tbadge')?.remove(); FX.pop(s.el, 'BREAK', 'break'); }
    }
    return n;
  },
  // It landed on someone it jumped at (who got hurt): a thief grabs some gold and runs for it.
  landed(s, t){
    if(s.trait !== 'thief' || s.stolen || s.dead) return;
    const K = COMBAT().traits.kinds.thief, n = Math.min(Math.floor(S.gold * K.steal), K.most);
    if(n <= 0) return;
    S.gold -= n; s.stolen = n; s.flee = K.flee;
    FX.pop(t.el, '-' + fmt(n), 'gold');
    drawCounters(); render();
  },
  // It's beaten (before its own drops): parts of a splitter, a bomber's blast, a thief's gold back, an elite's loot.
  died(s){
    if(s.trait) tally('traitKills');
    const K = COMBAT().traits.kinds;
    if(s.trait === 'splitter'){
      for(let k = 0; k < K.splitter.parts; k++){
        const p = SLIMES.spawn(S.depth, 0, s.enc, {part: true, type: s.type, x: s.x, y: s.y - 4 * M.px, hp: Math.max(1, Math.round(s.max * K.splitter.partHp)), dmg: s.dmg});
        SLIMES.jump(p, s.x + (k ? 1 : -1) * (0.6 + Math.random() * 0.5) * M.cell, 0.9);
      }
    }
    if(s.trait === 'bomber') this.blast(s.x, s.y, s.dmg);
    if(s.stolen){
      const back = Math.round(s.stolen * K.thief.back);
      S.gold += back; COINS.drop(s.el, rollCoins(Math.min(30, 4 + Math.round(back / 200))));
      FX.pop(s.el, '+' + fmt(back), 'gold'); drawCounters();
      s.stolen = 0;
    }
    if(s.elite){
      const E = COMBAT().elite;
      tally('elites');
      SKILLS.add('combat', (CFG.slime.killXp + CFG.slime.killXpPerDepth * S.depth) * E.xp);
      const loot = CFG.eliteLoot.find(e => e.layer === LAYERRULE.index()) || CFG.eliteLoot[0];
      const gold = Math.round(E.gold[0] + Math.random() * (E.gold[1] - E.gold[0]) + E.goldPerDepth * S.depth);
      S.gold += gold; COINS.drop(s.el, rollCoins(12));
      gain(loot.id); ORE_FLY.drop(s.el, new Map([[loot, 1]]));
      BOSS.note('Elite beaten!', loot.name);
      renderInventory(); drawCounters();
    }
  },
  // A bomber's blast: its bomb sits there flashing for "fuse" seconds, then hurts everyone close by (the miner can
  // block or parry it) and shakes the screen.
  blast(x, y, dmg){
    const K = COMBAT().traits.kinds.bomber, px = M.px;
    const bomb = make('div', 'bomb tfuse', {style: {backgroundImage: `url(${CFG.bomb.frames[0]})`, width: 12 * px + 'px', height: 12 * px + 'px', left: Math.round(x - 6 * px) + 'px', top: Math.round(y - 12 * px) + 'px'}}, M.world);
    setTimeout(() => {
      bomb.remove();
      if(OFFLINE.quiet || BOSS.active() || !BOSS.watching()) return;
      const n = Math.round(K.damage + dmg);
      for(const t of BOSS.targets()) if(Math.abs(t.cx - x) <= K.reach * M.cell) BOSS.hurt(t, n, x, null, 'bomb');
      BOSS.shatter(x, y); FX.shake(true); buzz(60, 'drop');
    }, K.fuse * 1000);
  },
  // Every frame: healers heal the others close by; a thief with gold runs, and gets away when its time's up.
  step(dt){
    if(!SLIMES.list.length || !BOSS.watching()) return;
    const K = COMBAT().traits.kinds;
    for(const s of SLIMES.list){
      if(s.dead) continue;
      if(s.trait === 'healer' && (s.healT = (s.healT ?? K.healer.every) - dt) <= 0){
        s.healT = K.healer.every;
        for(const o of SLIMES.list) if(o !== s && !o.dead && o.hp < o.max && Math.abs(o.x - s.x) <= K.healer.reach * M.cell){
          const n = Math.max(1, Math.round(o.max * K.healer.share)); o.hp = Math.min(o.max, o.hp + n); FX.heal(o.el, n);
        }
      }
      if(s.flee > 0 && (s.flee -= dt) <= 0){                 // a thief got away with the gold
        BOSS.note('A thief got away', `with ${fmt(s.stolen)} gold`);
        s.stolen = 0; s.dead = true; s.el.querySelector('.hpbar')?.remove();
        if(s.enc) ENCOUNTER.beaten(s, true); else SLIMES.fallAway(s);
      }
    }
  },
  // Where a running thief hops to: away from the miner, towards the far wall.
  fleeX(s){ const mx = MOVE.miner.x + M.minerSize / 2; return s.x < mx ? 6 + M.cell / 2 : 6 + (CFG.cols - 0.5) * M.cell; },
};

// ----- THREAT: the threat meter (see CFG.combat.threat) -----
export const THREAT = {
  shown: null,
  // A block broke: the meter fills a little (more on layers with more encounters). Not while away, in a fight,
  // or going through a layer door.
  add(){
    const T = COMBAT().threat;
    if(OFFLINE.quiet || S.depth < T.from || BOSS.active() || ENCOUNTER.active || LAYER.busy) return;
    S.threat = Math.min(1, (S.threat || 0) + T.perBlock * (LAYERRULE.rule().encounters || 1));
  },
  // Every frame: full (and you're watching the mine, with no fight on) = an enemy wave comes.
  step(){
    if((S.threat || 0) >= 1 && !ENCOUNTER.active && !BOSS.active() && !BOSS.lost && !LAYER.busy && !OFFLINE.quiet
       && BOSS.watching() && AREATOOL.area() === 'mine' && !awayFromMine() && S.depth >= COMBAT().threat.from){
      S.threat = 0;
      ENCOUNTER.start();
    }
    this.draw();
  },
  draw(){
    const on = AREATOOL.area() === 'mine' && !awayFromMine() && S.depth >= COMBAT().threat.from && !BOSS.active();
    const v = Math.round((S.threat || 0) * 100), key = on ? v : 'off';
    if(key === this.shown) return;
    this.shown = key;
    $('threatC').hidden = !on;
    if(!on) return;
    $('threatBar').style.width = v + '%';
    $('threatC').classList.toggle('hot', v >= 80);
  },
};

// ----- TROPHIES (see CFG.combat.trophies) -----
// S.found['trophy' + n]: boss number n beaten at least once. Each gives everyone a stat, for good.
export const TROPHIES = {
  cache: null,
  list(){
    if(this.cache) return this.cache;
    const T = COMBAT().trophies;
    return this.cache = Array.from({length: T.count}, (_, k) => {
      const n = k + 1, stat = T.stats[k % T.stats.length], amount = T.amount[stat], [metal, light, dark] = T.metals[Math.min(T.metals.length - 1, Math.floor(k / T.stats.length))];
      const icon = pixelIcon(['OOOOOOOOO', 'OLLLLLLDO', 'OLWLLLLDO', '.OLLLLDO.', '..OLLDO..', '...OLO...', '...OLO...', '..OOOOO..', '.OLLLLDO.', '.OOOOOOO.'], {O: '#000', L: light, D: dark, W: '#fff'}, true);
      return {id: 'trophy' + n, n, stat, amount, icon, iconW: 9, iconH: 10, name: `${metal} trophy ${n}`, text: BONUS.text({[stat]: amount})};
    });
  },
  has(n){ return !!S.found?.['trophy' + n]; },
  bonus(stat){ let v = 0; for(const t of this.list()) if(t.stat === stat && S.found?.[t.id]) v += t.amount; return v; },
  // Boss number n beaten: its trophy, the first time.
  give(n){
    const t = this.list()[n - 1];
    if(!t || this.has(n)) return;
    (S.found ||= {})[t.id] = 1;
    EQUIP.memo.clear();
    if(!OFFLINE.quiet) setTimeout(() => BOSS.note('Trophy: ' + t.name, t.text), 1600);
    INBOX.add('Trophy: ' + t.name, t.text, t);
  },
  // Saves from before trophies: every boss already beaten has its trophy.
  init(){ for(let n = 1; n <= Math.min(S.bossesBeaten || 0, COMBAT().trophies.count); n++) (S.found ||= {})['trophy' + n] = 1; },
};

// ----- BOUNTIES: the bounty board (see CFG.combat.bounties): a button in the side menu opens its window -----
// S.bounties = {day, list: [{tally, text, n, base, get, done}]}: progress is how much a tally has gone up since.
export const BOUNTIES = {
  // Which kinds can come up (those of places you haven't opened yet don't).
  kinds(){
    return COMBAT().bounties.kinds.filter(k => (k.tally !== 'hunts' || S.shop.hunting) && (k.tally !== 'dungeonFloors' || S.shop.dungeon));
  },
  data(){
    const day = dayNumber();
    if(!S.bounties || S.bounties.day !== day) S.bounties = {day, list: this.roll(day)};
    return S.bounties;
  },
  roll(day){
    const B = COMBAT().bounties, r = seededRng(day * 104729 + 17), scale = 1 + S.depth / B.perDepth;
    const pick = (a, b) => a + Math.floor(r() * (b - a + 1));
    return this.kinds().sort(() => r() - 0.5).slice(0, B.slots).map(k => {
      const n = Math.max(1, Math.round(pick(...k.need) * (k.tally === 'elites' || k.tally === 'encounters' ? 1 : scale)));
      let w = r() * B.rewards.reduce((t, x) => t + x.weight, 0);
      const R = B.rewards.find(x => (w -= x.weight) < 0) || B.rewards[0];
      const get = Object.fromEntries(Object.entries(R.get).map(([id, [a, b]]) => [id, id === 'gold' ? Math.round(pick(a, b) * scale) : pick(a, b)]));
      return {tally: k.tally, text: k.text.replace('{n}', n), n, base: S.tally?.[k.tally] || 0, get, done: false};
    });
  },
  have(b){ return Math.min(b.n, (S.tally?.[b.tally] || 0) - b.base); },
  claim(k){
    const b = this.data().list[k];
    if(!b || b.done || this.have(b) < b.n) return;
    b.done = true;
    for(const [id, n] of Object.entries(b.get)){ if(id === 'gold') S.gold += n; else gain(id, n); }
    tally('bounties');
    BOSS.note('Bounty done!', b.text); INBOX.add('Bounty done', b.text);
    drawCounters(); renderInventory(); save(); buzz(30, 'drop');
    this.fill();
  },
  show(){ ORDERS.tab = 'bounties'; ORDERS.seen(); SCREEN.panel('Orders & bounties', ''); SCREEN.current = 'bounties'; $('screen').classList.add('compact'); this.fill(); },
  fill(){ if(SCREEN.current === 'bounties') screenBody().innerHTML = `<div class="placewin bountywin">${ORDERS.tabs('bounties')}${this.html() || '<div class="stub">No bounties today.</div>'}</div>`; },
  rewardHtml(get){ return Object.entries(get).map(([id, n]) => id === 'gold' ? `<span class="tpic">${money(n)}${GOLD()}</span>` : itemPic(id, n)).join(''); },
  html(){
    const D = this.data();
    if(!D.list.length) return '';
    return `<p class="placenote">New ones tomorrow</p>${D.list.map((b, k) => {
      const have = Math.max(0, this.have(b)), ready = have >= b.n;
      return `<div class="offer bounty${b.done ? ' done' : ''}"><span class="btext">${esc(b.text)}<small>${b.done ? 'Done' : `${fmt(have)}/${fmt(b.n)}`}</small></span>
        <span class="oside">${this.rewardHtml(b.get)}</span>
        ${UI.buy('bounty', `${b.done ? 'Done' : 'Claim'}`, {value: `${k}`, off: !(ready && !b.done)})}</div>`; }).join('')}`;
  },
};

// Every frame (from the main loop): roles, enemy behaviours, the block button, the threat meter.
export const COMBAT_LOOP = {
  step(dt){
    ROLES.step(dt); TRAITS.step(dt); BLOCK.draw(); THREAT.step();
  },
};
