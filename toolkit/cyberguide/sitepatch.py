"""Small, targeted edits to the hand-written site files (version labels, map bounds)."""
import os
import re


def _sub(path, pattern, repl, notes, what):
    if not os.path.exists(path):
        notes.append(f'WARN: {path} not found, could not update {what}.')
        return
    s = open(path, encoding='utf-8').read()
    new, n = re.subn(pattern, repl, s, count=1)
    if n == 0:
        notes.append(f'WARN: could not find the {what} in {os.path.basename(path)}; update it by hand.')
    elif new != s:
        open(path, 'w', encoding='utf-8').write(new)
        notes.append(f'Updated {what} in {os.path.basename(path)}.')
    else:
        notes.append(f'{what.capitalize()} already up to date.')


def patch_site(site, version, dev_version, bounds, newest_changelog):
    notes = []
    app, index = os.path.join(site, 'js', 'app.js'), os.path.join(site, 'index.html')
    x0, x1, y0, y1 = (int(round(b)) for b in bounds)
    _sub(app, r'(?:const|let) MAP = \{[^}]*\};', f'let MAP = {{ x0: {x0}, x1: {x1}, y0: {y0}, y1: {y1} }};', notes, 'map bounds')
    _sub(app, r'(<span class="mut" style="font-size:18px">)[^<]*(</span>)', rf'\g<1>{version} · Reforged\g<2>', notes,
         'home page version')
    if newest_changelog:
        _sub(app, r'Notes are available up to [^<]*?\.</p>', f'Notes are available up to {newest_changelog}.</p>', notes,
             'changelog note')
    script_note = 'the same version' if dev_version == version else f'the {dev_version}'
    _sub(index, r'data extracted from map version [^(<]*\(script from the [^)]*\)',
         f'data extracted from map version {version} (script from {script_note} dev build)', notes, 'footer version')
    return notes


CODE_FILES = ['index.html', 'README.md', '.nojekyll', 'css/style.css', 'js/app.js', 'js/guides.js', 'img/noicon.svg', 'img/favicon.svg']


def sync_site(template, site, refresh_guides=False):
    """Code files always come from the template; guide pages only when missing (they are yours to edit)."""
    import shutil
    notes = []
    os.makedirs(site, exist_ok=True)
    for rel in CODE_FILES:
        src, dst = os.path.join(template, rel), os.path.join(site, rel)
        if os.path.exists(src):
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copyfile(src, dst)
    idx = os.path.join(site, 'index.html')
    if os.path.exists(idx):
        import time
        s = open(idx, encoding='utf-8').read()
        open(idx, 'w', encoding='utf-8').write(re.sub(r'\?v=[^"]*"', '?v=' + time.strftime('%Y%m%d%H%M%S') + '"', s.replace('__BUILD__', 'x')))
    gdir = os.path.join(template, 'guide')
    for f in sorted(os.listdir(gdir)):
        dst = os.path.join(site, 'guide', f)
        if refresh_guides or not os.path.exists(dst):
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copyfile(os.path.join(gdir, f), dst)
            notes.append('guide/' + f + (' (refreshed)' if refresh_guides else ' (new)'))
    return notes
