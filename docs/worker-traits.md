# Worker traits: design

Status: **steps 1 to 3 are built** (born, rare and earned traits: see section 6). Step 4 (bonds) is still a proposal.
Written for Knoflook Idle v0.5.

## The idea in one line

Every Worker gets a **personality**: one trait they're born with (always a trade-off), up to two traits they **earn**
by doing a job a lot, and up to two **bonds** (a friend or a rival) with other Workers. Then *who goes where* becomes
the main puzzle of the game, instead of "put the highest number everywhere".

## Why this adds depth

Right now a Worker is a rarity, a few stat buffs, an upgrade level, a role and gear. Two Workers with the same
rarity are swapped without a thought, and the best one goes everywhere. Traits change that:

- **Real choices:** a Night owl is great in the forest at night and poor by day; a Loner is strong on an expedition by
  themself but weak in a full crew. The best Worker depends on the place and the time.
- **The areas you've built feed each other:** a Worker who loves the forest earns a woodcutting trait there, then is
  the obvious pick for the Forest crew in a raid.
- **Attachment:** a named Worker with a story ("Teun, Stout, Lumberjack, best friends with Lotte") is someone you
  don't want to lose on a dangerous expedition. Expedition danger and the bench start to matter.
- **Everything already exists to carry it:** the roster record, the crew window, the bench chats, the hold-for-details
  popups, the Inbox and Old friends at ascension. Traits plug into these. They don't need a new screen.

## 1. Born traits

Every Worker has exactly **one** born trait, rolled when they join (hired or recruited with a ticket).
Each has an upside and a downside. The upside is a little bigger, so a trait is never just bad: it's a fit for some
jobs and not others.

| Trait | Upside | Downside | Best for |
| --- | --- | --- | --- |
| **Stout** | +2 HP | −10% speed | Guard, raid Mine crew |
| **Quick hands** | +15% speed | −1 HP | Running stations |
| **Night owl** | +25% speed and power at night | −10% by day | Forest |
| **Early bird** | +20% speed and power by day | −15% at night | Forest, Farm |
| **Brave** | +20% attack | −10% defence (takes more damage) | Fighter, Dungeon front row |
| **Steady** | +15% defence | −10% attack | Guard |
| **Careful** | Expedition danger −40% | −10% attack | Dangerous expeditions |
| **Mine rat** | +15% mining power in the mine | −20% chopping in the forest | The mine |
| **Tree hugger** | +20% chopping | −15% mining power in the mine | The forest |
| **Loner** | +20% to all stats when the only Worker in their expedition or station | −10% in a crew of 3 or more | Expeditions, stations |
| **Social** | +3% to all stats for each other Worker in the same crew (up to +15%) | −10% when alone | Big crews, raids |
| **Clumsy** | +12% power | Axes wear 30% faster | The mine |
| **Hardy** | Injury rest time halved | −8% speed | Dungeon, raids |
| **Greedy** | +10% ore from their digging | Base wages ×1.5 | The mine (not Base building) |
| **Afraid of the dark** | +15% in The Mine and The Caverns layers | −20% from The Deep Dark down | Early runs, then the bench |

**How common:** every trait is equally likely. A legendary ticket can roll one of three **rare born traits** that are
upside only, as the thrill at the top of the gacha:

| Rare trait | Effect |
| --- | --- |
| **Golden touch** | +5% chance of a bonus ore on every block they break |
| **Lucky** | Chests and finds from their work are rarer |
| **Born leader** | +5% to all stats for every other Worker in the same crew |

**Numbers:** the stat changes stay within the range ticket buffs roll (3–10% each, ×1–3.2 by rarity), so a
legendary ticket's buffs still beat any trait. HP is small on purpose: Workers start at 5 HP in boss fights, so +2 HP
is already 40% more.

## 2. Earned traits

Each Worker counts what *they* have done (blocks broken, trees chopped, Dungeon floors cleared, slams taken,
expeditions survived, hours on a station). Reaching a milestone **earns a trait**:

