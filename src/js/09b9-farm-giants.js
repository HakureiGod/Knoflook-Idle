import {CFG} from './00-settings.js';
import {S, gain, save} from './01-basics.js';
import {buzz} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {FARM} from './09-pond-tools-equipment.js';
import {CROPART} from './09a-farm-crops.js';
import {FARMING} from './09b-farm.js';
import {STALL} from './09b2-farm-stall.js';
import {GROW} from './09b3-farm-grow.js';
import {itemOf} from './10-items-pictures.js';
import {SKILLS} from './13-skills-offline.js';
// ===== GIANT CROPS (see CFG.farm.giant) =====
// A field with every plot ripe with the same crop may merge into one giant plant (one try each time it's all ripe; not
// trees). It holds what those plots would have given, × bonus. Chop it up with taps or swipes (a wider scythe chops
// harder); every chop gives some of it. Until then nothing else grows there, and Farm Workers leave it to you.
// Saved: S.farm.giants[field] = {crop, hits (chops left), of, goods: {item: how many left}, xp}, S.farm.giantTried[field] =
// when the crops tried last were ripe, S.farm.giantCount[crop] = how many you've had.
export const GIANT = {
  C: () => CFG.farm.giant,
  at(k){ return S.farm?.giants?.[k] || null; },
  keys(k){ const F = CFG.farm; return Array.from({length: F.cols * F.rows}, (_, n) => `${k}:${n % F.cols}:${Math.floor(n / F.cols)}`); },
  count: crop => S.farm?.giantCount?.[crop] || 0,
  // Every second or so: fields that have just become all ripe try once.
  tick(){
    if(!S.shop.farm || FARMING.down?.moved) return;
    const D = STALL.data(), P = FARMING.plots();
    CFG.farm.areas.forEach((a, k) => {
      if(this.at(k)) return;
      const keys = this.keys(k), crop = P[keys[0]] && FARMING.cropOf(P[keys[0]]);
      if(!crop || !keys.every(key => FARMING.state(key) === 'ready' && FARMING.cropOf(P[key]) === crop && !FARMING.isTree(P[key]))) return;
      const ripe = Math.max(...keys.map(key => P[key].end)), T = D.giantTried ||= {};
      if(T[k] === ripe) return;
      T[k] = ripe; if(Math.random() < this.C().chance) this.merge(k); else save();
    });
  },
  merge(k){
    const D = STALL.data(), P = FARMING.plots(), keys = this.keys(k), crop = FARMING.cropOf(P[keys[0]]), goods = {}; let xp = 0;
    for(const key of keys){
      for(let n = 0; n < this.C().bonus; n++) for(const item of FARMING.crops(P[key])) goods[item] = (goods[item] || 0) + 1;
      xp += itemOf(P[key].seed).xp * this.C().bonus; delete P[key];
    }
    (D.giants ||= {})[k] = {crop, hits: this.C().hits, of: this.C().hits, goods, xp}; (D.giantCount ||= {})[crop] = this.count(crop) + 1;
    FARMING.mapT = 0; save();
    const name = itemOf(crop).name.toLowerCase();
    if(FARM.open()) FARMING.say(`A giant ${name}!`, 5); else BOSS.note(`A giant ${name}!`, `Chop it up in field ${k + 1} of the Farm`);
  },
  // One chop: a share of what's left flies out; the last one clears the field.
  chop(k){
    const G = this.at(k), a = FARMING.areas[k]; if(!G) return false;
    const hits = Math.min(G.hits, 1 + GROW.tool('hand')), b = FARMING.penBox(a), x = b.ix + b.iw / 2, y = b.iy + b.ih / 2, out = [];
    let n = Math.ceil(Object.values(G.goods).reduce((t, v) => t + v, 0) * hits / G.hits);
    while(n-- > 0){ const left = Object.keys(G.goods), item = left[Math.floor(Math.random() * left.length)]; out.push(item); if(!--G.goods[item]) delete G.goods[item]; }
    // (at most this many fly out, the rest is yours at once)
    out.forEach((item, i) => {
      if(i >= 10) return gain(item, 1);
      const t = Math.random() * Math.PI * 2, d = 16 + Math.random() * 14;
      FARMING.drops.push({item, sx: x, sy: y, x: x + Math.cos(t) * d, y: y + Math.sin(t) * d * 0.7, t: -i * 0.04});
    });
    G.hits -= hits; this.shake = {k, t: performance.now()};
    const col = itemOf(G.crop).colors;
    (FARMING.bits ||= []).push(...Array.from({length: 14}, (_, i) => ({x, y, t: 0, a: i / 14 * Math.PI * 2, v: 20 + Math.random() * 24, up: 40 + Math.random() * 26, col: i % 3 ? col[1] : '#4fae3f'})));
    if(G.hits <= 0){
      delete S.farm.giants[k]; SKILLS.add('farming', G.xp); for(const key of this.keys(k)) GROW.harvested(key, G.crop);
      FARMING.mapT = 0; buzz(60, 'drop');
    } else buzz(20);
    renderInventory(); FARMING.changed(); return true;
  },

  // ---- Drawing: these as one plant four times as big (twice doubled with its corners kept smooth); thin crops turn
  // into blobs that way, so for those a whole plot of them, twice as big ----
  ONE: ['cabbage', 'pumpkin', 'sunflower', 'moonOnion', 'emberPumpkin', 'starMelon'],
  pics: new Map(),
  pic(crop){
    if(this.pics.has(crop.id)) return this.pics.get(crop.id);
    if(!this.ONE.includes(crop.id)){
      // (cut to what's drawn, so that it stands on the soil)
      const small = CROPART.pic(crop, 3), W = small.width, H = small.height, px = small.getContext('2d').getImageData(0, 0, W, H).data, n = 2;
      let low = H; while(low > 1 && !px.subarray((low - 1) * W * 4, low * W * 4).some(v => v)) low--;
      const c = Object.assign(document.createElement('canvas'), {width: W * n, height: low * n}), g = c.getContext('2d');
      g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, W, low, 0, 0, W * n, low * n);
      this.pics.set(crop.id, c); return c;
    }
    const [rows] = CROPART.plan(crop.id)[3].at(-1), double = R => {
      const at = (y, x) => R[y]?.[x] ?? '.', out = [];
      R.forEach((row, y) => { let up = '', low = '';
        [...row].forEach((p, x) => { const A = at(y - 1, x), B = at(y, x + 1), C = at(y, x - 1), D = at(y + 1, x);
          up += (C === A && C !== D && A !== B ? A : p) + (A === B && A !== C && B !== D ? B : p);
          low += (D === C && D !== B && C !== A ? C : p) + (B === D && B !== A && D !== C ? D : p); });
        out.push(up, low); });
      return out;
    }, big = double(double(rows)), [dark, main, light] = crop.colors, cols = {...CROPART.GREENS, L: light, M: main, D: dark};
    const c = Object.assign(document.createElement('canvas'), {width: big[0].length + 2, height: big.length + 2}), g = c.getContext('2d');
    const each = f => big.forEach((row, y) => [...row].forEach((ch, x) => { if(ch !== '.') f(x + 1, y + 1, ch); }));
    g.fillStyle = '#000'; each((x, y) => { g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); });
    each((x, y, ch) => { g.fillStyle = cols[ch]; g.fillRect(x, y, 1, 1); });
    this.pics.set(crop.id, c); return c;
  },
  // Into the list of things standing up (see FARMING.draw), with how much is left in its bar.
  draw(a, list, bars){
    const G = this.at(a.k); if(!G) return;
    const b = FARMING.penBox(a), p = FARMING.proj(b.ix + b.iw / 2, b.iy + b.ih / 2 + 8); if(!p) return;
    const k = p.k > 0.8 ? Math.max(1, Math.round(p.k)) : p.k, since = this.shake?.k === a.k ? performance.now() - this.shake.t : 999;
    list.push({p: {...p, k, x: p.x + (since < 220 ? Math.round(Math.sin(since / 18) * 2) : 0)}, pic: this.pic(itemOf(G.crop)), giant: a});
    bars.push([{...p, k}, G.hits / G.of, false]);
  },
};
