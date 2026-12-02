import zlib, struct, sys, io, collections
import nbtlib

def read_chunk(path, cx, cz):
    with open(path, 'rb') as f:
        header = f.read(4096)
        idx = (cx & 31) + (cz & 31) * 32
        off = struct.unpack('>I', header[idx*4:idx*4+4])[0] >> 8
        if off == 0:
            return None
        f.seek(off * 4096)
        length = struct.unpack('>I', f.read(4))[0]
        ctype = f.read(1)[0]
        data = f.read(length - 1)
    raw = zlib.decompress(data) if ctype == 2 else data
    return nbtlib.File.parse(io.BytesIO(raw))

def blocks_of(nbt):
    out = collections.Counter()
    for sec in nbt.get('sections', []):
        pal = sec.get('block_states', {}).get('palette')
        if not pal: continue
        names = [p['Name'] for p in pal]
        data = sec.get('block_states', {}).get('data')
        y = sec['Y']
        if data is None:
            out[names[0]] += 4096
            continue
        bits = max(4, (len(names)-1).bit_length())
        per = 64 // bits
        mask = (1 << bits) - 1
        longs = [int(x) for x in data]
        for i in range(4096):
            li = i // per
            v = (longs[li] >> ((i % per) * bits)) & mask
            out[names[v] if v < len(names) else names[0]] += 1
    return out

path = sys.argv[1]
for cx, cz in [(13,13),(12,13),(14,14)]:
    nbt = read_chunk(path, cx, cz)
    if nbt is None:
        print(f"chunk {cx},{cz}: ausente"); continue
    b = blocks_of(nbt)
    total = sum(b.values())
    print(f"chunk {cx},{cz}: {total} blocos nao-ar")
    for name, n in b.most_common(6):
        print(f"    {n:6d}  {name}")
