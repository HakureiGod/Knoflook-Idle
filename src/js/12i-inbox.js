import {SPRITES} from './00-settings.js';
import {$, S, esc, fmt, save} from './01-basics.js';
import {screenBody} from './06-upgrades-inventory-shop.js';
import {SCREEN} from './07-windows.js';
import {UI} from './07a-ui-kit.js';
import {iconSize, itemOf} from './10-items-pictures.js';
import {WTRAITS} from './12a2-traits.js';
import {GOALS} from './12d-health-layers-goals-collection.js';
import {DAILY} from './12j-away-daily-ascension.js';
import {MILESTONE} from './12y-mine-extras.js';
// ===== THE INBOX (the chest button in the side menu) =====
// One place for rewards. On top: everything waiting for a tap (the daily reward; treasure chests, night haul crates,
// geodes and bird's nests to open, treasure maps to use,
// goals done), each with its button. Under it: what happened lately (newest
// first): trophies, relics, collection sets, Base parts, bounties, and what came in while you were away. The
// button glows while something waits or there's news you haven't seen, and has a red blip while treasure waits
// unopened. (Notes still pop up at the top as before.)
export const INBOX = {
  max: 30,                                                   // (how many news lines are kept)
  treasure: ['chest', 'nightCrate', 'geode', 'birdNest', 'treasureMap'],   // (unopened treasure: the button's red blip)
  news(){ return S.inbox ||= []; },
  // Something worth keeping: a news line (title, text, and the picture of "it" if there is one: an item).
  add(title, text = '', it = null){
    const N = this.news(); N.unshift({t: Date.now(), title, text, icon: it?.icon || null, w: it?.iconW || 9, h: it?.iconH || 9});
    N.length = Math.min(N.length, this.max);
    S.inboxNew = (S.inboxNew || 0) + 1;
    this.render(); if(SCREEN.current === 'inbox') this.fill();
  },
  // The time away, as one news line: depth, gold and the most of what came in.
  away(away, depthFrom, gold, gained){
    const top = gained.sort((a, b) => b[1] * b[0].value - a[1] * a[0].value).slice(0, 4).map(([o, n]) => `+${fmt(n)} ${o.name}`);
    if(!(gold > 0) && !top.length) return;                   // (no rewards while away: not worth a line)
    const bits = [depthFrom !== S.depth ? `depth ${depthFrom} → ${S.depth}` : '', gold > 0 ? `+${fmt(gold)} gold` : '', ...top].filter(Boolean);
    this.add('Away for ' + away, bits.join(', '));
  },
  // What's waiting for a tap: [picture, name, how many, button attribute, button text, a note].
  waiting(){
    const out = [], item = (id, name, attr, label = 'Open') => { const n = S.inv[id] || 0; if(n > 0) out.push([itemOf(id), name, n, attr, label]); };
    for(const m of S.msPending || []) out.push([{icon: SPRITES.arrowUp, iconW: 9, iconH: 13}, `${fmt(m)} m milestone`, 0, `data-msclaim="${m}"`, 'Claim', MILESTONE.rewardText(m)]);   // (mining milestones: see MILESTONE)
    if(DAILY.ready()) out.push([{icon: SPRITES.coin, iconW: 9, iconH: 9}, `Daily reward: day ${DAILY.stepNow() + 1}`, 0, 'data-daily', 'Claim', DAILY.text(DAILY.reward(DAILY.stepNow()))]);
    item('chest', 'Treasure chests', 'data-openchest="chest"');
    item('nightCrate', 'Night haul crates', 'data-openchest="nightCrate"');
    item('treasureMap', 'Treasure maps', 'data-usemap', 'Use');
    item('geode', 'Geodes', 'data-opengeode="all"', 'Open all');
    item('birdNest', "Bird's nests", 'data-opennest="all"', 'Open all');
    for(const w of WTRAITS.offers()){ const t = WTRAITS.get(w.traits.offer); out.push([{icon: WTRAITS.pics[t.id], iconW: 7, iconH: 7}, `${w.name}: ${t.name}`, 0, `data-wtoffer="${w.id}"`, 'Choose', 'A new trait: keep it or let it go']); }
    const goals = (S.goals || []).filter(g => GOALS.done(g)).length;
    if(goals) out.push([{icon: SPRITES.coin, iconW: 9, iconH: 9}, 'Goals done', goals, 'data-inboxgo="goals"', 'Claim']);
    return out;
  },
  open(){ SCREEN.panel('Inbox', ''); SCREEN.current = 'inbox'; $('screen').classList.add('compact'); S.inboxNew = 0; this.fill(); this.render(); save(); },
  fill(){
    if(SCREEN.current !== 'inbox') return;
    const W = this.waiting();
    const wait = W.map(([it, name, n, attr, label, note]) => `<div class="brow"><img alt="" src="${it.icon}"${iconSize(it)}><span class="rtext"><b>${esc(name)}</b>${n ? `<small>×${fmt(n)}</small>` : ''}${note ? `<small>${esc(note)}</small>` : ''}</span>
      <button class="buy" ${attr}><span>${label}</span></button></div>`).join('');
    screenBody().innerHTML = `<div class="furnace inboxwin">${UI.list('Waiting', wait) || '<p class="lhead">Waiting</p><div class="stub">Nothing to open or claim.</div>'}
      <button class="buy recentbtn" data-recentloot><span>Recent Loot</span>${this.recent().length ? `<small>${this.recent().length}</small>` : ''}</button></div>`;
  },
  // What happened lately, newest first, without the times away that brought nothing (old saves have those).
  recent(){ return this.news().filter(e => !(e.title.startsWith('Away for') && (!e.text || e.text === 'Nothing new'))); },
  // The Recent Loot window: the same lines, scrolling inside a wide, not too tall box; the X closes it.
  openRecent(){
    const ago = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.floor(m / 60) + 'h ago' : Math.floor(m / 1440) + 'd ago'; };
    const news = this.recent().map(e => `<div class="brow inews">${e.icon ? `<img alt="" src="${e.icon}" style="width:calc(${e.w}*var(--sp));height:calc(${e.h}*var(--sp))">` : '<span class="noimg"></span>'}<span class="rtext"><span class="rhead"><b>${esc(e.title)}</b><small class="iago">${ago(e.t)}</small></span>${e.text ? `<small>${esc(e.text)}</small>` : ''}</span></div>`).join('');
    SCREEN.panel('Recent Loot', `<div class="furnace recentwin"><div class="recentlist">${news || '<div class="stub">Nothing yet.</div>'}</div></div>`);
    SCREEN.current = 'recent'; $('screen').classList.add('compact');
  },
  // The button: glows while something waits or there's unseen news.
  render(){
    const btn = $('inboxBtn');
    if(!btn.dataset.ready){ btn.dataset.ready = 1; btn.style.backgroundImage = `url(${SPRITES.equipButton})`; $('inboxIcon').src = SPRITES.chestClosed;
      Object.assign($('inboxIcon').style, {width: 'calc(17*var(--sp))', height: 'calc(17*var(--sp))', left: 'calc(4*var(--sp))', top: 'calc(4*var(--sp))'});
      btn.insertAdjacentHTML('beforeend', '<i class="iblip"></i>'); }
    const W = this.waiting(), key = W.map(w => w[1] + w[2]).join('|');
    btn.classList.toggle('ready', W.length > 0 || (S.inboxNew || 0) > 0);
    btn.classList.toggle('blip', this.treasure.some(id => S.inv[id] > 0) || !!(S.msPending || []).length);   // (the red blip: unopened treasure, or a milestone to claim)
    if(key !== this.key){ this.key = key; this.fill(); }     // (something opened or claimed: the list again)
  },
};
