"""Second-pass script analysis that the reference spreadsheet covered and the first version did not:

  * boxes      - what every "use item" box (Box of Time, Jewel Box, chests...) gives, with chances
  * gains      - every place the script raises Fame, class points, base stats, Gold Bars or Season Points
  * portals    - enter-region triggers: requirements per realm, destination, refusal messages
  * towns      - named anchors used to describe locations ("far north-east of Beginner Village")
  * events     - which game event fires each trigger action (kill, use item, buy, enter area...)
"""
import math
import re
from collections import defaultdict

ID4 = r"'(\w{4})'"
EVENT_NAMES = {
    'DEATH': 'Kill', 'USE_ITEM': 'Use item', 'PICKUP_ITEM': 'Pick up item', 'SELL_ITEM': 'Buy from shop',
    'PAWN_ITEM': 'Sell to shop', 'ATTACKED': 'Attack / talk to NPC', 'SPELL_EFFECT': 'Cast skill',
    'SPELL_CAST': 'Cast skill', 'DROP_ITEM': 'Drop item', 'HERO_LEVEL': 'Level up', 'DAMAGED': 'Deal damage',
    'SELL': 'Buy unit', 'CHAT': 'Chat command', 'ENTER': 'Enter area', 'DIALOG': 'Dialog choice', 'TIMER': 'Timer',
}


# ---------------------------------------------------------------------------------------------- helpers
def _block_end(lines, i):
    """Index of the endif matching the `if` on line i."""
    depth = 0
    for k in range(i, len(lines)):
        s = lines[k].strip()
        if re.match(r'if\b.*\bthen\b', s) and not s.startswith('elseif'):
            depth += 1
        elif s.startswith('endif'):
            depth -= 1
            if depth == 0:
                return k
    return len(lines) - 1


def _cond_count(cond, rnd):
    """If `cond` tests a known random variable, return (hits, total, var)."""
    m = re.search(r'(\w+)\s*(==|<=|<|>=|>)\s*(\d+)', cond)
    if not m or m.group(1) not in rnd:
        return None
    lo, hi = rnd[m.group(1)]
    op, k, tot = m.group(2), int(m.group(3)), hi - lo + 1
    cnt = {'==': 1, '<=': k - lo + 1, '<': k - lo, '>=': hi - k + 1, '>': hi - k}[op]
    return max(0, min(cnt, tot)), tot, m.group(1)


def _inline_chance(cond):
    m = re.search(r'GetRandomInt\(\s*(\d+)\s*,\s*(\d+)\s*\)\s*(<=|<|==)\s*(\d+)', cond)
    if m:
        lo, hi, op, k = int(m.group(1)), int(m.group(2)), m.group(3), int(m.group(4))
        cnt = {'<=': k - lo + 1, '<': k - lo, '==': 1}[op]
        return max(0, min(cnt, hi - lo + 1)) / (hi - lo + 1)
    m = re.search(r'GetRandomReal\(\s*([\d.]+)\s*,\s*([\d.]+)\s*\)\s*(<=|<)\s*([\d.]+)', cond)
    if m:
        lo, hi, k = float(m.group(1)), float(m.group(2)), float(m.group(4))
        return max(0.0, min(1.0, (k - lo) / (hi - lo))) if hi > lo else None
    return None


