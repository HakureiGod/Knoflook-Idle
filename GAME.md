# Knoflook Idle: game description (for AI assistants)

Version 0.10.0, alpha build (`CFG.stage`; numbering and history: `CHANGELOG.md`; raise `CFG.version` and add a line there with every change that goes live). A pixel-art idle mining game for phones. It is delivered as one self-contained HTML file
(`index.html` in the project folder, built from `src/`) that runs in a mobile browser. The game is not built as an Android APK for now, although an
APK builder exists in `android/`.

## How the project is built

- **Sources** live in `src/`:
  - `index.html` (head), `style.css`, `body.html` (markup)
  - `data.html`: every picture as a base64 data URL in `window.SPRITES`
  - `js/*.js`: the game code
- **`build.py`** joins them into `index.html` (in the project folder, next to `build.py`). The JS files are concatenated in file-name order into one
  `<script type="module">`.
- **Modules:** each JS file imports what it uses from other files (`import {CFG} from './00-settings.js';` at the
  top) and exports what they use (`export const FOREST = …`). `build.py` drops the import lines and the `export`
  words when it joins them, so the game runs as one script in file-name order. After using something from another
  file, adding a file or merging a branch, run `node tools/modules.js --fix` (needs `npm install` once); `--check`
  says what's wrong. Another file can't overwrite a name (`S = …`): give its file a setter (`setState`).
- **Checks** (Node and Playwright): `node tests/save-loading.js` (old saves load) and `node tests/areas.js` (every
  area opens and runs without errors; screenshots in `tests/out/`) and `node tests/dungeon.js` (every Dungeon boss,
  event room and fight move) and `node tests/farm.js` (the Farm and its pens) and `node tests/farm-grow.js` (what you can buy for it) and `node tests/farm-animals.js` (its animals and the dog) and `node tests/farm-crops.js` (hybrids, trees and giant crops) and `node tests/farm-events.js` (weather, wolves, buildings and the fair). `npm run check` runs them all. The plan for the
  restructuring is `docs/overhaul.md`.
- **Code style:**
  - Plain JavaScript with no framework and no imports.
  - Big singleton objects (`FOREST`, `DUNGEON`, `HUNT`, `RAID`, …) each own one feature.
  - **Play areas** (`AREAS`, `01c-areas.js`): every Surface area adds itself to one list with the same parts
    (`station`, `show`, `step(dt)`, `update()`, `awayWork()`, `away(seconds)`). The game loop, the refresh, opening
    an area from its card and the away catch-up all go through the list. A new area: `AREAS.add({...})` at the end of
    its file.
  - Comments are in plain language.
- **Settings:** all tunable numbers and lists sit in `CFG`: the general ones in `00-settings.js`, each area's in its own
  `00a-settings-<area>.js` (`dungeon`, `fishing`, `forest`, `surface`, `workers`, `workshop`), which add them to `CFG`
  with `Object.assign`. The game state is `S`, saved to
  `localStorage` (key `knoflook-idle-v1`). Old saves must keep loading: new fields are added with `||=` / `??=`
  defaults.
  A change an old save can't pick up with a default (renaming or moving something, putting something right once) is
  a numbered save upgrade at the end of `SAVE_UPGRADES` (`00b-save-upgrades.js`): a save remembers the upgrades it has
  had (`S.saveVersion`) and `load()` runs the rest in order. Settings has a save code and a save file (Save file /
  Open file); both load through `load()`.
