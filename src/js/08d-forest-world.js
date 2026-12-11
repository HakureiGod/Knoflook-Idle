import {CFG, spriteCut} from './00-settings.js';
import {$, S, esc, fmt, gain, money, owned, randomInt, save} from './01-basics.js';
import {AREAS} from './01c-areas.js';
import {buzz} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {drawCounters} from './04-movement.js';
import {renderInventory, woodcuttingUnlocked} from './06-upgrades-inventory-shop.js';
import {FOREST} from './08-forest.js';
import {REGION, STAMINA, YARD} from './08b-forest-life.js';
import {itemOf} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {EXPED} from './12-workers-expeditions.js';
import {CREW} from './12a-crew.js';
import {BOOSTS} from './12c-boosts.js';
import {FINDS, RELICS} from './12e-finds-places.js';
import {STATS} from './12f-combat.js';
import {ASC} from './12j-away-daily-ascension.js';
import {DGROOM} from './12l-dungeon-room.js';
import {RAID} from './12q-raid.js';
import {OFFLINE, SKILLS} from './13-skills-offline.js';
// ===== THE FOREST'S WORLD: DAY AND NIGHT, WEATHER, ANIMALS, LANDMARKS, THE CAMP, FISHING AND RARE FINDS =====
// (See CFG.forestWorld.) Everything here lives on top of FOREST: it adds things to its picture (see things and
// over), gives forest Workers a few more things to do (see pick and act), and keeps a little in the save
// (S.forestWorld: the time of day, the weather, the camp's level and the landmarks already visited).
// The pictures of the animals, landmarks, camp and sparkles are placeholders, until you draw them.

// A picture from rows of letters (each letter a colour; '.' = see-through), as a canvas.
export const fwArt = (rows, colours) => {
  const c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length;
  const g = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if(colours[ch]){ g.fillStyle = colours[ch]; g.fillRect(x, y, 1, 1); } }));
  return c;
};
export const FW_PICS = (() => {
  const O = '#1a1410';
  const rabbit = c => fwArt(['..O.O....', '.OWOWO...', '.OWOWO...', '.OWWWO...', 'OWKWWWOO.', 'OWWWWWWWO', '.OWWWWWWO', '..OWOOWO.'], {O, W: c, K: '#000'});
  const deer = c => fwArt(['.O...O.......', 'OAO.OAO......', '.OAOAO.......', '..OBBO.......', '.OBKBBO......', 'OBBBBBOOOOOO.', '.OOBBBBBBBBBO', '..OBBBLBBBBBO', '..OBBBBBBBBO.', '..OBO.OO.OBO.', '..OBO....OBO.', '..OBO....OBO.', '..OO.....OO..'], {O, B: c[0], L: c[1], A: c[2], K: '#000'});
  return {
    rabbit: rabbit('#b89a78'),
    deer: deer(['#a8703a', '#e8d0a8', '#d8c8a0']),
    golden: deer(['#ffd23a', '#fff4b0', '#fff']),
    bird: fwArt(['.OOO...', 'OBKBO..', 'YOBBBOO', '.OBBBBO', '..OOOO.'], {O, B: '#5a7ad8', K: '#000', Y: '#ffb43a'}),
    birdUp: fwArt(['O.....O', 'BO...OB', '.OBKBO.', '..OBO..', '...O...'], {O, B: '#5a7ad8', K: '#000'}),
    // Landmarks
    ruin: spriteCut('ruinShrine', 0, 0, 44, 33),   // (your ruin)
    // The shrine: your 5 frames, played in turn (the last, just the pillar: once you've used it).
    shrineFrames: [0, 1, 2, 3, 4].map(k => spriteCut('ruinShrine', 45 + k * 13, 11, 12, 22)),
    stones: fwArt([
      '..OOO.............OOO..', '.OSSLO.....OOO....OSSO.', '.OSSSO....OSSLO..OSSLO.', '.OSLSO....OSSSO..OSSSO.', '.OSSSO....OLSSO..OSSSO.',
      '.OSSSO....OSSSO..OSLSO.', '.OSSLO....OSSSO..OSSSO.', '.OSSSO....OSSLO..OSSSO.', 'OOSSSOO..OOSSSOO.OSSSOO', 'OSSSSSO..OSSSSSO.OSSSSO',
    ], {O, S: '#7a8090', L: '#a8aebc'}),
    oldCamp: fwArt([
      '......O.............', '.....OCO............', '....OCCCO...........', '...OCCDCCO..........', '..OCCDDDCCO.........', '.OCCDDDDDCCO........',
      'OOOOOOOOOOOOO.......', '...........OOOOOOO..', '..........OBBBBBBBO.', '...........OOOOOOO..',
    ], {O, C: '#8a7a5a', D: '#3a2a1a', B: '#6a4a2a'}),
    // The camp: tent, fire (2 pictures), storage crate, lookout tower
    tent: fwArt([
      '........O........', '.......OAO.......', '......OAAAO......', '.....OAAKAAO.....', '....OAAKKKAAO....', '...OAAKKKKKAAO...',
      '..OAAAKKKKKAAAO..', '.OAAAAKKKKKAAAAO.', 'OOOOOOOOOOOOOOOOO',
    ], {O, A: '#d86a2a', K: '#3a1a0a'}),
    fire: [
      fwArt(['...Y....', '..YRY...', '..YRRY..', '.YRWRY..', '.YRWWRY.', 'OBOBBOBO', '.OOOOOO.'], {O, Y: '#ffb43a', R: '#ff5a2a', W: '#fff6c0', B: '#6a4a2a'}),
      fwArt(['....Y...', '...YRY..', '..YRRY..', '..YRWRY.', '.YRWWRY.', 'OBOBBOBO', '.OOOOOO.'], {O, Y: '#ffb43a', R: '#ff5a2a', W: '#fff6c0', B: '#6a4a2a'}),
    ],
    crate: fwArt(['OOOOOOOOO', 'OBLBBBLBO', 'OLBLBLBLO', 'OBBLBLBBO', 'OLBLBLBLO', 'OBLBBBLBO', 'OOOOOOOOO'], {O, B: '#8a5a2a', L: '#b8803a'}),
    tower: fwArt([
      'OOOOOOOOOO', 'OAAAAAAAAO', 'OOOOOOOOOO', '.OB....BO.', '.OBOOOOBO.', '.OB....BO.', '.OB....BO.', '.OB.OO.BO.', '.OBO..OBO.',
      '.OB....BO.', '.OB....BO.', '.OBOOOOBO.', '.OB....BO.', '.OB....BO.', '.OB.OO.BO.', '.OBO..OBO.', '.OB....BO.', 'OOB....BOO',
    ], {O, A: '#d86a2a', B: '#8a5a2a'}),
    // The chip at the top right of the view: the time of day and the weather.
    sun: fwArt(['....Y....', '.Y.....Y.', '...YYY...', '..YWWWY..', 'Y.YWWWY.Y', '..YWWWY..', '...YYY...', '.Y.....Y.', '....Y....'], {Y: '#ffc83a', W: '#fff6a0'}),
    moon: fwArt(['...WWW...', '..WWW....', '.WWW.....', '.WWW.....', '.WWW.....', '.WWWW....', '..WWWWWW.', '...WWWW..'], {W: '#e8ecff'}),
    rain: fwArt(['..WWWW...', '.WWWWWW..', 'WWWWWWWW.', '.........', '.B..B..B.', 'B..B..B..', '.........'], {W: '#c8d0dc', B: '#7ab0ff'}),
    wind: fwArt(['WWWWWW...', '......W..', '..WWWW...', '.........', 'WWWWWWWW.', '........W', '...WWWWW.'], {W: '#e0e8f0'}),
    fog: fwArt(['WWWWWWWW.', '.........', '.WWWWWWWW', '.........', 'WWWWWWWW.', '.........', '.WWWWWWW.'], {W: '#c8ccd4'}),
    clear: fwArt(['.........'], {}),
    // Seasons (for the chip)
    spring: fwArt(['..P.P....', '.PPYPP...', '..PPP....', '...G.....', '...G.G...', '...GG....'], {P: '#f4a8c8', Y: '#ffe060', G: '#4f8a3a'}),
    summer: fwArt(['...G.....', '..GGG....', '.GGGGG...', 'GGGLGGG..', '.GGGGG...', '...B.....', '...B.....'], {G: '#3a9a3a', L: '#7fe07f', B: '#6a4a2a'}),
    autumn: fwArt(['...O.....', '..ORO....', '.ORRRO...', 'ORRYRRO..', '.ORRRO...', '..OBO....', '...B.....'], {O: '#d86a2a', R: '#c03a1a', Y: '#ffb43a', B: '#6a4a2a'}),
    winter: fwArt(['....W....', '.W..W..W.', '..W.W.W..', '...WWW...', 'WWWWWWWWW', '...WWW...', '..W.W.W..', '.W..W..W.', '....W....'], {W: '#e8f4ff'}),
    // Visitors and wisps
    trader: spriteCut('visitorSheet', 34, 0, 16, 21),      // (your forest merchant)
    traveller: spriteCut('visitorSheet', 0, 0, 16, 21),    // (your traveller)
    wisp: [
      fwArt(['..W..', '.WCW.', 'WCCCW', '.WCW.', '..W..', '..C..', '.C...'], {W: '#e8fff8', C: '#7fffd0'}),
      fwArt(['..W..', '.WCW.', 'WCCCW', '.WCW.', '..W..', '..C..', '...C.'], {W: '#e8fff8', C: '#7fffd0'}),
    ],
    heart: fwArt(['.OO.OO.', 'ORROGRO', 'ORRRRRO', '.ORRRO.', '..ORO..', '...O...'], {O: '#1a1410', R: '#ff5a7a', G: '#ffc8d8'}),
  };
})();

