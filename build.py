#!/usr/bin/env python3
"""Builds the playable single file from the parts in src/:
  index.html  the page itself, with these put in its <!--@...--> lines:
  style.css   how everything looks          body.html  the page's pieces (play area, menus, windows)
  js/*.js     the game code, joined in file-name order (the settings first: 00-settings.js, then each area's
              00a-settings-*.js)
  data.html   fonts and pictures (put in place of the <!--DATA--> line)
Writes index.html (and a second copy, idle.html), and the app/ folder (the installable version); and mapmaker.html (the
fishing map maker) next to the game and in app/."""
import pathlib
src = pathlib.Path(__file__).parent / 'src'
page = (src / 'index.html').read_text(encoding='utf-8')
page = page.replace('<!--@style.css-->', (src / 'style.css').read_text(encoding='utf-8').rstrip('\n'))
page = page.replace('<!--@body.html-->', (src / 'body.html').read_text(encoding='utf-8').rstrip('\n'))
# The fishing map from a map file (src/fishmap.json, saved by the map maker), if there is one: it takes the place of
# the map in the settings (00a-settings-fishing.js).
import json, re
def map_file():
    p = src / 'fishmap.json'
    if not p.exists(): return None
    o = json.loads(p.read_text(encoding='utf-8'))
    rows, heights, things = o.get('rows'), o.get('heights'), o.get('things')
    def fail(why): raise SystemExit(f'src/fishmap.json: {why}')
    if not isinstance(rows, list) or len(rows) < 4: fail('no rows')
    C = len(rows[0])
    if C < 4 or any(not isinstance(r, str) or len(r) != C or not re.fullmatch(r'[.~BS,1-6]+', r) for r in rows): fail('the rows must be the same length, of . ~ B S , 1-6')
    for k in ('start', 'mooring', 'porch'):
        v = o.get(k)
        if not (isinstance(v, list) and len(v) == 2 and 0 <= v[0] < C and 0 <= v[1] < len(rows)): fail(f'"{k}" is missing or off the map')
    if heights is not None and (not isinstance(heights, list) or len(heights) != len(rows) + 1 or any(not isinstance(s, str) or len(s) != C + 1 or not re.fullmatch(r'[0-9a-z]+', s) for s in heights)): fail("the heights don't fit the rows")
    if things is not None and (not isinstance(things, list) or len(things) != len(rows) or any(not isinstance(s, str) or len(s) != C or not re.fullmatch(r'[.owmyetrcugpab]+', s) for s in things)): fail("the things don't fit the rows")
    return {'cell': int(o.get('cell', 20)), 'hstep': o.get('hstep', 4), 'start': o['start'], 'mooring': o['mooring'], 'porch': o['porch'], 'rows': rows, 'heights': heights, 'things': things}
file_map = map_file()
settings = '\n'.join(f.read_text(encoding='utf-8') for f in sorted((src / 'js').glob('00*settings*.js')))   # (CFG: 00-settings.js and each area's part)
m = re.search(r"map: \{cell: (\d+), start: \[([^\]]*)\], mooring: \[([^\]]*)\], porch: \[([^\]]*)\],\s*rows: \[(.*?)\](?:,\s*heights: \[(.*?)\])?\s*\}", settings, re.S)
assert m, 'the fishing map (map: {cell: ..., rows: [...]}) was not found in the settings (00a-settings-fishing.js)'
nums = lambda s: [float(v) if '.' in v else int(v) for v in (x.strip() for x in s.split(','))]
game_map = {'cell': int(m[1]), 'start': nums(m[2]), 'mooring': nums(m[3]), 'porch': nums(m[4]), 'rows': re.findall(r"'([^']*)'", m[5])}
if m[6]: game_map['heights'] = re.findall(r"'([^']*)'", m[6])
if file_map: game_map = {k: v for k, v in file_map.items() if v is not None}
# Each file is a module (its import lines say what it uses from the other files, "export" marks what they use from
# it; tools/modules.js keeps those right). The game is one script, so the import lines and the "export" words go.
def unmodule(text):
    text = re.sub(r"^import \{[^}]*\} from '\./[^']+\.js';\n", '', text, flags=re.M)
    return re.sub(r'^export (?=(?:const|let|var|function|class|async) )', '', text, flags=re.M)