# ---------------------------------------------------------------------------------------------- events
def trigger_events(script):
    """action/condition function -> event labels, and condition function -> required conditions."""
    ev = defaultdict(set)
    cond_of = defaultdict(list)
    L = script.lines
    for fn, (a, b) in script.funcs.items():
        if b is None:
            continue
        body = L[a:b]
        found, actions, conds = set(), [], []
        for l in body:
            for m in re.finditer(r'EVENT_PLAYER_UNIT_(\w+)|EVENT_UNIT_(\w+)', l):
                found.add((m.group(1) or m.group(2)))
            if 'TriggerRegisterPlayerChatEvent' in l:
                found.add('CHAT')
            if re.search(r'TriggerRegisterEnterRect|TriggerRegisterEnterRegion', l):
                found.add('ENTER')
            if 'TriggerRegisterDialog' in l:
                found.add('DIALOG')
            if re.search(r'TriggerRegisterTimerEvent', l):
                found.add('TIMER')
            m = re.search(r'TriggerAddAction\(\s*[\w\[\]]+\s*,\s*function (\w+)\)', l)
            if m:
                actions.append(m.group(1))
            m = re.search(r'TriggerAddCondition\(\s*[\w\[\]]+\s*,\s*Condition\(function (\w+)\)\)', l)
            if m:
                conds.append(m.group(1))
        if not found:
            continue
        labels = {EVENT_NAMES.get(e, e.replace('_', ' ').title()) for e in found}
        for f in actions + conds:
            ev[f] |= labels
        for a_ in actions:
            cond_of[a_] += conds
    req = {}
    for fn in {c for v in cond_of.values() for c in v}:
        if fn not in script.funcs or script.funcs[fn][1] is None:
            continue
        a, b = script.funcs[fn]
        out, body = [], [x.strip() for x in L[a + 1:b]]
        for i, s in enumerate(body):
            m = re.match(r'if \( not (.*) \) then$', s)
            if m and i + 1 < len(body) and body[i + 1] == 'return false':
                out.append(m.group(1).strip())
                continue
            m = re.match(r'if (.*) then$', s)
            if m and i + 1 < len(body) and body[i + 1] == 'return false':
                out.append('else (not: ' + m.group(1).strip() + ')')
                continue
            m = re.match(r'return (.+)$', s)
            if m and m.group(1) not in ('true', 'false'):
                out.append(m.group(1).strip())
        req[fn] = out
    action_conds = {a_: [c for f in cs for c in req.get(f, [])] for a_, cs in cond_of.items()}
    return {k: sorted(v) for k, v in ev.items()}, action_conds


# ---------------------------------------------------------------------------------------------- boxes
AWARD = [
    ('item', re.compile(r"(?:UnitAddItemById(?:Swapped)?|UnitAddItemToSlotById|CreateItem(?:Loc)?)\(\s*'(\w{4})'")),
    ('goldbar', re.compile(r"set udg_Hero_Gold\[(\w+)\]\s*=\s*udg_Hero_Gold\[\1\]\s*\+\s*(.+)$")),
    ('season', re.compile(r"set nSeasonPoint\[(\w+)\]\s*=\s*nSeasonPoint\[\1\]\s*\+\s*(.+)$")),
    ('class', re.compile(r"set udg_Hero_Skill\[(\w+)\]\s*=\s*udg_Hero_Skill\[\1\]\s*\+\s*(.+)$")),
    ('gold', re.compile(r"AdjustPlayerStateBJ\(\s*([\w.]+)\s*,\s*[^,]+,\s*PLAYER_STATE_RESOURCE_GOLD\)")),
    ('fame', re.compile(r"AdjustPlayerStateBJ\(\s*([\w.]+)\s*,\s*[^,]+,\s*PLAYER_STATE_RESOURCE_LUMBER\)")),
]


def _amount(expr, locals_):
    expr = expr.strip()
    m = re.match(r'^(\d+)$', expr)
    if m:
        return m.group(1)
    m = re.match(r'^GetRandomInt\(\s*(\d+)\s*,\s*(\d+)\s*\)', expr)
    if m:
        return f'{m.group(1)}–{m.group(2)}'
    base = re.split(r'\s*\+\s*', expr)
    parts = []
    for p in base:
        p = p.strip('() ')
        if re.match(r'^\d+$', p):
            parts.append(p)
        elif p.startswith('TT_TYPE1'):
            parts.append('sponsor-rank bonus')
        elif p in locals_:
            parts.append(_amount(locals_[p], {}))
        else:
            m = re.match(r'GetRandomInt\(\s*(\d+)\s*,\s*(\d+)\s*\)', p)
            parts.append(f'{m.group(1)}–{m.group(2)}' if m else p)
    return ' + '.join(parts)


def _locals(lines, a, upto):
    out = {}
    for k in range(a, upto):
        m = re.match(r'\s*(?:local \w+ )?(?:set )?(\w+)\s*=\s*(.+?)\s*$', lines[k])
        if m and not lines[k].strip().startswith(('if', 'call', '//')):
            out[m.group(1)] = m.group(2)
    return out


