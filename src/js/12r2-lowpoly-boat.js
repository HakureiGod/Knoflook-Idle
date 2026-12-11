// ===== THE LOW-POLY BOAT (a 3D placeholder for the rowing boat, in the low-poly blob's style) =====
// A small wooden rowing boat drawn the same way as BLOB3D: flat-shaded faces, a dark outline round it, one art
// pixel per pixel. Open on top, so you see inside it (darker wood), with a seat and two oars. It turns to face any
// way, so a boat seen from the side is long and one seen from behind is short and deep.
// BOAT3D.pic(angle, near, size) gives {pic, seat: [x, y]}: angle is which way its bow points as seen by the camera (0:
// toward you, π/2: right, like BLOB3D); near: only the side nearest the camera (drawn over whoever sits in it, so
// they sit down inside it); size: bigger, with more pixels (as BLOB3D's); seat: where someone sits, in the picture. A placeholder: about the old sprite's size.
// Pictures are kept, so each way it faces is drawn once.

export const BOAT3D = (() => {
  const W0 = 48, H0 = 36, PITCH = 0.42, SX = 1.4, SZ = 1.15;   // (SX, SZ: the model stretched wider and longer: room for a round rider)   // (the picture at size 1; seen from a little more above than the blob: you look down on boats)
  const C = {
    out: [[196, 140, 82], [164, 112, 60], [134, 88, 46], [104, 66, 34]],   // (the hull outside: lit to dark)
    in:  [[120, 78, 40], [98, 62, 32]],                                        // (inside: in its own shade)
    seat: [[214, 160, 98], [176, 124, 70]], rim: [232, 196, 140], oar: [92, 60, 30], blade: [150, 104, 58], line: [52, 30, 14],
  };
  const tris = [];   // {p, col: 'hull' | 'seat', near: on the hull's outside}
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // A face, wound so its normal points away from "inside" (the outside of the hull).
  const face = (a, b, c, col, inside) => {
    const n = cross(sub(b, a), sub(c, a)); if(Math.hypot(...n) < 1e-6) return;
    const mid = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    tris.push({p: dot(n, sub(mid, inside)) < 0 ? [a, c, b] : [a, b, c], col});
  };
  const quad = (a, b, c, d, col, inside) => { face(a, b, c, col, inside); face(a, c, d, col, inside); };
  // The hull: cross-sections from the stern (back, -z) to the bow (front, +z): [z, half-width at the top, at the
  // bottom, the bottom's height, the top's height]. The top rises toward the bow; the bow comes to a point.
  const st = [[-12, 5, 3.6, 1.2, 5.4], [-6, 6.4, 4.4, 0, 5], [1, 6.6, 4.2, 0, 5], [7, 5.2, 2.6, 0.4, 5.4], [11, 2.6, 0.9, 1.2, 6], [13.6, 0.2, 0.1, 2.4, 6.8]];
  const sec = st.map(([z, tw, bw, by, ty]) => [[-tw, ty, z], [-bw, by, z], [bw, by, z], [tw, ty, z]]);
  for(let i = 0; i < sec.length - 1; i++){ const a = sec[i], b = sec[i + 1], inside = [0, 7, (st[i][0] + st[i + 1][0]) / 2];
    for(let k = 0; k < 3; k++) quad(a[k], a[k + 1], b[k + 1], b[k], 'hull', inside); }   // (the left side, the bottom, the right side)
  quad(...sec[0], 'hull', [0, 3, 0]);   // (the flat stern)
  // The seat: a plank across the middle (a thin box), where the rower sits.
  { const y0 = 3.2, y1 = 3.9, z0 = -2.2, z1 = 1.2, x = 5.9, box = [0, 3.5, -0.5];
    const p = (sx, y, z) => [sx * x, y, z];
    quad(p(-1, y1, z0), p(1, y1, z0), p(1, y1, z1), p(-1, y1, z1), 'seat', box);
    quad(p(-1, y0, z1), p(1, y0, z1), p(1, y1, z1), p(-1, y1, z1), 'seat', box);
    quad(p(-1, y0, z0), p(1, y0, z0), p(1, y1, z0), p(-1, y1, z0), 'seat', box); }
  const SEAT = [0, 4, -0.5];
  // The rim along the top edge, and the oars resting out over each side (lines, like the blob's antenna).
  const rimL = sec.map(s => s[0]), rimR = sec.map(s => s[3]);
  const oars = [-1, 1].map(s => [[s * 3.5, 5.6, -0.6], [s * 6.6, 5.4, -1.2], [s * 13, 2.2, -4.4]]);
  const blades = [-1, 1].map(s => [[s * 11.6, 2.9, -3.8], [s * 14.4, 1.4, -5.2]]);

  const L = (() => { const v = [-0.45, 0.8, 0.45], l = Math.hypot(...v); return v.map(x => x / l); })();   // (the same light as the blob)
  const cache = new Map();
  function render(angle, nearOnly, size){
    const W = Math.ceil(W0 * size), H = Math.ceil(H0 * size), GROUND = H - Math.round(9 * size);   // (room below: its near end hangs lower)
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), img = g.createImageData(W, H), px = img.data, zb = new Float32Array(W * H).fill(Infinity);
    const ca = Math.cos(angle), sa = Math.sin(angle), cp = Math.cos(PITCH), sp = Math.sin(PITCH), CX = W / 2;
    const toWorld = ([x, y, z]) => { x *= SX; z *= SZ; return [(x * ca + z * sa) * size, y * size, (-x * sa + z * ca) * size]; };
    const toScreen = ([x, y, z]) => [CX + x, GROUND - (y * cp - z * sp), -y * sp - z * cp];
    const view = [0, sp, cp];
    const put = (x, y, z, rgb) => { if(x < 0 || y < 0 || x >= W || y >= H) return; const i = y * W + x; if(z >= zb[i]) return; zb[i] = z; px[i * 4] = rgb[0]; px[i * 4 + 1] = rgb[1]; px[i * 4 + 2] = rgb[2]; px[i * 4 + 3] = 255; };
    const line = (pts, rgb, bias) => { const s = pts.map(toWorld).map(toScreen);
      for(let k = 1; k < s.length; k++){ const a = s[k - 1], b = s[k], n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))));
        for(let j = 0; j <= n; j++){ const u = j / n; put(Math.floor(a[0] + (b[0] - a[0]) * u), Math.floor(a[1] + (b[1] - a[1]) * u), a[2] + (b[2] - a[2]) * u + bias, rgb); } } };
    const seatZ = toScreen(toWorld(SEAT))[2];
    for(const t of tris){
      const w = t.p.map(toWorld), n0 = cross(sub(w[1], w[0]), sub(w[2], w[0])), nl = Math.hypot(...n0); if(nl < 1e-6) continue;
      let n = n0.map(v => v / nl); const outside = dot(n, view) > 0;
      if(!outside) n = n.map(v => -v);   // (seen from inside: the hull's inner face; a plank's back: its other side)
      const s = w.map(toScreen);
      // (near only: the hull's outside on the camera's side of the seat, which hides the rower's legs)
      if(nearOnly && !(t.col === 'hull' && outside && (s[0][2] + s[1][2] + s[2][2]) / 3 < seatZ)) continue;
      const b = dot(n, L), rgb = t.col === 'seat' ? C.seat[b > 0.3 ? 0 : 1] : outside ? C.out[b > 0.7 ? 0 : b > 0.2 ? 1 : b > -0.3 ? 2 : 3] : C.in[b > 0.2 ? 0 : 1];
      const x0 = Math.max(0, Math.floor(Math.min(s[0][0], s[1][0], s[2][0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(s[0][0], s[1][0], s[2][0])));
      const y0 = Math.max(0, Math.floor(Math.min(s[0][1], s[1][1], s[2][1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(s[0][1], s[1][1], s[2][1])));
      const area = (s[1][0] - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (s[1][1] - s[0][1]); if(Math.abs(area) < 1e-6) continue;
      for(let y = y0; y <= y1; y++) for(let x = x0; x <= x1; x++){
        const qx = x + 0.5, qy = y + 0.5;
        const w0 = ((s[1][0] - qx) * (s[2][1] - qy) - (s[2][0] - qx) * (s[1][1] - qy)) / area, w1 = ((s[2][0] - qx) * (s[0][1] - qy) - (s[0][0] - qx) * (s[2][1] - qy)) / area, w2 = 1 - w0 - w1;
        if(w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
        put(x, y, w0 * s[0][2] + w1 * s[1][2] + w2 * s[2][2], rgb);
      }
    }
    if(!nearOnly){ line(rimL, C.rim, -0.3); line(rimR, C.rim, -0.3); for(const o of oars) line(o, C.oar, -0.2); for(const b of blades) line(b, C.blade, -0.2); }
    // The outline: every empty pixel touching the boat goes dark.
    const solid = i => px[i * 4 + 3] === 255, edge = [];
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ const i = y * W + x; if(solid(i)) continue;
      if((x > 0 && solid(i - 1)) || (x < W - 1 && solid(i + 1)) || (y > 0 && solid(i - W)) || (y < H - 1 && solid(i + W))) edge.push(i); }
    for(const i of edge){ px[i * 4] = C.line[0]; px[i * 4 + 1] = C.line[1]; px[i * 4 + 2] = C.line[2]; px[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    const seat = toScreen(toWorld(SEAT));
    return {pic: cv, seat: [Math.round(seat[0]), Math.round(seat[1])]};
  }
  const TURNS = 48;   // (how many ways it can face: kept pictures)
  return {
    TURNS,
    // Which of the kept ways angle is nearest (for keying pictures made from it).
    turn(angle){ return ((Math.round(angle / (Math.PI * 2) * TURNS) % TURNS) + TURNS) % TURNS; },
    pic(angle, near = false, size = 1){
      size = Math.round(size * 8) / 8;   // (in eighths, so few pictures are kept)
      const k = this.turn(angle), key = k + (near ? 'n' : '') + size;
      let c = cache.get(key); if(!c) cache.set(key, c = render(k / TURNS * Math.PI * 2, near, size));
      return c;
    },
  };
})();
