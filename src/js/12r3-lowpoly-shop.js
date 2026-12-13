// ===== THE LOW-POLY SHOP (the fishing shop's hut in 3D, from its sprite) =====
// The fishing shop's picture (POND.shopPic) built as a small low-poly model and drawn like BOAT3D: flat-shaded
// faces, a dark outline round it, its own colours (the sprite's: red roof, wooden plank walls, the fish sign, two
// blue windows and the door with its gold knob, all on the front). It turns, so you can walk round it.
// SHOP3D.pic(angle) gives {pic, glow, below}: glow is just its windows, lit (drawn over it after dark); angle is which way its door faces as the camera sees it (0: toward you, as
// BOAT3D); below: how many picture pixels under the bottom of the picture's ground point (its middle, on the
// ground) the picture reaches. RES picture pixels to a model unit; the sprite is 32 units wide, so drawn at the
// sprite's scale ÷ RES it's the sprite's size. Pictures are kept, so each way it faces is drawn once.

export const SHOP3D = (() => {
  const RES = 2, PITCH = 0.38;
  // (the sprite's colours)
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const P = {O: hex('#2a1608'), R: hex('#8a3a2a'), r: hex('#74301f'), W: hex('#9a6a38'), w: hex('#86592e'), Y: hex('#e8d8a0'), B: hex('#3a8ad8'),
             F: hex('#e8a820'), G: hex('#8ac8e8'), D: hex('#5a3a1a'), K: hex('#ffd84a'), post: hex('#6a4420')};
  // The hut: walls x -14..14, z -9..9 (the door's side: +z), 17 high; a gable roof over it, overhanging a little.
  const X = 14, Z = 9, HW = 17, EAVE = 16.4, RIDGE = 24, OX = 15.6, OZ = 10.4;
  const tris = [];   // {p: [3 points], paint(u, v) → colour, uv: [3 [u, v]]}
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // A flat face (a quad as two triangles), facing away from "inside"; uv(point) gives where on the face's picture a
  // point is, and paint(u, v) that pixel's colour.
  const quad = (pts, inside, uv, paint) => {
    for(const [a, b, c] of [[pts[0], pts[1], pts[2]], [pts[0], pts[2], pts[3]]].filter(t => t[2])){
      const n = cross(sub(b, a), sub(c, a)); if(Math.hypot(...n) < 1e-6) continue;
      const mid = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3], p = dot(n, sub(mid, inside)) < 0 ? [a, c, b] : [a, b, c];
      tris.push({p, uv: p.map(uv), paint});
    }
  };
  const C0 = [0, 7, 0];
  // Planks: a board every 2 units up, light and dark in turn.
  const planks = (u, v) => Math.floor(v / 2) % 2 ? P.w : P.W;
  const inRect = (u, v, x0, x1, y0, y1) => u >= x0 && u < x1 && v >= y0 && v < y1;
  const framed = (u, v, x0, x1, y0, y1, inner) => inRect(u, v, x0, x1, y0, y1) ? (inRect(u, v, x0 + 0.8, x1 - 0.8, y0 + 0.8, y1 - 0.8) ? inner : P.O) : null;
  // The front (the sprite): the door in the middle, a window each side, the fish sign above the door.
  const front = (u, v) => {
    if(inRect(u, v, -2.6, 2.6, 0, 8.6)){ if(!inRect(u, v, -1.8, 1.8, 0, 7.8)) return P.O; return inRect(u, v, 0.6, 1.4, 3.6, 4.6) ? P.K : P.D; }   // (the door, its knob)
    const win = framed(u, v, -11.5, -6.5, 4.5, 9.5, P.G) || framed(u, v, 6.5, 11.5, 4.5, 9.5, P.G); if(win) return win;
    if(inRect(u, v, -5.5, 5.5, 9.4, 14.6)){   // (the sign: a pale frame, blue inside, an orange fish)
      if(!inRect(u, v, -4.7, 4.7, 10.2, 13.8)) return P.Y;
      const fx = (u + 0.6) / 2.8, fy = (v - 12) / 1.3, body = fx * fx + fy * fy < 1, tail = u > 1.8 && u < 3.6 && Math.abs(v - 12) < (u - 1.8) * 0.75;
      return body || tail ? P.F : P.B; }
    return Math.abs(u) > X - 0.8 ? P.post : planks(u, v);
  };
  const side = (u, v) => framed(u, v, -3, 3, 5, 10, P.G) || (Math.abs(u) > Z - 0.8 ? P.post : planks(u, v));
  const back = (u, v) => Math.abs(u) > X - 0.8 ? P.post : planks(u, v);
  const shingles = (u, v) => Math.floor(v / 1.6) % 2 ? P.r : P.R;
  // The walls.
  quad([[-X, 0, Z], [X, 0, Z], [X, HW, Z], [-X, HW, Z]], C0, p => [p[0], p[1]], front);
  quad([[-X, 0, -Z], [X, 0, -Z], [X, HW, -Z], [-X, HW, -Z]], C0, p => [p[0], p[1]], back);
  for(const s of [-1, 1]) quad([[s * X, 0, -Z], [s * X, 0, Z], [s * X, HW, Z], [s * X, HW, -Z]], C0, p => [p[2], p[1]], side);
  // The gables (the triangles under the roof at each end), and the roof: two slopes, overhanging, with an underside.
  for(const s of [-1, 1]) quad([[s * X, HW, -Z], [s * X, HW, Z], [s * X, RIDGE - 0.6, 0]], C0, p => [p[2], p[1]], planks);
  for(const s of [-1, 1]){
    const eave = [[-OX, EAVE, s * OZ], [OX, EAVE, s * OZ]], ridge = [[OX, RIDGE, 0], [-OX, RIDGE, 0]];
    quad([...eave, ...ridge], [0, 0, 0], p => [p[0], Math.hypot(p[1] - EAVE, p[2] - s * OZ)], shingles);   // (the top: lit)
    quad([[-OX, EAVE - 0.9, s * OZ], [OX, EAVE - 0.9, s * OZ], [OX, RIDGE - 0.9, 0], [-OX, RIDGE - 0.9, 0]], [0, 40, 0], p => [p[0], p[1]], () => P.D);   // (underneath)
    quad([[-OX, EAVE, s * OZ], [OX, EAVE, s * OZ], [OX, EAVE - 0.9, s * OZ], [-OX, EAVE - 0.9, s * OZ]], [0, EAVE, 0], p => [p[0], p[1]], () => P.r);   // (its edge)
  }
  const L = (() => { const v = [-0.45, 0.8, 0.45], l = Math.hypot(...v); return v.map(x => x / l); })();   // (the light the boat and the blob have)
  const cache = new Map();
  function render(angle){
    const R = RES, W = Math.ceil(46 * R), H = Math.ceil(42 * R), GROUND = H - Math.round(12 * R);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), img = g.createImageData(W, H), px = img.data, zb = new Float32Array(W * H).fill(Infinity), win = new Uint8Array(W * H);
    const ca = Math.cos(angle), sa = Math.sin(angle), cp = Math.cos(PITCH), sp = Math.sin(PITCH), CX = W / 2;
    const toWorld = ([x, y, z]) => [(x * ca + z * sa) * R, y * R, (-x * sa + z * ca) * R];
    const toScreen = ([x, y, z]) => [CX + x, GROUND - (y * cp - z * sp), -y * sp - z * cp];
    const view = [0, sp, cp];
    for(const t of tris){
      const w = t.p.map(toWorld), n0 = cross(sub(w[1], w[0]), sub(w[2], w[0])), nl = Math.hypot(...n0); if(nl < 1e-6) continue;
      const n = n0.map(v => v / nl); if(dot(n, view) <= 0) continue;   // (facing away: hidden)
      const lum = dot(n, L), k = lum > 0.6 ? 1.12 : lum > 0.15 ? 1 : lum > -0.3 ? 0.84 : 0.7;
      const s = w.map(toScreen), uv = t.uv;
      const x0 = Math.max(0, Math.floor(Math.min(s[0][0], s[1][0], s[2][0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(s[0][0], s[1][0], s[2][0])));
      const y0 = Math.max(0, Math.floor(Math.min(s[0][1], s[1][1], s[2][1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(s[0][1], s[1][1], s[2][1])));
      const area = (s[1][0] - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (s[1][1] - s[0][1]); if(Math.abs(area) < 1e-6) continue;
      for(let y = y0; y <= y1; y++) for(let x = x0; x <= x1; x++){
        const qx = x + 0.5, qy = y + 0.5;
        const w0 = ((s[1][0] - qx) * (s[2][1] - qy) - (s[2][0] - qx) * (s[1][1] - qy)) / area, w1 = ((s[2][0] - qx) * (s[0][1] - qy) - (s[0][0] - qx) * (s[2][1] - qy)) / area, w2 = 1 - w0 - w1;
        if(w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
        const z = w0 * s[0][2] + w1 * s[1][2] + w2 * s[2][2], i = y * W + x; if(z >= zb[i]) continue;
        // (flat on screen, so the face's picture is spread straight across it: close enough at this size)
        const c = t.paint(w0 * uv[0][0] + w1 * uv[1][0] + w2 * uv[2][0], w0 * uv[0][1] + w1 * uv[1][1] + w2 * uv[2][1]);
        zb[i] = z; win[i] = c === P.G ? 1 : 0; px[i * 4] = Math.min(255, c[0] * k); px[i * 4 + 1] = Math.min(255, c[1] * k); px[i * 4 + 2] = Math.min(255, c[2] * k); px[i * 4 + 3] = 255;
      }
    }
    // The outline: every empty pixel touching the hut goes dark (the sprite's outline colour).
    const solid = i => px[i * 4 + 3] === 255, edge = [];
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ const i = y * W + x; if(solid(i)) continue;
      if((x > 0 && solid(i - 1)) || (x < W - 1 && solid(i + 1)) || (y > 0 && solid(i - W)) || (y < H - 1 && solid(i + W))) edge.push(i); }
    for(const i of edge){ px[i * 4] = P.O[0]; px[i * 4 + 1] = P.O[1]; px[i * 4 + 2] = P.O[2]; px[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    // The windows lit from inside: warm light, brighter in their middle.
    const gl = document.createElement('canvas'); gl.width = W; gl.height = H; const gg = gl.getContext('2d'), gi = gg.createImageData(W, H), gp = gi.data;
    for(let i = 0; i < W * H; i++) if(win[i]){ const mid = win[i - 1] && win[i + 1] && win[i - W] && win[i + W];
      gp[i * 4] = 255; gp[i * 4 + 1] = mid ? 226 : 196; gp[i * 4 + 2] = mid ? 140 : 96; gp[i * 4 + 3] = 255; }
    gg.putImageData(gi, 0, 0);
    return {pic: cv, glow: gl, below: H - GROUND, res: R};
  }
  const TURNS = 48;
  return {
    TURNS, RES,
    turn(angle){ return ((Math.round(angle / (Math.PI * 2) * TURNS) % TURNS) + TURNS) % TURNS; },
    pic(angle){ const k = this.turn(angle); let c = cache.get(k); if(!c) cache.set(k, c = render(k / TURNS * Math.PI * 2)); return c; },
  };
})();