| Trait | Earned by | Effect |
| --- | --- | --- |
| **Old hand** | 20,000 blocks broken | +10% mining power in the mine |
| **Lumberjack** | 2,000 trees chopped | +10% chopping, axes wear 15% slower |
| **Dungeon diver** | 50 Dungeon floors cleared | +6% attack and defence in the Dungeon |
| **Survivor** | Coming back from 5 dangerous expeditions | Expedition danger −25% |
| **Shield wall** | Taking 30 raid slams as a Guard | Slams on their crew −10% |
| **Regular** | 8 hours running a station | +10% station speed |
| **Well rested** | 24 hours on the bench | +25% speed for the first hour after they go back to work |
| **Field medic** | Healing 200 HP as a Medic | Heals 20% more |

**The choice:** a Worker holds at most **2** earned traits. A third one doesn't replace the others by itself. It
comes as an Inbox message ("Teun has become a Lumberjack!") with buttons: **keep it** (and choose which one to give
up) or **let it go**. So you shape each Worker over time, and moving a Worker to another job has a cost.

**Earned traits also undo born traits:** a Mine rat who becomes a Lumberjack is much less bad in the forest. That's
growth you can see.

## 3. Bonds: friends and rivals

Workers who spend time together form bonds. Each Worker has at most **2** bonds.

- **How they form:**
  - The **bench chats** you already have: each chat between two benched Workers has a small chance to make them
    friends.
  - **Time in the same crew** (mine, forest, a Dungeon party or an expedition): a chance every hour, more likely
    in danger (Dungeon, raid, dangerous expeditions).
  - About one bond in four is a **rivalry** instead of a friendship.