def boxes(script, item_ids):
    """For every `if GetItemTypeId(GetManipulatedItem()) == 'X'` block inside a use-item trigger, list
    the rolls (each GetRandomInt starts a new roll) and the outcomes with their chances."""
    L = script.lines
    ev, _ = trigger_events(script)
    out = {}
    for fn, (a, b) in script.funcs.items():
        if b is None or 'Use item' not in ev.get(fn, ()):
            continue
        i = a
        while i < b:
            m = re.match(r"\s*if \( GetItemTypeId\(GetManipulatedItem\(\)\) == '(\w{4})' \) then\s*$", L[i])
            if not m:
                i += 1
                continue
            box, end = m.group(1), _block_end(L, i)
            rolls, rnd, cur, stack = [], {}, None, []
            chain = []  # per nested if: list of branch probabilities
            loc = _locals(L, a, i)
            for k in range(i + 1, end):
                s = re.sub(r'\s*//.*$', '', L[k].strip())
                if not s:
                    continue
                mr = re.match(r'set (\w+)\s*=\s*GetRandomInt\(\s*(\d+)\s*,\s*(\d+)\s*\)', s)
                if mr:
                    rnd[mr.group(1)] = (int(mr.group(2)), int(mr.group(3)))
                    cur = dict(range=f'{mr.group(2)}–{mr.group(3)}', out=[])
                    rolls.append(cur)
                    continue
                mi = re.match(r'if (.*) then$', s)
                if mi and not s.startswith('elseif'):
                    stack.append(mi.group(1))
                    chain.append([])
                    continue
                me = re.match(r'elseif (.*) then$', s)
                if me and stack:
                    stack[-1] = me.group(1)
                    continue
                if s == 'else' and stack:
                    stack[-1] = '__else__'
                    continue
                if s.startswith('endif') and stack:
                    stack.pop()
                    chain.pop()
                    continue
                for kind, rx in AWARD:
                    ma = rx.search(s)
                    if not ma:
                        continue
                    p, conds = 1.0, []
                    for depth, c in enumerate(stack):
                        if c == '__else__':
                            p *= max(0.0, 1.0 - sum(chain[depth]))
                            continue
                        cc = _cond_count(c, rnd)
                        if cc:
                            q = cc[0] / cc[1]
                            p *= q
                            if q not in chain[depth]:
                                chain[depth].append(q)
                            continue
                        ic = _inline_chance(c)
                        if ic is not None:
                            p *= ic
                            continue
                        conds.append(c)
                    if kind == 'item':
                        if ma.group(1) == box or ma.group(1) not in item_ids:
                            break
                        what = dict(kind='item', id=ma.group(1))
                    else:
                        what = dict(kind=kind, amount=_amount(ma.group(2) if kind in ('goldbar', 'season', 'class') else ma.group(1), loc))
                        if kind in ('gold', 'fame') and what['amount'].startswith('-'):
                            break
                    if cur is None:
                        cur = dict(range='', out=[])
                        rolls.append(cur)
                    key = '|'.join(stack)
                    grp = next((o for o in cur['out'] if o['key'] == key), None)
                    if grp is None:
                        grp = dict(key=key, p=round(p, 6), c=conds, give=[])
                        cur['out'].append(grp)
                    grp['give'].append(what)
                    break
            rolls = [r for r in rolls if r['out']]
            for r in rolls:
                tot = sum(o['p'] for o in r['out'] if not o['c'])
                r['none'] = round(max(0.0, 1.0 - tot), 6) if r['range'] and tot < 0.999 else 0
                for o in r['out']:
                    o.pop('key', None)
            if rolls and box not in out:
                out[box] = dict(id=box, fn=fn, rolls=rolls)
            i = end + 1
    return out


