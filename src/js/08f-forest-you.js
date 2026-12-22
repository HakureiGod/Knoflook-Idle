import {CFG} from './00-settings.js';
import {S} from './01-basics.js';
import {buzz} from './02-mine.js';
import {FOREST} from './08-forest.js';
import {FORAGE, YARD} from './08b-forest-life.js';
import {FWORLD} from './08d-forest-world.js';
import {AXE} from './09-pond-tools-equipment.js';
import {itemOf} from './10-items-pictures.js';
import {BOOSTS} from './12c-boosts.js';
import {RAID} from './12q-raid.js';
import {BLOB3D} from './12r-lowpoly-blob.js';
import {OFFLINE} from './13-skills-offline.js';
// ===== YOU IN THE FOREST: YOUR OWN BLOB, CHOPPING BY HAND (CFG.forestWorld.you) =====
// While the Forest is open your blob is there too: tap the ground to walk, a tree to chop it, a rock or bush to break
// it. It chops by itself; tapping the tree (or the region's boss) just as its bar flashes is a stronger hit, and
// good ones in a row build up. Early taps only start the wait again. You help a Worker by chopping the same tree, and
// a big tree goes at full speed with two on it. Your axe is the best one you have, and yours never wears out: this is
// extra, on top of the crew (FOREST.stepWorkers). Nothing here is saved: you turn up beside the crew each time.
export const FYOU = {
  me: null,            // {x, y (feet), walk, z, face, faceTo, lunge, route}
  target: null,        // a tree or rock (from FOREST.trees), or the boss fight (FWORLD.fight)
  goal: null,          // where you're walking to (the cross on the ground)
  beat: 0, combo: 0, hitT: 0, still: 0, wasFlash: false,

  C: () => CFG.forestWorld.you,
  here(){ return !!this.me && FOREST.open(); },
  axe(){ return AXE.list().filter(t => AXE.ok(t) && S.inv[t.id] > 0).sort((a, b) => b.chop - a.chop)[0] || null; },
  power(){ return (this.axe()?.chop || this.C().hands) * FWORLD.chopMult() * BOOSTS.mult('chop'); },
  isBoss(t){ return !!t && t === FWORLD.fight; },
  // The Forest opened: beside the crew, unless you were still close to them.
  arrive(){ const m = this.me, lead = FOREST.focus(); this.stop(); this.still = 0;
    if(m && lead && Math.hypot(m.x - lead.x, m.y - lead.y) > this.C().follow) this.me = null; },
  leave(){ this.stop(); this.me = null; },
  stop(){ this.target = null; this.goal = null; this.beat = 0; this.combo = 0; if(this.me) this.me.route = null; },

  // ----- Walking -----
  // Is it dry all the way from a to b (in a straight line)? Then there's no need to go tile by tile.
  clear(a, b){
    const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / 4), nx = d ? -(b.y - a.y) / d * 3 : 0, ny = d ? (b.x - a.x) / d * 3 : 0;
    for(let k = 1; k <= n; k++){ const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n;
      for(const s of [-1, 1]) if(!FOREST.walkable(...FOREST.tileOf(x + nx * s, y + ny * s))) return false; }
    return true;
  },
  // Off to (x, y), or as near to it as you can get (over water, or behind it).
  walkTo(x, y){
    const m = this.me, F = FOREST; if(!m) return;
    const [r, c] = F.tileOf(x, y), map = F.reach(...F.tileOf(m.x, m.y));
    if(map.at(r, c) === Infinity){
      let best = null, bestD = Infinity;
      for(let i = map.r0 - F.reachR; i <= map.r0 + F.reachR; i++) for(let j = map.c0 - F.reachR; j <= map.c0 + F.reachR; j++){
        const d = Math.hypot(j * 16 + 8 - x, i * 16 + 8 - y); if(d < bestD && map.at(i, j) < Infinity){ bestD = d; best = {x: j * 16 + 8, y: i * 16 + 8}; } }
      if(!best) return;
      ({x, y} = best);
    }
    m.route = F.routeTo(map, x, y); this.goal = {x, y}; this.still = 0;
  },
  // A tap that sends you somewhere: the view comes back to you (from a Worker, or from looking around).
  order(){ FOREST.viewId = null; FOREST.panIdle = FOREST.panWait; this.stop(); },
  go(x, y){ this.order(); this.walkTo(x, y); },
  // Off to work on t (a tree, a rock or the boss): beside it, on your side.
  work(t){
    const m = this.me; if(!m || t.stump) return;
    this.order(); this.target = t; this.hitT = 0;
    const side = m.x < t.x ? -1 : 1, off = this.isBoss(t) ? 24 : t.big ? 18 : 11;
    const spot = [side, -side].map(s => ({x: t.x + s * off, y: t.y + 5})).find(p => FOREST.walkable(...FOREST.tileOf(p.x, p.y))) || FOREST.chopSpot(t);
    this.walkTo(spot.x, spot.y); this.goal = null;
  },

  // ----- Good timing -----
  flash(){ return !!this.target && !this.target.rock && !this.me.route && this.beat >= this.C().beat - this.C().open; },
  press(){ this.wasFlash = this.here() && this.flash(); },   // (the finger came down: that's the moment that counts)
  // A tap on what you're working on.
  hit(){
    const t = this.target, C = this.C();
    if(this.me.route) return;
    if(t.rock){ if(this.hitT < CFG.forest.rockGap - C.rockTap) this.strike(); return; }
    const good = this.wasFlash || this.flash(); this.beat = 0;
    if(!good){ this.combo = 0; return; }
    const more = 1 + this.combo * C.combo; this.combo = Math.min(C.comboMax, this.combo + 1);
    this.me.lunge = 0.2; this.me.z = 3; buzz(18);
    FOREST.say(this.combo > 1 ? `GOOD! x${this.combo}` : 'GOOD!');
    if(this.isBoss(t)) this.hurt(C.boss * more, '#ffd84a');
    else { t.shake = 0.15; this.chop(t, C.good * more * this.power()); }
  },
  strike(){ const t = this.target; this.hitT = CFG.forest.rockGap; this.me.lunge = 0.2; buzz(10); if(FOREST.hitRock(t)) this.target = null; },
  // One hit on the boss, as hard as a Worker with your axe (× more).
  hurt(more, color = '#9fe0ff'){
    const n = FWORLD.hitDamage(this.power() * more); this.me.lunge = 0.2;
    FWORLD.hurtBoss(n, color);
  },
  // Chop n seconds off a tree: together with whoever is on it already.
  chop(t, n){
    const w = FOREST.workers.find(o => o.target === t && o.chop > 0);
    if(t.big) t.prog = (t.prog || 0) + n; else if(w) w.chop += n; else t.cut = (t.cut || 0) + n;
    if(FOREST.chopped(t) < FOREST.chopTime(t)) return;
    const log = FOREST.kindOf(t).log;
    FOREST.fell(t); this.target = null; this.combo = 0; this.beat = 0; buzz(25, 'drop');
    if(YARD.full(log)) FOREST.say(`${itemOf(log).name.toUpperCase()}S FULL`, '#ff9a8a');
  },

  // ----- Every frame -----
  step(dt){
    if(!FOREST.open()){ if(this.target || this.goal) this.stop(); return; }
    if(OFFLINE.quiet) return;
    const C = this.C(), F = FOREST;
    if(!this.me || !F.walkable(...F.tileOf(this.me.x, this.me.y))){
      const near = this.me || F.focus() || F.focusSpot(), at = F.randomDry({x: near.x, y: near.y + 8}, 2 * 16);
      this.me = {...at, walk: 0, z: 0, face: Math.PI, faceTo: Math.PI, lunge: 0, route: null}; this.stop();
    }
    const m = this.me;
    if(this.target && (this.isBoss(this.target) ? false : this.target.hp != null || this.target.stump || !F.trees.includes(this.target))){ this.target = null; this.beat = 0; this.combo = 0; }   // (gone: the crew felled it, or the fight's over)
    if(m.route) this.stepWalk(dt * C.walk * FWORLD.speedMult(), dt);
    else if(this.target) this.stepWork(dt);
    else if((this.still += dt) > C.wait){                    // nothing to do for a while: along with the crew, when they move on
      const lead = F.focus();
      if(lead && Math.hypot(lead.x - m.x, lead.y - m.y) > C.follow){ this.walkTo(lead.x + 14, lead.y + 8); this.goal = null; }
    }
    m.z = Math.max(0, m.z - dt * 12); m.lunge = Math.max(0, m.lunge - dt);
    m.face += Math.atan2(Math.sin(m.faceTo - m.face), Math.cos(m.faceTo - m.face)) * Math.min(1, dt * 10);
    for(const f of F.forage || []) if(Math.hypot(f.x - m.x, f.y - m.y) < C.grab) FORAGE.take(f);   // (walked over a find)
    FWORLD.passBy(m);                                        // (and a landmark)
  },
  stepWalk(left, dt){
    const m = this.me; m.walk += dt;
    while(m.route.length > 1 && this.clear(m, m.route[1])) m.route.shift();
    while(left > 0 && m.route.length){
      const to = m.route[0], dx = to.x - m.x, dy = to.y - m.y, d = Math.hypot(dx, dy), s = Math.min(d, left);
      if(d > 0.5){ m.x += dx / d * s; m.y += dy / d * s; m.faceTo = Math.atan2(dx, -dy); }
      left -= s; if(d - s < 0.5) m.route.shift(); else break;
    }
    if(!m.route.length){ m.route = null; this.goal = null; }
  },
  stepWork(dt){
    const m = this.me, t = this.target, C = this.C(), boss = this.isBoss(t);
    m.faceTo = Math.atan2(t.x - m.x, m.y - t.y);
    if(t.rock){ if((this.hitT -= dt) <= 0) this.strike(); return; }
    if((this.beat += dt) >= C.beat){ this.beat -= C.beat; this.combo = 0; }   // (the flash went by)
    if((this.hitT -= dt) <= 0){ this.hitT = boss ? FWORLD.C().bossFight.hitEvery : C.swing; m.lunge = 0.2; if(boss) return this.hurt(1); t.shake = 0.1; }
    if(boss) return;
    if(t.big) t.seenNow = (t.seenNow || 0) + 1;              // (one more on it: see FOREST.work)
    this.chop(t, dt * this.power() * (t.big && !(t.pair >= 2) ? CFG.forestWorld.bigTrees.alone : 1));
  },

  // ----- Drawing -----
  // You, with your axe swinging (add: as FOREST.drawThings adds its own; fixed: always your own pixel size).
  draw(add){
    const m = this.me; if(!this.here()) return;
    const walking = !!m.route, hop = walking ? Math.abs(Math.sin(m.walk * 7)) : 0, lunge = m.lunge / 0.2;
    const blob = BLOB3D.pic(Math.PI - m.face, {hop, squash: walking ? 1 - 0.1 * (1 - hop) : 1 + 0.03 * Math.sin(performance.now() / 500), lean: lunge * 0.4, crown: RAID.owns('crown')});
    if(!blob) return;
    const pad = 12, c = this.pic ||= document.createElement('canvas'), w = blob.width + pad * 2, h = blob.height + 2;
    if(c.width !== w || c.height !== h){ c.width = w; c.height = h; }
    const g = c.getContext('2d'); g.clearRect(0, 0, w, h); g.imageSmoothingEnabled = false; g.drawImage(blob, pad, 2);
    const axe = this.axe(), left = Math.sin(m.face) < -0.1, hand = {x: w / 2 + (left ? -9 : 9), y: h - 8};
    if(axe){                                                 // (turned about the hand as it swings, on the side you face)
      const img = FOREST.itemPics[axe.id] ||= Object.assign(new Image(), {src: axe.icon}), iw = axe.iconW || 11, ih = axe.iconH || 12;
      if(img.complete && img.naturalWidth){ g.save(); g.translate(Math.round(hand.x), Math.round(hand.y)); if(left) g.scale(-1, 1); if(lunge) g.rotate(lunge * 0.9); g.drawImage(img, -3, -ih + 2, iw, ih); g.restore(); }
    }
    add(m.x, m.y, m.z, c, w, h, {fixed: true, keep: true, you: true});
  },
  // Over everything: the cross where you're going.
  over(g){
    const p = this.here() && this.goal && FOREST.proj(this.goal.x, this.goal.y); if(!p) return;
    const x = Math.round(p.x), y = Math.round(p.y);
    g.fillStyle = '#fff'; g.fillRect(x - 2, y, 5, 1); g.fillRect(x, y - 2, 1, 5);
  },
};
