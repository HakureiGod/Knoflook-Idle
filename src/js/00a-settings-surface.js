import {CFG} from './00-settings.js';
// ===== SETTINGS: The hunting grounds, raids, the ranch and the mountain quarry =====
// Part of CFG (see 00-settings.js): these entries are added to it here, so each area's numbers sit in a file of
// their own. Change them to tune the game.
Object.assign(CFG, {
  // ---- Hunting grounds (see HUNT) ----
  // Up to "max" creatures roam the meadow; a new one every spawnEvery seconds, of a kind your Miner combat level
  // has reached (level). Tap one to hit it (like a slime: your taps × the miner's weapon). Hit, it fights back:
  // damage every attackEvery seconds (less the miner's defence) until it's beaten. At 0 health the miner can't
  // hunt until healed (food, or waiting). Beaten: its drops ([item, from, to]) and Miner combat xp.
  // Traps (bought there, price × growth each, at most max): each catches a creature every trapEvery seconds, even
  // while you're away (its drops straight into the Inventory, at most trapCap catches waiting a trap).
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
    fed: {hit: 0.2},   // Well fed (farm meals with "fed" in CFG.cooking, eaten from the supply chest): crews hit this much harder
    goldenSeeds: [1, 2],   // a won raid gives this many Golden seeds (for the Farm), more each tier (rewards.growth)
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

  // ---- The Farm's pens (the Ranch, see RANCH) ----
  // Pens of animals on the Farm, below its plots, bought there once (unlock: cost and req, like a Surface place).
  // Animals: price × growth for each next one, at most max. Each makes its product every "every" seconds, eating a
  // crop from the Inventory each time (no crops: it waits), even while you're away. At most "cap" products wait
  // per animal; Collect in the pen's window.
  // Care: each animal has a happiness from 0 to 100 (new ones start at "start"). Eating one of its favourite crops
  // (likes) adds favUp (a Prime one primeUp), any other crop otherUp; a product it couldn't make for want of food
  // takes hungry away. Petting (tap or swipe over an animal, once every petHours each) adds pet. Happiness makes them up to
  // happySpeed faster, and above goldenFrom each product has up to goldenChance (more the happier) of being its
  // golden one. Cows and chickens leave manure (manure: chance per product). In winter every product takes
  // winterEat crops; in spring sheep give springWool wool each time.
  // Each animal is its own (see HERD), with a name (one of names), a color and 1 to 5 stars for quality. Each star after
  // the first (stars): extra chance of one more product, and golden × more chance of a golden one. colors: odds, how
  // often a bought one is that color (none: only by breeding, mix: which two colors can make it); worth: × its price
  // when it goes to a new home; lucky: more chance of golden products; pal: its picture's colors.
  // Breeding (breed): both at least "happy" happy and grown; takes food of a favourite crop; both rest for rest minutes.
  // mix: chance of the new color; up: chance of a star more than the best parent. sell: a new home pays this share of the
  // price for each star. grow: minutes until a young one is grown.
  ranch: {unlock: {cost: 12000, req: {levels: {farming: 10, cooking: 20}, items: {oakBeam: 40}}},
    care: {start: 60, favUp: 3, primeUp: 6, otherUp: 0.5, hungry: 5, pet: 12, petHours: 4, happySpeed: 0.5, goldenFrom: 70, goldenChance: 0.15, winterEat: 2, springWool: 2},
    stars: {extra: 0.15, golden: 0.5},
    breed: {happy: 70, food: 5, rest: 240, mix: 0.35, up: 0.35, sell: 0.25},
    names: ['Daisy', 'Clover', 'Pip', 'Hazel', 'Biscuit', 'Poppy', 'Nugget', 'Rosie', 'Maple', 'Olive', 'Pepper', 'Waffle', 'Truffle', 'Juniper', 'Dot', 'Fern', 'Ginger', 'Honey', 'Ivy', 'Jasper',
      'Kiwi', 'Lotte', 'Mochi', 'Noodle', 'Oats', 'Peach', 'Pumpkin', 'Radish', 'Saffron', 'Tulip', 'Basil', 'Willow', 'Turnip', 'Pickle', 'Sesame', 'Button', 'Bramble', 'Cocoa', 'Dandy', 'Elder'],
    animals: [
    {id: 'chicken', name: 'Chickens', one: 'Chicken', product: 'egg', extra: 'an extra egg', golden: 'goldenEgg', likes: ['wheat', 'corn'],        manure: 0.15, every: 300, price: 600,  growth: 1.5, max: 6, cap: 6, grow: 60, colors: [
      {id: 'white', name: 'White', odds: 5, pal: {}}, {id: 'brown', name: 'Brown', odds: 4, pal: {W: '#b8743c'}}, {id: 'black', name: 'Black', odds: 2, pal: {W: '#4a465a'}},
      {id: 'blue', name: 'Blue', mix: ['white', 'black'], worth: 2, pal: {W: '#8ab8f0'}}, {id: 'golden', name: 'Golden', mix: ['brown', 'blue'], worth: 4, lucky: 0.1, pal: {W: '#f8d04a', Y: '#e87a2a'}}]},
    {id: 'cow',     name: 'Cows',     one: 'Cow',     product: 'milk', extra: 'extra milk', golden: 'cream',     likes: ['cabbage', 'carrot'],     manure: 0.3,  every: 600, price: 2500, growth: 1.6, max: 4, cap: 4, grow: 180, colors: [
      {id: 'spotted', name: 'Spotted', odds: 5, pal: {}}, {id: 'brown', name: 'Brown', odds: 4, pal: {W: '#b8804c', K: '#7a4a28'}}, {id: 'red', name: 'Red', odds: 2, pal: {W: '#cf5a30', K: '#93361a'}},
      {id: 'strawberry', name: 'Strawberry', mix: ['spotted', 'red'], worth: 2, pal: {W: '#ffd4dc', K: '#f07a98'}}, {id: 'golden', name: 'Golden', mix: ['brown', 'strawberry'], worth: 4, lucky: 0.1, pal: {W: '#f8dc6a', K: '#d09a20'}}]},
    {id: 'sheep',   name: 'Sheep',    one: 'Sheep',   product: 'wool', extra: 'extra wool', golden: 'fineWool',  likes: ['sunflower', 'pumpkin'],             every: 900, price: 1800, growth: 1.6, max: 4, cap: 4, grow: 120, colors: [
      {id: 'white', name: 'White', odds: 5, pal: {}}, {id: 'grey', name: 'Grey', odds: 4, pal: {W: '#a4a6b0'}}, {id: 'black', name: 'Black', odds: 2, pal: {W: '#4e4a56', K: '#d8c8b0'}},
      {id: 'pink', name: 'Pink', mix: ['white', 'black'], worth: 2, pal: {W: '#ffb8d0'}}, {id: 'golden', name: 'Golden', mix: ['grey', 'pink'], worth: 4, lucky: 0.1, pal: {W: '#f8d860'}}]},
    {id: 'pig',     name: 'Pigs',     one: 'Pig',     product: 'truffle', extra: 'an extra truffle', golden: 'goldenTruffle', likes: ['potato', 'apple'], manure: 0.3, every: 1200, price: 6000, growth: 1.6, max: 4, cap: 4, grow: 240, colors: [
      {id: 'pink', name: 'Pink', odds: 5, pal: {}}, {id: 'brown', name: 'Brown', odds: 4, pal: {P: '#a86c40', D: '#7c4a28', N: '#c88a60'}}, {id: 'black', name: 'Black', odds: 2, pal: {P: '#4a4652', D: '#33303a', N: '#8a7a84'}},
      {id: 'spotted', name: 'Spotted', mix: ['pink', 'black'], worth: 2, pal: {D: '#3a3640'}}, {id: 'golden', name: 'Golden', mix: ['brown', 'spotted'], worth: 4, lucky: 0.1, pal: {P: '#f8d050', D: '#d89a20', N: '#ffe89a'}}]},
  ]},
  // ---- The slime pen, one of the Farm's pens (see SLIMEPEN) ----
  // Slime nets are bought at the pen (netPrice gold each). With nets in the Inventory, each fight or elite floor
  // cleared in the Dungeon (not the daily run) has catchChance of a weakened slime left over: a net is used and the
  // slime goes in the bag (perFloor at most). Leave with the bag and they move into the pen (at most max; the rest
  // are let go); lose the bag and they're lost too. Each penned slime makes 1 Slime gel every "every" seconds, faster
  // for stronger kinds (× 1 + kindSpeed × its kind number in CFG.slime.kinds), at most cap waiting each, even while
  // you're away. Slimes don't eat. Gel sells, and is bait at the lake (CFG.bait).
  slimePen: {netPrice: 400, catchChance: 0.2, perFloor: 1, max: 6, every: 600, kindSpeed: 0.25, cap: 6},

  // ---- Mountain quarry (see QUARRY) ----
  // A 3D ledge of the mountain, like the Hunting grounds: rocks stand about; tap one to walk over and break it (you
  // strike by yourself every strikeEvery seconds once within reach; each tap, at most every tapGap seconds, is one
  // more strike). Up to "max" rocks, a new one every spawnEvery seconds. A strike does (1 + Quarrying level ×
  // perLevel) × your quarry pick's cut. Broken rocks give their drops ([item, from, to], × the ledge's drops) and
  // Quarrying xp, and fill the ledge's boss bar by barPer. A full bar: summon the ledge's boss; beat it to open the
  // next ledge (which also needs its Quarrying level). hp: the rocks' and boss's health ×; tint/snow: the ground's look.
  // The quarry has its own health (as much as the miner's full health; the mine's fights don't touch it): only the
  // boss's slams hurt it, and it comes back by heal (a share of full health) a second out of fights. Losing (it runs
  // out): the boss leaves, the bar stays full.
  quarry: {max: 6, spawnEvery: 2.5, reach: 20, strikeEvery: 0.6, tapGap: 0.18, walk: 44, perLevel: 0.1, barPer: 0.1, heal: 0.1,
    rocks: [
      {id: 'boulder',   name: 'Boulder',        hp: 5,   xp: 3,  stone: 'rock',      drops: [['rock', 2, 4]]},
      {id: 'granite',   name: 'Granite block',  hp: 8,   xp: 5,  stone: 'granite',   drops: [['granite', 2, 3], ['rock', 0, 2]]},
      {id: 'slate',     name: 'Slate shelf',    hp: 14,  xp: 9,  stone: 'slate',     drops: [['slate', 2, 3], ['rock', 0, 1]]},
      {id: 'marble',    name: 'Marble block',   hp: 22,  xp: 14, stone: 'marble',    drops: [['marble', 2, 3]]},
      {id: 'basalt',    name: 'Basalt column',  hp: 34,  xp: 20, stone: 'basalt',    drops: [['basalt', 2, 3]]},
      // Veins: a rock with a mineral showing (vein: the mineral's colours sparkle on it).
      {id: 'quartzV',   name: 'Quartz vein',    hp: 12,  xp: 10, stone: 'granite',   vein: 'quartz',    drops: [['quartz', 1, 2], ['granite', 0, 2]]},
      {id: 'copalV',    name: 'Copal vein',     hp: 20,  xp: 16, stone: 'slate',     vein: 'copal',     drops: [['copal', 1, 2], ['slate', 0, 2]]},
      {id: 'jadeV',     name: 'Jade vein',      hp: 30,  xp: 24, stone: 'marble',    vein: 'jade',      drops: [['jade', 1, 1], ['marble', 0, 2]]},
      {id: 'moonV',     name: 'Moonstone vein', hp: 44,  xp: 34, stone: 'basalt',    vein: 'moonstone', drops: [['moonstone', 1, 1], ['basalt', 0, 2]]},
      {id: 'starV',     name: 'Starstone vein', hp: 60,  xp: 50, stone: 'basalt',    vein: 'starstone', drops: [['starstone', 1, 1], ['moonstone', 0, 1]]},
    ],
    // Ledges, from the bottom up: rocks = [rock id, how often] each; boss = its name, health (× hp) and how hard it
    // slams (damage before your defence, every slamEvery seconds); reward = what beating it the first time gives.
    ledges: [
      {id: 'foothills', name: 'Foothills',     level: 1,  tint: '#b8a070', tree: 'oak',  hp: 1,   drops: 1,
        rocks: [['boulder', 6], ['granite', 3], ['quartzV', 1]],
        boss: {name: 'Rubble golem',   hp: 120,  damage: 1,  slamEvery: 2.6, colors: ['#3a3430', '#7a6e64', '#a89a8a', '#ffcc4a']}, reward: {gold: 5000, quartz: 3}},
      {id: 'ridge',     name: 'Granite ridge', level: 10, tint: '#a08a84', tree: 'yew',  hp: 1.6, drops: 1.2,
        rocks: [['granite', 5], ['slate', 3], ['quartzV', 2], ['copalV', 1]],
        boss: {name: 'Granite golem',  hp: 300,  damage: 2,  slamEvery: 2.4, colors: ['#4a3a3a', '#9a8682', '#c8b4ae', '#ff8a4a']}, reward: {gold: 15000, copal: 3}},
      {id: 'cliffs',    name: 'Marble cliffs', level: 20, tint: '#d0ccd4', tree: null,   hp: 2.5, drops: 1.4,
        rocks: [['slate', 3], ['marble', 4], ['copalV', 2], ['jadeV', 1]],
        boss: {name: 'Marble warden',  hp: 700,  damage: 4,  slamEvery: 2.2, colors: ['#6a6a76', '#e2e2ea', '#ffffff', '#4ae0ff']}, reward: {gold: 40000, jade: 3}},
      {id: 'peaks',     name: 'Slate peaks',   level: 30, tint: '#6a7488', tree: null,   hp: 4,   drops: 1.7,
        rocks: [['marble', 3], ['basalt', 3], ['jadeV', 2], ['moonV', 1]],
        boss: {name: 'Basalt brute',   hp: 1500, damage: 6, slamEvery: 2,   colors: ['#101012', '#2e2e34', '#55555e', '#ff4a2a']}, reward: {gold: 90000, moonstone: 2}},
      {id: 'snowline',  name: 'Snowline',      level: 45, tint: '#dde8f2', snow: true, tree: 'yew', hp: 6, drops: 2,
        rocks: [['basalt', 4], ['jadeV', 2], ['moonV', 2], ['starV', 1]],
        boss: {name: 'Frost colossus', hp: 3200, damage: 8, slamEvery: 1.9, colors: ['#4a6a8a', '#a8c8e8', '#f0f8ff', '#4affff']}, reward: {gold: 200000, starstone: 2}},
      {id: 'summit',    name: 'Summit',        level: 60, tint: '#e8eef6', snow: true, tree: null, hp: 9, drops: 2.5,
        rocks: [['basalt', 3], ['moonV', 3], ['starV', 2]],
        boss: {name: 'Storm titan',    hp: 7000, damage: 12, slamEvery: 1.8, colors: ['#2a1a4a', '#6a4aa8', '#c0a0ff', '#ffff6a']}, reward: {gold: 500000, starstone: 5}},
    ],
    // The quarry crew: Workers (from the mine or forest) sent here. Each cuts a stone from the ledge you're on every
    // "every" seconds (faster with their power: × 1 + power / 100), into the stone cart (at most cap each), also while
    // you're away. Tap the cart (or Collect) to empty it. They also help hit the boss (crewHit × your strike each),
    // and each stone they cut fills the boss bar by barPer.
    crew: {max: 4, every: 60, cap: 120, xp: 0.5, crewHit: 0.4, barPer: 0.01},
    // Weak spots: every rock (and the boss) shows a glint. A tap right on it hits mult × as hard and moves it; weak
    // hits in a row build a combo (+combo × each, up to comboMax, gone after comboTime seconds without one). A rock
    // finished on its weak spot is a clean cut: clean × its drops.
    weak: {mult: 2, combo: 0.1, comboMax: 10, comboTime: 3, clean: 1.5},
    // Blasting charges: one for every "every" rocks you break (at most max). A blast breaks every rock in view (no
    // charge back for those), or hits the boss for boss × your strike.
    blast: {every: 12, max: 3, boss: 15},
    // The boss winds up before each slam (windup seconds, a red ring where you stand): out of the ring (radius) when
    // it lands, you dodge it.
    slam: {windup: 1, radius: 18},
    // The quarry yard: buildings beside the cart, each built up a level at a time (needs: the Quarrying level and the
    // stone, minerals and logs for it). per = what each level adds:
    //   rails: the cart holds per × more (at its last level the cart also empties itself when full);
    //   crane: the crew cuts per × faster; shed: +per blasting charges and every −drop rocks a charge;
    //   bunk: +per crew Workers. at: where it stands (beside the cart).
    yard: {
      rails: {name: 'Rail line', says: 'A bigger cart on rails', per: 0.5, at: [-52, 30],
        levels: [{level: 5,  needs: {rock: 80, granite: 40}}, {level: 15, needs: {granite: 150, slate: 80}}, {level: 30, needs: {marble: 150, basalt: 80, copal: 10}}]},
      crane: {name: 'Crane', says: 'The crew cuts stone faster', per: 0.3, at: [-84, 14],
        levels: [{level: 8,  needs: {granite: 60, oakLog: 40}}, {level: 20, needs: {slate: 120, marble: 60, willowLog: 60}}, {level: 35, needs: {basalt: 150, jade: 8, yewLog: 80}}]},
      shed:  {name: 'Blasting shed', says: 'More blasting charges, sooner', per: 1, drop: 3, at: [-100, -26],
        levels: [{level: 10, needs: {granite: 80, quartz: 10}}, {level: 25, needs: {marble: 100, copal: 12}}]},
      bunk:  {name: 'Bunkhouse', says: 'Room for more crew', per: 1, at: [-92, -76],
        levels: [{level: 12, needs: {rock: 150, oakLog: 80}}, {level: 28, needs: {marble: 120, willowLog: 120}}]},
    },
  },
});
