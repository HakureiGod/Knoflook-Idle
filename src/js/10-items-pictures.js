import {CFG, SPRITES, spriteSize} from './00-settings.js';
import {$, S, esc, fmt} from './01-basics.js';
import {M, dropPic} from './02-mine.js';
import {WIN} from './07-windows.js';
// All items that can be in the inventory: ores, bars and wood.
// Stats and rarities in pictures (your text sprites): e.g. [up arrow][+]12%[ATK]. Arrows (bobbing) only for a
// socket's changes; the item's own numbers just get + and the stat.
const TXT = {plus: [7, 7], minus: [7, 3], atk: [13, 7], def: [13, 7], hp: [9, 7], speed: [21, 7], power: [15, 7],
  common: [28, 7], uncommon: [36, 7], rare: [16, 7], epic: [13, 7], legendary: [34, 7], commonL: [7, 7], uncommonL: [7, 7], rareL: [7, 7], epicL: [6, 7], legendaryL: [6, 7]};
const txtPic = (id, cls = '') => { const [w, h] = TXT[id] || [7, 7], key = 'txt' + id[0].toUpperCase() + id.slice(1);
  return `<img class="txt ${cls}" alt="${id}" src="${SPRITES[key]}" style="width:calc(${w}*var(--sp));height:calc(${h}*var(--sp))">`; };
export function statHtml(stat, value, arrow){
  if(!value) return '';
  const up = value > 0;
  return `<span class="stat" data-info="stat:${stat}">${arrow ? `<img class="arrow ${up ? 'up' : 'down'}" alt="" src="${up ? SPRITES.arrowUp : SPRITES.arrowDown}">` : ''}${txtPic(up ? 'plus' : 'minus')}<b>${Math.abs(Math.round(value))}${stat === 'hp' ? '' : '%'}</b>${txtPic(stat)}</span>`;
}
export const rarityPic = (id, short) => id ? `<span class="rinfo" data-info="rarity:${id}">${txtPic(short ? id + 'L' : id, 'rarity')}</span>` : '';   // (hold: what it means)

// Socketed weapons (each one its own item): {uid, base, gem, mods: {atk, def}} in S.socketed.
export const socketItems = () => (S.socketed || []).map(sk => {
  const base = CFG.smithing.find(it => it.id === sk.base), gem = CFG.gems.find(g => g.id === sk.gem);
  const power = CFG.sockets.rarities.find(x => x.id === sk.rarity)?.power || 1;
  return base && {...base, id: 'sock' + sk.uid, name: `${gem?.name || ''} ${base.name.toLowerCase()}`, socket: sk, value: Math.round(base.value * (1.5 + power / 2)),
                  icon: socketIcon(base, gem)};
}).filter(Boolean);
// A socketed weapon's picture: its weapon's, with a little round gem in the top left corner (in the gem's colours).
const SOCKET_ICONS = new Map();
function socketIcon(base, gem){
  if(!gem || !base.pic) return base.icon;
  const key = base.id + gem.id;
  if(!SOCKET_ICONS.has(key)){
    const [dark, main, light] = gem.colors;
    SOCKET_ICONS.set(key, pixelIcon(...base.pic, g => ['.OO.', 'OLMO', 'OMDO', '.OO.'].forEach((row, y) => [...row].forEach((ch, x) => {
      const c = {O: '#000', L: light, M: main, D: dark}[ch];
      if(c){ g.fillStyle = c; g.fillRect(x, y, 1, 1); }
    }))));
  }
  return SOCKET_ICONS.get(key);
}
// Everything that can be worn or used as a tool: the smithing items and the socketed weapons.
export const GEAR = () => [...CFG.smithing, ...socketItems()];
export const ITEMS = () => [...CFG.ores, ...CFG.gems, ...CFG.treasures, ...CFG.eliteLoot, ...CFG.animalItems, ...CFG.slimeItems, ...CFG.bars, ...CFG.wood, ...CFG.lumber, ...CFG.seeds, ...CFG.crops, ...CFG.primeCrops, ...CFG.farmGoods, ...CFG.stone, ...CFG.fishItems, ...CFG.oddItems, ...CFG.meatItems, ...CFG.cooking, ...CFG.smithing, ...CFG.crafting, ...CFG.specials, ...CFG.boosts, ...CFG.forage, ...CFG.fuels, ...socketItems()];
// A new page element: its tag, class, properties (style: an object of styles) and, if given, where it goes.
export function make(tag, cls = '', {style, ...props} = {}, parent){
  const el = Object.assign(document.createElement(tag), props);
  if(cls) el.className = cls;
  if(style) Object.assign(el.style, style);
  parent?.appendChild(el);
  return el;
}
// One item by its id. (Looked up in a table made once, and again only when socketed weapons change: building
// the whole list for every look-up was slow, and it's asked for many times a second.)
let ITEM_TABLE = null, ITEM_SOCKETS = null;
export function itemOf(id){
  const key = S.socketed?.length ? S.socketed.map(sk => sk.uid).join() : '';   // (which socketed weapons there are)
  if(!ITEM_TABLE || ITEM_SOCKETS !== key){ ITEM_SOCKETS = key; ITEM_TABLE = new Map(ITEMS().map(it => [it.id, it])); }
  return ITEM_TABLE.get(id);
}

