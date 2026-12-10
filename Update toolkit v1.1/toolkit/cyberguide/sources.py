"""Turn raw script sites into readable "how to obtain" entries for items and heroes."""
import json
import re
from collections import defaultdict

from .formats import strip_colors

REPLACEMENTS = [
    (r'GetItemTypeId\(GetManipulatedItem\(\)\)', 'Item'), (r'GetUnitTypeId\(udg_unitUserHero\[\w+\]\)', 'Your hero'),
    (r'GetUnitTypeId\(GetAttacker\(\)\)', 'Attacking hero'), (r'GetUnitLevel\(GetAttacker\(\)\)', 'Hero level'),
    (r'GetUnitTypeId\(GetTriggerUnit\(\)\)', 'Trigger unit'), (r'GetUnitLevel\(GetTriggerUnit\(\)\)', 'Unit level'),
    (r'GetPlayerState\([^,]*,\s*PLAYER_STATE_RESOURCE_LUMBER\)', 'Fame'),
    (r'GetPlayerState\([^,]*,\s*PLAYER_STATE_RESOURCE_GOLD\)', 'Gold'),
    (r'GetUnitTypeId\(GetSellingUnit\(\)\)', 'Shop'), (r'GetUnitTypeId\(GetBuyingUnit\(\)\)', 'Buying hero'),
    (r'GetUnitLevel\(GetBuyingUnit\(\)\)', 'Hero level'), (r'GetUnitLevel\(udg_unitUserHero\[\w+\]\)', 'Hero level'),
    (r'GetSpellAbilityId\(\)', 'Ability cast'), (r'GetUnitTypeId\(GetSpellTargetUnit\(\)\)', 'Spell target'),
    (r'\w*CACHE_TypeId', 'Killed unit'), (r'\bL_TypeId\b', 'Killed unit'),
    (r'GetUnitTypeId\(GetDyingUnit\(\)\)', 'Killed unit'), (r'GetUnitTypeId\(GetKillingUnit\(\)\)', 'Killer'),
    (r'udg_Hero_Skill\[\w+\]', 'Class points'),
    (r'GetHeroStatBJ\(bj_HEROSTAT_(STR|AGI|INT),\s*[^,]+,\s*false\)', r'Base \1'),
    (r'GetHero(Str|Agi|Int)\([^,]+,\s*false\)', lambda m: 'Base ' + m.group(1).upper()),
    (r'GetUnitTypeId\(udg_unitUserHero2nd\[\w+\]\)', 'Your pet'), (r'ActSetting\s*==\s*1', 'Normal Realm'), (r'ActSetting\s*==\s*2', 'Demigod Realm'),
    (r'GetUnitPointValue\(udg_unitUserHero\[\w+\]\)', 'Hero class id'), (r'GetHeroInt\(GetTriggerUnit\(\), false\)', 'Hero INT'),
    (r'R2I\(GetUnitStateSwap\(UNIT_STATE_MANA, udg_unitUserHero\[\w+\]\)\)', 'Hero mana'),
    (r'\(\s*GetFilterUnit\(\) == udg_unitUserHero\[[^\]]*\]\s*\)', 'is a player hero'),
    (r'udg_unitUserHero\[[^\]]*\] == GetFilterUnit\(\)', 'is a player hero'),
]
TRIVIAL = re.compile(r'^(is a player hero|GetFilterUnit\(\)|IsUnitIllusion|GetUnitUserData|bj_|Loop_|KK_unid_morta)')


