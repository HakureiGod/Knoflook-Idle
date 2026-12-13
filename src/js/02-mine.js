import {CFG} from './00-settings.js';
import {$, S, fullArea, gain, hslToRgb, owned, randomInt, rgbToHsl, setTransform, tally} from './01-basics.js';
import {BOSS} from './03-boss.js';
import {AUTO, MOVE, ONSCREEN, groundUnder, inShaftOnScreen, layout, snapPx} from './04-movement.js';
import {DRILLS, ENCOUNTER, LAYER, SLIMES, WORKERS} from './05-mine-helpers.js';
import {minerOf, renderInventory} from './06-upgrades-inventory-shop.js';
import {EQUIP, awayFromMine} from './09-pond-tools-equipment.js';
import {itemOf, make} from './10-items-pictures.js';
import {BOMBS} from './11-bombs-crafting.js';
import {WTRAITS} from './12a2-traits.js';
import {BOOSTS} from './12c-boosts.js';
import {LAYERRULE} from './12d-health-layers-goals-collection.js';
import {FINDS} from './12e-finds-places.js';
import {THREAT} from './12f-combat.js';
import {BONUS} from './12h-bonus.js';
import {AWAY, MAPS} from './12j-away-daily-ascension.js';
import {OFFLINE, SKILLS} from './13-skills-offline.js';
import {render} from './14-ui-loop.js';
// M holds the drawing details of the shaft.
export const M = {
  px: 1,               // one art pixel, in screen units
  cell: 32,            // one block, in screen units (32 art pixels)
  minerSize: 26,       // the miner, in screen units (26 art pixels)
  rows: new Map(),     // line number -> its 6 block elements on the page
  world: $('world'),
  miner: $('miner'),
  sprite: new WeakMap(),   // block element -> the picture it shows (used to find the ground)
  lastCell: 0,
};

// A random number between 0 and 1 for block (r, c), always the same for that block in this save.
// "k" gives separate rolls for separate questions (its type, its picture...).
export function rand(r, c, k = 0){
  const x = Math.sin((r * CFG.cols + c) * 127.1 + k * 311.7 + S.seed) * 43758.5;
  return x - Math.floor(x);
}

// A block's tier: 0 = normal, 1 to 3 = the tougher ones. One roll from 0 to 1 decides: below
// tier1.chance is tier 1, the next tier2.chance after that is tier 2, then tier3.chance is tier 3,
// and the rest is normal. (Tier 1 comes first so older saves keep their tier 1 blocks.)
const TIERS = () => [CFG.tier1, CFG.tier2, CFG.tier3, CFG.tier4];   // (tier 4 = obsidian)
// A block's tier is settled the first time it's asked for (so it doesn't change once it's in the mine): a tier
// your Mining level hasn't unlocked yet (CFG.tierLevels) makes it a normal block.
export const tierCache = new Map();
export function tierOf(r, c){
  const key = r * 16 + c;
  if(tierCache.has(key)) return tierCache.get(key);
  const roll = rand(r, c, 2);
  let upTo = 0, tier = 0;
  for(const [i, t] of TIERS().entries()){
    upTo += t.chance;
    if(roll < upTo){ tier = i + 1; break; }
  }
  if(tier && SKILLS.level('mining') < (CFG.tierLevels[tier - 1] || 0)) tier = 0;
  if(tier && r < (TIERS()[tier - 1].minDepth || 0)) tier = 0;   // (obsidian: only deep down)
  tierCache.set(key, tier);
  if(tierCache.size > 4000) for(const k of tierCache.keys()){ if(k < (S.depth - 2) * 16) tierCache.delete(k); }   // (forget old lines)
  return tier;
}
const tierCfg = (r, c) => TIERS()[tierOf(r, c) - 1] || null;   // its settings, or null for normal

// How many hits block (r, c) takes when untouched.
export function maxHp(r, c){
  const tier = tierCfg(r, c), layer = r >= (S.layerTop ?? 0) ? S.layer || 1 : Math.max(1, (S.layer || 1) - 1);   // (rows above the layer's top: the last one)
  return Math.round((tier ? CFG.blockHp * tier.hpMult : CFG.blockHp) * CFG.realms.hpGrowth ** (layer - 1));
}

// Hits left on each block of an untouched line.
export const freshLine = r => Array.from({length: CFG.cols}, (_, c) => maxHp(r, c));

// Hits left on each block of line r right now.
function lineHp(r){
  if(r < S.depth) return Array(CFG.cols).fill(0);            // lines above are dug out
  if(r === S.depth && BOSS.active()) return freshLine(r);    // a boss line is solid all the way across (nobody falls past it)
  if(r === S.depth && S.line) return S.line;
  if(r === S.depth + 1 && S.below) return S.below;
  if(S.deeper?.[r]) return S.deeper[r];
  return freshLine(r);
}

// The columns on the line being dug that still have a block.
// (In a boss fight, not where its top has already crumbled under the normal blocks: everyone hits the boss itself.)
export const standingBlocks = () => {
  const all = (S.line || freshLine(S.depth)).map((h, c) => h > 0 ? c : -1).filter(c => c >= 0);
  if(!BOSS.active()) return all;
  const open = all.filter(c => !BOSS.covered(c));
  return open.length ? open : all;
};

// Which digging-frame set block c uses, from its neighbours: 'both', 'left', 'right' or 'none'.
// Only untouched neighbours count as solid, so a broken block's leftover edge disappears as soon as
// digging starts next to it.
function sides(hp, c, r){
  const solid = i => hp[i] >= maxHp(r, i);
  const left  = c === 0 || solid(c - 1);                     // the shaft wall counts as solid
  const right = c === CFG.cols - 1 || solid(c + 1);
  return left && right ? 'both' : left ? 'left' : right ? 'right' : 'none';
}