// A small placeholder picture (until there are sprites), 11×12 art pixels like the inventory ore pictures,
// from rows of letters; each letter is a colour (see "colour"), "." is see-through. Sits at the bottom.
// What a recipe takes, as pictures: e.g. "10 [copper ore] + 5 [coal]" (each picture at its own size).
export function needsHtml(crafter, rec){
  return Object.entries(crafter.needs(rec)).map(([id, n]) => {
    return needIcon(itemOf(id) || {name: id}, fmt(n));
  }).join('<span class="needplus">+</span>');
}
// "3" with a small picture of the item after it (what a recipe needs, what a place gives).
const needIcon = (it, label) => `<span class="need">${label}<img alt="${esc(it.name)}" src="${it.icon || ''}"${iconSize(it, true)}></span>`;
// For an <img> of an item's icon: its own size, if it isn't the usual 11×12 (the drawn sprites), so every
// picture keeps the same pixel size. Gives e.g. ' style="width:calc(16*var(--sp));height:calc(16*var(--sp))"'.
// always = true: the size even when it's the usual 11×12 (for places whose own picture size is different).
export function iconSize(item, always = false){
  return item?.iconW || always ? ` style="width:calc(${item?.iconW || 11}*var(--sp));height:calc(${item?.iconH || 12}*var(--sp))"` : '';
}
// exact = true: the picture is exactly the size of the shape (for the drawn sprites, which are bigger than 11×12).
// extra(g): draws something more on top (e.g. a socketed weapon's gem).
export function pixelIcon(shape, colour, exact = false, extra = null){
  const canvas = document.createElement('canvas');
  canvas.width = exact ? shape[0].length : 11; canvas.height = exact ? shape.length : 12;
  const g = canvas.getContext('2d'), top = exact ? 0 : 12 - shape.length - 1;
  shape.forEach((row, y) => [...row].forEach((ch, x) => {
    if(colour[ch]){ g.fillStyle = colour[ch]; g.fillRect(x, y + top, 1, 1); }
  }));
  extra?.(g);
  return canvas.toDataURL();
}
// Bars: an ingot. O = black outline, L = highlight, F = main colour, D = dark.
for(const bar of CFG.bars){
  const [dark, main, light] = bar.colors;
  bar.icon = pixelIcon(['..OOOOOOO..', '.OLLLLLLLO.', '.OFFFFFFFO.', 'OFFFFFFFFFO', 'ODDDDDDDDDO', 'OOOOOOOOOOO'],
                       {O: '#000', L: light, F: main, D: dark});
}
// Gems (placeholder pictures, 9×10 like the ore pictures): a cut stone, the same picture for the pop-up and inventory.
for(const gem of CFG.gems){
  const [dark, main, light] = gem.colors;
  gem.img = gem.icon = pixelIcon(['..OOOOO..', '.OLLMMMO.', 'OLLMMMMDO', 'OMMMMMMDO', 'OMMMMMDDO', '.OMMMDDO.', '..OMDDO..', '...ODO...', '....O....', '.........'],
                                 {O: '#000', L: light, M: main, D: dark}, true);
}
// Rock: a small grey stone (the colours of the forest rocks).
for(const stone of CFG.stone){
  const [dark, main, light] = stone.colors;
  stone.icon = stone.mineral   // (a mineral from the quarry: a little cluster of crystals)
    ? pixelIcon(['....O......', '...OLO..O..', '...OLMO.OLO', '.O.OLMOOLMO', 'OLOOLMDOMDO', 'OLMOMMDOMDO', 'OMDOMDDOODO', '.OOODDOOOO.', '..OOOOOO...'], {O: '#000', L: light, M: main, D: dark})
    : pixelIcon(['...OOOO....', '..OLLMMO...', '.OLMMMMDO..', 'OLMMMMMDDO.', 'OMMMMMDDDO.', 'ODMMDDDDDO.', '.ODDDDDDO..', '..OOOOOO...'],
                         {O: '#000', L: light, M: main, D: dark});
}
// Fish: a little fish facing left.
for(const fish of CFG.fishItems){
  const [dark, main, light] = fish.colors;
  fish.icon = pixelIcon(['...OOOO..O.', '..OLLLLOOO.', '.OLFFFFFFO.', 'OOFFFFFFFO.', '.ODDDDDOOO.', '..OOOOO..O.'],
                        {O: '#000', L: light, F: main, D: dark});
}
// Odd catches from the pond (placeholder pictures): seaweed, an old boot, a tin can, a message in a bottle, an old crate.
const oddShapes = {
  seaweed: [['..O...O....', '.OGO.OGO...', '.OGO.OGO.O.', '..OGOOGO.OG', '..OGOGO.OGO', '...OGGO.OGO', '...OGO.OGO.', '..OGGO.OGO.', '..OGOOOGO..', '..OGGGGO...', '...OOOO....'], {O: '#000', G: '#3a9a4a'}],
  oldBoot: [['..OOOOO....', '..OBBBO....', '..OBLBO....', '..OBBBO....', '..OBBBO....', '..OBBBOOOO.', '.OBBBBBBBBO', '.OBBBBBBBBO', '.ODDDDDDDDO', '..OOOOOOOO.'], {O: '#000', B: '#7a4a2a', L: '#a8703f', D: '#3a2412'}],
  tinCan:  [['..OOOOOO...', '.OLLLLLLO..', '.OOOOOOOO..', '.OSSLSSSO..', '.ORRRRRRO..', '.ORWWWWRO..', '.ORRRRRRO..', '.OSSLSSSO..', '.OOOOOOOO..'], {O: '#000', L: '#e6eef2', S: '#9fb3c2', R: '#c94a4a', W: '#f4eee0'}],
  bottle:  [['....OO.....', '...OCCO....', '...OOOO....', '...OGGO....', '..OGGGGO...', '.OGPPPPGO..', '.OGPWWPGO..', '.OGPPPPGO..', '.OGGGGGGO..', '..OOOOOO...'], {O: '#000', C: '#a8703f', G: '#6ac0b0', P: '#e8dcb0', W: '#8a6a3a'}],
  oldCrate: [['.OOOOOOOOO.', 'OBLBBLBBLBO', 'OOOOOOOOOOO', 'OBDBBDBBDBO', 'OBDBBDBBDBO', 'OOOOOOOOOOO', 'OBLBBLBBLBO', 'OBDBBDBBDBO', '.OOOOOOOOO.'], {O: '#000', B: '#8a5a2a', L: '#b07a3a', D: '#5a3a1a'}],
};
Object.assign(oddShapes, {
  fishScale: [['...OOOO....', '..OLLLWO...', '.OLSSSLWO..', 'OLSSSSSLO..', 'OSSLSSSSO..', 'OSSSSLSSO..', '.OSSSSSO...', '..OSSSO....', '...OOO.....'], {O: '#000', W: '#fff', L: '#d0f0ff', S: '#8ab8d0'}],
  fishOil:   [['....OO.....', '...OCCO....', '...OOOO....', '..OYYYYO...', '.OYWYYYYO..', '.OYYYYYYO..', '.OYYYYYYO..', '.ODDDDDDO..', '..OOOOOO...'], {O: '#000', C: '#a8703f', Y: '#e8c84a', W: '#fff8c0', D: '#b8962a'}],
  scalePaste: [['...........', '...OOOOO...', '..OLLLLLO..', '.OLSSWSSLO.', '.OSSSSSSSO.', '.OSSWSSSSO.', '..OSSSSSO..', '...OOOOO...', '...........'], {O: '#000', W: '#fff', L: '#e0f4ff', S: '#9ac4c8'}],
  roeBait:    [['...........', '..OO.OO....', '.ORROWRO...', '.ORRRRRROO.', '..ORWRRRRO.', '.ORRRRWRO..', '.ORRORRRO..', '..OO.OOO...', '...........'], {O: '#000', W: '#ffe0d0', R: '#f08040'}],
  oilBall:    [['...........', '....OOO....', '...OYYYO...', '..OYWYYDO..', '..OYYYYDO..', '..OYYYDDO..', '...ODDDO...', '....OOO....', '...........'], {O: '#000', W: '#fff8c0', Y: '#d8b84a', D: '#9a7a2a'}],
});
for(const it of CFG.oddItems){ const [shape, colours] = oddShapes[it.id]; it.icon = pixelIcon(shape, colours); }
// Fish meals (boosts with meal: true): a bowl with the meal in its colours (placeholders until there's art).
for(const b of CFG.boosts.filter(x => x.meal)){
  const [light, main] = b.colors;
  b.icon = pixelIcon(['...........', '..L.L.L....', '...L.L.L...', '.OOOOOOOOO.', 'OMMLMMMLMMO', 'OWWWWWWWWWO', '.OWWWWWWWO.', '..OOOOOOO..'], {O: '#000', L: light, M: main, W: '#f4eee0'});
}
// Cooked fish (and smoked fish, from the lake's Smokery): the fish shape in cooked colours.
for(const dish of CFG.cooking.filter(d => d.input === 'fish' || d.smoked)){
  const [dark, main, light] = dish.colors;
  dish.icon = pixelIcon(['...OOOO..O.', '..OLLLLOOO.', '.OLFFFFFFO.', 'OOFFFFFFFO.', '.ODDDDDOOO.', '..OOOOO..O.'],
                        {O: '#000', L: light, F: main, D: dark});
}
// Meat (raw and cooked): a drumstick with a white bone (W).
for(const meat of [...CFG.meatItems, ...CFG.cooking.filter(d => d.input === 'meat')]){
  const [dark, main, light] = meat.colors;
  meat.icon = pixelIcon(['.....OOO...', '....OLLFO..', '...OLFFFFO.', '...OFFFFDO.', '..OFFFDDO..', '.OWOOOOO...', 'OWWO.......', '.OO........'],
                        {O: '#000', L: light, F: main, D: dark, W: '#f4eee0'});
}
// The fish ticket (a drawn placeholder): a cream ticket with a blue fish and a torn edge.
{ const ft = CFG.specials.find(x => x.id === 'fishTicket'); if(ft) ft.icon = pixelIcon(['OOOOOOOOOOO', 'OWWWWWWWWWO', 'OW.......WO', 'O.WWBBWWW.O', 'OW.BBBB.BWO', 'O.WWBBWWW.O', 'OW.......WO', 'OWWWWWWWWWO', 'OOOOOOOOOOO'].map(r => r.replace(/\./g, 'W')), {O: '#3a2a1a', W: '#f4e8c4', B: '#3a8ad8'}); }
// Your sprites (each at its own size): raw meat, cooked meat, carrot, tomato.
for(const [id, pic] of [['meat', 'rawMeat'], ['cookedMeat', 'cookedMeat'], ['carrot', 'carrot'], ['tomato', 'tomato']]){
  const it = [...CFG.meatItems, ...CFG.cooking, ...CFG.crops].find(x => x.id === id);
  if(it && SPRITES[pic]) Object.assign(it, {icon: SPRITES[pic], ...spriteSize(pic)});
}
// Wood: a log lying down, with its cut end (R) on the right.
for(const log of CFG.wood){
  const [dark, main, light, ring] = log.colors;
  log.icon = pixelIcon(['.OOOOOOOOO.', 'OLLLLLLLORO', 'OFFFFFFFORO', 'OFFFFFFFORO', 'ODDDDDDDORO', '.OOOOOOOOO.'],
                       {O: '#000', L: light, F: main, D: dark, R: ring});
}
// Planks (a board) and beams (a thick squared log), in their wood's colours.
for(const it of CFG.lumber){
  const [dark, main, light, ring] = it.colors;
  it.icon = pixelIcon(it.shape === 'plank' ? ['OOOOOOOOOOO', 'OLLLLLLLLLO', 'OFFDFFFFFFO', 'OFFFFFFDFFO', 'ODDDDDDDDDO', 'OOOOOOOOOOO']
                                           : ['.OOOOOOOOOO', 'OLLLLLLLOLO', 'OFFFFFFFORO', 'OFDFFFFFORO', 'OFFFFDFFORO', 'ODDDDDDDOOO', '.OOOOOOOOO.'],
                      {O: '#000', L: light, F: main, D: dark, R: ring});
}
// Seeds: a little packet with a picture of what grows (C); saplings a pot with a sprout.
for(const seed of CFG.seeds){
  const [paper, crop] = seed.colors, pot = seed.id.endsWith('Sapling');
  seed.icon = pixelIcon(pot ? ['....OO.....', '...OGGO.O..', '....OGOOCO.', '.OOOOGOOO..', '.OPPPPPPPO.', '..OPPPPPO..', '..OPPPPPO..', '...OOOOO...']
                            : ['.OOOOOOOO..', '.OWWWWWWO..', '.OWCCCCWO..', '.OWCCCCWO..', '.OWWWWWWO..', '.OPPPPPPO..', '.OPPPPPPO..', '.OOOOOOOO..'],
                        {O: '#000', W: '#f4eee0', C: crop, P: paper, G: '#3fa34a'});
}
// Crops: small pictures by shape (D dark, M main, L light, G leaf).
const CROP_SHAPES = {
  round:  ['....GG.....', '...OGGO....', '..OLLMMO...', '.OLMMMMMO..', '.OMMMMMDO..', '.OMMMMDDO..', '..OMDDDO...', '...OOOO....'],
  root:   ['.....G.G...', '....OGGO...', '...OLLMO...', '...OLMMO...', '...OMMDO...', '....OMDO...', '....OMO....', '.....OO....', '.....O.....'],
  grain:  ['....OO.....', '...OLMO....', '..OLMMDO...', '..OMLMDO...', '..OLMMDO...', '..OMLMDO...', '...OMDO....', '....GG.....', '....GG.....'],
  berry:  ['....GGG....', '...OGGGO...', '..OLMMMDO..', '..OMLMMDO..', '..OMMLMDO..', '...OMMDO...', '....OMO....', '.....O.....'],
  flower: ['...O.O.O...', '..OLOMOLO..', '..OMDDDMO..', '.OLDDDDDLO.', '..OMDDDMO..', '..OLOMOLO..', '...OGGGO...', '.....G.....', '.....G.....'],
};
for(const crop of CFG.crops){
  if(crop.iconW) continue;                                   // (has your sprite: see above)
  const [dark, main, light, leaf] = crop.colors;
  crop.icon = pixelIcon(CROP_SHAPES[crop.shape], {O: '#000', D: dark, M: main, L: light, G: leaf});
}
// The bird's nest: twigs (B, D) with two pale eggs (E).
// Forest finds without a picture of yours yet (herb, goldleaf): drawn placeholders. And how long each axe lasts.
const FIND_SHAPES = {
  herb:     ['....A....', '...AAA...', '.A.AAA.A.', 'AAA.A.AAA', '.AAABAAA.', '...BBB...', '....B....', '....B....'],
  goldleaf: ['....A....', '...AAA...', '..AAWAA..', '.AAAWAAA.', 'AAAAWAAAA', '.AAAWAAA.', '...BBB...', '....B....'],
};
for(const f of CFG.forage) if(FIND_SHAPES[f.id]) f.icon = pixelIcon(FIND_SHAPES[f.id], {O: '#000', W: '#fff', A: f.colors[0], B: f.colors[1]});
for(const it of CFG.smithing) if(it.shape === 'axe') it.lasts ??= Math.round(40 * it.chop ** 1.5);
CFG.specials.find(s => s.id === 'birdNest').icon = pixelIcon(['...OO.OO...', '..OEEOEEO..', '.OBEEOEEBO.', 'OBDBBBBDBBO', 'OBBDBBDBBDO', '.ODDDDDDDO.', '..OOOOOOO..'],
  {O: '#000', E: '#cfe8f2', B: '#9a6b3a', D: '#5e3d1e'});