export const FWORLD = {
  C: () => CFG.forestWorld,
  data(){ const D = S.forestWorld ||= {}; D.time ??= 60; D.camp ||= 0; D.friends ||= []; D.bosses ||= {}; D.bossBar ||= {}; D.tools ||= {};
    if(!D.bossInit){   // (a save from before region bosses: the regions you've already reached stay open)
      D.bossInit = true; const L = CFG.forestLife.regions, at = L.findIndex(r => r.id === S.forestRegion);
      for(let k = 0; k < at; k++) D.bosses[L[k].id] = true;
    } D.weather ||= {kind: 'clear', left: 90}; D.claimed ||= {seed: S.forestSeed, keys: []}; return D; },
  wx: {rain: 0, wind: 0, fog: 0},   // how strong each weather is right now (0 to 1, changing smoothly)
  animals: [], sparks: [], ripples: [], camp: null, visitors: [], pets: [], fight: null, pops: [],

  // ----- Day and night -----
  // How dark it is: 0 (day) to 1 (night), with dusk and dawn in between.
  night(){
    const p = (this.data().time % this.C().day) / this.C().day, [d0, d1, n1, n0] = this.C().dusk;
    return p < d0 ? 0 : p < d1 ? (p - d0) / (d1 - d0) : p < n1 ? 1 : p < n0 ? 1 - (p - n1) / (n0 - n1) : 0;
  },
  // The colour everything is multiplied by: white by day, warm at dusk and dawn, blue at night; greyer in rain.
  light(){
    const n = this.night(), warm = Math.sin(Math.PI * n) * 0.55, N = [80, 92, 160], Wm = [255, 170, 120];
    let c = [0, 1, 2].map(k => 255 + (N[k] - 255) * n);
    c = c.map((v, k) => v + (Wm[k] - v) * warm * (1 - n * 0.5));
    const dim = 1 - this.wx.rain * 0.18 - this.wx.fog * 0.06;
    return c.map(v => Math.round(Math.max(0, Math.min(255, v * dim))));
  },
  haze(){ const f = this.wx.fog, H = [190, 214, 222], G = [205, 208, 212]; return H.map((v, k) => v + (G[k] - v) * f); },

  // ----- Weather -----
  weatherTick(dt){
    const D = this.data(), W = D.weather, C = this.C();
    if((W.left -= dt) <= 0){
      const kinds = Object.entries(C.weather); let roll = Math.random() * kinds.reduce((n, [, w]) => n + w.weight, 0);
      const pick = kinds.find(([, w]) => (roll -= w.weight) < 0) || kinds[0];
      W.kind = pick[0]; W.left = pick[1].time[0] + Math.random() * (pick[1].time[1] - pick[1].time[0]);
    }
    for(const k of ['rain', 'wind', 'fog']){ const want = W.kind === k ? 1 : 0; this.wx[k] += (want - this.wx[k]) * Math.min(1, dt / 4); }
  },
  // What the weather and the time do: rain brings finds faster, wind speeds up chopping a little; at night and
  // in fog rare finds turn up more often (and at night some finds are glowcaps).
  forageMult(){ return (1 - 0.4 * this.wx.rain) * (this.season().finds || 1) / (1 + this.friendBonus('rabbit')); },
  chopMult(){ return 1 + this.C().weather.wind.chop * this.wx.wind + this.friendBonus('deer') + this.dungeonBonus() + RAID.shopBonus('chop'); },   // (+ the raid whetstone)
  rareMult(){ return (1 + this.night() + this.wx.fog) * (this.season().rare || 1) * (1 + this.friendBonus('bird')); },
  forageKinds(kinds){
    const s = this.season();
    if(this.night() > 0.5 && Math.random() < this.C().nightGlowcap) return ['glowcap'];
    return s.extra && Math.random() < s.share ? [s.extra] : kinds;
  },
  // ----- Seasons (by the real date: each lasts seasonDays days) -----
  season(){ const L = this.C().seasons; return L[Math.floor(Date.now() / (86400000 * this.C().seasonDays)) % L.length]; },
  // A tree's picture for this season (made once each): spring blossom, autumn colours, winter snow on top.
  // (season: a given one instead of today's, e.g. the Hunting grounds' snowy hills.)
  seasonPic(pic, leaves = true, season){
    const s = season || this.season().id; if(!pic || s === 'summer' || !leaves) return pic;
    const w = pic.naturalWidth ?? pic.width; if(!w || pic.complete === false) return pic;
    const cache = this.seasonPics ||= new Map(), key = s, have = cache.get(pic); if(have?.[key]) return have[key];
    const h = pic.naturalHeight ?? pic.height, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.drawImage(pic, 0, 0);
    const d = g.getImageData(0, 0, w, h), p = d.data, top = new Int32Array(w).fill(-1);
    const hsl = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
      const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, h = !d ? 0 : mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
      return [(h + 360) % 360, s, l]; };
    const rgb = (h, s, l) => { const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
      return [f(0), f(8), f(4)].map(v => Math.round(Math.max(0, Math.min(1, v)) * 255)); };
    const spot = (x, y, n) => ((Math.imul(x + 11, 73856093) ^ Math.imul(y + 7, 19349663)) >>> 0) % n === 0;   // (scattered, not in rows)
    for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){
      const i = (y * w + x) * 4; if(!p[i + 3]) continue;
      let [hh, ss, ll] = hsl(p[i] / 255, p[i + 1] / 255, p[i + 2] / 255);
      if(ss < 0.12 || hh <= 60 || hh >= 170) continue;   // (only the leaves: outlines, greys and bark stay)
      if(s === 'spring' && ll > 0.25 && spot(x, y, 13)){ p[i] = 244; p[i + 1] = 168; p[i + 2] = 200; continue; }
      if(s === 'autumn'){ hh = spot(x, y, 6) ? 6 : spot(x, y, 5) ? 44 : 26; ss = Math.min(1, ss * 1.2); }   // (orange, flecked with red and gold)
      if(s === 'winter'){
        if(top[x] < 0) top[x] = y;
        if(y - top[x] < 3 && ll > 0.15){ p[i] = 236; p[i + 1] = 244; p[i + 2] = 250; continue; }   // (snow on top)
        ss *= 0.45; ll = Math.min(0.9, ll * 1.05);
      }
      [p[i], p[i + 1], p[i + 2]] = rgb(hh, ss, ll);
    }
    g.putImageData(d, 0, 0);
    cache.set(pic, {...have, [key]: c});
    return c;
  },
  // The ground for this season (on a chunk's picture): autumn warmer, winter snowy.
  seasonGround(g, w, h){
    const s = this.season().id;
    if(s === 'autumn'){ g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.3; g.fillStyle = '#e0a050'; g.fillRect(0, 0, w, h); }
    if(s === 'winter'){ g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.62; g.fillStyle = '#eef4fa'; g.fillRect(0, 0, w, h); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  },
  // The Dungeon helps: its best floor makes forest Workers chop faster.
  dungeonBonus(){ const L = this.C().links; return Math.min(L.max, (S.dungeon?.best || 0) * L.chop); },
  sway(){ const w = this.wx.wind + this.wx.rain * 0.3; if(w < 0.02) return null; const t = this.data().time; return tree => Math.sin(t * 2.2 + tree.x * 0.05) * 0.07 * w; },
  skyInfo(){
    const n = this.night(), W = this.data().weather.kind;
    const when = n > 0.8 ? 'Night' : n > 0.2 ? (((this.data().time % this.C().day) / this.C().day) < 0.75 ? 'Dusk' : 'Dawn') : 'Day';
    const what = {clear: 'Clear', rain: 'Rain: finds turn up faster', wind: 'Wind: Workers chop a little faster', fog: 'Fog: more rare finds'}[W];
    const s = this.season();
    return [`${s.name} · ${when} · ${W[0].toUpperCase() + W.slice(1)}`, `${s.desc}. ${what}.${n > 0.5 ? ' At night: fireflies, wisps, glowcaps and more rare finds.' : ''}`];
  },
  chip(){
    const el = $('forestSky'); if(!el) return;
    const n = this.night(), W = this.data().weather.kind, s = this.season().id, key = (n > 0.5 ? 'moon' : 'sun') + W + s;
    if(el.dataset.k === key) return;
    el.dataset.k = key;
    el.innerHTML = `<img alt="" src="${FW_PICS[s].toDataURL()}"><img alt="" src="${(n > 0.5 ? FW_PICS.moon : FW_PICS.sun).toDataURL()}">${W !== 'clear' ? `<img alt="" src="${FW_PICS[W].toDataURL()}">` : ''}`;
  },

  // ----- Every frame (with FOREST.step) -----
  step(dt){
    const D = this.data(); D.time += dt;
    if(D.claimed.seed !== S.forestSeed) D.claimed = {seed: S.forestSeed, keys: []};   // (a new forest: new landmarks)
    this.weatherTick(dt);
    if(OFFLINE.quiet || !FOREST.cam) return;
    // The chunks around the camera exist, so landmarks show far away (in the haze).
    const cx = Math.floor(FOREST.cam.x / (16 * FOREST.CH)), cy = Math.floor(FOREST.cam.y / (16 * FOREST.CH));
    for(let i = -2; i <= 2; i++) for(let j = -2; j <= 1; j++) FOREST.chunk(cx + i, cy + j);
    this.campTick(dt);
    this.animalTick(dt);
    this.sparkTick(dt);
    this.visitorTick(dt);
    this.petTick(dt);
    this.fightTick(dt);
    for(const r of this.ripples) r.t += dt;
    this.ripples = this.ripples.filter(r => r.t < 0.7);
    if(this.wx.rain > 0.2 && this.season().id !== 'winter' && FOREST.open()) for(let k = 0; k < 3; k++){   // raindrops on the water
      const x = FOREST.cam.x + (Math.random() - 0.5) * 260, y = FOREST.cam.y - 30 - Math.random() * 280;
      if(Math.random() < this.wx.rain && FOREST.water(...FOREST.tileOf(x, y))) this.ripples.push({x, y, t: 0});
    }
    if((this.chipIn = (this.chipIn || 0) - dt) <= 0){ this.chipIn = 1; this.chip(); }
    if((this.hudIn = (this.hudIn || 0) - dt) <= 0){ this.hudIn = 0.2; this.bossHud(); }
  },

  // ----- Animals: rabbits, birds and deer wander about and run (or fly) off when a Worker comes close.
  // Now and then a golden deer: a Worker chases it, and catching it drops a treasure chest and a gem. -----
  animalTick(dt){
    const A = this.C().animals, F = FOREST, focus = F.focusSpot(), crew = F.workers.filter(w => w.placed);
    if(F.open() && (this.animalIn = (this.animalIn ?? 3) - dt) <= 0 && this.animals.length < A.max){
      this.animalIn = A.every[0] + Math.random() * (A.every[1] - A.every[0]);
      const gold = !this.animals.some(a => a.kind === 'golden') && Math.random() < A.golden, Wp = this.C().wisps;
      const wisp = this.night() > 0.6 && this.animals.filter(a => a.kind === 'wisp').length < Wp.max && Math.random() < Wp.chance;
      const kinds = Object.entries(A.kinds); let roll = Math.random() * kinds.reduce((n, [, w]) => n + w, 0);
      const kind = gold ? 'golden' : wisp ? 'wisp' : (kinds.find(([, w]) => (roll -= w) < 0) || kinds[0])[0];
      const spot = F.randomDry({x: focus.x + (Math.random() - 0.5) * 160, y: focus.y - 40 - Math.random() * 100}, 3 * 16);
      if(spot && !crew.some(w => Math.hypot(w.x - spot.x, w.y - spot.y) < A.scare * 1.5)) this.animals.push({kind, x: spot.x, y: spot.y, h: 0, t: 0, dir: Math.random() * 6.3, go: 0, run: 0, life: kind === 'golden' ? A.goldenLife : 999, flip: false, fed: 0});
    }
    for(const a of [...this.animals]){
      a.t += dt; a.life -= dt;
      const near = crew.reduce((b, w) => { const d = Math.hypot(w.x - a.x, w.y - a.y); return d < b.d ? {w, d} : b; }, {w: null, d: Infinity});
      if(a.kind === 'bird' && (a.fly || near.d < A.scare)){   // a bird: up and away
        a.fly = true; a.h += 40 * dt; this.move(a, Math.cos(a.dir) * 40 * dt, Math.sin(a.dir) * 20 * dt, true);
        if(a.h > 70) this.animals.splice(this.animals.indexOf(a), 1);
        continue;
      }
      if(a.kind === 'wisp'){   // a wisp: floating, drifting; gone by day
        a.h = 7 + Math.sin(a.t * 2) * 3;
        if(this.night() < 0.3) a.life = Math.min(a.life, 0);
      }
      const chased = this.chaseable(a) && a.chaser, calm = a.calm > 0;
      if(calm) a.calm -= dt;
      if((near.d < A.scare && !calm) || chased){ a.run = 1.5; a.dir = Math.atan2(a.y - (near.w?.y ?? a.y), a.x - (near.w?.x ?? a.x)) + (Math.random() - 0.5) * 0.6; }
      const speed = a.run > 0 ? (this.chaseable(a) ? CFG.forest.speed * F.speedMult() * (a.kind === 'wisp' ? this.C().wisps.speed : A.goldenSpeed) : A.runSpeed) : A.walkSpeed;
      if(a.run > 0) a.run -= dt;
      else if((a.go -= dt) <= 0){ a.go = 1 + Math.random() * 2.5; a.dir = Math.random() < 0.4 ? null : Math.random() * 6.3; }
      if(a.dir != null){ this.move(a, Math.cos(a.dir) * speed * dt, Math.sin(a.dir) * speed * dt * 0.8, a.kind === 'wisp'); if(a.kind === 'rabbit') a.h = Math.abs(Math.sin(a.t * 9)) * 3; }
      else if(a.kind !== 'wisp') a.h = 0;
      const far = Math.hypot(a.x - focus.x, a.y - focus.y) > A.far;
      if(far || a.life <= 0){ if(a.chaser){ a.chaser.mode = 'roam'; a.chaser.route = null; } this.animals.splice(this.animals.indexOf(a), 1); }
    }
  },
  // A step for an animal (not into the water: then it turns).
  move(a, dx, dy, flying = false){
    const nx = a.x + dx, ny = a.y + dy;
    if(flying || FOREST.walkable(...FOREST.tileOf(nx, ny))){ a.x = nx; a.y = ny; if(Math.abs(dx) > 0.01) a.flip = dx > 0; }
    else a.dir = (a.dir ?? 0) + Math.PI * (0.5 + Math.random());
  },
  netCatch(a){ if(!this.animals.includes(a)) return; if(a.chaser){ a.chaser.mode = 'roam'; a.chaser.deer = null; } this.caught(a); buzz?.(20, 'drop'); },   // (the net: no chasing)
  chaseable: a => a.kind === 'golden' || a.kind === 'wisp',
  caught(a, w){
    this.animals = this.animals.filter(x => x !== a);
    if(a.kind === 'wisp'){ FOREST.drop({x: a.x, y: a.y}, this.C().wisps.drops, 'glowcap'); return; }   // (a wisp: glowcaps)
    FOREST.drop({x: a.x, y: a.y}, [1], 'chest'); FOREST.drop({x: a.x, y: a.y}, [1], FINDS.gem().id);
    if(!OFFLINE.quiet) BOSS.note('Golden deer caught!', 'It left a treasure chest and a gem');
  },

  // ----- Landmarks: now and then a chunk has one (a ruin, a forest shrine, standing stones, an old campsite or a
  // giant tree). They show far away in the haze. Tap one to send a Worker there; the first visit gives
  // something (once per forest). -----
  // (Called by FOREST.newChunk, with the chunk's own random numbers: the same landmark every time it's made.)
  landmarkFor(ch, rnd, ri){
    const L = this.C().landmarks, N = FOREST.CH; if(rnd() >= L.chance || (Math.abs(ch.cx) + Math.abs(ch.cy) < 1)) return;
    const kinds = Object.keys(L.kinds), kind = kinds[ri(kinds.length)];
    for(let tries = 0; tries < 30; tries++){
      const r = 3 + ri(N - 6), c = 3 + ri(N - 6), i = r * N + c;
      if(ch.path[i] || ch.water[i] || ch.water[i + N]) continue;
      const x = (ch.cx * N + c) * 16 + 8, y = (ch.cy * N + r) * 16 + 14;
      FOREST.trees = FOREST.trees.filter(t => t.chunk !== ch.k || Math.hypot(t.x - x, t.y - y) > 30);   // (room around it)
      ch.lm = {kind, x, y, key: ch.k};
      return;
    }
  },
  visited(lm){ return this.data().claimed.keys.includes(lm.key); },
  landmarks(){ const out = []; for(const ch of FOREST.chunks.values()) if(ch.lm) out.push(ch.lm); return out; },
  lmInfo(lm){ return this.C().landmarks.kinds[lm.kind]; },
  openLandmark(lm, rect){
    const K = this.lmInfo(lm), done = this.visited(lm), going = FOREST.workers.find(w => w.mode === 'visit' && w.lm === lm);
    this.lmOpen = lm;
    SLOTPOP.custom({getBoundingClientRect: () => rect, contains: t => t === FOREST.canvas, closest: () => null, isConnected: true}, K.name, `<div class="popin fwinfo">
      <p class="placenote">${esc(K.desc)}</p>
      ${done ? (this.data().tools.shovel ? (this.dug(lm) ? '<p class="placenote">Visited · dug up</p>' : `<button class="buy wide" data-flmsend="dig"${going || !FOREST.workers.some(w => w.placed) ? ' disabled' : ''}><span>${going ? 'On the way' : 'Dig here (shovel)'}</span></button>`) : '<p class="placenote">Visited</p>')
        : `<button class="buy wide" data-flmsend="1"${going || !FOREST.workers.some(w => w.placed) ? ' disabled' : ''}><span>${going ? 'On the way' : 'Send a Worker'}</span></button>`}</div>`);
  },
  dug(lm){ return (this.data().claimed.dug || []).includes(lm.key); },
  send(dig){
    const lm = this.lmOpen; if(!lm || (this.visited(lm) && !(dig === 'dig' && this.data().tools.shovel && !this.dug(lm)))) return;
    const free = FOREST.workers.filter(w => w.placed && ['roam', 'fish'].includes(w.mode)), any = free.length ? free : FOREST.workers.filter(w => w.placed && w.mode !== 'leave');
    const w = any.sort((a, b) => Math.hypot(a.x - lm.x, a.y - lm.y) - Math.hypot(b.x - lm.x, b.y - lm.y))[0]; if(!w) return;
    this.release(w);
    w.mode = 'visit'; w.lm = lm; w.dig = dig === 'dig'; w.route = FOREST.routeTo(FOREST.reach(...FOREST.tileOf(w.x, w.y)), lm.x, lm.y + 12);
    SLOTPOP.close();
  },
  claim(lm){
    if(this.visited(lm)) return;
    this.data().claimed.keys.push(lm.key);
    const K = this.lmInfo(lm), spot = {x: lm.x, y: lm.y + 6};
    if(lm.kind === 'ruin'){ FOREST.drop(spot, [0, 1], FINDS.gem().id); FOREST.drop(spot, [1], 'geode'); }
    if(lm.kind === 'giantTree') FOREST.drop(spot, [0, 0, 0, 0, 0, 0, 0, 1], CFG.trees.find(t => t.id === REGION.kinds().at(-1).id)?.log || 'oakLog');
    if(lm.kind === 'shrine'){ const B = S.boosts ||= {}; B.chop = Math.max(Date.now(), B.chop || 0) + K.boost * 1000; BOOSTS.hud?.(); }
    if(lm.kind === 'stones') SKILLS.add('woodcutting', CFG.logXp * K.xp);
    if(lm.kind === 'oldCamp') FOREST.drop(spot, [0, 0, 1], 'cookedFish');
    if(!OFFLINE.quiet) BOSS.note(`${K.name} found!`, K.gift);
    save();
  },

  // ----- The camp: built (and upgraded) with logs, rocks and gold; it moves along with the crew. Tent: tired
  // Workers with no food rest there. Campfire: fish caught is cooked. Storage: more room in the log yard.
  // Lookout: everyone walks faster. -----
  level(){ return this.data().camp; },
  speedMult(){ return this.level() >= 4 ? this.C().camp.levels[3].speed : 1; },
  storeMult(){ return this.level() >= 3 ? this.C().camp.levels[2].store : 1; },
  campTick(dt){
    if(!this.level()){ this.camp = null; return; }
    const crew = FOREST.workers.filter(w => w.placed), base = crew[0] || FOREST.focusSpot();
    const far = !this.camp || (crew.length ? !crew.some(w => Math.hypot(w.x - this.camp.x, w.y - this.camp.y) < this.C().camp.follow) : Math.hypot(base.x - this.camp.x, base.y - this.camp.y) > this.C().camp.follow);
    if(far && !FOREST.moving){ const s = FOREST.randomDry({x: base.x, y: base.y - 24}, 3 * 16); this.camp = {x: s.x, y: s.y}; }   // (pitched again near the crew)
  },
  openCamp(anchor){
    const L = this.C().camp.levels, lv = this.level();
    const cost = c => Object.entries(c).map(([id, n]) => id === 'gold' ? `${money(n)} gold` : `${n} ${esc(itemOf(id)?.name || id)}`).join(', ');
    const can = c => Object.entries(c).every(([id, n]) => (id === 'gold' ? S.gold : S.inv[id] || 0) >= n);
    SLOTPOP.custom(anchor, 'Camp', `<div class="poplist popin">${L.map((l, k) => `<div class="poprow${k < lv ? ' on' : ''}"><span class="rtext"><b>${esc(l.name)}</b><small>${esc(l.desc)}</small>${k === lv ? `<small>${cost(l.cost)}</small>` : ''}</span>
      ${k === lv ? `<button class="buy" data-fcampbuy="${k}"${can(l.cost) ? '' : ' disabled'}><span>Build</span></button>` : k < lv ? '<small>Built</small>' : ''}</div>`).join('')}
      <p class="placenote">Friends: ${this.data().friends.length ? this.data().friends.map(f => f.kind).join(', ') : 'none yet (feed the animals)'}</p>
      <p class="placenote">From the Dungeon (best floor ${S.dungeon?.best || 0}): chopping +${Math.round(this.dungeonBonus() * 100)}%${lv >= 2 ? '. The campfire cooks the party a hot meal after each Dungeon boss.' : ''}</p></div>`);
  },
  build(k){
    const L = this.C().camp.levels[k], D = this.data(); if(!L || k !== D.camp) return;
    if(!Object.entries(L.cost).every(([id, n]) => (id === 'gold' ? S.gold : S.inv[id] || 0) >= n)) return;
    for(const [id, n] of Object.entries(L.cost)){ if(id === 'gold') S.gold -= n; else S.inv[id] -= n; }
    D.camp++; drawCounters(); renderInventory(); save();
    BOSS.note(`${L.name} built!`, L.desc);
    this.openCamp(SLOTPOP.anchor || $('forestCamp'));
  },

  // ----- Region bosses -----
  bossOf(id = REGION.current().id){ const b = this.C().bosses[id]; return b ? {id, ...b} : null; },
  bossesThisRun(){ return Object.keys(S.forestWorld?.bosses || {}).length; },
  // A region can be visited once the region before it has had its boss beaten (Forest pass: Willow marsh too).
  regionOpen(r){
    const L = CFG.forestLife.regions, k = L.findIndex(x => x.id === r.id); if(k <= 0) return true;
    const prev = L[k - 1].id; return !!this.data().bosses[prev] || (prev === 'greenwood' && ASC.has('regionPass'));
  },
  bossBeaten(id = REGION.current().id){ return !!this.data().bosses[id] || (id === 'greenwood' && ASC.has('regionPass')); },
  bossReady(){ const b = this.bossOf(); return b && !this.bossBeaten(b.id) && (this.data().bossBar[b.id] || 0) >= b.trees; },
  // A tree felled (FOREST.fell): the region boss's bar fills.
  felled(){ const b = this.bossOf(); if(!b || this.bossBeaten(b.id)) return; const D = this.data(); D.bossBar[b.id] = Math.min(b.trees, (D.bossBar[b.id] || 0) + 1); },
  // The bar (or the BOSS button) at the top of the forest view.
  bossHud(){
    const el = $('forestBoss'); if(!el) return;
    const b = this.bossOf(), D = this.data();
    let html = '';
    if(this.fight){ const F = this.fight; html = `<span class="fbname">${esc(F.boss.name)}</span><span class="cbar fbbar"><i style="width:${Math.max(0, F.hp / F.max * 100)}%"></i></span><span class="fbtime">${Math.ceil(F.left)}</span>`; }
    else if(b && !this.bossBeaten(b.id)) html = this.bossReady() ? `<button class="fbossbtn" data-fboss="1" data-info="fboss">BOSS</button>`
      : `<span class="cbar fbfill" data-info="fboss"><i style="width:${(D.bossBar[b.id] || 0) / b.trees * 100}%"></i></span>`;
    if(el.dataset.h !== html){ el.dataset.h = html; el.innerHTML = html; }
  },
  bossInfo(){ const b = this.bossOf(); if(!b) return null; const n = this.data().bossBar[b.id] || 0;
    return [b.name, this.bossBeaten(b.id) ? 'Beaten: the next region is open.' : `${this.bossReady() ? 'Ready: tap BOSS to call it. ' : `Fell trees here to call it (${n}/${b.trees}). `}Beat it in ${this.C().bossFight.time} seconds to open the next region.`]; },
  bossStart(){
    const b = this.bossOf(), crew = FOREST.workers.filter(w => w.placed);
    if(this.fight || !this.bossReady()) return;
    if(!crew.length) return BOSS.note('No Workers here', 'Workers fight the boss');
    const f = FOREST.focusSpot(), at = FOREST.randomDry({x: f.x, y: f.y - 70}, 3 * 16) || {x: f.x, y: f.y - 70};
    this.fight = {boss: b, hp: b.hp, max: b.hp, left: this.C().bossFight.time, x: at.x, y: at.y, slamIn: this.C().bossFight.slamEvery, t: 0, flash: 0};
    crew.forEach((w, k) => { this.release(w); w.mode = 'fight'; w.ring = k / crew.length * 6.283; w.hitIn = Math.random(); w.route = null; });
    FOREST.pan = {x: 0, y: 0};
    BOSS.note(`${b.name}!`, `Beat it in ${this.C().bossFight.time} seconds`);
  },
  fightTick(dt){
    const F = this.fight; if(!F) return;
    const C = this.C().bossFight; F.t += dt; F.left -= dt; if(F.flash > 0) F.flash -= dt;
    for(const p of this.pops) p.t += dt; this.pops = this.pops.filter(p => p.t < 0.8);
    const crew = FOREST.workers.filter(w => w.placed && w.mode === 'fight');
    if((F.slamIn -= dt) <= 0){   // a slam: everyone close loses condition
      F.slamIn = C.slamEvery; F.slam = 0.35; buzz?.(25, 'drop');
      for(const w of crew) if(Math.hypot(w.x - F.x, w.y - F.y) < C.range){ const r = EXPED.rec(w.wi ?? 0, 'forest'); r.stamina = Math.max(0, (r.stamina ?? CFG.forestLife.stamina.max) - C.slam); this.pops.push({x: w.x, y: w.y, h: 22, text: '-' + C.slam, color: '#ff5a5a', t: 0}); }
    }
    if(F.slam > 0) F.slam -= dt;
    const up = crew.filter(w => STAMINA.of(w.wi ?? 0) > 0);
    if(F.hp <= 0) return this.bossEnd(true);
    if(F.left <= 0 || !up.length) return this.bossEnd(false);
  },
  // A Worker's go at the boss (see act): walk up to their spot round it, then hit it now and then.
  fightStep(w, dt){
    const F = this.fight, C = this.C().bossFight;
    if(!F){ w.mode = 'roam'; return false; }
    if(STAMINA.of(w.wi ?? 0) <= 0){ w.facing = 'stand'; return true; }   // (down: out of condition)
    const tx = F.x + Math.cos(w.ring) * 22, ty = F.y + 4 + Math.sin(w.ring) * 10;
    if(Math.hypot(tx - w.x, ty - w.y) > 3){ FOREST.walk(tx, ty, dt, w); return false; }
    w.facing = F.x < w.x ? 'left' : 'right';
    if((w.hitIn -= dt) <= 0){
      w.hitIn = C.hitEvery * (0.85 + Math.random() * 0.3);
      const axe = EXPED.forestAxe(w.wi ?? 0), power = Math.max(0.2, 1 + (STATS.of('forest', w.wi, 'power') || 0) / 100);
      const dmg = Math.max(1, Math.round(C.dmg * (1 + SKILLS.level('woodcutting') / 10) * (axe?.chop || 0.5) * power));
      F.hp -= dmg; F.flash = 0.12; FOREST.hop(w);
      this.pops.push({x: F.x + (Math.random() - 0.5) * 16, y: F.y, h: 40, text: fmt(dmg), color: '#fff', t: 0});
    }
    return true;
  },
  bossEnd(won){
    const F = this.fight; if(!F) return;
    this.fight = null;
    for(const w of FOREST.workers) if(w.mode === 'fight'){ w.mode = 'roam'; w.t = 0; w.route = null; }
    if(won){
      const D = this.data(), L = CFG.forestLife.regions, next = L[L.findIndex(r => r.id === F.boss.id) + 1];
      D.bosses[F.boss.id] = true; D.bossBar[F.boss.id] = 0;
      for(const [id, n] of Object.entries(this.C().bossFight.loot)) FOREST.drop({x: F.x, y: F.y}, [...Array(n).fill(0), 1], id);
      FOREST.drop({x: F.x, y: F.y}, [0, 1], FINDS.gem().id);
      BOSS.note(`${F.boss.name} beaten!`, next ? `${next.name} is open (Woodcutting ${next.level})` : 'The whole forest is yours');
    } else BOSS.note(`The ${F.boss.name} got away`, 'Tap BOSS to try again');
    save();
  },
  // The boss: a big placeholder creature (until you draw them): a body, legs, eyes; flashing white when hit.
  bossPic(b, flash){
    const key = b.id + (flash ? 'f' : ''), c = (this.bossPics ||= {})[key]; if(c) return c;
    const cv = document.createElement('canvas'); cv.width = 44; cv.height = 38; const g = cv.getContext('2d');
    const col = flash ? '#fff' : b.color, O = '#1a1410';
    const blob = (x, y, w, h, fill) => { g.fillStyle = O; g.fillRect(x - 1, y + 1, w + 2, h - 2); g.fillRect(x + 1, y - 1, w - 2, h + 2); g.fillStyle = fill; g.fillRect(x, y + 1, w, h - 2); g.fillRect(x + 1, y, w - 2, h); };
    for(const x of [6, 14, 26, 34]) blob(x, 26, 5, 11, col);     // legs
    blob(3, 10, 38, 20, col);                                    // body
    blob(28, 3, 14, 13, col);                                    // head
    if(b.id === 'vale' || b.id === 'elderGrove'){ g.fillStyle = O; for(const [x, y] of [[30, 0], [31, -1], [38, 0], [39, -1]]) g.fillRect(x, y + 1, 2, 3); }   // antlers / branches
    g.fillStyle = flash ? '#fff' : b.eyes; g.fillRect(32, 7, 2, 2); g.fillRect(37, 7, 2, 2);
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(6, 12, 20, 2);
    return this.bossPics[key] = cv;
  },

  // ----- Visitors: now and then a trader (swaps your things for others) or a lost traveller (a Worker takes
  // them to the camp, for a reward). They stay a while, then go. -----
  visitorTick(dt){
    const V = this.C().visitors;
    for(const v of this.visitors){
      v.t += dt;
      if(v.state === 'follow' && v.guide){ const w = v.guide, d = Math.hypot(w.x - v.x, w.y - v.y); if(d > 10){ v.x += (w.x - v.x) / d * Math.min(d - 10, 40 * dt); v.y += (w.y - v.y) / d * Math.min(d - 10, 40 * dt); } }
    }
    this.visitors = this.visitors.filter(v => v.t < v.life || v.state === 'follow');
    if(!FOREST.open() || this.visitors.length) return;
    if((this.visitorIn = (this.visitorIn ?? V.every[0] / 2) - dt) > 0) return;
    this.visitorIn = V.every[0] + Math.random() * (V.every[1] - V.every[0]);
    const f = FOREST.focusSpot(), s = FOREST.randomDry({x: f.x + (Math.random() - 0.5) * 120, y: f.y - 50 - Math.random() * 60}, 3 * 16);
    const D = this.data(), back = D.quest && Date.now() >= D.quest.back;
    if(s && back){ this.visitors.push({kind: 'quester', back: true, x: s.x, y: s.y, t: 0, life: V.stay * 2, state: 'wait'}); if(!OFFLINE.quiet) BOSS.note('Your quest giver is back', 'Tap them in the forest for the reward'); return; }
    if(s){ const r = Math.random(), kind = r < 0.38 ? 'trader' : r < 0.72 || D.quest ? 'traveller' : 'quester'; this.visitors.push({kind, x: s.x, y: s.y, t: 0, life: V.stay, state: 'wait'}); if(!OFFLINE.quiet) BOSS.note(kind === 'trader' ? 'A trader is visiting the forest' : kind === 'quester' ? 'Someone in the forest needs help' : 'A lost traveller is in the forest', 'Tap them in the forest'); }
  },
  anchorAt: rect => ({getBoundingClientRect: () => rect, contains: t => t === FOREST.canvas, closest: () => null, isConnected: true}),
  openVisitor(v, rect){
    this.visitorOpen = v;
    const name = x => esc(itemOf(x)?.name || x), list = o => Object.entries(o).map(([id, n]) => `${n} ${name(id)}`).join(', ');
    const has = o => Object.entries(o).every(([id, n]) => (S.inv[id] || 0) >= n);
    const costOk = o => Object.entries(o).every(([id, n]) => (id === 'gold' ? S.gold : S.inv[id] || 0) >= n), costTxt = o => Object.entries(o).map(([id, n]) => id === 'gold' ? `${money(n)} gold` : `${n} ${name(id)}`).join(', ');
    const T = this.C().tools, tools = Object.entries(T).filter(([id]) => !this.data().tools[id]).map(([id, t]) =>
      `<div class="poprow"><span class="rtext"><b>${esc(t.name)}</b><small>${esc(t.desc)}</small><small>for ${costTxt(t.cost)}</small></span><button class="buy" data-fvtool="${id}"${costOk(t.cost) ? '' : ' disabled'}><span>Buy</span></button></div>`).join('');
    if(v.kind === 'trader') return SLOTPOP.custom(this.anchorAt(rect), 'Trader', `<div class="poplist popin">${tools}${this.C().visitors.trades.map((tr, k) =>
      `<div class="poprow"><span class="rtext"><b>${list(tr.get)}</b><small>for ${list(tr.give)}</small></span><button class="buy" data-fvtrade="${k}"${has(tr.give) ? '' : ' disabled'}><span>Swap</span></button></div>`).join('')}</div>`);
    if(v.kind === 'quester'){
      const D = this.data(), Q = this.C().quests;
      if(v.back) return SLOTPOP.custom(this.anchorAt(rect), 'Quest giver', `<div class="popin fwinfo"><p class="placenote">"Thank you! As promised:" ${list(D.quest?.get || {})}</p><button class="buy wide" data-fvquest="claim"><span>Collect</span></button></div>`);
      v.q ??= randomInt(Q.length); const q = Q[v.q];
      return SLOTPOP.custom(this.anchorAt(rect), 'Quest', `<div class="popin fwinfo"><p class="placenote">"Could you spare ${list(q.give)}? I'll be back in ${q.hours} hours with ${list(q.get)}."</p>
        <button class="buy wide" data-fvquest="give"${has(q.give) ? '' : ' disabled'}><span>Hand it over</span></button></div>`);
    }
    const going = v.state !== 'wait' || v.guide;
    SLOTPOP.custom(this.anchorAt(rect), 'Lost traveller', `<div class="popin fwinfo"><p class="placenote">They're lost. A Worker can take them ${this.camp ? 'to the camp' : 'a little way on'}, for a reward.</p>
      <button class="buy wide" data-fvguide="1"${going || !FOREST.workers.some(w => w.placed) ? ' disabled' : ''}><span>${going ? 'On the way' : 'Guide them'}</span></button></div>`);
  },
  trade(k){
    const v = this.visitorOpen, tr = this.C().visitors.trades[k]; if(!v || v.kind !== 'trader' || !tr) return;
    if(!Object.entries(tr.give).every(([id, n]) => (S.inv[id] || 0) >= n)) return;
    for(const [id, n] of Object.entries(tr.give)) S.inv[id] -= n;
    for(const [id, n] of Object.entries(tr.get)) gain(id, n);
    renderInventory(); save(); BOSS.note('Swapped!', Object.entries(tr.get).map(([id, n]) => `${n} ${itemOf(id)?.name || id}`).join(', '));
    SLOTPOP.close();
  },
  // A quest: hand it over (they'll be back later), or (back) collect the reward.
  quest(what){
    const v = this.visitorOpen, D = this.data(); if(!v || v.kind !== 'quester') return;
    if(what === 'claim' && v.back && D.quest){
      for(const [id, n] of Object.entries(D.quest.get)) gain(id, n);
      BOSS.note('Quest reward!', Object.entries(D.quest.get).map(([id, n]) => `${n} ${itemOf(id)?.name || id}`).join(', '));
      D.quest = null; v.life = v.t + 1.5;
    }
    if(what === 'give' && !D.quest){
      const q = this.C().quests[v.q]; if(!q || !Object.entries(q.give).every(([id, n]) => (S.inv[id] || 0) >= n)) return;
      for(const [id, n] of Object.entries(q.give)) S.inv[id] -= n;
      D.quest = {get: q.get, back: Date.now() + q.hours * 3600000}; v.life = v.t + 1.5;
      BOSS.note('Quest taken', `They'll be back in ${q.hours} hours`);
    }
    renderInventory(); save(); SLOTPOP.close();
  },
  buyTool(id){
    const t = this.C().tools[id], D = this.data(); if(!t || D.tools[id]) return;
    if(!Object.entries(t.cost).every(([k, n]) => (k === 'gold' ? S.gold : S.inv[k] || 0) >= n)) return;
    for(const [k, n] of Object.entries(t.cost)){ if(k === 'gold') S.gold -= n; else S.inv[k] -= n; }
    D.tools[id] = true; drawCounters(); renderInventory(); save();
    BOSS.note(`${t.name} bought!`, t.desc); SLOTPOP.close();
  },
  guide(){
    const v = this.visitorOpen; if(!v || v.kind !== 'traveller' || v.guide) return;
    const free = FOREST.workers.filter(w => w.placed && w.mode !== 'leave').sort((a, b) => Math.hypot(a.x - v.x, a.y - v.y) - Math.hypot(b.x - v.x, b.y - v.y)), w = free[0]; if(!w) return;
    this.release(w); w.mode = 'guide'; w.visitor = v; v.guide = w; v.life = 9e9;
    w.route = FOREST.routeTo(FOREST.reach(...FOREST.tileOf(w.x, w.y)), v.x, v.y + 6);
    SLOTPOP.close();
  },
  guided(v){
    const V = this.C().visitors, gold = Math.round(V.gold * (1 + SKILLS.level('woodcutting') / 5));
    S.gold += gold; drawCounters();
    const ticket = Math.random() < V.ticket; if(ticket) gain('workerTicket', 1);
    v.state = 'done'; v.life = v.t + 1.5;   // (fades out)
    if(!OFFLINE.quiet){ BOSS.note('The traveller is home safe!', `+${money(gold)} gold${ticket ? ' and a worker ticket' : ''}`); renderInventory(); }
    save();
  },

  // ----- Animal friends: tap a rabbit, bird or deer to feed it (it calms down); fed enough, it becomes a
  // friend and follows your Workers, helping a little (see CFG.forestWorld.friends). -----
  friendBonus(kind){ const F = this.C().friends; return this.data().friends.filter(f => f.kind === kind).length * ({rabbit: F.finds, bird: F.rare, deer: F.chop}[kind] || 0); },
  openAnimal(a, rect){
    const F = this.C().friends, food = F.food[a.kind], full = this.data().friends.length >= F.max, name = {rabbit: 'Rabbit', bird: 'Bird', deer: 'Deer'}[a.kind];
    this.animalOpen = a; a.calm = 6;
    SLOTPOP.custom(this.anchorAt(rect), name, `<div class="popin fwinfo"><p class="placenote">${full ? `You have ${F.max} animal friends already.` : `Feed it ${F.feeds} times to make a friend (fed ${a.fed}/${F.feeds}).`}</p>
      <button class="buy wide" data-ffeed="1"${!full && (S.inv[food] || 0) > 0 ? '' : ' disabled'}><span>Feed: 1 ${esc(itemOf(food)?.name || food)}</span></button></div>`);
  },
  feed(){
    const a = this.animalOpen, F = this.C().friends, food = a && F.food[a.kind], D = this.data();
    if(!a || !this.animals.includes(a) || !((S.inv[food] || 0) > 0) || D.friends.length >= F.max) return SLOTPOP.close();
    S.inv[food]--; a.fed++; a.calm = 20; renderInventory();
    if(a.fed >= F.feeds){
      this.animals = this.animals.filter(x => x !== a);
      D.friends.push({kind: a.kind}); this.pets = [];   // (made again, with the new one, by petTick)
      BOSS.note('A new friend!', `The ${a.kind} follows your Workers now`); SLOTPOP.close();
    } else SLOTPOP.close();
    save();
  },
  // The friends, each following one of the Workers about (a little behind and to the side).
  petTick(dt){
    const D = this.data(), crew = FOREST.workers.filter(w => w.placed);
    if(this.pets.length !== D.friends.length) this.pets = D.friends.map((f, k) => ({kind: f.kind, k, x: (crew[0]?.x ?? 0) + 10, y: (crew[0]?.y ?? 0) + 6, h: 0, t: 0}));
    for(const p of this.pets){
      const w = crew[p.k % Math.max(1, crew.length)]; p.t += dt; if(!w) continue;
      const tx = w.x + (p.k % 2 ? 12 : -12), ty = w.y + 5, d = Math.hypot(tx - p.x, ty - p.y);
      if(d > 200){ p.x = tx; p.y = ty; continue; }
      if(d > 3){ const sp = Math.min(d, (d > 30 ? 60 : 26) * dt); p.x += (tx - p.x) / d * sp; p.y += (ty - p.y) / d * sp; p.flip = tx > p.x; }
      p.h = p.kind === 'bird' ? 10 + Math.sin(p.t * 3) * 3 : d > 3 && p.kind === 'rabbit' ? Math.abs(Math.sin(p.t * 9)) * 3 : 0;
    }
  },
  openPet(p, rect){
    const F = this.C().friends, what = {rabbit: `finds turn up ${Math.round(F.finds * 100)}% faster`, bird: `rare finds ${Math.round(F.rare * 100)}% more often`, deer: `Workers chop ${Math.round(F.chop * 100)}% faster`}[p.kind];
    SLOTPOP.custom(this.anchorAt(rect), 'Friend', `<div class="popin fwinfo"><p class="placenote">Your ${p.kind} friend: ${what}.</p></div>`);
  },

  // ----- Rare finds: a sparkle somewhere nearby, for a little while. Tap it in time for gold, maybe a gem,
  // now and then a worker ticket or a treasure chest. -----
  sparkTick(dt){
    const R = this.C().rare;
    for(const s of this.sparks) s.t += dt;
    this.sparks = this.sparks.filter(s => s.t < R.life);
    if(!FOREST.open() || !FOREST.cam) return;
    const often = this.rareMult();
    if((this.sparkIn = (this.sparkIn ?? R.every[0]) - dt * often) > 0 || this.sparks.length) return;
    this.sparkIn = R.every[0] + Math.random() * (R.every[1] - R.every[0]);
    const f = FOREST.focusSpot(), s = FOREST.randomDry({x: f.x + (Math.random() - 0.5) * 200, y: f.y - 30 - Math.random() * 120}, 4 * 16);
    if(s) this.sparks.push({x: s.x + randomInt(9) - 4, y: s.y + randomInt(9) - 4, t: 0});
  },
  takeSpark(s){
    const R = this.C().rare; this.sparks = this.sparks.filter(x => x !== s);
    const gold = Math.round(R.gold * (1 + SKILLS.level('woodcutting') / 5) * (0.7 + Math.random() * 0.6));
    S.gold += gold; drawCounters();
    let item = null;
    if(Math.random() < R.chest) item = 'chest'; else if(Math.random() < R.ticket) item = 'workerTicket'; else if(Math.random() < R.gem) item = FINDS.gem().id;
    if(item) gain(item, 1);
    FOREST.popAt(s.x, s.y, itemOf(item || 'gold') || CFG.coins.at(-1));
    buzz?.(20, 'drop'); renderInventory(); save();
  },

  // ----- What forest Workers do besides chopping -----
  // A Worker that's free (roaming): a golden deer nearby? Chase it. Tired with no food and a tent? Rest at the
  // camp. Idle (nothing to chop, or no axe)? Now and then fish at a pond nearby. True: they've got something.
  pick(w){
    if(OFFLINE.quiet || w.mode !== 'roam') return false;
    const A = this.C().animals, deer = this.animals.find(a => this.chaseable(a) && !a.chaser);
    if(deer && Math.hypot(deer.x - w.x, deer.y - w.y) < A.chaseFrom){ deer.chaser = w; w.mode = 'chase'; w.deer = deer; w.route = null; w.chaseFrom = {x: w.x, y: w.y}; return true; }
    if(this.level() >= 1 && this.camp && STAMINA.of(w.wi ?? 0) <= 0 && !STAMINA.meals()){
      w.mode = 'rest'; w.route = FOREST.routeTo(FOREST.reach(...FOREST.tileOf(w.x, w.y)), this.camp.x + randomInt(17) - 8, this.camp.y + 10); return true;
    }
    if(w.idle && (w.fishCool = (w.fishCool ?? randomInt(8)) - 0.5) <= 0){
      w.fishCool = this.C().fish.cool;
      const spot = this.fishSpot(w), lead = FOREST.focus();
      if(!spot || (lead && lead !== w && Math.hypot(spot.stand.x - lead.x, spot.stand.y - lead.y) > this.regroupFar * 0.75)) return false;   // (not off away from the others)
      w.mode = 'fish'; w.fishAt = spot.water; w.t = 0; w.catchIn = this.catchTime(); w.fishFor = this.C().fish.time[0] + Math.random() * (this.C().fish.time[1] - this.C().fish.time[0]);
      w.route = FOREST.routeTo(spot.map, spot.stand.x, spot.stand.y); return true;
    }
    return false;
  },
  catchTime(){ const F = this.C().fish; return F.every[0] + Math.random() * (F.every[1] - F.every[0]); },
  // The nearest dry tile next to water a Worker can walk to (within fish.range tiles), and that water.
  fishSpot(w){
    const [r0, c0] = FOREST.tileOf(w.x, w.y), map = FOREST.reach(r0, c0), n = this.C().fish.range;
    let best = null;
    for(let r = r0 - n; r <= r0 + n; r++) for(let c = c0 - n; c <= c0 + n; c++){
      const d = map.at(r, c); if(d === Infinity || (best && d >= best.d)) continue;
      for(const [dr, dc] of [[-1, 0], [0, -1], [0, 1], [1, 0]]) if(FOREST.water(r + dr, c + dc)){
        best = {d, stand: {x: c * 16 + 8 + dc * 3, y: r * 16 + 8 + dr * 3}, water: {x: (c + dc) * 16 + 8, y: (r + dr) * 16 + 8}, map}; break;
      }
    }
    return best;
  },
  // Keeping the crew together: a Worker that's ended up far from the one the camera follows (fishing at the same
  // pond, resting, idling while the rest moved on) walks back to them; very far (out of reach), they're simply
  // put back next to them. (Anyone busy chopping, fighting, guiding or on a visit is left alone.)
  regroupFar: 12 * 16, regroupLost: 22 * 16,
  regroup(w, dt = 0.016){
    const lead = FOREST.focus(); if(!lead || lead === w || !w.placed || FOREST.moving) return;
    if(!['roam', 'fish', 'rest'].includes(w.mode)) return;
    if((w.regroupIn = (w.regroupIn ?? Math.random()) - dt) > 0) return; w.regroupIn = 1;   // (checked about once a second)
    const d = Math.hypot(w.x - lead.x, w.y - lead.y); if(d < this.regroupFar) return;
    this.release(w); w.fishAt = null; w.idle = false; w.t = 0;
    const spot = FOREST.randomDry({x: lead.x, y: lead.y}, 2 * 16), route = d < this.regroupLost && spot && FOREST.routeTo(FOREST.reach(...FOREST.tileOf(w.x, w.y)), spot.x, spot.y);
    if(route){ w.mode = 'regroup'; w.route = route; }
    else { w.mode = 'roam'; w.route = null; if(spot){ w.x = spot.x; w.y = spot.y; } }   // (too far to walk: back beside them)
  },
  // Taking someone off what they're doing (for a landmark visit).
  release(w){
    if(w.visitor){ w.visitor.state = 'wait'; w.visitor.guide = null; w.visitor = null; }
    if(w.target){ FOREST.unclaim(w.target, w); w.target = null; }
    if(w.log){ w.log.by = null; w.log = null; }
    if(w.deer){ w.deer.chaser = null; w.deer = null; }
  },
  // One frame of chasing, fishing, resting or visiting. True: done with them for this frame (don't turn them).
  act(w, dt){
    const F = FOREST;
    if(w.mode === 'chase'){
      const a = w.deer;
      if(!a || !this.animals.includes(a)){ w.mode = 'roam'; w.deer = null; w.t = 0; return false; }
      const d = Math.hypot(a.x - w.x, a.y - w.y);
      if(d < 7){ this.caught(a, w); w.mode = 'roam'; w.deer = null; w.t = 0; this.hop(w); return false; }
      const x = w.x, y = w.y; F.walk(a.x, a.y, dt * 1.15, w);
      if(!F.walkable(...F.tileOf(w.x, w.y))){ w.x = x; w.y = y; a.chaser = null; w.mode = 'roam'; w.deer = null; }   // (the deer got away over the water)
      return false;
    }
    if(w.mode === 'fish'){
      if(!F.follow(dt, w)) return false;
      w.route = null; w.t += dt; w.facing = Math.abs(w.fishAt.x - w.x) < 4 ? 'stand' : w.fishAt.x < w.x ? 'left' : 'right';
      if((w.catchIn -= dt) <= 0){
        w.catchIn = this.catchTime();
        const item = this.level() >= 2 ? 'cookedFish' : 'fish';
        gain(item, 1); this.hop(w); this.ripples.push({x: w.fishAt.x, y: w.fishAt.y, t: 0});
        if(!OFFLINE.quiet){ F.popAt(w.fishAt.x, w.fishAt.y, itemOf(item)); renderInventory(); }
      }
      if(w.t >= w.fishFor){ w.mode = 'roam'; w.t = 0; w.fishAt = null; w.idle = false; }
      return true;
    }
    if(w.mode === 'rest'){
      if(!F.follow(dt, w)) return false;
      w.route = null; w.facing = 'stand';
      const r = EXPED.rec(w.wi ?? 0, 'forest'), max = CFG.forestLife.stamina.max;
      r.stamina = Math.min(max, (r.stamina ?? max) + this.C().camp.levels[0].rest * dt);
      if(r.stamina >= max || STAMINA.meals()){ w.mode = 'roam'; w.t = 0; }
      return true;
    }
    if(w.mode === 'fight') return this.fightStep(w, dt);
    if(w.mode === 'regroup'){ if(!w.route || F.follow(dt, w)){ w.mode = 'roam'; w.route = null; w.t = 0; } return false; }
    if(w.mode === 'chase' && w.chaseFrom && Math.hypot(w.x - w.chaseFrom.x, w.y - w.chaseFrom.y) > this.regroupFar){   // (chased too far: let it go)
      if(w.deer) w.deer.chaser = null; w.deer = null; w.mode = 'roam'; w.t = 0; return false;
    }
    if(w.mode === 'guide'){
      const v = w.visitor;
      if(!v || !this.visitors.includes(v)){ w.mode = 'roam'; w.visitor = null; return false; }
      if(v.state === 'wait'){   // walking over to the traveller
        if(F.follow(dt, w) || Math.hypot(w.x - v.x, w.y - v.y) < 12){
          v.state = 'follow'; const to = this.camp ? {x: this.camp.x, y: this.camp.y + 12} : F.randomDry({x: w.x, y: w.y - 100}, 3 * 16);
          v.to = to; w.route = F.routeTo(F.reach(...F.tileOf(w.x, w.y)), to.x, to.y);
        }
      } else if(F.follow(dt, w) || Math.hypot(w.x - v.to.x, w.y - v.to.y) < 10){ this.guided(v); w.mode = 'roam'; w.visitor = null; w.t = 0; w.route = null; this.hop(w); }
      return false;
    }
    if(w.mode === 'visit'){
      if(!w.lm){ w.mode = 'roam'; return false; }
      if(F.follow(dt, w) || Math.hypot(w.x - w.lm.x, w.y - w.lm.y) < 18){ if(w.dig) this.digUp(w.lm); else this.claim(w.lm); w.lm = null; w.dig = false; w.mode = 'roam'; w.t = 0; w.route = null; this.hop(w); }
      return false;
    }
    return false;
  },
  hop(w){ FOREST.hop(w); },
  // Digging at a visited landmark (the shovel): buried treasure, once each.
  digUp(lm){
    const D = this.data(); if(!this.visited(lm) || this.dug(lm)) return;
    (D.claimed.dug ||= []).push(lm.key);
    const spot = {x: lm.x, y: lm.y + 6};
    FOREST.drop(spot, [0, 1], FINDS.gem().id); FOREST.drop(spot, [1], 'geode');
    let relic = null; if(Math.random() < 0.15){ const left = RELICS.unfound(); if(left.length){ relic = left[randomInt(left.length)]; RELICS.give(relic.id); } }
    if(!OFFLINE.quiet) BOSS.note('Buried treasure!', relic ? `A relic: ${relic.name}` : 'Gems and a geode');
    save();
  },
  // A Worker walking past an unvisited landmark finds it anyway.
  passBy(w){ for(const lm of this.landmarks()) if(!this.visited(lm) && Math.hypot(w.x - lm.x, w.y - lm.y) < 20) this.claim(lm); },

  // ----- Drawing -----
  // Things standing on the ground, for FOREST.drawThings (add: as it adds its own; o.far: shows far off in the
  // haze; o.scale: bigger than its picture; o.flip: mirrored; o.tap: what a tap on it does).
  things(add){
    const t = this.data().time, P = FW_PICS, F = FOREST;
    for(const lm of this.landmarks()){
      const tap = (rect) => this.openLandmark(lm, rect);
      if(lm.kind === 'giantTree'){
        const kind = REGION.kinds().at(-1)?.id || 'oak', pic = F.pics['tree_' + kind] || F.pics.tree, w = pic?.naturalWidth ?? pic?.width;
        if(w) add(lm.x, lm.y, 0, pic, w, pic.naturalHeight ?? pic.height, {far: true, scale: 2.4, tap, lm});
      } else {
        const pic = lm.kind === 'shrine' ? P.shrineFrames[this.visited(lm) ? 4 : Math.floor(t * 4) % 5] : P[lm.kind];
        add(lm.x, lm.y, 0, pic, pic.width, pic.height, {far: true, scale: lm.kind === 'oldCamp' ? 1 : lm.kind === 'stones' ? 1.4 : 1.1, tap, lm});
      }
    }
    if(this.camp){
      const c = this.camp, lv = this.level(), tap = rect => this.openCamp({getBoundingClientRect: () => rect, contains: t => t === FOREST.canvas, closest: () => null, isConnected: true});
      add(c.x, c.y, 0, P.tent, P.tent.width, P.tent.height, {tap});
      if(lv >= 2){ const f = P.fire[Math.floor(t * 6) % 2]; add(c.x + 16, c.y + 8, 0, f, f.width, f.height, {tap}); }
      if(lv >= 3) add(c.x - 15, c.y + 4, 0, P.crate, P.crate.width, P.crate.height, {tap});
      if(lv >= 4) add(c.x + 26, c.y - 8, 0, P.tower, P.tower.width, P.tower.height, {tap});
    }
    for(const a of this.animals){
      const pic = a.kind === 'wisp' ? P.wisp[Math.floor(t * 4) % 2] : a.kind === 'bird' ? (a.fly ? (Math.floor(t * 10) % 2 ? P.birdUp : P.bird) : P.bird) : P[a.kind];
      const tame = this.C().friends.food[a.kind] && !a.fly, net = a.kind === 'wisp' && this.data().tools.net;
      add(a.x, a.y, a.h, pic, pic.width, pic.height, {flip: a.flip, scale: 1.5, tap: tame ? rect => this.openAnimal(a, rect) : net ? () => this.netCatch(a) : null});
      if(a.fed && a.calm > 0) add(a.x, a.y, a.h + 14, P.heart, P.heart.width, P.heart.height, {scale: 1});
    }
    if(this.fight){ const F = this.fight, pic = this.bossPic(F.boss, F.flash > 0), hop = F.slam > 0 ? Math.sin(F.slam / 0.35 * Math.PI) * 6 : Math.abs(Math.sin(F.t * 2)) * 1.5;
      add(F.x, F.y, hop, pic, pic.width, pic.height, {scale: 1.6, keep: true}); }
    for(const v of this.visitors){
      const pic = P[v.kind === 'quester' ? 'traveller' : v.kind], tap = rect => this.openVisitor(v, rect);
      add(v.x, v.y, 0, pic, pic.width, pic.height, {tap, alpha: Math.min(1, v.t / 0.5, (v.life - v.t) / 1)});
    }
    for(const p of this.pets){ const pic = p.kind === 'bird' ? P.bird : P[p.kind]; add(p.x, p.y, p.h || 0, pic, pic.width, pic.height, {flip: p.flip, scale: 1.5, tap: rect => this.openPet(p, rect)}); }
    for(const s of this.sparks){
      const pic = this.sparkPic(s.t), R = this.C().rare;
      add(s.x, s.y, 3 + Math.sin(s.t * 3) * 1.5, pic, pic.width, pic.height, {tap: () => this.takeSpark(s), alpha: Math.min(1, s.t / 0.3, (R.life - s.t) / 1.5), keep: true});
    }
  },
  // A sparkle (a little star twinkling), drawn fresh.
  sparkPic(t){
    const c = this.spark ||= document.createElement('canvas'); c.width = c.height = 9;
    const g = c.getContext('2d'); g.clearRect(0, 0, 9, 9);
    const n = 2 + Math.round((Math.sin(t * 7) + 1) * 1);   // (arm length, twinkling)
    g.fillStyle = '#ffd84a'; g.fillRect(4, 4 - n, 1, n * 2 + 1); g.fillRect(4 - n, 4, n * 2 + 1, 1);
    g.fillStyle = '#fff'; g.fillRect(4, 3, 1, 3); g.fillRect(3, 4, 3, 1);
    if(Math.sin(t * 5) > 0.3){ g.fillStyle = '#fff6a0'; for(const [x, y] of [[2, 2], [6, 2], [2, 6], [6, 6]]) g.fillRect(x, y, 1, 1); }
    return c;
  },
  // Over the drawn picture: ripples, fishing lines, then the light (dusk, night), then what glows (fireflies,
  // the campfire, the golden deer, the sparkles) and the rain and leaves in the air.
  over(g){
    const F = FOREST, W = F.W, H = F.H, t = this.data().time, px = (x, y, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); };
    // Ripples on the water (raindrops, a fish caught): little rings spreading.
    for(const r of this.ripples){
      const rad = 1.5 + r.t * 8, a = Math.max(0, 0.75 * (1 - r.t / 0.7));
      for(let k = 0; k < 12; k++){ const p = F.proj(r.x + Math.cos(k / 12 * 6.283) * rad, r.y + Math.sin(k / 12 * 6.283) * rad * 0.8, -F.pitDepth); if(p) px(p.x, p.y, `rgba(225,240,255,${a})`); }
    }
    // Fishing lines: from the Worker's hand to a bobber on the water.
    for(const w of F.workers) if(w.mode === 'fish' && !w.route && w.fishAt){
      const at = F.proj(w.x, w.y, 0), bob = F.proj(w.fishAt.x, w.fishAt.y, -F.pitDepth); if(!at || !bob) continue;
      const hx = at.x + (w.facing === 'left' ? -7 : 7), hy = at.y - 10 - (w.z || 0), by = bob.y + (Math.sin(t * 4) > 0.6 ? 1 : 0);
      const n = Math.max(Math.abs(bob.x - hx), Math.abs(by - hy));
      for(let k = 0; k <= n; k++){ const f = k / n; px(hx + (bob.x - hx) * f, hy + (by - hy) * f - Math.sin(f * Math.PI) * 3 * (1 - f), 'rgba(30,25,20,.8)'); }
      px(bob.x, by, '#e83a3a'); px(bob.x, by - 1, '#fff');
    }
    // The light.
    const [lr, lg, lb] = this.light();
    if(lr < 254 || lg < 254 || lb < 254){ g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${lr},${lg},${lb})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
    const n = this.night();
    g.globalCompositeOperation = 'lighter';
    // The campfire's glow, and the golden deer's.
    const glow = (p, rad, col, a) => { if(!p) return; const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(p.x - rad, p.y - rad, rad * 2, rad * 2); };
    if(this.camp && this.level() >= 2 && n > 0.05){ const p = F.proj(this.camp.x + 16, this.camp.y + 8, 4); if(p) glow(p, 34 * p.k + 6, '255,150,60', 0.55 * n * (0.9 + Math.sin(t * 9) * 0.1)); }
    for(const a of this.animals) if(a.kind === 'wisp'){ const p = F.proj(a.x, a.y, 3 + a.h); if(p) glow(p, 12 * p.k + 4, '120,255,210', 0.5); }
    for(const a of this.animals) if(a.kind === 'golden'){ const p = F.proj(a.x, a.y, 7 + a.h); if(p) glow(p, 14 * p.k + 4, '255,220,90', 0.35 + 0.25 * n); }
    for(const lm of this.landmarks()) if(lm.kind === 'shrine' && !this.visited(lm) && n > 0.2){ const p = F.proj(lm.x, lm.y, 20); if(p) glow(p, 16 * p.k + 3, '95,224,208', 0.5 * n); }
    for(const s of this.sparks){ const p = F.proj(s.x, s.y, 6); if(p) glow(p, 10, '255,230,120', 0.25 + 0.2 * Math.sin(s.t * 7)); }
    // Fireflies at night, drifting about near the camera.
    if(n > 0.3){
      const f = F.focusSpot();
      for(let k = 0; k < this.C().fireflies; k++){
        const x = f.x + Math.sin(t * 0.21 + k * 1.7) * 110 + Math.sin(t * 0.9 + k) * 8, y = f.y - 20 - ((k * 37) % 150) + Math.cos(t * 0.27 + k * 2.3) * 30;
        const blink = Math.sin(t * 2.3 + k * 1.1); if(blink < 0) continue;
        const p = F.proj(x, y, 8 + Math.sin(t * 1.3 + k) * 5); if(!p) continue;
        const a = blink * (n - 0.3) / 0.7;
        px(p.x, p.y, `rgba(220,255,120,${a})`);
        if(blink > 0.7){ g.fillStyle = `rgba(180,255,80,${a * 0.4})`; g.fillRect(Math.round(p.x) - 1, Math.round(p.y), 3, 1); g.fillRect(Math.round(p.x), Math.round(p.y) - 1, 1, 3); }
      }
    }
    g.globalCompositeOperation = 'source-over';
    // Rain: streaks falling (slanted in the wind).
    if(this.wx.rain > 0.05 && this.season().id === 'winter'){   // (winter: snow)
      const flakes = Math.round(60 * this.wx.rain);
      g.fillStyle = 'rgba(245,250,255,.9)';
      for(let k = 0; k < flakes; k++){
        const x = ((k * 61.7 + t * 8 + Math.sin(t + k) * 6) % (W + 20)) - 10, y = ((k * 97.3 + t * (22 + (k % 5) * 4)) % (H + 10)) - 5;
        g.fillRect(Math.round(x), Math.round(y), k % 3 ? 1 : 2, 1);
      }
    } else if(this.wx.rain > 0.05){
      const drops = Math.round(70 * this.wx.rain);
      g.fillStyle = 'rgba(200,215,235,.55)';
      for(let k = 0; k < drops; k++){
        const x = ((k * 61.7 + t * 25) % (W + 20)) - 10, y = ((k * 97.3 + t * (170 + (k % 5) * 12)) % (H + 10)) - 5;
        g.fillRect(Math.round(x), Math.round(y), 1, 3); g.fillRect(Math.round(x) - 1, Math.round(y) + 3, 1, 1);
      }
    }
    // Wind: leaves blowing past.
    if(this.wx.wind > 0.05){
      const leaves = Math.round(12 * this.wx.wind);
      for(let k = 0; k < leaves; k++){
        const x = ((k * 47.1 + t * (55 + k * 3)) % (W + 30)) - 15, y = (k * 31.7) % H + Math.sin(t * 2 + k) * 6;
        g.fillStyle = k % 3 ? '#4f8a3a' : '#c9a23a'; g.fillRect(Math.round(x), Math.round(y), 2, 1); g.fillRect(Math.round(x) + (Math.sin(t * 6 + k) > 0 ? 1 : 0), Math.round(y) + 1, 1, 1);
      }
    }
    // Damage numbers in the boss fight (BiggerNumbers, like the Dungeon's).
    for(const p of this.pops){ const at = F.proj(p.x, p.y, p.h + p.t * 14), pic = at && DGROOM.popPic(p.text, p.color); if(!pic) continue; g.globalAlpha = p.t > 0.5 ? 1 - (p.t - 0.5) / 0.3 : 1; g.drawImage(pic, Math.round(at.x - pic.width / 2), Math.round(at.y - pic.height)); g.globalAlpha = 1; }
    // Fog: a soft veil.
    if(this.wx.fog > 0.05){ g.fillStyle = `rgba(215,220,226,${0.18 * this.wx.fog})`; g.fillRect(0, 0, W, H); }
  },
};

