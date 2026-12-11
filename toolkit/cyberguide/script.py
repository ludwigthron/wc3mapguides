"""Analysis of the readable (non-obfuscated) war3map.j: drops, rewards, recipes, job changes, Digimon, placements.

Everything here depends on function names used by the map author / porter. If a release renames them, the
health check in report.py flags it and the regexes below are the place to adjust."""
import re
from collections import defaultdict

ID4 = r"'(\w{4})'"
ITEM_CREATE = re.compile(r"(?:CreateItem(?:Loc)?|UnitAddItemById(?:Swapped)?|UnitAddItemToSlotById)\(\s*'(\w{4})'")
DROP_CALL = re.compile(r"call ((?:CDrop|HellDraDrop)\w+)\((?:(\d+)\s*,\s*)?(\w+)\s*,\s*'(\w{4})'\s*,\s*'(\w{4})'")
RANDOM = re.compile(r"set (\w+)\s*=\s*GetRandomInt\(\s*(\d+)\s*,\s*(\d+)\s*\)")
JOB_HELPER = re.compile(
    r"call (JobChange\d+___RegJob|JobChange\d+___JobChange|SoliderChange8000___Job4Change|SoliderChange8000___JobChange|"
    r"FusionItemEffect\d?__JobChange|BanGodChange8500___RegBGC1|BanGodChange9000___RegBGC2|IUE000__JobChange|"
    r"DMIU___JobChange)\(([^\n]*)\)")
RECIPE = re.compile(r"call MixItem(\d+)__MixItem(\d|Count1)\(([^\n]*?)\)")
DIGI = re.compile(r"call RegisterDigi\(\w+\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'(\w{4})'\s*,\s*'(\w{4})'\s*,\s*(\d+)\s*,\s*(\d+)\)")
PLACE = re.compile(r"CreateUnit\(p,\s*'(\w{4})',\s*([-\d. ]+),\s*([-\d. ]+),")


