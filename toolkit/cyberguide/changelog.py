"""Convert the port's release notes (releases/*.md with a --- front-matter block) to changelog.json."""
import glob
import html
import os
import re


def _inline(t):
    t = html.escape(t)
    t = re.sub(r'`([^`]+)`', r'<code>\1</code>', t)
    t = re.sub(r'\*\*([^*]+)\*\*', r'<b>\1</b>', t)
    return re.sub(r'\[(new|balance|fix|qol|translation|ui|change)\]',
                  lambda m: '<span class="tag t-%s">%s</span>' % (m.group(1), m.group(1)), t)


def _md(s):
    out, inl = [], False
    for line in s.split('\n'):
        l = line.rstrip()
        if l.startswith('- '):
            if not inl:
                out.append('<ul>')
                inl = True
            out.append('<li>' + _inline(l[2:]) + '</li>')
            continue
        if inl and l.startswith('  ') and out:
            out[-1] = out[-1][:-5] + ' ' + _inline(l.strip()) + '</li>'
            continue
        if inl:
            out.append('</ul>')
            inl = False
        if l.startswith('### '):
            out.append('<h4>' + _inline(l[4:]) + '</h4>')
        elif l.startswith('## '):
            out.append('<h3>' + _inline(l[3:]) + '</h3>')
        elif l.strip():
            out.append('<p>' + _inline(l) + '</p>')
    if inl:
        out.append('</ul>')
    return '\n'.join(out)


def _vkey(f):
    m = re.match(r'(\d+)\.(\d+)(?:-F(\d+))?', os.path.basename(f))
    return (int(m.group(1)), int(m.group(2)), int(m.group(3) or 0)) if m else (0, 0, 0)


def build_changelog(releases_dir):
    rel = []
    for f in sorted(glob.glob(os.path.join(releases_dir, '*.md')), key=_vkey, reverse=True):
        s = open(f, encoding='utf-8').read()
        meta, body = {}, s
        if s.startswith('---'):
            parts = s.split('---', 2)
            meta = dict(re.findall(r'^(\w+): (.*)$', parts[1], re.M))
            body = parts[2]
        body = body.split('\n## Decisions')[0]
        rel.append(dict(v=meta.get('versao', meta.get('version', os.path.basename(f)[:-3])),
                        d=meta.get('data', meta.get('date', '')), h=_md(body)))
    return rel