// Which pictures a block uses, by how far below the line being dug it is.
function picturesFor(r, c){
  let below = Math.max(0, r - S.depth);
  if(below > 0 && lineHp(r - 1)[c] <= 0) below = 0;          // the block right above it is gone (dug out, drilled or
                                                             // blown up): its top shows, so it gets the top picture
  const layer = CFG.layers.find(l => below <= l.to) || CFG.layers[CFG.layers.length - 1];
  return layer.sprites;
}

// Update how every block of line r looks.
export function paintLine(r){
  const hp = lineHp(r), blocks = M.rows.get(r);
  if(!blocks) return;                                        // that line isn't on the page
  blocks.forEach((el, c) => {
    const max = maxHp(r, c), mined = 1 - hp[c] / max;   // mined: 0 = untouched, 1 = gone
    // Choose the digging-frame set: edge columns always use their wall's set; a block being dug next to
    // another block being dug counts as on its own ('none'); otherwise its neighbours decide.
    const beingDug = i => hp[i] > 0 && hp[i] < maxHp(r, i);
    const alone = hp[c] > 0 && (beingDug(c - 1) || beingDug(c + 1));
    const set = c === 0 ? 'left' : c === CFG.cols - 1 ? 'right' : alone ? 'none' : sides(hp, c, r);
    const frames = CFG.mineTiles[set] || [];

    el.dataset.hp = hp[c];
    el.style.setProperty('--hp', hp[c] / max);
    el.classList.toggle('tier1', tierOf(r, c) === 1);
    el.classList.toggle('tier2', tierOf(r, c) === 2);
    el.classList.toggle('tier3', tierOf(r, c) === 3);
    el.classList.toggle('tier4', tierOf(r, c) === 4);           // (obsidian)
    el.classList.toggle('lava', LAYERRULE.lava(r, c));          // (a lava block: see LAYERRULE)
    setBar(el, r === S.depth ? mined : 0);                   // progress bars only on the line being dug

    if(mined > 0 && frames.length){
      // Part-dug or gone: show a digging frame. The last frame is for "gone"; the others are spread
      // over the hits in between.
      const n = frames.length;
      const i = hp[c] <= 0 || n === 1 ? n - 1 : Math.min(n - 2, Math.floor(mined * (n - 1)));
      setPicture(el, frames[i] || null, layerOfRow(r));
      el.classList.add('tiled');
      el.classList.toggle('gone', !frames[i]);
    } else {
      // Untouched: one of its layer's pictures, picked at random (but always the same one).
      const pictures = picturesFor(r, c);
      const picture = pictures.length ? pictures[Math.floor(rand(r, c, 1) * pictures.length)] : null;
      setPicture(el, picture, layerOfRow(r));
      el.classList.remove('tiled');
      el.classList.toggle('gone', hp[c] <= 0);
    }
  });
}

// Which layer line r is in (a line above the current layer's top still belongs to the one before).
export const layerOfRow = r => r >= (S.layerTop ?? 0) ? S.layer || 1 : Math.max(1, (S.layer || 1) - 1);

// ===== LAYER COLOURS (CFG.realms.colors) =====
// Each layer's blocks in its own colours: every block picture (and digging frame) recoloured once per layer, the
// first time it's needed. Until a picture has loaded, its plain colours show; then every block is repainted.
export const LAYERPICS = {
  made: new Map(),     // "layer|picture" → the recoloured picture
  imgs: new Map(),     // picture → its loaded Image
  get(picture, layer){
    const C = CFG.realms.colors[layer - 1];
    if(!picture || !C) return picture;
    const key = layer + '|' + picture;
    if(this.made.has(key)) return this.made.get(key);
    let img = this.imgs.get(picture);
    if(!img){ img = new Image(); img.src = picture; this.imgs.set(picture, img); img.decode().then(() => this.repaint()).catch(() => {}); }
    if(!img.complete || !img.naturalWidth) return picture;   // (not loaded yet)
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    for(let k = 0; k < p.length; k += 4){
      if(!p[k + 3]) continue;
      const [h, s, l] = rgbToHsl(p[k], p[k + 1], p[k + 2]);
      const [r, gr, b] = hslToRgb(C.hue == null ? h : C.hue / 360, Math.min(1, s * C.sat + (C.addSat || 0)), Math.min(1, l * C.light));
      p[k] = r; p[k + 1] = gr; p[k + 2] = b;
    }
    g.putImageData(d, 0, 0);
    const url = c.toDataURL();
    this.made.set(key, url);
    return url;
  },
  // (a picture just loaded: show the right colours on every block)
  repaint(){
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { for(const blocks of M.rows.values()) for(const el of blocks) if(el._pic) setPicture(el, el._pic, el._layer); }, 0);
  },
};

// A block's picture, only written when it changes (a block is painted again on every hit: rewriting the same
// long picture each time made the browser redo its styles for nothing).
// layer: which layer the block is in (its colours: see LAYERPICS).
function setPicture(el, picture, layer = 1){
  const shown = LAYERPICS.get(picture, layer);
  if(el._pic === picture && el._shown === shown) return;
  el._pic = picture; el._layer = layer; el._shown = shown;
  el.style.backgroundImage = shown ? `url(${shown})` : '';
  M.sprite.set(el, picture);                                 // (its shape: the same in every layer's colours)
}

