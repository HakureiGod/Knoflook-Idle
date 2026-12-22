import {CFG} from './00-settings.js';
import {$, ROSTER, S, esc, faceOf, fmt, gain, hslToRgb, owned, randomInt, rgbToHsl, save, setSize, setTransform, tally} from './01-basics.js';
import {COINS, DRILL_FLASH, M, ORE_FLY, buzz, chipsFly, chipsOf, freshLine, goDown, hit, hitBelow, paintLine, rand, rollCoins, rollOres, standingBlocks, tapDamage} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {MOVE, inShaft, layout, settle, snapPx, surfaceAt} from './04-movement.js';
import {boughtCount, canPay, hitInterval, minerOf, pay, priceOf, renderInventory} from './06-upgrades-inventory-shop.js';
import {WIN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {BIT, EQUIP} from './09-pond-tools-equipment.js';
import {ITEMS, iconSize, itemOf, make} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {CHEST, DROPS} from './12-chests.js';
import {WORKERINFO} from './12-workers.js';
import {CREW} from './12a-crew.js';
import {WTRAITS} from './12a2-traits.js';
import {BOOSTS} from './12c-boosts.js';
import {HEALTH, LAYERRULE} from './12d-health-layers-goals-collection.js';
import {BLOCK, FX, ROLES, TRAITS} from './12f-combat.js';
import {BONUS} from './12h-bonus.js';
import {OFFLINE, SKILLS, minerHp} from './13-skills-offline.js';
import {MSG} from './13a-messages.js';
import {render} from './14-ui-loop.js';
// Workers or Drills on screen: as many in list as "want", each new one an element of class cls at a random spot
// along the shaft (make(x) gives the rest of it).
function crowd(list, want, cls, make1){
  while(list.length < want){ const x = WORKERS.randomX(); list.push({el: make('div', cls, {}, M.world), ...make1(x)}); }
  while(list.length > want) list.pop().el.remove();
}

export const WORKERS = {
  list: [],            // workers on screen: {el, x, y, tx (where it's walking to), timer, goal (block column, or -1)}
  hiddenTimer: 0,      // for workers beyond workerCap, which mine without being drawn
  info: () => minerOf('worker'),
  width: () => CFG.workerSprite.w * M.px,
  height: () => CFG.workerSprite.h * M.px,

  // The top of a worker standing at x: the lowest part of its outline rests on the ground.
  groundTop(x){
    const P = CFG.workerSprite;
    let y = Infinity;
    P.feet.forEach((lowest, col) => { y = Math.min(y, surfaceAt(x + (col + 0.5) * M.px) - (lowest + 1) * M.px); });
    return y;
  },
  blockX(c){ return 6 + c * M.cell + (M.cell - this.width()) / 2; },            // standing in the middle of block c
  randomX(){ return 6 + Math.random() * (M.cell * CFG.cols - this.width()); },   // anywhere along the shaft

  // Draw the right body (standing, walking left or right) with their own face on top.
  drawLook(w, dt){
    const P = CFG.workerSprite;
    const body = w.tx < w.x ? 'left' : w.tx > w.x ? 'right' : 'stand';
    w.face = faceOf(ROSTER.byId(w.id));
    if(w.color == null) w.color = randomInt(P.colors.length);  // (normally set by sync: the Worker's own colour)
    const look = body + w.face + ':' + w.color + ':' + M.px;
    if(w.look === look) return;                              // nothing changed since last time
    w.look = look;
    const [fx, fy] = P.faceAt[body], px = M.px;
    Object.assign(w.el.style, {                              // two pictures: the face on top of the body
      backgroundImage: `url(${P.faces[w.face]}), url(${P.colors[w.color][body]})`,
      backgroundPosition: `${fx * px}px ${fy * px}px, 0 0`,
      backgroundSize: `${P.faceW * px}px ${P.faceH * px}px, 100% 100%`,
      backgroundRepeat: 'no-repeat',
    });
  },

  // Add or remove workers on screen to match how many you own.
  sync(){
    const info = this.info();
    crowd(this.list, Math.min(owned('worker') - CREW.away('mine'), CFG.workerCap), 'worker', x =>   // (not those away at a job)
      ({x, y: this.groundTop(x), tx: x, timer: Math.random() * info.hitEvery, goal: -1, vy: 0, air: false, shake: 0}));
    // Each one on screen is one Worker (w.id: their id in the roster; w.wi, their number in the mine, is worked
    // out from it every time it's asked for, so it's always right even after someone leaves).
    for(const w of this.list) if(!w._wiLinked){
      w._wiLinked = true;
      Object.defineProperty(w, 'wi', {configurable: true, get(){ const r = ROSTER.byId(this.id); return r && r.job === 'mine' ? CREW.index(r) : null; },
        set(i){ this.id = CREW.at('mine', i)?.id ?? null; }});
    }
    const key = owned('worker') + ':' + CREW.away('mine') + ':' + this.list.length + ':' + [...DRILLS.seats()].join();
    if(this.colorKey !== key){
      this.colorKey = key;
      // Which Worker each one is: those still at home keep who they are, the others are the ones left over (in
      // their own colour); one who just got off their Drill appears right next to it.
      const home = CREW.home('mine').map(i => CREW.at('mine', i).id), at = new Set(home), used = new Set();
      for(const w of this.list){ if(at.has(w.id) && !used.has(w.id)) used.add(w.id); else w.id = null; }
      const spare = home.filter(id => !used.has(id));
      for(const w of this.list){
        if(w.id == null){ w.id = spare.shift() ?? null; const drop = DRILLS.dropAt[w.id]; if(drop){ w.x = w.tx = drop.x; w.y = drop.y; w.goal = -1; w.air = false; } }
        delete DRILLS.dropAt[w.id]; w.color = ROSTER.byId(w.id)?.look ?? 0;
      }
    }
  },

  // Called every frame.
  // One of the Workers on foot who aren't drawn (beyond the on-screen cap), at random: their number in the mine.
  unseen(){ const shown = new Set(this.list.map(w => w.wi)), L = CREW.home('mine').filter(i => !shown.has(i)); return L.length ? L[randomInt(L.length)] : -1; },
  step(dt){
    const info = this.info();
    if(!info) return;
    DRILLS.checkBattle();
    this.sync();
    const J = CFG.workerJump, speed = CFG.workerSpeed * M.cell;
    const every = (BOSS.active() ? CFG.boss.workerHitEvery : info.hitEvery) / BOOSTS.mult('fast') / BONUS.mult('workers');   // (lasting bonuses: faster)   // (slower in a boss fight; a Fast mining boost: quicker)
    for(const w of this.list){
      // Knocked out by a boss: lies there (see .ko) until it gets back up with full health.
      if(w.ko > 0){
        w.ko -= dt;
        if(w.ko > 0) continue;
        if(!HEALTH.injured('mine', w.wi)) w.hp = BOSS.wHp(w);   // (an injured one goes off to rest instead: see HEALTH)
        w.el.classList.remove('ko'); w.goal = -1; w.timer = 0.5;
        w.el.animate([{filter: 'brightness(4)'}, {filter: 'brightness(1)'}], {duration: 350, easing: 'ease-out'});   // (back up: a quick white flash)
      }
      // A rider walking back to their Drill (after a battle, or just put on it): over to it, then hop on.
      w.board = DRILLS.boardingFor(w.wi);
      if(w.board != null && !w.air){ const d = DRILLS.list[w.board]; w.goal = -1; w.slime = null; w.bonusWait = 0; w.bonus = false; w.tx = d.x + DRILLS.width() / 2 - this.width() / 2; }
      // Time to mine? Pick a random block and walk to it.
      w.timer = Math.min(w.timer, every) - dt * EQUIP.pace(w.wi);   // (never waiting longer than "every"; faster with their speed)
      if(ENCOUNTER.active && w.goal >= 0 && !w.air) w.goal = -1;   // (an encounter: blocks can wait)
      if(w.board == null && w.timer <= 0 && w.goal < 0 && !w.slime){
        const slime = SLIMES.pick();
        if(slime && (ENCOUNTER.active || ROLES.of(w.wi) === 'fighter' || Math.random() < CFG.slime.workerAttack)) w.slime = slime;   // (a slime about: maybe go for it; in an encounter, or a Fighter, always)
        else if(ENCOUNTER.active) w.timer = 0.3;             // (only slimes in the air: wait for one to land)
        else {
          const standing = standingBlocks();
          if(standing.length){ w.goal = ROLES.of(w.wi) === 'guard' ? ROLES.guardBlock(standing) : standing[randomInt(standing.length)]; w.tx = this.blockX(w.goal); }   // (a Guard: by the miner)
          else w.timer = 0.5;
        }
      }
      if(w.slime){                                           // going for a slime: follow it while it sits
        if(!SLIMES.list.includes(w.slime)){ w.slime = null; w.timer = 0; }
        else if(!w.air && !w.slime.air) w.tx = Math.round(w.slime.x - this.width() / 2);
      }

      // Walk towards tx (both kept inside the shaft, so nobody ends up in a wall).
      w.tx = inShaft(w.tx, this.width()); w.x = inShaft(w.x, this.width());
      const dx = w.tx - w.x, stepX = speed * dt;
      w.x = Math.abs(dx) <= stepX ? w.tx : w.x + Math.sign(dx) * stepX;
      const ground = this.groundTop(w.x);
      w.shake -= dt;

      if(w.air){
        // In the air: fall back down; on landing, hit the block.
        if(w.kvx){ w.x = inShaft(w.x + w.kvx * dt, this.width()); w.tx = w.x; }   // (thrown: drifting sideways)
        w.y += w.vy * dt;
        w.vy += J.gravity * M.px * dt;
        if(w.vy > 0 && w.y >= ground){
          w.y = ground; w.air = false; w.shake = J.shake; w.kvx = 0;
          if(w.hopping != null){ DRILLS.getOn(w.hopping); w.hopping = null; w.gone = true; continue; }   // (onto their Drill: they're the rider now)
          if(w.slime){                                       // landed on (or next to) a slime
            SLIMES.workerLands(w, this.list.indexOf(w));
            w.slime = null; w.timer += every; w.goal = -1; w.tx = w.x;
            continue;                                        // (drawn next frame)
          }
          const depthBefore = S.depth, power = BOSS.active() ? EQUIP.attack(w.wi) * EQUIP.crit(w.wi) : this.blockHit(w);   // (a boss: × their attack, maybe a critical hit; a block: their mining power)
          const look = w.goal >= 0 ? chipsOf(S.depth, w.goal) : null, goal = w.goal;
          if(look?.boss) EQUIP.xp('workers', power * (w.bonus ? 2 : 1));   // (Combat xp for hitting the boss)
          WTRAITS.hitter = BOSS.active() ? null : CREW.at('mine', w.wi);   // (whose blocks: see blockDrops)
          const landed = w.goal >= 0 && hit(w.goal, power);
          // The bonus hit does double damage: a second hit, if that block is still there (same line).
          if(landed && w.bonus && S.depth === depthBefore && S.line && S.line[w.goal] > 0) hit(w.goal, power);
          WTRAITS.hitter = null;
          if(landed){
            chipsFly(look, w.x + this.width() / 2, w.y + this.height(), !look.boss && (S.depth !== depthBefore || !(S.line?.[goal] > 0)));
            w.el.classList.add('mine');
            setTimeout(() => w.el.classList.remove('mine'), 150);
            render();
            // The rare second hit: jump again at once, higher, and hit the same spot again on landing.
            if(!w.bonus && Math.random() < J.bonusChance && S.line && S.line[w.goal] > 0){
              w.bonus = true; w.bonusWait = J.bonusWait;     // (it stays on its spot, shaking, then jumps: see below)
              continue;                                      // (drawn next frame)
            }
            w.timer += every;
          } else w.timer = 0;                                // the block was already gone: pick another
          w.goal = -1; w.tx = w.x; w.bonus = false;
        }
      } else {
        w.y = settle(w.y, ground, dt);                       // stand on the ground
        if(w.bonusWait > 0){
          // Waiting for its bonus hit: then the higher jump (unless that block has gone meanwhile).
          w.bonusWait -= dt;
          if(w.bonusWait <= 0){
            if(S.line && S.line[w.goal] > 0){ w.air = true; w.vy = -Math.sqrt(2 * J.gravity * J.height * J.bonusHeight) * M.px; }
            else { w.timer += every; w.goal = -1; w.tx = w.x; w.bonus = false; }
          }
        } else if(w.x === w.tx){
          if(w.board != null){ w.air = true; w.hopping = w.board; w.vy = -Math.sqrt(2 * J.gravity * J.height * 1.6) * M.px; }   // (at their Drill: hop up onto it)
          else if(w.slime){ if(!w.slime.air) { w.air = true; w.vy = -Math.sqrt(2 * J.gravity * J.height) * M.px; } }   // (next to the slime: jump on it)
          else if(w.goal >= 0){
            // Arrived at its block: hop (or pick another if that block is already gone).
            if(S.line && (!(S.line[w.goal] > 0) || (BOSS.active() && !standingBlocks().includes(w.goal)))){ w.goal = -1; w.timer = 0; }   // (gone, or crumbled: pick another)
            else { w.air = true; w.vy = -Math.sqrt(2 * J.gravity * J.height) * M.px; }
          } else if(Math.random() < dt * 0.6) w.tx = this.randomX();   // nothing to do: wander somewhere
        }
      }

      // Draw it.
      w.el.classList.toggle('walk', w.x !== w.tx);
      w.el.classList.toggle('airborne', w.air);
      this.drawLook(w, dt);
      EQUIP.armour(w, w.tx < w.x ? 'left' : w.tx > w.x ? 'right' : 'stand');   // (their helmet and chestplate, in battle)
      setSize(w.el, this.width(), this.height());
      const jitter = w.shake > 0 ? Math.round(Math.sin(w.shake * 70)) * J.shakeAmp * M.px : 0;   // the shake after landing
      setTransform(w.el, `translate(${snapPx(w.x + jitter)}px,${snapPx(w.y)}px)`);
    }
    if(this.list.some(w => w.gone)){ for(const w of this.list) if(w.gone) w.el.remove(); this.list = this.list.filter(w => !w.gone); }   // (on their Drill now)

    // Workers beyond the on-screen cap: each still lands one hit every hitEvery seconds, unseen.
    const hidden = owned('worker') - CREW.away('mine') - this.list.length;
    if(hidden > 0){
      this.hiddenTimer += dt * hidden / every;
      while(this.hiddenTimer >= 1){
        this.hiddenTimer--;
        const standing = standingBlocks();
        if(standing.length){
          const col = standing[randomInt(standing.length)];
          const power = BOSS.active() ? EQUIP.attack(this.list.length + randomInt(hidden)) : 1;   // (one of the unseen ones' weapon)
          if(BOSS.active()) EQUIP.xp('workers', power);
          WTRAITS.hitter = BOSS.active() ? null : CREW.at('mine', this.unseen());
          if(hit(col, power) && Math.random() < J.bonusChance && S.line && S.line[col] > 0) hit(col, power);   // (the rare second hit)
          WTRAITS.hitter = null;
        }
      }
    }
  },

  // A Worker's hit on a block: 1, more with mining power (the fractions add up over their hits, like the miner's).
  blockHit(w){
    w.carry = (w.carry || 0) + Math.max(0.2, 1 + EQUIP.total(w.wi, 'power') / 100);
    const n = Math.floor(w.carry + 1e-9); w.carry -= n;
    return Math.max(1, n);
  },
  // Thrown (by a boss's slam or wave): up "height", drifting "sideways" while in the air; it forgets what it was
  // going to do and just lands.
  fling(w, sideways, height){
    const g = CFG.workerJump.gravity * M.px, up = Math.sqrt(2 * g * height);
    w.air = true; w.vy = -up; w.kvx = sideways / (2 * up / g);
    w.goal = -1; w.slime = null; w.bonus = false; w.bonusWait = 0; w.tx = w.x;
  },
  reset(){ this.list.forEach(w => w.el.remove()); this.list = []; this.hiddenTimer = 0; },
};

// ===== SLIMES (see CFG.slime) =====
// Now and then a broken block lets a slime out. It jumps up onto the top blocks and hops about, sometimes
// jumping at the miner or a Worker (landing on them hurts, as a boss's hits do). Tap it, or let the Workers jump
// on it, until it dies: it drops gems, and maybe ores, bars or food. Not during a boss fight (any slimes about
// then leave), not while away, and they're gone when the game is reopened.
export const SLIMES = {
  // ---- The kinds' pictures: recolours of the blue one, made once as the game starts (see CFG.slime.kinds) ----
  pics: null,          // {kind number: {ground, jump, fall}} once made
  look(type, kind){ return this.pics?.[type]?.[kind] || CFG.slime.look[kind]; },
  makePics(){
    const L = CFG.slime, names = Object.keys(L.look), imgs = names.map(n => Object.assign(new Image(), {src: L.look[n]}));
    Promise.all(imgs.map(img => img.decode().catch(() => {}))).then(() => {
      const pics = {};
      L.kinds.forEach((K, type) => {
        pics[type] = {};
        names.forEach((n, j) => {
          const img = imgs[j];
          if(K.hue == null || !img.naturalWidth){ pics[type][n] = L.look[n]; return; }
          const c = document.createElement('canvas'), g = c.getContext('2d');
          c.width = img.naturalWidth; c.height = img.naturalHeight; g.drawImage(img, 0, 0);
          const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
          for(let k = 0; k < p.length; k += 4){
            if(!p[k + 3]) continue;
            const [, sat, l] = rgbToHsl(p[k], p[k + 1], p[k + 2]);
            if(sat < 0.12) continue;                              // (black outline and greys stay as they are)
            const [r, gr, b] = hslToRgb(K.hue / 360, sat, Math.max(0, Math.min(1, l + K.light)));
            p[k] = r; p[k + 1] = gr; p[k + 2] = b;
          }
          g.putImageData(d, 0, 0);
          pics[type][n] = c.toDataURL();
        });
      });
      this.pics = pics;
    });
  },
  list: [],            // {el, x (its middle), y (its feet), vx, vy, air, timer, hp, max, flip}
  minerDown: 0,        // seconds until a miner knocked out by a slime gets back up
  fighting: false,     // were there slimes about last frame? (health bars show while there are)
  range: ([a, b]) => a + Math.random() * (b - a),
  rangeInt: ([a, b]) => a + randomInt(b - a + 1),
  // A block (line r, column c) just broke: maybe a slime jumps out of it.
  roll(r, c){
    const L = CFG.slime;
    if(OFFLINE.quiet || BOSS.active() || !BOSS.watching() || ENCOUNTER.active || this.list.length >= L.max || Math.random() >= L.chance * (LAYERRULE.rule().slimes || 1)) return;
    this.spawn(r, c);
  },
  // A slime jumping out of block (r, c) onto one of the top blocks. enc: one of an encounter's (tougher, no drops of its own).
  // Which kind a new slime is (see CFG.slime.kinds): mostly the strongest open at this depth, sometimes the one before.
  kindAt(depth){
    const open = CFG.slime.kinds.map((k, n) => n).filter(n => depth >= CFG.slime.kinds[n].depth), top = open.at(-1) ?? 0;
    return top > 0 && Math.random() < 0.3 ? top - 1 : top;
  },
  // o (a splitter's part): {part: true, type, x, y, hp, dmg} instead of a new one from a block. Returns the slime.
  spawn(r, c, enc = false, o = {}){
    const L = CFG.slime, cell = M.cell, el = make('div', 'slime' + (o.part ? ' part' : ''), {}, M.world), kind = o.type ?? this.kindAt(S.depth), K = L.kinds[kind];
    const hp = o.hp ?? Math.round((L.hp + L.hpPerDepth * S.depth) * K.hp * (enc ? CFG.encounter.hpMult : 1) * (LAYERRULE.rule().slimeHp || 1));
    const slime = {el, x: o.x ?? 6 + c * cell + cell / 2, y: o.y ?? (r + 1) * cell + cell * 0.6, vx: 0, vy: 0, air: true, timer: this.range(L.hopEvery), hp, max: hp, flip: false, enc,
                   type: kind, dmg: o.dmg ?? Math.round((L.damage + L.damagePerDepth * S.depth) * K.damage), part: !!o.part};
    this.list.push(slime);
    TRAITS.dress(slime);                                     // (maybe an elite, maybe a behaviour: see TRAITS)
    if(o.part) return slime;
    const standing = standingBlocks();                       // out onto one of the top blocks
    this.jump(slime, standing.length ? 6 + standing[randomInt(standing.length)] * cell + cell / 2 : slime.x, 1.4 + (enc ? Math.random() : 0));
    return slime;
  },
  // Jump towards x (its middle), "high" times the usual height.
  jump(s, x, high = 1){
    const L = CFG.slime, g = L.gravity * M.px, half = L.size.ground[0] * M.px / 2;
    x = inShaft(x - half, half * 2) + half;
    const up = Math.sqrt(2 * g * L.hopHeight * high * M.px);
    const drop = Math.max(-up * up / (2 * g) + 1, surfaceAt(x) - s.y);   // (how much lower it lands than it starts)
    const time = (up + Math.sqrt(Math.max(0, up * up + 2 * g * drop))) / g;
    s.air = true; s.vy = -up; s.vx = (x - s.x) / Math.max(0.2, time);
    if(Math.abs(x - s.x) > 1) s.flip = x < s.x;
  },
  // A slime on the ground, for a Worker to go for (or null).
  pick(){ const sitting = this.list.filter(s => !s.air && !s.dead); return sitting.length ? sitting[randomInt(sitting.length)] : null; },
  // Every frame: hop about, land, draw.
  step(dt){
    if(this.minerDown > 0 && (this.minerDown -= dt) <= 0){   // a knocked-out miner gets back up, with some health (see CFG.health)
      BOSS.hpMiner = Math.max(1, Math.ceil(minerHp() * CFG.health.getUp)); M.miner.classList.remove('ko');
      M.miner.animate([{filter: 'brightness(4)'}, {filter: 'brightness(1)'}], {duration: 350, easing: 'ease-out'});   // (a quick white flash)
    }
    if(!this.list.length && !this.fighting) return;
    if(BOSS.active()){ this.clear(); return; }               // (a boss fight: slimes leave)
    if(!BOSS.watching()) return;                             // (in the forest, pond or base: everything waits)
    const L = CFG.slime, px = M.px, g = L.gravity * px;
    for(const s of this.list){
      if(s.dead) continue;
      const half = L.size.ground[0] * px / 2;
      if(s.air){
        s.x += s.vx * dt; s.y += s.vy * dt; s.vy += g * dt;
        const kept = inShaft(s.x - half, half * 2) + half;     // (never into a wall: stop there and drop)
        if(kept !== s.x){ s.x = kept; s.vx = 0; }
        const ground = surfaceAt(s.x);
        if(s.vy > 0 && s.y >= ground){ s.y = ground; s.air = false; s.vx = 0; this.land(s); }
      } else {
        s.x = inShaft(s.x - half, half * 2) + half;          // (in case it ended up in a wall: back out)
        s.y = settle(s.y, surfaceAt(s.x), dt);               // (the block under it may break: it drops)
        if((s.timer -= dt) <= 0){
          s.timer = this.range(L.hopEvery);
          // (an encounter's enemies roam: now and then they go for someone close by, never across the shaft)
          const E = CFG.encounter, targets = s.enc ? BOSS.targets().filter(t => Math.abs(t.cx - s.x) <= E.reach * M.cell) : BOSS.targets();
          if(s.flee > 0) this.jump(s, TRAITS.fleeX(s), 1.2);      // (a thief with gold: off towards the far wall)
          else if(targets.length && Math.random() < (s.enc ? E.attackChance : L.attackChance)){ s.target = targets[randomInt(targets.length)].who; this.jump(s, targets.find(t => t.who === s.target).cx); }
          else { const standing = standingBlocks(); this.jump(s, standing.length ? 6 + standing[randomInt(standing.length)] * M.cell + M.cell / 2 : s.x + (Math.random() - 0.5) * 3 * M.cell); }
        }
      }
      this.draw(s);
    }
    // Health bars on everyone while slimes are about; when they're all gone everyone's healed again.
    const any = this.list.some(s => !s.dead);
    if(any){
      if(BOSS.hpMiner == null) BOSS.hpMiner = minerHp();
      for(const w of WORKERS.list) if(w.hp == null) w.hp = BOSS.wHp(w);
      BOSS.bars(this.minerDown > 0);
    } else if(this.fighting) this.calm();
    this.fighting = any;
    // An encounter is lost when the miner and every Worker are down at once (see ENCOUNTER.lose).
    if(ENCOUNTER.active && this.minerDown > 0 && !WORKERS.list.some(w => !(w.ko > 0) && !HEALTH.injured('mine', w.wi))) ENCOUNTER.lose();
  },
  // Landed: if it jumped at someone and lands on them (and they're on the ground), it hurts them.
  land(s){
    const who = s.target; s.target = null;
    if(!who) return;
    const t = BOSS.targets().find(x => x.who === who), half = CFG.slime.size.ground[0] * M.px / 2;
    const width = who === 'miner' ? M.minerSize : WORKERS.width();
    if(t && !t.air && Math.abs(t.cx - s.x) < half + width / 2){
      BOSS.hurt(t, s.dmg ?? Math.round(CFG.slime.damage + CFG.slime.damagePerDepth * S.depth), s.x, null, s);
      TRAITS.landed(s, t);                                   // (a thief: grabs some gold)
    }
  },
  draw(s){
    const L = CFG.slime, px = M.px, kind = s.air ? (s.vy < 0 ? 'jump' : 'fall') : 'ground';
    const [w, h] = L.size[kind];
    if(s.kind !== kind || s.pic !== this.pics){ s.kind = kind; s.pic = this.pics; s.el.style.backgroundImage = `url(${this.look(s.type || 0, kind)})`; TRAITS.place(s, w); }
    s.el.style.width = w * px + 'px'; s.el.style.height = h * px + 'px';
    setTransform(s.el, `translate(${snapPx(s.x - w * px / 2)}px,${snapPx(s.y - h * px)}px)` + (s.flip ? ' scaleX(-1)' : ''));
    BOSS.bar(s.el, s.hp, s.max);
  },
  // A tap: if it's on a slime, the miner hits it (true), otherwise it's a normal tap on the mine (false).
  tapAt(x, y){
    if(this.minerDown > 0 || BOSS.lost) return false;
    const s = this.list.find(s => { if(s.dead) return false; const b = s.el.getBoundingClientRect(), pad = 14; return x >= b.left - pad && x <= b.right + pad && y >= b.top - pad && y <= b.bottom + pad; });
    if(!s) return false;
    const power = tapDamage() * EQUIP.attack('miner') * EQUIP.crit('miner');
    this.hurt(s, power, 'miner', EQUIP.critNow);
    buzz(8, 'tap');
    return true;
  },
  // A Worker landed while going for slime w.slime: a hit if it's close enough.
  workerLands(w, index){
    const s = w.slime;
    if(!s || s.dead || !this.list.includes(s)) return;
    const half = CFG.slime.size.ground[0] * M.px / 2;
    if(Math.abs(w.x + WORKERS.width() / 2 - s.x) < half + WORKERS.width() / 2){
      this.hurt(s, EQUIP.attack(w.wi) * EQUIP.crit(w.wi), 'workers', EQUIP.critNow);
      w.el.classList.add('mine'); setTimeout(() => w.el.classList.remove('mine'), 150);
    }
  },
  // A hit on a slime: Combat xp for whoever hit it, a flash, a little knock up, the damage number (yellow with "!"
  // for a critical hit); at 0 it dies. (Armour takes the edge off: see TRAITS.)
  hurt(s, damage, page, crit = false){
    if(s.dead) return;
    damage = TRAITS.damage(s, damage);
    EQUIP.xp(page, damage);
    s.hp -= damage;
    s.el.classList.add('hurt'); setTimeout(() => s.el.classList.remove('hurt'), 80);
    FX.hit(s.el, damage, crit);
    if(s.hp <= 0) this.die(s);
    else if(!s.air){ s.air = true; s.vy = -Math.sqrt(2 * CFG.slime.gravity * 6) * M.px; s.vx = 0; }   // (a little bounce)
  },
  // It dies: its drops pop out (gems for sure; maybe ores, bars, food), and it squashes and fades away.
  die(s){
    s.dead = true;
    const L = CFG.slime, xp = (L.killXp + L.killXpPerDepth * S.depth) * (L.kinds[s.type || 0]?.xp || 1);   // Combat xp for everyone (more for stronger kinds)
    SKILLS.add('combat', xp * (s.part ? 0.3 : 1)); SKILLS.add('workerCombat', xp * (s.part ? 0.3 : 1));
    tally('slimes');
    TRAITS.died(s);                                          // (its behaviour: parts, a blast, stolen gold back; an elite's loot)
    if(s.enc) return ENCOUNTER.beaten(s);                    // (an encounter's: only the last one drops anything)
    if(s.part){ s.el.querySelector('.hpbar')?.remove(); return this.fallAway(s); }   // (a splitter's part: nothing of its own)
    const D = CFG.slime.drops, got = [];
    const gemPick = () => { let r = Math.random() * CFG.gems.reduce((n, g) => n + g.odds, 0); return CFG.gems.find(g => (r -= g.odds) < 0) || CFG.gems[0]; };
    for(let i = 0, n = this.rangeInt(D.gems); i < n; i++) got.push(gemPick());
    if(Math.random() < D.ores.chance) for(let i = 0, n = this.rangeInt(D.ores.n); i < n; i++) got.push(...rollOres());
    if(Math.random() < D.bars.chance){
      const mining = SKILLS.level('mining');                 // (bars of ores you can already mine)
      const bars = CFG.bars.filter(b => { const ore = CFG.ores.find(o => o.id === (b.ore || Object.keys(b.inputs || {}).pop())); return !ore || (ore.level || 1) <= mining; });
      for(let i = 0, n = this.rangeInt(D.bars.n); i < n; i++) got.push(bars[randomInt(bars.length)]);
    }
    if(Math.random() < D.chest) got.push(itemOf('chest'));   // (maybe a treasure chest)
    if(Math.random() < CFG.workerTicket.slimeChance) got.push(itemOf('workerTicket'));   // (maybe a worker ticket)
    for(const [id, n] of DROPS.roll('slime')) for(let i = 0; i < n; i++) got.push(itemOf(id));   // (maybe a bomb or a fish ticket: CFG.drops)
    if(Math.random() < D.food.chance){
      const foods = D.food.items.map(id => itemOf(id)).filter(Boolean);
      for(let i = 0, n = this.rangeInt(D.food.n); i < n && foods.length; i++) got.push(foods[randomInt(foods.length)]);
    }
    const counts = new Map();
    for(const item of got.filter(Boolean)){ gain(item.id); counts.set(item, (counts.get(item) || 0) + 1); }
    ORE_FLY.drop(s.el, counts);
    renderInventory(); save();
    s.el.querySelector('.hpbar')?.remove();
    this.fallAway(s);
  },
  // Beaten: a small hop up and to one side, then it falls away in an arc out of the bottom of the view (like the
  // miner and Workers after a lost boss fight), and is gone.
  fallAway(s){
    s.el.classList.add('fallaway');
    const px = M.px, side = (Math.random() < 0.5 ? -1 : 1) * (12 + Math.random() * 16) * px, up = 14 * px, fall = (M.viewH || 600) * 1.2;
    // (all in its own transform, after where it stands: a separate rotate or scale would also swing that position,
    // which is what once sent beaten slimes flying up off the screen)
    const at = (s.el._t || '').replace(/ scaleX\(-1\)$/, ''), flip = s.flip ? ' scaleX(-1)' : '';
    s.el.animate([{transform: `${at} translate(0px,0px)${flip}`},
                  {transform: `${at} translate(${side * 0.35}px,${-up}px)${flip}`, offset: 0.22, easing: 'ease-in'},
                  {transform: `${at} translate(${side}px,${fall}px)${flip}`}], {duration: 1100, easing: 'linear', fill: 'forwards'})
      .onfinish = () => { s.el.remove(); this.list = this.list.filter(x => x !== s); };
  },
  // The miner is knocked out by a slime: lies there until minerKo seconds have passed.
  minerOut(){
    this.minerDown = CFG.slime.minerKo;
    M.miner.classList.add('ko');
  },
  // No slimes left: the fight bars go (everyone keeps the health they have; it comes back slowly, see HEALTH).
  calm(){
    if(!BOSS.active()) for(const bar of document.querySelectorAll('#miner .hpbar, .worker .hpbar')) bar.remove();
  },
  // All slimes gone at once (a boss fight starts).
  clear(){
    for(const s of this.list) s.el.remove();
    this.list = []; ENCOUNTER.active = false;
    if(this.fighting || this.minerDown > 0){                 // (everyone up for the fight, with the health they have)
      this.fighting = false; M.miner.classList.remove('ko');
      if(this.minerDown > 0) BOSS.hpMiner = Math.max(1, Math.ceil(minerHp() * CFG.health.getUp));
      this.minerDown = 0;
    }
  },
};

// ===== ENEMY ENCOUNTERS (see CFG.encounter) =====
export const ENCOUNTER = {
  active: false,
  // An enemy wave (when the threat meter is full: see THREAT). Sometimes one of them is an elite. A treasure map's
  // guardian (guardian: true) is a wave of one: a tough elite guarding treasure (see CFG.maps.guardian).
  start({guardian = false} = {}){
    const E = CFG.encounter;
    if(this.active || OFFLINE.quiet || BOSS.active() || !BOSS.watching() || LAYER.busy) return false;
    this.active = true; this.guardian = guardian;
    this.elitePending = guardian || Math.random() < CFG.combat.elite.encChance;
    BOSS.note(guardian ? 'A guardian appears!' : 'Enemy wave!', guardian ? 'Beat it for its treasure' : this.elitePending ? 'An elite is with them' : '');
    buzz(60, 'drop');
    const n = guardian ? 1 : SLIMES.rangeInt(E.enemies);
    for(let i = 0; i < n; i++) setTimeout(() => { if(this.active) SLIMES.spawn(S.depth, randomInt(CFG.cols), true); }, i * 120);   // (out of the blocks one after another)
    this.spawning = performance.now() + n * 120 + 200;
  },
  // Lost (the miner and every Worker down at once): its slimes run off with the reward, and the mine opens again.
  // Nothing you already had is lost.
  lose(){
    this.active = false; this.guardian = false;
    for(const s of SLIMES.list) if(s.enc && !s.dead){ s.dead = true; s.el.querySelector('.hpbar')?.remove(); SLIMES.fallAway(s); }
    BOSS.note('The slimes got away', 'with their loot');
    render();
  },
  // One of its slimes beaten: when it's the last one, it bursts into the reward. (escaped: a thief ran off; the
  // wave still ends when it was the last one, but with no reward.)
  beaten(s, escaped){
    const finish = () => SLIMES.fallAway(s);              // (it falls away, like any beaten slime)
    s.el.querySelector('.hpbar')?.remove();
    if(SLIMES.list.some(x => x.enc && !x.dead) || performance.now() < this.spawning) return finish();
    if(escaped){ this.active = false; render(); return finish(); }
    this.active = false;
    const E = CFG.encounter;
    const coins = rollCoins(Math.round(SLIMES.rangeInt(E.coins) + E.perDepth * S.depth));
    S.gold += coins.reduce((sum, coin) => sum + coin.value, 0);
    COINS.drop(s.el, coins);
    const pool = ITEMS().filter(it => !it.socket && (CFG.gems.includes(it) || (it.value >= E.itemMin && !CFG.specials.includes(it) && !CFG.seeds.includes(it) && !it.mix && CHEST.tierOpen(it))));
    const G = this.guardian ? CFG.maps.guardian : null; this.guardian = false;   // (a guardian: more chests and items)
    const counts = new Map([[itemOf('chest'), G ? G.chests : 1], [itemOf('workerTicket'), E.tickets]]);
    for(let i = 0, n = SLIMES.rangeInt(E.items) * (G ? G.items : 1); i < n; i++){ const it = pool[randomInt(pool.length)]; counts.set(it, (counts.get(it) || 0) + 1); }
    for(const [it, n] of counts) gain(it.id, n);
    ORE_FLY.drop(s.el, counts);
    renderInventory(); save(); render();
    BOSS.note(G ? 'Guardian beaten!' : 'Encounter cleared!', G ? 'Its treasure is yours' : '');
    tally('encounters');
    const at = s.el._t || '';                               // (the burst in its own transform, after where it stands)
    s.el.animate([{filter: 'brightness(1)', transform: `${at} scale(1)`}, {filter: 'brightness(5)', transform: `${at} scale(1.8)`}, {filter: 'brightness(5)', transform: `${at} scale(0)`, opacity: 0}], {duration: 450, easing: 'ease-out', fill: 'forwards'})
      .onfinish = () => { s.el.remove(); SLIMES.list = SLIMES.list.filter(x => x !== s); };   // (it bursts)
  },
  // The miner's turn (a tap, or Auto mine): at the nearest slime, hopping to its spot first if it's not close.
  minerHit(){
    const alive = SLIMES.list.filter(s => !s.dead);
    if(!alive.length || SLIMES.minerDown > 0) return;
    const mx = MOVE.miner.x + M.minerSize / 2, s = alive.sort((a, b) => Math.abs(a.x - mx) - Math.abs(b.x - mx))[0];
    const hitIt = () => { if(!s.dead && SLIMES.list.includes(s)){ SLIMES.hurt(s, tapDamage() * EQUIP.attack('miner') * EQUIP.crit('miner'), 'miner', EQUIP.critNow); MOVE.hop.shake = CFG.minerJump.shake; } };
    if(Math.abs(s.x - mx) < M.cell * 0.9) return hitIt();
    if(MOVE.hop.air) return;
    S.col = Math.max(0, Math.min(CFG.cols - 1, Math.floor((s.x - 6) / M.cell)));   // (the column it's over)
    MOVE.jump(6 + S.col * M.cell + (M.cell - M.minerSize) / 2, hitIt);
    layout();
  },
};

// ===== LAYERS (see CFG.realms) =====
// Every boss line has a door on it, barred. When the boss is beaten the bars slowly rise, the miner, the
// Workers and the Drills walk in, the screen fades to black (the counters and buttons stay), and it fades back
// in on a new layer: the shaft starts fresh from the top (nothing above shows), everyone drops in from above,
// and digging carries on. Depth, gold and everything else stay as they were.
export const LAYER = {
  el: null, depth: null,   // the door on screen, and the boss line it's on
  busy: null,          // going through: {phase: 'bars' | 'walk' | 'fade' | 'in', t}
  name(n){ const N = CFG.realms.names; return N[n - 1] || 'Layer ' + n; },
  col: depth => Math.floor(rand(depth, 0, 21) * CFG.cols),   // which block it stands on (the same every time)
  // Put the door on boss line "depth" (if it isn't there already), standing on one of its blocks.
  door(depth){
    const px = M.px, cell = M.cell, D = CFG.realms.door;
    if(!this.el){
      this.el = make('div', 'door', {innerHTML: `<img alt="" class="dblack" src="${D.black}"><div class="dbars"><img alt="" src="${D.bars}"></div><img alt="" class="dframe" src="${D.frame}">`}, M.world);
    }
    if(this.depth !== depth || this.el.dataset.px !== String(px)){
      this.depth = depth; this.el.dataset.px = px;
      const c = this.col(depth), at = (x, y, w, h) => ({left: x * px + 'px', top: y * px + 'px', width: w * px + 'px', height: h * px + 'px'});
      Object.assign(this.el.style, {left: 6 + c * cell + Math.round((32 - 28) / 2) * px + 'px', top: (depth + 1) * cell - 38 * px + 'px', width: 28 * px + 'px', height: 38 * px + 'px'});
      Object.assign(this.el.querySelector('.dframe').style, at(0, 0, 28, 38));
      Object.assign(this.el.querySelector('.dblack').style, at(5, 5, 18, 33));
      Object.assign(this.el.querySelector('.dbars').style, at(5, 4, 18, 34));
      Object.assign(this.el.querySelector('.dbars img').style, at(0, 0, 18, 34));
    }
  },
  removeDoor(){ this.el?.remove(); this.el = null; this.depth = null; },
  doorX(){ return 6 + this.col(this.depth) * M.cell + M.cell / 2; },   // the middle of the door (where everyone walks to)

  // The boss on line "depth" is beaten: open up and go through (or, not watching, straight to the new layer).
  start(depth){
    S.layerPending = depth;                                  // (closed meanwhile: it's finished on the next start)
    if(OFFLINE.quiet || !BOSS.watching()){ this.next(); return; }
    // The ground under the door is made whole again (a bomb may have dug holes there before the fight),
    // so nobody falls in while walking to the door. (The new layer starts fresh anyway.)
    S.below = null; S.deeper = {};
    for(const r of M.rows.keys()) if(r > depth) paintLine(r);
    this.door(depth);
    this.busy = {phase: 'bars', t: 0};
  },
  step(dt){
    const b = this.busy;
    if(!b) return;
    const L = CFG.realms, px = M.px;
    b.t += dt;
    if(b.phase === 'bars'){                                  // the bars slowly rise into the frame
      const p = Math.min(1, b.t / L.barsRise);
      if(this.el) this.el.querySelector('.dbars img').style.transform = `translateY(${-Math.round(p * 34) * px}px)`;
      if(p >= 1){ b.phase = 'walk'; b.t = 0; }
    } else if(b.phase === 'walk'){                           // everyone walks to the door and in
      const x = this.doorX(), speed = L.walk * M.cell * dt;
      const toward = (from, to) => Math.abs(to - from) <= speed ? to : from + Math.sign(to - from) * speed;
      let all = true;
      const m = MOVE.miner, mx = x - M.minerSize / 2;
      if(!b.minerIn){ m.tx = toward(m.tx, mx); if(Math.abs(m.x - mx) < 1){ b.minerIn = true; this.vanish(M.miner); } else all = false; }
      for(const w of WORKERS.list){
        if(w.inDoor) continue;
        const wx = x - WORKERS.width() / 2;
        w.tx = wx; w.x = toward(w.x, wx); w.air = false; w.y = WORKERS.groundTop(w.x);   // (on the ground, even mid-jump)
        WORKERS.drawLook(w, dt); w.el.classList.toggle('walk', w.x !== wx);
        setTransform(w.el, `translate(${snapPx(w.x)}px,${snapPx(w.y)}px)`);
        if(w.x === wx){ w.inDoor = true; this.vanish(w.el); } else all = false;
      }
      for(const d of DRILLS.list){
        if(d.inDoor) continue;
        const dx = x - DRILLS.width() / 2;
        d.x = toward(d.x, dx); d.air = null;
        setTransform(d.el, `translate(${snapPx(d.x)}px,${snapPx(d.y)}px)`);
        if(d.x === dx){ d.inDoor = true; this.vanish(d.el); } else all = false;
      }
      if(all && b.t > 0.4){ b.phase = 'fade'; b.t = 0; }
    } else if(b.phase === 'fade'){                           // everyone's in: fade to black
      $('layerFade').style.opacity = Math.min(1, b.t / L.fade);
      if(b.t >= L.fade + 0.2){ this.next(); b.phase = 'in'; b.t = 0; }
    } else if(b.phase === 'in'){                             // and back in on the new layer
      $('layerFade').style.opacity = Math.max(0, 1 - b.t / L.fade);
      if(b.t >= L.fade){ $('layerFade').style.opacity = 0; b.phase = 'out'; b.t = 0; }
    } else if(b.phase === 'out'){                            // one after another out of the door, walking to their places
      const speed = L.walk * M.cell * dt, toward = (from, to) => Math.abs(to - from) <= speed ? to : from + Math.sign(to - from) * speed;
      let all = true;
      (b.out || []).forEach((o, i) => {
        if(b.t < i * 0.35){ all = false; return; }           // (waiting its turn)
        if(o.el.style.opacity === '0'){ o.el.style.opacity = ''; o.el.animate([{opacity: 0}, {opacity: 1}], {duration: 250}); }
        if(o.miner){ MOVE.miner.tx = toward(MOVE.miner.tx, o.to); if(Math.abs(MOVE.miner.x - o.to) > 1) all = false; }
        if(o.w){ const w = o.w; w.tx = o.to; w.x = toward(w.x, o.to); WORKERS.drawLook(w, dt); w.el.classList.toggle('walk', w.x !== o.to);
          setTransform(w.el, `translate(${snapPx(w.x)}px,${snapPx(w.y)}px)`); if(w.x !== o.to) all = false; }
        if(o.d){ const d = o.d; d.x = toward(d.x, o.to); setTransform(d.el, `translate(${snapPx(d.x)}px,${snapPx(d.y)}px)`); if(d.x !== o.to) all = false; }
      });
      if(all){ for(const w of WORKERS.list) w.el.classList.remove('walk'); b.phase = 'close'; b.t = 0; }
    } else if(b.phase === 'close'){                          // everyone's out: the bars slowly come down, then the door fades
      const p = Math.min(1, b.t / L.barsRise);
      if(this.el) this.el.querySelector('.dbars img').style.transform = `translateY(${-Math.round((1 - p) * 34) * px}px)`;
      if(p >= 1){
        const door = this.el; this.el = null; this.depth = null; this.busy = null;
        door?.animate([{opacity: 1}, {opacity: 0}], {duration: 600, fill: 'forwards'}).finished.then(() => door.remove());
      }
    }
  },
  // Into the door: a quick fade out.
  vanish(el){ el.animate([{opacity: 1}, {opacity: 0}], {duration: 250, fill: 'forwards'}); },
  // The new layer: down past the boss line, nothing above shows, everyone drops in from the top.
  next(){
    delete S.layerPending;
    S.line = Array(CFG.cols).fill(0);
    goDown();
    S.layer = (S.layer || 1) + 1; S.layerTop = S.depth;
    this.removeDoor();
    if(OFFLINE.quiet) return;
    // (going down a line above repainted the blocks while still in the old layer: now in its colours, with its lava)
    for(const r of M.rows.keys()) paintLine(r);
    for(const el of [M.miner, ...WORKERS.list.map(w => w.el), ...DRILLS.list.map(d => d.el)]) for(const a of el.getAnimations()) a.cancel();
    WORKERS.reset(); DRILLS.reset();
    layout(true);
    WORKERS.sync(); DRILLS.sync();
    // They come out of a door on the new top line (open; it closes once the last one is out).
    if(this.busy){
      this.door(S.depth);
      this.el.querySelector('.dbars img').style.transform = `translateY(${-34 * M.px}px)`;
      const x = this.doorX(), out = [{el: M.miner, miner: true}, ...WORKERS.list.map(w => ({el: w.el, w})), ...DRILLS.list.map(d => ({el: d.el, d}))];
      for(const o of out){
        o.el.style.opacity = '0';
        if(o.miner){ o.to = MOVE.miner.tx; MOVE.miner.x = MOVE.miner.tx = x - M.minerSize / 2; }
        if(o.w){ o.to = o.w.x; o.w.x = o.w.tx = x - WORKERS.width() / 2; o.w.y = WORKERS.groundTop(o.w.x);
                 setSize(o.el, WORKERS.width(), WORKERS.height()); }   // (their size: normally set as they move)
        if(o.d){ o.to = o.d.x; o.d.x = x - DRILLS.width() / 2; o.d.y = DRILLS.groundTop(o.d.x);
                 setSize(o.el, DRILLS.width(), DRILLS.height());
                 const pic = DRILLS.bitOf(DRILLS.list.indexOf(o.d))?.drillImg || '';
                 o.d.pic = pic; o.el.style.backgroundImage = pic ? `url(${pic})` : ''; }
      }
      this.busy.out = out;
    }
    // Its name and what's different there, in its colours, with the gem found only there. (Not watching: just a card.)
    const n = LAYERRULE.index(), name = this.name(S.layer), gem = CFG.gems.find(g => g.layer === n);
    if(BOSS.watching()) MSG.band(CFG.realms.names[S.layer - 1] ? 'Layer ' + S.layer : 'New layer', name, [{text: LAYERRULE.rule().text, icon: gem && itemOf(gem.id)}], 'layer' + n);
    else MSG.card(`Mine: ${name}`, LAYERRULE.rule().text);
    save();
  },
  // Started up: a door half gone through (the game was closed meanwhile) is finished; older saves get their layer.
  resume(){
    if(S.layer == null){ S.layer = 1 + (S.bossesBeaten || 0); S.layerTop = S.bossBeaten != null ? S.bossBeaten + 1 : 0; }
    if(S.layerPending != null && S.bossBeaten === S.layerPending && S.depth === S.layerPending) this.next();
    else delete S.layerPending;
  },
};

// Holding a Drill (in the mine, holdMs): it gets a white outline and a little window opens above it, with its
// level, the rider buttons and the Bit button (which drill bit it wears: tap it for the list of bits you have).
// A plain tap on a Drill just digs, like anywhere else.
export const DRILLPOP = {
  el: null, drill: null, at: 0, holdMs: 400, holding: null,
  drillAt(x, y){ return DRILLS.list.find(d => { const b = d.el.getBoundingClientRect(), pad = 6; return x >= b.left - pad && x <= b.right + pad && y >= b.top - pad && y <= b.bottom + pad; }); },
  // A finger down: an open window closes (a tap on its own Drill too); on a Drill, holding it opens its window.
  // Returns true if the press was used up (closing the window), so it doesn't dig.
  down(x, y){
    this.cancelHold();
    if(this.el){ const was = this.drill; this.close(); if(was && this.drillAt(x, y) === was) return true; }
    if(LAYER.busy || BLOCK.fight()) return false;            // (in a fight, holding is for the shield)
    const d = this.drillAt(x, y); if(!d) return false;
    this.holding = {d, x, y, t: setTimeout(() => { this.holding = null; if(DRILLS.list.includes(d)) this.open(d); }, this.holdMs)};
    return false;
  },
  // Lifting the finger (or moving it away) before the hold time: no window.
  move(x, y){ const h = this.holding; if(h && Math.hypot(x - h.x, y - h.y) > 12) this.cancelHold(); },
  cancelHold(){ if(this.holding){ clearTimeout(this.holding.t); this.holding = null; } },
  open(d){
    this.close();
    this.drill = d; this.at = performance.now();
    d.el.classList.add('picked');
    const k = DRILLS.list.indexOf(d), r = DRILLS.riders()[k], bit = DRILLS.bitOf(k);
    const pic = bit ? `<img class="cardicon" alt="" src="${bit.icon}" style="width:calc(${bit.iconW || 11}*var(--sp));height:calc(${bit.iconH || 12}*var(--sp));left:calc(${17.5 - (bit.iconW || 11) / 2}*var(--sp));top:calc(${12 - (bit.iconH || 12) / 2}*var(--sp))">` : '';
    const lv = DRILLS.level(k), next = DRILLS.need(lv.lvl), maxed = lv.lvl >= CFG.drillLevel.max;
    this.el = WIN.pop('drillpop', `<div class="mwin-title"><span>${r == null ? 'Drill (idle)' : esc(WORKERINFO.label(r))}</span></div>
      <div class="drilllv"><b>Lv. ${lv.lvl}</b><small>Speed +${Math.round(DRILLS.speedOf(k) * 100 - 100)}% · Damage +${Math.round(DRILLS.damageOf(k) * 100 - 100)}%</small>
        <i class="xpbar"><i style="width:${maxed ? 100 : lv.xp / next * 100}%"></i></i><small>${maxed ? 'Max level' : `${fmt(lv.xp)} / ${fmt(next)} xp`}</small></div>
      <div class="nestbtns col">${UI.buy('riderlist', `${r == null ? 'Add rider' : 'Swap rider'}`, {value: `${k}`})}
      ${r == null ? '' : `${UI.buy('rideroff', 'Remove rider', {value: `${k}`})}`}</div>
      <button class="rgroup on" data-bitpick="${k}"${S.shop.furnace ? '' : ' hidden'} aria-label="Drill bit"><div class="ico card blank">${pic}<i class="wearbar"${bit ? '' : ' hidden'}><b style="width:${bit ? DRILLS.bitLeft(k) / bit.lasts * 100 : 0}%"></b></i><span class="tablabel">Bit</span></div></button>`);
    const b = d.el.getBoundingClientRect(), w = this.el.offsetWidth, h = this.el.offsetHeight;   // (just above the Drill)
    this.el.style.left = Math.max(8, Math.min(innerWidth - w - 8, b.left + b.width / 2 - w / 2)) + 'px';
    this.el.style.top = Math.max(8, b.top - h - 6 * M.px) + 'px';
  },
  close(){ WIN.unpop(this.el); this.el = null; this.drill?.el.classList.remove('picked'); this.drill = null; },
};

// ===== DRILLS =====
// A drill hops around. Every few seconds (hitInterval: pulseEvery, less with the Upgrade button) it launches into the air; when it lands it hits every
// column of the top line pulseHits times, rippling outwards from where it landed. Whatever a top block
// can't take (all of it, if the block is gone) carries into the block below.
export const DRILLS = {
  list: [],            // drills on screen: {el, x, y, vx, vy, air ('hop', 'launch' or null), timer, hopIn, shake, flash}
  hiddenTimer: 0,      // for drills beyond drillCap, which fire without being drawn
  info: () => minerOf('drill'),
  width: () => CFG.drillSprite.w * M.px,
  height: () => CFG.drillSprite.h * M.px,
  groundTop(x){ return surfaceAt(x + (CFG.drillSprite.tipX + 0.5) * M.px) - this.height(); },   // its tip rests on the ground
  columnOf(d){ return Math.min(CFG.cols - 1, Math.max(0, Math.floor((d.x + (CFG.drillSprite.tipX + 0.5) * M.px - 6) / M.cell))); },

  // ---- Riders: S.riders[k] = the id of the Worker riding Drill k (null: nobody, e.g. Drills from an old save) ----
  ids(){ const R = S.riders ||= []; R.length = owned('drill'); for(let k = 0; k < R.length; k++) R[k] ??= null; return R; },
  // Each Drill's rider as their number in the mine (null: nobody, or they're not in the mine any more).
  riders(){ return this.ids().map(id => { if(id == null) return null; const w = ROSTER.byId(id); return w && w.job === 'mine' ? CREW.index(w) : null; }); },
  // Put mine Worker i on Drill k (null: nobody on it).
  seat(k, i){ this.ids()[k] = i == null ? null : CREW.at('mine', i)?.id ?? null; CREW.memo.clear(); WORKERS.colorKey = null; },
  // Who's on a Drill. In battle mode (a boss fight or an enemy encounter) they all get off to fight with the
  // others (raw = who's still theirs to ride, battle or not).
  // Riders sit on their Drill (seated), or walk: they got off for a battle, or were just put on it, and walk
  // over and hop on (see WORKERS.step). Seats aren't saved: when the game starts everyone's on.
  battle: () => BOSS.active() || ENCOUNTER.active,
  seated: null, dropAt: {}, wasBattle: false,
  seats(){ return this.seated ||= new Set(this.riders().map((r, k) => r == null ? -1 : k).filter(k => k >= 0)); },
  riding(raw = false){
    const all = this.riders().map((i, k) => [i, k]).filter(([i]) => i != null);
    if(raw) return all.map(([i]) => i);
    if(this.battle()) return [];
    const seats = this.seats(); return all.filter(([, k]) => seats.has(k)).map(([i]) => i);
  },
  // Off Drill k (they show up walking right beside it), and on (with a little hop).
  getOff(k){
    const r = this.riders()[k], d = this.list[k];
    if(r != null && this.seats().has(k) && d) this.dropAt[this.ids()[k]] = {x: d.x + this.width() / 2 - WORKERS.width() / 2, y: d.y};   // (by their id)
    this.seats().delete(k); WORKERS.colorKey = null; CREW.memo.clear();
  },
  // A battle starting: everyone off their Drill (checked by the Workers first, so they appear beside them).
  checkBattle(){ const battle = this.battle(); if(battle && !this.wasBattle) for(const k of [...this.seats()]) this.getOff(k); this.wasBattle = battle; },
  getOn(k){ this.seats().add(k); if(this.list[k]) this.list[k].hopOn = true; WORKERS.colorKey = null; CREW.memo.clear(); },
  // The Drill a walking Worker should go and get on (or null).
  boardingFor(wi){
    if(wi == null || this.battle()) return null;
    const k = this.riders().indexOf(wi);
    return k >= 0 && k < this.list.length && !this.seats().has(k) ? k : null;
  },
  // Mine Workers free to ride: not away at a job and not on a Drill already (the best buffed first).
  free(){ return CREW.free('mine'); },
  // ---- Bits: each Drill its own (S.drillBits[k] = {id, wear: passes so far}, or null) ----
  // (Older saves had one kind for all: the first Drills get one each of it, as many as there were.)
  bits(){
    if(!S.drillBits){
      S.drillBits = [];
      const old = S.bit && itemOf(S.bit), n = old ? Math.min(S.inv[S.bit] || 0, owned('drill')) : 0;
      for(let k = 0; k < n; k++) S.drillBits[k] = {id: S.bit, wear: k ? 0 : S.bitWear?.[S.bit] || 0};
      if(n) S.inv[S.bit] -= n;
      S.bit = null;
    }
    const B = S.drillBits; B.length = owned('drill');
    for(let k = 0; k < B.length; k++) if(!B[k] || !itemOf(B[k].id)) B[k] = null;
    return B;
  },
  bitOf(k){ const b = this.bits()[k]; return b ? itemOf(b.id) : null; },
  bitLeft(k){ const b = this.bits()[k], it = this.bitOf(k); return it ? it.lasts - b.wear : 0; },
  // Put a bit from the inventory on Drill k (or none): the one it had goes back into the inventory.
  fitBit(k, id){
    const B = this.bits(), it = id === 'none' ? null : itemOf(id);
    if(it && (!(S.inv[id] > 0) || !BIT.ok(it))) return;
    if(B[k]) gain(B[k].id, 1);
    if(it){ S.inv[id]--; B[k] = {id, wear: 0}; } else B[k] = null;
    SLOTPOP.close(); save(); renderInventory(); render();
  },
  // A pass with a bit wears it down; after its "lasts" passes it's used up.
  wearBit(k){
    const b = this.bits()[k], it = this.bitOf(k); if(!it) return;
    if(++b.wear >= it.lasts) this.bits()[k] = null;
  },
  // The bit picking window for Drill k.
  pickBit(anchor, k){
    const now = this.bits()[k]?.id || 'none', have = BIT.list().filter(t => S.inv[t.id] > 0 || t.id === now);
    const row = (id, t, name, info, off) => `<button class="poprow${id === now ? ' on' : ''}" data-drillbit="${k}:${id}"${off || id === now ? ' disabled' : ''}>${t ? `<img alt="" src="${t.icon}"${iconSize(t)}>` : '<span class="noimg"></span>'}<span class="rtext"><b>${esc(name)}</b><small>${info}</small></span></button>`;
    SLOTPOP.custom(anchor, 'Drill bit', `<div class="poplist popin">${row('none', null, 'No bit', 'Normal hits')}${have.map(t => row(t.id, t, t.name,
      BIT.ok(t) ? `${t.drill}× as many hits · ${t.id === now ? this.bitLeft(k) + '/' + t.lasts + ' passes left' : 'lasts ' + t.lasts + ' passes · have ' + fmt(S.inv[t.id] || 0)}` : 'Locked', !BIT.ok(t))).join('')}
      ${have.length ? '' : '<div class="stub">Make drill bits at the Anvil in the Workshop.</div>'}</div>`);
  },
  // A Worker left (fired or moved to the forest): everyone after them moves up one place.
  // The window to pick a rider: k = 'new' (buying a Drill) or which Drill gets a (new) rider.
  pickRider(anchor, k){
    const free = this.free();
    SLOTPOP.custom(anchor, k === 'new' ? 'Drill: pick a rider' : 'Drill rider', `<div class="poplist popin">${free.map(i =>
      `<button class="poprow${WORKERINFO.rarityClass(i)}" data-rider="${k}:${i}">${WORKERINFO.icon(i)}<span class="rtext"><b>${esc(WORKERINFO.label(i))}</b>
        <small>${['speed', 'atk'].map(s => EQUIP.total(i, s) ? `${s === 'atk' ? 'ATK' : 'Speed'} +${Math.round(EQUIP.total(i, s))}%` : '').filter(Boolean).join(' · ') || 'No buffs yet'}</small></span></button>`).join('')
      || '<div class="stub">No free workers in the mine.</div>'}</div>`);
  },
  // A rider picked: buy the Drill with them on it, or put them on Drill k (whoever rode it walks again).
  setRider(k, i){
    SLOTPOP.close();
    if(!this.free().includes(i)) return;
    if(k === 'new'){
      const m = this.info(), price = priceOf(m, 1);
      if(!canPay(m, price)) return;
      pay(m, price);
      S.miners.drill = owned('drill') + 1; S.bought.drill = boughtCount('drill') + 1; this.seat(owned('drill') - 1, i);
    } else { this.getOff(+k); this.seat(+k, i); }   // (whoever was on gets off; the new rider walks over)
    WORKERS.colorKey = null; CREW.memo.clear(); save(); render();
  },
  // Take the rider off Drill k: they walk again, and the Drill stands idle until someone gets on.
  riderOff(k){ this.getOff(k); this.seat(k, null); WORKERS.colorKey = null; CREW.memo.clear(); save(); render(); },

  // ---- Levels: S.drillLevels[k] = {lvl, xp}, each Drill its own (CFG.drillLevel) ----
  levels(){ const L = S.drillLevels ||= []; L.length = owned('drill'); for(let k = 0; k < L.length; k++) if(!L[k] || !(L[k].lvl >= 1)) L[k] = {lvl: 1, xp: 0}; return L; },
  level(k){ return this.levels()[k] || {lvl: 1, xp: 0}; },
  need(lvl){ const D = CFG.drillLevel; return Math.round(D.need * D.grow ** (lvl - 1)); },
  speedOf(k){ return 1 + CFG.drillLevel.speed * (this.level(k).lvl - 1); },
  damageOf(k){ return k == null ? 1 : 1 + CFG.drillLevel.damage * (this.level(k).lvl - 1); },
  // A pass by Drill k: 1 xp, and a level up when it's enough (a little note, unless catching up offline).
  addXp(k){
    const L = this.levels()[k], D = CFG.drillLevel; if(!L || L.lvl >= D.max) return;
    if(++L.xp < this.need(L.lvl)) return;
    L.xp = 0; L.lvl++;
    if(!OFFLINE.quiet) MSG.card(`Drill ${k + 1} level ${L.lvl}`, [ `Speed +${Math.round(this.speedOf(k) * 100 - 100)}% · Damage +${Math.round(this.damageOf(k) * 100 - 100)}%`]);
  },

  // How Drill k's rider makes it work: sooner with their speed, harder (and crits) in a boss fight. Its level adds a little.
  pace(k){ const r = this.riders()[k]; return (r == null ? 1 : EQUIP.pace(r)) * this.speedOf(k); },
  power(k){ const r = this.riders()[k]; return r == null || !BOSS.active() ? 1 : EQUIP.attack(r) * EQUIP.crit(r); },

  // Fire: schedule each column's hits, one step later for each column further from the landing spot.
  // bitted = this Drill has a drill bit on (more hits, and the pass wears the bit down); power = each hit's strength.
  fire(info, origin = randomInt(CFG.cols), k = null, power = 1){
    const step = CFG.drillAnim.waveStep * 1000, bit = k == null ? null : this.bitOf(k);   // (Drill k's own bit, if it has one)
    for(let c = 0; c < CFG.cols; c++)
      setTimeout(() => this.fireColumn(info, c, bit, power, k), Math.abs(c - origin) * step);
    if(bit) this.wearBit(k);
    if(k != null) this.addXp(k);
  },

  // The hits on one column.
  fireColumn(info, c, bit = null, power = 1, k = null){
    const want = info.pulseHits * (bit ? bit.drill : 1) * this.damageOf(k);   // (a drill bit: more hits; its level: a few more)
    const hits = Math.floor(want + 1e-9) + (Math.random() < want % 1 ? 1 : 0);  // (the fraction: a chance of one more)
    // Always the line being dug right now (even if it moved down since the drill fired), so every column
    // gets hit: the top block takes what it can, the rest carries into the block below.
    if(!S.line) S.line = freshLine(S.depth);
    const r = S.depth, onTop = Math.min(Math.max(0, S.line[c]), hits);
    const copies = [onTop > 0 ? DRILL_FLASH.grab(r, c) : null, hits > onTop ? DRILL_FLASH.grab(r + 1, c) : null];
    for(let k = onTop; k < hits; k++) hitBelow(c);
    const look = onTop > 0 ? chipsOf(r, c) : null;
    if(look?.boss && power > 1) EQUIP.xp('workers', power * onTop);   // (a rider hitting the boss: Combat xp)
    for(let k = 0; k < onTop; k++){ if(S.depth !== r) break; hit(c, power); }
    if(look && !look.boss && (S.depth !== r || !(S.line?.[c] > 0))) chipsFly(look, 6 + c * M.cell + M.cell / 2, (r + 1) * M.cell, true);   // (it broke: a burst)
    DRILL_FLASH.show(copies);
    if(!OFFLINE.quiet) render();
  },

  // Leave the ground: up "height" art pixels, landing "dx" art pixels sideways (kept inside the shaft).
  jump(d, height, dx){
    const A = CFG.drillAnim, px = M.px, v = Math.sqrt(2 * A.gravity * height);
    const landX = inShaft(d.x + dx * px, this.width());
    d.vy = -v * px;
    d.vx = (landX - d.x) / (2 * v / A.gravity);              // sideways speed so it lands at landX
  },

  // Add or remove drills on screen to match how many you own.
  sync(){
    const info = this.info();
    crowd(this.list, Math.min(owned('drill'), CFG.drillCap), 'drill', x =>
      ({x, y: this.groundTop(x), vx: 0, vy: 0, air: null, timer: 1 + Math.random() * (hitInterval(info) - 1), hopIn: Math.random() * 2, shake: 0, flash: 0}));
  },

  // Called every frame.
  step(dt){
    const info = this.info();
    if(!info) return;
    this.sync();
    const A = CFG.drillAnim, px = M.px;
    this.checkBattle();
    const battle = this.battle(), seats = this.seats();
    // Riders not on yet: those off screen (on hidden Drills, or beyond the Workers shown) just get on.
    if(!battle) this.riders().forEach((r, k) => { if(r != null && !seats.has(k) && !HEALTH.injured('mine', r) && (k >= this.list.length || !WORKERS.list.some(w => w.wi === r))) this.getOn(k); });
    for(const [k, d] of this.list.entries()){
      // Nobody on it (no rider, they're off fighting, or still walking over): it just stands there.
      const idle = battle || this.riders()[k] == null || !seats.has(k) || HEALTH.injured('mine', this.riders()[k]);   // (an injured rider is off resting)
      if(!idle) d.timer -= dt * this.pace(k) * BOOSTS.mult('fast');   // (a rider with speed, or Fast mining: fires sooner)
      d.flash -= dt; d.shake -= dt;
      if(!d.air){
        if(!idle && d.timer <= 0){ d.air = 'launch'; this.jump(d, A.launch, 0); }  // time to fire: launch straight up
        else if(!idle && (d.hopIn -= dt) <= 0 && d.shake <= 0){                    // waiting: a little hop sideways
          const dist = A.hopDist[0] + Math.random() * (A.hopDist[1] - A.hopDist[0]);
          d.air = 'hop';
          this.jump(d, A.hop, Math.random() < 0.5 ? -dist : dist);
          d.hopIn = A.hopGap[0] + Math.random() * (A.hopGap[1] - A.hopGap[0]);
        }
        else { d.x = inShaft(d.x, this.width()); d.y = settle(d.y, this.groundTop(d.x), dt); }   // stand (or drop into a hole)
      }
      if(d.air){
        d.x += d.vx * dt;
        const kept = inShaft(d.x, this.width());                                   // never into a wall
        if(kept !== d.x){ d.x = kept; d.vx = 0; }
        d.y += d.vy * dt;
        d.vy += A.gravity * px * dt;
        const ground = this.groundTop(d.x);
        if(d.vy > 0 && d.y >= ground){                                             // landed
          d.y = ground; d.vx = d.vy = 0;
          if(d.air === 'launch'){                                                  // after a launch: fire, flash and shake
            chipsFly(chipsOf(S.depth, this.columnOf(d)), d.x + (CFG.drillSprite.tipX + 0.5) * px, d.y + this.height(), false);   // (rocks from under it)
            this.fire(info, this.columnOf(d), k, this.power(k));                  // (with its own bit, if it has one)
            d.timer += hitInterval(info);
            d.shake = A.shake;
            d.flash = 0.3;
            render();
          }
          d.air = null;
        }
      }

      // Draw it.
      const jitter = d.shake > 0 ? Math.round(Math.sin(d.shake * 70)) * A.shakeAmp * px : 0;
      d.el.classList.toggle('drilling', d.flash > 0);
      d.el.classList.toggle('airborne', !!d.air);
      setSize(d.el, this.width(), this.height());
      setTransform(d.el, `translate(${snapPx(d.x + jitter)}px,${snapPx(d.y)}px)`);
      // Spinning: slowly while it waits, faster and faster in the last moments before it fires (and in the air
      // on its way up), back to slow once it has hit. With a bit on: the Drill wearing that bit (one picture).
      const near = d.air === 'launch' ? 1 : idle ? 0 : Math.max(0, Math.min(1, 1 - d.timer / A.spinRamp));
      d.spin = ((d.spin || 0) + dt * (A.spinIdle + (A.spinFast - A.spinIdle) * near * near)) % A.frames.length;
      const pic = this.bitOf(k)?.drillImg || A.frames[Math.floor(d.spin)];
      if(d.pic !== pic){ d.pic = pic; d.el.style.backgroundImage = pic ? `url(${pic})` : ''; }
      this.drawRider(d, !battle && seats.has(k) ? this.riders()[k] : null, dt);
    }

    // Drills beyond the on-screen cap still fire every hitInterval seconds, unseen.
    // (only those with a rider, and not in battle; each with its own bit)
    const hidden = battle ? [] : [...Array(Math.max(0, owned('drill') - this.list.length)).keys()].map(j => this.list.length + j).filter(k => this.riders()[k] != null && !HEALTH.injured('mine', this.riders()[k]));
    if(hidden.length){
      this.hiddenTimer += dt * hidden.reduce((n, k) => n + this.speedOf(k), 0) * BOOSTS.mult('fast') / hitInterval(info);
      while(this.hiddenTimer >= 1){ this.hiddenTimer--; this.fire(info, undefined, hidden[randomInt(hidden.length)]); }
    }
  },

  // The rider on top: their whole standing picture, feet 3 art pixels down into the Drill and 2 to the left of
  // it (they're wider). The Drill's picture is drawn again in front of them (.drill::after), so only what the
  // Drill really covers is hidden. Their own face, as when walking.
  drawRider(d, i, dt){
    if(i == null){ d.rider?.remove(); d.rider = null; return; }
    const P = CFG.workerSprite, px = M.px, [fx, fy] = P.faceAt.stand;
    if(!d.rider){
      d.rider = make('div', 'rider', {}, d.el);
      if(d.hopOn) d.rider.animate([{translate: `0 ${6 * M.px}px`}, {translate: `0 ${-8 * M.px}px`, offset: 0.45}, {translate: '0 0'}], {duration: 320, easing: 'ease-out'});   // (just got on: a little hop)
    }
    d.hopOn = false;
    d.face = faceOf(WORKERINFO.rec(i));
    const look = i + ':' + WORKERINFO.color(i) + ':' + d.face + ':' + px;
    if(d.riderLook === look) return;
    d.riderLook = look;
    Object.assign(d.rider.style, {left: -2 * px + 'px', top: -18 * px + 'px', width: P.w * px + 'px', height: P.h * px + 'px',
      backgroundImage: `url(${P.faces[d.face]}), url(${P.colors[WORKERINFO.color(i)].stand})`,
      backgroundPosition: `${fx * px}px ${fy * px}px, 0 0`, backgroundSize: `${P.faceW * px}px ${P.faceH * px}px, ${P.w * px}px ${P.h * px}px`});
  },

  reset(){ this.list.forEach(d => d.el.remove()); this.list = []; this.hiddenTimer = 0; },
};

// ===== UPGRADES TAB (buying miners) =====

SLIMES.makePics();
