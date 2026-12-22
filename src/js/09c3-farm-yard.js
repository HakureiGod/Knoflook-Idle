import {CFG} from './00-settings.js';
import {S, fmt, gain, save} from './01-basics.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {UI} from './07a-ui-kit.js';
import {FARMING} from './09b-farm.js';
import {GROW} from './09b3-farm-grow.js';
import {clock, itemOf} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {RANCH, itemPic} from './12e-finds-places.js';
// ===== THE FARMYARD (see CFG.farm.barn, mill) =====
// The fenced yard beside the pens, with two buildings:
//   Barn      a few levels: every pen can hold more before its animals stop (S.farm.barn = its level)
//   Windmill  grinds wheat into flour (for baking) and any crops into feed, which every animal loves: a batch at a time,
//             by the clock: S.farm.mill = {what (nothing: idle), left, at (when the next one started)}
// The pictures are placeholders, drawn below.
export const FARMYARD = {
  barn: () => S.farm?.barn || 0,
  room(){ return 1 + (this.barn() ? CFG.farm.barn[this.barn() - 1].more : 0); },
  mill: () => S.farm?.mill || null,
  buyBarn(){ const n = CFG.farm.barn[this.barn()]; if(!n || !GROW.pay(n)) return; GROW.data().barn = this.barn() + 1; GROW.bought(); this.open(); },
  buyMill(){ if(this.mill() || !GROW.pay(CFG.farm.mill)) return; GROW.data().mill = {}; GROW.bought(); this.open(); },
  // How many of a kind the mill could make with what you have to spare.
  can(id){ const M = CFG.farm.mill.makes[id]; return Math.floor((M.from ? RANCH.spare(M.from) : RANCH.cropCount()) / M.n) * M.gives; },
  start(id, n){
    const D = this.mill(), M = CFG.farm.mill.makes[id]; n = Math.min(n, this.can(id)); if(!D || D.what || n < 1) return;
    let need = n / M.gives * M.n;
    if(M.from) S.inv[M.from] -= need; else for(const c of RANCH.plain()){ const k = Math.min(need, RANCH.spare(c.id)); S.inv[c.id] -= k; need -= k; if(!need) break; }   // (the cheapest crops first)
    Object.assign(D, {what: id, left: n, at: Date.now()}); renderInventory(); save(); this.open();
  },
  tick(){
    const D = this.mill(); if(!D?.what) return;
    const ms = CFG.farm.mill.makes[D.what].seconds * 1000, n = Math.min(D.left, Math.floor((Date.now() - D.at) / ms)); if(n < 1) return;
    gain(D.what, n); D.left -= n; D.at += n * ms; if(!D.left) D.what = null;
    renderInventory(); save(); if(SLOTPOP.el?.querySelector('.farmyard')) this.open();
  },
  open(){
    const a = FARMING.areas?.find(r => r.pen === 'yard'); if(!a) return;
    const b = FARMING.penBox(a), F = CFG.farm, n = F.barn[this.barn()], D = this.mill(), M = F.mill.makes, pct = x => Math.round(x * 100) + '%';
    const row = (name, sub, button) => `<div class="stallrow"><div class="poprow"><span class="rtext"><b>${name}</b><small>${sub}</small></span></div>${button}</div>`;
    SLOTPOP.custom(FARMING.anchorFor({x: b.ix + 32, y: b.iy + 8}), 'Farmyard', `<div class="poplist popin farmyard">
      ${row(`Barn ${this.barn()}/${F.barn.length}`, this.barn() ? `Pens hold ${pct(this.room() - 1)} more${n ? `. Next: ${pct(n.more)}` : ''}` : `Pens hold ${pct(n.more)} more`, n ? UI.buy('farmyard', GROW.price(n), {value: 'barn', off: !GROW.can(n)}) : '<small class="good">Best</small>')}
      ${!D ? row('Windmill', 'Makes flour for baking, and feed all animals love', UI.buy('farmyard', GROW.price(F.mill), {value: 'mill', off: !GROW.can(F.mill)}))
        : D.what ? row('Windmill', `${itemOf(D.what).name}: ${fmt(D.left)} to go, ready in ${clock((D.at + D.left * M[D.what].seconds * 1000 - Date.now()) / 1000)}`, itemPic(D.what))
        : Object.entries(M).map(([id, m]) => { const can = this.can(id); return row(itemOf(id).name, `${m.n} ${m.from ? itemOf(m.from).name.toLowerCase() : 'of any crop'} for ${m.gives} · ${m.seconds}s each`, `<div class="ordbtns">${UI.buy('farmyard', '×10', {value: id + '|10', off: !can})}${UI.buy('farmyard', '×50', {value: id + '|50', off: !can})}</div>`); }).join('')}
      <p class="sockinfo"><small>Crops you keep back (set in a pen's window) are never used.</small></p></div>`);
  },
  act(v){ const [what, n] = v.split('|'); return what === 'barn' ? this.buyBarn() : what === 'mill' ? this.buyMill() : this.start(what, +n); },

  // ---- Drawing ----
  pics: {},
  pic(id, frame = 0){
    const key = id + frame; if(this.pics[key]) return this.pics[key];
    const [W, H] = id === 'barn' ? [44, 36] : [38, 46], c = Object.assign(document.createElement('canvas'), {width: W, height: H}), g = c.getContext('2d');
    const r = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    if(id === 'barn'){
      for(let y = 0; y < 14; y++){ const h = Math.min(20, 5 + (y < 7 ? y * 2 : 12 + (y - 7) / 2)), x = Math.round(22 - h); r('#000', x - 1, y, h * 2 + 2, 1); if(y) r(y % 3 ? '#6a4038' : '#8a5a4c', x, y, h * 2, 1); }
      r('#000', 3, 14, 38, 22); r('#b83a2c', 4, 14, 36, 21); for(let x = 8; x < 40; x += 5) r('#93281e', x, 14, 1, 21);
      r('#000', 13, 18, 18, 18); r('#f4eee0', 14, 19, 16, 17); r('#8a4a2a', 16, 21, 12, 15); for(let k = 0; k < 12; k++){ r('#f4eee0', 16 + k, 21 + k, 1, 2); r('#f4eee0', 27 - k, 21 + k, 1, 2); }
      r('#000', 18, 5, 8, 7); r('#ffe08a', 19, 6, 6, 5); r('#000', 21, 6, 1, 5);
    } else {
      for(let y = 12; y < 46; y++){ const h = 6 + Math.round((y - 12) / 7); r('#000', 18 - h, y, h * 2 + 2, 1); if(y < 45){ r('#e8dcc4', 19 - h, y, h * 2, 1); r('#c4b494', 19 + h - 3, y, 3, 1); } }
      for(let y = 5; y < 13; y++){ const h = y - 4; r('#000', 18 - h, y, h * 2 + 2, 1); if(y > 5) r('#a8482a', 19 - h, y, h * 2, 1); }
      r('#000', 15, 34, 8, 12); r('#7a4a28', 16, 35, 6, 11); r('#000', 16, 24, 6, 6); r('#8fd0ff', 17, 25, 4, 4);
      const spots = new Map(); for(let k = 0; k < 4; k++){ const a = frame / 6 * Math.PI / 2 + k * Math.PI / 2, dx = Math.cos(a), dy = Math.sin(a);
        for(let d = 1; d < 16; d += 0.5) for(let s = 0; s < (d > 4 ? 5 : 1); s += 0.5) spots.set(`${Math.round(19 + dx * d - dy * s)},${Math.round(15 + dy * d + dx * s)}`, s < 1 || d > 15 ? '#8a5a2a' : '#fff8e8'); }
      const each = f => { for(const [p, col] of spots) f(...p.split(',').map(Number), col); };
      each((x, y) => { r('#000', x - 1, y, 3, 1); r('#000', x, y - 1, 1, 3); }); each((x, y, col) => r(col, x, y, 1, 1)); r('#3a2a1a', 18, 14, 3, 3);
    }
    return this.pics[key] = c;
  },
  draw(a, add, labels, owned){
    const {ix, iy, iw, ih} = FARMING.penBox(a), D = this.mill(), frame = D?.what ? Math.floor(performance.now() / 110) % 6 : 1;
    if(!owned) return;
    add(ix + 24, iy + ih / 2 + 8, 0, this.pic('barn'), {alpha: this.barn() ? 1 : 0.35});
    add(ix + iw - 16, iy + ih / 2 + 8, 0, this.pic('mill', frame), {alpha: D ? 1 : 0.35});
    if(!this.barn() && !D) labels.push([ix + iw / 2, iy + ih - 2, 'Build a barn or mill']);
  },
};
