"""Parsers for Warcraft III text/binary formats used by the toolkit."""
import re
import struct


def parse_slk(text):
    """SYLK table -> {row id: {column: value}} (first column is the id)."""
    x = y = 0
    cells = {}
    for line in text.split('\n'):
        line = line.rstrip('\r')
        if not (line.startswith('C;') or line.startswith('F;')):
            continue
        parts = line.split(';')
        has_k = False
        for p in parts[1:]:
            if not p:
                continue
            if p[0] == 'X':
                x = int(p[1:])
            elif p[0] == 'Y':
                y = int(p[1:])
            elif p[0] == 'K':
                has_k = True
        if parts[0] == 'C' and has_k:
            val = line[line.find(';K') + 2:]
            if val.startswith('"'):
                val = val[1:]
                if val.endswith('"'):
                    val = val[:-1]
            cells[(y, x)] = val
    cols = {cx: v for (cy, cx), v in cells.items() if cy == 1}
    rows = {}
    for (cy, cx), v in cells.items():
        if cy != 1:
            rows.setdefault(cy, {})[cols.get(cx, str(cx))] = v
    idc = cols.get(1)
    return {r[idc]: r for r in rows.values() if idc in r}


def parse_ini(text, into=None):
    """Object-editor .txt (INI-like) -> {section: {key: value}}; merges into `into`."""
    res = into if into is not None else {}
    cur = None
    for line in text.split('\n'):
        line = line.rstrip('\r')
        if line.startswith('['):
            cur = line[1:line.find(']')]
            res.setdefault(cur, {})
            continue
        if cur is None or '=' not in line or line.startswith('//'):
            continue
        k, v = line.split('=', 1)
        if len(v) >= 2 and v.startswith('"') and v.endswith('"') and v.count('"') == 2:
            v = v[1:-1]
        res[cur][k] = v
    return res


def parse_wts(text):
    """war3map.wts -> {int id: string}."""
    return {int(a): b for a, b in re.findall(r'STRING (\d+)\s*(?://[^\n]*\n)?\s*\{\r?\n(.*?)\r?\n\}', text, re.S)}


def map_name(w3i, wts):
    """Map name from war3map.w3i, with TRIGSTR references resolved."""
    fmt = struct.unpack_from('<I', w3i, 0)[0]
    p = 12 + (16 if fmt >= 28 else 0)
    end = w3i.index(b'\0', p)
    name = w3i[p:end].decode('utf-8', 'replace')
    m = re.match(r'TRIGSTR_(\d+)', name)
    if m:
        name = wts.get(int(m.group(1)), name)
    return re.sub(r'\|c[0-9a-fA-F]{8}|\|r', '', name).strip()


def map_bounds(w3e):
    """Playable world rectangle from war3map.w3e: (x0, x1, y0, y1)."""
    n = struct.unpack_from('<I', w3e, 13)[0]
    p = 17 + 4 * n
    c = struct.unpack_from('<I', w3e, p)[0]
    p += 4 + 4 * c
    w, h = struct.unpack_from('<II', w3e, p)
    ox, oy = struct.unpack_from('<ff', w3e, p + 8)
    return (ox, ox + (w - 1) * 128, oy, oy + (h - 1) * 128)


def strip_colors(s):
    return re.sub(r'\|c[0-9a-fA-F]{8}|\|r', '', s or '')
