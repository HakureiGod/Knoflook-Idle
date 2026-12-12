import {CFG, SPRITES} from './00-settings.js';
import {ROSTER, S, esc, gain, randomInt, save} from './01-basics.js';
import {BOSS} from './03-boss.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {UI} from './07a-ui-kit.js';
import {fwArt} from './08d-forest-world.js';
import {GACHA} from './12-gacha.js';
import {CREW} from './12a-crew.js';
import {WTRAITS} from './12a2-traits.js';
import {DGROOM} from './12l-dungeon-room.js';
import {DUNGEON} from './12m-dungeon.js';
// ----- DUNGEON PUZZLE AND EVENT ROOMS (CFG.dungeon.rooms: puzzle, mimic, lost) -----
// Rooms without a fight that ask something of you. The doorways onward are there all along, so you can walk on
// without doing them. What's going on is in the run: R.event = {kind, ...}:
//   puzzle {order (torch numbers), got (how many lit right), state: 'watch' / 'won' / 'failed', t0}
//   mimic  {mimics (chest numbers), opened (the one picked, or null), seen (a Lucky Worker spotted them), state}
//   lost   {look, name, trait, state: 'ask' / 'joined' / 'left'}
// A lost miner who comes along waits in the bag (R.bag.lost) and joins you when you get out (home).
// Pictures in the room (torches, chests, the lost miner) are drawn by things(); the map icons are placeholders.
const TORCH_COLOURS = ['#ff5a3a', '#4aa8ff', '#5ee05a', '#ffd84a', '#d07aff'];