// ===== THE FOREST IN THE LIST OF AREAS (see AREAS) =====
AREAS.add({
  id: 'forest', station: 'woodcutting',
  show: () => FOREST.show(),
  step: dt => FOREST.step(dt),
  awayWork: () => woodcuttingUnlocked() && FOREST.ready && owned('woodWorker') > CREW.away('forest'),   // (forest Workers there to chop)
  // Time away: playing out hours of walking and chopping step by step is slow on a phone, so play out up to
  // forestSample seconds, count the logs that gave, and add the same rate for the remaining time. The rest is
  // limited the same way as when you're there: food (forest Workers eat as they chop; with too little for the whole
  // time, the rest is done tired), axes wearing out, and the yard's caps.
  away(seconds){
    if(!this.awayWork()) return;
    const played = Math.min(seconds, CFG.offline.forestSample), before = {...S.inv}, xpBefore = S.xp.woodcutting || 0, n = owned('woodWorker');
    STAMINA.drained = 0;
    for(let k = 0; k < played * 4; k++) FOREST.step(0.25);
    const scale = seconds / played - 1;
    // Logs: the same rate for the rest of the time, as far as the yard has room (each kind its cap).
    let could = 0, took = 0;
    for(const l of YARD.logs()){ const got = (S.inv[l.id] || 0) - (before[l.id] || 0); if(got > 0){ could += got * scale; took += YARD.add(l.id, Math.floor(got * scale)); } }
    const busy = could ? took / could : 0;                  // how much of the rest of the time they actually had trees to chop
    // Food: the condition all that chopping takes, from what they have left and then food (the cheapest first).
    // Too little: the rest of it they're tired (slower), which shows as fewer logs, already capped above.
    const need = STAMINA.drained * scale * busy, crew = [...Array(n).keys()].map(i => EXPED.rec(i, 'forest'));
    let left = crew.reduce((t, r) => t + (r.stamina ?? CFG.forestLife.stamina.max), 0) - need;
    while(left < 0){ const f = STAMINA.foods()[0]; if(!f) break; S.inv[f.id]--; left += STAMINA.gives(f); }
    for(const r of crew) r.stamina = Math.max(0, Math.min(CFG.forestLife.stamina.max, left / Math.max(1, n)));
    SKILLS.add('woodcutting', Math.floor(((S.xp.woodcutting || 0) - xpBefore) * scale * busy));   // the xp too
    const rocks = (S.inv[CFG.forest.rockGives] || 0) - (before[CFG.forest.rockGives] || 0);
    if(rocks > 0) gain(CFG.forest.rockGives, Math.floor(rocks * scale * busy));
    // Axes: they wear with the condition that took (shared out).
    for(let i = 0; i < n; i++) STAMINA.wear(i, Math.min(need / Math.max(1, n), 5000 * CFG.forestLife.stamina.wearEvery));
  },
});