parts = [unmodule(f.read_text(encoding='utf-8')).rstrip('\n') for f in sorted((src / 'js').glob('*.js'))]
# (always put in, right after the settings files, between markers: the map maker's "Apply to the game" swaps it in the built
# files without a build)
the_map = file_map or {**game_map, 'heights': game_map.get('heights'), 'things': None}
parts.insert(sum(1 for f in (src / 'js').glob('00*settings*.js')), '// The fishing map (from src/fishmap.json, or the settings; put in by build.py).\nObject.assign(CFG.fishing.map, /*@fishmap*/' + json.dumps(the_map) + '/*@end*/);')
page = page.replace('<!--@js-->', '\n'.join(parts))
# The build id: a fingerprint of the whole game, so it changes whenever anything in it changes (and building the same
# sources twice gives the same id). Put in the page (<meta name="build">) and in version.json next to it: the game
# asks for version.json now and then and shows NEW VERSION DETECTED when the id there differs from its own (UPDATE).
import hashlib
assert page.count('<!--@build-->') == 1, 'the <meta name="build" content="<!--@build-->"> line is missing from src/index.html'
page = page.replace('<!--@build-->', '%%BUILD%%')
assert page.count('<!--DATA-->') == 1 and '<!--@' not in page
page = page.replace('<!--DATA-->', (src / 'data.html').read_text(encoding='utf-8'))
build_id = hashlib.sha256(page.encode('utf-8')).hexdigest()[:12]
page = page.replace('%%BUILD%%', build_id, 1)
version_json = json.dumps({'build': build_id}) + '\n'
for name in ('idle.html', 'index.html'):
    (src.parent / name).write_text(page, encoding='utf-8', newline='\n')
(src.parent / 'version.json').write_text(version_json, encoding='utf-8', newline='\n')
# The app version: the same game as index.html, with the manifest, icons and service worker from src/app/. Put the
# whole app/ folder on a website (e.g. GitHub Pages) and open it on your phone to install it.
app = src.parent / 'app'; app.mkdir(exist_ok=True)
(app / 'index.html').write_text(page, encoding='utf-8', newline='\n')
(app / 'version.json').write_text(version_json, encoding='utf-8', newline='\n')
for f in (src / 'app').iterdir(): (app / f.name).write_bytes(f.read_bytes())
# The fishing map maker (src/mapmaker.html), with the game's current map in it: next to the game, and in app/ (so on
# your website it can open the game to test a map).
# (and the forest's pictures, so the map maker can show your tiles and trees; the tree kinds' colours)
data = (src / 'data.html').read_text(encoding='utf-8')
def sprite(name):   # (the last one of that name: in SPRITES the later one counts)
    found = re.findall(r"(?:^|[\s,{])[\"']?" + name + r"[\"']?\s*:\s*[\"'](data:image/[a-z]+;base64,[A-Za-z0-9+/=]+)[\"']", data)
    if not found: raise SystemExit(f'picture {name} not found in data.html')
    return found[-1]
art = {k: sprite(v) for k, v in {'thick': 'grassThick', 'path': 'grassPath', 'corners': 'groundCorners', 'decor': 'grassDecor', 'water': 'water',
                                 'tree': 'oakTree', 'stump': 'oakStump', 'rock': 'rock', 'rockCracked': 'rockCracked', 'bits': 'forestBits'}.items()}
trees = [{'id': a, 'name': b, 'leaves': json.loads(c) if c != 'null' else None, 'bark': float(d)}
         for a, b, c, d in re.findall(r"\{id:'(\w+)',\s*name:'([^']+)'[^}]*?leaves:(null|\[[^\]]*\]),\s*bark:([\d.]+)\}", settings[settings.index('trees: ['):])][:5]
assert len(trees) == 5, 'tree kinds not found in the settings (00a-settings-forest.js)'
maker = (src / 'mapmaker.html').read_text(encoding='utf-8').replace('/*@GAME_MAP*/null', '/*@GAME_MAP*/' + json.dumps(game_map)).replace('/*@ART*/{}', json.dumps(art)).replace('/*@TREES*/[]', json.dumps(trees))
(src.parent / 'mapmaker.html').write_text(maker.replace('/*@GAME_URL*/', 'index.html'), encoding='utf-8', newline='\n')
(app / 'mapmaker.html').write_text(maker.replace('/*@GAME_URL*/', 'index.html'), encoding='utf-8', newline='\n')
print('built', len(page.splitlines()), 'lines, build ' + build_id + (', fishing map from src/fishmap.json' if file_map else ''))
