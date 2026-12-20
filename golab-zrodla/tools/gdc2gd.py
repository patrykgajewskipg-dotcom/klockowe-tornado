#!/usr/bin/env python3
"""Odzyskiwanie tekstu GDScript z binarnych tokenów Godot 4.7 (.gdc, TOKENIZER_VERSION 101).
Komentarze nie są zapisywane w .gdc, więc przepadają; reszta kodu (nazwy, stałe, struktura) wraca."""
import struct, sys, os, zstandard

NAMES = ["", "@", "", "", "<", "<=", ">", ">=", "==", "!=", "and", "or", "not", "&&", "||", "!", "&", "|", "~", "^", "<<", ">>",
         "+", "-", "*", "**", "/", "%", "=", "+=", "-=", "*=", "**=", "/=", "%=", "<<=", ">>=", "&=", "|=", "^=",
         "if", "elif", "else", "for", "while", "break", "continue", "pass", "return", "match", "when",
         "as", "assert", "await", "breakpoint", "class", "class_name", "const", "enum", "extends", "func", "in", "is",
         "namespace", "preload", "self", "signal", "static", "super", "trait", "var", "void", "yield",
         "[", "]", "{", "}", "(", ")", ",", ";", ".", "..", "...", ":", "$", "->", "_",
         "<NL>", "<IN>", "<DE>", "PI", "TAU", "INF", "NAN", "<<<<<<<", "`", "?", "<ERR>", "<EOF>"]
T = {n: i for i, n in enumerate(["EMPTY", "ANNOTATION", "IDENTIFIER", "LITERAL"])}
NL, IN, DE, EOF = NAMES.index("<NL>"), NAMES.index("<IN>"), NAMES.index("<DE>"), NAMES.index("<EOF>")
KW = set(NAMES[10:13] + NAMES[40:75])
BINOPS = set(NAMES[4:12] + NAMES[13:15] + NAMES[16:40] + ["->", "in", "is", "as", "and", "or"])


def u32(b, o): return struct.unpack_from('<I', b, o)[0]


def fmt_float(f):
    if f != f: return "NAN"
    if f in (float('inf'), float('-inf')): return "INF" if f > 0 else "-INF"
    r = repr(f)
    if 'e' in r or 'E' in r:
        r = ('%.17g' % f)
        if '.' not in r and 'e' not in r: r += '.0'
    return r


def fstr(s):
    return '"' + s.replace('\\', '\\\\').replace('"', '\\"').replace('\n', '\\n').replace('\t', '\\t').replace('\r', '\\r') + '"'


def dvar(b, o):
    h = u32(b, o); t = h & 0xFFFF; f64 = h & (1 << 16); o += 4
    def fl(n):
        nonlocal o
        if f64: v = struct.unpack_from('<%dd' % n, b, o); o += 8 * n
        else: v = struct.unpack_from('<%df' % n, b, o); o += 4 * n
        return [fmt_float(x) for x in v]
    def ii(n):
        nonlocal o
        v = struct.unpack_from('<%di' % n, b, o); o += 4 * n; return [str(x) for x in v]
    def s():
        nonlocal o
        l = u32(b, o); o += 4; v = b[o:o + l].decode('utf-8'); o += l + ((4 - l % 4) % 4); return v
    if t == 0: return 'null', o
    if t == 1: v = u32(b, o); return ('true' if v else 'false'), o + 4
    if t == 2:
        if f64: return str(struct.unpack_from('<q', b, o)[0]), o + 8
        return str(struct.unpack_from('<i', b, o)[0]), o + 4
    if t == 3: return fl(1)[0], o
    if t == 4: return fstr(s()), o
    if t == 21: return '&' + fstr(s()), o
    if t == 5: return 'Vector2(%s)' % ', '.join(fl(2)), o
    if t == 6: return 'Vector2i(%s)' % ', '.join(ii(2)), o
    if t == 9: return 'Vector3(%s)' % ', '.join(fl(3)), o
    if t == 10: return 'Vector3i(%s)' % ', '.join(ii(3)), o
    if t == 20:
        v = struct.unpack_from('<4f', b, o); return 'Color(%s)' % ', '.join(fmt_float(x) for x in v), o + 16
    raise ValueError('nieobsługiwany typ Variant %d' % t)


def decode(data):
    assert data[:4] == b'GDSC', 'to nie jest .gdc'
    ver = u32(data, 4); assert ver == 101, 'wersja %d' % ver
    size = u32(data, 8)
    c = data[12:] if size == 0 else zstandard.ZstdDecompressor().decompress(data[12:], max_output_size=size)
    nid, ncon, nline, ntok = (u32(c, i) for i in (0, 4, 8, 12)); o = 16
    ids = []
    for _ in range(nid):
        l = u32(c, o); o += 4
        ids.append(''.join(chr(u32(bytes(x ^ 0xb6 for x in c[o + 4 * j:o + 4 * j + 4]), 0)) for j in range(l))); o += 4 * l
    cons = []
    for _ in range(ncon):
        v, o = dvar(c, o); cons.append(v)
    lmap = {}
    for _ in range(nline):
        lmap[u32(c, o)] = [u32(c, o + 4), None]; o += 8
    for _ in range(nline):
        lmap[u32(c, o)][1] = u32(c, o + 4); o += 8
    toks = []
    for _ in range(ntok):
        if c[o] & 0x80: tt = u32(c, o); o += 4
        else: tt = c[o]; o += 1
        line = u32(c, o); o += 4
        typ = tt & 0x7F; idx = tt >> 8
        if typ == 1: txt = '@' + ids[idx]
        elif typ == 2: txt = ids[idx]
        elif typ == 3: txt = cons[idx]
        else: txt = NAMES[typ]
        toks.append((typ, txt, line))
    return toks, lmap


def join(ts):
    s = ''; prev = None
    for i, t in enumerate(ts):
        if prev is None: s = t; prev = t; continue
        nosp = t in (')', ']', ',', ':', '.') or prev in ('(', '[', '.', '$', '!', '~')
        if t in ('(', '[') and prev not in KW | BINOPS and (prev[-1:].isalnum() or prev[-1:] in ('_', ')', ']', '"')): nosp = True
        if prev.startswith('@') and t == '(': nosp = True
        if prev == '-' and (i < 2 or ts[i - 2] in BINOPS | KW | {'(', '[', ',', ':', '=', '{', 'return'}): nosp = True
        if t == '}' : nosp = False
        s += ('' if nosp else ' ') + t; prev = t
    return s


def render(toks, lmap, tab=1):
    out = []; cur = []; curline = 1; curcol = 1
    def flush():
        if cur:
            while len(out) < curline - 1: out.append('')
            ind = (curcol - 1) // tab
            out.append('\t' * ind + ' ' * ((curcol - 1) % tab) + join(cur))
        cur.clear()
    for i, (typ, txt, line) in enumerate(toks):
        if i in lmap:
            flush(); curline, curcol = lmap[i]
        if i == 0: curline, curcol = line, 1
        if typ == EOF: break
        cur.append(txt)
    flush()
    return '\n'.join(out) + '\n'


if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    for dp, dn, fn in os.walk(src):
        for f in fn:
            if f.endswith('.gdc'):
                p = os.path.join(dp, f); rel = os.path.relpath(p, src)[:-1]
                q = os.path.join(dst, rel); os.makedirs(os.path.dirname(q), exist_ok=True)
                try:
                    open(q, 'w', encoding='utf-8').write(render(*decode(open(p, 'rb').read())))
                    print('OK ', rel)
                except Exception as e:
                    print('ERR', rel, e)