- **Window kit** (`UI`, `07a-ui-kit.js`): shared pieces of window HTML. Buy-style buttons are
  `UI.buy(action, label, {value, off, wide, note})` (gives `<button class="buy" data-action="value">`).
  Lists use the **ledger** look (Dennis's pick): `UI.list(title, rows)` gives a gold heading and one black framed
  panel (the roll-window sprite) with dashed lines between rows; `UI.row({icon, name, sub, right, cls})` makes a row
  (older `<div class="brow">` rows also work inside it). `UI.top(chips, help)` is the bar on top: framed counters
  (points, tickets) and a ? button that shows the window's explanation, so long text doesn't sit above the list.
  A new list window should use these rather than its own row styles.
- **Online** (`ONLINE`, `12u-online.js`; settings `CFG.online` in `00a-settings-online.js`): leaderboards on
  Firebase, reached with plain `fetch` calls (no Firebase library): anonymous accounts (Authentication REST) and
  `scores/<uid>` records in Firestore (REST). Opt-in: nothing is sent until the player joins (Settings → Online →
  Leaderboard). `S.online` holds the account key, name and bests (ascension keeps it). The database rules are
  `firebase/firestore.rules`: they must be pasted into the Firebase website by hand whenever they change.
  **Account** (`ACCOUNT`, `12v-account.js`): with no account, the sign-in window (`#signScreen`) shows at the start:
  Google (Google Identity Services button → Firebase `signInWithIdp`; needs `CFG.online.googleClientId`) or guest
  (anonymous). Signed in, the save is also kept online, zipped, in `saves/<uid>` and kept up to date; when the save
  online came from another phone since (`S.online.cloudAt` and the `knoflook-device` id differ) it asks which save
  to keep. Not shown in dev mode or to the automatic checks (`navigator.webdriver`).
  **Friends** (`FRIENDS`, `12w-friends.js`): a player name (`S.online.name`, shared with the leaderboards) and a
  6-character friend code (`profiles/`, `codes/`); adding a code writes `friends/<you>/list/<them>` and
  `requests/<them>/from/<you>`; friends = both lists have each other (ids kept in `S.online.friends`). The Online
  window (Settings → Online) has Scores and Friends tabs.
  **Players at the lake** (`LAKE`, `12x-lake.js`): Realtime Database (`CFG.online.rtdb`, rules
  `firebase/database.rules.json`, pasted by hand too): rooms `lakes/<water>~<id>/<uid>` of up to 6 (friends' room
  first), positions sent a few times a second, heard live (EventSource); drawn in `POND.draw` like the boat Workers
  (`LAKE.draw`, `LAKE.label`), each player keeps their own fish. Off with Settings → Online (`S.noLakeMates`).
  `node tests/online.js` checks it all against a pretend Firebase and a pretend Google button.
- **Input:** one click dispatcher (`14-ui-loop.js`) maps `data-*` attributes on buttons to actions.
- **Drops and bonuses:** where extra items (bombs, fish tickets) turn up is one table, `CFG.drops` (chests, slimes,
  Dungeon floors, traps, quarry rubble; read through `DROPS`). Lasting bonuses add up in `BONUS` from its `sources`
  list; a new system that gives them joins with `BONUS.add(name, kind => …)`.
- **New version check** (`UPDATE`, `14c-update.js`; timing in `CFG.update`): `build.py` stamps a build id (a hash of
  the built page) into `<meta name="build">` and into `version.json` (next to `index.html` and in `app/`). On a website
  the game fetches `version.json` (no-cache) every few minutes and on tab focus; a different id shows the NEW VERSION
  DETECTED window (Reload saves, refreshes the cached page, then reloads; Later skips that id until the next one).
  Silent as a plain file, in the Android app, offline or with no `version.json`. The service worker never caches it.
- **Messages** (`MSG`, `13a-messages.js`; `CFG.messages`): everything that pops up over play. `BOSS.note(title, line)` (or
  `MSG.card`, with a picture) for small news, `MSG.tip(title, line, {icon, good})` for why something can't be done or a
  small receipt (a quiet strip low on the screen, one at a time; good: it worked, a green edge), `MSG.level` for a level up of the skill on screen, `MSG.band` for a big
  moment, `MSG.win(small, name, {itemId: n, gold: n}, lines, here)` for a victory with its loot (here: is that place on
  screen? If not it's a card). They share one slot (tips have their own, low down) that finds a free spot itself (`place`): a new full-screen area with things at its top adds
  their ids to `CFG.messages.below`. A new layer's colours: `.mband.layerN` in the CSS. Check: `tests/messages.js`.
- **Hold for details:** holding a button with `data-info="kind:id"` shows details (`12k-info.js`).
- **Pixel art rules:**
  - Every art pixel is the same size: `--sp` / `M.px`.
  - Fonts (in `data.html`): ClearFont for reading text (9 art pixels = sharp, capitals 10 tall, lines at least 12; no
    built-in colours, so `color` is enough; never a negative letter-spacing, the letters touch), BigFont for titles and
    big buttons, BiggerNumbers for counters, SmallFont only for tab names and symbols the others lack. The last three
    carry their own white: a colour needs `font-palette` too. ClearFont's file and licence: `src/fonts/`.
  - Workers always keep their own pixel size, even in 3D views. Items, ground and other flat pictures may scale
    with perspective.
  - An item that uses one of the developer's sprites: `Object.assign(item, {icon: SPRITES.name, ...spriteSize('name')})`
    (`spriteSize` reads the PNG's size, so the picture keeps the shared pixel size).
- **Rules from the developer:**
  - Use the developer's sprites instead of text where possible. Unfinished art is placeholder pixel art drawn in
    code (`fwArt`, `pixelIcon`).
  - No visible scroll bars.
  - Don't change `CFG.version` unless asked.
  - Never commit `android/key.pem`.

## Core loop: the mine

- **Mining:**
  - The miner digs down a vertical shaft of blocks. Tap to hit blocks, or buy Auto mine.
  - Blocks drop ores (copper, tin, iron, silver, gold, gems…) by depth and Mining level.
  - Depth is the main progress number.
- **Layers** change every so many metres: The Mine, The Caverns, Crystal Caves, The Deep Dark, Magma Depths, The Abyss
  and The Core. Each has its own colours, ores and random layer rules (e.g. "Slimes everywhere").
- **Bosses** appear every 100 m. The miner and Workers fight them using equipment (attack, defence, HP, crit), food
  for healing, and blocking: hold a finger on the mine (`BLOCK.holdMs`) to raise the shield (block or parry).
- **Only the play area on screen shows its effects** (`fullArea`, `areaKey` in `01-basics.js`): with a full-screen
  area open (the pond, the Farm, the Base, the Bench), the mine's damage numbers, ore pops and notes (from a fight
  going on underneath, say) don't appear over it; a note waits hidden until you're back.
- **Windows** (`WIN.grow`): measured two frames after opening (so they don't grow to a size and jump away), and a
  step left over from a window closing can't shrink the next one open.
- **The mine's screen:** the Mining level at the top left ("Lvl 30", its bar under it), depth and gold under it; a
  boss's bar at the top in the middle; the crew button at the lower left; at the lower right Orders & bounties
  (`ORDERS.openBoard`: one window, two tabs; a red blip for a new order or bounty, `ORDERS.entries`) and the Inbox (a
  red blip while treasure waits unopened, `INBOX.treasure`; Recent Loot opens a window of what happened lately); the
  goal window exactly in the middle at the bottom; the side menu's tab top right.
- **Things you run into while digging:**
  - Slimes and encounters (enemy fights).
  - Finds and relics.
  - Geodes, chests (with sparkles flying to the miner) and a gacha.
  - **Drills** (`DRILLS`, `05-mine-helpers.js`): each ridden by a mine Worker, with its own drill bit and its own
    **level** (`S.drillLevels[k]` = {lvl, xp}; `CFG.drillLevel`): every pass gives it 1 xp, and each level makes it a
    little faster and harder (the fraction of a hit is a chance of one more). Hold a Drill (`DRILLPOP.holdMs`) for its
    window: level, rider, bit. A tap just digs.
  - Bombs and drills. Bombs are also an item (`bomb`, in `CFG.specials`; where it drops: `CFG.drops`): found in
    chests, slimes, Dungeon floors, bird's nests, traps and order rewards, and used from the Inventory in the mine
    (`BOMBS.useItem`) or stocked in the raid's supply chest.
- **The mine's extras** (`12y-mine-extras.js`, numbers in `00a-settings-mine-extras.js`; run from the game loop by
  `MINEX.step`): **mystery doors** (`MYSTERY`: the mine door's sprites standing in the shaft now and then; tap before
  it scrolls away; a room with a choice: treasure vault, cursed shrine, abandoned camp), **milestones** (`MILESTONE`:
  every 500 m once a run, a band (`MSG`), then its loot waits in the Inbox with a Claim button: `S.msPending`, `MILESTONE.claim`; `S.milestone`), **friends' flags** (`FLAGS`: friends' deepest depths from
  their profiles, as flags in the shaft; passing one says so). **Weekly dig race** (`RACE`, `12z-dig-race.js`, side
  menu): a shaft seeded by the week number, the same for everyone; 1 damage a tap; best run to
  `races/w<week>/runs/<uid>`. `node tests/mine-extras.js` checks them.
- **Workers:**
  - Hired in Upgrades, they wander the shaft and mine. Each has a name, colour look, stats, equipment and a job
    (`ROSTER`).
  - **Their window** (`CREWWIN.detail`, the same everywhere): tabs. Worker: their picture and rarity with their gear
    under it; on the right their Level, HP bar (or condition in the forest), buffs in two columns and Heal (or
    Change axe). Traits, Role, and Manage (upgrade, View, move, retire). Worker combat's level sits at the bottom
    right of the Workers window.
  - **Faces:** the body sprites are faceless; each Worker gets one of 48 faces (8 eyes × 6 mouths, from the
    `workerEyes` and `workerMouths` sheets, put together in `workerFaces`) when first seen, kept in their record
    (`faceOf`, `01-basics.js`), drawn on top at `CFG.workerSprite.faceAt`. The 3D model (`BLOB3D`, `face`) wears the
    same face, each face pixel a little tile on its front.
  - Jobs: `mine`, `forest`, `bench`.
  - **Traits** (`WTRAITS`, `12a2-traits.js`; numbers in `CFG.workerTraits`): every Worker is born with one
    (`traits.born` in their record; a legendary ticket roll may give a rare one) and earns up to two more
    (`traits.earned`) by doing a job a lot (counted in their record's `done`; a third comes as a choice in the
    Inbox). A trait changes the five stats everywhere (`mods`), in one area (`where`) or in a situation (`when`:
    night, the mine's layer, crew size, the job they're at), added in `STATS.own`; and maybe `effects` that aren't
    stats (axe wear, injuries, wages, bonus ore, luck, heals, raid slams), asked for with
    `WTRAITS.effect` / `mult` where they matter. Shown in their window and the recruit window; hold for details
    (`wtrait:id`). Old saves get a born trait on load (`WTRAITS.migrate`). The plan, with bonds still to come, is
    `docs/worker-traits.md`.
  - The Crew window manages them.
  - Orders and boosts give extra goals. (Expeditions were taken out in 0.11.0; save upgrade 11 clears them.)
- **Skills (levels):** Mining, Woodcutting, Fishing, Smelting, Cooking, Smithing, Crafting, Farming, Herblore, Quarrying,
  Miner combat and Worker combat.
- **Tabs in the bottom menu:**
  - General
  - Inventory (sell ores)
  - Shop: one-time purchases, which unlock the Workshop, Surface, Base and so on.
- **What opens when** (`CFG.shop`, `CFG.stations`, `CFG.ranch.unlock`; `shopReady` / `shopNeeds`): each step uses
  what the one before gave you. Requirements can be depth, levels, bought things, mine bosses, fish bosses landed
  (`fishBosses`), a Dungeon floor (`floor`) and items (`items`: used up when bought).
  | Unlock | Needs |
  |---|---|
  | Workshop (Furnace) | depth 75, Mining 15 |
  | Anvil | Smelting 5 |
  | Surface (Forest) | depth 120, Mining 18, Smelting 5 |
  | Sawmill | Woodcutting 5 |
  | Crafting | Smithing 5, Woodcutting 8 |
  | Fishing | depth 200, Woodcutting 10, Crafting 5, 20 oak planks |
  | Cooking | Fishing |
  | Herbalist | Woodcutting 12, Cooking 5 |
  | Base | Crafting 8, Woodcutting 12, 40 oak planks |
  | Hunting | Miner combat 10, Woodcutting 15, Crafting 10, 10 iron bars |
  | Dungeon | 3 bosses, Smithing 15, Worker combat 10, Cooking 10 |
  | Quarry | depth 350, Mining 30, Smithing 15, 1 fish boss, 20 iron bars, 20 oak beams |
  | Raid | Dungeon, Base, Dungeon floor 10, Worker combat 20 |
  | Farm | Cooking 15, Herblore 10, Woodcutting 20, 30 oak beams |
  | Ranch (pens) | Farming 10, Cooking 20, 40 oak beams |
  A free station, once open, stays open (`S.stOpen`) until an ascension.
  - Upgrades
  - Workshop: Furnace, Anvil, Cooking, Crafting, Sawmill, Herbalist. These turn ores into bars, then into weapons and
    armour, food, planks and potions.
  - **How stations run** (`11b-stations.js`): each is a `makeCrafter` (the list is `CRAFTERS`, 13).
    `STATIONS.update(now)` moves them all on together, one finished thing at a time in clock order, so what one makes is
    there for the next, also after hours away. A job keeps its `slot`; use `crafter.at(slot)`, not its place in the
    list. Out of ingredients, a repeat (or "Make more") is `waiting`. `used` is what the one being made took (Cancel
    gives it back). Cooking's Auto fuel: `S.cookAuto`, `CFG.cookAuto`. Its window
    is `stationScreen` (`11c-station-screen.js`): slots, recipes, amount and start in one; `S.stationPicks` remembers
    them; recipes that make the same thing (Cooked fish) are one entry; `itemUse(rec)` says what a thing is for.
    How a station is doing is `crafter.state()` (worker, resting, fire, waiting, running, idle): ask that, don't work it
    out again. The Workshop tab (`WORKSHOP`, `11d-workshop-tab.js`) shows it on the cards, with a board under them
    (Restart all, and one button for each station that needs something). `FIND.places(item)` says where anything comes
    from, worked out from `CFG`: something found in a new way needs a line there (the check fails without one).
    `crafter.prepare(item, n)` opens a station ready to make n (orders use it). Station upgrades (`STATIONUP`,
    `11e-station-upgrades.js`, `CFG.stationUp`): five levels per station in `S.stationLv`, kept through an ascension; use
    `crafter.slots()`, not `CFG.smeltSlots` and the like. `CREW.best()` is the fastest free Worker;
    those on the bench can run stations too.
    Check: `tests/workshop.js`.
  - Surface: the play areas below, each bought once (7 of 8 slots used: the Ranch became part of the Farm).
- **Side menu:** button groups: Crew (Workers, Equipment), Progress (levels, Level up, Collection, Ascension),
  Online (Leaderboard, Friends, Dig race); then Base, lasting bonuses and Settings.
- **Settings:** stats, save, account, online, vibration, a **bug report** (`BUGREPORT`, `12u-online.js`: sent to
  Firestore `bugs/<account id>/reports/<time>`, read on the Firebase website), wipe.
- **Away and daily:**
  - Offline progress when you come back.
  - A daily reward.
  - Treasure maps.
  - Goals and a collection book.

## Ascension (prestige)

Resets the run for ascension points, which are spent in a perk tree.

- **What stays:**
  - The Workshop, Surface and places bought there.
  - Dungeon progress.
  - The forest camp, animal friends and tools.
  - Raid progress.
  - The lake's shore buildings (pier, boathouse, lighthouse, smokery).
  - (0.11.0) The Workshop's and Surface's progress: those skills' levels, the stations open (`S.stOpen`), all of
    fishing (log, tackle, tickets, rods, the Workers' boats on every water), the Farm and the Ranch, and the
    woodcutting and fishing Upgrades. Mining, Miner combat and Worker combat start over.
- **The ascension itself** (0.11.0, `ASC.rise`, `ASC.intro`): the miner, Workers and Drills float up, a thin ray of
  light rises from below and fills the screen white; the page loads again at depth 0 (`S.ascIntro`), the white fades,
  the miner drops onto the ground and the Ascension window opens; the game waits (`ASC.paused`) until it's closed.
- **Extras:**
  - Unlocks that only ascension gives.
  - Twists from ascension 3 on.
  - A memorial of past runs.
  - Points come from everything you did in the run.

## Play areas (Surface tab)

**Forest (Woodcutting), `08*-forest*.js`**
- **The view:** a 3D raycast forest: a ground plane with flat upright pictures, the camera behind you (or the Worker
  picked with View, until you tap somewhere to go).
  - Drag to look around. The view returns after 3 seconds.
  - Full-screen button; on phones it opens full screen.
- **Chopping:** forest Workers walk between trees and chop them for logs (each log capped at 1000, raised by the "Log
  piles" upgrade). Axes wear out.
- **The crew, `08e-forest-crew.js` (`FCREW`, numbers in `CFG.forestLife.crew`; saved in `S.forestWorld.crew`):**
  - Which trees: `wants(kind)` (switched on, and fewer logs than the amount to stop at). The Trees window sets both.
  - A Worker without an axe takes the best spare (`equip`), unless you picked No axe (`axe: 'none'`).
  - They eat from the pantry they share with the Farm and the boats (`JOBCREW`), then cooked food, never crops.
  - `state()` is the one answer to what the crew is doing or missing; the status line in the view shows it.
  - Time away goes by the clock (`catchUp`, `work`): tree by tree at the `away` share, without walking about.
  - A tree's `chop` is seconds, its `tire` the condition (and axe wear) those cost, so they can be tuned apart.
  - Check: `node tests/forest.js`.
- **You, `08f-forest-you.js` (`FYOU`, numbers in `CFG.forestWorld.you`; nothing saved):** your blob, there only while the
  Forest is open.
  - Tapping (`FOREST.tap`): what you're working on (a hit), the boss, finds, Workers and windows, trees and rocks, then the ground.
  - Good timing: the bar flashes at the end of every `beat`; a tap then chops `good` seconds at once, more in a row.
  - Meant as extra on top of the crew, not as the main source of logs.
  - `FOREST.eye()` is who the camera follows; `FOREST.focus()` is the crew's lead.
  - Check: `node tests/forest-you.js`.
- **Finds basket (`FORAGE.gather`, `collect`; saved in `S.forestWorld.basket`):** finds gather by the clock while the Forest
  isn't open, with room for 10 per camp level.
- **Regions:** each locked behind the previous region's boss. A boss bar fills slowly, then a BOSS button summons the
  boss; if you lose, the button stays until it's beaten.
- **The forest's world:**
  - Day and night, weather and seasons: the game's one clock, `WORLD` (`01d-world.js`, saved in `S.world`), which
    runs every frame whatever is open; the lake and the 3D views read it too.
  - Animals (incl. a golden deer) and animal friends.
  - Landmarks: a ruin, an animated shrine, standing stones.
  - A worker camp with levels.
  - Fishing spots, rare finds, big trees and night wisps.
  - Visitors (a forest merchant, travellers with quests).
  - Forest tools (shovel, net).
- **Ponds** are sunk into the ground: the water-coloured pixels lie 8 px down with dirt walls (the `pitWall` sprite),
  while the shore stays at ground level.
- **Links to other areas:** logs build the Dungeon barricade, the Dungeon's best floor speeds chopping, and the camp
  cooks a hot meal after Dungeon bosses.

**Fishing lake, `08c-pond.js`**
- **The map** (`CFG.fishing.map`, the developer's drawing, one character per cell): water, grass, a wooden bridge and
  the fishing shop, with thick forest all round and bushes and grass on the land. The lake is sunk into the ground
  with the `pitWall` sides; the bridge is planks at ground level.
- **On foot first:** you arrive by the shop and walk the shore, casting from the edge (`shoreReach`, `shorePerRod`).
  You're the low-poly blob (`BLOB3D`, drawn in one flat blue with outlines: `flat: true`), always seen from behind
  (third person). If you push into the
  water at an angle you slide along the edge (a few nearby directions are tried), and you're put back on land if stuck.
- **Your boat:** bought at the fishing shop for fish tickets (`shop.boat`). It waits moored by the bridge: walk onto the bridge and
  tap Board; row back to the bridge and tap Get off. Fish marked `boat` (Bream, Glowfin, Eel, Carp, Burbot) swim too
  far out to reach from the shore. In winter the lake freezes and you walk out on the ice instead.
- **The fishing screen:** Back to mine at the top left (gold under it), what to do now (`POND.hint`) at the top under
  the boss bar, the BOSS button (once the bar is full, `data-fishboss`) in the middle just above the buttons, and a
  row of buttons at the bottom left, the same size and height as Orders and the Inbox: Bait, Fish
  log, Waters (`POND.showWaters`) and Info (`POND.showInfo`: forecast, event, market). No rod to pick: the best rod you
  have is used (`ROD.current`, `auto`).
- **Hooking and the fight** (0.10.0): a float bobs on a nibble (a tap then is too early) and goes under on the bite,
  with a ring round it shrinking over the bite window: gold while a strike is Perfect (a calm start, further in),
  white while Good, then Late (`CFG.fishing.strike`). Reeling, keep the tension in the green band on the bar for
  faster reeling; slack while the fish runs or leaps and it throws the hook (`tensionPlay`).
- **Activity on the water** (`POND.spots`, `CFG.fishing.activity`): bubbles (quick bites), diving birds (bigger
  fish) or baitfish (rarer fish) drift about within reach; cast near them for their bonus, not right on top.
- **The weigh-in** (`showcase.weigh`): a catch's weight counts up as you hold it up, then NEW, RECORD, a medal or
  TROPHY flashes with sparkles.
- **The fishing shop:** tap it (you walk there): tabs (`POND.tabsHtml`; Buy first every time, Today's tasks, Trade
  fish). Buy: two rows of squares scrolling sideways, each opening a little window (`POND.shopItem`): your boat, the
  lantern, rods, bait, lures, tackle (`CFG.fishing.shop`). The fish log and Tackle have tabs the same way.
- **The lake's look:** the sun and the moon cross the sky with the world's clock and clouds drift over in the rain
  (`POND.drawSkyBodies`); every Worker's boat carries a lantern, and so do you once bought (`S.fishLantern`): a warm
  glow at night (`CFG.fishing.lake.lantern`, `POND.drawLamps`). Boats are drawn `boatScale` bigger than their
  rowers; you see `fog` far. Paths are trodden earth (`POND.dirtPath`). A little river joins the lake to the pond
  in the north-east: boats go under bridges that span water bank to bank (`map().under`), not through the pier.
  Everything costs **fish tickets** (item `fishTicket`), never gold: the boat is `shop.boat` tickets, other things
  are their gold value (rods and lures 1×, bait packs the value of the pack) ÷ `shop.ticketGold`, at least 1.
- **Fish tickets** (where they drop: `CFG.drops`): found in chests, slimes, Dungeon floors, nests, hunting traps and orders,
  like bombs. The placeholder picture is drawn in `10-items-pictures.js`.
- **Map maker** (`src/mapmaker.html`; the build writes `mapmaker.html` next to the game and `app/mapmaker.html`, with
  the game's current map in it). Paint grass, water, bridge and shop on a grid (drag; Fill; Undo; width and height),
  place You start, Boat (the mooring) and Shop door, and it checks the map works. **Test in the game** saves the map
  in that browser tab (`sessionStorage` `knoflook-fishmap`, until the tab is closed; an old one kept in `localStorage` is cleared) and opens the game: the lake then uses it (the hint says
  "Testing your map…") until **Stop testing**. It only works where the map maker and the game share a website, like
  GitHub Pages (`…/mapmaker.html`). **Copy for the settings** gives the `map: {…}` block to put in `00a-settings-fishing.js`.
  The game reads a test map through `POND.mapCfg()`; an invalid one is ignored.
- **Forest tiles and things.** Ground letters in `rows`: `.` thick grass, `,` short grass (joins up with its neighbours
  like the forest's paths: `groundTile` with the corners sheet), `~` water, `1`-`6` the forest's decoration tiles
  (blue flowers, grass tuft, pebble, red flowers, vine, small pebble), `B` bridge, `S` shop. Optional `things` (map
  files only; one string a row, one letter a square, `.` for none): `o w m y e` oak, willow, maple, yew, elder (coloured
  like the forest's tree kinds), `t` stump, `r c` rock, cracked rock, `u g p a b` bush, grass, small rock, grass bits.
  Trees and the two rocks block walking (`map().block`); things stand as pictures (`thingPic`). The lake draws short
  grass and decorations from `POND.floorTex()` (made once per map and season). The map maker shows the real pictures
  (put in by `build.py` from `data.html`: `ART`, and `TREE_KINDS` from `CFG.trees`), with a Density slider to scatter
  things (a forest), an Eraser, and the things as upright pictures in 3D. Painting water or the shop clears things.
  A marker on a square you can't stand on (a door on a shop square) is moved to the nearest open square (`spot`).
  Fish: `CFG.fishing.min`/`max` are for a lake of `lakeSize` water squares; bigger lakes get more, up to 4×.
- **Your map:** `src/fishmap.json` is the game's fishing map (90 × 90, hills).
- **Map maker controls** (made for PC, works by touch too). Wide screens: tools in a side panel, the map fills the
  window. Mouse: wheel zooms toward the mouse; middle-drag (hold the wheel) moves the view; right-drag turns and tilts
  in 3D (moves the view in the top view). Keys: WASD / arrows move, Q E turn, R F tilt, + − zoom, Home or 0 fits the
  map, V or Tab switches top / 3D, [ ] brush size, 1-8 strength, Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z) undo / redo. Phones:
  Turn and Move tools and the buttons on the map. The bar at the bottom of the map shows the tile under the mouse
  and its height.
- **Brush:** size 1, 2, 3, 5, 7, 9 or 13 (round; paints tiles and shapes the ground), Strength 1-8 (steps a Raise or
  Lower adds; Smooth passes), Soft edge (less toward the brush's edge, for rounded hills). Holding still keeps
  shaping. Level flattens toward the height where the stroke started.
- **Size:** drag any side or corner of the map (the forest ring round it) in the top view: out adds rows or columns
  on that side, in takes them away (the markers and heights move with the tiles). 8×6 to 120×90.
- **Apply to the game** (map maker, Files): **into the project** (Chrome or Edge on a computer: you choose your
  Knoflook Idle folder once, it's remembered) writes `src/fishmap.json` and swaps the map straight into the built
  files, between markers the build puts there (`/*@fishmap*/…/*@end*/` in `index.html`, `idle.html`,
  `app/index.html`; `/*@GAME_MAP*/…/*@end*/` in both `mapmaker.html`), so no build is needed (an older build without
  the markers: build once). Or **in this browser** (any device): `localStorage` `knoflook-fishmap-mine`, used by the game
  in that browser until "Use the game's own map" (the map maker shows a green bar; the lake's hint says so).
- **Map files:** the map maker's **Save map file** downloads the map as `<name>.json` (`game`, `kind`, `version`,
  `cell`, `hstep`, `start`, `mooring`, `porch`, `rows`, and `heights` if it has hills); **Open map file** loads one back.
  **To make one the game's map, put it in the project as `src/fishmap.json`** and build: `build.py` checks it (and stops
  with the reason if it's broken), puts it into the game right after the settings
  (`Object.assign(CFG.fishing.map, …)`) and into the map maker as its starting map. While that file is there it wins
  over the map in the settings; delete it to go back to that one.
- **Hills** (optional `heights` in the map, after `rows`): a height at every corner of the grid, `rows + 1` strings of
  `cols + 1` letters (`0`-`9` `a`-`z`; `2` is the normal ground, each letter up is `hstep` higher, default 4; lowest `0`).
  A tile's corners are shared with its neighbours, so raising one tilts the tiles round it. The water keeps its level.
  The map maker's **Raise / Lower / Smooth** tools set them (tap or drag; each tile once per stroke), in the top view
  (raised corners show as dots, high tiles lighter) or the **3D view**: the map as low-poly flat-shaded ground with banks,
  which you can paint on and Turn (drag), Move (drag), tilt (⤒ ⤓), rotate (⟲ ⟳) and zoom (− +).
  In the game a flat map uses the old renderer unchanged; a map with hills uses `POND.drawHills`: each screen column
  steps over the ground (`zSteps`), grass lit by its tile's slope (`map().light`), dirt walls only for banks up from the
  water, and per column how high nearer ground reaches (`horizon`) so trees and people behind a hill are hidden.
  `liftAt(x, d)` is the ground's height; `proj` adds it, so everything stands on the hills; the camera rises with you
  (`camZ`); taps find the ground along the real ray (`pick`).
- **Fish tickets while fishing** (`CFG.fishing.tickets`): the first catch of a kind (more for a rare one), a new
  record, each new medal (bronze, silver, gold), a trophy fish, sometimes a perfect hook, a **bottle** that now and then
  bobs on the water (cast onto it; some drift out where only the boat reaches), an **old crate** on the line (an odd
  catch, opened on the spot: tickets or a little gold), a shimmering **ticket spot** (each catch from it +1), three
  **daily tasks** a day (in the shop and the fish log), the weekly contest's prizes, log milestones (every 5 kinds, and
  all the night or winter fish), and now and then from a boat's catch. The shop also **trades fish for tickets** (fish
  worth `trade` gold for one). The catch card lists the tickets a catch earned and why; the bottle and spot show on the
  fish finder too. Saved: `S.fishDaily`, `S.fishMilestones`.
- **Water depth and habitats** (`CFG.fishing.water`, `habitats`; `POND.lakeBed`): every water square has a depth
  (shallow at the shore, deeper toward the middle, with lumps and holes from smooth noise; ground corners the map
  maker lowered under the water make it deeper) and one habitat: by the bridge, reed edge, deep hole, drop-off,
  shallows or open water. Each fish kind has `likes`: it turns up and lingers in those. The cast hint names the spot
  ("Reed edge, 0.8 m"), the Fish finder shows the depth under it, and the fish log lists what each kind likes.
- **Tackle** (`CFG.fishing.tackle`, `S.tackle`): lines (bite speed, rare fish, how fast tension builds) and hooks
  (reeling speed against each fight style, the perfect-hook window). Bought at the shop for tickets and Fish scales,
  picked in the Tackle window (the bait button).
- **Catch and release** (`CFG.fishing.release`, `S.fishReleased`): the catch card asks Keep or Release. Released fish
  grow every real day and come back now and then, bigger. Releasing can pay a ticket (always at medal size).
- **Fishing pressure** (`CFG.fishing.pressure`): recent catches near a spot make bites there slower; a fish that got
  away is wary for a while.
- **Fish meals and materials**: two of a fish cook into a meal that works as a boost (`CFG.boosts` with `meal: true`,
  recipes in `fishCooking`; new effects `bite` and `bigFish`). Catches give Fish scales and, from oily kinds, Fish oil
  (`CFG.fishing.materials`): scales buy tackle, oil makes Axe grease and Lamp oil at the Herbalist. Bluegill and Ice
  perch are live bait (`live: true`, trophies come sooner).
- **Boss fish** (`FISHBOSS`, `12s3-fish-bosses.js`; each water's `boss` in `CFG.fishing.waters`): the path from water to
  water. Your catches at a water fill its boss bar (each fish's xp ÷ `barXp`), shown at the top of the lake's screen;
  full, a BOSS button calls a huge named fish (`fish` its kind, `kg`, `power` its fight instead of the kind's pull) far out,
  or within casting reach without a boat. Landing it pays `reward` (gold, fish tickets, chests, a lasting `bonus` the first
  time) and opens the next water in the list (which still needs its own `unlock`). Lost: the bar stays full. Beaten: the
  bar fills again for a rematch (`bossRematch` × the reward). Order: lake (Old Snapjaw), Willow river (The River King),
  Cave pool (The Pale One), Mountain lake (Frostjaw), Misty marsh (The Bog Gar, Fishing 42), Sunken quarry (Granite
  Grandfather, 55), Storm bay (The Leviathan, 70); the last three waters have 4 fish each up to level 86. Saves from before
  keep the river, cave and mountain lake if they could reach them (save upgrade 8). Saved: `S.fishBoss` = {bar, beaten,
  open}. Check: `node tests/fish-bosses.js`.
- **Other waters** (`CFG.fishing.waters`, `S.fishWater`; the Waters button on the fishing screen): Willow river
  (a current carries your line, boat and fish), Cave pool (unlocked by digging to 300 m once, `S.fishDeepest`; always
  night, dark, no weather) and Mountain lake (frozen except in summer). Each has its own map (made with the map
  maker's letters) and fish (a kind's `waters`; none means the lake only). The map maker's test maps only apply to
  the lake. Every water has its own boats, bought there (the Boat upgrade: `fishWorker` for the lake,
  `fishWorker_<water>` for the others, each water's dearer; only the one for the water you're at is shown). Only the
  boats of the water you've picked fish (away from the fishing screen too); their jobs and traits are kept per water
  (`S.boatJobs`/`S.boatTraits` for the lake, `S.boatJobsAt`/`S.boatTraitsAt` for the rest).
- **The Waters window** (0.11.0): a tab for each water (scrolling sideways), the one you're at first; each shows
  the whole water in 3D (0.12.0), from above at an angle, slowly turning round (`POND.waterView`: the ground raised
  above the water with dirt walls down to it, trees as cones, a flag where you start), what it's like, what opens
  it, its boss, and Go. It runs every frame (0.12.1): each pixel's ray is worked out once in the camera's turning
  frame (where it meets the ground's top and the water), and each frame only turns those points onto the map and
  checks a few squares on the way down for a wall; the lake behind the window is only redrawn twice a second.
- **The fish log** (0.15.5): grouped by water, in the waters' order: a heading each (dimmed until that water's
  open) with caught/total, then that water's fish (`k.waters`, the lake if none; a fish of two waters shows under
  both, and the total at the top counts each fish once).
- **Twin-stick and the reel's drag**: on the lake screen the left half is a stick (`P.joy`, `joyRadius`; a tap
  without a drag casts), the right half turns the camera (0.16.0). The reel's drag (0.16.1, `CFG.fishing.drag`):
  held above `at` tension the tension climbs `rise` as fast, reeling goes at `reel` and the fish takes back `slip`
  (`c.dragging`, "EASE OFF!" over 0.9). Boss fish count `power ** bossEase` for reeling and slipping.
  Stuck fish: `POND.unblock` tries directions that keep them in water at their depth band.
- **Rare fish** (0.11.0, `08c3-pond-variants.js`, `CFG.fishing.variants`): any of your own catches (not trophies or
  bosses) may come up **shiny** (about 1 in 600: its colours turned a little round the colour wheel,
  `POND.shinyCanvas`) or **sparkling** (about 1 in 2,500: the game's sparkles twinkle on it). They pay fish tickets,
  get a letter in the Inbox, are shown off with SHINY / SPARKLING over them, and show on the fish's page in the log
  (a gold dot on its square). Saved: `S.fishVariants`. Check: `node tests/fishing-round.js`.
- **The shop** (0.12.3; real 3D since 0.13.0, `SHOP3D`, `12r3-lowpoly-shop.js`): a low-poly hut built from the
  shop's picture (`POND.shopPic`'s colours: red shingled roof, plank walls, the fish sign over the door, two windows,
  the door with its knob, a window on each end). Drawn as real 3D every frame (`POND.hut3d`: each face's picture laid
  onto it with the lake's own camera, faces turned away hidden, flat-shaded by the sun, outlined), so it turns
  smoothly; its door faces the porch. A face that's close or seen at a slant is cut into up to 6 × 6 smaller pieces
  (0.15.1, `pieces`), each stretched on its own, so its picture keeps the right perspective instead of bending.
  It stands on the highest ground under its walls, with a stone foundation down to the ground where it slopes away,
  and hills only hide it from its nearest corner (0.15.2, `model3d`'s foot and near; the bench too). After dark its windows light up (`draw(..., {glow})`, drawn over the darkness,
  cut like the hut where ground in front hides it) with a soft warm glow round it.
- **Skipping stones** (0.14.0, `08c4-pond-activities.js`, `CFG.fishing.stones`): stones lie on the grass within
  3 squares of the water (`POND.stones`, `lying` at once, another every `every` s); walk over one to pick it up
  (`S.fishStones`, up to `carry`). On foot on the shore facing water (the camera's way), the button above Orders
  says Skip: tap to start the power swinging (`swing`), tap again (Throw!) to throw; the gold band (`sweet`) throws
  best. The stone flies and skips (each skip keeps `keep` of its speed, it sinks below `minSpeed`); the camera follows
  it close (`skipFocus`, `camBack`) with the distance and skips counting up at the top (`#skipMeter`), circling
  round it (0.15.3, `stones.orbit`: easing in, then `speed` radians a second, to either side, pulling back to `pull` ×
  its distance), and holds the shot 2.2 s after it stops; then the camera's back behind you. Your best
  (`S.fishSkip` {best m, skips}) pays a fish ticket when beaten.
- **Messages in bottles** (0.14.0, `CFG.fishing.messages`): a hooked bottle sometimes (`chance`) holds a message
  instead of tickets: a treasure spot on this water, told as a compass direction and near the shore or out in open
  water (`S.fishMsg`; it's in the Inbox too). The spot shimmers once you're within `see`; a cast landing within
  `reach` brings up the treasure (gold, tickets, a chest, XP). Gone after `days`.
- **The bench** (0.14.0, `CFG.fishing.bench`, `POND.bench()`; real 3D: `BENCH3D` in `12r3-lowpoly-shop.js`, drawn by
  `POND.model3d` like the hut, its parts sorted back to front): on grass by the water nearest the shop's door, facing
  the water. Sit (the same button) to sit on it: `xp` fishing XP every `every` s; after `restAfter` s you're rested
  for `rested` s (bites take × `bite`, `restBite`). You can cast from it; the stick or a held spot gets you up.
- **Drawing the lake** (0.15.0, `08c5-pond-gl.js`, `PONDGL`): the ground, water, bank walls, bridges, distant
  hills and sky are drawn on the graphics chip: a WebGL2 canvas (`#pondGL`) right under the 2D one, one shader that
  does for every pixel the same column walk as `drawHills` (the same `zSteps`, heights, map squares, pictures,
  waves, glints, shore shading, bridge shadows, haze, stars, and the night light). The 2D canvas on top draws
  everything else and is darkened at night only where something's drawn. JavaScript still walks each column
  without colours (`horizonOnly`) to fill `POND.horizon`, so hills hide what's behind them; skipped when the camera
  hasn't moved. Pixels looking up stop walking once their ray is higher than the highest ground. No WebGL2: the
  old pixel-by-pixel drawing (`drawHills` and the flat loop; `POND.noGL` forces it).
- **Staying playable** (0.15.4): `ERRLOG` (01c-areas.js) keeps the last few errors (any on the page, and each play
  area's step, which can no longer stop the others) for Settings → Bug report (`#errList`; sent with a report, in
  its text). The lake: drawing that throws turns the graphics chip off (`noGL`) and carries on; activities that
  throw are reset; a place or camera that isn't a proper number puts you back at the water's start. The camera
  comes in closer when a hill would be between it and you. The shop's hut is solid across its whole size
  (`hutPlace`, `inHut`: `walkable` refuses its walls plus a little), the camera stays this side of it (to half its
  distance at least), and it's drawn see-through when it's between the camera and you.
- **Graphics setting** (0.15.0, Settings → Graphics, `S.gfx`: auto, high, low; `PONDGL.quality()`): Auto steps down
  through `PONDGL.LEVELS` (the graphics chip's picture 85%, 70%, 60% of the size, then also drawn every other frame:
  a steady 30) when frames average over 21 ms, and back up after a while of quick frames (waiting longer each time
  it had to come back down). High: always full; Low: 60% and 30 frames a second.
- **The bottom row** (0.14.0): Bait, Fish log, Waters, Info, Emotes, Orders and the Inbox evenly spaced across the
  play area (`--step7`).
- **Emotes** (0.13.0, `CFG.fishing.emotes`, `POND.emote`): the smiley button left of Orders opens Happy, Sad,
  Angry and Suspicious; a speech bubble with the emoji pops up over you for `seconds` (`#emoteBubble`, kept over
  your head each frame by `placeEmote`). Only you see it for now.
- **Waves** (0.12.2, `CFG.fishing.lake.waves`: strength, speed): two gentle swells cross the water and roll along;
  each bit of water is a little lighter on a crest, darker in a trough, and its pattern bends with them (in both the
  flat and the hilly drawing). None on the ice; half as strong in the cave.
- **Bridges** (0.12.1): a bridge square over the water (`map().deck`) is a flat deck: from the side you see its thin
  edge and the water under it, in its shade (no dirt wall), and it casts a shadow onto the water toward you.
- **Bank walls** (0.11.0): where the ground drops to the water, the top of the dirt wall has the ground's grass
  hanging over it with a ragged dark edge, like the edge ground tiles (`POND.wallPx`).
- **Boats** are a small low-poly 3D model (`BOAT3D`, `12r2-lowpoly-boat.js`, drawn like the low-poly blob): they
  turn to face the way they row, with the rower sitting inside. You and your own boat are drawn bigger
  (`CFG.fishing.lake.meSize`), with more pixels, so the camera feels closer.
  Workers' boats and your moored boat are as big as yours would be at their distance (`POND.sizeAt`: smaller, with
  fewer pixels, further off), and their rowers are the low-poly blob in a colour of their own (`BLOB3D` `tint`, by
  their look; on the ice they stand on it).
- **Boat rowers' traits** (`CFG.fishing.boatTraits`, `S.boatTraits`): each boat's rower has one (Patient, Night
  angler, Lucky, Chatty, Sleepy, Strong rower), shown when you tap the boat.
- **Phone buzzes** in fights (`CFG.fishing.buzz`): pull warnings, jumps, high tension, a snapped line, a lost fish, a
  trophy turning up.
- **Rowing** is a steady glide: the boat eases up to speed while you row (`lake.boatStart`) and drifts to a stop.
- **More fishing** (`08c2-pond-extras.js`, numbers in `CFG.fishing`):
  - **Fish market** (`market`): each day two kinds sell and trade for 2×, one for 0.5× (shop and Info).
  - **Fish moods** (`moods`): kinds bite more often at dawn, at night, in rain, fog, wind, storms or on calm days.
    Info (on the fishing screen) has a forecast: the weather now and who's biting well here.
  - **Aquarium** (`tank`, once the Base part is built): 4 slots for live fish; each kind adds a lasting bonus.
  - **Legendary fish quests** (`quest`): a trophy only turns up after its 3 clues are found (bottles, old crates,
    boats' catches, finishing the day's tasks). Clues go to the inbox and the fish log.
  - **Bait bench** (`baitBench`, in the Tackle window): scale paste, roe bait and oil balls from scales, fish oil and
    forest finds.
  - **Water events** (`events`): feeding frenzy, golden hour, salmon run (river), glowing pool (cave), a big shoal.
  - **Journal and achievements** (`journal`, `achievements`): a kind's page is finished with 10 catches and a gold
    medal (+1% extra fish each, for good); 11 achievements pay fish tickets.
- **Back to mine** closes the lake.
- **Moving** (twin-stick, 0.12.1): the see-through stick at the bottom left, above the fishing buttons (`#pondStick`,
  `POND.stick` -1..1): up walks or rows forward (as fast as it's pushed), down goes back (`backSpeed` × slower).
  Dragging anywhere else on the lake turns the camera round you (0.13.0: not you or your boat, so you can see
  yourself from every side; `lookTurn`: how much of a full turn a drag across the whole screen is); the stick turns
  you to the way the camera looks as you go. The camera only swings round after you while you go to a held spot by
  yourself. A second finger can drag while one holds the stick. Hold a spot to go there by yourself (a path round
  the water or the land, a buoy marks it). The lake canvas has `touch-action:none` (class `fcanvas`) and captures the finger,
  so a phone never takes a drag as a page pan (that sent `pointercancel` and stopped you); a held spot works on
  grass as well as water (`spotAt`).
  Responsiveness is set in `CFG.fishing.lake`: `camTurn` / `camKeep` (how fast the camera swings round and keeps up),
  `footStart` / `footStop` (getting going and stopping on foot), `lookTurn`, `backSpeed`. The boat has weight: strokes, gliding, soft bumps; a wake and oar splashes.
- **Casting:** a quick tap casts toward where you tapped, as far as you reach, landing in the water.
- **Showing off a catch** (`CFG.fishing.showcase`): the camera comes in close, you turn round and hold up the fish
  with its name and weight over you (NEW the first time, RECORD when it's your biggest of that kind); the catch card
  follows. A tap skips it.
- **Seeing fish:** shadows only near the boat (`CFG.fishing.lake.see`). Further out, fish give themselves away by
  rings and leaps; a trophy fish by a big swirl. Pond upgrades: Polarised glasses (see further), Fish finder (a sonar
  screen, top right), Faster boat.
- **Fighting** (`CFG.fishing.fights`): each fish is a darter, diver, jumper or heavy fish, and every pull is warned
  first (a "!", a twitch, a ripple). Pulls turn and drag your boat and shake the view; the rod bends with tension. Tap a bite at once for a perfect hook. Jumpers: tap at the top of the leap.
- **Trophy fish** (`CFG.fishing.trophies`): a big named shadow far out now and then. Each can be caught once.
- **Time and weather:** the game's clock (`WORLD`) keeps running here. Night and dawn fish, rain makes bites
  sooner, fog brings rare fish, and in winter the lake freezes (ice fishing, 3 winter-only fish).
- **Fish log:** only your own catches count (the Workers' boats bring fish to the Inventory, not to the log or the
  collection book). Every kind is a small square (tap: its page, `POND.fishPage`). Bronze, silver and gold sizes per fish (each adds to the `fish` bonus), a weekly contest against
  rivals (prizes in the Inbox), trophies, and the Aquarium (a Base part) showing your record fish.
- **Bait and lures:** a Bluegill is live bait. Lures (made at Crafting) are kept and suit certain fish.
- **Boats** have jobs (tap one): line, net, deep line or treasure diver. They keep catching while you're away.
- **Building up the shore** (`SHORE`, `12s2-shore.js`; numbers in `CFG.fishing.shore`; lake only): four buildings, each
  three levels paid for with forest logs and quarry stone (plus a Fishing level), built at once. The Shore window opens
  from the fishing shop (Build up the shore) or by tapping a building.
  - **Pier:** the bridge nearest the mooring grows `cells` squares further into the lake per level (`SHORE.pierCells`,
    called from `POND.map()`; it stops short of the far side and never covers the mooring; on hills its corners are
    set to the ground's height). Standing on it you cast `reach` further; from level `deep`, boat-only fish bite there.
  - **Boathouse:** +1 boat per level (lasting bonus `boatRoom`, added to the Boat upgrade's limit in `capOf`) and boats
    catch `faster`.
  - **Lighthouse:** night bites sooner (`nightBite`), night fish more often (`nightFish`), fish seen further (`see`), haze
    further off (`fog`). Its lamp is lit at night.
  - **Smokery:** racks (`racks` per level); each takes a fish and `fuel` oak logs and gives smoked fish after `seconds`
    (by the clock, so also while away; the fish's value ÷ `per`, 1 to `most`). Smoked fish (`smokedFish`, in
    `CFG.cooking` with `smoked: true`, so Cooking and orders skip it) heals 6 (`CFG.boss.heal`), goes in the raid's
    supply chest and feeds forest Workers.
  - The boathouse, lighthouse and smokery stand on the grass near the shop (`SHORE.spots`), placeholder art in
    `SHORE_PICS`. Saved: `S.shore` = {pier, boathouse, lighthouse, smokery, racks}. Check: `node tests/shore.js`.

**Farm, `09b-farm.js` (numbers in `CFG.farm`, `CFG.crops` and `CFG.farmGoods` in `00a-settings-forest.js`; `CFG.ranch` in `00a-settings-surface.js`)**
- **The view:** a 3D view on the shared engine (`VIEW3D`, like the Hunting grounds): fenced fields of plots (each opens
  at a Farming level), two by two, and below them the pens (the Ranch is part of the Farm: there is no Ranch card any
  more). The ground, plots and troughs are one flat picture (`FARMING.makeMap`, laid on the ground through
  `VIEW3D.ground`'s `map` option); crops, animals, slimes and goods stand up on it. The fences are flat panels fixed
  on the ground (`FARMING.fences`, `FARMING.FENCE`), not turned to the camera and seen from both sides; they go in
  `VIEW3D.sprites`' list as `{p, draw}` items so animals sort in front of or behind them. It opens on the whole farm (a
  longer lens, so it looks almost flat); Prev / Next or a tap on a field or pen snaps the camera to
  it, looking down at a slight angle with its fence across the screen; All goes back. Taps act on the one in view
  (`FARMING.sel`). Labels at the top: the season and its crops, and what's in view.
- **Tools** (`FARMING.tool`, the bar at the bottom): hand (harvest), seed, water, manure. Slide a finger over the plots
  of the field in view (`FARMING.stroke`, `useTool`) or tap one. A tap on a ripe plot harvests it whatever's in hand; with
  the hand, an empty plot lists your seeds and a growing one shows its little window. Harvested plots are empty at once
  (no clearing). A swipe that touches no plot moves to the next field or pen. What a swipe changes is saved when it ends
  (`FARMING.changed`).
- **Replant** (`FARMING.replant`): sows the empty plots in view again with what grew there last (`S.farm.last`), or the
  seed in hand; from afar or at a pen, every field.
- **Combo** (`CFG.farm.combo`): each ripe plot after the first in one swipe has a better chance of Prime crops.
- **Growth** (`CROPART`, `09a-farm-crops.js`): 4 stages for every crop, made from small letter pictures (placeholders
  until there are sprites) into one picture per plot. The two fence sides nearest the camera are low (`FENCE.low`).
- **Seed stall** (`STALL`, `09b2-farm-stall.js`, `CFG.farm.stall`): the only place seeds come from (golden seeds: raids).
  Gold, cheaper in season, never less than a seed sells for. A daily special: a seed at a discount, or every third day
  a few Heirloom seeds (a big harvest of a random crop in season). "Buy as you plant" (`S.farm.autoBuy`, on unless
  false) buys what's missing while planting, for swipes, Replant and Farm Workers.
- **Room to grow** (`GROW`, `09b3-farm-grow.js`; numbers in `CFG.farm`): fields with a `cost` are bought in order
  (`S.farm.more`); the next one is laid out dimmed. Buying one lays the Farm out again (`FARMING.relayout`), pens and
  decorations further down. Per field: `S.farm.soil[k]` (faster, more Prime; kept on the plot as `soil` when planted) and
  `S.farm.sprinklers[k]` (its plots are planted watered). `S.farm.tools` = how wide the can (`water`) and scythe (`hand`)
  are (`GROW.reach`). Rotation: `S.farm.grew[plot]` = its last crop; another one sets `rot` on the plot (one more).
  Mastery: `S.farm.grown[crop]` = plots harvested.
- **Farm book** (`FARMBOOK`, `09b4-farm-book.js`): tabs Orders (`FARMORDERS`, `S.farm.orders`), Fields (what GROW sells),
  Log (`FARMLOG`: crops in `S.found`; `S.farm.logTaken` rewards claimed, their bonuses in `BONUS`) and Decor.
- **Decorations** (`DECOR`, `09b5-farm-decor.js`): `S.farm.decor = {'column:row': id}` on 16 px ground tiles. While
  `DECOR.hand` is set, taps and swipes on the Farm place it (or take away: 'up').
- **Free camera** (`FARMING.free`, `zoomTo`, `hold`): two fingers, the wheel or the right button move it from where the
  camera would be; choosing a field, or All, goes back.
- **Seasons** (`WORLD.season()`): each crop has `seasons`. In season it grows faster and comes out Prime more often;
  in winter crops that aren't hardy (in season in winter) take twice as long. The ground changes with the season.
- **Prime crops** (`CFG.primeCrops`, made from the crops: `<crop>Prime`, picture with a star): worth more, liked more
  by the animals, needed for the Prize pie. Chance from Farming level, the season, watering and manure
  (`CFG.farm.prime`).
- **Care:** water once a planting (less time left); manure from the pens once a planting (more crops).
- **Golden seeds** (from raid wins, in `CFG.farmGoods`): grow a random crop in season, all Prime.
- **Pens** (`RANCH`, `12e-finds-places.js`): bought once on the Farm (`CFG.ranch.unlock`, saved as `S.shop.ranch`;
  kept on ascension). Chickens, cows and sheep walk about in their pens. Each animal has a happiness (0-100): their
  favourite crops (`likes`) raise it, Prime ones more; hunger lowers it; petting (tap or swipe over an animal, every few hours)
  raises it. Happy animals produce faster and sometimes give their golden product (golden egg, cream, fine wool).
  Cows and chickens leave manure. In winter they eat twice as much; in spring sheep give double wool. Tap a pen for
  its window: what they eat (or Auto), Collect, buy another. Time passes while away.
- **Animals** (`HERD`, `09b6-farm-animals.js`; numbers and colors in `CFG.ranch`): `S.ranch[kind].list = [{name, color, stars,
  happy, pet, born, rest}]`. `RANCH.pen(kind)` turns an older save's head count into named ones. `CREATURE_ROWS` are the
  pictures' pixels; a color's `pal` recolors them. Breeding: `HERD.breed`. Colors had: `S.farm.colors` (in the Farm log).
- **Farm dog** (`DOG`, `09b7-farm-dog.js`; `CFG.farm.dog`, `S.farm.dog`): `DOG.step` is what you see; by the clock
  `RANCH.update` lets it empty full pens and cheer the animals up (`DOG.works`: up to the time-away limit).
- **Hybrids** (`CROSS`, `09b8-farm-hybrids.js`): crops in `CFG.crops` with a `mix` (their two parents). A seed planted right
  beside its partner becomes one by chance (`CFG.farm.cross`): the plot keeps the `seed`, with the hybrid as `crop` and
  `cross: 1`. Until one is harvested (`S.found`) it's hidden: use `CROSS.crops()` / `CROSS.seeds()` for lists the player
  sees. They're not in chests or the Collection book, so a finished set stays finished; they are in the Farm log.
- **Trees** (`tree: true` on a seed, `CFG.farm.tree`): `FARMING.cleared` starts the next fruit instead of emptying the
  plot (`again` = harvests so far). Dig up is in the growing window.
- **Giant crops** (`GIANT`, `09b9-farm-giants.js`, `CFG.farm.giant`): `GIANT.tick` lets a field all ripe with one crop try
  once. Saved in `S.farm.giants[field]`; its plots' `FARMING.state` is 'giant'. Tried and had: `giantTried`, `giantCount`.
- **Weather on the Farm** (`FARMWX`, `09c-farm-weather.js`; `CFG.farm.weather`, `covers`, `glass`): `kind()` = rain, storm or
  frost (a clear night in autumn or winter). A field that minds and isn't `covered` has its plots' `end` moved back while the Farm's
  clock runs. Covered by hand: `S.farm.covered`; bought: `S.farm.covers`; greenhouses: `S.farm.glass`.
- **Wolves** (`WOLF`, `09c2-farm-wolves.js`, `CFG.farm.wolf`): at most one a night while you play. `guard()` decides who
  keeps it out (`S.farm.fence`, the dog, a Worker with the `watch` job); else it's yours to tap. `S.farm.wolves` counts.
- **Farmyard** (`FARMYARD`, `09c3-farm-yard.js`; `CFG.farm.barn`, `mill`): laid out as the last pen ('yard'). `S.farm.barn`,
  and `S.farm.mill`, which works by the clock.
- **Beehives** (`S.farm.hives[k]`, `CFG.farm.hive`, sold by `GROW`): honey, extra crops, more hybrids for that field.
- **Fair** (`FARMFEST`, `FARMSHOW`, `09c4-farm-fair.js`; `CFG.farm.festival`, `show`): once each season. The festival's
  goal goes by what the season asks (`FARMFEST.count(kind)`); unclaimed steps are paid when the season changes.
- **Whole-farm signs** (`FARMING.markers`): a field's most pressing need (ripe, dry, empty) and how many; a pen that's
  hungry (red) or half full. **Collect** (`FARMING.collectAll`, `RANCH.collectAll`) empties every pen; it takes the
  tools' place when no field is in view.
- **Keep some back** (`S.farm.keep`, `RANCH.spare`): crops the animals leave alone, set from a pen's window.
- **Season window** (`FARMING.openSeason`): tap the season; the time left and the next one's crops.
- **Saved:** `S.farm.plots[key] = {seed, crop, end, ms, water, manure}`, `S.farm.pick` (the seed in hand), `last`, `autoBuy`,
  `special`, `keep`, and for the Workers `fields`, `pantry`, `does`, `workAt`; `S.ranch[animal] = {list, clock, goods,
  feed}` (older saves' `stock` moves into `goods`, and `n`, `happy` and `pet` into `list`, when loaded).
- **Farm meals** (Cooking, several things each): Bread, Cheese, Veggie stew, Berries and cream, Pumpkin pie, Apple
  pie, Farmhouse breakfast, Prize pie. They heal more (`CFG.boss.heal`); the last two make raid crews Well fed.
- Check: `node tests/farm.js`, `node tests/farm-grow.js`, `node tests/farm-animals.js`, `node tests/farm-crops.js` and `node tests/farm-events.js`.
- **Slime pen** (`SLIMEPEN`, `12t-slime-pen.js`; numbers in `CFG.slimePen`): buy slime nets there. With nets in the
  Inventory, a cleared fight or elite floor in the Dungeon (not the daily run) may leave a weakened slime, caught in a
  net and carried in the bag. Leave with the bag and it moves into the pen (lose the bag and it's lost). Penned slimes
  make Slime gel over time (stronger kinds faster, no food), which sells and is bait at the lake. It is the last pen on
  the Farm (tap it for its window, `SLIMEPEN.html()`). The file wraps `DUNGEON.decide` / `leave` and `RANCH.update`
  instead of changing them. Check: `node tests/slime-pen.js`.

**Hunting grounds, `12p-hunt.js`**
- **Shared 3D view** (`VIEW3D`, `12r0-view3d.js`, also used by the quarry): projection, the tiled ground and haze, the
  upright pictures, the world's light (`CFG.view3d.light`) and weather. The forest draws its weather with it too.
- **The view:** a 3D field like the forest, with the hunter walking about. The hunter is a low-poly 3D model of
  the blue Worker sprite (`BLOB3D`, `12r-lowpoly-blob.js`): flat-shaded, outlined, at the shared pixel size, turning to
  face where it goes, hopping as it walks and lunging to strike. Tap the ground to walk, tap a creature or its
  tracks to go after it.
- **Fighting:** the miner auto-strikes when close, and taps add strikes. Health bars and damage numbers.
- **Creature behaviour:**
  - Timid (rabbit, deer): run away.
  - Defensive (boar, beetle): charge once hit.
  - Aggressive (wolf packs, bear): charge on sight.
- **Sneak toggle:** halves how far creatures notice you and shows their awareness rings.
- **Grounds:** Meadow, Pine woods, Swamp, Snowy hills, unlocked by Combat level. Each is tougher and gives more drops.
- **Drops** (meat, leather, bone) fly to the miner.
- **Traps** stand in the field and catch things over time, also while away. Walk to them to empty them.

**Dungeon, `12l/m/n/o-dungeon*.js`**
- **Runs:** a party (the miner and mine Workers) fights down floors in a small blocky 3D room.
- **Getting ready** (`DGPREP`, `12m4-dungeon-prep.js`; `CFG.dungeon.prep`): Enter (or Daily) opens it before
  the run starts. A little stage shows the miner and the Workers picked, hopping; tap Workers to take or leave them
  (up to the party size); the loadout tiles (charms, boss gear, curses, barricade) are here; and the food to take,
  no more than `prep.food` bits in all (the best food you have is picked to start with). Start takes the food out of
  the Inventory into the run (`S.dungeonRun.food`: only that food can be eaten; the merchant's food goes there too);
  what's left comes back when the run ends. Back goes to the start screen.
  `DGPREP.plan` is what you asked for; `DGPREP.setup()` works out what you can really have now (busy or hurt Workers
  swapped, food used up, curses, barricade) with the warnings. The screen draws that and `DUNGEON.enter` gets the same,
  so always change `setup()`, never just the screen. Your last picks are in `S.dungeon.last` ({party, food}).
  On the stage a tap moves someone to the front / back row (`DUNGEON.swapRow`); the food is five slots (`choose`,
  `fillUp`). The start screen's Go again (`again`) starts at once with the last setup, unless `setup()` has notes: then
  this screen opens to show them. `row()` redraws only what changed, so lists keep their scroll and pictures don't blink.
  Go again is also on the loot and defeat screens (not after a Daily run). `mending()` works out what healing the whole
  party would take (smallest helpings first, packed food last; a picked Worker who's injured comes back if there's
  enough), the screen shows that and `mend()` does exactly it.
- **Loadouts** (`DGSETS`, `12m5-dungeon-loadouts.js`; `prep.loadouts` of them): whole setups in `S.dungeon.loadouts`
  ({name, party, back, charms, food, curses, barricade}, null when empty). A tap on an empty one saves the setup, on a
  filled one uses it; missing Workers or food are handled by `setup()` as always. The Daily keeps your curses as they are.
- **Room layouts:**
  - Random regular rooms; some have two exits, where you choose the next room.
  - A lead-up room before each boss, and a boss room with a carpet.
  - Torches, and the mine door with a gate on each exit.
- **Room types:** fight, elite, treasure, merchant, unknown, trap, rest, boss and shrine (each has a map icon), plus
  puzzle and event rooms (`12m2-dungeon-events.js`, `DGEVENT`; placeholder map icons):
  - Torch puzzle: the torches flash in an order; light them in that order for extra loot, a wrong one burns everyone.
  - Chests: pick one of three; one is a mimic that fights you (beat it for a charm). A Lucky Worker spots it.
  - Cries for help (from floor 6, once a run): take a lost miner along; get out alive and they join you as a Worker
    with a rare trait (no room: an epic ticket).
- **Bosses** (`CFG.dungeon.bosses`, `12m1-dungeon-bosses.js`, `DGBOSS`): each floor theme has its own (its `boss`):
  Slime King (slams everyone), Moss Mother (grows slimes), Frost Warden (freezes the front row), Magma Tyrant (sets
  the carpet on fire), Umbral Shade (splits in two), Crystal Golem (crystal shards), Vault Keeper (grabs the bag's
  gold, given back doubled). Every `slamEvery`-th attack is its special move. Drawn as a big slime with its own hat
  (placeholders). Each drops its own material (`CFG.treasures`, `bossDrop`) for a boss gear recipe at the Anvil (end of
  `00a-settings-workshop.js`: `extra` stats on top of the metal's, its own `colors`).
- **Fight moves** (`CFG.dungeon.moves`, `12m3-dungeon-moves.js`, `DGMOVES`): once a floor, each Worker in the party
  has a move from their born trait (or their role's): big hits, hits on every enemy, heals, taunts, a shield wall,
  dazing every enemy, a rally. It's stronger when it suits their role. Tap a Worker's head in a fight to use it; the
  AUTO button (on by default) lets them use it on their own go when it helps.
- **Extras:**
  - Run modifiers (curses), floor milestones and floor hazards.
  - A daily challenge floor and party synergies.
  - Slime variants per theme.
  - Boss gear sets.
  - Secret rooms behind a cracked wall.
  - Worker medals and scars.
  - A fight timer: 2 minutes, bosses 5 minutes.
- **The start screen** is compact: the hallway (best floor, the next milestone: tap for them all), one row of loadout
  tiles (Charms, Gear and Curses each open a little window; Barricade switches on and off), the synergies, and Enter / Daily.
  The hallway: the top 5 runs hang as hall of fame banners on the pillars, and raid banners hang
  on the walls.

**Raid, `12q-raid.js`**
- **Starting a raid:** a raid horn fills from everything you do. When it's full, Summon a massive boss that stays 24
  hours.
- **The fight:**
  - Every crew fights it at once: the Mine crew, the Forest crew, the Dungeon party and the Hunter.
  - They keep fighting while you're away, at half rate.
  - You tap to help.
- **Slams:** the boss slams one crew at a time. A crew knocked out stays out until healed with cooked food.
- **Roles** (`CFG.raid.roles`): a Worker's role counts in every crew they're in. Guards soak slams, Medics heal the
  most hurt crew (even a knocked-out one), Fighters hit harder in phases, Miners dig at a burrowed boss. The Crews
  button lists everyone, and tapping a Worker opens their window to change their role.
- **Well fed** (`CFG.raid.fed`, `S.raid.fedUntil`): a Farmhouse breakfast or Prize pie in the supply chest is eaten
  one after another (like potions) and makes every crew hit harder while it lasts.
- **Supply chest** (`S.raid.chest`, `CFG.raid.supplies`): stocked from the Inventory with cooked food, potions and
  bombs. It's used by itself, also while you're away: food for low or knocked-out crews, a bomb every few seconds,
  and potions one after another (all crews hit harder).
- **The show** (`CFG.raid.show`): the boss rises when summoned (crews wait), each crew's weapon flies at it
  (pickaxes, axes, arrows, swords), it cracks more at each phase, and the final blow freezes the screen before it
  sinks away. The weapons and cracks are placeholder art in `RAID_PICS`.
- **Phases** at 75%, 50% and 25% health:
  - Burrowed: only miners can hit it.
  - Thicket: the Forest crew hits double.
  - Minions: they take the hits first; the Dungeon party hits them triple.
- **Rewards:**
  - Split by each crew's damage share: ore, logs, hides, boss gear, gold and tokens.
  - Golden seeds for the Farm.
  - First wins per tier give ascension points and a banner.
- **Raid shop** (one of each): Iron-jaw traps, Raid whetstone, Horn polish, War drums, Raid crown.

**Mountain quarry (Quarrying), `12s-quarry.js`** (numbers in `CFG.quarry`)
- **The view:** a 3D ledge like the Hunting grounds, with two ridges of peaks on the skyline. The miner is the
  low-poly blob. Tap a rock to walk over and break it (strikes by itself once close; taps add strikes). A strike is
  (1 + Quarrying level × `perLevel`) × the best **quarry pick** you have (Anvil: copper to mithril, `shape: 'pick'`,
  `qLevel`, `cut`; made from bars plus quarry stone).
- **Rocks** (`rocks`): boulders, granite, slate, marble, basalt, and veins that also give a mineral (quartz, copal,
  jade, moonstone, starstone: new `CFG.stone` items with `mineral: true`, drawn as crystals).
- **Ledges** (`ledges`): Foothills, Granite ridge, Marble cliffs, Slate peaks, Snowline, Summit. Each has its own
  rocks, ground colour and a boss. Breaking rocks fills the boss bar (`barPer`); a full bar shows BOSS. Beating the
  boss opens the next ledge (which also needs its Quarrying level) and pays `reward` (a fifth on rematches). The
  quarry has its own health (`QUARRY.hp()`, as much as the miner's full health; the mine's fights don't touch it):
  only boss slams hurt it, it refills by `heal` × full a second out of fights, and the boss needs full health to be
  called. Losing (it runs out): the boss leaves, the bar stays full. Bosses are stone golems recoloured per ledge.
- **Active play:** every rock (and the boss) has a twinkling **weak spot**. A tap right on it hits `weak.mult` × as
  hard, moves the spot and builds a **combo** (+`weak.combo` per weak hit in a row, up to `comboMax`, gone after
  `comboTime` s). Finishing a rock on its weak spot is a **clean cut** (`weak.clean` × drops). Breaking rocks fills
  **blasting charges** (`blast`: one per `every` rocks, at most `max`; the BLAST button): a blast breaks every rock in
  view, or hits the boss for `blast.boss` × your strike. The boss **winds up** each slam (`slam.windup` s, a red ring
  where you stand): tap the ground to step out of the ring (`slam.radius`) and you dodge it. Idle play (auto swings)
  never hits weak spots or dodges.
- **Quarry crew** (`crew`): up to 4 mine or forest Workers sent here (busy everywhere else: `CREW.busy`, "At the
  quarry"). Each cuts a stone into the cart every `every` seconds (faster with power), also while away; tap the cart
  to empty it. Each stone they cut fills the boss bar by `crew.barPer`. They also hit the boss.
- **Quarry yard** (`yard`): four buildings beside the cart, each built up a level at a time with stone, minerals and
  logs (needs a Quarrying level): the **Rail line** (the cart holds `per` × more; its last level empties the cart by
  itself when full, also while away), **Crane** (the crew cuts `per` × faster), **Blasting shed** (+`per` charges, a
  charge every `drop` fewer rocks) and **Bunkhouse** (+`per` crew). The Yard button (or tapping a building) opens
  them; built ones stand in the 3D view at `at` (bigger each level; trees keep out of the yard). Ascension keeps them.
- **Uses:** stone sells, makes quarry picks, and builds the **Stone keep** (the last Base part).
- **Saved:** `S.quarry` = {ledge, beaten, bar, crew, cart, cartClock, cartPart, hp (null: full), hpAt, blast, blastPart, yard}. Ascension keeps `ledge`, `beaten` and `yard`.
- Rocks, cart, golems, pick and the Surface card are placeholder art in `QUARRY_PICS`.

## Farm and boat Workers, and the offline stash (0.16.0)

- `JOBCREW` (`12a3-job-workers.js`, `CFG.jobCrew`): the jobs `farm` and `fish` (in `CREW.areas` and
  `CREWWIN.jobs()`). Each Worker there has `w.food` (0 to `food.max`), drained `perMinute`; Feed uses the cooked
  foods of `CFG.boss.heal` (× `perHeal`). Farm Workers do one job every `farm.every` seconds (`JOBCREW.pick`:
  plant the field's crop (bought as they go, see `STALL`), harvest from `harvestLevel`, water, manure, empty a pen that's
  half full; `perform` does it). The crop per field is `S.farm.fields[k]` ('' = nothing), or `S.farm.seed` from older saves. `POND.crew()` = boats bought at that water,
  at most the fed Fishing Workers. `JOBCREW.cropReady()` drives the Surface tab's blip.
- On the Farm you see them walk (`JOBCREW.walks`, not saved): a job happens when they get there. Elsewhere it's instant.
- The pantry (`S.farm.pantry`, in food points, at most `food.pantry`): Farm and Fishing Workers whose meter is empty
  fill it from there.
- Time away (`JOBCREW.catchUp`): by the clock from `S.farm.workAt`, not through `AREAS.away` and the offline stash,
  because crops and pens grow by the clock too. One job per Worker every `farm.away` seconds, up to `AWAY.maxHours()`,
  straight to the Inventory. `FARMING.at` is the moment being caught up on; the pens' time passes along with it.
- The Farm's camera is isometric (`FARMING.ISO`: yaw π/4, a long lens); `VIEW3D` takes an optional `camYaw`.
  Fences are drawn in short slanted pieces (`FARMING.panel`).
- `OFFLOOT` (`13-skills-offline.js`): `S.offLoot = {secs, gold, items, shown}`. Catching up runs at
  `CFG.offline.speed` % (+ the `offline` perk value), for at most the stash's room (`AWAY.maxHours()` hours).
  What was dug moves from you into the stash; the Welcome back window shows it once it's full.

## Dev tools (Settings → Developer)

For the developer: look at any part of the game without playing up to it. `14b-dev.js` (`DEV`) and `00c-dev-mode.js`
(`DEVMODE`). Check: `node tests/dev.js` (in `npm run check`).
- **Password:** Settings has a Developer box. Only a salted SHA-256 hash of the password is in the code
  (`DEVMODE.hash`, checked with a small SHA-256 in `14b-dev.js`): never put the password itself in the code, commits
  or docs. To change it, put the new hash of `'knoflook-dev|' + password` in `DEVMODE.hash`. Once unlocked it stays
  unlocked on that device (Mode tab: Lock). `node tests/dev.js` checks the box itself only when `KNOFLOOK_DEV_PASS`
  is set.
- **Dev mode = its own save slot:** every tool but the Mode tab only works in dev mode, which plays on
  `localStorage` `knoflook-idle-dev` (`CFG.saveKey` is swapped at start-up, before `load()`), so the real save is
  never touched. Turning it on copies the real save in (or starts a new game, or keeps the dev save); turning it off
  goes back to the real save. Switching reloads the page (`DEVMODE.leaving` stops `save()` on the way out). A red DEV
  badge shows while it's on. What the tools remember (on, tweaks, switches, speeds) is in `localStorage`
  `knoflook-dev`, never in a save.
- **Tabs:** Unlock (everything at once; each shop item and play area on/off; mine depth with the bosses above it
  beaten; skill levels; Farm pens; shore buildings; Base parts; ascension points), Go to (open any area; start a
  Dungeon run on any floor or at any Dungeon boss: `DUNGEON.enter(false, floor)`; forest regions and their bosses;
  quarry ledges and their bosses; hunting grounds; fishing waters; fill the raid horn / summon), Items (gold; any
  item group), Crew (new Workers with a chosen rarity and born trait; change anyone's born and earned traits; heal;
  max upgrades), World (time of day, weather, season override, skip time: every timestamp in the save moves back and
  the away catch-up runs; game speed: the loop's `dt` × `DEVMODE.speed()`; xp ×), Tweaks (key numbers, and a browser
  for every number and true/false in `CFG`; changes are applied at start-up by `DEVMODE.start()`), Toggles (nobody
  gets hurt, no mine bosses, no Dungeon timer, stop the clock, keep the weather, no layer rules, fps counter).
- The switches wrap `BOSS.active`, `DUNGEON.timeFor`, `LAYERRULE.rule`, `WORLD.season` / `step` and `SKILLS.add`,
  only in dev mode. A new area or feature: add its jump or switch to `DEV` (`tab_go`, `TOGGLES`) and to `tests/dev.js`.

## Where to look

| What | File |
|---|---|
| Numbers / balance | `00-settings.js` and `00a-settings-*.js` (`CFG`) |
| Save upgrades | `00b-save-upgrades.js` |
| Play areas list, world clock | `01c-areas.js`, `01d-world.js` |
| Farm and its pens | `09b-farm.js` (`FARMING`), `09a-farm-crops.js` (`CROPART`), `09b2-farm-stall.js` (`STALL`), `09b3-farm-grow.js` (`GROW`), `09b4-farm-book.js` (`FARMBOOK`), `09b5-farm-decor.js` (`DECOR`), `09b6-farm-animals.js` (`HERD`), `09b7-farm-dog.js` (`DOG`), `09b8-farm-hybrids.js` (`CROSS`), `09b9-farm-giants.js` (`GIANT`), `09c-farm-weather.js` (`FARMWX`), `09c2-farm-wolves.js` (`WOLF`), `09c3-farm-yard.js` (`FARMYARD`), `09c4-farm-fair.js` (`FARMFEST`, `FARMSHOW`), `12e-finds-places.js` (`RANCH`), `12t-slime-pen.js` |
| Shared 3D view | `12r0-view3d.js` |
| Game state & saving | `01-basics.js` |
| Mine, blocks, ores | `01-basics.js`, `02-mine.js`, `05-mine-helpers.js` |
| Bosses & health | `03-boss.js`, `12d-health-layers-goals-collection.js` |
| Windows, full screen | `07-windows.js` (`SCREEN`, `FULL`, `SLOTPOP`) |
| Items, smithing, equipment | `09-pond-tools-equipment.js`, `10-items-pictures.js` |
| Lake on the graphics chip | `08c5-pond-gl.js` (`PONDGL`: WebGL2 ground, water and sky; Auto/High/Low) |
| Fishing activities | `08c4-pond-activities.js` (skipping stones, messages in bottles, the bench) |
| Low-poly shop | `12r3-lowpoly-shop.js` (`SHOP3D`: real 3D, drawn by `POND.hut3d`) |
| Fishing extras | `08c2-pond-extras.js` (market, moods, aquarium, quests, bait bench, events, journal), `08c3-pond-variants.js` (shiny and sparkling fish) |
| Workers / crew | `12a-crew.js`, `12a2-traits.js`, `12g-crew-window.js`, `12-workers.js` (`WORKERINFO`: the Workers button and helpers) |
| Combat, bounties | `12f-combat.js` |
| Ascension, away, daily | `12j-away-daily-ascension.js` |
| Main loop & input | `14-ui-loop.js` |
| Dev tools (password, dev save slot) | `00c-dev-mode.js`, `14b-dev.js` |

**Tests** are Playwright scripts outside the repo. They load the built HTML with a test hook (`window.__G`) and check
each feature.
In the repo: `node tests/save-loading.js` builds the game and loads each old save in `tests/saves/` (a v0.5 save and
a very old `crystal-idle-v1` one), failing on any error or lost progress. Run it after changing how saves load.