export const DGEVENT = {
  C: room => CFG.dungeon.rooms[room],
  // Can this room turn up as a doorway onto floor f? (The lost miner: deep enough, once a run, not in the daily.)
  allowed(R, id, floor){
    const r = this.C(id); if(!r) return false;
    if(r.from && floor < r.from) return false;
    if(id === 'lost' && (R?.lostSeen || R?.daily)) return false;
    return true;
  },
  // Walking into one of these rooms.
  enter(R, room){
    const C = this.C(room);
    if(room === 'puzzle'){
      const order = Array.from({length: C.torches}, (_, k) => k).sort(() => Math.random() - 0.5);
      R.event = {kind: 'puzzle', order, got: 0, state: 'watch', t0: null}; R.log = 'Watch the torches...';
    }
    if(room === 'mimic'){
      const all = Array.from({length: C.chests}, (_, k) => k).sort(() => Math.random() - 0.5);
      const seen = R.party.some(m => m.who !== 'miner' && WTRAITS.has(ROSTER.byId(m.who), 'lucky'));
      R.event = {kind: 'mimic', mimics: all.slice(0, C.mimics), opened: null, seen, state: 'pick'};
      R.log = seen ? 'Chests! Someone lucky spots a mimic' : 'Chests! One of them is a mimic';
    }
    if(room === 'lost'){
      const rare = CFG.workerTraits.rare;
      R.lostSeen = true;
      R.event = {kind: 'lost', look: randomInt(CFG.workerSprite.colors.length), face: randomInt(CFG.workerSprite.faces.length), name: ROSTER.freshName(), trait: rare[randomInt(rare.length)].id, state: 'ask'};
      R.log = 'Someone is lost down here!';
    }
  },

  // ----- The torch puzzle -----
  watch(){ const E = DUNGEON.run?.event; if(E?.kind === 'puzzle' && E.state === 'watch'){ E.t0 = null; E.got = 0; DUNGEON.fill(); } },
  torch(k){
    const R = DUNGEON.run, E = R?.event, C = this.C('puzzle'); if(E?.kind !== 'puzzle' || E.state !== 'watch' || DUNGEON.moving()) return;
    if(E.order[E.got] === k){
      E.got++;
      if(E.got >= E.order.length){ E.state = 'won'; for(let n = 0; n < C.loot; n++) DUNGEON.loot(); R.log = 'The torches blaze: a hidden stash!'; DGROOM.chestT = DGROOM.clock; }
    } else {
      E.state = 'failed';
      for(const m of R.party.filter(x => DUNGEON.hp(x) > 0)){ const n = Math.max(1, Math.ceil(DUNGEON.full(m) * C.hurt)); DUNGEON.setHp(m, Math.max(1, DUNGEON.hp(m) - n)); DGROOM.pop(m, n, 'hurt'); }
      R.log = 'Wrong torch! Flames burst out';
      DGROOM.shakeT = DGROOM.clock;
    }
    save(); DUNGEON.fill();
  },
  // Which torch is lit (or flashing, while you watch).
  lit(E, k, now){
    if(E.state === 'won') return true;
    if(E.state === 'failed') return false;
    if(E.order.slice(0, E.got).includes(k)) return true;
    if(E.t0 == null || E.got) return false;
    const step = (now - E.t0) / 650 - 0.5;   // (one after another, then they all go out)
    return step >= 0 && step < E.order.length && E.order[Math.floor(step)] === k && step % 1 < 0.75;
  },

  // ----- Mimic chests: pick one -----
  chest(k){
    const R = DUNGEON.run, E = R?.event, C = this.C('mimic'); if(E?.kind !== 'mimic' || E.opened != null || DUNGEON.moving()) return;
    E.opened = k;
    if(E.mimics.includes(k)){
      E.state = 'fight';
      R.enemies = DUNGEON.enemiesFor(R.floor, 'mimic'); R.phase = 'fight'; R.left = DUNGEON.timeFor('mimic'); R.doors = null; R.side = 'party'; R.next = 0; R.t = 0.5;
      R.log = 'A mimic!'; DGROOM.shakeT = DGROOM.clock;
    } else {
      E.state = 'open';
      for(let n = 0; n < C.loot; n++) DUNGEON.loot();
      R.log = 'A real chest, full of loot!';
    }
    save(); DUNGEON.fill();
  },

  // ----- The lost miner -----
  lost(yes){
    const R = DUNGEON.run, E = R?.event; if(E?.kind !== 'lost' || E.state !== 'ask') return;
    E.state = yes ? 'joined' : 'left';
    if(yes){ R.bag.lost = {look: E.look, face: E.face, name: E.name, trait: E.trait}; R.log = `${E.name} follows you. Get out alive!`; }
    else R.log = `${E.name} waves you on`;
    save(); DUNGEON.fill();
  },
  // Got out with a lost miner: they join you (the mine, else the bench) with their rare trait. No room anywhere:
  // they leave you an epic ticket to thank you.
  home(R){
    const L = R.bag.lost; if(!L) return;
    const area = GACHA.dest();
    if(!area){ gain('epicTicket', 1); BOSS.note(`${L.name} went home`, 'No room for them: they left you an epic ticket'); return; }
    const perks = GACHA.rollPerks({least: this.C('lost').rarity, pity: false});
    const w = CREW.add(area, {rec: {perks, look: L.look, face: L.face, name: L.name, traits: {born: L.trait}, rescued: true}});   // (the face you met them with)
    (S.found ||= {})['rarity:' + perks.rarity] = 1;
    BOSS.note(`${w.name} joins you!`, `A rare trait: ${WTRAITS.get(L.trait)?.name || L.trait}`);
    renderInventory();
  },

  // ----- In the window: what the room asks (above the doorways) -----
  html(R){
    const E = R.event; if(!E) return '';
    if(E.kind === 'puzzle'){
      if(E.state !== 'watch') return '';
      const torches = E.order.map((_, k) => `<button class="buy dtorch" data-dgtorch="${k}" aria-label="Torch ${k + 1}"${E.order.slice(0, E.got).includes(k) ? ' disabled' : ''}><span class="dflame" style="--c:${TORCH_COLOURS[k]}"></span></button>`).join('');
      return `<p class="sockinfo">Light the torches in the order they flashed</p><div class="dtorches">${torches}</div>
        ${UI.buy('dgwatch', 'Watch again', {wide: true, off: E.got > 0})}`;
    }
    if(E.kind === 'mimic'){
      if(E.opened != null) return '';
      return `<p class="sockinfo">Pick a chest${E.seen ? ' (the marked one is a mimic)' : ''}</p><div class="dtorches">${Array.from({length: this.C('mimic').chests}, (_, k) =>
        `<button class="buy dtorch${E.seen && E.mimics.includes(k) ? ' dmimic' : ''}" data-dgchest="${k}" aria-label="Chest ${k + 1}"><img alt="" src="${SPRITES.chestClosed}"></button>`).join('')}</div>`;
    }
    if(E.kind === 'lost' && E.state === 'ask'){
      const t = WTRAITS.get(E.trait);
      return `<p class="sockinfo"><b>${esc(E.name)}</b> is lost. Bring them home and they join you${t ? ` (rare trait: ${esc(t.name)})` : ''}.</p>
        <div class="ddoors">${UI.buy('dglost', 'Take along', {value: 'yes'})}${UI.buy('dglost', 'Leave them', {value: 'no'})}</div>`;
    }
    return '';
  },

  // ----- In the room: torches, chests or the lost miner, where enemies would stand -----
  // v: what the room's drawing gives (cell, proj, g, roomA, SC, now); things: the list it sorts and draws.
  things(R, v, things){
    const E = R.event; if(!E || (R.phase !== 'event' && E.kind !== 'mimic')) return;
    const {cell, proj, g, SC, now} = v, n = E.kind === 'puzzle' ? E.order.length : E.kind === 'mimic' ? this.C('mimic').chests : 1;
    const spots = DGROOM.spots(n);
    if(E.kind === 'puzzle' && E.t0 == null && !E.got && E.state === 'watch' && !DUNGEON.moving()) E.t0 = now + 400;
    for(let k = 0; k < n; k++){
      const at = cell((n === 1 ? DGROOM.mid : spots[k] + 0.5), 1.5), foot = proj(at.x, 0, at.z);
      things.push({d: foot.d + 0.02, draw: () => {
        g.globalAlpha = v.roomA;
        if(E.kind === 'puzzle'){
          // A brazier: a stone post, a bowl with a band of its colour, and a flame when lit (else a dull ember).
          const lit = this.lit(E, k, now), px = u => Math.round(u * SC), x = Math.round(foot.x), y = Math.round(foot.y);
          const box = (l, t, w, h, c) => { g.fillStyle = c; g.fillRect(x + px(l), y + px(t), px(w), px(h)); };
          box(-3, -11, 6, 11, '#000'); box(-2, -10, 4, 10, '#6a6470');
          box(-6, -15, 12, 5, '#000'); box(-5, -14, 10, 3, '#8a8f99'); box(-5, -12, 10, 1, TORCH_COLOURS[k]);
          if(lit){ const f = Math.floor(now / 120) % 2; box(-4, -23 - f, 8, 9 + f, '#000'); box(-3, -22 - f, 6, 8 + f, TORCH_COLOURS[k]); box(-1, -18, 2, 3, '#fff6c0'); }
          else box(-3, -15, 6, 1, '#3a2a20');
        } else if(E.kind === 'mimic'){
          if(E.opened === k && E.state === 'fight') return;   // (the mimic itself stands there as an enemy)
          const img = DGROOM.img(E.opened === k ? SPRITES.chestOpen : SPRITES.chestClosed); if(!img) return;
          g.drawImage(img, Math.round(foot.x - 8.5 * SC), Math.round(foot.y - 16 * SC), 17 * SC, 17 * SC);
          if(E.seen && E.mimics.includes(k) && E.opened == null){ g.fillStyle = '#ff4a4a'; g.fillRect(Math.round(foot.x - SC), Math.round(foot.y - 24 * SC), 2 * SC, 4 * SC); g.fillRect(Math.round(foot.x - SC), Math.round(foot.y - 19 * SC), 2 * SC, SC * 1); }
        } else if(E.kind === 'lost' && E.state !== 'joined'){
          const img = DGROOM.workerImg(E.look, E.face ?? 0); if(!img) return;
          if(E.state === 'left') g.globalAlpha *= 0.4;
          g.drawImage(img, Math.round(foot.x - 9.5 * SC), Math.round(foot.y - 20 * SC), 19 * SC, 21 * SC);
        }
        g.globalAlpha = 1;
      }});
    }
  },
  // The map's icons for these rooms (placeholders, drawn in code).
  icons: {},
  icon(room){
    const rows = {
      puzzle: [['...O...', '..OFO..', '..OFO..', '.OFYFO.', '..OOO..', '..OSO..', '..OSO..', '.OOOOO.'], {F: '#ff6a2a', Y: '#fff6c0', S: '#8a8f99'}],
      mimic:  [['OOOOOOOOOOO', 'OBBBBBBBBBO', 'OWOWOWOWOWO', 'O.O.O.O.O.O', 'OWOWOWOWOWO', 'OBBBBBBBBBO', 'OOOOOOOOOOO'], {B: '#9a5a2a', W: '#fff'}],
      lost:   [['..OOO..', '.OYYYO.', '.OYKYO.', '..OOO..', '.OBBBO.', 'OBOBOBO', '..OBO..', '.OO.OO.'], {Y: '#ffc94a', K: '#000', B: '#4a86d8'}],
    }[room];
    if(!rows) return null;
    return this.icons[room] ||= fwArt(rows[0], {O: '#000', ...rows[1]});
  },
};
