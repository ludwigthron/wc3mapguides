#!/usr/bin/env python3
"""Regenerate the Cyber RPG guide's data from a new map release.

    python update.py --map "Cyber_RPG_7.907.w3x" --dev "Cyber_RPG_7.907_dev.w3x"

See README.md for details."""
import argparse
import datetime
import json
import os
import re
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cyberguide import __version__
from cyberguide.mpq import MPQ
from cyberguide.formats import parse_wts, map_name, map_bounds
from cyberguide.objects import load_object_data, build_objects, NotSlkOptimized
from cyberguide.script import Script, chat_commands_from
from cyberguide.sources import Describer, build_sources
from cyberguide.export import export_database
from cyberguide.assets import export_icons, export_minimap
from cyberguide.texts import build_texts
from cyberguide.changelog import build_changelog
from cyberguide.sitepatch import patch_site, sync_site
from cyberguide.export_extras import export_extras
from cyberguide import report

HERE = os.path.dirname(os.path.abspath(__file__))
T0 = time.time()


def step(msg):
    print(f'[{time.time() - T0:6.1f}s] {msg}', flush=True)


def fail(msg):
    print('\nERROR: ' + msg, file=sys.stderr)
    sys.exit(1)


def read_text(b):
    return b.decode('utf-8', 'replace').replace('\r\n', '\n') if b else ''


def version_label(name):
    m = re.search(r'(\d+\.\d+\w*(?:\s+F\d+)?)', name)
    return m.group(1) if m else name


