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
export const AREAS = {
  list: [],
  add(area){ this.list.push(area); return area; },
  get(id){ return this.list.find(a => a.id === id) || null; },
  byStation(station){ return this.list.find(a => a.station === station) || null; },
  step(dt){ for(const a of this.list) a.step?.(dt); },
  update(){ for(const a of this.list) a.update?.(); },
  awayWork(){ return this.list.some(a => a.awayWork?.()); },
  away(seconds){ for(const a of this.list) a.away?.(seconds); },
};