# ---------------------------------------------------------------------------------------------- gains
GAIN = [
    ('Fame', re.compile(r"AdjustPlayerStateBJ\(\s*([\w.]+)\s*,\s*[^,]+,\s*PLAYER_STATE_RESOURCE_LUMBER\)")),
    ('Fame', re.compile(r"SetPlayerState\([^,]+,\s*PLAYER_STATE_RESOURCE_LUMBER,\s*GetPlayerState\([^)]*\)\s*\+\s*([^)]+)\)")),
    ('Fame', re.compile(r"(?:\w*FAME_Add|\w*FAME_Act|TRFame_Add|V214_FameAdd)\(\s*[^,]+,\s*([^)]+)\)")),
    ('Class points', re.compile(r"set udg_Hero_Skill\[(?:\w+)\]\s*=\s*udg_Hero_Skill\[(?:\w+)\]\s*\+\s*(.+)$")),
    ('Gold Bars', re.compile(r"set udg_Hero_Gold\[(?:\w+)\]\s*=\s*udg_Hero_Gold\[(?:\w+)\]\s*\+\s*(.+)$")),
    ('Season Points', re.compile(r"set nSeasonPoint\[(?:\w+)\]\s*=\s*nSeasonPoint\[(?:\w+)\]\s*\+\s*(.+)$")),
    ('Base stat', re.compile(r"ModifyHeroStat\(bj_HEROSTAT_(STR|AGI|INT),\s*[^,]+,\s*bj_MODIFYMETHOD_ADD,\s*(.+)\)\s*$")),
]
SKIP_FN = re.compile(r'^(Load_|SaveEngine|V211_Save|Trig_Hero_Save|TRDev|CyLoja_Reembolso|KK_|JN|Save)')


def gains(script, rules):
    ev, acond = trigger_events(script)
    L = script.lines
    out = []
    for fn, (a, b) in script.funcs.items():
        if b is None or SKIP_FN.match(fn):
            continue
        stack, rnd = [], {}
        for i in range(a + 1, b):
            s = re.sub(r'\s*//.*$', '', L[i].strip())
            if not s:
                continue
            m = re.match(r'if (.*) then$', s)
            if m and not s.startswith('elseif'):
                stack.append(m.group(1))
                continue
            m = re.match(r'elseif (.*) then$', s)
            if m and stack:
                stack[-1] = m.group(1)
                continue
            if s == 'else' and stack:
                stack[-1] = 'else (not: ' + stack[-1] + ')'
                continue
            if s.startswith('endif') and stack:
                stack.pop()
                continue
            m = re.search(r'set (\w+)\s*=\s*GetRandomInt\(\s*(\d+)\s*,\s*(\d+)\s*\)', s)
            if m:
                rnd[m.group(1)] = (int(m.group(2)), int(m.group(3)))
            for res, rx in GAIN:
                mg = rx.search(s)
                if not mg:
                    continue
                stat = None
                if res == 'Base stat':
                    stat, expr = mg.group(1), mg.group(2)
                else:
                    expr = mg.group(1)
                amount = _amount(expr, _locals(L, a, i))
                if amount.startswith('-') or amount in ('0', ''):
                    break
                chance, conds = 1.0, []
                for c in stack:
                    cc = _cond_count(c, rnd)
                    if cc:
                        chance *= cc[0] / cc[1]
                        continue
                    ic = _inline_chance(c)
                    if ic is not None:
                        chance *= ic
                        continue
                    conds.append(c)
                out.append(dict(res=res, stat=stat, amount=amount, chance=round(chance, 4), fn=fn, line=i + 1,
                                conds=acond.get(fn, []) + conds, ev=ev.get(fn, [])))
                break
    return out


# ---------------------------------------------------------------------------------------------- towns + places
def rects(script):
    return {m.group(1): tuple(float(x.replace(' ', '')) for x in m.groups()[1:]) for m in re.finditer(
        r'set (gg_rct_\w+)\s*=\s*Rect\(\s*([-\d. ]+),\s*([-\d. ]+),\s*([-\d. ]+),\s*([-\d. ]+)\)', script.text)}


