import {CFG, SPRITES} from './00-settings.js';
import {$, areaKey, esc, fmt} from './01-basics.js';
import {M, buzz} from './02-mine.js';
import {iconSize, itemOf, make} from './10-items-pictures.js';
import {OFFLINE, areaSkill} from './13-skills-offline.js';
// ===== MESSAGES OVER THE PLAY AREA (see CFG.messages) =====
// Everything that pops up to tell you something goes through here, in a dark box so it reads over any scene. It moves
// as it comes and as it goes, and stands still in between. Four kinds:
//   band   a big moment (a new layer, a depth milestone, a boss beaten: see win): full width, a large name and a line or two
//   plate  a level up of the skill you're looking at: the number rolls over, what it unlocks is listed under it, then it
//          flies into the level counter (which shows the new level only then: see holds; no counter in sight: it just goes)
//   card   everything else (BOSS.note, levels of other skills): a title and a line
//   tip    a small notice ("No cooked food", "The party is full"): a quiet strip low on the screen (see tip)
// Bands and plates take turns; cards never wait: they stack under them (as slim rows while a big one is up), at most
// CFG.messages.cards of them, and the same title again just stays longer. Taps go straight through.
// They all sit in one slot (#msgs), in a free spot of whatever is on screen (place); the tip has its own (#msgTip).
export const MSG = {
  el: null,            // the slot
  big: null,           // the band or plate on screen: {kind, el, at, stay, timer, skill...}
  queue: [],           // bands and plates waiting their turn
  cards: [],           // the cards on screen: {el, title, timer}
  tipSlot: null, tipOn: null,   // the tip's own slot, and the tip on screen: {el, timer}
  slot(){ return this.el ||= make('div', 'msgs', {id: 'msgs'}, document.querySelector('.stage')); },
  letters: text => text.split(' ').map(w => `<span class="mword">${[...w].map(ch => `<i>${esc(ch)}</i>`).join('')}</span>`).join(' '),
  pic: (it, small) => it?.icon ? `<img alt="" src="${it.icon}"${iconSize(it, small)}>` : '',

  // An item's picture at twice the size (as big as the plate's letters, which are twice the size too).
  big2: it => it?.icon ? `<img alt="" src="${it.icon}" style="width:calc(${2 * (it.iconW || 11)}*var(--sp));height:calc(${2 * (it.iconH || 12)}*var(--sp))">` : '',
  // The window that's open over the play area, if any (its place on screen).
  window: () => [...document.querySelectorAll('.screen:not([hidden]) > .mwin:not(.slotpop)')].map(w => w.getBoundingClientRect()).find(r => r.height),

  // ---- Cards ----
  // lines: a line of text, or several. icon: an item (or {icon, iconW, iconH}) to show in front.
  card(title, lines = '', icon = null){
    if(OFFLINE.quiet || !title) return;
    const C = CFG.messages, text = [].concat(lines).filter(Boolean), stay = C.card + C.perLetter * (title + text.join('')).length;
    let c = this.cards.find(x => x.title === title);
    if(!c){
      c = {title, el: make('div', 'msg mcard', {}, this.slot())}; c.el.setAttribute('role', 'status');
      this.cards.push(c);
      while(this.cards.length > (this.window() ? C.cardsInWindow : C.cards)) this.drop(this.cards[0]);
    }
    c.el.innerHTML = `${this.pic(icon, true)}<div><b>${esc(title)}</b>${text.map(t => ` <span>${esc(t)}</span>`).join('')}</div>`;
    clearTimeout(c.timer); c.timer = setTimeout(() => this.drop(c), stay * 1000);
    this.place();
  },
  drop(c){
    clearTimeout(c.timer); this.cards = this.cards.filter(x => x !== c);
    c.el.classList.add('go'); setTimeout(() => c.el.remove(), 160);
  },

  // ---- Tips ----
  // Why something can't be done, or a small thing that happened. A new one takes the place of the last, and it never
  // waits. icon: an item's id, for a picture in front; good: green instead of orange at its edge (it worked).
  tip(title, line = '', {icon = null, good = false} = {}){
    if(OFFLINE.quiet || !title) return;
    const C = CFG.messages, slot = this.tipSlot ||= make('div', 'msgs', {id: 'msgTip'}, document.querySelector('.stage'));
    if(this.tipOn) this.dropTip(true);
    const t = this.tipOn = {el: make('div', `msg mtip${good ? ' good' : ''}`, {}, slot)};
    t.el.setAttribute('role', 'status');
    t.el.innerHTML = `${this.pic(icon && itemOf(icon), true)}<div><b>${esc(title)}</b>${line ? `<span>${esc(line)}</span>` : ''}</div>`;
    t.timer = setTimeout(() => this.dropTip(), (C.tip + C.perLetter * (title + line).length) * 1000);
    this.place();
  },
  dropTip(now){
    const t = this.tipOn; clearTimeout(t.timer); this.tipOn = null;
    if(now) return t.el.remove();
    t.el.classList.add('go'); setTimeout(() => t.el.remove(), 160);
  },
  // Its place: at the bottom of the play area, above the buttons there (or over them, if they go halfway up). The top of it.
  placeTip(stage, win){
    const px = M.px, h = this.tipOn.el.offsetHeight, w = this.tipOn.el.offsetWidth, gap = 3 * px, low = stage.height - 14 * px - gap - h;
    const left = stage.left + (stage.width - w) / 2, full = win && win.bottom - stage.top > low;
    const inWay = win && !full ? [] : [...document.querySelectorAll(win ? '#screen button' : '.stage button:not(#tap)')].map(b => b.getBoundingClientRect())
      .filter(r => r.height && r.left < left + w && r.right > left).map(r => [r.top - stage.top, r.bottom - stage.top]).sort((a, b) => b[1] - a[1]);
    let top = low;
    for(const [a, b] of inWay) if(b > top - gap && a < top + h + gap) top = a - gap - h;
    if(top < stage.height / 2) top = low;
    this.tipSlot.style.top = Math.round(top / px) * px + 'px';
    return top;
  },

  // ---- Bands ----
  // small: the line over the name; lines: [{text, icon}] (html: ready-made instead of text); look: its colours (a class: see .mband in the CSS).
  band(small, name, lines, look = ''){ if(!OFFLINE.quiet) this.add({kind: 'band', small, name, lines, look, stay: CFG.messages.band}); },

  // A victory (a boss beaten, a raid won, a collection finished): a gold band with sparks. loot: {item id: how many}
  // ("gold" too), shown as pictures; lines: what else it brings. here: false when you're not looking at it: just a card.
  win(small, name, loot, lines = [], here = true){
    if(OFFLINE.quiet) return;
    lines = [].concat(lines).filter(Boolean);
    if(!here) return this.card(`${small}: ${name}`, lines);
    this.add({kind: 'band', small, name, lines: [...this.loot(loot), ...lines.map(text => ({text}))], look: 'win', stay: CFG.messages.band + CFG.messages.perLine * lines.length});
  },
  // The line of pictures for some loot (none for no loot). They pop up one after another.
  loot(map){
    const all = Object.entries(map || {}).map(([id, n]) => [itemOf(id), Math.round(n), id]).filter(([it, n, id]) => n > 0 && (id === 'gold' || it)), C = CFG.messages.loot;
    if(!all.length) return [];
    const chip = (html, k) => `<span class="mchip" style="--k:${k}">${html}</span>`;
    return [{html: `<span class="mloot">${all.slice(0, C).map(([it, n, id], k) => chip(id === 'gold' ? `${fmt(n)} gold` : `${this.pic(it, true)}${fmt(n)}`, k)).join('')}${all.length > C ? chip(`and ${all.length - C} more`, C) : ''}</span>`}];
  },

  // ---- Plates ----
  // Skill id went up a level; unlocks: [{name, icon}]. More levels of the same skill before it shows: one plate for all.
  level(id, level, unlocks, icon){
    if(OFFLINE.quiet) return;
    const w = this.queue.find(q => q.skill === id);
    if(w){ w.to = level; w.unlocks.push(...unlocks); return; }
    this.add({kind: 'plate', skill: id, from: level - 1, to: level, unlocks: [...unlocks], icon});
  },
  // Its counter still shows the old level: until its plate has landed in it.
  holds(id){ return this.big?.skill === id && !this.big.landed || this.queue.some(q => q.skill === id); },

  // ---- Taking turns ----
  add(m){ this.queue.push(m); if(this.queue.length === 1) setTimeout(() => this.next(), 0); },   // (a moment later, so several levels at once come as one)
  next(){
    if(!this.queue.length) return;
    if(!this.big) return this.show(this.queue.shift());
    // Someone's waiting: the one on screen leaves early, but stays long enough to read.
    const b = this.big; if(b.leaving) return;
    clearTimeout(b.timer); b.timer = setTimeout(() => this.leave(b), Math.max(0, CFG.messages.least * 1000 - (performance.now() - b.at)));
  },
  show(m){
    const C = CFG.messages, slot = this.slot();
    this.big = m; m.at = performance.now();
    if(m.kind === 'band'){
      m.el = make('div', `msg mband ${m.look}`, {innerHTML: `${m.small ? `<small>${esc(m.small)}</small>` : ''}<b>${this.letters(m.name)}</b>`
        + m.lines.map(l => `<p>${this.pic(l.icon, true)}<span>${l.html || esc(l.text)}</span></p>`).join('')});
      m.el.querySelectorAll('i').forEach((el, i) => el.style.setProperty('--i', i));
      $('tap').classList.remove('msgshake'); void $('tap').offsetWidth; $('tap').classList.add('msgshake');
      buzz([40, 60, 120], 'drop');
    } else {
      const more = m.unlocks.length - C.unlocks, list = m.unlocks.slice(0, C.unlocks);
      m.stay = C.plate + C.perUnlock * list.length;
      m.el = make('div', 'msg mplate', {innerHTML: `<div><div class="mphead">${this.big2(m.icon)}<div><small>${esc(CFG.skills[m.skill].name)}</small>`
        + `<b>Level <span class="mpnum"><i>${m.from}</i><i>${m.to}</i></span></b></div></div><div class="mpbar"><i></i></div>`
        + list.map((u, k) => `<div class="mpnew" style="--k:${k}"><div>${this.pic(u.icon ? u : {icon: SPRITES.arrowUp, iconW: 9, iconH: 13}, true)}<span>${esc(u.name)}</span><em>New</em></div></div>`).join('')
        + (more > 0 ? `<div class="mpnew" style="--k:${list.length}"><div><span>and ${more} more</span></div></div>` : '') + '</div>'});
      buzz(40, 'drop');
    }
    m.el.setAttribute('role', 'status');
    slot.prepend(m.el); slot.classList.add('busy');
    if(m.kind === 'plate' || m.look === 'win') this.sparks(m.el, m.kind === 'band');
    this.place();
    m.timer = setTimeout(() => this.leave(m), m.stay * 1000);
    if(this.queue.length) this.next();
  },
  // A handful of sparks flying out from behind a plate (wide: a band, more of them and further).
  sparks(el, wide){
    const box = make('div', 'msparks'); el.before(box);
    const N = wide ? 30 : 18, w = wide ? 1.15 : 1, tall = wide ? 1.9 : 1; if(wide) box.style.top = el.offsetHeight / 2 + 'px';
    for(let k = 0; k < N; k++){
      const a = k / N * Math.PI * 2;
      make('i', '', {style: {}}, box).style.cssText = `--x:${Math.round(Math.cos(a) * w * (76 + k % 3 * 12))};--y:${Math.round(Math.sin(a) * tall * (34 + k % 4 * 7))}`;
    }
    setTimeout(() => box.remove(), 800);
  },
  leave(m){
    if(m.leaving) return;
    m.leaving = true; clearTimeout(m.timer);
    const hud = $('skillHud'), home = m.kind === 'plate' && m.skill === areaSkill() && !hud.hidden && $('screen').hidden;
    if(!home){ m.el.classList.add('go'); return void setTimeout(() => this.done(m), 240); }
    const a = m.el.getBoundingClientRect(), b = hud.getBoundingClientRect(), px = v => Math.round(v / M.px) * M.px;
    m.el.animate([{transform: 'none', opacity: 1}, {transform: `translate(${px(b.left + b.width / 2 - a.left - a.width / 2)}px,${px(b.top + b.height / 2 - a.top - a.height / 2)}px) scale(.16)`, opacity: .7}],
      {duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 420, easing: 'steps(10, end)', fill: 'forwards'});
    setTimeout(() => { hud.classList.remove('hit'); void hud.offsetWidth; hud.classList.add('hit'); this.done(m); }, 420);
  },
  done(m){
    m.landed = true; m.el.remove();
    if(this.big === m) this.big = null;
    this.el.classList.toggle('busy', !!this.big);
    this.next();
  },

  // ---- Where ----
  // Under the counters in an area that fills the screen; with a window open, in the room under it (over its bottom
  // edge if that's too little), or, in a window as tall as the screen, over its lower half. Called as a message comes, and on every refresh while any is up.
  place(){
    const cards = this.big || this.cards.length; if(!cards && !this.tipOn) return;
    const stage = document.querySelector('.stage').getBoundingClientRect(), px = M.px, gap = 4 * px, win = this.window();
    const tip = this.tipOn && this.placeTip(stage, win); if(!cards) return;
    const h = this.el.offsetHeight, floor = this.tipOn ? tip - gap : stage.height - 14 * px;   // (floor: the tip, or where the bottom sheet starts)
    let top = CFG.messages.top * px;
    if(win){
      const over = win.top - stage.top, under = win.bottom - stage.top;
      top = floor - under >= 20 * px ? Math.min(under + gap, floor - h) : over + win.height * CFG.messages.inWindow;
    } else for(const id of CFG.messages.below[areaKey()] || []){
      const r = $(id)?.getBoundingClientRect(); if(r?.height) top = Math.max(top, r.bottom - stage.top + gap);
    }
    if(this.tipOn) top = Math.min(top, floor - h);
    this.el.style.top = Math.round(top / px) * px + 'px';
  },
};
