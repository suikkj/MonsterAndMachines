import zlib, struct, io, collections, glob, os, sys
import nbtlib

BASE = "//100.94.47.19/minecraft/f4ad73b0-0f2c-4580-8890-eff0e929a282/world/dimensions/dreammaze/dreammaze"
MASK64 = (1 << 64) - 1

def all_chunks():
    for p in glob.glob(BASE + "/region/*.mca"):
        size = os.path.getsize(p)
        if size < 8192:
            continue
        with open(p, 'rb') as f:
            h = f.read(4096)
            for idx in range(1024):
                off = struct.unpack('>I', h[idx*4:idx*4+4])[0] >> 8
                if off == 0 or off*4096 + 5 > size:
                    continue
                try:
                    f.seek(off*4096)
                    ln = struct.unpack('>I', f.read(4))[0]
                    if ln < 1 or off*4096 + 4 + ln > size:
                        continue
                    ct = f.read(1)[0]
                    data = f.read(ln-1)
                    yield nbtlib.File.parse(io.BytesIO(zlib.decompress(data) if ct == 2 else data))
                except Exception:
                    continue

def blocks_of(nbt):
    out = collections.Counter()
    for sec in nbt.get('sections', []):
        bs = sec.get('block_states', {})
        pal = bs.get('palette')
        if not pal:
            continue
        names = [str(p['Name']) for p in pal]
        data = bs.get('data')
        if data is None:
            out[names[0]] += 4096
            continue
        bits = max(4, (len(names)-1).bit_length())
        per = 64 // bits
        longs = [int(x) & MASK64 for x in data]
        for i in range(4096):
            v = (longs[i // per] >> ((i % per) * bits)) & ((1 << bits) - 1)
            out[names[v] if v < len(names) else names[0]] += 1
    return out

targets = []
for c in all_chunks():
    if str(c.get('Status')) == 'minecraft:full':
        targets.append(c)
print("chunks FULL encontrados:", len(targets))
for c in targets[:4]:
    b = blocks_of(c)
    total = sum(b.values())
    bricks = sum(v for k, v in b.items() if 'stone_bricks' in k)
    print("\nchunk %s,%s  status=%s  blocos=%d" % (c['xPos'], c['zPos'], c.get('Status'), total))
    for name, n in b.most_common(5):
        print("   %6d  %s" % (n, name))
    print("   -> tijolos de parede+laje: %d" % bricks)
