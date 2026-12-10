"""Write the site's data/*.json in exactly the format js/app.js reads."""
import json
import os
import re

from .formats import strip_colors
from .objects import CUSTOM_ID


def _field(tip, label):
    m = re.search(r'\[ ?' + label + r' ?\] ?: ?(?:\|r)?([^|\n]*)', tip or '')
    return strip_colors(m.group(1)).strip() if m else ''


def _dump(obj, path):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(obj, f, separators=(',', ':'), ensure_ascii=False)


def export_database(out_dir, units, items, abils, src, iconmap, recipes, digi, raid_k, fame, acts, rules, extra_misc):
    items_src, unit_drops, hero_obtain, hero_next = src
    os.makedirs(out_dir, exist_ok=True)
    ico = lambda p: iconmap.get(p, '')
    made, used = {}, {}
    for k, r in enumerate(recipes):
        made.setdefault(r['result'], []).append(k)
        for x in r['ing']:
            used.setdefault(x, []).append(k)
    sellers = {}
    for uid, u in units.items():
        for i in u['sells'] + u['makes']:
            sellers.setdefault(i, []).append(uid)

    out_items = []
    for iid, it in items.items():
        tip = it['tip'] or it['desc']
        out_items.append(dict(
            id=iid, n=it['name'], ic=ico(it['icon']), g=_field(tip, 'Item Grade'), t=_field(tip, 'Item Type'), tip=tip,
            d=it['desc'] if it['desc'] != it['tip'] else '', gold=int(it['gold']), fc=int(it.get('lumber', 0)), cls=it['cls'], ab=it['abil'],
            src=items_src.get(iid, [])[:60], mk=made.get(iid, []), us=used.get(iid, []), so=sellers.get(iid, []),
            uses=it['uses']))

    classes = {int(k): v for k, v in rules['class_names'].items()}
    lo, hi = rules['digimon_class_range']
    for k in range(lo, hi + 1):
        classes.setdefault(k, 'Digimon line %d' % (k - lo + 1))
    boss_ids = {i for v in raid_k.values() for i in v}
    boss_re = re.compile(rules['boss_name_regex'], re.I)
    out_units = []
    for uid, u in units.items():
        placed = place = extra_misc['placements'].get(uid, [])
        hostile = any(p[2].startswith('CreateNeutralHostile') for p in placed)
        drops = unit_drops.get(uid, [])
        if u['hero']:
            cat = 'pet' if u['points'] == 100 else 'hero'
        elif uid in boss_ids or boss_re.search(u['name']):
            cat = 'boss'
        elif hostile or drops:
            cat = 'monster'
        elif u['sells'] or u['makes'] or placed:
            cat = 'npc'
        else:
            cat = 'other'
        if not CUSTOM_ID.match(uid) and not placed and not drops and cat != 'hero':
            continue
        out_units.append(dict(
            id=uid, n=u['name'], pn=u['proper'], ic=ico(u['icon']), c=cat, cls=classes.get(u['points'], '') if u['hero'] else '',
            pv=u['points'], lv=u['level'], hp=u['hp'], mp=u['mana'], ar=u['armor'], dm=[u['dmgMin'], u['dmgMax']],
            cd=u['cool'], rg=u['range'], sp=u['speed'],
            at=[u['str'], u['agi'], u['int'], u['strP'], u['agiP'], u['intP'], u['primary']], tip=u['tip'], ab=u['abil'],
            dr=drops, sw=[[p[0], p[1]] for p in place], ob=hero_obtain.get(uid, [])[:30], nx=hero_next.get(uid, []),
            se=u['sells'] + u['makes'], su=u['sellunits']))

    out_abils = [dict(id=a['id'], n=a['name'], ic=ico(a['icon']), tip=a['tip'], ub=a['ub'], ul=a['ubLast'], lv=a['levels'],
                      cd=a['cool'], mp=a['mana'], code=a['code']) for a in abils.values()]
    raids = sorted((dict(k=int(k), ids=v, fame=fame.get(k)) for k, v in raid_k.items()), key=lambda x: x['k'])
    misc = dict(recipes=recipes, digi=digi, raidK=raid_k, acts=acts, raids=raids, classes=classes,
                version=extra_misc['version'], bounds=list(extra_misc['bounds']))
    _dump(out_items, os.path.join(out_dir, 'items.json'))
    _dump(out_units, os.path.join(out_dir, 'units.json'))
    _dump(out_abils, os.path.join(out_dir, 'abils.json'))
    _dump(misc, os.path.join(out_dir, 'misc.json'))
    return out_items, out_units, out_abils, misc