// Put line r's 6 blocks on the page.
export function makeLine(r){
  const blocks = [];
  for(let c = 0; c < CFG.cols; c++){
    const el = make('div', 'blk', {}, M.world);
    el._fresh = true;                                        // (painted without bars: see setBar)
    blocks.push(el);
  }
  M.rows.set(r, blocks);
  paintLine(r);
  for(const el of blocks) delete el._fresh;
}

// Remove every block and character from the page (used after loading or wiping a save).
// Remove a block from the screen, with its progress bar.
export function removeBlock(el){
  if(el._bar){ BARS.filling.delete(el._bar); BARS.showing.delete(el._bar); el._bar.remove(); }
  el.remove();
}

export function resetShaft(){
  for(const blocks of M.rows.values()) blocks.forEach(removeBlock);
  M.rows.clear();
  WORKERS.reset();
  DRILLS.reset();
  for(const b of BOMBS.list) b.el.remove();                  // live bombs go too
  BOMBS.list = []; BOMBS.blasts = [];
  layout(true);
}

// ===== PROGRESS BARS =====
// A bar in the bottom half of a part-dug block. It starts full and empties one green segment at a
// time as the block is dug (like a health bar), and fades out when the block hasn't been hit for a moment.
export const BARS = {
  filling: new Set(),  // bars still catching up with their block's damage
  showing: new Set(),  // bars that are visible and counting down to fade out
  timer: 0,
  live: false,         // false while the game starts up, so blocks already gone in a save don't flash empty bars
  // Hide every bar at once (after starting up or catching up, which repaint the whole mine: no bar should show
  // until a block is actually hit), and keep broken blocks from showing their empty bar for a moment.
  quiet(){
    this.live = false;
    for(const bar of M.world.querySelectorAll('.pbar')){ bar.hidden = true; bar.classList.remove('broken'); }
    this.showing.clear(); this.filling.clear();
    clearTimeout(this.liveTimer); this.liveTimer = setTimeout(() => { this.live = true; }, 500);
  },
};

// The bar of block element el (made the first time it's needed).
function barFor(el){
  if(el._bar) return el._bar;
  const P = CFG.mineBar, bar = document.createElement('div'), fill = document.createElement('i');
  bar.className = 'pbar';
  bar.hidden = true;
  bar.style.backgroundImage = `url(${P.empty})`;
  fill.style.backgroundImage = `url(${P.full})`;
  bar.appendChild(fill);
  bar._el = el;        // its block
  M.world.appendChild(bar);
  bar._shown = CFG.mineBar.segments;    // segments drawn now (starts full)
  bar._target = CFG.mineBar.segments;   // segments it should show
  el._bar = bar;
  sizeBar(bar);
  return bar;
}

// Size and place a bar for the current art-pixel size.
export function sizeBar(bar){
  const P = CFG.mineBar, px = M.px, el = bar._el;
  Object.assign(bar.style, {
    width: P.width * px + 'px', height: P.height * px + 'px',
    left: parseFloat(el.style.left) + (32 - P.width) / 2 * px + 'px',   // centred on its block
    top: parseFloat(el.style.top) + (32 - P.height - P.raise) * px + 'px',   // a little above the block's bottom edge
  });
  bar.firstChild.style.backgroundSize = `${P.width * px}px 100%`;
  drawBar(bar);
}

// Show the right number of green segments.
function drawBar(bar){
  const P = CFG.mineBar, k = bar._shown;
  bar.firstChild.style.width = (k ? (P.first + P.pitch * k) * M.px : 0) + 'px';
}

// Tell block el's bar how far it is dug (0 to 1). Shown only while part-dug.
function setBar(el, fraction){
  if(fraction >= 1){
    // Just broken: show the bar emptying, give it a little shake, and let it fade out as usual.
    // Only once per block (el._broken). A block that broke while the game was starting up or catching up (or was
    // already gone when its line was put on the page) never gets one: it counts as done, so a later hit on its
    // line doesn't suddenly show empty bars on every gone block of the line.
    if(el._broken) return;
    el._broken = true;
    if(!BARS.live || el._fresh) return;
    const bar = barFor(el);
    for(const t of ['tier1', 'tier2', 'tier3', 'tier4']) bar.classList.toggle(t, el.classList.contains(t));
    bar.hidden = false;
    bar.classList.remove('idle', 'broken');
    void bar.offsetWidth;                                    // restart the shake animation
    bar.classList.add('broken');
    bar._idle = 0;
    bar._fraction = 1;
    bar._target = 0;                                         // empty
    BARS.showing.add(bar);
    if(bar._shown !== 0) BARS.filling.add(bar);
    return;
  }
  if(el._fresh) return;                                      // (a line just put on the page: no bar until it's hit)
  if(!(fraction > 0)){                                       // untouched: hide it (a broken one fades out by itself)
    if(el._bar && !el._broken){ el._bar.hidden = true; el._bar._shown = CFG.mineBar.segments; BARS.filling.delete(el._bar); BARS.showing.delete(el._bar); }
    return;
  }
  const bar = barFor(el);
  for(const t of ['tier1', 'tier2', 'tier3', 'tier4']) bar.classList.toggle(t, el.classList.contains(t));   // its colour follows the block's tier
  if(bar.hidden || bar._fraction !== fraction){              // the block was just hit: show the bar again
    bar.hidden = false;
    bar.classList.remove('idle');
    bar._idle = 0;
    BARS.showing.add(bar);
  }
  bar._fraction = fraction;
  bar._target = CFG.mineBar.segments - Math.round(fraction * CFG.mineBar.segments);   // what's left, not what's dug
  if(bar._target !== bar._shown) BARS.filling.add(bar);
}

