import {CFG, SPRITES} from './00-settings.js';
import {SAVE_VERSION, upgradeSave} from './00b-save-upgrades.js';
import {DEVMODE} from './00c-dev-mode.js';
import {COINS, ORE_FLY, maxHp, tierCache} from './02-mine.js';
import {WORKERS} from './05-mine-helpers.js';
import {ALL_UPGRADES, minerOf} from './06-upgrades-inventory-shop.js';
import {EQUIP} from './09-pond-tools-equipment.js';
import {CREW} from './12a-crew.js';
import {WTRAITS} from './12a2-traits.js';
import {STATS, TROPHIES} from './12f-combat.js';
import {ASC} from './12j-away-daily-ascension.js';
// $('name') finds the element with id="name" on the page.
export const $ = id => document.getElementById(id);

// Format a number for display: 1234 -> "1.23K", 2500000 -> "2.50M".
const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
export function fmt(n){
  if(!isFinite(n)) return '∞';
  if(n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toString();
  const e = Math.min(Math.floor(Math.log10(n) / 3), SUFFIXES.length - 1);
  const v = n / 1000 ** e;
  return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v)) + SUFFIXES[e];
}

// Change an element's text or html only when it's different: writing the same again still makes the browser
// throw away and rebuild what's inside (render() runs 10 times a second, so that adds up on phones).
export const setText = (el, t) => { t = String(t); if(el && el.textContent !== t) el.textContent = t; };
export const setHTML = (el, h) => { if(el && el.innerHTML !== h) el.innerHTML = h; };
// The same for things moved every frame: a new position or size is only written when it really changed (an
// unchanged write still makes the browser work its styles out again). Everything that moves a Worker, Drill,
// slime, coin or the miner goes through these, so what they remember stays right.
export const setTransform = (el, t) => { if(el._t !== t){ el._t = t; el.style.transform = t; } };
export const setSize = (el, w, h) => { if(el._w !== w || el._h !== h){ el._w = w; el._h = h; el.style.width = w + 'px'; el.style.height = h + 'px'; } };

// Format a whole amount of gold with commas: 2500 -> "2,500".
// (by hand: the built-in toLocaleString is slow on phones, and this runs many times a second)
export const money = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
// The spinning gold coin that goes after every gold amount (instead of a "g").
export const GOLD = () => `<img class="gcoin" alt="g" src="${SPRITES.coin}">`;
// The Worker picture, used instead of the word "worker(s)" (e.g. the Drill's price: "5" and this).
// The small worker picture; with a colour number: in that Worker's colour (see workerIcons).
export const WORKER = color => `<img class="wicon" alt="workers" src="${color > 0 && WICONS[color] || SPRITES.workerIcon}">`;
// The small worker picture in every worker colour: each colour of the body that differs from the blue one is
// swapped in the icon too (made once, at the start).
const WICONS = [];
export function workerIcons(){
  const load = src => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.src = src; });
  const pixels = im => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return {c, x, d: x.getImageData(0, 0, im.width, im.height)}; };
  const colors = CFG.workerSprite.colors;
  Promise.all([load(SPRITES.workerIcon), load(colors[0].stand), ...colors.map(k => load(k.stand))]).then(([icon, base, ...bodies]) => {
    const b = pixels(base).d.data;
    bodies.forEach((body, n) => {
      if(!n) return;
      const o = pixels(body).d.data, swap = new Map();
      for(let i = 0; i < b.length && i < o.length; i += 4) if(b[i + 3] && (b[i] !== o[i] || b[i + 1] !== o[i + 1] || b[i + 2] !== o[i + 2])) swap.set(b[i] + ',' + b[i + 1] + ',' + b[i + 2], [o[i], o[i + 1], o[i + 2]]);
      const p = pixels(icon), d = p.d.data;
      // (an icon colour the body doesn't have: the nearest body colour that changes, so all its blues follow)
      const keys = [...swap.keys()].map(k => k.split(',').map(Number));
      const near = (r, g, b) => keys.reduce((best, k) => { const dd = (k[0] - r) ** 2 + (k[1] - g) ** 2 + (k[2] - b) ** 2; return dd < best[0] ? [dd, k] : best; }, [Infinity, null]);
      for(let i = 0; i < d.length; i += 4){
        if(!d[i + 3]) continue;
        const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
        if(mx - mn < 40) continue;                              // (black, white and grey stay)
        let to = swap.get(d[i] + ',' + d[i + 1] + ',' + d[i + 2]);
        if(!to){ const [dd, k] = near(d[i], d[i + 1], d[i + 2]); if(k && dd < 9000) to = swap.get(k.join(',')).map((v, c) => Math.max(0, Math.min(255, v + d[i + c] - k[c]))); }
        if(to){ d[i] = to[0]; d[i + 1] = to[1]; d[i + 2] = to[2]; }
      }
      p.x.putImageData(p.d, 0, 0); WICONS[n] = p.c.toDataURL();
    });
  });
}