// Smithing: weapons and armor, drawn in their metal's colours (the bar's dark, main and highlight).
// O = black outline, L = highlight, F = main colour, D = dark, H = a brown handle.
// Placeholder shapes for items without a drawn sprite yet (dagger, sword, shield and axe have one: SMITH_SPRITES).
const SMITH_SHAPES = {
  helmet:     ['...OOOOO...', '..OLLLLFO..', '.OLFFFFFDO.', '.OFFFFFFDO.', '.OFOOOOFDO.', '.OFO...OFO.', '.OOO...OOO.'],
  chestplate: ['.OOO...OOO.', 'OLLFOOOFFDO', 'OLFFFFFFFDO', '.OFFFFFFDO.', '.OFFFFFFDO.', '.OFFFFFFDO.', '.ODDDDDDDO.', '..OOOOOOO..'],
  // A lure (a hook under a shiny body): a drawn placeholder.
  lure:       ['....OOO....', '...OLFFO...', '..OLFFFDO..', '..OFFFFDO..', '...OFFDO...', '....OOO....', '.....O.....', '...O.O.....', '...OOO.....'],
  // A quarry pick: a heavy two-sided head on a long handle.
  pick:       ['..OOOOOOO..', '.OLLLFFFDO.', 'OLFOOHOOFDO', 'OFO.OHO.ODO', 'OO..OHO..OO', '....OHO....', '....OHO....', '....OHO....', '....OHO....', '....OOO....'],
  rod:        ['.........OO', '........OHO', '.......OHO.', '......OHOL.', '.....OHO.L.', '....OHO..L.', '...OHO...L.', '..OFO....L.', '.OFDO...OFO', 'OFDO....ODO', 'OOO......O.'],
};
// Drawn sprites (yours) for some shapes, one letter per pixel. The metal parts are recoloured with the bar's
// colours: L = highlight, M = main, D = dark. The rest keeps its colours: O and K = outlines, W = wood,
// R, r, p and q = the reds of the handles. They're bigger than 11×12, so they keep their own size on screen.
const SMITH_SPRITES = {
  dagger: ['........KKK', '.......KLLK', '......KLLLK', '.....KLLLK.', '..OOOLLLK..', '..OROLLK...', '..ORROO....', '.OqORRO....', 'OqqqOOO....', 'OqqO.......', '.OO........'],
  sword:  ['.............KKK', '............KLLK', '...........KLLLK', '..........KLLLK.', '.........KLLLK..', '........KLLLK...', '.KKKKK.KLLLK....', '.KrrrrKLLLK.....', '..KKrrKLLK......', '....KKKKK.......', '...KpKKrrK......', '..KpppKrrK......', '.KKOpK.KrK......', 'KrrKK..KrK......', 'KrrK....KK......', '.KK.............'],
  shield: ['OOO.......OOO', 'ODDOOOOOOODDO', 'ODWDDDDDDDWDO', 'ODWWWWWWWWWDO', 'ODWWWWWWWWWDO', 'ODWWWWWWWWWDO', 'ODWWWWWWWWWDO', 'ODWWWWWWWWWDO', 'ODWWWWWWWWWDO', 'ODWWWWWWWWWDO', '.ODWWWWWWWDO.', '.ODWWWWWWWDO.', '..ODDWWWDDO..', '...OODDDOO...', '.....OOO.....'],
  axe:    ['......OOOO....', '.....OMMMO....', '....OMDDDO....', '...OMDDDDDOO..', '...OMDDDDDOWO.', '...OMDDDDOWWWO', '....OMDDOWWWOO', '.....OOOWWWODO', '......OWWWODDO', '.....OWWWOOOO.', '....OWWWO.....', '...OWWWO......', '..OWWWO.......', '.OWWWO........', 'OWWWO.........', 'OWWO..........', 'OOO...........'],
};
// Your drawn sprites for single items, in their own colours (not recoloured): {item id: [rows, colours]}.
// They win over the shared shapes above; the other metals still use the recoloured shared shape.
const SMITH_OWN = {
  copperShield: [['OOO.......OOO', 'OABOOOOOOOBAO', 'OCCBBBBBBBCCO', 'OCCCCCCCCCCDO', 'OCCCCCBCCCCCO', 'OCCCCCBCCDECO', 'OCCCCCBCCDDCO', 'OCCCCCBCCCCCO', 'OCCCCCBCCCCCO', 'OCCCCCBCCCCCO', '.OCCCCBCCCCO.', '.OBCCCBCCCBO.', '..OBCCCCCBO..', '...OOBCBOO...', '.....OOO.....'],
                 {O: '#000', A: '#b03e24', B: '#be4a2f', C: '#d87644', D: '#feae34', E: '#ffc66e'}],
  bronzeShield: [['OOO.......OOO', 'OAAOOOOOOOAAO', 'OBBAAAAAAABBO', 'OBBBBBBBBBBBO', 'OBABBBABBBABO', 'OBAABACABAABO', 'OBACBACABCABO', 'OBCBBCACBBCBO', 'OBBBBBCBBBBBO', 'OBBABBBBBABBO', '.OBBBBBBBBBO.', '.OABBABABBAO.', '..OABBBBBAO..', '...OOABAOO...', '.....OOO.....'],
                 {O: '#000', A: '#5c2822', B: '#743f39', C: '#4f201b'}],
  ironShield:   [['OOO.......OOO', 'OABOOOOOOOBAO', 'OCCAABBBAACCO', 'OCCCCCCCCCCCO', 'OCCACCCCCADEO', 'OCCCACCCACDDO', 'OCCCCBCBCCCCO', 'OCCCCCBCCDCCO', 'OCCCCCCCCCCCO', 'OBCCCCCCCCCBO', '.OCCCCACCCCO.', '.OACCCACCCAO.', '..OACCACCAO..', '...OOBABOO...', '.....OOO.....'],
                 {O: '#000', A: '#777e88', B: '#626b77', C: '#90969e', D: '#a6aeb9', E: '#bfc3ca'}],
};
for(const item of [...CFG.smithing, ...CFG.crafting]){
  const [dark, main, light] = item.colors || CFG.bars.find(b => b.id === item.metal)?.colors || ['#444', '#888', '#ccc'];   // (boss gear: its own colours)
  const own = !item.img && SMITH_OWN[item.id];
  const sprite = !item.img && SMITH_SPRITES[item.shape];
  if(own){
    item.pic = [own[0], own[1], true];
    item.icon = pixelIcon(...item.pic);
    item.iconW = own[0][0].length; item.iconH = own[0].length;
  } else if(sprite){
    item.pic = [sprite, {O: '#000', K: '#060608', L: light, M: main, D: dark, W: '#b66831',
                         R: '#da2424', r: '#b4202a', p: '#73172d', q: '#720d0d'}, true];   // (kept: socketed copies draw it again, see socketIcon)
    item.icon = pixelIcon(...item.pic);
    item.iconW = sprite[0].length; item.iconH = sprite.length;   // its size in art pixels
  } else if(item.img) item.icon = item.img;                    // (its own sprite)
  else { item.pic = [SMITH_SHAPES[item.shape] || SMITH_SHAPES.helmet, {O: '#000', L: light, F: main, D: dark, H: '#7a4b26', R: '#c84a3a'}]; item.icon = pixelIcon(...item.pic); }
}

