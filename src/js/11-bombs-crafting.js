import {CFG} from './00-settings.js';
import {$, S, esc, fmt, save} from './01-basics.js';
import {M, blockDrops, buzz, freshLine, goDown, paintLine} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {groundUnder, layout, snapPx} from './04-movement.js';
import {ENCOUNTER, LAYER} from './05-mine-helpers.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {WIN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {clock, iconSize, make, needsHtml} from './10-items-pictures.js';
import {CRAFTERS, OFFLINE} from './13-skills-offline.js';
import {MSG} from './13a-messages.js';
import {SHEET, render} from './14-ui-loop.js';
export const BOMBS = {
  list: [],            // live bombs: {r, c, el, y, vy, ground, t, phase, frame}
  blasts: [],          // blocks waiting for the blast wave to reach them: {r, c, at}
  blasting: false,     // true while a blast breaks blocks (so they don't drop more bombs)

  roll(r, c){
    if(this.blasting || Math.random() >= CFG.bomb.chance) return;
    if(OFFLINE.quiet) return this.explode(r, c, true);       // catching up offline: it just goes off
    this.spawn(r, c, M.rows.get(r)?.[c]);
  },
  // A bomb from the Inventory (see CFG.drops): it drops in by the miner and goes off like one from a block,
  // blasting the line being dug and the one under it (or hurting a boss block). Not while going through a door
  // or in an encounter. Phones: the menu slides down so you see it.
  useItem(){
    if(!(S.inv.bomb > 0)) return;
    if(LAYER.busy || ENCOUNTER.active || OFFLINE.quiet) return MSG.tip('Not now', 'Use a bomb while digging');
    const r = S.depth - 1, c = S.col, row = M.rows.get(S.depth) || [], k = row[c] ? c : row.findIndex(Boolean), below = row[k];
    if(!below) return;
    S.inv.bomb--; renderInventory(); save();
    if(SHEET.phone.matches) SHEET.setOpen(false);
    const top = parseFloat(below.style.top) - M.cell;      // (where a block on the line above would be)
    this.spawn(r, c, {style: {left: parseFloat(below.style.left) + (c - k) * M.cell + 'px', top: top + 'px'}});
    buzz?.(20, 'tap');
  },
  // A bomb on screen, falling in from block (r, c) (block: the block's element, or anything with its left and top).
  spawn(r, c, block){
    const px = M.px;
    const el = make('div', 'bomb');
    el.style.backgroundImage = `url(${CFG.bomb.frames[0]})`;   // the normal picture underneath...
    el.style.width = 12 * px + 'px'; el.style.height = 12 * px + 'px';
    el.appendChild(document.createElement('i'));             // ...and the pulse frames on top of it (see .bomb i)
    const x = block ? parseFloat(block.style.left) + 10 * px : 0, top = block ? parseFloat(block.style.top) : 0;
    el.style.left = x + 'px';
    M.world.appendChild(el);
    const ground = top + (32 - 12) * px;                     // resting on the block below the broken one
    this.list.push({r, c, el, x, y: top + 10 * px, vy: -Math.sqrt(2 * CFG.bomb.gravity * CFG.bomb.hop) * px, ground, t: 0,
                    phase: 0, frame: 0, landed: false});   // (phase: how far along its pulse it is, in frames)
  },

  // The blast: the two lines under row r, nearest blocks first (counting outwards from column c).
  explode(r, c, now){
    if(BOSS.active()) BOSS.damage(CFG.boss.bombDamage);      // a bomb during a boss fight hurts the boss
    const cells = [];
    for(const row of [r + 1, r + 2]) for(let col = 0; col < CFG.cols; col++)
      cells.push({r: row, c: col, at: (Math.abs(col - c) + (row - r - 1)) * CFG.bomb.waveStep});
    if(now){ cells.forEach(cell => this.clear(cell.r, cell.c)); return; }
    for(const cell of cells) this.blasts.push(cell);
  },

  // Blow up one block (if it's still there), with its drops.
  clear(r, c){
    if(ENCOUNTER.active || ((BOSS.active() || LAYER.busy) && r <= S.depth + 2)) return;   // (nor anything in an encounter)   // (nor the boss line and the two rows the boss is on)
    if(r < S.depth) return;
    let line;
    if(r === S.depth) line = S.line || (S.line = freshLine(r));
    else if(r === S.depth + 1) line = S.below || (S.below = freshLine(r));
    else line = S.deeper[r] || (S.deeper[r] = freshLine(r));
    if(!(line[c] > 0)) return;
    const depth = S.depth;                                   // (to see if a crack below already took the game down a line)
    line[c] = 0;
    const el = OFFLINE.quiet ? null : M.rows.get(r)?.[c];
    this.blasting = true;
    blockDrops(r, c, 0, el);
    this.blasting = false;
    if(!OFFLINE.quiet){
      if(el){                                                // a quick flash where it was
        const flash = make('div', 'blast', {style: {left: el.style.left, top: el.style.top, width: M.cell + 'px', height: M.cell + 'px'}}, M.world);
        setTimeout(() => flash.remove(), 400);
      }
      paintLine(r); paintLine(r + 1);
    }
    // (the line it was on is empty: go down. Unless a crack from this block already did: the crystal layer.)
    if(r === S.depth && S.depth === depth && S.line && S.line.every(h => h <= 0)) goDown();
  },

  // A block on the line being dug with nothing left under it (the blast took the block below) would
  // hang in the air, with the miner and Workers standing on it. So it crumbles too (with its drops).
  // Checked every frame (in step) and every second while catching up offline: never in the middle of a hit.
  dropFloating(){
    if(!S.line || !S.below || BOSS.active()) return;         // (a boss block never crumbles: it has to be beaten)
    for(let c = 0; c < CFG.cols; c++)
      if(S.line && S.below && S.line[c] > 0 && !(S.below[c] > 0)) this.clear(S.depth, c);
  },

  step(dt){
    this.dropFloating();                                     // (also catches it after going down a line, or in an old save)
    for(const b of this.list){
      b.t += dt;
      // Gravity: it falls onto whatever is under it now (if the block below breaks, it drops down), and
      // each time it lands from a fall it does a small bounce (bounce = share of its speed it keeps).
      const B = CFG.bomb, px = M.px;
      b.ground = groundUnder(b.x, 12 * px) - 12 * px;
      b.vy += B.gravity * px * dt;
      b.y += b.vy * dt;
      if(b.y >= b.ground){
        b.y = b.ground;
        if(b.vy > B.minBounce * px){ b.vy = -b.vy * B.bounce; }   // a small bounce...
        else b.vy = 0;                                       // ...or it's resting
        b.landed = true;
      }
      b.el.style.top = snapPx(b.y) + 'px';
      // Once it has landed: the pulse, faster and faster the closer it gets to going off.
      if(b.landed){
        b.phase += dt * B.pulseStart * (B.pulseEnd / B.pulseStart) ** Math.min(1, b.t / B.fuse);
        // Where in one pulse it is: the frames (1 step each), then the fade, then the rest.
        const pulse = B.frames.length - 1, at = b.phase % (pulse + B.pulseFade + B.pulseRest), top = b.el.firstChild;
        const frame = at < pulse ? 1 + Math.floor(at) : pulse;            // (the fade starts from the last frame)
        const opacity = at < pulse ? 1 : Math.max(0, 1 - (at - pulse) / B.pulseFade);
        if(frame !== b.frame){ b.frame = frame; top.style.backgroundImage = `url(${B.frames[frame]})`; }
        top.style.opacity = opacity;
      }
      if(b.t >= CFG.bomb.fuse){
        // The blast starts under where it lies now (it may have dropped down since it appeared).
        const below = Math.floor((b.ground + 12 * M.px + 1) / M.cell) - 1;   // the row it sits on
        const col = Math.min(CFG.cols - 1, Math.max(0, Math.floor((b.x + 6 * M.px - 6) / M.cell)));
        b.el.remove(); b.done = true; this.explode(below - 1, col);
      }
    }
    this.list = this.list.filter(b => !b.done);
    if(this.blasts.length){
      for(const cell of this.blasts) cell.at -= dt;
      const due = this.blasts.filter(cell => cell.at <= 0);
      this.blasts = this.blasts.filter(cell => cell.at > 0);
      for(const cell of due) this.clear(cell.r, cell.c);
      if(due.length){ layout(); render(); }
    }
  },
};

