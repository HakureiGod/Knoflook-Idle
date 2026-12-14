// ===== PLAY AREAS: ONE LIST =====
// Every play area on the Surface tab (the forest, the lake, the farm, the ranch, the hunting grounds, the Dungeon,
// the raid, the quarry) adds itself here with the same parts, and the rest of the game goes through this list
// instead of naming each area:
//   id        the area's name in the code
//   station   its entry in CFG.stations (the Surface tab's card that opens it)
//   show()    open it
//   step(dt)  every frame, whichever window is open (dt in seconds)
//   update()  every refresh (10 times a second): time that passed by the clock (crops growing, a cart filling,
//             traps catching), also after the game was closed
//   awayWork() true when it has work to catch up on after the game was closed (shows the Welcome back summary)
//   away(s)   catch up on s seconds the game was closed, quietly (OFFLINE.catchUp: nothing is drawn)
// All parts but id are optional. A new area: AREAS.add({...}) at the end of its file.
// ===== ERRORS: the last few things that went wrong =====
// Kept so a part of the game that breaks can't take the rest with it unnoticed: shown in Settings → Bug report
// (#errList) and sent along with a bug report. Errors anywhere on the page land here too.
export const ERRLOG = {
  list: [], max: 6,
  add(e, where = ''){
    const msg = String(e?.message || e || 'error').slice(0, 160), at = String(e?.stack || '').split('\n').find(l => /\d+:\d+/.test(l))?.trim().slice(0, 80) || '';
    const last = this.list[this.list.length - 1], text = `${where ? where + ': ' : ''}${msg}${at ? ' (' + at.replace(/^at /, '') + ')' : ''}`;
    if(last?.text === text){ last.n++; last.t = Date.now(); } else { this.list.push({text, n: 1, t: Date.now()}); if(this.list.length > this.max) this.list.shift(); }
    this.show();
  },
  text(){ return this.list.map(x => `${x.text}${x.n > 1 ? ' ×' + x.n : ''}`).join('\n'); },
  show(){ const el = document.getElementById('errList'); if(el) el.textContent = this.list.length ? 'Recent errors:\n' + this.text() : ''; },
};
addEventListener('error', e => ERRLOG.add(e.error || e.message, 'page'));
addEventListener('unhandledrejection', e => { const r = e.reason; if(r && !/offline|network|fetch/i.test(String(r.message || r))) ERRLOG.add(r, 'promise'); });

export const AREAS = {
  list: [],
  add(area){ this.list.push(area); return area; },
  get(id){ return this.list.find(a => a.id === id) || null; },
  byStation(station){ return this.list.find(a => a.station === station) || null; },
  step(dt){ for(const a of this.list){ try { a.step?.(dt); } catch(e){ ERRLOG.add(e, a.id); } } },   // (one area breaking can't stop the others)
  update(){ for(const a of this.list) a.update?.(); },
  awayWork(){ return this.list.some(a => a.awayWork?.()); },
  away(seconds){ for(const a of this.list) a.away?.(seconds); },
};