// The "Welcome back" window: it fades in, then its lines come in one by one, each number counting up from 0
// (levels from the old level). When a number reaches its final value it shakes briefly and flashes red.
// Tapping before everything is shown skips to the full results (welcomeSkip); the next tap closes it.
export let welcomeEnd = 0, welcomeSkipped = false;   // when the last number lands; whether it was skipped
// A number in BiggerNumbers: anything that font doesn't have (the K in 2.9K) in the normal small letters at their own
// size (BiggerNumbers' size would stretch their pixels).
const bigNum = text => esc(text).replace(/[^0-9!?.+\-x\u00d7,]+/g, m => `<span class="bdother">${m}</span>`);
export function welcomeSkip(){
  welcomeSkipped = true; welcomeEnd = 0;
  for(const line of $('screenBody').querySelectorAll('.awayline')) line.classList.remove('waiting');
  for(const count of $('screenBody').querySelectorAll('.count'))
    count.innerHTML = bigNum((count.dataset.pre || '') + fmt(+count.dataset.to));
  for(const slot of $('screenBody').querySelectorAll('.slotnum')){ for(const a of slot.getAnimations({subtree: true})) a.cancel(); slotStill(slot, slot.dataset.to); }
}

// Show a number in the slot machine's reels, standing still (so it sits exactly where the spinning digits do).
function slotStill(el, value){
  el.innerHTML = [...String(value)].map(d => `<span class="reel"><span class="strip"><span>${d}</span></span></span>`).join('');
  slotSize(el);
}
// One digit's height in whole screen pixels (so the reels never land half a pixel off), set on every reel and digit.
function slotSize(el){
  const h = Math.round(parseFloat(getComputedStyle(el).fontSize) * 1.5);
  for(const x of el.querySelectorAll('.reel, .strip span')){ x.style.height = h + 'px'; x.style.lineHeight = h + 'px'; }
  return h;
}