// Make text safe to put inside HTML (so a name can never break the page).
export const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));

// A random whole number from 0 up to (but not including) n.
export const randomInt = n => Math.floor(Math.random() * n);
// The day number (the same all day), and random numbers from a seed (the same seed, the same numbers):
// for the bounty board, the daily Dungeon floor and the forest's layout.
export const dayNumber = () => Math.floor(Date.now() / 86400000);
export const seededRng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// onNextFrame(fn) gives back a function that runs fn once on the next screen frame,
// however often it is called before then. The size watchers (ResizeObserver) use it:
// if a watcher changes sizes straight away, the browser complains with
// "ResizeObserver loop completed with undelivered notifications".
export function onNextFrame(fn){
  let waiting = false;
  return () => {
    if(waiting) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; fn(); });
  };
}

// Put the pictures that the CSS uses into its --img-... variables.
const CSS_PICTURES = {
  'drill': SPRITES.drill, 'depth-counter': SPRITES.depthCounter, 'gold-counter': SPRITES.goldCounter,
  'tab-upgrades': SPRITES.tabUpgrades, 'tab-inventory': SPRITES.tabInventory, 'tab-shop': SPRITES.tabShop, 'blank-card': SPRITES.blankCard,
  'menu-window': SPRITES.menuWindow, 'button-on': SPRITES.buttonOn, 'button-off': SPRITES.buttonOff,
  'inventory-window': SPRITES.inventoryWindow, 'sell': SPRITES.sellButton, 'sell-all': SPRITES.sellAllButton,
  'sheet-tl': SPRITES.sheetTL, 'sheet-tm': SPRITES.sheetTM, 'sheet-handle': SPRITES.sheetHandle, 'sheet-tr': SPRITES.sheetTR, 'sheet-body': SPRITES.sheetBody,
  'boss-bar': SPRITES.bossBarEmpty, 'boss-bar-fill': SPRITES.bossBarFill, 'side-tab': SPRITES.sideTab, 'side-panel': SPRITES.sidePanel, 'roll-window': SPRITES.rollWindow, 'grass-thick': SPRITES.grassThick,
};
// (the depth and gold counters' frames, in nine pieces each: see .depth and .goldc in the CSS)
for(const f of ['depth', 'gold']) for(let b = 0; b < 3; b++) for(let p = 0; p < 3; p++) CSS_PICTURES[`${f}-frame-${b}${p}`] = SPRITES[`${f}Frame${b}${p}`];
for(const [name, picture] of Object.entries(CSS_PICTURES))
  document.documentElement.style.setProperty('--img-' + name, `url(${picture})`);

// Make --img-tab-upgrades-red (and the same for the side menu's tab and its button picture): the sprite with
// only its (near-)black pixels kept, turned red. The red pulse on them uses it (see the CSS).
for(const [name, src] of [['tab-upgrades-red', SPRITES.tabUpgrades], ['side-tab-red', SPRITES.sideTab], ['equip-button-red', SPRITES.equipButton]]){
  const img = new Image();
  img.onload = () => {
    try{
      const canvas = document.createElement('canvas');
      canvas.width = img.width; canvas.height = img.height;
      const g = canvas.getContext('2d');
      g.drawImage(img, 0, 0);
      const data = g.getImageData(0, 0, img.width, img.height), p = data.data;   // 4 numbers per pixel: red, green, blue, alpha
      for(let i = 0; i < p.length; i += 4){
        const black = p[i + 3] > 0 && Math.max(p[i], p[i + 1], p[i + 2]) < 30;
        if(black){ p[i] = 220; p[i + 1] = 30; p[i + 2] = 30; } else p[i + 3] = 0;   // black -> red, the rest see-through
      }
      g.putImageData(data, 0, 0);
      document.documentElement.style.setProperty('--img-' + name, `url(${canvas.toDataURL()})`);
    }catch(_){}
  };
  img.src = src;
}