class Describer:
    def __init__(self, units, items, abils, raid_k, nhero, bis, rules):
        self.U, self.I, self.A = units, items, abils
        self.raid_k, self.nhero, self.bis, self.rules = raid_k, nhero, bis, rules

    def tok(self, i):
        for k, d in (('u', self.U), ('i', self.I), ('a', self.A)):
            if i in d:
                return '{%s:%s}' % (k, i)
        return "'%s'" % i

    @staticmethod
    def _fname(k, src):
        return strip_colors(src.get(k, '')).strip(' ,') or k

    def _repl_bis(self, s):
        while True:
            m = re.search(r'\b(?:\w+_)?bIs(\w+)\(', s)
            if not m:
                return s
            k, d = m.end(), 1
            while k < len(s) and d:
                d += s[k] == '('
                d -= s[k] == ')'
                k += 1
            s = s[:m.start()] + 'Owns/unlocked: ' + self._fname(m.group(1), self.bis) + s[k:]

    def pretty(self, c):
        s = c
        s = re.sub(r"(nHERO_L\d+)\[\w+\]\s*(?:>=\s*1|>\s*0)", lambda m: 'Owns hidden hero: ' + self._fname(m.group(1), self.nhero), s)
        s = re.sub(r"nSeasonPoint\[\w+\]", 'Season Points', s)
        s = re.sub(r"udg_Hero_Gold\[\w+\]", 'Gold Bars', s)
        s = re.sub(r"nClassLv\[\w+\]", 'Rank level', s)
        s = re.sub(r"GetItemTypeId\(GetSoldItem\(\)\)\s*==\s*'(\w{4})'", r"Buy '\1' from the shop", s)
        s = re.sub(r"RABBIT_RabbitGetInventoryIndexOfItemTypeBJ\(\(?[^,]*?\)?\s*,\s*\(?\s*'(\w{4})'\s*\)?\)\s*>\s*0", r"Carrying '\1'", s)
        s = re.sub(r"UnitHasItemOfTypeBJ\([^,]*,\s*'(\w{4})'\)", r"Carrying '\1'", s)
        s = re.sub(r"GetUnitAbilityLevel\(udg_unitUserHero2nd\[\w+\],\s*'(\w{4})'\)\s*(?:!=\s*0|>\s*0)", r"Your pet/familiar has '\1'", s)
        s = re.sub(r"GetUnitAbilityLevel\([^,]*,\s*'(\w{4})'\)\s*(?:!=\s*0|>\s*0)", r"Has ability '\1'", s)
        s = re.sub(r"udg_Save_Act\[\w+\]", 'Saved Act progress', s)
        s = re.sub(r"\bbTransMode\b(?!\s*==\s*false)", 'Transcendence Realm', s)
        s = self._repl_bis(s)
        neg = s.startswith('else (not: ')
        if neg:
            s = s[len('else (not: '):-1]
        m = re.search(r'RaidBossItemK\s*==\s*(\d+)', s)
        if m and m.group(1) in self.raid_k:
            s = s.replace(m.group(0), 'Boss killed is ' + ' or '.join(self.tok(x) for x in self.raid_k[m.group(1)]))
        for a, b in REPLACEMENTS:
            s = re.sub(a, b, s)
        s = re.sub(r"'(\w{4})'", lambda m: self.tok(m.group(1)), s)
        s = re.sub(r'\s*==\s*true', '', s).replace('== false', ' is false')
        s = re.sub(r'\(\s+', '(', s)
        s = re.sub(r'\s+\)', ')', s)
        while s.startswith('(') and s.endswith(')'):
            t, depth, ok = s[1:-1], 0, True
            for ch in t:
                depth += ch == '('
                depth -= ch == ')'
                if depth < 0:
                    ok = False
                    break
            if not ok:
                break
            s = t.strip()
        s = s.replace(' and ', ' AND ').replace(' or ', ' OR ').replace(' not ', ' NOT ')
        return 'NOT (' + s + ')' if neg else s

    def clean(self, conds):
        out = []
        for c in conds:
            if 'PlayerBaseName' in c:  # gifts hard-coded for specific accounts (staff / sponsors)
                return None
            p = self.pretty(c)
            if re.search(r'\b(number|Rand|TempA|iDrop|i|n)\s*(==|<=|<|>=)\s*\d+', p) and '{' not in p:
                continue
            if re.search(r'Player\(0\)|GetAttacker\(\) != udg_unitUserHero|udg_unitUserHero\[[^\]]*\] == GetEnumUnit|L_FilterUnit == udg_unitUserHero', p):
                continue
            if TRIVIAL.match(p) or 'GetFilterUnit()' in p or 'IsUnitIllusion' in p or 'GetUnitUserData' in p:
                continue
            out.append(p)
        return out

    def clean_or_empty(self, conds):
        r = self.clean(conds)
        return r if r is not None else []

    def flabel(self, fn):
        fl = self.rules['function_labels']
        if fn in fl:
            return fl[fn]
        m = re.match(r'CDrop04__Act(\d+)BossItemCreate$', fn)
        if m:
            return 'Act %s boss reward (sent to your start location)' % m.group(1)
        if fn.startswith('Trig_DlgHero'):
            return 'Hero upgrade dialog'
        if re.match(r'(CDrop|HellDraDrop)', fn):
            return 'Monster drop'
        return re.sub(r'_+Actions$|^Trig_|_+', ' ', fn).strip()


