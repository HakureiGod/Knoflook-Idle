import {CFG} from './00-settings.js';
import {$, MOTION} from './01-basics.js';
import {AREAS} from './01c-areas.js';
import {M} from './02-mine.js';
import {CAM} from './04-movement.js';
import {DRILLPOP} from './05-mine-helpers.js';
import {INVUI, buyStation, renderInventory, screenBody, shopHome, stationForSale, stationReady} from './06-upgrades-inventory-shop.js';
import {FOREST} from './08-forest.js';
import {fwArt} from './08d-forest-world.js';
import {upgradeList} from './09-pond-tools-equipment.js';
import {make, welcomeEnd, welcomeSkip} from './10-items-pictures.js';
import {SLOTPOP} from './11-bombs-crafting.js';
import {CHEST} from './12-chests.js';
import {GACHA} from './12-gacha.js';
import {DUNGEON} from './12m-dungeon.js';
import {HUNT} from './12p-hunt.js';
import {RAID} from './12q-raid.js';
import {QUARRY} from './12s-quarry.js';
import {CRAFTERS} from './13-skills-offline.js';
import {SHEET} from './14-ui-loop.js';
// The station screens: the Furnace, Cooking and the Anvil open in this window; the forest and the pond have
// their own screens.
// ===== WINDOWS (WIN) =====
// Every window opens and closes through here, the same way: it grows from a small square (sideways, then
// down) with its contents fading in after, and shrinks back the same way when it closes.
//   Big windows: the main window (#screen: stations, Shop, Workers, rewards, chests ...) and Settings
//     (#settingsScreen), in the middle of the play area over a dark backdrop. Only one at a time.
//   Little windows (SLOTPOP, the Drill's): next to what was tapped, over everything.
// A tap outside a window closes it (see WIN.outside). Message windows (Welcome back) grow more slowly, and a
// tap inside one first shows everything at once.
export const WIN = {
  growMs: 520,        // a message window (Welcome back)
  quickMs: 280,       // every big window
  popMs: 180,         // little windows
  // Grow win open (opening) or shrink it away; done() runs after. box: the element that gets the classes
  // (the backdrop of a big window, or the little window itself).
  // Each call gets a number (win.growId): a step left over from an earlier call (a shrink still waiting to start,
  // a measure still waiting for its frame) sees a newer number and does nothing, so a window opened again while
  // the last one was closing can't be shrunk by it and stay small.
  grow(win, opening, done = () => {}, ms = this.quickMs, box = win){
    box.classList.toggle('backdropout', !opening);           // (a big window's backdrop fades in or out with it)
    const id = win.growId = (win.growId || 0) + 1, mine = () => win.growId === id;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){ box.classList.remove('growing'); win.style.visibility = ''; done(); return; }
    // (closed while still growing open: shrink from the size it had reached, so it can't finish later squashed)
    const rect = win.getBoundingClientRect();
    for(const anim of win.getAnimations()) anim.cancel();
    const small = 16 * M.px;
    box.classList.add('growing');                            // contents hidden while the window changes size, then they fade in
    MOTION.hold(ms + (opening ? 340 : 180));                 // (the pixel snap waits until it's done and the contents have faded in: see MOTION)
    const go = (w, h) => {
      if(!mine()) return;
      const frames = [{width: small + 'px', height: small + 'px'}, {width: w + 'px', height: small + 'px'}, {width: w + 'px', height: h + 'px'}];
      if(!opening) frames.reverse();
      win.style.visibility = '';
      win.animate(frames, {duration: ms, easing: 'ease-in-out', fill: opening ? 'none' : 'forwards'}).onfinish = () => {
        if(!mine()) return;
        if(opening && !box.classList.contains('fadeout')) box.classList.remove('growing');   // (not if it's closing by now)
        done();
      };
    };
    if(opening){
      // Its size is measured two frames on, once what's inside has settled (a play area sizes its picture on its
      // first frame): measured at once, it could grow to a size it then jumps away from. Hidden till then.
      win.style.visibility = 'hidden';
      requestAnimationFrame(() => requestAnimationFrame(() => go(win.offsetWidth, win.offsetHeight)));
    } else {
      win.style.width = rect.width + 'px'; win.style.height = rect.height + 'px';   // (held at that size until the shrink starts)
      setTimeout(() => go(rect.width, rect.height), Math.min(150, ms / 3));   // closing: let the contents fade out first
    }
  },
  // A big window (#screen or #settingsScreen) shown and growing open; the other big one goes.
  openBig(screen, ms = this.quickMs){
    this.reset(screen);
    screen.hidden = false;
    if(screen.id === 'screen') this.closeBig($('settingsScreen'), true); else SCREEN.close();
    if(SHEET.phone.matches) SHEET.setOpen(false);            // on phones, slide the menu down so the window shows
    queueMicrotask(() => { if(!screen.hidden) this.grow(screen.querySelector('.mwin'), true, () => {}, ms, screen); });   // (once it's filled in)
  },
  // A big window shrinking away (now: gone at once), then done().
  closeBig(screen, now = false, done = () => {}){
    if(screen.hidden) return done();
    if(now){ this.reset(screen); screen.hidden = true; return done(); }
    if(screen.classList.contains('fadeout')) return;
    screen.classList.add('fadeout');
    SLOTPOP.close();
    this.grow(screen.querySelector('.mwin'), false, () => { if(screen.classList.contains('fadeout')){ this.reset(screen); screen.hidden = true; done(); } }, this.quickMs, screen);
  },
  reset(screen){
    screen.classList.remove('fadeout', 'growing', 'backdropout');
    const win = screen.querySelector('.mwin');
    win.growId = (win.growId || 0) + 1;                      // (any step still waiting from before: dropped)
    for(const anim of win.getAnimations()) anim.cancel();
    win.style.width = win.style.height = win.style.visibility = '';   // (a size held while shrinking)
  },
  // A little window: made (class cls, html inside), growing open; and closing (shrinks, then it's gone).
  pop(cls, html){
    const el = make('div', 'row mwin slotpop ' + cls, {innerHTML: html}, document.body);   // (over everything)
    queueMicrotask(() => el.isConnected && !el.closing && this.grow(el, true, () => {}, this.popMs));
    return el;
  },
  unpop(el){
    if(!el) return;
    el.closing = true;                                       // (closed before it even began to open: it must not open after all)
    el.style.pointerEvents = 'none';
    this.grow(el, false, () => el.remove(), this.popMs);
  },
  // A tap anywhere (seen before anything else gets it): what it closes.
  outside(e){
    const t = e.target;
    if(CHEST.spinning && !$('screen').hidden) CHEST.skip?.();          // (a treasure chest opening: skip to the end)
    // A message window: the first tap shows everything at once; after that a tap outside it closes it. Never one inside:
    // this runs before the tap reaches its buttons, and a window that's closing doesn't take taps (Collect did nothing).
    if(SCREEN.message && !$('screen').hidden){
      if(performance.now() < welcomeEnd) welcomeSkip();
      else if(!$('screen').querySelector('.mwin').contains(t)) SCREEN.dismiss();
      return;
    }
    // Little windows: a tap outside them (and what they belong to) closes them.
    if(SLOTPOP.el && !t.closest('.slotpop') && !SLOTPOP.anchor?.closest('.wcard')?.contains(t) && !SLOTPOP.anchor?.contains(t)){ SLOTPOP.close(); return; }
    if(DRILLPOP.el && !t.closest('.drillpop') && performance.now() - DRILLPOP.at > 300){ DRILLPOP.close(); return; }
    // Big windows: a tap anywhere outside them (not while a treasure or ticket roll is going, nor on the
    // Inventory while picking something from it for the window, nor on the button that toggles it).
    const out = id => !$(id).hidden && !$(id).querySelector('.mwin').contains(t) && !t.closest('.slotpop');
    if(out('screen') && !FULL.on && !CHEST.spinning && !GACHA.spinning && !(INVUI.for && t.closest('.side'))) return SCREEN.shut();
    if(out('settingsScreen') && !t.closest('#settingsBtn')) return this.closeBig($('settingsScreen'));
  },
};

