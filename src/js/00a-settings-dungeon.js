import {CFG} from './00-settings.js';
// ===== SETTINGS: The Dungeon =====
// Part of CFG (see 00-settings.js): these entries are added to it here, so each area's numbers sit in a file of
// their own. Change them to tune the game.
Object.assign(CFG, {
  // ---- Dungeon (see DUNGEON) ----
  // Floors of enemies (1 to 3 a room). The miner and up to "party" - 1 of your mine Workers (not injured or
  // busy) fight by themselves, one attack every tick seconds: each of them in turn hits a random enemy (miner: taps ×
  // weapon; Workers: their weapon), then each enemy in turn hits a random one of them (less defence). Enemies: hp × hpGrowth per floor, damage ×
  // damageGrowth. Each floor cleared adds loot to the bag: Go deeper, or Leave with it. Everyone down: the bag is
  // lost, and the Workers who fell are injured (see CFG.health). From relicFloor, a relicChance per floor of an
  // ancient relic; from meteoriteFloor, meteorite pieces.
  // prep: the getting-ready screen before a run; food: how many bits of food you may take along (in all);
  // hurt: it warns about anyone in the party with less than this share of their health;
  // loadouts: how many setups you can save, each with a name of at most nameMax letters.
  dungeon: {party: 3, prep: {food: 5, hurt: 0.5, loadouts: 3, nameMax: 8}, tick: 0.4, enemies: [1, 3], hp: 6, hpGrowth: 1.22, damage: 1, damageGrowth: 1.12,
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
      // Puzzle and event rooms (see DGEVENT). puzzle: the torches flash in an order; light them in that order for
      // "loot" extra rolls of loot, a wrong one burns everyone for "hurt" of their health. mimic: "chests" closed
      // chests, "mimics" of them are mimics (hp × / damage × a floor's enemy): a real one holds "loot" rolls, a
      // mimic fights you (beat it for a charm or rich loot). A Worker with the Lucky trait in the party spots the
      // mimics. lost: from floor "from", at most once a run: a lost miner asks to come along; get out alive with
      // them and they join you as a Worker with a rare trait (buffs at least "rarity").
      puzzle:   {name: 'Torch puzzle',  weight: 1, torches: 4, loot: 2, hurt: 0.1, desc: 'Light the torches in the order they flash for extra loot. A wrong one burns.'},
      mimic:    {name: 'Chests',        weight: 1, chests: 3, mimics: 1, loot: 2, hp: 2.5, dmg: 1.3, desc: 'Closed chests. Some hold loot, some are mimics that bite.'},
      lost:     {name: 'Cries for help', weight: 0.3, from: 6, rarity: 'rare', desc: 'Someone is lost down here. Bring them home and they join you.'},
    },
    // Every "every" floors: a boss (one big enemy: hp ×, damage ×). Every slamEvery-th of its attacks is a slam
    // that hits the whole party (slam × its damage each). Beating it: double loot, plus a relic you haven't found
    // (else a charm you don't have, else an epic ticket).
    // (name: the old single boss; each floor theme now has its own, see bosses.)
    boss: {every: 5, name: 'Slime King', hp: 6, dmg: 1.6, slamEvery: 4, slam: 0.6},
    // A boss for each floor theme (a theme's "boss"; see DGBOSS). Every slamEvery-th attack is its special move:
    //   slam: hits the whole party for "slam" × its damage (CFG.dungeon.boss.slam).
    //   sprout: "sprouts" little slimes grow out of the floor (each "sproutHp" of the boss's full health).
    //   freeze: an icy breath on the front row: "hit" × its damage, and they skip their next go.
    //   carpet: the carpet catches fire: everyone burns ("burn" of their health on each of their next "turns" goes).
    //   split: once, at "at" of its health, it splits in two (each with half of what's left); both must be beaten.
    //   shards: "shards" crystal shards each hit a random one of the party for "hit" × its damage.
    //   steal: a slam ("slam" × its damage) that grabs "steal" of the bag's gold; beat it to get it back, doubled.
    // drop: its own material (CFG.treasures), "drops" of them [min, max] for the bag, used in Anvil recipes.
    // slime: the slime it's drawn as (CFG.slime.kinds), bigger; hat: what it wears, in its colour "tint" (placeholders).
    bosses: [
      {id: 'slimeKing',    name: 'Slime King',    move: 'slam',   slime: 2, hat: 'crown',  tint: null,      drop: 'kingJelly',     desc: 'Slams the whole party'},
      {id: 'mossMother',   name: 'Moss Mother',   move: 'sprout', slime: 1, hat: 'leaves', tint: '#6fb04f', drop: 'mossHeart',     sprouts: 2, sproutHp: 0.12, desc: 'Grows little slimes out of the floor'},
      {id: 'frostWarden',  name: 'Frost Warden',  move: 'freeze', slime: 0, hat: 'icicle', tint: '#9fd8ff', drop: 'frostCore',     hit: 0.5, desc: 'Freezes the front row solid'},
      {id: 'magmaTyrant',  name: 'Magma Tyrant',  move: 'carpet', slime: 4, hat: 'horns',  tint: '#ff6a2a', drop: 'magmaCore',     burn: 0.05, turns: 3, desc: 'Sets the carpet on fire: everyone burns'},
      {id: 'umbralShade',  name: 'Umbral Shade',  move: 'split',  slime: 6, hat: 'hood',   tint: '#8a6ad0', drop: 'shadowEssence', at: 0.5, desc: 'Splits in two when hurt'},
      {id: 'crystalGolem', name: 'Crystal Golem', move: 'shards', slime: 5, hat: 'prism',  tint: '#5fe0d0', drop: 'golemShard',    shards: 3, hit: 0.45, desc: 'Fires crystal shards'},
      {id: 'vaultKeeper',  name: 'Vault Keeper',  move: 'steal',  slime: 2, hat: 'tophat', tint: '#ffc83a', drop: 'vaultCoin',     steal: 0.05, desc: 'Slams and grabs gold from the bag'},
    ],
    bossDrops: [1, 2],
    // Fight moves (see DGMOVES): once per floor, each Worker in the party can use their move (tap their head in a
    // fight; or, with Auto moves on, they use it on their own turn when it helps). The move comes from their born
    // trait (byTrait; a trait not listed: their role's in byRole), and is "boost" × stronger when it suits their
    // role (roles: the kinds of move each role is good at). Kinds:
    //   strike: one hit of "mult" × their attack (target: 'strongest' / 'random'; gold: plus that × a floor's gold)
    //   flurry: "hits" hits of "mult" × at random enemies       cleave: "mult" × at every enemy
    //   heal: "share" of full health (who: 'all' standing / 'worst' off / 'self')
    //   taunt: every enemy goes for them for "turns" enemy goes, and they take "cut" less damage
    //   shield: everyone standing shrugs off their next hit     daze: every enemy skips its next go
    //   rally: the party hits "atk" harder for the rest of the floor (heal: and heals that much)
    moves: {boost: 1.4, roles: {fighter: ['strike', 'flurry', 'cleave'], medic: ['heal'], guard: ['taunt', 'shield'], miner: ['cleave', 'daze']},
      byTrait: {
        stout:       {name: 'Stand firm',    kind: 'taunt',  turns: 4, cut: 0.4},
        quickHands:  {name: 'Flurry',        kind: 'flurry', hits: 4, mult: 0.8},
        brave:       {name: 'Charge',        kind: 'strike', mult: 3, target: 'strongest'},
        steady:      {name: 'Shield wall',   kind: 'shield'},
        mineRat:     {name: 'Cave-in',       kind: 'cleave', mult: 1.3},
        treeHugger:  {name: 'Herb poultice', kind: 'heal',   share: 0.15, who: 'all'},
        nightOwl:    {name: 'Smoke bomb',    kind: 'daze'},
        earlyBird:   {name: 'Wake-up call',  kind: 'rally',  atk: 0.25},
        careful:     {name: 'Patch up',      kind: 'heal',   share: 0.35, who: 'worst'},
        loner:       {name: 'Lone strike',   kind: 'strike', mult: 2.5, target: 'strongest'},
        social:      {name: 'Cheer',         kind: 'rally',  atk: 0.2, heal: 0.05},
        clumsy:      {name: 'Wild swing',    kind: 'cleave', mult: 1.5},
        hardy:       {name: 'Second wind',   kind: 'heal',   share: 0.5, who: 'self'},
        greedy:      {name: 'Pickpocket',    kind: 'strike', mult: 1.5, target: 'random', gold: 0.5},
        afraidDark:  {name: 'Panic torch',   kind: 'daze'},
        goldenTouch: {name: 'Golden strike', kind: 'strike', mult: 2, target: 'strongest', gold: 1},
        lucky:       {name: 'Lucky break',   kind: 'flurry', hits: 3, mult: 1.3},
        bornLeader:  {name: 'Rally',         kind: 'rally',  atk: 0.35, heal: 0.1},
      },
      byRole: {
        miner:   {name: 'Rockfall',  kind: 'cleave', mult: 1.2},
        fighter: {name: 'Power hit', kind: 'strike', mult: 2.5, target: 'strongest'},
        guard:   {name: 'Taunt',     kind: 'taunt',  turns: 4, cut: 0.3},
        medic:   {name: 'Field aid', kind: 'heal',   share: 0.2, who: 'all'},
      }},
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
      {floor: 50,  gift: 'theme',     name: 'New floors: Crystal depths', theme: {name: 'Crystal depths', tint: '#5fe0d0', slimes: [2, 5], trait: 'shards', boss: 'crystalGolem'}},
      {floor: 75,  gift: 'gold',      name: '+10% Dungeon gold', gold: 0.1},
      {floor: 100, gift: 'carpet',    name: 'Royal carpet in the hallway'},
      {floor: 125, gift: 'charmSlot', name: '5th charm slot'},
      {floor: 150, gift: 'theme',     name: 'New floors: Golden vaults', theme: {name: 'Golden vaults', tint: '#ffc83a', slimes: [3, 6], trait: 'rich', boss: 'vaultKeeper'}},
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
    // trait: what the slimes there do (see traits). boss: who waits on its boss floors (see bosses).
    themes: [
      {name: 'Stone halls',   tint: null,      slimes: [0, 2], trait: 'armored', boss: 'slimeKing'},
      {name: 'Mossy caves',   tint: '#6fb04f', slimes: [1],    trait: 'regen', boss: 'mossMother'},
      {name: 'Ice caverns',   tint: '#9fd8ff', slimes: [0, 5], trait: 'chill', boss: 'frostWarden'},
      {name: 'Lava depths',   tint: '#ff6a2a', slimes: [3, 4], trait: 'burn', boss: 'magmaTyrant'},
      {name: 'Shadow halls',  tint: '#8a6ad0', slimes: [6, 5], trait: 'dodge', boss: 'umbralShade'},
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
});

// Each Dungeon boss's own material (CFG.dungeon.bosses' "drop"): treasures you can sell, used in the Anvil recipes
// below.
CFG.treasures.push(
  {id: 'kingJelly',     name: 'King jelly',     value: 2500,  bossDrop: true},
  {id: 'mossHeart',     name: 'Moss heart',     value: 3500,  bossDrop: true},
  {id: 'frostCore',     name: 'Frost core',     value: 5000,  bossDrop: true},
  {id: 'magmaCore',     name: 'Magma core',     value: 7000,  bossDrop: true},
  {id: 'shadowEssence', name: 'Shadow essence', value: 9000,  bossDrop: true},
  {id: 'golemShard',    name: 'Golem shard',    value: 12000, bossDrop: true},
  {id: 'vaultCoin',     name: 'Vault coin',     value: 16000, bossDrop: true},
);
