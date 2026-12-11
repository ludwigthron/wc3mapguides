"""Turn extras.* results into site data: boxes.json, gains.json, portals.json, towns.json (+ unit locations)."""
import json
import math
import os
import re
from collections import Counter

from . import extras

SIMPLE_AMOUNT = re.compile(r'^\d+(–\d+)?( \+ sponsor-rank bonus)?$')


def _dump(obj, path):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(obj, f, separators=(',', ':'), ensure_ascii=False)


def _range(conds, key):
    lo, hi = None, None
    for c in conds:
        for m in re.finditer(key + r'\s*(<=|<|>=|>|==)\s*(\d+)', c):
            if c.startswith('NOT'):
                continue
            op, v = m.group(1), int(m.group(2))
            if op in ('<', '<='):
                v = v - 1 if op == '<' else v
                hi = v if hi is None else min(hi, v)
            elif op in ('>', '>='):
                v = v + 1 if op == '>' else v
                lo = v if lo is None else max(lo, v)
            else:
                lo = hi = v
    return lo, hi


def _class_kind(conds):
    j = ' '.join(conds)
    if re.search(r'Hero class id >= 1 AND Hero class id <= 21', j):
        return 'Demigod Power (Original classes)'
    if 'A43Y' in j:
        return 'Demigod Power'
    if re.search(r'Hero class id == 39', j):
        return 'Honor (Mercenary)'
    if re.search(r'Hero class id == 41', j):
        return 'Devotion / Otaku Power (Anime)'
    if re.search(r'Hero class id (>=|>) ?10\d|Hero class id >= 101|Hero class id == 1\d\d', j):
        return 'Data (Digimon)'
    return 'Class points (any class)'