- **What they do:**
  - **Friends** in the same crew, party or expedition: each +6% to all stats.
  - **Rivals** in the same area: each +10% power and speed (they compete), but −8% attack and defence in the same
    Dungeon party or raid crew (they don't cover for each other).
  - **Losing a friend** (lost on a dangerous expedition, or retired): the other is **grieving** for 24 hours, −15% to
    all stats, then it's gone. (It makes danger feel real without being cruel: nobody is lost for good because of it.)
- **What you see:** a small heart or crossed-swords picture next to the bonded Worker's name in the crew window.
  Holding it explains the bond. On the bench, friends chat more often, and rivals turn their backs on each other.

## 4. Where it shows

- **Recruit window (gacha):** after the rarity and buffs, the born trait appears with its picture. A rare trait gets
  its own flash.
- **A Worker's window (crew window):** a row of trait pictures under the role buttons, and the bonds. Hold any of
  them for details (`data-info="wtrait:<id>"`; `trait` is already used by enemy behaviours).
- **Crew list:** a small picture of the born trait on each card, and a filter or sort by trait.
- **Choosing who runs a station** (`CREW.pick`) and **expedition crews:** the trait's effect in that place is added to
  the number shown, so you can see who fits best.
- **Inbox:** earned traits and new bonds.
- **Ascension, Old friends:** traits, earned traits, counters and bonds come along with Workers who carry over, like
  medals and scars do now.

**Art:** each trait needs a small icon (about 7×7 art pixels, like the role icons). Until your sprites exist, they're
placeholder pixel art drawn in code with `pixelIcon`, like the role icons in `12f-combat.js`.

## 5. How it fits the code

### Settings (`00-settings.js`)

A new `CFG.workerTraits` block, so every number is tunable in one place:

```js
workerTraits: {
  earnedMax: 2, bondsMax: 2,
  bonds: {benchChat: 0.08, perHour: 0.03, dangerMult: 2, rivalShare: 0.25, friend: 6, rivalWork: 10, rivalFight: 8,
          grief: {hours: 24, all: 15}},
  born: [
    {id: 'stout', name: 'Stout', desc: '+2 HP, but 10% slower', mods: {hp: 2, speed: -10}},
    {id: 'nightOwl', name: 'Night owl', desc: '+25% speed and power at night, 10% less by day',
     when: [{night: true, mods: {speed: 25, power: 25}}, {night: false, mods: {speed: -10, power: -10}}]},
    {id: 'mineRat', name: 'Mine rat', when: [{area: 'mine', mods: {power: 15}}, {area: 'forest', mods: {power: -20}}]},
    {id: 'careful', name: 'Careful', mods: {atk: -10}, effects: {danger: -0.4}},
    // ...
  ],
  rare: [{id: 'goldenTouch', name: 'Golden touch', effects: {bonusOre: 0.05}}, /* ... */],
  earned: [
    {id: 'oldHand', name: 'Old hand', count: 'blocks', at: 20000, when: [{area: 'mine', mods: {power: 10}}]},
    {id: 'lumberjack', name: 'Lumberjack', count: 'trees', at: 2000, mods: {power: 10}, effects: {axeWear: -0.15}},
    // ...
  ],
},
```

- `mods`: always-on changes to the five stats.
- `when`: changes only in a situation (`area`, `night`, `layerFrom`/`layerTo`, `crewAtLeast`/`crewAtMost`,
  `alone`).
- `effects`: things that aren't the five stats (expedition danger, axe wear, injury time, wages, bonus ore).

### The Worker record (`ROSTER`, `01-basics.js`)

Four new fields:

```
traits   {born: 'stout', earned: ['lumberjack']}
done     {blocks: 0, trees: 0, floors: 0, slams: 0, expeds: 0, stationSec: 0, benchSec: 0, healed: 0}
bonds    {<worker id>: 'friend' | 'rival'}
grief    when their grief ends (0 = none)
```

- `ROSTER.make` rolls the born trait for every new Worker.
- **Old saves keep loading:** a `WTRAITS.migrate()` (run next to `ROSTER.migrate()` in `load`) gives every Worker
  who has no `traits` a born trait, once, and sets `S.traitsV = 1`. `done` and `bonds` start empty with `??=`.

### One new file: `src/js/12a2-traits.js`

It sorts right after `12a-crew.js`. It holds `WTRAITS`:

- `of(w)`: their traits, as settings entries.
- `stat(w, area, stat, ctx)`: the total change to one stat right now, from born and earned traits, bonds and grief.
- `effect(w, key)`: the total of one `effects` key, e.g. `WTRAITS.effect(w, 'danger')`.
- `count(w, what, n)`: adds to `w.done` and checks for a newly earned trait (then the Inbox message).
- `bondTick(...)`: chances of a bond from crews and bench chats.
- `html(w)`: the trait and bond row for the crew window.

### Where it plugs in

Nearly every stat goes through one place, which keeps this small:

| Where | File | Change |
| --- | --- | --- |
| **All Worker stats** | `STATS.own` in `12f-combat.js` | `+ WTRAITS.stat(r, area, stat)`. This covers the mine (through `EQUIP.sum`), the forest, the bench, stations and expeditions. |
| **Gear-stat cache** | `EQUIP.memo` in `09-pond-tools-equipment.js` | Clear it when day turns to night and back, and when a crew changes, because the `when` traits depend on those. |
| Expedition danger | `EXPED.risk` in `12-workers-expeditions.js` | × `(1 + WTRAITS.effect(w, 'danger'))` |
| Axe wear | `AXEWEAR` in `08b-forest-life.js` | × `(1 + effect 'axeWear')` |
| Injury rest | `HEALTH` in `12d-health-layers-goals-collection.js` | × `(1 + effect 'injury')` |
| Wages | `wage` in `09d-base.js` | × `(1 + effect 'wage')` |
| Bonus ore | Worker block breaking in `05-mine-helpers.js` | a roll with `effect 'bonusOre'` |
| Counting | Worker block breaks (`05-mine-helpers.js`), chops (`08-forest.js`), Dungeon floors (`12m-dungeon.js`), raid slams (`12q-raid.js`), expedition returns, station time, bench time | `WTRAITS.count(w, …)` |
| Bench chats | `09c-bench.js`, where a chat starts | `WTRAITS.bondTick` |
| Recruit window | `GACHA.recruit` in `12-gacha.js` | show the born trait |
| Worker window | `CREWWIN.detail` in `12g-crew-window.js` | `WTRAITS.html(w)` under `ROLES.html(w)` |
| Hold for details | `12k-info.js` | a `wtrait` kind |
| Ascension | Old friends in `12j-away-daily-ascension.js` | carry `traits`, `done`, `bonds` along with medals and scars |

**Performance:** `STATS.own` is called often. `WTRAITS.stat` should only read a few fields and settings entries,
and the night and crew checks should come from values already worked out once per frame, not looked up again for
every Worker.

## 6. Building it in steps

Each step is playable on its own and keeps old saves working.

1. **Born traits, stats only. ✅ Built.** The always-on traits and the `area` ones; the trait row in the Worker and
   recruit windows; hold for details; the migration for old saves. *This alone gives every Worker a personality.*
   Built with six traits: Stout, Quick hands, Brave, Steady, Mine rat and Tree hugger (`CFG.workerTraits.born`, using
   `mods` and `where`). The record holds `traits: {born}`. `WTRAITS.migrate` runs on every load and only gives a
   trait to Workers without a known one, so no save version number was needed. The other born traits come with
   step 2, when the situations and effects they need exist. Workers who already have a trait keep it.
2. **Situations and effects. ✅ Built.** All 15 born traits are in. `when` situations: `night` (by the forest's
   clock, the game's one clock), `layerTo` / `layerFrom` (the mine's layer, mine only), `alone` and `crewAtLeast`,
   `place` and `rested`; `mates` (Social) and `leads` (Born leader: +5% to everyone *else* in the crew). `all` in
   `mods` means attack, defence, speed and mining power together. Effects: `danger`, `axeWear`, `injury`, `wage`,
   `ore` (Golden touch and Greedy: a chance of one bonus ore per block they break), `luck` (Lucky: chests and
   tickets from their blocks), `heal` and `slam`. A Worker's **crew** is worked out once a frame (kept in
   `CREW.memo`): their expedition, Dungeon party or Base builders; alone on a station or Drill; else everyone on foot
   in their area. The station and expedition pickers show numbers as if the Worker were already there
   (`WTRAITS.as`). **Rare traits:** a Worker who rolls *legendary* on any ticket gets a rare trait instead, half the
   time (`rareChance`).