// Called every frame: fade out bars that haven't been hit, and fill bars one segment at a time.
export function stepBars(dt){
  for(const bar of BARS.showing){
    bar._idle += dt;
    if(bar._idle >= CFG.mineBar.hideAfter){ bar.classList.add('idle'); BARS.showing.delete(bar); }
  }
  BARS.timer += dt;
  if(BARS.timer < CFG.mineBar.stepTime) return;
  BARS.timer = 0;
  for(const bar of BARS.filling){
    bar._shown += Math.sign(bar._target - bar._shown);
    drawBar(bar);
    if(bar._shown === bar._target) BARS.filling.delete(bar);
  }
}

// ===== ORES =====

// Does a roll give an ore at all?
const oreRoll = () => MAPS.oreAlways() || Math.random() < CFG.oreChance;   // (a golden vein or bonus layer: always)

// Which ore: each ore with "odds" gets that share; the one without odds (copper) gets the rest.
function oreType(){
  // Only ores your Mining level has unlocked; their shares are stretched to fill the whole chance.
  const level = SKILLS.level('mining'), open = CFG.ores.filter(ore => level >= (ore.level || 1) && S.depth >= (ore.minDepth || 0));
  const dive = MAPS.diveOre(open); if(dive) return dive;    // (a bonus layer: one of your best ores)
  const rest = 1 - CFG.ores.reduce((sum, ore) => sum + (ore.odds || 0), 0);   // copper's share
  const rich = LAYERRULE.rule().rich, share = ore => (ore.odds == null ? rest : ore.odds) * (ore.id === rich ? CFG.realms.richMult : 1);   // (the layer's rich ore: more of it)
  let r = Math.random() * open.reduce((sum, ore) => sum + share(ore), 0);
  for(const ore of open){ if(r < share(ore)) return ore; r -= share(ore); }
  return open[0];
}

// The ores from one roll: maybe one, then maybe more (each extra with extraOreChance).
export function rollOres(){
  const got = [];
  if(!oreRoll()) return got;
  got.push(oreType());
  while(got.length < CFG.maxOresPerBlock && Math.random() < CFG.extraOreChance) got.push(oreType());
  return got;
}

// What a hit on block (r, c) gives. Normal blocks roll for ore when they break. Tiered blocks roll
// on every hit, add their perHit ores on every hit, and add their bonus when they break.
// n coins, each copper, silver or gold (the more valuable, the rarer). Returns a list of coin settings.
export function rollCoins(n){
  const weight = coin => 1 / coin.value, total = CFG.coins.reduce((sum, coin) => sum + weight(coin), 0);
  const got = [];
  for(let i = 0; i < n; i++){
    let r = Math.random() * total;
    got.push(CFG.coins.find(coin => (r -= weight(coin)) < 0) || CFG.coins[0]);
  }
  return got;
}

// A gem from a broken block, or null: gemChance once Mining reaches gemLevel, then which one by their odds.
function rollGem(){
  if(SKILLS.level('mining') < CFG.gemLevel || Math.random() >= CFG.gemChance * BOOSTS.mult('luck') * (LAYERRULE.rule().gems || 1) * BONUS.mult('gems') * MAPS.gemMult()) return null;
  const here = LAYERRULE.index(), open = CFG.gems.filter(g => g.layer == null || g.layer === here);   // (layer gems: only in their layer)
  let r = Math.random() * open.reduce((sum, g) => sum + g.odds, 0);
  return (open.find(g => (r -= g.odds) < 0) || open[0]).id;
}

// WTRAITS.hitter: the Worker whose hit this is (their record), while it's being dealt (see WORKERS.step), or null:
// what their traits do with the blocks they break (see WTRAITS: counted, Golden touch, Greedy, Lucky).
export function blockDrops(r, c, hitsLeft, el){
  let gold = 0, extraOre = null; const HITTER = WTRAITS.hitter;
  if(hitsLeft === 0){
    BOMBS.roll(r, c);                                        // a very small chance of a bomb
    SLIMES.roll(r, c);                                       // and a small chance of a slime
    THREAT.add();                                            // (the threat meter fills: full = an enemy wave, see THREAT)
    SKILLS.add('mining', CFG.blockXp[tierOf(r, c)] || 1);    // Mining xp for breaking it
    tally('blocks'); LAYERRULE.broke(r, c); FINDS.broke(r, c, el);   // (counted for the goals; the layer's rule; geodes, fossils... see FINDS)
    if(HITTER){ WTRAITS.count(HITTER, 'blocks'); if(Math.random() < WTRAITS.effect(HITTER, 'ore')) extraOre = oreType().id; }   // (a Worker's: counted; a bonus ore?)
    const drop = CFG.coinDrops[tierOf(r, c)] || CFG.coinDrops[0];   // and maybe some coins
    if(MAPS.coinsAlways() || Math.random() < drop.chance) gold = rollCoins((drop.min + randomInt(drop.max - drop.min + 1)) * BOOSTS.mult('coins') * (LAYERRULE.rule().gold || 1) * BONUS.mult('coins') * AWAY.mult() * MAPS.coinMult());   // (Gold rush, the Core, lasting bonuses, Rested, a golden vein: more)
  }
  const gem = hitsLeft === 0 ? rollGem() : null;             // and, very rarely, a gem
  const luck = BOOSTS.mult('luck') * (HITTER ? WTRAITS.mult(HITTER, 'luck') : 1);   // (a Lucky strike boost, a Lucky Worker: all of these likelier)
  const chest = hitsLeft === 0 && Math.random() < CFG.chest.blockChance * luck;   // and, rarer still, a treasure chest
  const ticket = hitsLeft === 0 && (Math.random() < CFG.workerTicket.blockChance * luck ? 'workerTicket'   // or a worker ticket
    : Object.entries(CFG.workerTicket.tiers).find(([id, t]) => SKILLS.level('mining') >= t.level && Math.random() < t.blockChance * luck)?.[0]);   // (or, far rarer, a rare / epic / legendary one)
  const tier = tierCfg(r, c);
  if(!tier){ if(hitsLeft === 0) giveOres(el, gem || chest || ticket || extraOre ? {...(gem ? {[gem]: 1} : {}), ...(chest ? {chest: 1} : {}), ...(ticket ? {[ticket]: 1} : {}), ...(extraOre ? {[extraOre]: 1} : {})} : null, gold); return; }
  const extra = {...tier.perHit};                             // a copy, so the settings aren't changed
  if(gem) extra[gem] = (extra[gem] || 0) + 1;
  if(chest) extra.chest = 1;
  if(ticket) extra[ticket] = 1;
  if(extraOre) extra[extraOre] = (extra[extraOre] || 0) + 1;
  if(hitsLeft === 0) for(const [id, n] of Object.entries(tier.bonus || {})) extra[id] = (extra[id] || 0) + n;
  giveOres(el, extra, gold);
}

