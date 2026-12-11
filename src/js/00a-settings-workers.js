import {CFG} from './00-settings.js';
// ===== SETTINGS: Workers: expeditions, sockets, orders, worker tickets and traits, the Base and the bench =====
// Part of CFG (see 00-settings.js): these entries are added to it here, so each area's numbers sit in a file of
// their own. Change them to tune the game.
Object.assign(CFG, {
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
});
