import {CFG, SPRITES} from './00-settings.js';
import {$, ROSTER, S, WORKER, esc, faceOf, fmt, gain, owned, randomInt, save} from './01-basics.js';
import {M, buzz} from './02-mine.js';
import {BOSS} from './03-boss.js';
import {WORKERS} from './05-mine-helpers.js';
import {renderInventory, screenBody} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {FOREST} from './08-forest.js';
import {AXE, AXES, EQUIP} from './09-pond-tools-equipment.js';
import {clock, iconSize, itemOf, needIcon, rarityPic} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {CREW} from './12a-crew.js';
import {WTRAITS} from './12a2-traits.js';
import {HEALTH, bandagePic} from './12d-health-layers-goals-collection.js';
import {STATS} from './12f-combat.js';
import {CREWWIN} from './12g-crew-window.js';
import {SKILLS} from './13-skills-offline.js';
// THE WORKERS WINDOW and EXPEDITIONS. The window has two sides: Workers (the Crew list: see CREWWIN) and
// Expeditions (below). This also holds the small helpers about a Worker used everywhere: their name, picture,
// rarity, buffs, axe and big picture.
//
// EXPEDITIONS (see CFG.expeditions): each play area (the mine, the forest) sends its own Workers. Three slots
// per area (two open at higher levels of that area's skill). An empty slot: pick a place, then up to 3 of your
// Workers (by name; with their weapon, if they wear one) and send them. They come back in real time (also while
// the game is closed); then the button glows. Opening it then: the game waits, the Workers walk in from the
// right, and a reel pops out above each one with what they found.
export const EXPED = {
  area: 'mine', pending: null, revealing: null,
  A: () => CFG.expeditions.areas,
  jobs(area){ S.expeds ||= {}; return S.expeds[area] ||= [null, null, null]; },
  // An expedition's Workers, as their numbers in that area now (it remembers them by id).
  crewOf(area, j){ return (j?.workers || []).map(id => { const w = ROSTER.byId(id); return w && w.job === area ? CREW.index(w) : -1; }).filter(i => i >= 0); },
  areas(){ return Object.keys(this.A()).filter(a => owned(this.A()[a].worker) > 0); },
  name(area, i){ const w = CREW.at(area, i); return w ? (w.name ||= ROSTER.freshName()) : ''; },
  slotLevels(area){ return this.A()[area].slotLevels || CFG.expeditions.slotLevels; },
  slotOpen(area, k){ return SKILLS.level(this.A()[area].skill) >= this.slotLevels(area)[k]; },
  back(){ for(const area of Object.keys(this.A())) for(const [k, j] of this.jobs(area).entries()) if(j && Date.now() >= j.end) return {area, k, job: j}; return null; },

  // The button: shows once you have Workers somewhere; glows when some are back.
  render(){
    const btn = $('expBtn');
    btn.hidden = false;                                     // (the Workers button: always there)
    if(!btn.dataset.ready){ btn.dataset.ready = 1; btn.style.backgroundImage = `url(${SPRITES.equipButton})`;
      Object.assign($('expIcon').style, {width: 'calc(14*var(--sp))', height: 'calc(14*var(--sp))', left: 'calc(6*var(--sp))', top: 'calc(5*var(--sp))'}); $('expIcon').src = SPRITES.workerIcon; }
    btn.classList.toggle('ready', !!this.back());
    if(SCREEN.current === 'exped' && this.view === 'exped' && !this.revealing) this.live();
  },
  // The Workers window: your Workers, or (once bought in the Shop) Expeditions, by the switch at the top.
  view: 'workers',
  // (crew: straight to the Worker list, even when Workers are back from an expedition)
  open(crew = false){
    const back = !crew && S.shop.expeditions && this.back();
    if(back) return this.reveal(back);
    if(crew) this.view = 'workers';
    if(!S.shop.expeditions) this.view = 'workers';
    SCREEN.panel('Workers', '');
    SCREEN.current = 'exped';
    $('screen').classList.add('compact');
    this.fill();
  },
  setView(v){ this.view = v; SLOTPOP.close(); this.fill(); },
  switchHtml(){
    return S.shop.expeditions ? `<div class="seg anviltabs"><button data-expview="workers" class="${this.view === 'workers' ? 'on' : ''}">Worker</button><button data-expview="exped" class="${this.view === 'exped' ? 'on' : ''}">Expeditions</button></div>` : '';
  },
  fill(){
    if(this.view === 'workers') return CREWWIN.fill();      // (the Crew list: see CREWWIN)
    const areas = this.areas();
    if(!areas.length){ screenBody().innerHTML = `<div class="furnace">${this.switchHtml()}<div class="stub">No workers to send yet.</div></div>`; return; }
    if(!areas.includes(this.area)) this.area = areas[0];
    const area = this.area, A = this.A()[area];
    const tabs = areas.length > 1 ? `<div class="seg anviltabs">${areas.map(a => `<button data-exparea="${a}" class="${a === area ? 'on' : ''}">${esc(this.A()[a].name)}</button>`).join('')}</div>` : '';
    const slots = this.jobs(area).map((j, k) => {
      const open = this.slotOpen(area, k);
      return `<div class="cslotwrap"><button class="cslot${open ? '' : ' locked'}" id="exp-slot-${k}" data-expslot="${k}" style="background-image:url(${SPRITES.equipButton})"${open ? '' : ' disabled'}>
        ${j ? `<img alt="" src="${SPRITES.workerIcon}" style="width:calc(14*var(--sp));height:calc(14*var(--sp))">` : ''}${open ? '' : `<small>Lv ${this.slotLevels(area)[k]}</small>`}</button>
        <div class="cbar${j ? '' : ' off'}"><i></i></div></div>`;
    }).join('');
    screenBody().innerHTML = `<div class="furnace">${this.switchHtml()}${tabs}<div class="skillline">${SKILLS.html(A.skill)}</div>
      <div class="cslots">${slots}</div><p class="eqnote">${fmt(owned(A.worker) - CREW.away(area))}${WORKER()} at home</p></div>`;
    this.live();
  },
  // A Worker's buffs, to put the best first: their ticket buffs and upgrades.
  buffs(i, area = 'mine'){ const r = this.rec(i, area), U = CFG.expeditions.workerUpgrade; return Object.values(r.perks?.mods || {}).reduce((a, b) => a + b, 0) + (r.up || 0) * (U.speed + U.hp); },
  byBuffs(area, n){ return [...Array(n).keys()].sort((a, b) => this.buffs(b, area) - this.buffs(a, area) || a - b); },
  // A Worker's own things: their record in the roster (see ROSTER). (Nobody there: a blank one, not kept.)
  rec(i, area = 'mine'){ return CREW.at(area, i) || {look: 0, up: 0, perks: null, equip: {}, role: 'miner'}; },
  // A forest Worker's axe: the axes you have, how many are free, and which they may use at your Woodcutting level.
  axePicker(i, anchor){
    const r = this.rec(i, 'forest'), axes = AXE.list().filter(t => S.inv[t.id] > 0);
    SLOTPOP.custom(anchor, this.name('forest', i) + ': axe', `<div class="poplist popin">
      <button class="poprow" data-faxe="${i}:none"><span class="noimg"></span><span class="rtext"><b>No axe</b></span></button>
      ${axes.map(t => { const free = this.axesFree(t.id, i), ok = AXE.ok(t);
        return `<button class="poprow${r.axe === t.id ? ' on' : ''}" data-faxe="${i}:${t.id}"${ok && free > 0 ? '' : ' disabled'}><img alt="" src="${t.icon}"${iconSize(t)}><span class="rtext"><b>${esc(t.name)}</b>
          <small>${ok ? `chops ${t.chop}× as fast · ${free} free` : `Needs Woodcutting Lv ${t.wcLevel}`}</small></span></button>`; }).join('')}
      ${axes.length ? '' : '<div class="stub">Make axes at the Anvil.</div>'}</div>`);
  },
  // A forest Worker's axe, if they can use it: allowed at your Woodcutting level, and enough of that axe to go
  // round (the forest Workers in order).
  forestAxe(i){
    const id = this.rec(i, 'forest').axe, t = id && AXE.list().find(x => x.id === id);
    if(!t || !AXE.ok(t)) return null;
    const before = ROSTER.list('forest').slice(0, i).filter(c => c.axe === id).length;
    return (S.inv[id] || 0) > before ? t : null;
  },
  // How many of axe id are free for forest Worker i (not used by another forest Worker).
  axesFree(id, i){
    const used = ROSTER.list('forest').filter((c, j) => c.axe === id && j !== i).length;
    return Math.max(0, (S.inv[id] || 0) - used);
  },
  setForestAxe(i, id, anchor){
    const r = this.rec(i, 'forest');
    r.axe = id === 'none' ? null : id;
    save();
    if(SCREEN.current === 'axes'){ SLOTPOP.close(); AXES.fill(); }              // (from the Axes window: back to it;
    else if(FOREST.infoFor === r.id && FOREST.open()) FOREST.workerInfo(r.id);    //  tapped in the forest: their little window;
    else CREWWIN.reopen(r.id);                                                    //  else their window)
  },
  // A Worker's whole standing picture (colour look, face number), for their windows.
  bigPic(look, face = 0){
    const P = CFG.workerSprite, [fx, fy] = P.faceAt.stand;
    return `<div class="wbig" style="width:calc(${P.w}*var(--sp));height:calc(${P.h}*var(--sp));background-image:url(${P.faces[face]}), url(${P.colors[look].stand});
      background-position:calc(${fx}*var(--sp)) calc(${fy}*var(--sp)), 0 0;background-size:calc(${P.faceW}*var(--sp)) calc(${P.faceH}*var(--sp)), 100% 100%"></div>`;
  },
  // A mine Worker's colour (picked once, kept in the save), buffs from a ticket roll, name with "+level", and
  // its small picture with the "+level" on it.
  color(i){ return this.rec(i).look ?? 0; },
  perks(i){ return this.rec(i).perks || null; },
  label(i){ const lv = this.upLevel(i); return this.name('mine', i) + (lv ? ' +' + lv : ''); },
  icon(i, area = 'mine'){ const r = this.rec(i, area), lv = r.up || 0;   // (and a ticket Worker's rarity letter beside it)
    return `<span class="wiconrow">${r.perks ? rarityPic(r.perks.rarity, true) : ''}<span class="wiconbox">${WORKER(r.look)}${lv ? `<small class="wplus">+${lv}</small>` : ''}${HEALTH.injured(area, i) ? `<span class="wbandage">${bandagePic()}</span>` : ''}</span></span>`; },   // (a bandage: injured)   // (letter left, "+2" top right)
  rarityClass(i, area = 'mine'){ const p = this.rec(i, area).perks; return p ? ' r-' + p.rarity : ''; },
  // A Worker's own upgrade level and the price of the next one.
  upLevel(i){ return this.rec(i).up || 0; },
  live(){
    for(const [k, j] of this.jobs(this.area).entries()){
      const el = $('exp-slot-' + k);
      if(!el) continue;
      if(!!j !== !!el.querySelector('img')) return this.fill();
      if(!j) continue;
      const p = Math.min(1, (Date.now() - j.start) / (j.end - j.start));
      el.parentElement.querySelector('.cbar i').style.width = p * 100 + '%';
      el.classList.toggle('ready', p >= 1);
    }
  },
  place: (area, id) => CFG.expeditions.areas[area].places.find(p => p.id === id),
  // A Worker's combat (attack + defence, %) and their chance of being lost at a dangerous place.
  combat(area, i){ if(area === 'mine') return EQUIP.total(i, 'atk') + EQUIP.total(i, 'def'); return STATS.of(area, i, 'atk') + STATS.of(area, i, 'def'); },
  risk(area, i, p){ return p.danger ? p.danger / (1 + this.combat(area, i) / CFG.expeditions.dangerSafety) * WTRAITS.mult(this.rec(i, area), 'danger') : 0; },   // (Careful, Survivor: less)
  pct: x => Math.round(x * 100) + '%',
  rewardIcons(p){ return p.rewards.map(([id, a, b]) => { return needIcon(itemOf(id) || {name: id}, a === b ? a : a + '-' + b); }).join(''); },
  // A slot tapped: busy = who's away and when they're back; empty = the places to go.
  slot(k, anchor){
    const area = this.area, A = this.A()[area], j = this.jobs(area)[k];
    if(j){
      const p = this.place(area, j.place), left = Math.max(0, (j.end - Date.now()) / 1000);
      return SLOTPOP.custom(anchor, p?.name || 'Away', `<p class="sockinfo">${left > 0 ? 'Back in ' + clock(left) : 'Back!'}</p>
        <div class="poplist">${this.crewOf(area, j).map(i => `<div class="poprow">${area === 'mine' ? this.icon(i) : WORKER()}<span class="rtext"><b>${esc(area === 'mine' ? this.label(i) : this.name(area, i))}</b></span></div>`).join('')}</div>`);
    }
    const level = SKILLS.level(A.skill);
    SLOTPOP.custom(anchor, 'Where to?', `<div class="poplist popin">${A.places.map(p => `
      <button class="poprow" data-expplace="${k}:${p.id}"${level >= p.level ? '' : ' disabled'}><span class="rtext"><b>${esc(p.name)}</b>
        <small class="needs">${level >= p.level ? this.rewardIcons(p) + '<span class="needplus">·</span>' + clock(p.minutes * 60) : 'Lv ' + p.level}</small>${p.danger ? `<small class="danger">Dangerous: ${this.pct(p.danger)} chance to lose each worker</small>` : ''}</span></button>`).join('')}</div>`);
  },
  // A place picked: choose up to 3 Workers (tap to pick or unpick), then Send.
  choosePlace(k, id){ this.pending = {k, place: id, picked: []}; this.workerList(); },
  workerList(){
    const area = this.area, P = this.pending;
    const free = CREW.free(area);   // (the best buffed first)
    const p = this.place(area, P.place);
    SLOTPOP.custom($('exp-slot-' + P.k), p.name, `<div class="poplist popin">${free.map(i => {
      const weapon = area === 'mine' ? EQUIP.worn(i, 'hand') : null;
      return `<button class="poprow exprow${P.picked.includes(i) ? ' on' : ''}" data-expworker="${i}">${this.icon(i, area)}<span class="rtext"><b>${esc(area === 'mine' ? this.label(i) : this.name(area, i))}</b>${p.danger ? `<small class="danger">${this.pct(WTRAITS.as('exped', Math.max(1, P.picked.length + (P.picked.includes(i) ? 0 : 1)), () => this.risk(area, i, p)))} risk</small>` : ''}</span>
        ${weapon ? `<img alt="${esc(weapon.name)}" src="${weapon.icon}"${iconSize(weapon)}>` : ''}</button>`;
    }).join('') || '<div class="stub">Everyone is away.</div>'}</div>${p.danger ? '<p class="sockinfo danger">Workers lost here never come back. Attack and defence lower the risk.</p>' : ''}
      ${UI.buy('expsend', `Send ${P.picked.length}/${CFG.expeditions.maxWorkers}`, {off: !(P.picked.length), wide: true})}`);
  },
  toggleWorker(i){
    const P = this.pending; if(!P) return;
    if(P.picked.includes(i)) P.picked = P.picked.filter(x => x !== i);
    else if(P.picked.length < CFG.expeditions.maxWorkers) P.picked.push(i);
    this.workerList();
  },
  send(){
    const P = this.pending, area = this.area, p = P && this.place(area, P.place);
    if(!p || !P.picked.length) return;
    const now = Date.now();
    this.jobs(area)[P.k] = {place: p.id, workers: P.picked.map(i => CREW.at(area, i)?.id).filter(Boolean), start: now, end: now + p.minutes * 60000};   // (by id)
    CREW.memo.clear(); WORKERS.colorKey = null;               // (they're busy from now on)
    this.pending = null; SLOTPOP.close(); save(); this.fill();
  },

  // Back! The game waits; the Workers walk in from the right to the middle, and above each a reel spins and
  // stops on what they found. Collect puts it all in the inventory.
  reveal({area, k, job}){
    const p = this.place(area, job.place), P = CFG.workerSprite, px = M.px;
    // Each Worker: lost (a dangerous place, by their risk) or back with one find.
    const party = this.crewOf(area, job).map(i => {
      if(Math.random() < this.risk(area, i, p)) return {i, lost: true, shown: true};
      const [id, a, b] = p.rewards[randomInt(p.rewards.length)]; return {i, item: itemOf(id), n: a + randomInt(b - a + 1)};
    }).filter(x => x.lost || x.item);
    const found = party.filter(x => !x.lost);
    this.revealing = {area, k, found, lost: party.filter(x => x.lost).map(x => x.i), danger: !!p.danger};
    SCREEN.panel('Expedition', `<div class="chestwin"><p class="sockinfo"><b>${esc(p.name)}</b>: back!</p><div class="expscene" id="expScene"></div>
      <button class="buy wide" id="expCollect" hidden><span>Collect</span></button></div>`);
    $('screen').classList.add('compact');
    SCREEN.current = 'expreveal';
    requestAnimationFrame(() => {
      const scene = $('expScene'), W = scene.clientWidth, n = party.length, gap = 44 * px, w = P.w * px, h = P.h * px;
      party.forEach((f, i) => {
        const rec = this.rec(f.i, area), color = rec.look ?? 0, face = faceOf(rec);
        const el = document.createElement('div'); el.className = 'expw';
        const look = body => { const [fx, fy] = P.faceAt[body]; Object.assign(el.style, {backgroundImage: `url(${P.faces[face]}), url(${P.colors[color][body]})`,
          backgroundPosition: `${fx * px}px ${fy * px}px, 0 0`, backgroundSize: `${P.faceW * px}px ${P.faceH * px}px, 100% 100%`}); };
        look('left');
        const x = W / 2 + (i - (n - 1) / 2) * gap - w / 2;
        Object.assign(el.style, {width: w + 'px', height: h + 'px', left: W + i * gap + 'px'});
        scene.appendChild(el);
        const walk = el.animate([{left: W + i * gap + 'px'}, {left: x + 'px'}], {duration: 1400 + i * 250, easing: 'linear', fill: 'forwards'});
        if(f.lost){                                          // lost: they don't come back (a grey shape that fades, and the word)
          el.style.left = x + 'px'; el.style.filter = 'grayscale(1) brightness(.5)'; el.style.opacity = '.45'; walk.cancel();
          const label = document.createElement('small'); label.className = 'explabel lost'; label.textContent = 'Lost';
          Object.assign(label.style, {left: x + w / 2 + 'px', bottom: h + 4 * px + 'px'});
          scene.append(label);
          return;
        }
        walk.onfinish = () => {
          look('stand');
          const reel = document.createElement('div'); reel.className = 'expreel';
          Object.assign(reel.style, {width: 26 * px + 'px', height: 25 * px + 'px', left: x + w / 2 - 13 * px + 'px', bottom: h + 18 * px + 'px', backgroundImage: `url(${SPRITES.equipButton})`});
          reel.innerHTML = '<img alt="">';
          const label = document.createElement('small'); label.className = 'explabel';
          Object.assign(label.style, {left: x + w / 2 + 'px', bottom: h + 4 * px + 'px'});
          scene.append(reel, label);
          reel.animate([{transform: 'scale(0)'}, {transform: 'scale(1.2)'}, {transform: 'scale(1)'}], {duration: 300, easing: 'ease-out', fill: 'forwards'});
          const img = reel.firstChild, pool = p.rewards.map(([id]) => itemOf(id)).filter(Boolean);
          const show = it => { img.src = it.icon; img.style.width = `calc(${it.iconW || 11}*var(--sp))`; img.style.height = `calc(${it.iconH || 12}*var(--sp))`; };
          const start = performance.now(), stopAt = 1200;
          let next = 0;
          const spin = now => {
            const t = now - start;
            if(t >= stopAt){
              show(f.item); label.textContent = '×' + fmt(f.n); reel.title = f.item.name;   // (the picture says what; the label how many)
              reel.animate([{filter: 'brightness(2.5)', transform: 'scale(1.3)'}, {filter: 'brightness(1)', transform: 'scale(1)'}], {duration: 350, easing: 'ease-out', fill: 'forwards'});
              buzz(25, 'drop');
              f.shown = true;
              if(party.every(x => x.shown)) $('expCollect').hidden = false;
              return;
            }
            if(t >= next){ show(pool[randomInt(pool.length)]); next = t + 50 + 220 * (t / stopAt) ** 3; }
            requestAnimationFrame(spin);
          };
          requestAnimationFrame(spin);
        };
      });
      if(party.every(x => x.shown)) $('expCollect').hidden = false;
    });
  },
  collect(){
    const R = this.revealing; if(!R) return;
    for(const f of R.found) gain(f.item.id, f.n);
    if(R.danger) for(const f of R.found) WTRAITS.count(CREW.at(R.area, f.i), 'expeds');   // (back from a dangerous place: see Survivor)
    this.jobs(R.area)[R.k] = null;
    // The lost leave for good.
    const lost = R.lost.map(i => CREW.at(R.area, i)).filter(Boolean), names = lost.map(w => w.name);
    for(const w of lost) CREW.remove(R.area, CREW.index(w));
    if(names.length) BOSS.note(`${names.join(', ')} ${names.length > 1 ? 'were' : 'was'} lost`, 'on the expedition');
    this.revealing = null; this.area = R.area; this.view = 'exped';   // (back on the Expeditions side)
    renderInventory(); save();
    this.open();                                             // (the next one back, or the window as usual)
  },
};
