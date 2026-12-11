export const SPRITES = window.SPRITES;   // all pictures, by name (defined in the DATA part at the bottom)
// A piece of one of your sprite sheets (SPRITES[name]: from x, y, w × h) as a canvas. It has its size at once;
// the picture is drawn in as soon as the sheet has loaded (spriteReady says whether it has).
const SHEETS = new Map();
function sheetImg(name){ let i = SHEETS.get(name); if(!i){ i = new Image(); i.src = SPRITES[name]; SHEETS.set(name, i); } return i; }
export function spriteReady(name){ const i = sheetImg(name); return i.complete && i.naturalWidth > 0; }
export function spriteCut(name, x, y, w, h){
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const img = sheetImg(name), draw = () => c.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h);
  if(spriteReady(name)) draw(); else img.addEventListener('load', draw);
  return c;
}
// A sprite's size in art pixels, read straight from its PNG header (so it's known at once, before it has loaded):
// {iconW, iconH}, for an item that uses one of your sprites as its picture.
export function spriteSize(name){
  const b = atob(SPRITES[name].split(',')[1].slice(0, 32)), n = i => (b.charCodeAt(i) << 24 | b.charCodeAt(i + 1) << 16 | b.charCodeAt(i + 2) << 8 | b.charCodeAt(i + 3)) >>> 0;
  return {iconW: n(16), iconH: n(20)};
}