// ===== MOTION: something sliding or growing on screen =====
// While the bottom menu or the side panel slides, or a window grows open or shrinks, the page changes every frame.
// Work that measures the whole page (the pixel snap, see PIXSNAP) waits until it's done instead of running mid-way,
// which made the slide stutter. hold(ms): something is moving for that long from now.
export const MOTION = {
  until: 0,
  hold(ms){ this.until = Math.max(this.until, performance.now() + ms); },
  busy(){ return performance.now() < this.until; },
};

// ===== THE GAME STATE (S) =====
// Everything that changes while you play, and everything that gets saved.

// A brand-new game.
export const freshState = () => ({
  depth: 0,            // the line being dug
  col: 2,              // the column the miner is working on
  line: null,          // hits left on each block of the line being dug (null = untouched)
  below: null,         // hits left on the line under it (drill hits can carry down into it)
  deeper: {},          // hits left on lines further down that a bomb has already blasted, by line number
  miners: {},          // how many of each miner you own, e.g. {worker: 3}
  speedUps: {},        // level of each miner's Upgrade button, e.g. {drill: 3}
  bought: {},          // how many of each miner you have ever bought; gold prices grow with this,
                       // so spending Workers on a Drill doesn't make Workers cheap again
  inv: {},             // ores you own, e.g. {copper: 12}
  gold: 0,
  shop: {},            // shop items bought, e.g. {furnace: 1}
  taps: 0,             // for the stats
  started: Date.now(), // for the stats
  lastSeen: Date.now(),// when the game was last running (for offline progress)
  smelts: [],          // smelts running in the Furnace: {id, slot, start, end, repeat ...} (times in milliseconds; see makeCrafter)
  cooks: [],           // the same for Cooking (times on cookClock, which only runs while the fire burns)
  smiths: [],          // the same for the Anvil
  crafts: [],          // the same for Crafting
  rod: null,           // the fishing rod in use (e.g. 'ironRod'), or null for none
  bit: null,           // the drill bit the Drills use (e.g. 'ironBit'), or null for none
  bitWear: {},         // Drill passes used up of each kind of bit (of the one being used now), e.g. {ironBit: 37}
  cookFuel: 0,         // seconds of fire left in Cooking
  cookClock: Date.now(),// Cooking's own clock (milliseconds): it only moves on while the fire burns
  cookLast: Date.now(), // when Cooking's clock was last moved on (real time)
  seed: Math.random() * 1e4,   // makes this save's mine different from other saves'
  hasSurfaceShop: true,
  saveVersion: SAVE_VERSION,   // the save upgrades it has had (see SAVE_UPGRADES): a new game is up to date
  xp: {},              // xp collected in each activity, e.g. {mining: 120} (the level is worked out from it)        // saves without this are from before Surface was sold separately (see load)
});
export let S = freshState();
// A whole new state (a new game, an ascension): other files can't overwrite S themselves.
export function setState(state){ S = state; }

// How many of a miner you own. (Workers: how many have that job in the roster, see ROSTER.)
export const ROSTER_JOBS = {worker: 'mine', woodWorker: 'forest', bench: 'bench'};
export const owned = id => ROSTER_JOBS[id] ? ROSTER.list(ROSTER_JOBS[id]).length : S.miners[id] || 0;

// A Worker's face (which of CFG.workerSprite.faces: their eyes and mouth): picked at random the first time it's
// needed, then kept in their record for good. Not a Worker (no record): the first face.
// The full-screen play area showing (the pond, the Farm, the Base, the Bench), or null: the mine (with its windows).
// Only it shows its numbers, popups and notes: another area's (the mine's boss fight going on underneath, say)
// don't appear over it.
export const fullArea = () => document.querySelector('.stage > .forest:not([hidden])');
export const areaKey = () => fullArea()?.id || 'mine';