// The depth (and each level gained) on the "Welcome back" window spins like a slot machine: each digit is a reel that rolls from the
// depth when you left to the depth now. Only the digits that change roll, as far as they need to, like a
// counter (but at most two full turns plus the rest). They stop one after another, from left to right, and the
// whole number then shakes and flashes red. done() runs once they've all stopped.
const SLOT_MS = 1400, SLOT_WAIT = 1000;   // how long it spins; how long it first shows the old depth
function spinSlot(el, done){
  const from = String(el.dataset.from), to = String(el.dataset.to), width = Math.max(from.length, to.length);
  const a = from.padStart(width, ' '), b = to.padStart(width, ' ');   // (a missing digit starts blank)
  el.textContent = '';
  const strips = [];
  for(let i = 0; i < width; i++){
    const start = a[i] === ' ' ? 0 : +a[i], end = b[i] === ' ' ? 0 : +b[i];
    const place = 10 ** (width - 1 - i);                     // this digit counts ones, tens, hundreds...
    const ticks = Math.floor(+to / place) - Math.floor(+from / place);   // how many times it would move on
    const rolls = ticks <= 20 ? ticks : 20 + ((end - start + 10) % 10);   // (at most two turns plus the rest)
    const digits = [a[i] === ' ' ? ' ' : String(start)];
    for(let k = 1; k <= rolls; k++) digits.push(String((start + k) % 10));
    if(b[i] === ' ') digits[digits.length - 1] = ' ';
    const reel = document.createElement('span'), strip = document.createElement('span');
    reel.className = 'reel'; strip.className = 'strip';
    strip.innerHTML = digits.map(d => `<span>${d === ' ' ? '&nbsp;' : d}</span>`).join('');
    reel.appendChild(strip); el.appendChild(reel);
    strips.push([strip, digits.length - 1, i]);
  }
  const h = slotSize(el);                                    // one digit's height
  const moving = strips.filter(([, steps]) => steps > 0);    // digits that stay the same don't spin
  if(!moving.length) return done();
  let left = moving.length;
  moving.forEach(([strip, steps], n) => {
    const anim = strip.animate([{transform: 'translateY(0)'}, {transform: `translateY(-${steps * h}px)`}],
      {duration: SLOT_MS * (0.55 + 0.45 * (n + 1) / moving.length), easing: 'cubic-bezier(.15,.6,.25,1)', fill: 'forwards'});
    anim.onfinish = () => { if(--left === 0) done(); };
  });
}
export function welcomeShow(){
  welcomeSkipped = false;
  const screen = $('screen'), lines = [...$('screenBody').querySelectorAll('.awayline')];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const countMs = 700, gapMs = 150;
  for(const line of lines) line.classList.add('waiting');    // (hidden until their turn)
  WIN.grow($('screen').querySelector('.mwin'), true, () => {}, WIN.growMs, $('screen'));   // the window grows open first
  let start = performance.now() + (still ? 0 : WIN.growMs + 300);   // then the lines start, once the contents faded in
  for(const line of lines){
    const count = line.querySelector('.count'), slot = line.querySelector('.slotnum');
    line.classList.add('waiting');                           // hidden until its turn
    const begin = start;
    const wait = slot ? +(slot.dataset.wait || SLOT_WAIT) : 0;   // (how long a slot first shows the old number)
    start += (count ? countMs : slot ? wait + SLOT_MS : 0) + gapMs;
    if(still){ line.classList.remove('waiting'); continue; }  // (no motion: everything at once, final numbers)
    const step = now => {
      if(screen.hidden || welcomeSkipped) return;            // closed or skipped: stop
      if(now < begin) return requestAnimationFrame(step);
      line.classList.remove('waiting');
      if(slot) return setTimeout(() => {                     // the depth or a level: the old one for a moment, then the slot
        if(welcomeSkipped || screen.hidden) return;          // machine, then the shake and flash
        spinSlot(slot, () => {
          if(welcomeSkipped) return;
          slot.classList.add('landed', 'flash');
          setTimeout(() => slot.classList.remove('flash'), 350);
        });
      }, wait);
      if(!count) return;
      const from = +count.dataset.from || 0, to = +count.dataset.to, pre = count.dataset.pre || '';
      const t = Math.min(1, (now - begin) / countMs), eased = 1 - (1 - t) ** 3;   // fast first, slowing down at the end
      count.innerHTML = bigNum(pre + fmt(Math.round(from + (to - from) * eased)));
      if(t < 1) return requestAnimationFrame(step);
      count.classList.add('landed', 'flash');                // the shake and red flash (see the CSS)
      setTimeout(() => count.classList.remove('flash'), 350);
    };
    requestAnimationFrame(step);
  }
  welcomeEnd = still ? 0 : start;
  if(still) welcomeSkip();
}

