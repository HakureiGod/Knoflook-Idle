import {CFG, spriteCut} from './00-settings.js';
import {make} from './10-items-pictures.js';
import {DGROOM} from './12l-dungeon-room.js';
import {DUNGEON} from './12m-dungeon.js';
import {DGEVENT} from './12m2-dungeon-events.js';
// ----- THE DUNGEON MAP (the Map button in a run opens it) -----
// A row for each set of 5 floors (ending in a boss) so far: floors behind you show what room they were, the one
// you're on has your party marker, the ones ahead a "?", and the boss floor (bigger, red frame) its crown. "2 to
// the boss" on top, floor numbers under each square; the path in the floor theme's colour. Between floors, two
// branches lead from where you are to the two doorways' icons and join again at the next floor. Picking a
// doorway: the marker hops along to the next square (while the party walks out).
// It's a canvas like the room (one art pixel = one canvas pixel), timed by the room's clock (DGROOM.clock).
export const DGMAP = {
  W: 140, H: 49,
  gap: 29,                  // squares: this far apart, their middles this far down
  hopTime: 1.1,                     // seconds for the marker to hop to the next floor
  canvas: null, g: null, move: null,

  view(){
    if(this.canvas) return this.canvas;
    const c = this.canvas = make('canvas', 'dmapc', {width: this.W, height: this.H});
    c.style.width = `calc(${this.W}*var(--sp))`; c.style.height = `calc(${this.H}*var(--sp))`;
    this.g = c.getContext('2d');
    return c;
  },
  // Your icons for each kind of room (and "?" for floors ahead): where each is on your sheet (x, y, w, h).
  icons: {
    fight: [0, 0, 17, 15], elite: [19, 3, 12, 12], treasure: [34, 4, 14, 11], merchant: [49, 1, 13, 14], unknown: [63, 7, 8, 8],
    trap: [72, 8, 13, 7], rest: [86, 3, 10, 12], boss: [97, 5, 14, 10], shrine: [112, 4, 13, 11],
  },
  pics: {},
  icon(room){ if(!this.icons[room] && DGEVENT.icon(room)) return DGEVENT.icon(room);   // (puzzle and event rooms: placeholders)
    const id = this.icons[room] ? room : 'fight'; return this.pics[id] ||= spriteCut('dungeonIcons', ...this.icons[id]); },
  // The 5 floors around floor f: the first one, and the boss's.
  cycle(f){ const n = CFG.dungeon.boss.every, start = f - (f - 1) % n; return {start, boss: start + n - 1}; },
  x(k){ return 12 + k * this.gap; },   // (square k's middle)

  // Picking a doorway: from floor "from", starting when the party walks out (after the chest's sparkles if any).
  moved(from, delay){ this.move = {from, t0: DGROOM.clock + delay}; },
  rowH: 50, head: 15,               // each set of 5 floors: a row this tall, under the "2 to the boss" line

  // The whole map: a row for each set of 5 floors so far (the newest at the bottom), the countdown on top.
  draw(){
    const c = this.canvas, R = DUNGEON.run; if(!c || !c.isConnected || !R) return;
    const rows = Math.floor((R.floor - 1) / CFG.dungeon.boss.every) + 1, H = this.head + rows * this.rowH;
    if(c.height !== H){ c.height = H; c.style.height = `calc(${H}*var(--sp))`; }
    const g = this.g, now = DGROOM.clock;
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; g.clearRect(0, 0, this.W, H);
    // Moving on: the marker hops from the floor before (within the same row; into a new row it's just there).
    let from = R.floor, f = 1;
    const M = this.move;
    if(M && M.from !== R.floor && this.cycle(M.from).start === this.cycle(R.floor).start){
      const t = (now - M.t0) / 1000;
      if(t < 0) from = M.from, f = 0;
      else if(t < this.hopTime){ from = M.from; f = t / this.hopTime; }
      else this.move = null;
    } else this.move = null;
    const {boss} = this.cycle(R.floor), left = boss - R.floor;
    const text = left <= 0 ? 'BOSS FLOOR!' : left === 1 ? 'BOSS NEXT!' : `${left} TO THE BOSS`;
    const top = DGROOM.popPic(text, left <= 1 ? '#ff6a6a' : '#ffffff');
    if(top) g.drawImage(top, Math.round(this.W / 2 - top.width / 2), 1);
    for(let r = 0; r < rows; r++) this.strip(r * CFG.dungeon.boss.every + 1, this.head + r * this.rowH, from, f, R);
  },
  // One row: the 5 floors from "start", drawn at height oy; the marker (on the run's own row) going from floor
  // "from" to the run's floor (f = how far, 0 to 1).
  strip(start, oy, from, f, R){
    const g = this.g, boss = start + CFG.dungeon.boss.every - 1, cy = oy + 25, here = R.floor, mine = here >= start && here <= boss;
    const tint = DUNGEON.theme(start).tint || '#8a93a6';
    const sq = k => ({x: this.x(k), s: start + k === boss ? 21 : 19});
    // The path.
    g.fillStyle = tint;
    for(let k = 0; k < 4; k++){ const a = sq(k), b = sq(k + 1); g.fillRect(a.x, cy - 1, b.x - a.x, 2); }
    // The fork (your row, between floors): to the two doorways' icons, joining again at the next floor.
    let forks = null;
    const doors = mine && !this.move && R.phase !== 'fight' ? (R.doors || []) : [], k0 = here - start;
    if(doors.length && k0 < 4){
      const a = sq(k0), b = sq(k0 + 1), mx = Math.round((a.x + b.x) / 2), ys = doors.length > 1 ? [cy - 18, cy + 18] : [cy - 18];   // (above and below the squares)
      g.clearRect(a.x + 10, cy - 1, b.x - a.x - 20, 2);
      for(const y of ys){ g.fillStyle = tint; this.line(a.x + 10, cy, mx, y); this.line(mx, y, b.x - 10, cy); }
      forks = () => doors.forEach((d, i) => { const ic = this.icon(d); g.drawImage(ic, Math.round(mx - ic.width / 2), Math.round(ys[i] - ic.height / 2)); });   // (drawn over the squares)
    }
    // The squares, with the floor numbers underneath.
    for(let k = 0; k < 5; k++){
      const fl = start + k, {x, s} = sq(k), x0 = Math.round(x - s / 2), y0 = Math.round(cy - s / 2), isBoss = fl === boss;
      g.fillStyle = isBoss ? '#d83a3a' : '#000'; g.fillRect(x0, y0, s, s);
      g.fillStyle = fl <= here ? '#2a2733' : '#14121a'; g.fillRect(x0 + 1, y0 + 1, s - 2, s - 2);
      const room = R.path?.[fl - 1] || (fl < here ? 'fight' : null);
      const ic = isBoss ? this.icon('boss') : fl <= here && room ? this.icon(room) : this.icon('unknown');
      g.drawImage(ic, Math.round(x - ic.width / 2), Math.round(cy - ic.height / 2));
      const num = DGROOM.popPic(String(fl), fl === here ? '#ffd84a' : '#ffffff');
      if(num) g.drawImage(num, Math.round(x - num.width / 2), oy + 37);
    }
    forks?.();
    // The party marker (the miner, a placeholder square), hopping from one square to the next.
    if(!mine) return;
    const a = sq((from >= start ? from : here) - start), b = sq(here - start), x = a.x + (b.x - a.x) * f;
    const hop = f > 0 && f < 1 ? Math.abs(Math.sin(f * Math.PI * 3)) * 5 : 0;
    const mx = Math.round(x - 3), my = Math.round(cy - 3 - hop);
    g.fillStyle = '#000'; g.fillRect(mx - 1, my - 1, 8, 8); g.fillStyle = '#ffc94a'; g.fillRect(mx, my, 6, 6);
  },
  // A 1-pixel line from (x0, y0) to (x1, y1), drawn pixel by pixel (crisp).
  line(x0, y0, x1, y1){
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    for(let i = 0; i <= n; i++) this.g.fillRect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), 1, 1);
  },
};
