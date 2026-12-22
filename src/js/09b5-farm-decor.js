import {CFG} from './00-settings.js';
import {GOLD, S, fmt, money} from './01-basics.js';
import {WORLD} from './01d-world.js';
import {buzz} from './02-mine.js';
import {UI} from './07a-ui-kit.js';
import {FARMING} from './09b-farm.js';
import {GROW} from './09b3-farm-grow.js';
import {iconSize, pixelIcon} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
// ===== DECORATIONS ON THE FARM (CFG.farm.decor) =====
// Bought as you place them, one on a ground tile (16 × 16) of the grass round the fields and pens; taken up again you
// get the gold back. S.farm.decor = {'column:row': which}. Flat ones (paths) are drawn on the ground, the others stand
// up; lamps glow in the dark. While placing (DECOR.hand: which one, or 'up' to take them away) taps and swipes on the
// Farm go here. All pictures are placeholders.
export const DECOR = {
  hand: null,
  list: () => CFG.farm.decor,
  one: id => CFG.farm.decor.find(d => d.id === id),
  data: () => GROW.data().decor ||= {},
  start(id){ this.hand = id; SLOTPOP.close(); FARMING.select(-1); FARMING.zoomTo(2); },
  stop(){ if(!this.hand) return; this.hand = null; FARMING.select(-1); },
  title(){ return this.hand === 'up' ? 'Take away' : this.one(this.hand).name; },

  // Is this tile free grass (inside the Farm, not under a field or pen or its fence)?
  fits(c, r){
    const F = CFG.farm;
    return c >= 0 && r >= 0 && c < FARMING.w / 16 && r < FARMING.h / 16 && !FARMING.areas.some(a => c >= a.tx - 1 && c <= a.tx + F.cols * 2 - 1 && r >= a.ty - 1 && r <= a.ty + F.rows * 2 - 1);
  },
  take(key){ const d = this.one(this.data()[key]); delete this.data()[key]; if(d) S.gold += d.price; },
  // A tap or swipe at a spot on the ground: place what's in hand, or take away what's there. A tap on the same thing
  // takes it away as well (swipe: not). True if something changed.
  use(at, swipe){
    if(!at) return false;
    const c = Math.floor(at.x / 16), r = Math.floor(at.y / 16), key = `${c}:${r}`, D = this.data(), there = D[key];
    if(this.hand === 'up' || (there === this.hand && !swipe)){ if(!there) return false; this.take(key); }
    else {
      const d = this.one(this.hand); if(there === d.id) return false;
      if(!this.fits(c, r)){ if(!swipe) FARMING.say('Not here'); return false; }
      if(!there && Object.keys(D).length >= CFG.farm.decorMax){ FARMING.say('No room for more'); return false; }
      if(S.gold + (there ? this.one(there)?.price || 0 : 0) < d.price){ FARMING.say('Not enough gold'); return false; }
      if(there) this.take(key);
      S.gold -= d.price; D[key] = d.id;
    }
    FARMING.mapT = 0; buzz(10); FARMING.changed(); return true;
  },
  // The Farm was laid out again: what stood below row "from" moves down with the pens; anything a field now covers is
  // taken away (its gold comes back).
  moved(from, by){
    const old = this.data(), D = GROW.data().decor = {};
    for(const key in old){ const [c, r] = key.split(':').map(Number), row = r >= from ? r + by : r; if(this.fits(c, row)) D[`${c}:${row}`] = old[key]; else S.gold += this.one(old[key])?.price || 0; }
  },

  // ----- Drawing -----
  pics: {},
  each(flat, fn){ for(const [key, id] of Object.entries(S.farm?.decor || {})){ const d = this.one(id); if(d && !!d.flat === flat){ const [c, r] = key.split(':').map(Number); fn(d, c * 16, r * 16); } } },
  drawFlat(g){ this.each(true, (d, x, y) => { const p = FARMING.pic(this.pics[d.id]); if(p) g.drawImage(p, x, y); }); },
  // Placing: the free tiles as a faint chequered pattern.
  drawBlocked(g){ for(let c = 0; c < FARMING.w / 16; c++) for(let r = 0; r < FARMING.h / 16; r++) if((c + r) % 2 && this.fits(c, r)){ g.fillStyle = '#ffffff14'; g.fillRect(c * 16, r * 16, 16, 16); } },
  standing(add){ this.each(false, (d, x, y) => add(x + 8, y + 12, 0, FARMING.pic(this.pics[d.id]))); },
  // Lamps in the dark: a warm glow (over the night's blue).
  glow(g){
    const n = WORLD.night(); if(n < 0.15) return;
    g.save(); g.globalCompositeOperation = 'lighter';
    this.each(false, (d, x, y) => {
      if(!d.glow) return;
      const p = FARMING.proj(x + 8, y + 12, 17); if(!p || p.x < -60 || p.x > FARMING.W + 60 || p.y < -60 || p.y > FARMING.H + 60) return;
      const R = 34 * p.k, c = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
      c.addColorStop(0, `rgba(255,190,90,${0.35 * n})`); c.addColorStop(1, 'rgba(255,170,60,0)');
      g.fillStyle = c; g.fillRect(p.x - R, p.y - R, R * 2, R * 2);
    });
    g.restore();
  },

  // The Decor tab of the Farm book.
  html(){
    const n = Object.keys(this.data()).length;
    return `<p class="sockinfo"><small>Pick one, then tap or swipe over the grass. Two fingers (or the right mouse button) move the view. Taken away, you get the gold back. ${n} of ${CFG.farm.decorMax} placed.</small></p>
      ${this.list().map(d => `<div class="stallrow"><div class="poprow"><img alt="" src="${this.pics[d.id]}"${iconSize({iconW: d.w, iconH: d.h}, true)}><span class="rtext"><b>${d.name}</b><small>${money(d.price)}${GOLD()} each</small></span></div>${UI.buy('farmdecor', 'Place', {value: d.id, off: S.gold < d.price})}</div>`).join('')}
      ${UI.buy('farmdecor', 'Take away', {value: 'up', off: !n, wide: true, note: `${fmt(n)} placed`})}`;
  },
};
(() => {
  const G = {O: '#000', G: '#4fae3f', g: '#2f7a30', l: '#8fdc5e', B: '#9a6b3a', b: '#6a4826', S: '#a8a8b0', s: '#7c7c88', W: '#fff', Y: '#ffd84a', R: '#e0372f', P: '#5a8af0', w: '#8fd0ff', K: '#3a3a4a'};
  const flat = Array.from({length: 16}, (_, y) => Array.from({length: 16}, (_, x) => {   // (stepping stones: rounded, two rows, the second shifted)
    const row = y >> 3, u = (x + row * 4) % 8, v = y % 8, edge = (u === 0 || u === 7) + (v === 0 || v === 7);
    return edge >= 1 ? 'k' : u === 1 || v === 1 ? 'W' : (x * 7 + y * 5) % 11 === 0 ? 's' : 'S';
  }).join(''));
  const rows = {
    stones: [flat, {k: '#6a7a52', W: '#c8c8d0', S: '#a8a8b0', s: '#8c8c98'}],
    planks: [Array.from({length: 16}, (_, y) => Array.from({length: 16}, (_, x) => y % 4 === 3 ? 'b' : (x + (y >> 2) * 5) % 16 === 0 ? 'b' : y % 4 ? 'B' : 'L').join('')), {B: '#a8773f', b: '#6a4826', L: '#c08c50'}],
    redFlowers: [['..R...R..R.', '.RYR.RYRRYR', '..R...R..R.', '..G.R.G..G.', '.lG.YRG.lG.', '..GlR.GlG..', '.gGGGGGGGg.', '..gGgGgGg..'], G],
    blueFlowers: [['..P...P..P.', '.PWP.PWPPWP', '..P...P..P.', '..G.P.G..G.', '.lG.WPG.lG.', '..GlP.GlG..', '.gGGGGGGGg.', '..gGgGgGg..'], G],
    bush: [['....OOOOO....', '..OOlGGlGOO..', '.OlGGlGGGGGO.', '.OGGlGGGlGgO.', 'OlGGGGGGGGGgO', 'OGGlGGlGGGggO', 'OGGGGGGGGgggO', '.OgGGgGGgggO.', '..OOOOOOOOO..'], G],
    bench: [['OOOOOOOOOOOOOOO', 'OBBBBBBBBBBBBBO', 'OOOOOOOOOOOOOOO', '.Ob.........bO.', 'OOOOOOOOOOOOOOO', 'OBBBBBBBBBBBBBO', 'OOOOOOOOOOOOOOO', '.OO.........OO.', '.OO.........OO.'], G],
    lamp: [['..OOO..', '.OKKKO.', 'OKYYYKO', 'OKYWYKO', 'OKYYYKO', '.OKKKO.', '..OKO..', '..OKO..', '..OKO..', '..OKO..', '..OKO..', '..OKO..', '..OKO..', '..OKO..', '..OKO..', '..OKO..', '.OKKKO.', '.OOOOO.'], G],
    fountain: [['.......w.......', '.....w.W.w.....', '....w..W..w....', '....w.OOO.w....', '....OOSSSOO....', '....OwwwwwO....', '.....OOSOO.....', '......OSO......', '.OOOOOOSOOOOOO.', 'OSwwwwwwwwwwwsO', 'OSWwwwWwwwwWwsO', 'OSSSSSSSSSSSssO', '.OSSSSSSSSSssO.', '..OOOOOOOOOOO..'], G],
  };
  for(const d of CFG.farm.decor){ const [r, col] = rows[d.id]; DECOR.pics[d.id] = pixelIcon(r, col, true); d.w = r[0].length; d.h = r.length; }
})();
