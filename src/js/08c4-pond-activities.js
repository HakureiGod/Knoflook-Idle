import {$, S, fmt, gain, randomInt, save} from './01-basics.js';
import {buzz} from './02-mine.js';
import {drawCounters} from './04-movement.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {POND} from './08c-pond.js';
import {fwArt} from './08d-forest-world.js';
import {itemOf} from './10-items-pictures.js';
import {INBOX} from './12i-inbox.js';
import {SKILLS} from './13-skills-offline.js';
// ===== SMALL THINGS TO DO AT THE WATER (added to POND): skipping stones, messages in bottles, the bench =====
// Numbers: CFG.fishing.stones, CFG.fishing.messages, CFG.fishing.bench.
// - Skipping stones: flat stones lie about on the grass near the water; walk over one to pick it up (S.fishStones,
//   up to stones.carry). On the shore facing the water, the Skip button: tap to start the power swinging, tap again
//   to throw (best near the top: the gold band). The camera follows the stone close by, with the distance counting
//   up; each skip a splash. Your best (S.fishSkip {best (m), skips}) pays a fish ticket when beaten.
// - Messages in bottles: a bottle you hook sometimes holds a message instead of tickets: where treasure lies (a
//   compass direction on this water, near the shore or out in open water). Cast there (it shimmers once you're
//   close) for the treasure. S.fishMsg {water, x, d, dir, far, at}.
// - The bench: by the water near the shop; sit on it (Sit) to watch the water: a little fishing XP every few
//   seconds, and after a while you're rested (bites come quicker for a bit). You can fish from it; moving stands you up.

