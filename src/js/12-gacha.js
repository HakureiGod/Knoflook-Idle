import {CFG, SPRITES} from './00-settings.js';
import {$, S, faceOf, randomInt, save, tally} from './01-basics.js';
import {M, buzz} from './02-mine.js';
import {minerOf, renderInventory, roomFor} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {BENCH} from './09c-bench.js';
import {itemOf, rarityPic, statHtml} from './10-items-pictures.js';
import {SPARKLE} from './12-chests.js';
import {EXPED} from './12-workers-expeditions.js';
import {CREW} from './12a-crew.js';
import {WTRAITS} from './12a2-traits.js';
import {render} from './14-ui-loop.js';
// WORKER TICKETS: 10 tickets (CFG.workerTicket.cost) roll a new Worker with starting buffs. The window: one
// reel spinning through Workers in every colour, slowing down, then a flash on the new Worker with its name,
// rarity and buffs. They join straight away (and keep their buffs; see EQUIP.total).
// A Worker standing (body in colour look, with face number face), drawn as one picture (made once per colour and face).
const WORKER_PICS = new Map();
export function workerPicture(look, face = 0){
  const key = look + ':' + face;
  if(!WORKER_PICS.has(key)) WORKER_PICS.set(key, (async () => {
    const P = CFG.workerSprite, load = src => { const i = new Image(); i.src = src; return i.decode().then(() => i); };
    const [body, f] = await Promise.all([load(P.colors[look].stand), load(P.faces[face])]);
    const c = document.createElement('canvas'); c.width = P.w; c.height = P.h;
    const g = c.getContext('2d'); g.drawImage(body, 0, 0); g.drawImage(f, ...P.faceAt.stand);
    return c.toDataURL();
  })());
  return WORKER_PICS.get(key);
}

