import {CFG} from './00-settings.js';
// ===== SETTINGS: The mine's extras: mystery doors, milestones, friends' flags and the weekly dig race =====
// Part of CFG (see 00-settings.js). Change them to tune the game.
Object.assign(CFG, {
  // ---- Mystery doors (MYSTERY, 12y-mine-extras.js) ----
  // Now and then, as a line is dug, a door stands in the shaft (chance per line, from minDepth, at least gap lines
  // after the last one). Tap it before it scrolls away: its bars rise and it opens on a room with a choice.
  // Coins are counted like a block's (rollCoins): coins + perDepth more per line of depth.
  mystery: {chance: 0.012, minDepth: 15, gap: 60, coins: 30, perDepth: 0.15,
    rooms: [
      {id: 'vault', weight: 4, name: 'Treasure vault', text: 'Gold glitters in the dark. The ceiling creaks.',
       choices: [
         {id: 'take', label: 'Fill your pockets', note: 'Safe: coins and a treasure chest'},
         {id: 'dig',  label: 'Dig for more', note: 'Half the time a fortune, half the time a cave-in'},
       ]},
      {id: 'shrine', weight: 3, name: 'Cursed shrine', text: 'A stone idol hums. Its eyes follow you.',
       choices: [
         {id: 'bless', label: 'Touch the idol', note: 'Power taps and Gold rush for 3 minutes, but it takes 10% of your gold'},
         {id: 'offer', label: 'Leave an offering', note: 'Pay 3% of your gold for Lucky strike for 5 minutes'},
       ]},
      {id: 'camp', weight: 3, name: 'Abandoned camp', text: 'A lost miner waves from behind a pile of crates.',
       choices: [
         {id: 'help', label: 'Lead them out', note: 'They thank you with a worker ticket'},
         {id: 'loot', label: 'Take the supplies', note: 'Bombs and geodes'},
       ]},
    ],
    vault: {chests: 1, digWin: 0.5, digCoins: 4, digChests: 3, digGems: 3, caveIn: 0.05},
    shrine: {seconds: 180, cost: 0.10, offer: 0.03, offerSeconds: 300},
    camp: {bombs: [2, 4], geodes: [2, 3]},
  },

  // ---- Milestones (MILESTONE) ----
  // Every "every" metres, the first time in a run: the depth and the layer's name sweep across the screen and loot
  // bursts out (more the deeper): coins (coins + perDepth per line), treasure chests, geodes and bombs.
  milestone: {every: 500, coins: 60, perDepth: 0.3, chests: [2, 1], geodes: 3, bombs: 2},   // (chests: [how many, +1 per that many milestones])

  // ---- Friends' flags (FLAGS) ----
  // A flag in the shaft at each friend's deepest depth (from their profile), with their name. Passing one says so.
  // Friends' depths are looked up every "refresh" seconds; yours goes to your profile when it's grown by "step".
  flags: {refresh: 600, step: 25},

  // ---- The weekly dig race (RACE, 12z-dig-race.js) ----
  // A shaft that's the same for everyone all week (a new one every Monday). Dig as deep as you can in "seconds":
  // every tap does 1 damage, whatever your upgrades. Blocks get harder deeper down (hp: a block's hits, + 1 more
  // every hpEvery lines). Special blocks: gold (adds "gold" seconds), dynamite (clears the whole line) and stone
  // (stoneHp hits). The best run of the week counts on the race's leaderboard. The first run each day gives a
  // treasure chest and coins (coins per line dug).
  race: {seconds: 180, hp: [1, 3], hpEvery: 25, gold: 0.04, goldSeconds: 3, dynamite: 0.03, stone: 0.08, stoneHp: 6,
         coinsPerLine: 2, top: 50},
});
