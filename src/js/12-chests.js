import {CFG, SPRITES} from './00-settings.js';
import {$, S, esc, gain, money, owned, randomInt, save} from './01-basics.js';
import {M, buzz} from './02-mine.js';
import {drawCounters} from './04-movement.js';
import {renderInventory, woodcuttingUnlocked} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {ITEMS, iconSize, itemOf} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {SKILLS} from './13-skills-offline.js';
// Opening a treasure chest: the open chest on top, three reels under it. Each reel spins through pictures of
// valuable items, slowing down, then stops (one after another) with a pop on its item and how many. What
// they land on goes to the inventory.
// ===== DROPS (CFG.drops) =====
// One table says where extra items (bombs, fish tickets) turn up. A place asks DROPS what it gives this time.
export const DROPS = {
  // How an item turns up in chests ({weight, n}), or null.
  chest(id){ return CFG.drops[id]?.chest || null; },
  // A number from [from, to] (both included; none: 1).
  count(n = [1, 1]){ const [lo, hi] = n; return lo + randomInt(hi - lo + 1); },
  // What a place gives this time ('slime', 'dungeon', 'trap', 'rubble'): [[item id, how many], ...]. roll(p) says
  // whether a chance comes up (the Dungeon's makes everything more likely with curses).
  roll(place, roll = p => Math.random() < p){
    const out = [];
    for(const [id, d] of Object.entries(CFG.drops)) if(d[place] && roll(d[place].chance)) out.push([id, this.count(d[place].n)]);
    return out;
  },
};

