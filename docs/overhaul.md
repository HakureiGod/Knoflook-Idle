# The overhaul: same game, tidier code

Knoflook Idle grew one feature at a time. This plan rebuilds how the code hangs together without changing the game:
same sprites, same numbers, same play, and every old save keeps loading. Each step is its own commit, the game stays
playable after every one, and `node tests/save-loading.js` plus `node tests/areas.js` (every area opened and run)
must pass before the next step starts.

What stays: plain JavaScript with no framework, one HTML file for the phone, `data.html` with all the pictures, all
numbers in the settings, the plain-language comments.

## Steps

1. **Modules.** Every file in `src/js/` says what it uses from other files (`import {…} from './01-basics.js'`) and
   what it offers (`export`). `build.py` still joins them into one script in file-name order (it drops the
   `import` lines and the `export` words), so nothing changes when the game runs. `tools/modules.js --check`
   (run by the tests) fails when a file uses something it didn't import, and `--fix` writes the import lines.
   The few things other files used to overwrite (`S`, the inventory's picking state) get a setter instead.
2. **One template for every area.** `AREAS` (`01c-areas.js`): each play area registers itself with the same parts:
   `step(dt)` every frame, `away(seconds)` for time away, and its name. The game loop and the away catch-up run
   through the list instead of naming each area, so a new area is one `AREAS.add({...})`.
3. **One world clock.** `WORLD` (`01d-world.js`) owns the time of day, the weather and the season for the whole game.
   It runs every frame from the game loop. The forest and the lake read it (the forest used to own it and the lake
   borrowed it, which also made the clock run twice as fast while fishing). The hunting grounds and the quarry get
   its light and weather with the shared 3D view (step 6).
4. **Saves with a version number.** `S.saveVersion` and a numbered list of upgrades (`SAVES.upgrades` in
   `01e-saves.js`). Loading runs only the upgrades a save hasn't had yet, in order. The fixes that used to sit
   loose in `load()` and at start-up become the first entries. Settings get Export save and Import save.
5. **Shared drops and bonuses.** One drop table (`CFG.drops`) says where bombs and fish tickets turn up (chests,
   slimes, Dungeon floors, nests, traps, orders) instead of each source wiring each item. Lasting bonuses already
   add up in one place (`BONUS`); its sources become a list that a new system joins with one line.
6. **Shared 3D view.** `VIEW3D` (`12r0-view3d.js`): the camera's projection both ways, the tiled ground fading into
   haze, the upright pictures drawn back to front, the world's light, and the weather (rain, snow, leaves, fog). The
   hunting grounds and the quarry (which were near copies) use all of it, so they now get night and weather too
   (how dark: `CFG.view3d.light`). The forest uses its weather. The lake (hills, water) and the Dungeon room (blocks)
   keep their own drawing, which does more than this.
7. **Settings by area and a window kit.** `00-settings.js` keeps the general settings; each area's are in
   `00a-settings-<area>.js` (dungeon, fishing, forest, surface, workers, workshop), still one `CFG` (checked key by key
   to be the same). Buy-style buttons come from `UI.buy(...)` (`07a-ui-kit.js`) instead of being written out each time.

All seven steps are done (December 2026).

## Working alongside other branches

- Worker traits (steps 2 and 3) and the Farm/Ranch work are built on other branches. Steps 1 to 5 only add lines at
  the top of files, add `export` in front of declarations, and move small pieces, so those branches merge with
  small conflicts. After merging any branch: run `node tools/modules.js --fix` to bring the import lines up to date.
- Step 7 moves most of `00-settings.js`, so it goes last, after those branches have landed.

## Game design choices (not part of the steps above)

These change how the game plays, so they wait for the developer's say: fewer currencies, one Crew screen for every
area, a clearer unlock path on the Surface tab.
