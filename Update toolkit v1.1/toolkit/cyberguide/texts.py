"""Text archive: every English line used by the script (TRIGSTR strings + long literals)."""
import re

HANGUL = re.compile('[\uac00-\ud7a3]')


def build_texts(script_text, wts, exclude_regex):
    bad = re.compile(exclude_regex, re.I)
    refs = sorted(set(int(x) for x in re.findall(r'TRIGSTR_(\d+)', script_text)))
    texts, seen = [], set()

    def add(s):
        s = s.replace('\\"', '"').replace('\\\\', '\\')
        k = re.sub(r'\s+', ' ', s.strip())
        if len(k) < 25 or k in seen or bad.search(k) or HANGUL.search(k):
            return
        if not re.search(r'[A-Za-z]{3,}\s+[A-Za-z]{2,}', k):
            return
        if re.search(r'\.(mdx|mdl|blp|dds|tga)\b', k, re.I) and ' ' not in k[:20]:
            return
        seen.add(k)
        texts.append(s)

    for r in refs:
        if r in wts:
            add(wts[r])
    for line in script_text.split('\n'):
        ls = line.strip()
        if ls.startswith('//') or ls.startswith('set SLK_') or 'SaveStr(KKN_ht' in ls or 'SaveStr(V228_H' in ls or 'KKP_' in ls:
            continue
        for m in re.finditer(r'"((?:[^"\\\n]|\\.){25,})"', ls):
            add(m.group(1))
    out = []
    for s in texts:
        m = re.match(r'^\s*(?:\|c[0-9a-fA-F]{8})?([A-Z][^:|\n]{1,40}?)\s?:\s?\|r', s)
        out.append([s, m.group(1).strip() if m else ''])
    return out