def export_extras(out_dir, script, desc, rules, units_raw, items_raw, item_src, placements, unit_rows):
    # ------------------------------------------------------------------ towns + locations
    towns = extras.towns(script, placements, units_raw, rules)
    R = extras.rects(script)
    for u in unit_rows:
        if u['sw']:
            c = Counter(extras.describe(x, y, towns) for x, y in u['sw'])
            u['wh'] = c.most_common(1)[0][0]
    by_id = {u['id']: u for u in unit_rows}

    # ------------------------------------------------------------------ boxes
    bx = extras.boxes(script, set(items_raw))
    boxes = []
    for bid, b in bx.items():
        src = []
        for s in item_src.get(bid, []):
            j = ' '.join(s.get('c', []))
            if s['f'].startswith('Using an item'):
                m = re.search(r'Item == \{i:(\w{4})\}', j)
                if m:
                    src.append(dict(u=[], i=m.group(1), p=s.get('ch'), fame=None, f='Inside another box', c=[]))
                continue
            bosses = re.findall(r'\{u:(\w{4})\}', j) if ('Boss killed' in j or s['t'] == 'drop') else []
            if s['t'] == 'drop':
                bosses = [s['u']]
            fame = re.search(r'Fame >= (\d+)', j)
            p = s.get('ch') if s['t'] == 'reward' else (1.0 / s['n'] if s.get('n') else None)
            src.append(dict(u=bosses, p=p, fame=int(fame.group(1)) if fame else None, f=s['f'],
                            c=[c for c in s.get('c', []) if 'Boss killed' not in c and not c.startswith('Fame')]))
        merged = {}
        for s in src:
            if s.get('i'):
                if s['i'] in merged:
                    merged[s['i']]['p'] = round((merged[s['i']]['p'] or 0) + (s['p'] or 0), 6)
                    s['dup'] = True
                else:
                    merged[s['i']] = s
        src = [s for s in src if not s.get('dup')]
        for r in b['rolls']:
            for o in r['out']:
                o['c'] = desc.clean_or_empty(o['c'])
        boxes.append(dict(id=bid, rolls=b['rolls'], src=src))
    _dump(boxes, os.path.join(out_dir, 'boxes.json'))

    # ------------------------------------------------------------------ gains (fame / class points / stats / gold bars / season)
    raw = extras.gains(script, rules)
    ev, _ = extras.trigger_events(script)
    gains = []
    for g in raw:
        evs = g['ev'] or sorted({e for r in script.refs.get(g['fn'], [])[:5] for e in ev.get(r['caller'], [])})
        conds = desc.clean(g['conds'] + [c for r in script.refs.get(g['fn'], [])[:1] for c in r['conds']])
        if conds is None:
            continue
        amount = g['amount'] if SIMPLE_AMOUNT.match(g['amount']) else 'varies'
        res = g['res']
        if res == 'Class points':
            res = _class_kind(conds)
            key = 'Class points'
        elif res == 'Base stat':
            key = 'Base ' + g['stat']
        else:
            key = res
        lo, hi = _range(conds, re.escape(key))
        subj = None
        allc = conds + [c for r in script.refs.get(g['fn'], [])[:6] for c in (desc.clean_or_empty(r['conds']))]
        for c in allc:
            m = re.search(r'(Killed unit|Trigger unit|Item|Spell target) == \{([ui]):(\w{4})\}', c)
            if m:
                subj = [m.group(2), m.group(3)]
                break
        where = by_id.get(subj[1], {}).get('wh', '') if subj and subj[0] == 'u' else ''
        gains.append(dict(r=res, cat=g['res'], st=g['stat'], a=amount, p=g['chance'], ev=evs, s=subj, lo=lo, hi=hi,
                          c=[c for c in conds if re.sub(r'[()\s]|AND|' + re.escape(key) + r'\s*(<=|>=|<|>|==)\s*\d+', '', c)][:8],
                          wh=where, f=desc.flabel(g['fn'])))
    # merge exact duplicates
    seen, uniq = set(), []
    for g in gains:
        k = json.dumps(g, sort_keys=True)
        if k not in seen:
            seen.add(k)
            uniq.append(g)
    _dump(uniq, os.path.join(out_dir, 'gains.json'))

    # ------------------------------------------------------------------ portals
    wm = rules.get('portal_words', {})

    def nice(n):
        n = re.sub(r'^(Move|Trig_)', '', n)
        n = re.sub(r'([a-z0-9])([A-Z])', r'\1 \2', n).replace('_', ' ')
        for a, b in wm.items():
            n = re.sub(r'\b' + a + r'\b', b, n)
        return re.sub(r'\s+', ' ', n).strip()

    def center(r):
        x0, y0, x1, y1 = R[r]
        return (x0 + x1) / 2, (y0 + y1) / 2

    def inside(r):
        x, y = center(r)
        near = [(u['lv'], u['id']) for u in unit_rows if u['c'] in ('boss', 'monster')
                for px, py in u['sw'][:50] if math.hypot(px - x, py - y) < 1400]
        return [i for _, i in sorted(set(near), reverse=True)[:4]]

    portals = []
    for p in extras.portals(script, rules):
        ent = p['enter'][0] if p['enter'] else None
        routes = []
        for r in p['routes']:
            routes.append(dict(c=desc.clean_or_empty(r['c']), to=extras.describe(*center(r['dest']), towns), inside=inside(r['dest'])))
        msgs = [dict(t=m['t'], c=desc.clean_or_empty(m['c'])) for m in p['msgs']]
        req = desc.clean_or_empty(p['conds'])
        simple = not any(r['c'] for r in routes) and not msgs and all('IsUnitType' in c or 'hero' in c.lower() for c in req)
        portals.append(dict(n=nice(p['name']), at=extras.describe(*center(ent), towns) if ent else '',
                            xy=[round(v) for v in center(ent)] if ent else None, req=[c for c in req if 'IsUnitType' not in c],
                            routes=routes, msgs=msgs, simple=simple))
    portals.sort(key=lambda x: (x['simple'], x['n']))
    _dump(portals, os.path.join(out_dir, 'portals.json'))
    _dump(towns, os.path.join(out_dir, 'towns.json'))
    return dict(boxes=len(boxes), gains=len(uniq), portals=len(portals), towns=len(towns))