// Full screen (the forest and the Dungeon): the window grows to fill the whole play area, like the other play
// areas, its picture growing with it (more of it shown; the pixels stay the same size). The button left of
// the title turns it on; the X then turns it off again (a second X closes the window).
export const FULL = {
  on: false, kinds: ['forest', 'dungeon', 'hunting', 'raid', 'quarry'],
  can(){ return this.kinds.includes(SCREEN.current); },
  // The title bar's button: shown for the forest and the Dungeon, not while full screen.
  button(){
    const b = $('screenFull'); if(!b) return;
    if(!b.firstChild) b.append(make('img', '', {alt: '', src: fwArt(['WWW...WWW', 'W.......W', 'W.......W', '.........', '.........', '.........', 'W.......W', 'W.......W', 'WWW...WWW'], {W: '#fff'}).toDataURL()}));
    b.hidden = !this.can() || this.on;
  },
  set(on, now = false){
    on = !!on && this.can();
    if(on !== this.on){ this.on = on; $('screen').classList.toggle('stagefull', on); }
    this.button();
    now ? this.fitNow() : this.fit();
  },
  fit(){ requestAnimationFrame(() => this.fitNow()); },
  fitNow(){ ({forest: FOREST, dungeon: DUNGEON, hunting: HUNT, raid: RAID, quarry: QUARRY})[SCREEN.current]?.fit?.(this.on); },
};
addEventListener('resize', () => { if(FULL.on) FULL.fit(); });