export const GACHA = {
  T: () => CFG.workerTicket,
  // Where a recruit goes: the mine while your Mining level has room, else the bench (or nowhere: both full).
  dest(){ return roomFor(minerOf('worker')) > 0 ? 'mine' : BENCH.room() > 0 ? 'bench' : null; },
  room(){ return !!this.dest(); },
  // Kinds of ticket: a worker ticket (cost of them for a roll; never below the floor, with pity) or a rarer one
  // (one for a roll: always that rarity or better, no pity).
  kind(id){
    const it = itemOf(id);
    return id === 'workerTicket' ? {id, cost: this.T().cost, least: this.T().floor, pity: true} : it?.ticket ? {id, cost: 1, least: it.ticket, pity: false} : null;
  },
  canPay(id = 'workerTicket'){ const k = this.kind(id); return !!k && (S.inv[id] || 0) >= k.cost && !this.spinning; },
  // The Recruit button in a ticket's Inventory window.
  buttons(id){ const k = this.kind(id), cost = k.cost > 1 ? `${k.cost} tickets` : '1 ticket';
    return `<div class="nestbtns col"><button class="buy openchest" data-rollworker="${id}"${this.canPay(id) && this.room() ? '' : ' disabled'}>${this.room() ? `<span>Recruit</span><small>${cost}</small>` : '<span>No room</span>'}</button></div>`; },
  rank: id => CFG.workerTicket.rarities.findIndex(r => r.id === id),
  // How many rolls until one is sure to be rare or better.
  pityLeft(){ return Math.max(1, this.T().pity.every - (S.pity || 0)); },
  // One roll: its rarity (never below the floor; the pity roll is "least" or better) and buffs (the five stats).
  rollPerks(kind = this.kind('workerTicket')){
    const T = this.T(), least = this.rank(T.pity.least);
    const pool = T.rarities.slice(Math.max(0, this.rank(kind.least), kind.pity && this.pityLeft() <= 1 ? least : 0));
    let w = Math.random() * pool.reduce((n, x) => n + x.weight, 0);
    const R = pool.find(x => (w -= x.weight) < 0) || pool[0];
    if(kind.pity) S.pity = this.rank(R.id) >= least ? 0 : (S.pity || 0) + 1;
    const mods = {};
    for(const st of Object.keys(T.stats).sort(() => Math.random() - 0.5).slice(0, R.mods)){ const [a, b] = T.stats[st]; mods[st] = Math.max(1, Math.round((a + Math.random() * (b - a)) * R.power)); }
    return {rarity: R.id, mods};
  },
  // A Worker's buffs in words and pictures (their rarity letter and stats), or "Plain".
  perksHtml(perks, noRarity){ return perks ? `${noRarity ? '' : rarityPic(perks.rarity)}<span class="stats">${Object.entries(perks.mods || {}).map(([k, v]) => statHtml(k, v)).join('')}</span>` : '<p class="sockinfo">Plain: no buffs</p>'; },

  // ---- Recruit: a new Worker (into the mine, or onto the bench when the mine is full) ----
  recruit(id = 'workerTicket'){
    const area = this.dest(), kind = this.kind(id);
    if(!this.canPay(id) || !area) return;
    S.inv[id] -= kind.cost; this.last = id;
    const perks = this.rollPerks(kind), look = randomInt(CFG.workerSprite.colors.length);
    const w = CREW.add(area, {rec: {perks, look}});
    (S.found ||= {})['rarity:' + perks.rarity] = 1; tally('recruits');   // (the collection book; the goals)
    const i = CREW.index(w);
    save(); render(); renderInventory();
    this.show('Worker ticket', `<div class="gres" id="gachaRes"><small>&nbsp;</small></div>
      <button class="buy wide" id="gachaDone" hidden><span>${this.canPay(id) && this.room() ? 'Recruit again' : 'Nice!'}</span></button>`, look, EXPED.name(area, i), perks.rarity, () => {
      $('gachaRes').innerHTML = `${this.perksHtml(perks, true)}${WTRAITS.html(w, false)}${WTRAITS.of(w)?.rare ? '<p class="sockinfo wtrare">A rare trait!</p>' : ''}<p class="sockinfo">${area === 'mine' ? 'Joined the mine' : 'Waiting on the bench'}</p>`;
      $('gachaDone').hidden = false;
    }, faceOf(w));
  },

  // The ticket window: your roll window with Workers (every colour) rolling down through it like a slot machine,
  // slowing down and stopping on look; then a flash, sparkles on the Worker, their name above the window and
  // their rarity under it, and done() fills in the rest.
  show(title, html, look, name, rarity, done, face = 0){   // (face: the new Worker's)
    SCREEN.panel(title, `<div class="chestwin gachawin">
      <p class="gname" id="gachaName">&nbsp;</p>
      <div class="rollwin" id="gachaReel" style="background-image:url(${SPRITES.rollWindow})"><div class="rollclip"><div class="rollstrip" id="gachaStrip"></div></div></div>
      <div class="grarity" id="gachaRarity">&nbsp;</div>
      ${html}<p class="sockinfo"><small>Worker tickets: rare or better in ${this.pityLeft()} roll${this.pityLeft() > 1 ? 's' : ''}</small></p></div>`);
    $('screen').classList.add('compact');
    this.spinning = true;
    // The strip: Workers in random colours one under the other (every pitch art pixels), the new one last. It
    // slides up through the window, slowing down, until the new one stands in the middle.
    const C = this.T().roll, n = C.workers, P = CFG.workerSprite, colors = P.colors.length;
    const looks = Array.from({length: n - 1}, () => randomInt(colors)).concat(look), faces = looks.map((_, k) => k === n - 1 ? face : randomInt(P.faces.length));
    const strip = $('gachaStrip');
    strip.innerHTML = looks.map((lk, k) => `<img alt="" style="top:calc(${k * C.pitch}*var(--sp));width:calc(${P.w}*var(--sp));height:calc(${P.h}*var(--sp))">`).join('');
    const imgs = [...strip.children];
    Promise.all(looks.map((lk, k) => workerPicture(lk, faces[k]).then(src => { imgs[k].src = src; }))).catch(() => {});
    const start = performance.now(), dist = (n - 1) * C.pitch;   // (how far it slides, art pixels)
    const tick = now => {
      if(!$('gachaStrip')){ this.spinning = false; return; }   // (the window was closed)
      const t = Math.min(1, (now - start) / C.ms), eased = 1 - (1 - t) ** 3;   // fast first, slowing down
      strip.style.transform = `translateY(${-Math.round(eased * dist) * M.px}px)`;   // (a whole art pixel at a time)
      if(t < 1) return requestAnimationFrame(tick);
      const pic = imgs[n - 1];
      $('gachaReel').animate([{filter: 'brightness(3)'}, {filter: 'brightness(1)'}], {duration: 420, easing: 'ease-out'});
      SPARKLE.on(pic, $('gachaReel'));
      $('gachaName').textContent = name;
      $('gachaRarity').innerHTML = rarityPic(rarity) || '&nbsp;';
      done(); this.spinning = false; buzz(50, 'drop');
    };
    requestAnimationFrame(tick);
  },
};