// Ores from a block: one picture per kind pops out of it in a little arc, bounces once on the ground, lies
// there a moment, then is collected: it fades out and the usual "+n" pop-up shows where it was. They're in
// the inventory straight away; this is only the show (and only while you watch the mine).
// An item's picture as a drop, at its own size: [picture, width, height] in art pixels. Your own item pictures
// (iconW: gems, fish, cherries...) first; otherwise an ore's small drop picture (9×10), or its drawn icon.
export const dropPic = it => it.iconW ? [it.icon, it.iconW, it.iconH] : it.img ? [it.img, 9, 10] : [it.icon, 11, 12];

export const ORE_FLY = {
  list: [],
  drop(el, counts){
    if(OFFLINE.quiet || !el || awayFromMine()) return;
    const box = el.getBoundingClientRect();
    let i = 0;
    for(const [ore, n] of counts){
      const [w, h] = this.size(ore);
      const img = make('img', 'orefly', {src: dropPic(ore)[0], alt: '', style: {width: w + 'px', height: h + 'px'}}, document.body);
      const x0 = box.left + box.width / 2 - w / 2, y0 = box.top + box.height / 2 - h / 2;
      const x1 = inShaftOnScreen(x0 + (Math.random() - 0.5) * box.width, w);   // lands on top of the ground near the block (inside the shaft)
      this.list.push({img, ore, n, w, h, t: -i++ * 0.06, x0, y0, x1, y1: COINS.floor(x1 + w / 2, h), x: x0, y: y0,
                      arc: box.height * (0.6 + Math.random() * 0.3)});
    }
  },
  step(dt){
    if(!this.list.length) return;
    if(awayFromMine()) return this.clear();
    const F = CFG.oreFly;
    for(const o of [...this.list]){
      const {w, h} = o;
      o.t += dt;
      const t = Math.max(0, o.t);
      if(t < F.fly + F.bounce + F.rest) o.y1 = COINS.floor(o.x1 + w / 2, h);   // (the ground may change)
      if(t < F.fly){                                         // popping out in an arc
        const p = t / F.fly;
        o.x = o.x0 + (o.x1 - o.x0) * p;
        o.y = o.y0 + (o.y1 - o.y0) * p - Math.sin(Math.PI * p) * o.arc;
      } else if(t < F.fly + F.bounce){                       // one small bounce
        if(!o.hit1){ o.hit1 = true; if(BOSS.watching()) buzz(CFG.vibration.buzz, 'drop'); }   // (a buzz as it hits the ground)
        o.x = o.x1; o.y = o.y1 - Math.sin(Math.PI * (t - F.fly) / F.bounce) * 3 * M.px;
      } else {
        if(!o.hit2){ o.hit2 = true; if(BOSS.watching()) buzz(CFG.vibration.buzz, 'drop'); }   // (and as it lands after the bounce)
        o.x = o.x1; o.y = o.y1;                              // lying on the ground, then collected
        if(t >= F.fly + F.bounce + F.rest){ this.collect(o); continue; }
      }
      const dpr = window.devicePixelRatio || 1;             // (on whole screen pixels, so its art pixels all stay the same size)
      setTransform(o.img, `translate(${Math.round(o.x * dpr) / dpr}px,${Math.round(o.y * dpr) / dpr}px)`);
    }
  },
  // Collected: the picture goes, and the "+n" pop-up (picture and amount) floats up from where it lay.
  // If a pop-up for the same ore is still showing close by (they'd overlap), it adds up in that one instead:
  // its number goes up and it starts its float again.
  pops: [],            // pop-ups showing: {el, label, ore, total, x, y, timer}
  // An item's picture size on screen: ore and gem pictures are 9×10, anything else (e.g. Obsidian) 11×12.
  size: ore => { const [, w, h] = dropPic(ore); return [w * M.px, h * M.px]; },
  collect(o){
    o.img.remove(); this.list.splice(this.list.indexOf(o), 1);
    const x = o.x + o.w / 2, y = o.y, near = 16 * M.px;    // (close enough to overlap: within 16 art pixels)
    const same = this.pops.find(p => p.ore === o.ore && Math.abs(p.x - x) < near && Math.abs(p.y - y) < near);
    if(same){
      same.total += o.n; same.label.textContent = '+' + same.total;
      same.el.style.animation = 'none'; void same.el.offsetWidth; same.el.style.animation = '';   // float again
      clearTimeout(same.timer); same.timer = setTimeout(() => this.unpop(same), 900);
      return;
    }
    if(fullArea()) return;                                   // (the mine's ore, with another area on screen)
    const pop = make('div', 'pop orepop');
    const img = make('img', '', {src: dropPic(o.ore)[0], alt: o.ore.name, style: {width: o.w + 'px', height: o.h + 'px'}});
    const label = make('span', '', {textContent: '+' + o.n});
    pop.append(img, label);
    pop.style.left = x + 'px';
    pop.style.top = y + 'px';
    document.body.appendChild(pop);
    // It mustn't touch another pop-up (of another ore): if it would, it goes just under that one (the
    // others are already floating up, away from it). Checked again until it's clear.
    const gap = 2 * M.px;
    for(let tries = 0; tries < 10; tries++){
      const mine = pop.getBoundingClientRect();
      const hit = this.pops.map(q => q.el.getBoundingClientRect()).find(r =>
        mine.left < r.right + gap && mine.right > r.left - gap && mine.top < r.bottom + gap && mine.bottom > r.top - gap);
      if(!hit) break;
      pop.style.top = parseFloat(pop.style.top) + (hit.bottom + gap - mine.top) + 'px';
    }
    const p = {el: pop, label, ore: o.ore, total: o.n, x, y};
    p.timer = setTimeout(() => this.unpop(p), 900);
    this.pops.push(p);
  },
  unpop(p){ p.el.remove(); this.pops = this.pops.filter(q => q !== p); },
  clear(){ for(const o of this.list) o.img.remove(); this.list = []; },
};