3. **Earned traits. ✅ Built.** The counters live in each record's `done`: blocks (`HITTER` in `02-mine.js` says
   whose hit it is, also away), trees (also away, scaled like the logs), Dungeon floors, dangerous expeditions
   survived, raid slams on a Guard's crew, Medic healing in mine fights, and time on a station or the bench (counted
   by clock, so time away counts too, up to a day at a time). Earning a third trait puts a **Choose** row in the
   Inbox's Waiting list: give up one of the two, or let the new one go. Given-up and let-go traits are kept in
   `traits.passed` and aren't offered again. Old friends at ascension carry `done` along with `traits`. The Worker
   window shows the earned trait they're closest to.
4. **Bonds.** Bench chats, crews, the friend and rival effects, grief, and the bench animations.

## 7. Questions for you

Answered so far (Dennis can still change these): plain Workers get a born trait too; born traits are fixed for
good; names stay plain English; icons are placeholders drawn in code until there are sprites. Still open, for step 4:
grief.

The original questions:


- Should **plain Workers** (hired with gold in Upgrades) get a born trait too? This proposal says yes, so everyone has
  a personality.
- Should a born trait be **changeable**, for example with a rare item, or fixed forever? This proposal says fixed:
  it's who they are.
- **Grief:** keep it, or leave it out to keep the game gentle?
- Names: plain English as written here, or something with a Dutch touch to match the Workers' names (Bram, Lotte,
  Teun, …)?
- **Art:** do you want to draw the trait icons yourself? If so, they can start as placeholders and be swapped later.