// A "+1" with an item's picture (at its own size) floating up from a spot on the forest, pond or farm screen
// (x, y in art pixels on canvas).
export function popUp(canvas, x, y, item){
  const box = canvas.getBoundingClientRect(), [src, w, h] = dropPic(item);
  floatUp('pop orepop forestpop', `<img alt="" src="${src}" style="width:calc(${w}*var(--sp));height:calc(${h}*var(--sp))"><span>+1</span>`, box.left + x * M.px, box.top + y * M.px);
}
// Something floating up on top of everything at x, y (on screen), gone after its animation (see its CSS class).
function floatUp(cls, html, x, y){
  const el = make('div', cls, {innerHTML: html, style: {left: x + 'px', top: y + 'px'}}, document.body);
  setTimeout(() => el.remove(), 900);
}

// "1:05" or "1:02:05" from seconds.
export function clock(seconds){
  seconds = Math.max(0, Math.ceil(seconds));
  const h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
}

// ===== BOMBS =====
// Breaking a block can (rarely) drop a bomb. It hops up, lands on the block under it, flashes, and after
// CFG.bomb.fuse seconds blows up the two lines under the broken block, block by block outwards from
// the middle of the blast. Blasted blocks give their ores as if broken.

// Your own item pictures (SPRITES.itemArt: worker tickets, gems, fish, mushrooms, berries, rocks, charcoal,
// potions, seeds, the bird's nest, cherries and cooked fish, with recolours for the other kinds) take the place of the drawn ones. (Last, after
// everything else is drawn.) The Herbalist's recipes then show their products' pictures.
for(const [id, [src, w, h]] of Object.entries(SPRITES.itemArt || {})){
  const it = [...CFG.specials, ...CFG.treasures, ...CFG.eliteLoot, ...CFG.gems, ...CFG.fishItems, ...CFG.forage, ...CFG.stone, ...CFG.fuels, ...CFG.boosts, ...CFG.seeds, ...CFG.crops, ...CFG.cooking].find(x => x.id === id);
  if(it) Object.assign(it, {icon: src, iconW: w, iconH: h});
}
// Your newer fish sprites (bigger, with more detail; after itemArt, which had smaller ones for these): shown in full when you hold one up or on its page in the fish log,
// and scaled down to fit (iconW × iconH, no more than 20 wide and 14 tall) everywhere else.
for(const [id, pic] of [['fish', 'fishArtFish'], ['bream', 'fishArtBream'], ['trout', 'fishArtTrout'], ['grayling', 'fishArtGrayling'], ['pike', 'fishArtPike'], ['salmon', 'fishArtSalmon'], ['barbel', 'fishArtBarbel']]){
  const fish = CFG.fishItems.find(x => x.id === id); if(!fish || !SPRITES[pic]) continue;
  const {iconW: w, iconH: h} = spriteSize(pic), k = Math.min(20 / w, 14 / h);
  Object.assign(fish, {icon: SPRITES[pic], artW: w, artH: h, iconW: Math.round(w * k), iconH: Math.round(h * k)});
}
for(const r of [...CFG.potions, ...CFG.fishCooking]){ const it = [...CFG.boosts, ...CFG.fuels, ...CFG.cooking].find(x => x.id === r.gives); Object.assign(r, {name: it.name, icon: it.icon, iconW: it.iconW, iconH: it.iconH, value: it.value}); }
