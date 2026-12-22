// ===== HOW CROPS LOOK AS THEY GROW (on the Farm, see FARMING) =====
// Every crop has 4 stages: a sprout, a young plant, a nearly grown one (its fruit still green) and the ripe one, which
// fills its plot. A stage is a few plants (small pictures of letters, below) put together into one picture of the
// whole plot, with a black outline round each plant; made once and kept. Placeholder art until there are sprites.
// Letters: l G g = light, normal and dark green; B b = brown (dark: b); S = straw; W = white; L M D = the crop's own
// light, main and dark colour (green while it isn't ripe).
export const CROPART = {
  W: 32, H: 34, BASE: 25,                                    // (the picture's size; the plot's middle is this far down)
  STAGES: 4,
  GREENS: {l: '#8fdc5e', G: '#4fae3f', g: '#2f7a30', B: '#9a6b3a', b: '#6a4826', S: '#d9b44a', W: '#fff'},
  // Where the plants of a plot stand (from its middle, in art pixels; the back ones first).
  SPOTS: {four: [[0, -4], [-7, 0], [7, 0], [0, 4]], three: [[0, -4], [-7, 2], [7, 2]], one: [[0, 3]], vine: [[-8, -2], [8, -2], [-7, 4], [8, 4]]},

  sprout: ['l.l', 'GlG', '.g.'],
  sapling: ['.l.', 'lGl', '.B.', '.B.'],
  tuft: ['.l..l', 'lG.Gl', '.GGG.', '..g..'],
  blades: ['l.l.l', 'G.G.G', 'GGGGG', '.GgG.'],
  youngTree: ['..lGl..', '.lGGGg.', 'lGGGGGg', '.GGGgg.', '..gBg..', '...B...', '...B...'],
  wheat: ['.LM..LM.', '.MD.LMD.', '.LM.MDLM', 'LMD.LMMD', 'MD.SMDLM', '.S.S.SMD', '.S.SS.S.', '.GSGSGS.', '..gGgG..'],
  corn: ['...S...', '..SlS..', 'l..G..l', '.G.GLMG', '..GGMM.', 'l..GLM.', '.GGGMM.', '..LMG.l', '..MMGG.', '..LMG..', '...G...', '...g...'],
  carrot: ['l..l.l.', '.Gl.Gl.', 'l.GGG..', '.GGgG.l', '..LMM..', '..MMD..'],
  potato: ['.lGl.W.', 'lGGGGG.', '.GGgGGl', 'gGGgGG.', 'LM.LMLM', 'MD.MDMD'],
  onion: ['l.l..', 'G.Gl.', '.GGG.', '..G..', '.LMM.', 'LMMMD', '.MMD.'],
  tomato: ['...B...', '.lGBGl.', 'lGLMBG.', 'GGMDGGl', '.GBGLM.', 'lLMGMDG', 'GMDGBGG', '.GGgGg.', '...B...'],
  youngCabbage: ['..ll..', '.lMMl.', 'lMLLMl', 'GgMMgG', '.gggg.'],
  cabbage: ['..lLLl..', '.lLMMLl.', 'lLMLLMLl', 'GMLMMLMG', 'GgMMMMgG', '.GgMMgG.', '..gggg..'],
  youngPumpkin: ['...B...', '.lGBGG.', 'lGGgGGg', 'GGGgGGg', '.GGgGg.'],
  pumpkin: ['......B......', '...LLMBMMM...', '.LLMMDMMDMMM.', 'LLMMDMMMMDMMM', 'LMMMDMMMMDMMD', 'LMMMDMMMMDMMD', '.MMMDMMMMDMD.', '..MMMDMMDMD..'],
  pomato: ['...B...', '.lGBGl.', 'lGLMBG.', 'GGMDGGl', '.GBGLM.', 'lLMGMDG', 'GMDGBGG', '.GGgGg.', '..bBb..', '.bBBSb.', 'bSB.bBb'],
  starMelon: ['......B......', '...MMMBMMM...', '.MMDMMMMMDMM.', 'MMDLMMDMMMDMM', 'MDLWLMDMMLMDM', 'MDMLMMDMLWLDM', '.MDMMMDMMLDM.', '..MDMMDMMDM..'],
  leaves: ['.lGl.', 'lGGGg', '.GgG.'],
  strawberry: ['..lGl.l.', '.lGGGGl.', 'lGGWGGGG', 'GLMGGLMG', 'gMDgGMDg', '.gGLMGg.', '...MD...'],
  sunflower: ['..MMM..', '.MLLLM.', 'MLDDDLM', 'MLDDDLM', 'MLDDDLM', '.MLLLM.', '..MMM..', '...G...', 'l..G.l.', '.GGGG..', '...GG.l', '...G.G.', '...GG..', '...g...'],
  tree: ['.....lGGl.....', '...lGGlGGGl...', '..lGLMGGGGGg..', '.lGGMDGGLMGGg.', '.GGGGGlGMDGGg.', 'lGLMGGGGGGGGGg', 'GGMDGGLMGGLMGg', 'GGGGGGMDGGMDgg',
         '.gGGlGGGGGGgg.', '..gLMGGgGLMg..', '...MDgBbgMD...', '......Bb......', '......Bb......', '......Bb......', '.....BBbb.....'],

  // A crop's stages: [[picture, where], …] each. cut: that many rows off the bottom (a root still under the ground).
  plan(id){
    const s = this, small = [[s.sprout, 'four']], ripe = (pic, at, young = s.tuft) => [small, [[young, at]], [[pic, at]], [[pic, at]]];
    const root = (pic, cut) => [small, [[s.tuft, 'four']], [[pic.slice(0, -cut), 'four']], [[pic, 'four']]];
    const tree = [[[s.sapling, 'one']], [[s.youngTree, 'one']], [[s.tree, 'one']], [[s.tree, 'one']]];
    return {wheat: ripe(s.wheat, 'four', s.blades), corn: ripe(s.corn, 'three', s.blades), carrot: root(s.carrot, 2), potato: root(s.potato, 2), onion: root(s.onion, 3),
      tomato: ripe(s.tomato, 'four'), strawberry: ripe(s.strawberry, 'four'), sunflower: ripe(s.sunflower, 'three'),
      cabbage: [small, [[s.tuft, 'four']], [[s.youngCabbage, 'four']], [[s.cabbage, 'four']]],
      pumpkin: [small, [[s.leaves, 'four']], [[s.leaves, 'vine'], [s.youngPumpkin, 'one']], [[s.leaves, 'vine'], [s.pumpkin, 'one']]],
      sunwheat: ripe(s.wheat, 'four', s.blades), candyCorn: ripe(s.corn, 'three', s.blades), pomato: ripe(s.pomato, 'four'),
      moonOnion: [small, [[s.tuft, 'four']], [[s.youngCabbage, 'four']], [[s.cabbage, 'four']]],
      emberPumpkin: [small, [[s.leaves, 'four']], [[s.leaves, 'vine'], [s.youngPumpkin, 'one']], [[s.leaves, 'vine'], [s.pumpkin, 'one']]],
      starMelon: [small, [[s.leaves, 'four']], [[s.leaves, 'vine'], [s.youngPumpkin, 'one']], [[s.leaves, 'vine'], [s.starMelon, 'one']]],
      apple: tree, cherry: tree, orange: tree}[id] || ripe(s.tomato, 'four');
  },
  // How far along: 0 to 3 (3: ripe, only once it's done).
  stage: done => done >= 1 ? 3 : Math.min(2, Math.floor(Math.max(0, done) * 3)),
  // The picture of a plot of this crop at a stage (sway 1: the tops one pixel over, for the wind).
  pic(crop, stage, sway = 0){
    const kept = this.kept ||= new Map(), key = crop.id + stage + sway; let c = kept.get(key); if(c) return c;
    c = Object.assign(document.createElement('canvas'), {width: this.W, height: this.H});
    const g = c.getContext('2d'), [dark, main, light] = crop.colors, green = this.GREENS;
    const own = stage === 3 || crop.id === 'cabbage' || crop.id === 'moonOnion' ? {L: light, M: main, D: dark} : {L: green.l, M: green.G, D: green.g};
    const plants = this.plan(crop.id)[stage].flatMap(([rows, at]) => this.SPOTS[at].map(([x, y]) => ({rows, x, y}))).sort((a, b) => a.y - b.y);
    for(const {rows, x, y} of plants){
      const w = rows[0].length, h = rows.length, x0 = Math.round(this.W / 2 + x - w / 2), y0 = this.BASE + y - h, over = r => sway && r < h / 2 ? 1 : 0;
      const dot = (px, py, col) => { g.fillStyle = col; g.fillRect(px, py, 1, 1); };
      rows.forEach((row, r) => [...row].forEach((ch, k) => { if(ch !== '.') for(const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(x0 + k + over(r) + dx, y0 + r + dy, '#000'); }));
      rows.forEach((row, r) => [...row].forEach((ch, k) => { if(ch !== '.') dot(x0 + k + over(r), y0 + r, own[ch] || green[ch]); }));
    }
    kept.set(key, c); return c;
  },
};