def load_dev(path):
    """Returns (script text, wts dict, version label). Accepts a map archive or a plain war3map.j."""
    with open(path, 'rb') as f:
        head = f.read(4)
    if head == b'HM3W' or head == b'MPQ\x1a':
        m = MPQ(path)
        j = m.read('war3map.j') or m.read('scripts\\war3map.j')
        if not j:
            fail(f'{path}: no war3map.j inside (Lua maps are not supported).')
        wts = parse_wts(read_text(m.read('war3map.wts')))
        w3i = m.read('war3map.w3i')
        name = map_name(w3i, wts) if w3i else os.path.basename(path)
        return read_text(j), wts, version_label(name)
    text = open(path, encoding='utf-8', errors='replace').read()  # universal newlines
    return text, {}, version_label(os.path.basename(path))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--map', required=True, help='release map (.w3x; a renamed .txt also works)')
    ap.add_argument('--dev', required=True, help='dev map or plain war3map.j with the readable (non-obfuscated) script')
    ap.add_argument('--site', default=os.path.join(HERE, '..', 'cyber-rpg-guide'),
                    help='the guide site folder (default: ../cyber-rpg-guide)')
    ap.add_argument('--dev-version', help='version label of the dev script, e.g. "7.907 F2" (auto-detected for map files)')
    ap.add_argument('--releases', help="folder with the port's release notes (*.md) for the changelog page")
    ap.add_argument('--report', default='update_report.md', help='where to write the report (default: ./update_report.md)')
    ap.add_argument('--rules', default=os.path.join(HERE, 'config', 'rules.json'))
    ap.add_argument('--refresh-guides', action='store_true',
                    help='overwrite guide/*.html with the toolkit template versions (your edits are lost)')
    ap.add_argument('--skip-icons', action='store_true', help='keep the existing icons/ folder (faster)')
    a = ap.parse_args()

    rules = json.load(open(a.rules, encoding='utf-8'))
    site = os.path.abspath(a.site)
    data_dir = os.path.join(site, 'data')
    step('Syncing site code from the template')
    for n in sync_site(os.path.join(HERE, 'site_template'), site, a.refresh_guides):
        print('  ' + n)
    prev = report.load_previous(data_dir)

    step(f'Opening release map {a.map}')
    rel = MPQ(a.map)
    rel_wts = parse_wts(read_text(rel.read('war3map.wts')))
    version = version_label(map_name(rel.read('war3map.w3i'), rel_wts))
    bounds = map_bounds(rel.read('war3map.w3e'))
    rel_script = read_text(rel.read('war3map.j') or rel.read('scripts\\war3map.j'))
    try:
        slk, strings = load_object_data(rel)
    except NotSlkOptimized as e:
        fail(str(e))
    step(f'  version {version}; {sum(len(v) for v in slk.values())} SLK rows, {len(strings)} string sections')

    step(f'Reading dev script {a.dev}')
    dev_text, dev_wts, dev_version = load_dev(a.dev)
    dev_version = a.dev_version or dev_version
    if not re.search(r'function (CDrop|MixItem|JobChange)', dev_text):
        fail('The dev script has no CDrop/MixItem/JobChange functions. It is probably the obfuscated release script; '
             'the toolkit needs the readable dev build.')
    # TRIGSTR numbers belong to the file they came from: the dev script must be resolved with the dev map's
    # own war3map.wts (release and dev builds number their strings differently).
    wts = dev_wts or rel_wts
    if not dev_wts:
        print('  note: the dev script has no war3map.wts beside it; using the release strings (may be misnumbered).')
    sc = Script(dev_text, wts)
    step(f'  {dev_version}; {len(sc.lines):,} lines, {len(sc.funcs):,} functions')

    step('Building object database')
    units, items, abils = build_objects(slk, strings, sc.ids)
    step(f'  {len(units)} units, {len(items)} items, {len(abils)} abilities')

    step('Analysing script (drops, rewards, job changes)')
    sc.scan_sites(rules)
    raid_k, fame = sc.raid_groups()
    nhero, bis = sc.hero_flags()
    desc = Describer(units, items, abils, raid_k, nhero, bis, rules)
    src = build_sources(sc, desc, rules)
    recipes, digi, place = sc.recipes(), sc.digimon(), sc.placements()
    acts = sc.act_bosses(rules, units)

    iconmap_path = os.path.join(data_dir, 'iconmap.json')
    if a.skip_icons and os.path.exists(iconmap_path):
        step('Skipping icons (--skip-icons)')
        iconmap, failed = json.load(open(iconmap_path)), []
    else:
        step('Converting icons')
        paths = {o['icon'] for d in (units, items, abils) for o in d.values()}
        iconmap, failed = export_icons(rel, paths, os.path.join(site, 'icons'))
        step(f'  {len(iconmap)} icons ({len(failed)} could not be decoded)')
    os.makedirs(data_dir, exist_ok=True)
    json.dump(iconmap, open(iconmap_path, 'w'), separators=(',', ':'))
    export_minimap(rel, os.path.join(site, 'img', 'minimap.webp'))

    step('Writing data/*.json')
    o_items, o_units, o_abils, misc = export_database(
        data_dir, units, items, abils, src, iconmap, recipes, digi, raid_k, fame, acts, rules,
        dict(placements=place, version=version, bounds=bounds))
    step('Boxes, Fame/class/stat sources, portals, locations')
    xs = export_extras(data_dir, sc, desc, rules, units, items, src[0], place, o_units)
    json.dump(o_units, open(os.path.join(data_dir, 'units.json'), 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    step('  ' + ', '.join(f'{v} {k}' for k, v in xs.items()))
    texts = build_texts(dev_text, wts, rules['text_exclude_regex'])
    json.dump(texts, open(os.path.join(data_dir, 'texts.json'), 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    newest = None
    if a.releases:
        cl = build_changelog(a.releases)
        if cl:
            json.dump(cl, open(os.path.join(data_dir, 'changelog.json'), 'w', encoding='utf-8'), ensure_ascii=False)
            newest = cl[0]['v']
        step(f'  changelog: {len(cl)} releases')

    step('Patching site version labels / map bounds')
    notes = patch_site(site, version, dev_version, bounds, newest)

    step('Checking and writing report')
    drop_total = len(re.findall(r'call (?:CDrop|HellDraDrop)\w+\(', dev_text))
    stats = dict(items=len(o_items), units=len(o_units), abilities=len(o_abils), recipes=len(recipes),
                 drop_calls_total=drop_total, drop_calls_parsed=sum(1 for s in sc.sites if s['kind'] == 'drop'),
                 items_with_sources=sum(1 for x in o_items if x['src'] or x['mk']),
                 job_routes=sum(1 for u in o_units if u['ob']), digimon_steps=len(digi), raid_groups=len(raid_k),
                 act_bosses_found=sum(1 for x in acts if x['normal']), placed_units=sum(len(v) for v in place.values()),
                 icons=len(iconmap), texts=len(texts), **xs)
    warnings = report.health_checks(stats, (prev.get('build_info') or {}).get('stats'))
    if failed:
        warnings.append(f'{len(failed)} icon files could not be decoded (first: {failed[0]}).')
    diffs = []
    if 'items' in prev:
        diffs.append(report.diff_section('Items', report._names(prev['items']), report._names(o_items)))
    if 'units' in prev:
        diffs.append(report.diff_section('Units', report._names(prev['units']), report._names(o_units)))
    if 'abils' in prev:
        diffs.append(report.diff_section('Abilities', report._names(prev['abils']), report._names(o_abils)))
    if 'misc' in prev:
        diffs.append([f"### Recipes / Digimon", f"Recipes {len(prev['misc'].get('recipes', []))} → {len(recipes)} · "
                      f"Digimon steps {len(prev['misc'].get('digi', []))} → {len(digi)}", ''])
    if not diffs:
        diffs.append(['No previous data found; this is the first build.'])
    cmds = chat_commands_from(rel_script) | set(re.findall(r'"(-[A-Za-z][A-Za-z0-9 ]{1,25})"', rel_script))
    undocumented, gone = report.command_check(site, cmds, rules['command_ignore_regex'])
    links = report.guide_link_check(site, o_items, o_units)
    info = dict(version=version, dev_version=dev_version, toolkit=__version__, stats=stats,
                built=datetime.datetime.now().strftime('%Y-%m-%d %H:%M'))
    json.dump(info, open(os.path.join(data_dir, 'build_info.json'), 'w'), indent=1)
    report.write_report(a.report, info, warnings, diffs, links, undocumented, gone, notes)

    print()
    print(f'Done: {version} (script {dev_version}). Report: {os.path.abspath(a.report)}')
    if warnings:
        print(f'  {len(warnings)} warning(s); read the report before publishing.')
    if links:
        print(f'  {len(links)} guide reference(s) point to removed items/units.')


if __name__ == '__main__':
    main()
