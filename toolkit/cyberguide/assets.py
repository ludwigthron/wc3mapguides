"""Icons (BLP/DDS -> 64x64 WebP) and the minimap."""
import hashlib
import io
import os
import re
import shutil

from PIL import Image


def _key(p):
    return re.sub(r'[^A-Za-z0-9]+', '_', p.rsplit('\\', 1)[-1].rsplit('.', 1)[0]).lower()


def export_icons(mpq, paths, icon_dir):
    """Convert every referenced icon that exists in the map. Returns {art path: icon key}."""
    if os.path.isdir(icon_dir):
        shutil.rmtree(icon_dir)
    os.makedirs(icon_dir)
    mapping, failed = {}, []
    for p in sorted(x for x in paths if x):
        base = p.rsplit('.', 1)[0]
        data = None
        for c in (p, base + '.dds', base + '.blp', 'war3mapImported\\' + p):
            try:
                if mpq.has(c):
                    data = mpq.read(c)
                    if data:
                        break
            except Exception:
                data = None
        if not data:
            continue  # standard Blizzard icon not embedded in the map
        try:
            im = Image.open(io.BytesIO(data)).convert('RGB').resize((64, 64), Image.LANCZOS)
        except Exception:
            failed.append(p)
            continue
        k = _key(p)
        if k in mapping.values():
            k += '_' + hashlib.md5(p.encode()).hexdigest()[:4]
        im.save(os.path.join(icon_dir, k + '.webp'), 'WEBP', quality=82)
        mapping[p] = k
    return mapping, failed


def export_minimap(mpq, path):
    data = mpq.read('war3mapMap.blp')
    if not data:
        return False
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.open(io.BytesIO(data)).convert('RGB').resize((1024, 1024), Image.NEAREST).save(path, 'WEBP', quality=90)
    return True
