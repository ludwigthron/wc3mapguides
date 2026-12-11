"""PKWARE Data Compression Library 'explode' (port of zlib contrib/blast.c).
Only used for old MPQ files compressed with PKWARE implode."""
MAXBITS = 13
LITLEN = [11, 124, 8, 7, 28, 7, 188, 13, 76, 4, 10, 8, 12, 10, 12, 10, 8, 23, 8, 9, 7, 6, 7, 8, 7, 6, 55, 8, 23, 24, 12, 11,
          7, 9, 11, 12, 6, 7, 22, 5, 7, 24, 6, 11, 9, 6, 7, 22, 7, 11, 38, 7, 9, 8, 25, 11, 8, 11, 9, 12, 8, 12, 5, 38, 5, 38,
          5, 11, 7, 5, 6, 21, 6, 10, 53, 8, 7, 24, 10, 27, 44, 253, 253, 253, 252, 252, 252, 13, 12, 45, 12, 45, 12, 61,
          12, 45, 44, 173]
LENLEN = [2, 35, 36, 53, 38, 23]
DISTLEN = [2, 20, 53, 230, 247, 151, 248]
BASE = [3, 2, 4, 5, 6, 7, 8, 9, 10, 12, 16, 24, 40, 72, 136, 264]
EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8]


def _build(rep):
    length = []
    for r in rep:
        length += [r & 15] * ((r >> 4) + 1)
    count = [0] * (MAXBITS + 1)
    for ln in length:
        count[ln] += 1
    offs = [0] * (MAXBITS + 1)
    for ln in range(1, MAXBITS):
        offs[ln + 1] = offs[ln] + count[ln]
    sym = [0] * len(length)
    for s, ln in enumerate(length):
        if ln:
            sym[offs[ln]] = s
            offs[ln] += 1
    return count, sym


LIT, LEN, DIST = _build(LITLEN), _build(LENLEN), _build(DISTLEN)


class _Reader:
    def __init__(self, data):
        self.data, self.pos, self.buf, self.cnt = data, 0, 0, 0

    def bits(self, need):
        val = self.buf
        while self.cnt < need:
            if self.pos >= len(self.data):
                raise EOFError
            val |= self.data[self.pos] << self.cnt
            self.pos += 1
            self.cnt += 8
        self.buf = val >> need
        self.cnt -= need
        return val & ((1 << need) - 1)

    def decode(self, h):
        count, sym = h
        code = first = index = 0
        ln = 1
        buf, left = self.buf, self.cnt
        while True:
            while left:
                code |= (buf & 1) ^ 1
                buf >>= 1
                c = count[ln]
                if code < first + c:
                    self.buf = buf
                    self.cnt = (self.cnt - ln) & 7
                    return sym[index + (code - first)]
                index += c
                first = (first + c) << 1
                code <<= 1
                ln += 1
                left -= 1
            left = (MAXBITS + 1) - ln
            if left == 0:
                raise ValueError("pkware: bad code")
            if self.pos >= len(self.data):
                raise EOFError
            buf = self.data[self.pos]
            self.pos += 1
            left = min(left, 8)


def explode(data):
    r = _Reader(data)
    lit, dict_ = r.bits(8), r.bits(8)
    if lit > 1 or not 4 <= dict_ <= 6:
        raise ValueError("pkware: bad header")
    out = bytearray()
    try:
        while True:
            if r.bits(1):
                s = r.decode(LEN)
                ln = BASE[s] + r.bits(EXTRA[s])
                if ln == 519:
                    break
                sh = 2 if ln == 2 else dict_
                d = (r.decode(DIST) << sh) + r.bits(sh) + 1
                for _ in range(ln):
                    out.append(out[-d])
            else:
                out.append(r.decode(LIT) if lit else r.bits(8))
    except EOFError:
        pass
    return bytes(out)
