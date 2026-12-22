import {CFG, SPRITES} from './00-settings.js';
// ===== SETTINGS: The Workshop: the Furnace and the Anvil =====
// Part of CFG (see 00-settings.js): these entries are added to it here, so each area's numbers sit in a file of
// their own. Change them to tune the game.
Object.assign(CFG, {
  // ---- Station upgrades (see STATIONUP) ----
  // Every station has the same five levels. gives: 'speed' (that share faster), 'slot' (one more on top of its own
  // smeltSlots, anvilSlots...) or 'bonus' (the station's own, below). skill: the level its skill must have.
  stationUp: {
    speed: 0.15,
    levels: [
      {gives: 'speed', skill: 10, gold: 10000,  items: {copperBar: 10, oakPlank: 20}},
      {gives: 'slot',  skill: 20, gold: 30000,  items: {ironBar: 20, willowBeam: 20}},
      {gives: 'bonus', skill: 30, gold: 80000,  items: {silverBar: 20, mapleBeam: 20}},
      {gives: 'speed', skill: 40, gold: 200000, items: {goldBar: 20, yewBeam: 20, granite: 50}},
      {gives: 'slot',  skill: 50, gold: 500000, items: {mithrilBar: 10, elderBeam: 20}},
    ],
    // kind: coal (that share less for each bar), back (the chance to get one bar back), fuel (× as long), double (the chance of one extra).
    bonus: {
      furnace:   {kind: 'coal',   n: 0.25, says: 'Bars need about 25% less coal'},
      anvil:     {kind: 'back',   n: 0.1,  says: '10% chance to get one bar back'},
      cooking:   {kind: 'fuel',   n: 2,    says: 'Fuel burns twice as long'},
      crafting:  {kind: 'back',   n: 0.1,  says: '10% chance to get one bar back'},
      sawmill:   {kind: 'double', n: 0.1,  says: '10% chance of one extra'},
      herbalist: {kind: 'double', n: 0.1,  says: '10% chance of one extra potion'},
    },
  },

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
    {id:'platinumChestplate', name:'Platinum chestplate', input:'platinumBar',  cost:4, seconds:300, value:20500, xp:200, shape:'chestplate', metal:'platinumBar'},
    {id:'mithrilHelmet', name:'Mithril helmet',   input:'mithrilBar',   cost:2, seconds:250, value:16000, xp:175, shape:'helmet', metal:'mithrilBar'},
    {id:'mithrilShield', name:'Mithril shield',   input:'mithrilBar',   cost:3, seconds:300, value:22000, xp:210, shape:'shield', metal:'mithrilBar'},
    {id:'mithrilChestplate', name:'Mithril chestplate', input:'mithrilBar',   cost:4, seconds:400, value:29500, xp:260, shape:'chestplate', metal:'mithrilBar'},
    {id:'adamantiteHelmet', name:'Adamantite helmet', input:'adamantiteBar', cost:2, seconds:330, value:23000, xp:230, shape:'helmet', metal:'adamantiteBar'},
    {id:'adamantiteShield', name:'Adamantite shield', input:'adamantiteBar', cost:3, seconds:400, value:31500, xp:270, shape:'shield', metal:'adamantiteBar'},
    {id:'adamantiteChestplate', name:'Adamantite chestplate', input:'adamantiteBar', cost:4, seconds:520, value:42000, xp:340, shape:'chestplate', metal:'adamantiteBar'},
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
    {id:'mithrilPick', name:'Mithril quarry pick', inputs:{mithrilBar:2, jade:10},    seconds:260, value:17500, xp:180, shape:'pick', metal:'mithrilBar', qLevel:45, cut:4},
  ],
});

// Boss gear at the Anvil (from the Dungeon bosses' own materials, CFG.dungeon.bosses): like the metal it's made of, plus "extra" stats (the five stats, see CFG.combat), drawn in
// its boss's colours ("colors": dark, main, light).
CFG.smithing.push(
  {id: 'jellyShield',  name: 'Jelly shield',   inputs: {ironBar: 3, kingJelly: 3},         seconds: 120, value: 9000,  xp: 70,  shape: 'shield',     metal: 'ironBar',       extra: {hp: 3},             colors: ['#1f7a6a', '#5fe0d0', '#c8fff4']},
  {id: 'mossHelm',     name: 'Moss helm',      inputs: {silverBar: 3, mossHeart: 3},       seconds: 160, value: 13000, xp: 100, shape: 'helmet',     metal: 'silverBar',     extra: {hp: 4, def: 2},     colors: ['#2a5a1f', '#6fb04f', '#c4ec9a']},
  {id: 'frostBlade',   name: 'Frost blade',    inputs: {goldBar: 3, frostCore: 3},         seconds: 220, value: 19000, xp: 140, shape: 'sword',      metal: 'goldBar',       extra: {speed: 8},          colors: ['#2a5a8a', '#9fd8ff', '#f0faff']},
  {id: 'magmaPlate',   name: 'Magma plate',    inputs: {platinumBar: 4, magmaCore: 3},     seconds: 300, value: 27000, xp: 190, shape: 'chestplate', metal: 'platinumBar',   extra: {atk: 10},           colors: ['#7a1a0a', '#ff6a2a', '#ffd08a']},
  {id: 'shadeDagger',  name: 'Shade dagger',   inputs: {mithrilBar: 3, shadowEssence: 3},  seconds: 360, value: 34000, xp: 230, shape: 'dagger',     metal: 'mithrilBar',    extra: {speed: 12, atk: 5}, colors: ['#2a1a4a', '#8a6ad0', '#d8c4ff']},
  {id: 'prismShield',  name: 'Prism shield',   inputs: {mithrilBar: 4, golemShard: 3},     seconds: 420, value: 42000, xp: 270, shape: 'shield',     metal: 'mithrilBar',    extra: {def: 4, hp: 4},     colors: ['#1a6a6a', '#5fe0d0', '#e8fffa']},
  {id: 'vaultCrown',   name: 'Vault crown',    inputs: {adamantiteBar: 3, vaultCoin: 4},   seconds: 520, value: 56000, xp: 340, shape: 'helmet',     metal: 'adamantiteBar', extra: {hp: 6, power: 10},  colors: ['#8a5a08', '#ffc83a', '#fff4b0']},
);