// Coins (copper, silver, gold) dropped by a broken block: they fly out of it in a little arc, bounce once on the floor, lie there
// for a moment, then glide up to the gold counter. The gold is yours straight away (S.gold), but the counter only
// counts each coin once it arrives (pending = gold still on its way).
export const COINS = {
  list: [], pending: 0,
  drop(el, coins){
    if(OFFLINE.quiet || !el || awayFromMine()) return;   // not watching the mine: no show
    const box = el.getBoundingClientRect(), size = 5 * M.px;
    for(const [i, coin] of coins.entries()){
      const share = coin.value;                              // what this coin adds to the counter
      const img = make('img', 'coinfly', {src: coin.img, alt: '', style: {width: size + 'px', height: size + 'px'}}, document.body);
      const x0 = box.left + box.width / 2 - size / 2, y0 = box.top + box.height / 2 - size / 2;
      const x1 = inShaftOnScreen(x0 + (Math.random() - 0.5) * box.width * 1.2, size), y1 = this.floor(x1, size);   // lands on top of the ground, inside the shaft
      this.list.push({img, share, t: -i * 0.05, x0, y0, x1, y1, x: x0, y: y0, arc: box.height * (0.8 + Math.random() * 0.4)});
      this.pending += share;
    }
  },
  // Where a coin at screen position x lands: on top of whatever is under it there (never inside a block).
  floor(x, size){
    const world = ONSCREEN.world();
    return world.top + groundUnder(x - world.left, size) - size;
  },
  step(dt){
    if(!this.list.length) return;
    if(awayFromMine()) return this.clear();   // left the mine: they count at once
    const goal = ONSCREEN.goldBox(), size = 5 * M.px;
    const gx = goal.left + 2 * M.px, gy = goal.top + goal.height / 2 - size / 2;   // the counter's left end
    for(const c of [...this.list]){
      c.t += dt;
      const t = Math.max(0, c.t);
      if(t < 1) c.y1 = this.floor(c.x1, size);               // (the ground may change: a block below breaks, the mine moves)
      if(t < 0.45){                                          // flying out in an arc
        const p = t / 0.45;
        c.x = c.x0 + (c.x1 - c.x0) * p;
        c.y = c.y0 + (c.y1 - c.y0) * p - Math.sin(Math.PI * p) * c.arc;
      } else if(t < 0.65){                                   // one small bounce
        c.x = c.x1; c.y = c.y1 - Math.sin(Math.PI * (t - 0.45) / 0.2) * 3 * M.px;
      } else if(t < 1){                                      // lying on the floor
        c.x = c.x1; c.y = c.y1;
      } else {                                               // gliding up to the counter (smooth start and stop)
        const p = Math.min(1, (t - 1) / 0.6), e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
        c.x = c.x1 + (gx - c.x1) * e; c.y = c.y1 + (gy - c.y1) * e;
        const touching = c.x + size > goal.left && c.x < goal.right && c.y + size > goal.top && c.y < goal.bottom;
        if(!c.touched && (touching || p >= 1)){               // it touches the counter: it counts now, the counter
          c.touched = true;                                  // gives a little shake, and the coin fades out
          this.pending -= c.share;
          const counter = $('gold').closest('.goldc');
          counter.classList.remove('shake'); void counter.offsetWidth; counter.classList.add('shake');
        }
        if(c.touched){
          c.fade = (c.fade || 0) + dt;
          c.img.style.opacity = Math.max(0, 1 - c.fade / 0.2);
          if(c.fade >= 0.2){ c.img.remove(); this.list.splice(this.list.indexOf(c), 1); continue; }
        }
      }
      setTransform(c.img, `translate(${Math.round(c.x)}px,${Math.round(c.y)}px)`);
    }
  },
  // Done at once (e.g. a wipe): every coin still on its way counts.
  clear(){ for(const c of this.list) c.img.remove(); this.list = []; this.pending = 0; },
};