export const faceOf = rec => {
  const n = CFG.workerSprite.faces.length;
  if(!rec?.id) return 0;
  if(!(rec.face >= 0 && rec.face < n)) rec.face = randomInt(n);
  return rec.face;
};

// ===== THE ROSTER: every Worker =====
// Each Worker is one record in S.workers, in the order they joined:
//   {id, job, name, look, perks, traits, up, role, equip, hp, injured, axe}
//   id       their own number, for good: anything that needs to remember a Worker (a station, the Base, an
//            a Drill) keeps this, so nothing has to be renumbered when someone leaves
//   job      where they are: 'mine', 'forest' or 'bench'
//   name, look (their colour), perks (rarity and buffs from a ticket, or null), traits ({born, earned, offer, passed}: see WTRAITS), done (what they've done, counted: see WTRAITS.count), rested (Well rested until), up (upgrade level), role (see
//   ROLES), equip (gear worn, by slot), hp (health left, null = full), injured (when their rest is over, 0 = not
//   injured), axe (a forest Worker's axe)
// Most of the game asks for "mine Worker number 3": that's the 3rd Worker whose job is 'mine' (CREW.at), worked out
// fresh each time from the roster.
export const ROSTER = {
  src: null, lists: new Map(), ids: new Map(),
  all(){ return S.workers || []; },
  // (the lists by job and the records by id are kept until something changes, or another save is loaded)
  fresh(){ if(this.src !== S.workers){ this.src = S.workers; this.lists.clear(); this.ids.clear(); } },
  list(job){
    this.fresh();
    let l = this.lists.get(job);
    if(!l){ l = this.all().filter(w => w.job === job); this.lists.set(job, l); }
    return l;
  },
  byId(id){
    this.fresh();
    if(!this.ids.size) for(const w of this.all()) this.ids.set(w.id, w);
    return this.ids.get(id) || null;
  },
  // Something about who's where changed: everything worked out from the roster is worked out again.
  touch(){ this.lists.clear(); this.ids.clear(); CREW.memo.clear(); WORKERS.colorKey = null; EQUIP.memo?.clear?.(); },
  // A new Worker, last in the roster. rec: what they come with (look, perks, up, role, equip, name...).
  make(job, rec = {}){
    const w = {up: 0, perks: null, role: 'miner', equip: {}, hp: null, injured: 0, ...rec, id: (S.nextWorker = (S.nextWorker || 0) + 1), job};
    w.look ??= randomInt(CFG.workerSprite.colors.length);
    w.traits ??= WTRAITS.roll(w.perks?.rarity);       // (their born trait: see WTRAITS; legendary: maybe a rare one)
    w.name ||= this.freshName();
    (S.workers ||= []).push(w);
    this.touch();
    return w;
  },
  // A name nobody has yet (if there's one left).
  freshName(){
    const used = new Set(this.all().map(w => w.name)), N = CFG.crew.names.map(n => n.replace('Zoë', 'Zoe'));   // (the font has no ë)
    const free = N.filter(n => !used.has(n)), pool = free.length ? free : N;
    return pool[randomInt(pool.length)];
  },
  // Saves from before the roster: a mine Worker's things were in lists by their number (S.workerUp, workerPerks,
  // workerLook, workerRole, equip.workers, injured, hurt.w, workerNames), forest and bench Workers in S.crew, and
  // the jobs kept "area:number". Each Worker becomes one record, and the jobs remember them by id.
  migrate(){
    if(S.rosterV >= 1 && Array.isArray(S.workers)) return;
    const W = S.workers = [], names = S.workerNames || {}, at = {}, colours = CFG.workerSprite.colors.length;
    const next = () => (S.nextWorker = (S.nextWorker || 0) + 1);
    const count = {mine: S.miners?.worker || 0, forest: S.miners?.woodWorker || 0, bench: S.miners?.bench || 0};
    for(let i = 0; i < count.mine; i++){
      const gear = Array.isArray(S.equip?.workers) ? S.equip.workers[i] : S.equip?.workers;   // (older: one set for all)
      const w = {id: next(), job: 'mine', name: names.mine?.[i] || null, look: S.workerLook?.[i] ?? randomInt(colours), perks: S.workerPerks?.[i] || null,
                 up: S.workerUp?.[i] || 0, role: S.workerRole?.[i] || 'miner', equip: {...(gear || {})}, hp: S.hurt?.w?.[i] ?? null, injured: S.injured?.[i] || 0};
      W.push(w); at['mine:' + i] = w.id;
    }
    for(const area of ['forest', 'bench']) for(let i = 0; i < count[area]; i++){
      const w = {up: 0, perks: null, role: 'miner', equip: {}, hp: null, injured: 0, ...(S.crew?.[area]?.[i] || {}), id: next(), job: area, name: names[area]?.[i] || null};
      w.look ??= randomInt(colours); W.push(w); at[area + ':' + i] = w.id;
    }
    for(const w of W){ if(w.name === 'Zoë') w.name = 'Zoe'; }
    for(const w of W) w.name ||= this.freshName();
    // The jobs: by id now.
    for(const [st, k] of Object.entries(S.operators || {})){ if(at[k]) S.operators[st] = at[k]; else delete S.operators[st]; }
    if(S.base?.builders) S.base.builders = S.base.builders.map(k => at[k]).filter(Boolean);
    if(S.riders) S.riders = S.riders.map(i => i == null ? null : at['mine:' + i] ?? null);
    // The old lists are gone.
    for(const k of ['workerUp', 'workerPerks', 'workerLook', 'workerRole', 'injured', 'workerNames', 'crew']) delete S[k];
    if(S.hurt) delete S.hurt.w;
    if(S.equip) delete S.equip.workers;
    if(S.miners){ delete S.miners.worker; delete S.miners.woodWorker; delete S.miners.bench; }
    S.rosterV = 1;
    this.src = null;
  },
};

