import {CFG, SPRITES} from './00-settings.js';
import {$, S, esc, fmt, gain, save} from './01-basics.js';
import {M, blockDrops, buzz, freshLine, goDown, paintLine} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {groundUnder, layout, snapPx} from './04-movement.js';
import {ENCOUNTER, LAYER} from './05-mine-helpers.js';
import {INVUI, renderInventory, screenBody} from './06-upgrades-inventory-shop.js';
import {SCREEN, WIN} from './07-windows.js';
import {clock, iconSize, itemOf, make, needsHtml} from './10-items-pictures.js';
import {SOCKET} from './12-sockets.js';
import {EXPED} from './12-workers-expeditions.js';
import {CREW} from './12a-crew.js';
import {HEALTH} from './12d-health-layers-goals-collection.js';
import {BONUS} from './12h-bonus.js';
import {CRAFTERS, OFFLINE, SKILLS} from './13-skills-offline.js';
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
  // A bomb from the Inventory (see CFG.bombItem): it drops in by the miner and goes off like one from a block,
  // blasting the line being dug and the one under it (or hurting a boss block). Not while going through a door
  // or in an encounter. Phones: the menu slides down so you see it.
  useItem(){
    if(!(S.inv.bomb > 0)) return;
    if(LAYER.busy || ENCOUNTER.active || OFFLINE.quiet) return BOSS.note('Not now', 'Use a bomb while digging');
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

// A crafting station (the Furnace, Cooking): recipes turn some of an input item into an output item over
// some time. Up to a few at once ("slots"); each can be set to repeat. o = {station, recipes, slots,
// key (where the running ones are saved in S), title, verb, activeWord}.
// Something finished at a station (Furnace, Anvil, Cooking, Crafting, Sawmill): a little window in the bottom
// left corner with just the item's picture and "+1", for a moment. More of the same while it shows: its
// number goes up; other things stack above it.
export const MADE = {
  shown: new Map(),    // item id -> {el, n, timer}
  add(item, station){
    if(OFFLINE.quiet) return;                                // (made while away: the Welcome back window lists it)
    const key = station + ':' + item.id, title = CFG.stations.find(s => s.id === station)?.name || '';
    let t = this.shown.get(key);
    if(!t){
      t = {n: 0, el: make('div', 'row mwin made', {title: `${title}: ${item.name}`, innerHTML: `<div class="madein"><img alt="${esc(item.name)}" src="${item.icon}"${iconSize(item, true)}><span></span></div>`}, $('madeBox'))};
      this.shown.set(key, t);
      WIN.grow(t.el, true, () => {}, WIN.popMs);
    } else t.el.animate([{transform: 'scale(1.15)'}, {transform: 'scale(1)'}], {duration: 200});
    t.n++;
    t.el.querySelector('.madein span').textContent = `+${t.n}`;
    clearTimeout(t.timer);
    t.timer = setTimeout(() => { this.shown.delete(key); WIN.unpop(t.el); }, 2500);
  },
  // The same little window with a title and lines of text (a level reached away from its play area).
  note(title, lines){
    if(OFFLINE.quiet) return;
    const el = make('div', 'row mwin made', {innerHTML: `<div class="mwin-title"><span>${esc(title)}</span></div><div class="madein madenote">${lines.map((l, i) => i ? `<small>${esc(l)}</small>` : `<span>${esc(l)}</span>`).join('')}</div>`}, $('madeBox'));
    WIN.grow(el, true, () => {}, WIN.popMs);
    setTimeout(() => WIN.unpop(el), 3000 + lines.length * 500);
  },
};

export function makeCrafter(o){
  return {
    ...o,
    recipe(id){ return o.recipes().find(b => b.id === id); },
    inputOf: recipe => recipe.input || recipe.ore,           // the furnace's recipes call it "ore"
    // Everything a recipe takes, as {item: how many} (most take one thing; Crafting can take several). Bars also
    // burn some coal (their "coal").
    // (Short of coal with charcoal to spare: one charcoal for every two coal instead.)
    needs(rec){
      const base = rec.inputs || {[this.inputOf(rec)]: rec.cost};
      if(!rec.coal) return base;
      const coal = (base.coal || 0) + rec.coal;
      if((S.inv.coal || 0) < coal && (S.inv.charcoal || 0) >= Math.ceil(rec.coal / 2)) return {...base, charcoal: Math.ceil(rec.coal / 2)};
      return {...base, coal};
    },
    // How many you could make with what you have.
    canMake(rec){ return Math.min(...Object.entries(this.needs(rec)).map(([id, n]) => Math.floor((S.inv[id] || 0) / n))); },
    use(rec){ for(const [id, n] of Object.entries(this.needs(rec))) S.inv[id] -= n; },
    running(){ return Array.isArray(S[o.key]) ? S[o.key] : (S[o.key] = []); },   // (a broken save: starts empty)

    // The clock this station's times are on: real time, or (with fuel, i.e. Cooking) its own clock that
    // only moves on while the fire burns.
    now(){ return o.fuel ? S.cookClock : Date.now(); },
    // Who runs it (see CREW): a station needs a Worker to work at all.
    operator(){ return CREW.operator(o.station); },
    // How long one takes: the recipe's seconds, faster with Workers proficient in the station's skill and with
    // the speed of the Worker running it.
    ms(rec){ return Math.round(rec.seconds * 1000 / (1 + CREW.speed(this.operator()) + (o.station === 'furnace' ? BONUS.of('bars') / 100 : 0))); },   // (o.prof: a station with its own proficiency, like the Sawmill)
    // Nobody running it: everything waits (the time passing is added to every job, so none of it counts; the
    // fire doesn't burn either). Kept in the save (S.opIdle), so time away with nobody there doesn't count.
    hold(){
      const real = Date.now(), idle = S.opIdle ||= {}, gap = real - (idle[o.station] ?? real);
      if(gap > 0 && !o.fuel) for(const j of this.running()){ j.start += gap; j.end += gap; }
      if(o.fuel) S.cookLast = real;
      idle[o.station] = real;
    },
    // Move Cooking's clock on by the real time since last time, as far as the fire lasts (it only burns
    // while something is cooking).
    burn(realNow){
      const seconds = Math.max(0, (realNow - (S.cookLast || realNow)) / 1000);
      S.cookLast = realNow;
      const jobs = this.running().filter(j => !j.waiting);    // (a repeat waiting for fish doesn't burn the fire)
      if(!jobs.length) return;
      // Burn no longer than the cooking needs (unless something repeats; then it keeps going).
      const needed = jobs.some(j => j.repeat) ? Infinity : Math.max(...jobs.map(j => j.end - S.cookClock)) / 1000;
      const lit = Math.max(0, Math.min(seconds, S.cookFuel, needed));
      S.cookFuel -= lit;
      S.cookClock += lit * 1000;
    },
    // Put up to n fuel items on the fire.
    addFuel(n){
      const F = o.fuel(), k = Math.min(n, S.inv[F.item] || 0);
      if(k <= 0) return;
      this.burn(Date.now());
      S.inv[F.item] -= k;
      S.cookFuel += k * F.secondsEach;
      renderInventory(); save(); this.render();
    },

    // Start one, if there's a free slot and enough of the input.
    start(id){
      const rec = this.recipe(id);
      if(!this.operator()){ BOSS.note('Needs a worker', ''); return; }
      if(!rec || this.running().length >= o.slots() || this.canMake(rec) < 1) return;
      this.use(rec);
      if(o.fuel) this.burn(Date.now());
      const now = this.now();
      this.running().push({id, start: now, end: now + this.ms(rec), repeat: false});
      renderInventory(); save(); this.render();
    },

    toggleRepeat(i){
      const job = this.running()[i];
      if(!job) return;
      job.repeat = !job.repeat;
      if(!job.repeat && job.waiting && !(job.more > 0)) S[o.key] = this.running().filter(j => j !== job);   // waiting and no longer repeating: gone
      save(); this.render();
    },

    // Finish every one whose time is up (several in a row for repeats, e.g. after being away).
    update(now){
      const op = this.operator();
      if(!op || HEALTH.injured(op.area, op.i)) return this.hold();   // (nobody, or they're injured and resting)
      if(S.opIdle) delete S.opIdle[o.station];
      if(o.fuel){ this.burn(now); now = S.cookClock; }       // Cooking: only as far as the fire lasted
      let changed = false;
      for(const job of this.running()){
        const rec = this.recipe(job.id);
        if(!rec){ job.done = true; continue; }
        // A repeat that ran out of things to use waits in its slot; once there's enough again it starts over.
        if(job.waiting && this.canMake(rec) >= 1){
          this.use(rec);
          if(!job.repeat && job.more > 0) job.more--;
          job.waiting = false; job.start = now; job.end = now + this.ms(rec);
          changed = true;
        }
        while(!job.done && !job.waiting && now >= job.end){
          gain(rec.gives || rec.id);                         // the result goes to the inventory (gives: a recipe that makes something else, e.g. charcoal)
          MADE.add(rec, o.station);                          // (and a little "+1" window says so)
          SKILLS.add(o.skill, rec.xp);                         // and its xp to the station's skill
          changed = true;
          const again = job.repeat || job.more > 0;          // (repeat, or more of them still to make: see "Make more")
          if(again && this.canMake(rec) >= 1){
            this.use(rec);                                   // start the next one where this one ended
            if(!job.repeat) job.more--;
            job.start = job.end;
            job.end = job.start + this.ms(rec);
          } else job.done = true;                            // done (or nothing left to make more with: the repeat is cancelled), the slot is free
        }
      }
      if(changed){
        S[o.key] = this.running().filter(j => !j.done);
        renderInventory(); save();
      }
    },

    // The station's screen: its skill, then the slots as squares in a row (what's being made, with a small
    // progress bar under each), the picked recipe (if any) and the Recipes button. Cooking has one more square,
    // above the middle one, for the fire: tap it to put a log on. Tap a slot: a little window opens under it
    // (SLOTPOP): what to make (empty), or what it's making with Repeat (busy; a yellow outline while it repeats).
    html(){
      const slots = [...Array(o.slots()).keys()].map(i => `
        <div class="cslotwrap"><button class="cslot" id="${o.station}-slot-${i}" data-cslot="${o.station}:${i}" aria-label="Slot ${i + 1}" style="background-image:url(${SPRITES.equipButton})"><img alt="" hidden></button>
        <div class="cbar"><i></i></div></div>`).join('');
      const fuelItem = o.fuel && itemOf(o.fuel().item);
      const fire = o.fuel ? `
        <div class="cfire"><div class="cslotwrap"><button class="cslot" data-fuel="${o.station}:1" aria-label="Add a ${esc(fuelItem.name.toLowerCase())}" style="background-image:url(${SPRITES.equipButton})">
          <img alt="" src="${fuelItem.icon}"${iconSize(fuelItem)}></button>
        <div class="cbar fire"><i id="${o.station}-firebar"></i></div><small id="${o.station}-fire"></small></div></div>` : '';
      const rec = this.selected && this.recipe(this.selected);
      const picked = rec ? `
        <div class="recipe">
          <img alt="" src="${rec.icon}"${iconSize(rec)}>
          <div class="rtext"><b>${esc(rec.name)}</b><small>${clock(this.ms(rec) / 1000)}</small></div>
          <button class="buy" data-craft="${o.station}:${rec.id}"><span>${esc(o.verb)}</span><small></small></button>
        </div>` : '';
      const tabs = o.station === 'anvil' && SOCKET.open() ? SOCKET.tabs() : '';   // (the Anvil: Forge / Socket)
      if(tabs && SOCKET.tab === 'socket') return `<div class="furnace">${tabs}${SOCKET.html()}</div>`;
      return `<div class="furnace">${tabs}<div class="skillline" id="${o.station}-skill">${SKILLS.html(o.skill)}</div>
        ${fire}<div class="cslots">${slots}</div>${this.operatorHtml()}
        ${picked}<button class="buy wide" data-recipes="${o.station}"><span>Recipes</span></button></div>`;
    },

    // The button under the middle slot: who runs it (their picture, name and what they add), or a call for one.
    operatorHtml(){
      const who = this.operator(), sp = Math.round(CREW.speed(who) * 100);
      return `<button class="buy opbtn${who ? '' : ' need'}" data-oppick="${o.station}">${who ? `${EXPED.icon(who.i, who.area)}<span>${esc(who.area === 'mine' ? EXPED.label(who.i) : EXPED.name(who.area, who.i))}</span>${sp ? `<small>+${sp}%</small>` : ''}` : '<span>Pick a worker</span>'}</button>
        ${who ? '' : '<p class="sockinfo">Needs a worker to run</p>'}`;
    },

    // A recipe picked in the Recipes list: it shows in the station's screen, ready to start.
    pick(id){
      this.selected = id;
      INVUI.for = null; INVUI.pick = null; renderInventory();
      if(SHEET.phone.matches) SHEET.setOpen(false);          // (slide the menu down so the screen shows)
      if(SCREEN.current !== o.station) SCREEN.open(o.station);
      screenBody().innerHTML = this.html(); this.render();
    },

    // Update the screen (10 times a second while it's open): progress, time left, buttons.
    render(){
      if(SCREEN.current !== o.station) return;
      const skillHtml = SKILLS.html(o.skill), skillEl = $(o.station + '-skill');
      if(skillEl && skillEl.innerHTML !== skillHtml) skillEl.innerHTML = skillHtml;   // its level and xp bar
      const now = this.now(), jobs = this.running(), cold = o.fuel && S.cookFuel <= 0;
      if(o.fuel){                                            // the fire: how long it lasts (its bar: up to 10 logs' worth)
        const F = o.fuel(), have = S.inv[F.item] || 0;
        $(o.station + '-fire').textContent = S.cookFuel > 0 ? clock(S.cookFuel) : 'out';
        $(o.station + '-firebar').style.width = Math.min(100, S.cookFuel / (F.secondsEach * 10) * 100) + '%';
        const button = document.querySelector(`[data-fuel^="${o.station}:"]`);
        if(button){ button.disabled = have < 1; button.classList.toggle('lit', S.cookFuel > 0); }
      }
      for(let i = 0; i < o.slots(); i++){
        const el = $(o.station + '-slot-' + i), job = jobs[i], rec = job && this.recipe(job.id);
        if(!el) continue;
        const img = el.querySelector('img'), bar = el.parentElement.querySelector('.cbar');
        img.hidden = !rec; bar.classList.toggle('off', !rec);
        el.classList.toggle('repeat', !!job?.repeat);
        el.classList.toggle('waiting', !!job?.waiting || (!!rec && cold));
        if(!rec) continue;
        if(img.getAttribute('src') !== rec.icon){
          img.src = rec.icon;
          img.style.width = `calc(${rec.iconW || 11}*var(--sp))`;    // (each picture at its own size)
          img.style.height = `calc(${rec.iconH || 12}*var(--sp))`;
        }
        bar.firstElementChild.style.width = job.waiting ? '0%' : Math.min(100, (now - job.start) / (job.end - job.start) * 100) + '%';
        el.title = rec.name + (job.waiting ? ' (waiting for more)' : cold ? ' (needs fire)' : ' · ' + clock((job.end - now) / 1000) + ' left');
      }
      if(SLOTPOP.station === o.station) SLOTPOP.live();
      const full = jobs.length >= o.slots();
      for(const button of document.querySelectorAll(`[data-craft^="${o.station}:"]`)){
        const rec = this.recipe(button.dataset.craft.split(':')[1]), can = this.canMake(rec);
        // One input: "have/needed" (e.g. 250/100); several: how many you could make (e.g. "×2").
        button.lastChild.textContent = full ? 'slots full' : Object.keys(this.needs(rec)).length > 1 ? '×' + fmt(can) : fmt(S.inv[this.inputOf(rec)] || 0) + '/' + rec.cost;
        button.disabled = full || can < 1;
      }
    },
  };
}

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
  close(){ WIN.unpop(this.el); this.el = null; this.station = null; this.slot = -1; },
  // Any list in the same little window (e.g. the Socket tab's choices): title and html.
  custom(anchor, title, html){
    this.close();
    this.anchor = anchor; this.slot = -2;
    this.el = WIN.pop('', `<div class="mwin-title"><span>${esc(title)}</span></div>${html}`);
    this.place();
  },
  fill(){
    if(!this.el) return;
    const crafter = CRAFTERS[this.station], job = this.slot >= 0 && crafter.running()[this.slot], rec = job && crafter.recipe(job.id);
    if(rec){
      this.el.innerHTML = `<div class="mwin-title"><span>${esc(rec.name)}</span></div>
        <div class="recipe"><img alt="" src="${rec.icon}"${iconSize(rec)}><div class="rtext"><div class="sbar"><i id="popbar"></i></div><small id="poptime"></small></div></div>
        <button class="buy wide" data-poprepeat="${this.station}:${this.slot}"><span>Repeat: ${job.repeat ? 'on' : 'off'}</span></button>
        <label class="popmore">Make more <input id="popmore" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="5" placeholder="0" value="${job.more > 0 ? job.more : ''}"></label>`;   // (phones: the number keypad)
    } else {
      const list = [...crafter.recipes()].sort((a, b) => (crafter.canMake(b) > 0) - (crafter.canMake(a) > 0));
      const attr = this.slot < 0 ? 'data-poppick' : 'data-popstart';   // (the Recipes button: pick it; a slot: start it there)
      this.el.innerHTML = `<div class="mwin-title"><span>${esc(this.slot < 0 ? 'Recipes' : crafter.verb)}</span></div><div class="poplist popin">${list.map(r => `
        <button class="poprow" ${attr}="${this.station}:${r.id}"${crafter.canMake(r) > 0 ? '' : ' disabled'}>
          <img alt="" src="${r.icon}"${iconSize(r)}><span class="rtext"><b>${esc(r.name)}</b><small class="needs">${needsHtml(crafter, r)}<span class="needplus">·</span>${clock(crafter.ms(r) / 1000)}</small></span>
        </button>`).join('')}</div>`;
    }
    this.place();
    this.live();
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
    if(this.slot < 0 || !this.station) return;               // (the Recipes list or a custom one: nothing changes by itself)
    const crafter = CRAFTERS[this.station], job = crafter.running()[this.slot];
    const bar = this.el.querySelector('#popbar');
    if(!!job !== !!bar) return this.fill();                  // (it finished, or started: show the other kind)
    if(!job) return;
    const now = crafter.now(), cold = crafter.fuel && S.cookFuel <= 0;
    bar.style.width = job.waiting ? '0%' : Math.min(100, (now - job.start) / (job.end - job.start) * 100) + '%';
    $('poptime').textContent = (job.waiting ? 'waiting for more' : cold ? 'needs fire' : clock((job.end - now) / 1000) + ' left')
      + (!job.repeat && job.more > 0 ? ` · ${fmt(job.more)} more` : '');
  },
};

// "Make more" in a busy slot's little window: how many more of the same to make after this one (numbers only).
document.addEventListener('input', e => {
  if(e.target.id !== 'popmore' || !SLOTPOP.station) return;
  e.target.value = e.target.value.replace(/[^0-9]/g, '');   // (only numbers)
  const job = CRAFTERS[SLOTPOP.station].running()[SLOTPOP.slot];
  if(job){ job.more = Math.min(99999, parseInt(e.target.value, 10) || 0); save(); SLOTPOP.live(); }
});
document.addEventListener('keydown', e => { if(e.target.id === 'popmore' && e.key === 'Enter') e.target.blur(); });
