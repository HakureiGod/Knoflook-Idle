import {CFG, SPRITES} from './00-settings.js';
import {$, S, esc, fmt, gain, randomInt, save, setTransform, tally} from './01-basics.js';
import {LAYERPICS, M, freshLine, giveOres, layerOfRow, rollCoins} from './02-mine.js';
import {CAM, MOVE, layout, snapPx} from './04-movement.js';
import {DRILLS, LAYER, SLIMES, WORKERS} from './05-mine-helpers.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {EQUIP, awayFromMine} from './09-pond-tools-equipment.js';
import {itemOf, make, pixelIcon} from './10-items-pictures.js';
import {HEALTH, LAYERRULE} from './12d-health-layers-goals-collection.js';
import {BLOCK, FX, ROLES, TROPHIES} from './12f-combat.js';
import {BONUS} from './12h-bonus.js';
import {LEVEL_NOTES, OFFLINE, SKILLS, minerHp} from './13-skills-offline.js';
// BOSS BLOCKS (see CFG.boss): every so many lines the whole line is one big block that has to be broken within
// a time limit, and that attacks the miner and the Workers while you try. It can only be beaten with the game
// open: while away nothing hurts it (digging stops at it), and coming back starts the fight over.
export const BOSS = {
  attackTimer: 0,
  attacks: [],         // attacks being shown: {kind, t, ...}
  hpMiner: null,       // the miner's health (full at the start of each fight)

  // Is the line being dug a boss? (Every "every" lines from startDepth, until it's beaten.)
  active(){
    const B = CFG.boss;
    return S.depth >= B.startDepth && (S.depth - B.startDepth) % B.every === 0 && (S.bossBeaten || 0) < S.depth;
  },
  // The depth of the next boss still to beat (from the line being dug down).
  next(){
    const B = CFG.boss;
    let d = B.startDepth + Math.max(0, Math.ceil((S.depth - B.startDepth) / B.every)) * B.every;
    while(d <= (S.bossBeaten || 0)) d += B.every;
    return d;
  },
  number(){ return Math.floor((S.depth - CFG.boss.startDepth) / CFG.boss.every) + 1; },   // 1, 2, 3 ...
  // A Worker's full health in a fight: workerHp, plus their own upgrades (CFG.expeditions.workerUpgrade.hp each).
  // (their HP stat: upgrades, ticket buffs, gear, role, trophies; and the Canteen)
  wHp(w){ return CFG.boss.workerHp + (w?.wi != null ? Math.round(EQUIP.total(w.wi, 'hp')) : 0) + BONUS.of('bossHp'); },
  maxHp(){ const B = CFG.boss; return Math.round(B.hp * B.hpGrowth ** (this.number() - 1) * (LAYERRULE.rule().boss?.hp || 1)); },   // (× the layer's boss: see CFG.realms.rules)
  timeLimit(){ const B = CFG.boss; return B.time + B.timeGrowth * (this.number() - 1); },
  // This fight's saved state (health and time left), started fresh when the boss line is reached.
  fight(){
    if(!S.boss || S.boss.depth !== S.depth) S.boss = {depth: S.depth, hp: this.maxHp(), time: this.timeLimit()};
    return S.boss;
  },

  // Damage dealt to the boss (by anything that digs). Always counts as a hit that landed.
  // A boss fight while the Welcome back window is up (or still shrinking away): everything waits.
  frozen(){ return this.active() && !$('screen').hidden && (SCREEN.message || $('screen').classList.contains('fadeout')); },
  damage(n){
    if(this.lost || OFFLINE.quiet || this.frozen()) return true;              // (while away it can't be hurt: it has to be beaten with the game open)
    const f = this.fight();
    f.hp -= n;
    if(!OFFLINE.quiet && this.watching()){ FX.boss(n, EQUIP.critNow); EQUIP.critNow = false; }   // (the damage number over it)
    if(!OFFLINE.quiet && this.el){
      const parts = [this.el, this.face, ...M.world.querySelectorAll('.overboss')].filter(Boolean);
      for(const el of parts) el.classList.add('hurt');
      clearTimeout(this.hurtTimer); this.hurtTimer = setTimeout(() => { for(const el of parts) el.classList.remove('hurt'); }, 60);
      // A quick nudge down and back (not again while one is still going). Only the boss and its face: the blocks
      // that have come up over it stay put.
      const now = performance.now();
      if(!(now - this.nudgeAt < CFG.boss.nudgeTime)){
        this.nudgeAt = now;
        for(const el of [this.el, this.face].filter(Boolean)) el.animate([{translate: '0 0'}, {translate: `0 ${CFG.boss.nudge * M.px}px`, offset: 0.3}, {translate: '0 0'}],
                                          {duration: CFG.boss.nudgeTime, easing: 'ease-out'});
      }
    }
    if(f.hp <= 0) this.defeat();
    return true;
  },

  // Out of time (or the miner was knocked out): the boss heals up and the timer starts over; everyone is back up.
  reset(why){
    const f = this.fight();
    f.hp = this.maxHp(); f.time = this.timeLimit();
    this.attackTimer = 0;
    if(OFFLINE.quiet) return;
    this.hpMiner = minerHp();
    for(const w of WORKERS.list){ w.hp = BOSS.wHp(w); w.ko = 0; w.el.classList.remove('ko'); }
    this.note(why, 'The boss recovered');
  },

  // Coming back to the game (reopened, or back to the tab) in the middle of a boss fight: the fight starts over
  // from the beginning (full health and time for the boss, everyone back up, no attacks on the way). No note.
  fresh(){
    if(!this.active()) return;
    const f = this.fight();
    f.hp = this.maxHp(); f.time = this.timeLimit();
    this.attackTimer = 0; this.clearAttacks();
    this.hpMiner = minerHp();
    for(const w of WORKERS.list){ w.hp = BOSS.wHp(w); w.ko = 0; w.el.classList.remove('ko'); }
    this.coverUp = null; this.cover(0);                      // (no blocks over it yet, and no rocks for that)
    save();
  },

  // Losing a fight (out of time, or the miner knocked out), while you watch: everyone falls away off the bottom,
  // the view pans up about lostPan lines, the screen slowly turns red and DEFEATED shows with the reason.
  // One tap and the fight starts over (see retry). While away, or in another area, it just starts over.
  lost: null,
  lose(reason){
    if(OFFLINE.quiet || !this.watching()){ this.reset(); return; }
    if(this.lost) return;                                    // (already down: one defeat screen at a time)
    const B = CFG.boss, H = M.viewH || $('tap').clientHeight, fall = H * 1.5 + B.lostPan * M.cell;
    this.lost = {reason, at: performance.now()};
    this.clearAttacks();
    $('bossHud').hidden = true;
    for(const bar of document.querySelectorAll('.hpbar')) bar.remove();
    const drop = (el, delay) => {
      el.classList.add('fallaway');                          // (in front of everything while they fall)
      el.animate([{translate: '0 0'}, {translate: `0 ${fall}px`}],
        {duration: B.lostFall * 1000, delay, easing: 'cubic-bezier(.5,0,1,.6)', fill: 'forwards'});
    };
    drop(M.miner, 0);
    WORKERS.list.forEach((w, i) => drop(w.el, 60 + i * 50));
    DRILLS.list.forEach((d, i) => drop(d.el, 100 + i * 50));
    CAM.pan(-B.lostPan, B.lostPanTime);                      // (the view rises while they fall)
    const fx = make('div', 'defeat', {id: 'defeat', innerHTML: `<div class="dtext"><div class="dtitle">DEFEATED</div><div class="dwhy">${esc(reason)}</div><div class="dtap">Tap to try again</div></div>`}, document.querySelector('.stage'));
    fx.addEventListener('pointerdown', e => {
      e.stopPropagation(); e.preventDefault();
      if(!this.lost || !$('screen').hidden || !$('settingsScreen').hidden) return;   // (fading out already, or a window is open: a tap closes it first)
      if(performance.now() - this.lost.at > B.lostTapAfter * 1000) this.retry();
    });
  },
  // A tap on the defeat screen: everyone's back where they were, the view pans back up, the fight starts over.
  // quick = true (coming back to the game while it was up): no animation, straight back to the fight.
  retry(quick){
    if(!this.lost) return;
    this.lost = null;
    const fx = $('defeat');
    if(fx){ fx.classList.add('out'); setTimeout(() => fx.remove(), 400); }
    for(const el of [M.miner, ...WORKERS.list.map(w => w.el), ...DRILLS.list.map(d => d.el)]){
      el.classList.remove('fallaway');
      for(const anim of el.getAnimations()) if(anim.effect?.getKeyframes?.()[0]?.translate !== undefined) anim.cancel();
    }
    if(quick){ CAM.extra = CAM.wasExtra = 0; CAM.panning = false; $('defeat')?.remove(); layout(true); }
    else CAM.pan(0, CFG.boss.lostPanTime * 0.6);
    this.reset();
  },

  // Broken: the rewards, then on down.
  defeat(){
    const B = CFG.boss, R = B.reward, n = this.number(), grow = R.growth ** (n - 1);
    const gold = Math.round(R.gold * grow), xp = Math.round(R.xp * grow);
    const level = SKILLS.level('mining');
    const best = [...CFG.ores].reverse().find(o => level >= (o.level || 1) && S.depth >= (o.minDepth || 0)) || CFG.ores[0];
    let pick = Math.random() * CFG.gems.reduce((sum, g) => sum + g.odds, 0);
    const gem = (CFG.gems.find(g => (pick -= g.odds) < 0) || CFG.gems[0]).id;
    const T = CFG.workerTicket.boss;
    const bonus = {[best.id]: Math.round(R.ore * Math.sqrt(n)), [gem]: 1, chest: 1, workerTicket: T[0] + randomInt(T[1] - T[0] + 1)};   // (and always a treasure chest and worker tickets)
    S.bossBeaten = S.depth; S.bossesBeaten = (S.bossesBeaten || 0) + 1; S.boss = null; tally('bosses');
    TROPHIES.give(n);                                        // (its trophy, the first time: see TROPHIES)
    SKILLS.add('mining', xp);
    if(OFFLINE.quiet){
      S.gold += gold;
      for(const [id, k] of Object.entries(bonus)) gain(id, k);
    } else {
      S.gold += gold;
      giveOres(this.el || M.miner, bonus, rollCoins(25));    // the ore and gem pop out, and a shower of coins (on top)
      const stage = document.querySelector('.stage');        // the screen shakes
      stage.classList.add('bossshake'); setTimeout(() => stage.classList.remove('bossshake'), 450);
      this.note('Boss defeated!', `+${fmt(gold)} gold · +${fmt(xp)} Mining xp`);
      this.clearAttacks();
      if(this.face && !this.face.hidden){                    // its face stays a moment and fades out
        for(const a of this.face.getAnimations()) a.cancel();   // (not mid-nudge)
        const box = this.face.getBoundingClientRect(), ghost = this.face.cloneNode();
        ghost.classList.remove('hurt');
        // Pinned to where it is on the screen (the view moves on down as the line breaks; the face stays put).
        Object.assign(ghost.style, {position: 'fixed', left: box.left + 'px', top: box.top + 'px', zIndex: 9});
        document.body.appendChild(ghost);
        ghost.animate([{opacity: 1}, {opacity: 1, offset: 0.25}, {opacity: 0}], {duration: 1400, easing: 'ease-in', fill: 'forwards'}).onfinish = () => ghost.remove();
      }
      this.cover(0);
    }
    LAYER.start(S.depth);                                    // the door opens and everyone goes through to a new layer
    for(const w of WORKERS.list){ w.ko = 0; if(!(w.hp > 0)) w.hp = 1; w.el.classList.remove('ko'); }   // (they keep their health: see HEALTH)
    if(!OFFLINE.quiet){ renderInventory(); save(); }
  },

  // Every frame while playing.
  step(dt){
    if(this.bits.length) this.stepBits(dt);
    if(!this.active()){
      // Not fighting: the next boss block already shows (without its face) once its line is near enough to see.
      const next = this.next();
      // warnAhead lines before it: a "Boss approaching" note, once per boss (when you're looking at the mine).
      if(next - S.depth <= CFG.boss.warnAhead && S.bossWarned !== next && !OFFLINE.quiet && this.watching()){
        S.bossWarned = next;
        this.note('Boss approaching,', 'gear up!');
      }
      if(next - S.depth <= CFG.boss.showAhead){ this.place(next, false, next - S.depth); this.hideFight(); }
      else this.hide();
      return;
    }
    if(this.lost) return;                                    // (the defeat screen is up: everything waits for a tap)
    const f = this.fight();
    // The boss line stays whole (a bomb or a drill may have dug into it before the fight): everyone stands on it.
    if(!S.line || S.line.some(h => h <= 0)) S.line = freshLine(S.depth);
    if(this.hpMiner == null) this.hpMiner = minerHp();
    for(const w of WORKERS.list) if(w.hp == null) w.hp = BOSS.wHp(w);
    const watching = this.watching();
    if(!this.frozen()){                                      // (the timer and attacks wait while the Welcome back window is up)
      f.time -= dt;
      if(f.time <= 0){ this.lose('Out of time!'); return; }
      if(watching) this.stepAttacks(dt);
    }
    if(watching) this.show(f);
    else { this.hideFight(); $('food').parentElement.hidden = true; }   // (nothing of the fight shows in the forest, pond or base)
  },

  // ---- Attacks ----
  stepAttacks(dt){
    const B = CFG.boss, n = this.number();
    const every = Math.max(B.attackEveryMin, B.attackEvery - B.attackSpeedUp * (n - 1)) / (LAYERRULE.rule().boss?.speed || 1);
    this.attackTimer += dt;
    if(this.attackTimer >= every){ this.attackTimer -= every; this.startAttack(); }
    for(const a of [...this.attacks]){
      a.t += dt;
      if(!a.done && a.t >= B.warn){ a.done = true; this.land(a); }
      if(a.t >= B.warn + Math.max(B.rockFall + 0.1, B.waveStep * CFG.cols + 0.5, 0.8)){ for(const el of a.els) el.remove(); this.attacks.splice(this.attacks.indexOf(a), 1); }
    }
  },
  startAttack(){
    const kinds = ['slam', 'rocks', 'wave'], fav = LAYERRULE.rule().boss?.favours;   // (the layer's boss uses its favourite attack half the time)
    const kind = fav && Math.random() < 0.5 ? fav : kinds[randomInt(kinds.length)];
    const cell = M.cell, px = M.px, top = (S.depth + 1) * cell, viewTop = -MOVE.world.y;
    const a = {kind, t: 0, els: [], done: false};
    const add = (cls, style) => { const el = make('div', cls, {style}, M.world); a.els.push(el); return el; };
    if(kind === 'slam'){                                     // one column, from the top of the screen down to the boss
      a.col = randomInt(CFG.cols);
      add('bwarn', {left: 6 + a.col * cell + 'px', top: viewTop + 'px', width: cell + 'px', height: top - viewTop + 'px'});
    } else if(kind === 'rocks'){                             // two or three spots on the floor
      a.spots = Array.from({length: 2 + randomInt(2)}, () => 6 + 10 * px + Math.random() * (CFG.cols * cell - 20 * px));
      for(const x of a.spots) add('bshadow', {left: x - 8 * px + 'px', top: top - 3 * px + 'px', width: 16 * px + 'px', height: 4 * px + 'px'});
    } else {                                                 // the whole floor glows, then the wave runs along it
      add('bwarn', {left: '6px', top: top - 4 * px + 'px', width: CFG.cols * cell + 'px', height: 4 * px + 'px'});
    }
    this.attacks.push(a);
  },
  // The attack lands: who's in the way gets hurt.
  land(a){
    const B = CFG.boss, n = this.number(), dmg = B.damage[a.kind] * B.damageGrowth ** (n - 1) * (LAYERRULE.rule().boss?.damage || 1);
    const cell = M.cell, px = M.px, top = (S.depth + 1) * cell;
    for(const el of a.els) el.remove(); a.els = [];          // (the warnings go)
    const targets = this.targets();
    if(a.kind === 'slam'){
      // A long bar of blocks punches up from behind the boss in that column, then sinks back.
      const left = 6 + a.col * cell, n = B.punchBlocks;
      const bar = this.blocksOf(a.col, n);
      bar.animate([{transform: 'none'}, {transform: `translateY(${-n * cell}px)`, offset: 0.25},
                   {transform: `translateY(${-n * cell}px)`, offset: 0.7}, {transform: 'none'}],
                  {duration: 700, easing: 'ease-out'}).onfinish = () => bar.remove();
      a.els.push(bar);
      for(const t of targets) if(t.cx >= left && t.cx < left + cell) this.hurt(t, dmg, left + cell / 2, CFG.boss.launch.slam);   // (thrown up)
    } else if(a.kind === 'rocks'){
      // Each rock falls from the top of the screen, speeding up like a real fall; where it lands it hurts
      // whoever is close, then breaks into 2 or 3 smaller rocks that bounce once and fall off the screen.
      const fallMs = B.rockFall * 1000;
      for(const x of a.spots){
        const rock = make('img', 'brock', {src: CFG.forest.rock, style: {left: x - 8.5 * px + 'px', top: top - 16 * px + 'px', width: 17 * px + 'px', height: 16 * px + 'px'}});
        rock.animate([{transform: `translateY(${-(top + MOVE.world.y) - 16 * px}px)`}, {transform: 'none'}],
                     {duration: fallMs, easing: 'cubic-bezier(.55,0,1,.45)'});   // (slow at first, fast at the end)
        M.world.appendChild(rock);
        setTimeout(() => {
          if(!rock.isConnected) return;                      // (the fight ended meanwhile)
          rock.remove();
          if(!this.active()) return;
          for(const t of this.targets()) if(Math.abs(t.cx - x) < 12 * px) this.hurt(t, dmg, x);
          this.shatter(x, top);
        }, fallMs);
      }
    } else {
      // A wave of the 6 blocks behind the boss's top row smashing up, one column after another from a side;
      // whoever stands on that column when its block comes up is hit (anyone in the air jumps over it).
      const fromLeft = Math.random() < 0.5;
      for(let i = 0; i < CFG.cols; i++){
        const c = fromLeft ? i : CFG.cols - 1 - i, delay = i * B.waveStep * 1000;
        const block = this.blocksOf(c, 1);
        block.animate([{transform: 'none'}, {transform: `translateY(${-cell}px)`, offset: 0.35}, {transform: 'none'}],
                      {duration: 450, delay, easing: 'ease-out'}).onfinish = () => block.remove();
        a.els.push(block);
        setTimeout(() => {
          if(!this.active() || this.lost) return;
          const left = 6 + c * cell;
          for(const t of this.targets()) if(!t.air && t.cx >= left && t.cx < left + cell) this.hurt(t, dmg, left + cell / 2, CFG.boss.launch.wave);
        }, delay + 150);
      }
    }
  },
  // A stack of n blocks (in the boss block's colours) hidden behind the boss in column c, ready to be
  // pushed up out from behind its top edge. It sits in a window that ends at the boss's bottom edge (so none
  // of it shows below the boss); the stack itself is what moves (returned), the window goes with it.
  blocksOf(c, n){
    const cell = M.cell, top = (S.depth + 1) * cell;
    const wrap = document.createElement('div'), bar = document.createElement('div');
    wrap.className = 'bpunch';
    Object.assign(wrap.style, {left: 6 + c * cell + 'px', top: top - n * cell + 'px', width: cell + 'px', height: (n + 2) * cell + 'px'});
    Object.assign(bar.style, {position: 'absolute', left: '0', top: n * cell + 'px', width: cell + 'px', height: n * cell + 'px'});
    wrap.appendChild(bar);
    bar.remove = () => wrap.remove();                        // (removing the stack removes its window)
    for(let k = 0; k < n; k++){
      make('img', '', {src: CFG.boss.punch, style: {position: 'absolute', left: '0', top: k * cell + 'px', width: cell + 'px', height: cell + 'px', imageRendering: 'pixelated'}}, bar);
    }
    M.world.appendChild(wrap);
    return bar;
  },

  // Who can be hurt: the miner and the Workers on screen that are up. Drills can't.
  targets(){
    const list = [];
    if(!(SLIMES.minerDown > 0)) list.push({who: 'miner', el: M.miner, cx: MOVE.miner.x + M.minerSize / 2, air: MOVE.hop.air});
    for(const w of WORKERS.list) if(!(w.ko > 0)) list.push({who: w, el: w.el, cx: w.x + WORKERS.width() / 2, air: !!w.air});
    return list;
  },
  // A hit: less whatever their defence blocks (the miner's, or that Worker's own).
  // fromX = where the hit came from: they're knocked away from it (a little hop sideways and back), or, with
  // launch = [height, sideways] (a slam or a wave from below), really thrown up into the air and away.
  // src = what hit them (a slime, 'bomb', or nothing: the boss), for a parry's counter hit.
  // A hit meant for the miner: with the shield up it's blocked or parried (see BLOCK); otherwise a Guard close by
  // may jump in front of it (see ROLES).
  hurt(t, dmg, fromX = t.cx, launch = null, src = null){
    if(t.who === 'miner' && !BLOCK.raised()){ const g = ROLES.guardFor(t); if(g){ FX.pop(g.el, 'GUARD', 'guard'); t = g; } }
    const B = CFG.boss, who = t.who === 'miner' ? 'miner' : t.who.wi;
    let n = Math.max(1, Math.round(dmg * (1 - EQUIP.defence(who))));
    if(t.who === 'miner'){ n = BLOCK.filter(n, src); if(!n) return; }   // (parried: nothing at all)
    t.el.classList.add('hurtflash'); setTimeout(() => t.el.classList.remove('hurtflash'), 150);
    if(t.who === 'miner') this.minerHurtAt = performance.now(); else t.who.hurtAt = performance.now();   // (its health bar shows for a moment)
    const side = Math.sign(t.cx - fromX) || (Math.random() < 0.5 ? -1 : 1), away = side * B.knockback * M.px;
    if(!launch) t.el.animate([{translate: '0 0'}, {translate: `${away}px ${-B.knockback / 2 * M.px}px`, offset: 0.3}, {translate: '0 0'}],
                             {duration: B.knockbackTime, easing: 'ease-out'});
    FX.hurt(t.el, n);
    if(t.who === 'miner'){
      FX.edge();                                             // (the edges of the screen flash red)
      this.hpMiner -= n; this.eat('miner', minerHp());
      if(this.hpMiner > 0 && launch) MOVE.fling(side * launch[1] * M.px, launch[0] * M.px);   // (still up: thrown)
      if(this.hpMiner <= 0){                                 // the miner is down: a boss fight starts over; a slime: it gets up later
        this.hpMiner = 0; MOVE.hop.air = false;
        if(this.active()) this.lose('The miner was knocked out!');
        else SLIMES.minerOut();
      }
    } else {
      const w = t.who;
      w.hp -= n; this.eat(w, this.wHp(w));
      if(w.hp > 0 && launch) WORKERS.fling(w, side * launch[1] * M.px, launch[0] * M.px);   // (still up: thrown)
      if(w.hp <= 0){
        // (outside a boss fight: injured, off to rest for a while once they've lain there a moment; see HEALTH)
        const injured = !this.active();
        if(injured) HEALTH.injure(w.wi);
        w.ko = injured ? 1.5 : B.koSeconds; w.hp = 0; w.air = false; w.goal = -1; w.slime = null; w.el.classList.add('ko');
        w.tx = w.x; WORKERS.drawLook(w, 0);                  // (its standing picture, not a walking one)
        w.y = WORKERS.groundTop(w.x);                        // (it lies on its side on the ground until it gets up)
        setTransform(w.el, `translate(${snapPx(w.x)}px,${snapPx(w.y)}px) rotate(90deg)`);
      }
    }
  },
  // Eat cooked food from the inventory while below eatBelow of full health (the smallest helpings first).
  eat(who, full){
    const B = CFG.boss, foods = Object.keys(B.heal).sort((a, b) => B.heal[a] - B.heal[b]);
    const get = () => who === 'miner' ? this.hpMiner : who.hp, set = v => { if(who === 'miner') this.hpMiner = v; else who.hp = v; };
    while(get() > 0 && get() <= full * B.eatBelow){
      const food = foods.find(id => S.inv[id] > 0);
      if(!food) break;
      S.inv[food]--; const before = get(); set(Math.min(full, get() + B.heal[food]));
      if(get() > before) FX.heal(who === 'miner' ? M.miner : who.el, get() - before);
    }
    renderInventory();
  },
  clearAttacks(){
    for(const a of this.attacks) for(const el of a.els) el.remove();
    this.attacks = [];
    for(const rock of M.world.querySelectorAll('.brock')) rock.remove();
    for(const bit of this.bits) bit.el.remove();
    this.bits = [];
  },
  // A falling rock lands: it breaks into 2 or 3 small rocks (the Rock item's picture) that bounce off the
  // boss, up and apart, then fall away past it, off the bottom of the screen.
  bits: [],            // {el, x, y, vx, vy}
  shatter(x, floor){
    const px = M.px, pic = CFG.stone.find(st => st.id === 'rock').icon;
    for(let i = 0, n = 2 + randomInt(2); i < n; i++){
      const el = make('img', 'brock', {src: pic, style: {left: '0', top: '0', width: 11 * px + 'px', height: 12 * px + 'px'}}, M.world);
      const side = (i - (n - 1) / 2) || (Math.random() - 0.5);
      this.bits.push({el, x: x - 5.5 * px, y: floor - 12 * px,
                      vx: (side * 40 + (Math.random() - 0.5) * 20) * px, vy: -(110 + Math.random() * 50) * px});   // (the bounce: up and apart)
    }
  },
  stepBits(dt){
    const g = CFG.boss.bitGravity * M.px, bottom = -MOVE.world.y + (M.viewH || $('tap').clientHeight) + 40 * M.px;
    for(const b of [...this.bits]){
      b.vy += g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if(b.y > bottom){ b.el.remove(); this.bits.splice(this.bits.indexOf(b), 1); continue; }
      setTransform(b.el, `translate(${snapPx(b.x)}px,${snapPx(b.y)}px)`);
    }
  },

  // ---- Drawing ----
  show(f){
    this.place(S.depth, true);
    if($('food').parentElement.hidden) this.drawFood();     // (back in the mine: the food counter again)
    $('bossHud').hidden = false;
    if(this.hudTop == null){                                 // (just under the Mining level and its xp bar; measured once, not every frame)
      const skill = $('skillHud');
      this.hudTop = skill.offsetTop + skill.offsetHeight + 3 * parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sp'));
      $('bossHud').style.top = this.hudTop + 'px';
    }
    const share = Math.max(0, Math.min(1, f.hp / this.maxHp()));
    $('bossBar').style.width = `calc(${Math.round(share * 64)}*var(--sp))`;   // (in whole pixels of the bar: 64 across)
    this.cover(1 - share);
    const time = Math.max(0, Math.ceil(f.time));
    $('bossInfo').textContent = `${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}`;   // (just the time left)
    this.bars(false);
  },
  // The boss block over line "depth" (and the one under it), with its fight faces once the fight is on; before that
  // (away = how many lines away it is) the approaching face, fading in a step with every line closer.
  place(depth, withFace, away){
    LAYER.door(depth);                                       // (its door, on top of the line)
    const cell = M.cell, px = M.px;
    if(!this.el){
      this.el = make('div', 'boss');
      this.face = make('img', 'bface', {alt: ''});
      M.world.appendChild(this.el);
      M.world.appendChild(this.face);                        // (its own picture, so it stays over the blocks that cover the boss)
    }
    const blockPic = LAYERPICS.get(CFG.boss.block, layerOfRow(depth));   // (in the layer's colours)
    if(this.el._pic !== blockPic){ this.el._pic = blockPic; this.el.style.backgroundImage = `url(${blockPic})`; }
    Object.assign(this.el.style, {left: '6px', top: (depth + 1) * cell + 'px', width: CFG.cols * cell + 'px', height: 2 * cell + 'px'});
    const B = CFG.boss, coming = !withFace && away > 0;
    this.face.hidden = !withFace && !coming;
    if(this.face.hidden) return;
    // Its face: the attack face while an attack is coming (and a moment after it lands), else the normal one;
    // not fighting yet: the approaching one.
    const angry = withFace && this.attacks.some(a => a.t < B.warn + (a.kind === 'rocks' ? B.rockFall : 0) + 0.3);
    const which = coming ? 'faceApproach' : angry ? 'faceAttack' : 'face', src = B[which];
    if(this.face.getAttribute('src') !== src) this.face.src = src;
    this.face.style.opacity = coming ? String(Math.max(0, B.showAhead + 1 - away) / B.showAhead) : '';
    const [w, h] = B.faceSizes[which];                     // (placed every frame, in case the size changed)
    Object.assign(this.face.style, {width: w * px + 'px', height: h * px + 'px',
      left: 6 + Math.floor((CFG.cols * 32 - w) / 2) * px + 'px', top: (depth + 1) * cell + CFG.boss.faceTop * px + 'px'});
  },
  // The boss's 12 blocks (6 × 2 lines) that come up over it: "share" = how much health is gone (0 to 1).
  // The bottom line first, then the top line, each in its own mixed-up order; all 12 at 0 health.
  cover(share){
    const order = this.coverOrder();
    const up = Math.min(order.length, Math.floor(share * order.length + 1e-9));
    order.forEach((el, i) => {
      if(!el) return;
      // A block just come up (not the ones already up when the fight first shows): the boss cracks there.
      if(i < up && this.coverUp != null && !el.classList.contains('overboss') && !OFFLINE.quiet)
        this.chips(el.offsetLeft + el.offsetWidth / 2, el.offsetTop + el.offsetHeight / 2);
      el.classList.toggle('overboss', i < up);
    });
    this.coverUp = up;
    if(!up) for(const el of M.world.querySelectorAll('.overboss')) el.classList.remove('overboss');   // (any left from before)
    // The line just under the boss stays in front of it during a fight (none of it when there's no fight).
    const below = !$('bossHud').hidden ? M.rows.get(S.depth + 2) || [] : [];
    for(const el of M.world.querySelectorAll('.underboss')) if(!below.includes(el)) el.classList.remove('underboss');
    for(const el of below) el?.classList.add('underboss');
  },
  coverUp: null,       // how many were up last time (null: none shown yet this fight)
  // Has column c of the boss's top line crumbled (a normal block over it)?
  covered: c => !!M.rows.get(S.depth)?.[c]?.classList.contains('overboss'),
  // A few small rocks in the boss's colours shooting out from x, y (in the shaft), up and apart, then falling away.
  chips(x, y, count){
    const px = M.px, pic = this.chipPic ||= pixelIcon(['.OOO.', 'OLLMO', 'OLMDO', 'OMDDO', '.OOO.'], {O: '#353658', L: '#b4b8c2', M: '#7c8088', D: '#5a5d66'}, true);
    for(let i = 0, n = count || 3 + randomInt(3); i < n; i++){
      const el = make('img', 'brock', {src: pic, style: {left: '0', top: '0', width: 5 * px + 'px', height: 5 * px + 'px'}}, M.world);
      this.bits.push({el, x: x - 2 * px, y: y - 2 * px, vx: (Math.random() - 0.5) * 160 * px, vy: -(100 + Math.random() * 100) * px});
      setTransform(el, `translate(${snapPx(x - 2 * px)}px,${snapPx(y - 2 * px)}px)`);
    }
  },
  coverOrder(){
    const mix = row => [...Array(CFG.cols).keys()].sort((a, b) => ((a * 7 + row * 13) % 11) - ((b * 7 + row * 13) % 11));
    return [S.depth + 1, S.depth].flatMap(row => mix(row).map(c => M.rows.get(row)?.[c]));
  },
  // No fight on: no health bars, timer or attacks (the block itself may still show).
  hideFight(){
    if($('bossHud').hidden && !this.attacks.length) return;
    $('bossHud').hidden = true;
    this.cover(0); this.coverUp = null;
    this.clearAttacks();
    for(const bar of document.querySelectorAll('.hpbar')) bar.remove();
  },
  unbar(el){ el.querySelector('.hpbar')?.remove(); },
  // Health bars on the miner and the Workers: only for a moment (barSeconds) after being hurt, never when knocked out.
  // Out of fights: on whoever's still healing (see HEALTH).
  bars(minerDown){
    const now = performance.now(), calm = !HEALTH.fighting(), show = (at, hp) => (at && now - at < CFG.boss.barSeconds * 1000) || (calm && hp != null);
    !minerDown && show(this.minerHurtAt, this.hpMiner) ? this.bar(M.miner, this.hpMiner, minerHp()) : this.unbar(M.miner);
    for(const w of WORKERS.list) !(w.ko > 0) && show(w.hurtAt, w.hp) ? this.bar(w.el, w.hp, this.wHp(w)) : this.unbar(w.el);
  },
  bar(el, hp, full){
    let bar = el.querySelector('.hpbar');
    bar ||= make('div', 'hpbar', {innerHTML: '<i></i>'}, el);
    bar.firstChild.style.width = Math.max(0, (hp ?? full) / full * 100) + '%';
  },
  hide(){
    if(!this.el && $('bossHud').hidden){ if(!LAYER.busy) LAYER.removeDoor(); return; }
    this.el?.remove(); this.face?.remove(); this.el = this.face = null; $('bossHud').hidden = true;
    if(!LAYER.busy) LAYER.removeDoor();
    this.cover(0); this.coverUp = null;
    this.clearAttacks();
    for(const bar of document.querySelectorAll('.hpbar')) bar.remove();
  },
  // Is the mine on screen (not the forest, pond or base)? Only then does anything of a fight show.
  watching: () => !awayFromMine(),
  drawFood(){
    $('food').parentElement.hidden = true;                    // (the food counter isn't shown any more: food still heals in boss fights)
    const B = CFG.boss, total = Object.keys(B.heal).reduce((sum, id) => sum + (S.inv[id] || 0), 0);
    if(!$('foodIcon').src) $('foodIcon').src = itemOf(Object.keys(B.heal)[0])?.icon || '';
    if(!$('foodBox').style.backgroundImage) $('foodBox').style.backgroundImage = `url(${SPRITES.equipButton})`;
    $('food').textContent = fmt(total);
  },
  // A big note at the top (like a level-up), with a second line underneath.
  note(title, sub){
    if(OFFLINE.quiet || !title || !this.watching()) return;  // (not over the forest, pond or base)
    const note = make('div', 'levelup');
    let i = 0;
    const wave = text => [...text].map(ch => `<span style="--i:${i++}">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('');
    note.innerHTML = `<div>${wave(title)}</div>` + (sub ? `<div class="unlocks">${wave(sub)}</div>` : '');
    LEVEL_NOTES.add(note);
  },
};