// A station slot's little window: it opens just under the slot that was tapped (over the station's window).
// An empty slot: everything the station makes (what you can make now first, the rest greyed out); tap one to
// start it in that slot. A busy slot: what it's making, its progress and time left, and Repeat on/off.
export const SLOTPOP = {
  el: null, station: null, slot: -1, anchor: null,
  toggle(station, slot, anchor){
    if(this.el && this.station === station && this.slot === slot) return this.close();
    this.close();
    this.station = station; this.slot = slot; this.anchor = anchor;
    this.el = WIN.pop('', '');
    this.fill();
  },
  close(){
    // ("Make more" emptied on a job that was waiting for ingredients: nothing left to wait for.)
    const c = CRAFTERS[this.station], job = this.slot >= 0 && c?.at(this.slot);
    if(job?.waiting && !c.goesOn(job)){ c.remove(job); save(); }
    WIN.unpop(this.el); this.el = null; this.station = null; this.slot = -1;
  },
  // Any list in the same little window (e.g. the Socket tab's choices): title and html.
  custom(anchor, title, html){
    this.close();
    this.anchor = anchor; this.slot = -2;
    this.el = WIN.pop('', `<div class="mwin-title"><span>${esc(title)}</span></div>${html}`);
    this.place();
  },
  fill(){
    if(!this.el) return;
    const crafter = CRAFTERS[this.station], job = this.slot >= 0 && crafter.at(this.slot), rec = job && crafter.recipe(job.id);
    if(rec){
      this.el.innerHTML = `<div class="mwin-title"><span>${esc(rec.name)}</span></div>
        <div class="poplist popin"><div class="recipe"><img alt="" src="${rec.icon}"${iconSize(rec)}><div class="rtext"><div class="sbar"><i id="popbar"></i></div><small id="poptime"></small></div></div>
        ${UI.buy('poprepeat', `Repeat: ${job.repeat ? 'on' : 'off'}`, {value: `${this.station}:${this.slot}`, wide: true})}
        <label class="popmore">Make more <input id="popmore" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="5" placeholder="0" value="${job.more > 0 ? job.more : ''}"></label>
        ${UI.buy('popcancel', 'Cancel', {value: `${this.station}:${this.slot}`, wide: true, note: 'ingredients come back'})}</div>`;   // (phones: the number keypad)
    } else {
      const list = [...crafter.recipes()].sort((a, b) => (crafter.canMake(b) > 0) - (crafter.canMake(a) > 0));
      const attr = this.slot < 0 ? 'data-poppick' : 'data-popstart';   // (the Recipes button: pick it; a slot: start it there)
      this.el.innerHTML = `<div class="mwin-title"><span>${esc(this.slot < 0 ? 'Recipes' : crafter.verb)}</span></div><div class="poplist popin">${list.map(r => `
        <button class="poprow" ${attr}="${this.station}:${r.id}"${crafter.canMake(r) > 0 ? '' : ' disabled'}>
          <img alt="" src="${r.icon}"${iconSize(r)}><span class="rtext"><b>${esc(r.name)}</b><small class="needs">${needsHtml(crafter, r)}<span class="needplus">·</span>${clock(crafter.ms(r) / 1000)}</small></span>
        </button>`).join('')}</div>`;
    }
    this.live();                                             // (its texts first: they count for its size)
    this.place();
  },
  // Just under the slot (or button), kept on screen; above it if there's little room below. No taller than the
  // room there (a long list scrolls inside, with no bar). As wide as its contents need.
  // Where it goes: as wide as its contents need (up to the screen), below or above what was tapped, wherever
  // it fits best. Too tall for either side: it may use the whole screen height (its list scrolls inside), and it
  // is always kept fully on screen, 8 pixels from every edge.
  place(){
    const W = innerWidth, H = innerHeight, edge = 8, a = this.anchor.getBoundingClientRect(), gap = 14 * M.px, el = this.el, inner = el.querySelector('.popin');
    Object.assign(el.style, {left: '0', top: '0', width: 'max-content', maxWidth: W - 2 * edge + 'px'});
    if(inner) inner.style.maxHeight = ''; else Object.assign(el.style, {maxHeight: innerHeight - 16 + 'px', overflowY: 'auto'});   // (no list to shrink: the whole window scrolls)
    const width = Math.min(W - 2 * edge, Math.max(el.offsetWidth, 180));
    el.style.width = width + 'px';
    el.style.left = Math.max(edge, Math.min(W - width - edge, a.left + a.width / 2 - width / 2)) + 'px';
    const below = H - a.bottom - gap - edge, above = a.top - gap - edge, full = H - 2 * edge;
    let h = el.offsetHeight;
    const side = h <= below ? 'below' : h <= above ? 'above' : 'screen';
    if(inner){                                               // (only the list shrinks: title and buttons stay)
      const room = side === 'below' ? below : side === 'above' ? above : full;
      inner.style.maxHeight = Math.max(60, inner.offsetHeight - Math.max(0, h - room)) + 'px';
      h = el.offsetHeight;
    }
    const top = side === 'below' ? a.bottom + gap : side === 'above' ? a.top - gap - h : (H - h) / 2;
    el.style.top = Math.max(edge, Math.min(H - h - edge, top)) + 'px';
  },
  // The busy slot's bar and time left (with the station's window, 10 times a second).
  live(){
    if(!this.el) return;
    if(!this.station) return;                                // (a custom one: nothing changes by itself)
    const crafter = CRAFTERS[this.station];
    for(const row of this.el.querySelectorAll('[data-popstart], [data-poppick]'))   // (a list of recipes: what can be made now)
      row.disabled = crafter.canMake(crafter.recipe((row.dataset.popstart || row.dataset.poppick).split(':')[1])) < 1;
    if(this.slot < 0) return;
    const job = crafter.at(this.slot);
    const bar = this.el.querySelector('#popbar');
    if(!!job !== !!bar) return this.fill();                  // (it finished, or started: show the other kind)
    if(!job) return;
    const now = crafter.now(), cold = crafter.fuel && S.cookFuel <= 0;
    bar.style.width = job.waiting ? '0%' : Math.min(100, (now - job.start) / (job.end - job.start) * 100) + '%';
    $('poptime').textContent = (job.waiting ? 'needs ' + (crafter.shortText(crafter.recipe(job.id)) || 'more') : cold ? 'needs fire' : clock((job.end - now) / 1000) + ' left')
      + (!job.repeat && job.more > 0 ? ` · ${fmt(job.more)} more` : '');
  },
};

// "Make more" in a busy slot's little window: how many more of the same to make after this one (numbers only).
document.addEventListener('input', e => {
  if(e.target.id !== 'popmore' || !SLOTPOP.station) return;
  e.target.value = e.target.value.replace(/[^0-9]/g, '');   // (only numbers)
  const job = CRAFTERS[SLOTPOP.station].at(SLOTPOP.slot);
  if(job){ job.more = Math.min(99999, parseInt(e.target.value, 10) || 0); save(); SLOTPOP.live(); }
});
document.addEventListener('keydown', e => { if(e.target.id === 'popmore' && e.key === 'Enter') e.target.blur(); });