// Make the phone vibrate (a number of milliseconds, or a pattern: buzz, pause, buzz ...), unless that kind is
// turned off in Settings ('tap' or 'drop'), the game isn't showing, or the phone can't.
export function buzz(pattern, kind){
  if((kind === 'tap' && S.noVibrate) || (kind === 'drop' && S.noDropVibrate) || document.hidden || !navigator.vibrate || navigator.userActivation?.hasBeenActive === false) return;   // (not before the first tap: the browser refuses)
  try{ navigator.vibrate(pattern); }catch(_){}
}

// ROCKS KNOCKED OUT OF BLOCKS (see CFG.chips). chipsOf(row, col) notes what the block looks like just before a
// hit (its picture can change or go when it breaks); chipsFly(look, x, y, last) then throws the little rocks out
// from x, y in the shaft (where the hitter stands): up and apart, then they fall away (BOSS.bits moves them).
// None when hitting a boss.
export function chipsOf(row, col){
  const el = M.rows.get(row)?.[col];
  return {el, pic: el?.style.backgroundImage || '', tier: el ? [...el.classList].find(c => /^tier\d$/.test(c)) || '' : '', boss: BOSS.active()};
}
export function chipsFly(look, x, y, last){
  if(OFFLINE.quiet || !BOSS.watching() || !look?.el) return;
  const C = CFG.chips, range = ([a, b]) => a + randomInt(b - a + 1), n = range(last ? C.last : C.hit);
  if(look.boss) return;                                      // (hitting a boss: no rocks; it only cracks as it loses health)
  const px = M.px, cell = M.cell;
  for(let i = 0; i < n; i++){
    const size = range(C.size), chip = document.createElement('div');
    chip.className = 'chip ' + look.tier;
    Object.assign(chip.style, {width: size * px + 'px', height: size * px + 'px', backgroundImage: look.pic,
      backgroundSize: `${cell}px ${cell}px`, backgroundColor: look.pic ? 'transparent' : '',   // (a random little piece of the
      backgroundPosition: `${-(6 + randomInt(20 - size)) * px}px ${-(6 + randomInt(20 - size)) * px}px`});           //  middle of the block's picture)
    M.world.appendChild(chip);
    const bit = {el: chip, x: x - size * px / 2, y: y - size * px, vx: (Math.random() - 0.5) * 150 * px, vy: -(70 + Math.random() * 90) * px};
    setTransform(chip, `translate(${snapPx(bit.x)}px,${snapPx(bit.y)}px)`);
    BOSS.bits.push(bit);
  }
}

// Roll for ores (plus any bonus), add them to the inventory along with any coins (gold = a list of coins, or 0),
// and show the pop-up over block el.
export function giveOres(el, bonus, gold = 0){
  const got = rollOres();
  if(bonus) for(const [id, n] of Object.entries(bonus)){
    const ore = itemOf(id);              // (an ore, or e.g. Obsidian or a gem)
    if(ore) for(let i = 0; i < n; i++) got.push(ore);
  }
  if(gold && gold.length){                                   // coins: their worth in gold, and they fly out and up to the counter
    S.gold += gold.reduce((sum, coin) => sum + coin.value, 0);
    COINS.drop(el, gold);
  }
  if(!got.length) return;

  const counts = new Map();                                  // ore -> how many of it this time
  for(const ore of got){
    gain(ore.id);
    counts.set(ore, (counts.get(ore) || 0) + 1);
  }

  ORE_FLY.drop(el, counts);                                  // each kind pops out, bounces, then shows its "+n"
  if(!OFFLINE.quiet) renderInventory();
}

// ===== HITTING BLOCKS =====

// The column of the standing block on the line being dug that is nearest to column c
// (a random one of the two when it's a tie), or -1 if the line is empty.
function nearestStanding(c){
  let best = -1, bestDistance = Infinity;
  for(const col of standingBlocks()){
    const distance = Math.abs(col - c) + Math.random() * 0.1;   // the tiny random part breaks ties
    if(distance < bestDistance){ best = col; bestDistance = distance; }
  }
  return best;
}

// A hit on block c of the line being dug, doing "damage" hits' worth (1 for workers and drills;
// more for the miner with Mining Power). Damage left over when the block breaks goes to the nearest
// block on the same line, and so on; if the whole line breaks, what's left goes on to the next line.
// Every block it reaches counts as hit once for ore drops. Returns false if there was no block there.
export function hit(c, damage = 1){
  if(BOSS.active()) return BOSS.damage(damage);              // a boss line: every hit goes to the boss
  if(ENCOUNTER.active) return false;                         // (an enemy encounter: no block breaks until it's over)
  if(!S.line) S.line = freshLine(S.depth);
  if(!(S.line[c] > 0)) return false;
  let left = damage, col = c;
  const line = S.line;                                       // (the line this hit started on)
  while(left > 0 && col >= 0){
    const dealt = Math.min(left, S.line[col]);
    S.line[col] -= dealt;
    left -= dealt;
    blockDrops(S.depth, col, S.line[col], OFFLINE.quiet ? null : M.rows.get(S.depth)?.[col]);
    // A block breaking can crack its neighbours (the crystal layer), and if that empties the line, the game has
    // already gone down a line. Then this hit stops here: what's left of it goes on to the new top line.
    if(S.line !== line){
      if(left > 0) hit(nearestStanding(c), left);
      return true;
    }
    if(left > 0) col = nearestStanding(col);                 // spill over to the nearest block
  }
  if(!OFFLINE.quiet){                                        // (offline progress skips all drawing)
    paintLine(S.depth);
    paintLine(S.depth + 1);                                  // a block below may now have its top exposed
  }
  if(S.line.every(h => h <= 0)){                             // the whole line is dug out: go down
    goDown();
    if(left > 0) hit(nearestStanding(c), left);              // damage still left: on to the new top line
  }
  return true;
}