// The main window: stations (the Furnace, Cooking, the Anvil ...) and everything else (the Shop, Workers,
// rewards ...). The forest, the pond, the Base and the Farm are screens of their own.
export const SCREEN = {
  // Show it: its title, what's inside, and how it behaves. current: what's in it (a station's id, 'panel', or
  // null for a message); message: grows slower, its lines come in one by one, a boss fight waits; compact: only as big as its contents.
  present(title, html, {current = 'panel', message = false, compact = false} = {}){
    shopHome();                                              // (the Shop's list back where it lives)
    $('screenTitle').textContent = title; $('screen').classList.remove('dgtitle');
    if(FULL.on){ FULL.on = false; $('screen').classList.remove('stagefull'); } $('screenFull').hidden = true;   // (a new window: not full screen)
    this.current = current; this.message = message;
    $('screenClose').hidden = false;
    screenBody().innerHTML = html;
    $('screen').classList.toggle('compact', compact);
    if(message){ WIN.reset($('screen')); $('screen').hidden = false; WIN.closeBig($('settingsScreen'), true); if(SHEET.phone.matches) SHEET.setOpen(false); }   // (it grows by itself, slower)
    else WIN.openBig($('screen'));
  },
  open(id){
    const st = CFG.stations.find(x => x.id === id);
    if(st && stationForSale(st)) return buyStation(st);      // (not bought yet: the button buys it)
    if(!st || !stationReady(st)) return;
    const area = AREAS.byStation(id);                        // a play area: its own window (see AREAS)
    if(area) return area.show();
    const C = CRAFTERS[id];
    this.present(st.name, C ? C.html() : `<div class="stub">Nothing here yet.</div>`, {current: id, compact: !!C});
    C?.render();
  },
  show(title, html){ this.present(title, html, {current: null, message: true}); },   // a message (e.g. Welcome back)
  panel(title, html){ this.present(title, html); },                                  // a window with an X
  shut(){ if(!$('screen').hidden) WIN.closeBig($('screen'), false, () => this.close()); },   // (shrinks away)
  close(){
    const was = this.current;
    if(FULL.on) FULL.set(false, true);                       // (closing from full screen: back to normal size)
    WIN.reset($('screen')); $('screen').hidden = true; this.current = null; this.message = false;
    if(was === 'forest') upgradeList();                      // (the forest closed: the mine's upgrades again)
    SLOTPOP.close();
    shopHome();
    CAM.raise();                                             // (back from being away: the view glides back now)
    if(INVUI.for){ INVUI.for = null; INVUI.pick = null; renderInventory(); }   // was choosing a recipe: back to the normal inventory
  },
  // A message (like "Welcome back") going away: shrinks back, then closes.
  dismiss(){
    this.message = false;                                    // (so further taps don't start it again)
    $('screen').classList.add('fadeout');
    WIN.grow($('screen').querySelector('.mwin'), false, () => { if($('screen').classList.contains('fadeout')) this.close(); }, WIN.growMs, $('screen'));
  },
  message: false,      // true while a message window is showing
  current: null,       // what's in the window (e.g. 'furnace'), or null
};

