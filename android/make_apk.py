#!/usr/bin/env python3
"""
Builds Knoflook Idle as an Android app (an .apk you can install), without the Android SDK.

An .apk is a zip with a few special files in it. This script writes each one itself:
  classes.dex          the app's code: one screen ("Main") that fills the whole screen with a web view and
                       opens the game in it (the same as this Java, written straight as Android bytecode):

                           public class Main extends android.app.Activity {
                             protected void onCreate(Bundle saved) {
                               super.onCreate(saved);
                               requestWindowFeature(1);                    // no title bar
                               getWindow().setFlags(1024, 1024);           // full screen (no status bar)
                               WebView web = new WebView(this);
                               WebSettings s = web.getSettings();
                               s.setJavaScriptEnabled(true);
                               s.setDomStorageEnabled(true);               // localStorage: where the game saves
                               s.setAllowFileAccess(true);
                               s.setTextZoom(100);                         // the phone's text size doesn't scale the game
                               web.setBackgroundColor(0xff000000);         // black while it loads (no white flash)
                               setContentView(web);
                               web.loadUrl("file:///android_asset/index.html");
                             }
                           }

  AndroidManifest.xml  what the app is: its name, icon, version, the screen above (portrait only)
  resources.arsc       the table that says where the icon picture is
  res/drawable/icon.png, assets/index.html (the game itself)
  and a signature (APK Signature Scheme v2): Android only installs signed apps, and only lets an update replace
  the installed app when it is signed with the same key. So the key is made once and kept (android/key.pem);
  keep that file, or later versions can't update the app (it would have to be removed first, which loses the save).

Run:  python3 android/make_apk.py   (after build.py)  →  knoflook-idle.apk
"""
import hashlib, io, os, re, struct, sys, zlib, zipfile, base64, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
PACKAGE = 'nl.knoflook.idle'
APP_NAME = 'Knoflook Idle'
MIN_SDK, TARGET_SDK = 24, 34          # Android 7 and newer


def version():
    """The game's own version number (from the built game), as the app's version too."""
    html = open(os.path.join(GAME, 'knoflook-idle.html'), encoding='utf-8').read()
    name = re.search(r"\bversion:\s*'(\d+\.\d+(?:\.\d+)?)'", html).group(1)   # (CFG.version, in 00-settings.js; 0.5 counts as 0.5.0)
    a, b, c = (int(x) for x in (name.split('.') + ['0'])[:3])
    return name, a * 10000 + b * 100 + c          # 0.4.6 → versionCode 406 (each new version must be higher)


# ===================================================================== classes.dex
def uleb(n):
    out = bytearray()
    while True:
        b = n & 0x7f; n >>= 7
        if n: out.append(b | 0x80)
        else: out.append(b); return bytes(out)