def _dedupe(lst):
    out, seen = [], set()
    for e in lst:
        k = json.dumps(e, sort_keys=True)
        if k not in seen:
            seen.add(k)
            out.append(e)
    return out


def build_sources(script, desc, rules):
    """Return item sources, unit drops, hero obtain routes, hero next-jobs."""
    callers = {f: [desc.clean_or_empty(x['conds']) for x in lst] for f, lst in script.refs.items()}
    items_src, unit_drops = defaultdict(list), defaultdict(list)
    hero_obtain, hero_next = defaultdict(list), defaultdict(list)
    talk_prefixes = tuple(rules['talk_quest_function_prefixes'])
    for s in script.sites:
        k = s['kind']
        if k == 'drop':
            n = s['n']
            n = int(n) if n.isdigit() else (5 if n == 'TempA' else None)
            cl = desc.clean(s['conds'])
            if cl is None:
                continue
            conds = [x for x in cl if s['unit'] not in x]
            items_src[s['item']].append(dict(t='drop', u=s['unit'], n=n, f=desc.flabel(s['fn']), c=conds))
            unit_drops[s['unit']].append(dict(i=s['item'], n=n, c=conds))
        elif k == 'create':
            if s['item'] not in desc.I:
                continue
            ctx = []
            for cl in callers.get(s['fn'], [])[:3]:
                ctx += cl
            cl = desc.clean(s['conds'])
            if cl is None:
                continue
            items_src[s['item']].append(dict(t='reward', f=desc.flabel(s['fn']), c=cl,
                                             ctx=list(dict.fromkeys(ctx))[:6], ch=s.get('chance')))
        elif k == 'job':
            talk = s['fn'].startswith(talk_prefixes)
            cc = []
            for x in desc.clean_or_empty(s['conds']):
                x = x.replace('Trigger unit ==', 'Talk to (attack) NPC' if talk else 'Your hero ==')
                x = x.replace('Attacking hero', 'Your hero').replace('Buying hero', 'Your hero')
                x = re.sub(r'GetClickedButton\(\) == udg_Dlg\w+\[\d+\]', 'Pick it in the hero dialog', x)
                x = x.replace('Buy {i:I1X3} from the shop', 'Press the Talk button').replace('Shop ==', 'At NPC')
                cc.append(x)
            hero_obtain[s['item']].append(dict(f=desc.flabel(s['fn']), c=cc))
        elif k == 'job2':
            cc = [re.sub(r"GetItemTypeId\(GetSoldItem\(\)\)\s*==\s*(\{i:\w{4}\}|'\w{4}')", lambda m: 'Buy ' + m.group(1) + ' from the NPC', x)
                  for x in desc.clean_or_empty(s['conds'])]
            cc = [x.replace('Item ==', 'Use item') for x in cc]
            req = ['Your hero == {u:%s}' % s['frm']]
            if s.get('lv'):
                req.append('Hero level >= %d' % s['lv'])
            if s.get('npc'):
                req.append('At NPC {u:%s}' % s['npc'])
            for it in s.get('items', []):
                req.append('Use / carry {i:%s}' % it if it in desc.I else 'Use/carry ' + it)
            req += s.get('extra', [])
            labels = rules['job_change_labels']
            f = next((v for kk, v in labels.items() if s['fn'].startswith(kk)),
                     'Fusion / special change' if 'Fusion' in s['fn'] else desc.flabel(s['fn']))
            hero_obtain[s['item']].append(dict(f=f, c=req + [c for c in cc if not c.startswith('Type_')]))
            hero_next[s['frm']].append(s['item'])
    return ({k: _dedupe(v) for k, v in items_src.items()}, {k: _dedupe(v) for k, v in unit_drops.items()},
            {k: _dedupe(v) for k, v in hero_obtain.items()}, {k: list(dict.fromkeys(v)) for k, v in hero_next.items()})
