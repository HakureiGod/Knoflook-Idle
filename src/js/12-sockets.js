import {CFG, SPRITES} from './00-settings.js';
import {S, esc, fmt, randomInt, save} from './01-basics.js';
import {buzz} from './02-mine.js';
import {renderInventory, screenBody} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {EQUIP} from './09-pond-tools-equipment.js';
import {iconSize, rarityPic, socketItems, statHtml} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {CRAFTERS, SKILLS} from './13-skills-offline.js';
// SOCKETS (the Anvil's second tab, see CFG.sockets): a small gem slot above a weapon slot, and Confirm. Tap a
// slot to choose from what you have; Confirm uses up the gem and gives the weapon 1 or 2 random changes.
export const SOCKET = {
  tab: 'make', weapon: null, gem: null, result: null,
  open: () => SKILLS.level('mining') >= CFG.sockets.level,
  tabs(){ return `<div class="seg anviltabs"><button data-anviltab="make" class="${this.tab === 'make' ? 'on' : ''}">Forge</button><button data-anviltab="socket" class="${this.tab === 'socket' ? 'on' : ''}">Socket</button></div>`; },
  weapons: () => CFG.smithing.filter(it => CFG.equipment.shapes[it.shape]?.slot === 'hand' && S.inv[it.id] > 0),
  gems: () => CFG.gems.filter(g => S.inv[g.id] > 0),
  html(){
    if(this.weapon && !(S.inv[this.weapon] > 0)) this.weapon = null;
    if(this.gem && !(S.inv[this.gem] > 0)) this.gem = null;
    const w = CFG.smithing.find(it => it.id === this.weapon), g = CFG.gems.find(x => x.id === this.gem);
    const pic = it => it ? `<img alt="" src="${it.icon}"${iconSize(it, true)}>` : '';
    return `<div class="socketbox">
        <button class="gemslot" data-sockpick="gem" aria-label="Gem">${pic(g)}</button>
        <button class="cslot" data-sockpick="weapon" aria-label="Weapon" style="background-image:url(${SPRITES.equipButton})">${pic(w)}</button>
      </div>
      <p class="sockinfo">${this.result ? this.result : w ? esc(w.name) + (g ? ' + ' + esc(g.name) : ' · pick a gem') : 'Pick a weapon and a gem'}</p>
      ${UI.buy('sockconfirm', 'Confirm', {off: !(w && g), wide: true})}`;
  },
  redraw(){ if(SCREEN.current === 'anvil'){ screenBody().innerHTML = CRAFTERS.anvil.html(); CRAFTERS.anvil.render(); } },
  // A slot tapped: a little window under it with what you have of that kind.
  choose(kind, anchor){
    const list = kind === 'gem' ? this.gems() : this.weapons();
    SLOTPOP.custom(anchor, kind === 'gem' ? 'Gem' : 'Weapon', list.length ? `<div class="poplist popin">${list.map(it => `
      <button class="poprow" data-sockchoose="${kind}:${it.id}"><img alt="" src="${it.icon}"${iconSize(it)}><span class="rtext"><b>${esc(it.name)}</b><small>×${fmt(S.inv[it.id])}</small>${kind === 'weapon' ? EQUIP.statsHtml(it) : ''}</span></button>`).join('')}</div>`
      : `<div class="stub">${kind === 'gem' ? 'You have no gems.' : 'You have no weapons to socket.'}</div>`);
  },
  pick(kind, id){ this[kind] = id; this.result = null; SLOTPOP.close(); this.redraw(); },
  // Confirm: roll the changes, use up the gem and the plain weapon, and add the socketed one.
  confirm(){
    const C = CFG.sockets, w = this.weapon, g = this.gem;
    if(!(S.inv[w] > 0) || !(S.inv[g] > 0)) return;
    const bias = C.gems[g] || {good: 0.6, lean: []}, mods = {}, all = Object.keys(C.stats);
    let pick = Math.random() * C.rarities.reduce((n, x) => n + x.weight, 0);
    const rarity = C.rarities.find(x => (pick -= x.weight) < 0) || C.rarities[0];
    for(let i = 0; i < rarity.mods; i++){
      const stat = bias.lean.length && Math.random() < 0.6 ? bias.lean[randomInt(bias.lean.length)] : all[randomInt(all.length)];
      const [from, to] = C.stats[stat];
      const value = Math.random() < bias.good + rarity.good
        ? Math.round((from + Math.random() * (to - from)) * rarity.power)          // good
        : -(1 + randomInt(Math.max(1, Math.ceil(to / 2))));                          // bad
      mods[stat] = (mods[stat] || 0) + value;
    }
    S.inv[w]--; S.inv[g]--;
    S.socketed ||= [];
    const uid = (S.socketed.reduce((m, x) => Math.max(m, x.uid), 0) || 0) + 1;
    S.socketed.push({uid, base: w, gem: g, rarity: rarity.id, mods});
    S.inv['sock' + uid] = 1;
    const item = socketItems().find(it => it.id === 'sock' + uid);
    this.result = `${rarityPic(rarity.id)}<br><b>${esc(item.name)}</b><br><span class="stats col">${Object.entries(mods).map(([k, v]) => statHtml(k, v, true)).join('')}</span>`;
    this.weapon = this.gem = null;
    buzz([20, 40, 20], 'drop');
    renderInventory(); save(); this.redraw();
  },
};