def make_dex():
    MAIN = 'L' + PACKAGE.replace('.', '/') + '/Main;'
    ACT, BUNDLE, CTX, VIEW, WIN = 'Landroid/app/Activity;', 'Landroid/os/Bundle;', 'Landroid/content/Context;', 'Landroid/view/View;', 'Landroid/view/Window;'
    WS, WV, STR = 'Landroid/webkit/WebSettings;', 'Landroid/webkit/WebView;', 'Ljava/lang/String;'
    URL = 'file:///android_asset/index.html'
    # every method used: (class, name, return type, [parameter types])
    methods = [
        (ACT, '<init>', 'V', []),
        (ACT, 'onCreate', 'V', [BUNDLE]),
        (ACT, 'requestWindowFeature', 'Z', ['I']),
        (ACT, 'getWindow', WIN, []),
        (ACT, 'setContentView', 'V', [VIEW]),
        (WIN, 'setFlags', 'V', ['I', 'I']),
        (WV, '<init>', 'V', [CTX]),
        (WV, 'getSettings', WS, []),
        (WV, 'loadUrl', 'V', [STR]),
        (WS, 'setJavaScriptEnabled', 'V', ['Z']),
        (WS, 'setDomStorageEnabled', 'V', ['Z']),
        (WS, 'setAllowFileAccess', 'V', ['Z']),
        (WS, 'setTextZoom', 'V', ['I']),
        (WV, 'setBackgroundColor', 'V', ['I']),
        (MAIN, '<init>', 'V', []),
        (MAIN, 'onCreate', 'V', [BUNDLE]),
    ]
    short = lambda t: 'L' if t[0] in 'L[' else t
    protos = sorted({(r, tuple(p)) for _, _, r, p in methods}, key=None)
    shorty = lambda r, p: short(r) + ''.join(short(x) for x in p)
    types = sorted({t for c, _, r, p in methods for t in [c, r, *p]})
    strings = sorted(set(types) | {n for _, n, _, _ in methods} | {shorty(r, p) for r, p in protos} | {URL})
    # (the lists must be sorted: strings by their text, types by their string, protos by return type then
    # parameters, methods by class, then name, then proto)
    S = {s: i for i, s in enumerate(strings)}
    T = {t: i for i, t in enumerate(sorted(types, key=lambda t: S[t]))}
    types = sorted(types, key=lambda t: S[t])
    protos.sort(key=lambda rp: (T[rp[0]], [T[x] for x in rp[1]]))
    P = {rp: i for i, rp in enumerate(protos)}
    methods.sort(key=lambda m: (T[m[0]], S[m[1]], P[(m[2], tuple(m[3]))]))
    M = {(c, n, tuple(p)): i for i, (c, n, r, p) in enumerate(methods)}
    m = lambda c, n, *p: M[(c, n, tuple(p))]

    # --- the bytecode. Registers: v0 v1 v2 for working, v3 = this, v4 = saved (the Bundle).
    def i35c(op, method, *regs):          # invoke-* {regs}, method
        r = list(regs) + [0] * (5 - len(regs))
        return struct.pack('<BBHH', op, (len(regs) << 4) | r[4], method, r[0] | (r[1] << 4) | (r[2] << 8) | (r[3] << 12))
    VIRT, SUPER, DIRECT = 0x6e, 0x6f, 0x70
    on_create = b''.join([
        i35c(SUPER, m(ACT, 'onCreate', BUNDLE), 3, 4),              # super.onCreate(saved)
        bytes([0x12, 0x10]),                                        # const/4 v0, 1
        i35c(VIRT, m(ACT, 'requestWindowFeature', 'I'), 3, 0),      # requestWindowFeature(1)
        i35c(VIRT, m(ACT, 'getWindow'), 3),                         # getWindow()
        bytes([0x0c, 0x00]),                                        # move-result-object v0
        struct.pack('<BBH', 0x13, 0x01, 1024),                      # const/16 v1, 1024
        i35c(VIRT, m(WIN, 'setFlags', 'I', 'I'), 0, 1, 1),          # .setFlags(1024, 1024)
        struct.pack('<BBH', 0x22, 0x00, T[WV]),                     # new-instance v0, WebView
        i35c(DIRECT, m(WV, '<init>', CTX), 0, 3),                   # new WebView(this)
        i35c(VIRT, m(WV, 'getSettings'), 0),                        # web.getSettings()
        bytes([0x0c, 0x01]),                                        # move-result-object v1
        bytes([0x12, 0x12]),                                        # const/4 v2, 1 (true)
        i35c(VIRT, m(WS, 'setJavaScriptEnabled', 'Z'), 1, 2),
        i35c(VIRT, m(WS, 'setDomStorageEnabled', 'Z'), 1, 2),
        i35c(VIRT, m(WS, 'setAllowFileAccess', 'Z'), 1, 2),
        struct.pack('<BBH', 0x13, 0x02, 100),                       # const/16 v2, 100
        i35c(VIRT, m(WS, 'setTextZoom', 'I'), 1, 2),                # s.setTextZoom(100): the phone's text size setting
                                                                    #   doesn't change the game's pixel fonts
        bytes([0x14, 0x02]) + struct.pack('<I', 0xff000000),       # const v2, black (0xff000000)
        i35c(VIRT, m(WV, 'setBackgroundColor', 'I'), 0, 2),         # web.setBackgroundColor(black): no white flash
        i35c(VIRT, m(ACT, 'setContentView', VIEW), 3, 0),           # setContentView(web)
        struct.pack('<BBH', 0x1a, 0x01, S[URL]),                    # const-string v1, URL
        i35c(VIRT, m(WV, 'loadUrl', STR), 0, 1),                    # web.loadUrl(URL)
        bytes([0x0e, 0x00]),                                        # return-void
    ])
    init = i35c(DIRECT, m(ACT, '<init>'), 0) + bytes([0x0e, 0x00])  # super(); return

    def code_item(regs, ins, outs, insns):
        return struct.pack('<HHHHII', regs, ins, outs, 0, 0, len(insns) // 2) + insns

    # --- lay the file out
    n_str, n_type, n_proto, n_meth = len(strings), len(types), len(protos), len(methods)
    off = 0x70
    str_ids_off = off; off += 4 * n_str
    type_ids_off = off; off += 4 * n_type
    proto_ids_off = off; off += 12 * n_proto
    meth_ids_off = off; off += 8 * n_meth
    class_defs_off = off; off += 32
    data_off = off
    data = bytearray()
    def align(n=4):
        while (data_off + len(data)) % n: data.append(0)
    align()
    codes_off = data_off + len(data)
    init_off = data_off + len(data); data += code_item(1, 1, 1, init); align()
    oc_off = data_off + len(data); data += code_item(5, 2, 3, on_create); align()
    # parameter lists
    tl_off = data_off + len(data); tl = {}
    for r, p in protos:
        if p and p not in tl:
            align(); tl[p] = data_off + len(data)
            data += struct.pack('<I', len(p)) + b''.join(struct.pack('<H', T[x]) for x in p)
    n_tl = len(tl)
    align()
    sd_off = data_off + len(data); str_offs = []
    for s in strings:
        str_offs.append(data_off + len(data))
        data += uleb(len(s)) + s.encode('utf-8') + b'\0'      # (plain ASCII: MUTF-8 is the same)
    cd_off = data_off + len(data)
    mi = M[(MAIN, '<init>', ())]; mo = M[(MAIN, 'onCreate', (BUNDLE,))]
    data += uleb(0) + uleb(0) + uleb(1) + uleb(1)
    data += uleb(mi) + uleb(0x10001) + uleb(init_off)          # public constructor
    data += uleb(mo) + uleb(0x0004) + uleb(oc_off)             # protected onCreate
    align()
    map_off = data_off + len(data)
    entries = [(0x0000, 1, 0), (0x0001, n_str, str_ids_off), (0x0002, n_type, type_ids_off), (0x0003, n_proto, proto_ids_off),
               (0x0005, n_meth, meth_ids_off), (0x0006, 1, class_defs_off), (0x2001, 2, codes_off)]
    if n_tl: entries.append((0x1001, n_tl, tl_off))
    entries += [(0x2002, n_str, sd_off), (0x2000, 1, cd_off), (0x1000, 1, map_off)]
    data += struct.pack('<I', len(entries)) + b''.join(struct.pack('<HHII', t, 0, n, o) for t, n, o in entries)
    size = data_off + len(data)

    body = bytearray()
    body += b''.join(struct.pack('<I', o) for o in str_offs)
    body += b''.join(struct.pack('<I', S[t]) for t in types)
    body += b''.join(struct.pack('<III', S[shorty(r, p)], T[r], tl.get(p, 0)) for r, p in protos)
    body += b''.join(struct.pack('<HHI', T[c], P[(r, tuple(p))], S[n]) for c, n, r, p in methods)
    body += struct.pack('<IIIIIIII', T[MAIN], 0x0001, T[ACT], 0, 0xffffffff, 0, cd_off, 0)
    assert 0x70 + len(body) == data_off
    head = struct.pack('<8s4x20sIIIIIIIIIIIIIIIIIIII', b'dex\n035\0', b'\0' * 20, size, 0x70, 0x12345678, 0, 0, map_off,
                       n_str, str_ids_off, n_type, type_ids_off, n_proto, proto_ids_off, 0, 0, n_meth, meth_ids_off,
                       1, class_defs_off, len(data), data_off)
    assert len(head) == 0x70
    dex = bytearray(head + body + data)
    dex[12:32] = hashlib.sha1(dex[32:]).digest()
    dex[8:12] = struct.pack('<I', zlib.adler32(bytes(dex[12:])) & 0xffffffff)
    return bytes(dex)


# ===================================================================== binary XML (AndroidManifest.xml)
ANDROID_NS = 'http://schemas.android.com/apk/res/android'
ATTR_IDS = {'theme': 0x01010000, 'label': 0x01010001, 'icon': 0x01010002, 'name': 0x01010003, 'exported': 0x01010010,
            'screenOrientation': 0x0101001e, 'configChanges': 0x0101001f, 'minSdkVersion': 0x0101020c,
            'versionCode': 0x0101021b, 'versionName': 0x0101021c, 'targetSdkVersion': 0x01010270,
            'hardwareAccelerated': 0x010102d3}
STR_T, INT_T, HEX_T, BOOL_T, REF_T = 0x03, 0x10, 0x11, 0x12, 0x01


def string_pool(strings, utf8=True):
    offs, blob = [], bytearray()
    for s in strings:
        offs.append(len(blob))
        b = s.encode('utf-8')
        assert len(s) < 128 and len(b) < 128
        blob += bytes([len(s), len(b)]) + b + b'\0'
    while len(blob) % 4: blob.append(0)
    header = 28
    start = header + 4 * len(strings)
    chunk = struct.pack('<HHIIIIII', 0x0001, header, start + len(blob) + 0, len(strings), 0, 0x100 if utf8 else 0, start, 0)
    return chunk + b''.join(struct.pack('<I', o) for o in offs) + bytes(blob)


def make_manifest(vname, vcode):
    # the tree: (tag, [(android?, attr, type, value)], children)
    tree = ('manifest', [(False, 'package', STR_T, PACKAGE), (True, 'versionCode', INT_T, vcode), (True, 'versionName', STR_T, vname)], [
        ('uses-sdk', [(True, 'minSdkVersion', INT_T, MIN_SDK), (True, 'targetSdkVersion', INT_T, TARGET_SDK)], []),
        ('uses-permission', [(True, 'name', STR_T, 'android.permission.INTERNET')], []),
        ('application', [(True, 'label', STR_T, APP_NAME), (True, 'icon', REF_T, 0x7f010000), (True, 'hardwareAccelerated', BOOL_T, True)], [
            ('activity', [(True, 'name', STR_T, PACKAGE + '.Main'), (True, 'exported', BOOL_T, True),
                          (True, 'screenOrientation', INT_T, 1),            # portrait
                          (True, 'configChanges', HEX_T, 0x04a0)], [         # (keyboard / size changes don't restart the game)
                ('intent-filter', [], [
                    ('action', [(True, 'name', STR_T, 'android.intent.action.MAIN')], []),
                    ('category', [(True, 'name', STR_T, 'android.intent.category.LAUNCHER')], []),
                ]),
            ]),
        ]),
    ])
    # strings: attribute names with an Android id first (in the same order as the id map), then everything else
    attr_names, others = [], []
    def collect(node):
        tag, attrs, kids = node
        for android, name, t, v in attrs:
            if android and name not in attr_names: attr_names.append(name)
            elif not android and name not in others: others.append(name)
            if t == STR_T and v not in others: others.append(v)
        if tag not in others: others.append(tag)
        for k in kids: collect(k)
    collect(tree)
    for s in ['android', ANDROID_NS]:
        if s not in others: others.append(s)
    others = [s for s in others if s not in attr_names]
    strings = attr_names + others
    I = {s: i for i, s in enumerate(strings)}
    NONE = 0xffffffff
    out = bytearray()
    out += string_pool(strings)
    ids = b''.join(struct.pack('<I', ATTR_IDS[n]) for n in attr_names)
    out += struct.pack('<HHI', 0x0180, 8, 8 + len(ids)) + ids
    out += struct.pack('<HHIIIII', 0x0100, 16, 24, 1, NONE, I['android'], I[ANDROID_NS])
    def element(node, line=[2]):
        nonlocal out
        tag, attrs, kids = node
        attrs = sorted(attrs, key=lambda a: ATTR_IDS[a[1]] if a[0] else 0)
        attrs = [a for a in attrs if a[0]] + [a for a in attrs if not a[0]]   # (ones without an Android id last)
        body = b''
        for android, name, t, v in attrs:
            raw = I[v] if t == STR_T else NONE
            data = I[v] if t == STR_T else (0xffffffff if v is True else 0) if t == BOOL_T else v
            body += struct.pack('<IIIHBBI', I[ANDROID_NS] if android else NONE, I[name], raw, 8, 0, t, data)
        ext = struct.pack('<IIHHHHHH', NONE, I[tag], 0x14, 0x14, len(attrs), 0, 0, 0)
        out += struct.pack('<HHIII', 0x0102, 16, 16 + len(ext) + len(body), line[0], NONE) + ext + body
        line[0] += 1
        for k in kids: element(k)
        out += struct.pack('<HHIIIII', 0x0103, 16, 24, line[0], NONE, NONE, I[tag])
        line[0] += 1
    element(tree)
    out += struct.pack('<HHIIIII', 0x0101, 16, 24, 99, NONE, I['android'], I[ANDROID_NS])
    return struct.pack('<HHI', 0x0003, 8, 8 + len(out)) + bytes(out)


# ===================================================================== resources.arsc (just the icon)
def make_arsc(icon_path='res/drawable/icon.png'):
    """One resource: drawable/icon (id 0x7f010000) → the icon picture."""
    def pool16(strings):            # (the package's own name/key pools: UTF-16 is the safest)
        offs, blob = [], bytearray()
        for s in strings:
            offs.append(len(blob)); blob += struct.pack('<H', len(s)) + s.encode('utf-16-le') + b'\0\0'
        while len(blob) % 4: blob.append(0)
        start = 28 + 4 * len(strings)
        return struct.pack('<HHIIIIII', 0x0001, 28, start + len(blob), len(strings), 0, 0, start, 0) + b''.join(struct.pack('<I', o) for o in offs) + bytes(blob)
    values = pool16([icon_path])
    types, keys = pool16(['drawable']), pool16(['icon'])
    spec = struct.pack('<HHIBBHI', 0x0202, 16, 16 + 4, 1, 0, 0, 1) + struct.pack('<I', 0)
    config = struct.pack('<I', 64) + b'\0' * 60                       # the default configuration (any screen)
    entry = struct.pack('<HHI', 8, 0, 0) + struct.pack('<HBBI', 8, 0, STR_T, 0)   # key 0 → value: string 0 (the path)
    header = 20 + len(config)
    tchunk = struct.pack('<HHIBBHII', 0x0201, header, header + 4 + len(entry), 1, 0, 0, 1, header + 4) + config + struct.pack('<I', 0) + entry
    name = PACKAGE.encode('utf-16-le').ljust(256, b'\0')
    pk_header = 288
    pkg_body = types + keys + spec + tchunk
    pkg = struct.pack('<HHII', 0x0200, pk_header, pk_header + len(pkg_body), 0x7f) + name + struct.pack('<IIIII', pk_header, 1, pk_header + len(types), 1, 0) + pkg_body
    assert len(pkg) == pk_header + len(pkg_body)
    body = values + pkg
    return struct.pack('<HHII', 0x0002, 12, 12 + len(body), 1) + body


# ===================================================================== the icon
def make_icon(size=192):
    from PIL import Image
    s = open(os.path.join(GAME, 'src', 'data.html'), encoding='utf-8').read()
    def sprite(name):
        m = re.search(r'\b' + name + r'\s*:\s*[\'"]data:image/png;base64,([A-Za-z0-9+/=]+)', s)
        return Image.open(io.BytesIO(base64.b64decode(m.group(1)))).convert('RGBA')
    bg, chest = sprite('background1'), sprite('chestClosed')
    cell = bg.crop((4, 4, 28, 28))                                     # 24×24 of the dirt, the chest in the middle
    cell.alpha_composite(chest, ((24 - chest.width) // 2, (24 - chest.height) // 2))
    out = io.BytesIO(); cell.resize((size, size), Image.NEAREST).save(out, 'PNG')   # (whole-pixel scaling: stays sharp)
    return out.getvalue()


# ===================================================================== the key and signing (APK Signature Scheme v2)
def key_and_cert():
    from cryptography import x509
    from cryptography.x509.oid import NameOID
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    path = os.path.join(HERE, 'key.pem')
    if os.path.exists(path):
        pem = open(path, 'rb').read()
        key = serialization.load_pem_private_key(pem, None)
        cert = x509.load_pem_x509_certificate(pem[pem.index(b'-----BEGIN CERTIFICATE'):])
    else:                                                              # (the first time only: make the key)
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, APP_NAME)])
        now = datetime.datetime(2026, 1, 1)
        cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
                .serial_number(x509.random_serial_number()).not_valid_before(now).not_valid_after(now + datetime.timedelta(days=365 * 40))
                .sign(key, hashes.SHA256()))
        open(path, 'wb').write(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
                               + cert.public_bytes(serialization.Encoding.PEM))
    return key, cert