Object.assign(POND, {
  // ---------- Skipping stones ----------
  stones: null, stoneKey: null,   // (the stones lying about on this map: [{x, d}])
  stoneCfg(){ return this.P().stones; },
  // Grass near the water (within 3 squares of it), where a stone may lie: its centre.
  shoreGrass(){
    const M = this.map(), key = this._mapKey + ':' + M.cols; if(this._shoreGrass?.key === key) return this._shoreGrass.list;
    const out = [];
    for(let r = 0; r < M.rows; r++) for(let c = 0; c < M.cols; c++){ const i = r * M.cols + c, t = M.grid[i]; if(!(t === 1 || t >= 5) || M.block[i] || M.things[i]) continue;
      let near = false; for(let dr = -3; dr <= 3 && !near; dr++) for(let dc = -3; dc <= 3; dc++){ const rr = r + dr, cc = c + dc; if(rr >= 0 && cc >= 0 && rr < M.rows && cc < M.cols && M.grid[rr * M.cols + cc] === 2){ near = true; break; } }
      if(near) out.push(this.center(c, r)); }
    this._shoreGrass = {key, list: out}; return out;
  },
  stepStones(dt){
    const C = this.stoneCfg(), m = this.me; if(!m) return;
    const key = this._mapKey; if(this.stoneKey !== key){ this.stoneKey = key; this.stones = []; for(let i = 0; i < C.lying; i++) this.dropStone(); }
    if(this.stones.length < C.lying && (this.stoneT = (this.stoneT ?? C.every) - dt) <= 0){ this.stoneT = C.every; this.dropStone(); }
    // (walking over one picks it up)
    if(m.mode !== 'boat' && (S.fishStones || 0) < C.carry) for(const s of this.stones){ if(Math.hypot(s.x - m.x, s.d - m.d) < C.reach){
      this.stones = this.stones.filter(o => o !== s); S.fishStones = (S.fishStones || 0) + 1; this.pop(`A flat stone (${S.fishStones})`, '#d8dce4'); buzz?.(10, 'tap'); save(); break; } }
    this.stepAim(dt); this.stepSkip(dt);
  },
  dropStone(){ const G = this.shoreGrass(); if(!G.length) return; const p = G[randomInt(G.length)], cell = this.map().cell;
    this.stones.push({x: p.x + (Math.random() - 0.5) * cell * 0.6, d: p.d + (Math.random() - 0.5) * cell * 0.6}); },
  // On foot, on the shore, facing open water close ahead (the camera's way), with a stone and nothing else going on.
  canSkip(){
    const m = this.me; if(!m || m.mode === 'boat' || this.winter() || !(S.fishStones > 0) || this.line || this.skip || m.sitting || this.at(m.x, m.d) === 2) return false;
    const Y = this.yaw; for(const k of [14, 24, 34]) if(this.isWater(m.x + Math.sin(Y) * k, m.d + Math.cos(Y) * k)) return true;
    return false;
  },
  // The power: swinging up and down while you aim; the gold band near the top is the sweet spot.
  power(){ const a = this.aim; return a ? (1 - Math.cos(a.t * Math.PI * 2 * this.stoneCfg().swing)) / 2 : 0; },
  startAim(){ if(!this.canSkip()) return; this.aim = {t: 0}; this.me.heading = this.yaw; this.me.v = 0; buzz?.(8, 'tap'); },
  stepAim(dt){ if(!this.aim) return; if(!this.canSkip()){ this.aim = null; return; } this.aim.t += dt; },
  throwStone(){
    const C = this.stoneCfg(), m = this.me, p = this.power(); this.aim = null; if(!(S.fishStones > 0)) return;
    const [lo, hi] = C.sweet, good = p >= lo && p <= hi, q = good ? 1 : Math.max(0, 1 - Math.min(Math.abs(p - lo), Math.abs(p - hi)) * 2.6);
    S.fishStones--; m.heading = this.yaw;
    const sp = C.speed[0] + (C.speed[1] - C.speed[0]) * p * (0.55 + 0.45 * q), Y = m.heading;
    this.skip = {x: m.x + Math.sin(Y) * 4, d: m.d + Math.cos(Y) * 4, h: 7, dx: Math.sin(Y), dd: Math.cos(Y), speed: sp, vh: 9, keep: C.keep[0] + (C.keep[1] - C.keep[0]) * q,
                 skips: 0, dist: 0, x0: m.x, d0: m.d, phase: 'fly', end: 0, good, yaw: Y, t: 0, side: Math.random() < 0.5 ? -1 : 1};
    this.hint(''); this.pop(good ? 'Perfect throw!' : p < lo ? 'A bit soft' : 'Too hard', good ? '#ffd84a' : '#cfe8ff'); buzz?.(good ? 30 : 15, 'tap'); save();
  },
  stepSkip(dt){
    const s = this.skip; if(!s) return;
    const C = this.stoneCfg(), D = this.L.pitDepth;
    // (the camera circles round the stone: starting behind it, slowly swinging round to one side and on, easing in)
    s.t += dt; const O = C.orbit, e = O.ease;
    this.yaw = s.yaw + s.side * O.speed * (s.t < e ? s.t * s.t / (2 * e) : s.t - e / 2);
    if(s.phase !== 'fly'){ if((s.end -= dt) <= 0) this.endSkip(); this.showMeter(); return; }
    // (a few small steps a frame, so a quick stone doesn't miss the water)
    for(let k = 0; k < 4 && s.phase === 'fly'; k++){
      const st = dt / 4; s.x += s.dx * s.speed * st; s.d += s.dd * s.speed * st; s.vh -= C.gravity * st; s.h += s.vh * st;
      s.speed *= Math.exp(-C.drag * st);
      const t = this.at(s.x, s.d);
      if(t === 0){ s.phase = 'gone'; s.end = 2.2; break; }   // (off the map: into the trees)
      if(t !== 2){ const ground = this.map().hilly ? this.liftAt(s.x, s.d) : 0; if(s.h <= ground){ s.h = ground; s.phase = 'landed'; s.end = 2.2; break; } continue; }
      if(s.h <= -D){
        s.h = -D;
        if(s.speed > C.minSpeed && s.vh < 0){ s.skips++; s.speed *= s.keep; s.vh = Math.min(16, s.speed * 0.2); this.splash(s.x, s.d, 3); this.ripple(s.x, s.d); buzz?.(6, 'tap'); }
        else { s.phase = 'sunk'; s.end = 2.2; this.splash(s.x, s.d, 6); this.ripple(s.x, s.d); }
      }
    }
    s.dist = Math.hypot(s.x - s.x0, s.d - s.d0);
    this.showMeter();
  },
  meters(s = this.skip){ return s ? s.dist / this.stoneCfg().perMetre : 0; },
  endSkip(){
    const s = this.skip; this.skip = null; this.showMeter(); if(!s) return; this.hint();
    this.yaw = s.yaw;   // (the camera's back behind you, looking where you threw)
    const m = Math.round(this.meters(s) * 10) / 10, R = S.fishSkip ||= {best: 0, skips: 0};
    SKILLS.add('fishing', Math.round(this.stoneCfg().xp * (1 + s.skips)));
    const best = m > R.best, most = s.skips > R.skips;
    if(best) R.best = m; if(most) R.skips = s.skips;
    if(best && m > 1){ gain('fishTicket', 1); renderInventory(); }
    this.pop(`${s.skips} skip${s.skips === 1 ? '' : 's'} · ${m} m${best ? ' · new best! +1 ticket' : ''}`, best ? '#ffd84a' : '#ffffff'); save();
  },
  // The counter while a stone flies (top middle): metres counting up, and skips.
  showMeter(){
    const el = $('skipMeter'); if(!el) return; const s = this.skip;
    if(!s){ el.hidden = true; return; }
    el.hidden = false; const t = `${this.meters(s).toFixed(1)} m · ${s.skips} skip${s.skips === 1 ? '' : 's'}`; if(el.textContent !== t) el.textContent = t;
  },
  // Where the camera looks while a stone flies: close behind it (null: at you, as usual).
  skipFocus(){ const s = this.skip; if(!s) return null; const O = this.stoneCfg().orbit;
    // (close in to begin with, then pulling back a little as it circles)
    return {x: s.x, d: s.d, yaw: s.yaw, back: this.camBack * this.stoneCfg().camBack * (1 + Math.min(1, s.t / 3) * (O.pull - 1))}; },
  // The power bar by the Skip button while you aim.
  showPower(){
    const el = $('skipPower'); if(!el) return;
    if(!this.aim){ if(!el.hidden) el.hidden = true; return; }
    if(el.hidden){ el.hidden = false; const [lo, hi] = this.stoneCfg().sweet; el.querySelector('b').style.cssText = `bottom:${lo * 100}%;height:${(hi - lo) * 100}%`; }
    el.querySelector('i').style.height = `${this.power() * 100}%`;
  },
  stonePic(){ return this._stonePic ||= fwArt(['.OOOO.', 'OLGGGO', 'OGGGDO', '.OOOO.'], {O: '#2a2a2e', L: '#d4d8de', G: '#9aa0aa', D: '#70767e'}); },

  // ---------- Messages in bottles ----------
  msgCfg(){ return this.P().messages; },
  // A hooked bottle: sometimes it holds a message (where treasure lies on this water). True if it did.
  bottleMessage(b){
    const C = this.msgCfg(); if(S.fishMsg || Math.random() >= C.chance) return false;
    const far = Math.random() < C.far && this.hasBoat(), at = this.treasureSpot(far); if(!at) return false;
    const M = this.map(), cx = M.water.reduce((s, [c]) => s + c, 0) / M.water.length, cr = M.water.reduce((s, [, r]) => s + r, 0) / M.water.length, c0 = this.center(cx, cr);
    const ang = Math.atan2(at.x - c0.x, at.d - c0.d), dirs = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
    const dir = dirs[((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8];
    S.fishMsg = {water: this.waterId(), x: at.x, d: at.d, dir, far, at: Date.now()};
    const text = this.msgText();
    this.line = null; this.bottle = null; this.splash(b.x, b.d, 6);
    this.card(this.scrollItem(), 'A message in a bottle!', text); INBOX.add('A message in a bottle', text, this.scrollItem());
    this.hint(''); buzz?.(30, 'drop'); save();
    return true;
  },
  msgText(){
    const T = S.fishMsg; if(!T) return '';
    const w = this.waters().find(x => x.id === T.water)?.name || 'the lake';
    return `"Treasure lies in the ${T.dir} of ${w.replace(/^The /, 'the ')}, ${T.far ? 'out in open water' : 'not far from the shore'}. Cast where the water shimmers." ${T.far ? '(Take your boat.)' : ''}`.trim();
  },
  scrollItem(){ return this._scroll ||= {id: 'msgScroll', name: 'Message', icon: fwArt(['.OOOOOOO.', 'OPPPPPPPO', 'OPKKKKPPO', 'OPPPPPPPO', 'OPKKKPPPO', 'OPPPPPPPO', 'OPKKKKKPO', 'OPPPPPPPO', '.OOOOOOO.'], {O: '#5a3a1a', P: '#f0e2b8', K: '#7a6040'}).toDataURL(), iconW: 9, iconH: 9}; },
  // A cast landing near the message's spot: the treasure.
  msgCast(c){
    const T = S.fishMsg, C = this.msgCfg(); if(!T || T.water !== this.waterId() || Math.hypot(c.x - T.x, c.d - T.d) > C.reach) return false;
    S.fishMsg = null;
    const gold = Math.round(C.gold[0] + Math.random() * (C.gold[1] - C.gold[0])), n = C.tickets[0] + randomInt(C.tickets[1] - C.tickets[0] + 1);
    S.gold += gold; drawCounters?.(); gain('fishTicket', n); gain('chest', C.chests);
    this.line = null; this.splash(c.x, c.d, 10); this.ripple(c.x, c.d);
    const text = `+${fmt(gold)} gold, ${n} fish tickets and ${C.chests} treasure chest${C.chests > 1 ? 's' : ''}`;
    this.card(itemOf('chest'), 'Treasure!', text); INBOX.add('Treasure from a message', text, itemOf('chest'));
    SKILLS.add('fishing', C.xp); this.hint(''); renderInventory(); buzz?.(50, 'drop'); save();
    return true;
  },
  stepMsg(){ const T = S.fishMsg; if(T && Date.now() - T.at > this.msgCfg().days * 86400e3){ S.fishMsg = null; save(); } },
  // (drawn on the water: the shimmer at the spot, once you're close)
  drawMsg(g){
    const T = S.fishMsg, m = this.me; if(!T || T.water !== this.waterId() || !m || Math.hypot(T.x - m.x, T.d - m.d) > this.msgCfg().see) return;
    const now = performance.now() / 1000, D = this.L.pitDepth;
    for(let k = 0; k < 10; k++){ const a = k / 10 * Math.PI * 2 + now * 0.8, r = 7 + Math.sin(now * 2 + k) * 2, p = this.proj(T.x + Math.cos(a) * r, -(T.d + Math.sin(a) * r), -D); if(!p) continue;
      g.fillStyle = (k + Math.floor(now * 4)) % 3 ? '#cfe8ff' : '#ffffff'; g.fillRect(Math.round(p.x), Math.round(p.y), Math.max(1, Math.round(p.k)), Math.max(1, Math.round(p.k))); }
  },

  // ---------- The bench ----------
  benchCfg(){ return this.P().bench; },
  // Where the bench stands on this map: grass right by the water, near the shop's door (not on it), facing the water.
  bench(){
    const M = this.map(), key = this._mapKey + ':' + M.cols; if(this._bench?.key === key) return this._bench.at;
    const q = this.spot('porch', 'land'), st = this.spot('start', 'land'); let best = null, e = 1e9;
    for(let r = 1; r < M.rows - 1; r++) for(let c = 1; c < M.cols - 1; c++){ const i = r * M.cols + c, t = M.grid[i]; if(!(t === 1 || t >= 5) || M.block[i] || M.things[i]) continue;
      const wet = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dc, dr]) => M.grid[(r + dr) * M.cols + c + dc] === 2); if(!wet) continue;
      const p = this.center(c, r), dq = Math.hypot(p.x - q.x, p.d - q.d), ds = Math.hypot(p.x - st.x, p.d - st.d); if(dq < M.cell * 2 || ds < M.cell * 1.5) continue;
      if(dq < e){ e = dq; const w = this.center(c + wet[0], r + wet[1]); best = {x: p.x, d: p.d, face: Math.atan2(w.x - p.x, w.d - p.d)}; } }
    this._bench = {key, at: best}; return best;
  },
  nearBench(){ const B = this.bench(), m = this.me; return B && m && m.mode !== 'boat' && Math.hypot(B.x - m.x, B.d - m.d) < this.benchCfg().reach; },
  sit(){
    const B = this.bench(), m = this.me; if(!B || !this.nearBench()) return;
    Object.assign(m, {x: B.x, d: B.d, heading: B.face, v: 0, w: 0, sitting: true}); this.rowTo = null; this.route = null; this.aim = null;
    this.sitT = 0; this.sitXpT = 0; this.sitTurn = 1.5; buzz?.(10, 'tap'); this.hint('Sitting by the water: rest a while, or cast from here');
  },
  stand(){ const m = this.me; if(!m?.sitting) return; m.sitting = false; this.hint(); },
  stepBench(dt){
    const m = this.me; if(!m?.sitting) return;
    const C = this.benchCfg(); this.sitT += dt;
    if(this.sitTurn > 0){ this.sitTurn -= dt; this.yaw += Math.atan2(Math.sin(m.heading - this.yaw), Math.cos(m.heading - this.yaw)) * Math.min(1, dt * 3); }   // (the view turns to the water as you sit down)
    if((this.sitXpT += dt) >= C.every){ this.sitXpT = 0; SKILLS.add('fishing', C.xp); }
    if(this.sitT >= C.restAfter && !(this.restedUntil > performance.now())){ this.restedUntil = performance.now() + C.rested * 1000; this.pop('Well rested: bites come quicker for a while', '#ffd84a'); }
  },
  // × how long a bite takes: quicker once rested on the bench.
  restBite(){ return this.restedUntil > performance.now() ? this.benchCfg().bite : 1; },


  // ---------- Each frame, and the button ----------
  stepActivities(dt){ this.stepStones(dt); this.stepMsg(); this.stepBench(dt); this.actButton(); this.showPower(); },
  // The button for these (above Board): Stand up (sitting), Throw! (aiming), Sit (by the bench), Skip (stones).
  actState(){ const m = this.me; if(!m || this.boardState()) return null;
    if(m.sitting) return 'stand'; if(this.aim) return 'throw'; if(this.nearBench() && !this.skip && !this.line) return 'sit'; if(this.canSkip()) return 'skip'; return null; },
  actButton(){
    const b = $('pondAct'); if(!b) return; const s = this.actState(), t = s ? {stand: 'Stand up', throw: 'Throw!', sit: 'Sit', skip: `Skip a stone (${S.fishStones})`}[s] : '';
    if(b.dataset.s !== (s || '') || b.textContent !== t){ b.dataset.s = s || ''; b.hidden = !s; b.textContent = t; }
  },
  act(){ const s = this.actState(); if(s === 'stand') this.stand(); else if(s === 'throw') this.throwStone(); else if(s === 'sit') this.sit(); else if(s === 'skip') this.startAim(); },
});

$('pondAct').addEventListener('click', () => POND.act());
