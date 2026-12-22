import {CFG} from './00-settings.js';
import {ROSTER, S, save} from './01-basics.js';
import {WORLD} from './01d-world.js';
import {buzz} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {FARM} from './09-pond-tools-equipment.js';
import {FARMING} from './09b-farm.js';
import {GROW} from './09b3-farm-grow.js';
import {DOG} from './09b7-farm-dog.js';
import {JOBCREW} from './12a3-job-workers.js';
import {CREATURE_PICS, RANCH} from './12e-finds-places.js';
import {SKILLS} from './13-skills-offline.js';
// ===== WOLVES AT NIGHT (see CFG.farm.wolf) =====
// Some nights (the game's, while it's open) a wolf comes for a pen. Better fences, the farm dog and a Farm Worker on
// watch (S.farm.does.watch) each have their chance to keep it out. Nobody does? On the Farm you can tap it away;
// otherwise it scares the animals of that pen, which makes them less happy. It never takes one.
// Saved: S.farm.fence (how good the fences are), S.farm.wolves = {night (the last one that was rolled), kept, scared}.
export const WOLF = {
  C: () => CFG.farm.wolf,
  data: () => GROW.data().wolves ||= {night: -1, kept: 0, scared: 0},
  night: () => WORLD.phase() === 'Night',
  number(){ return Math.floor(WORLD.time() / WORLD.C().day); },
  pens: () => RANCH.owned() ? CFG.ranch.animals.map(A => A.id).filter(id => RANCH.pen(id).list.length) : [],
  // The Worker on watch tonight (the first who isn't hungry), or nothing.
  guard(){ return this.night() && JOBCREW.does('watch') && this.pens().length ? ROSTER.list('farm').find(w => JOBCREW.fed(w)) || null : null; },
  fence(){ return S.farm?.fence || 0; },
  // Everything that keeps them out: [what, chance].
  guards(){ const C = this.C(); return [['fence', this.fence() ? C.fences[this.fence() - 1].keeps : 0], ['dog', DOG.owned() ? C.dog : 0], ['watch', this.guard() ? C.watch : 0]].filter(([, n]) => n); },
  safe(){ const C = this.C(); return 1 - [this.fence() ? C.fences[this.fence() - 1].keeps : 0, DOG.owned() ? C.dog : 0, JOBCREW.does('watch') && ROSTER.list('farm').length ? C.watch : 0].reduce((n, x) => n * (1 - x), 1); },

  // Ten times a second or so: once a night it's decided whether one comes, and when.
  tick(){
    if(this.at && !FARM.open()){ const a = this.at; this.at = null; if(a.phase === 'come' && !a.by || a.phase === 'in') this.scare(a.pen); }   // (you left while it was there)
    if(!this.night()){ this.due = null; return; }
    if(!S.shop.farm || SKILLS.level('farming') < this.C().level || !this.pens().length) return;
    const D = this.data(), n = this.number();
    if(D.night !== n){ D.night = n; this.due = Math.random() < this.C().chance ? Date.now() + (5 + Math.random() * 60) * 1000 : null; }
    if(this.due && Date.now() >= this.due){ this.due = null; this.come(); }
  },
  come(){
    const L = this.pens(), pen = L[Math.floor(Math.random() * L.length)], by = this.guards().find(([, n]) => Math.random() < n)?.[0] || null;
    if(!pen) return;
    if(!FARM.open() || !FARMING.areas) return by ? void this.data().kept++ : this.scare(pen);
    const b = FARMING.penBox(FARMING.areas.find(a => a.pen === pen)), left = b.ix + b.iw / 2 < FARMING.w / 2;
    this.at = {pen, by, phase: 'come', x: left ? 6 : FARMING.w - 6, y: b.iy + b.ih / 2 + 10, from: left ? 6 : FARMING.w - 6, hits: 0, t: 0, dir: left ? 1 : -1};
    FARMING.say('A wolf! Tap it away', 5); buzz(60);
  },
  scare(pen){
    for(const a of RANCH.pen(pen).list) a.happy = Math.min(a.happy, Math.max(this.C().least, a.happy - this.C().scare));
    this.data().scared++; save();
    const name = RANCH.animal(pen).name.toLowerCase();
    if(FARM.open()) FARMING.say(`It scared the ${name}`, 4); else BOSS.note(`A wolf scared your ${name}`, 'A fence, a dog or a Worker on watch keeps them out');
  },
  flee(text){ const W = this.at; if(!W || W.phase === 'flee') return; if(W.phase === 'come') this.data().kept++; W.phase = 'flee'; if(text) FARMING.say(text, 3); save(); },
  tap(){
    const W = this.at; if(!W || W.phase === 'flee') return;
    (FARMING.words ||= []).push({x: W.x, y: W.y, text: 'Shoo!', t: 0}); buzz(25); W.x -= W.dir * 8;
    if(++W.hits >= this.C().taps){ this.flee('You chased it off!'); SKILLS.add('farming', this.C().xp); }
  },
  // Every frame on the Farm.
  step(dt){
    const W = this.at; if(!W) return;
    const go = (x, y, v) => { const dx = x - W.x, dy = y - W.y, d = Math.hypot(dx, dy); if(Math.abs(dx) > 1) W.dir = Math.sign(dx); if(d <= v * dt){ W.x = x; W.y = y; return true; } W.x += dx / d * v * dt; W.y += dy / d * v * dt; return false; };
    if(W.phase === 'flee'){ if(go(W.from, W.y, 80)) this.at = null; return; }
    const a = FARMING.areas.find(r => r.pen === W.pen), b = FARMING.penBox(a), mx = b.ix + b.iw / 2, my = b.iy + b.ih / 2;
    if(W.phase === 'come'){
      const near = go(mx, my, this.C().speed), atFence = Math.abs(W.x - mx) < b.iw / 2 + 18, other = W.by === 'dog' ? DOG.at : W.by === 'watch' ? JOBCREW.walks.get(this.guard()?.id) : null;
      if(other && Math.hypot(other.x - W.x, other.y - W.y) < 22) return this.flee(W.by === 'dog' ? `${DOG.data().name} chased it off!` : 'Your guard chased it off!');
      if(W.by && atFence) return this.flee({fence: 'The fence kept it out', dog: `${DOG.data()?.name} chased it off!`, watch: 'Your guard chased it off!'}[W.by]);
      if(near){ W.phase = 'in'; W.t = 0; }
      return;
    }
    W.t += dt; go(mx + Math.cos(W.t * 3) * b.iw * 0.3, my + Math.sin(W.t * 3) * b.ih * 0.25, 60);   // (in the pen: round and round after them)
    DOG.herd({pen: W.pen, x: W.x, y: W.y}, b);
    if(W.t > 3.5){ this.scare(W.pen); W.phase = 'flee'; }
  },
  // The Worker on watch walks round the pens, or at the wolf.
  patrol(W, dt){
    const w = this.at?.by === 'watch' && this.at.phase === 'come' ? this.at : null, L = FARMING.areas.filter(a => a.pen); if(!L.length) return;
    const x0 = Math.min(...L.map(a => a.tx)) * 16 - 26, x1 = Math.max(...L.map(a => a.tx)) * 16 + 106, y0 = L[0].ty * 16 - 24, y1 = L.at(-1).ty * 16 + 72, spots = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const [x, y] = w ? [w.x, w.y] : spots[W.spot = (W.spot || 0) % 4], dx = x - W.x, dy = y - W.y, d = Math.hypot(dx, dy), go = JOBCREW.C().farm.walk * (w ? 1.6 : 0.6) * dt;
    W.job = null; W.moving = d > go;
    if(d <= go){ W.x = x; W.y = y; if(!w) W.spot++; } else { W.x += dx / d * go; W.y += dy / d * go; }
  },
  // A red sign over it, so you see it from afar and in the dark.
  sign(g){
    const W = this.at, p = W && W.phase !== 'flee' && FARMING.proj(W.x, W.y, 14); if(!p) return;
    const t = FARMING.textPic('!'), x = Math.round(p.x - t.width / 2), y = Math.round(p.y - t.height - 2 + Math.abs(Math.sin(performance.now() / 200)) * -3);
    g.fillStyle = '#a01818'; g.fillRect(x - 3, y - 1, t.width + 6, t.height + 2); g.drawImage(t, x, y);
  },
  draw(add){
    const W = this.at; if(!W) return;
    add(W.x, W.y, FARMING.overFence(W.x, W.y) + Math.abs(Math.sin(performance.now() / 120)) * 1.5, FARMING.pic(CREATURE_PICS.wolf), {flip: W.dir < 0, animal: {id: 'wolf', m: W}});
  },
};
