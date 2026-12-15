import {CFG, SPRITES} from './00-settings.js';
import {$, S, dayNumber, esc, fmt, gain, onNextFrame, owned, randomInt, save, seededRng, tally} from './01-basics.js';
import {ERRLOG} from './01c-areas.js';
import {WORLD} from './01d-world.js';
import {M, buzz} from './02-mine.js';
import {drawCounters} from './04-movement.js';
import {renderInventory, screenBody} from './06-upgrades-inventory-shop.js';
import {SCREEN, WIN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {FOREST, groundTile} from './08-forest.js';
import {PONDGL} from './08c5-pond-gl.js';
import {FWORLD, fwArt} from './08d-forest-world.js';
import {PLACES, ROD, upgradeList} from './09-pond-tools-equipment.js';
import {clock, iconSize, itemOf, pixelIcon, popUp} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {SPARKLE} from './12-chests.js';
import {JOBCREW} from './12a3-job-workers.js';
import {BOOSTS} from './12c-boosts.js';
import {FINDS} from './12e-finds-places.js';
import {BONUS} from './12h-bonus.js';
import {INBOX} from './12i-inbox.js';
import {DGROOM} from './12l-dungeon-room.js';
import {RAID} from './12q-raid.js';
import {BLOB3D} from './12r-lowpoly-blob.js';
import {BOAT3D} from './12r2-lowpoly-boat.js';
import {BENCH3D, SHOP3D} from './12r3-lowpoly-shop.js';
import {SHORE} from './12s2-shore.js';
import {FISHBOSS} from './12s3-fish-bosses.js';
import {LAKE} from './12x-lake.js';
import {OFFLINE, SKILLS} from './13-skills-offline.js';
import {SHEET} from './14-ui-loop.js';
// ===== THE POND (Fishing): A 3D LAKE =====
// You fish from the shore or your own boat, seen from behind (you're the low-poly blob). The lake lies sunk into the ground (your water tiles, with your pit wall
// down its sides), trees all round. How far out a fish swims is what its "depth" used to be.
// The boat glides: push the stick (bottom left) up to row (it eases up to speed and keeps a steady pace), down to
// go back (the way the camera looks: you turn to face it), let go to drift to a stop; drag on the lake to turn the
// camera round you. Tap to cast (as far as your rod reaches toward where you tapped). Hold a spot
// on the water to row there by yourself (a buoy marks it). A wake spreads from the bow, the oars splash. Fish shadows show near the boat; further out, rings and leaps give them away (Polarised glasses see
// further, a Fish finder shows them on a sonar screen). In winter you walk out on the ice instead.
// A fish swims over, nibbles, then bites: tap then to hook it (right away: a perfect hook). Then hold to reel it
// in, letting go when the line gets tense. Each kind fights its own way (CFG.fishing.fights) and warns you first.
// Also here: trophy fish, the forest's day, night, weather and seasons (winter: ice fishing), medals and a weekly
// contest in the fish log, bait and lures, boats with jobs, and the aquarium (a Base part).
// Saved: S.fishLog {kind: {n, kg}, odd: {item: n}}, S.bait, S.lure, S.fishTrophies {name: kg}, S.fishContest,
// S.boatJobs [job per boat]. The trophies' shadows, the net, the bobber and the medals are drawn placeholders.

export const POND = {
  canvas: $('pondCanvas'),
  fish: [],            // {x, d (how far out), vx, vd, kind, band: [near, far], target, shake, trophy}
  respawn: [],         // seconds until each caught fish is replaced
  boats: [],           // {x, d, tx, td, look, face, state, t, hook: {x, d}, fish, k (its number)}
  line: null,          // your cast: {x, d, state: 'fly' | 'wait' | 'come' | 'nibble' | 'bite' | 'reel' | 'land', t, fish, ...}
  held: false,         // is your finger down (reeling)?
  me: null,            // you: {x, d (how far out), heading (0: facing the far shore), walk}
  rowTo: null, turnTo: null, steer: null, yaw: 0, shake: 0, cam: null, leaps: [], wake: [],
  ripples: [], splashes: [], hits: [], spots: [], spotT: 8,   // (spots: bubbles, birds, baitfish on the water)
  pics: {},
  w: 0, h: 0, L: null,

  P: () => CFG.fishing,
  open(){ return !$('pond').hidden; },
  show(){
    SCREEN.close(); WIN.closeBig($('settingsScreen'), true);
    if(SHEET.phone.matches) SHEET.setOpen(false);
    FOREST.hide(); for(const p of PLACES) p.hide();
    $('pond').hidden = false;
    const tm = this.testMap() + '|' + this.waterId();   // (a new test map from the map maker, back to the normal one, or another water: start over on it)
    if(tm !== this._mapKey){ this._mapKey = tm; this._mapCfg = this._map = this.scenery = null; if(this.me){ this.arrive(); this.fish = []; this.respawn = []; this.route = this.rowTo = null; } }
    document.fonts?.load('11px BiggerNumbers'); if(this.behind) this.setView();   // (the font for names and pop-up words: it loads when first asked for)
    upgradeList();
    this.resize();
    this.hint(this.mapCfg().testing ? 'Testing your map from the map maker' : this.mapCfg().mine ? 'Your map from the map maker (in this browser)' : undefined);
    this.drawButtons();
  },
  hide(){ $('pond').hidden = true; if(this.line?.fish) this.line.fish.target = null; this.line = null; this.held = false; this.rowTo = null; this.steer = null; this.stick = 0; this.press0 = null; $('pondCard').hidden = true; upgradeList(); },

  // The canvas at art-pixel size (the CSS makes each one M.px big), and the camera fitted to it: the miner low
  // on the screen, the far shore near the top.
  resize(){
    const stage = document.querySelector('.stage'), px = M.px;
    if(stage.clientWidth / px < 48 || stage.clientHeight / px < 96) return;   // not showing yet
    this.w = Math.floor(stage.clientWidth / px); this.h = Math.floor(stage.clientHeight / px);
    const c = this.canvas; c.width = this.w; c.height = this.h;
    c.style.width = this.w * px + 'px'; c.style.height = this.h * px + 'px'; c.style.imageRendering = 'pixelated';
    this.g = c.getContext('2d'); this.img = this.g.createImageData(this.w, this.h);
    this.layout();
    if(!this.fish.length && !this.respawn.length){ const P = this.P(), n = Math.round((P.min + randomInt(P.max - P.min + 1)) * Math.max(1, Math.min(4, this.map().water.length / (P.lakeSize || 350)))); for(let i = 0; i < n; i++) this.fish.push(this.newFish()); }
    for(const f of this.fish){ f.band = this.band(f.kind); this.keepIn(f); }
  },
  layout(){
    const P = this.P(), A = P.lake, pad = SHEET.phone.matches ? 14 : 0, W = this.w, H = this.h;
    this.L = {...A, pad, fog: A.fog + SHORE.fog()};   // (the Shore's lighthouse: the haze further off)
    // The camera: wide enough that nearHalf art pixels either side of you fit across the screen at your feet, tilted
    // so your feet are about 80% of the way down. (Above the far shore: the sky.)
    const eye = A.camEye, back = A.camBack, f = Math.max(120, (W / 2) * back / A.nearHalf);
    const yOf = pitch => { const sp = Math.sin(pitch), cp = Math.cos(pitch), yc = -eye * cp + back * sp, zc = eye * sp + back * cp; return H / 2 - yc * f / zc; };
    let lo = 0.02, hi = 1.3;
    for(let n = 0; n < 30; n++){ const m = (lo + hi) / 2; if(yOf(m) < (H - pad - 24) * 0.8) hi = m; else lo = m; }   // (tilting down moves things up the screen)
    this.behind = {f, pitch: lo, eye, back};
    if(!this.me) this.arrive();
    this.setView(); this.scenery = null;
  },
  // Arriving at the lake: on foot by the shop, facing the water; your boat (if you have one) at its mooring.
  // A marker's place (start, mooring, porch), moved to the nearest square you can be on if a map put it somewhere
  // else (a door drawn on a shop square, a boat on the bank): on land (grass, bridge) or on the water.
  spot(k, kind){
    const [c0, r0] = this.mapCfg()[k], M = this.map(), ok = (c, r) => { const t = c >= 0 && r >= 0 && c < M.cols && r < M.rows ? M.grid[r * M.cols + c] : 0; return kind === 'water' ? t === 2 : this.isLand(t) && !M.block[r * M.cols + c]; };
    const c1 = Math.floor(c0), r1 = Math.floor(r0); if(ok(c1, r1)) return this.center(c0, r0);
    for(let rad = 1; rad < 12; rad++){ let best = null, e = 1e9;
      for(let r = r1 - rad; r <= r1 + rad; r++) for(let c = c1 - rad; c <= c1 + rad; c++) if(ok(c, r)){ const k2 = Math.hypot(c - c1, r - r1); if(k2 < e){ e = k2; best = [c, r]; } }
      if(best) return this.center(...best); }
    return this.center(c0, r0);
  },
  arrive(){
    const s = this.spot('start', 'land');
    this.me = {...s, heading: -Math.PI / 2, walk: 0, v: 0, w: 0, stroke: 0, mode: 'land'};
    this.moor = {...this.spot('mooring', 'water'), heading: -Math.PI / 2};
    this.cam = null; this.yaw = this.me.heading;
  },
  hasBoat(){ return !!S.fishBoat; },
  // How far in the showcase camera is: 0 (as normal) to 1 (close up), easing in and out.
  zoom(){ const s = this.showcase; if(!s) return 0; const Sc = this.P().showcase, e = u => u * u * (3 - 2 * u);
    return s.t < Sc.zoomIn ? e(s.t / Sc.zoomIn) : s.t > Sc.seconds - Sc.zoomOut ? e(Math.max(0, (Sc.seconds - s.t) / Sc.zoomOut)) : 1; },
  // The camera: from behind (you see yourself: the low-poly blob).
  setView(){ const v = this.behind; if(!v) return; this.camF = v.f; this.camPitch = v.pitch; this.camEye = v.eye; this.camBack = v.back; this.cam = null; },
  // How far you see fish under the water, and how fast you row (walk, on the ice).
  see(){ const A = this.P().lake; return (A.see + owned('glasses') * A.seePer + SHORE.see()) * 1.5; },   // (from behind: × 1.5)
  speed(){ const A = this.P().lake; return this.me?.mode === 'boat' ? A.row * (1 + 0.6 * owned('fastBoat')) : this.winter() ? A.walk : this.P().landWalk; },
  // ---- The map (CFG.fishing.map): water, grass, the bridge, the shop; thick forest all round ----
  // World x runs along the map's columns, d up its rows (the top row is furthest); one cell is "cell" art pixels.
  // Cell codes: 0 outside (forest), 1 grass, 2 water, 3 bridge, 4 shop.
  // The map: CFG.fishing.map, or a map being tested from the map maker (mapmaker.html saves it in this browser).
  // (a test map lives only in the tab the map maker opened the game in, until that tab is closed; an older one
  // that was kept in the browser for good is cleared, so the game always opens on its own map)
  // (or the map you chose with the map maker's "Apply to the game: in this browser": kept until you switch back)
  // ---- Waters (CFG.fishing.waters): the lake, and others to travel to from the fish log. S.fishWater ----
  waters(){ return this.P().waters; },
  waterOpen(w){ const U = w.unlock; if(!FISHBOSS.gateOpen(w)) return false; if(!U) return true; return SKILLS.level('fishing') >= (U.level || 0) && (!U.depth || (S.fishDeepest || 0) >= U.depth); },   // (and the water before it: its boss fish landed)
  // The water you're at (the lake when away, or while working out what the boats catch).
  waterId(){ const w = this.waters().find(x => x.id === S.fishWater); return w && this.waterOpen(w) ? w.id : 'lake'; },
  water_(){ return this.waters().find(x => x.id === this.waterId()) || this.waters()[0]; },
  inWater(k){ return (k.waters || ['lake']).includes(this.waterId()); },
  // A fish that can't go on its way: try a few other ways (ones that keep it in the water and no further out of its
  // band); none? Then whichever way gets it into water best, for a moment ignoring its band (calm), so it swims
  // clear instead of flipping back and forth where it is.
  unblock(f, step){
    const sp = Math.max(this.P().speed * 0.5, Math.hypot(f.vx, f.vd)), off = this.bandOff(f);
    for(let t = 0; t < 8; t++){ const a = Math.random() * Math.PI * 2, vx = Math.cos(a) * sp, vd = Math.sin(a) * sp * 0.6, look = Math.max(4, step * 6);
      if(this.isWater(f.x + vx / sp * look, f.d + vd / sp * look) && this.bandOff(f, f.x + vx * step, f.d + vd * step) <= off + 0.01){ f.vx = vx; f.vd = vd; return; } }
    let best = null, e = Infinity;
    for(let k = 0; k < 8; k++){ const a = k / 8 * Math.PI * 2, x = f.x + Math.cos(a) * 12, d = f.d + Math.sin(a) * 12; if(!this.isWater(x, d)) continue; const o = this.bandOff(f, x, d); if(o < e){ e = o; best = a; } }
    if(best != null){ f.vx = Math.cos(best) * sp; f.vd = Math.sin(best) * sp; f.calm = 0.8; } else { f.vx = Math.sign(f.vx || 1) * 0.001; f.vd = 0; f.calm = 0.5; }   // (boxed in: it waits, facing the same way)
  },
  // Off to another water: a fresh start there (its map, its fish, its own boats; the last water's boats stop).
  travel(id){
    this.ev = null;   // (a water event stays where it was)
    const w = this.waters().find(x => x.id === id); if(!w || !this.waterOpen(w) || id === this.waterId()) return;
    if(this.line?.fish) this.line.fish.target = null;
    S.fishWater = id; this._mapKey = null; this._mapCfg = this._map = this.scenery = null;
    for(const b of this.boats) this.scare(b.fish);
    Object.assign(this, {boats: [], awayLeft: [], line: null, held: false, fish: [], respawn: [], rowTo: null, route: null, steer: null, bottle: null, tspot: null, spots: [], spotT: 8, holes: [], pressed: [], trophyT: null, showcase: null});
    this.me = null; SCREEN.close(); this.layout(); this.resize(); this.hint(w.says); this.drawButtons(); save();
  },
  testMap(){ try { localStorage.removeItem('knoflook-fishmap'); return sessionStorage.getItem('knoflook-fishmap') || (localStorage.getItem('knoflook-fishmap-mine') ? 'mine:' + localStorage.getItem('knoflook-fishmap-mine') : ''); } catch { return ''; } },
  mapCfg(){
    if(this._mapCfg) return this._mapCfg;
    const W0 = this.water_(), base = W0.map || this.P().map; let o = null;
    const tm = W0.map ? '' : this.testMap(), mine = tm.startsWith('mine:');   /* (the map maker's maps are for the lake) */ try { o = JSON.parse((mine ? tm.slice(5) : tm) || 'null'); } catch {}
    const okRows = o && Array.isArray(o.rows) && o.rows.length >= 4 && o.rows.every(s => typeof s === 'string' && s.length === o.rows[0].length && s.length >= 4 && /^[.~BS,1-6]+$/.test(s));
    const inside = p => Array.isArray(p) && p.length === 2 && p[0] >= 0 && p[1] >= 0 && p[0] < o.rows[0].length && p[1] < o.rows.length;
    const okH = h => h == null || Array.isArray(h) && h.length === o.rows.length + 1 && h.every(s => typeof s === 'string' && s.length === o.rows[0].length + 1 && /^[0-9a-z]+$/.test(s));
    const okT = th => th == null || Array.isArray(th) && th.length === o.rows.length && th.every(s => typeof s === 'string' && s.length === o.rows[0].length && /^[.owmyetrcugpab]+$/.test(s));
    return this._mapCfg = okRows && inside(o.start) && inside(o.mooring) && inside(o.porch) && okH(o.heights) && okT(o.things) ? {...base, rows: o.rows, heights: o.heights || null, things: o.things || null, start: o.start, mooring: o.mooring, porch: o.porch, testing: !mine, mine} : base;
  },
  map(){
    if(this._map) return this._map;
    const Mp = this.mapCfg(), rows = Mp.rows.length, cols = Mp.rows[0].length, cell = Mp.cell, code = {'.': 1, '~': 2, B: 3, S: 4, ',': 5, 1: 6, 2: 7, 3: 8, 4: 9, 5: 10, 6: 11};
    const grid = new Uint8Array(cols * rows);
    Mp.rows.forEach((s, r) => [...s].forEach((ch, c) => { grid[r * cols + c] = code[ch] || 1; }));
    const pier = this.waterId() === 'lake' ? SHORE.pierCells(grid, cols, rows, Mp) : [];   // (the Shore's pier: the bridge grown out into the water)
    // How far each water cell is from the nearest land (the bridge and the map's edge count as land).
    // (only the shore counts: land squares, or squares just off the map, next to water; the nearest land is always one)
    const isWater = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && grid[r * cols + c] === 2;
    const land = []; for(let r = -1; r <= rows; r++) for(let c = -1; c <= cols; c++) if(!isWater(c, r) && (isWater(c - 1, r) || isWater(c + 1, r) || isWater(c, r - 1) || isWater(c, r + 1))) land.push([c, r]);
    const dist = new Float32Array(cols * rows), water = []; let max = 0;
    for(let r = 0; r < rows; r++) for(let c = 0; c < cols; c++){ const i = r * cols + c; if(grid[i] !== 2) continue;
      let best = 1e9; for(const [lc, lr] of land) best = Math.min(best, Math.hypot(lc - c, lr - r)); dist[i] = (best - 0.5) * cell; max = Math.max(max, dist[i]); water.push([c, r]); }
    // Hills: a height at every corner of the grid (heights: rows + 1 strings of cols + 1 letters, 0-9 a-z, where '2' is
    // the normal ground and each step is hstep high). A tile's corners are shared with its neighbours, so raising
    // one tilts the tiles round it. The water stays at the water's level. hilly: any corner not at the normal ground.
    const VC = cols + 1, lift = new Float32Array(VC * (rows + 1)), step = Mp.hstep || 4; let hilly = false, top = 0;
    (Mp.heights || []).forEach((s, r) => [...s].forEach((ch, c) => { const v = (parseInt(ch, 36) - 2) * step; if(r <= rows && c < VC){ lift[r * VC + c] = v; if(v) hilly = true; top = Math.max(top, v); } }));
    // (each tile's light, from its slope: low-poly flat shading, lit from the upper left)
    const light = new Float32Array(cols * rows);
    for(let r = 0; r < rows; r++) for(let c = 0; c < cols; c++){ const a = lift[r * VC + c], b = lift[r * VC + c + 1], d = lift[(r + 1) * VC + c], e = lift[(r + 1) * VC + c + 1];
      light[r * cols + c] = Math.max(0.55, Math.min(1.35, 1 + ((a + d) - (b + e)) / cell * 0.55 + ((a + b) - (d + e)) / cell * 0.35)); }
    // Things standing on the map (things: one letter a square, as the map maker writes them): trees, stumps, rocks,
    // bushes, grass. Trees and big rocks are in the way (block).
    const things = new Uint8Array(cols * rows), block = new Uint8Array(cols * rows);
    (Mp.things || []).forEach((s, r) => [...s].forEach((ch, c) => { const k = this.THINGS.indexOf(ch); if(k > 0 && r < rows && c < cols){ things[r * cols + c] = k; if(this.THING_INFO[ch].block) block[r * cols + c] = 1; } }));
    // Bridges a boat can go under: one spanning water from bank to bank (water both ways along one line, land at both
    // ends of the bridge across it), like the river's. A pier (land at one end only) is in the way, as before.
    const under = new Uint8Array(cols * rows), at = (c, r) => c < 0 || r < 0 || c >= cols || r >= rows ? 1 : grid[r * cols + c];
    const runEnd = (c, r, dc, dr) => { do { c += dc; r += dr; } while(at(c, r) === 3); return at(c, r); };
    for(let r = 0; r < rows; r++) for(let c = 0; c < cols; c++) if(grid[r * cols + c] === 3){
      const upDown = runEnd(c, r, 0, -1) === 2 && runEnd(c, r, 0, 1) === 2 && runEnd(c, r, -1, 0) !== 2 && runEnd(c, r, 1, 0) !== 2;
      const across = runEnd(c, r, -1, 0) === 2 && runEnd(c, r, 1, 0) === 2 && runEnd(c, r, 0, -1) !== 2 && runEnd(c, r, 0, 1) !== 2;
      if(upDown || across) under[r * cols + c] = 1; }
    // Bridge squares over the water (next to water, or to another such square): drawn as a flat deck with the water
    // under it (no wall), and their shadow on the water.
    const deck = new Uint8Array(cols * rows);
    for(let pass = 0; pass < 4; pass++) for(let r = 0; r < rows; r++) for(let c = 0; c < cols; c++){ const i = r * cols + c; if(grid[i] !== 3 || deck[i]) continue;
      if([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => { const j = (r + dr) * cols + c + dc; return c + dc >= 0 && r + dr >= 0 && c + dc < cols && r + dr < rows && (grid[j] === 2 || deck[j]); })) deck[i] = 1; }
    const M0 = {grid, rows, cols, cell, dist, max, water, W: cols * cell, H: rows * cell, lift, VC, hilly, top, light, things, block, under, deck};
    Object.assign(M0, this.lakeBed(M0, step));
    SHORE.pierFlat(pier, cols, lift);   // (the pier's planks at the ground's height, after the lake bed was worked out)
    return this._map = M0;
  },
  // ---- The lake bed (CFG.fishing.water): each water square's depth in metres and its habitat ----
  // Shallow at the shore, deeper toward the middle, with lumps and holes (smooth noise, the same every time for a
  // map); lowered ground corners under the water make it deeper. Then each square's habitat (HABITATS order).
  HABITATS: ['open', 'bridge', 'reeds', 'deep', 'drop', 'shallows'],
  lakeBed(M, step){
    const Wc = this.P().water, {cols, rows, grid, dist, max, lift, VC} = M, depth = new Float32Array(cols * rows), hab = new Uint8Array(cols * rows);
    const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const smooth = t => t * t * (3 - 2 * t), S0 = Wc.lumpSize;
    const noise = (c, r) => { const x = c / S0, y = r / S0, x0 = Math.floor(x), y0 = Math.floor(y), fx = smooth(x - x0), fy = smooth(y - y0);
      const a = hash(x0, y0), b = hash(x0 + 1, y0), d = hash(x0, y0 + 1), e = hash(x0 + 1, y0 + 1); return (a + (b - a) * fx) * (1 - fy) + (d + (e - d) * fx) * fy; };
    const isW = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && grid[r * cols + c] === 2;
    for(const [c, r] of M.water){ const i = r * cols + c, u = max ? dist[i] / max : 0;
      const low = Math.max(0, -(lift[r * VC + c] + lift[r * VC + c + 1] + lift[(r + 1) * VC + c] + lift[(r + 1) * VC + c + 1]) / 4) / step;   // (lowered corners: steps below the normal ground)
      depth[i] = Math.max(0.3, Wc.shore + (Wc.deep - Wc.shore) * Math.pow(u, Wc.curve) + (noise(c, r) - 0.5) * 2 * Wc.lumps * Math.min(1, u * 2) + low * Wc.lowered); }
    const sorted = M.water.map(([c, r]) => depth[r * cols + c]).sort((a, b) => a - b), deepAt = sorted[Math.floor(sorted.length * (1 - Wc.deepShare))] ?? 99;
    const bridges = []; for(let r = 0; r < rows; r++) for(let c = 0; c < cols; c++) if(grid[r * cols + c] === 3) bridges.push([c, r]);
    const H = this.HABITATS;
    for(const [c, r] of M.water){ const i = r * cols + c, dp = depth[i];
      const nearBridge = bridges.some(([bc, br]) => Math.abs(bc - c) <= Wc.bridge && Math.abs(br - r) <= Wc.bridge);
      const bank = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !isW(c + a, r + b));
      const drop = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isW(c + a, r + b) && Math.abs(depth[(r + b) * cols + c + a] - dp) >= Wc.drop * 0.5) && dp > Wc.shallow;
      hab[i] = H.indexOf(nearBridge ? 'bridge' : bank && dp < Wc.reedDepth ? 'reeds' : dp >= deepAt ? 'deep' : drop ? 'drop' : dp < Wc.shallow ? 'shallows' : 'open'); }
    return {depth, hab};
  },
  depthAt(x, d){ const i = this.cellOf(x, d); return i < 0 || this.map().grid[i] !== 2 ? 0 : this.map().depth[i]; },
  habitatAt(x, d){ const i = this.cellOf(x, d); return i < 0 || this.map().grid[i] !== 2 ? null : this.HABITATS[this.map().hab[i]]; },
  likes(kind, x, d){ const h = this.habitatAt(x, d); return !!h && !!kind.likes?.includes(h); },
  // Where you are fishing, in words: "Reed edge, 0.8 m".
  waterText(x, d){ const h = this.habitatAt(x, d); return h ? `${this.P().habitats[h]}, ${this.depthAt(x, d).toFixed(1)} m` : ''; },
  // The things a map can have standing on it (index 0: nothing), and what each is drawn with.
  THINGS: '.owmyetrcugpab',
  THING_INFO: {o: {tree: 'oak', block: 1}, w: {tree: 'willow', block: 1}, m: {tree: 'maple', block: 1}, y: {tree: 'yew', block: 1}, e: {tree: 'elder', block: 1},
    t: {stump: 1}, r: {rock: 'rock', block: 1}, c: {rock: 'rockCracked', block: 1}, u: {bit: 'bush'}, g: {bit: 'grass'}, p: {bit: 'rock'}, a: {bit: 'bitA'}, b: {bit: 'bitB'}},
  // Ground you can walk on: grass, the bridge, short grass, the decorated tiles.
  isLand(t){ return t === 1 || t === 3 || t >= 5; },
  // How high the ground is here (0: the normal ground; on the water: 0, the water keeps its level). Off the map: the
  // height at the nearest edge.
  liftAt(x, d){
    const M = this.map(); if(!M.hilly) return 0;
    const u = Math.max(0, Math.min(M.cols, x / M.cell)), v = Math.max(0, Math.min(M.rows, M.rows - d / M.cell));
    const c = Math.min(M.cols - 1, Math.floor(u)), r = Math.min(M.rows - 1, Math.floor(v));
    if(x >= 0 && d >= 0 && x < M.W && d < M.H && M.grid[r * M.cols + c] === 2) return 0;
    const fu = u - c, fv = v - r, L = M.lift, VC = M.VC, i = r * VC + c;
    return (L[i] * (1 - fu) + L[i + 1] * fu) * (1 - fv) + (L[i + VC] * (1 - fu) + L[i + VC + 1] * fu) * fv;
  },
  cellOf(x, d){ const M = this.map(), c = Math.floor(x / M.cell), r = M.rows - 1 - Math.floor(d / M.cell); return c < 0 || r < 0 || c >= M.cols || r >= M.rows ? -1 : r * M.cols + c; },
  at(x, d){ const i = this.cellOf(x, d); return i < 0 ? 0 : this.map().grid[i]; },
  isWater(x, d){ return this.at(x, d) === 2; },
  shoreDist(x, d){ const i = this.cellOf(x, d); return i < 0 ? 0 : this.map().dist[i]; },
  center(c, r){ const M = this.map(); return {x: (c + 0.5) * M.cell, d: (M.rows - 1 - r + 0.5) * M.cell}; },
  // Where you can be: on foot, grass and the bridge (in winter the ice too); in a boat, open water.
  walkable(x, d, mode = this.me?.mode){ const t = this.at(x, d); if(mode === 'boat') return t === 2 || (t === 3 && !!this.map().under[this.cellOf(x, d)]);   // (under a bridge across water too)
    if(t === 2) return this.winter(); return this.isLand(t) && !this.map().block[this.cellOf(x, d)] && !this.inHut(x, d, 1.5); },
  // Where the shop's hut stands on this map ({x, d, face: its door's way, toward the porch, snapped to the grid}),
  // worked out once per map; null if there's no shop here.
  hutPlace(){
    const M = this.map(); if(this._hutPlace?.map === M) return this._hutPlace.at;
    const s = this.sceneryList().find(o => o.kind === 'shop'); let at = null;
    if(s){ const q = this.spot('porch', 'land'), a = Math.atan2(q.x - s.x, q.d + s.y); at = {x: s.x, d: -s.y, face: Math.round(a / (Math.PI / 2)) * (Math.PI / 2)}; }
    this._hutPlace = {map: M, at}; return at;
  },
  // Inside the shop's hut (its walls, pad model units more round it)? The 3D hut is bigger than its map square.
  inHut(x, d, pad = 0){
    const H = this.hutPlace(); if(!H) return false;
    const U = SHOP3D.UNIT, dx = x - H.x, dd = d - H.d, ca = Math.cos(H.face), sa = Math.sin(H.face);
    return Math.abs((dx * ca - dd * sa) / U) < 14 + pad && Math.abs((dx * sa + dd * ca) / U) < 9 + pad;
  },
  // A spot in the water between "band" distances from the shore (any water, if none fits).
  // kind: a kind of fish (it turns up likeWeight × as often in the habitats it likes).
  spotIn(band, kind){
    const M = this.map(), fit = M.water.filter(([c, r]) => { const v = M.dist[r * M.cols + c]; return v >= band[0] - M.cell / 2 && v <= band[1] + M.cell / 2; });
    const pool = fit.length ? fit : M.water, likes = kind?.likes?.map(h => this.HABITATS.indexOf(h)) || [], LW = this.P().water.likeWeight;
    let pickAt = randomInt(pool.length);
    if(likes.length){ const w = pool.map(([c, r]) => likes.includes(M.hab[r * M.cols + c]) ? LW : 1), sum = w.reduce((a, b) => a + b, 0); let k = Math.random() * sum; pickAt = w.findIndex(v => (k -= v) < 0); if(pickAt < 0) pickAt = 0; }
    const [c, r] = pool[pickAt], p = this.center(c, r);
    return {x: p.x + (Math.random() - 0.5) * M.cell * 0.8, d: p.d + (Math.random() - 0.5) * M.cell * 0.8};
  },
  // How far from the shore a kind of fish swims (its "depth": from near the edge to the middle of the lake).
  band(kind){ const near = this.P().lake.near, max = this.map().max, a = near + (max - near) * kind.depth[0], b = near + (max - near) * kind.depth[1]; return [a, Math.max(a + 12, b)]; },
  bandOff(f, x = f.x, d = f.d){ const s = this.shoreDist(x, d); return s < f.band[0] ? f.band[0] - s : s > f.band[1] ? s - f.band[1] : 0; },
  keepIn(f){ if(!this.isWater(f.x, f.d)) Object.assign(f, this.spotIn(f.band, f.kind)); },

  // ---- Time, weather and season (the forest's clock) ----
  winter(){ const s = WORLD.season().id; return s === 'winter' || (!!this.water_().frozen && s !== 'summer'); },   // (the mountain lake: iced over but in summer)
  night(){ return this.water_().dark ? 1 : WORLD.night(); },   // (the cave: always night)
  rain(){ return this.water_().dark ? 0 : WORLD.wx.rain; },
  // The light and haze the lake is drawn with: the forest's, or the cave's gloom.
  light(){ return this.water_().dark ? [70, 78, 120] : WORLD.light(); },
  haze(){ return this.water_().dark ? [12, 12, 22] : WORLD.haze(); },
  dusk(){ const n = this.night(); return n > 0.05 && n < 0.95; },
  // Can this kind swim in now? (Your level, its bait, the season, the time of day.)
  kindOk(k, bait = this.bait()){
    if(k.level > SKILLS.level('fishing') || (k.bait && bait?.item !== k.bait) || !this.inWater(k)) return false;
    if(this.winter() ? !(k.winter || k.ice) : k.winter) return false;
    if(k.time === 'night' && this.night() < this.P().nightOnly) return false;
    return true;
  },

  // ---- What's in the lake ----
  bait(){ const b = CFG.bait.find(b => b.item === S.bait); return b && S.inv[b.item] > 0 ? b : null; },
  lure(){ const l = S.lure && CFG.crafting.find(t => t.id === S.lure); return l && S.inv[l.id] > 0 ? l : null; },
  suits(k){ return !!this.lure()?.lure.fish.includes(k.id); },
  // ---- Tackle (CFG.fishing.tackle): S.tackle = {own: {id: 1}, line, hook} ----
  tackleData(){ return S.tackle ||= {own: {}, line: 'line', hook: 'hook'}; },
  ownsTackle(t){ return !t.price || !!this.tackleData().own[t.id]; },
  line_(){ const T = this.P().tackle, D = this.tackleData(); return T.lines.find(l => l.id === D.line && this.ownsTackle(l)) || T.lines[0]; },
  hook_(){ const T = this.P().tackle, D = this.tackleData(); return T.hooks.find(h => h.id === D.hook && this.ownsTackle(h)) || T.hooks[0]; },
  useTackle(kind, id){ const D = this.tackleData(), T = this.P().tackle, t = T[kind === 'line' ? 'lines' : 'hooks'].find(x => x.id === id); if(!t || !this.ownsTackle(t)) return; D[kind] = id; save(); },
  // Their pictures (drawn placeholders): a spool of line in its colour, and a hook.
  tackleIcon(t){
    const line = this.P().tackle.lines.includes(t), col = {line: '#e8e8e8', lightLine: '#9fe0ff', strongLine: '#ffb04a', braidLine: '#7fe07f'}[t.id] || '#c8ccd4';
    return this.tackleIcons[t.id] ||= line ? pixelIcon(['..OOOOOOO..', '..OWWWWWO..', '.OLLLLLLLO.', '.OLCLCLCLO.', '.OLLLLLLLO.', '.OLCLCLCLO.', '.OLLLLLLLO.', '..OWWWWWO..', '..OOOOOOO..'], {O: '#000', W: '#9a6a38', L: col, C: '#000'})
      : pixelIcon(['....OOO....', '....OSO....', '....OSO....', '....OSO....', '.O..OSO....', 'OSO.OSO....', 'OSO.OSO....', '.OSOSO.....', '..OSO......', '...O.......'], {O: '#000', S: t.id === 'treble' ? '#ffd84a' : t.id === 'circleHook' ? '#9fe0ff' : t.id === 'fineHook' ? '#ffffff' : '#c8ccd4'});
  },
  tackleIcons: {},
  // A kind of fish swimming in, by weight: bait, lures, dusk and fog change the odds.
  roll(bait = this.bait(), opts = {}){
    const P = this.P(), fog = WORLD.wx.fog, kinds = CFG.fishItems.filter(k => this.kindOk(k, bait) && (!opts.minDepth || k.depth[1] >= opts.minDepth) && (!opts.level || (k.level <= opts.level && !k.rare)));
    if(!kinds.length) return CFG.fishItems.find(k => this.kindOk(k, null)) || CFG.fishItems[0];
    const weight = k => k.weight * (k.rare ? (bait?.rare || 1) * (opts.rare || 1) * (opts.boat ? 1 : this.line_().rare) * (1 + (P.fogRare - 1) * fog) : 1) * (bait?.boost?.[k.id] || 1)
      * (this.suits(k) ? this.lure().lure.weight : 1) * (k.time === 'dawn' && this.dusk() ? P.dawnBoost : 1) * SHORE.nightWeight(k)
      * (opts.boat ? 1 : this.mood(k) * this.eventWeight(k));   // (its mood in this weather, a water event: see 08c2)
    let r = Math.random() * kinds.reduce((t, k) => t + weight(k), 0);
    return kinds.find(k => (r -= weight(k)) < 0) || kinds[0];
  },
  oddRoll(){
    const all = CFG.oddCatches; let r = Math.random() * all.reduce((t, [, w]) => t + w, 0);
    return (all.find(([, w]) => (r -= w) < 0) || all[0])[0];
  },
  newFish(near){
    const P = this.P(), kind = this.roll(), band = this.band(kind);
    const dir = Math.random() < 0.5 ? -1 : 1, sp = P.speed * (0.6 + Math.random() * 0.5), at = this.spotIn(band, kind);
    const f = {x: at.x, d: at.d, vx: dir * sp, vd: (Math.random() - 0.5) * sp * 0.4, kind, band, target: null, shake: 0, back: this.backFor(kind)};   // (back: one you released)
    if(near){ const x = near.x + (Math.random() - 0.5) * 50, d = near.d + (Math.random() - 0.5) * 30; if(this.isWater(x, d)){ f.x = x; f.d = d; } }
    return f;
  },
  // The free fish nearest to (x, d), within "within" (not already coming to a hook). fromShore: not the fish
  // that only swim where a boat reaches.
  nearest(x, d, within = 90, fromShore = false){
    let best = null, e0 = within * within;
    for(const f of this.fish) if(!f.target && !(f.wary > 0) && !(fromShore && f.kind.boat && !f.trophy?.boss)){ const e = (f.x - x) ** 2 + (f.d - d) ** 2; if(e < e0){ e0 = e; best = f; } }
    return best;
  },
  remove(f){ this.fish = this.fish.filter(x => x !== f); if(!f.trophy) this.respawn.push(this.P().respawnSeconds); },
  scare(f){
    if(!f || !this.fish.includes(f)) return;
    f.target = null; f.wary = this.P().pressure.wary;   // (wary for a while: it won't come to a hook)
    const sp = this.P().speed * 2.5, away = f.x < 0 ? 1 : -1;
    f.vx = away * sp; f.vd = (Math.random() * 0.5 + 0.3) * sp; f.calm = 1.2;
    if(f.trophy) f.leaving = 25;                              // (a trophy that got away swims off for good)
  },

  // ---- Trophies: one named, much bigger fish now and then ----
  trophyLeft(){ const got = S.fishTrophies || {}; return this.P().trophies.filter(t => !got[t.name] && this.questReady(t) && this.kindOk(CFG.fishItems.find(k => k.id === t.fish) || {}, this.bait())); },
  trophyTick(dt){
    if(this.fish.some(f => f.trophy)) return;
    if((this.trophyT ??= this.trophyWait()) > 0){ this.trophyT -= dt * (this.bait()?.trophy || 1); return; }   // (live bait: sooner)
    this.trophyT = this.trophyWait();
    const left = this.trophyLeft(); if(!left.length) return;
    const def = left[randomInt(left.length)], kind = CFG.fishItems.find(k => k.id === def.fish), max = this.map().max, band = [max * 0.55, max], at = this.spotIn(band);
    this.fish.push({x: at.x, d: at.d, vx: 6, vd: 0, kind, band, target: null, shake: 0, trophy: def});
    this.hint(`A huge shadow far out... ${def.name}?`); buzz?.(this.P().buzz.trophy, 'drop');
  },
  trophyWait(){ const [a, b] = this.P().trophy.every; return a + Math.random() * (b - a); },

  // ---- The fish log (S.fishLog), medals and the weekly contest ----
  // (Only your own catches count: fish the Workers' boats bring in go to the Inventory, not the log or the collection.)
  log(){ return S.fishLog ||= {}; },
  note(id, kg){
    const log = this.log(), e = log[id] ||= {n: 0, kg: 0}, first = !e.n;
    e.n++;
    if(first){ const k = CFG.fishItems.find(x => x.id === id); if(k){ this.giveTickets(k.rare ? this.T().newRare : this.T().newKind, 'new kind'); this.milestones(); } }
    if(kg != null && kg > e.kg){ const was = e.kg; e.kg = kg; if(!first && was) return 'record'; }
    return first ? 'new' : '';
  },
  // ---- Materials from fish (CFG.fishing.materials): scales and oil. Gives back a line for the catch card. ----
  materials(k, kg, share = 1){
    const Mt = this.P().materials, got = [];
    let sc = Math.random() < Mt.scale * share ? 1 : 0; if(sc && kg != null && kg > k.kg[1] * Mt.big) sc++;
    if(sc){ gain('fishScale', sc); got.push(`${sc} fish scale${sc > 1 ? 's' : ''}`); }
    if(k.oil && Math.random() < Mt.oil * share){ gain('fishOil', 1); got.push('fish oil'); }
    return got.length ? '+' + got.join(', ') : '';
  },
  // ---- Catch and release (CFG.fishing.release): S.fishReleased = [{k: kind id, kg, t: when}] ----
  released(){ return S.fishReleased ||= []; },
  grown(e){ const R = this.P().release, k = CFG.fishItems.find(x => x.id === e.k), days = (Date.now() - e.t) / 86400000;
    return Math.round(Math.min((k?.kg[1] || e.kg) * R.max, e.kg * (1 + R.grow * days)) * 100) / 100; },
  // One of your released fish of this kind to swim in now (not one already swimming), or null.
  backFor(kind){ if(Math.random() >= this.P().release.back) return null;
    const swim = new Set(this.fish.map(f => f.back)), all = this.released().filter(e => e.k === kind.id && !swim.has(e)); return all.length ? all[randomInt(all.length)] : null; },
  release(){
    const p = this.pending, R = this.P().release; this.pending = null;
    if(!p || !(S.inv[p.id] > 0)) return this.closeCard();
    S.inv[p.id]--; const L = this.released(); L.push({k: p.id, kg: p.kg, t: Date.now()}); while(L.length > R.keep) L.shift();
    tally('fishReleased'); this.stats().released = (this.stats().released || 0) + 1; this.checkAch();
    const t = p.medal ? 1 : Math.random() < R.ticket ? 1 : 0; if(t) gain('fishTicket', 1);
    this.closeCard(); this.pop(t ? 'Released: +1 ticket' : 'Released: it will grow', '#9fe0ff'); this.splash(this.me.x + Math.sin(this.me.heading) * 6, this.me.d + Math.cos(this.me.heading) * 6, 6);
    buzz?.(15, 'tap'); renderInventory(); save();
  },
  keep(){ this.pending = null; this.closeCard(); },
  closeCard(){ clearTimeout(this.cardT); const el = $('pondCard'); el.hidden = true; el.classList.remove('ask'); },
  // ---- Fishing pressure: recent catches near a spot make bites there slower ----
  pressureAt(x, d){ const Pp = this.P().pressure, now = performance.now() / 1000; this.pressed = (this.pressed || []).filter(p => now - p.t < Pp.seconds);
    return Math.min(Pp.max, this.pressed.filter(p => Math.hypot(p.x - x, p.d - d) <= Pp.radius).length); },
  // ---- Fish tickets earned while fishing (CFG.fishing.tickets) ----
  T(){ return this.P().tickets; },
  // (given now; noted for the catch's card, or popped up if it wasn't your own catch)
  giveTickets(n, why){ n = Math.round(n); if(!(n > 0)) return 0; gain('fishTicket', n); (this.ticketNote ||= []).push([n, why]); return n; },
  ticketLine(){ const L = this.ticketNote || []; this.ticketNote = []; if(!L.length) return ''; const n = L.reduce((a, [k]) => a + k, 0); return `+${n} fish ticket${n === 1 ? '' : 's'}: ${L.map(([, w]) => w).join(', ')}`; },
  flushTickets(){ const L = this.ticketNote || []; this.ticketNote = []; const n = L.reduce((a, [k]) => a + k, 0); if(n && this.open()) this.pop(`+${n} ticket${n === 1 ? '' : 's'}`, '#ffd84a'); },
  // Milestones in your log: every "every" kinds, and all the night, winter or rare fish (each paid once).
  milestones(){
    const M2 = this.T().milestone, paid = S.fishMilestones ||= {}, log = this.log(), seen = CFG.fishItems.filter(k => log[k.id]?.n).length;
    for(let m = M2.every; m <= seen; m += M2.every) if(!paid['k' + m]){ paid['k' + m] = 1; this.giveTickets(M2.n, `${m} kinds in your log`); }
    for(const [g, test] of [['night', k => k.time === 'night'], ['winter', k => k.winter], ['rare', k => k.rare]]){
      const all = CFG.fishItems.filter(test); if(all.length >= 2 && !paid[g] && all.every(k => log[k.id]?.n)){ paid[g] = 1; this.giveTickets(M2.group, `every ${g} fish`); } }
  },
  // An old crate on the line: tickets inside, or a little gold.
  crateOpen(){
    const C = this.T().crate;
    const clue = Math.random() < this.P().quest.crate ? this.giveClue('It') : '', more = clue ? '\n' + clue : '';
    if(Math.random() < C.chance){ const n = C.n[0] + randomInt(C.n[1] - C.n[0] + 1); gain('fishTicket', n); return `Inside: ${n} fish ticket${n === 1 ? '' : 's'}!${more}`; }
    const g = Math.round(this.rnd(C.gold)); S.gold += g; drawCounters?.(); return `Inside: ${fmt(g)} gold${more}`;
  },
  // A random bit of water for a bottle or a ticket spot: near enough to see; "far": out where only a boat reaches.
  treasureSpot(far){
    const M = this.map(), m = this.me, P = this.P(), shore = P.shoreReach + ROD.list().length * P.shorePerRod;
    for(let k = 0; k < 300; k++){
      const [c, r] = M.water[randomInt(M.water.length)], p = this.center(c, r), dist = Math.hypot(p.x - m.x, p.d - m.d), sd = M.dist[r * M.cols + c];
      if(far ? sd > shore && dist < 320 : sd < shore * 0.7 && dist > 30 && dist < 170) return p;
    }
    return null;
  },
  // The bottle and the ticket spot: they come and go.
  stepTreasure(dt){
    const T = this.T(), m = this.me; if(!m) return;
    if(this.bottle){ const b = this.bottle; b.t += dt; const nx = b.x + b.vx * dt, nd = b.d + b.vd * dt;
      if(this.isWater(nx, nd)){ b.x = nx; b.d = nd; } else { b.vx = -b.vx; b.vd = -b.vd; }
      if(b.t > T.bottle.seconds || this.winter()){ this.bottle = null; } }
    else if(!this.winter() && (this.bottleT = (this.bottleT ?? this.rnd(T.bottle.every)) - dt) <= 0){
      this.bottleT = this.rnd(T.bottle.every); const at = this.treasureSpot(Math.random() < T.bottle.far);
      if(at){ this.bottle = {...at, t: 0, vx: (Math.random() - 0.5) * 4, vd: (Math.random() - 0.5) * 4}; this.pop('A bottle is bobbing', '#cfe8ff'); } }
    if(this.tspot){ if((this.tspot.t += dt) > T.spot.seconds) this.tspot = null; }
    else if((this.tspotT = (this.tspotT ?? this.rnd(T.spot.every)) - dt) <= 0){
      this.tspotT = this.rnd(T.spot.every); const at = this.treasureSpot(Math.random() < 0.3);
      if(at){ this.tspot = {...at, t: 0}; this.pop('A ticket spot shimmers', '#ffd84a'); } }
  },
  // Your cast landed: on the bottle? Then it's yours.
  castLanded(c){
    if(this.msgCast(c)) return true;   // (on a message's treasure spot: 08c4)
    const b = this.bottle, T = this.T(); if(!b || Math.hypot(c.x - b.x, c.d - b.d) > T.bottle.reach) return false;
    if(this.bottleMessage(b)) return true;   // (sometimes it holds a message instead)
    const n = T.bottle.n[0] + randomInt(T.bottle.n[1] - T.bottle.n[0] + 1); gain('fishTicket', n); this.bottle = null;
    this.line = null; this.splash(b.x, b.d, 6); this.pop(`Bottle: +${n} tickets`, '#ffd84a');
    const clue = Math.random() < this.P().quest.bottle ? this.giveClue('It') : '';
    this.card(itemOf('fishTicket'), 'A bottle!', `It held ${n} fish ticket${n === 1 ? '' : 's'}.${clue ? '\n' + clue : ''}`); this.hint(''); renderInventory(); save();
    return true;
  },
  // ---- Activity on the water (CFG.fishing.activity): bubbles, diving birds, jumping baitfish, drifting about ----
  A(){ return this.P().activity; },
  stepSpots(dt){
    const A = this.A();
    for(const s of this.spots){ s.t += dt; const nx = s.x + s.vx * dt, nd = s.d + s.vd * dt; if(this.isWater(nx, nd)){ s.x = nx; s.d = nd; } else { s.vx = -s.vx; s.vd = -s.vd; } }
    this.spots = this.spots.filter(s => s.t < s.life);
    if(this.winter() || this.water_().dark || !this.me || (this.spotT -= dt) > 0) return;
    this.spotT = this.rnd(A.every);
    if(this.spots.length >= A.max) return;
    // (somewhere you can reach: out from you, within your cast or a little more)
    for(let tries = 0; tries < 20; tries++){
      const an = Math.random() * Math.PI * 2, r = 40 + Math.random() * this.reach() * 1.2, x = this.me.x + Math.sin(an) * r, d = this.me.d + Math.cos(an) * r;
      if(!this.isWater(x, d) || this.shoreDist(x, d) < 10) continue;
      const kinds = Object.keys(A.kinds), kind = kinds[randomInt(kinds.length)], sp = A.speed;
      this.spots.push({x, d, kind, t: 0, life: this.rnd(A.life), vx: (Math.random() - 0.5) * 2 * sp, vd: (Math.random() - 0.5) * 2 * sp});
      if(!this.line || this.line.state === 'wait') this.pop(`${A.kinds[kind].name}! Cast near them`, '#cfe8ff');
      return;
    }
  },
  // A cast landing: in a spot (its bonus on this line), or right on top of one (they scatter).
  castSpot(c){
    const A = this.A(); let best = null, e = A.radius;
    for(const s of this.spots){ const k = Math.hypot(c.x - s.x, c.d - s.d); if(k < e){ e = k; best = s; } }
    if(!best) return;
    if(e < A.tooClose){ this.spots = this.spots.filter(s => s !== best); this.splash(best.x, best.d, 6); this.hint(`Right on top of them: the ${A.kinds[best.kind].name.toLowerCase()} scattered!`); return; }
    c.hot = best.kind; this.hint(`In the ${A.kinds[best.kind].name.toLowerCase()}! Wait for a bite...`);
  },
  inSpot(x, d){ const s = this.tspot; return !!s && Math.hypot(x - s.x, d - s.d) <= this.T().spot.radius; },
  // ---- Daily fishing tasks (from the shop): a few a day, each paying tickets when done ----
  daily(){
    const day = dayNumber(); if(S.fishDaily?.day === day) return S.fishDaily;
    const T = this.T().daily, rng = seededRng(day * 31337 + 7), lv = Math.max(1, SKILLS.level('fishing')), winter = this.winter();
    const reach = k => (k.waters || ['lake']).some(id => this.waterOpen(this.waters().find(w => w.id === id) || {}));   // (a water you can go to)
    const pool = CFG.fishItems.filter(k => !k.rare && !k.bait && !k.time && k.level <= lv && (winter ? (k.ice || k.winter) : !k.winter) && (!k.boat || this.hasBoat()) && reach(k));
    const pick = a => a[Math.floor(rng() * a.length)], int = (a, b) => a + Math.floor(rng() * (b - a + 1));
    const types = ['kind', 'count', 'size', 'night', ...(this.hasBoat() ? ['boat'] : [])].filter(ty => pool.length || (ty !== 'kind' && ty !== 'size')), tasks = [];
    while(tasks.length < T.tasks && types.length){
      const ty = types.splice(Math.floor(rng() * types.length), 1)[0], pay = int(T.pay[0], T.pay[1]);
      if(ty === 'kind'){ const k = pick(pool); tasks.push({ty, fish: k.id, n: int(3, 6), got: 0, pay}); }
      else if(ty === 'count') tasks.push({ty, n: int(8, 15), got: 0, pay});
      else if(ty === 'size'){ const k = pick(pool); tasks.push({ty, fish: k.id, kg: this.medalSize(k, 'bronze'), n: 1, got: 0, pay}); }
      else if(ty === 'night') tasks.push({ty, n: int(1, 3), got: 0, pay});
      else tasks.push({ty, n: int(3, 6), got: 0, pay});
    }
    return S.fishDaily = {day, tasks};
  },
  taskText(t){ const k = itemOf(t.fish); return t.ty === 'kind' ? `Catch ${t.n} ${k?.name || 'fish'}` : t.ty === 'count' ? `Catch ${t.n} fish` : t.ty === 'size' ? `Catch a ${k?.name || 'fish'} of ${t.kg} kg or more` : t.ty === 'night' ? `Catch ${t.n} fish at night` : `Catch ${t.n} fish from your boat`; },
  dailyCatch(k, kg){
    for(const t of this.daily().tasks){ if(t.done) continue;
      const hit = t.ty === 'kind' ? k.id === t.fish : t.ty === 'count' ? true : t.ty === 'size' ? k.id === t.fish && kg >= t.kg : t.ty === 'night' ? this.night() > 0.5 : this.me.mode === 'boat';
      if(hit && ++t.got >= t.n){ t.done = true; this.giveTickets(t.pay, 'daily task'); if(this.daily().tasks.every(x => x.done) && Math.random() < this.P().quest.task) this.giveClue("Today's tasks"); } }
  },
  // ---- Trading fish for tickets at the shop ----
  tradeN(k){ return Math.max(1, Math.round(this.T().trade / (k.value * this.marketMult(k.id)))); },   // (today's market)
  trade(id){
    const k = CFG.fishItems.find(x => x.id === id); if(!k) return; const n = this.tradeN(k);
    if(!((S.inv[id] || 0) >= n)) return; S.inv[id] -= n; gain('fishTicket', 1);
    renderInventory(); save(); this.openShop(true); buzz?.(20, 'drop');
  },
  // The medal a size earns for a kind: 'gold', 'silver', 'bronze' or null.
  medalFor(k, kg){ const M2 = this.P().medals, [a, b] = k.kg, at = s => a + (b - a) * s; return kg >= at(M2.gold) ? 'gold' : kg >= at(M2.silver) ? 'silver' : kg >= at(M2.bronze) ? 'bronze' : null; },
  medalSize(k, m){ const [a, b] = k.kg; return Math.round((a + (b - a) * this.P().medals[m]) * 100) / 100; },
  medalBonus(kind){
    if(kind !== 'fish' || !S.fishLog) return 0;
    const B = this.P().medals.bonus, order = ['bronze', 'silver', 'gold']; let v = 0;
    for(const k of CFG.fishItems){ const m = this.medalFor(k, S.fishLog[k.id]?.kg || 0); if(m) for(const o of order.slice(0, order.indexOf(m) + 1)) v += B[o]; }
    return v;
  },
  medalPic: {
    gold:   pixelIcon(['.OOO.', 'OYWYO', 'OYYYO', 'OYYYO', '.OOO.', '.R.R.', 'R...R'], {O: '#000', Y: '#ffd84a', W: '#fff8c0', R: '#d83a3a'}, true),
    silver: pixelIcon(['.OOO.', 'OSWSO', 'OSSSO', 'OSSSO', '.OOO.', '.B.B.', 'B...B'], {O: '#000', S: '#c8ccd4', W: '#fff', B: '#2f63d8'}, true),
    bronze: pixelIcon(['.OOO.', 'OCWCO', 'OCCCO', 'OCCCO', '.OOO.', '.G.G.', 'G...G'], {O: '#000', C: '#c9813a', W: '#ffd0a0', G: '#22a54f'}, true),
  },
  medalImg(m){ return m ? `<img class="medalpic" alt="${m}" src="${this.medalPic[m]}" style="width:calc(5*var(--sp));height:calc(7*var(--sp))">` : ''; },
  week(){ return Math.floor((dayNumber() + 3) / 7); },        // (a new week every Monday)
  contest(){
    const C = S.fishContest, wk = this.week();
    if(C?.week === wk) return C;
    if(C && C.best > 0 && !C.paid){                          // last week's: its place and rewards
      const place = this.contestRivals(C).filter(r => r.kg > C.best).length + 1, R = this.P().contest.rewards[place - 1], kind = itemOf(C.kind);
      if(R){ const got = []; for(const [id, n] of Object.entries(R)){ if(id === 'gold'){ S.gold += n; got.push(fmt(n) + ' gold'); } else { gain(id, n); got.push(`${n} ${itemOf(id)?.name || id}`); } }
        INBOX.add(`Fishing contest: place ${place}`, `Biggest ${kind?.name || 'fish'}: ${C.best} kg. ${got.join(', ')}`); drawCounters?.(); }
      else INBOX.add('Fishing contest', `Place ${place} with a ${C.best} kg ${kind?.name || 'fish'}. Better luck this week!`);
    }
    const lv = Math.max(5, SKILLS.level('fishing')), rng = seededRng(wk * 7919), pool = CFG.fishItems.filter(k => !k.rare && !k.bait && !k.winter && k.level <= lv && !k.waters);   // (the lake's own fish)
    return S.fishContest = {week: wk, kind: (pool[Math.floor(rng() * pool.length)] || CFG.fishItems[0]).id, best: 0};
  },
  contestRivals(C = this.contest()){
    const T = this.P().contest, rng = seededRng(C.week * 104729 + 3), k = CFG.fishItems.find(x => x.id === C.kind), [a, b] = k.kg, names = [...T.rivals];
    return T.at.map(s => { const name = names.splice(Math.floor(rng() * names.length), 1)[0]; return {name, kg: Math.round((a + (b - a) * Math.min(0.99, s + (rng() - 0.5) * 0.08)) * 100) / 100}; });
  },

  // ---- You: walking, casting, biting, reeling ----
  hint(text){
    const boat = this.me?.mode === 'boat', t = text ?? (this.line ? '' : `Tap the water to cast · left side: ${boat ? 'row' : 'walk'} · right side: look round`);
    const el = $('pondHint');
    if(el.textContent !== t){ el.textContent = t; el.hidden = !t; }
  },
  reach(){ const P = this.P(), rods = ROD.list(), r = ROD.current(), n = r ? rods.indexOf(r) + 1 : 0; return this.me?.mode === 'boat' ? P.reach + n * P.perRod : P.shoreReach + n * P.shorePerRod + SHORE.pierReach(); },
  tap(clientX, clientY){
    const box = this.canvas.getBoundingClientRect(); if(!this.L || !this.cam) return;
    if(this.showcase){ this.showcase.t = Math.max(this.showcase.t, this.P().showcase.seconds - this.P().showcase.zoomOut); return; }   // (a tap: on to the end of the show)
    const sx = (clientX - box.left) / box.width * this.w, sy = (clientY - box.top) / box.height * this.h, c = this.line;
    if(c?.state === 'reel'){ this.held = true; this.press(); return; }
    if(c?.state === 'land' || c?.state === 'fly') return;
    if(c?.state === 'bite') return this.hook();
    if(c?.state === 'nibble'){ this.hint('Too early!'); this.scare(c.fish); Object.assign(c, {state: 'wait', t: this.waitTime(), fish: null, odd: false}); return; }
    // A boat: its job. A fish: cast at it. The water: cast there (as far as you reach, toward it).
    const hit = this.hitAt(sx, sy);
    if(hit?.boat) return this.openBoat(hit.boat, clientX, clientY);
    if(hit?.shop) return this.goShop();
    if(hit?.shore) return SHORE.show();
    const at = this.waterAt(sx, sy);
    if(c?.fish) c.fish.target = null;
    this.line = null;
    if(hit?.fish){ if(hit.fish.kind.boat && !hit.fish.trophy?.boss && this.me.mode !== 'boat' && !this.winter() && !SHORE.deepFromPier()) return this.hint('That one swims too far out: it takes a boat'); return this.cast(hit.fish.x, hit.fish.d, hit.fish); }
    if(!at) return this.hint('Tap the water');
    this.cast(at.x, at.d);
  },
  hitAt(sx, sy){ return this.hits.filter(h => sx >= h.x0 && sx <= h.x1 && sy >= h.y0 && sy <= h.y1).sort((a, b) => a.d - b.d)[0]; },
  // The spot under a point on the canvas (art pixels): on the water (null if it isn't water), or anywhere.
  waterAt(sx, sy){ if(this.map().hilly){ const k = this.pick(sx, sy); if(k && this.isWater(k.x, k.d)) return {x: k.x, d: k.d}; } const g = this.groundAt(sx, sy); return g && this.isWater(g.x, g.d) ? g : null; },
  // On a map with hills: the first ground (or water) the ray from the camera through this screen point meets.
  pick(sx, sy){
    const sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch), C = this.cam; if(!C) return null;
    const f = this.camF, dyc = (this.h / 2 - sy) / f, ax = (sx - this.w / 2) / f, Y = this.yaw, sY = Math.sin(Y), cY = Math.cos(Y), alt = this.camEye + (this.camZ || 0);
    // (the ray through that pixel: per unit along it, fwd forward, ax to the right, up upward)
    const fwd = dyc * sp + cp, up = dyc * cp - sp, D = this.L.pitDepth, far = this.L.fog * 1.15;
    for(let s = 0.5; s < far; s += Math.max(0.35, s * 0.012)){
      const X = C.x + sY * fwd * s + cY * ax * s, Yw = C.y - cY * fwd * s + sY * ax * s, d = -Yw, hy = alt + up * s;
      if(hy <= (this.isWater(X, d) ? -D : this.liftAt(X, d))) return {x: X, d, h: hy};
    }
    return null;
  },
  groundAt(sx, sy){ const g = this.unproject(sx, sy); return g ? {x: g.x, d: -g.y} : null; },
  // The spot under your finger: on the water (down in the lake) or on the land (grass, bridge), whichever you see there.
  spotAt(sx, sy){ if(this.map().hilly){ const k = this.pick(sx, sy); return k ? {x: k.x, d: k.d, h: this.isWater(k.x, k.d) ? -this.L.pitDepth : 0} : null; } const w = this.waterAt(sx, sy); if(w && this.seesWater(sx, sy)) return {...w, h: -this.L.pitDepth}; const g = this.unproject(sx, sy, 0); return g && !this.isWater(g.x, -g.y) ? {x: g.x, d: -g.y, h: 0} : w ? {...w, h: -this.L.pitDepth} : null; },
  // Can you see the water at this point on the screen, or is the bank (or the bridge) in the way?
  seesWater(sx, sy){ if(this.map().hilly){ const k = this.pick(sx, sy); return !!k && this.isWater(k.x, k.d); } const g = this.unproject(sx, sy, 0); return !!g && this.isWater(g.x, -g.y); },
  toCanvas(clientX, clientY){ const box = this.canvas.getBoundingClientRect(); return {sx: (clientX - box.left) / box.width * this.w, sy: (clientY - box.top) / box.height * this.h}; },
  // Holding still on a spot: walk (row) there by yourself; a buoy marks it.
  rowThere(clientX, clientY){
    const {sx, sy} = this.toCanvas(clientX, clientY), at = this.spotAt(sx, sy); if(!at) return;
    if(!this.walkable(at.x, at.d)) return this.hint(this.me.mode === 'boat' ? 'Row on open water' : 'You can walk on the grass and the bridge');
    if(this.line && this.line.state !== 'reel' && this.line.state !== 'land'){ this.scare(this.line.fish); this.line = null; }
    this.turnTo = null; this.shopOnArrive = false; if(!this.goTo(at)) return this.hint("Can't get there from here"); this.hint(''); buzz?.(15, 'tap');
  },
  // ---- Your boat: board it from the bridge, leave it at the bridge ----
  // On the bridge, close to where it's moored: Board. In the boat, close to the bridge: Get off (it's moored there).
  nearBridge(x, d, within){ const M = this.map(); let best = null, e = within;
    for(let r = 0; r < M.rows; r++) for(let c = 0; c < M.cols; c++) if(M.grid[r * M.cols + c] === 3){ const p = this.center(c, r), k = Math.hypot(p.x - x, p.d - d); if(k < e){ e = k; best = p; } }
    return best; },
  boardState(){
    const m = this.me; if(!m || this.winter() || !this.hasBoat() || this.line?.state === 'reel') return null;
    if(m.mode === 'boat') return this.nearBridge(m.x, m.d, 26) ? 'leave' : null;
    return this.at(m.x, m.d) === 3 && Math.hypot(this.moor.x - m.x, this.moor.d - m.d) < 40 ? 'board' : null;
  },
  board(){
    const s = this.boardState(), m = this.me; if(!s) return;
    if(this.line?.fish) this.scare(this.line.fish); this.line = null; this.rowTo = null; this.steer = null;
    if(s === 'board') Object.assign(m, {x: this.moor.x, d: this.moor.d, heading: this.moor.heading, mode: 'boat', v: 0, w: 0, stroke: 0});
    else { const p = this.nearBridge(m.x, m.d, 26); this.moor = {x: m.x, d: m.d, heading: m.heading}; Object.assign(m, {x: p.x, d: p.d, mode: 'land', v: 0, w: 0}); }
    this.splash(this.moor.x, this.moor.d, 6); buzz?.(20, 'tap'); this.hint(); this.drawButtons();
  },
  // ---- The fishing shop ----
  goShop(){
    const p = this.spot('porch', 'land'), m = this.me;
    if(m.mode === 'land' && Math.hypot(p.x - m.x, p.d - m.d) < 46) return this.openShop();
    if(m.mode === 'boat') return this.hint('Get off at the bridge to go to the shop');
    if(!this.goTo(p)) return; this.shopOnArrive = true; this.hint('');
  },
  // What the shop sells, priced in fish tickets (CFG.fishing.shop): your boat, rods, bait, lures.
  tickets(){ return S.inv.fishTicket || 0; },
  shopItems(){
    const T = this.P().shop, price = gold => Math.max(1, Math.round(gold / T.ticketGold)), rods = CFG.crafting.filter(t => t.shape === 'rod'), lures = CFG.crafting.filter(t => t.lure);
    return [
      ...(this.hasBoat() ? [] : [{id: 'boat', name: 'Your own boat', info: 'Row out on the lake: deep water, bigger fish, new kinds', icon: this.boatIcon, price: T.boat, n: 1}]),
      {id: 'lantern', name: 'Lantern', info: S.fishLantern ? 'You have it' : 'Lights up the water round you at night', icon: this.lanternIcon, price: this.P().lake.lantern.price, n: 1, have: !!S.fishLantern},
      ...rods.map(r => ({id: r.id, name: r.name, info: S.inv[r.id] > 0 ? 'You have one' : 'Casts further', icon: r.icon, it: r, price: price(r.value), n: 1, have: S.inv[r.id] > 0})),
      ...CFG.bait.filter(b => !b.live && !b.made).map(b => { const it = itemOf(b.item); return {id: b.item, name: `${T.baitPack} ${it.name}`, info: b.says, icon: it.icon, it, price: price(it.value * T.baitPack), n: T.baitPack}; }),
      ...lures.map(l => ({id: l.id, name: l.name, info: S.inv[l.id] > 0 ? 'You have one' : 'A lure: kept, for certain fish', icon: l.icon, it: l, price: price(l.value), n: 1, have: S.inv[l.id] > 0})),
      // Tackle: lines and hooks (kept; pick them in the Tackle window).
      ...[...this.P().tackle.lines, ...this.P().tackle.hooks].filter(t => t.price).map(t => { const lv = SKILLS.level('fishing'), locked = t.level > lv, sc = t.scales || 0;
        return {id: 'tackle:' + t.id, name: t.name, info: this.ownsTackle(t) ? 'You have it' : locked ? `Fishing Lv ${t.level}` : t.says + (sc ? ` · also ${sc} fish scales (you have ${fmt(S.inv.fishScale || 0)})` : ''),
                icon: this.tackleIcon(t), it: {iconW: 11, iconH: 10}, price: t.price, n: 1, have: this.ownsTackle(t), locked: locked || (S.inv.fishScale || 0) < sc, tackle: t}; }),
    ];
  },
  // Tabs at the top of a window (the shop, the fish log, Tackle): which one is showing, back to the first each time
  // the window is opened from outside. win: the window's name; list: [[id, label], ...].
  tab: {},
  tabsHtml(win, list){ const cur = this.tab[win] = list.some(([id]) => id === this.tab[win]) ? this.tab[win] : list[0][0];
    return {cur, html: `<div class="seg anviltabs ptabs">${list.map(([id, name]) => `<button data-ptab="${win}:${id}" class="${cur === id ? 'on' : ''}">${name}</button>`).join('')}</div>`}; },
  pickTab(v){ const [win, id] = v.split(':'); this.tab[win] = id; ({shop: () => this.openShop(true), log: () => this.showLog(true), bait: () => this.pickBait(true), waters: () => this.showWaters(true)})[win]?.(); },
  // The fishing shop: tabs (Buy, always first; Today's tasks; Trade fish). Buy is two rows of square buttons that
  // scroll sideways; tap one for its little window (what it is, the price, Buy).
  openShop(keep = false){
    if(!keep) this.tab.shop = 'buy';
    SCREEN.panel('Fishing shop', ''); SCREEN.current = 'fishshop'; $('screen').classList.add('compact');
    const tk = itemOf('fishTicket'), have = this.tickets();
    const T = c => `${c} <img alt="" src="${tk.icon}"${iconSize(tk)}>`;
    const {cur, html: tabs} = this.tabsHtml('shop', [['buy', 'Buy'], ['tasks', "Today's tasks"], ['trade', 'Trade fish']]);
    let body = '';
    if(cur === 'buy'){
      const squares = this.shopItems().map(s => `<button class="fishsq shopsq${s.have ? ' owned' : ''}${s.locked || (!s.have && have < s.price) ? ' cant' : ''}" data-fshopitem="${esc(s.id)}" aria-label="${esc(s.name)}" style="background-image:url(${SPRITES.equipButton})"><img alt="" src="${s.icon}"${iconSize(s.it || {iconW: 11, iconH: 11})}>${s.have ? '<i class="sqtick">✓</i>' : `<i class="sqprice">${fmt(s.price)}</i>`}</button>`).join('');
      body = `${this.waterId() === 'lake' ? UI.buy('shoreopen', 'Build up the shore', {wide: true}) : ''}<div class="shopgrid">${squares}</div><p class="sockinfo"><small>Tap one to see it. Scroll sideways for more.</small></p>`;
    } else if(cur === 'tasks'){
      body = UI.list('', this.daily().tasks.map(t2 => UI.row({icon: `<img alt="" src="${tk.icon}"${iconSize(tk)}>`, name: esc(this.taskText(t2)), cls: t2.done ? 'done' : '',
        sub: t2.done ? 'Done!' : `${Math.min(t2.got, t2.n)} / ${t2.n}`, right: `<span class="lright g">+${T(t2.pay)}</span>`})).join(''));
    } else {
      const log = this.log(), trades = CFG.fishItems.filter(k => log[k.id]?.n).map(k => { const n = this.tradeN(k), own = S.inv[k.id] || 0;
        return UI.row({icon: `<img alt="" src="${k.icon}"${iconSize(k)}>`, name: `${n} ${esc(k.name)}`, sub: `You have ${fmt(own)}`, right: UI.buy('ftrade', T(1), {value: k.id, off: own < n})}); }).join('');
      body = trades ? UI.list('', trades) : '<div class="stub">Catch some fish first.</div>';
    }
    // The bar on top: your tickets and today's market; where tickets come from is behind the ? button.
    screenBody().innerHTML = `<div class="furnace baitwin fishshopwin">${UI.top([T(fmt(have)), {html: `<small>${esc(this.marketText())}</small>`, wide: true}],
        'Earn fish tickets fishing (new kinds, records, medals, trophies, perfect hooks, bottles, crates, ticket spots, these tasks) or find them in chests, slimes, the Dungeon, nests, traps and orders. Bait is used up as fish are hooked; rods, lures and the lantern are kept.')}
      ${tabs}<div class="tabscroll">${body}</div></div>`;
  },
  // A thing in the shop: its little window by its square.
  shopItem(id, anchor){
    const s = this.shopItems().find(x => x.id === id); if(!s) return;
    const tk = itemOf('fishTicket'), have = this.tickets();
    SLOTPOP.custom(anchor, s.name, `<div class="popin fishpage"><div class="fphead"><img alt="" src="${s.icon}"${iconSize(s.it || {iconW: 11, iconH: 11})}></div><p>${esc(s.info)}</p>
      <div class="wbtns">${UI.buy('fshop', s.have ? 'Owned' : `${fmt(s.price)} <img alt="" src="${tk.icon}"${iconSize(tk)}>`, {value: s.id, off: s.have || s.locked || have < s.price})}</div></div>`);
  },
  buy(id){
    const s = this.shopItems().find(x => x.id === id); if(!s || s.have || s.locked || this.tickets() < s.price) return;
    S.inv.fishTicket -= s.price;
    if(s.tackle){ const t = s.tackle; S.inv.fishScale = (S.inv.fishScale || 0) - (t.scales || 0); this.tackleData().own[t.id] = 1; this.useTackle(this.P().tackle.lines.includes(t) ? 'line' : 'hook', t.id); }
    else if(id === 'boat'){ S.fishBoat = 1; INBOX.add?.('Your own boat', 'It waits by the bridge: walk onto the bridge and board it.'); }
    else if(id === 'lantern') S.fishLantern = 1;   // (you carry it: a glow round you at night)
    else { gain(id, s.n); if(s.it?.shape === 'rod' && (ROD.list().indexOf(s.it) > ROD.list().indexOf(ROD.current()))) S.rod = id; }
    drawCounters(); renderInventory(); ROD.update?.(); save(); this.drawButtons(); SLOTPOP.close(); this.openShop(true); buzz?.(20, 'drop');
  },
  // ---- Finding the way: a path over the map's cells (round the water on foot, round the land in the boat) ----
  // goTo(p): sets this.rowTo to the first stop and this.route to the rest; false if there's no way there.
  goTo(p){
    const M = this.map(), m = this.me, mode = m.mode, ok = i => { const c = M.grid[i]; return mode === 'boat' ? c === 2 || (c === 3 && !!M.under[i]) : c === 2 ? this.winter() : this.isLand(c) && !M.block[i]; };
    const from = this.cellOf(m.x, m.d), to = this.cellOf(p.x, p.d);
    if(to < 0 || !ok(to)) return false;
    if(this.lineClear(m, p)){ this.rowTo = p; this.route = []; return true; }
    const prev = new Int32Array(M.grid.length).fill(-1), q = [from]; prev[from] = from;
    while(q.length){ const i = q.shift(); if(i === to) break; const c = i % M.cols, r = (i - c) / M.cols;
      for(const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]){
        const nc = c + a, nr = r + b, j = nr * M.cols + nc; if(nc < 0 || nr < 0 || nc >= M.cols || nr >= M.rows || prev[j] >= 0 || !ok(j)) continue;
        if(a && b && (!ok(r * M.cols + nc) || !ok(nr * M.cols + c))) continue;   // (no cutting corners)
        prev[j] = i; q.push(j); } }
    if(prev[to] < 0) return false;
    const cells = []; for(let i = to; i !== from; i = prev[i]) cells.unshift(i);
    const pts = cells.map(i => { const c = i % M.cols; return this.center(c, (i - c) / M.cols); }); pts[pts.length - 1] = p;
    // (shortcuts: from each stop, straight on to the furthest one in clear view)
    const route = []; let at = m;
    for(let k = 0; k < pts.length;){ let far = k; for(let j = pts.length - 1; j > k; j--) if(this.lineClear(at, pts[j])){ far = j; break; } route.push(pts[far]); at = pts[far]; k = far + 1; }
    this.rowTo = route.shift(); this.route = route; return true;
  },
  lineClear(a, b){ const n = Math.ceil(Math.hypot(b.x - a.x, b.d - a.d) / 4); for(let k = 1; k <= n; k++) if(!this.walkable(a.x + (b.x - a.x) * k / n, a.d + (b.d - a.d) * k / n)) return false; return true; },
  // ---- Moving: the boat has weight ----
  // Your input (dragging: this.steer = {turn: -1..1, row: 0..1}), or rowing yourself to the buoy (this.rowTo), or
  // turning to face your line (this.turnTo). Rowing comes in strokes: each pushes the boat on (and splashes the
  // oars), between them it glides and the water slows it. Turning eases in and out, and works best while moving.
  move(dt){
    const m = this.me, A = this.P().lake, top = this.speed(), boat = m.mode === 'boat', ice = !boat && this.at(m.x, m.d) === 2;
    const drag = boat ? A.waterDrag : ice ? A.iceDrag : this.P().landDrag;
    let turn = 0, row = 0;
    if(m.sitting){ if(this.stick || this.joyVec || this.rowTo) this.stand(); else { m.v = 0; m.moving = false; return; } }   // (on the bench: moving gets you up)
    if(this.joyVec){   // (the joystick: turn to the way pushed, from the camera's view, and go once facing roughly that way)
      const J = this.joyVec, want = this.yaw + Math.atan2(J.x, J.y), diff = this.angleDiff(want);
      turn = Math.max(-1, Math.min(1, diff * 3)); row = J.m * Math.max(0, Math.cos(diff)); this.rowTo = null; this.route = null; this.turnTo = null; this.shopOnArrive = false; }
    else if(this.stick){   // (the stick: forward or back the way the camera looks; you turn to face that way first)
      row = this.stick; turn = Math.max(-1, Math.min(1, this.angleDiff(this.yaw) * 2.5)); this.rowTo = null; this.route = null; this.turnTo = null; this.shopOnArrive = false; }
    else if(this.steer){ turn = this.steer.turn; row = this.steer.row; this.rowTo = null; this.route = null; this.turnTo = null; this.shopOnArrive = false; }
    else if(this.rowTo){
      const dist = Math.hypot(this.rowTo.x - m.x, this.rowTo.d - m.d), diff = this.angleDiff(this.angleTo(this.rowTo));
      turn = Math.max(-1, Math.min(1, diff * 2.5));
      const stopIn = Math.max(0, m.v) / drag, last = !this.route?.length;   // (how far it would glide from here; the last stop?)
      row = !last || dist > stopIn + 4 ? (Math.abs(diff) < 1.1 ? 1 : 0.25) : 0;   // (stop and glide in, at the last stop)
      if(!last && dist < 9) this.rowTo = this.route.shift();
      else if(last && (dist < 3 || (row === 0 && m.v < 1.5))){ this.rowTo = null; if(this.shopOnArrive){ this.shopOnArrive = false; this.openShop(); } }
    } else if(this.turnTo != null){
      const diff = this.angleDiff(this.turnTo); turn = Math.max(-1, Math.min(1, diff * 3)); if(Math.abs(diff) < 0.01){ this.turnTo = null; turn = 0; }
    }
    if(row < 0) row *= this.L.backSpeed || 0.5;   // (going back: slower)
    if(row !== 0 && this.line && this.line.state !== 'reel' && this.line.state !== 'land'){ this.scare(this.line.fish); this.line = null; this.hint(); }   // (rowing off reels your line in)
    // Speed: on foot, steady steps (stopping soon on grass, sliding on the ice); in the boat, a steady glide that eases
    // up to speed and drifts to a stop (the oars sweep round as you row, just for show, leaving ripples).
    if(!boat){ if(row !== 0) m.v += (row * top - m.v) * Math.min(1, dt * A.footStart); else m.v *= Math.exp(-(this.winter() ? drag : Math.max(drag, A.footStop)) * dt); if(row !== 0) m.walk += dt; }
    else {
      if(row !== 0){ m.v += (row * top - m.v) * Math.min(1, dt * A.boatStart); m.stroke += dt / A.strokeEvery; if(m.stroke >= 1){ m.stroke -= 1; this.oarSplash(); } }
      else { m.v *= Math.exp(-A.waterDrag * dt); m.stroke = Math.max(0, m.stroke - dt * 2); }
    }
    m.moving = row !== 0;
    // Turning: eased in and out; slower standing still (a paddle round), quicker under way.
    const want = turn * A.turn * (!boat ? 1.9 : 0.55 + 0.45 * Math.min(1, Math.abs(m.v) / 12));
    m.w += (want - m.w) * Math.min(1, dt * (boat ? 5 : 20)); m.heading += m.w * dt;
    // Moving, but only where you can be: sliding along an edge; a boat bumps off the bank, softly.
    // (blocked straight ahead: try a little to either side, then further, so you slide along the edge)
    if(!this.walkable(m.x, m.d)) this.unstick();
    const step = m.v * dt; let moved = false;
    if(Math.abs(step) > 1e-4) for(const a of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.45, -1.45]){
      const h = m.heading + a, s = step * Math.cos(a), nx = m.x + Math.sin(h) * s, nd = m.d + Math.cos(h) * s;
      if(this.walkable(nx, nd) && this.walkable(m.x + Math.sin(h) * s * 2.5, m.d + Math.cos(h) * s * 2.5) || (a === 0 && this.walkable(nx, nd) && !boat)){ m.x = nx; m.d = nd; moved = true; if(a && !boat) m.v *= 0.97; break; }
    }
    if(!moved && Math.abs(step) > 1e-4){ if(boat && Math.abs(m.v) > 4){ this.shake = Math.max(this.shake, 0.08); this.splash(m.x, m.d, 4); buzz?.(12, 'tap'); } m.v *= boat ? -0.3 : 0; if(this.rowTo && !this.route?.length && !this.shopOnArrive) this.rowTo = null; }
  },
  // How far ahead of you the bow's tip is on the water.
  bowAhead(){ return 5; },
  // Somehow inside something you can't be in (the water on foot, the land in the boat): back to the nearest cell you can.
  unstick(){
    const M = this.map(), m = this.me; let best = null, e = 1e9;
    for(let r = 0; r < M.rows; r++) for(let c = 0; c < M.cols; c++){ const p = this.center(c, r); if(!this.walkable(p.x, p.d)) continue; const k = Math.hypot(p.x - m.x, p.d - m.d); if(k < e){ e = k; best = p; } }
    if(best){ m.x = best.x; m.d = best.d; m.v = 0; }
  },
  angleDiff(to){ const h = this.me.heading; return Math.atan2(Math.sin(to - h), Math.cos(to - h)); },
  // An oar stroke: a ring and a little splash each side (no lurch: the boat glides steadily).
  oarSplash(){
    const m = this.me, fx = Math.sin(m.heading), fd = Math.cos(m.heading);
    const ahead = this.bowAhead() - 4, side = 9;
    for(const s of [-1, 1]){ const x = m.x + fd * s * side + fx * ahead, d = m.d - fx * s * side + fd * ahead; this.splash(x, d, 2); this.ripple(x, d); }
  },
  // A new press while reeling: while the fish fights back, a tap gives it line (the tension eases, it gets a little
  // further off); a jumper at the top of its leap gives a burst.
  press(){
    const c = this.line, F = c?.fs; if(!F) return;
    const fighting = c.phase === 'pull' || (c.phase === 'jump' && c.pt / F.jump > 0.6);
    if(fighting){ const B = this.P().fightBack; c.tension = Math.max(0, c.tension - B.ease); c.progress = Math.max(0.01, c.progress - B.give); c.gave = (c.gave || 0) + 1; this.ripple(this.reelAt(c).x, this.reelAt(c).d); buzz?.(8, 'tap'); }
    if(c.phase !== 'jump' || c.burst) return;
    const u = c.pt / F.jump;
    if(u >= F.apex[0] && u <= F.apex[1]){ c.burst = true; c.progress += F.burst; c.tension = Math.max(0, c.tension - 0.3); this.pop('Nice!', '#7fe07f'); buzz?.(20, 'tap'); }
  },
  // The point on the water under a spot on the screen (world x, y; y is minus how far out).
  unproject(sx, sy, h = -this.L.pitDepth){   // (h: the height to meet: the water, or 0 for the ground)
    const sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch), C = this.cam; if(!C) return null;
    const dyc = (this.h / 2 - sy) / this.camF, vy = dyc * cp - sp; if(vy >= -1e-4) return null;
    const t = (this.camEye + (this.camZ || 0) - h) / -vy, fwd = (dyc * sp + cp) * t, right = (sx - this.w / 2) / this.camF * t, Y = this.yaw;
    return {x: C.x + Math.sin(Y) * fwd + Math.cos(Y) * right, y: C.y - Math.cos(Y) * fwd + Math.sin(Y) * right};
  },
  angleTo(p){ const m = this.me; return Math.atan2(p.x - m.x, p.d - m.d); },
  turn(to, rate){ const m = this.me, diff = Math.atan2(Math.sin(to - m.heading), Math.cos(to - m.heading)), s = Math.sign(diff) * Math.min(Math.abs(diff), rate); m.heading += s; return Math.abs(diff); },
  waitTime(){
    const [a, b] = this.P().biteWait, P = this.P(), ch = 1;
    return (a + Math.random() * (b - a)) * (this.bait()?.bite || 1) * (this.lure()?.lure.bite || 1) * this.line_().bite * (1 - (1 - P.rainBite) * this.rain()) * ch * SHORE.nightBite()
      * (1 + P.pressure.per * (this.line ? this.pressureAt(this.line.x, this.line.d) : 0))   // (fished out a bit: slower)
      / BOOSTS.mult('bite') / this.eventBite()   // (an Angler's breakfast; a water event)
      * this.restBite();   // (rested on the bench: quicker)
  },
  // Cast at (x, d): out to your reach at most. aim: a fish you tapped (it comes if it's free).
  cast(x, d, aim){
    const m = this.me, R = this.reach(), dx = x - m.x, dd = d - m.d, dist = Math.hypot(dx, dd) || 1;
    let far = false; if(dist > R){ x = m.x + dx / dist * R; d = m.d + dd / dist * R; far = true; }
    // (it has to land in the water: back along the line toward you to the last bit of water)
    if(!this.isWater(x, d)){ const len = Math.min(dist, R); let ok = false; for(let k = len; k > 0; k -= 2){ const px = m.x + dx / dist * k, pd = m.d + dd / dist * k; if(this.isWater(px, pd)){ x = px; d = pd; ok = true; break; } } if(!ok) return this.hint('Too far from the water'); }
    this.rowTo = null; this.turnTo = this.angleTo({x, d});   // (you turn to face your line)
    this.line = {x, d, state: 'fly', t: 0.35, fish: null, odd: false, aim: aim && Math.hypot(aim.x - x, aim.d - d) < 30 ? aim : null};
    if(this.winter()) (this.holes ||= []).push({x, d, t: 0}), this.holes.length > 8 && this.holes.shift();
    const where = this.waterText(x, d) + (this.pressureAt(x, d) >= 3 ? ': fished out a bit' : '');
    this.hint(far ? 'Out of reach: a better rod casts further' : (this.winter() ? 'A hole in the ice. Wait for a bite...' : 'Wait for a bite...') + (where ? ` (${where})` : ''));
  },
  hook(){
    const c = this.line, P = this.P(), b = this.bait();
    if(b){ S.inv[b.item]--; if(!(S.inv[b.item] > 0)) S.bait = null; this.drawButtons(); renderInventory(); }
    const k = c.fish?.kind, since = P.biteWindow - c.t, perfect = since <= P.perfect * this.hook_().perfect, good = !perfect && since <= P.strike.good * P.biteWindow;
    const power = c.odd ? 0.3 : c.fish.trophy?.boss ? c.fish.trophy.power : k.pull * (c.fish.trophy ? P.trophy.power : 1) * (this.suits(k) ? this.lure().lure.ease : 1);
    const fs = c.odd ? null : P.fights[k.fight] || P.fights.heavy;
    c.end = null; Object.assign(c, {state: 'reel', progress: P.startProgress + (perfect ? P.perfectBoost : good ? 0 : -P.strike.lateDrop), tension: 0, power, fs, phase: 'calm', pt: 0, sway: 0, swayTo: 0,
                      calm: perfect ? P.strike.calmSeconds : 0, slack: 0,
                      next: fs ? this.rnd(fs.every) : 99, from: {x: c.fish ? c.fish.x : c.x, d: c.fish ? c.fish.d : c.d}, oddId: c.odd ? this.oddRoll() : null});
    this.splash(c.from.x, c.from.d, 6);
    if(perfect){ const t1 = Math.random() < this.T().perfect; if(t1) gain('fishTicket', 1); this.pop(t1 ? 'Perfect hook! +1 ticket' : 'Perfect hook!', '#ffd84a'); buzz?.(25, 'tap'); }
    else this.pop(good ? 'Good hook' : 'Late!', good ? '#ffffff' : '#ff9a7a');
    this.hint(fs ? `${fs.name}! ${fs.text}` : 'Hold to reel: keep the line in the green, never slack or red');
  },
  rnd([a, b]){ return a + Math.random() * (b - a); },
  // Where the thing on your line is while reeling: from where it bit, in to the shore at your feet.
  reelAt(c){ const k = Math.max(0, Math.min(1, c.progress)), e = this.me.mode === 'boat' ? this.reelEnd(c) : (c.end ||= this.reelEnd(c)); return {x: c.from.x + (e.x - c.from.x) * k + (c.sway || 0), d: c.from.d + (e.d - c.from.d) * k}; },
  // Where a catch comes in to: beside the boat, or (on foot) the water's edge nearest you.
  reelEnd(c){
    const m = this.me; if(m.mode === 'boat') return {x: m.x + Math.sin(m.heading) * 6, d: m.d + Math.cos(m.heading) * 6};
    const dx = c.from.x - m.x, dd = c.from.d - m.d, n = Math.hypot(dx, dd) || 1;
    for(let k = 0; k < n; k += 2){ const x = m.x + dx / n * k, d = m.d + dd / n * k; if(this.isWater(x, d)) return {x, d}; }
    return {...c.from};
  },
  // Reeled all the way in: a moment in the net, then into the Inventory.
  landed(c){
    this.line = null; this.held = false;
    if(c.odd && c.oddId === 'oldCrate'){ SKILLS.add('fishing', 5); this.card(itemOf('oldCrate'), 'An old crate!', this.crateOpen()); }
    else if(c.odd){
      gain(c.oddId); const odd = this.log().odd ||= {}; odd[c.oddId] = (odd[c.oddId] || 0) + 1; SKILLS.add('fishing', 5);
      this.card(itemOf(c.oddId), 'Something odd!', '');
    } else {
      const f = c.fish, k = f.kind, P = this.P(), big = (this.bait()?.big || 1) * BOOSTS.mult('bigFish');
      const hb = f.hot && this.A().kinds[f.hot].big || 1;   // (from under the diving birds: bigger)
      const [a, b] = k.kg, kg = f.trophy ? f.trophy.kg : f.back ? this.grown(f.back) : Math.round(Math.min(b * big * hb, a + (b - a) * Math.random() ** 2 * big * hb) * 100) / 100;
      (this.pressed ||= []).push({x: c.from.x, d: c.from.d, t: performance.now() / 1000});   // (fishing pressure here)
      if(f.back){ S.fishReleased = this.released().filter(e => e !== f.back); }
      const before = this.medalFor(k, this.log()[k.id]?.kg || 0);
      this.remove(f); gain(k.id);
      const look = f.trophy ? null : this.rollVariant(k);   // (now and then a shiny or sparkling one: 08c3)
      if(Math.random() < BONUS.of('fish') / 100) gain(k.id);
      const news = this.note(k.id, kg), after = this.medalFor(k, this.log()[k.id].kg); this.onCatch(k, kg, c.from);   // (the journal, achievements: 08c2)
      SKILLS.add('fishing', k.xp * (news === 'new' ? 3 : 1) * (f.trophy ? 5 : 1));
      const C = this.contest(), contest = C.kind === k.id && kg > C.best; if(contest) C.best = kg;
      let lines = look ? [this.gotVariant(look, k)] : [];
      if(f.trophy?.boss) FISHBOSS.landed(f, kg, lines); else FISHBOSS.fill(k);   // (a boss fish: its reward; any other catch fills the boss bar)
      if(f.trophy && !f.trophy.boss){ (S.fishTrophies ||= {})[f.trophy.name] = kg; const R = P.trophy.reward; S.gold += R.gold; drawCounters(); if(R.chest) gain('chest', R.chest); if(R.gem) gain(FINDS.gem().id, R.gem);
        lines.push(`Trophy! ${f.trophy.name}`, `+${fmt(R.gold)} gold, a treasure chest and a gem`); INBOX.add(`Trophy fish: ${f.trophy.name}`, `${kg} kg ${k.name}`, k); }
      const mat = this.materials(k, kg); if(mat) lines.push(mat);
      if(f.back) lines.push(`One you let go: it grew from ${f.back.kg} kg!`);
      if(news === 'new') lines.push('New in your log!'); else if(news === 'record') lines.push('A new record!'); else if(this.log()[k.id].kg) lines.push(`Your best: ${this.log()[k.id].kg} kg`);
      if(after && after !== before) lines.push(`${after[0].toUpperCase() + after.slice(1)} medal!`);
      if(contest) lines.push(`Contest: your best this week!`);
      // (fish tickets this catch earned: new kind and milestones (in note), a record, new medals, a trophy, a ticket
      // spot, daily tasks)
      const T = this.T();
      if(news === 'record') this.giveTickets(T.record, 'record');
      { const order = ['bronze', 'silver', 'gold']; for(let i = order.indexOf(before) + 1; i <= order.indexOf(after); i++) this.giveTickets(T.medal[order[i]], `${order[i]} medal`); }
      if(f.trophy && !f.trophy.boss) this.giveTickets(T.trophy, 'trophy');
      if(this.inSpot(c.from.x, c.from.d)) this.giveTickets(1, 'ticket spot');
      this.dailyCatch(k, kg);
      const tl = this.ticketLine(); if(tl) lines.push(tl);
      // Show it off: the camera comes in, you turn round and hold it up; the card comes after.
      this.pending = f.trophy ? null : {id: k.id, kg, medal: !!after};   // (Keep or Release on the card: not for a trophy)
      const card = () => this.card(this.variantItem(k, look), `${look ? this.variants()[look].name + ' ' : ''}${f.trophy ? f.trophy.name : k.name}, ${kg} kg`, lines.join('\n'), after !== before ? after : null, !f.trophy);   // (a medal only when it's new)
      this.showcase = {t: 0, kind: k, name: f.trophy ? f.trophy.name : k.name, kg, isNew: news === 'new', record: news === 'record', trophy: !!f.trophy, look, medal: after !== before ? after : null, yaw: this.yaw, from: Math.PI - (this.me.heading - this.yaw), card};
      this.rowTo = null; this.route = null; this.steer = null; this.me.v = 0;
    }
    renderInventory(); save();
  },
  // The catch card (top middle): its picture, name and size, what's new, for a moment.
  // ask: with Keep and Release buttons (no answer in time keeps it).
  card(item, title, text, medal, ask){
    const el = $('pondCard'); clearTimeout(this.cardT);
    el.innerHTML = `<img alt="" src="${item.icon}"${iconSize(item, true)}><div><b>${esc(title)}</b>${medal ? this.medalImg(medal) : ''}${text ? `<small>${esc(text).replace(/\n/g, '<br>')}</small>` : ''}${ask ? '<span class="pcbtns"><button class="buy" data-fkeep="1">Keep</button><button class="buy" data-frelease="1">Release</button></span>' : ''}</div>`;
    el.classList.toggle('ask', !!ask); if(!ask) this.pending = null;
    if(item.sparkle) SPARKLE.on(el.querySelector('img'), el);   // (a sparkling fish: the sparkles on it)
    el.hidden = false; this.cardT = setTimeout(() => { el.hidden = true; el.classList.remove('ask'); this.pending = null; }, ask ? this.P().release.seconds * 1000 : 2800);
    buzz?.(30, 'drop');
  },
  lost(text){ const c = this.line; this.scare(c?.fish); this.line = null; this.held = false; this.hint(text); },

  stepLine(dt){
    const c = this.line, P = this.P();
    if(!c) return;
    if(c.state === 'fly'){ if((c.t -= dt) <= 0){ if(this.castLanded(c)) return; this.castSpot(c); c.state = 'wait'; c.t = this.waitTime() * (c.hot ? this.A().kinds[c.hot].bite : 1); this.ripple(c.x, c.d); this.splash(c.x, c.d, 4); } return; }
    if(c.state === 'wait'){
      if((c.t -= dt) > 0) return;
      if(!c.oddTried){ c.oddTried = true; if(Math.random() < P.oddChance) return Object.assign(c, {state: 'nibble', odd: true, t: this.nibbleTime()}); }   // (an odd catch: one chance a cast)
      if(c.hot && !c.hotFish){ c.hotFish = true;   // (a spot: a fish of its kind swims right in: baitfish bring rarer ones)
        const H = this.A().kinds[c.hot], nf = this.newFish({x: c.x, d: c.d}); if(H.rare){ const k2 = this.roll(this.bait(), {rare: H.rare}); nf.kind = k2; nf.band = this.band(k2); }
        nf.x = c.x + (Math.random() - 0.5) * 16; nf.d = c.d + (Math.random() - 0.5) * 10; if(!this.isWater(nf.x, nf.d)){ nf.x = c.x; nf.d = c.d; } nf.hot = c.hot; this.fish.push(nf); c.aim = nf; }
      const shore = this.me.mode !== 'boat' && !this.winter() && !SHORE.deepFromPier(), f = c.aim && this.fish.includes(c.aim) && !c.aim.target && !(c.aim.wary > 0) && !(shore && c.aim.kind.boat && !c.aim.trophy?.boss) ? c.aim : this.nearest(c.x, c.d, 90, shore);
      if(!f){ c.t = 1; if((c.empty = (c.empty || 0) + 1) === 8) this.hint(`Nothing's biting here. Fish gather where they like: try ${this.habitatAt(c.x, c.d) === 'open' ? 'the reeds, the bridge or a drop-off' : 'somewhere else'}`); return; }
      c.fish = f; f.target = {x: c.x, d: c.d}; c.state = 'come';
    } else if(c.state === 'come'){
      if(!this.fish.includes(c.fish)){ Object.assign(c, {state: 'wait', t: 1, fish: null}); return; }
      if(Math.hypot(c.fish.x - c.x, c.fish.d - c.d) < 3) Object.assign(c, {state: 'nibble', t: this.nibbleTime()});
    } else if(c.state === 'nibble'){
      if((c.t -= dt) <= 0){ c.state = 'bite'; c.t = P.biteWindow; this.hint('Tap now!'); this.ripple(c.x, c.d); buzz?.(15, 'tap'); }
    } else if(c.state === 'bite'){
      if((c.t -= dt) <= 0){ this.hint('It got away...'); this.scare(c.fish); Object.assign(c, {state: 'wait', t: this.waitTime(), fish: null, odd: false}); }
    } else if(c.state === 'reel') this.fight(c, dt);
    else if(c.state === 'land'){ if((c.t -= dt) <= 0) this.landed(c); }
  },
  // The fight: calm between pulls; each pull is warned ("tell"), then the fish pulls its own way.
  fight(c, dt){
    const P = this.P(), F = c.fs, held = this.held, rod = ROD.speed();
    const hk = F ? (this.hook_().fights[c.fish?.kind.fight] || 1) : 1, ln = this.line_();   // (your tackle: the hook against this fight, the line's strength)
    let reel = P.reel * rod / Math.max(0.5, c.power) * hk, tUp = P.tensionUp * ln.tension, slip = P.slip * c.power * 0.5 / hk;
    if(F){
      if(c.phase === 'calm'){ if((c.next -= dt) <= 0){ c.phase = 'tell'; c.pt = F.tell; this.ripple(this.reelAt(c).x, this.reelAt(c).d); buzz?.(P.buzz.tell, 'tap'); } }
      else if(c.phase === 'tell'){ if((c.pt -= dt) <= 0){ if(c.fs === P.fights.jumper){ c.phase = 'jump'; c.pt = 0; c.burst = false; this.splash(this.reelAt(c).x, this.reelAt(c).d, 8); buzz?.(P.buzz.jump, 'tap'); } else { c.phase = 'pull'; c.pt = this.rnd(F.pull); c.swayTo = (Math.random() < 0.5 ? -1 : 1) * (F.sway || 4); } } }
      else if(c.phase === 'pull'){   // (it fights back: the line tightens even if you let go: tap to give it line, see press)
        reel *= 0.4; const fb = P.pullTension * c.power * F.tension * ln.tension; tUp += fb; slip *= 2 * F.slip; if(!held) c.tension += fb * P.fightBack.fightRise * dt;
        if(!c.fbHint){ c.fbHint = true; this.hint('It fights back! Tap to give it line'); }
        if((c.pt -= dt) <= 0){ c.swayTo = 0; c.fbHint = false; this.hint('Hold to reel in'); if(F.tired){ c.phase = 'tired'; c.pt = F.tired; } else { c.phase = 'calm'; c.next = this.rnd(F.every); } }
      } else if(c.phase === 'tired'){ reel *= F.tiredReel; if((c.pt -= dt) <= 0){ c.phase = 'calm'; c.next = this.rnd(F.every); } }
      else if(c.phase === 'jump'){
        c.pt += dt; const u = c.pt / F.jump; reel *= 0.5; if(u > 0.6){ const fb = P.pullTension * c.power * F.tension * ln.tension; tUp += fb; if(!held) c.tension += fb * P.fightBack.fightRise * dt; }
        if(u >= 1){ c.phase = 'calm'; c.next = this.rnd(F.every); this.splash(this.reelAt(c).x, this.reelAt(c).d, 10); this.ripple(this.reelAt(c).x, this.reelAt(c).d); }
      }
      if(F.drag) c.progress -= F.drag * dt;
      c.sway += (c.swayTo - c.sway) * Math.min(1, dt * 6);
    }
    const TP = P.tensionPlay, sweet = c.tension >= TP.sweet[0] && c.tension <= TP.sweet[1];
    c.fighting = !!F && (c.phase === 'pull' || (c.phase === 'jump' && c.pt / F.jump > 0.6));
    if(c.calm > 0){ c.calm -= dt; tUp *= P.strike.calmTension; }   // (a perfect hook: a calm start)
    if(held){ c.progress += reel * (sweet ? TP.sweetBonus : 1) * dt; c.tension += tUp * dt; }
    // (let go: the line eases off and it slips back a little; but while it fights back the line stays tight, and it
    // takes less line by itself: your taps give it line, see press)
    else if(c.fighting) c.progress -= slip * 0.3 * dt;
    else { c.tension = Math.max(0, c.tension - P.tensionDown * dt); c.progress -= slip * dt; }
    // Slack while it runs or leaps: long enough and it throws the hook.
    const running = c.phase === 'pull' || c.phase === 'jump';
    c.slack = running && c.tension < TP.slackBelow ? c.slack + dt : Math.max(0, c.slack - dt * 2);
    if(c.slack >= TP.slackSeconds){ buzz?.(P.buzz.gone, 'tap'); return this.lost('Slack line: it threw the hook!'); }
    // (a buzz when the line gets tense: once, until it eases off again)
    if(c.tension >= P.buzz.tense){ if(!c.tight){ c.tight = true; buzz?.(P.buzz.tight, 'tap'); } } else if(c.tension < P.buzz.tense - 0.15) c.tight = false;
    const at = this.reelAt(c);
    if(c.fish) Object.assign(c.fish, {x: at.x, d: at.d, shake: c.phase === 'tell' || c.phase === 'pull' ? 0.1 : 0});
    if(c.tension >= 1){ buzz?.(P.buzz.snap, 'tap'); return this.lost('The line snapped!'); }
    if(c.progress <= 0){ buzz?.(P.buzz.gone, 'tap'); return this.lost('It got away...'); }
    if(c.progress >= 1){ c.state = 'land'; c.t = 0.6; this.splash(at.x, 2, 8); this.hint(''); }
  },
  nibbleTime(){ const [a, b] = this.P().nibbleSeconds; return a + Math.random() * (b - a); },

  // ---- Boats: Workers rowing about and fishing (winter: standing on the ice), each with a job ----
  // A boat rower's trait (CFG.fishing.boatTraits), picked the first time it's asked for.
  // Each water has its own boats (bought there, in the fishing Upgrades: fishWorker for the lake, fishWorker_<water>
  // for the others), and only the boats of the water you've picked fish: the others wait at their moorings.
  // Their jobs and traits are kept per water too (the lake's in S.boatJobs and S.boatTraits, as before).
  crewId(w = this.waterId()){ return w === 'lake' ? 'fishWorker' : 'fishWorker_' + w; },
  crew(){ return Math.min(owned(this.crewId()), JOBCREW.fedCount('fish')); },   // (each boat needs a fed Fishing Worker: see JOBCREW)
  crewList(key){ const w = this.waterId(); if(w === 'lake') return S[key] ||= []; const o = S[key + 'At'] ||= {}; return o[w] ||= []; },
  boatTrait(k){ const L = this.P().boatTraits, T = this.crewList('boatTraits'); if(!L.some(t => t.id === T[k])) T[k] = L[randomInt(L.length)].id; return L.find(t => t.id === T[k]); },
  // × how long boat k takes for a catch now (its trait; away: while you're away from the lake).
  boatTime(k, away){ const t = this.boatTrait(k), n = this.night() > 0.5; return (t.time || 1) * ((n ? t.night : t.day) || 1) * (away ? t.away || 1 : 1) * SHORE.boatTime(); },   // (the Shore's boathouse: faster)
  job(k){ const J = this.P().boatJobs, L = this.crewList('boatJobs'); return J[L[k]] ? L[k] : 'line'; },
  syncBoats(){
    const n = this.crew();   // (this water's own boats)
    while(this.boats.length < n){
      const i = this.boats.length, spot = this.freeSpot();
      this.boats.push({...spot, tx: spot.x, td: spot.d, k: i, look: i % CFG.workerSprite.colors.length, face: (i * 3 + 1) % CFG.workerSprite.faces.length, state: 'wait', t: 1 + i, h: i * 2.1});
    }
    if(this.boats.length > n){ for(const b of this.boats.slice(n)) this.scare(b.fish); this.boats.length = n; }
  },
  freeSpot(me){
    // Open water (the deep line further out), reachable in a straight line, away from the other boats.
    const max = this.map().max, J = me ? this.P().boatJobs[this.job(me.k)] : null, band = [J?.minDepth ? max * J.minDepth : 25, max];
    let best = null, far = -1;
    for(let k = 0; k < 16; k++){
      const s = this.spotIn(band);
      if(me && !this.clearPath(me, s)) continue;
      const gap = Math.min(...this.boats.filter(b => b !== me).map(b => Math.hypot(b.tx - s.x, b.td - s.d)), 999);
      if(gap > far){ far = gap; best = s; }
    }
    return best || (me ? {x: me.x, d: me.d} : this.spotIn(band));
  },
  clearPath(a, b){ const n = Math.ceil(Math.hypot(b.x - a.x, b.d - a.d) / 5); for(let k = 1; k <= n; k++){ if(!this.isWater(a.x + (b.x - a.x) * k / n, a.d + (b.d - a.d) * k / n)) return false; } return true; },
  stepBoats(dt){
    const B = this.P().boat, J = this.P().boatJobs;
    for(const b of this.boats){
      const job = J[this.job(b.k)];
      if(b.state === 'row'){
        const dx = b.tx - b.x, dd = b.td - b.d, dist = Math.hypot(dx, dd), s = Math.min(dist, B.speed * dt * (this.winter() ? 1.5 : 1) * (this.boatTrait(b.k).row || 1));
        if(dist > 0.5){ b.x += dx / dist * s; b.d += dd / dist * s; const to = Math.atan2(dx, dd), turn = ((to - (b.h ?? to)) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI; b.h = (b.h ?? to) + turn * Math.min(1, dt * 4); }
        else { b.state = 'fish'; b.t = this.rnd(B.catchSeconds) * job.every * this.boatTime(b.k); b.hook = {x: b.x + Math.cos(b.h || 0) * 14, d: b.d - Math.sin(b.h || 0) * 14};   /* (over its right side) */ if(!this.isWater(b.hook.x, b.hook.d)) b.hook = {x: b.x, d: b.d + 2}; }
      } else if(b.state === 'fish'){
        if((b.t -= dt) > 0) continue;
        if(this.job(b.k) === 'line'){
          const f = this.nearest(b.hook.x, b.hook.d, 70);
          if(!f){ b.t = 3; continue; }
          b.fish = f; f.target = {...b.hook}; b.state = 'come';
        } else { b.state = 'pull'; b.t = 0.9; b.fish = null; this.splash(b.hook.x, b.hook.d, 6); }
      } else if(b.state === 'come'){
        if(!this.fish.includes(b.fish)){ b.state = 'fish'; b.t = 2; b.fish = null; continue; }
        if(Math.hypot(b.fish.x - b.hook.x, b.fish.d - b.hook.d) < 3){ b.state = 'pull'; b.t = 0.9; this.splash(b.hook.x, b.hook.d, 5); }
      } else if(b.state === 'pull'){
        b.t -= dt; if(b.fish) b.fish.shake = 0.1;
        if(b.t <= 0){ b.fish ? this.caughtByBoat(b, b.fish) : this.jobCatch(b); b.fish = null; b.hook = null; b.state = 'wait'; b.t = 1.5; }
      } else if(b.state === 'wait'){
        if((b.t -= dt) <= 0){ const s = this.freeSpot(b); b.tx = s.x; b.td = s.d; b.state = 'row'; }
      }
    }
  },
  caughtByBoat(b, f){
    const k = f.kind; this.remove(f); gain(k.id); this.materials(k, null, this.P().materials.boat); if(Math.random() < this.T().boatJob * (this.boatTrait(b.k).tickets || 1)) this.giveTickets(1, 'boat'); this.flushTickets();
    SKILLS.add('fishing', Math.round(k.xp * this.P().boat.xpShare)); if(Math.random() < this.P().quest.boat) this.giveClue(`Boat ${b.k + 1}'s catch`);
    this.popAt(b.x, b.d, k); renderInventory(); save();
  },
  // A catch by a boat's job (net, deep line, treasure diver): what it brings up. Gives back [item, n] pairs.
  jobLoot(job, k = 0){
    const J = this.P().boatJobs[job], out = [], tr = this.boatTrait(k), rare = tr.rare || 1;
    if(job === 'net'){ const n = J.n[0] + randomInt(J.n[1] - J.n[0] + 1); for(let i = 0; i < n; i++) out.push([this.roll(null, {level: J.level, boat: true, rare}).id, 1]); }
    else if(job === 'deep') out.push([this.roll(null, {minDepth: J.minDepth, rare: J.rare * rare, boat: true}).id, 1]);
    else if(job === 'diver'){ const o = this.oddRoll(); if(o !== 'oldCrate') out.push([o, 1]); else if(Math.random() < this.T().crate.chance) out.push(['fishTicket', this.T().crate.n[0]]); if(Math.random() < J.chest) out.push(['chest', 1]); }
    else out.push([this.roll(null, {boat: true, rare}).id, 1]);
    if(Math.random() < this.T().boatJob * (tr.tickets || 1)) out.push(['fishTicket', 1]);   // (now and then a fish ticket comes up too)
    return out;
  },
  jobCatch(b){
    let xp = 0;
    for(const [id, n] of this.jobLoot(this.job(b.k), b.k)){ gain(id, n); const k = CFG.fishItems.find(x => x.id === id); if(k) xp += k.xp * this.P().boat.xpShare; else if(CFG.oddItems.some(o => o.id === id)){ const odd = this.log().odd ||= {}; odd[id] = (odd[id] || 0) + 1; xp += 3; }
      const it = itemOf(id); if(it) this.popAt(b.x, b.d, it); }
    if(xp) SKILLS.add('fishing', Math.round(xp));
    this.flushTickets(); renderInventory(); save();
  },
  popAt(x, d, item){ const p = this.proj(x, -d, 10); if(p) popUp(this.canvas, p.x, p.y - 8, item); },
  openBoat(b, cx, cy){
    const J = this.P().boatJobs, cur = this.job(b.k), rect = {left: cx - 10, right: cx + 10, top: cy - 10, bottom: cy + 10, width: 20, height: 20, x: cx - 10, y: cy - 10};
    const anchor = {getBoundingClientRect: () => rect, contains: () => false, closest: () => null};
    const tr = this.boatTrait(b.k);
    SLOTPOP.custom(anchor, `Boat ${b.k + 1}: ${J[cur].name}`, `<p class="sockinfo"><b>${esc(tr.name)}</b>: ${esc(tr.says)}</p><div class="poplist popin">${Object.entries(J).map(([id, j]) =>
      `<button class="poprow${id === cur ? ' on' : ''}" data-boatjob="${b.k}:${id}"${id === cur ? ' disabled' : ''}><span class="rtext"><b>${esc(j.name)}</b><small>${esc(j.text)}</small></span></button>`).join('')}</div>`);
  },
  setJob(v){ const [k, id] = v.split(':'); this.crewList('boatJobs')[+k] = id; save(); SLOTPOP.close(); const b = this.boats[+k]; if(b){ this.scare(b.fish); b.fish = null; b.state = 'wait'; b.t = 0.3; } },
  // Away from the fishing screen (or the game closed), the picked water's boats keep catching, each at its job's pace.
  awayEvery(k = 0){ const [a, b] = this.P().boat.catchSeconds; return ((a + b) / 2 + 6) * this.P().boatJobs[this.job(k)].every * this.boatTime(k, true); },
  catchAway(seconds){
    let xp = 0;
    for(let k = 0; k < this.crew(); k++){
      // (time left over from last time counts too: called every 10 seconds, a catch takes longer than that)
      const every = this.awayEvery(k), left = ((this.awayLeft ||= [])[k] || 0) + seconds, n = Math.min(5000, Math.floor(left / every)); this.awayLeft[k] = n >= 5000 ? 0 : left - n * every;
      for(let i = 0; i < n; i++) for(const [id, c] of this.jobLoot(this.job(k), k)){ gain(id, c); const kind = CFG.fishItems.find(x => x.id === id); if(kind){ xp += kind.xp * this.P().boat.xpShare; } else if(CFG.oddItems.some(o => o.id === id)){ const odd = this.log().odd ||= {}; odd[id] = (odd[id] || 0) + c; } }
    }
    if(xp) SKILLS.add('fishing', Math.round(xp));
    this.ticketNote = [];   // (given while away: no pop)
  },
  idle(dt){
    if(S.depth > (S.fishDeepest || 0)) S.fishDeepest = S.depth;   // (for the cave pool: the deepest you've dug)
    if((this.contestT = (this.contestT || 0) - dt) <= 0){ this.contestT = 5; if(S.shop.fishing) this.contest(); }
    if(!S.shop.fishing || !this.crew()) return;
    this.awayT = (this.awayT || 0) + dt;
    if(this.awayT >= 10){ this.catchAway(this.awayT); this.awayT = 0; renderInventory(); }
  },
  offline(seconds){ if(S.shop.fishing && this.crew()) this.catchAway(Math.min(seconds, 4 * 3600)); },

  // ---- The river's current (water.current): it carries your line (too far: it's gone), your boat and the fish ----
  stepCurrent(dt){
    const cur = this.water_().current; if(!cur || this.winter()) return;
    const [cx, cd] = cur, c = this.line, m = this.me;
    if(c && ['wait', 'come', 'nibble', 'bite'].includes(c.state)){
      const nx = c.x + cx * dt * 0.6, nd = c.d + cd * dt * 0.6; if(this.isWater(nx, nd)){ c.x = nx; c.d = nd; if(c.fish?.target) c.fish.target = {x: c.x, d: c.d}; }
      if(Math.hypot(c.x - m.x, c.d - m.d) > this.reach() * 1.25){ if(c.fish) this.scare(c.fish); this.line = null; this.hint('The current took your line: cast again'); }
    }
    if(m?.mode === 'boat'){ const nx = m.x + cx * dt * 0.5, nd = m.d + cd * dt * 0.5; if(this.walkable(nx, nd)){ m.x = nx; m.d = nd; } }
    for(const f of this.fish) if(!f.target){ const nx = f.x + cx * dt * 0.3, nd = f.d + cd * dt * 0.3; if(this.isWater(nx, nd)){ f.x = nx; f.d = nd; } }
  },
  // ---- Effects: ripples, splashes, damage-style words ----
  ripple(x, d){ this.ripples.push({x, d, t: 0}); },
  splash(x, d, n){ for(let k = 0; k < n; k++) this.splashes.push({x: x + (Math.random() - 0.5) * 4, d: d + (Math.random() - 0.5) * 3, h: 0, vx: (Math.random() - 0.5) * 30, vd: (Math.random() - 0.5) * 20, vh: 20 + Math.random() * 30, t: 0}); },
  pops: [],
  pop(text, color){ this.pops.push({text, color, t: 0}); },

  // ---- Every frame ----
  step(dt){
    if(!this.open()) return this.idle(dt);
    if(!S.shop.surface){ this.hide(); return; }
    if(!this.L || !this.g) return this.resize();
    if((this.contestT = (this.contestT || 0) - dt) <= 0){ this.contestT = 5; this.contest(); }
    // (lost: if your place or the camera ever stops being a proper number, you'd vanish and couldn't move: put back
    // at this water's start instead, and noted in Settings → Bug report)
    if(this.me && !Number.isFinite(this.me.x + this.me.d + this.me.heading + this.yaw + (this.cam ? this.cam.x + this.cam.y : 0) + (this.camZ ?? 0))){
      ERRLOG.add(`lost your place (${[this.me.x, this.me.d, this.me.heading, this.yaw].map(v => typeof v === 'number' ? v.toFixed?.(1) : v).join(', ')})`, 'lake');
      const st = this.spot('start', 'land'); Object.assign(this.me, {x: st.x, d: st.d, heading: Number.isFinite(this.me.heading) ? this.me.heading : 0, v: 0, w: 0, mode: 'land', sitting: false});
      this.yaw = this.me.heading; this.cam = null; this.camZ = null; this.skip = null; this.aim = null; this.rowTo = null; this.route = null; this.stick = 0;
    }
    const P = this.P(), m = this.me, A = P.lake;
    this.syncBoats();
    this.stepCurrent(dt);
    this.trophyTick(dt);
    this.stepEvents(dt);
    this.stepTreasure(dt);
    try { this.stepActivities(dt); } catch(e){ ERRLOG.add(e, 'lake activities'); this.skip = null; this.aim = null; if(this.me) this.me.sitting = false; }   // (skipping stones, messages in bottles, the bench: 08c4; if they break, they're reset)
    // Fish swim about at their distance, turning now and then; one coming to a hook swims straight to it.
    for(const f of [...this.fish]){
      f.shake = (f.shake || 0) - dt; if(f.wary > 0) f.wary -= dt;
      if(this.line && (this.line.state === 'reel' || this.line.state === 'land') && this.line.fish === f) continue;
      if(this.boats.some(b => b.state === 'pull' && b.fish === f)) continue;
      if(f.leaving != null && (f.leaving -= dt) <= 0){ this.fish = this.fish.filter(x => x !== f); continue; }
      if(f.target){
        const dx = f.target.x - f.x, dd = f.target.d - f.d, d = Math.hypot(dx, dd), go = Math.min(d, P.approachSpeed * dt);
        if(d > 0.01){ f.x += dx / d * go; f.d += dd / d * go; f.vx = dx < 0 ? -Math.abs(f.vx) : Math.abs(f.vx); }
        if(d < 3 && this.line?.fish === f && this.line.state !== 'come') f.shake = 0.05;
        continue;
      }
      if(f.calm > 0) f.calm -= dt;
      else if(Math.random() < dt * 0.4){ const sp = P.speed * (0.6 + Math.random() * 0.5); f.vx = (Math.random() < 0.7 ? Math.sign(f.vx) || 1 : -Math.sign(f.vx)) * sp; f.vd = (Math.random() - 0.5) * sp * 0.4; }
      // (it stays in the water, and in its band of distance from the shore: or heads back toward it)
      const ling = !f.calm && this.likes(f.kind, f.x, f.d) ? P.water.linger : 1, nx = f.x + f.vx * dt * ling, nd = f.d + f.vd * dt * ling;   // (in a habitat it likes: it lingers)
      if(this.isWater(nx, nd) && (f.calm > 0 || this.bandOff(f, nx, nd) <= this.bandOff(f) + 1e-6)){ f.x = nx; f.d = nd; }   // (no further out of its band: a small step that isn't much closer is fine)
      else this.unblock(f, dt * ling);   // (blocked: a new way to go, not just turning back and forth on the spot)
      this.keepIn(f);
    }
    // Every now and then, a fish that can't be here now (day came, the season turned) swims off for another.
    if((this.freshT = (this.freshT || 0) - dt) <= 0){ this.freshT = 8; const f = this.fish.find(f => !f.trophy && !f.target && !this.kindOk(f.kind, null) && f.kind.bait !== this.bait()?.item); if(f){ this.remove(f); } }
    this.stepLine(dt);
    this.stepBoats(dt);
    this.respawn = this.respawn.map(t => t - dt);
    while(this.respawn.length && this.respawn[0] <= 0){ this.respawn.shift(); this.fish.push(this.newFish()); }
    if(this.me.mode === 'boat' && this.winter()){ const p = this.nearBridge(this.me.x, this.me.d, 9999); if(p) Object.assign(this.me, {x: p.x, d: p.d, mode: 'land', v: 0}); }   // (the lake froze: back on the bridge)
    if(this.showcase){ const Sc = this.P().showcase; if((this.showcase.t += dt) >= Sc.seconds){ const s = this.showcase; this.showcase = null; this.setView(); s.card(); } }
    else this.move(dt);
    const bs = this.boardState(), bb = $('pondBoard'); if(bb.dataset.s !== (bs || '')){ bb.dataset.s = bs || ''; bb.hidden = !bs; bb.textContent = bs === 'leave' ? 'Get off' : 'Board'; }
    // A fish pulling on your line turns the boat its way and drags it a little; the view shakes.
    const cl = this.line;
    if(cl?.state === 'reel' && (cl.phase === 'pull' || cl.phase === 'jump')){
      const at = this.reelAt(cl), want = this.angleTo(at), k2 = cl.fs === P.fights.diver ? 1.6 : 1;
      this.turn(want, A.pullTurn * k2 * dt); m.x += Math.sin(want) * A.pullDrift * k2 * dt; m.d += Math.cos(want) * A.pullDrift * k2 * dt;
      this.shake = Math.max(this.shake, cl.phase === 'pull' ? 0.06 : 0.03);
    }
    // The wake: little waves spreading back from both sides of the bow while you move.
    if(m.mode === 'boat' && Math.abs(m.v) > 3 && (this.wakeT = (this.wakeT || 0) - dt) <= 0){
      this.wakeT = 0.06; const fx = Math.sin(m.heading), fd = Math.cos(m.heading), out = Math.min(10, Math.abs(m.v) * 0.25), ahead = this.bowAhead();
      for(const s of [-1, 1]) this.wake.push({x: m.x + fx * ahead + fd * s * 2, d: m.d + fd * ahead - fx * s * 2, vx: fd * s * out, vd: -fx * s * out, t: 0});
    }
    for(const w of this.wake){ w.t += dt; w.x += w.vx * dt; w.d += w.vd * dt; } this.wake = this.wake.filter(w => w.t < 1.6);
    // Fish further out than you can see give themselves away: rings, and now and then a leap.
    const see = this.see();
    for(const f of this.fish){
      if(f.target || Math.hypot(f.x - m.x, f.d - m.d) <= see) continue;
      if(Math.random() < dt * A.signs * (f.trophy ? 8 : 1)) this.ripple(f.x + (Math.random() - 0.5) * (f.trophy ? 10 : 2), f.d);
      if(Math.random() < dt * A.leaps * (f.trophy ? 3 : 1) && !this.winter()) this.leaps.push({x: f.x, d: f.d, t: 0, kind: f.kind, big: !!f.trophy, flip: f.vx > 0});
    }
    for(const l of this.leaps) l.t += dt;
    for(const l of this.leaps) if(l.t >= 0.7 && !l.done){ l.done = 1; this.splash(l.x, l.d, 5); this.ripple(l.x, l.d); }
    this.leaps = this.leaps.filter(l => l.t < 0.75);
    // Effects.
    for(const r of this.ripples) r.t += dt; this.ripples = this.ripples.filter(r => r.t < 0.9);
    this.stepSpots(dt);
    for(const s of this.splashes){ s.t += dt; s.vh -= 120 * dt; s.h += s.vh * dt; s.x += s.vx * dt; s.d += s.vd * dt; } this.splashes = this.splashes.filter(s => s.h > -1 && s.t < 1.2);
    for(const p of this.pops) p.t += dt; this.pops = this.pops.filter(p => p.t < 1);
    for(const h of this.holes || []) h.t += dt;
    if(this.rain() > 0.2 && !this.winter() && Math.random() < this.rain() * 0.6) this.ripple(m.x + (Math.random() - 0.5) * 120, Math.max(2, m.d + (Math.random() - 0.3) * 120));
    // The camera: behind you, swinging round after you (so you see yourself turn).
    const sc = this.showcase;
    if(sc) this.yaw = sc.yaw;
    // (otherwise the camera is yours: dragging turns it round you, so you can see yourself from every side; it only
    // swings round after you while you row or walk to a held spot by yourself)
    else if(this.rowTo) this.yaw = this.yaw + Math.atan2(Math.sin(m.heading - this.yaw), Math.cos(m.heading - this.yaw)) * Math.min(1, dt * this.L.camTurn);
    // (showing off a catch: the camera eases from where it was to close up, and back at the end)
    if(sc){ const z = this.zoom(), base = this.behind, Sc = this.P().showcase, close = {f: this.behind.f, back: Sc.back, eye: Sc.eye, pitch: Math.atan2(Sc.eye - 12, Sc.back)};
      for(const [k2, v] of [['camF', 'f'], ['camBack', 'back'], ['camEye', 'eye'], ['camPitch', 'pitch']]) this[k2] = base[v] + (close[v] - base[v]) * z; }
    // (a skipping stone in the air: the camera follows it close behind)
    const SF = this.skipFocus(), fo = SF || m, Y = this.yaw; let back = SF ? SF.back : this.camBack;
    // (a hill between the camera and you would hide you: the camera comes in closer, to just this side of it)
    if(!SF && this.map().hilly){ const pz = (m.mode === 'boat' ? 0 : this.liftAt(m.x, m.d)) + 6, top = (this.camZ ?? pz - 6) + this.camEye;
      for(let i = 1; i <= 10; i++){ const t = i / 10, x = m.x - Math.sin(Y) * back * t, d = m.d - Math.cos(Y) * back * t;
        if(!this.isWater(x, d) && this.liftAt(x, d) > pz + (top - pz) * t - 2){ back = Math.max(back * 0.3, back * (t - 0.12)); break; } } }
    // (nor inside the shop's hut: the camera stays this side of its walls)
    if(!SF) for(let i = 1; i <= 10; i++){ const t = i / 10; if(this.inHut(m.x - Math.sin(Y) * back * t, m.d - Math.cos(Y) * back * t, 3)){ back = Math.max(this.camBack * 0.55, back * (t - 0.12)); break; } }   // (never so close you'd vanish: the hut fades instead)
    this.camBackNow = back;
    const cx = fo.x - Math.sin(Y) * back, cy = -fo.d + Math.cos(Y) * back;
    const C = this.cam ||= {x: cx, y: cy}, k = sc ? 1 : Math.min(1, dt * this.L.camKeep);
    C.x += (cx - C.x) * k; C.y += (cy - C.y) * k;
    // (following a skipping stone: the camera skims low over the water, looking along it, so the stone's in the
    // middle of the picture instead of low down; back up behind you afterwards)
    const O = this.stoneCfg().orbit, low = SF ? -this.L.pitDepth + O.height - this.camEye : null;
    const gz = SF ? low : this.map().hilly ? Math.max(m.mode === 'boat' ? 0 : this.liftAt(m.x, m.d), this.liftAt(C.x, -C.y) + 6 - this.camEye) : 0;
    this.camZ = this.camZ == null || sc ? gz : this.camZ + (gz - this.camZ) * Math.min(1, dt * (SF ? 5 : 8));
    const pitchTo = SF ? O.pitch : this.behind?.pitch; if(pitchTo != null) this.camPitch += (pitchTo - this.camPitch) * Math.min(1, dt * 4);
    this.shake = Math.max(0, this.shake - dt); const sh = this.shake > 0 ? Math.round(Math.sin(performance.now() / 18) * 2) : 0;
    const tf = sh ? `translate(${sh * M.px}px, ${Math.round(Math.cos(performance.now() / 23)) * M.px}px)` : ''; if(this.canvas.style.transform !== tf){ this.canvas.style.transform = tf; if(PONDGL.canvas) PONDGL.canvas.style.transform = tf; }
    this.sky();
    // (behind the Waters window the lake is covered: it isn't drawn again then, so the window's own 3D view
    // gets the time; only every half second, for what shows round the window's edges)
    if(SCREEN.current === 'fishwaters'){ const t = performance.now(); if(t - (this.coveredT || 0) < 500) return; this.coveredT = t; }
    // (how quickly frames come, for Auto graphics; at the lowest level the lake's drawn every other frame: a steady 30)
    const now = performance.now(); if(this.lastFrame) PONDGL.frame(now - this.lastFrame); this.lastFrame = now;
    if(PONDGL.quality().cap && (this.oddFrame = !this.oddFrame)) return;
    // (if drawing on the graphics chip goes wrong on this phone: the old way from then on, so the lake keeps going)
    try { this.draw(); } catch(e){ ERRLOG.add(e, this.noGL ? 'lake draw' : 'lake draw (graphics chip)'); if(!this.noGL){ this.noGL = true; if(PONDGL.canvas) PONDGL.canvas.style.display = 'none'; } }
  },
  // The little line at the top: time of day, weather, season.
  sky(){
    const n = this.night(), W = WORLD.weather(), s = WORLD.season();
    const t = [n > 0.95 ? 'Night' : n > 0.05 ? (WORLD.dayPart() < 0.75 ? 'Dusk' : 'Dawn') : 'Day', W !== 'clear' ? W[0].toUpperCase() + W.slice(1) : '', s.name].filter(Boolean).join(' · ');
    const W1 = this.water_(), t2 = (W1.dark ? `${W1.name} · Underground` : W1.id === 'lake' ? t : `${W1.name} · ${t}`) + (this.event() ? ` · ${this.event().def.name}` : '');
    const el = $('pondSky'); if(el.textContent !== t2) el.textContent = t2;
  },

  // ---- Drawing ----
  // lift: the ground's height there, if already known (things that never move keep theirs: see draw).
  proj(x, y, h = 0, lift = null){
    const C = this.cam, sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch);
    const Y = this.yaw, dx = x - C.x, dy = y - C.y, rx = dx * Math.cos(Y) + dy * Math.sin(Y), rz = dx * Math.sin(Y) - dy * Math.cos(Y);
    const ry = h + (lift ?? (this._map?.hilly ? this.liftAt(x, -y) : 0)) - this.camEye - (this.camZ || 0), yc = ry * cp + rz * sp, zc = -ry * sp + rz * cp;
    if(zc <= 1) return null;
    const k = this.camF / zc; return {x: this.w / 2 + rx * k, y: this.h / 2 - yc * k, d: zc, k};
  },
  thingPic(ch){
    const I = this.THING_INFO[ch], P = FOREST.pics; let pic = null;
    if(I.tree) pic = FWORLD.seasonPic(P['tree_' + I.tree] || P.tree, true);
    else if(I.stump) pic = P.stump_oak || P.stump;
    else if(I.rock) pic = P[I.rock];
    else if(I.bit) pic = (this._bits ||= {})[I.bit] ||= (I.bit === 'rock' || I.bit.startsWith('bit') ? FOREST.bit(I.bit) : FWORLD.seasonPic(FOREST.bit(I.bit), true));
    return pic && pic.complete !== false && (pic.naturalWidth ?? pic.width) ? pic : null;
  },
  // The ground of each short-grass or decorated square, 16 × 16 (null: the thick grass): short grass joins up with
  // its neighbours like the forest's paths (edges and inside corners), the decorations are the forest's decoration
  // tiles. Made once per map and season.
  floorTex(){
    const M = this.map(), season = WORLD.season().id; if(M.ft && M.ftSeason === season) return M.ft;
    const P = FOREST.pics; if(![P.path, P.corners, P.decor, P.thick].every(i => i?.complete && i.naturalWidth)) return null;
    const cache = {}, ft = new Array(M.cols * M.rows).fill(null), cv = document.createElement('canvas'); cv.width = cv.height = 16;
    const g = cv.getContext('2d', {willReadFrequently: true}), code = (c, r) => c < 0 || r < 0 || c >= M.cols || r >= M.rows ? 0 : M.grid[r * M.cols + c];
    for(let r = 0; r < M.rows; r++) for(let c = 0; c < M.cols; c++){
      const t = M.grid[r * M.cols + c]; if(t < 5) continue;
      let key;
      if(t === 5){ let mask = 0, k = 0; for(let y = -1; y <= 1; y++) for(let x = -1; x <= 1; x++){ if(!x && !y) continue; if(code(c + x, r + y) === 5) mask |= 1 << k; k++; } key = 'p' + mask; }
      else key = 'd' + (t - 6);
      if(!cache[key]){
        g.clearRect(0, 0, 16, 16); g.drawImage(P.thick, 0, 0);
        if(t === 5){ groundTile(g, P.path, 0, (rr, cc) => code(c + cc, r + rr) === 5, 0, 0, P.corners); this.dirtPath(g); }
        else { const i = t - 6; g.drawImage(P.decor, (i % 3) * 17, Math.floor(i / 3) * 17, 16, 16, 0, 0, 16, 16); }
        FWORLD.seasonGround(g, 16, 16);
        cache[key] = new Uint32Array(g.getImageData(0, 0, 16, 16).data.buffer);
      }
      ft[r * M.cols + c] = cache[key];
    }
    M.ftSeason = season; return M.ft = ft;
  },
  // A pixel of a bank's wall, f down from its top (0: the top, 1: the water's depth; v: the wall picture's row):
  // the top has grass hanging over it (the ground's own grass, so it changes with the seasons) with a ragged dark
  // edge under it, like the edge ground tiles; below that the dirt wall.
  wallLip: [3, 3, 2, 3, 4, 3, 2, 2, 3, 4, 4, 3, 2, 3, 3, 2],   // (how far the grass hangs down, in sixteenths of the depth, along 16 pixels)
  wallPx(wall, grass, f, v, u){
    const r = Math.floor(f * 16), lip = this.wallLip[u];
    if(grass && r < lip) return grass[(r & 15) * 16 + u];
    if(r === lip) return u % 3 ? 0xff3b5224 : 0xff4e6723;    // (the edge: dark greens, #24523b and #23674e)
    return wall ? wall[(v & 7) * 16 + u] : 0xff2a3a4a;
  },
  // The lake's paths: trodden earth with grass at their edges (the forest's path tile is short grass): its middle
  // colour turned to a few earthy shades, speckled, the same every time.
  dirtPath(g){
    const D = g.getImageData(0, 0, 16, 16), d = D.data, shades = [[176, 138, 92], [160, 122, 80], [188, 152, 104], [146, 112, 74]];
    for(let i = 0; i < 256; i++){ const o = i * 4; if(d[o] !== 0x5d || d[o + 1] !== 0xaf || d[o + 2] !== 0x8d) continue;
      const h = (i * 2654435761 >>> 0) % 100, s = shades[h < 60 ? 0 : h < 80 ? 1 : h < 93 ? 2 : 3]; d[o] = s[0]; d[o + 1] = s[1]; d[o + 2] = s[2]; }
    g.putImageData(D, 0, 0);
  },
  tilePx(name, sx, sy){
    const key = 'px_' + name + (name === 'grass' ? WORLD.season().id : ''); if(this.pics[key]) return this.pics[key];
    const src = name === 'water' ? FOREST.pics.water : FOREST.pics.thick; if(!src?.complete || !src.naturalWidth) return null;
    const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); g.drawImage(src, sx, sy, 16, 16, 0, 0, 16, 16);
    if(name === 'grass') FWORLD.seasonGround(g, 16, 16);
    return this.pics[key] = new Uint32Array(g.getImageData(0, 0, 16, 16).data.buffer);
  },
  // Thick forest all round the map, bushes and grassy bits on the grass (tufts of reeds where it meets the water),
  // and the fishing shop: placed once (the same each time).
  sceneryList(){
    if(this.scenery) return this.scenery;
    const M = this.map(), cell = M.cell, rng = seededRng(4242), out = [], edge = 130;
    for(let x = -edge; x < M.W + edge; x += 17) for(let d = -edge; d < M.H + edge; d += 17){
      const jx = x + rng() * 13, jd = d + rng() * 13; if(this.at(jx, jd) !== 0) continue;
      out.push({x: jx, y: -jd, kind: rng() < 0.86 ? 'tree' : rng() < 0.6 ? 'bush' : 'rock'});
    }
    const keepClear = [this.spot('start', 'land'), this.spot('porch', 'land')];
    for(let r = 0; r < M.rows; r++) for(let c = 0; c < M.cols; c++){
      if(M.grid[r * M.cols + c] !== 1 || M.things[r * M.cols + c]) continue;
      const nearWater = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => M.grid[(r + b) * M.cols + c + a] === 2 && r + b >= 0 && r + b < M.rows && c + a >= 0 && c + a < M.cols);
      const n = nearWater ? 2 : rng() < 0.55 ? 1 : 2;
      for(let k = 0; k < n; k++){
        const p = this.center(c, r), x = p.x + (rng() - 0.5) * cell * 0.9, d = p.d + (rng() - 0.5) * cell * 0.9;
        if(keepClear.some(q => Math.hypot(q.x - x, q.d - d) < 14)) continue;
        const roll = rng(), kind = nearWater ? (roll < 0.6 ? 'bitA' : 'bitB') : roll < 0.14 ? 'bush' : roll < 0.45 ? 'grass' : roll < 0.75 ? 'bitA' : 'bitB';
        out.push({x, y: -d, kind});
      }
    }
    // The map's own things: a tree, stump, rock or bit in the middle of its square (a little off, so rows of them
    // don't look planted; the same each time).
    for(let r = 0; r < M.rows; r++) for(let c = 0; c < M.cols; c++){ const k = M.things[r * M.cols + c]; if(!k) continue;
      const ch = this.THINGS[k], p = this.center(c, r), j = this.THING_INFO[ch].block ? 0.25 : 0.6;
      out.push({x: p.x + (rng() - 0.5) * cell * j, y: -(p.d + (rng() - 0.5) * cell * j), kind: 'thing', ch}); }
    // The shop: in the middle of its cells.
    let sc = 0, sr = 0, n = 0; for(let r = 0; r < M.rows; r++) for(let c = 0; c < M.cols; c++) if(M.grid[r * M.cols + c] === 4){ sc += c; sr += r; n++; }
    if(n){ const p = this.center(sc / n, sr / n); out.push({x: p.x, y: -p.d, kind: 'shop'}); }
    out.push(...SHORE.scenery());   // (the Shore's buildings)
    return this.scenery = out;
  },
  // The fishing shop (a placeholder drawing until you draw it): a wooden hut with a fish on its sign. At the lake
  // it's drawn in 3D (SHOP3D, built from this picture's look); this picture is for anywhere flat.
  get shopPic(){ return this._shop ||= fwArt([
    '........OOOOOOOOOOOOOOOO........', '......OORRRRRRRRRRRRRRRROO......', '....OORRRRRRRRRRRRRRRRRRRROO....', '..OORRRRRRRRRRRRRRRRRRRRRRRROO..',
    'OOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOO', '.OWWWWWWWWWWWWWWWWWWWWWWWWWWWWO.', '.OWwwwwwwwwwOOOOOOOOwwwwwwwwwwWO.', '.OWWWWWWWWWOYYYYYYYYOWWWWWWWWWO.',
    '.OWwwwwwwwwOYBBBFBBYOwwwwwwwwwO.', '.OWWWWWWWWWOYBFFFFBYOWWWWWWWWWO.', '.OWwwwwwwwwOYBBBFBBYOwwwwwwwwwO.', '.OWWWWWWWWWOYYYYYYYYOWWWWWWWWWO.',
    '.OWwwOOOOOwwOOOOOOOOwwwwOOOOOwwO.', '.OWWWOGGGOWWWWWWWWWWWWWWOGGGOWWO.', '.OWwwOGGGOwwwOOOOOOwwwwwOGGGOwwO.', '.OWWWOOOOOWWWODDDDOWWWWWOOOOOWWO.',
    '.OWwwwwwwwwwwODDDDOwwwwwwwwwwwwO.', '.OWWWWWWWWWWWODDKDOWWWWWWWWWWWWO.', '.OWwwwwwwwwwwODDDDOwwwwwwwwwwwwO.', '.OOOOOOOOOOOOOOOOOOOOOOOOOOOOOOO.'],
    {O: '#2a1608', R: '#8a3a2a', W: '#9a6a38', w: '#86592e', Y: '#e8d8a0', B: '#3a8ad8', F: '#e8a820', G: '#8ac8e8', D: '#5a3a1a', K: '#ffd84a'}); },
  silhouette(kind, trophy){
    const key = 'sil_' + kind.id; if(this.pics[key]) return this.pics[key];
    const src = this.pic('fish_' + kind.id, kind.icon); if(!src.complete || !src.naturalWidth) return null;
    const c = document.createElement('canvas'); c.width = src.naturalWidth; c.height = src.naturalHeight; const g = c.getContext('2d');
    g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#061620'; g.fillRect(0, 0, c.width, c.height);
    return this.pics[key] = c;
  },
  pic(name, src){ return this.pics[name] ||= Object.assign(new Image(), {src}); },
  get netPic(){ return this._net ||= fwArt(['..O.O.O..', '.O.O.O.O.', 'O.O.O.O.O', '.O.O.O.O.', '..O.O.O..', '...OOO...', '....H....', '....H....', '....H....'], {O: '#d8dce4', H: '#7a4b26'}); },   // (made when first needed: fwArt comes later)

  draw(){
    if(!this.cam || OFFLINE.quiet) return;
    const W = this.w, H = this.h, L = this.L, C = this.cam, px = new Uint32Array(this.img.data.buffer), t = WORLD.time(), m = this.me;
    const sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch), f = this.camF, eye = this.camEye, D = L.pitDepth, fog = L.fog;
    const grass = this.tilePx('grass', 0, 0), water = this.tilePx('water', 17, 17), wall = FOREST.pitPx(), winter = this.winter();
    const haze = this.haze(), Y = this.yaw, sY = Math.sin(Y), cY = Math.cos(Y);
    const shade = (p, mix, r0, g0, b0) => { const r = p & 255, g = p >> 8 & 255, b = p >> 16 & 255; return (0xff000000 | (b + (b0 - b) * mix) << 16 | (g + (g0 - g) * mix) << 8 | (r + (r0 - r) * mix)) >>> 0; };
    // Slight waves (lake.waves): two gentle swells crossing, rolling slowly along; each bit of water is a little
    // lighter on a crest and darker in a trough, and its pattern bends with them. Not on the ice; calmer in the cave.
    const WV = this.L.waves || {}, wvA = this.winter() ? 0 : (WV.strength ?? 1) * (this.water_().dark ? 0.5 : 1), wvT = t * (WV.speed ?? 1);
    this.waveSet = {a: wvA, t: wvT};   // (for drawHills)
    const wob = t * 3, night = this.night(), stars = night > 0.5 && !this.water_().dark, skyTop = this.water_().dark ? 0xff1a1212 : 0xffeecf8c;   // (#8ccfee, little-endian; the cave: a dark roof)
    // Distant hills and stars go round with where you look.
    if(this.hillRow?.length !== W) this.hillRow = new Float32Array(W), this.angRow = new Int32Array(W);
    const hills = this.hillRow, angs = this.angRow;
    for(let x = 0; x < W; x++){ const a = Y + Math.atan((x - W / 2) / f), hx = a * 60; angs[x] = Math.floor(a * 180); hills[x] = (Math.sin(hx * 0.11) * 0.5 + Math.sin(hx * 0.31 + 1.7) * 0.25 + 0.9) * 0.022; }
    // The map, looked up straight from its arrays (fast: this runs for every pixel).
    const Mp = this.map(), grid = Mp.grid, dist = Mp.dist, COLS = Mp.cols, ROWS = Mp.rows, inv = 1 / Mp.cell, maxD = Mp.max || 1;
    const cellAt = (x, dd) => { const c = Math.floor(x * inv), r = ROWS - 1 - Math.floor(dd * inv); return c < 0 || r < 0 || c >= COLS || r >= ROWS ? -1 : r * COLS + c; };
    const codeAt = (x, dd) => { const i = cellAt(x, dd); return i < 0 ? 0 : grid[i]; };
    const deck = Mp.deck, wetAt = (x, dd) => { const i = cellAt(x, dd); return i >= 0 && (grid[i] === 2 || deck[i] === 1); };   // (water, or water under a bridge)
    // (a bridge's shadow on the water: the light comes from a little beyond what you look at, so the shadow falls
    // toward you where you can see it: a point is shaded when the bridge is that way from it)
    const SHX = (sY * 2.2 - cY * 0.4) * D, SHD = (cY * 2.2 + sY * 0.4) * D, shadowAt = (x, dd) => { const i = cellAt(x + SHX, dd + SHD); return i >= 0 && deck[i] === 1; };
    const FT = this.floorTex();   // (short grass and decorated squares)
    // On the graphics chip (PONDGL, 08c5): the ground, water and sky drawn there, under this canvas; here only how
    // high the ground reaches in each column (for hiding things behind hills), and this canvas cleared for the rest.
    const gpu = !this.noGL && PONDGL.init(this.canvas);
    if(gpu){
      this.horizonOnly();
      const tt = t % 7200;   // (kept small: the graphics chip's numbers are less exact for big ones)
      PONDGL.render({q: PONDGL.quality().q, W, H, cssW: this.canvas.style.width, cssH: this.canvas.style.height, under: this.canvas, Mp, FT, grass, water, wall, C, Y, pitch: this.camPitch, f, eye, alt: eye + (this.camZ || 0), D, fog,
        N: this.zSteps().length, haze, skyTop: this.water_().dark ? [0x12, 0x12, 0x1a] : [0x8c, 0xcf, 0xee], light: this.light(), stars, winter, t: tt, wob: (t * 3) % (Math.PI * 2 * 400), wvA, wvT: wvT % 7200, SHX, SHD, lip: this.wallLip});
    }
    if(gpu) this.g.clearRect(0, 0, W, H);
    else if(Mp.hilly) this.drawHills(px, {shade, grass, water, wall, hills, angs, haze, night, stars, skyTop, winter, t, wob});   // (a map with hills)
    else for(let y = 0; y < H; y++){
      const dyc = (H / 2 - y) / f, vy = dyc * cp - sp, row = y * W, fy = dyc * sp + cp;
      if(vy >= -1e-4 || !grass){   // the sky: blue overhead, hazy at the horizon, distant hills, stars at night
        const up = Math.min(1, Math.max(0, vy * 6)), sky = shade(skyTop, 1 - up, haze[0], haze[1], haze[2]), hillC = shade(0xff6a8a5a, Math.min(1, 0.35 + vy * 12), haze[0], haze[1], haze[2]);
        for(let x = 0; x < W; x++) px[row + x] = vy < hills[x] ? hillC : (stars && (((angs[x] * 73 + y * 151) % 211) + 211) % 211 === 0 ? 0xffffffff : sky);
        continue;
      }
      const t0 = eye / -vy, t1 = (eye + D) / -vy, mix = Math.min(1, Math.max(0, (t0 - fog * 0.55) / (fog * 0.45)));
      const bx = sY * fy, by = -cY * fy;                       // (the ray's way across the ground, before turning sideways)
      for(let x = 0; x < W; x++){
        const ax = (x - W / 2) / f, dx = bx + cY * ax, dy = by + sY * ax, gx = C.x + dx * t0, gy = C.y + dy * t0;
        let p;
        const code = codeAt(gx, -gy);
        if(code === 3){
          // The wooden bridge: planks across it, darker gaps, a dark edge each side.
          const lx = gx * inv - Math.floor(gx * inv), plank = ((Math.floor(-gy * 0.5) % 3) + 3) % 3;
          p = lx < 0.08 || lx > 0.92 ? 0xff102a4a : plank === 0 ? 0xff1a3a5a : (Math.floor(-gy * 0.5) % 7 === 0 ? 0xff2e5a86 : 0xff386a9a);
        } else if(code !== 2){
          const tex = code >= 5 && FT ? FT[cellAt(gx, -gy)] : null;
          if(tex){ const u = gx * inv, v = -gy * inv; p = tex[Math.min(15, ((1 - (v - Math.floor(v))) * 16) | 0) * 16 + (((u - Math.floor(u)) * 16) | 0)]; }
          else p = grass[(((Math.floor(gy) % 16) + 16) % 16) * 16 + (((Math.floor(gx) % 16) + 16) % 16)];
        } else {
          const wx = C.x + dx * t1, wy = C.y + dy * t1, wi = cellAt(wx, -wy);
          if(wi >= 0 && (grid[wi] === 2 || deck[wi] === 1)){
            // The water (or the ice), darker further from the shore, with a slow shimmer.
            const wv = wvA ? (Math.sin(wx * 0.055 + wy * 0.035 + wvT * 1.25) + Math.sin(wx * -0.03 + wy * 0.07 + wvT * 0.85) * 0.7) * wvA : 0;
            const sx = Math.floor(wx + Math.sin(wy * 0.15 + wob) * 1.5 + wv * 2.2), syy = Math.floor(wy + wob * 0.6 + wv * 1.6), deep = Math.min(1, dist[wi] / maxD);
            p = water ? water[(((syy % 16) + 16) % 16) * 16 + (((sx % 16) + 16) % 16)] : 0xff8a5a2a;
            p = winter ? shade(p, 0.62 + 0.1 * deep, 222, 238, 246) : shade(p, deep * 0.45, 14, 38, 66);
            if(wv > 0.45) p = shade(p, Math.min(0.3, (wv - 0.45) * 0.24), 214, 238, 252); else if(wv < -0.45) p = shade(p, Math.min(0.26, (-wv - 0.45) * 0.2), 10, 34, 64);   // (a crest, a trough)
            if(!winter && t1 > 45 && ((Math.floor(wx * 0.7) * 73 + Math.floor(wy * 0.9) * 37 + Math.floor(t * 2)) % 97) === 0) p = 0xfff4f0e0;   // (a glint; not right by you)
            if(winter && t1 > 35 && ((Math.floor(wx) * 13 + Math.floor(wy) * 7) % 53) === 0) p = 0xffc8b8a8;   // (cracks in the ice; not right by you)
            if(deck[wi] === 1 || shadowAt(wx, -wy)) p = shade(p, deck[wi] === 1 ? 0.62 : 0.45, 4, 10, 20);   // (under a bridge, or in its shadow)
          } else {
            // A wall of the pit: found by halving the way between where the ray goes under the ground (still over
            // water) and where it would meet the water (not water any more); that pixel of your pit wall.
            let lo = t0, hi = t1; for(let k = 0; k < 6; k++){ const mm = (lo + hi) / 2; if(wetAt(C.x + dx * mm, -(C.y + dy * mm))) lo = mm; else hi = mm; }
            const th = hi, depth = Math.max(0, Math.min(D - 0.01, -(eye + vy * th))), v = Math.floor(depth / D * 8), u = Math.floor(C.x + dx * th - (C.y + dy * th));
            const q = this.wallPx(wall, grass, depth / D, v, ((u % 16) + 16) % 16), dark = 1 - 0.25 * depth / D;
            p = (0xff000000 | ((q >> 16 & 255) * dark) << 16 | ((q >> 8 & 255) * dark) << 8 | ((q & 255) * dark)) >>> 0;
          }
        }
        px[row + x] = mix > 0 ? shade(p, mix, haze[0], haze[1], haze[2]) : p;
      }
    }
    const g = this.g; if(!gpu) g.putImageData(this.img, 0, 0); g.imageSmoothingEnabled = false;
    this.drawSkyBodies(g, W, H);   // (the sun or moon, and clouds in the rain: before anything stands in front of them)
    const wpx = (x, y, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); };
    // On the water: holes in the ice, ripples, fish shadows (only near you).
    if(this.tspot){ const s = this.tspot, R2 = this.T().spot.radius * 0.75, fade = Math.max(0, Math.min(1, s.t / 2, (this.T().spot.seconds - s.t) / 3));
      // (two turning rings of gold on the water, and sparkles rising out of it)
      for(const [rr0, n, sp] of [[1, 44, 0.6], [0.6, 28, -0.9]]) for(let k = 0; k < n; k++){ const an = k / n * 6.283 + t * sp, rr = R2 * rr0 * (0.92 + 0.08 * Math.sin(t * 3 + k)), p = this.proj(s.x + Math.cos(an) * rr, -s.d + Math.sin(an) * rr * 0.85, -D);
        if(p && (k + Math.floor(t * 8)) % 4){ g.fillStyle = `rgba(255,216,74,${fade})`; g.fillRect(Math.round(p.x), Math.round(p.y), p.k > 0.9 ? 2 : 1, 1); } }
      for(let k = 0; k < 14; k++){ const u = (k / 14 + t * 0.35) % 1, an = k * 2.4, rr = R2 * 0.8 * ((k * 0.37) % 1), p = this.proj(s.x + Math.cos(an) * rr, -s.d + Math.sin(an) * rr * 0.85, -D + u * 16);
        if(p) wpx(p.x, p.y, `rgba(255,248,200,${fade * (1 - u)})`); } }
    if(winter) for(const h of this.holes || []){ for(let k = 0; k < 14; k++){ const p = this.proj(h.x + Math.cos(k / 14 * 6.28) * 4, -h.d + Math.sin(k / 14 * 6.28) * 3, -D); if(p) wpx(p.x, p.y, '#1a3a52'); } const p = this.proj(h.x, -h.d, -D); if(p){ g.fillStyle = '#0e2436'; g.fillRect(Math.round(p.x) - Math.max(1, Math.round(3 * p.k)), Math.round(p.y) - 1, Math.max(2, Math.round(6 * p.k)), 2); } }
    this.drawSpots(g, D, t);
    for(const r of this.ripples){ const rad = 1.5 + r.t * 9, a = Math.max(0, 0.8 * (1 - r.t / 0.9)); for(let k = 0; k < 16; k++){ const p = this.proj(r.x + Math.cos(k / 16 * 6.283) * rad, -r.d + Math.sin(k / 16 * 6.283) * rad * 0.8, -D); if(p) wpx(p.x, p.y, `rgba(225,240,255,${a})`); } }
    // The wake: short wave lines spreading out and fading.
    for(const w of this.wake){ const a = Math.max(0, 0.75 * (1 - w.t / 1.6)); for(const o of [-2, -1, 0, 1, 2]){ const p = this.proj(w.x + o * Math.cos(m.heading), -(w.d - o * Math.sin(m.heading)), -D); if(p) wpx(p.x, p.y, `rgba(235,245,255,${a})`); } }
    // Where you're rowing to by yourself: a buoy, bobbing. Where you're pressing: a small mark (a ring that fills
    // in as the hold to row there builds up).
    const goal = this.route?.length ? this.route[this.route.length - 1] : this.rowTo;
    if(goal){ const p = this.proj(goal.x, -goal.d, this.isWater(goal.x, goal.d) ? -D : 0); if(p){ const b = this.buoyPic ||= fwArt(['.O.', 'ORO', 'OWO', 'ORO', 'OOO'], {O: '#1a1410', R: '#e83a3a', W: '#fff'}); g.drawImage(b, Math.round(p.x - 1), Math.round(p.y - 5 + Math.sin(performance.now() / 300))); } }
    const pr = this.press0;
    if(pr?.at && !pr.dragged && !pr.done){ const u = Math.min(1, (performance.now() - pr.t) / (this.P().lake.longPress * 1000)), n = Math.round(4 + u * 12);
      for(let k = 0; k < n; k++){ const a = k / 16 * 6.283, p = this.proj(pr.at.x + Math.cos(a) * 4, -pr.at.d + Math.sin(a) * 3.2, pr.at.h ?? -D); if(p) wpx(p.x, p.y, u > 0.3 ? '#ffd84a' : '#ffffff'); } }
    this.hits = [];
    const c = this.line, see = this.see();
    for(const fsh of this.fish){
      if(c?.fish === fsh && c.phase === 'jump') continue;   // (out of the water: drawn standing up, below)
      const near = Math.hypot(fsh.x - m.x, fsh.d - m.d), hooked = c?.fish === fsh && (c.state === 'reel' || c.state === 'land');
      if(near > see && !hooked) continue;                    // (too far to see: only its rings and leaps show)
      const sil = this.silhouette(fsh.kind); if(!sil) continue;
      const p = this.proj(fsh.x, -fsh.d, -D - 1); if(!p || !this.seesWater(p.x, p.y)) continue;   // (hidden by the bank)
      const k = Math.max(0.8, Math.min(4, p.k * 1.05)) * (fsh.trophy ? 2.4 : 1), sw = Math.max(2, Math.round(sil.width * k)), sh = Math.max(1, Math.round(sil.height * k * 0.6));
      const jit = fsh.shake > 0 ? Math.round(Math.sin(performance.now() / 20)) : 0, x0 = Math.round(p.x - sw / 2) + jit, y0 = Math.round(p.y - sh / 2);
      g.globalAlpha = (winter ? 0.35 : fsh.trophy ? 0.85 : 0.68) * Math.min(1, (see + 10 - near) / 15 + (hooked ? 1 : 0));
      // (which way it faces on screen: its swimming direction, turned with the view)
      const right = (fsh.vx * cY - fsh.vd * sY) > 0;
      if(right){ g.save(); g.translate(x0 + sw, y0); g.scale(-1, 1); g.drawImage(sil, 0, 0, sw, sh); g.restore(); } else g.drawImage(sil, x0, y0, sw, sh);
      g.globalAlpha = 1;
      if(fsh.kind.time === 'night' && this.night() > 0.3){ g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(80,220,230,.25)'; g.fillRect(x0, y0, sw, sh); g.globalCompositeOperation = 'source-over'; }
      this.hits.push({fish: fsh, x0: x0 - 4, y0: y0 - 4, x1: x0 + sw + 4, y1: y0 + sh + 4, d: p.d});
    }
    // Standing up, farthest first: trees, bushes, boats and their Workers, your boat (from behind), leaps, splashes.
    const list = [], add = (x, y, h, pic, o = {}) => { if(!pic) return; const p = this.proj(x, y, h, o.lift); if(!p || p.d > fog * 1.15 || Math.abs(p.x - W / 2) > W || (o.near && p.d < 30)) return; list.push({p, pic, rz: (x - C.x) * sY - (y - C.y) * cY, ...o}); };
    const tree = FWORLD.seasonPic(FOREST.pics.tree, true), bits = {}, far2 = (fog * 1.15) ** 2;
    // The scenery. It never moves, so while the camera stands still too (see drawHills) last frame's trees, bushes,
    // rocks and things are used again (the shop and the shore buildings are always looked at afresh: their pictures
    // can change). Something to the side, out of the picture, is skipped before its place on screen is worked out
    // (the same test as add's).
    const hilly = !!this._map?.hilly, camLift = this.camEye + (this.camZ || 0);
    const still = (hilly || this._hzMap === this._map) && this.groundStill && this._sceneryAt === tree && this._scenery;
    const scenery = still ? this._sceneryLive : this.sceneryList(), live = [];
    if(still) list.push(...this._scenery);
    let ready = true;                                        // (every picture there: what's drawn can be kept)
    for(const s of scenery){
      const ex = s.x - C.x, ey = s.y - C.y; if(ex * ex + ey * ey > far2 || ex * sY - ey * cY < 8) continue;   // (too far, or behind the camera)
      const lift = s.lift ??= hilly ? this.liftAt(s.x, -s.y) : 0;   // (its ground height: worked out once)
      const rx = ex * cY + ey * sY, zc = -(lift - camLift) * sp + (ex * sY - ey * cY) * cp;
      if(zc > 1 && Math.abs(rx) * f > W * zc * 1.01 + 2 * f) continue;
      if(s.kind === 'shop'){   // (the shop: the low-poly hut (SHOP3D), its door toward the porch, turned as the camera sees it)
        live.push(s);
        if(s.face == null) s.face = this.hutPlace()?.face ?? 0;   // (its door toward the porch: see hutPlace)
        const hut = this.hut3d(s, lift); if(hut) add(s.x, s.y, 0, hut.dummy, {shop: true, lift, hut}); continue; }
      if(s.kind === 'shore'){ live.push(s); add(s.x, s.y, 0, SHORE.pic(s.id), {shore: s.id, scale: 2.2, lift}); continue; }
      if(s.kind === 'thing'){ const pic = this.thingPic(s.ch); if(pic) add(s.x, s.y, 0, pic, {near: !this.THING_INFO[s.ch].block, lift}); else ready = false; continue; }
      const pic = s.kind === 'tree' ? tree : bits[s.kind] ||= (s.kind === 'rock' || s.kind.startsWith('bit') ? FOREST.bit(s.kind) : FWORLD.seasonPic(FOREST.bit(s.kind), true));
      if(pic && pic.complete !== false) add(s.x, s.y, 0, pic, {near: true, lift}); else ready = false;
    }
    if(!still){ this._scenery = (hilly || this._hzMap === this._map) && ready ? list.filter(o => !o.shop && !o.shore) : null; this._sceneryLive = live; this._sceneryAt = tree; }
    // Stones lying about, the bench, a skipping stone in the air (08c4).
    for(const st of this.stones || []) add(st.x, -st.d, 0, this.stonePic(), {scale: 1.3});
    { const Bn = this.bench(); if(Bn){   // (the bench: real 3D, like the hut)
      const bs = {x: Bn.x - Math.sin(Bn.face) * 2, y: -(Bn.d - Math.cos(Bn.face) * 2), face: Bn.face}, bl = hilly ? this.liftAt(bs.x, -bs.y) : 0;
      const bm = this.model3d(BENCH3D, bs, bl, [8.5, 2.6], [[-9, 0, -3], [9, 0, -3], [9, 0, 3], [-9, 0, 3], [-9, 11, -3], [9, 11, -3]]); if(bm) add(bs.x, bs.y, 0, bm.dummy, {lift: bl, hut: bm}); } }
    if(this.skip) add(this.skip.x, -this.skip.d, this.skip.h, this.stonePic(), {scale: 0.55, lift: 0});
    // Your boat, waiting at its mooring while you're on foot.
    // (it and the Workers' boats are as big as yours would be there: smaller further off, drawn with fewer pixels)
    if(this.hasBoat() && m.mode !== 'boat' && !winter){ const h = -D - 8 + Math.floor(performance.now() / 900 % 2), size = this.sizeAt(this.moor.x, -this.moor.d, h);
      const pic = size && this.boatPic({empty: true, size, angle: Math.PI - (this.moor.heading - this.yaw)}); if(pic) add(this.moor.x, -this.moor.d, h, pic, {keep: true}); }
    for(const b of this.boats){
      const bob = winter ? 0 : Math.floor((performance.now() / 600 + b.look) % 2), h = (winter ? -D : -D - 8) + bob, size = this.sizeAt(b.x, -b.d, h); if(!size) continue;
      const pic = this.boatPic({look: b.look, face: b.face, size, angle: Math.PI - ((b.h || 0) - this.yaw)}); if(!pic) continue;   // (facing the way it rows)
      add(b.x, -b.d, h, pic, {boat: b, keep: true});
    }
    // You (from behind): the low-poly blob, turned the way you face as the camera sees it, hopping as you walk;
    // in your boat, sitting in it.
    const sc = this.showcase, showing = sc && this.zoom() > 0.05;
    if(showing){
      // Showing off a catch: you turn round to face the camera (bigger, with more pixels, as it comes in) and hold up
      // the fish. In the boat you stand up in it.
      const Sc = this.P().showcase, z = this.zoom(), u = Math.min(1, sc.t / Sc.turn), turnTo = Math.abs(sc.from) > Math.PI ? Math.sign(sc.from) * Math.PI * 2 : 0;
      const ang = sc.from + (turnTo - sc.from) * (u * u * (3 - 2 * u)), me0 = this.L.meSize || 1, size = me0 + (Sc.size - me0) * z, hop = sc.t > Sc.turn && sc.t < Sc.turn + 0.3 ? Math.sin((sc.t - Sc.turn) / 0.3 * Math.PI) : 0;
      if(m.mode === 'boat'){ const pic = this.boatPic({empty: true, size: me0, angle: Math.PI - (m.heading - this.yaw)}); if(pic) add(m.x, -m.d, -D - 8, pic, {keep: true}); }
      const blob = BLOB3D.pic(ang, {size, hop, crown: RAID.owns('crown'), flat: true});
      add(m.x, -m.d, m.mode === 'boat' ? -D + 3 : this.at(m.x, m.d) === 2 ? -D : 0, blob, {me: true, keep: true, show: {size}});
    } else {
      const rel = Math.PI - (m.heading - this.yaw), hop = m.mode !== 'boat' && m.moving ? Math.abs(Math.sin(m.walk * 7)) : 0;
      if(m.mode === 'boat'){ const pic = this.boatPic({me: true, size: this.L.meSize, angle: Math.PI - (m.heading - this.yaw)}); if(pic) add(m.x, -m.d, -D - 8 + Math.floor(performance.now() / 700 % 2), pic, {me: true, keep: true}); }
      else add(m.x, -m.d, m.sitting ? 6 : this.at(m.x, m.d) === 2 ? -D : 0, BLOB3D.pic(rel, {hop, squash: m.sitting ? 0.86 : m.moving ? 1 - 0.1 * (1 - hop) : 1 + 0.03 * Math.sin(performance.now() / 500), crown: RAID.owns('crown'), flat: true, size: this.L.meSize}), {me: true, keep: true});   // (on the bench: sitting on it)
    }
    if(this.bottle){ const b = this.bottle, glint = Math.floor(performance.now() / 260) % 4 === 0;
      const pic = (this.bottlePics ||= [false, true].map(gl => fwArt(['...Y...'.replace('Y', gl ? 'Y' : '.'), '..YOY..'.replace(/Y/g, gl ? 'Y' : '.'), '...O...', '..OCO..', '...O...', '..OGO..', '.OGGGO.', '.OGWGO.', '.OGPGO.', '.OGGGO.', '..OOO..'],
        {O: '#10202a', C: '#a8703f', G: '#6ac0b0', W: '#f4f0e0', P: '#e8dcb0', Y: '#fff8c0'})))[glint ? 1 : 0];
      add(b.x, -b.d, -D + Math.round(Math.sin(performance.now() / 350) * 0.8), pic, {keep: true}); }
    for(const l of this.leaps){ const u = l.t / 0.7, it = this.pic('fish_' + l.kind.id, l.kind.icon); if(it.complete && u < 1) add(l.x, -l.d, -D + Math.sin(Math.PI * u) * 14, it, {scale: l.big ? 2.2 : 1, flip: l.flip}); }
    if(c?.fish && c.phase === 'jump'){ const u = c.pt / c.fs.jump, at = this.reelAt(c), it = this.pic('fish_' + c.fish.kind.id, c.fish.kind.icon); if(it.complete) add(at.x, -at.d, -D + Math.sin(Math.PI * Math.min(1, u)) * 26, it, {scale: c.fish.trophy ? 2 : 1, flip: (at.x - m.x) * cY < 0}); }
    if(c?.state === 'land' && c.fish){ const u = 1 - c.t / 0.6, it = this.pic('fish_' + c.fish.kind.id, c.fish.kind.icon); if(it.complete) add(m.x, -m.d - 2, -D + 6 + u * 12, it, {keep: true}); }
    for(const s of this.splashes) add(s.x, -s.d, -D + s.h, this.dot ||= fwArt(['W'], {W: '#e8f4ff'}), {keep: true});
    LAKE.draw(add);                                          // (other players fishing here: see LAKE)
    list.sort((a, b) => b.p.d - a.p.d);
    let you = null, shopLit = null; const lamps = [];   // (lanterns: each Worker's boat, and you with one bought; the shop's windows)
    for(const o of list){
      const {p, pic} = o, w = pic.naturalWidth || pic.width, h = pic.naturalHeight || pic.height, k = o.keep ? 1 : p.k * (o.scale || 1);
      // (the hut: real 3D, its box on screen worked out from its corners)
      const B = o.hut?.box, sw = B ? B.x1 - B.x0 : Math.max(1, Math.round(w * k)), sh = B ? B.y1 - B.y0 : Math.max(1, Math.round(h * k)), x0 = B ? B.x0 : Math.round(p.x - sw / 2), y0 = B ? B.y0 : Math.round(p.y - sh);
      g.globalAlpha = Math.min(1, Math.max(0, (fog * 1.15 - p.d) / (fog * 0.3)));
      // (on a map with hills: only the part above the ground in front of it; wholly behind a hill: not at all)
      let clipped = false;
      if((Mp.hilly || this._hzMap === Mp) && this.horizon && !o.me){ const kk = this.zIndex((o.hut ? o.hut.near : o.rz) - 3), N = this._zs.z.length;   // (a 3D model: from its nearest corner)
        if(kk >= 0){ let lo = 1e9, hi = -1e9; for(let cx = Math.max(0, x0); cx < Math.min(W, x0 + sw); cx++){ const l = this.horizon[cx * N + kk]; lo = Math.min(lo, l); hi = Math.max(hi, l); }
          if(hi <= y0){ g.globalAlpha = 1; continue; }
          if(lo < y0 + sh){ const rects = []; g.save(); g.beginPath(); for(let cx = Math.max(0, x0); cx < Math.min(W, x0 + sw); cx++){ const l = this.horizon[cx * N + kk]; if(l > y0){ g.rect(cx, y0, 1, l - y0); rects.push([cx, l - y0]); } } g.clip(); clipped = rects; } } }
      // (the hut between the camera and you: see-through, so it never hides you)
      if(o.hut && you && !(you.x0 > x0 + sw || you.x0 + you.w < x0 || you.y0 > y0 + sh || you.y0 + you.h < y0)) g.globalAlpha *= 0.35;
      if(o.hut) o.hut.draw(g);
      else if(o.flip){ g.save(); g.translate(x0 + sw, y0); g.scale(-1, 1); g.drawImage(pic, 0, 0, sw, sh); g.restore(); } else g.drawImage(pic, x0, y0, sw, sh);
      if(clipped) g.restore();
      g.globalAlpha = 1;
      if(o.me) you = {x0, y0, w: sw, h: sh};
      if((o.boat && !winter) || (o.me && S.fishLantern)) lamps.push({x: x0 + Math.round(sw * (o.me ? 0.22 : 0.78)), y: y0 + Math.round(sh * (o.me ? 0.3 : 0.35)), k: p.k, a: g.globalAlpha});
      if(o.show) this.drawShowcase(g, {x0, y0, w: sw, h: sh}, o.show.size);
      if(o.mate) LAKE.label(g, o.mate, x0, y0, sw);
      if(o.shop){ this.hits.push({shop: true, x0, y0, x1: x0 + sw, y1: y0 + sh, d: p.d + 40}); shopLit = {hut: o.hut, x0, y0, sw, sh, a: g.globalAlpha || 1, clip: clipped || null}; }   // (clip: the part of it above the ground in front)
      if(o.shore) this.hits.push({shore: o.shore, x0, y0, x1: x0 + sw, y1: y0 + sh, d: p.d + 40});
      if(o.boat){ this.hits.push({boat: o.boat, x0: x0 - 3, y0: y0 - 3, x1: x0 + sw + 3, y1: y0 + sh + 3, d: p.d - 30});
        if(o.boat.hook){ const hp = this.proj(o.boat.hook.x, -o.boat.hook.d, -D); if(hp){ const hand = {x: x0 + sw / 2 + (hp.x > x0 + sw / 2 ? 4 : -4), y: y0 + 6}; this.pixLine(g, hand, {x: hp.x, y: hp.y}, 'rgba(30,25,20,.7)', 2); wpx(hp.x, hp.y, '#e83a3a'); } } }
    }
    this.drawMsg(g);   // (a message's treasure spot shimmering, once you're close)
    // The light (night, dusk), then rain or snow. (With the graphics chip the ground's already lit there: here only
    // what's drawn on this canvas is darkened, keeping the see-through parts see-through.)
    const [lr, lg, lb] = this.light();
    if(lr < 254 || lg < 254 || lb < 254){
      if(gpu){ const tc = this._tint ||= document.createElement('canvas'); if(tc.width !== W || tc.height !== H){ tc.width = W; tc.height = H; } const tg = tc.getContext('2d');
        tg.globalCompositeOperation = 'copy'; tg.drawImage(this.canvas, 0, 0); tg.globalCompositeOperation = 'multiply'; tg.fillStyle = `rgb(${lr},${lg},${lb})`; tg.fillRect(0, 0, W, H);
        tg.globalCompositeOperation = 'destination-in'; tg.drawImage(this.canvas, 0, 0); tg.globalCompositeOperation = 'source-over';
        g.globalCompositeOperation = 'copy'; g.drawImage(tc, 0, 0); g.globalCompositeOperation = 'source-over'; }
      else { g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${lr},${lg},${lb})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; } }
    // After dark the shop's windows light up: drawn over the darkness (not darkened), with a soft warm glow round it.
    if(shopLit){ const dark = this.water_().dark ? 1 : this.night();
      if(dark > 0.08){ const L = shopLit, a = Math.min(1, dark * 1.4) * Math.min(1, L.a), cx = L.x0 + L.sw / 2, cy = L.y0 + L.sh * 0.62, r = Math.max(10, L.sw * 0.75);
        g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        gr.addColorStop(0, `rgba(255,190,90,${0.22 * a})`); gr.addColorStop(1, 'rgba(255,170,60,0)'); g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = a;
        if(L.clip){ g.save(); g.beginPath(); for(const [cx, hh] of L.clip) g.rect(cx, L.y0, 1, hh); g.clip(); }
        L.hut.draw(g, {glow: true, alpha: a}); if(L.clip) g.restore(); g.globalAlpha = 1; } }
    this.drawLamps(g, lamps);
    this.placeEmote(you);
    // Your rod and line, on your boat.
    let tip = null, hand = null;
    if(you && !showing){ const rod = ROD.current(); const z = this.L.meSize || 1; hand = {x: Math.round(you.x0 + you.w / 2 + 11 * z), y: you.y0 + Math.round(8 * z)}; tip = {x: hand.x + Math.round(6 * z), y: hand.y - Math.round(12 * z)};   /* (at your right side: your picture may be wider than you, in a boat) */ this.pixLine(g, hand, tip, rod ? '#c8ccd4' : '#7a4b26');
      if(c?.state === 'land'){ const u = 1 - c.t / 0.6; g.drawImage(this.netPic, hand.x, Math.round(you.y0 + 2 - u * 6)); } }
    if(tip) this.drawLine(g, tip);
    const wx = WORLD.wx;
    if(wx.rain > 0.05){ const n = Math.round((winter ? 60 : 80) * wx.rain); g.fillStyle = winter ? 'rgba(245,250,255,.9)' : 'rgba(200,215,235,.55)';
      for(let k = 0; k < n; k++){ const x = ((k * 61.7 + t * (winter ? 8 : 25) - Y * 80) % (W + 20) + W + 20) % (W + 20) - 10, y = ((k * 97.3 + t * (winter ? 22 + (k % 5) * 4 : 170 + (k % 5) * 12)) % (H + 10)) - 5; g.fillRect(Math.round(x), Math.round(y), 1, winter ? 1 : 3); } }
    if(wx.fog > 0.05){ g.fillStyle = `rgba(215,220,226,${0.2 * wx.fog})`; g.fillRect(0, 0, W, H); }
    if(c?.state === 'reel') this.drawFightBars(g, you);
    if(owned('fishFinder')) this.drawFinder(g);
    this.pops.forEach((q, i) => { const pic = DGROOM.popPic(q.text, q.color); if(!pic) return; g.globalAlpha = q.t > 0.7 ? 1 - (q.t - 0.7) / 0.3 : 1; g.drawImage(pic, Math.round(W / 2 - pic.width / 2), Math.round(H * 0.3 - q.t * 10 + (this.pops.length - 1 - i) * (pic.height + 2))); g.globalAlpha = 1; });   // (several at once: one under another)
  },
  // ---- The ground on a map with hills ----
  // Each screen column walks forward over the ground (near to far, in steps that grow with distance), drawing each
  // bit of ground that shows above what's nearer: grass lit by its tile's slope (flat-shaded, low-poly), the bridge,
  // the water; where the ground steps up (a bank, a cliff) a wall. What's left above is sky. It also keeps, per column,
  // how high up the nearer ground reaches at each distance (horizon), so trees and people behind a hill are hidden.
  // While the camera stands still (most of fishing) the ground doesn't change: the last picture is kept, with where
  // each bit of water was drawn, and only the water (it ripples and sparkles) is drawn again.
  zSteps(){
    const fog = this.L.fog; if(this._zs?.fog === fog) return this._zs.z;
    const a = []; for(let z = 1; z < fog * 1.15; z += Math.max(0.4, z * 0.018)) a.push(z);
    return (this._zs = {fog, z: Float32Array.from(a)}).z;
  },
  zIndex(z){ const zs = this.zSteps(); let lo = 0, hi = zs.length - 1; if(zs[0] >= z) return -1; while(lo < hi){ const m = (lo + hi + 1) >> 1; if(zs[m] < z) lo = m; else hi = m - 1; } return lo; },
  // With the graphics chip drawing the ground: the same column walk as drawHills, without any colours, only to note
  // how high the ground reaches in each column at each step (this.horizon: things behind hills are cut off by it).
  // Skipped when nothing's moved (groundStill: the scenery can be kept too).
  horizonOnly(){
    const W = this.w, H = this.h, L = this.L, C = this.cam, sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch), f = this.camF;
    const eye = this.camEye, alt = eye + (this.camZ || 0), D = L.pitDepth, Y = this.yaw, sY = Math.sin(Y), cY = Math.cos(Y);
    const Mp = this.map(), grid = Mp.grid, COLS = Mp.cols, ROWS = Mp.rows, inv = 1 / Mp.cell, zs = this.zSteps(), N = zs.length, LF = Mp.lift, VC = Mp.VC, hill = Mp.hilly && LF;
    const key = [C.x, C.y, Y, this.camPitch, alt, f, W, H, D, N].join();
    if(this._hzKey === key && this._hzMap === Mp && this.horizon?.length === W * N){ this.groundStill = true; return; }
    this._hzKey = key; this._hzMap = Mp; this.groundStill = false;
    if(this.horizon?.length !== W * N) this.horizon = new Int16Array(W * N);
    const hz = this.horizon;
    for(let x = 0; x < W; x++){
      const ax = (x - W / 2) / f; let ybuf = H, lastH = NaN, k = 0;
      for(; k < N; k++){
        const rz = zs[k], zcpk = rz * cp, ryG = (Number.isNaN(lastH) ? -eye : lastH) - alt, rx = ax * (zcpk - ryG * sp);
        const X = C.x + sY * rz + cY * rx, d = -(C.y - cY * rz + sY * rx);
        const c = Math.floor(X * inv), r = ROWS - 1 - Math.floor(d * inv), code = c < 0 || r < 0 || c >= COLS || r >= ROWS ? 0 : grid[r * COLS + c];
        let h = 0;
        if(code === 2) h = -D;
        else if(hill){ let u = X * inv, v = ROWS - d * inv; u = u < 0 ? 0 : u > COLS ? COLS : u; v = v < 0 ? 0 : v > ROWS ? ROWS : v;
          let cc = u | 0, rr = v | 0; if(cc >= COLS) cc = COLS - 1; if(rr >= ROWS) rr = ROWS - 1; const fu = u - cc, fv = v - rr, i = rr * VC + cc;
          h = (LF[i] + (LF[i + 1] - LF[i]) * fu) * (1 - fv) + (LF[i + VC] + (LF[i + VC + 1] - LF[i + VC]) * fu) * fv; }
        const ry = h - alt, zc = -ry * sp + zcpk; lastH = h;
        if(zc <= 0.5){ hz[x * N + k] = ybuf; continue; }
        const top = Math.max(0, Math.ceil(H / 2 - (ry * cp + rz * sp) * f / zc)); if(top < ybuf) ybuf = top;
        hz[x * N + k] = ybuf;
        if(ybuf <= 0){ for(let j = k + 1; j < N; j++) hz[x * N + j] = 0; break; }
      }
    }
  },
  drawHills(px, o){
    const {shade, grass, water, wall, hills, angs, haze, stars, skyTop, winter, t, wob} = o;
    const {a: wvA, t: wvT} = this.waveSet || {a: 0, t: 0};
    const W = this.w, H = this.h, L = this.L, C = this.cam, sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch), f = this.camF;
    const eye = this.camEye, alt = eye + (this.camZ || 0), D = L.pitDepth, fog = L.fog, Y = this.yaw, sY = Math.sin(Y), cY = Math.cos(Y);
    const Mp = this.map(), grid = Mp.grid, dist = Mp.dist, COLS = Mp.cols, ROWS = Mp.rows, inv = 1 / Mp.cell, maxD = Mp.max || 1, light = Mp.light;
    const zs = this.zSteps(), N = zs.length, LF = Mp.lift, VC = Mp.VC, FT = this.floorTex(), hr = haze[0], hg = haze[1], hb = haze[2], deck = Mp.deck;
    const SHX = (sY * 2.2 - cY * 0.4) * D, SHD = (cY * 2.2 + sY * 0.4) * D;   // (a bridge's shadow on the water, see draw)
    // (the ground's height, inline: this runs for every step of every column)
    const liftAt = (X, d) => { let u = X * inv, v = ROWS - d * inv; u = u < 0 ? 0 : u > COLS ? COLS : u; v = v < 0 ? 0 : v > ROWS ? ROWS : v;
      let c = u | 0, r = v | 0; if(c >= COLS) c = COLS - 1; if(r >= ROWS) r = ROWS - 1; const fu = u - c, fv = v - r, i = r * VC + c;
      return (LF[i] + (LF[i + 1] - LF[i]) * fu) * (1 - fv) + (LF[i + VC] + (LF[i + VC + 1] - LF[i + VC]) * fu) * fv; };
    const lit = (p, l) => { const r = Math.min(255, (p & 255) * l), g = Math.min(255, (p >> 8 & 255) * l), b = Math.min(255, (p >> 16 & 255) * l); return (0xff000000 | b << 16 | g << 8 | r) >>> 0; };
    if(this.horizon?.length !== W * N) this.horizon = new Int16Array(W * N);
    const hz = this.horizon, hazeC = (0xff000000 | hb << 16 | hg << 8 | hr) >>> 0;
    // What's the same for every column, worked out once: per row, the sky; per step forward, how far ahead it is
    // (× the camera's tilt) and how much haze.
    if(this._skyRow?.length !== H) this._skyRow = new Uint32Array(H), this._hillRow = new Uint32Array(H), this._vyRow = new Float32Array(H);
    const skyRow = this._skyRow, hillRow = this._hillRow, vyRow = this._vyRow;
    for(let y = 0; y < H; y++){ const vy = (H / 2 - y) / f * cp - sp; vyRow[y] = vy;
      if(vy >= -1e-4){ const up = Math.min(1, Math.max(0, vy * 6)); skyRow[y] = shade(skyTop, 1 - up, hr, hg, hb); hillRow[y] = shade(0xff6a8a5a, Math.min(1, 0.35 + vy * 12), hr, hg, hb); } else skyRow[y] = hazeC; }
    if(this._zcp?.length !== N) this._zcp = new Float64Array(N), this._zsp = new Float64Array(N), this._zmix = new Float64Array(N);
    const zcp = this._zcp, zsp = this._zsp, zmix = this._zmix;
    for(let k = 0; k < N; k++){ const rz = zs[k]; zcp[k] = rz * cp; zsp[k] = rz * sp; zmix[k] = Math.min(1, Math.max(0, (rz - fog * 0.55) / (fog * 0.45))); }
    // A bit of water: its colour now (the ripples and sparkles move with the time).
    const waterPx = (X, Yw, ci, k) => {
      const wv = wvA ? (Math.sin(X * 0.055 + Yw * 0.035 + wvT * 1.25) + Math.sin(X * -0.03 + Yw * 0.07 + wvT * 0.85) * 0.7) * wvA : 0;   // (slight waves, see draw)
      const sx = Math.floor(X + Math.sin(Yw * 0.15 + wob) * 1.5 + wv * 2.2), syy = Math.floor(Yw + wob * 0.6 + wv * 1.6), deep = Math.min(1, dist[ci] / maxD), rz = zs[k];
      let p = water ? water[(syy & 15) * 16 + (sx & 15)] : 0xff8a5a2a;
      p = winter ? shade(p, 0.62 + 0.1 * deep, 222, 238, 246) : shade(p, deep * 0.45, 14, 38, 66);
      if(wv > 0.45) p = shade(p, Math.min(0.3, (wv - 0.45) * 0.24), 214, 238, 252); else if(wv < -0.45) p = shade(p, Math.min(0.26, (-wv - 0.45) * 0.2), 10, 34, 64);
      if(!winter && rz > 45 && ((Math.floor(X * 0.7) * 73 + Math.floor(Yw * 0.9) * 37 + Math.floor(t * 2)) % 97) === 0) p = 0xfff4f0e0;
      if(winter && rz > 35 && ((Math.floor(X) * 13 + Math.floor(Yw) * 7) % 53) === 0) p = 0xffc8b8a8;
      { const sc = Math.floor((X + SHX) * inv), sr = ROWS - 1 - Math.floor((-Yw + SHD) * inv); if(sc >= 0 && sr >= 0 && sc < COLS && sr < ROWS && deck[sr * COLS + sc] === 1) p = shade(p, 0.45, 4, 10, 20); }   // (in a bridge's shadow)
      return p;
    };
    // Nothing's moved since last time: the kept picture, and the water drawn again.
    const key = [C.x, C.y, Y, this.camPitch, alt, f, W, H, fog, D, winter, stars, skyTop, hr, hg, hb].join();
    const K = this._kept;
    if(K && K.key === key && K.map === Mp && K.light === light && K.ft === FT && K.water === water && K.grass === grass && K.wall === wall && K.px.length === W * H){
      px.set(K.px);
      const WS = K.ws;
      for(let i = 0; i < WS.n; i++){
        const k = WS.k[i], mix = zmix[k]; let p = waterPx(WS.X[i], WS.Yw[i], WS.ci[i], k);
        if(mix > 0) p = shade(p, mix, hr, hg, hb);
        const x = WS.x[i]; for(let y = WS.top[i], end = WS.end[i]; y < end; y++) px[y * W + x] = p;
      }
      this.groundStill = true;                               // (draw can keep its scenery too: nothing's moved)
      return;
    }
    // (otherwise drawn in full, noting each bit of water: which column, which rows, where on the ground)
    const cap = W * N;
    if(this._waterSpans?.cap !== cap) this._waterSpans = {cap, n: 0, x: new Int32Array(cap), top: new Int32Array(cap), end: new Int32Array(cap), ci: new Int32Array(cap), k: new Int32Array(cap), X: new Float64Array(cap), Yw: new Float64Array(cap)};
    const WS = this._waterSpans; WS.n = 0;
    let keepable = true;
    this.groundStill = false;                                     // (water with a face under it, which never happens on a real map: not kept)
    for(let x = 0; x < W; x++){
      const ax = (x - W / 2) / f; let ybuf = H, lastH = NaN, k = 0;   // (lastH: the step before's ground height; NaN: none yet (a number either way, so it stays fast))
      for(; k < N; k++){
        const rz = zs[k], ryG = (Number.isNaN(lastH) ? -eye : lastH) - alt, rx = ax * (zcp[k] - ryG * sp);   // (the column leans with the view: aim at the height we're likely at)
        const X = C.x + sY * rz + cY * rx, Yw = C.y - cY * rz + sY * rx, d = -Yw;
        const c = Math.floor(X * inv), r = ROWS - 1 - Math.floor(d * inv), ci = c < 0 || r < 0 || c >= COLS || r >= ROWS ? -1 : r * COLS + c, code = ci < 0 ? 0 : grid[ci];
        const h = code === 2 ? -D : liftAt(X, d), ry = h - alt, zc = -ry * sp + zcp[k];
        if(zc <= 0.5){ hz[x * N + k] = ybuf; lastH = h; continue; }
        const sy = H / 2 - (ry * cp + zsp[k]) * f / zc, top = Math.max(0, Math.ceil(sy));
        if(top < ybuf){
          // (the wall: from this ground's top down to where the lower ground before it would be, at this distance)
          let faceEnd = top, syP = sy;
          if(!Number.isNaN(lastH) && h - lastH > 1.5){ const ryP = lastH - alt, zcP = -ryP * sp + zcp[k]; if(zcP > 0.5){ syP = H / 2 - (ryP * cp + zsp[k]) * f / zcP; faceEnd = Math.min(ybuf, Math.ceil(syP)); } }
          let p;
          if(code === 3){ const lx = X * inv - Math.floor(X * inv), plank = ((Math.floor(-Yw * 0.5) % 3) + 3) % 3;
            p = lx < 0.08 || lx > 0.92 ? 0xff102a4a : plank === 0 ? 0xff1a3a5a : (Math.floor(-Yw * 0.5) % 7 === 0 ? 0xff2e5a86 : 0xff386a9a); p = lit(p, light[ci]); }
          else if(code === 2){
            p = waterPx(X, Yw, ci, k);
            const n = WS.n++; WS.x[n] = x; WS.top[n] = top; WS.end[n] = ybuf; WS.ci[n] = ci; WS.k[n] = k; WS.X[n] = X; WS.Yw[n] = Yw;
            if((faceEnd < ybuf ? faceEnd : ybuf) > top) keepable = false;
          } else { const tex = code >= 5 && FT ? FT[ci] : null;
            if(tex){ const u = X * inv, v = d * inv; p = tex[Math.min(15, ((1 - (v - Math.floor(v))) * 16) | 0) * 16 + (((u - Math.floor(u)) * 16) | 0)]; }
            else p = grass[(Math.floor(Yw) & 15) * 16 + (Math.floor(X) & 15)];
            if(ci >= 0) p = lit(p, light[ci]); }
          const mix = zmix[k];
          if(mix > 0) p = shade(p, mix, hr, hg, hb);
          // The rows from the top: first the face (a steep grassy slope: the grass a little darker; a bank up from the
          // water: the dirt wall), then this ground.
          let y = top;
          const faceTo = faceEnd < ybuf ? faceEnd : ybuf;
          if(faceTo > top){
            if(code === 3 && ci >= 0 && deck[ci] === 1){
              // A bridge over the water seen from the side: its thin edge, then the water under it, in its shade.
              const under = shade(waterPx(X, Yw, ci, k), 0.62, 4, 10, 20), edge = Math.max(1, Math.round((faceTo - top) * 0.12));
              for(; y < faceTo; y++){ let q = y - top < edge ? 0xff16304a : under; if(mix > 0) q = shade(q, mix, hr, hg, hb); px[y * W + x] = q; }
            } else if(!(lastH <= -D + 0.01)){ const slopeP = lit(p, 0.86); for(; y < faceTo; y++) px[y * W + x] = slopeP; }
            else {
              const u = Math.floor(X - Yw) & 15, span = Math.max(1e-3, syP - sy), tall = h - lastH;
              for(; y < faceTo; y++){ const below = (y - sy) / span * tall, w0 = this.wallPx(wall, grass, below / D, Math.floor(below) % 8, u), dk = 1 - 0.3 * Math.min(1, below / Math.max(D, tall));
                let q = (0xff000000 | ((w0 >> 16 & 255) * dk) << 16 | ((w0 >> 8 & 255) * dk) << 8 | ((w0 & 255) * dk)) >>> 0; if(mix > 0) q = shade(q, mix, hr, hg, hb);
                px[y * W + x] = q; }
            }
          }
          for(; y < ybuf; y++) px[y * W + x] = p;
          ybuf = top;
        }
        hz[x * N + k] = ybuf; lastH = h;
        if(ybuf <= 0){ for(let j = k + 1; j < N; j++) hz[x * N + j] = 0; break; }
      }
      // What's left above the ground: haze below the horizon; above it the distant hills, the sky and the stars.
      const hx = hills[x], sa = angs[x] * 73;
      for(let y = 0; y < ybuf; y++){ const vy = vyRow[y];
        px[y * W + x] = vy >= -1e-4 ? (vy < hx ? hillRow[y] : (stars && (sa + y * 151) % 211 === 0 ? 0xffffffff : skyRow[y])) : hazeC; }
    }
    if(!keepable){ this._kept = null; return; }
    const kept = this._kept?.px.length === W * H ? this._kept.px : new Uint32Array(W * H); kept.set(px);
    this._kept = {key, map: Mp, light, ft: FT, water, grass, wall, px: kept, ws: WS};
  },
  // Showing off a catch, over you: the fish held up beside you (bobbing; bigger as the camera comes in), its name
  // above your head, and NEW! (blinking) the first time you catch that kind.
  drawShowcase(g, you, size){
    const s = this.showcase, Sc = this.P().showcase, z = this.zoom(); if(!s) return;
    const it0 = this.pic('fish_' + s.kind.id, s.kind.icon); if(!it0.complete) return;
    const it = s.look === 'shiny' && this.shinyCanvas(s.kind) || it0;   // (a shiny one: recoloured)
    const up = Math.min(1, Math.max(0, (s.t - Sc.turn * 0.6) / 0.3)), k = Math.max(1, Math.round(size * (s.trophy ? 1.6 : 1.15)));
    // (drawn at its icon's size: a big drawn sprite is shrunk to that, keeping its detail)
    const iw = s.kind.iconW || it.width, ih = s.kind.iconH || it.height, fw = iw * k, fh = ih * k, fx = Math.round(you.x0 + you.w * 0.62), fy = Math.round(you.y0 + you.h * 0.45 - up * you.h * 0.35 + Math.sin(performance.now() / 160) * 1);
    g.globalAlpha = up; g.drawImage(it, fx, fy, fw, fh); if(s.look === 'sparkle' && up > 0.5) this.drawSparkles(g, s, it, fx, fy, k * iw / it.width); g.globalAlpha = 1;
    if(up > 0.5 && Math.floor(performance.now() / 120) % 3 === 0){ g.fillStyle = '#fff8c0'; g.fillRect(fx + fw - 2, fy - 1, 1, 1); g.fillRect(fx - 1, fy + fh, 1, 1); }   // (a glint)
    const name = DGROOM.popPic(s.name.toUpperCase(), s.trophy ? '#ffd84a' : '#ffffff'); if(!name) return;   // (the font has capitals only)
    g.globalAlpha = Math.min(1, z * 1.5) * up;
    // (its weight under the name; above it NEW the first time, or RECORD when it beats your biggest)
    // The weigh-in: the weight counts up once the fish is held up, then a fanfare for something special.
    const w0 = Sc.turn * 0.6 + 0.3, wu = Math.max(0, Math.min(1, (s.t - w0) / (Sc.weigh || 0.01))), shownKg = (Math.round(s.kg * (1 - (1 - wu) ** 3) * 100) / 100).toFixed(2);
    const special = s.isNew || s.record || s.medal || s.trophy || s.look;
    if(wu >= 1 && special && !s.fanfare){ s.fanfare = performance.now(); buzz?.(40, 'drop'); }
    const kg = DGROOM.popPic(`${wu < 1 ? shownKg : s.kg} KG`, wu < 1 ? '#9fb8d0' : '#cfe8ff'), cx = you.x0 + you.w / 2;
    const ky = Math.round(you.y0 - (kg ? kg.height : 0) - 4), ny = ky - name.height - 1;
    if(kg) g.drawImage(kg, Math.round(cx - kg.width / 2), ky);
    g.drawImage(name, Math.round(cx - name.width / 2), ny);
    const tag = s.look ? this.variants()[s.look].name.toUpperCase() : s.trophy ? 'TROPHY' : s.isNew ? 'NEW' : s.record ? 'RECORD' : s.medal ? s.medal.toUpperCase() + ' MEDAL' : null;
    if(tag && s.fanfare && Math.floor(performance.now() / 260) % 2 === 0){ const nw = DGROOM.popPic(tag, !s.look && s.medal === 'silver' && !s.isNew && !s.record ? '#e0e6f0' : !s.look && s.medal === 'bronze' && !s.isNew && !s.record ? '#e8a060' : '#ffd84a'); if(nw) g.drawImage(nw, Math.round(cx - nw.width / 2), ny - nw.height - 2); }
    if(s.fanfare){ const e = (performance.now() - s.fanfare) / 700; if(e < 1){   // (a burst of sparkles from the fish)
      for(let k = 0; k < 16; k++){ const an = k / 16 * Math.PI * 2, rr = 4 + e * 26; g.fillStyle = k % 2 ? '#ffd84a' : '#fff8c0'; g.globalAlpha = (1 - e) * up;
        g.fillRect(Math.round(fx + fw / 2 + Math.cos(an) * rr), Math.round(fy + fh / 2 + Math.sin(an) * rr * 0.8), 1 + (k % 3 === 0), 1 + (k % 3 === 0)); } g.globalAlpha = 1; } }
    g.globalAlpha = 1;
  },
  // A boat with someone in it (a Worker, or you: the miner), at its own pixel size; on the ice, just them.
  // The blob seen from behind, cropped tight (to sit in the boat).
  // How big (BLOB3D / BOAT3D size) something at (x, y, h) is drawn: as big as you are from behind, at your distance,
  // and smaller (with fewer pixels) further off. Null: behind the camera.
  sizeAt(x, y, h){
    const p = this.proj(x, y, h), B = this.behind; if(!p || !B) return null;
    const kMe = B.f / (B.eye * Math.sin(B.pitch) + B.back * Math.cos(B.pitch));   // (the scale at your feet, seen from behind)
    return Math.max(0.25, Math.min(3, p.k / kMe * (this.L.meSize || 1)));
  },
  // ---- The sky: the sun by day and the moon by night go across it (rising on one side, setting on the other, by
  // the world's clock); clouds drift over in the rain. Not in the cave. Placed by where you look. ----
  skyPics: null,
  skyPic(name){
    const P = this.skyPics ||= {};
    if(P[name]) return P[name];
    const disc = (r, fill, rim, inner) => { const n = r * 2 + 1, c = document.createElement('canvas'); c.width = c.height = n + 4; const q = c.getContext('2d');
      for(let y = -r - 2; y <= r + 2; y++) for(let x = -r - 2; x <= r + 2; x++){ const d = Math.hypot(x, y);
        const col = d <= r - 1 ? fill(x, y) : d <= r ? rim : inner && d <= r + 2 ? inner : null; if(col){ q.fillStyle = col; q.fillRect(x + r + 2, y + r + 2, 1, 1); } }
      return c; };
    if(name === 'sun') return P.sun = disc(6, () => '#fff6b0', '#ffd84a', 'rgba(255,220,120,.35)');
    if(name === 'moon') return P.moon = disc(5, (x, y) => Math.hypot(x - 2, y - 1) < 2 || Math.hypot(x + 2, y + 2) < 1.2 ? '#c8ccd8' : '#eef0f6', '#b4b8c8', 'rgba(220,225,255,.18)');
    // A cloud: a few lumps of grey, darker underneath.
    const c = document.createElement('canvas'); c.width = 34; c.height = 12; const q = c.getContext('2d');
    for(const [cx, cy, r] of [[8, 7, 5], [16, 5, 6], [25, 7, 5], [13, 8, 4], [21, 8, 4]]) for(let y = -r; y <= r; y++) for(let x = -r; x <= r; x++)
      if(Math.hypot(x, y) <= r){ q.fillStyle = cy + y > 8 ? '#5e6470' : '#7f8692'; q.fillRect(cx + x, cy + y, 1, 1); }
    return P.cloud = c;
  },
  // Where a direction in the sky (az: round from the far shore, el: up from the horizon) is on the screen, or null.
  skyAt(az, el){
    const rel = Math.atan2(Math.sin(az - this.yaw), Math.cos(az - this.yaw)); if(Math.abs(rel) > 1.3) return null;
    const sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch), rx = Math.sin(rel) * Math.cos(el), ry = Math.sin(el), rz = Math.cos(rel) * Math.cos(el);
    const yc = ry * cp + rz * sp, zc = -ry * sp + rz * cp; if(zc <= 0.05) return null;
    return {x: this.w / 2 + rx * this.camF / zc, y: this.h / 2 - yc * this.camF / zc};
  },
  drawSkyBodies(g, W, H){
    if(this.water_().dark) return;
    const p = WORLD.dayPart(), [d0, d1, n1, n0] = WORLD.C().dusk, rain = WORLD.wx.rain;
    const dayLen = 1 - n1 + d1, nightLen = n0 - d0;   // (the sun's up from dawn's start to dusk's end; the moon from dusk's start to dawn's end)
    const put = (pic, az, el, alpha, z = 1) => { const s = this.skyAt(az, el); if(!s || alpha <= 0) return; const w = pic.width * z, h = pic.height * z; g.globalAlpha = alpha; g.drawImage(pic, Math.round(s.x - w / 2), Math.round(s.y - h / 2), w, h); g.globalAlpha = 1; };
    const u = ((p - n1 + 1) % 1) / dayLen;                   // (0 at sunrise to 1 at sunset)
    if(u >= 0 && u <= 1) put(this.skyPic('sun'), -1.4 + 2.8 * u, 0.03 + Math.sin(Math.PI * u) * 0.15, (1 - rain * 0.8) * Math.min(1, Math.sin(Math.PI * u) * 4));
    const v = (p - d0) / nightLen;                            // (0 at moonrise to 1 at moonset)
    if(v >= 0 && v <= 1) put(this.skyPic('moon'), 1.4 - 2.8 * v, 0.03 + Math.sin(Math.PI * v) * 0.14, (1 - rain * 0.7) * Math.min(1, Math.sin(Math.PI * v) * 4));
    if(rain > 0.08){ const cl = this.skyPic('cloud'), t = performance.now() / 1000;
      for(let k = 0; k < 14; k++){ const az = (k / 14) * Math.PI * 2 + t * 0.01 + Math.sin(k * 7.1) * 0.2, el = 0.2 + ((k * 37) % 5) * 0.03;   // (above the far trees)
        put(cl, az, el, Math.min(0.95, rain * 1.6), 2); } }
  },
  // The activity spots: bubbles popping, birds wheeling and diving, little fish skipping out of the water.
  drawSpots(g, D, t){
    const dot = (p, c, sz) => { g.fillStyle = c; g.fillRect(Math.round(p.x), Math.round(p.y), sz, sz); };
    for(const s of this.spots){ const fade = Math.min(1, s.t / 1.5, (s.life - s.t) / 2), c0 = this.proj(s.x, -s.d, -D); if(!c0) continue;
      const z = Math.max(1, Math.min(4, Math.round(c0.k * 0.7)));   // (pixel size: bigger up close)
      // (a dark patch of stirred-up water under it, slowly breathing, with a pale rim)
      const rr = (13 + Math.sin(t * 2 + s.x) * 1.5) * c0.k, ry = Math.max(2, rr * 0.4);
      g.fillStyle = `rgba(10,45,100,${fade * 0.32})`; g.beginPath(); g.ellipse(Math.round(c0.x), Math.round(c0.y), rr, ry, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = `rgba(200,230,255,${fade * 0.45})`; g.lineWidth = 1; g.stroke();
      if(s.kind === 'bubbles') for(let k = 0; k < 14; k++){ const u = (t * 0.8 + k * 0.137) % 1, an = k * 2.39, r2 = 2 + (k * 7 % 9), p = this.proj(s.x + Math.cos(an) * r2, -s.d + Math.sin(an) * r2 * 0.8, -D);
        if(p){ dot(p, `rgba(255,255,255,${fade * (u < 0.7 ? 0.95 : 0.4)})`, z); if(u > 0.8) dot({x: p.x + z, y: p.y - z}, `rgba(220,240,255,${fade * 0.8})`, z); } }
      else if(s.kind === 'birds') for(let k = 0; k < 3; k++){ const an = t * 0.9 + k * 2.1, dive = Math.max(0, Math.sin(t * 1.3 + k * 1.7)) ** 6, h = -D + 40 - dive * 38;
        const p = this.proj(s.x + Math.cos(an) * 14, -s.d + Math.sin(an) * 10, h); if(!p) continue; const wing = Math.floor(t * 6 + k) % 2 ? z : 0, c = `rgba(250,250,250,${fade})`;
        dot(p, c, z); dot({x: p.x - z, y: p.y - wing}, c, z); dot({x: p.x + z, y: p.y - wing}, c, z); dot({x: p.x - 2 * z, y: p.y + z - wing * 2}, c, z); dot({x: p.x + 2 * z, y: p.y + z - wing * 2}, c, z);
        if(dive > 0.85){ const q = this.proj(s.x + Math.cos(an) * 14, -s.d + Math.sin(an) * 10, -D); if(q){ dot(q, `rgba(255,255,255,${fade})`, z); dot({x: q.x - z, y: q.y}, `rgba(255,255,255,${fade * 0.6})`, z); dot({x: q.x + z, y: q.y}, `rgba(255,255,255,${fade * 0.6})`, z); } } }
      else for(let k = 0; k < 6; k++){ const u = (t * 1.1 + k * 0.23) % 1, hop = Math.sin(u * Math.PI) * 7, an = k * 1.7 + Math.floor(t * 1.1 + k * 0.23) * 0.9, p = this.proj(s.x + Math.cos(an) * 8, -s.d + Math.sin(an) * 6, -D + hop);
        if(p && u < 0.9){ dot(p, `rgba(215,230,245,${fade})`, z); dot({x: p.x + z, y: p.y}, `rgba(150,172,195,${fade})`, z); } } }
  },
  // Lantern light: a warm glow round each lantern at dusk and night (over the dark), then the lantern itself.
  // The shop's hut in real 3D (SHOP3D) for this frame: s is the shop's place (its door toward the porch, s.face),
  // lift its ground height. Gives {box (on screen), draw(g, opt)}, or null when it's off the screen.
  hut3d(s, lift){ return this.model3d(SHOP3D, s, lift, [14, 9], [[-16, 0, -11], [16, 0, -11], [16, 0, 11], [-16, 0, 11], [-16, 24, 0], [16, 24, 0], [-16, 17, -11], [16, 17, 11], [-16, 17, 11], [16, 17, -11]]); },
  // A real-3D model (SHOP3D, BENCH3D) at s ({x, y: -d, face: which way its front looks}) on ground lift high, for this
  // frame: {box (on screen, from the corners given), draw(g, opt)}, or null when off the screen.
  // foot: half its width and depth at the bottom (model units): it stands on the highest ground under it, with a
  // stone foundation down to the ground where the ground falls away (so it never sinks in or floats).
  model3d(MODEL, s, lift, foot, corners){
    const U0 = MODEL.UNIT, fa = Math.cos(s.face), fb = Math.sin(s.face);
    let lo = lift, hi = lift;
    if(this.map().hilly) for(const [mx, mz] of [[-foot[0], -foot[1]], [foot[0], -foot[1]], [foot[0], foot[1]], [-foot[0], foot[1]], [0, 0]]){
      const l = this.liftAt(s.x + (mx * fa + mz * fb) * U0, -(s.y - (-mx * fb + mz * fa) * U0)); if(l < lo) lo = l; if(l > hi) hi = l; }
    lift = hi; const base = (hi - lo) / U0 + 0.4;   // (the foundation's depth, model units: a little into the ground too)
    corners = [...corners, ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * foot[0], -base, b * foot[1]])];
    const C = this.cam, sp = Math.sin(this.camPitch), cp = Math.cos(this.camPitch), Y = this.yaw, sY = Math.sin(Y), cY = Math.cos(Y);
    const U = MODEL.UNIT, ca = Math.cos(s.face), sa = Math.sin(s.face), eye = this.camEye + (this.camZ || 0), f = this.camF, W2 = this.w / 2, H2 = this.h / 2;
    const toCam = (mx, my, mz) => { const x = s.x + (mx * ca + mz * sa) * U, y = s.y - (-mx * sa + mz * ca) * U, dx = x - C.x, dy = y - C.y;
      const rx = dx * cY + dy * sY, rz = dx * sY - dy * cY, ry = lift + my * U - eye; return [rx, ry * cp + rz * sp, -ry * sp + rz * cp]; };
    const toScreen = q => q[2] <= 1 ? null : {x: W2 + q[0] * f / q[2], y: H2 - q[1] * f / q[2]};
    const world = v => [v[0] * ca + v[2] * sa, v[1], -v[0] * sa + v[2] * ca];
    // (its box: the corners of the walls and the roof's ridge)
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for(const [mx, my, mz] of corners){
      const q = toScreen(toCam(mx, my, mz)); if(!q) return null; x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
    if(x1 < 0 || x0 > this.w) return null;
    // (how near its nearest corner is: ground is only in front of it if it's nearer than that)
    let near = 1e9; for(const [mx, , mz] of corners){ const x = s.x + (mx * ca + mz * sa) * U, y = s.y - (-mx * sa + mz * ca) * U; near = Math.min(near, (x - C.x) * sY - (y - C.y) * cY); }
    // The foundation: stone sides from the bottom down into the ground (only the ones facing you), under the model.
    const stone = g => { if(base < 0.6) return; const [hx, hz] = foot, o = toCam(0, 0, 0);
      for(const [a, b, nx, nz] of [[[-hx, hz], [hx, hz], 0, 1], [[hx, -hz], [-hx, -hz], 0, -1], [[hx, hz], [hx, -hz], 1, 0], [[-hx, -hz], [-hx, hz], -1, 0]]){
        const pts = [[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], -base, b[1]], [a[0], -base, a[1]]].map(q => toCam(...q)), scr = pts.map(toScreen); if(scr.some(q => !q)) continue;
        const nn = toCam(nx, 0, nz), mid = pts.reduce((m, q) => [m[0] + q[0] / 4, m[1] + q[1] / 4, m[2] + q[2] / 4], [0, 0, 0]);
        if((nn[0] - o[0]) * mid[0] + (nn[1] - o[1]) * mid[1] + (nn[2] - o[2]) * mid[2] >= 0) continue;
        const wn = world([nx, 0, nz]), lum = -0.45 * wn[0] + 0.45 * wn[2];
        g.beginPath(); g.moveTo(scr[0].x, scr[0].y); for(let i = 1; i < 4; i++) g.lineTo(scr[i].x, scr[i].y); g.closePath();
        g.fillStyle = lum > 0.2 ? '#8a8478' : lum > -0.2 ? '#76706a' : '#625c56'; g.fill(); g.strokeStyle = '#2a1608'; g.lineWidth = 1; g.stroke(); } };
    return {box: {x0: Math.floor(x0) - 1, y0: Math.floor(y0) - 1, x1: Math.ceil(x1) + 1, y1: Math.ceil(y1) + 1}, dummy: this._hutDummy ||= {width: 1, height: 1}, near,
            draw: (g, opt = {}) => { if(!opt.glow) stone(g); return MODEL.draw(g, toCam, toScreen, {...opt, world}); }};
  },
  // The joystick's ring where your left finger is (dx, dy: how far the knob's pushed; no arguments: hidden).
  showJoy(dx = 0, dy = 0){
    const el = $('pondJoy'), J = this.joy; if(!el) return;
    if(!J){ el.hidden = true; return; }
    const host = $('pond').getBoundingClientRect();
    el.hidden = false; el.style.left = `${J.x - host.left}px`; el.style.top = `${J.y - host.top}px`; el.firstElementChild.style.transform = `translate(${dx}px, ${dy}px)`;
  },
  // ---- Emotes (CFG.fishing.emotes; the button by Orders): a speech bubble with the emote's emoji over you for a
  // moment (emote.seconds). ----
  emote(id){
    const E = this.P().emotes, e = E.list.find(x => x.id === id); $('emotePick').hidden = true; if(!e) return;
    const b = $('emoteBubble'); b.textContent = e.emoji; b.setAttribute('aria-label', e.name); b.hidden = false;
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    this.emoteUntil = performance.now() + E.seconds * 1000; buzz?.(10, 'tap');
  },
  togglePick(){
    const el = $('emotePick');
    if(!el.childElementCount) el.innerHTML = this.P().emotes.list.map(e => `<button class="emoteopt" data-emote="${e.id}" aria-label="${esc(e.name)}"><span>${e.emoji}</span><small>${esc(e.name)}</small></button>`).join('');
    el.hidden = !el.hidden;
  },
  // (each frame: the bubble kept over your head, where you are on the screen; gone when its time is up)
  placeEmote(you){
    const b = $('emoteBubble'); if(b.hidden) return;
    if(!you || performance.now() > (this.emoteUntil || 0)){ b.hidden = true; return; }
    const box = this.canvas.getBoundingClientRect(), host = $('pond').getBoundingClientRect(), k = box.width / this.w;
    b.style.left = `${box.left - host.left + (you.x0 + you.w / 2) * k}px`; b.style.top = `${box.top - host.top + you.y0 * k}px`;
  },
  drawLamps(g, lamps){
    if(!lamps.length) return;
    const Lt = CFG.fishing.lake.lantern, dark = this.water_().dark ? 1 : this.night();
    if(dark > 0.08){ g.globalCompositeOperation = 'lighter';
      for(const l of lamps){ const r = Math.max(6, Lt.glow * l.k), gr = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, r);
        gr.addColorStop(0, `rgba(255,190,90,${Lt.strength * dark * l.a})`); gr.addColorStop(1, 'rgba(255,170,60,0)');
        g.fillStyle = gr; g.fillRect(l.x - r, l.y - r, r * 2, r * 2); }
      g.globalCompositeOperation = 'source-over'; }
    for(const l of lamps){ const s = Math.max(1, Math.round(l.k * 1.2));   // (the lantern: a little frame with a flame in it)
      g.globalAlpha = l.a; g.fillStyle = '#2a2018'; g.fillRect(l.x - s, l.y - 2 * s, 2 * s + 1, 3 * s + 1);
      g.fillStyle = dark > 0.08 ? '#ffd870' : '#e8b84a'; g.fillRect(l.x - s + 1, l.y - 2 * s + 1, 2 * s - 1, 3 * s - 1); g.globalAlpha = 1; }
  },
  // A boat rower's colour (not your blue): one of the low-poly blob's tints, by their look.
  tintOf(look){ const T = BLOB3D.TINTS; return T[look % T.length]; },
  blobBack(crown, size = 1, angle = Math.PI, tint = null, face){
    const key = 'blobBack' + (crown ? 'c' : '') + size + (tint ? tint + angle.toFixed(2) : '') + (face ?? ''); if(this.pics[key]) return this.pics[key];
    const src = BLOB3D.pic(angle, {crown, flat: true, size, tint, face}), g0 = src.getContext('2d'), d = g0.getImageData(0, 0, src.width, src.height).data;
    let x0 = src.width, y0 = src.height, x1 = 0, y1 = 0;
    for(let y = 0; y < src.height; y++) for(let x = 0; x < src.width; x++) if(d[(y * src.width + x) * 4 + 3]){ x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1; c.getContext('2d').drawImage(src, -x0, -y0);
    return this.pics[key] = c;
  },
  // A boat seen from the lake's camera (BOAT3D, turned: o.angle, as BLOB3D's), with whoever is in it sitting on its
  // seat: you (the low-poly blob from behind, cropped), a Worker (the blob too, in their own colour, facing the bow), or
  // no one (o.empty). o.size: how big (see sizeAt). On the ice there's no boat: just the Worker, standing. The boat's
  // near side is drawn over them, so they sit down inside it.
  boatPic(o){
    const winter = this.winter();
    const size = Math.round((o.size || 1) * 8) / 8, k = BOAT3D.turn(o.angle || 0), ang = k / BOAT3D.TURNS * Math.PI * 2, cache = this.pics.boats ||= {};
    // (a Worker rows facing the way their boat goes, in their own colour; on the ice they stand, the whole blob)
    if(winter && !o.empty && !o.me) return BLOB3D.pic(ang, {flat: true, size, tint: this.tintOf(o.look), face: o.face});
    const key = (o.empty ? 'empty' : o.me ? 'me' + (RAID.owns('crown') ? 'c' : '') : 'bt' + o.look + 'f' + (o.face ?? '')) + (winter ? 'i' : '@' + k) + 'x' + size;
    if(cache[key]) return cache[key];
    const body = o.empty ? null : o.me ? this.blobBack(RAID.owns('crown'), size) : this.blobBack(false, size, ang, this.tintOf(o.look), o.face);
    const bwid = body ? body.naturalWidth || body.width : 0, bhei = body ? body.naturalHeight || body.height : 0;
    if(winter){ if(!body) return null; return cache[key] = body; }
    const hull = Math.round(size * (CFG.fishing.lake.boatScale || 1) * 8) / 8;   // (the hull drawn bigger than the rower)
    const B = BOAT3D.pic(ang, false, hull), N = BOAT3D.pic(ang, true, hull), BW = B.pic.width, BH = B.pic.height;
    if(!body) return cache[key] = B.pic;
    const sink = Math.round(CFG.fishing.lake.boatSink * size), top = Math.max(0, bhei - sink - B.seat[1]);   // (how far down into the boat they sit)
    const pic = document.createElement('canvas'); pic.width = Math.max(BW, bwid); pic.height = BH + top;
    const q = pic.getContext('2d'), ox = Math.round((pic.width - BW) / 2), rx = ox + B.seat[0] - Math.round(bwid / 2), ry = top + B.seat[1] + sink - bhei;
    q.drawImage(B.pic, ox, top);
    q.save(); q.beginPath(); q.rect(0, 0, pic.width, top + B.seat[1] + Math.round(2 * size)); q.clip();   // (nothing of them below the seat: it would show under a narrow hull)
    q.drawImage(body, rx, ry); q.restore(); q.drawImage(N.pic, ox, top);
    return cache[key] = pic;
  },
  lineEnd(c){
    const D = this.L.pitDepth, m = this.me;
    if(c.state === 'fly'){ const u = 1 - c.t / 0.35; return this.proj(m.x + (c.x - m.x) * u, -(m.d + (c.d - m.d) * u), -D + 6 + Math.sin(Math.PI * u) * 30); }
    if(c.state === 'reel'){ const r = this.reelAt(c); return this.proj(r.x, -r.d, -D); }
    return this.proj(c.x, -c.d, -D);
  },
  drawLine(g, tip){
    const c = this.line; if(!c || c.state === 'land') return;
    const tense = c.state === 'reel' ? c.tension : 0, now = performance.now();
    const colour = tense > 0.8 ? (Math.floor(now / 120) % 2 ? '#ff3a2a' : '#ffb0a0') : tense > 0.5 ? '#ffd84a' : '#f4f8fa';
    const at = this.lineEnd(c); if(!at) return;
    const bob = c.state === 'nibble' ? Math.floor(now / 150) % 2 : c.state === 'bite' ? 2 : 0;
    // The line sags while slack and pulls straight as it tightens; it twitches when a fish is about to pull.
    const twitch = c.phase === 'tell' ? Math.round(Math.sin(now / 25)) : 0;
    this.pixLine(g, tip, {x: at.x + twitch, y: at.y + bob}, colour, c.state === 'reel' ? (1 - Math.min(1, tense)) * 6 : 8);
    if(c.state !== 'reel'){
      if(c.state !== 'bite'){ const s = Math.max(1, Math.min(3, Math.round(at.k * 0.6))); g.fillStyle = '#fff'; g.fillRect(Math.round(at.x), Math.round(at.y + bob) - s, s, s); g.fillStyle = '#e83a3a'; g.fillRect(Math.round(at.x), Math.round(at.y + bob), s, s); }
      if(c.state === 'bite'){   // the timing ring: shrinking over the bite window, gold while a strike would be perfect
        const P2 = this.P(), since = P2.biteWindow - c.t, u = Math.max(0, Math.min(1, c.t / P2.biteWindow)), perfect = since <= P2.perfect * this.hook_().perfect;
        const rad = Math.max(2, (3 + u * 9) * Math.max(0.6, Math.min(2, at.k * 0.5)));
        g.strokeStyle = perfect ? '#ffd84a' : since <= P2.strike.good * P2.biteWindow ? '#ffffff' : '#ff9a7a'; g.lineWidth = 1;
        g.beginPath(); g.ellipse(Math.round(at.x) + 0.5, Math.round(at.y) + 0.5, rad, rad * 0.55, 0, 0, Math.PI * 2); g.stroke();
        if(Math.floor(now / 70) % 2){ g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(Math.round(at.x) - 2, Math.round(at.y) - 1, 1, 1); g.fillRect(Math.round(at.x) + 2, Math.round(at.y) - 2, 1, 1); } }   // (splashing where it went under)
      if(c.state === 'bite'){ const fx = Math.round(at.x), fy = Math.round(at.y) - 12 - (Math.floor(now / 100) % 2);   // "!" over where it went under
        g.fillStyle = '#000'; g.fillRect(fx - 2, fy - 1, 5, 11); g.fillStyle = '#ffd84a'; g.fillRect(fx - 1, fy, 3, 6); g.fillRect(fx - 1, fy + 7, 3, 2); }
    }
  },
  // While reeling: how far in (a bar under the catch) and the tension (an upright bar), a "!" before a pull.
  drawFightBars(g, you){
    const c = this.line, r = this.reelAt(c), at = this.proj(r.x, -r.d, -this.L.pitDepth);
    if(at){
      const segs = CFG.progressBar.segments, bw = segs * 2 + 2, bx = Math.round(at.x - bw / 2), by = Math.round(at.y) + 4, n = Math.floor(Math.max(0, Math.min(1, c.progress)) * segs);
      g.fillStyle = '#000'; g.fillRect(bx, by, bw, 4); g.fillStyle = '#2a3a2a'; g.fillRect(bx + 1, by + 1, bw - 2, 2); g.fillStyle = '#6ad04a'; g.fillRect(bx + 1, by + 1, n * 2, 2);
      if(c.phase === 'tell' && Math.floor(performance.now() / 90) % 2){ g.fillStyle = '#000'; g.fillRect(Math.round(at.x) - 2, Math.round(at.y) - 14, 5, 10); g.fillStyle = '#ff5a3a'; g.fillRect(Math.round(at.x) - 1, Math.round(at.y) - 13, 3, 5); g.fillRect(Math.round(at.x) - 1, Math.round(at.y) - 7, 3, 2); }
      if(c.phase === 'jump'){ const u = c.pt / c.fs.jump, ok = u >= c.fs.apex[0] && u <= c.fs.apex[1]; if(ok && !c.burst){ const pic = DGROOM.popPic('TAP!', '#ffd84a'); if(pic) g.drawImage(pic, Math.round(at.x - pic.width / 2), Math.round(at.y) - 44); } }
    }
    if(!you) return;
    const tense = c.tension, bx2 = you.x0 - 8, by2 = you.y0 - 6, bh = 26, fill = Math.round(Math.min(1, tense) * (bh - 2));
    g.fillStyle = '#000'; g.fillRect(bx2, by2, 5, bh); g.fillStyle = '#333'; g.fillRect(bx2 + 1, by2 + 1, 3, bh - 2);
    const TP = this.P().tensionPlay, inSweet = tense >= TP.sweet[0] && tense <= TP.sweet[1];
    g.fillStyle = tense > 0.8 ? '#ff3a2a' : inSweet ? '#6ad04a' : tense > 0.5 ? '#ffd84a' : '#7ab8ff'; g.fillRect(bx2 + 1, by2 + bh - 1 - fill, 3, fill);
    // (the sweet band: two green marks beside the bar; reel inside it to bring the fish in faster)
    g.fillStyle = '#6ad04a'; for(const v of TP.sweet){ const y = Math.round(by2 + bh - 1 - v * (bh - 2)); g.fillRect(bx2 - 2, y, 2, 1); g.fillRect(bx2 + 5, y, 2, 1); }
    if(c.slack > 0.5 && Math.floor(performance.now() / 140) % 2){ const pic = DGROOM.popPic('SLACK!', '#7ab8ff'); if(pic) g.drawImage(pic, bx2 - Math.round(pic.width / 2), by2 - pic.height - 3); }
  },
  // The Fish finder (an upgrade): a sonar screen, top right. You at the bottom middle, facing up; fish as blips.
  drawFinder(g){
    const W = this.w, m = this.me, pw = 46, ph = 36, x0 = W - pw - 4, y0 = 34, cx = x0 + pw / 2, cy = y0 + ph - 5, range = 110, s = (ph - 8) / range, Y = this.yaw, now = performance.now();
    g.fillStyle = '#000'; g.fillRect(x0 - 1, y0 - 1, pw + 2, ph + 2); g.fillStyle = '#0a2a1a'; g.fillRect(x0, y0, pw, ph);
    g.fillStyle = '#1a4a2a'; for(const r of [0.33, 0.66, 1]) for(let k = 0; k <= 20; k++){ const a = -Math.PI / 2 + (k / 20 - 0.5) * 2.2; const x = cx + Math.cos(a) * r * (ph - 8), y = cy + Math.sin(a) * r * (ph - 8); if(x > x0 && x < x0 + pw && y > y0) g.fillRect(Math.round(x), Math.round(y), 1, 1); }
    const sweep = ((now / 1500) % 1) * 2.2 - 1.1; this.pixLine(g, {x: cx, y: cy}, {x: cx + Math.sin(sweep) * (ph - 8), y: cy - Math.cos(sweep) * (ph - 8)}, '#2a7a4a');
    for(const f of this.fish){
      const dx = f.x - m.x, dd = f.d - m.d, fwd = dx * Math.sin(Y) + dd * Math.cos(Y), right = dx * Math.cos(Y) - dd * Math.sin(Y);
      const x = Math.round(cx + right * s), y = Math.round(cy - fwd * s); if(x <= x0 || x >= x0 + pw - 1 || y <= y0 || y >= y0 + ph - 1) continue;
      g.fillStyle = f.trophy ? '#ff5a3a' : f.kind.rare ? '#ffd84a' : '#7fe07f'; g.fillRect(x, y, f.trophy ? 3 : 2, f.trophy ? 2 : 1);
    }
    for(const [o, col] of [[this.bottle, '#ffffff'], [this.tspot, '#ffd84a']]){ if(!o || Math.floor(now / 300) % 2) continue;
      const dx = o.x - m.x, dd = o.d - m.d, fwd = dx * Math.sin(Y) + dd * Math.cos(Y), right = dx * Math.cos(Y) - dd * Math.sin(Y);
      const x = Math.round(cx + right * s), y = Math.round(cy - fwd * s); if(x > x0 && x < x0 + pw - 2 && y > y0 && y < y0 + ph - 2){ g.fillStyle = col; g.fillRect(x, y, 2, 2); } }
    g.fillStyle = '#fff'; g.fillRect(Math.round(cx) - 1, cy, 3, 2);
    // Under it: the depth where your line is (or under you), and its habitat's colour as a little bar.
    const at = this.line ? this.line : m, dp = this.depthAt(at.x, at.d), pic = dp ? DGROOM.popPic(dp.toFixed(1) + ' m', '#7fe07f') : null;
    if(pic){ g.fillStyle = '#000'; g.fillRect(x0 - 1, y0 + ph + 1, pw + 2, 13); g.drawImage(pic, Math.round(cx - pic.width / 2), y0 + ph + 1); }
  },

  pixLine(g, a, b, colour, sag = 0){
    g.fillStyle = colour; const n = Math.max(1, Math.round(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))));
    for(let k = 0; k <= n; k++){ const f = k / n; g.fillRect(Math.round(a.x + (b.x - a.x) * f), Math.round(a.y + (b.y - a.y) * f + Math.sin(f * Math.PI) * sag), 1, 1); }
  },
  // ---- The buttons (bottom left) and their windows ----
  drawButtons(){
    if(!$('emoteIcon').getAttribute('src')) $('emoteIcon').src = fwArt(['..OOOOOOO..', '.OYYYYYYYO.', 'OYYYYYYYYYO', 'OYYOYYYOYYO', 'OYYOYYYOYYO', 'OYYYYYYYYYO', 'OYOYYYYYOYO', 'OYYOOOOOYYO', '.OYYYYYYYO.', '..OOOOOOO..'], {O: '#2a1a08', Y: '#ffd84a'}).toDataURL();   // (the Emotes button's smiley)
    const b = this.bait(), l = this.lure(), img = $('baitIcon'), it = b ? itemOf(b.item) : l || null;
    const src = it ? it.icon : this.wormIcon, w = it?.iconW || 11, h = it?.iconH || 12;
    if(img.getAttribute('src') !== src) img.src = src;
    Object.assign(img.style, {width: `calc(${w}*var(--sp))`, height: `calc(${h}*var(--sp))`, left: `calc(${Math.floor((26 - w) / 2)}*var(--sp))`, top: `calc(${Math.floor((25 - h) / 2)}*var(--sp))`});
    $('baitCount').textContent = b ? fmt(S.inv[b.item]) : '';
    for(const [id, pic] of [['fishWaterIcon', this.waterIcon], ['fishInfoIcon', this.infoIcon]]){ const el = $(id);
      if(!el.getAttribute('src')){ el.src = pic; Object.assign(el.style, {width: 'calc(11*var(--sp))', height: 'calc(11*var(--sp))', left: 'calc(7.5*var(--sp))', top: 'calc(7*var(--sp))'}); } }
    const book = $('fishLogIcon');
    if(!book.getAttribute('src')){ book.src = this.bookIcon; Object.assign(book.style, {width: 'calc(11*var(--sp))', height: 'calc(12*var(--sp))', left: 'calc(7*var(--sp))', top: 'calc(6*var(--sp))'}); }
  },
  boatIcon: pixelIcon(['...........', '.....O.....', '....OYO....', '....OYO....', '...OOOOO...', '...........', 'OOOOOOOOOOO', 'OBBBBBBBBBO', '.OBBBBBBBO.', '..OOOOOOO..', '...........'], {O: '#000', Y: '#ffd84a', B: '#9a6a38'}),
  lanternIcon: pixelIcon(['....OOO....', '...O...O...', '..OOOOOOO..', '..OYYYYYO..', '..OYWWYYO..', '..OYWWYYO..', '..OYYYYYO..', '..OOOOOOO..', '...OOOOO...'], {O: '#2a2018', Y: '#ffc94a', W: '#fff4c0'}),
  waterIcon: pixelIcon(['...........', '..O.....O..', '.OBO...OBO.', 'OBLBO.OBLBO', 'BLLLBOBLLLB', '...........', '..O.....O..', '.OBO...OBO.', 'OBLBO.OBLBO', 'BLLLBOBLLLB', '...........'], {O: '#000', B: '#2f63d8', L: '#8ab0ff'}),
  infoIcon: pixelIcon(['...OOOOO...', '..OWWWWWO..', '.OWWWKWWWO.', 'OWWWWWWWWWO', 'OWWWKKWWWWO', 'OWWWWKWWWWO', 'OWWWWKWWWWO', '.OWWKKKWWO.', '..OWWWWWO..', '...OOOOO...', '...........'], {O: '#000', W: '#f4eee0', K: '#2f63d8'}),
  wormIcon: pixelIcon(['...........', '.......OO..', '......OPPO.', '..OO..OPO..', '.OPPO.OPO..', 'OPOOPOPO...', 'OPO.OPPO...', '.O...OO....'], {O: '#000', P: '#e88a9a'}),
  bookIcon: pixelIcon(['.OOOOOOOOO.', 'OBBBBBBBBWO', 'OBLLLLLLBWO', 'OBBBBBBBBWO', 'OBBYYYYBBWO', 'OBBBBBBBBWO', 'OBBBBBBBBWO', 'OBBBBBBBBWO', 'OOOOOOOOOWO', '.OWWWWWWWWO', '..OOOOOOOO.'], {O: '#000', B: '#3a6ad8', L: '#8ab0ff', W: '#f4eee0', Y: '#ffd84a'}),
  // Tackle: each part on its own tab (Bait, the Bait bench, Lures, Line, Hook).
  pickBait(keep = false){
    if(!keep) this.tab.bait = 'bait';
    SCREEN.panel('Tackle', ''); SCREEN.current = 'bait'; $('screen').classList.add('compact');
    const pic = it => `<img alt="" src="${it.icon}"${iconSize(it)}>`;
    const rows = CFG.bait.map(b => { const it = itemOf(b.item), have = S.inv[b.item] || 0, on = this.bait() === b;
      return `<div class="brow${have ? '' : ' eqoff'}">${pic(it)}<span class="rtext"><b>${esc(it.name)}</b><small>${esc(b.says)} · have ${fmt(have)}</small></span>
        <span class="bbtns">${UI.buy('bait', `${on ? 'In use' : 'Use'}`, {value: `${b.item}`, off: !(have && !on)})}</span></div>`; }).join('');
    const lures = CFG.crafting.filter(t => t.lure).map(l => { const have = S.inv[l.id] || 0, on = this.lure() === l, names = l.lure.fish.map(id => itemOf(id)?.name).filter(Boolean).join(', ');
      return `<div class="brow${have ? '' : ' eqoff'}">${pic(l)}<span class="rtext"><b>${esc(l.name)}</b><small>Kept. For ${esc(names)}: more of them, sooner, easier · ${have ? 'have ' + fmt(have) : 'make at Crafting'}</small></span>
        <span class="bbtns">${UI.buy('lure', `${on ? 'Take off' : 'Use'}`, {value: `${on ? '' : l.id}`, off: !(have)})}</span></div>`; }).join('');
    const bench = this.benchHtml(), T = this.P().tackle;
    const {cur, html: tabs} = this.tabsHtml('bait', [['bait', 'Bait'], ...(bench ? [['bench', 'Bench']] : []), ['lures', 'Lures'], ['line', 'Line'], ['hook', 'Hook']]);
    const body = cur === 'bait' ? `${UI.top([], 'One bait is used up each time a fish is hooked. Seaweed comes from the lake; the rest from the forest. A Bluegill (or in winter an Ice perch) is live bait.')}
        ${UI.list('', `<div class="brow"><img alt="" src="${this.wormIcon}"${iconSize({})}><span class="rtext"><b>No bait</b><small>fish bite at the normal pace</small></span>
        <span class="bbtns">${UI.buy('bait', `${this.bait() ? 'Use' : 'In use'}`, {value: '', off: !(this.bait())})}</span></div>${rows}`)}`
      : cur === 'bench' ? bench : cur === 'lures' ? UI.list('', lures) : this.tackleRows(cur, cur === 'line' ? T.lines : T.hooks);
    screenBody().innerHTML = `<div class="furnace baitwin">${tabs}<div class="tabscroll">${body}</div></div>`;
  },
  // The line and hook rows in the Tackle window (yours to pick; the rest are at the fishing shop).
  tackleRows(only, onlyList){
    const T = this.P().tackle, cur = {line: this.line_(), hook: this.hook_()};
    const rows = (kind, list) => list.map(t => { const own = this.ownsTackle(t), on = cur[kind] === t;
      return `<div class="brow${own ? '' : ' eqoff'}"><img alt="" src="${this.tackleIcon(t)}" style="width:calc(11*var(--sp));height:calc(10*var(--sp))"><span class="rtext"><b>${esc(t.name)}</b><small>${esc(t.says)}${own ? '' : ' · at the fishing shop'}</small></span>
        <span class="bbtns">${UI.buy('tackle', `${on ? 'In use' : 'Use'}`, {value: `${kind}:${t.id}`, off: !(own && !on)})}</span></div>`; }).join('');
    if(only) return UI.list('', rows(only, onlyList));   // (one tab: lines or hooks)
    return UI.list('Line', rows('line', T.lines)) + UI.list('Hook', rows('hook', T.hooks));
  },
  // ---- The fish log: every kind as a small square (tap one: its page), then medals, tasks, the contest and more.
  // Where to fish (Waters) and today's news (Info) have their own buttons on the fishing screen. ----
  fishWhere(k){
    const P = this.P(), wname = id => this.waters().find(w => w.id === id)?.name.toLowerCase() || id;
    return [k.waters && !k.waters.includes('lake') ? 'in the ' + k.waters.map(wname).join(', ').replace(/^the /, '') : '', k.likes ? 'likes ' + k.likes.map(h => P.habitats[h].toLowerCase()).join(' and ') : '', this.moodText(k), this.pageText(k), k.boat ? 'far out: from a boat' : '', k.time === 'night' ? 'night' : k.time === 'dawn' ? 'dawn and dusk' : '', k.winter ? 'winter, under the ice' : k.ice ? 'also in winter' : ''].filter(Boolean).join(', ');
  },
  // The log itself first; everything else on its own tab: tasks, the contest, trophies, achievements, odd catches,
  // and the aquarium once it's built.
  showLog(keep = false){
    if(!keep) this.tab.log = 'log';
    SCREEN.panel('Fish log', ''); SCREEN.current = 'fishlog'; $('screen').classList.add('compact');
    const log = this.log(), seen = CFG.fishItems.filter(k => log[k.id]?.n).length;
    const square = k => { const e = log[k.id], medal = this.medalFor(k, e?.kg || 0);
      return `<button class="fishsq${e?.n ? '' : ' unseen'}" data-fishpage="${k.id}" aria-label="${e?.n ? esc(k.name) : 'Not caught yet'}" style="background-image:url(${SPRITES.equipButton})"><img alt="" src="${k.icon}"${iconSize(k)}>${medal ? `<i class="fsqmedal">${this.medalImg(medal)}</i>` : ''}${this.anyVariant(k.id) ? '<i class="fsqvar"></i>' : ''}</button>`; };
    // (the fish under each water they live in, in the waters' order: a fish of two waters shows under both; a
    // water you haven't opened yet is shown too, a little dimmed)
    const placed = new Set(), groups = this.waters().map(w => { const ks = CFG.fishItems.filter(k => (k.waters || ['lake']).includes(w.id)); ks.forEach(k => placed.add(k)); return [w, ks]; }).filter(([, ks]) => ks.length);
    const rest = CFG.fishItems.filter(k => !placed.has(k));
    const squares = [...groups, ...(rest.length ? [[{name: 'Elsewhere'}, rest]] : [])].map(([w, ks]) => `<p class="fishgroup${w.id && !this.waterOpen(w) ? ' locked' : ''}">${esc(w.name.replace(/^The /, '').replace(/^./, c => c.toUpperCase()))} <small>${ks.filter(k => log[k.id]?.n).length}/${ks.length}</small></p><div class="fishgrid">${ks.map(square).join('')}</div>`).join('');
    const odd = log.odd || {}, odds = CFG.oddCatches.map(([id]) => itemOf(id)).filter(it => odd[it.id]);
    const C = this.contest(), ck = itemOf(C.kind), rivals = [...this.contestRivals(C), {name: 'You', kg: C.best, you: true}].sort((a, b) => b.kg - a.kg);
    const left = clock(((this.week() + 1) * 7 - 3) * 86400 - Date.now() / 1000);
    const contest = `<p class="lhead">This week's contest: biggest ${esc(ck?.name || '')}</p><div class="stub">${rivals.map((r, i) => `${i + 1}. ${r.you ? '<b>You</b>' : esc(r.name)}: ${r.kg ? r.kg + ' kg' : '-'}`).join('<br>')}<br><small>Ends in ${left}. Places 1 to 3 win a prize.</small></div>`;
    const trophies = this.questHtml(), tank = this.tankHtml();
    const {cur, html: tabs} = this.tabsHtml('log', [['log', 'Log'], ['tasks', 'Tasks'], ['contest', 'Contest'], ['trophies', 'Trophies'], ['ach', 'Goals'], ['odd', 'Odd'], ...(tank ? [['tank', 'Tank']] : [])]);
    const body = {
      log: () => `<p class="lhead">Fish ${seen}/${CFG.fishItems.length}</p>${squares}<div class="stub">Medals: +${this.medalBonus('fish')}% chance of an extra fish</div>`,
      tasks: () => `<p class="lhead">Today's tasks (fish tickets)</p><div class="stub">${this.daily().tasks.map(t2 => `${t2.done ? '✓' : '·'} ${esc(this.taskText(t2))}: ${t2.done ? 'done' : `${Math.min(t2.got, t2.n)}/${t2.n}`} (${t2.pay})`).join('<br>')}</div>`,
      contest: () => contest, trophies: () => trophies || '<div class="stub">No trophies yet.</div>', ach: () => this.achHtml() || '<div class="stub">Nothing yet.</div>',
      odd: () => `<div class="stub">Odd catches: ${odds.length ? odds.map(it => `<img alt="" src="${it.icon}"${iconSize(it)}> ${esc(it.name)} ×${fmt(odd[it.id])}`).join(', ') : 'none yet'}</div>`,
      tank: () => tank,
    }[cur]();
    screenBody().innerHTML = `<div class="furnace fishlog">${tabs}<div class="tabscroll">${body}</div></div>`;
    if(cur === 'tank') this.aquarium();
  },
  // A fish's page (a small window by its square): caught, biggest, medals, how it fights, where and when.
  fishPage(id, anchor){
    const k = CFG.fishItems.find(x => x.id === id); if(!k) return;
    const P = this.P(), e = this.log()[k.id], lv = SKILLS.level('fishing'), medal = this.medalFor(k, e?.kg || 0), fs = P.fights[k.fight];
    const lines = e?.n ? [`Caught ${fmt(e.n)}${e.kg ? ` · biggest ${e.kg} kg` : ''}`, `Fights: ${fs.name}`,
        `Medals: ${['bronze', 'silver', 'gold'].map(m => `${m} ${this.medalSize(k, m)} kg`).join(' · ')}`]
      : [k.level > lv ? `Fishing Lv ${k.level}` : k.bait ? `Needs ${itemOf(k.bait).name.toLowerCase()} bait` : k.rare ? 'Rare: bait helps' : 'Not caught yet'];
    const where = this.fishWhere(k);
    SLOTPOP.custom(anchor, e?.n ? k.name : '???', `<div class="popin fishpage"><div class="fphead"><img alt="" class="${e?.n ? '' : 'unseen'}" src="${k.icon}"${k.artW ? iconSize({iconW: Math.round(k.artW * Math.min(1, 56 / k.artW)), iconH: Math.round(k.artH * Math.min(1, 56 / k.artW))}) : iconSize(k)}>${medal ? this.medalImg(medal) : ''}</div>
      ${lines.map(l => `<p>${esc(l)}</p>`).join('')}${where ? `<p><small>${esc(where[0].toUpperCase() + where.slice(1))}</small></p>` : ''}${e?.n ? `<div class="fpvars">${this.variantHtml(k)}</div>` : ''}</div>`);
    for(const img of document.querySelectorAll('.fpspark')) SPARKLE.on(img, img.parentNode);   // (a sparkling one caught: its sparkles)
  },
  // Waters (a button on the fishing screen): a tab for each water (they scroll sideways), the one you're at first;
  // a tab shows a little bit of that water from above at an angle, slowly turning round, then what it's like, how
  // to open it, and Go.
  showWaters(keep = false){
    if(!keep) this.tab.waters = this.waterId();
    SCREEN.panel('Waters', ''); SCREEN.current = 'fishwaters'; $('screen').classList.add('compact');
    const here = this.waterId(), lvF = SKILLS.level('fishing');
    const {cur, html: tabs} = this.tabsHtml('waters', this.waters().map(w => [w.id, esc(w.name.replace(/^The /, ''))]));
    const w = this.waters().find(x => x.id === cur), open = this.waterOpen(w), on = w.id === here, U = w.unlock || {};
    const need = [FISHBOSS.gateText(w), U.level > lvF ? `Fishing Lv ${U.level}` : '', U.depth && (S.fishDeepest || 0) < U.depth ? `dig to ${U.depth} m` : ''].filter(Boolean).join(' and ');
    const boats = owned(this.crewId(w.id));
    screenBody().innerHTML = `<div class="furnace fishlog fishwaters">${tabs.replace('ptabs', 'ptabs wtabs')}<div class="wview${open ? '' : ' locked'}"><canvas id="waterView"></canvas>${on ? '<span class="wtag">You are here</span>' : ''}</div>
      <p class="wsays">${esc(w.says)}${boats ? ` · ${boats} boat${boats > 1 ? 's' : ''} of yours` : ''}</p>${open ? '' : `<p class="wsays"><small>Needs ${esc(need)}</small></p>`}${FISHBOSS.gateOpen(w) && w.boss ? `<p class="wsays"><small>${esc(FISHBOSS.logText(w))}</small></p>` : ''}
      <div class="wgo">${UI.buy('fwater', `${on ? 'Here' : 'Go'}`, {value: `${w.id}`, off: !(open && !on)})}</div></div>`;
    const tab = screenBody().querySelector('.wtabs .on'); if(tab) tab.scrollIntoView({block: 'nearest', inline: 'center'});
    this.waterView(w);
  },
  // The little view in the Waters window: the whole water in 3D, seen from above at an angle and slowly turning
  // round it: the ground raised above the water, with dirt walls down to it (grass over their tops), and trees.
  // Fast enough for every frame: each pixel's ray is worked out once (the camera only turns round, so in the
  // camera's own turning frame where a pixel's ray meets the ground's top and the water never changes); each frame
  // just turns those two points onto the map and looks at a few squares on the way down. Only the trees are shapes.
  waterView(w){
    const cv = $('waterView'); if(!cv) return;
    const Wd = 160, Ht = 100, N = Wd * Ht; cv.width = Wd; cv.height = Ht; cv.style.width = `calc(${Wd}*var(--sp))`; cv.style.height = `calc(${Ht}*var(--sp))`;
    const Mp = w.map || this.P().map, rows = Mp.rows.length, cols = Mp.rows[0].length, at = Mp.start || [cols >> 1, rows >> 1];
    const code = {'.': 1, '~': 2, B: 3, S: 4, ',': 5}, kind = new Uint8Array(cols * rows);
    Mp.rows.forEach((s, r) => [...s].forEach((ch, c) => { kind[r * cols + c] = code[ch] || 1; }));
    const winter = this.winter?.(), G0 = 0.9;
    const pack = (c, k = 1) => 0xff000000 | Math.min(255, c[2] * k | 0) << 16 | Math.min(255, c[1] * k | 0) << 8 | Math.min(255, c[0] * k | 0);
    const COL = {1: [72, 150, 98], 3: [150, 104, 64], 4: [214, 196, 140], 5: [176, 146, 98]}, WATER = winter ? [176, 214, 238] : [46, 124, 200];
    // (each square's top colour, a little checker; the walls' colours by how far down; the water's glints)
    const top = new Uint32Array(cols * rows); for(let i = 0; i < top.length; i++){ const c = i % cols, r = (i / cols) | 0; top[i] = pack(COL[kind[i]] || COL[1], (c + r) & 1 ? 0.95 : 1.03); }
    const WALL = [pack([50, 104, 60]), pack([150, 96, 58], 0.9), pack([150, 96, 58], 0.75), pack([150, 96, 58], 0.62)];
    const WAT = Array.from({length: 16}, (_, k) => pack(WATER, 0.9 + 0.12 * Math.sin(k / 16 * Math.PI * 2)));
    const solid = i => kind[i] !== 2 && kind[i] !== 3;   // (ground with walls; bridges are just a top)
    // The camera: dist back from the middle, hc up, looking at the middle. Each pixel's ray, in the camera's
    // turning frame: where it meets the ground's top (A) and the water (B), as (across, forward) from the middle.
    const cx = cols / 2, cy = rows / 2, dist = Math.max(cols, rows) * 0.74, hc = dist * 0.85, pitch = Math.atan2(hc, dist), cp = Math.cos(pitch), spn = Math.sin(pitch), f = Wd * 1.05;
    const A = new Float32Array(N * 2), B = new Float32Array(N * 2), hit = new Uint8Array(N), SKY = new Uint32Array(Ht);
    for(let y = 0; y < Ht; y++){ SKY[y] = pack([14 + 14 * y / Ht, 26 + 20 * y / Ht, 44 + 28 * y / Ht]);
      for(let x = 0; x < Wd; x++){ const i = y * Wd + x, xc = (x + 0.5 - Wd / 2) / f, yc = (Ht * 0.5 - y - 0.5) / f;
        const dx = xc, dy = cp + yc * spn, dz = -spn + yc * cp; if(dz >= -1e-4) continue;
        const sa = (G0 - hc) / dz, sb = -hc / dz; hit[i] = 1;
        A[i * 2] = sa * dx; A[i * 2 + 1] = -dist + sa * dy; B[i * 2] = sb * dx; B[i * 2 + 1] = -dist + sb * dy; } }
    // The trees (and bushes): their spots, drawn as little cones on top.
    const trees = []; (Mp.things || []).forEach((s, r) => [...s].forEach((ch, c) => { const t = 'tw'.includes(ch) ? 2 : 'ub'.includes(ch) ? 1 : 0; if(t && r < rows && c < cols && solid(r * cols + c)) trees.push([c + 0.5, r + 0.5, t]); }));
    const g = cv.getContext('2d'), img = g.createImageData(Wd, Ht), px = new Uint32Array(img.data.buffer), WS = [0.15, 0.4, 0.65, 0.88];
    const frame = now => {
      if(!cv.isConnected) return;
      requestAnimationFrame(frame);
      const ang = now / 1000 * 0.15, ca = Math.cos(ang), sa = Math.sin(ang), tw = (now / 1000 * 4) | 0;
      // (a point in the camera's turning frame → its map square, or -1 off the map; written out in the loop, as
      // it runs for every pixel)
      const ox = cx, oy = cy, CO = cols, RO = rows;
      for(let y = 0, i = 0; y < Ht; y++){ const sky = SKY[y];
        for(let x = 0; x < Wd; x++, i++){
          if(!hit[i]){ px[i] = sky; continue; }
          const ax = A[i * 2], ay = A[i * 2 + 1];
          let mx = ox + ax * ca + ay * sa, my = oy - ax * sa + ay * ca, k = mx < 0 || my < 0 || mx >= CO || my >= RO ? -1 : (my | 0) * CO + (mx | 0);
          if(k >= 0 && kind[k] !== 2){ px[i] = top[k]; continue; }   // (the ground's top, or a bridge)
          const bx = B[i * 2], by = B[i * 2 + 1], ex = ox + bx * ca + by * sa, ey = oy - bx * sa + by * ca;
          let col = 0;
          for(let s2 = 0; s2 < 4; s2++){ const t = WS[s2]; const qx = mx + (ex - mx) * t, qy = my + (ey - my) * t;   // (through a wall on the way down?)
            if(qx >= 0 && qy >= 0 && qx < CO && qy < RO){ const j = (qy | 0) * CO + (qx | 0); if(kind[j] !== 2 && kind[j] !== 3){ col = WALL[s2]; break; } } }
          if(!col){ k = ex < 0 || ey < 0 || ex >= CO || ey >= RO ? -1 : (ey | 0) * CO + (ex | 0); col = k < 0 ? sky : WAT[(k * 7 + (k / CO | 0) * 3 + tw) & 15]; }
          px[i] = col;
        }
      }
      g.putImageData(img, 0, 0);
      // the trees, back to front
      const P = (x, y, z) => { const dx = x - cx, dy = y - cy, rx = dx * ca - dy * sa, fz = dx * sa + dy * ca + dist, up = z - hc, depth = fz * cp - up * spn, vy = fz * spn + up * cp; return [Wd / 2 + f * rx / depth, Ht * 0.5 - f * vy / depth, depth]; };
      for(const t of trees) t[3] = P(t[0], t[1], G0);
      trees.sort((a, b) => b[3][2] - a[3][2]);
      for(const t of trees){ const base = t[3]; const big = t[2] === 2, s = f / base[2] * (big ? 0.42 : 0.35), hgt = s * (big ? 2.6 : 1.1);
        if(big){ g.fillStyle = '#603e24'; g.fillRect(base[0] - s * 0.15, base[1] - s * 0.6, s * 0.3, s * 0.6); }
        g.fillStyle = big ? '#22603e' : '#3a7c4e'; g.beginPath(); g.moveTo(base[0], base[1] - hgt); g.lineTo(base[0] + s, base[1] - (big ? s * 0.5 : 0)); g.lineTo(base[0] - s, base[1] - (big ? s * 0.5 : 0)); g.fill(); }
      // (where you start: a little yellow flag)
      const p0 = P(at[0] + 0.5, at[1] + 0.5, G0), p1 = P(at[0] + 0.5, at[1] + 0.5, G0 + 1.8);
      g.fillStyle = '#000'; g.fillRect(Math.round(p0[0]), Math.round(p1[1]), 1, Math.max(1, Math.round(p0[1] - p1[1])));
      g.fillStyle = '#ffd84a'; g.fillRect(Math.round(p0[0]) + 1, Math.round(p1[1]), 3, 2);
    };
    requestAnimationFrame(frame);
  },
  // Info (a button on the fishing screen): the weather and who's biting, an event going on, today's market.
  showInfo(){
    SCREEN.panel('Info', ''); SCREEN.current = 'fishinfo'; $('screen').classList.add('compact');
    const ev = this.event();
    screenBody().innerHTML = `<div class="furnace fishinfo"><p>${esc(this.forecast())}</p>${ev ? `<p><b>${esc(ev.def.name)}</b>: ${esc(ev.def.says)} (${Math.ceil(ev.left)}s left)</p>` : ''}<p>${esc(this.marketText())}</p></div>`;
  },
  // The aquarium (a Base part): your record fish swimming in a tank, at the top of the fish log.
  aquarium(){
    const cv = $('aquarium'); if(!cv) return;
    const W = 120, H = 44; cv.width = W; cv.height = H; cv.style.width = `calc(${W}*var(--sp))`; cv.style.height = `calc(${H}*var(--sp))`;
    const g = cv.getContext('2d'), kinds = this.tank().length ? this.tank().map(id => CFG.fishItems.find(k => k.id === id)).filter(Boolean) : CFG.fishItems.filter(k => this.log()[k.id]?.kg), fish = kinds.map((k, i) => ({k, x: (i * 37) % W, y: 8 + (i * 13) % (H - 18), v: (i % 2 ? -1 : 1) * (6 + i % 3 * 3)}));
    let last = performance.now();
    const frame = now => {
      if(!cv.isConnected) return;
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      g.fillStyle = '#1a4a6a'; g.fillRect(0, 0, W, H); g.fillStyle = '#2a6a8a'; g.fillRect(0, 0, W, 6); g.fillStyle = '#c8b078'; g.fillRect(0, H - 5, W, 5);
      g.fillStyle = '#3a8a3a'; for(let x = 6; x < W; x += 17) g.fillRect(x, H - 12 + Math.round(Math.sin(now / 700 + x) * 1), 1, 7);
      for(const f of fish){ f.x += f.v * dt; if(f.x < 4 || f.x > W - 4) f.v = -f.v; const img = this.pic('fish_' + f.k.id, f.k.icon); if(!img.complete) continue;
        const x = Math.round(f.x - img.width / 2), y = Math.round(f.y + Math.sin(now / 500 + f.x / 20) * 2);
        if(f.v > 0){ g.save(); g.translate(x + img.width, y); g.scale(-1, 1); g.drawImage(img, 0, 0); g.restore(); } else g.drawImage(img, x, y); }
      g.strokeStyle = '#000'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, W - 1, H - 1);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  },
};
new ResizeObserver(onNextFrame(() => { if(POND.open()) POND.resize(); })).observe($('pond'));
// Pressing the lake (twin-stick). While a fish is on (or biting) a press acts at once. Otherwise:
// - the LEFT half is a joystick wherever you put your finger: drag to go that way (up: away from the camera, down:
//   toward it, sideways: left and right), as fast as you push; you turn to face the way you go.
// - the RIGHT half turns the camera round you as you drag (you don't turn: you can look at yourself from every
//   side); holding still there takes you to that spot.
// - a quick tap on either half casts. Both halves work at once (one finger each).
$('pondCanvas').addEventListener('pointerdown', e => {
  e.preventDefault();
  const P = POND, st = P.line?.state;
  if(st === 'reel' || st === 'bite' || st === 'nibble') return P.tap(e.clientX, e.clientY);
  const box = P.canvas.getBoundingClientRect(), left = e.clientX < box.left + box.width / 2;
  try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}   // (keep the finger even if it slides over a button)
  if(left && !P.joy){ P.joy = {id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now()}; P.joyVec = null; P.showJoy(); return; }
  const {sx, sy} = P.toCanvas(e.clientX, e.clientY);
  P.press0 = {x: e.clientX, y: e.clientY, id: e.pointerId, t: performance.now(), at: P.spotAt(sx, sy)};
  P.steer = null;
  clearTimeout(P.holdT);
  P.holdT = setTimeout(() => { const p = P.press0; if(p && !p.dragged && p.at){ p.done = true; P.rowThere(p.x, p.y); } }, P.P().lake.longPress * 1000);
});
$('pondCanvas').addEventListener('pointermove', e => {
  const P = POND, J = P.joy;
  if(J && J.id === e.pointerId){   // (the joystick)
    const dx = e.clientX - J.x, dy = e.clientY - J.y, R = P.L.joyRadius || 46, d = Math.hypot(dx, dy);
    if(!J.dragged && d < 7) return; J.dragged = true;
    const k = d > R ? R / d : 1, jx = dx * k / R, jy = -dy * k / R, mag = Math.hypot(jx, jy);
    P.joyVec = mag < 0.15 ? null : {x: jx, y: jy, m: mag}; P.showJoy(dx * k, dy * k); return;
  }
  const p = P.press0; if(!p || p.id !== e.pointerId || p.done) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  if(!p.dragged && Math.abs(dx) + Math.abs(dy) < 7) return;
  p.dragged = true; clearTimeout(P.holdT);
  // (turning: a drag across the whole screen is lookTurn of a full turn)
  const box = P.canvas.getBoundingClientRect(), m = P.me, turn = (e.clientX - (p.lx ?? p.x)) / box.width * Math.PI * 2 * (P.L.lookTurn || 0.6);
  p.lx = e.clientX;
  if(m && !P.showcase) P.yaw += turn;   // (only the camera: you stay as you are until you move)
});
for(const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, e => {
  const P = POND, J = P.joy;
  if(J && J.id === e.pointerId){   // (the joystick let go; a quick tap without dragging casts)
    P.joy = null; P.joyVec = null; P.showJoy();
    if(ev === 'pointerup' && !J.dragged && performance.now() - J.t < 450) P.tap(e.clientX, e.clientY);
    return;
  }
  P.held = false; clearTimeout(P.holdT);
  const p = P.press0; P.press0 = null; P.steer = null;
  if(p && ev === 'pointerup' && !p.dragged && !p.done && p.id === e.pointerId) P.tap(e.clientX, e.clientY);
});
for(const id of ['baitBtn', 'fishLogBtn', 'fishWaterBtn', 'fishInfoBtn']) $(id).style.backgroundImage = `url(${SPRITES.equipButton})`;   // (your button picture)
$('baitBtn').addEventListener('click', () => POND.pickBait());
$('fishLogBtn').addEventListener('click', () => POND.showLog());
$('fishWaterBtn').addEventListener('click', () => POND.showWaters());
$('fishInfoBtn').addEventListener('click', () => POND.showInfo());
$('pondBack').addEventListener('click', () => POND.hide());
$('emoteBtn').style.backgroundImage = `url(${SPRITES.equipButton})`;
Object.assign($('emoteIcon').style, {width: 'calc(11*var(--sp))', height: 'calc(10*var(--sp))', left: 'calc(7.5*var(--sp))', top: 'calc(7.5*var(--sp))', imageRendering: 'pixelated'});
$('emoteBtn').addEventListener('click', e => { e.stopPropagation(); POND.togglePick(); });
$('emotePick').addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('[data-emote]'); if(b) POND.emote(b.dataset.emote); });
document.addEventListener('pointerdown', e => { const el = $('emotePick'); if(!el.hidden && !e.target.closest('#emotePick, #emoteBtn')) el.hidden = true; });
$('pondBoard').addEventListener('click', () => POND.board());
document.addEventListener('click', e => {
  const b = e.target.closest('[data-bait]'), l = e.target.closest('[data-lure]');
  if(b && !b.disabled){ S.bait = b.dataset.bait || null; save(); POND.drawButtons(); POND.pickBait(true); }
  if(l && !l.disabled){ S.lure = l.dataset.lure || null; save(); POND.drawButtons(); POND.pickBait(true); }
  const fw = e.target.closest('[data-fwater]'); if(fw && !fw.disabled) POND.travel(fw.dataset.fwater);
  const fp = e.target.closest('[data-fishpage]'); if(fp) POND.fishPage(fp.dataset.fishpage, fp);   // (a fish's square in the log)
  const pt = e.target.closest('[data-ptab]'); if(pt) POND.pickTab(pt.dataset.ptab);   // (a tab in the shop, the log or Tackle)
  const si = e.target.closest('[data-fshopitem]'); if(si) POND.shopItem(si.dataset.fshopitem, si);   // (a square in the shop)
  if(e.target.closest('[data-frelease]')) POND.release(); else if(e.target.closest('[data-fkeep]')) POND.keep();
  const tk = e.target.closest('[data-tackle]'); if(tk && !tk.disabled){ const [kind, id] = tk.dataset.tackle.split(':'); POND.useTackle(kind, id); POND.pickBait(true); }
});
