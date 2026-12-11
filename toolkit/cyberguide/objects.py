"""Object data (units, items, abilities, upgrades) from an SLK-optimized map."""
import re
from .formats import parse_slk, parse_ini

SLKS = ['UnitData', 'UnitBalance', 'UnitWeapons', 'UnitAbilities', 'UnitUI', 'ItemData', 'AbilityData', 'UpgradeData']
RACES = ['Campaign', 'Common', 'Human', 'Orc', 'Undead', 'NightElf', 'Neutral', 'Item']
KINDS = ['Unit', 'Ability', 'Upgrade']
STRING_FILES = [f'Units\\{r}{k}{s}.txt' for r in RACES for k in KINDS for s in ('Strings', 'Func')] + \
    ['Units\\ItemStrings.txt', 'Units\\ItemFunc.txt']

CUSTOM_ID = re.compile(r'^[A-Za-z][0-9][0-9A-Z]{2}$')


class NotSlkOptimized(Exception):
    pass


def _txt(b):
    return b.decode('utf-8', 'replace') if b else ''


def load_object_data(mpq):
    slk = {}
    for n in SLKS:
        data = mpq.read(f'Units\\{n}.slk')
        if data is None:
            raise NotSlkOptimized(
                f'Units\\{n}.slk is missing. This map is not SLK-optimized (raw war3map.w3u/w3t/w3a), '
                'which this toolkit does not read. Ask the map author for the SLK-optimized release build.')
        slk[n] = parse_slk(_txt(data))
    strings = {}
    for f in STRING_FILES:
        try:
            data = mpq.read(f)
        except Exception:
            data = None
        if data:
            parse_ini(_txt(data), strings)
    return slk, strings


def _levels(v):
    if not v:
        return []
    if v.startswith('"'):
        parts = re.findall(r'"([^"]*)"', v)
        return parts or [v]
    return [v]


def _num(x, d=0.0):
    try:
        return float(x)
    except (TypeError, ValueError):
        return d


def _icon(a):
    return (a or '').split(',')[0].strip().replace('\\\\', '\\')


def build_objects(slk, S, script_ids):
    """Return units, items, abilities, upgrades dicts (custom or script-referenced only)."""
    UD, UB, UW, UA = slk['UnitData'], slk['UnitBalance'], slk['UnitWeapons'], slk['UnitAbilities']
    ID, AD, UP = slk['ItemData'], slk['AbilityData'], slk['UpgradeData']
    keep = lambda i: bool(CUSTOM_ID.match(i)) or i in script_ids
    units = {}
    for uid, u in UD.items():
        s = S.get(uid, {})
        name = s.get('Name', '')
        if not name or not keep(uid):
            continue
        b, w, a = UB.get(uid, {}), UW.get(uid, {}), UA.get(uid, {})
        d1, s1, p1 = _num(w.get('dice1'), 1), _num(w.get('sides1'), 1), _num(w.get('dmgplus1'))
        split = lambda k: [x for x in s.get(k, '').split(',') if x]
        units[uid] = dict(
            id=uid, name=name, proper=s.get('Propernames', '').split(',')[0], hero=uid[0].isupper(),
            tip=(_levels(s.get('Ubertip', '')) or [''])[0], level=int(_num(b.get('level'))), hp=_num(b.get('HP')),
            mana=_num(b.get('manaN')), armor=_num(b.get('def')), speed=_num(b.get('spd')),
            dmgMin=p1 + d1, dmgMax=p1 + d1 * s1, cool=_num(w.get('cool1')), range=_num(w.get('rangeN1')),
            str=_num(b.get('STR')), agi=_num(b.get('AGI')), int=_num(b.get('INT')),
            strP=_num(b.get('STRplus')), agiP=_num(b.get('AGIplus')), intP=_num(b.get('INTplus')),
            primary=b.get('Primary', ''), points=int(_num(u.get('points'))),
            abil=[x for x in (a.get('abilList', '') + ',' + a.get('heroAbilList', '')).split(',') if x and x != '_'],
            icon=_icon(s.get('Art', '')), sells=split('Sellitems'), makes=split('Makeitems'), sellunits=split('Sellunits'))
    items = {}
    for iid, it in ID.items():
        s = S.get(iid, {})
        name = s.get('Name', '')
        if not name or not keep(iid):
            continue
        items[iid] = dict(
            id=iid, name=name, tip=s.get('Ubertip', ''), desc=s.get('Description', ''), icon=_icon(s.get('Art', '')),
            cls=it.get('class', ''), gold=_num(it.get('goldcost')), lumber=_num(it.get('lumbercost')),
            abil=[x for x in it.get('abilList', '').split(',') if x and x != '_'], uses=int(_num(it.get('uses'))))
    abils = {}
    for aid, ab in AD.items():
        s = S.get(aid, {})
        name = s.get('Name', '')
        if not name or not CUSTOM_ID.match(aid):
            continue
        tips, tt = _levels(s.get('Ubertip', '')), _levels(s.get('Tip', ''))
        abils[aid] = dict(
            id=aid, name=name, tip=tt[0] if tt else '', ub=tips[0] if tips else '',
            ubLast=tips[-1] if len(tips) > 1 else '', levels=int(_num(ab.get('levels'), 1)), code=ab.get('code', ''),
            icon=_icon(s.get('Art', '')), cool=_num(ab.get('Cool1')), mana=_num(ab.get('Cost1')))
    return units, items, abils
