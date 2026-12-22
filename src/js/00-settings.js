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
  version: '0.23.0',  // the game's version, shown at the bottom of Settings (how it's numbered: CHANGELOG.md)
  stage: 'alpha',    // which build this is (shown after the version): alpha while it's still being made
  // ---- New version check (see UPDATE, 14c-update.js) ----
  // On a website, the game asks for version.json (written by build.py) every checkMinutes and when you come back to
  // the tab; a different build than the one running shows the NEW VERSION DETECTED window.
  update: {checkMinutes: 5, firstCheckSeconds: 10},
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
    heal: {cookedFish: 3, cookedMeat: 5, bread: 5, smokedFish: 6, omelette: 7, cheese: 8, veggieStew: 10, berriesCream: 12, pumpkinPie: 14, applePie: 14, breakfast: 18, prizePie: 25, honeyCake: 16, trufflePasta: 21},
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
  // The slime pen's things (see SLIMEPEN): a net to catch a weakened slime in the Dungeon, the slime while it's in
  // the bag, and the gel penned slimes make. Placeholder pictures drawn in 12t-slime-pen.js.
  slimeItems: [
    {id:'slimeNet',    name:'Slime net',    value:40},
    {id:'caughtSlime', name:'Caught slime', value:0},
    {id:'slimeGel',    name:'Slime gel',    value:55},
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
  // req = what you need before it can be bought (or, for a free station, before it opens):
  //   depth (reached), miners: {id: owned}, levels: {skill: level}, shop: [shop items or bought stations],
  //   bosses (mine bosses beaten), fishBosses (fish bosses landed), floor (best Dungeon floor),
  //   items: {item: count}: brought along and used up when it's bought (only on things with a gold cost).
  // The order things open in, each step using what the one before gave you:
  //   Mine → Workshop (Furnace, then the Anvil) → Surface (the Forest) → Sawmill (logs into planks)
  //   → Crafting (planks and bars: rods) → Fishing (a pier of planks) → Cooking (fish over a log fire)
  //   → Herbalist (forest finds, brewed over the fire) → Base → Hunting → Dungeon
  //   → Quarry (once the lake's boss is landed) → Raid (deep in the Dungeon) → Farm (cooks and brewers) → Ranch.
  // Something you already have open stays open (S.stOpen), even if its requirements change later.
  shop: [
    // id stays 'furnace' so existing saves keep it; it unlocks the Workshop tab.
    {id:'furnace', name:'Workshop', cost:1500, req:{depth:75, levels:{mining:15}}},   // unlocks the Workshop tab: the Furnace (the start)
    {id:'surface', name:'Surface', cost:2500, req:{depth:120, levels:{mining:18, smelting:5}}},   // unlocks the Surface tab: the Forest (once you've used the Furnace)
    {id:'base', name:'Base', cost:10000, req:{levels:{crafting:8, woodcutting:12}, shop:['surface', 'furnace'], items:{oakPlank:40}}},   // unlocks the Base button (Workers build it from what you make)
  ],

  // ---- Workshop and Surface tabs (each unlocked by buying it in the shop) ----
  // Each station opens its own screen. tab = which tab lists it: 'work' (Workshop) or 'out' (Surface).
  stations: [
    {id:'furnace', name:'Furnace', desc:'Smelt ores into bars.', card:SPRITES.cardFurnace, tab:'work', skill:'smelting'},
    {id:'anvil', name:'Anvil', desc:'Hammer bars into weapons and armor.', tab:'work', skill:'smithing', req:{levels:{smelting:5}}},   // once the Furnace has made some bars
    {id:'cooking', name:'Cooking', desc:'Cook fish and meat.', tab:'work', skill:'cooking', req:{shop:['fishing']}},   // once there's fish to cook
    {id:'crafting', name:'Crafting', desc:'Make things from logs and bars.', tab:'work', skill:'crafting', req:{shop:['surface'], levels:{smithing:5, woodcutting:8}}},   // planks and bars
    {id:'woodcutting', name:'Woodcutting', label:'Forest', desc:'Visit the forest.', tab:'out', skill:'woodcutting'},   // label: "Woodcutting" is too long for its card
    // cost: bought right there on the Surface tab (once its req is met), instead of just opening.
    {id:'sawmill', name:'Sawmill', desc:'Saw logs into planks and beams.', tab:'work', skill:'crafting', req:{shop:['surface'], levels:{woodcutting:5}}},   // once you've chopped some logs
    {id:'fishing', name:'Fishing', desc:'Catch fish at the pond.', tab:'out', skill:'fishing', cost:4500, req:{depth:200, levels:{woodcutting:10, crafting:5}, items:{oakPlank:20}}},   // a pier of planks, and a rod from Crafting
    {id:'farm', name:'Farm', desc:'Grow crops by the seasons, and keep animals in pens beside them.', tab:'out', cost:12000, req:{levels:{cooking:15, herblore:10, woodcutting:20}, items:{oakBeam:30}}, incomplete:true},   // incomplete: still being made (an INCOMPLETE label on its card)
    {id:'herbalist', name:'Herbalist', desc:'Brew forest finds into potions.', tab:'work', skill:'herblore', req:{levels:{woodcutting:12, cooking:5}}},   // forest finds, brewed over the cooking fire
    // New play areas (see PLACES2): bought on the Surface tab once their req is met.
    {id:'hunting', name:'Hunting grounds', label:'Hunting', desc:'Hunt wild creatures for meat, leather and bone.', tab:'out', cost:7500, req:{levels:{combat:10, woodcutting:15, crafting:10}, items:{ironBar:10}}, incomplete:true},
    // (The Ranch is part of the Farm now: its pens are bought there, see CFG.ranch.unlock. S.shop.ranch = bought.)
    {id:'dungeon', name:'Dungeon', desc:'Fight down its floors for loot and relics.', tab:'out', cost:25000, req:{bosses:3, levels:{smithing:15, workerCombat:10, cooking:10}}},   // gear and food for the crew
    {id:'raid', name:'Raid', label:'RAID', desc:'Every Worker you have against one massive boss.', tab:'out', cost:50000, req:{shop:['dungeon', 'base'], floor:10, levels:{workerCombat:20}}, incomplete:true},
    {id:'quarry', name:'Mountain quarry', label:'Quarry', desc:'Cut stone and dig up rare minerals, one ledge higher at a time.', tab:'out', skill:'quarrying', cost:30000, req:{depth:350, levels:{mining:30, smithing:15}, fishBosses:1, items:{ironBar:20, oakBeam:20}}, incomplete:true},   // (see QUARRY)
  ],
  // (skill = which level it counts towards; see Levels below.)
  // Each tab's list is padded with greyed-out entries up to "slots", as placeholders for stations
  // still to come. locked = names for those entries (the rest are called "???").
  stationTabs: {
    work: {slots: 10, locked: [], grid: true, board: true},   // grid: just the cards, 5 to a row (tap one to open it); board: what needs you, under them (see WORKSHOP)
    out:  {slots: 8, locked: [], grid: true, details: true},   // details: the level on top; tap: a window with its description and Go!
  },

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

  // ---- The shared 3D view (see VIEW3D: the hunting grounds and the quarry) ----
  // light: how strongly the time of day tints them (0: never; 1: as dark as the forest gets at night).
  view3d: {light: 0.6},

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
          gemWeight: 0.3, toolWeight: 0.35, boostWeight: 0.8, moneyWeight: 1.5, money: [1000, 10000], moneyFull: 60},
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
  // ---- Messages over the play area (see MSG) ----
  // Seconds on screen: band (a new layer, a milestone), plate (a level up, plus perUnlock for each thing it unlocks),
  // a victory's band stays perLine longer for each line of text and shows at most loot kinds of loot,
  // card (the small ones, plus perLetter for each letter to read), tip (the strip low on the screen, plus perLetter too). least: at least this long when another band or plate
  // is waiting. unlocks: at most this many listed on a plate; cards: at most this many at once (cardsInWindow: with a window open).
  // Where: top art pixels down in an area that fills the screen, and always under the parts of it named in below;
  // inWindow: this far down a window that fills the screen.
  messages: {band: 3.4, plate: 1.9, perUnlock: 0.6, perLine: 0.4, loot: 8, card: 2.2, tip: 1.4, perLetter: 0.025, least: 1.5, unlocks: 3, cards: 3, cardsInWindow: 2,
    top: 103, below: {mine: ['threatC', 'bossHud'], farm: ['farmNav'], pond: ['pondBoss', 'pondCard']}, inWindow: 0.6},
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

  // ---- Health (see HEALTH) ----
  // The miner and the Workers keep the health a fight left them with. Out of fights it comes back by itself: 1
  // every regenEvery seconds (cooked food from the Heal buttons fills it at once; in fights they eat by themselves,
  // see boss.eatBelow). A miner knocked out by a slime gets up with getUp of their health.
  // A Worker knocked out outside a boss fight is injured: they leave to rest for injuredSeconds (can't mine, ride
  // a Drill or run a station), then come back with full health; Heal (food) ends it early.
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
    boatRoom: n => `+${n} boat${n === 1 ? '' : 's'} on the lake`,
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

  // item: whose picture stands for the skill in the Total Levels list (none: the Worker icon)
  skills: {
    mining:      {name: 'Mining', item: 'copper', extraXp: 40},   // extraXp: added to every level's xp, so the first levels go slower (later ones hardly change)
    woodcutting: {name: 'Woodcutting', item: 'oakLog'},
    fishing:     {name: 'Fishing', item: 'fish'},
    smelting:    {name: 'Smelting', item: 'copperBar'},
    cooking:     {name: 'Cooking', item: 'bread'},
    smithing:    {name: 'Smithing', item: 'bronzeSword'},
    crafting:    {name: 'Crafting', item: 'copperRod'},
    farming:     {name: 'Farming', item: 'wheat'},
    herblore:    {name: 'Herblore', item: 'herb'},   // (brewing potions at the Herbalist)
    quarrying:   {name: 'Quarrying', item: 'granite'},  // (breaking rocks at the Mountain quarry)
    combat:      {name: 'Miner combat', item: 'ironSword', extraXp: 80},    // from hitting bosses: unlocks better equipment (CFG.equipment.levels)
    workerCombat:{name: 'Worker combat', extraXp: 80},   // the same for the Workers (all of them share one level)
  },
  blockXp: [1, 2, 3, 5, 8],            // normal, tier 1, 2, 3, obsidian
  logXp: 2,            // (was 5: Woodcutting levelled too fast)

  // ---- Offline progress ----
  // While the game is closed (or hidden), Workers, Drills and Auto mine keep digging, worked out when
  // you come back, up to maxHours. Shorter absences than minSeconds are ignored.
  // speed: how fast things go while you're away, in % of playing (more with the Night shift perk). maxHours: the
  // most time away the offline loot stash holds the loot of (more with Long nights).
  offline: {maxHours: 4, minSeconds: 10, forestSample: 600, speed: 0.6},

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
    // unlock: a one-time ascension unlock (max 1): keepShop = the Base stays bought; party4 = a
    // 4th in the Dungeon party; regionPass = Willow marsh's boss counts as beaten every run; maps = start each
    // run with 3 treasure maps. dgAtk: Dungeon attack + that % a level.
    branches: [{id: 'mine', name: 'Mining'}, {id: 'wilds', name: 'Wilds'}, {id: 'crew', name: 'Crew'}],
    perks: [
      {id: 'power',   branch: 'mine',  name: 'Heavy pick',    bonus: {power: 5},   max: 20, cost: 1, growth: 1.3},
      {id: 'coins',   branch: 'mine',  name: 'Golden touch',  bonus: {coins: 10},  max: 20, cost: 1, growth: 1.25, needs: ['power', 1]},
      {id: 'gold',    branch: 'mine',  name: 'Nest egg',      gold: 5000,          max: 10, cost: 1, growth: 1.5,  needs: ['coins', 2]},
      {id: 'keepShop', branch: 'mine', name: 'Old maps',      unlock: 'The Base stays bought when you ascend', max: 1, cost: 8, growth: 1, needs: ['coins', 3]},
      {id: 'maps',    branch: 'mine',  name: 'Treasure hunter', unlock: 'Start every run with 3 treasure maps', max: 1, cost: 5, growth: 1, needs: ['gold', 1]},
      {id: 'xp',      branch: 'wilds', name: 'Quick learner', bonus: {xp: 10},     max: 20, cost: 1, growth: 1.25},
      {id: 'away',    branch: 'wilds', name: 'Long nights',   away: 2,             max: 10, cost: 2, growth: 1.35, needs: ['xp', 1]},
      {id: 'nightShift', branch: 'wilds', name: 'Night shift', offline: 0.2,     max: 10, cost: 2, growth: 1.4,  needs: ['away', 1]},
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
    // Faces: your eyes and mouths, every pair of eyes with every mouth (face number = eyes × 6 + mouth), drawn on
    // top of the faceless body. Each Worker gets one at random the first time it's needed and keeps it for good
    // (their record's "face": see faceOf). downFace: knocked out (closed eyes, a flat mouth).
    faces: SPRITES.workerFaces, faceW: 8, faceH: 10,
    faceAt: {stand: [7, 6], left: [4, 6], right: [7, 6]},   // where the face goes on each body (art pixels)
    mouths: 6, downFace: 4 * 6 + 5,
    // the lowest pixel in each column of the standing body: a worker rests on whichever part of its
    // outline touches the ground first
    feet: [10, 10, 10, 14, 16, 17, 18, 19, 19, 20, 20, 20, 20, 19, 19, 18, 17, 16, 14],
  },

  // ---- Drills: levels (each Drill its own) ----
  // Every pass (a landing that hits the line) gives that Drill 1 xp; level n needs need × grow^(n-1) xp for the next.
  // Each level after 1: speed (fires sooner) and damage (more hits, the fraction as a chance of one more) up a little.
  drillLevel: {need: 8, grow: 1.18, max: 50, speed: 0.02, damage: 0.03},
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

// ===== SMALL HELPERS =====
