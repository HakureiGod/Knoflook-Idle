import {CFG, SPRITES} from './00-settings.js';
// ===== SETTINGS: The forest: woodcutting, its world, trees and logs, finds and food; also the farm's crops and seeds and quarry stone =====
// Part of CFG (see 00-settings.js): these entries are added to it here, so each area's numbers sit in a file of
// their own. Change them to tune the game.
Object.assign(CFG, {
  // ---- Woodcutting (the forest window: an endless field, seen from behind and above) ----
  // Sizes and speeds in art pixels. The field is made in chunks of 16×16 tiles: paths of short grass (pathTiles, a
  // 3×3 sheet of 16×16 tiles) through thick grass (thickTile), with treesPerChunk trees and rocksPerChunk rocks
  // on the thick grass. You can chop too (see forestWorld.you). Each Worker walks in 8 directions to the nearest tree and chops it (a progress
  // bar shows what's left; how long: each tree kind's chop); the tree stays a stump and gives "gives" (+1 Oak log).
  // Trees don't grow back: when none are left nearby, the Workers walk on ahead together to fresh ones.
  forest: {treesPerChunk: 8, rocksPerChunk: 2, bushesPerChunk: 3, bushDrops: [60, 30, 10],   // bushes: broken like rocks, dropping 1-3 of the region's forest finds
           tree: SPRITES.oakTree, stump: SPRITES.oakStump, treeH: 43,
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
    // You, chopping by hand while the Forest is open (FYOU). walk: pixels a second; hands: how fast without an axe (your
    // best axe's chop counts otherwise); swing: seconds between swings (only looks). Good timing: the bar flashes for the
    // last "open" seconds of every "beat"; a tap then chops "good" seconds at once (or hits the boss "boss" × as hard),
    // "combo" more for each good one before it (at most comboMax). rockTap: a rock or bush takes a tap this long after
    // the last hit. pull: logs slide to you from this far; grab: finds you walk over; after "wait" seconds with nothing
    // to do you follow the crew once they're "follow" pixels away.
    you: {walk: 48, hands: 0.6, swing: 0.6, beat: 1.5, open: 0.5, good: 1.4, boss: 1.5, combo: 0.1, comboMax: 5, rockTap: 0.2, pull: 40, grab: 12, wait: 4, follow: 9 * 16},
    // A day lasts "day" seconds. dusk: where in the day (0 to 1) dusk starts and night falls, then where
    // dawn starts and day is back.
    day: 480, dusk: [0.55, 0.62, 0.9, 0.97],
    nightGlowcap: 0.3,   // at night this share of the forest finds are glowcaps
    fireflies: 14,
    // Weather: how often each comes (weight) and for how long ([from, to] seconds). wind.chop: Workers chop
    // this much faster in the wind.
    weather: {clear: {weight: 5, time: [90, 200]}, rain: {weight: 2, time: [60, 140]}, wind: {weight: 2, time: [60, 140], chop: 0.1}, fog: {weight: 1, time: [50, 110]}, storm: {weight: 1, time: [50, 100]}},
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
  // the mining ones, with their own counts and prices. Worker: looks about for roamSeconds, then walks to a
  // free tree nearby and chops it, then the next.
  woodUpgrades: [
    {id:'woodWorker', name:'Worker', desc:'Chops trees in the forest and picks up the logs.', base:1500, growth:3, max:5,   // 1.5K, 4.5K, 13.5K, 40.5K, 122K
      roamSeconds:1, forest:true, card:SPRITES.cardWorker},
    // Log piles: each level lets every kind of log pile up perLevel higher.
    {id:'logCap', name:'Log piles', label:'Piles', desc:'Every kind of log can pile up higher.', base:2000, growth:1.7, max:20, logCap:{perLevel:500}, forest:true},
  ],
  // The pond's own upgrades: a Boat with a Worker in it, fishing (see fishing.boat). Every water has boats of its
  // own (water: which; only that water's are shown, and only the boats of the water you've picked fish), each
  // water's dearer than the one before it.
  fishUpgrades: [
    {id:'fishWorker', name:'Boat', desc:'A Worker rows around the lake, fishing (only while the lake is picked).', base:4000, growth:3, max:3, pond:true, water:'lake'},
    ...CFG.fishing.waters.filter(w => w.id !== 'lake').map((w, i) => ({id: 'fishWorker_' + w.id, name: 'Boat', label: 'Boat',
      desc: `A Worker rows around ${w.name.replace(/^The /, 'the ')}, fishing (only while it's picked).`, base: 4000 * 3 ** (i + 1), growth: 3, max: 3, pond: true, water: w.id})),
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
  // chop = seconds of chopping (before an axe), tire = the condition those take (so the axe's wear too), log = what it drops, xp = × the Woodcutting xp of an oak.
  // The pictures are the oak's, recoloured: leaves = [hue, saturation ×, lightness ×] (null: as they are),
  // bark = lightness × of the trunk.
  trees: [
    {id:'oak',    name:'Oak',    level:1,  chop:20, tire:1.5, log:'oakLog',    xp:1,   leaves:null,          bark:1},
    {id:'willow', name:'Willow', level:15, chop:24, tire:2.5, log:'willowLog', xp:2,   leaves:[78, 0.9, 1.15], bark:1.15},
    {id:'maple',  name:'Maple',  level:30, chop:28, tire:4, log:'mapleLog',  xp:3.5, leaves:[14, 1.2, 1],    bark:0.95},
    {id:'yew',    name:'Yew',    level:45, chop:36, tire:6, log:'yewLog',    xp:5,   leaves:[150, 0.8, 0.7], bark:0.7},
    {id:'elder',  name:'Elder',  level:60, chop:48, tire:9, log:'elderLog',  xp:8,   leaves:[275, 1, 1.05],  bark:0.85},
  ],
  // A felled tree may also drop a bird's nest (nestChance) or, rarely, a treasure chest (chestChance).
  // A nest opened (in the Inventory): gold (most likely), a gem, or a worker ticket; the weights are below.
  nest: {nestChance: 0.04, chestChance: 0.004, gold: [20, 80], weights: {gold: 75, gem: 20, workerTicket: 5, bomb: 8, fishTicket: 8}},   // (bomb: a bomb or two)

  // Crops (from the Farm): colors = [dark, main, light, leaf]; shape = which little picture. seasons = when it's in
  // season (faster, more Prime: see farm.season). A crop in season in winter is hardy: it grows at normal speed then.
  crops: [
    {id:'wheat', seasons:['summer', 'autumn'],      name:'Wheat',      value:6,  shape:'grain', colors:['#8a6a1e', '#d9b44a', '#f4dc8a', '#8a6a1e']},
    {id:'carrot', seasons:['spring', 'autumn'],     name:'Carrot',     value:8,  shape:'root',  colors:['#9a3e10', '#f0812a', '#ffb070', '#3fa34a']},
    {id:'potato', seasons:['autumn', 'winter'],     name:'Potato',     value:9,  shape:'round', colors:['#6a4826', '#a8794a', '#d6ac7a', '#6a4826']},
    {id:'tomato', seasons:['summer'],     name:'Tomato',     value:12, shape:'round', colors:['#7a1410', '#e0372f', '#ff8a7a', '#3fa34a']},
    {id:'cabbage', seasons:['autumn', 'winter'],    name:'Cabbage',    value:20, shape:'round', colors:['#2e6a24', '#7fcf5a', '#c8f0a0', '#2e6a24']},
    {id:'corn', seasons:['summer'],       name:'Corn',       value:18, shape:'grain', colors:['#a8861e', '#ffe14d', '#fff3a8', '#3fa34a']},
    {id:'onion', seasons:['spring', 'winter'],      name:'Onion',      value:10, shape:'round', colors:['#7a5a8a', '#e8d2f0', '#ffffff', '#3fa34a']},
    {id:'pumpkin', seasons:['autumn'],    name:'Pumpkin',    value:45, shape:'round', colors:['#9a4e0a', '#ff9a1f', '#ffc870', '#3fa34a']},
    {id:'strawberry', seasons:['spring', 'summer'], name:'Strawberry', value:9,  shape:'berry', colors:['#8a0a24', '#ff4a6e', '#ffa0b4', '#3fa34a']},
    {id:'sunflower', seasons:['summer'],  name:'Sunflower',  value:25, shape:'flower', colors:['#6a3a10', '#ffd21f', '#fff08a', '#3fa34a']},
    {id:'apple', seasons:['autumn'],      name:'Apple',      value:30, shape:'round', colors:['#7a1010', '#d42d2d', '#ff8a8a', '#3fa34a']},
    {id:'cherry', seasons:['spring'],     name:'Cherry',     value:22, shape:'berry', colors:['#4a0418', '#b0123c', '#f0607a', '#3fa34a']},
    {id:'orange', seasons:['winter'],     name:'Orange',     value:32, shape:'round', colors:['#9a4a00', '#ff8c1a', '#ffc070', '#3fa34a']},
    // Hybrids (see CROSS): they come from two crops grown side by side (mix), and then the seed stall sells their seeds.
    {id:'sunwheat', seasons:['summer', 'autumn'], name:'Sunwheat', value:30, shape:'grain', colors:['#a04a08', '#ff9a1f', '#ffd85a', '#8a6a1e'], mix:['wheat', 'sunflower']},
    {id:'pomato', seasons:['summer', 'autumn'], name:'Pomato', value:28, shape:'round', colors:['#8a3414', '#e0683a', '#ffb088', '#6a4826'], mix:['potato', 'tomato']},
    {id:'moonOnion', seasons:['autumn', 'winter'], name:'Moon onion', value:42, shape:'round', colors:['#3a4a8a', '#9ab8f8', '#eef4ff', '#4a8ab0'], mix:['onion', 'cabbage']},
    {id:'candyCorn', seasons:['spring', 'summer'], name:'Candy corn', value:50, shape:'grain', colors:['#b03a6a', '#ff8ac0', '#ffe6f4', '#3fa34a'], mix:['corn', 'strawberry']},
    {id:'emberPumpkin', seasons:['autumn', 'winter'], name:'Ember pumpkin', value:150, shape:'round', colors:['#6a0a0a', '#e8401a', '#ffb03a', '#3a2a1a'], mix:['pumpkin', 'carrot']},
    {id:'starMelon', seasons:['spring', 'summer'], name:'Star melon', value:400, shape:'round', colors:['#1a4a6a', '#3ac8c0', '#fff6a0', '#3fa34a'], mix:['emberPumpkin', 'candyCorn']},
  ],
  // The Farm: fenced areas of plots (cols × rows each, a ground tile between plots), each from Farming "level". The
  // ones with a cost are bought, in order (gold, and items: see GROW).
  farm: {areas: [{level: 1}, {level: 10}, {level: 20}, {level: 25, cost: 60000}, {level: 35, cost: 200000}, {level: 45, cost: 600000}], cols: 3, rows: 2,
         plot: SPRITES.farmPlot, fence: SPRITES.fence, ground: SPRITES.farmGround,
    // Seasons (the game's clock, WORLD.season): in season a crop grows "fast" times as fast; in winter one that
    // isn't hardy takes winterSlow times as long.
    season: {fast: 1.25, winterSlow: 2},
    // Prime crops (worth primeValue × the crop; the pens' animals like them more): each crop of a harvest has this
    // chance, plus perLevel for each Farming level (at most maxLevel of them), and the extras below.
    prime: {chance: 0.03, perLevel: 0.004, maxLevel: 50, inSeason: 0.08, watered: 0.06, manured: 0.1, primeValue: 3},
    // Looking after a growing plot (tap it): water once a planting (the time left × waterTime); manure (from the
    // pens) once a planting: manureYield more crops (at least one more).
    waterTime: 0.8, manureYield: 0.5,
    // Ripe plots harvested in one swipe: each after the first adds prime to the chance of Prime crops, max at most.
    combo: {prime: 0.03, max: 0.3},
    // The seed stall (see STALL): a seed costs its value × price (× inSeason in season). Each day a special: a seed at
    // × special, specialLeft of them; every heirloom.every days instead heirloom.left Heirloom seeds.
    stall: {price: 2, inSeason: 0.75, special: 0.6, specialLeft: 12, heirloom: {every: 3, price: 400, left: 3}},
    // Better soil for a field, level by level: speed (% faster) and prime (more chance of Prime crops), in all.
    soil: [{cost: 8000, items: {manure: 10}, speed: 10, prime: 0.03}, {cost: 40000, items: {manure: 25}, speed: 20, prime: 0.06}, {cost: 150000, items: {manure: 50}, speed: 35, prime: 0.1}],
    // Sprinklers for a field: each waters the 4 plots around it (two for all 6).
    sprinkler: [{cost: 15000, items: {ironBar: 5}}, {cost: 30000, items: {ironBar: 10}}],
    // Wider tools: does = the plots each level does at a time (the first: what you start with).
    tools: {water: {name: 'Watering can', does: ['1 plot', '2 plots', 'the plots around too'], levels: [{cost: 15000, items: {ironBar: 5}}, {cost: 90000, items: {ironBar: 20}}]},
            hand:  {name: 'Scythe', does: ['1 plot', '2 plots', 'the plots around too'], levels: [{cost: 15000, items: {ironBar: 5}}, {cost: 90000, items: {ironBar: 20}}]}},
    // Another crop than last time on a plot: rotation more at the harvest. Mastery: levels at so many plots of a crop
    // harvested; each adds chance to get one more.
    rotation: 1, mastery: {levels: [10, 30, 80, 200, 500], chance: 0.15},
    // Hybrids (CROSS): cross is the chance that a seed planted right beside its partner comes up as one.
    // Trees: price × a sapling's usual price; again: how long until they fruit again (× the first time).
    // Giant crops (GIANT): the chance that a field all ripe with one crop merges, × bonus as much, in so many hits.
    cross: 0.12, tree: {price: 8, again: 0.7}, giant: {chance: 0.25, bonus: 2, hits: 12},
    // Orders from the neighbours (FARMORDERS): one every "every" minutes, slots at a time. n of crops (× fields / 3),
    // Prime crops (from Farming primeLevel) or animal goods [from, to]; inSeason: crops in season that much more often;
    // paid pay × their value and xp each; extraChance of one of the extras.
    orders: {every: 15, slots: 3, crops: [6, 14], prime: [2, 5], goods: [3, 8], primeLevel: 10, inSeason: 3, pay: 4, xp: 2, extraChance: 0.3,
             extras: ['heirloomSeed', 'heirloomSeed', 'workerTicket', 'fishTicket'],
             who: ['Old Marta', 'Baker Tom', 'Rosa from the inn', 'Miller Jan', 'Cook Ivy', 'Fisher Piet']},
    // The Farm log's rewards, at so many crops found (Prime ones count apart: 38 in all, and 20 animal colors). bonus: for good.
    log: [{at: 5, items: {heirloomSeed: 3}}, {at: 10, gold: 5000, bonus: {crops: 3}}, {at: 16, items: {goldenSeed: 2}}, {at: 21, gold: 25000, bonus: {crops: 5}}, {at: 26, items: {goldenSeed: 5}, bonus: {crops: 7}}, {at: 31, gold: 60000}, {at: 36, items: {heirloomSeed: 10}, bonus: {crops: 5}}, {at: 41, gold: 250000, bonus: {crops: 10}}, {at: 47, items: {goldenSeed: 10}, bonus: {crops: 5}}, {at: 53, gold: 1000000, bonus: {crops: 15}}, {at: 58, gold: 2000000, bonus: {crops: 20}}],
    // The farm dog (DOG): cost gold, from Farming level. speed: how fast it runs; herds: seconds in a pen; round: it herds a
    // pen at least this often (seconds). happy: happiness it gives each animal each time they make something, up to happyMax.
    dog: {cost: 25000, level: 20, speed: 46, herds: 4, round: 90, happy: 1, happyMax: 80, names: ['Bram', 'Skip', 'Luna', 'Bella', 'Max', 'Fly'], coats: [
      {id: 'black', name: 'Black and white', pal: {B: '#3a3644', W: '#f4f0e6'}}, {id: 'brown', name: 'Brown and white', pal: {B: '#9a5a2c', W: '#f4f0e6'}}, {id: 'golden', name: 'Golden', pal: {B: '#e0a040', W: '#ffe2a8'}}, {id: 'grey', name: 'Grey', pal: {B: '#7c8494', W: '#dfe4ec'}}]},
    // Weather (FARMWX): in a storm, and in frost (clear nights in these seasons), crops in uncovered fields grow slow × as fast.
    // covers: what covers for a field that roll out by themselves cost.
    weather: {slow: 0.5, frost: ['autumn', 'winter']}, covers: {cost: 20000, items: {wool: 5}},
    // A greenhouse over a field (one field after another costs growth × as much): always in season, no weather. A beehive in a
    // field: this chance of honey, and of one more crop, at each harvest (not in winter: the bees sleep), and hybrids cross × as often.
    glass: {cost: 150000, items: {ironBar: 30}, growth: 2}, hive: {cost: 25000, items: {oakPlank: 20}, honey: 0.35, extra: 0.25, cross: 2},
    // Wolves (WOLF), from Farming level: the chance one comes in a night; each guard's chance to keep it out (dog, watch: a Farm
    // Worker on watch, and the fences, level by level). taps: to chase it off yourself (xp). scare: happiness lost, never under least.
    wolf: {level: 15, chance: 0.4, dog: 0.6, watch: 0.8, speed: 17, taps: 3, xp: 15, scare: 15, least: 20,
           fences: [{keeps: 0.25, cost: 15000, items: {oakBeam: 10}}, {keeps: 0.5, cost: 60000, items: {mapleBeam: 15}}, {keeps: 0.75, cost: 200000, items: {yewBeam: 20}}]},
    // The farmyard (FARMYARD). barn: what the pens hold, more, level by level, in all. mill: n of a crop (from; none: any crops) make
    // gives of something, in so many seconds each.
    barn: [{more: 0.5, cost: 30000, items: {oakBeam: 20}}, {more: 1, cost: 120000, items: {mapleBeam: 25}}, {more: 2, cost: 400000, items: {yewBeam: 30}}],
    mill: {cost: 50000, items: {oakPlank: 40, granite: 20}, makes: {flour: {from: 'wheat', n: 2, gives: 1, seconds: 30}, feed: {n: 1, gives: 1, seconds: 15}}},
    // The harvest festival (FARMFEST): what each season asks (n with three fields) and its steps, at a share of the goal.
    festival: {goals: {spring: {count: 'plots', n: 60, says: 'Harvest plots'}, summer: {count: 'season', n: 45, says: 'Harvest plots of crops in season'},
                       autumn: {count: 'prime', n: 40, says: 'Harvest Prime crops'}, winter: {count: 'goods', n: 60, says: 'Collect what your animals make'}},
               steps: [{at: 0.4, gold: 8000, items: {heirloomSeed: 2}}, {at: 0.7, gold: 20000, items: {goldenSeed: 2}}, {at: 1, gold: 60000, items: {goldenSeed: 4, rareTicket: 1}}]},
    // The Farm show (FARMSHOW): primes of a Prime crop to enter it; rivals: their points [from, to], harder more for each gold
    // ribbon you have (at most 5 count). Each gold ribbon: crops % faster, for good (at most "most" of them).
    show: {primes: 3, rivals: [20, 55], harder: 7, crops: 2, most: 10,
           prizes: [{gold: 30000, items: {goldenSeed: 3}}, {gold: 12000, items: {goldenSeed: 1}}, {gold: 5000, items: {heirloomSeed: 1}}, {gold: 1000}]},
    // Decorations (DECOR): flat ones lie on the ground; glow: a lamp. At most decorMax on the Farm.
    decorMax: 120,
    decor: [{id: 'stones', name: 'Stone path', price: 100, flat: true}, {id: 'planks', name: 'Wooden path', price: 100, flat: true}, {id: 'redFlowers', name: 'Red flowers', price: 250},
            {id: 'blueFlowers', name: 'Blue flowers', price: 250}, {id: 'bush', name: 'Bush', price: 400}, {id: 'bench', name: 'Bench', price: 1000}, {id: 'lamp', name: 'Lamp', price: 2500, glow: true}, {id: 'fountain', name: 'Fountain', price: 25000}]},
  // Things only the Farm and its pens make (kept out of the collection book's sets). goldenSeed (from raids):
  // planted like a seed, it grows a random crop in season, all Prime. heirloomSeed (some days at the seed stall): a big
  // harvest of one. (mystery: which crop it is shows once it's planted)
  farmGoods: [
    {id:'manure',     name:'Manure',       value:3},
    {id:'goldenEgg',  name:'Golden egg',   value:400},
    {id:'cream',      name:'Cream',        value:160},
    {id:'fineWool',   name:'Fine wool',    value:450},
    {id:'truffle',    name:'Truffle',      value:140},
    {id:'goldenTruffle', name:'Golden truffle', value:900},
    {id:'honey',      name:'Honey',        value:60},
    {id:'flour',      name:'Flour',        value:12},
    {id:'feed',       name:'Feed',         value:4, colors:['#6a4826', '#c9964f', '#f2d16b']},   // (every animal's favourite: see RANCH.eat)
    {id:'goldenSeed', name:'Golden seed',  value:300, colors:['#e8b53a', '#fff08a'], grow:900, crop:'golden', yield:[3, 5], xp:60, mystery:true, golden:true},
    {id:'heirloomSeed', name:'Heirloom seed', value:60, colors:['#b86ad8', '#f0c8ff'], grow:900, crop:'mystery', yield:[7, 11], xp:60, mystery:true},
  ],
  primeCrops: [],   // (filled in below: a Prime one of every crop)

  // Planks and beams: logs sawn at the Sawmill (Workshop). Each kind of log has its own.
  // (Made from: see sawmill below; colors as the logs'.)
  lumber: [],
  sawSlots: 3,
  sawmill: [],   // (filled in below from the logs: a plank takes 2 logs, a beam 4)

  // Seeds, planted in the Farm's plots: grow = seconds until it can be harvested, crop = what it gives (yield:
  // from, to of it), xp = Farming xp for the harvest. tree: it stays after a harvest and fruits again (CFG.farm.tree). colors = [packet, the picture on it].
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
    {id:'appleSapling',   name:'Apple sapling',    value:40, colors:['#8a6a3a', '#d42d2d'], grow:1800, crop:'apple', yield:[4, 8], xp:40, tree:true},
    {id:'cherrySapling',  name:'Cherry sapling',   value:50, colors:['#8a6a3a', '#b0123c'], grow:2400, crop:'cherry', yield:[6, 10], xp:50, tree:true},
    {id:'orangeSapling',  name:'Orange sapling',   value:50, colors:['#8a6a3a', '#ff8c1a'], grow:2400, crop:'orange', yield:[4, 8], xp:50, tree:true},
    {id:'sunwheatSeed', name:'Sunwheat seeds', value:20, colors:['#b8a0d8', '#ff9a1f'], grow:240, crop:'sunwheat', yield:[2, 4], xp:18},
    {id:'pomatoSeed', name:'Pomato seeds', value:22, colors:['#b8a0d8', '#e0683a'], grow:300, crop:'pomato', yield:[3, 5], xp:22},
    {id:'moonOnionSeed', name:'Moon onion seeds', value:28, colors:['#b8a0d8', '#9ab8f8'], grow:360, crop:'moonOnion', yield:[2, 4], xp:24},
    {id:'candyCornSeed', name:'Candy corn seeds', value:32, colors:['#b8a0d8', '#ff8ac0'], grow:420, crop:'candyCorn', yield:[2, 4], xp:28},
    {id:'emberPumpkinSeed', name:'Ember pumpkin seeds', value:60, colors:['#b8a0d8', '#e8401a'], grow:900, crop:'emberPumpkin', yield:[1, 3], xp:45},
    {id:'starMelonSeed', name:'Star melon seeds', value:150, colors:['#b8a0d8', '#3ac8c0'], grow:1800, crop:'starMelon', yield:[1, 3], xp:90},
  ],
  // Stone items (from breaking rocks in the forest). colors = dark, main and highlight of its picture.
  stone: [
    {id:'rock', name:'Rock', value:4, colors:['#4a5462', '#6d758d', '#8b93af']},
    {id:'obsidian', name:'Obsidian', value:300, colors:['#120a1e', '#2c1a46', '#6a4c9c']},   // (from obsidian blocks in the mine)
    // From the Mountain quarry (CFG.quarry): cut stone, then minerals (mineral: drawn as a crystal, not a stone).
    // (Copal was called Amber, the same id as the Caverns' gem: the two got mixed up.)
    {id:'granite',   name:'Granite',   value:12,   colors:['#5a4a4a', '#9a8682', '#c8b4ae']},
    {id:'slate',     name:'Slate',     value:20,   colors:['#22283a', '#3e4a62', '#6a7a96']},
    {id:'marble',    name:'Marble',    value:35,   colors:['#9a9aa6', '#e2e2ea', '#ffffff']},
    {id:'basalt',    name:'Basalt',    value:55,   colors:['#141416', '#2e2e34', '#55555e']},
    {id:'quartz',    name:'Quartz',    value:90,   colors:['#8ab0c4', '#d8f0fa', '#ffffff'], mineral:true},
    {id:'copal',     name:'Copal',     value:160,  colors:['#8a4a0a', '#e89a2a', '#ffd88a'], mineral:true},
    {id:'jade',      name:'Jade',      value:260,  colors:['#1a5a3a', '#3aa86a', '#9ae8b8'], mineral:true},
    {id:'moonstone', name:'Moonstone', value:450,  colors:['#5a6aa0', '#b4c4f0', '#f4f8ff'], mineral:true},
    {id:'starstone', name:'Starstone', value:900,  colors:['#5a2a8a', '#c06ae8', '#ffe0ff'], mineral:true},
  ],

  // ---- The forest: food, the log yard, axes, foraging, regions ----
  forestLife: {
    // Idle forest Workers (no axe, or nothing they can chop): short strolls (within stroll pixels) with pauses
    // ([from, to] seconds) and now and then a hop (hopChance a second; as high as the bench's). Every chatEvery
    // seconds, idle ones within near pixels of each other (2 or more) face each other and chat for talk seconds,
    // with the bench's speech bubble; then not again for cooldown seconds.
    idle: {stroll: 48, pause: [1, 3], hopChance: 0.25, near: 22, chatEvery: [3, 7], talk: [2.5, 4], cooldown: [8, 16]},
    // Forest Workers have one condition bar (out of max). Chopping a tree uses its kind's tire; under eatBelow they eat from
    // the pantry they share with the Farm and the boats (JOBCREW: a food point is perFood condition), and with that
    // empty cooked food from the Inventory (the smallest first; never crops). With none, at 0 they're tired: they chop at "tired" × their speed. Their axe wears with the same work: every wearEvery
    // condition used (× the axe's chop speed, so every axe lasts about its "lasts" in trees) is one tree's wear.
    stamina: {max: 100, eatBelow: 50, tired: 0.25, wearEvery: 1.7, perFood: 2},
    // Log caps: each kind of log can pile up to "cap" (more with the Log piles upgrade, see woodUpgrades, and the
    // camp's Storage). A kind that's full: nobody chops those trees.
    logs: {cap: 1000},
    // The crew (FCREW). near: they look for trees within this many tiles of the one the camera follows first, so they
    // stay together. keep: the amounts to pick from in the Trees window ("stop at"; 0: no limit but the cap). spare:
    // the status line warns when an axe with nothing to replace it has this many trees left.
    // away: time away counts at this share of playing (more with the Night shift perk, at most awayMost), up to the
    // time-away limit; between: the seconds of walking and picking up that come with every tree then.
    crew: {near: 9, keep: [0, 100, 250, 500, 1000], spare: 10, away: 0.15, awayMost: 0.6, between: 14},
    // Axes wear out: each lasts a number of trees felled (40 × its chop^1.5 unless it says "lasts"). A forest
    // Worker without a working axe stands idle.
    // Forest finds: one appears every [every] seconds (at most max on screen), from the region's list. Tap to pick.
    // basket: while you're elsewhere they gather at the camp, one every "every" seconds, room for "room" per camp level.
    forage: {every: [7, 14], max: 4, basket: {every: 240, room: 10}},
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
});
// A Prime one of every crop (from the Farm: see CFG.farm.prime), worth more. Its picture: the crop's with a star
// (see 12e-finds-places.js).
for(const crop of CFG.crops) CFG.primeCrops.push({id: crop.id + 'Prime', name: 'Prime ' + crop.name.toLowerCase(), value: crop.value * CFG.farm.prime.primeValue, prime: crop.id, ...(crop.mix && {mix: crop.mix})});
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