// ===== SETTINGS (CFG) =====
// The numbers and lists that make up the game. Change these to tune it.
export const CFG = {
  version: '0.5',    // the game's version, shown at the bottom of Settings (raise it with each build you hand out)
  // ---- Boss blocks ----
  // Every "every" lines (from startDepth down) the whole line is one boss. Everything that digs (your taps,
  // Auto mine, Workers, Drills, and anything added later, since it all goes through hit()) damages it instead.
  // It's a damage check: break it within the time limit, or it recovers to full and the timer starts over.
  // Boss number n (1 at startDepth, 2 at the next ...): hp × hpGrowth^(n-1) health, time + timeGrowth × (n-1) seconds.
  // It fights back: an attack every attackEvery seconds (shortening by attackSpeedUp per boss, to attackEveryMin),
  // shown warn seconds ahead: a slam (a bar of blocks punching up from behind it in one column), falling rocks,
  // or a wave (its top blocks smashing up one column after another; anyone in the air dodges it). Damage × damageGrowth^(n-1), less each one's defence (their equipment, see CFG.equipment).
  // Workers that drop to 0 are knocked out for koSeconds; if the miner drops to 0, the fight is lost (see lose:
  // everyone falls away, then a tap starts it over). Everyone eats cooked food from the inventory by themselves when below eatBelow
  // of their health (heal = health per food). Drills can't be hurt.
  boss: {
    every: 100, startDepth: 100,        // (bosses at 100, 200, 300 ...)
    hp: 250, hpGrowth: 1.22, time: 60, timeGrowth: 4,
    minerHp: 10, workerHp: 5,
    attackEvery: 4, attackSpeedUp: 0.15, attackEveryMin: 1.6, warn: 1,
    damage: {slam: 3, rocks: 2, wave: 1}, damageGrowth: 1.15,
    koSeconds: 30, eatBelow: 0.5,
    heal: {cookedFish: 3, cookedMeat: 5, omelette: 7},
    bombDamage: 20,                     // a bomb going off during a fight
    // Losing (out of time, or the miner knocked out): everyone falls away in lostFall seconds, the view pans
    // lostPan lines up in lostPanTime seconds, and a tap after lostTapAfter seconds starts the fight over.
    lostFall: 1.2, lostPan: 15, lostPanTime: 2.5, lostTapAfter: 1,
    rockFall: 0.45,                     // seconds a falling rock takes to come down
    punchBlocks: 4,
    warnAhead: 10,                      // this many lines before a boss: a "Boss approaching, gear up!" note
    workerHitEvery: 5,                  // in a boss fight each Worker hits once every this many seconds
    autoFaster: 2,                      // and Auto mine digs this many times as fast
    nudge: 2, nudgeTime: 140,           // when hit, the boss dips this many art pixels and back, in this many ms
    knockback: 8, knockbackTime: 300,
    barSeconds: 1.5,                    // a health bar shows this long after someone's hurt
    launch: {slam: [40, 14], wave: [18, 8]},   // a slam / a wave throws whoever it hits up into the air: [how high, how far sideways] in art pixels   // whoever it hits is pushed this many art pixels away (and back), in this many ms                     // the slam: how tall the bar of blocks punching up is
    waveStep: 0.09,                     // the wave: seconds between one column's block coming up and the next
    bitGravity: 500,                    // how fast the small broken-off rocks fall (art pixels a second, each second)
    // Its pictures: the block (6 blocks wide, 2 high: it covers its line and the one under it), and its face
    // (normal, and while an attack is coming), drawn faceTop art pixels from the top, in the middle.
    // faceApproach: before the fight, while the boss line is showAhead lines away or closer, fading in a step with
    // every line you dig closer (faint far away, solid right above it). faceSizes: each one's size in art pixels.
    block: SPRITES.bossBlock, face: SPRITES.bossFace, faceAttack: SPRITES.bossFaceAttack, faceApproach: SPRITES.bossFaceApproach,
    faceSizes: {face: [75, 33], faceAttack: [73, 54], faceApproach: [60, 33]}, faceTop: 6, punch: SPRITES.bossPunch,   // punch = one attack block (in the boss's colours)
    showAhead: 20,                      // the block shows (with its approaching face) once its line is this many lines away or closer
    // Breaking it: gold (× growth per boss), ore of the best kind you can mine, a gem, and Mining xp.
    reward: {gold: 500, ore: 40, xp: 150, growth: 1.3},
  },

  // ---- Inventory ----
  invCap: 999999,                                   // the most of one item the inventory holds (a full stack)
  // Ores popping out of a mined block (seconds): flying out, the small bounce, lying there before collected.
  oreFly: {fly: 0.4, bounce: 0.2, rest: 0.25},
  // ---- Saving ----
  saveKey: 'knoflook-idle-v1',          // the name the save is stored under on this device
  oldSaveKeys: ['crystal-idle-v1'],     // earlier save names; a save found under one of these is moved over

  // ---- The shaft ----
  cols: 6,                              // blocks per line
  viewY: 0.5,                           // where the line being dug sits on screen: 0 = top, 0.5 = middle, 1 = bottom
  // Coming back to the game: the view starts higher up the shaft, with the line being dug just out of sight
  // below and extraLines more lines above that. Once the Welcome back window is closed (or after panWait
  // seconds if there's none) it pans smoothly down to the line being dug, in panTime seconds.
  returnView: {extraLines: 6, panTime: 2, panWait: 1},
  blockHp: 5,                           // taps needed to break a normal block
  randomEveryTap: false,                // false: finish a block, then pick a random next one. true: a random block every tap
  depthShift: 16,                       // how far (art pixels) the depth number sits left of the centre of its bar

  // Block pictures by depth. "to" = the last line this layer covers, counted down from the line
  // being dug (0). Each block picks one of its layer's pictures at random.
  layers: [
    {to: 0,        sprites: SPRITES.blocksTop},      // the line being dug (and any block whose top is exposed)
    {to: 2,        sprites: SPRITES.blocksUnder},    // 1–2 lines down
    {to: 5,        sprites: SPRITES.blocksDeep},     // 3–5 lines down
    {to: Infinity, sprites: SPRITES.blocksDeepest},  // 6 and more lines down
  ],

  // Digging frames, from the first hit to fully dug out. Which set is used depends on which
  // neighbours of the block are still untouched (the shaft wall counts as untouched).
  // The last frame of a set stays after the block breaks; "null" means nothing stays.
  mineTiles: {
    both:  SPRITES.digBoth,               // untouched blocks on both sides
    left:  SPRITES.digLeft,               // only the left side untouched (always used by the far-left column)
    right: SPRITES.digRight,              // only the right side untouched (always used by the far-right column)
    none:  [...SPRITES.digNone, null],    // nothing untouched beside it
  },

  // The rare tougher blocks. They take hpMult times the taps (of blockHp), every tap can drop ore,
  // every tap also gives its "perHit" ores, and breaking one gives its "bonus" ores.
  // chance = how many in every 1 (0.10 = 10 in 100).
  tier1: {chance: 0.10, hpMult: 2, bonus: {coal: 10}},          // (bonuses give coal, not copper, so coal stays the most common)
  tier2: {chance: 0.08, hpMult: 3, bonus: {coal: 10, copper: 5, tin: 5, iron: 5}},
  tier3: {chance: 0.05, hpMult: 5, perHit: {coal: 1}, bonus: {coal: 20, copper: 10, tin: 10, iron: 5}},   // 25 taps
  // Obsidian: a dark, tough block found only from minDepth down (any Mining level). Breaking one gives Obsidian.
  tier4: {chance: 0.06, hpMult: 8, minDepth: 1000, bonus: {obsidian: 1}},   // 40 taps

  // ---- Bombs ----
  // Any block that breaks has "chance" of dropping a bomb (blocks blown up by a bomb don't). It hops up,
  // lands, and goes off after fuse seconds: the blast starts on the block under the broken one and
  // clears the next two lines down, block by block outwards from there (one every waveStep seconds).
  bomb: {chance: 0.01, fuse: 2, waveStep: 0.06, hop: 14, gravity: 500,
         // Its pictures (12×12): frames[0] is the normal one. Once it lands it pulses over and over: frames 1–4,
         // then the last one fades back into the normal picture (pulseFade steps), which it rests on for
         // pulseRest steps. pulseStart steps a second at first, speeding up faster and faster (each moment by the
         // same share) to pulseEnd right before it goes off: slow pulses at first, quick flashes at the end.
         frames: SPRITES.bombFrames, pulseStart: 5, pulseEnd: 60, pulseFade: 1.5, pulseRest: 2,
         // Falling: when it lands it bounces back up with this share of its speed, unless it was slower than
         // minBounce (art pixels a second): then it just rests.
         bounce: 0.35, minBounce: 40},

  // ---- Background behind the blocks ----
  // Your 3 tiles, picked at random per tile. It scrolls slower than the blocks ("parallax"),
  // which makes it look further away. It is darkened by laying see-through black over it:
  // darkness 0 = the sprite as drawn, 1 = black.
  background: {
    tiles: [SPRITES.background1, SPRITES.background2, SPRITES.background3],
    parallax: 0.5,          // 0.5 = moves half as fast as the blocks
    darkness: 0.55,         // at the start
    darkerEvery: 100,       // depth levels...
    darkerBy: 0.05,         // ...per extra step of darkness
    maxDarkness: 0.9,       // never darker than this
  },

  // ---- Progress bar on a part-dug block (28×11 pixel art) ----
  // The full picture is revealed one green segment at a time: segment k ends at pixel first + pitch × k.
  progressBar: {
    empty: SPRITES.barEmpty, full: SPRITES.barFull,
    width: 28, height: 11, segments: 7, first: 3, pitch: 3,
    stepTime: 0.06,                     // seconds per segment while it empties
    hideAfter: 0.5,                     // seconds without a hit before it fades out
  },
  // The bar on a part-dug block in the mine: flatter (7 pixels tall), raised a few pixels above the
  // block's bottom edge, and it goes sooner once you stop hitting.
  mineBar: {
    empty: SPRITES.barMineEmpty, full: SPRITES.barMineFull,
    width: 26, height: 7, segments: 7, first: 2, pitch: 3,
    raise: 3,                           // art pixels up from the block's bottom edge
    stepTime: 0.06,                     // seconds per segment while it empties
    hideAfter: 0.25,                    // seconds without a hit before it fades out
  },

  // ---- Ores ----
  oreChance: 0.2,                       // chance that a broken block drops an ore
  extraOreChance: 0.25,                 // after an ore drops, chance of one more (this repeats)
  maxOresPerBlock: 3,                   // never more than this many from one block
  // odds = share of drops (copper has none: it gets whatever is left), value = gold when sold,
  // img = small picture for the drop pop-up, icon = detailed picture for the inventory.
  // level = the Mining level that unlocks it (until then it never drops; its share goes to the unlocked ores).
  // minDepth = it also only drops this deep or deeper (the deep-only ores).
  ores: [
    {id:'coal',       name:'Coal',           odds:0.40,  value:2,   img:SPRITES.oreCoal,       icon:SPRITES.oreCoalBig,       level:1},   // the cheapest, and the most common
    // (copper gets what's left: 1 - all the others = 0.185, about the same as tin (for bronze), so coal > copper ≈ tin > iron > the rest)
    {id:'copper',     name:'Copper ore',     odds:null,  value:5,   img:SPRITES.oreCopper,     icon:SPRITES.oreCopperBig,     level:1},
    {id:'tin',        name:'Tin ore',        odds:0.19,  value:4,   img:SPRITES.oreTin,        icon:SPRITES.oreTinBig,        level:3},
    {id:'iron',       name:'Iron ore',       odds:0.10,  value:10,  img:SPRITES.oreIron,       icon:SPRITES.oreIronBig,       level:5},
    {id:'silver',     name:'Silver ore',     odds:0.05,  value:15,  img:SPRITES.oreSilver,     icon:SPRITES.oreSilverBig,     level:12},
    {id:'gold',       name:'Gold ore',       odds:0.03,  value:25,  img:SPRITES.oreGold,       icon:SPRITES.oreGoldBig,       level:22},
    {id:'platinum',   name:'Platinum ore',   odds:0.02,  value:40,  img:SPRITES.orePlatinum,   icon:SPRITES.orePlatinumBig,   level:30},
    {id:'mithril',    name:'Mithril ore',    odds:0.015, value:60,  img:SPRITES.oreMithril,    icon:SPRITES.oreMithrilBig,    level:40, minDepth:800},
    {id:'adamantite', name:'Adamantite ore', odds:0.01,  value:90,  img:SPRITES.oreAdamantite, icon:SPRITES.oreAdamantiteBig, level:50, minDepth:1500},
  ],
  // Gems: very rare, from any block that breaks once your Mining level reaches gemLevel: gemChance per block,
  // then which gem by "odds". They can't be smelted; they sell for a lot (and can be used for crafting later).
  // Their pictures are placeholders for now.
  gemLevel: 10, gemChance: 0.01,
  gems: [
    // (worth less than they were: with chests and slimes giving gems, they made early gold far too easy)
    {id:'sapphire', name:'Sapphire', odds:0.6, value:200, colors:['#0b2a6b', '#2f63d8', '#9fc0ff']},
    {id:'emerald',  name:'Emerald',  odds:0.3, value:400, colors:['#0b4d22', '#22a54f', '#9ff0b8']},
    {id:'ruby',     name:'Ruby',     odds:0.1, value:800, colors:['#5c0912', '#d42335', '#ff9aa5']},
    // Layer gems (your ruby, recoloured): only found in their layer (layer = which of CFG.realms.rules, from 0),
    // or anywhere (opal: no layer). They drop like the others, by odds among the gems open where you are.
    {id:'amber',    name:'Amber',    odds:0.3,  value:300,  layer:1, colors:['#7a3e0a', '#ec962a', '#ffd070']},   // The Caverns
    {id:'diamond',  name:'Diamond',  odds:0.03, value:4000, layer:2, colors:['#5a8aa6', '#b6e2f6', '#ffffff']},   // Crystal Caves
    {id:'onyx',     name:'Onyx',     odds:0.2,  value:600,  layer:3, colors:['#141418', '#3e3e4c', '#9a9aaa']},   // The Deep Dark
    {id:'topaz',    name:'Topaz',    odds:0.15, value:900,  layer:4, colors:['#8a5a08', '#f6ce34', '#fff296']},   // Magma Depths
    {id:'amethyst', name:'Amethyst', odds:0.12, value:1200, layer:5, colors:['#4a1a7a', '#a25cde', '#d69cff']},   // The Abyss
    {id:'opal',     name:'Opal',     odds:0.02, value:2500,          colors:['#6a8ac0', '#b0ecde', '#fce8ff']},   // anywhere, rare
  ],
  // ---- Finds while digging (see FINDS) ----
  // Treasures a broken block may give (chance per block): geodes (from geodeDepth down; open them in the
  // Inventory: a gem, or now and then a fossil or a meteorite piece), fossils (from layer fossilLayer on),
  // meteorite pieces (only in The Core, CFG.realms.rules[6]) and ancient relics (from layer relicLayer on, each one
  // only once: finding one gives its bonus for good, see CFG.relics).
  finds: {geode: 0.004, geodeDepth: 50, fossil: 0.0025, fossilLayer: 3, meteorite: 0.02, relic: 0.0004, relicLayer: 4,
          // What a geode holds: weights.
          geodeHolds: {gem: 85, fossil: 10, meteorite: 5}},
  treasures: [
    {id:'geode',        name:'Geode',            value:150,  geode:true},
    {id:'fossilShell',  name:'Shell fossil',     value:1500, fossil:true, odds:0.45},
    {id:'fossilFish',   name:'Fish fossil',      value:2500, fossil:true, odds:0.3},
    {id:'fossilTooth',  name:'Tooth fossil',     value:4000, fossil:true, odds:0.17},
    {id:'fossilSkull',  name:'Skull fossil',     value:8000, fossil:true, odds:0.08},
    {id:'meteorite',    name:'Meteorite piece',  value:3000},
  ],
  // Ancient relics: one of each; finding it gives its bonus for good (coins: % more coins from blocks; sell: %
  // more for everything sold; workers: % faster Workers; xp: % more xp in every skill; gems: × gem chance).
  // Found again (they can't be): its worth in gold instead.
  // Elite loot: only from elite enemies, one kind per layer (its "layer": the CFG.realms.rules number). Worth a lot,
  // and goes in the collection book.
  eliteLoot: [
    {id:'royalGel',   name:'Royal gel',   value:4000,  layer:0},
    {id:'slimeCrown', name:'Slime crown', value:5000,  layer:1},
    {id:'prismCore',  name:'Prism core',  value:6500,  layer:2},
    {id:'shadowEye',  name:'Shadow eye',  value:8000,  layer:3},
    {id:'emberHeart', name:'Ember heart', value:10000, layer:4},
    {id:'voidFang',   name:'Void fang',   value:13000, layer:5},
    {id:'starShard',  name:'Star shard',  value:17000, layer:6},
  ],
  relics: [
    {id:'goldenCrown',    name:'Golden crown',    bonus:{coins: 10}, value:20000},
    {id:'ancientCoin',    name:'Ancient coin',    bonus:{sell: 5}, value:20000},
    {id:'stoneIdol',      name:'Stone idol',      bonus:{workers: 5}, value:20000},
    {id:'jadeMask',       name:'Jade mask',       bonus:{xp: 5}, value:20000},
    {id:'crystalChalice', name:'Crystal chalice', bonus:{gems: 20}, value:20000},
  ],
  // Animal goods: from the Hunting grounds (leather, bone) and the Ranch (egg, milk, wool).
  animalItems: [
    {id:'leather', name:'Leather', value:60},
    {id:'bone',    name:'Bone',    value:40},
    {id:'egg',     name:'Egg',     value:25},
    {id:'milk',    name:'Milk',    value:45},
    {id:'wool',    name:'Wool',    value:70},
  ],
  // The Mining level that unlocks each tier of block (tier 1, 2, 3): until then those blocks are normal ones.
  tierLevels: [8, 15, 25],

  // ---- Inventory ----
  sellHold: {delay: 400, speedUp: 0.8, fastest: 50},   // holding Sell: first repeat after 400 ms, then quicker, down to 50 ms

  // ---- Miners (the Upgrades tab) ----
  priceGrowth: 1.15,                    // each one bought makes the next 15% dearer (for gold prices)
  // Fields: name, desc = description, base = first price in gold, max = most you can own,
  //   rider = needs a free mine Worker to ride each one (picked when buying),
  //   hitEvery = seconds between its hits (it walks to a random block and hits it once),
  //   speedUp = an "Upgrade" button under its buy button, bought with gold one level at a time:
  //   base = the first level's price, growth = how much dearer each level gets, max = the top level,
  //   fastest = seconds between hits at the top level (it goes down evenly from hitEvery or pulseEvery),
  //   pulseEvery + pulseHits = every N seconds, hit every block on the top line this many times,
  //   card = a 36×34 picture for its window, icon = a smaller picture inside the box instead,
  //   growth = its own price growth instead of priceGrowth,
  //   auto = Auto mine: auto.first seconds between automatic digs at level 1, down to auto.last
  //   at the max level; it waits until you've stopped tapping for auto.waitAfterTap seconds,
  //   power = Mining Power: every level adds power.perLevel damage to each of the miner's taps
  //   (its own taps and Auto mine). Damage left over after a block breaks goes to the nearest
  //   block on the top line.
  //   Auto mine and Mining Power are upgrades for the miner itself: they show "Level" instead of
  //   "Owned", and don't count in the "dimmed until you own the one above" rule.
  miners: [
    {id:'automine', name:'Auto mine', desc:'The miner digs by itself.',
      base:500, growth:1.5, max:10, auto:{first:10, last:1, waitAfterTap:0.6}, card:SPRITES.cardAutoMine},
    {id:'power', name:'Mining Power', desc:'Each tap hits harder.',
      base:1500, growth:1.15, max:60, power:{perLevel:1 / 3}, minLevel:20, card:SPRITES.cardPower},   // (minLevel: Mining level to buy it)   // (60 small steps: +20 at the max)
    // (priceBy 'owned': its price goes by how many you have now, not how many were ever bought, so a retired
    // Worker makes the next one cheaper again; growth: each one makes the next 55% dearer)
    {id:'worker', name:'Worker', desc:'Wanders the shaft and mines a random block.',
      // buyMax: only this many can be bought (while you have fewer: bought, recruited or brought along); every
      // Worker after that comes from worker tickets (see GACHA).
      base:500, growth:1.55, priceBy:'owned', max:20, buyMax:3, hitEvery:6, card:SPRITES.cardWorker,
      // How many you may have at each Mining level ([level, workers]), up to max. (Ticket Workers count too.)
      capLevels:[[1, 3], [10, 5], [20, 10], [30, 15], [40, 20]]},
    // rider: each Drill is manned by one mine Worker (picked when bought), who rides it; their upgrades, ticket
    // buffs and gear count for it (faster with speed, harder in a boss fight).
    {id:'drill', name:'Drill', desc:'A worker rides it. Hits every block on the top line twice.',
      base:3500, growth:1.2, rider:true, pulseEvery:12, pulseHits:2, icon:SPRITES.drill,
      speedUp:{base:2000, growth:1.6, max:20, fastest:1.5}},
  ],

  // ---- Shop (one-time purchases) ----
  // req = what you need before it can be bought: a depth reached, miners owned, levels reached
  // (e.g. levels:{mining:15}) and/or other shop items bought. Stations in the Workshop and Surface tabs can use req too.
  shop: [
    // id stays 'furnace' so existing saves keep it; it unlocks the Workshop tab.
    {id:'furnace', name:'Workshop', cost:1500, req:{depth:75, levels:{mining:15}}},   // unlocks the Workshop tab (no sprites yet: shop items without a card show the blank card)
    {id:'surface', name:'Surface', cost:2500, req:{depth:150, levels:{mining:20}}},    // unlocks the Surface tab
    {id:'expeditions', name:'Expeditions', cost:3500, req:{depth:200, levels:{mining:20}, shop:['furnace', 'surface'], bosses:1}},   // adds Expeditions to the Workers window (and the first boss beaten)
    {id:'base', name:'Base', cost:10000, req:{shop:['surface', 'furnace']}},   // unlocks the Base button (needs Surface and Workshop)
  ],

  // ---- Workshop and Surface tabs (each unlocked by buying it in the shop) ----
  // Each station opens its own screen. tab = which tab lists it: 'work' (Workshop) or 'out' (Surface).
  stations: [
    {id:'furnace', name:'Furnace', desc:'Smelt ores into bars.', card:SPRITES.cardFurnace, tab:'work', skill:'smelting'},
    {id:'anvil', name:'Anvil', desc:'Hammer bars into weapons and armor.', tab:'work', skill:'smithing', req:{levels:{smelting:5}}},   // locked until Smelting (the Furnace) is level 5
    {id:'cooking', name:'Cooking', desc:'Cook fish and meat.', tab:'work', skill:'cooking', req:{shop:['surface']}},   // req: locked until Surface is bought
    {id:'crafting', name:'Crafting', desc:'Make things from logs and bars.', tab:'work', skill:'crafting', req:{shop:['surface']}},
    {id:'woodcutting', name:'Woodcutting', label:'Forest', desc:'Visit the forest.', tab:'out', skill:'woodcutting'},   // label: "Woodcutting" is too long for its card
    // cost: bought right there on the Surface tab (once its req is met), instead of just opening.
    {id:'sawmill', name:'Sawmill', desc:'Saw logs into planks and beams.', tab:'work', skill:'crafting', req:{shop:['surface']}},
    {id:'fishing', name:'Fishing', desc:'Catch fish at the pond.', tab:'out', skill:'fishing', cost:4500, req:{depth:450}},
    {id:'farm', name:'Farm', desc:'Your farm (nothing growing yet).', tab:'out', cost:5000, req:{depth:600}},   // (a blank play area for now)
    {id:'herbalist', name:'Herbalist', desc:'Brew forest finds into potions.', tab:'work', skill:'herblore', req:{levels:{woodcutting:10}}},
    // New play areas (see PLACES2): bought on the Surface tab once their req is met.
    {id:'hunting', name:'Hunting grounds', label:'Hunting', desc:'Hunt wild creatures for meat, leather and bone.', tab:'out', cost:7500, req:{depth:250}},
    {id:'ranch',   name:'Ranch', desc:'Animals that give eggs, milk and wool.', tab:'out', cost:12000, req:{depth:650, shop:['farm']}},
    {id:'dungeon', name:'Dungeon', desc:'Fight down its floors for loot and relics.', tab:'out', cost:25000, req:{depth:300, bosses:3}},
    {id:'raid', name:'Raid', label:'RAID', desc:'Every Worker you have against one massive boss.', tab:'out', cost:50000, req:{depth:400, shop:['dungeon']}},
    {id:'quarry', name:'Mountain quarry', label:'Quarry', desc:'Cut stone and dig up rare minerals, one ledge higher at a time.', tab:'out', skill:'quarrying', cost:30000, req:{depth:350, bosses:2}},   // (see QUARRY)
  ],
  // (skill = which level it counts towards; see Levels below.)
  // Each tab's list is padded with greyed-out entries up to "slots", as placeholders for stations
  // still to come. locked = names for those entries (the rest are called "???").
  stationTabs: {
    work: {slots: 10, locked: [], grid: true},   // grid: just the cards, 5 to a row (tap one to open it)
    out:  {slots: 8, locked: [], grid: true, details: true},   // details: the level on top; tap: a window with its description and Go!
  },

  // ---- Fishing (the pond screen) ----
  // A cliff on the left (you stand on top), the pond floor along the bottom, water from one tile below the
  // cliff's top across to the right (waterAlpha: a little see-through). min-max fish swim in it; a caught one is
  // replaced after respawnSeconds. Sizes and speeds in art pixels.
  // Cast, bite, reel: tap the water to cast there. After biteWait seconds (shorter with bait) the nearest fish
  // swims over and nibbles for nibbleSeconds, then bites: tap within biteWindow seconds to hook it (too early
  // and it swims off). Then hold to reel: progress goes up (reel per second, faster with a rod, slower for a fish
  // that pulls harder) and so does the line's tension (tensionUp per second, more while the fish pulls). Let go
  // and the tension drops (tensionDown) but the fish slips back a little (slip). Full tension: the line snaps.
  // oddChance of bites are something odd instead of a fish (see oddCatches).
  // you, youColor: you on the cliff, a square this big in this colour (a placeholder).
  // min / max: fish in a lake of about lakeSize water squares; a bigger lake holds more, up to 4 times as many.
  fishing: {min: 7, max: 11, lakeSize: 350, respawnSeconds: 2, speed: 10, approachSpeed: 20, you: 8, youColor: '#f2c230',
            waterAlpha: 0.8, fishAlpha: 0.85, cliffCols: 2, skyMin: 92, sky: '#8ccfee',
            biteWait: [2, 5], nibbleSeconds: [0.5, 1.4], biteWindow: 0.9,
            reel: 0.3, slip: 0.1, tensionUp: 0.3, tensionDown: 0.7, pullTension: 0.45,
            pullChance: 0.5, pullSeconds: [0.5, 1.3], startProgress: 0.15,
            oddChance: 0.1,
            // Boats (bought at the pond): each Worker rows to a spot, casts, and after catchSeconds reels in the
            // nearest fish (no bait, half the xp). While you're away they catch at the same pace.
            boat: {speed: 9, catchSeconds: [18, 36], xpShare: 0.5},
            // ---- The lake (3D, seen from behind the miner on the shore) ----
            // halfW: half its width, len: how far it goes out (art pixels on the ground); the miner walks the shore
            // (shore: how far back from the water, walkX: how far left and right). A fish's "depth" is now how far
            // out it swims: from near to far. Your cast reaches "reach" plus perRod for each better rod.
            // camEye, camBack: the camera's height and how far behind you; nearHalf: how much of the shore either side
            // of you fits on the screen; fog: how far until things fade into the haze.
            lake: {walk: 40, near: 4, pitDepth: 8,   // (walk: on the ice; near: how close to the shore fish come)
                   camBack: 32, camEye: 50, nearHalf: 25, fog: 1000,   // (from behind: close to you)
                   meSize: 1.375,   // (you and your own boat, from behind: drawn this much bigger, with more pixels)
                   // You're in a boat (in winter: on the ice, on foot). First person (the camera button switches to
                   // the view from behind): fpEye: eye height over the water, fpFov: how wide you see (radians),
                   // fpPitch: how far you look down. row: rowing speed (walk: on the ice), turn: how fast the boat
                   // turns. You see fish shadows within "see" (seePer more per pair of Polarised glasses; from
                   // behind × 1.5); further out a fish shows itself by rings (signs a second) and leaps. A pulling
                   // fish turns your boat (pullTurn) and drags it (pullDrift).
                   // The boat glides: while you row it eases up to speed (boatStart: how quickly, a second) and the
                   // water slows it when you stop (waterDrag a second; iceDrag: you sliding on the ice). The oars
                   // sweep round once every strokeEvery seconds, leaving ripples (just for show). row:
                   // its top speed. Drag on the lake to steer: sideways to turn (up to "turn" a second), up to row.
                   // Hold still on the water for longPress seconds to row there by yourself.
                   fpEye: 22, fpFov: 1.25, fpPitch: 0.42, start: {x: 0, d: 22}, row: 40, turn: 1.6,
                   // camera: how quickly the camera swings round after you (camTurn) and keeps up (camKeep), per second;
                   // on foot: how quickly you get going (footStart) and stop (footStop); dragTurn / dragWalk: the part of the
                   // screen's width / height a drag needs for a full turn / full speed.
                   camTurn: 12, camKeep: 16, footStart: 14, footStop: 14, dragTurn: 0.14, dragWalk: 0.06,
                   strokeEvery: 0.8, boatStart: 1.6, waterDrag: 0.7, iceDrag: 0.6, longPress: 0.45,
                   see: 80, seePer: 30, signs: 0.3, leaps: 0.035, pullTurn: 0.6, pullDrift: 3},
            reach: 90, perRod: 25,
            // ---- The lake's map (your drawing): ~ water, . grass, B the wooden bridge (walk on it; board and leave
            // your boat there), S the fishing shop. Each cell is "cell" art pixels; beyond the map, thick forest.
            // start: where you stand when you arrive (column, row); mooring: where your boat waits (by the bridge);
            // porch: where you stand to shop.
            // (hills: add heights: [...] after rows, as the map maker writes it; see GAME.md)
            map: {cell: 20, start: [26, 7], mooring: [21, 8], porch: [27, 8.5],
                  rows: [
                     '...................................',
                     '......~~~~~~.......................',
                     '....~~~~~~~~~~.....................',
                     '...~~~~~~~~~~~~....................',
                     '..~~~~~~~~~~~~~~...................',
                     '..~~~~~~~~~~~~~~~..................',
                     '.~~~~~~~~~~~~~~~~~~~~~B~.....SSSS..',
                     '.~~~~~~~~~~~~~~~~~~~~~B~~....SSSS..',
                     '.~~~~~~~~~~~~~~~~~~~~~B~~...SSSSS..',
                     '.~~~~~~~~~~~~~~~~~~~~~~~~...SSSSS..',
                     '.~~~~~~~~~~~~~~~~~~~~~~~~....SSSS..',
                     '.~~~~~~~~~~~~~~~~~~~~~~~.....SSSS..',
                     '..~~~~~~~~~~~~~~~..................',
                     '..~~~~~~~~~~~~~~...................',
                     '...~~~~~~~~~~~~....................',
                     '....~~~~~~~~~~.....................',
                     '......~~~~~~.......................',
                     '...................................',
                  ]},
            // You start on foot: walk the shore (landWalk: speed, landDrag: how fast you stop) and cast from the
            // edge, as far as shoreReach (+ shorePerRod for each better rod). Fish marked "boat" swim too far out
            // for that: buy a boat at the fishing shop (shop.boat fish tickets) to reach them. Everything there costs fish tickets: rods (their
            // value ÷ ticketGold), bait (packs of baitPack), chum (packs of chumPack) and lures.
            // Showing off a catch: the camera comes in close (to "back" behind you, eye high), you turn round to
            // face it (in "turn" seconds) and hold up the fish, its name over you (NEW! the first time); the
            // camera eases in (zoomIn seconds) and back out (zoomOut) over "seconds" in all. size: how big you're
            // drawn up close (more pixels, never bigger ones). A tap skips it.
            showcase: {seconds: 2.8, zoomIn: 0.5, zoomOut: 0.45, back: 40, eye: 30, turn: 0.4, size: 2.25},
            landWalk: 56, landDrag: 10, shoreReach: 60, shorePerRod: 8,
            // The fishing shop takes fish tickets (an item, see CFG.drops), not gold: boat (your own boat),
            // and everything else at its gold value ÷ ticketGold (at least 1 ticket). Bait comes in packs of baitPack,
            // chum in packs of chumPack.
            shop: {boat: 25, ticketGold: 250, baitPack: 10, chumPack: 5},
            // Fighting styles (each fish's "fight"): a pull is announced "tell" seconds ahead (it shakes, the line
            // twitches, a splash), every "every" seconds. darter: short runs sideways (sway art pixels): holding
            // through one builds tension × tension; after it, it's tired for "tired" seconds (reeling × tiredReel).
            // diver: long, hard pulls; letting go loses slip × as much. jumper: it leaps (for jump seconds): tap at
            // the top (apex: the part of the jump) for burst of progress. heavy: rare long pulls, and a steady drag.
            fights: {
              darter: {name: 'Darter', text: 'Runs sideways: let go during a run, then reel hard', every: [1.4, 2.8], tell: 0.45, pull: [0.4, 0.7], tension: 2.4, slip: 1, sway: 16, tired: 0.9, tiredReel: 1.9},
              diver:  {name: 'Diver',  text: 'Pulls down hard and long: reel in short bursts', every: [2, 3.6], tell: 0.6, pull: [1.2, 2], tension: 1.15, slip: 2.2},
              jumper: {name: 'Jumper', text: 'Leaps out: tap at the top of the jump', every: [2, 3.4], tell: 0.5, jump: 0.8, apex: [0.3, 0.58], burst: 0.14, tension: 1.6, slip: 1},
              heavy:  {name: 'Heavy',  text: 'Slow and steady: keep a gentle pressure', every: [4, 6.5], tell: 0.7, pull: [1.6, 2.6], tension: 0.8, slip: 1.4, drag: 0.03},
            },
            // A perfect hook: tapped within "perfect" seconds of the bite, the fight starts perfectBoost further in.
            perfect: 0.25, perfectBoost: 0.15,
            // Phone buzzes during a fight (milliseconds, or buzz, pause, buzz ...; off with the tap vibration setting):
            // a pull's warning, a jumper leaving the water, the line getting tense (tense: from that much tension, once
            // until it eases), the line snapping, a fish getting away, and a trophy's shadow turning up.
            // Water depth and habitats. Each water square has a depth in metres: shallow at the shore ("shore") and
            // deeper toward the middle (down to "deep", the curve: "curve"), with lumps and holes ("lumps" metres either
            // way, "lumpSize" squares across) so even a hand-drawn lake has a bed; a ground corner the map maker
            // lowered under the water ('0' or '1' in heights) makes it "lowered" metres deeper for each step. Each
            // square is one habitat (the first that fits, in this order): by the bridge (within "bridge" squares),
            // a reed edge (water next to the bank, shallower than "reedDepth"), a deep hole (the deepest "deepShare"
            // of the lake), a drop-off (a neighbour "drop" metres deeper or shallower), shallows (under "shallow"
            // metres) or open water. Fish like some habitats (each kind's "likes"): they turn up there "likeWeight"
            // times as often and linger there (swimming at "linger" × their speed).
            water: {shore: 0.4, deep: 6, curve: 0.8, lumps: 1.3, lumpSize: 6, lowered: 2, bridge: 2, reedDepth: 1.2,
                    deepShare: 0.12, drop: 1.1, shallow: 1.6, likeWeight: 4, linger: 0.6},
            habitats: {bridge: 'By the bridge', reeds: 'Reed edge', deep: 'Deep hole', drop: 'Drop-off', shallows: 'Shallows', open: 'Open water'},
            // Tackle (bought at the fishing shop, picked in the Tackle window): one line and one hook at a time, each a
            // trade-off. A line: bite (× the wait for a bite: under 1 is sooner), rare (× how often rare fish come),
            // tension (× how fast the line gets tense: over 1 snaps sooner). A hook: fights (× reeling speed against
            // each fighting style; under 1 is worse), perfect (× the time for a perfect hook). price: fish tickets;
            // scales: Fish scales too (see materials); level: Fishing level needed. The plain ones are yours from the start.
            tackle: {
              lines: [
                {id: 'line',       name: 'Plain line',   bite: 1,    rare: 1,   tension: 1,    says: 'Nothing special'},
                {id: 'lightLine',  name: 'Light line',   bite: 0.75, rare: 1.3, tension: 1.35, price: 6,  says: 'Bites sooner and more rare fish, but it snaps easier'},
                {id: 'strongLine', name: 'Strong line',  bite: 1.3,  rare: 1,   tension: 0.7,  price: 8,  scales: 10, says: 'Hard to snap, but fish are shy of it'},
                {id: 'braidLine',  name: 'Braided line', bite: 1.1,  rare: 1.1, tension: 0.6,  price: 20, scales: 40, level: 25, says: 'Strong and thin: hardly shy at all'},
              ],
              hooks: [
                {id: 'hook',       name: 'Plain hook',   fights: {},                                              perfect: 1,   says: 'Nothing special'},
                {id: 'fineHook',   name: 'Fine hook',    fights: {darter: 1.3, jumper: 1.2, diver: 0.85, heavy: 0.85}, perfect: 1.5, price: 5,  says: 'Quick fish come in faster, and perfect hooks are easier; big ones pull free easier'},
                {id: 'circleHook', name: 'Circle hook',  fights: {heavy: 1.35, diver: 1.3, darter: 0.85, jumper: 0.85}, perfect: 1, price: 7, scales: 10, says: 'Heavy fish and divers come in faster; quick ones slip it'},
                {id: 'treble',     name: 'Treble hook',  fights: {jumper: 1.5, darter: 1.05, diver: 0.95, heavy: 0.95}, perfect: 0.8, price: 12, scales: 25, level: 20, says: 'Jumpers hardly ever throw it; a perfect hook is harder'},
              ],
            },
            // Catch and release: after a catch the card asks Keep or Release (for "seconds"; no answer keeps it). A
            // released fish goes back in the lake (at most "keep" remembered) and grows "grow" of its size every real
            // day, up to "max" × the biggest of its kind. A new fish of that kind is one of yours "back" of the time.
            // Releasing pays a fish ticket "ticket" of the time, always for a fish of medal size.
            release: {seconds: 5, keep: 30, grow: 0.15, max: 1.4, back: 0.35, ticket: 0.3},
            // Fishing pressure: every catch within "radius" of your line in the last "seconds" makes bites "per" slower
            // (up to "max" catches' worth), so it pays to move about. A fish that got away (or was scared off) is wary
            // for "wary" seconds and won't come to a hook.
            pressure: {radius: 45, seconds: 240, per: 0.25, max: 4, wary: 45},
            // Materials from your own catches: a Fish scale "scale" of the time (and a second one for a fish over "big"
            // of its kind's biggest), Fish oil "oil" of the time from the oily kinds (oil: true). Boats' line catches
            // give them "boat" × as often.
            materials: {scale: 0.35, big: 0.6, oil: 0.5, boat: 0.5},
            // Other waters (the Waters list in the fish log): each its own map (made with the map maker's letters) and
            // fish (a kind's "waters"; none means the lake only). unlock: Fishing level, and cave: having dug down to
            // that depth once. current: the river's flow (art pixels a second along the map, and up it): it carries your
            // line, your boat and the fish. dark: underground, always night (night fish bite), no weather. frozen: iced
            // over in every season but summer. Boats with jobs only fish the lake.
            waters: [
              {id: 'lake',     name: 'The lake',      says: 'Your home water'},
              {id: 'river',    name: 'Willow river',  says: 'The current carries your line and your boat', unlock: {level: 15}, current: [-7, 0],
                map: {cell: 20, start: [36, 12], mooring: [33, 18], porch: [38, 11],
                      rows: [
                        ".......................5................................................",
                        "........................................................................",
                        ".........5......................................................6.......",
                        ".........................6...............................3..............",
                        "...2...........................................1....................3...",
                        "..........6...................................................41........",
                        "........................2........................4................4.....",
                        "...4..............6..................................5....6.............",
                        ".....................1...............SSS.......................5........",
                        "..............5.....1...3............SSS.............................4..",
                        "..............3......................SSS.~~~~~~.........................",
                        "....................5.............,,,,,~~~~~~~~~~................5......",
                        "..................5...............,,,~~~~~~~~~~~~~.............3........",
                        ".............2....................BB~~~~~~~~~~~~~~~~....................",
                        "..................................BB~~~~~~~~~~~~~~~~~....6..........3...",
                        ".................5.........6....~~BB~~~~~~~~~~~~~~~~~~..................",
                        "~.............................~~~~BB~~~~~~~~.....~~~~~~.................",
                        "~~.............2..5....6....~~~~~~BB~~~~~~.........~~~~~...4............",
                        "~~~......................~~~~~~~~~BB~~~~~.....5.....~~~~~...............",
                        "~~~~...................~~~~~~~~~~~BB~~~~..4..........~~~~~~1....3.......",
                        "~~~~~.....2..........~~~~~~~~~~~~~BB~~~...............~~~~~~............",
                        "~~~~~~.....5...4..3~~~~~~~~~~~~~~~BB~~................~~~~~~~~~~4..~~~~~",
                        "~~~~~~~~4........~~~~~~~~~~~~~~~~~BB~..................~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~....~~~~~~~~~~~~~~~~~~~~BB............2.......~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~.BB.......6.............~~~~~~~~~~~~~~~",
                        ".~~~~~~~~~~~~~~~~~~~~.......1.............................~~~~~~~~~~~~~~",
                        "..~~~~~~~~~~~~~~~~~.......................................~~~~~~~~~~~~~~",
                        "..~~~~~~~~~~~~~~~.......3....................13............~~~~~~~~~~~~~",
                        "...~~~~~~~~~~~~..6........2.................3...............~~~~~~~~~~~~",
                        "....~~~~~~~~~~.......6.........2.........5.........1.......52~~~~~~~~~~.",
                        "......~~~~~~...................................................~~~~~~...",
                        "...............................................................5........",
                        "............................6.4.............2...........................",
                        ".............................4.....................5.....1..............",
                        ".....2...................1...........................................5..",
                        ".....3......5..................................4........................",
                        "........3................1....2....3...2............................2...",
                        "...1.........................3..........................................",
                        "........5...6.................1.................................1..3....",
                        "......................5...........................3...................3."],
                      things: [
                        ".....cb.o..u.o....oc.......o........cb....o..o..oa..r.o.b..g.....r.....a",
                        "...o.r..a..u..o.c.c.........r....r.o..............oc..............r....o",
                        ".p.....................o...g...........b...o.......a..c.uou..r....g...p.",
                        "........o..c..r...g.rar...o...r......r......o........o..r.......o...c...",
                        "..o..c..r...............c....................oc.cr....u....g....cr....c.",
                        "...............a.o...c.r..............................g.g...............",
                        "..r.a..r......b.go...c....c...............................r....r.....a..",
                        "g..........r...................................r..a....bg..........c..c.",
                        "..a..r.....a.rb..oa........c..................wc....pg........r...g...o.",
                        "...............................................b..w.a......r..o.c..a....",
                        ".....c.o.............g....g......................p.ww.......ccc.........",
                        ".....r...........ob....o....................................b......c....",
                        "...p...o.....o.o....c......u........................u.....w.o....c....ou",
                        ".w..w..................up.w................................pc........c..",
                        ".w..ww....r.r.........c...............................p....r.........c..",
                        "..............c....p.r................................u............r....",
                        "....c.r.b.....u.rb...wu.b................................c....c...cw....",
                        "......w............r.w.....g.................r....g.....p.p.......w.....",
                        "....a.........c..a................................p........g...........r",
                        "....b..ua...rc..gcw.p....................a........g.................g...",
                        ".......w.........g......................aw.u...p.g..........g.p....gp...",
                        "......a......g............................b.....b.......................",
                        "...........w.g.......................................b..................",
                        ".............p............................u..o.....r....................",
                        "................................................r.......................",
                        "......................u.g.....a.........w..............w................",
                        ".u.........................................o............b...............",
                        ".....................bw...c...............o.o...........................",
                        "....................w...........w.............o....r..r..w..............",
                        "r..............gw......c.....w......o...................w...............",
                        ".p..u.............rc..w.o....p...............r....o....r..w.............",
                        "...........u..pb..........pr.cc....o..ar...o.gr...o.r.......a...........",
                        "................w.......r......r.......u......b.......g...w.......r.....",
                        ".....w.c......u....r.b...................c.............r...wcc.........w",
                        "...........c.c...............r.c...........roco...r............r..w.c...",
                        "c.......w..c...o........r...c............r..a...........o..r...rub...r..",
                        "p..a...c..o...u...o.....c.c.......o................r......b..r.r.......r",
                        "o...cu.......b..r.r...........r............r.....c........o..........ggb",
                        "...................b...................r..c...rc......r.oo..............",
                        "....o.b........u...................................................r.c.."]}},
              {id: 'cave',     name: 'Cave pool',     says: 'Deep in the mine: always night, blind fish', unlock: {level: 20, depth: 300}, dark: true,
                map: {cell: 20, start: [23, 35], mooring: [21, 28], porch: [25, 35],
                      rows: [
                        "....36..6............3....6....3........6....6",
                        "..6.6....4............3.........6.5.3.6.......",
                        ".....2..4...63.63..3.3.6..6.....6..6.........5",
                        ".4.......33..6......3...6..........1.....1...6",
                        "..6..................6...6..3.6.............3.",
                        "...3......3.....6.3..........4...3...6.6.....6",
                        "...6.........66............6..6........6...3..",
                        "..6.66...26....3.666........33...........43.3.",
                        ".......3....66..6.........6.663.6..66....66..3",
                        "......6.....66....~~~~~~~~~~~~~~~6.....2...1.3",
                        "63......6.......~~~~~~~~~~~~~~~~~~~.2.........",
                        ".6.....6.......~~~~~~~~~~~~~~~~~~~~~....6.....",
                        ".36..........~~~~~~~~~~~~~~~~~~~~~~~6.65...3..",
                        "..6..6..6.6~~~~~~~~~~~~~~~~~~~~~~~~~666..6....",
                        ".........3~~~~~~~~~~~~~~~~~~~~~~~~~~.....3.666",
                        ".........~~~~~~~~~~~~~~~~~~~~~~~~~~~36....6...",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~....6...6.",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~2........3",
                        ".....3..~~~~~~~~~~~~~~~~~~~~~~~~~~~........4..",
                        "6.....4.~~~~~~~~~~~~~~~~~~~~~~~~~~~.6613....4.",
                        ".6....6.~~~~~~~~~~~~~~~~~~~~~~~~~~~3.........3",
                        "6.6..33..~~~~~~~~~~~~~~~~~~~~~~~~~~..66......3",
                        "..6....36.~~~~~~~~~~~~~~~~~~~~~~~~~.6..66....6",
                        "......6....~~~~~~~~~~~~~~~~~~~~~~~~..6...6..6.",
                        ".6..3.....6..~~~~~~~~~~~~~~~~~~~~~~......2..1.",
                        ".6....66.....6.~~~~~~~~~~~~~~~~~~~236.33......",
                        ".........3...66.~~~~~~~~~~~~~~~~~~.63........2",
                        "6..6.665.3..6....~~~~~~~~~~~~~~~~~.366...33...",
                        "3.6........2.6...~~~~~BB~~~~~~~~~...6.........",
                        ".63.........6.....~~~~BB~~~~~~~~......6..36...",
                        "3.6....6.6...6.....~~~BB~~~~~...........6.3.6.",
                        "....663............3.~BB~..........6..........",
                        "3.6..6............2...BB.6.6.......6..6....3..",
                        "6..6..............2....3........6.6.63........",
                        ".....6..6..3..............SS6..6..66.......6..",
                        "..6.6.................36..SS...43......3..6...",
                        ".6..6......6....6....3.6.......6...6.........6",
                        ".3...6....3.63....6.............3.63...6....3.",
                        ".36.6......6.3....6......36...66.3..6...3.3...",
                        "..33..6.6.363.....3..1....3..3663.6.....66...6",
                        "..66..6.6........63.....3...6.................",
                        "...636...6......6..2........6.3............6.."],
                      things: [
                        ".c.rc.rr....rr.c....c.cb..p..r......cp...c.bgb",
                        "cu.arcc...gr.cu.....c..c...c........c.........",
                        "..cb...r.....brcc....c.g..c..u..ba...c.rp...r.",
                        "..r....rb..brc.........u.c...rrr.c..r.cr...r.c",
                        "c.ucc....r..crr.......c..c...c.p.rrrc...ar...r",
                        ".rpu..cr.r...ccrr..pcr..rccr....crc..r.a....rc",
                        "c.r......cbc......rgcr.pr.rcrur....c..p..r.rr.",
                        ".rbgg...r..r...rr.pa....r...r...p.pc....c.b..c",
                        "rc.rc.c..pcrc.ru........gpb.......g...u.r...r.",
                        ".gc.rc.......cugub.................ap.........",
                        ".r...cr..ccp.......................p..cgrr.a..",
                        "r.c.r..rp.pcu.........................r.cc..r.",
                        ".c.p.c..c...........................ap.......c",
                        "b.cccc..cbu.........................u..cc.cc.r",
                        "..rcbr..p...........................b...rc.cr.",
                        ".ccp.c.......................................r",
                        ".b.....u.............................r...c..rb",
                        "...ccc...............................a..b..c..",
                        "g.rr...p............................u.....c.rr",
                        "c..c...............................pc..a.c....",
                        ".r.....p............................p.r..r....",
                        ".u...b..a..........................bccc..u....",
                        "cc....ac...........................u....ca.bc.",
                        ".r.p.r.prup........................gp.b..c....",
                        "..cgcp.r..g..........................bup...p..",
                        "....pr....r...u....................u.cp..r.r.r",
                        ".c.rrcc.r....pg...................p..r..rrccu.",
                        ".pc................................c..r.......",
                        "c.ra.....p.....c.................paprc.g...rc.",
                        ".....carb..p....................a.rp....c.c..r",
                        "c.cr.c..u....c.bpp..............uur.....p...r.",
                        "cpr........c....r...........g.cc.cpc..rr....br",
                        ".r.r.rc.r.c.r....r...............r.........c..",
                        "rcc.c.r....cr...r...........upr.b..rc..r...u.c",
                        "c......rcc.c.rc..pg.........b..b........ra.r.r",
                        "ruc.cc...c.cc..ba............cc..g.r..bcrr....",
                        "..c....cr..r...r.rr..................b......c.",
                        "..b.c.cra..c..c..............rccr.g...rrra....",
                        "c.rr...rr.r.c.................r......c.rc.rr..",
                        "...r..r....pc.crc.r.c...c..c.cbu....c.....crb.",
                        ".......rc..r.g.......c...p.....c..r..r.c...r..",
                        ".c.b...g....c..cr....p....r..r.b.c...pcr.r...."]}},
              {id: 'mountain', name: 'Mountain lake', says: 'Frozen except in summer', unlock: {level: 30}, frozen: true,
                map: {cell: 20, start: [30, 40], mooring: [27, 31], porch: [33, 41],
                      rows: [
                        "...............2......................................2...",
                        "................................4..................3......",
                        "....................................2.2...................",
                        "...................3.......................4....6....2....",
                        "...................................................6......",
                        "........................~~~~..............................",
                        "......3..1........3...~~~~~~~~........1.1.................",
                        ".....................~~~~~~~~~~...........................",
                        "..4..................~~~~~~~~~~~.....................6....",
                        "....................~~~~~~~~~~~~~........4................",
                        "........1..........2~~~~~~~~~~~~~~...................6...2",
                        "...................~~~~~~~~~~~~~~~~~......................",
                        "...................~~~~~~~~~~~~~~~~~~~~~~~................",
                        "...................~~~~~~~~~~~~~~~~~~~~~~~~~~2......1.....",
                        "..................~~~~~~~~~~~~~~~~~~~~~~~~~~~~............",
                        ".................~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~.........4.",
                        "................~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~...........",
                        "...............~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~..........",
                        "...6....3.....~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~..........",
                        ".............~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~..........",
                        ".............~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~..........",
                        "............~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~.........",
                        "............~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~.........",
                        "............~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~..........",
                        "..55........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~..........",
                        "...5..2.....~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~.....4.5..",
                        ".............~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~5.........",
                        ".............~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~..........",
                        ".............~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~...3....5.",
                        "..............~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~...........",
                        ".............3~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~..3........",
                        "............3..~~~~~~~~~~~~~BB~~~~~~~~~~~~~~~~.6..........",
                        "4..............~~~~~~~~~~~~~BB~~~~~~~~~~~~~~~.............",
                        "................~~~~~~~~~~~~BB~~....~~~~~~~..............1",
                        ".............4..~~~~~~~~~~~~BB~......................3....",
                        ".................~~~~~~~~~~~BB.....................5......",
                        ".....1...........~~~~~~~~~~~BB......1...........63........",
                        "..........5.......~~~~~~~~~.........3................4....",
                        ".............6......~~~~~.......SSS.......................",
                        "................................SSS.......................",
                        "................................SSS.......................",
                        "..........2.......................................5.......",
                        "..........................................................",
                        ".........5................................2...............",
                        "..................................................4......3",
                        "............6.............1..................1.......5....",
                        "..........................................6...............",
                        "...............1....................65....................",
                        "..............4..............................2............",
                        ".........................................................."],
                      things: [
                        "c..y.y.u.....y....y.....c.....ucyy......gy.......gr....r.r",
                        ".b........rp....yyy..c.........b.c......c..r......y...a..y",
                        "c........y.....r....g.p........r.....c..b..y...y...p.y.r.u",
                        "carp....y...c.......c.......c......c.r..ra..c.............",
                        "....y.cc.cc.y.ay..a..y....a...yp..yrur.r.b.......y..y..c.p",
                        "y.....p....y..y.r..................cy.r........yy.y.......",
                        "p...r..y..r....g...................c....................b.",
                        "....g.....b.c..y...............gp..a....y.grr..yy........r",
                        ".y...ay.......u..b...................cr...prrc...c........",
                        "y...a.y.u.....up.r................uu..a.....yy.rur...yc.p.",
                        "...bb..r.......y..u................p........r.............",
                        ".y..yy...r.....r.c...................g..........cy.c.cyrc.",
                        ".y.y..r..y...ba...a........................b..rr.......y..",
                        "....rg....y......pu...........................g...ba......",
                        "..ury........puyg...................................c.y.y.",
                        "r...uy............................................c...yy.c",
                        "..r....r.cc.......................................r...c...",
                        "......yc......u..................................cr.......",
                        "..y...c.....p......................................c......",
                        ".ya.gu.r.r........................................b..cr...",
                        "..c....rb..g........................................p.r...",
                        "..yg..............................................r.......",
                        ".ry..y..br.........................................g....cp",
                        ".yy..ag............................................b.c...u",
                        "y.....uc.c......................................g..y.c..y.",
                        "....r....c.b.......................................r..r...",
                        ".ua..rrc..yu..........................................c...",
                        "y...y.r.b...............................................pr",
                        "....a..y.ccgg.......................................yb.y..",
                        "....p................................................yr...",
                        "......y.....y...................................r...r...gy",
                        "r.....y....b.u...................................r.cr..r..",
                        ".....y.....r..a.................................c..yy..r.r",
                        ".y.y..y...yc.cb............................u....gyr.r..y..",
                        "....y...................................a...r......y....ry",
                        ".c..y..c.....yr.p...................r..r.............y....",
                        "...c.....gyc.ra......................................b....",
                        ".y..b...rr...c.r.p......................b..y..r..gyy....r.",
                        "..cc.ca....y...y..uu.................yr....rgy....yyyc....",
                        "...y.r....c.........gub...............................yr..",
                        ".r.y..y.ry.......r..c................y....c....c.....rc.b.",
                        "..r.b..rc...b...........................y..y.c...c........",
                        "....y.yg..y....ca.....y.............r..y.y.r..y.r.u.....b.",
                        ".p.y.c.yc.........ccr.r.r.............y.r....y.....cc.ca..",
                        "..y...g..r.....y...ry..c..............y..g....c...........",
                        ".y..y............b....r........y..........py...r....y..c..",
                        "y......y.y.c.........y....y..py......ar.g....y..u....g.yu.",
                        ".cc...r...y.rc....r.yp..a......cyr.y...............r..r..b",
                        "....y.....y..y.y......g.ygy...u....r..yyy..yu.......c..y..",
                        "yy......y........yuy.....pc...y.uyg.....y.........rc..yc.."]}},
            ],
            // ---- The fish market (see POND.market): each day "hot" kinds sell (and trade for tickets) for hotMult ×,
            // and "glut" kinds for glutMult × (picked the same for everyone that day, from fish you can reach).
            market: {hot: 2, hotMult: 2, glut: 1, glutMult: 0.5},
            // ---- Fish moods (see POND.mood): how much more often a kind bites when (dawn: dawn and dusk; night;
            // day; rain; fog; wind; calm: a clear, still day; storm: rain and wind together). The fish log's
            // forecast lists who's biting now. Kinds not listed keep their normal pace.
            moods: {
              fish:   {day: 1.4, calm: 1.3},   bream: {rain: 1.8, fog: 1.4},   trout: {wind: 2, dawn: 1.6},
              pike:   {dawn: 2.6, fog: 1.5},   eel:   {night: 1.6, storm: 2.2}, carp: {rain: 2.5, calm: 1.3},
              glowfin: {night: 1.8},          goldenCarp: {calm: 2, day: 1.3}, icePerch: {day: 1.5},
              burbot: {night: 2, storm: 1.5}, arcticChar: {wind: 1.8, dawn: 1.5},
              grayling: {calm: 1.8, day: 1.3}, barbel: {rain: 2, night: 1.4}, salmon: {rain: 2.2, dawn: 1.6},
              caveFish: {}, crystalEel: {},  brookTrout: {wind: 1.7, dawn: 1.5}, lakeTrout: {fog: 1.8, storm: 1.6},
            },
            // ---- The aquarium (a Base part): slots fish can live in; each kind adds its bonus (bonusKinds) while
            // it's in the tank. A kind not listed adds "other". Putting one in uses one from your inventory; taking
            // it out gives it back.
            tank: {slots: 4, other: {fish: 1},
              bonus: {fish: {coins: 2}, bream: {sell: 2}, trout: {xp: 1}, pike: {atk: 3}, eel: {speed: 2}, carp: {coins: 4},
                      glowfin: {gems: 3}, goldenCarp: {sell: 6}, icePerch: {def: 2}, burbot: {hp: 6}, arcticChar: {xp: 2},
                      grayling: {workers: 2}, barbel: {power: 2}, salmon: {power: 4}, caveFish: {gems: 2}, crystalEel: {gems: 5},
                      brookTrout: {speed: 2}, lakeTrout: {def: 4}}},
            // ---- Legendary fish quests: a trophy only turns up once you've found its clues (clues of them). Clues
            // come from bottles (bottle: the chance one holds a clue), old crates (crate), your boats' catches (boat,
            // each), and finishing a day's tasks (task). A clue goes to an unfinished trophy, the first ones first.
            quest: {clues: 3, bottle: 0.6, crate: 0.35, boat: 0.004, task: 1},
            // ---- The bait bench (in the Tackle window): make bait from what you catch and gather. inputs: what one
            // batch takes; n: how many it makes. The baits themselves are in CFG.bait (made: never at the shop).
            baitBench: [
              {item: 'scalePaste', inputs: {fishScale: 3, berries: 2},  n: 5},
              {item: 'roeBait',    inputs: {fish: 2, seaweed: 3},      n: 5},
              {item: 'oilBall',    inputs: {fishOil: 1, mushroom: 2},  n: 4},
            ],
            // ---- Water events: now and then (every, seconds, while you fish) something happens at the water you're
            // at, for "seconds": bite (bites × as soon), rare (rare fish × as often), boost (those kinds × as often),
            // more (extra fish swim in). waters: where it can happen (none: anywhere).
            events: {every: [240, 540],
              list: [
                {id: 'frenzy', name: 'Feeding frenzy', says: 'The fish are biting like mad!', seconds: 60, bite: 3, more: 5},
                {id: 'golden', name: 'Golden hour', says: 'Rare fish are about', seconds: 75, rare: 3, more: 2, waters: ['lake', 'mountain']},
                {id: 'run', name: 'Salmon run', says: 'Salmon are swimming up the river!', seconds: 90, boost: {salmon: 8, barbel: 2}, more: 6, waters: ['river']},
                {id: 'glow', name: 'Glowing pool', says: 'The pool lights up: glowfins and crystal eels', seconds: 90, boost: {glowfin: 6, crystalEel: 3}, rare: 2, more: 4, waters: ['cave']},
                {id: 'shoal', name: 'A big shoal', says: 'A shoal of small fish comes in', seconds: 70, boost: {fish: 4, grayling: 3, icePerch: 3, brookTrout: 3}, bite: 1.6, more: 8},
              ]},
            // ---- The fishing journal (the fish log): a kind's page is finished with "catches" of it and a gold
            // medal; each finished page adds pageBonus (bonusKinds) for good. Achievements pay fish tickets once.
            journal: {catches: 10, pageBonus: {fish: 1}},
            achievements: [
              {id: 'catch100',  name: 'Busy angler',    says: 'Catch 100 fish',                  stat: 'caught', n: 100,  pay: 5},
              {id: 'catch1000', name: 'Old salt',       says: 'Catch 1,000 fish',                stat: 'caught', n: 1000, pay: 20},
              {id: 'night25',   name: 'Night owl',      says: 'Catch 25 fish at night',          stat: 'night',  n: 25,   pay: 5},
              {id: 'release20', name: 'Catch and release', says: 'Let 20 fish go',               stat: 'released', n: 20, pay: 5},
              {id: 'event10',   name: 'Right on time',  says: 'Catch 10 fish during water events', stat: 'event', n: 10,  pay: 6},
              {id: 'waters',    name: 'Wanderer',       says: 'Catch a fish at every water',     stat: 'waters', n: 4,    pay: 8},
              {id: 'big20',     name: 'A real whopper', says: 'Land a fish of 20 kg or more',    stat: 'big',    n: 20,   pay: 6},
              {id: 'trophy3',   name: 'Legend hunter',  says: 'Catch 3 trophy fish',             stat: 'trophies', n: 3,  pay: 10},
              {id: 'pages5',    name: 'Journal keeper', says: 'Finish 5 journal pages',          stat: 'pages',  n: 5,    pay: 10},
              {id: 'tank',      name: 'Fish keeper',    says: 'Fill the aquarium',               stat: 'tank',   n: 4,    pay: 6},
              {id: 'bench10',   name: 'Bait maker',     says: 'Make bait 10 times',              stat: 'bench',  n: 10,   pay: 4},
            ],
            buzz: {tell: [18, 40, 18], jump: 30, tense: 0.8, tight: [45, 30, 45], snap: [70, 40, 140], gone: 45, trophy: [30, 60, 30, 60, 30]},
            // Trophy fish: now and then (every [from, to] seconds while you're at the lake) a big shadow swims in far
            // out: one named fish of a kind you can catch, much stronger (power ×). Each can be caught once; it
            // gives "reward" and a place in the fish log.
            trophy: {every: [150, 360], power: 1.9, reward: {gold: 4000, chest: 1, gem: 1}},
            trophies: [
              {fish: 'fish',  name: 'Big Blue',      kg: 1.2},  {fish: 'bream', name: 'Old Brass',     kg: 4.2},
              {fish: 'trout', name: 'Rainbow Ruth',  kg: 6.5},  {fish: 'pike',  name: 'Jaws of the Reeds', kg: 19},
              {fish: 'eel',   name: 'The Black Rope', kg: 7},   {fish: 'carp',  name: 'Old Whiskers',  kg: 28},
              {fish: 'glowfin', name: 'Moonlamp',    kg: 3.4},  {fish: 'goldenCarp', name: 'The Sun King', kg: 5},
              {fish: 'icePerch', name: 'Frostfin',   kg: 2.4},  {fish: 'burbot', name: 'The Grumbler',  kg: 9},
              {fish: 'arcticChar', name: 'Red Aurora', kg: 12},
              {fish: 'salmon', name: 'Old Silverback', kg: 22}, {fish: 'crystalEel', name: 'The Pale Queen', kg: 8},
              {fish: 'lakeTrout', name: 'Grandfather Grey', kg: 24},
            ],
            // Time and weather (the forest's clock): night fish (time: 'night') only bite at night; dawn fish
            // ("dawn") bite dawnBoost × as often at dusk and dawn. Rain: bites rainBite × as soon. Fog: rare fish
            // fogRare × as often. Winter: the lake freezes (you fish through holes; only winter fish and those
            // marked "ice"), and boats become ice-fishing spots.
            nightOnly: 0.5, dawnBoost: 3, rainBite: 0.7, fogRare: 1.5,
            // The fish log's medals: bronze, silver and gold sizes (that share of the way from a kind's smallest to
            // its biggest), each giving "bonus" % chance of an extra fish (see CFG.bonusKinds.fish).
            medals: {bronze: 0.5, silver: 0.72, gold: 0.9, bonus: {bronze: 1, silver: 1, gold: 2}},
            // The weekly contest: one kind each week (the same for everyone), biggest wins. Three rivals with sizes
            // set by the week. Places 1-3 at the end of the week get "rewards" (in the Inbox).
            contest: {rivals: ['Old Pete', 'Marla', 'Captain Gill', 'Young Tam', 'Hilde'], at: [0.55, 0.72, 0.86],
                      rewards: [{rareTicket: 1, gold: 6000, fishTicket: 6}, {workerTicket: 2, gold: 3000, fishTicket: 4}, {workerTicket: 1, gold: 1000, fishTicket: 2}]},
            // Fish tickets earned while fishing:
            // newKind / newRare: the first catch of a kind (a rare kind). record: beating your heaviest of a kind.
            // medal: reaching a medal size (each medal once). trophy: landing a trophy fish. perfect: chance of one on a
            // perfect hook. bottle: now and then a bottle bobs on the water (every [a, b] seconds, for "seconds"),
            // cast onto it for n tickets; "far" of them drift out where only a boat reaches. crate: an old crate on the
            // line (an odd catch, crateWeight of them) holds n tickets "chance" of the time (else a little gold).
            // spot: a shimmering ticket spot (every [a, b] seconds, for "seconds", "radius" wide): each catch from it
            // +1. daily: "tasks" tasks a day from the shop, each paying "pay". milestone: every "every" kinds in your
            // log pays n; all the night, winter or rare fish pays "group". boatJob: chance per boat catch. trade: at the
            // shop, fish worth "trade" gold for a ticket (10 Bluegill, 1 Golden carp).
            tickets: {newKind: 1, newRare: 3, record: 1, medal: {bronze: 1, silver: 2, gold: 3}, trophy: 5, perfect: 0.15,
                      bottle: {every: [90, 200], seconds: 50, n: [1, 3], far: 0.4, reach: 12},
                      crate: {chance: 0.4, n: [1, 2], gold: [20, 80]}, crateWeight: 12,
                      spot: {every: [120, 260], seconds: 45, radius: 32},
                      daily: {tasks: 3, pay: [2, 5]},
                      milestone: {every: 5, n: 5, group: 5},
                      boatJob: 0.03, trade: 150},
            // Chum (made at Crafting): thrown where you fish, for "seconds" fish crowd in (pull × as many swim in
            // nearby) and bite bite × as soon within "radius".
            chum: {seconds: 60, bite: 0.5, radius: 40},
            // Boat jobs (tap a boat to give it one): line (as before), net (n small fish at a time: Fishing level
            // up to "level", no rare ones), deep (only fish from far out, rare × as often, bigger), diver (odd
            // catches, and now and then a treasure chest). every: × how long a catch takes.
            boatJobs: {
              line:  {name: 'Line', text: 'One fish at a time', every: 1},
              net:   {name: 'Net', text: 'Several small fish at once', every: 1.4, n: [2, 4], level: 12},
              deep:  {name: 'Deep line', text: 'Fewer fish, bigger and rarer, from far out', every: 1.6, minDepth: 0.5, rare: 2},
              diver: {name: 'Treasure diver', text: 'Odd catches, and now and then a chest', every: 2, chest: 0.015},
            },
            // Each boat's rower has a trait (picked at random the first time, kept in S.boatTraits): time (× how long a
            // catch takes; night / day: only then), away (× that while you're away from the lake), rare (× rare fish),
            // tickets (× the chance of a fish ticket), row (× rowing speed between spots).
            boatTraits: [
              {id: 'patient',     name: 'Patient',      says: 'Catches 20% sooner', time: 0.8},
              {id: 'nightAngler', name: 'Night angler', says: 'Much quicker at night, a little slower by day', night: 0.65, day: 1.15},
              {id: 'lucky',       name: 'Lucky',        says: 'Rare fish twice as often, but 10% slower', rare: 2, time: 1.1},
              {id: 'chatty',      name: 'Chatty',       says: '15% slower, but finds fish tickets three times as often', time: 1.15, tickets: 3},
              {id: 'sleepy',      name: 'Sleepy',       says: "20% slower while you watch, 25% quicker while you're away", time: 1.2, away: 0.625},
              {id: 'strong',      name: 'Strong rower', says: 'Rows twice as fast between spots', row: 2},
            ]},

  // Bait (picked with the Bait button at the pond; one is used up each time a fish is hooked): bite = how much
  // sooner fish bite, rare = how much more often rare fish swim in, big = bigger fish. Glowcap brings Glowfins.
  bait: [
    {item: 'seaweed',  bite: 0.8,  rare: 1,   big: 1,    says: 'bites a little sooner'},
    {item: 'berries',  bite: 0.7,  rare: 1,   big: 1,    says: 'bites sooner'},
    {item: 'mushroom', bite: 0.6,  rare: 1,   big: 1.25, says: 'bites sooner, bigger fish'},
    {item: 'glowcap',  bite: 0.6,  rare: 2,   big: 1,    says: 'rare fish, and Glowfins'},
    {item: 'goldleaf', bite: 0.5,  rare: 5,   big: 1.25, says: 'many more rare fish'},
    // Live bait: a Bluegill on the hook. Pike and Eel love it (boost: × as often), and they come bigger.
    // (live: never sold at the shop; trophy: trophy fish turn up that much sooner)
    {item: 'fish',     bite: 0.8,  rare: 1,   big: 1.3,  boost: {pike: 4, eel: 3}, live: true, trophy: 1.6, says: 'live bait: Pike and Eel love it, trophies come sooner'},
    {item: 'icePerch', bite: 0.8,  rare: 1,   big: 1.3,  boost: {burbot: 4, arcticChar: 2}, live: true, trophy: 1.6, says: 'live bait: Burbot and Arctic char love it, trophies come sooner'},

    // Made at the bait bench (CFG.fishing.baitBench; made: never at the shop).
    {item: 'scalePaste', bite: 0.5, rare: 1,  big: 1.1,  made: true, says: 'bites much sooner'},
    {item: 'roeBait',    bite: 0.65, rare: 1, big: 1.15, boost: {trout: 3, salmon: 3, brookTrout: 3, lakeTrout: 2, grayling: 2}, made: true, says: 'trout and salmon love it'},
    {item: 'oilBall',    bite: 0.7, rare: 2.5, big: 1.2, trophy: 1.5, made: true, says: 'rare fish, and trophies sooner'},
  ],

  // ---- Cooking ----
  // Like smelting: each recipe takes "cost" of its input and "seconds" to cook; up to cookSlots at once.
  // Raw meat has no source yet (Hunting will bring it).
  cookSlots: 3,
  // Cooking needs a fire: each fuel item (an Oak log) burns for secondsEach while something is cooking.
  // With the fire out, cooking pauses until more logs are added.
  cookFuel: {item: 'oakLog', secondsEach: 60},
  charcoalFuel: {item: 'charcoal', secondsEach: 240},   // (charcoal, when you have it, goes on instead: it burns 4× as long)
  cooking: [
    {id:'cookedFish', name:'Cooked fish', input:'fish', cost:1, seconds:10, value:35, xp:5, colors:['#5a2e12', '#b8743a', '#e6b37a']},
    {id:'cookedMeat', name:'Cooked meat', input:'meat', cost:1, seconds:15, value:50, xp:8, colors:['#4a2410', '#9a5527', '#d08a4f']},
    {id:'omelette',   name:'Omelette',    input:'egg',  cost:2, seconds:12, value:90, xp:10, colors:['#a07010', '#f2c84a', '#fff0a0']},   // (eggs from the Ranch)
  ],
  meatItems: [
    {id:'meat', name:'Raw meat', value:10, colors:['#6e1d1d', '#c94a4a', '#ef8f8f']},
  ],

  // Fish items (from Fishing). colors = dark, main, highlight of the placeholder picture.
  // level = the Fishing level they start swimming in at; weight = how often (rare ones more with bait); kg = the size
  // range (for the fish log); pull = how hard they fight; depth = where in the water they swim (0 top, 1 bottom);
  // bait = only with that bait. xp per catch.
  fishItems: [
    {id:'fish',       name:'Bluegill',    value:15,  xp:10, level:1,  weight:50, kg:[0.1, 0.6], pull:0.6, depth:[0.1, 0.6], likes:['reeds', 'shallows'], fight:'darter', ice:true, colors:['#2b3a44', '#9fb3c2', '#d6dde4']},
    {id:'bream',      name:'Bream',       value:25,  xp:14, level:5,  weight:35, kg:[0.4, 2.5], pull:0.8, depth:[0.5, 1],   likes:['open', 'drop'], oil:true, fight:'heavy',  colors:['#5a4a22', '#9a8240', '#d0c078'], boat:true},
    {id:'trout',      name:'Trout',       value:40,  xp:20, level:12, weight:25, kg:[0.5, 4],   pull:1,   depth:[0, 0.5],   likes:['drop', 'shallows'], fight:'darter', time:'dawn', colors:['#5a3a5a', '#a8789a', '#e8c4cc']},
    {id:'goldenCarp', name:'Golden carp', value:500, xp:80, level:15, weight:2,  kg:[0.3, 3],   pull:1.2, depth:[0, 1],     likes:['shallows', 'reeds'], fight:'jumper', colors:['#8a5a00', '#e8a820', '#ffe080'], rare:true},
    {id:'pike',       name:'Pike',        value:80,  xp:30, level:20, weight:15, kg:[1, 12],    pull:1.4, depth:[0.2, 0.8], likes:['reeds', 'drop'], fight:'jumper', ice:true, colors:['#2a4a22', '#4f7a35', '#a0c070']},
    {id:'glowfin',    name:'Glowfin',     value:400, xp:70, level:25, weight:20, kg:[0.2, 2],   pull:1.3, depth:[0.6, 1],   likes:['deep'], oil:true, waters:['lake', 'cave'], fight:'darter', time:'night', colors:['#1a4a6a', '#3ac0d0', '#b0fff0'], bait:'glowcap', boat:true},
    {id:'eel',        name:'Eel',         value:110, xp:40, level:28, weight:12, kg:[0.5, 4],   pull:1.6, depth:[0.7, 1],   likes:['bridge', 'deep'], oil:true, fight:'diver',  time:'night', ice:true, colors:['#1e2a1e', '#3e4e34', '#728262'], boat:true},
    {id:'carp',       name:'Carp',        value:150, xp:50, level:35, weight:10, kg:[2, 20],    pull:1.8, depth:[0.6, 1],   likes:['open', 'deep'], oil:true, fight:'diver',  colors:['#6a3a12', '#b0682a', '#e0a860'], boat:true},
    // Only in winter, through the ice (not in the collection book's Fish set, so it stays finished).
    {id:'icePerch',   name:'Ice perch',   value:60,  xp:24, level:8,  weight:40, kg:[0.2, 1.5], pull:0.9, depth:[0, 0.6],   likes:['shallows', 'drop'], waters:['lake', 'mountain'], fight:'darter', winter:true, colors:['#2a3a4a', '#7aa0b8', '#dff0fa']},
    {id:'burbot',     name:'Burbot',      value:140, xp:45, level:22, weight:18, kg:[0.5, 6],   pull:1.5, depth:[0.5, 1],   likes:['deep', 'bridge'], oil:true, waters:['lake', 'mountain'], fight:'diver',  winter:true, colors:['#2e2a1a', '#6a5e3a', '#b8a878'], boat:true},
    {id:'arcticChar', name:'Arctic char', value:300, xp:65, level:30, weight:8,  kg:[1, 8],     pull:1.6, depth:[0.3, 1],   likes:['deep', 'drop'], oil:true, waters:['lake', 'mountain'], fight:'jumper', winter:true, colors:['#4a1a1a', '#c84a3a', '#f8c0a0']},
    // Other waters (see fishing.waters):
    {id:'grayling',   name:'Grayling',    value:70,  xp:26, level:15, weight:30, kg:[0.3, 1.8], pull:1,   depth:[0, 0.6],   likes:['drop', 'shallows'], fight:'darter', waters:['river'], colors:['#3a3a5a', '#8a8ab0', '#d0d0f0']},
    {id:'barbel',     name:'Barbel',      value:120, xp:38, level:18, weight:20, kg:[1, 8],     pull:1.5, depth:[0.4, 1],   likes:['deep', 'bridge'], oil:true, fight:'heavy', waters:['river'], colors:['#4a3a1a', '#9a7a3a', '#d8c088']},
    {id:'salmon',     name:'Salmon',      value:350, xp:70, level:24, weight:6,  kg:[2, 14],    pull:1.8, depth:[0.3, 1],   likes:['drop', 'open'], oil:true, fight:'jumper', waters:['river'], colors:['#4a2a3a', '#c87a8a', '#f0d0d8'], rare:true},
    {id:'caveFish',   name:'Blind cave fish', value:90, xp:30, level:20, weight:35, kg:[0.1, 0.8], pull:0.9, depth:[0, 1], likes:['shallows', 'reeds'], fight:'darter', waters:['cave'], colors:['#6a5a6a', '#e8d8e8', '#ffffff']},
    {id:'crystalEel', name:'Crystal eel', value:600, xp:90, level:28, weight:6,  kg:[0.5, 5],   pull:1.7, depth:[0.5, 1],   likes:['deep'], oil:true, fight:'diver', waters:['cave'], colors:['#2a4a6a', '#7ad0f0', '#e0ffff'], rare:true},
    {id:'brookTrout', name:'Brook trout', value:90,  xp:32, level:30, weight:30, kg:[0.3, 2.5], pull:1.1, depth:[0, 0.7],   likes:['reeds', 'drop'], fight:'darter', waters:['mountain'], colors:['#2a3a2a', '#6a8a4a', '#e0a040']},
    {id:'lakeTrout',  name:'Lake trout',  value:200, xp:55, level:32, weight:18, kg:[2, 15],    pull:1.7, depth:[0.5, 1],   likes:['deep'], oil:true, fight:'diver', waters:['mountain'], ice:true, colors:['#3a3a3a', '#8a9aa0', '#d8e0e0']},
  ],
  // Every fish cooks into Cooked fish at Cooking (the Bluegill's recipe is in cooking above).
  fishCooking: [
    {id:'cookBream',      gives:'cookedFish', input:'bream',      cost:1, seconds:10, xp:6},
    {id:'cookTrout',      gives:'cookedFish', input:'trout',      cost:1, seconds:12, xp:8},
    {id:'cookPike',       gives:'cookedFish', input:'pike',       cost:1, seconds:15, xp:10},
    {id:'cookEel',        gives:'cookedFish', input:'eel',        cost:1, seconds:15, xp:12},
    {id:'cookCarp',       gives:'cookedFish', input:'carp',       cost:1, seconds:18, xp:14},
    {id:'cookPerch',      gives:'cookedFish', input:'icePerch',   cost:1, seconds:12, xp:8},
    {id:'cookBurbot',     gives:'cookedFish', input:'burbot',     cost:1, seconds:15, xp:12},
    {id:'cookChar',       gives:'cookedFish', input:'arcticChar', cost:1, seconds:18, xp:14},
    // Fish meals: two of a fish make a meal that works as a boost (see the meals in boosts).
    {id:'cookBreakfast',  gives:'mealTrout', input:'trout',      cost:2, seconds:25, xp:16},
    {id:'cookGlowSoup',   gives:'mealGlow',  input:'glowfin',    cost:2, seconds:40, xp:40},
    {id:'cookEelStew',    gives:'mealEel',   input:'eel',        cost:2, seconds:30, xp:24},
    {id:'cookCarpFeast',  gives:'mealCarp',  input:'carp',       cost:2, seconds:35, xp:28},
    {id:'cookPikePie',    gives:'mealPike',  input:'pike',       cost:2, seconds:30, xp:20},
    {id:'cookCharPlank',  gives:'mealChar',  input:'arcticChar', cost:2, seconds:35, xp:28},
  ],
  // Odd catches: sometimes a bite is something else (weight = how often). Their own items, or ones from elsewhere.
  oddItems: [
    {id:'seaweed', name:'Seaweed',            value:4},
    {id:'oldBoot', name:'Old boot',           value:3},
    {id:'tinCan',  name:'Tin can',            value:5},
    {id:'bottle',  name:'Message in a bottle', value:300},
    {id:'oldCrate', name:'Old crate',         value:10},   // (opened on the spot: see fishing.tickets.crate)
    // Materials from fish (see fishing.materials): scales for tackle at the fishing shop, oil for the Herbalist.
    {id:'fishScale', name:'Fish scale',        value:6},
    {id:'fishOil',   name:'Fish oil',          value:20},
    {id:'scalePaste', name:'Scale paste',      value:4},
    {id:'roeBait',   name:'Roe bait',          value:6},
    {id:'oilBall',   name:'Oil ball',          value:10},
  ],
  oddCatches: [['seaweed', 35], ['oldBoot', 25], ['tinCan', 20], ['bottle', 8], ['emerald', 6], ['chest', 4], ['workerTicket', 2], ['oldCrate', 12]],

  // ---- Woodcutting (the forest window: an endless field, seen from behind and above) ----
  // Sizes and speeds in art pixels. The field is made in chunks of 16×16 tiles: paths of short grass (pathTiles, a
  // 3×3 sheet of 16×16 tiles) through thick grass (thickTile), with treesPerChunk trees and rocksPerChunk rocks
  // on the thick grass. Only Workers chop: each walks in 8 directions to the nearest tree and chops it (a progress
  // bar shows what's left; how long: each tree kind's chop); the tree stays a stump and gives "gives" (+1 Oak log).
  // Trees don't grow back: when none are left nearby, the Workers walk on ahead together to fresh ones.
  forest: {treesPerChunk: 8, rocksPerChunk: 2, bushesPerChunk: 3, bushDrops: [60, 30, 10],   // bushes: broken like rocks, dropping 1-3 of the region's forest finds
           tree: SPRITES.oakTree, stump: SPRITES.oakStump, treeW: 32, treeH: 43,
           pathTiles: SPRITES.grassPath, thickTile: SPRITES.grassThick,
           decorTiles: SPRITES.grassDecor, decorCount: 6, decorChance: 0.08,   // pebbles, flowers and leaves: the first 6 tiles of a 3×3 sheet, on this share of thick grass tiles
                                                                    // (tiles 7 and 8, the big rocks, are left out: big rocks are the ones you can break, below)
           waterTiles: SPRITES.water, ponds: [0, 2],             // puddles and lakes (3×3 sheet like the paths): 0 to 2 per chunk
           stand: 8, speed: 24, gives: {oakLog: 1},   // stand: a Worker chops standing 2 + stand/2 below a tree; speed: walking
           logDrops: [40, 30, 20, 10],   // a felled tree drops 1, 2, 3 or 4 logs (these are the chances, out of 100)
           logFly: 0.5,                  // seconds a log flies out of the stump (then a little bounce); a Worker has to
                                         // walk over and pick it up
           logPull: 16, logPullSpeed: 90, // a log on the ground closer than logPull pixels to someone slides over to them
                                         // (logPullSpeed pixels a second, speeding up) and is picked up
           // Rocks: each on a thick-grass tile. Workers break them too: rockHits hits, rockGap seconds apart.
           // After the 2nd hit it looks cracked; on the last it's gone.
           rockHits: 3, rockGap: 0.7,
           rockGives: 'rock', rockDrops: [50, 30, 15, 5],   // a broken rock drops 1 to 4 Rocks (a little fewer than a tree's logs);
                                                            // they're picked up like logs
           rock: SPRITES.rock, rockCracked: SPRITES.rockCracked, rockGrass: SPRITES.grassUnderRock,
           // The rocks' own progress bar: smaller (3 segments, one per hit). You can tap rocks too: one hit per tap.
           rockBar: {empty: SPRITES.barSmallEmpty, full: SPRITES.barSmallFull, width: 16, height: 9, first: 3, pitch: 3}},

  // The forest's world (see FWORLD).
  forestWorld: {
    // A day lasts "day" seconds. dusk: where in the day (0 to 1) dusk starts and night falls, then where
    // dawn starts and day is back.
    day: 480, dusk: [0.55, 0.62, 0.9, 0.97],
    nightGlowcap: 0.3,   // at night this share of the forest finds are glowcaps
    fireflies: 14,
    // Weather: how often each comes (weight) and for how long ([from, to] seconds). wind.chop: Workers chop
    // this much faster in the wind.
    weather: {clear: {weight: 5, time: [90, 200]}, rain: {weight: 2, time: [60, 140]}, wind: {weight: 2, time: [60, 140], chop: 0.1}, fog: {weight: 1, time: [50, 110]}},
    // Animals: at most max at once, one every [every] seconds (how likely each kind is). They run (or fly)
    // when a Worker comes within scare pixels, and are gone further than far from the camera. A golden deer
    // (golden: the chance, each time one comes) stays goldenLife seconds; a Worker within chaseFrom pixels
    // chases it (it runs at goldenSpeed × a Worker's speed) and catching it drops a treasure chest and a gem.
    animals: {max: 5, every: [6, 14], kinds: {rabbit: 5, bird: 4, deer: 2}, scare: 36, far: 20 * 16, walkSpeed: 8, runSpeed: 46,
              golden: 0.04, goldenLife: 45, goldenSpeed: 0.85, chaseFrom: 10 * 16},
    // Landmarks: this share of chunks has one. Each gives its gift on the first visit (once per forest).
    landmarks: {chance: 0.1, kinds: {
      ruin:      {name: 'Old ruin',        desc: 'Crumbled stone walls. Something might be buried here.', gift: 'A geode and gems'},
      giantTree: {name: 'Giant tree',      desc: 'An ancient tree, far bigger than the rest.',          gift: '8 logs'},
      shrine:    {name: 'Forest shrine',   desc: 'A glowing stone. Workers feel stronger near it.',      gift: 'Faster chopping for 2 minutes', boost: 120},
      stones:    {name: 'Standing stones', desc: 'Old stones in a ring.',                                gift: 'Woodcutting xp', xp: 40},
      oldCamp:   {name: 'Old campsite',    desc: 'Someone camped here long ago.',                       gift: 'Cooked fish'},
    }},
    // The camp: built level by level (cost: items and gold). It's pitched near the crew and moves along when
    // they're more than follow pixels away. rest: condition a second for a tired Worker resting at the tent;
    // store: the log yard's caps ×; speed: walking ×.
    camp: {follow: 12 * 16, levels: [
      {name: 'Tent',     desc: 'Tired Workers with no food rest here and get their condition back.', rest: 4, cost: {oakLog: 40, gold: 500}},
      {name: 'Campfire', desc: 'Fish Workers catch is cooked straight away.',                          cost: {oakLog: 80, rock: 20, gold: 2500}},
      {name: 'Storage',  desc: 'Logs can pile up 25% higher.',                         store: 1.25,     cost: {oakLog: 150, rock: 50, gold: 10000}},
      {name: 'Lookout',  desc: 'Workers walk 25% faster.',                             speed: 1.25,     cost: {oakLog: 250, rock: 100, gold: 40000}},
    ]},
    // Fishing: idle Workers (nothing to chop, or no axe) go and fish at water within range tiles, now and then
    // (not again for cool seconds), for [time] seconds, catching a fish every [every] seconds.
    fish: {range: 10, cool: 25, time: [12, 22], every: [4, 8]},
    // Rare finds: a sparkle every [every] seconds (more often at night and in fog), for life seconds. Tapped:
    // gold (gold × (1 + Woodcutting level / 5)), maybe a chest / worker ticket / gem.
    rare: {every: [40, 90], life: 15, gold: 60, chest: 0.04, ticket: 0.08, gem: 0.5},
    // Seasons: each lasts seasonDays real days, then the next (spring, summer, autumn, winter). extra: a find
    // that turns up more (this share of finds); finds: finds come this much slower (winter); rare: rare finds
    // this much more often. In winter the rain is snow.
    seasonDays: 3,
    seasons: [
      {id: 'spring', name: 'Spring', desc: 'Blossom on the trees; more herbs', extra: 'herb', share: 0.3},
      {id: 'summer', name: 'Summer', desc: 'Long green days; more berries', extra: 'berries', share: 0.3},
      {id: 'autumn', name: 'Autumn', desc: 'Red and orange leaves; more mushrooms', extra: 'mushroom', share: 0.3},
      {id: 'winter', name: 'Winter', desc: 'Snow everywhere; fewer finds, more rare finds', finds: 1.4, rare: 1.5},
    ],
    // Visitors: one comes every [every] seconds (while you're looking), staying "stay" seconds. The trader swaps
    // your things (give) for others (get). A lost traveller: a Worker takes them to the camp (or a little way on)
    // for gold (gold × (1 + Woodcutting level / 5)) and maybe (ticket) a worker ticket.
    visitors: {every: [180, 360], stay: 120, gold: 150, ticket: 0.25, trades: [
      {give: {oakLog: 25},             get: {cookedFish: 5}},
      {give: {oakLog: 60, rock: 15},   get: {geode: 1}},
      {give: {oakLog: 90, rock: 30},   get: {chest: 1}},
      {give: {oakLog: 150},            get: {workerTicket: 1}},
    ]},
    // Animal friends: feed a rabbit, bird or deer (tap it) "feeds" times with its food and it becomes a friend
    // (at most max), following your Workers about. Each friend: rabbit = finds turn up "finds" faster; bird =
    // rare finds "rare" more often; deer = chopping "chop" faster.
    friends: {feeds: 3, max: 3, food: {rabbit: 'berries', bird: 'berries', deer: 'mushroom'}, finds: 0.1, rare: 0.15, chop: 0.04},
    // Big trees: this share of trees is huge. Slow for one Worker alone (alone × speed): two together chop it at
    // full speed. It takes chop × as long and drops many logs (drops: the chances of 1, 2, ... logs), xp × xp.
    bigTrees: {chance: 0.05, scale: 1.7, alone: 0.35, chop: 4, xp: 5, drops: [0, 0, 0, 0, 0, 2, 3, 3, 2, 1]},
    // Wisps: glowing spirits at night (at most max). A Worker chases one and catching it drops glowcaps.
    wisps: {max: 2, chance: 0.5, speed: 0.7, drops: [0, 2, 1]},
    // Region bosses: each region's boss guards the next region. Its bar fills as trees are felled in the region
    // ("trees" of them); full, the BOSS button calls it. The fight lasts "time" seconds: Workers walk up and hit
    // it every hitEvery seconds (dmg × (1 + Woodcutting level / 10) × their axe's chop × their power); it slams
    // every slamEvery seconds, taking "slam" condition off every Worker within "range". Workers out of condition
    // are down. Time out, or everyone down: it gets away (the BOSS button stays). Beaten: the next region opens,
    // and it drops its loot.
    bosses: {
      greenwood:  {name: 'Old bear',     hp: 400,   trees: 60,  color: '#8a5a2a', eyes: '#ffd84a'},
      marsh:      {name: 'Bog troll',    hp: 1600,  trees: 100, color: '#4a7a3a', eyes: '#ff5a5a'},
      hills:      {name: 'Giant boar',   hp: 5000,  trees: 150, color: '#a8703a', eyes: '#fff'},
      vale:       {name: 'Treant',       hp: 15000, trees: 220, color: '#3a5a2a', eyes: '#7fffd0'},
      elderGrove: {name: 'Ancient stag', hp: 45000, trees: 300, color: '#d8d0c0', eyes: '#b07ae0'},
    },
    bossFight: {time: 90, hitEvery: 1.1, dmg: 6, slamEvery: 4.5, slam: 22, range: 44, loot: {chest: 2, geode: 1}},
    // Visitor quests: a visitor asks for something (give); hand it over and they come back "hours" later with
    // the reward.
    quests: [
      {give: {oakLog: 40},              get: {chest: 1, workerTicket: 1}, hours: 4},
      {give: {oakLog: 30, rock: 20},    get: {geode: 2, chest: 1},        hours: 3},
      {give: {mushroom: 8, berries: 8}, get: {workerTicket: 2},           hours: 6},
      {give: {willowLog: 30},           get: {chest: 2, epicTicket: 1},   hours: 8},
    ],
    // Forest tools (the trader sells them, once): shovel = dig at a visited landmark for buried treasure (once
    // each); net = catch a wisp with a tap, no chasing.
    tools: {
      shovel: {name: 'Shovel', desc: 'Dig at visited landmarks for buried treasure', cost: {oakLog: 120, gold: 5000}},
      net:    {name: 'Net',    desc: 'Catch wisps with a tap',                       cost: {oakLog: 80, gold: 3000}},
    },
    // Links: the Dungeon's best floor makes forest Workers chop faster: chop per floor (at most max).
    links: {chop: 0.001, max: 0.25},
  },

  // Woodcutting's own upgrades (shown in the Upgrades tab while the forest is open). They're bought like
  // the mining ones, with their own counts and prices. Worker: roams for roamSeconds, then walks to the
  // nearest free tree and chops it, then roams again.
  woodUpgrades: [
    {id:'woodWorker', name:'Worker', desc:'Roams the forest, then chops the nearest tree.', base:1500, growth:3, max:5,   // 1.5K, 4.5K, 13.5K, 40.5K, 122K
      roamSeconds:10, forest:true, card:SPRITES.cardWorker},
    // Log piles: each level lets every kind of log pile up perLevel higher.
    {id:'logCap', name:'Log piles', label:'Piles', desc:'Every kind of log can pile up higher.', base:2000, growth:1.7, max:20, logCap:{perLevel:500}, forest:true},
  ],
  // The pond's own upgrades: a Boat with a Worker in it, fishing (see fishing.boat).
  fishUpgrades: [
    {id:'fishWorker', name:'Boat', desc:'A Worker rows around the pond, fishing.', base:4000, growth:3, max:3, pond:true},
    // Your own boat's extras (see CFG.fishing.lake): see fish further, a sonar screen, a faster boat.
    {id:'glasses',    name:'Polarised glasses', label:'Glasses', desc:'See fish under the water further away.', base:6000, growth:4, max:3, pond:true},
    {id:'fishFinder', name:'Fish finder', label:'Finder', desc:'A sonar screen in your boat shows the fish around you.', base:25000, growth:1, max:1, pond:true},
    {id:'fastBoat',   name:'Faster boat', label:'Boat+', desc:'A canoe, then a small motor: row faster.', base:15000, growth:5, max:2, pond:true},
  ],

  // Wood items (from Woodcutting). They go to the inventory and sell for "value" gold.
  // colors = dark, main, highlight and end-ring colours of the placeholder picture.
  wood: [
    {id:'oakLog',    name:'Oak log',    value:10,  colors:['#4a2c14', '#7a4b26', '#a8703f', '#d9b27c']},
    {id:'willowLog', name:'Willow log', value:25,  colors:['#4e4224', '#857245', '#b3a067', '#e2d6a2']},
    {id:'mapleLog',  name:'Maple log',  value:50,  colors:['#55241a', '#8a3f27', '#bb663c', '#ecb88c']},
    {id:'yewLog',    name:'Yew log',    value:90,  colors:['#2a1b12', '#4a3020', '#6e4d36', '#b48c6c']},
    {id:'elderLog',  name:'Elder log',  value:160, colors:['#271a3c', '#47366a', '#7562a4', '#d4c6f0']},
  ],
  // Kinds of tree in the forest, from Woodcutting "level" on (an area mixes every kind you've reached).
  // chop = seconds of chopping (before an axe), log = what it drops, xp = × the Woodcutting xp of an oak.
  // The pictures are the oak's, recoloured: leaves = [hue, saturation ×, lightness ×] (null: as they are),
  // bark = lightness × of the trunk.
  trees: [
    {id:'oak',    name:'Oak',    level:1,  chop:3,  log:'oakLog',    xp:1,   leaves:null,          bark:1},
    {id:'willow', name:'Willow', level:15, chop:5,  log:'willowLog', xp:2,   leaves:[78, 0.9, 1.15], bark:1.15},
    {id:'maple',  name:'Maple',  level:30, chop:8,  log:'mapleLog',  xp:3.5, leaves:[14, 1.2, 1],    bark:0.95},
    {id:'yew',    name:'Yew',    level:45, chop:12, log:'yewLog',    xp:5,   leaves:[150, 0.8, 0.7], bark:0.7},
    {id:'elder',  name:'Elder',  level:60, chop:18, log:'elderLog',  xp:8,   leaves:[275, 1, 1.05],  bark:0.85},
  ],
  // A felled tree may also drop a bird's nest (nestChance) or, rarely, a treasure chest (chestChance).
  // A nest opened (in the Inventory): seeds (most likely), a gem, or a worker ticket; the weights are below.
  nest: {nestChance: 0.04, chestChance: 0.004, seeds: [1, 3], weights: {seeds: 75, gem: 20, workerTicket: 5, bomb: 8, fishTicket: 8}},   // (bomb: a bomb or two)

  // Crops (from the Farm): colors = [dark, main, light, leaf]; shape = which little picture.
  crops: [
    {id:'wheat',      name:'Wheat',      value:6,  shape:'grain', colors:['#8a6a1e', '#d9b44a', '#f4dc8a', '#8a6a1e']},
    {id:'carrot',     name:'Carrot',     value:8,  shape:'root',  colors:['#9a3e10', '#f0812a', '#ffb070', '#3fa34a']},
    {id:'potato',     name:'Potato',     value:9,  shape:'round', colors:['#6a4826', '#a8794a', '#d6ac7a', '#6a4826']},
    {id:'tomato',     name:'Tomato',     value:12, shape:'round', colors:['#7a1410', '#e0372f', '#ff8a7a', '#3fa34a']},
    {id:'cabbage',    name:'Cabbage',    value:20, shape:'round', colors:['#2e6a24', '#7fcf5a', '#c8f0a0', '#2e6a24']},
    {id:'corn',       name:'Corn',       value:18, shape:'grain', colors:['#a8861e', '#ffe14d', '#fff3a8', '#3fa34a']},
    {id:'onion',      name:'Onion',      value:10, shape:'round', colors:['#7a5a8a', '#e8d2f0', '#ffffff', '#3fa34a']},
    {id:'pumpkin',    name:'Pumpkin',    value:45, shape:'round', colors:['#9a4e0a', '#ff9a1f', '#ffc870', '#3fa34a']},
    {id:'strawberry', name:'Strawberry', value:9,  shape:'berry', colors:['#8a0a24', '#ff4a6e', '#ffa0b4', '#3fa34a']},
    {id:'sunflower',  name:'Sunflower',  value:25, shape:'flower', colors:['#6a3a10', '#ffd21f', '#fff08a', '#3fa34a']},
    {id:'apple',      name:'Apple',      value:30, shape:'round', colors:['#7a1010', '#d42d2d', '#ff8a8a', '#3fa34a']},
    {id:'cherry',     name:'Cherry',     value:22, shape:'berry', colors:['#4a0418', '#b0123c', '#f0607a', '#3fa34a']},
    {id:'orange',     name:'Orange',     value:32, shape:'round', colors:['#9a4a00', '#ff8c1a', '#ffc070', '#3fa34a']},
  ],
  // The Farm: fenced areas of plots (cols × rows each, a ground tile between plots), each from Farming "level".
  farm: {areas: [{level: 1}, {level: 10}, {level: 20}], cols: 3, rows: 2,
         plot: SPRITES.farmPlot, fence: SPRITES.fence, ground: SPRITES.farmGround},

  // Planks and beams: logs sawn at the Sawmill (Workshop). Each kind of log has its own.
  // (Made from: see sawmill below; colors as the logs'.)
  lumber: [],
  sawSlots: 3,
  sawmill: [],   // (filled in below from the logs: a plank takes 2 logs, a beam 4)

  // Seeds, planted in the Farm's plots: grow = seconds until it can be harvested, crop = what it gives (yield:
  // from, to of it), xp = Farming xp for the harvest. colors = [packet, the picture on it].
  seeds: [
    {id:'wheatSeed',      name:'Wheat seeds',      value:5,  colors:['#c9a35a', '#f2d16b'], grow:60, crop:'wheat', yield:[2, 4], xp:4},
    {id:'carrotSeed',     name:'Carrot seeds',     value:6,  colors:['#c9a35a', '#f0812a'], grow:90, crop:'carrot', yield:[2, 3], xp:5},
    {id:'potatoSeed',     name:'Potato seeds',     value:6,  colors:['#c9a35a', '#a8794a'], grow:120, crop:'potato', yield:[2, 4], xp:6},
    {id:'tomatoSeed',     name:'Tomato seeds',     value:8,  colors:['#c9a35a', '#e0372f'], grow:180, crop:'tomato', yield:[2, 4], xp:8},
    {id:'cabbageSeed',    name:'Cabbage seeds',    value:8,  colors:['#c9a35a', '#7fcf5a'], grow:240, crop:'cabbage', yield:[1, 2], xp:10},
    {id:'cornSeed',       name:'Corn seeds',       value:10, colors:['#c9a35a', '#ffe14d'], grow:300, crop:'corn', yield:[2, 3], xp:12},
    {id:'onionSeed',      name:'Onion seeds',      value:7,  colors:['#c9a35a', '#e8d2f0'], grow:150, crop:'onion', yield:[2, 4], xp:7},
    {id:'pumpkinSeed',    name:'Pumpkin seeds',    value:14, colors:['#c9a35a', '#ff9a1f'], grow:600, crop:'pumpkin', yield:[1, 2], xp:20},
    {id:'strawberrySeed', name:'Strawberry seeds', value:16, colors:['#c9a35a', '#ff4a6e'], grow:420, crop:'strawberry', yield:[3, 6], xp:16},
    {id:'sunflowerSeed',  name:'Sunflower seeds',  value:12, colors:['#c9a35a', '#ffd21f'], grow:360, crop:'sunflower', yield:[1, 3], xp:14},
    {id:'appleSapling',   name:'Apple sapling',    value:40, colors:['#8a6a3a', '#d42d2d'], grow:1800, crop:'apple', yield:[4, 8], xp:40},
    {id:'cherrySapling',  name:'Cherry sapling',   value:50, colors:['#8a6a3a', '#b0123c'], grow:2400, crop:'cherry', yield:[6, 10], xp:50},
    {id:'orangeSapling',  name:'Orange sapling',   value:50, colors:['#8a6a3a', '#ff8c1a'], grow:2400, crop:'orange', yield:[4, 8], xp:50},
  ],
  // Stone items (from breaking rocks in the forest). colors = dark, main and highlight of its picture.
  stone: [
    {id:'rock', name:'Rock', value:4, colors:['#4a5462', '#6d758d', '#8b93af']},
    {id:'obsidian', name:'Obsidian', value:300, colors:['#120a1e', '#2c1a46', '#6a4c9c']},   // (from obsidian blocks in the mine)
    // From the Mountain quarry (CFG.quarry): cut stone, then minerals (mineral: drawn as a crystal, not a stone).
    {id:'granite',   name:'Granite',   value:12,   colors:['#5a4a4a', '#9a8682', '#c8b4ae']},
    {id:'slate',     name:'Slate',     value:20,   colors:['#22283a', '#3e4a62', '#6a7a96']},
    {id:'marble',    name:'Marble',    value:35,   colors:['#9a9aa6', '#e2e2ea', '#ffffff']},
    {id:'basalt',    name:'Basalt',    value:55,   colors:['#141416', '#2e2e34', '#55555e']},
    {id:'quartz',    name:'Quartz',    value:90,   colors:['#8ab0c4', '#d8f0fa', '#ffffff'], mineral:true},
    {id:'amber',     name:'Amber',     value:160,  colors:['#8a4a0a', '#e89a2a', '#ffd88a'], mineral:true},
    {id:'jade',      name:'Jade',      value:260,  colors:['#1a5a3a', '#3aa86a', '#9ae8b8'], mineral:true},
    {id:'moonstone', name:'Moonstone', value:450,  colors:['#5a6aa0', '#b4c4f0', '#f4f8ff'], mineral:true},
    {id:'starstone', name:'Starstone', value:900,  colors:['#5a2a8a', '#c06ae8', '#ffe0ff'], mineral:true},
  ],

  // ---- Smelting (the Furnace) ----
  // Each bar costs "cost" of its ore and takes "seconds" to smelt. Up to smeltSlots smelts run at once;
  // a smelt set to repeat starts again by itself while there are enough ores. Finished bars go to the
  // inventory, where they sell for "value" gold. Smelts run on real time, so they also finish while
  // the game is closed. colors = outline-dark, main and highlight colours of the placeholder picture.
  smeltSlots: 3,
  bars: [
    {id:'copperBar', name:'Copper bar', ore:'copper', cost:10,  coal:5, seconds:30,  value:600, xp:10,  colors:['#7a3b17', '#c8743a', '#f0a36a']},
    {id:'ironBar',   name:'Iron bar',   ore:'iron',   cost:50,  coal:10, seconds:60,  value:1200, xp:15, colors:['#4d545c', '#9aa3ad', '#d3d9df']},
    {id:'silverBar', name:'Silver bar', ore:'silver', cost:50,  coal:15, seconds:120, value:1800, xp:20, colors:['#7d8790', '#d6dde4', '#ffffff']},
    {id:'goldBar',   name:'Gold bar',   ore:'gold',   cost:50,  coal:20, seconds:240, value:3000, xp:30, colors:['#8a5a00', '#e8b525', '#ffe27a']},
    // Bronze takes two ores ("inputs" instead of ore and cost). coal = the coal each bar burns as fuel.
    {id:'bronzeBar', name:'Bronze bar', inputs:{copper:10, tin:25}, coal:5, seconds:45, value:900, xp:12, colors:['#5e3a12', '#b07a3a', '#e0b070']},
    {id:'platinumBar',   name:'Platinum bar',   ore:'platinum',   cost:50,  coal:25, seconds:400, value:4800, xp:45, colors:['#5c7480', '#c4dee4', '#f4fcff']},
    {id:'mithrilBar',    name:'Mithril bar',    ore:'mithril',    cost:50,  coal:30, seconds:600, value:7000, xp:60, colors:['#1e2f74', '#5c8ce8', '#b4ceff']},
    {id:'adamantiteBar', name:'Adamantite bar', ore:'adamantite', cost:50,  coal:40, seconds:900, value:10000, xp:80, colors:['#12502a', '#3fae5a', '#a4ecb0']},
  ],

  // ---- Smithing (the Anvil) ----
  // Like smelting, but bars go in: each recipe takes "cost" of its input bar and "seconds" to make, and gives
  // xp Smithing xp. Up to anvilSlots at once. Weapons and armour can be worn (see CFG.equipment below); axes and
  // drill bits are tools.
  // shape = which placeholder picture it gets (dagger, sword, helmet, shield, chestplate, axe; bits have their own), metal = which bar's
  // colours it's drawn in.
  anvilSlots: 3,
  smithing: [
    {id:'copperDagger',     name:'Copper dagger',     input:'copperBar', cost:1, seconds:20,  value:800,  xp:15, shape:'dagger',     metal:'copperBar'},
    {id:'copperHelmet',     name:'Copper helmet',     input:'copperBar', cost:1, seconds:40,  value:1500, xp:25, shape:'helmet',     metal:'copperBar'},
    {id:'copperShield',     name:'Copper shield',     input:'copperBar', cost:1, seconds:50,  value:1700, xp:28, shape:'shield',     metal:'copperBar'},
    {id:'copperChestplate', name:'Copper chestplate', input:'copperBar', cost:2, seconds:70,  value:2500, xp:35, shape:'chestplate', metal:'copperBar'},
    // The bronze set (bronze bars): between copper and iron; needs Combat level 5 to wear.
    {id:'bronzeDagger',     name:'Bronze dagger',     input:'bronzeBar', cost:1, seconds:30,  value:1200, xp:20, shape:'dagger',     metal:'bronzeBar'},
    {id:'bronzeSword',      name:'Bronze sword',      input:'bronzeBar', cost:2, seconds:45,  value:2400, xp:32, shape:'sword',      metal:'bronzeBar'},
    {id:'bronzeHelmet',     name:'Bronze helmet',     input:'bronzeBar', cost:2, seconds:50,  value:2200, xp:30, shape:'helmet',     metal:'bronzeBar'},
    {id:'bronzeShield',     name:'Bronze shield',     input:'bronzeBar', cost:2, seconds:60,  value:2600, xp:38, shape:'shield',     metal:'bronzeBar'},
    {id:'bronzeChestplate', name:'Bronze chestplate', input:'bronzeBar', cost:3, seconds:90,  value:3600, xp:50, shape:'chestplate', metal:'bronzeBar'},
    // From iron on, weapons also need planks (iron: oak; silver: willow; gold: maple; platinum: yew; then elder).
    {id:'ironSword',        name:'Iron sword',        inputs:{ironBar:2, oakPlank:2}, seconds:60,  value:3000, xp:40, shape:'sword',      metal:'ironBar'},
    {id:'ironHelmet',       name:'Iron helmet',       input:'ironBar',   cost:2, seconds:70,  value:3200, xp:50, shape:'helmet',     metal:'ironBar'},
    {id:'ironShield',       name:'Iron shield',       input:'ironBar',   cost:3, seconds:80,  value:4200, xp:55, shape:'shield',     metal:'ironBar'},
    {id:'ironChestplate',   name:'Iron chestplate',   input:'ironBar',   cost:4, seconds:120, value:5500, xp:75, shape:'chestplate', metal:'ironBar'},
    // Armour from silver on (helmet, shield, chestplate in each metal): drawn as recolours of the same pictures
    // for now. Each needs that metal's Combat level to wear (CFG.equipment.levels) and is that much stronger (tiers).
    {id:'silverHelmet',  name:'Silver helmet',    input:'silverBar',    cost:2, seconds:100, value:5000, xp:75, shape:'helmet', metal:'silverBar'},
    {id:'silverShield',  name:'Silver shield',    input:'silverBar',    cost:3, seconds:120, value:6500, xp:90, shape:'shield', metal:'silverBar'},
    {id:'silverChestplate', name:'Silver chestplate', input:'silverBar',    cost:4, seconds:160, value:8500, xp:110, shape:'chestplate', metal:'silverBar'},
    {id:'goldHelmet',    name:'Gold helmet',      input:'goldBar',      cost:2, seconds:140, value:7500, xp:100, shape:'helmet', metal:'goldBar'},
    {id:'goldShield',    name:'Gold shield',      input:'goldBar',      cost:3, seconds:170, value:9800, xp:120, shape:'shield', metal:'goldBar'},
    {id:'goldChestplate', name:'Gold chestplate',  input:'goldBar',      cost:4, seconds:220, value:12800, xp:150, shape:'chestplate', metal:'goldBar'},
    {id:'platinumHelmet', name:'Platinum helmet',  input:'platinumBar',  cost:2, seconds:190, value:11000, xp:135, shape:'helmet', metal:'platinumBar'},
    {id:'platinumShield', name:'Platinum shield',  input:'platinumBar',  cost:3, seconds:230, value:14500, xp:160, shape:'shield', metal:'platinumBar'},
    {id:'platinumChestplate', name:'Platinum chestplate', input:'platinumBar',  cost:4, seconds:300, value:19000, xp:200, shape:'chestplate', metal:'platinumBar'},
    {id:'mithrilHelmet', name:'Mithril helmet',   input:'mithrilBar',   cost:2, seconds:250, value:16000, xp:175, shape:'helmet', metal:'mithrilBar'},
    {id:'mithrilShield', name:'Mithril shield',   input:'mithrilBar',   cost:3, seconds:300, value:21000, xp:210, shape:'shield', metal:'mithrilBar'},
    {id:'mithrilChestplate', name:'Mithril chestplate', input:'mithrilBar',   cost:4, seconds:400, value:27500, xp:260, shape:'chestplate', metal:'mithrilBar'},
    {id:'adamantiteHelmet', name:'Adamantite helmet', input:'adamantiteBar', cost:2, seconds:330, value:23000, xp:230, shape:'helmet', metal:'adamantiteBar'},
    {id:'adamantiteShield', name:'Adamantite shield', input:'adamantiteBar', cost:3, seconds:400, value:30000, xp:270, shape:'shield', metal:'adamantiteBar'},
    {id:'adamantiteChestplate', name:'Adamantite chestplate', input:'adamantiteBar', cost:4, seconds:520, value:39000, xp:340, shape:'chestplate', metal:'adamantiteBar'},
    // Axes: pick one with the Axe button in the forest (forest Workers can carry one too). chop = how much faster
    // it chops; wcLevel = the Woodcutting level needed to use it.
    {id:'copperAxe',        name:'Copper axe',        input:'copperBar', cost:1, seconds:40,  value:1500, xp:25, shape:'axe', metal:'copperBar', wcLevel:1, chop:1.25},
    {id:'ironAxe',          name:'Iron axe',          input:'ironBar',   cost:2, seconds:60,  value:3000, xp:40, shape:'axe', metal:'ironBar',   wcLevel:15, chop:1.5},
    {id:'silverAxe',        name:'Silver axe',        input:'silverBar', cost:2, seconds:90,  value:4500, xp:60, shape:'axe', metal:'silverBar', wcLevel:30, chop:1.75},
    // Drill bits: fit one with the Bit button in the Drill's window. drill = how many times as many hits each
    // Drill does per pass with it; lasts = how many Drill passes it lasts (then it's used up and the next one of
    // the same kind goes on, if you have one); img = the bit's picture, drillImg = the Drill wearing it.
    {id:'copperBit',        name:'Copper drill bit',  input:'copperBar', cost:1, seconds:60,  value:2000,  xp:30,  shape:'bit', metal:'copperBar', drill:1.5, lasts:500, img:SPRITES.bitCopper, drillImg:SPRITES.drillCopper},
    {id:'ironBit',          name:'Iron drill bit',    input:'ironBar',   cost:3, seconds:90,  value:4000,  xp:50,  shape:'bit', metal:'ironBar',   drill:2,   lasts:1000,  img:SPRITES.bitIron,   drillImg:SPRITES.drillIron},
    {id:'silverBit',        name:'Silver drill bit',  input:'silverBar', cost:3, seconds:120, value:6000,  xp:75,  shape:'bit', metal:'silverBar', drill:3,   lasts:2000,  img:SPRITES.bitSilver, drillImg:SPRITES.drillSilver},
    {id:'goldBit',          name:'Gold drill bit',    input:'goldBar',   cost:3, seconds:180, value:10000, xp:110, shape:'bit', metal:'goldBar',   drill:4,   lasts:4000,  img:SPRITES.bitGold,   drillImg:SPRITES.drillGold},
    {id:'goldAxe',          name:'Gold axe',          input:'goldBar',   cost:2, seconds:120, value:7500, xp:90, shape:'axe', metal:'goldBar',   wcLevel:45, chop:2},
    // Quarry picks: the best one you have (and may use: qLevel = the Quarrying level it needs) is used at the
    // Mountain quarry by itself. cut = how much harder it hits rocks (and the ledge's boss).
    {id:'copperPick',  name:'Copper quarry pick',  inputs:{copperBar:1, granite:20},  seconds:40,  value:1600,  xp:25,  shape:'pick', metal:'copperBar',  qLevel:1,  cut:1.3},
    {id:'ironPick',    name:'Iron quarry pick',    inputs:{ironBar:2, slate:30},      seconds:70,  value:3400,  xp:45,  shape:'pick', metal:'ironBar',    qLevel:10, cut:1.7},
    {id:'silverPick',  name:'Silver quarry pick',  inputs:{silverBar:2, marble:30},   seconds:100, value:5200,  xp:65,  shape:'pick', metal:'silverBar',  qLevel:20, cut:2.2},
    {id:'goldPick',    name:'Gold quarry pick',    inputs:{goldBar:2, basalt:30},     seconds:140, value:8200,  xp:95,  shape:'pick', metal:'goldBar',    qLevel:30, cut:2.9},
    {id:'mithrilPick', name:'Mithril quarry pick', inputs:{mithrilBar:2, jade:10},    seconds:260, value:16000, xp:180, shape:'pick', metal:'mithrilBar', qLevel:45, cut:4},
  ],
  // ---- Layers (going through doors) ----
  // Each boss line has a door on it (on top of one of its blocks, in the background), barred until the boss is
  // beaten. Then the bars rise (barsRise seconds), everyone walks in (walk = blocks per second), the screen fades
  // to black (fade seconds) and back in on a new layer: the shaft starts fresh from the top, everyone drops in.
  // Depth, gold and everything else carry on. names = what each layer is called (after the last: "Layer N").
  // colors: each layer's blocks recoloured to match its name (null: as drawn). hue: the colour every block is
  // turned to (0-360; null keeps its own), sat: × how colourful (addSat: plus this much), light: × how light.
  realms: {
    hpGrowth: 1.25,                     // each new layer: blocks take this many times as many hits as on the one before
    names: ['The Mine', 'The Caverns', 'Crystal Caves', 'The Deep Dark', 'Magma Depths', 'The Abyss', 'The Core'],
    colors: [
      null,                                              // The Mine: as drawn
      {hue: null, sat: 0.9,  light: 0.7},                // The Caverns: darker
      {hue: 188,  sat: 0.5,  addSat: 0.3,  light: 1.15}, // Crystal Caves: icy cyan
      {hue: null, sat: 0.2,  light: 0.55},               // The Deep Dark: dark and greyish
      {hue: 6,    sat: 1.2,  addSat: 0.35, light: 0.9},  // Magma Depths: magma red
      {hue: 272,  sat: 0.8,  addSat: 0.2,  light: 0.55}, // The Abyss: dark and purple
    ],
    barsRise: 2, walk: 1.6, fade: 0.8,
    door: {frame: SPRITES.doorFrame, black: SPRITES.doorBlack, bars: SPRITES.doorBars},
    // What makes each layer different (see LAYERRULE): its rule (text: shown as you enter), its rich ore (rich:
    // that ore drops richMult× as often there, once your Mining level and depth allow it) and its boss (its block in
    // the layer's colours; favours: the attack it uses half the time, plus hp / damage / attack speed ×).
    // Rules: slimes / encounters / slimeHp = × slimes, enemy encounters, slime health; gems = × gem chance;
    // shatter = chance a broken block cracks its neighbours (one hit each); dark = you only see this many lines
    // below the one being dug; lava = share of blocks that are lava (breaking one burns lavaDamage health off anyone
    // standing on that column); gold = × coins from blocks. Layers after the last start again from the second.
    rules: [
      {text: 'The first layer'},
      {text: 'Slimes everywhere',          rich: 'iron',       slimes: 2, encounters: 1.5,      boss: {favours: 'rocks'}},
      {text: 'Crystals shatter, gems glitter', rich: 'silver', shatter: 0.2, gems: 2,          boss: {favours: 'wave'}},
      {text: 'It\'s dark down here',        rich: 'platinum',   dark: 3,                         boss: {favours: 'slam', hp: 1.1}},
      {text: 'Watch out for lava',          rich: 'gold',       lava: 0.08, lavaDamage: 1,       boss: {favours: 'rocks', damage: 1.25}},
      {text: 'Enemies lurk in the dark',    rich: 'mithril',    slimes: 3, encounters: 2, slimeHp: 1.5, boss: {favours: 'slam', speed: 1.25}},
      {text: 'Riches at the core',          rich: 'adamantite', gold: 2,                         boss: {favours: 'wave', hp: 1.3}},
    ],
    richMult: 3,
  },

  // ---- Expeditions (the button under Equipment) ----
  // Send up to maxWorkers of a play area's own Workers away (the mine's Workers, or the forest's) to a place
  // for some real-time minutes. slotLevels = the area's skill level that opens slot 1, 2 and 3. Each place
  // opens at a "level" of that skill; rewards = [item, from, to]: each Worker brings back one of these.
  // names = the Workers' names (each gets one at random, the first time it's needed).
  expeditions: {
    slotLevels: [1, 15, 30], maxWorkers: 3,
    // A dangerous place's "danger" is the chance each Worker sent there is lost for good. Their combat lowers it:
    // the chance is danger / (1 + combat / dangerSafety), combat = their attack + defence in % (gear, ticket buffs,
    // upgrades, role, trophies), so a Worker with 60 combat has half the danger.
    dangerSafety: 60,
    areas: {
      // (the mine starts at Mining 20: Expeditions can't be bought before that)
      mine: {name: 'Mine', skill: 'mining', worker: 'worker', slotLevels: [20, 30, 40], places: [
        {id: 'oldTunnels',    name: 'Old tunnels',    level: 20, minutes: 10,  rewards: [['coal', 15, 40], ['copper', 8, 20], ['tin', 8, 20]]},
        {id: 'floodedShaft',  name: 'Flooded shaft',  level: 30, minutes: 30,  rewards: [['iron', 10, 25], ['silver', 4, 12], ['copperBar', 2, 5]]},
        {id: 'crystalGrotto', name: 'Crystal grotto', level: 40, minutes: 60,  rewards: [['sapphire', 1, 3], ['emerald', 1, 2], ['silver', 12, 25]]},
        {id: 'dragonHoard',   name: "Dragon's hoard", level: 50, minutes: 180, rewards: [['gold', 12, 30], ['ruby', 1, 2], ['chest', 1, 1]]},
        // Dangerous places (danger: see dangerSafety below): much better rewards, but Workers may not come back.
        {id: 'collapsedDepths', name: 'Collapsed depths', level: 35, minutes: 60,  danger: 0.12, rewards: [['silverBar', 4, 10], ['ruby', 1, 3], ['chest', 1, 2]]},
        {id: 'lavaRift',        name: 'Lava rift',        level: 50, minutes: 120, danger: 0.25, rewards: [['goldBar', 5, 12], ['ruby', 2, 4], ['workerTicket', 2, 5], ['chest', 2, 3]]},
        {id: 'theAbyss',        name: 'The abyss',        level: 65, minutes: 240, danger: 0.45, rewards: [['platinumBar', 4, 10], ['ruby', 3, 6], ['workerTicket', 5, 10], ['chest', 3, 5]]},
      ]},
      forest: {name: 'Forest', skill: 'woodcutting', worker: 'woodWorker', places: [
        {id: 'quietGrove',  name: 'Quiet grove',  level: 1,  minutes: 10, rewards: [['oakLog', 10, 25]]},
        {id: 'rockyHills',  name: 'Rocky hills',  level: 10, minutes: 30, rewards: [['rock', 15, 35], ['oakLog', 15, 30]]},
        {id: 'ancientWood', name: 'Ancient wood', level: 25, minutes: 90, rewards: [['oakLog', 40, 80], ['emerald', 1, 1], ['chest', 1, 1]]},
        {id: 'wolfDen',      name: 'Wolf den',      level: 20, minutes: 45,  danger: 0.12, rewards: [['willowLog', 30, 60], ['emerald', 1, 2], ['chest', 1, 1]]},
        {id: 'hauntedWoods', name: 'Haunted woods', level: 40, minutes: 120, danger: 0.3,  rewards: [['yewLog', 30, 60], ['emerald', 2, 4], ['workerTicket', 2, 5], ['chest', 1, 3]]},
      ]},
    },
    // A Worker's own upgrades (in their window from the Workers button): each level makes them this much
    // faster in boss fights (% attack speed; a socketed weapon can do more), up to max. Costs cost × growth^level.
    // (and hp more health in boss fights)
    workerUpgrade: {speed: 2, hp: 2, perks: 0.2, max: 5, cost: 2500, growth: 2.5},   // (each level: +2% speed, +2 HP, and their own buffs 20% stronger)
    names: ['Bram', 'Floor', 'Joep', 'Sanne', 'Kees', 'Lotte', 'Pim', 'Noor', 'Teun', 'Fenna', 'Gijs', 'Roos', 'Bas', 'Mies',
            'Thijs', 'Anouk', 'Wout', 'Ilse', 'Daan', 'Femke', 'Stijn', 'Lieke', 'Ruud', 'Jet', 'Koen', 'Saar', 'Hidde', 'Tess',
            'Niels', 'Fleur', 'Job', 'Isa', 'Luuk', 'Merel', 'Sem', 'Evi', 'Mats', 'Zoe', 'Otto', 'Puck'],
  },

  // ---- Sockets (a tab in the Anvil, from Mining level "level") ----
  // Put a gem into a weapon: it gets 1 or 2 random changes (count), each good (chance by gem: "good") or bad,
  // leaning to the gem's stat (lean: atk = boss damage, def = defence). good/bad = [stat, from, to] in %.
  // The gem is used up; the weapon becomes its own item (e.g. "Ruby iron sword").
  sockets: {
    level: 20,
    // The stats a socket can change, [from, to] when it's good (bad: down to minus half of "to"). The same five
    // stats as everyone has (see CFG.combat): atk = % more damage in fights, def = % less damage taken, hp = extra
    // health (points, not %), speed = % faster at everything (digging, fighting, running a station), power = %
    // more mining damage.
    stats: {atk: [3, 12], def: [2, 7], hp: [1, 4], speed: [3, 12], power: [4, 15]},
    // First its rarity is rolled (weight): how many changes (mods), how big (power) and how much likelier good.
    rarities: [
      {id: 'common',    weight: 50, mods: 1, power: 1,   good: 0},
      {id: 'uncommon',  weight: 28, mods: 1, power: 1.3, good: 0.05},
      {id: 'rare',      weight: 14, mods: 2, power: 1.6, good: 0.1},
      {id: 'epic',      weight: 6,  mods: 2, power: 2,   good: 0.15},
      {id: 'legendary', weight: 2,  mods: 3, power: 3,   good: 0.25},
    ],
    // Each gem: the chance a change is good, and the stats it leans to.
    gems: {sapphire: {good: 0.6, lean: ['def']}, emerald: {good: 0.7, lean: ['speed']}, ruby: {good: 0.8, lean: ['atk']},
           amber: {good: 0.6, lean: ['hp']}, onyx: {good: 0.75, lean: ['power']}, topaz: {good: 0.8, lean: ['atk', 'speed']},
           amethyst: {good: 0.8, lean: ['hp', 'def']}, diamond: {good: 0.95, lean: ['atk', 'def', 'hp', 'speed', 'power']},
           opal: {good: 0.75, lean: []}},   // (opal: no leaning, any stat)
  },

  // ---- Orders (the Orders button under the Workers button, from Mining level "level") ----
  // One set of 3 order slots for the whole game (the same in every play area). Every "every" minutes a new order
  // fills an empty slot: something your stations can make (bars, Anvil, Sawmill and Crafting things, cooked
  // food), as many as add up to about "worth" gold. Delivering it gives 1 to 4 rewards (rewards), each
  // 1 to 5 of it (stack), picked by these weights: a gem, a valuable bar (worth barMin or more, of a metal you
  // can mine), worker tickets or treasure chests.
  orders: {level: 25, every: 30, slots: 3, worth: [2000, 6000], most: 25, rewards: [1, 4], stack: [1, 5], barMin: 1200,
           weights: {gem: 35, bar: 30, workerTicket: 15, chest: 20, bomb: 15, fishTicket: 15}},

  // ---- Worker tickets ----
  // Now and then from a broken block (blockChance) or a slime (slimeChance), always 1 to 3 from a boss (boss).
  // "cost" tickets roll a new Worker who starts with buffs: first its rarity (weight), then that many buffs
  // (mods), each a random stat at [from, to] × the rarity's power. (The five stats, as in sockets: atk, def,
  // hp (points), speed, power.)
  workerTicket: {
    blockChance: 1 / 500, slimeChance: 0.12, boss: [1, 3], cost: 10,
    // A roll is never below "floor"; every pity.every-th roll in a row without one is "least" or better.
    floor: 'uncommon', pity: {every: 10, least: 'rare'},
    // The rarer tickets (rareTicket ...) drop from broken blocks this rarely (once your Mining level reaches
    // level), and come out of treasure chests at chestWeight.
    tiers: {rareTicket: {blockChance: 1 / 6000, level: 15, chestWeight: 0.25}, epicTicket: {blockChance: 1 / 25000, level: 25, chestWeight: 0.08},
            legendaryTicket: {blockChance: 1 / 100000, level: 40, chestWeight: 0.02}},
    // An old save's ticket shards (shards are gone): every 10 become a worker ticket (rounded up).
    oldShards: 10,
    stats: {atk: [3, 8], def: [2, 5], hp: [1, 3], speed: [3, 8], power: [4, 10]},
    // The roll (in your roll window): workers Workers slide through it, one every pitch art pixels, slowing down
    // over ms milliseconds until the new one stands in the middle.
    roll: {workers: 18, pitch: 24, ms: 1800},
    rarities: [
      {id: 'common',    weight: 55, mods: 1, power: 1},
      {id: 'uncommon',  weight: 27, mods: 1, power: 1.4},
      {id: 'rare',      weight: 12, mods: 2, power: 1.8},
      {id: 'epic',      weight: 5,  mods: 2, power: 2.4},
      {id: 'legendary', weight: 1,  mods: 3, power: 3.2},
    ],
  },
  // Worker traits (see WTRAITS; the plan is docs/worker-traits.md).
  // Born: every Worker is born with one, picked at random when they join (hired or recruited), and keeps it for
  // good. Each is a trade-off, a fit for some jobs and not others. A Worker who rolls legendary on a ticket gets one
  // of the rare traits instead, rareChance of the time (upside only).
  // Earned: each Worker counts what they do (done in their record); reaching "at" of "count" earns that trait. They
  // hold at most earnedMax; one more comes as a choice in the Inbox (keep it and give one up, or let it go).
  // What a trait can have (all optional):
  //   mods     changes to the stats everywhere: in % like ticket buffs (hp in health points); all = attack,
  //            defence, speed and mining power together
  //   where    changes only in one area: {mine: {...}, forest: {...}}
  //   when     changes only in a situation, a list of {mods, and what must be true}: night (true at night, false by
  //            day, by the forest's clock), area, place ('station', 'exped', 'dungeon', 'base'), layerTo / layerFrom
  //            (the mine's layer, 1 = The Mine), alone (the only Worker in their crew), crewAtLeast (crew size),
  //            rested (in the hour after leaving the bench)
  //   mates    {each, most}: +each% all stats for every other Worker in their crew, up to most
  //   leads    +this% all stats to every other Worker in their crew
  //   effects  what isn't a stat (shares: 0.4 = 40%): danger (expedition danger), axeWear, injury (rest time),
  //            wage (Base wages), ore (chance of a bonus ore on each block they break), luck (chests and tickets from
  //            their blocks likelier), heal (a Medic's heals), slam (raid slams on their crew)
  // A Worker's crew: who they work with right now (their expedition, Dungeon party or Base builders; alone on a
  // station or a Drill; otherwise everyone on foot in their area). Kept small next to ticket buffs, so a good
  // ticket still matters more. (Their pictures are in WTRAITS.pics.)
  workerTraits: {
    earnedMax: 2, rareChance: 0.5, restedHours: 1,
    born: [
      {id: 'stout',      name: 'Stout',       desc: 'Sturdy, but slow',                     mods: {hp: 2, speed: -10}},
      {id: 'quickHands', name: 'Quick hands', desc: 'Fast, but fragile',                    mods: {speed: 15, hp: -1}},
      {id: 'brave',      name: 'Brave',       desc: 'Hits hard, but forgets to duck',       mods: {atk: 20, def: -10}},
      {id: 'steady',     name: 'Steady',      desc: 'Hard to hurt, but slow to strike',     mods: {def: 15, atk: -10}},
      {id: 'mineRat',    name: 'Mine rat',    desc: 'At home underground, lost among trees', where: {mine: {power: 15}, forest: {power: -20}}},
      {id: 'treeHugger', name: 'Tree hugger', desc: 'Loves the forest, not the dark mine',  where: {forest: {power: 20}, mine: {power: -15}}},
      {id: 'nightOwl',   name: 'Night owl',   desc: 'Wide awake at night, sleepy by day',
       when: [{night: true, mods: {speed: 25, power: 25}}, {night: false, mods: {speed: -10, power: -10}}]},
      {id: 'earlyBird',  name: 'Early bird',  desc: 'Up with the sun, useless after dark',
       when: [{night: false, mods: {speed: 20, power: 20}}, {night: true, mods: {speed: -15, power: -15}}]},
      {id: 'careful',    name: 'Careful',     desc: 'Watches every step, hits softly',      mods: {atk: -10}, effects: {danger: -0.4}},
      {id: 'loner',      name: 'Loner',       desc: 'Best by themself, grumpy in a crowd',
       when: [{alone: true, mods: {all: 20}}, {crewAtLeast: 3, mods: {all: -10}}]},
      {id: 'social',     name: 'Social',      desc: 'Loves company, lost alone',            mates: {each: 3, most: 15}, when: [{alone: true, mods: {all: -10}}]},
      {id: 'clumsy',     name: 'Clumsy',      desc: 'Swings hard, breaks things',           mods: {power: 12}, effects: {axeWear: 0.3}},
      {id: 'hardy',      name: 'Hardy',       desc: 'Shrugs off injuries, a bit slow',      mods: {speed: -8}, effects: {injury: -0.5}},
      {id: 'greedy',     name: 'Greedy',      desc: 'Digs for more, asks for more',         effects: {ore: 0.1, wage: 0.5}},
      {id: 'afraidDark', name: 'Afraid of the dark', desc: 'Brave near the top, scared deep down',
       when: [{layerTo: 2, mods: {all: 15}}, {layerFrom: 4, mods: {all: -20}}]},
    ],
    rare: [
      {id: 'goldenTouch', name: 'Golden touch', desc: 'Ore seems to find them',               effects: {ore: 0.05}, rare: true},
      {id: 'lucky',       name: 'Lucky',        desc: 'Good things happen around them',       effects: {luck: 0.5}, rare: true},
      {id: 'bornLeader',  name: 'Born leader',  desc: 'Everyone works harder next to them',   leads: 5, rare: true},
    ],
    earned: [
      {id: 'oldHand',    name: 'Old hand',      desc: 'Has broken a mountain of rock',  count: 'blocks', at: 20000, where: {mine: {power: 10}}},
      {id: 'lumberjack', name: 'Lumberjack',    desc: 'Has felled a whole forest',      count: 'trees', at: 2000, where: {forest: {power: 10}}, effects: {axeWear: -0.15}},
      {id: 'diver',      name: 'Dungeon diver', desc: 'Knows the Dungeon by heart',     count: 'floors', at: 50, when: [{place: 'dungeon', mods: {atk: 6, def: 6}}]},
      {id: 'survivor',   name: 'Survivor',      desc: 'Came back when others did not',  count: 'expeds', at: 5, effects: {danger: -0.25}},
      {id: 'shieldWall', name: 'Shield wall',   desc: 'Has stood up to many slams',     count: 'slams', at: 30, effects: {slam: -0.1}},
      {id: 'regular',    name: 'Regular',       desc: 'Knows the station inside out',   count: 'stationSec', at: 8 * 3600, when: [{place: 'station', mods: {speed: 10}}]},
      {id: 'wellRested', name: 'Well rested',   desc: 'Comes back from the bench fresh', count: 'benchSec', at: 24 * 3600, when: [{rested: true, mods: {speed: 25}}]},
      {id: 'fieldMedic', name: 'Field medic',   desc: 'Has patched up a lot of cuts',   count: 'healed', at: 200, effects: {heal: 0.2}},
    ],
    // What each count is, in words (for holding a trait you're working towards).
    counts: {blocks: 'blocks broken', trees: 'trees chopped', floors: 'Dungeon floors cleared', expeds: 'dangerous expeditions survived',
             slams: 'raid slams taken as a Guard', stationSec: 'hours running a station', benchSec: 'hours on the bench', healed: 'HP healed as a Medic'},
  },

  // ---- Building the Base (the Base screen) ----
  // The Base goes up one part after another. A part opens at its levels (levels: {skill: level}); first deliver
  // everything it needs (things made in the Workshop), then Workers build it: "hours" of work, shared by the
  // builders (4 builders: a quarter of the time). Builders are paid wages per hour by rarity (plain Workers work
  // for free), from your gold while they build; with no gold for wages, building waits. At most maxBuilders.
  // Each finished part gives a lasting bonus (bonus: see bonusKinds below).
  base: {
    maxBuilders: 8,
    wages: {plain: 0, common: 60, uncommon: 150, rare: 400, epic: 1000, legendary: 2500},
    parts: [
      {id: 'foundation',   name: 'Foundation',    levels: {mining: 20},                needs: {copperBar: 60, bronzeBar: 30, oakPlank: 80},        hours: 1, bonus: {bench: 10}},
      {id: 'storehouse',   name: 'Storehouse',    levels: {mining: 30, smelting: 15},  needs: {ironBar: 80, oakBeam: 60, willowPlank: 60},        hours: 2, bonus: {sell: 10}},
      {id: 'barracks',     name: 'Barracks',      levels: {mining: 40, smithing: 20},  needs: {silverBar: 60, willowBeam: 60, ironChestplate: 5}, hours: 4, bonus: {mineRoom: 2}},
      {id: 'canteen',      name: 'Canteen',       levels: {cooking: 25, fishing: 20},  needs: {cookedFish: 150, cookedMeat: 100, maplePlank: 80}, hours: 4, bonus: {bossHp: 10}},
      {id: 'trainingHall', name: 'Training hall', levels: {mining: 50, crafting: 30},  needs: {goldBar: 60, yewBeam: 60, ironSword: 10},         hours: 8, bonus: {upgradeCost: 25}},
      // The aquarium: fish you put in it live there, each kind adding a bonus (CFG.fishing.tank; in the fish log).
      {id: 'aquarium',     name: 'Aquarium',      levels: {fishing: 30, crafting: 20}, needs: {pike: 30, carp: 20, glowfin: 10, mapleBeam: 40},     hours: 4, bonus: {fish: 5}},
      {id: 'stoneKeep',    name: 'Stone keep',    levels: {quarrying: 25, crafting: 25}, needs: {granite: 300, slate: 150, marble: 120, yewBeam: 40}, hours: 6, bonus: {def: 5, hp: 10}},
    ],
  },

  // ---- The bench (the Bench button in the Workers window) ----
  // Workers not working wait here: as many as "max". On screen they walk (speed art pixels a second), hop (hop:
  // how high), and now and then two of them meet and chat (talk seconds, hopping a few times each).
  bench: {max: 30, floorTop: 74, height: 96, speed: 18, hop: 7, gravity: 380, talk: [2.5, 4], chatEvery: [3, 7],
          floor: {fill: '#3a6ad8', light: '#6a9af0', dark: '#1d3a8a', edge: '#000'}},

  // ---- The forest: food, the log yard, axes, foraging, regions ----
  forestLife: {
    // Idle forest Workers (no axe, or nothing they can chop): short strolls (within stroll pixels) with pauses
    // ([from, to] seconds) and now and then a hop (hopChance a second; as high as the bench's). Every chatEvery
    // seconds, idle ones within near pixels of each other (2 or more) face each other and chat for talk seconds,
    // with the bench's speech bubble; then not again for cooldown seconds.
    idle: {stroll: 48, pause: [1, 3], hopChance: 0.25, near: 22, chatEvery: [3, 7], talk: [2.5, 4], cooldown: [8, 16]},
    // Forest Workers have one condition bar (out of max). Chopping uses drain a second; under eatBelow they eat food
    // from the Inventory (cooked food or crops, the cheapest first: condition = 10 + its value × 0.5). With none, at
    // 0 they're tired: they chop at "tired" × their speed. Their axe wears with the same work: every wearEvery
    // condition used (× the axe's chop speed, so every axe lasts about its "lasts" in trees) is one tree's wear.
    stamina: {max: 100, drain: 0.5, eatBelow: 50, tired: 0.25, wearEvery: 1.7},
    // Log caps: each kind of log can pile up to "cap" (more with the Log piles upgrade, see woodUpgrades, and the
    // camp's Storage). A kind that's full: nobody chops those trees.
    logs: {cap: 1000},
    // Axes wear out: each lasts a number of trees felled (40 × its chop^1.5 unless it says "lasts"). A forest
    // Worker without a working axe stands idle.
    // Forest finds: one appears every [every] seconds (at most max on screen), from the region's list. Tap to pick.
    forage: {every: [7, 14], max: 4},
    // Regions: open at their Woodcutting level, each with its own trees (how likely, among those your level has
    // reached), ground tint and finds. Picked with the Region button.
    regions: [
      {id: 'greenwood',  name: 'Greenwood',    level: 1,  trees: {oak: 4, willow: 1},           tint: null,      forage: ['mushroom', 'berries']},
      {id: 'marsh',      name: 'Willow marsh', level: 15, trees: {willow: 4, oak: 1, maple: 1}, tint: '#3a6a5a', forage: ['mushroom', 'herb']},
      {id: 'hills',      name: 'Maple hills',  level: 30, trees: {maple: 4, willow: 1, yew: 1}, tint: '#b8642a', forage: ['berries', 'herb', 'glowcap']},
      {id: 'vale',       name: 'Yew vale',     level: 45, trees: {yew: 4, maple: 1, elder: 1},  tint: '#2a3a6a', forage: ['herb', 'glowcap']},
      {id: 'elderGrove', name: 'Elder grove',  level: 60, trees: {elder: 4, yew: 1},            tint: '#5a2a6a', forage: ['glowcap', 'goldleaf']},
    ],
  },
  forage: [
    {id:'mushroom', name:'Mushroom',  value:15, colors:['#d8d0c0', '#c0392b']},
    {id:'berries',  name:'Berries',   value:15, colors:['#3a6ad8', '#22a54f']},
    {id:'herb',     name:'Herb',      value:25, colors:['#7fe07f', '#2a7a3a']},
    {id:'glowcap',  name:'Glowcap',   value:60, colors:['#bfff6a', '#4a8ad8']},
    {id:'goldleaf', name:'Goldleaf',  value:150, colors:['#ffd84a', '#c99a1a']},
  ],
  // The Herbalist brews finds into boosts (gives: which boost). Up to brewSlots at once.
  brewSlots: 2,
  potions: [
    {id:'brewChop',  gives:'boostChop',  inputs:{berries: 2, herb: 2},    seconds: 45,  xp: 12},
    {id:'brewFast',  gives:'boostFast',  inputs:{mushroom: 3, herb: 2},   seconds: 60,  xp: 15},
    {id:'brewTap',   gives:'boostTap',   inputs:{berries: 4, mushroom: 2}, seconds: 60, xp: 15},
    {id:'brewCoins', gives:'boostCoins', inputs:{herb: 3, glowcap: 2},    seconds: 90,  xp: 25},
    {id:'brewLuck',  gives:'boostLuck',  inputs:{glowcap: 2, goldleaf: 1}, seconds: 120, xp: 40},
    // With Fish oil from the lake: axe grease for the forest, lamp oil for the mine.
    {id:'brewGrease', gives:'boostChop', inputs:{fishOil: 2, herb: 1},   seconds: 40,  xp: 12},
    {id:'brewLamp',   gives:'boostLuck', inputs:{fishOil: 3, glowcap: 1}, seconds: 90,  xp: 30},
  ],
  // Charcoal (from before: the kiln is gone, but any you have still works): stands in for coal at the Furnace
  // (one charcoal for two coal) and burns long on the cooking fire.
  fuels: [{id:'charcoal', name:'Charcoal', value:30, colors:['#1a1a1a', '#4a4a4a']}],

  // ---- Boosts (from treasure chests): use one from the Inventory for a short burst ----
  // effect: fast = Workers and Drills work mult× as fast; tap = taps hit mult× as hard; coins = mult× coins from
  // blocks; luck = gems, chests and tickets from blocks mult× as likely. Using one while it's on adds its time.
  boosts: [
    {id:'boostFast',  name:'Fast mining',  effect:'fast',  mult:2, seconds:15, value:300, colors:['#ffd84a', '#ff9a1f'], desc:'Workers and drills {m}× as fast'},
    {id:'boostTap',   name:'Power taps',   effect:'tap',   mult:3, seconds:30, value:300, colors:['#ff6a6a', '#b0123c'], desc:'Taps hit {m}× as hard'},
    {id:'boostCoins', name:'Gold rush',    effect:'coins', mult:2, seconds:45, value:300, colors:['#ffe14d', '#c99a1a'], desc:'{m}× coins from blocks'},
    {id:'boostLuck',  name:'Lucky strike', effect:'luck',  mult:3, seconds:60, value:300, colors:['#7fe07f', '#22a54f'], desc:'Gems, chests and tickets {m}× as likely'},
    {id:'boostChop',  name:"Woodsman's brew", effect:'chop', mult:2, seconds:60, value:300, colors:['#c98a4a', '#6a3c1a'], desc:'Forest Workers chop {m}× as fast'},
    // Fish meals (cooked at Cooking from two of a fish, see fishCooking): boosts that last longer than the potions.
    // A meal with the same effect as a potion must have the same mult (BOOSTS.mult reads the first). meal: drawn as
    // a bowl in its colours (placeholder pictures, see 10-items-pictures.js).
    {id:'mealTrout', name:"Angler's breakfast", effect:'bite',    mult:2,    seconds:300, value:160, meal:true, colors:['#e8c4cc', '#a8789a'], desc:'Fish bite {m}× as soon'},
    {id:'mealGlow',  name:'Glowfin soup',       effect:'bigFish', mult:1.25, seconds:300, value:900, meal:true, colors:['#b0fff0', '#3ac0d0'], desc:'Fish come {m}× as big'},
    {id:'mealEel',   name:'Eel stew',           effect:'fast',    mult:2,    seconds:90,  value:250, meal:true, colors:['#a89a6a', '#3e4e34'], desc:'Workers and drills {m}× as fast'},
    {id:'mealCarp',  name:'Carp feast',         effect:'coins',   mult:2,    seconds:120, value:330, meal:true, colors:['#e0a860', '#b0682a'], desc:'{m}× coins from blocks'},
    {id:'mealPike',  name:'Pike pie',           effect:'tap',     mult:3,    seconds:90,  value:180, meal:true, colors:['#e6b37a', '#9a5a2a'], desc:'Taps hit {m}× as hard'},
    {id:'mealChar',  name:'Char on a plank',    effect:'luck',    mult:3,    seconds:120, value:650, meal:true, colors:['#f8c0a0', '#c84a3a'], desc:'Gems, chests and tickets {m}× as likely'},
  ],

  // ---- Treasure chests ----
  // A chest: always from a boss, sometimes from a slime (slime.drops.chest), and now and then (blockChance) from a broken block. Open it
  // from the Inventory: three reels spin and each stops on an item worth at least minValue gold, multiples =
  // how many of it (one picked at random from this list, so 1 is the most likely).
  // What can come out (each weighted 1/√value, times its kind's weight here): things worth minValue or more
  // from tiers you've reached; gems (once Mining reaches gemLevel; gemWeight); worker tickets (rarer tickets:
  // their own chestWeight); boosts (boostWeight); gold (moneyWeight: money gold, the top end rising with your
  // Mining level, all of it from Mining moneyFull); tools (toolWeight, always just one, and only once what they're
  // for is open: axes with the forest, rods with the pond, drill bits with a Drill).
  chest: {blockChance: 1 / 800, minValue: 1000, multiples: [1, 1, 1, 2, 2, 3], spin: 1.3, spinGap: 0.55,
          gemWeight: 0.3, toolWeight: 0.35, boostWeight: 0.8, moneyWeight: 1.5, money: [1000, 10000], moneyFull: 60,
          seedWeight: 0.25, seeds: [2, 6]},   // (seeds: a common find, each kind seedWeight, seeds[0]-seeds[1] at a time)
  // Sparkles on what a chest gave you (in its window, once each reel stops): your 3 frames, played once while the
  // sparkle falls "fall" art pixels; a new one on a random pixel of the picture every "every" seconds.
  sparkle: {frames: SPRITES.sparkleFrames, frameMs: 110, fall: 3, every: 0.14},
  specials: [
    {id:'chest', name:'Treasure chest', value:500, icon:SPRITES.chestClosed, iconW:17, iconH:17, open:SPRITES.chestOpen},
    {id:'workerTicket', name:'Worker ticket', value:100, icon:SPRITES.workerTicket, iconW:15, iconH:10},   // (a placeholder picture)
    // Rarer tickets: one ticket is one roll, always a Worker of that rarity or better (no pity). Pictures drawn below.
    {id:'rareTicket',      name:'Rare ticket',      value:1500,  ticket:'rare',      iconW:15, iconH:10},
    {id:'epicTicket',      name:'Epic ticket',      value:5000,  ticket:'epic',      iconW:15, iconH:10},
    {id:'legendaryTicket', name:'Legendary ticket', value:20000, ticket:'legendary', iconW:15, iconH:10},
    {id:'birdNest', name:"Bird's nest", value:60},
    // Only from time away (see AWAY): a crate opened like a treasure chest (its prizes bigger), and a treasure map
    // (use it for a short event: see MAPS). The crate is the chest's picture in night colours; the map a drawn
    // placeholder picture.
    {id:'nightCrate', name:'Night haul crate', value:800, iconW:17, iconH:17},
    {id:'treasureMap', name:'Treasure map', value:400, iconW:11, iconH:11},   // (from trees: open it in the Inventory; a drawn placeholder picture)
    // A bomb to keep (your bomb picture): use it in the mine (it blasts the two lines under the miner, or hurts a
    // boss block), or put it in the raid's supply chest (see CFG.raid.supplies). Found in the loot pools: see
    // CFG.drops.
    {id:'bomb', name:'Bomb', value:150, icon:SPRITES.bombFrames[0], iconW:12, iconH:12},
    // Fish tickets: what the fishing shop takes (see CFG.fishing.shop). Found in the loot pools: CFG.drops.
    // (A drawn placeholder picture.)
    {id:'fishTicket', name:'Fish ticket', value:100, iconW:11, iconH:9},
  ],
  // Drops: where extra items turn up, one table for all of them (see DROPS). Each item: the places it turns up and
  // how: chest = in treasure chests and night crates (weight: like a boost's weight in the chest's pool; n: how many
  // at a time); slime = from slimes, dungeon = per Dungeon loot roll, trap = in a Hunting grounds trap, rubble = from
  // a quarry rock (chance each time; n: how many, [from, to]). To make an item turn up somewhere: add it here.
  // (Bird's nests have their own table, CFG.nest.weights; order rewards: CFG.orders.)
  drops: {
    bomb:       {chest: {weight: 0.7, n: [2, 5]}, slime: {chance: 0.06, n: [1, 2]}, dungeon: {chance: 0.3, n: [1, 3]}, trap: {chance: 0.05}, rubble: {chance: 0.05}},
    fishTicket: {chest: {weight: 0.9, n: [1, 3]}, slime: {chance: 0.05, n: [1, 1]}, dungeon: {chance: 0.25, n: [1, 2]}, trap: {chance: 0.06}},
  },

  // ---- Slimes ----
  // A broken block (in the mine, not during a boss fight) sometimes lets a slime out: chance per block, at most
  // "max" at once. It jumps out onto the top blocks, hops about every hopEvery seconds (from, to) and, attackChance
  // of the time, jumps at the miner or a Worker instead: landing on them hurts (damage, + damagePerDepth per line;
  // like a boss's hits: their defence, food, knock-outs). A knocked-out miner gets back up after minerKo seconds.
  // Tap a slime to hit it (like a tap on a block, × the miner's weapon); Workers jump on it too (workerAttack =
  // the chance a Worker goes for a slime rather than a block). Health: hp + hpPerDepth per line. Gives Combat xp
  // like a boss. When it dies it drops gems (from, to: always) and maybe ores, bars and food (chance and how many).
  slime: {
    chance: 0.01, max: 3,
    hp: 5, hpPerDepth: 0.01, damage: 1, damagePerDepth: 0.0025,
    hopEvery: [2, 4], attackChance: 0.4, hopHeight: 22, gravity: 600,
    minerKo: 15, workerAttack: 0.5,
    killXp: 8, killXpPerDepth: 0.02,    // killing one: this much Combat xp (+ per line of depth) for the miner AND for the Workers
    // (gems and the chest less often than they were: they made early gold too easy)
    drops: {gems: [0, 1], chest: 0.35, ores: {chance: 0.35, n: [3, 6]}, bars: {chance: 0.12, n: [1, 2]}, food: {chance: 0.15, n: [1, 2], items: ['cookedFish', 'cookedMeat']}},
    look: {ground: SPRITES.slimeGround, jump: SPRITES.slimeJump, fall: SPRITES.slimeFall},
    size: {ground: [19, 11], jump: [23, 21], fall: [19, 17]},   // (each picture's size in art pixels)
    // Kinds: recolours of the blue one (hue: the colour it's turned to, light: lighter or darker), each stronger
    // than the one before (hp, damage and xp times these). From "depth" lines down; a new slime is mostly the
    // strongest kind open there, sometimes the one before it.
    kinds: [
      {name: 'Blue slime',   depth: 0,    hue: null, light: 0,     hp: 1,   damage: 1,   xp: 1},
      {name: 'Green slime',  depth: 150,  hue: 115,  light: 0,     hp: 1.6, damage: 1.4, xp: 1.5},
      {name: 'Yellow slime', depth: 350,  hue: 52,   light: 0.04,  hp: 2.5, damage: 2,   xp: 2.2},
      {name: 'Orange slime', depth: 600,  hue: 28,   light: 0,     hp: 4,   damage: 3,   xp: 3.2},
      {name: 'Red slime',    depth: 900,  hue: 2,    light: -0.03, hp: 6,   damage: 4.5, xp: 4.5},
      {name: 'Purple slime', depth: 1300, hue: 285,  light: -0.02, hp: 9,   damage: 6.5, xp: 6.5},
      {name: 'Shadow slime', depth: 1800, hue: 250,  light: -0.22, hp: 14,  damage: 9,   xp: 10},
    ],
  },

  // ---- Enemy encounters ----
  // A broken block (from minDepth down) may start one (chance): "Enemy Encounter!", and 7 to 12 slimes (enemies)
  // jump out, each with hpMult × a normal slime's health. Until the last one is beaten no block can break, and
  // the miner and Workers only go for the slimes (only the last one drops anything): coins (coins: [from, to]
  // coins, + perDepth more per line of depth), a treasure chest, tickets worker tickets and items (from, to)
  // valuable things (gems, and bars and gear worth itemMin or more, of tiers you've reached).
  // Its enemies roam the shaft (hopping about like any slime) rather than going for the miner: only now and then
  // (attackChance of their hops) do they jump at someone close by (within reach blocks), miner or Worker.
  encounter: {chance: 0.004, minDepth: 30, enemies: [7, 12], hpMult: 1.5, coins: [20, 40], perDepth: 0.05,
              tickets: 3, items: [3, 6], itemMin: 1000, attackChance: 0.12, reach: 1.5},

  // ---- Rocks knocked out of blocks ----
  // Every hit by the miner, a Worker or a Drill knocks a few little rocks (in the block's colours) out from under
  // it: hit = how many (from, to) on a normal hit, last = on the hit that breaks the block. size = their size in
  // art pixels (from, to).
  chips: {hit: [2, 3], last: [6, 9], size: [3, 4]},

  // ---- Vibration (can be turned off in Settings) ----
  // A buzz of "buzz" ms every time a dropped item hits the ground: when it lands, and again after its bounce.
  vibration: {buzz: 15},

  // ---- Equipment (the sword button, top right, once the Workshop is bought) ----
  // The seven slots: x, y = where each sits in the slots picture (art pixels). Main hand = weapons, offhand =
  // shields. shapes = which smithing items fit which slot and what they give: atk = % more damage to bosses,
  // def = % less damage taken from boss attacks. Both are × the metal's tier, so better metals give more
  // (e.g. an iron sword: 15 × 2 = +30%). Necklace, legs and feet have no items yet.
  // levels = the Combat level needed to wear each metal (the miner's own level on the Miner page, the Workers'
  // level on the Workers page). Combat xp comes from hitting bosses: xpPerDamage per point of damage done.
  equipment: {
    slots: [
      {id:'head',    name:'Head',      x:20, y:0},
      {id:'neck',    name:'Necklace',  x:40, y:0},
      {id:'offhand', name:'Offhand',   x:0,  y:20},
      {id:'torso',   name:'Torso',     x:20, y:20},
      {id:'hand',    name:'Main hand', x:40, y:20},
      {id:'legs',    name:'Legs',      x:10, y:40},
      {id:'feet',    name:'Feet',      x:30, y:40},
    ],
    shapes: {dagger:{slot:'hand', atk:10}, sword:{slot:'hand', atk:15}, shield:{slot:'offhand', def:5},
             helmet:{slot:'head', def:4}, chestplate:{slot:'torso', def:6}},
    tiers:  {copperBar:1, bronzeBar:1.5, ironBar:2, silverBar:3, goldBar:4, platinumBar:5, mithrilBar:6, adamantiteBar:8},
    levels: {copperBar:1, bronzeBar:5,   ironBar:10, silverBar:20, goldBar:30, platinumBar:40, mithrilBar:50, adamantiteBar:60},
    xpPerDamage: 0.25,
    defMax: 75,                         // defence never blocks more than this % of a hit
  },

  // ---- Crafting ----
  // Makes things from logs and bars. Like the other stations, but a recipe can need several things
  // (inputs: {item: how many}). Up to craftSlots at once. Rods: pick one with the Rod button at the pond;
  // fish = how much more each tap fills the catch bar with it.
  craftSlots: 3,
  crafting: [
    {id:'copperRod', name:'Copper rod', inputs:{oakLog:3, copperBar:1}, seconds:30,  value:900,  xp:15, shape:'rod', metal:'copperBar', fish:1.25},
    {id:'ironRod',   name:'Iron rod',   inputs:{oakLog:3, ironBar:1},   seconds:45,  value:1600, xp:25, shape:'rod', metal:'ironBar',   fish:1.5},
    {id:'silverRod', name:'Silver rod', inputs:{oakLog:3, silverBar:1}, seconds:60,  value:2200, xp:40, shape:'rod', metal:'silverBar', fish:1.75},
    {id:'goldRod',   name:'Gold rod',   inputs:{oakLog:3, goldBar:1},   seconds:90,  value:3500, xp:60, shape:'rod', metal:'goldBar',   fish:2},
    // Lures: kept (not used up), one at a time (the Bait button). The fish they suit swim in "weight" × as often,
    // bite bite × as soon and fight with ease × the power.
    {id:'spinner',   name:'Spinner',    inputs:{copperBar:2, seaweed:1}, seconds:40, value:700,  xp:12, shape:'lure', metal:'copperBar', lure:{fish:['fish', 'trout', 'icePerch'], weight:3, bite:0.75, ease:0.85}},
    {id:'jig',       name:'Heavy jig',  inputs:{ironBar:2, oakLog:1},    seconds:60, value:1300, xp:20, shape:'lure', metal:'ironBar',   lure:{fish:['carp', 'bream', 'burbot'], weight:3, bite:0.75, ease:0.85}},
    {id:'spoon',     name:'Silver spoon', inputs:{silverBar:2, glowcap:1}, seconds:80, value:2400, xp:35, shape:'lure', metal:'silverBar', lure:{fish:['pike', 'goldenCarp', 'arcticChar', 'eel'], weight:3, bite:0.75, ease:0.85}},
    // Chum: thrown where you fish (the Chum button at the lake), see CFG.fishing.chum.
    {id:'chum',      name:'Chum',       inputs:{fish:2, seaweed:1},      seconds:20, value:40,   xp:6,  shape:'chum'},
  ],

  // ---- Coins from blocks ----
  // Every block that breaks may drop coins: a chance (out of 1), and from min to max coins. One entry per kind
  // of block: normal, tier 1, tier 2, tier 3 (the higher the tier, the likelier and the more).
  coinDrops: [
    {chance: 0.35, min: 1, max: 5},     // (chances raised a bit: were 0.25, 0.45, 0.65)
    {chance: 0.55, min: 1, max: 7},
    {chance: 0.75, min: 2, max: 10},
    {chance: 0.85, min: 5, max: 15},
    {chance: 0.9,  min: 8, max: 20},    // obsidian
  ],
  // The coins: value = gold it's worth. Each coin is one of these, the more valuable the rarer (chance goes
  // with 1/value: copper about 77%, silver 15%, gold 8%).
  coins: [
    {id: 'copper', value: 1,  img: SPRITES.coinCopper},
    {id: 'silver', value: 5,  img: SPRITES.coinSilver},
    {id: 'gold',   value: 10, img: SPRITES.coin},
  ],

  // ---- Levels ----
  // Every activity has its own level. Doing it gives xp; enough xp and it goes up a level.
  // The xp for the next level: firstXp to get from level 1 to 2, then "growth" times more for each level after.
  // xp per action: mining: blockXp per block broken (normal, tier 1, tier 2, tier 3), by anyone (you, Workers,
  // Drills, bombs); woodcutting: logXp per tree chopped down (not for picking up its logs); fishing: each fish's own xp (fishItems); smelting and cooking: the
  // recipe's own xp (in bars and cooking above).
  levels: {firstXp: 20, growth: 1.12, max: 99},
  // Level-up notes: when another is waiting, the one showing stays at least 'least' seconds, then fades out in 'leave' seconds.
  levelNote: {least: 1.5, leave: 0.35, unlockEach: 1.4},   // (unlockEach: seconds each unlocked thing shows, one after another)
  // ---- Hunting grounds (see HUNT) ----
  // Up to "max" creatures roam the meadow; a new one every spawnEvery seconds, of a kind your Miner combat level
  // has reached (level). Tap one to hit it (like a slime: your taps × the miner's weapon). Hit, it fights back:
  // damage every attackEvery seconds (less the miner's defence) until it's beaten. At 0 health the miner can't
  // hunt until healed (food, or waiting). Beaten: its drops ([item, from, to]) and Miner combat xp.
  // Traps (bought there, price × growth each, at most max): each catches a creature every trapEvery seconds, even
  // while you're away (its drops straight into the Inventory, at most trapCap catches waiting a trap).
  // ---- Combat (see 12f-combat.js) ----
  // Everyone (the miner and every Worker) has the same five stats, from their gear, ticket buffs, upgrades, Level
  // up tokens (the miner), their role (Workers) and boss trophies:
  //   atk = % more damage in fights, def = % less damage taken (at most equipment.defMax), hp = extra health
  //   (points), speed = % faster at everything (digging, fighting, running a station, chopping), power = % more
  //   mining damage (and chopping, in the forest).
  // crit: any hit in a fight has this chance of being a critical hit, doing mult times the damage (it's not a stat).
  combat: {
    crit: {chance: 0.06, mult: 1.6},
    // Roles (picked in a Worker's window). mods: stats the role adds.
    //   Miner: digs harder. Fighter: always goes for enemies first. Guard: digs next to the miner and jumps in front
    //   of hits meant for them (guardChance of the time, when within reach blocks). Medic: in a fight, every "every"
    //   seconds heals whoever is most hurt by heal + healShare of their full health.
    roles: {
      miner:   {name: 'Miner',   does: 'Digs harder',                        mods: {power: 25}},
      fighter: {name: 'Fighter', does: 'Goes for enemies first',             mods: {atk: 30}},
      guard:   {name: 'Guard',   does: 'Stays by the miner, takes hits for them', mods: {def: 20, hp: 3}, reach: 1.3, guardChance: 0.6},
      medic:   {name: 'Medic',   does: 'Heals the most hurt in fights',      mods: {hp: 2}, every: 5, heal: 2, healShare: 0.15},
    },
    // The block (the shield button, while there's a fight): a tap raises the shield for "raise" seconds. A hit in
    // the first "perfect" seconds is parried (no damage, and the attacker takes counter × a tap's damage); later
    // ones are blocked (half damage). A tap up to "late" seconds after a hit still parries it (phones are slow to
    // feel a tap). Then "cooldown" seconds before the next block.
    block: {raise: 0.5, perfect: 0.16, late: 0.1, cooldown: 0.9, counter: 2},
    numbers: {max: 16},                 // damage numbers on screen at once (the oldest go first)
    // Enemy behaviours: from depth "from", each slime has "chance" of one (an elite always has one), picked from
    // the kinds open at that depth.
    traits: {from: 40, chance: 0.25, kinds: {
      splitter: {name: 'Splitter', from: 40,  parts: 2, partHp: 0.35},                      // splits in two when beaten
      armoured: {name: 'Armoured', from: 60,  hits: 4, cut: 0.5},                           // half damage until hit "hits" times
      healer:   {name: 'Healer',   from: 80,  every: 4, share: 0.2, reach: 2.5},            // heals the others close by
      thief:    {name: 'Thief',    from: 100, steal: 0.04, most: 5000, flee: 10, back: 2},  // steals gold and runs; beat it for "back" × the gold
      bomber:   {name: 'Bomber',   from: 120, fuse: 1.2, reach: 1.4, damage: 2},            // blows up when beaten (blockable)
    }},
    // Elite enemies: a slime has "chance" of being one (an encounter: encChance that one of its enemies is),
    // with hp and damage times these, a gold outline, more xp, gold, and always its layer's elite loot.
    elite: {chance: 0.025, encChance: 0.3, hp: 4, damage: 1.6, xp: 5, gold: [150, 300], goldPerDepth: 2},
    // The threat meter (mine, from depth "from"): every broken block adds perBlock (× the layer's encounters), and
    // when it's full an enemy wave comes (an encounter). It doesn't fill while away.
    threat: {from: 30, perBlock: 1 / 180},
    // Boss trophies: the first time each boss is beaten (up to "count" of them), a trophy for the collection that
    // gives everyone (the miner and every Worker) a lasting stat: the stats in turn, each "amount" of it.
    trophies: {count: 20, stats: ['atk', 'def', 'hp', 'speed', 'power'], amount: {atk: 3, def: 2, hp: 2, speed: 3, power: 4},
               metals: [['Bronze', '#c9813a', '#7a4a1a'], ['Silver', '#d8dce4', '#7a8090'], ['Gold', '#f2c43a', '#9a6a12'], ['Platinum', '#9fe0e8', '#3a8090']]},
    // The bounty board (a button in the side menu): "slots" new bounties each day. need: [from, to] (× the board's size, which
    // grows with depth: 1 + depth / perDepth). Each reward is picked by weight.
    bounties: {slots: 3, perDepth: 500, kinds: [
      {tally: 'slimes',        text: 'Beat {n} slimes',              need: [15, 30]},
      {tally: 'elites',        text: 'Beat {n} elite enemies',       need: [1, 2]},
      {tally: 'parries',       text: 'Parry {n} attacks',            need: [3, 8]},
      {tally: 'encounters',    text: 'Win {n} enemy waves',          need: [1, 3]},
      {tally: 'hunts',         text: 'Hunt {n} creatures',           need: [5, 12]},
      {tally: 'dungeonFloors', text: 'Clear {n} dungeon floors',     need: [3, 6]},
      {tally: 'traitKills',    text: 'Beat {n} special enemies',     need: [4, 10]},
    ], rewards: [
      {get: {workerTicket: [2, 4]}, weight: 30}, {get: {chest: [1, 2]}, weight: 25}, {get: {rareTicket: [1, 1]}, weight: 12},
      {get: {geode: [3, 6]}, weight: 15}, {get: {boostLuck: [1, 1]}, weight: 8}, {get: {gold: [2000, 6000]}, weight: 20},
    ]},
  },

  // ---- Hunting grounds (see HUNT): a 3D field, the miner walking about behind the camera ----
  // max: creatures about at once; one every spawnEvery seconds. Creatures: from Combat "level" on; behaviour:
  // timid (runs off when it notices you), defensive (charges only once hit), aggressive (charges when it notices
  // you; "pack": how many come together). sense: how far off it notices you (pixels; halved while sneaking, less
  // while you stand still). speed / run: walking / running (pixels a second). hp: health in the first ground;
  // taps: about how many of your hits on top of that (so better weapons always matter: see HUNT.hpFor). damage:
  // its bite (× the ground's "hit"). drops: [item, from, to] (× the ground's "drops").
  // ---- Raids (see RAID): every Worker against one massive boss ----
  // The horn fills from what you do everywhere (horn.from: how much each counts; item:* = logs); full = a raid
  // boss to summon. It stays "time" seconds; its health = hits × your tap damage × growth^(tier - 1). The crews fight
  // it by themselves (each member hits every hitEvery seconds; while you're away at awayRate) and you tap to help.
  // groups: who fights (share: how hard each hits, × your tap damage). Every slamEvery seconds it slams one crew
  // (slam × slamGrowth^(tier-1) health, less their defence); a crew at 0 is out until healed with cooked food.
  // phases: at these shares of its health it changes for phaseTime seconds (burrow: only the Mine crew can hit it;
  // thicket: the Forest crew hits double; adds: it calls minions, which take the hits first, the Dungeon party
  // triple, until they're gone). rewards: by each crew's share of the damage (see RAID.win); tokens for the shop.
  raid: {
    time: 86400, hits: 20000, growth: 1.5, hitEvery: 1.5, awayRate: 0.5, slamEvery: 8, slam: 3, slamGrowth: 1.15,
    horn: {need: 2000, from: {blocks: 1, 'item:oakLog': 2, 'item:willowLog': 2, 'item:mapleLog': 3, 'item:yewLog': 3, 'item:elderLog': 4,
      dungeonFloors: 40, hunts: 10, bosses: 150, slimes: 2, elites: 25, ranch: 2}},
    groups: [
      {id: 'mine',    name: 'Mine crew',     share: 1,   worker: 0.6},
      {id: 'forest',  name: 'Forest crew',   share: 0.5},
      {id: 'dungeon', name: 'Dungeon party', share: 0.6},
      {id: 'hunt',    name: 'Hunter',        share: 0.8},
    ],
    phases: [{at: 0.75, id: 'burrow', name: 'Burrowed', text: 'Only the Mine crew can reach it'},
             {at: 0.5,  id: 'thicket', name: 'In the thicket', text: 'The Forest crew hits double'},
             {at: 0.25, id: 'adds', name: 'Minions', text: 'Clear its minions first (the Dungeon party hits them triple)', adds: 3, addHp: 0.02}],
    phaseTime: 300,
    // Worker roles in a raid (the role picked in a Worker's window counts in every crew they're in):
    //   guard   each Guard takes slamCut of a slam on their crew (together at most "most")
    //   medic   every "every" seconds each Medic heals the most hurt crew by heal of its health (a knocked-out
    //           crew too: it gets back up); while away, one Medic is enough to get every crew back up
    //   fighter in a phase (and against minions) a crew hits harder: × (1 + phase × its share of Fighters)
    //   miner   while it's burrowed, the Mine crew digs at it harder: × (1 + burrow × its share of Miners)
    roles: {guard: {slamCut: 0.15, most: 0.6}, medic: {every: 6, heal: 0.06}, fighter: {phase: 0.6}, miner: {burrow: 0.6}},
    // The supply chest: stocked before or during a raid from the Inventory (at most "cap" of each), and used by
    // itself: cooked food heals a crew that's below eatBelow of its health (one look every eatGap seconds), a bomb
    // is thrown every bombEvery seconds (bombAwayEvery while away) for "bomb" of the boss's full health (minions:
    // × bombAdds; it also reaches a burrowed boss), and a potion (any brew) makes every crew hit potionHit harder
    // for potionSeconds, one after another. While away: crews knocked out eat to get back up, and potions and
    // bombs keep being used.
    supplies: {cap: 500, eatBelow: 0.5, eatGap: 2, bombEvery: 8, bombAwayEvery: 30, bomb: 0.004, bombAdds: 3, potionSeconds: 60, potionHit: 0.5},
    // The show: the boss rising when summoned (introTime seconds; the crews wait), the freeze on the final blow
    // (hitStop seconds), then the boss falling (outroTime seconds).
    show: {introTime: 2.4, hitStop: 0.35, outroTime: 1.8},
    bosses:['Stone colossus', 'Ancient wyrm', 'Hollow king', 'Deep titan'],
    rewards: {gold: 20000, ore: 60, logs: 60, hide: 25, gear: 1, tokens: 2, growth: 1.4, ascPoints: 2},
    // The raid shop (tokens): once each.
    shop: [
      {id: 'jaws',  name: 'Iron-jaw traps', price: 3, text: 'Hunting traps catch two at a time'},
      {id: 'whet',  name: 'Raid whetstone', price: 4, text: 'Forest Workers chop 15% faster', chop: 0.15},
      {id: 'polish', name: 'Horn polish',   price: 4, text: 'The raid horn fills 50% faster', horn: 0.5},
      {id: 'drums', name: 'War drums',      price: 6, text: 'Every crew hits raid bosses 25% harder', hit: 0.25},
      {id: 'crown', name: 'Raid crown',     price: 8, text: 'A crown for the miner (hunting grounds and raids)'},
    ]},

  hunt: {max: 5, spawnEvery: 4, attackEvery: 1.6, reach: 18, strikeEvery: 1.2, tapGap: 0.25, walk: 36, sneakWalk: 16,
    creatures: [
      {id: 'rabbit', name: 'Rabbit', level: 1,  behaviour: 'timid',      sense: 70,  speed: 10, run: 60, hp: 3,  taps: 1, damage: 0, xp: 3,  drops: [['meat', 0, 1], ['leather', 0, 1]]},
      {id: 'boar',   name: 'Boar',   level: 1,  behaviour: 'defensive',  sense: 50,  speed: 8,  run: 44, hp: 6,  taps: 3, damage: 1, xp: 6,  drops: [['meat', 1, 2], ['leather', 0, 1], ['bone', 0, 1]]},
      {id: 'deer',   name: 'Deer',   level: 5,  behaviour: 'timid',      sense: 90,  speed: 10, run: 70, hp: 10, taps: 3, damage: 0, xp: 10, drops: [['meat', 1, 3], ['leather', 1, 2], ['bone', 0, 1]]},
      {id: 'wolf',   name: 'Wolf',   level: 10, behaviour: 'aggressive', sense: 80,  speed: 12, run: 52, hp: 14, taps: 4, damage: 2, xp: 14, pack: [2, 3], drops: [['meat', 1, 2], ['leather', 1, 2], ['bone', 0, 1]]},
      {id: 'beetle', name: 'Beetle', level: 20, behaviour: 'defensive',  sense: 40,  speed: 6,  run: 30, hp: 26, taps: 5, damage: 3, xp: 26, drops: [['bone', 1, 3], ['leather', 0, 1]]},
      {id: 'bear',   name: 'Bear',   level: 30, behaviour: 'aggressive', sense: 70,  speed: 7,  run: 34, hp: 45, taps: 8, damage: 5, xp: 45, drops: [['meat', 2, 4], ['leather', 2, 3], ['bone', 1, 2]]},
    ],
    // Grounds: picked at the top left once your Combat level reaches theirs; each its own creatures, ground colour
    // (tint; snow: snowy), trees (and their season: else today's) and how much tougher (hp: health ×, hit: bites ×) and richer (drops: ×) it is.
    grounds: [
      {id: 'meadow', name: 'Meadow',      level: 1,  tint: null,      tree: 'oak',    kinds: ['rabbit', 'boar', 'deer'], hp: 1,   hit: 1,   drops: 1},
      {id: 'pines',  name: 'Pine woods',  level: 10, tint: '#3f7a5a', tree: 'yew',    season: 'summer', kinds: ['deer', 'boar', 'wolf'],   hp: 1.6, hit: 1.4, drops: 1.5},
      {id: 'swamp',  name: 'Swamp',       level: 20, tint: '#6a7a3a', tree: 'willow', season: 'summer', kinds: ['wolf', 'beetle'],         hp: 2.6, hit: 2,   drops: 2},
      {id: 'hills',  name: 'Snowy hills', level: 30, tint: '#dde8f2', snow: true, tree: 'yew', season: 'winter', kinds: ['wolf', 'bear'], hp: 4.1, hit: 2.8, drops: 2.5},
    ],
    // Traps (bought; at most max): standing near where you start. Every trapEvery seconds each catches
    // something from the ground you're in (at most trapCap waiting in each), also while you're away. Walk to
    // one (tap it) to empty them all.
    trap: {price: 2000, growth: 1.6, max: 10, trapEvery: 600, trapCap: 12}},

  // ---- Ranch (see RANCH) ----
  // Pens of animals, bought there (price × growth for each next one, at most max). Each animal makes its product
  // every "every" seconds, eating one crop from the Inventory each time (no crops: it waits), even while you're
  // away. At most "cap" products wait per animal; tap Collect.
  ranch: {animals: [
    {id: 'chicken', name: 'Chickens', one: 'Chicken', product: 'egg',  every: 300, price: 600,  growth: 1.5, max: 6, cap: 6},
    {id: 'cow',     name: 'Cows',     one: 'Cow',     product: 'milk', every: 600, price: 2500, growth: 1.6, max: 4, cap: 4},
    {id: 'sheep',   name: 'Sheep',    one: 'Sheep',   product: 'wool', every: 900, price: 1800, growth: 1.6, max: 4, cap: 4},
  ]},

  // ---- Mountain quarry (see QUARRY) ----
  // A 3D ledge of the mountain, like the Hunting grounds: rocks stand about; tap one to walk over and break it (you
  // strike by yourself every strikeEvery seconds once within reach; each tap, at most every tapGap seconds, is one
  // more strike). Up to "max" rocks, a new one every spawnEvery seconds. A strike does (1 + Quarrying level ×
  // perLevel) × your quarry pick's cut. Broken rocks give their drops ([item, from, to], × the ledge's drops) and
  // Quarrying xp, and fill the ledge's boss bar by barPer. A full bar: summon the ledge's boss; beat it to open the
  // next ledge (which also needs its Quarrying level). Losing (the miner's health runs out): the boss leaves, the
  // bar stays full. hp: the rocks' and boss's health ×; tint/snow: the ground's look.
  quarry: {max: 6, spawnEvery: 3, reach: 20, strikeEvery: 1, tapGap: 0.22, walk: 38, perLevel: 0.1, barPer: 0.05,
    rocks: [
      {id: 'boulder',   name: 'Boulder',        hp: 5,   xp: 3,  stone: 'rock',      drops: [['rock', 2, 4]]},
      {id: 'granite',   name: 'Granite block',  hp: 8,   xp: 5,  stone: 'granite',   drops: [['granite', 2, 3], ['rock', 0, 2]]},
      {id: 'slate',     name: 'Slate shelf',    hp: 14,  xp: 9,  stone: 'slate',     drops: [['slate', 2, 3], ['rock', 0, 1]]},
      {id: 'marble',    name: 'Marble block',   hp: 22,  xp: 14, stone: 'marble',    drops: [['marble', 2, 3]]},
      {id: 'basalt',    name: 'Basalt column',  hp: 34,  xp: 20, stone: 'basalt',    drops: [['basalt', 2, 3]]},
      // Veins: a rock with a mineral showing (vein: the mineral's colours sparkle on it).
      {id: 'quartzV',   name: 'Quartz vein',    hp: 12,  xp: 10, stone: 'granite',   vein: 'quartz',    drops: [['quartz', 1, 2], ['granite', 0, 2]]},
      {id: 'amberV',    name: 'Amber vein',     hp: 20,  xp: 16, stone: 'slate',     vein: 'amber',     drops: [['amber', 1, 2], ['slate', 0, 2]]},
      {id: 'jadeV',     name: 'Jade vein',      hp: 30,  xp: 24, stone: 'marble',    vein: 'jade',      drops: [['jade', 1, 1], ['marble', 0, 2]]},
      {id: 'moonV',     name: 'Moonstone vein', hp: 44,  xp: 34, stone: 'basalt',    vein: 'moonstone', drops: [['moonstone', 1, 1], ['basalt', 0, 2]]},
      {id: 'starV',     name: 'Starstone vein', hp: 60,  xp: 50, stone: 'basalt',    vein: 'starstone', drops: [['starstone', 1, 1], ['moonstone', 0, 1]]},
    ],
    // Ledges, from the bottom up: rocks = [rock id, how often] each; boss = its name, health (× hp) and how hard it
    // slams (damage before your defence, every slamEvery seconds); reward = what beating it the first time gives.
    ledges: [
      {id: 'foothills', name: 'Foothills',     level: 1,  tint: '#b8a070', tree: 'oak',  hp: 1,   drops: 1,
        rocks: [['boulder', 6], ['granite', 3], ['quartzV', 1]],
        boss: {name: 'Rubble golem',   hp: 120,  damage: 2,  slamEvery: 2.6, colors: ['#3a3430', '#7a6e64', '#a89a8a', '#ffcc4a']}, reward: {gold: 5000, quartz: 3}},
      {id: 'ridge',     name: 'Granite ridge', level: 10, tint: '#a08a84', tree: 'yew',  hp: 1.6, drops: 1.2,
        rocks: [['granite', 5], ['slate', 3], ['quartzV', 2], ['amberV', 1]],
        boss: {name: 'Granite golem',  hp: 300,  damage: 4,  slamEvery: 2.4, colors: ['#4a3a3a', '#9a8682', '#c8b4ae', '#ff8a4a']}, reward: {gold: 15000, amber: 3}},
      {id: 'cliffs',    name: 'Marble cliffs', level: 20, tint: '#d0ccd4', tree: null,   hp: 2.5, drops: 1.4,
        rocks: [['slate', 3], ['marble', 4], ['amberV', 2], ['jadeV', 1]],
        boss: {name: 'Marble warden',  hp: 700,  damage: 7,  slamEvery: 2.2, colors: ['#6a6a76', '#e2e2ea', '#ffffff', '#4ae0ff']}, reward: {gold: 40000, jade: 3}},
      {id: 'peaks',     name: 'Slate peaks',   level: 30, tint: '#6a7488', tree: null,   hp: 4,   drops: 1.7,
        rocks: [['marble', 3], ['basalt', 3], ['jadeV', 2], ['moonV', 1]],
        boss: {name: 'Basalt brute',   hp: 1500, damage: 11, slamEvery: 2,   colors: ['#101012', '#2e2e34', '#55555e', '#ff4a2a']}, reward: {gold: 90000, moonstone: 2}},
      {id: 'snowline',  name: 'Snowline',      level: 45, tint: '#dde8f2', snow: true, tree: 'yew', hp: 6, drops: 2,
        rocks: [['basalt', 4], ['jadeV', 2], ['moonV', 2], ['starV', 1]],
        boss: {name: 'Frost colossus', hp: 3200, damage: 16, slamEvery: 1.9, colors: ['#4a6a8a', '#a8c8e8', '#f0f8ff', '#4affff']}, reward: {gold: 200000, starstone: 2}},
      {id: 'summit',    name: 'Summit',        level: 60, tint: '#e8eef6', snow: true, tree: null, hp: 9, drops: 2.5,
        rocks: [['basalt', 3], ['moonV', 3], ['starV', 2]],
        boss: {name: 'Storm titan',    hp: 7000, damage: 24, slamEvery: 1.8, colors: ['#2a1a4a', '#6a4aa8', '#c0a0ff', '#ffff6a']}, reward: {gold: 500000, starstone: 5}},
    ],
    // The quarry crew: Workers (from the mine or forest) sent here. Each cuts a stone from the ledge you're on every
    // "every" seconds (faster with their power: × 1 + power / 100), into the stone cart (at most cap each), also while
    // you're away. Tap the cart (or Collect) to empty it. They also help hit the boss (crewHit × your strike each).
    crew: {max: 4, every: 300, cap: 12, xp: 0.5, crewHit: 0.25},
  },

  // ---- Dungeon (see DUNGEON) ----
  // Floors of enemies (1 to 3 a room). The miner and up to "party" - 1 of your best mine Workers (not injured or
  // busy) fight by themselves, one attack every tick seconds: each of them in turn hits a random enemy (miner: taps ×
  // weapon; Workers: their weapon), then each enemy in turn hits a random one of them (less defence). Enemies: hp × hpGrowth per floor, damage ×
  // damageGrowth. Each floor cleared adds loot to the bag: Go deeper, or Leave with it. Everyone down: the bag is
  // lost, and the Workers who fell are injured (see CFG.health). From relicFloor, a relicChance per floor of an
  // ancient relic; from meteoriteFloor, meteorite pieces.
  dungeon: {party: 3, tick: 0.4, enemies: [1, 3], hp: 6, hpGrowth: 1.22, damage: 1, damageGrowth: 1.12,
    // The rooms (your layouts, top row first; the party comes in at the bottom, leaves at the top): # = wall,
    // . = floor, T = floor with a torch, R = red carpet, a space = nothing (open sides). An opening in the top row
    // has your mine door with its gate (not on carpet: the way into the boss's room is open). Regular floors are
    // one of "regular" at random; branchChance of them have two ways out ("branch": you pick one of two rooms
    // next); the floor before the boss is "lead" (leading up to it) and the boss's floor "boss".
    layouts: {
      hall:   ['###.###', '#.....#', '#.....#', '#T...T#', '#.....#', '#.....#', '###.###'],
      branch: ['##.#.##', '#.....#', '#.....#', '#T...T#', '#.....#', '#.....#', '###.###'],
      narrow: ['##.##', '#...#', '#...#', '#T.T#', '#...#', '#...#', '##.##'],
      bridge: ['##.##', ' ... ', ' ... ', ' T.T ', ' ... ', ' ... ', '##.##'],
      lead:   ['##RRR##', '#TRRRT#', '#.....#', '#.....#', '#.....#', '#T...T#', '###.###'],
      boss:   ['###.###', '#.....#', '#.RRR.#', '#TRRRT#', '#.RRR.#', '#.RRR.#', '##RRR##'],
    },
    regular: ['hall', 'narrow', 'bridge'], branchChance: 0.4,
    // Each floor cleared adds to the bag: gold (growing per floor), gems (one, sometimes two), maybe a geode, a
    // worker ticket or a treasure chest; from floor 12 meteorite pieces, from floor 8 sometimes an ancient relic.
    gold: 220, goldGrowth: 1.3, gemChance: 0.7, geodeChance: 0.5, ticketChance: 0.25, chestChance: 0.12,
    relicFloor: 8, relicChance: 0.1, meteoriteFloor: 12,
    // Risk: everything a floor adds to the bag is worth more the deeper you are: × (1 + bagGrowth per floor down).
    bagGrowth: 0.1,
    // After each floor, pick one of two doorways (weight = how often each kind turns up). Boss floors have no
    // choice. fight: enemies, loot as usual. elite: tougher enemies (hp ×, damage ×), loot × loot. rest: everyone
    // heals heal of their health. treasure: one tough guard, then a charm you don't have yet (or loot ×2).
    // shrine: a blessing for the rest of the run, for "cost" of the bag's gold. trap: spikes take "hurt" of
    // everyone's health, but the bag's gold grows × bag. merchant: buy food and charms with the bag's gold.
    rooms: {
      fight:    {name: 'Fight',         weight: 4, desc: 'Enemies, and loot as usual.'},
      elite:    {name: 'Elite',         weight: 2, hp: 1.6, dmg: 1.4, loot: 2, desc: 'Tougher enemies, double loot.'},
      rest:     {name: 'Rest',          weight: 2, heal: 0.3, desc: 'Everyone standing heals 30%. No loot.'},
      treasure: {name: 'Treasure',      weight: 1, hp: 3, dmg: 1.5, desc: 'One tough guard. Beat it for a charm (or rich loot).'},
      shrine:   {name: 'Shrine',        weight: 1, cost: 0.25, desc: 'A blessing for the rest of the run, for a quarter of the bag\'s gold.'},
      trap:     {name: 'Trap',          weight: 1, hurt: 0.2, bag: 1.25, desc: 'Spikes hurt everyone (20%), but the bag\'s gold grows by 25%.'},
      merchant: {name: 'Merchant',      weight: 1, desc: 'Spend the bag\'s gold on food and charms.'},
      boss:     {name: 'Boss',          weight: 0, desc: 'The floor\'s boss. A relic, a charm or a rare ticket for sure.'},
    },
    // Every "every" floors: a boss (one big enemy: hp ×, damage ×). Every slamEvery-th of its attacks is a slam
    // that hits the whole party (slam × its damage each). Beating it: double loot, plus a relic you haven't found
    // (else a charm you don't have, else an epic ticket).
    boss: {every: 5, name: 'Slime King', hp: 6, dmg: 1.6, slamEvery: 4, slam: 0.6},
    // Positions (tap the party to swap): the front row is hit "frontHit" times as often as the back row (while
    // anyone stands in front) and hits "frontDamage" × harder.
    rows: {frontHit: 3, frontDamage: 1.15},
    // Blessings (from shrines; for the rest of the run): atk = more attack, def = less damage taken, gold = more
    // gold, crit = more crit chance (all as fractions).
    blessings: [
      {id: 'might', name: 'Might',     desc: '+25% attack',             atk: 0.25},
      {id: 'stone', name: 'Stoneskin', desc: '20% less damage taken',    def: 0.2},
      {id: 'greed', name: 'Greed',     desc: '+40% gold',               gold: 0.4},
      {id: 'focus', name: 'Focus',     desc: '+12% chance of a crit',   crit: 0.12},
    ],
    // Charms: Dungeon-only gear (found in treasure rooms, from bosses and at merchants; wear up to "charmSlots").
    // atk / def / gold / crit as blessings; heal = everyone standing heals this after each floor; block = each of
    // the party shrugs off the first hit of every floor.
    charmSlots: 3,
    // Run modifiers ("curses", picked on the start screen before entering): each makes the run harder and adds
    // "loot" to everything the bag gets (gold and the chance of every item). hp / dmg: enemies' health / damage
    // (+ that fraction); more: extra enemies in every fight; noFood: no eating in the run; noRest: rest rooms
    // heal nothing.
    curses: [
      {id: 'tough',    name: 'Tough',    desc: 'Enemies have 50% more health',  hp: 0.5,  loot: 0.3},
      {id: 'fierce',   name: 'Fierce',   desc: 'Enemies hit 40% harder',        dmg: 0.4, loot: 0.3},
      {id: 'swarm',    name: 'Swarm',    desc: 'One more enemy in every fight', more: 1,  loot: 0.25},
      {id: 'hungry',   name: 'Hungry',   desc: 'No food during the run',        noFood: 1, loot: 0.2},
      {id: 'restless', name: 'Restless', desc: 'Rest rooms heal nothing',       noRest: 1, loot: 0.15},
    ],
    // Floor milestones: the first time you clear that floor, an epic ticket goes in the bag and its gift is
    // yours for good (a run's best floor before milestones existed counts too, without the ticket).
    // charmSlot: one more charm slot. theme: new floors join the themes (in the loop after the others).
    // gold: more Dungeon gold. carpet: a royal carpet in the start screen's hallway. blessing: every run starts
    // with a random blessing.
    milestones: [
      {floor: 25,  gift: 'charmSlot', name: '4th charm slot'},
      {floor: 50,  gift: 'theme',     name: 'New floors: Crystal depths', theme: {name: 'Crystal depths', tint: '#5fe0d0', slimes: [2, 5], trait: 'shards'}},
      {floor: 75,  gift: 'gold',      name: '+10% Dungeon gold', gold: 0.1},
      {floor: 100, gift: 'carpet',    name: 'Royal carpet in the hallway'},
      {floor: 125, gift: 'charmSlot', name: '5th charm slot'},
      {floor: 150, gift: 'theme',     name: 'New floors: Golden vaults', theme: {name: 'Golden vaults', tint: '#ffc83a', slimes: [3, 6], trait: 'rich'}},
      {floor: 200, gift: 'blessing',  name: 'Every run starts with a blessing'},
    ],
    charms: [
      {id: 'whetstone',   name: 'Whetstone',    desc: '+20% attack',                        atk: 0.2},
      {id: 'ward',        name: 'Ward',         desc: '15% less damage taken',              def: 0.15},
      {id: 'lantern',     name: 'Lantern',      desc: '+25% gold',                          gold: 0.25},
      {id: 'bandage',     name: 'Bandage',      desc: 'Everyone heals 10% after each floor', heal: 0.1},
      {id: 'luckyCoin',   name: 'Lucky coin',   desc: '+8% chance of a crit',               crit: 0.08},
      {id: 'shieldCharm', name: 'Shield charm', desc: 'Everyone blocks the first hit of each floor', block: 1},
    ],
    // The merchant: food (price per piece) and one charm you don't have (charm price), all × (1 + priceGrowth per floor).
    merchant: {food: {cookedFish: 60, cookedMeat: 110, omelette: 180}, charm: 1500, priceGrowth: 0.08},
    // Food you can tap in a run: heals the one of the party worst off (CFG.boss.heal says how much).
    // Floor themes, every themeEvery floors (then round again): a name, a colour for the blocks (null = your
    // blocks as drawn) and the slimes that live there (their kind numbers in CFG.slime.kinds).
    themeEvery: 10,
    // trait: what the slimes there do (see traits).
    themes: [
      {name: 'Stone halls',   tint: null,      slimes: [0, 2], trait: 'armored'},
      {name: 'Mossy caves',   tint: '#6fb04f', slimes: [1],    trait: 'regen'},
      {name: 'Ice caverns',   tint: '#9fd8ff', slimes: [0, 5], trait: 'chill'},
      {name: 'Lava depths',   tint: '#ff6a2a', slimes: [3, 4], trait: 'burn'},
      {name: 'Shadow halls',  tint: '#8a6ad0', slimes: [6, 5], trait: 'dodge'},
    ],
    // Slime variants, by floor theme. armored: they take "less" less damage. regen: on each of their turns they
    // heal "heal" of their health. chill: a hit has "chance" to freeze who it hits (they skip their next go).
    // burn: a hit sets who it hits burning (they lose "burn" of their health on each of their next "turns"
    // goes). dodge: "chance" of the party's attacks miss. shards: a slime that's beaten hits a random one of
    // the party for "hit" × its damage. rich: "hp" more health, "gold" more gold.
    traits: {
      armored: {name: 'Armored', desc: 'Slimes here take 15% less damage', less: 0.15},
      regen:   {name: 'Regrowing', desc: 'Slimes here heal a little on each of their turns', heal: 0.04},
      chill:   {name: 'Chilling', desc: 'Their hits can freeze: skip the next go', chance: 0.25},
      burn:    {name: 'Burning', desc: 'Their hits burn for two goes', burn: 0.04, turns: 2},
      dodge:   {name: 'Shadowy', desc: '20% of your attacks miss', chance: 0.2},
      shards:  {name: 'Shattering', desc: 'Beaten slimes burst, hurting one of the party', hit: 0.3},
      rich:    {name: 'Golden', desc: 'Tougher slimes, more gold', hp: 0.25, gold: 0.4},
    },
    // Party synergies (who's in the party, and where they stand), on top of charms and blessings.
    synergies: [
      {id: 'pair',     name: 'Pair',      desc: 'Two Workers of the same rarity: +10% attack', atk: 0.1},
      {id: 'vanguard', name: 'Vanguard',  desc: 'Everyone in the front row: +12% attack',     atk: 0.12},
      {id: 'guard',    name: 'Guard',     desc: 'The miner in front, the Workers at the back: 15% less damage taken', def: 0.15},
      {id: 'backline', name: 'Back line', desc: 'Two or more at the back: +8% chance of a crit', crit: 0.08},
      {id: 'full',     name: 'Full party', desc: 'Three in the party: everyone heals 5% after each floor', heal: 0.05},
    ],
    // The daily challenge: one floor a day, the same for everyone that day (its floor between floors[0] and
    // floors[1], its curses and its slimes picked from the date). Clearing it puts the reward in the bag (once a day).
    daily: {floors: [12, 45], curses: 2, reward: {epicTicket: 1, chest: 2}, gold: 4},
    // The hall of fame: your best runs (up to "keep"), as banners on the hallway's walls.
    fame: {keep: 5},
    // Links with the other areas. barricade: "logs" of "log" from the forest's yard, picked on the start screen
    // and spent when you enter: "def" less damage taken all run. meal: with the forest camp's campfire built, the
    // party heals this much after every boss (a hot meal).
    // Gear from bosses: every boss beaten drops one piece (into the bag; yours if you get out). A piece you
    // have already goes up a level (at most maxLevel). Each piece adds its bonus × its level for the whole
    // party (atk / def / crit / gold / heal: as the charms). Pieces owned: 3 different = set3, all 5 = set5.
    gear: {maxLevel: 5, pieces: [
      {id: 'crown',  name: 'Slime crown', desc: '+6% health back after each floor', heal: 0.03, color: '#ffc83a'},
      {id: 'ring',   name: 'Gel ring',    desc: '+6% attack',  atk: 0.06,  color: '#5fe0d0'},
      {id: 'cape',   name: 'Royal cape',  desc: '+5% defence', def: 0.05,  color: '#c03a3a'},
      {id: 'boots',  name: 'Jelly boots', desc: '+3% crit',    crit: 0.03, color: '#7fe07f'},
      {id: 'amulet', name: 'Ooze amulet', desc: '+8% gold',    gold: 0.08, color: '#b07ae0'},
    ], set3: {atk: 0.1, name: '3 pieces: +10% attack'}, set5: {heal: 0.1, name: 'All 5: +10% health back after each floor'}},
    // Secret rooms: a cleared fight now and then (chance) shows a cracked wall; the miner can break it open
    // (costing "cost" of his health) for "loot" extra rolls of loot.
    secret: {chance: 0.15, cost: 0.2, loot: 2},
    // Medals and scars (each Worker keeps theirs; the miner too): getting out alive from floor medalFloor or
    // deeper: a medal (at most medals; each: + medalAtk damage). Falling in a run: a scar (at most scars; each:
    // + scarCrit chance of a crit, but + scarHurt damage taken).
    marks: {medalFloor: 20, medals: 5, medalAtk: 0.04, scars: 3, scarCrit: 0.03, scarHurt: 0.03},
    // Floor hazards: a fight floor has one now and then (chance), hurting after every round: spikes = the front
    // row loses "hurt" of their health; poison = the back row; rocks = a rock falls on anyone (party or slime)
    // for "rock" of their health.
    hazards: {chance: 0.35, hurt: 0.03, rock: 0.08, kinds: {
      spikes: {name: 'Spikes', desc: 'Spikes under the front row: they lose 3% health every round'},
      poison: {name: 'Poison', desc: 'Poison pools by the back row: they lose 3% health every round'},
      rocks:  {name: 'Falling rocks', desc: 'A rock falls on someone every round (party or slime)'},
    }},
    // Time for each fight (seconds of fight time, so fast-forward runs it down faster too): a boss fight gets
    // boss, every other fight normal. Out of time: the party is beaten (the bag is lost).
    timer: {normal: 120, boss: 300, warn: 20},
    links: {barricade: {log: 'oakLog', logs: 60, def: 0.1}, meal: 0.3}},

  // ---- Health (see HEALTH) ----
  // The miner and the Workers keep the health a fight left them with. Out of fights it comes back by itself: 1
  // every regenEvery seconds (cooked food from the Heal buttons fills it at once; in fights they eat by themselves,
  // see boss.eatBelow). A miner knocked out by a slime gets up with getUp of their health.
  // A Worker knocked out outside a boss fight is injured: they leave to rest for injuredSeconds (can't mine, ride
  // a Drill, run a station or go on an expedition), then come back with full health; Heal (food) ends it early.
  // (In boss fights a knocked-out Worker still just gets up again after boss.koSeconds.)
  health: {regenEvery: 20, getUp: 0.3, injuredSeconds: 240},

  // ---- Goals (the little goal board under the gold counter, see GOALS) ----
  // Always "count" short goals at once, picked at random from what you can do now (depth, blocks, ores, bars,
  // logs, fish, slimes, encounters, the next boss). Each pays gold (gold × the goal's size, more the deeper you
  // are), and sometimes a treasure chest (chest), worker tickets (tickets) or a level token (token).
  goals: {count: 3, gold: 40, goldPerDepth: 0.6, chest: 0.25, tickets: 0.2, token: 0.15},

  // ---- Lasting bonuses (see BONUS) ----
  // Every lasting bonus in the game (collection sets, relics, boss trophies, Base parts) is written the same way:
  // bonus: {kind: amount}. Bonuses of the same kind just add up. This list says what each kind does, and is
  // where every description of a bonus comes from (n: the amount; a percentage where it says %).
  bonusKinds: {
    power:   n => `+${n}% mining power`,             atk:     n => `+${n}% attack for everyone`,
    def:     n => `+${n}% defence for everyone`,     hp:      n => `+${n} HP for everyone`,
    speed:   n => `+${n}% speed for everyone`,       coins:   n => `+${n}% coins from blocks`,
    sell:    n => `Everything sells for ${n}% more`, gems:    n => `Gems ${n}% more often`,
    workers: n => `Workers mine ${n}% faster`,       xp:      n => `+${n}% xp in every skill`,
    bars:    n => `The Furnace ${n}% faster`,        fish:    n => `${n}% chance of an extra fish`,
    crops:   n => `Crops grow ${n}% faster`,         bench:   n => `+${n} places on the bench`,
    mineRoom: n => `+${n} workers in the mine`,      bossHp:  n => `Workers +${n} HP in boss fights`,
    upgradeCost: n => `Worker upgrades ${n}% cheaper`,
  },

  // ---- Collection book (the Collection button in the side menu, see COLLECTION) ----
  // Everything you've ever found, in sets. Finding every one of a set gives its bonus for good.
  // bonus: what it adds (see bonusKinds above).
  collection: {sets: [
    {id: 'ores',    name: 'Ores',    bonus: {power: 5}},
    {id: 'gems',    name: 'Gems',    bonus: {gems: 25}},
    {id: 'bars',    name: 'Bars',    bonus: {bars: 10}},
    {id: 'fish',    name: 'Fish',    bonus: {fish: 5}},
    {id: 'crops',   name: 'Crops',   bonus: {crops: 10}},
    {id: 'workers', name: 'Workers', bonus: {workers: 5}},
    {id: 'fossils', name: 'Fossils', bonus: {coins: 10}},
    {id: 'relics',  name: 'Ancient relics', bonus: {power: 10}},
    {id: 'animals', name: 'Animal goods', bonus: {sell: 5}},
    {id: 'elite',   name: 'Elite loot',   bonus: {atk: 10}},
    {id: 'trophies', name: 'Boss trophies', bonus: {hp: 5}},
  ]},

  // ---- Level up (the Level up button in the side menu) ----
  // Each play area has its own window: every level gained in that area's skill gives one level token, to spend on
  // one of its stats there (each token adds "per": small, as they build up over time). Levels gained before this
  // count too. The mine: HP (the miner's health), Attack (% more damage) and Defence (% of a hit blocked, together
  // with equipment at most equipment.defMax) only count in boss fights and enemy encounters (slimes too);
  // Mining power: % more damage to blocks when the miner digs. An area without stats yet saves its tokens.
  levelUp: {
    mine:   {skill: 'mining', who: 'Miner', stats: [
      {id: 'hp',    name: 'HP',           per: 1, unit: ''},
      {id: 'atk',   name: 'Attack',       per: 1, unit: '%'},
      {id: 'def',   name: 'Defence',      per: 1, unit: '%'},
      {id: 'power', name: 'Mining power', per: 2, unit: '%'},
    ]},
    forest: {skill: 'woodcutting', who: 'Forest crew', stats: []},
    pond:   {skill: 'fishing',     who: 'Fisher',     stats: []},
    farm:   {skill: 'farming',     who: 'Farmer',     stats: []},
  },

  skills: {
    mining:      {name: 'Mining', extraXp: 40},   // extraXp: added to every level's xp, so the first levels go slower (later ones hardly change)
    woodcutting: {name: 'Woodcutting'},
    fishing:     {name: 'Fishing'},
    smelting:    {name: 'Smelting'},
    cooking:     {name: 'Cooking'},
    smithing:    {name: 'Smithing'},
    crafting:    {name: 'Crafting'},
    farming:     {name: 'Farming'},
    herblore:    {name: 'Herblore'},   // (brewing potions at the Herbalist)
    quarrying:   {name: 'Quarrying'},  // (breaking rocks at the Mountain quarry)
    combat:      {name: 'Miner combat', extraXp: 80},    // from hitting bosses: unlocks better equipment (CFG.equipment.levels)
    workerCombat:{name: 'Worker combat', extraXp: 80},   // the same for the Workers (all of them share one level)
  },
  blockXp: [1, 2, 3, 5, 8],            // normal, tier 1, 2, 3, obsidian
  logXp: 2,            // (was 5: Woodcutting levelled too fast)

  // ---- Offline progress ----
  // While the game is closed (or hidden), Workers, Drills and Auto mine keep digging, worked out when
  // you come back, up to maxHours. Shorter absences than minSeconds are ignored.
  offline: {maxHours: 4, minSeconds: 10, forestSample: 600},

  // ---- Coming back (see AWAY) ----
  // Time away (counted up to the time-away limit) gives, on top of what was mined:
  //  - Rested: perHour minutes of it for every hour (at least fromMinutes away; at most max minutes saved up).
  //    While it lasts, coins from blocks and all xp are × mult. It only runs down while you play.
  //  - Night haul crates: one for every crateEvery hours (at most crateMax at once). Opened like a treasure chest,
  //    with crateRolls prizes each × crateMult.
  //  - Treasure maps: a mapChance chance for every hour (only found while away).
  //  - A rumor (rumor): after at least fromMinutes away, a tip about something [from, to] lines below you. Get
  //    there within minutes and it's yours.
  away: {
    rested: {perHour: 10, max: 60, fromMinutes: 30, mult: 2},
    crateEvery: 2, crateMax: 6, crateRolls: 4, crateMult: 2,
    mapChance: 0.12,
    rumor: {fromMinutes: 30, from: 15, to: 45, minutes: 60,
            kinds: [{text: 'A buried treasure chest', get: {chest: 1}, weight: 3},
                    {text: 'A rich vein of ore', vein: 25, weight: 4},         // vein: that many of the best ore you can mine
                    {text: "A lost miner's ticket stash", get: {workerTicket: 4}, weight: 2},
                    {text: 'An old map in the rock', get: {treasureMap: 1}, weight: 1}]},
  },

  // ---- Treasure maps (see MAPS) ----
  // Using one starts one of these, picked at random (weight):
  //  - vein: a golden vein for seconds: every block breaks with coins (× coins) and ore, gems × gems.
  //  - guardian: a guardian (an elite enemy with hp × its health) that guards treasure (chests, items × items).
  //  - dive: a bonus layer: the next "lines" lines are rich: every block gives one of your best ores, gems × gems.
  maps: {
    vein:     {weight: 3, seconds: 45, coins: 5, gems: 3},
    guardian: {weight: 2, hp: 4, chests: 2, items: 2},
    dive:     {weight: 2, lines: 20, gems: 3, best: 3},          // best: one of your this many most valuable ores
  },

  // ---- Daily reward (see DAILY) ----
  // Once a day (a new day at 00:00 GMT+1), from the Inbox. A 7-day cycle: each day the next reward; missing a day
  // goes back one step. gold: that many × goldUnit (+ goldPerDepth for each line of depth) gold.
  daily: {
    days: [{gold: 5}, {workerTicket: 3}, {chest: 1}, {gold: 15}, {workerTicket: 6}, {chest: 2, geode: 2}, {rareTicket: 1, nightCrate: 1}],
    goldUnit: 100, goldPerDepth: 10, utcOffset: 1,
  },

  // ---- Ascension (see ASC) ----
  // From depth "from": start over (almost everything goes; kept: the collection book with relics and trophies,
  // your ascension perks, settings) for ascension points: "base" + 1 for every "per" lines below "from".
  // Perks: each level costs cost × growth^level points (up to max levels). bonus: a lasting bonus of that kind
  // per level (see bonusKinds); away: + hours to the time-away limit; rested: + minutes of Rested you can save
  // up; gold: start each run with this much gold; friends: Workers you may bring along into the next run (picked
  // in the Ascension window: they keep their name, look, buffs and role; their level and gear start over).
  // Ascension: from depth "from". Points: base + 1 per "per" depth past it, plus (points) 1 per dungeonFloors
  // floors cleared in the Dungeon this run, forestBoss for each forest boss beaten this run and 1 per
  // mineBosses mine bosses beaten.
  ascension: {
    from: 1500, base: 10, per: 100,
    points: {dungeonFloors: 10, forestBoss: 3, mineBosses: 2},
    // The perk tree: three branches; a perk can be bought once "needs" (another perk at a level) is met.
    // unlock: a one-time ascension unlock (max 1): keepShop = Expeditions and the Base stay bought; party4 = a
    // 4th in the Dungeon party; regionPass = Willow marsh's boss counts as beaten every run; maps = start each
    // run with 3 treasure maps. dgAtk: Dungeon attack + that % a level.
    branches: [{id: 'mine', name: 'Mining'}, {id: 'wilds', name: 'Wilds'}, {id: 'crew', name: 'Crew'}],
    perks: [
      {id: 'power',   branch: 'mine',  name: 'Heavy pick',    bonus: {power: 5},   max: 20, cost: 1, growth: 1.3},
      {id: 'coins',   branch: 'mine',  name: 'Golden touch',  bonus: {coins: 10},  max: 20, cost: 1, growth: 1.25, needs: ['power', 1]},
      {id: 'gold',    branch: 'mine',  name: 'Nest egg',      gold: 5000,          max: 10, cost: 1, growth: 1.5,  needs: ['coins', 2]},
      {id: 'keepShop', branch: 'mine', name: 'Old maps',      unlock: 'Expeditions and the Base stay bought when you ascend', max: 1, cost: 8, growth: 1, needs: ['coins', 3]},
      {id: 'maps',    branch: 'mine',  name: 'Treasure hunter', unlock: 'Start every run with 3 treasure maps', max: 1, cost: 5, growth: 1, needs: ['gold', 1]},
      {id: 'xp',      branch: 'wilds', name: 'Quick learner', bonus: {xp: 10},     max: 20, cost: 1, growth: 1.25},
      {id: 'away',    branch: 'wilds', name: 'Long nights',   away: 2,             max: 10, cost: 2, growth: 1.35, needs: ['xp', 1]},
      {id: 'rested',  branch: 'wilds', name: 'Deep sleep',    rested: 15,          max: 8,  cost: 2, growth: 1.4,  needs: ['away', 2]},
      {id: 'regionPass', branch: 'wilds', name: 'Forest pass', unlock: 'Willow marsh is open from the start (its boss counts as beaten)', max: 1, cost: 6, growth: 1, needs: ['away', 1]},
      {id: 'workers', branch: 'crew',  name: 'Old hands',     bonus: {workers: 10},max: 15, cost: 2, growth: 1.3},
      {id: 'dgAtk',   branch: 'crew',  name: 'Battle drills', dgAtk: 5,            max: 10, cost: 2, growth: 1.35, needs: ['workers', 1]},
      {id: 'friends', branch: 'crew',  name: 'Old friends',   friends: 1,          max: 3,  cost: 3, growth: 2,    needs: ['workers', 2]},
      {id: 'party4',  branch: 'crew',  name: 'Bigger party',  unlock: 'A 4th in the Dungeon party', max: 1, cost: 10, growth: 1, needs: ['dgAtk', 2]},
    ],
    // Twists: from ascension "twistFrom" on, every run has one (taking turns down the list): a lasting bonus that
    // helps one thing and hinders another (bonus kinds, see bonusKinds; dgHp / dgGold: Dungeon enemies' health
    // and gold, in %).
    twistFrom: 3,
    twists: [
      {name: 'Rich veins',    desc: '+30% coins, -15% mining power',          bonus: {coins: 30, power: -15}},
      {name: 'Fast learners', desc: '+40% xp, Workers mine 15% slower',        bonus: {xp: 40, workers: -15}},
      {name: 'Gem storm',     desc: 'Gems 50% more often, -15% coins',         bonus: {gems: 50, coins: -15}},
      {name: 'Iron crew',     desc: 'Workers mine 25% faster, -20% xp',        bonus: {workers: 25, xp: -20}},
      {name: 'Deep dungeon',  desc: 'Dungeon slimes +30% health, +50% Dungeon gold', dgHp: 30, dgGold: 50},
    ],
    memorial: 20,   // past runs remembered
  },   // forestSample: seconds of forest actually played out (the rest is scaled up)

  // ---- Workers: looks and movement ----
  workerCap: 30,                        // most workers drawn on screen (more still mine, unseen)
  workerSpeed: 1.5,                     // walking speed, in blocks per second
  workerJump: {height: 10, gravity: 600, shake: 0.25, shakeAmp: 1,   // the hop before each hit (art pixels, seconds)
               // Now and then (bonusChance) a worker lands a second hit after the first: it shakes from the
               // landing as usual, waits bonusWait seconds, then jumps again, bonusHeight times as high,
               // and that second hit does double damage.
               bonusChance: 0.08, bonusHeight: 2, bonusWait: 0.5},
  minerJump: {height: 10, gravity: 600, shake: 0.2, shakeAmp: 1},     // the miner: hop before each Auto mine hit, shake on every hit
  workerSprite: {
    w: 19, h: 21,                                       // size in art pixels
    stand: SPRITES.workerStand, left: SPRITES.workerLeft, right: SPRITES.workerRight,   // bodies, without a face
    // Every worker gets one of these colours at random (its bodies standing, walking left, walking right).
    colors: ['', 'Blue2', 'Green', 'Green2', 'Red', 'Red2', 'Orange', 'Orange2'].map(c => ({
      stand: SPRITES['workerStand' + c], left: SPRITES['workerLeft' + c], right: SPRITES['workerRight' + c]})),
    faces: SPRITES.workerFaces,                          // 8×8 faces drawn on top of the body
    faceAt: {stand: [7, 10], left: [4, 10], right: [7, 10]},   // where the face goes on each body (art pixels)
    faceEvery: [2, 8],                                   // a new random face every 2 to 8 seconds
    // the lowest pixel in each column of the standing body: a worker rests on whichever part of its
    // outline touches the ground first
    feet: [10, 10, 10, 14, 16, 17, 18, 19, 19, 20, 20, 20, 20, 19, 19, 18, 17, 16, 14],
  },

  // ---- Drills: looks and movement ----
  drillCap: 10,                         // most drills drawn on screen (more still fire, unseen)
  drillSprite: {w: 15, h: 24, tipX: 7}, // size in art pixels, and the column of its tip
  // waveStep = seconds between each step of the ripple outwards from where it lands;
  // launch = jump height before firing, hop = idle hop height, hopDist = idle hop distance,
  // hopGap = seconds between idle hops (all in art pixels and seconds)
  // A drill landing: each block it hits flashes white for 'length' seconds, the one below 'gap' seconds later.
  drillFlash: {length: 0.18, gap: 0.06},
  drillAnim: {waveStep: 0.07, gravity: 600, launch: 48, hop: 8, hopDist: [8, 24], hopGap: [0.8, 2.5], shake: 0.35, shakeAmp: 1,
    // Spinning (your 5 frames, a Drill without a bit): spinIdle frames a second while it waits; in the last
    // spinRamp seconds before it jumps and hits it speeds up to spinFast (and stays fast in the air), then it
    // drops back to spinIdle once it has hit.
    frames: SPRITES.drillFrames, spinIdle: 4, spinFast: 22, spinRamp: 2.5},
};
// Planks and beams for every kind of log, and the Sawmill's recipes for them: a plank takes 2 logs, a beam 4
// (worth a bit more than the logs; Crafting xp). shape = which Recipes group it's in.
for(const log of CFG.wood){
  const kind = log.id.replace('Log', ''), Kind = log.name.replace(' log', '');
  for(const [shape, n, secs] of [['plank', 2, 20], ['beam', 4, 40]]){
    const item = {id: kind + shape[0].toUpperCase() + shape.slice(1), name: `${Kind} ${shape}`, value: Math.round(log.value * n * 1.3),
                  colors: log.colors, shape, wood: log.id, inputs: {[log.id]: n}, seconds: secs, xp: Math.round(3 * n * (1 + CFG.wood.indexOf(log)))};
    CFG.lumber.push(item); CFG.sawmill.push(item);
  }
}

// ===== SMALL HELPERS =====
