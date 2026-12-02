import zlib, struct, io, collections, glob, os, sys
import nbtlib

BASE = "//100.94.47.19/minecraft/f4ad73b0-0f2c-4580-8890-eff0e929a282/world/dimensions/dreammaze/dreammaze"

def chunks(path):
    size = os.path.getsize(path)
    if size < 8192:
        return
    with open(path, 'rb') as f:
        h = f.read(4096)
        for idx in range(1024):
            off = struct.unpack('>I', h[idx*4:idx*4+4])[0] >> 8
            if off == 0:
                continue
            if off * 4096 + 5 > size:
                continue
            try:
                f.seek(off*4096)
                ln = struct.unpack('>I', f.read(4))[0]
                if ln < 1 or off*4096 + 4 + ln > size:
                    continue
                ct = f.read(1)[0]
                data = f.read(ln - 1)
                yield nbtlib.File.parse(io.BytesIO(zlib.decompress(data) if ct == 2 else data))
            except Exception:
                yield None

stat = collections.Counter()
n = 0
for p in glob.glob(BASE + "/region/*.mca"):
    for c in chunks(p):
        n += 1
        if c is None:
            stat['<ilegivel>'] += 1
            continue
        stat[str(c.get('Status', '?'))] += 1
print("arquivos:", len(glob.glob(BASE + "/region/*.mca")), "| chunks lidos:", n)
for k, v in stat.most_common():
    print("  %5d  %s" % (v, k))