export const CHEST = {
  // Is item it from a tier you've reached? An ore: your Mining level (and depth) can find it. Anything made:
  // everything it's made from (its ore, bar, ...) is. (Things not made from ores, like logs: yes.)
  tierOpen(it, depth = 0){
    if(CFG.ores.includes(it)) return SKILLS.level('mining') >= (it.level || 1) && S.depth >= (it.minDepth || 0);
    const tree = CFG.trees.find(t => t.log === it.id);
    if(tree) return SKILLS.level('woodcutting') >= tree.level;
    const from = [it.ore, it.input, it.metal, ...Object.keys(it.inputs || {})].filter(Boolean);
    return depth > 6 || from.every(id => { const x = itemOf(id); return !x || this.tierOpen(x, depth + 1); });
  },
  // What can be in a chest (see CFG.chest), each with its weight: cheaper things a little more often than the
  // very best (1/√value), times its kind's weight.
  isTool: it => ['axe', 'rod', 'bit'].includes(it.shape),
  toolOpen: it => it.shape === 'axe' ? woodcuttingUnlocked() : it.shape === 'rod' ? !!S.shop.fishing : it.shape === 'bit' ? owned('drill') > 0 : true,
  pool(){
    const C = CFG.chest, T = CFG.workerTicket, base = it => 1 / Math.sqrt(Math.max(it.value, C.minValue)), out = [];
    for(const it of ITEMS()){
      if(it.socket) continue;
      let w = 0;
      if(CFG.gems.includes(it)) w = SKILLS.level('mining') >= CFG.gemLevel ? C.gemWeight : 0;
      else if(it.id === 'workerTicket') w = 1;
      else if(T.tiers[it.id]) w = T.tiers[it.id].chestWeight;
      else if(CFG.boosts.includes(it)) w = C.boostWeight;
      else if(DROPS.chest(it.id)) w = DROPS.chest(it.id).weight;   // (bombs, fish tickets: see CFG.drops)
      else if(CFG.seeds.includes(it)) w = C.seedWeight;
      else if(it.value >= C.minValue && !CFG.specials.includes(it) && this.tierOpen(it)) w = this.isTool(it) ? (this.toolOpen(it) ? C.toolWeight : 0) : 1;
      if(w > 0) out.push([it, base(it) * w]);
    }
    out.push([null, base({value: C.minValue}) * C.moneyWeight]);   // (gold)
    return out;
  },
  // One prize: an item and how many (tools and rare tickets always one), or gold (more, the higher your Mining level).
  roll(){
    const C = CFG.chest, pool = this.pool();
    let w = Math.random() * pool.reduce((n, [, x]) => n + x, 0);
    const it = (pool.find(([, x]) => (w -= x) < 0) || pool[0])[0];
    if(!it){
      const [lo, hi] = C.money, top = lo + (hi - lo) * Math.min(1, SKILLS.level('mining') / C.moneyFull);
      const gold = Math.round((lo + Math.random() * (top - lo)) / 50) * 50, coin = CFG.coins[CFG.coins.length - 1];
      return {gold, n: 1, item: {id: 'gold$', name: money(gold) + ' gold', icon: coin.icon || coin.img, iconW: 9, iconH: 9}};
    }
    const single = this.isTool(it) || CFG.workerTicket.tiers[it.id];
    if(CFG.seeds.includes(it)) return {item: it, n: C.seeds[0] + randomInt(C.seeds[1] - C.seeds[0] + 1)};   // (seeds: a handful)
    if(DROPS.chest(it.id)) return {item: it, n: DROPS.count(DROPS.chest(it.id).n)};   // (bombs, fish tickets: a few)
    return {item: it, n: single ? 1 : C.multiples[randomInt(C.multiples.length)]};
  },
  // Open a treasure chest (or id 'nightCrate': a night haul crate, with more prizes, each bigger: see CFG.away).
  open(id = 'chest'){
    if(!(S.inv[id] > 0) || this.spinning) return;
    S.inv[id]--; this.kind = id;
    const A = CFG.away, crate = id === 'nightCrate', rolls = crate ? A.crateRolls : 3, mult = crate ? A.crateMult : 1;
    const C = CFG.chest, wins = [...Array(rolls).keys()].map(() => { const w = this.roll(); if(w.gold) w.gold *= mult; else if(!this.isTool(w.item)) w.n *= mult; return w; });
    const pool = this.pool().map(([it]) => it).filter(Boolean);   // (the reels spin through the pool)
    for(const win of wins) win.gold ? (S.gold += win.gold, drawCounters()) : gain(win.item.id, win.n);   // (yours straight away; the show follows)
    save(); renderInventory();
    const chest = CFG.specials.find(it => it.id === id);
    SCREEN.panel(chest.name, `<div class="chestwin">
      <img class="chestopen" id="chestPic" alt="" src="${chest.icon}" style="width:calc(17*var(--sp));height:calc(17*var(--sp))">
      <div class="reels">${wins.map((w, i) => `<div class="reelwrap"><div class="creel" id="reel${i}" style="background-image:url(${SPRITES.equipButton})"><img alt=""></div><small id="reelname${i}">&nbsp;</small></div>`).join('')}</div>
      <button class="buy wide" id="chestDone" hidden><span>${S.inv[id] > 0 ? 'Open another' : 'Nice!'}</span></button>
    </div>`);
    $('screen').classList.add('compact');
    this.spinning = true;
    // Closed first, falling into place with a little bounce; then a flash and it's open, and the reels start.
    const pic = $('chestPic'), shut = 900, up = 40 * M.px;
    pic.animate([{transform: `translateY(${-up}px)`, easing: 'ease-in'}, {transform: 'translateY(0)', offset: 0.55, easing: 'ease-out'},
                 {transform: `translateY(${-6 * M.px}px)`, offset: 0.75, easing: 'ease-in'}, {transform: 'translateY(0)', offset: 0.9},
                 {transform: 'translateY(0)'}], {duration: shut});
    const flash = () => {
      if(!$('chestPic') || pic.src === chest.open) return;
      pic.getAnimations().forEach(a => a.cancel());
      pic.src = chest.open; pic.style.height = 'calc(26*var(--sp))';
      pic.animate([{filter: 'brightness(4)', transform: 'scale(1.3)'}, {filter: 'brightness(1)', transform: 'scale(1)'}], {duration: 400, easing: 'ease-out'});
      buzz(40, 'drop');
    };
    setTimeout(flash, shut);
    let skip = false;
    this.skip = () => { skip = true; flash(); };                 // (a tap while it's going: straight to what you got)
    const start = performance.now() + shut + 200, showIcon = (img, it) => { img.src = it.icon; img.style.width = `calc(${it.iconW || 11}*var(--sp))`; img.style.height = `calc(${it.iconH || 12}*var(--sp))`; };
    const reels = wins.map((w, i) => ({w, el: $('reel' + i), img: $('reel' + i).querySelector('img'), stopAt: (C.spin + i * C.spinGap) * 1000, next: 0, done: false}));
    const tick = now => {
      if(!$('reel0')){ this.spinning = false; return; }        // (the window was closed)
      const t = skip ? Infinity : now - start;
      if(t < 0){ requestAnimationFrame(tick); return; }        // (the chest is still opening)
      for(const reel of reels){
        if(reel.done) continue;
        if(t >= reel.stopAt){
          reel.done = true; showIcon(reel.img, reel.w.item); SPARKLE.on(reel.img, reel.el);
          reel.el.animate([{transform: 'scale(1.35)', filter: 'brightness(2.5)'}, {transform: 'scale(1)', filter: 'brightness(1)'}], {duration: 380, easing: 'ease-out'});
          $('reelname' + reels.indexOf(reel)).textContent = `${reel.w.n > 1 ? reel.w.n + '× ' : ''}${reel.w.item.name}`;
          buzz(25, 'drop');
        } else if(t >= reel.next){                             // spinning: a new picture, less and less often
          showIcon(reel.img, pool[randomInt(pool.length)]);
          reel.next = t + 45 + 260 * (t / reel.stopAt) ** 3;
        }
      }
      if(reels.every(x => x.done)){ this.spinning = false; $('chestDone').hidden = false; return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  },
};

// ===== SPARKLES (CFG.sparkle) =====
// Little sparkles on a picture: each one starts on a random pixel of it (one that isn't see-through), plays your 3
// frames once while falling a few art pixels, and is gone. Used on what a treasure chest gave you; they keep coming
// for as long as the picture is on screen.
export const SPARKLE = {
  shown: [],           // pictures with sparkles: {img, box, pixels (art-pixel spots to start on), next}
  live: [],            // sparkles now: {el, born, x, y}
  // Start sparkling on picture img (inside box, where the sparkles are put).
  on(img, box){
    const go = () => {
      const c = document.createElement('canvas'), w = img.naturalWidth, h = img.naturalHeight;
      if(!w) return;
      c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, w, h).data, pixels = [];
      for(let y = 0; y < h; y++) for(let x = 0; x < w; x++) if(d[(y * w + x) * 4 + 3] > 0) pixels.push([x, y]);
      if(!pixels.length) return;
      box.style.position = 'relative';
      this.shown.push({img, box, pixels, next: 0});
      if(this.shown.length === 1 && !this.live.length) requestAnimationFrame(t => this.step(t));
    };
    img.complete ? go() : img.addEventListener('load', go, {once: true});
  },
  step(now){
    const C = CFG.sparkle, px = M.px, life = C.frames.length * C.frameMs;
    this.shown = this.shown.filter(s => s.img.isConnected && s.img.offsetParent);   // (the window was closed: no more)
    for(const s of this.shown){
      if(now < s.next) continue;
      s.next = now + C.every * 1000;
      // Where: a random pixel of the picture, measured from the box (both already on whole screen pixels).
      const [x, y] = s.pixels[randomInt(s.pixels.length)], ir = s.img.getBoundingClientRect(), br = s.box.getBoundingClientRect();
      const el = document.createElement('i');
      el.className = 'sparkle';
      el.style.left = ir.left - br.left + (x - 1) * px + 'px';   // (the middle of the sparkle on that pixel, on the art-pixel grid)
      el.style.top = ir.top - br.top + (y - 1) * px + 'px';
      el.style.transform = 'translateY(0)';                      // (moved by the code, so the pixel snapping leaves it alone)
      el.style.backgroundImage = `url(${C.frames[0]})`;
      s.box.appendChild(el);
      this.live.push({el, born: now, frame: 0});
    }
    for(const sp of this.live){
      const t = now - sp.born, frame = Math.floor(t / C.frameMs);
      if(frame >= C.frames.length || !sp.el.offsetParent){ sp.el.remove(); sp.gone = true; continue; }
      if(frame !== sp.frame){ sp.frame = frame; sp.el.style.backgroundImage = `url(${C.frames[frame]})`; }
      sp.el.style.transform = `translateY(${Math.floor(t / life * (C.fall + 1)) * px}px)`;   // (falls a whole art pixel at a time)
    }
    this.live = this.live.filter(sp => !sp.gone);
    if(this.shown.length || this.live.length) requestAnimationFrame(t => this.step(t));
  },
};

// Bird's nests opened (CFG.nest): each gives seeds (1 to 3 of one kind), a gem, or a worker ticket. One (Open)
// or all of them (Open all); what came out is added up and shown in a little window by the buttons.
export function openNest(anchor, all = false){
  const count = all ? S.inv.birdNest || 0 : Math.min(1, S.inv.birdNest || 0);
  if(!count) return;
  const rect = anchor.getBoundingClientRect();               // (where the button was, before the Inventory changes)
  S.inv.birdNest -= count;
  const N = CFG.nest, W = N.weights, total = Object.values(W).reduce((a, b) => a + b, 0), got = {};
  for(let k = 0; k < count; k++){
    let roll = Math.random() * total, kind = 'seeds';
    for(const [id, w] of Object.entries(W)) if((roll -= w) < 0){ kind = id; break; }
    const item = kind === 'seeds' ? CFG.seeds[randomInt(CFG.seeds.length)] : kind === 'gem' ? CFG.gems[randomInt(CFG.gems.length)] : itemOf(kind);
    got[item.id] = (got[item.id] || 0) + (kind === 'seeds' ? N.seeds[0] + randomInt(N.seeds[1] - N.seeds[0] + 1) : kind === 'bomb' ? 1 + randomInt(2) : 1);
  }
  for(const [id, n] of Object.entries(got)) gain(id, n);
  save(); renderInventory();
  // Next to the buttons (drawn again with the Inventory); the last nest gone: where the button was.
  const button = document.querySelector('[data-opennest]') || {getBoundingClientRect: () => rect, contains: () => false, closest: () => null};
  const rows = Object.entries(got).sort((a, b) => b[1] - a[1]).map(([id, n]) => { const item = itemOf(id);
    return `<div class="poprow"><img alt="" src="${item.icon}"${iconSize(item)}><span class="rtext"><b>${n > 1 ? n + '× ' : ''}${esc(item.name)}</b></span></div>`; }).join('');
  SLOTPOP.custom(button, count > 1 ? `${count} bird's nests` : "Bird's nest", `<div class="poplist popin">${rows}</div>`);
  buzz(25, 'drop');
}