// ===== SAVING AND LOADING =====
// The game is saved in the browser's storage on this device.

export function save(){
  if(DEVMODE.leaving) return;                                // (the Dev tools are switching save slots: the page is reloading)
  S.lastSeen = Date.now();
  try{ localStorage.setItem(CFG.saveKey, JSON.stringify(S)); }catch(_){}   // storage can be unavailable: then just skip
}

// Put n of an item in the inventory. A stack holds at most CFG.invCap; anything over that is lost.
// (It's counted for the goals, and goes in the collection book: see GOALS and COLLECTION.)
export function gain(id, n = 1){
  if(n > 0 && !(S.inv[id] > 0)) (S.invNew ||= {})[id] = 1;   // (something you didn't have: new, a dot in the Inventory)
  S.inv[id] = Math.min(CFG.invCap, (S.inv[id] || 0) + n);
  if(n > 0){ tally('item:' + id, n); (S.found ||= {})[id] = 1; }
}
// An old save with ticket shards (there are none any more): every 10 become a worker ticket (rounded up), and orders
// and bounties still on offer that give shards give tickets instead (big handfuls: the rarer ticket they stood for).
function oldShards(){
  const per = CFG.workerTicket.oldShards, big = {400: 'rareTicket', 1500: 'epicTicket', 6000: 'legendaryTicket'};
  const asTickets = n => big[n] ? [big[n], 1] : big[n / 2] ? [big[n / 2], 2] : ['workerTicket', Math.max(1, Math.ceil(n / per))];
  if(S.inv.ticketShard){ gain('workerTicket', Math.ceil(S.inv.ticketShard / per)); delete S.inv.ticketShard; }
  for(const o of S.orders?.all?.slots || []) for(const r of o?.rewards || []) if(r.id === 'ticketShard') [r.id, r.n] = asTickets(r.n);
  for(const b of S.bounties?.list || []) if(b.get?.ticketShard != null){
    const v = b.get.ticketShard, [id] = asTickets(Array.isArray(v) ? v[0] : v);
    b.get[id] = Array.isArray(v) ? v.map(x => asTickets(x)[1]) : asTickets(v)[1]; delete b.get.ticketShard; }
  for(const g of S.goals || []) if(g.reward?.shards){ g.reward.tickets = 1; delete g.reward.shards; }
}
// Count something done, for the goals: S.tally = {what: how many, ever}.
export const TALLY_HOOKS = [];   // (also told about everything counted: e.g. the raid horn, see RAID)
export function tally(what, n = 1){ const T = S.tally ||= {}; T[what] = (T[what] || 0) + n; for(const f of TALLY_HOOKS) f(what, n); }

