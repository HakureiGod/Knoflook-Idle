import {CFG} from './00-settings.js';
import {$, S} from './01-basics.js';
import {WORLD} from './01d-world.js';
import {FARM} from './09-pond-tools-equipment.js';
import {FARMING} from './09b-farm.js';
import {GROW} from './09b3-farm-grow.js';
import {itemOf, pixelIcon} from './10-items-pictures.js';
// ===== WEATHER ON THE FARM (see CFG.farm.weather; the weather itself: WORLD) =====
//   Rain    waters every growing plot (not in winter: then it's snow)
//   Storm   crops in fields that aren't covered grow slower while it lasts
//   Frost   the same, on clear nights in autumn and winter; crops in season in winter are hardy and don't mind
// Cover a field with the Cover button until it's over (S.farm.covered[field]), or buy it covers that roll out by
// themselves (S.farm.covers[field]). A greenhouse (S.farm.glass[field]) never needs them. Trees don't mind any of it.
// Only while the game is open: the weather stands still when it's closed.
export const FARMWX = {
  C: () => CFG.farm.weather,
  kind(){
    const w = WORLD.weather(), s = WORLD.season().id;
    return w === 'storm' ? 'storm' : w === 'rain' ? (s === 'winter' ? null : 'rain') : w === 'clear' && this.C().frost.includes(s) && WORLD.phase() === 'Night' ? 'frost' : null;
  },
  bad(){ const k = this.kind(); return k === 'storm' || k === 'frost' ? k : null; },
  glass: k => !!S.farm?.glass?.[k],
  covered(k){ return this.glass(k) || !!S.farm?.covers?.[k] || !!S.farm?.covered?.[k]; },
  // Does the weather now slow this plot's crop (if nothing covers it)?
  minds(p, kind = this.bad()){ return !!kind && !FARMING.isTree(p) && !(kind === 'frost' && itemOf(FARMING.cropOf(p))?.seasons?.includes('winter')); },
  // Fields (of those in view, or all) that could use a cover now.
  open(k = null){
    const kind = this.bad(), out = new Set(); if(!kind) return [];
    for(const [key, p] of Object.entries(FARMING.plots())){ const f = +key.split(':')[0]; if((k == null || f === k) && !this.covered(f) && FARMING.state(key) === 'growing' && this.minds(p, kind)) out.add(f); }
    return [...out];
  },
  view(){ const a = FARMING.areas?.[FARMING.sel]; return !a ? this.open() : a.pen ? [] : this.open(a.k); },
  cover(){
    const L = this.view(); if(!L.length) return;
    for(const k of L) (GROW.data().covered ||= {})[k] = 1;
    FARMING.say(L.length > 1 ? `${L.length} fields covered` : 'Covered'); this.button(); FARMING.changed();
  },
  button(){ $('farmCover').hidden = !this.view().length; },
  // Ten times a second or so.
  tick(){
    const now = Date.now(), ms = Math.min(2000, now - (this.last || now)); this.last = now; if(!S.shop.farm) return;
    const kind = this.kind(), D = GROW.data();
    if(kind !== this.was){
      if(D.covered) delete D.covered;
      if(kind && FARM.open()) FARMING.say({rain: 'Rain waters your crops', storm: 'Storm! Cover your crops', frost: 'Frost! Cover your crops'}[kind], 5);
      this.was = kind; this.button();
    }
    if(!kind) return;
    let wet = false;
    for(const [key, p] of Object.entries(FARMING.plots())){
      const k = key.split(':')[0]; if(FARMING.state(key) !== 'growing' || this.glass(k)) continue;
      if(kind === 'rain'){ if(!p.water && WORLD.wx.rain > 0.5){ p.end = now + (p.end - now) * CFG.farm.waterTime; p.water = 1; wet = true; } }
      else if(!this.covered(k) && this.minds(p, kind)) p.end += ms * (1 - this.C().slow);
    }
    if(wet){ FARMING.mapT = 0; FARMING.changed(); }
  },
  text(){ return {rain: 'Rain: it waters your crops', storm: 'Storm: uncovered crops grow at half speed', frost: 'Frost: uncovered crops grow at half speed'}[this.kind()] || {snow: 'Snow'}[WORLD.weather() === 'rain' ? 'snow' : ''] || 'Nothing to worry about'; },

  // ---- Drawing: a cover over each plant (see through), and a greenhouse's glass ----
  dome(){ return FARMING.pic(this.domeSrc ||= pixelIcon(['.......OOOOOOOO.......', '....OOOwwwwwwwwOOO....', '..OOwwWWwwwwwwwwwwOO..', '.OwwWWwwwwwwwwwwwwwwO.', '.OwWWwwwwwwwwwwwwwwwO.', 'OwwWwwwwwwwwwwwwwwwwwO', 'OwwWwwwwwwwwwwwwwwwwwO', 'OwwwwwwwwwwwwwwwwwwwwO', 'OwwwwwwwwwwwwwwwwwwwwO', 'OwwwwwwwwwwwwwwwwwwwwO', 'OwwwwwwwwwwwwwwwwwwwwO', 'OSSSSSSSSSSSSSSSSSSSSO', '.OOOOOOOOOOOOOOOOOOOO.'], {O: '#5a7a8acc', w: '#cfe8f466', W: '#ffffffcc', S: '#8a9aa4'}, true)); },
  strip(L){
    const kept = this.strips ||= {}; if(kept[L]) return kept[L];
    const c = Object.assign(document.createElement('canvas'), {width: L, height: 26}), g = c.getContext('2d');
    g.fillStyle = '#bfe8f444'; g.fillRect(0, 0, L, 26); g.fillStyle = '#ffffff55'; for(let x = 4; x < L; x += 16) for(let y = 2; y < 20; y++) g.fillRect(x + 8 - (y >> 1), y, 2, 1);
    g.fillStyle = '#eef6f8'; g.fillRect(0, 0, L, 2); g.fillRect(0, 13, L, 1); for(let x = 0; x < L; x += 16) g.fillRect(x, 0, 1, 26); g.fillRect(L - 1, 0, 1, 26);
    return kept[L] = c;
  },
  // (inside the fence; the two sides nearest the camera low, like the fence)
  walls(list, a){
    if(!this.glass(a.k)) return;
    const {ix, iy, iw, ih} = FARMING.penBox(a), o = 3, x0 = ix - o, x1 = ix + iw + o, y0 = iy - o, y1 = iy + ih + o, n = 8, mid = FARMING.proj(ix + iw / 2, iy + ih / 2);
    const side = (L, at) => { const strip = this.strip(L), m = at(L / 2, 0), H = m?.d < mid?.d ? 6 : 26;
      for(let u0 = 0; u0 < L; u0 += n){ const p = at(u0 + n / 2, 0); if(p) list.push({p, draw: g => FARMING.panel(g, (u, h) => at(u0 + u, h), Math.min(n, L - u0), u0, strip, H)}); } };
    for(const y of [y0, y1]) side(x1 - x0, (u, h) => FARMING.proj(x0 + u, y, h));
    for(const x of [x0, x1]) side(y1 - y0, (u, h) => FARMING.proj(x, y0 + u, h));
  },
};
$('farmCover').addEventListener('click', () => FARMWX.cover());
