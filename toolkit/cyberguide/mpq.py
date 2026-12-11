"""Minimal read-only MPQ (format 1) reader for Warcraft III maps (.w3x/.w3m).
Works on maps renamed to .txt too; the archive is found by scanning for the MPQ header."""
import struct
import zlib
import bz2
from .pkware import explode


def _crypt_table():
    seed, t = 0x00100001, [0] * 0x500
    for i in range(0x100):
        idx = i
        for _ in range(5):
            seed = (seed * 125 + 3) % 0x2AAAAB
            a = (seed & 0xFFFF) << 16
            seed = (seed * 125 + 3) % 0x2AAAAB
            t[idx] = a | (seed & 0xFFFF)
            idx += 0x100
    return t


CT = _crypt_table()


def hash_string(s, kind):
    s1, s2 = 0x7FED7FED, 0xEEEEEEEE
    for ch in s.upper().replace('/', '\\'):
        c = ord(ch)
        s1 = CT[(kind << 8) + c] ^ ((s1 + s2) & 0xFFFFFFFF)
        s2 = (c + s1 + s2 + (s2 << 5) + 3) & 0xFFFFFFFF
    return s1


def decrypt(data, key):
    n = len(data) // 4
    vals = struct.unpack('<%dI' % n, data[:n * 4])
    s2, out = 0xEEEEEEEE, []
    for x in vals:
        s2 = (s2 + CT[0x400 + (key & 0xFF)]) & 0xFFFFFFFF
        d = x ^ ((key + s2) & 0xFFFFFFFF)
        out.append(d)
        key = ((((~key) << 0x15) + 0x11111111) | (key >> 0x0B)) & 0xFFFFFFFF
        s2 = (d + s2 + (s2 << 5) + 3) & 0xFFFFFFFF
    return struct.pack('<%dI' % n, *out) + data[n * 4:]


def _decompress(d):
    m, d = d[0], d[1:]
    if m == 0x02:
        return zlib.decompress(d)
    if m == 0x10:
        return bz2.decompress(d)
    if m == 0x08:
        return explode(d)
    raise ValueError('unsupported MPQ compression 0x%02x' % m)


class MPQ:
    def __init__(self, path):
        self.f = open(path, 'rb')
        off = 0
        while True:
            self.f.seek(off)
            magic = self.f.read(4)
            if magic == b'MPQ\x1a':
                break
            if not magic:
                raise ValueError('%s: no MPQ archive found (is this a Warcraft III map?)' % path)
            off += 0x200
        self.base = off
        self.f.seek(off)
        (_, _, _, _, ss, hto, bto, hc, bc) = struct.unpack('<4sIIHHIIII', self.f.read(32))
        self.sector = 512 << ss
        self.f.seek(off + hto)
        ht = decrypt(self.f.read(hc * 16), hash_string('(hash table)', 3))
        self.f.seek(off + bto)
        bt = decrypt(self.f.read(bc * 16), hash_string('(block table)', 3))
        self.hc, self.bc = hc, bc
        self.hash = [struct.unpack_from('<IIHHI', ht, i * 16) for i in range(hc)]
        self.blocks = [struct.unpack_from('<IIII', bt, i * 16) for i in range(bc)]

    def find(self, name):
        i = hash_string(name, 0) % self.hc
        a, b = hash_string(name, 1), hash_string(name, 2)
        for k in range(self.hc):
            e = self.hash[(i + k) % self.hc]
            if e[4] == 0xFFFFFFFF:
                return None
            if e[0] == a and e[1] == b and e[4] < self.bc:
                return e[4]
        return None

    def has(self, name):
        return self.find(name) is not None

    def read(self, name):
        """Return file bytes, or None if the file is not in the archive."""
        bi = self.find(name)
        if bi is None:
            return None
        off, csz, fsz, fl = self.blocks[bi]
        if fsz == 0 or csz == 0:
            return b''
        self.f.seek(self.base + off)
        raw = self.f.read(csz)
        key = None
        if fl & 0x10000:
            key = hash_string(name.replace('/', '\\').split('\\')[-1], 3)
            if fl & 0x20000:
                key = ((key + off) ^ fsz) & 0xFFFFFFFF
        if fl & 0x1000000:  # single unit
            if key is not None:
                raw = decrypt(raw, key)
            if csz < fsz:
                raw = _decompress(raw) if fl & 0x200 else explode(raw)
            return raw
        if not fl & 0x300:
            if key is None:
                return raw
            return b''.join(decrypt(raw[i:i + self.sector], (key + i // self.sector) & 0xFFFFFFFF)
                            for i in range(0, len(raw), self.sector))
        ns = (fsz + self.sector - 1) // self.sector
        n = ns + 1 + (1 if fl & 0x04000000 else 0)
        table = raw[:4 * n]
        if key is not None:
            table = decrypt(table, (key - 1) & 0xFFFFFFFF)
        offs = struct.unpack('<%dI' % n, table)
        out = []
        for i in range(ns):
            c = raw[offs[i]:offs[i + 1]]
            if key is not None:
                c = decrypt(c, (key + i) & 0xFFFFFFFF)
            if len(c) < min(self.sector, fsz - i * self.sector):
                c = _decompress(c) if fl & 0x200 else explode(c)
            out.append(c)
        return b''.join(out)