def towns(script, placements, units, rules):
    """Named anchors from the teleport dialog (button label -> destination rect) plus rules.extra_landmarks."""
    J, L = script.text, script.lines
    R = rects(script)
    lab = {}
    for m in re.finditer(r'set udg_DalogB\[(\d+)\]\s*=\s*DialogAddButton\([^,]+,\s*GetLocalizedString\("TRIGSTR_(\d+)"\)', J):
        lab.setdefault(int(m.group(1)), script.wts.get(int(m.group(2)), ''))
    for m in re.finditer(r'DialogAddButtonBJ\([^,]+,\s*GetLocalizedString\("TRIGSTR_(\d+)"\)\)\s*\n\s*set udg_DalogB\[(\d+)\]', J):
        lab.setdefault(int(m.group(2)), script.wts.get(int(m.group(1)), ''))
    dest = {}
    for i, l in enumerate(L):
        m = re.search(r'GetClickedButton\(\) == udg_DalogB\[(\d+)\]', l)
        if m:
            for k in range(i, min(i + 25, len(L))):
                r = re.search(r'(gg_rct_\w+)', L[k])
                if r and 'Rect' in L[k]:
                    dest.setdefault(int(m.group(1)), r.group(1))
                    break
    out = []
    for k, rn in dest.items():
        name = re.sub(r'\|c\w{8}|\|r', '', lab.get(k, '')).strip()
        if name and rn in R and not re.search(r'\(\d+(\s*Gold)?\)$', name):
            x0, y0, x1, y1 = R[rn]
            out.append(dict(name=name, x=(x0 + x1) / 2, y=(y0 + y1) / 2))
    for lm in rules.get('extra_landmarks', []):
        pts = [p for u in lm['units'] for p in placements.get(u, [])]
        if pts:
            out.append(dict(name=lm['name'], x=sum(p[0] for p in pts) / len(pts), y=sum(p[1] for p in pts) / len(pts)))
    seen, res = set(), []
    for t in out:
        if t['name'] not in seen:
            seen.add(t['name'])
            res.append(t)
    return res


DIRS = ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east']


def describe(x, y, town_list):
    if not town_list:
        return ''
    t = min(town_list, key=lambda t: (t['x'] - x) ** 2 + (t['y'] - y) ** 2)
    dx, dy = x - t['x'], y - t['y']
    d = math.hypot(dx, dy)
    if d < 1500:
        return 'in ' + t['name']
    di = DIRS[int(((math.degrees(math.atan2(dy, dx)) + 360 + 22.5) % 360) // 45)]
    return ('just ' if d < 5000 else 'far ' if d > 10000 else '') + f'{di} of {t["name"]}'


def portals(script, rules):
    """Enter-region triggers that move heroes: requirements, destinations, refusal messages."""
    L, R = script.lines, rects(script)
    ev, acond = trigger_events(script)
    entries = {}
    for fn, (a, b) in script.funcs.items():
        if b is None:
            continue
        body = L[a:b]
        enters = [m.group(1) for l in body for m in [re.search(r'TriggerRegisterEnterRectSimple\(\s*\w+\s*,\s*(gg_rct_\w+)\)', l)] if m]
        act = [m.group(1) for l in body for m in [re.search(r'TriggerAddAction\(\s*\w+\s*,\s*function (\w+)\)', l)] if m]
        if enters and act:
            for f in act:
                entries[f] = enters
    out = []
    for f, enters in entries.items():
        if f not in script.funcs or script.funcs[f][1] is None:
            continue
        a, b = script.funcs[f]
        stack, routes, msgs = [], [], []
        for i in range(a + 1, b):
            s = re.sub(r'\s*//.*$', '', L[i].strip())
            m = re.match(r'if (.*) then$', s)
            if m and not s.startswith('elseif'):
                stack.append(m.group(1))
                continue
            m = re.match(r'elseif (.*) then$', s)
            if m and stack:
                stack[-1] = m.group(1)
                continue
            if s == 'else' and stack:
                stack[-1] = 'else (not: ' + stack[-1] + ')'
                continue
            if s.startswith('endif') and stack:
                stack.pop()
                continue
            m = re.search(r'(?:SetUnitPosition|SetUnitX|SetUnitPositionLoc)\([^\n]*?(gg_rct_\w+)', s)
            if m and m.group(1) in R:
                routes.append(dict(dest=m.group(1), c=list(stack)))
                continue
            m = re.search(r'Display\w*Text\w*\([^\n]*?GetLocalizedString\("TRIGSTR_(\d+)"\)', s)
            if m:
                t = script.wts.get(int(m.group(1)), '')
                if t:
                    msgs.append(dict(t=t, c=list(stack)))
        if not routes:
            continue
        name = re.sub(r'_+Actions$|^Trig_|_+$', '', f)
        name = re.sub(r'_{2,}', ' ', name)
        out.append(dict(name=name, fn=f, enter=[e for e in enters if e in R], routes=routes, msgs=msgs[:8],
                        conds=acond.get(f, [])))
    return out
