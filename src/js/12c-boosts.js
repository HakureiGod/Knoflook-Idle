import {CFG} from './00-settings.js';
import {$, S, esc, save, setHTML} from './01-basics.js';
import {BOSS} from './03-boss.js';
import {renderInventory} from './06-upgrades-inventory-shop.js';
import {AWAY} from './12j-away-daily-ascension.js';
// ===== BOOSTS (CFG.boosts) =====
// Short bursts from treasure chests: use one from the Inventory and its effect is on for its seconds (shown at
// the bottom of the play area, with the time left). S.boosts = {effect: when it ends}. Real time, so one used
// just before closing the game runs out while it's closed.
export const BOOSTS = {
  // How much an effect multiplies things right now (1 when it's off).
  mult(effect){ const end = S.boosts?.[effect]; if(!(end > Date.now())) return 1; return CFG.boosts.find(b => b.effect === effect)?.mult || 1; },
  use(id){
    const b = CFG.boosts.find(x => x.id === id);
    if(!b || !(S.inv[id] > 0)) return;
    S.inv[id]--;
    const B = S.boosts ||= {}, now = Date.now();
    B[b.effect] = Math.max(now, B[b.effect] || 0) + b.seconds * 1000;   // (already on: more time)
    BOSS.note(b.name + '!', b.desc.replace('{m}', b.mult));
    save(); renderInventory(); this.hud();
  },
  // The little row at the bottom of the play area: each boost that's on, with its time left.
  // The row at the bottom of the play area: each boost on as a small frame (its picture, the time left under it;
  // hold it for what it does), then a treasure map's event (see AWAY.hud). Rested and a rumor: the side menu.
  hud(){
    const el = $('boostHud'), now = Date.now(), time = s => s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : s + 's';
    const on = CFG.boosts.filter((b, i, all) => S.boosts?.[b.effect] > now && all.findIndex(x => x.effect === b.effect) === i), more = AWAY.hud();
    el.hidden = !on.length && !more.length;
    setHTML(el, on.map(b => `<span class="boost mini" data-info="boost:${b.id}"><img alt="${esc(b.name)}" src="${b.icon}" style="width:calc(${b.iconW || 9}*var(--sp));height:calc(${b.iconH || 10}*var(--sp))"><small>${time(Math.ceil((S.boosts[b.effect] - now) / 1000))}</small></span>`).join('')
      + more.map(([text, key]) => `<span class="boost" data-info="${key}">${esc(text)}</span>`).join(''));
    AWAY.side();
  },
};
