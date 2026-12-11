"""Health checks and a human-readable diff between the previous and the new data."""
import glob
import json
import os
import re

from .formats import strip_colors


def load_previous(data_dir):
    prev = {}
    for n in ('items', 'units', 'abils', 'misc', 'build_info'):
        p = os.path.join(data_dir, n + '.json')
        if os.path.exists(p):
            try:
                prev[n] = json.load(open(p, encoding='utf-8'))
            except Exception:
                pass
    return prev


def _names(lst):
    return {x['id']: strip_colors(x['n']) for x in lst}


def diff_section(title, old, new, limit=200):
    added = [k for k in new if k not in old]
    removed = [k for k in old if k not in new]
    renamed = [k for k in new if k in old and new[k] != old[k]]
    out = [f'### {title}', f'{len(added)} added · {len(removed)} removed · {len(renamed)} renamed', '']
    for lbl, keys, fmt in (('Added', added, lambda k: f'- `{k}` {new[k]}'),
                           ('Removed', removed, lambda k: f'- `{k}` {old[k]}'),
                           ('Renamed', renamed, lambda k: f'- `{k}` {old[k]} → {new[k]}')):
        if keys:
            out.append(f'**{lbl}**')
            out += [fmt(k) for k in keys[:limit]]
            if len(keys) > limit:
                out.append(f'- … and {len(keys) - limit} more')
            out.append('')
    return out


def health_checks(stats, prev_stats):
    """Each check: (name, value, minimum). Also warns when a count falls more than 25% vs the last build."""
    warn = []
    minimums = dict(drop_calls_parsed=500, recipes=100, job_routes=100, digimon_steps=20, raid_groups=5,
                    act_bosses_found=10, placed_units=100, icons=500, items=1000, units=1000, abilities=1000,
                    boxes=20, gains=200, portals=50, towns=4)
    for k, mn in minimums.items():
        v = stats.get(k, 0)
        if v < mn:
            warn.append(f'**{k} = {v}** (expected at least {mn}). The script structure probably changed; see README "When something breaks".')
        pv = (prev_stats or {}).get(k)
        if pv and v < pv * 0.75:
            warn.append(f'{k} dropped from {pv} to {v} (more than 25%). Check whether a helper function was renamed.')
    if stats.get('drop_calls_total') and stats['drop_calls_parsed'] < stats['drop_calls_total'] * 0.9:
        warn.append(f"Only {stats['drop_calls_parsed']} of {stats['drop_calls_total']} drop calls were understood.")
    return warn


def guide_link_check(site, items, units):
    I, U = {x['id'] for x in items}, {x['id'] for x in units}
    bad = []
    for f in sorted(glob.glob(os.path.join(site, 'guide', '*.html'))):
        for k, v in re.findall(r'data-([iu])="(\w{4})"', open(f, encoding='utf-8').read()):
            if v not in (I if k == 'i' else U):
                bad.append(f'- `{os.path.basename(f)}` references {"item" if k == "i" else "unit"} `{v}`, which no longer exists')
    return bad


def command_check(site, commands, ignore_regex):
    ign = re.compile(ignore_regex)
    guide = ''
    for f in glob.glob(os.path.join(site, 'guide', '*.html')):
        guide += open(f, encoding='utf-8').read().lower()
    norm = lambda c: c.strip().lower()
    cmds = {norm(c) for c in commands if not ign.search(c.strip())}
    undocumented = sorted(c for c in cmds if c and c not in guide)
    doc = set(re.findall(r'<code>(-[a-z0-9]+)', guide))
    base = {re.sub(r'\s.*$', '', c) for c in cmds}
    gone = sorted(c for c in doc if c not in base and not re.match(r'-(awaken|skin|fp|seasonpick)\d*', c)
                  and not any(b.startswith(c) for b in base))
    return undocumented, gone


def write_report(path, info, warnings, diffs, link_issues, undocumented, gone, notes):
    L = [f"# Cyber RPG guide update report", '',
         f"- Release map: **{info['version']}** · dev script: **{info['dev_version']}**",
         f"- Built: {info['built']} · toolkit {info['toolkit']}", '']
    if info['version'] != info['dev_version']:
        L.append(f"> ⚠ The release map and the dev script are different versions. Drop rates, recipes and job changes "
                 f"reflect **{info['dev_version']}**; names, stats and tooltips reflect **{info['version']}**.\n")
    L += ['## Health checks', '']
    L += [f'- ⚠ {w}' for w in warnings] or ['- ✅ All checks passed.']
    L += ['', '## Counts', '', '| | count |', '|---|---|'] + [f'| {k} | {v} |' for k, v in info['stats'].items()]
    L += ['', '## Site files', ''] + [f'- {n}' for n in notes]
    L += ['', '## Hand-written guide pages to review', '']
    L += link_issues or ['- ✅ All item/unit references in guide/*.html still exist.']
    L += ['', '**Chat commands in the map that no guide page mentions** (add them to guide/commands.html if they are player-facing):', '']
    L += [f'- `{c}`' for c in undocumented] or ['- none']
    L += ['', '**Commands in the guide that the map no longer registers** (check and remove):', '']
    L += [f'- `{c}`' for c in gone] or ['- none']
    L += ['', '## What changed since the last build', '']
    for d in diffs:
        L += d
    open(path, 'w', encoding='utf-8').write('\n'.join(L) + '\n')
