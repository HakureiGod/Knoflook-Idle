import {CFG} from './00-settings.js';
// ===== SETTINGS: Fishing: the lake, its fish, bait, tackle and boats; cooking and the fish you cook =====
// Part of CFG (see 00-settings.js): these entries are added to it here, so each area's numbers sit in a file of
// their own. Change them to tune the game.
Object.assign(CFG, {
  // ---- Fishing (the pond screen) ----
  // min-max fish swim in the lake; a caught one is replaced after respawnSeconds. Sizes and speeds in art pixels.
  // Cast, bite, reel: tap the water to cast there. After biteWait seconds (shorter with bait) the nearest fish
  // swims over and nibbles for nibbleSeconds, then bites: tap within biteWindow seconds to hook it (too early
  // and it swims off). Then hold to reel: progress goes up (reel per second, faster with a rod, slower for a fish
  // that pulls harder) and so does the line's tension (tensionUp per second, more while the fish pulls). Let go
  // and the tension drops (tensionDown) but the fish slips back a little (slip). Full tension: the line snaps.
  // oddChance of bites are something odd instead of a fish (see oddCatches).
  // min / max: fish in a lake of about lakeSize water squares; a bigger lake holds more, up to 4 times as many.
  fishing: {min: 7, max: 11, lakeSize: 350, respawnSeconds: 2, speed: 10, approachSpeed: 20,
            biteWait: [2, 5], nibbleSeconds: [0.5, 1.4], biteWindow: 0.9,
            reel: 0.3, slip: 0.1, tensionUp: 0.3, tensionDown: 0.7, pullTension: 0.45,
            startProgress: 0.15,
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
                   camBack: 32, camEye: 50, nearHalf: 25, fog: 650,   // (from behind: close to you; fog: how far you see, less drawn)
                   meSize: 1.375,   // (you and your own boat, from behind: drawn this much bigger, with more pixels)
                   boatSink: 5,
                   boatScale: 1.3,   // (the boats' hulls: drawn this much bigger than the rowers' own size)
                   // Lanterns at night: every Worker's boat has one, and so do you once it's bought at the shop
                   // (S.fishLantern): a warm glow "glow" across (on the water), brightest at full night.
                   lantern: {glow: 46, strength: 0.32, price: 30},   // (how far down into a boat you and the rowers sit, in art pixels: less sticks out more)
                   // You're in a boat (in winter: on the ice, on foot). row: rowing speed (walk: on the ice), turn: how fast the boat
                   // turns. You see fish shadows within "see" (seePer more per pair of Polarised glasses; from
                   // behind × 1.5); further out a fish shows itself by rings (signs a second) and leaps. A pulling
                   // fish turns your boat (pullTurn) and drags it (pullDrift).
                   // The boat glides: while you row it eases up to speed (boatStart: how quickly, a second) and the
                   // water slows it when you stop (waterDrag a second; iceDrag: you sliding on the ice). The oars
                   // sweep round once every strokeEvery seconds, leaving ripples (just for show). row:
                   // its top speed. Drag on the lake to steer: sideways to turn (up to "turn" a second), up to row.
                   // Hold still on the water for longPress seconds to row there by yourself.
                   start: {x: 0, d: 22}, row: 40, turn: 1.6,
                   // camera: how quickly the camera swings round after you (camTurn) and keeps up (camKeep), per second;
                   // on foot: how quickly you get going (footStart) and stop (footStop); lookTurn: how much of a full turn
                   // a drag across the whole screen turns the camera; backSpeed: going back with the stick, × the speed.
                   camTurn: 12, camKeep: 16, footStart: 14, footStop: 14, lookTurn: 0.6, backSpeed: 0.5, joyRadius: 46,
                   // waves: slight swells on the water (strength: how strong, 0 = none; speed: how fast they roll)
                   waves: {strength: 1, speed: 1},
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
            // value ÷ ticketGold), bait (packs of baitPack) and lures.
            // Showing off a catch: the camera comes in close (to "back" behind you, eye high), you turn round to
            // face it (in "turn" seconds) and hold up the fish, its name over you (NEW! the first time); the
            // camera eases in (zoomIn seconds) and back out (zoomOut) over "seconds" in all. size: how big you're
            // drawn up close (more pixels, never bigger ones). A tap skips it.
            // weigh: (0.10.0) the weight counts up for weigh seconds once the fish is held up, then a fanfare for a new
            // kind, a record, a new medal or a trophy.
            showcase: {seconds: 3.4, zoomIn: 0.5, zoomOut: 0.45, back: 40, eye: 30, turn: 0.4, size: 2.25, weigh: 0.9},
            landWalk: 56, landDrag: 10, shoreReach: 60, shorePerRod: 8,
            // The fishing shop takes fish tickets (an item, see CFG.drops), not gold: boat (your own boat),
            // and everything else at its gold value ÷ ticketGold (at least 1 ticket). Bait comes in packs of baitPack.
            shop: {boat: 25, ticketGold: 250, baitPack: 10},
            // ---- Building up the shore (SHORE, 12s2-shore.js; opened from the fishing shop or by tapping a building) ----
            // Four buildings at the lake, each built up a level at a time with forest logs and quarry stone (needs:
            // {item: n}) once Fishing is at "level". They're built at once when paid for (lake only).
            // pier: the bridge grows "cells" squares further out into the lake at each level (it stops a square short of
            //   anything that isn't water, and never covers your boat's mooring); standing on it you cast "reach" further
            //   (art pixels, each level); from level "deep" on, fish that only a boat reaches bite at the pier too.
            // boathouse: room for one more boat at each level (the Boat upgrade's limit) and boats catch "faster" × as
            //   quickly each level (0.1: 10% less time).
            // lighthouse: at night bites come "nightBite" sooner each level (× the night's darkness) and night fish turn up
            //   "nightFish" × more often each level; you see fish "see" art pixels further and the haze starts "fog" further.
            // smokery: "racks" racks at each level (racks[level - 1]); each takes one fish and "fuel" oak logs, and after
            //   "seconds" (× "faster" each level after the first) gives smoked fish: the fish's value ÷ "per" gold, from 1
            //   to "most". Smoked fish heals more than cooked fish (CFG.boss.heal), goes in the raid's supply chest and
            //   feeds forest Workers; it isn't made at Cooking.
            shore: {
              pier: {name: 'Pier', says: 'The bridge grows out into the lake', cells: 3, reach: 14, deep: 3,
                     levels: [{level: 5,  needs: {oakLog: 150, rock: 60}},
                              {level: 14, needs: {willowLog: 200, granite: 80}},
                              {level: 24, needs: {mapleLog: 250, slate: 100}}]},
              boathouse: {name: 'Boathouse', says: 'Room for more boats, and they catch faster', faster: 0.1,
                          levels: [{level: 8,  needs: {oakLog: 200, granite: 50}},
                                   {level: 18, needs: {mapleLog: 250, slate: 80}},
                                   {level: 28, needs: {yewLog: 300, marble: 100}}]},
              lighthouse: {name: 'Lighthouse', says: 'Better night fishing, and you see further', nightBite: 0.12, nightFish: 0.3, see: 25, fog: 150,
                           levels: [{level: 12, needs: {willowLog: 150, granite: 120}},
                                    {level: 22, needs: {yewLog: 200, marble: 150}},
                                    {level: 32, needs: {elderLog: 250, basalt: 150}}]},
              smokery: {name: 'Smokery', says: 'Smokes fish into food for raids and the forest', racks: [2, 4, 6], fuel: 1, seconds: 240, faster: 0.8, per: 50, most: 4,
                        levels: [{level: 6,  needs: {oakLog: 120, rock: 80}},
                                 {level: 16, needs: {willowLog: 200, granite: 100}},
                                 {level: 26, needs: {yewLog: 250, slate: 120}}]},
            },
            // Fighting styles (each fish's "fight"): a pull is announced "tell" seconds ahead (it shakes, the line
            // twitches, a splash), every "every" seconds. darter: short runs sideways (sway art pixels): holding
            // through one builds tension × tension; after it, it's tired for "tired" seconds (reeling × tiredReel).
            // diver: long, hard pulls; letting go loses slip × as much. jumper: it leaps (for jump seconds): tap at
            // the top (apex: the part of the jump) for burst of progress. heavy: rare long pulls, and a steady drag.
            fights: {
              darter: {name: 'Darter', text: 'Runs sideways: let go during a run, then reel hard', every: [1.4, 2.8], tell: 0.45, pull: [0.4, 0.7], tension: 2.4, slip: 1, sway: 16, tired: 0.9, tiredReel: 1.9},
              diver:  {name: 'Diver',  text: 'Pulls down hard and long: reel in short bursts', every: [2, 3.6], tell: 0.6, pull: [1.2, 2], tension: 1.15, slip: 1.7},
              jumper: {name: 'Jumper', text: 'Leaps out: tap at the top of the jump', every: [2, 3.4], tell: 0.5, jump: 0.8, apex: [0.3, 0.58], burst: 0.14, tension: 1.6, slip: 1},
              heavy:  {name: 'Heavy',  text: 'Slow and steady: keep a gentle pressure', every: [4, 6.5], tell: 0.7, pull: [1.6, 2.6], tension: 0.8, slip: 1.4, drag: 0.03},
            },
            // A perfect hook: tapped within "perfect" seconds of the bite, the fight starts perfectBoost further in.
            perfect: 0.25, perfectBoost: 0.15,
            // Striking (0.10.0): tapped within "good" × biteWindow of the bite a Good hook, after that a Late one (it
            // starts lateDrop less far in). A perfect hook gives a calm start: for calmSeconds the line tightens at
            // calmTension × the pace. The ring round the float shrinks over the bite window, gold while it's perfect.
            strike: {good: 0.6, lateDrop: 0.08, calmSeconds: 1.5, calmTension: 0.4},
            // Line tension (0.10.0): kept in the sweet band (green on the bar) while reeling you reel sweetBonus × faster.
            // Slack (tension under slackBelow while the fish runs or leaps, slackSeconds in a row): it throws the hook.
            // The reel's drag: held above "at" tension, the tension climbs only "rise" as fast and reeling goes at
            // "reel", but the fish takes back "slip" × its slip. bossEase: a boss fish's power counts as power^bossEase
            // for reeling in and slipping back (its pull on the line stays full).
            drag: {at: 0.8, rise: 0.2, reel: 0.5, slip: 0.25, bossEase: 0.6},
            tensionPlay: {sweet: [0.35, 0.75], sweetBonus: 1.5, slackBelow: 0.12, slackSeconds: 1.8},
            // Activity on the water (0.10.0): now and then (every [a, b] seconds, up to "max" at once, not on the ice)
            // bubbles, diving birds or jumping baitfish turn up within reach and drift (speed) for "life" seconds.
            // A cast within "radius": bites come bite × as soon and a fish swims right in; within "tooClose" they
            // scatter. Bubbles: the quickest bites; birds: bigger fish (big ×); baitfish: rarer fish (rare ×).
            activity: {every: [18, 34], max: 2, life: [26, 40], speed: 3, radius: 34, tooClose: 7,
                       kinds: {bubbles: {name: 'Bubbles', bite: 0.3}, birds: {name: 'Diving birds', bite: 0.5, big: 1.25}, baitfish: {name: 'Baitfish', bite: 0.5, rare: 2.5}}},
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
            // Boss fish (FISHBOSS, 12s3-fish-bosses.js): each water's "boss". Your catches there fill its boss bar (each fish's
            // xp ÷ barXp); full, a BOSS button calls it: a huge named fish ("fish" is its kind, "kg" its size) that turns
            // up far out (near the shore if you have no boat) and fights with "power" (instead of its kind's pull). Land it
            // and you get "reward" (gold, fish tickets, treasure chests, a lasting bonus) and the next water in this list
            // opens (it also still needs its unlock). Lose it and the bar stays full: call it again. Beaten, the bar fills
            // again for a rematch (rematch: × the gold, tickets and chests; no bonus again).
            bossRematch: 0.2,
            waters: [
              {id: 'lake',     name: 'The lake',      says: 'Your home water', boss: {name: 'Old Snapjaw', fish: 'pike', kg: 24, power: 2.2, barXp: 300, reward: {gold: 5000, tickets: 5, chest: 1, bonus: {fish: 2}}}},
              {id: 'river',    name: 'Willow river',  says: 'The current carries your line and your boat', unlock: {level: 15}, current: [-7, 0],
                boss: {name: 'The River King', fish: 'barbel', kg: 30, power: 2.5, barXp: 900, reward: {gold: 15000, tickets: 8, chest: 1, bonus: {fish: 2}}},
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
                boss: {name: 'The Pale One', fish: 'crystalEel', kg: 18, power: 2.8, barXp: 1500, reward: {gold: 40000, tickets: 10, chest: 2, bonus: {fish: 2}}},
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
                boss: {name: 'Frostjaw', fish: 'lakeTrout', kg: 45, power: 3.1, barXp: 2500, reward: {gold: 80000, tickets: 12, chest: 2, bonus: {fish: 2}}},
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
              {id: 'marsh', name: 'Misty marsh', says: 'Pools and reeds in the fog', unlock: {level: 42},
                boss: {name: 'The Bog Gar', fish: 'gar', kg: 60, power: 3.4, barXp: 5000, reward: {gold: 150000, tickets: 15, chest: 3, bonus: {fish: 2}}},
                map: {cell: 20, start: [34, 6], mooring: [31, 10], porch: [36, 5],
                      rows: [
                        "....................5.........................3.................",
                        "...........................5...3................................",
                        "...................................SSS.1...........2............",
                        "......................6............SSS...............3..........",
                        "....2.....~~.....~~................SSS.......~~................3",
                        "........~~~~~..~~~~~........................~~~~..............4.",
                        "........~~~~~~~~~~~~.......................~~~~~............4...",
                        ".......~~~~~~~~~~~~~~.....~~~...BB......4.~~~~~~~~~~~~..........",
                        ".6....~~~~~~~~~~~~~~~....~~~~~~~BB~~~....~~~~~~~~~~~~~..........",
                        "......~~~~~~~~~~~~~~~...~~~~~~~~BB~~~...~~~~~~~~~~~~~~1.........",
                        "......~~~~~~~~~~~~~~~~~~~~~~~~~~BB~~~...~~~~~~~~~~~~~~2.........",
                        ".....~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~...~~~~~~~~~~~~~~..........",
                        ".....~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~.~~~~~~~~~~~~~~~..4.......",
                        ".....~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~..........",
                        ".....~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~.......4...",
                        ".....~~~~~~~~~~~~~~~~~~~~~~~~...~~~~~~~~~~~~~~~~~~~~~...........",
                        "..2..~~~~~~~~~~~~~~~~~~~~~~~~...~~~~~~~~~~~~~~~~~~~~............",
                        ".......6.~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~............",
                        "..........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~...~~~~~~.............",
                        "..........~~~~~~~~~.~~~~~~~~~~~~~~~~~~~~~.....~~~~..............",
                        "...........~~~..~~~~~~~~~~~~~~~~~~~~~~~~~......~.........33.....",
                        "......5..........~~~~~~~~~~~~~~~~~~~~~~~~~2.~~~~~.....~~~~......",
                        "..........6......~~~~~~~.~~~~~~~~~~~~~~~~~~~~~~~~....~~~~~......",
                        ".................~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~..~~~~~~......",
                        "........1.......~~~~~~~~~~~~~~~~..~~~~~~~~~~~~~~~~.~~~~~~~~.....",
                        "............6..~~~~~~~~~~~~~~~....~~~~~~~~~~~~~~~~~~~~~~~~~.....",
                        ".6.............~~~~~~~~~~~~~~~~..~~~~~~~~~~~~~~~~~~~~~~~~~~.....",
                        ".2............~~~~~~~~~~~~~~~~~..~~~~~~~~~~~~~~~~~~~~~~~~~~.....",
                        "..............~~~~~~~~~~~~~~~~~.~~~~~~~~~~~~~~~~~~~~~~~~~~......",
                        "..............~~~~~~~...~~~~~~~~~~~~~~~~~...~~~~~~~~~~~~~.......",
                        ".............~~~~~~~~...~~~~~~~~~~~~~~~~~...~~~~~~~~~~~~........",
                        ".............~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~......5..",
                        ".........5...~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~.4........",
                        ".....2.......~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~.3.........",
                        "...4.........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~.......3...",
                        "........4....~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~............",
                        "..............~~~~~~~~~~~~~~..~.~~~~~~~~~~~~~~~~~~~~............",
                        "...........3..~~2..~~~~~~~~..3.......~~~~~~~~~~~~~~.............",
                        "..........4........~~~~~~.....6......~~~~~~~~~~~~~~.............",
                        "4...................~~~~........3...12~~~~~.3.~~~~..............",
                        "....3..........3.....~................~~~~....2.................",
                        "...............4............................5...................",
                        ".......................................................2........",
                        "............................................4..................."],
                      things: [
                        ".......m.ww........a...wm......m.........w..w....rpu..w.......pm",
                        "w.w..w...e.................w...uc...........b........cww..c..a..",
                        ".b................ga............u.........u......e.w....um..p.a.",
                        "..wm...p.....b........w..u......w.......ee........w.c......w....",
                        "......................e.....g...........e.........w...w.....u..g",
                        "..am.......................g............................r...w..w",
                        "................................................p........m.m....",
                        ".............................b.............................w.pu.",
                        ".r.....................................a................u...mm.w",
                        ".w...........................................................w..",
                        ".........................................................w.mg...",
                        "p.e.......................................................u.....",
                        "u.....................................p...............b.w.....r.",
                        "............................................................w.p.",
                        ".........................................................um....u",
                        "...........................................................p..c.",
                        "..........................................................ue....",
                        ".......................................................m........",
                        "......................................................w..u.upuu.",
                        "................................................................",
                        "p.....ww......................................................u.",
                        "c..r...w....................................................r.m.",
                        ".p....c.........................................................",
                        "muw.w....u.m....................................................",
                        "e..p..........................................................m.",
                        ".u.....w.......................b................................",
                        ".....e.e...w.................................................u..",
                        "........g.p..................................................u..",
                        "eb.u..g..e................................................p..uew",
                        "m.....e.....................................................p...",
                        "..m..e....g.....................................................",
                        "...em.....e....................................................w",
                        ".......wmea...................................................w.",
                        ".wb.....bea................................................bem.p",
                        "...ww....rb................................................w...m",
                        "....uw....r.....................................................",
                        "..m..m...w.............................................b......u.",
                        "....................................g.................w..p......",
                        "w.u...wm...m.................................................g..",
                        ".m.c.......u...........................................p...uc...",
                        "....e....w......r..........e.....u......................w.u.uc.g",
                        "....w.....rr.m...u.......pb...r.w..p......g............m.....mw.",
                        "...uc.w..mb................wuue...u..b..........m..w..g.we..we.g",
                        "c..........u..gw..w...............w...m.....u.......um..m......w"]}},
              {id: 'sunken', name: 'Sunken quarry', says: 'An old quarry, flooded deep and cold', unlock: {level: 55},
                boss: {name: 'Granite Grandfather', fish: 'ghostCarp', kg: 70, power: 3.7, barXp: 9000, reward: {gold: 300000, tickets: 20, chest: 3, bonus: {fish: 3}}},
                map: {cell: 20, start: [25, 7], mooring: [21, 14], porch: [27, 7],
                      rows: [
                        ".........3..............................................",
                        "...............4................35......................",
                        "........................................................",
                        ".4........................SSS...........................",
                        "..........................SSS...........................",
                        "...........5..............SSS...........................",
                        ".....................1......1.........6.................",
                        "......................5..............6.....3.4..........",
                        "..............................24........................",
                        "...1..................BB..........2.....................",
                        "......................BB................................",
                        "......................BB..................2.............",
                        "..5..........~~~~~~~~~BB~~~~~~~~~~~~~~~~~~~~~~~~........",
                        "............2~~~~~~~~~BB~~~~~~~~~~~~~~~~~~~~~~~~......4.",
                        "...........4.~~~~~~~~~BB~~~~~~~~~~~~~~~~~~~~~~~~..5.....",
                        ".............~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........",
                        ".............~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~.~~~~~~~~~~~..4...1.",
                        ".6......~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........",
                        "........~~~~~~~~~~~~~~~~..~~~~~~~~~~~~~~~~~~~~~~........",
                        "........~~~~~~~~~~~~~~~~..~~~~~~~~~~~~~~~~~~~~~~........",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~......4.",
                        "..1.....~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~...............",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~...............",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~...............",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~..6............",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~.12............",
                        "........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~...............",
                        "..........................6.............................",
                        "........................................................",
                        "............................3...........................",
                        ".........................2..............................",
                        "....................................5..................."],
                      things: [
                        "y................mr.....r..m...y..rr.r........ry...y.y.r",
                        "m..r.a.uym.bb......................y.....ay.m...m..mp...",
                        ".c...r.gmr.y...................p.y..ryr.....r....m..y...",
                        "r..cm..y.....mm....am.ac..........m...rm.yr....y....ym..",
                        ".............uyb....m............r...y.rmy....r.......cm",
                        "a...rm..rg...y.y.....r...............m...b......r.r....c",
                        ".m..m.........r.u...m...............r.mrr...r..y......pm",
                        "g.y.r.........r....y................mb.m..y.r.......rr..",
                        ".ga...........r.r.............m.......mm...c.....r......",
                        ".r....r....mm......c..........y.y.a....r..y....y...yy...",
                        "..m...r.............................................r.m.",
                        "..................................................m...r.",
                        "..m...r.rr......................................a..y.y..",
                        "...y.............................................bm....r",
                        "p....r.r..m..........................................y..",
                        "r.m.u..p..........................................yr...m",
                        ".....m............................................c.rm..",
                        ".....r............................................ymr...",
                        ".r................................................y.m...",
                        ".................................................ab.....",
                        ".rp...............................................a.y.r.",
                        "..................................................y....r",
                        ".r.y..................................................mc",
                        "........................................................",
                        "..m..m.a..............................................rm",
                        ".r.y...................................................y",
                        ".....r.............................................m....",
                        ".....yb.............................................r...",
                        ".u.r.m.............................................y....",
                        "y.r...............................................m..ry.",
                        "....y............................................g.mb...",
                        ".r...r............................................c....y",
                        ".pr...............................................m.....",
                        ".ym.....................................................",
                        ".c.................................................m....",
                        "..m...........................................y..u......",
                        "y..r.c.......................................y..........",
                        "..r.m.......................................ap....r.....",
                        "............................................y..m..r.....",
                        "m...y...............b...........b............c..m.......",
                        "r.r...................g..p....g.............rm..y.y....r",
                        "...u........r......m...cy..r.r......c.y..y...m.....mr...",
                        "....r...y.r.c.rm...yr.mm.cm............m..........r...u.",
                        ".................r.cm....c....y...............u......m.."]}},
              {id: 'bay', name: 'Storm bay', says: 'The sea: big fish and rough water', unlock: {level: 70}, current: [3, 0],
                boss: {name: 'The Leviathan', fish: 'halibut', kg: 300, power: 4.1, barXp: 16000, reward: {gold: 1000000, tickets: 30, chest: 5, bonus: {fish: 5}}},
                map: {cell: 20, start: [39, 10], mooring: [36, 16], porch: [41, 10],
                      rows: [
                        "~~~~~~.........................4.......5..........................2...",
                        "~~~~~~~..................4...1.............................2..........",
                        "~~~~~~~~..................2...........................................",
                        "~~~~~~~~~.....5.....................6..................5.....5........",
                        "~~~~~~~~~..................3...........1..............................",
                        "~~~~~~~~~............................................2...........3....",
                        "~~~~~~~~~...............................SSS...........................",
                        "~~~~~~~~~..............5................SSS.1.........................",
                        "~~~~~~~~~....4.........2................SSS...4.......................",
                        "~~~~~~~~.......4......................................................",
                        "~~~~~~~.....................3.........................................",
                        "~~~~~~...........................~.2.BB.............................2.",
                        "~~~~~..........................~~~...BB......................6...3....",
                        "~~~~...........................~~~~~~BB...........1...................",
                        "~~~~..........................~~~~~~~BB~............5.................",
                        "~~~~...............5.........~~~~~~~~BB~~~.....~~~~~~.................",
                        "~~~~........................~~~~~~~~~BB~~~~~~~~~~~~~~~................",
                        "~~~~..............5.........~~~~~~~~~~~~~~~~~~~~~~~~~~~...............",
                        "~~~~.......................~~~~~~~~~~~~~~~~~~~~~~~~~~~~~..........3...",
                        "~~~~~......................~~~~~~~~~~~~~~~~~~~~~~~~~~~~~........3..4..",
                        "~~~~~~.................3..~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~..........4..",
                        "~~~~~~~....~~............~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~.....4......",
                        "~~~~~~~.~~~~~~~..........~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~............",
                        "~~~~~~~~~~~~~~~~~4......~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~..........~",
                        "~~~~~~~~~~~~~~~~~~~...~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~5......1~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~......~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~....~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
                        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~"],
                      things: [
                        "...............u..............y.u...y.............r........y..u.....op",
                        "..............y.o....o.......o..p...c........ccp...u......a...c...c...",
                        ".................o.yy.yc........u.uc..c...............po..o...oy......",
                        "...........yu.....u.......p..g............yp.y.u..y....o..........c...",
                        "...............yoo....u......u...................u...o...o.y.yo..o....",
                        "...............c..uy....o.y.g................c.....u.c.u..y....uoy....",
                        "...............yog.....g...y..uo.....y.......y...a........o.ou...o.y..",
                        ".............o........o...yu..u.u....o........o.....y...c......g....y.",
                        "............u...............u..u.................yr...ro.....u..g..y..",
                        "........a........u..p......yy.o.................o.o...y....a..........",
                        "...........po.........o.r.......................y.o.g.........y...u..o",
                        "................yr.......uop.................r.y...a.ur..y.y......o...",
                        ".............y...o.oy..au.......................o.......y........u..go",
                        "...........p.....b.....y....................u......a.........r..y..c..",
                        ".....b.o.....u.b.............................p............yu....y.oou.",
                        ".......u..o....y.......c..................................y.o.......u.",
                        "......y............y.u.y...................................u....u..bo.",
                        "........y.ou......yo.......................................y.........g",
                        "............y.y..ou..u.......................................y..y.....",
                        "...............p........................................p...u..o.y....",
                        "..................c..u........................................o..y..og",
                        "...............................................................u.y....",
                        ".................................................................o....",
                        "................................................................c.....",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................",
                        "......................................................................"]}},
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
            // Skipping stones: lying (how many lie about at once), every (seconds for another to turn up), carry (how many
            // you can hold), reach (how close to walk to pick one up); swing (power swings a second); sweet: the gold
            // band of the power; speed [soft, hard] (units a second); keep [worst, best]: × speed kept at each skip;
            // minSpeed: slower than this it sinks; gravity, drag; perMetre: units to a metre; camBack: × the camera's
            // distance while it follows the stone; xp: fishing XP for a throw (× skips + 1).
            stones: {lying: 6, every: 40, carry: 5, reach: 9, swing: 0.7, sweet: [0.74, 0.96], speed: [60, 190], keep: [0.62, 0.86], minSpeed: 30,
                     gravity: 70, drag: 0.25, perMetre: 10, camBack: 0.55, xp: 2,
                     // orbit: the camera circling the stone in the air: speed (turns a second, in radians), ease (seconds
                     // to get up to speed), pull (× its distance once it's been circling a while)
                     // height: how high over the water the camera skims (units), pitch: how far it looks down (radians)
                     orbit: {speed: 0.55, ease: 1.2, pull: 1.35, height: 9, pitch: 0.08}},
            // Messages in bottles: chance (a hooked bottle holds a message instead of tickets), far (it's out in open
            // water: only with a boat), reach (how close a cast must land), see (how close you must be to see the
            // shimmer), days (it's gone after that), and the treasure: gold, tickets, chests, xp.
            messages: {chance: 0.45, far: 0.4, reach: 18, see: 90, days: 2, gold: [1500, 6000], tickets: [3, 6], chests: 1, xp: 120},
            // The bench: reach (how close for Sit), every (seconds) for xp fishing XP while sitting; after restAfter
            // seconds you're rested for rested seconds: bites take × bite as long.
            bench: {reach: 16, every: 5, xp: 3, restAfter: 20, rested: 120, bite: 0.8},
            // Emotes (the button by Orders on the fishing screen): a bubble with the emoji over you for seconds.
            emotes: {seconds: 1.6, list: [{id: 'happy', name: 'Happy', emoji: '😄'}, {id: 'sad', name: 'Sad', emoji: '😢'},
                                          {id: 'angry', name: 'Angry', emoji: '😠'}, {id: 'sus', name: 'Suspicious', emoji: '🤨'}]},
            // ---- Rare looks of every fish (your own catches only; not trophies or bosses): chance (one catch in
            // so many), tickets (fish tickets for one). shiny: recoloured (hue: its colours turned this many degrees
            // round the colour wheel, sat: × how colourful); sparkle: sparkling (the game's sparkles on it).
            variants: {shiny:   {name: 'Shiny',     chance: 1 / 600,  tickets: 5,  hue: 55, sat: 1.25},
                       sparkle: {name: 'Sparkling', chance: 1 / 2500, tickets: 15}},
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
    // Gel from the Ranch's slime pen (CFG.slimePen; made: never at the shop).
    {item: 'slimeGel',   bite: 0.6, rare: 1.5, big: 1,   made: true, says: 'sticky: bites sooner, a few more rare fish'},
  ],

  // ---- Cooking ----
  // Like smelting: each recipe takes "cost" of its input and "seconds" to cook; up to cookSlots at once.
  // Raw meat has no source yet (Hunting will bring it).
  cookSlots: 3,
  // Cooking needs a fire: each fuel item (an Oak log) burns for secondsEach while something is cooking.
  // With the fire out, cooking pauses until more logs are added.
  cookFuel: {item: 'oakLog', secondsEach: 60},
  charcoalFuel: {item: 'charcoal', secondsEach: 240},   // (charcoal, when you have it, goes on instead: it burns 4× as long)
  // Auto fuel (on Cooking's screen, on at first): the next charcoal or log goes on by itself, but this many of each
  // are always left: leave = the amounts to choose from, start = which one it starts at.
  cookAuto: {leave: [0, 20, 100, 500], start: 1},
  cooking: [
    {id:'cookedFish', name:'Cooked fish', input:'fish', cost:1, seconds:10, value:35, xp:5, colors:['#5a2e12', '#b8743a', '#e6b37a']},
    {id:'cookedMeat', name:'Cooked meat', input:'meat', cost:1, seconds:15, value:50, xp:8, colors:['#4a2410', '#9a5527', '#d08a4f']},
    {id:'omelette',   name:'Omelette',    input:'egg',  cost:2, seconds:12, value:90, xp:10, colors:['#a07010', '#f2c84a', '#fff0a0']},   // (eggs from the Ranch)
    // From the Farm and its pens: several things each. They heal more (CFG.boss.heal); "fed": in the raid's supply
    // chest, eating one leaves every crew Well fed (CFG.raid.fed) for that many seconds.
    {id:'bread',        name:'Bread',            inputs:{wheat: 3},                                seconds:15, value:40,  xp:8,  colors:['#7a4a14', '#c88a3a', '#f0c070']},
    {id:'cheese',       name:'Cheese',           inputs:{milk: 2},                                 seconds:20, value:120, xp:12, colors:['#a07a10', '#f2d04a', '#fff0a0']},
    {id:'veggieStew',   name:'Veggie stew',      inputs:{carrot: 1, potato: 1, onion: 1},          seconds:20, value:110, xp:14, colors:['#7a3a10', '#d0702a', '#f0a860']},
    {id:'berriesCream', name:'Berries and cream', inputs:{strawberry: 3, cream: 1},                seconds:15, value:260, xp:16, colors:['#8a0a24', '#ff4a6e', '#fff8f0']},
    {id:'pumpkinPie',   name:'Pumpkin pie',      inputs:{pumpkin: 1, wheat: 2, egg: 1},            seconds:30, value:220, xp:20, colors:['#9a4e0a', '#ff9a1f', '#f0c070']},
    {id:'applePie',     name:'Apple pie',        inputs:{apple: 2, wheat: 2, egg: 1},              seconds:30, value:240, xp:20, colors:['#7a1010', '#d42d2d', '#f0c070']},
    {id:'breakfast',    name:'Farmhouse breakfast', inputs:{egg: 2, milk: 1, potato: 1, bread: 1}, seconds:30, value:320, xp:25, fed:300, colors:['#7a4a14', '#f2c84a', '#fff0a0']},
    {id:'prizePie',     name:'Prize pie',        inputs:{pumpkinPrime: 1, wheatPrime: 2, goldenEgg: 1}, seconds:45, value:1500, xp:60, fed:900, colors:['#8a5a00', '#e8a820', '#ffe080']},
    {id:'honeyCake',    name:'Honey cake',       inputs:{flour: 2, honey: 1, egg: 1},              seconds:30, value:260, xp:22, colors:['#8a5a14', '#e8a030', '#fff0a0']},
    {id:'trufflePasta', name:'Truffle pasta',    inputs:{flour: 3, truffle: 1, cheese: 1},         seconds:40, value:620, xp:35, fed:450, colors:['#6a4a2a', '#f0d890', '#5a4238']},
    // Smoked fish: made in the lake's Smokery (CFG.fishing.shore.smokery), not at Cooking (smoked: true).
    {id:'smokedFish', name:'Smoked fish', smoked:true, value:60, colors:['#3a1a0a', '#9a4a1a', '#e0a050']},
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
    // The later waters (see fishing.waters): Misty marsh, Sunken quarry, Storm bay.
    {id:'bowfin',     name:'Bowfin',      value:160, xp:48, level:40, weight:30, kg:[1, 6],     pull:1.5, depth:[0.3, 1],   likes:['reeds', 'deep'], oil:true, fight:'diver', waters:['marsh'], colors:['#2a3a1a', '#6a7a3a', '#c0c880']},
    {id:'gar',        name:'Longnose gar', value:220, xp:58, level:44, weight:22, kg:[2, 12],   pull:1.7, depth:[0, 0.6],   likes:['reeds', 'shallows'], fight:'jumper', waters:['marsh'], colors:['#3a3a22', '#8a8a4a', '#e0d8a0']},
    {id:'swampEel',   name:'Swamp eel',   value:260, xp:62, level:47, weight:16, kg:[0.5, 5],   pull:1.7, depth:[0.6, 1],   likes:['deep', 'bridge'], oil:true, fight:'diver', time:'night', waters:['marsh'], colors:['#1a221a', '#3a4a2a', '#8a9a5a']},
    {id:'bogLantern', name:'Bog lantern', value:900, xp:120, level:49, weight:4, kg:[0.3, 2],   pull:1.4, depth:[0.4, 1],   likes:['reeds'], fight:'darter', time:'night', waters:['marsh'], colors:['#1a3a2a', '#6ae08a', '#e0ffb0'], rare:true},
    {id:'stoneLoach', name:'Stone loach', value:240, xp:60, level:53, weight:30, kg:[0.2, 1.5], pull:1.3, depth:[0, 0.5],   likes:['shallows', 'drop'], fight:'darter', waters:['sunken'], colors:['#3a3a3a', '#8a8a82', '#d0d0c8']},
    {id:'quarryBass', name:'Quarry bass', value:300, xp:70, level:56, weight:22, kg:[1, 9],     pull:1.7, depth:[0.4, 1],   likes:['drop', 'deep'], fight:'heavy', waters:['sunken'], colors:['#22302a', '#4a6a5a', '#a0c0b0']},
    {id:'ghostCarp',  name:'Ghost carp',  value:380, xp:80, level:60, weight:14, kg:[3, 22],    pull:1.9, depth:[0.6, 1],   likes:['deep', 'open'], oil:true, fight:'diver', waters:['sunken'], colors:['#6a6a72', '#c8c8d0', '#ffffff']},
    {id:'marbleTrout', name:'Marble trout', value:1400, xp:160, level:63, weight:4, kg:[1, 10],  pull:1.8, depth:[0.2, 0.8], likes:['drop'], fight:'jumper', waters:['sunken'], colors:['#4a4a4a', '#b0aca4', '#f0ece4'], rare:true},
    {id:'mackerel',   name:'Mackerel',    value:350, xp:85, level:68, weight:35, kg:[0.3, 2],   pull:1.5, depth:[0, 0.5],   likes:['open', 'shallows'], oil:true, fight:'darter', waters:['bay'], colors:['#1a2a4a', '#3a7ab0', '#c0e0f0']},
    {id:'seaBass',    name:'Sea bass',    value:520, xp:105, level:73, weight:22, kg:[1, 10],   pull:1.8, depth:[0.3, 0.9], likes:['drop', 'bridge'], fight:'jumper', waters:['bay'], colors:['#2a3a4a', '#7a8a9a', '#d8e0e8']},
    {id:'halibut',    name:'Halibut',     value:750, xp:130, level:79, weight:12, kg:[5, 60],   pull:2,   depth:[0.7, 1],   likes:['deep'], oil:true, fight:'heavy', waters:['bay'], colors:['#3a2a1a', '#7a6040', '#d8c8a0']},
    {id:'swordfish',  name:'Swordfish',   value:3000, xp:260, level:86, weight:3, kg:[40, 300], pull:2,   depth:[0.4, 1],   likes:['open', 'deep'], oil:true, fight:'jumper', waters:['bay'], colors:['#1a1a3a', '#4a5a9a', '#c0c8f0'], rare:true},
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
    {id:'cookBowfin',     gives:'cookedFish', input:'bowfin',     cost:1, seconds:18, xp:16},
    {id:'cookGar',        gives:'cookedFish', input:'gar',        cost:1, seconds:20, xp:18},
    {id:'cookLoach',      gives:'cookedFish', input:'stoneLoach', cost:1, seconds:18, xp:18},
    {id:'cookBass',       gives:'cookedFish', input:'quarryBass', cost:1, seconds:22, xp:22},
    {id:'cookMackerel',   gives:'cookedFish', input:'mackerel',   cost:1, seconds:20, xp:24},
    {id:'cookSeaBass',    gives:'cookedFish', input:'seaBass',    cost:1, seconds:24, xp:28},
    {id:'cookHalibut',    gives:'cookedFish', input:'halibut',    cost:1, seconds:28, xp:32},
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
});