$('version').textContent = `Version ${CFG.version}${CFG.stage ? ` (${CFG.stage})` : ''}`;

export function load(){
  COINS.clear(); ORE_FLY.clear();                            // (coins and ores still flying belong to the old game)
  tierCache.clear();
  let saved = {};
  try{
    let text = localStorage.getItem(CFG.saveKey);
    if(!text) for(const oldKey of CFG.oldSaveKeys){                // no save yet? look under the old names
      text = localStorage.getItem(oldKey);
      if(text){ localStorage.setItem(CFG.saveKey, text); localStorage.removeItem(oldKey); break; }
    }
    if(text){
      saved = JSON.parse(text);
      S = Object.assign(freshState(), saved);                      // missing fields get their default values
      S.saveVersion = saved.saveVersion || 0;                      // (a save from before save versions: none yet)
    }
  }catch(_){}
  upgradeSave('read', saved);                                // (see SAVE_UPGRADES)
  // Saves from before the five stats: old buffs and proficiencies become them. Then saves from before the roster:
  // every Worker becomes one record (see ROSTER). (First, so everything after this counts Workers right.)
  STATS.migrate(); ROSTER.migrate(); WTRAITS.migrate(); oldShards(); ASC.arrive(); ASC.intro();   // (WTRAITS: a trait for Workers from before traits)
  // Saves from before "bought" existed: count what was owned plus what was spent on other miners
  // (Drills used to cost 10 Workers each), so prices carry on from where they would have been.
  for(const m of CFG.miners) if(m.base && S.bought[m.id] == null) S.bought[m.id] = owned(m.id) + (m.id === 'worker' ? owned('drill') * 10 : 0);
  // Upgrade-button levels on a miner that no longer has one (the button briefly sat on the Worker):
  // give the gold back, priced like the Drill's button.
  const refundAs = minerOf('speedUp')?.speedUp;
  for(const [id, level] of Object.entries(S.speedUps)){
    if(minerOf(id)?.speedUp) continue;
    if(refundAs) for(let i = 0; i < level; i++) S.gold += Math.ceil(refundAs.base * refundAs.growth ** i - 1e-9);
    delete S.speedUps[id];
  }
  upgradeSave('workers', saved);                             // (see SAVE_UPGRADES)
  // Keep old saves valid if settings changed since they were made.
  for(const m of ALL_UPGRADES()) if(m.max && owned(m.id) > m.max) S.miners[m.id] = m.max;   // (e.g. forest Workers: 5 at most)
  S.gold = Math.floor(S.gold || 0);
  for(const id in S.inv) S.inv[id] = Math.min(S.inv[id], CFG.invCap);   // (no stack above the cap)
  if(Array.isArray(S.line))  S.line  = S.line.map((h, c) => Math.min(h, maxHp(S.depth, c)));
  if(Array.isArray(S.below)) S.below = S.below.map((h, c) => Math.min(h, maxHp(S.depth + 1, c)));
  TROPHIES.init();                                           // (bosses beaten before trophies: theirs)
  ROSTER.touch();
  upgradeSave('ready', saved);                               // (see SAVE_UPGRADES)
}

// ===== THE MINE: BLOCKS =====
// Every block's type and picture comes from its position plus the save's seed, so the mine is
// endless, random, and exactly the same every time you load the same save.

// Colours: red, green, blue (0-255) to hue, saturation, lightness (0-1) and back (for recoloured pictures).
export function rgbToHsl(r, g, b){
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if(max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
export function hslToRgb(h, s, l){
  const f = (p, q, t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)].map(v => Math.round(v * 255));
}