// The line being dug is empty: go down a line (or more, if a bomb already emptied the next ones too).
export function goDown(){
  do {
    S.depth++;
    S.line = S.below;                                        // the next line keeps any damage it took
    S.below = S.deeper[S.depth + 1] || null;                 // and the one under it, if a bomb hit it
    delete S.deeper[S.depth + 1];
  } while(S.line && S.line.every(h => h <= 0) && !BOSS.active());   // (a boss line always stops it)
  if(BOSS.active()) S.line = freshLine(S.depth);             // (and it's whole, whatever was dug into it before)
  for(const r of Object.keys(S.deeper)) if(+r <= S.depth + 1) delete S.deeper[r];   // tidy up
  if(!OFFLINE.quiet){
    M.miner.classList.add('fall');
    layout();
    for(const r of M.rows.keys()) paintLine(r);              // every line moves up a layer
  }
}

// How much damage each of the miner's taps does: 1, plus Mining Power (can be a fraction, like 1⅓).
export function tapDamage(){
  const m = minerOf('power');
  return (1 + (m ? owned(m.id) * m.power.perLevel : 0)) * BOOSTS.mult('tap');   // (a Power taps boost: harder)
}
// The same as whole hits on a block: the fractions add up over the taps (1⅓: 1, 1, 2, 1, 1, 2 ...).
let tapCarry = 0;
export function blockDamage(){
  tapCarry += tapDamage() * Math.max(0.2, 1 + EQUIP.total('miner', 'power') / 100);   // (the miner's mining power: Level up tokens, gear, trophies, the collection book)
  const n = Math.floor(tapCarry + 1e-9);
  tapCarry -= n;
  return n;
}
export const showDamage = n => String(Math.round(n * 100) / 100);   // (1.33, not 1.3333333)

// One hit on block c of the line under the one being dug (when a drill's hits carry down).
export function hitBelow(c){
  if(BOSS.active()) return BOSS.damage(1);                   // (a drill's extra hits during a boss fight)
  const r = S.depth + 1;
  if(LAYER.busy || ENCOUNTER.active) return false;           // (the ground under the door stays whole; nor in an encounter)
  if(!S.below) S.below = freshLine(r);
  if(!(S.below[c] > 0)) return false;
  S.below[c]--;
  blockDrops(r, c, S.below[c], OFFLINE.quiet ? null : M.rows.get(r)?.[c]);
  if(!OFFLINE.quiet){ paintLine(r); paintLine(r + 1); }
  return true;
}

// When a drill lands, every block it hits flashes white for a moment (the block's own shape, as it looked
// just before the hit), the top block first and the one below it a moment later.
export const DRILL_FLASH = {
  // Copy the block now, before the hit changes (or removes) its picture.
  grab(r, c){
    const el = !OFFLINE.quiet && M.rows.get(r)?.[c];
    if(!el || el.classList.contains('gone')) return null;
    const copy = el.cloneNode(false);                        // same place, size and picture, no progress bar
    copy.classList.add('drillflash');
    return copy;
  },
  // Show the copies (the ones that were grabbed), each CFG.drillFlash.gap seconds after the one before.
  show(copies){
    copies.filter(Boolean).forEach((copy, i) => setTimeout(() => {
      M.world.appendChild(copy);
      setTimeout(() => copy.remove(), CFG.drillFlash.length * 1000);
    }, i * CFG.drillFlash.gap * 1000));
  },
};

// A tap: the miner hits its block, or picks a random one once its block is gone.
// auto = true when Auto mine does it: then it isn't counted as a tap and the phone doesn't buzz.
// col = the block to hit (Auto mine picks it before hopping); otherwise the miner's own block or a random one.
export function dig(auto, col){
  if(BOSS.lost || SLIMES.minerDown > 0 || LAYER.busy) return;
  if(ENCOUNTER.active){ if(!auto){ AUTO.wait = minerOf('auto').auto.waitAfterTap; buzz(8, 'tap'); } return ENCOUNTER.minerHit(); }   // (an encounter: at the slimes instead)   // going through a layer door, lost a boss fight (no digging until the tap that starts it over), or knocked out by a slime
  if(!S.line) S.line = freshLine(S.depth);
  const standing = standingBlocks();
  const keepGoing = !CFG.randomEveryTap && S.line[S.col] > 0 && standing.includes(S.col);   // (a boss: not a crumbled bit)
  if(col != null && S.line[col] > 0 && standing.includes(col)) S.col = col;
  else S.col = keepGoing ? S.col : standing[randomInt(standing.length)];
  if(!auto){ S.taps++; AUTO.wait = minerOf('auto').auto.waitAfterTap; }   // Auto mine holds off while you tap
  M.miner.classList.remove('fall');
  const hitRow = S.depth, hitCol = S.col, look = chipsOf(hitRow, hitCol);
  const power = look.boss ? tapDamage() * EQUIP.attack('miner') * EQUIP.crit('miner') : blockDamage();   // (a boss: × the miner's weapon, and maybe a critical hit)
  hit(S.col, power);
  if(look.boss) EQUIP.xp('miner', power);                  // (and Combat xp for it)
  chipsFly(look, MOVE.miner.x + M.minerSize / 2, MOVE.miner.y + MOVE.hop.y + M.minerSize,   // (rocks from under the miner;
           !look.boss && (S.depth !== hitRow || !(S.line?.[hitCol] > 0)));                         //  more if the block broke)
  MOVE.hop.shake = CFG.minerJump.shake;                      // a slight shake with every hit
  layout();
  if(!auto) buzz(8, 'tap');                                        // a tiny buzz on phones that allow it
  render();
}