// ===== WOODCUTTING (the forest screen) =====
// A top-down view that covers the mine while it keeps digging underneath. You chop here too; each Worker walks in
// 8 directions to the nearest tree, chops it, and when the area's bare they all move on to a new one. Drawn on a canvas,
// in art pixels, so it matches the pixel size of everything else. The forest isn't saved yet: it's
// planted fresh each time the game starts.

// ===== THE SIDE MENU =====
// The tab in the top right slides the menu with the buttons (Settings, Shop, Equipment, Workers, Orders, Total
// Levels, Base) in from the right; it covers half the screen. Tap the tab, or drag it (or the open menu) left or
// right: the menu follows your finger. Tapping a button, the tab again, or anywhere else slides it away.
export const SIDEMENU = {
  el: $('sideMenu'),
  drag: null,          // a drag going on: where it started, how far the menu is pulled out, how fast
  ignoreClick: false,  // a drag shouldn't also count as a tap (on the tab or a button)
  open(){ return this.el.classList.contains('open'); },
  set(on){ if(on !== this.open()) MOTION.hold(260); this.el.classList.toggle('open', on); $('sideTab').setAttribute('aria-expanded', on); },   // (it slides for .22s)
  // The tab glows while a button in it does (Workers back, an order ready).
  update(){ $('sideTab').classList.toggle('ready', !!document.querySelector('#sideBody .ready:not([hidden])')); },
  // A finger or mouse goes down on the tab or the menu.
  down(e){
    this.drag = {id: e.pointerId, startX: e.clientX, startY: e.clientY, start: this.open() ? 0 : this.el.offsetWidth,
                 at: null, moved: false, lastX: e.clientX, lastTime: performance.now(), speed: 0};
  },
  // It moves: once it has gone more than 6 units sideways (more sideways than up or down), the menu follows it.
  // (Up and down on the menu: its inside scrolls instead.)
  move(e){
    const d = this.drag;
    if(!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.startX;
    if(!d.moved){
      if(Math.abs(e.clientY - d.startY) > 6 && Math.abs(e.clientY - d.startY) > Math.abs(dx)) return void (this.drag = null);
      if(Math.abs(dx) <= 6) return;
      d.moved = true; this.el.classList.add('dragging');
    }
    const now = performance.now();
    d.speed = (e.clientX - d.lastX) / Math.max(1, now - d.lastTime);
    d.lastX = e.clientX; d.lastTime = now;
    d.at = Math.min(this.el.offsetWidth, Math.max(0, d.start + dx));   // (0 = all the way out)
    this.el.style.transform = `translateX(${d.at}px)`;
  },
  // It lets go: slide open or closed (a quick flick decides, otherwise whether it's more than half out).
  up(e){
    const d = this.drag;
    if(!d || e.pointerId !== d.id) return;
    this.drag = null;
    if(!d.moved) return;
    this.ignoreClick = true;
    setTimeout(() => this.ignoreClick = false, 50);
    this.el.classList.remove('dragging');
    this.el.style.transform = '';
    this.set(Math.abs(d.speed) > 0.4 ? d.speed < 0 : d.at < this.el.offsetWidth / 2);
  },
};
SIDEMENU.el.addEventListener('pointerdown', e => SIDEMENU.down(e));
addEventListener('pointermove', e => SIDEMENU.move(e));      // follow the finger anywhere once a drag has started
addEventListener('pointerup', e => SIDEMENU.up(e));
addEventListener('pointercancel', e => SIDEMENU.up(e));
SIDEMENU.el.addEventListener('click', e => { if(SIDEMENU.ignoreClick){ e.stopPropagation(); e.preventDefault(); } }, true);   // (the end of a drag: not a tap)
$('sideTab').addEventListener('click', () => SIDEMENU.set(!SIDEMENU.open()));
$('sideBody').addEventListener('click', e => { if(e.target.closest('button')) SIDEMENU.set(false); });
// A tap outside the open menu only closes it (it doesn't also dig a block or hit a slime).
document.addEventListener('pointerdown', e => {
  if(SIDEMENU.open() && !e.target.closest('#sideMenu')){ SIDEMENU.set(false); e.stopPropagation(); e.preventDefault(); }
}, true);