def lp(b): return struct.pack('<I', len(b)) + b                     # (length-prefixed)


def sign_v2(apk):
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding
    eocd = apk.rindex(b'PK\x05\x06')
    cd_off, = struct.unpack('<I', apk[eocd + 16:eocd + 20])
    parts = [apk[:cd_off], apk[cd_off:eocd], apk[eocd:]]
    chunks = []
    for part in parts:
        for i in range(0, len(part), 1 << 20):
            c = part[i:i + (1 << 20)]
            chunks.append(hashlib.sha256(b'\xa5' + struct.pack('<I', len(c)) + c).digest())
    digest = hashlib.sha256(b'\x5a' + struct.pack('<I', len(chunks)) + b''.join(chunks)).digest()
    key, cert = key_and_cert()
    ALGO = 0x0103                                                      # RSASSA-PKCS1-v1_5 with SHA-256
    signed = lp(lp(struct.pack('<I', ALGO) + lp(digest))) + lp(lp(cert.public_bytes(serialization.Encoding.DER))) + lp(b'')
    sig = key.sign(signed, padding.PKCS1v15(), hashes.SHA256())
    pub = key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    signer = lp(signed) + lp(lp(struct.pack('<I', ALGO) + lp(sig))) + lp(pub)
    value = lp(lp(signer))
    pair = struct.pack('<QI', 4 + len(value), 0x7109871a) + value
    size = len(pair) + 8 + 16
    block = struct.pack('<Q', size) + pair + struct.pack('<Q', size) + b'APK Sig Block 42'
    new_eocd = bytearray(parts[2]); new_eocd[16:20] = struct.pack('<I', cd_off + len(block))
    return parts[0] + block + parts[1] + bytes(new_eocd)


# ===================================================================== pack it
def build(out_path):
    vname, vcode = version()
    game = open(os.path.join(GAME, 'knoflook-idle.html'), 'rb').read()
    files = [('AndroidManifest.xml', make_manifest(vname, vcode), True),
             ('classes.dex', make_dex(), True),
             ('resources.arsc', make_arsc(), False),                  # (must be stored as is, not compressed)
             ('res/drawable/icon.png', make_icon(), False),
             ('assets/index.html', game, True)]
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as z:
        for name, data, deflate in files:
            info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED if deflate else zipfile.ZIP_STORED
            if not deflate:                                            # stored files start on a 4-byte boundary
                here = buf.tell() + 30 + len(name.encode())
                info.extra = b'\0' * ((4 - here % 4) % 4)
            z.writestr(info, data)
    apk = sign_v2(buf.getvalue())
    open(out_path, 'wb').write(apk)
    return vname, vcode, len(apk)


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(GAME, 'knoflook-idle.apk')
    vname, vcode, size = build(out)
    print(f'{out}: version {vname} ({vcode}), {size // 1024} KB')