class Script:
    def __init__(self, text, wts):
        self.text = text
        self.lines = text.split('\n')
        self.wts = wts
        self.ids = set(re.findall(r"'([A-Za-z0-9]{4})'", text))
        self._scan_functions()

    # ------------------------------------------------------------------ functions + condition stacks
    def _scan_functions(self):
        self.funcs = {}
        cur = None
        for i, l in enumerate(self.lines):
            s = l.strip()
            m = re.match(r'(?:private |public )?function (\w+) takes', s)
            if m:
                cur = m.group(1)
                self.funcs[cur] = [i, None]
                continue
            if s == 'endfunction' and cur:
                self.funcs[cur][1] = i
                cur = None

    def scan_sites(self, rules):
        """Walk every function body keeping the stack of enclosing if-conditions; record item drops, item
        creations (rewards), job changes and function references (for caller context)."""
        lab = rules['demigod_awakening']
        titan = rules['titan_change']
        sites, refs = [], {}
        L = self.lines
        for fn, (a, b) in self.funcs.items():
            if b is None:
                continue
            stack, rnd = [], {}
            for i in range(a + 1, b):
                s = L[i].strip()
                if s.startswith('//'):
                    continue
                s = re.sub(r'\bthen\s*//.*$', 'then', s)
                s = re.sub(r'^(else|endif)\s*//.*$', r'\1', s)
                m = re.match(r'if\s*(.*)\s*then$', s)
                if m:
                    stack.append(m.group(1).strip())
                    continue
                m = re.match(r'elseif\s*(.*)\s*then$', s)
                if m and stack:
                    stack[-1] = m.group(1).strip()
                    continue
                if s == 'else' and stack:
                    stack[-1] = 'else (not: ' + stack[-1] + ')'
                    continue
                if s == 'endif' and stack:
                    stack.pop()
                    continue
                m = RANDOM.search(s)
                if m:
                    rnd[m.group(1)] = (int(m.group(2)), int(m.group(3)))
                for fm in re.finditer(r'function (\w+)', s):
                    refs.setdefault(fm.group(1), []).append(dict(caller=fn, conds=list(stack)))
                base = dict(fn=fn, conds=list(stack), line=i + 1)
                dm = DROP_CALL.search(s)
                if dm:
                    f2, _, n, itm, un = dm.groups()
                    sites.append(dict(base, kind='drop', item=itm, n=n, unit=un))
                    continue
                hm = JOB_HELPER.search(s)
                if hm and not re.search(r'(___JobChange|__JobChange|Job4Change|___RegJob)$', fn):
                    h, argstr = hm.groups()
                    args = [x.strip() for x in argstr.split(',')]
                    x = re.findall(ID4, argstr)
                    rec = None
                    if h.endswith('___RegJob') and len(args) >= 5:
                        rec = dict(items=[args[1].strip("'")], frm=args[2].strip("'"), lv=int(args[3]), to=args[4].strip("'"))
                    elif re.match(r'JobChange\d+___JobChange', h):
                        lv = int(re.match(r'JobChange(\d+)', h).group(1))
                        if len(x) == 3:
                            rec = dict(items=[x[0]], frm=x[1], to=x[2], lv=lv)
                        elif len(x) == 2:
                            rec = dict(items=[], frm=x[0], to=x[1], lv=lv)
                    elif h == 'SoliderChange8000___Job4Change' and len(x) >= 6:
                        rec = dict(items=x[:4], frm=x[4], to=x[5], lv=8000)
                    elif h == 'SoliderChange8000___JobChange' and len(x) >= 2:
                        rec = dict(items=[], frm=x[0], to=x[1], lv=8000)
                    elif (h.startswith('FusionItemEffect') or h in ('IUE000__JobChange', 'DMIU___JobChange')) and len(x) >= 2:
                        rec = dict(items=[], frm=x[0], to=x[1], lv=None)
                    elif h == 'BanGodChange8500___RegBGC1' and len(x) >= 4:
                        for to, it in zip((x[2], x[3]), lab['items']):
                            sites.append(dict(base, kind='job2', item=to, frm=x[1], items=[it], lv=8500, npc=x[0],
                                              extra=lab['extra']))
                    elif h == 'BanGodChange9000___RegBGC2' and len(x) >= 3:
                        sites.append(dict(base, kind='job2', item=x[2], frm=x[1], items=[titan['item']], lv=9000,
                                          extra=titan['extra']))
                    if rec:
                        sites.append(dict(base, kind='job2', item=rec['to'], frm=rec['frm'], items=rec['items'], lv=rec['lv']))
                    continue
                jm = re.search(r"HeroJobChange\(([^,]*),\s*([^,]*),\s*'(\w{4})'", s)
                if jm:
                    sites.append(dict(base, kind='job', item=jm.group(3)))
                    continue
                for im in ITEM_CREATE.finditer(s):
                    ch = None
                    for c in reversed(stack):
                        mm = re.search(r'(\w+)\s*(==|<=|<|>=)\s*(\d+)', c)
                        if mm and mm.group(1) in rnd:
                            lo, hi = rnd[mm.group(1)]
                            op, k, tot = mm.group(2), int(mm.group(3)), hi - lo + 1
                            cnt = {'==': 1, '<=': k - lo + 1, '<': k - lo, '>=': hi - k + 1}[op]
                            ch = max(0, min(cnt, tot)) / tot
                            break
                    sites.append(dict(base, kind='create', item=im.group(1), chance=ch))
        self.sites, self.refs = sites, refs
        return sites

    # ------------------------------------------------------------------ simple tables
    def recipes(self):
        out, seen = [], set()
        for m in RECIPE.finditer(self.text):
            grp, k, args = m.groups()
            ids = re.findall(ID4, args)
            if not ids:
                continue
            if k == 'Count1':
                c = re.findall(r",\s*(\d+)\s*,", args)
                ing = {ids[0]: int(c[0]) if c else 1}
            else:
                ing = {}
                for x in ids[:-1]:
                    ing[x] = ing.get(x, 0) + 1
            key = (ids[-1], tuple(sorted(ing.items())))
            if key not in seen:
                seen.add(key)
                out.append(dict(result=ids[-1], ing=ing, station=int(grp)))
        return out

    def digimon(self):
        return [dict(line=int(p), mana=int(mn), frm=f, to=t, lv=int(lv), cls=int(c))
                for p, mn, f, t, lv, c in DIGI.findall(self.text)]

    def placements(self):
        place = {}
        for fm in re.finditer(r"function (Create\w+) takes nothing returns nothing\n(.*?)\nendfunction", self.text, re.S):
            fname, body = fm.groups()
            if not fname.startswith(('CreateNeutral', 'CreateUnitsForPlayer', 'CreateBuildingsForPlayer')):
                continue
            for m in PLACE.finditer(body):
                place.setdefault(m.group(1), []).append(
                    [round(float(m.group(2).replace(' ', ''))), round(float(m.group(3).replace(' ', ''))), fname])
        return place

    def raid_groups(self):
        """RaidBossItemK value -> boss unit ids, and the Fame gate for each."""
        raid = {}
        L = self.lines
        for n, l in enumerate(L):
            m = re.search(r'set RaidBossItemK\s*=\s*(\d+)', l)
            if m:
                ids = []
                for k in range(n, max(n - 14, 0), -1):
                    ids += re.findall(r"CACHE_TypeId == '(\w{4})'", L[k])
                    if ids:
                        break
                raid.setdefault(m.group(1), set()).update(ids)
        fame = {m.group(1): int(m.group(3)) for m in
                re.finditer(r'RaidBossItemK == (\d+) \) then(.{0,800}?)RESOURCE_LUMBER\) >= (\d+)', self.text, re.S)}
        return {k: sorted(v) for k, v in raid.items()}, fame

    def act_bosses(self, rules, units):
        acts = []
        for k in range(1, rules['act_count'] + 1):
            ids = set()
            for r in self.refs.get(rules['act_boss_reward_function'].format(n=k), []):
                for cd in r['conds']:
                    ids.update(re.findall(ID4, cd))
            ids = [i for i in ids if i in units]
            acts.append(dict(act=k, normal=sorted(i for i in ids if 'Demigod' not in units[i]['name']),
                             demigod=sorted(i for i in ids if 'Demigod' in units[i]['name'])))
        return acts

    def hero_flags(self):
        """Names behind ownership flags used in hidden-hero conditions (nHERO_Lxx[], bIsXxx())."""
        nhero, bis = {}, {}
        L = self.lines
        for i in range(len(L) - 1):
            l = L[i]
            m = re.search(r'if \( (nHERO_L\d+)\[index\] > 0 \) then', l)
            if m:
                m2 = re.search(r'TRIGSTR_(\d+)', L[i + 1])
                if m2:
                    nhero.setdefault(m.group(1), self.wts.get(int(m2.group(1)), ''))
            m = re.search(r'if \( (?:\w+_)?bIs(\w+)\(index\) == true \) then', l)
            if m and 'set str' in L[i + 1]:
                m2 = re.search(r'TRIGSTR_(\d+)', L[i + 1])
                if m2:
                    bis.setdefault(m.group(1), self.wts.get(int(m2.group(1)), ''))
                else:
                    m3 = re.search(r'"([^"]+)"', L[i + 1])
                    if m3:
                        bis.setdefault(m.group(1), m3.group(1))
        return nhero, bis

    def chat_commands(self):
        return _chat_commands(self.text)


def _chat_commands(text):
    c = set(re.findall(r'TriggerRegisterPlayerChatEvent\([^,]+,[^,]+,\s*"([^"]*)"', text))
    c |= set(re.findall(r'local string \w+\s*=\s*"(-[^"]+)"', text))
    return {x for x in c if x.strip() and not re.search('[\uac00-\ud7a3]', x)}


def chat_commands_from(text):
    """Chat commands from any script (works on the obfuscated release script too: string literals survive)."""
    return _chat_commands(text)
