import json, math, struct, sys, urllib.request, zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CX, CZ, HALF, STEP = 350, 80, 960, 2
LON, LAT, NORTH = 60.69403, 56.75399, 111320
EAST = NORTH * math.cos(math.radians(56.75))
SHORE, RIVER = 225.4, 223.2
data = json.loads((ROOT / 'src/map.json').read_text())
survey = json.loads((ROOT / 'src/terrain.json').read_text())
extra = json.loads((ROOT / 'data/extra.json').read_text())['elements']


def local(points):
    return [[round((p['lon'] - LON) * EAST, 2), round(-(p['lat'] - LAT) * NORTH, 2)] for p in points if p]


def inside(x, z, ring):
    hit, b = False, ring[-1]
    for a in ring:
        if (a[1] > z) != (b[1] > z) and x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]:
            hit = not hit
        b = a
    return hit


def foot(x, z, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / ((dx * dx + dz * dz) or 1)))
    return math.hypot(a[0] + dx * t - x, a[1] + dz * t - z), t


def gap(x, z, line):
    return min(foot(x, z, a, b)[0] for a, b in zip(line, line[1:]))


rivers = []
for e in extra:
    if e['type'] != 'relation' or e['tags'].get('water') != 'river':
        continue
    lines = [local(m['geometry']) for m in e['members'] if m['role'] == 'outer']
    ring = lines.pop(0)
    while lines:
        k = min(range(len(lines)), key=lambda i: min(math.dist(ring[-1], lines[i][0]), math.dist(ring[-1], lines[i][-1])))
        piece = lines.pop(k)
        ring += piece if math.dist(ring[-1], piece[0]) < math.dist(ring[-1], piece[-1]) else piece[::-1]
    if min(p[1] for p in ring) < 1100 and max(p[0] for p in ring) > -200 and min(p[0] for p in ring) < 1200:
        rivers.append(ring)
print('rivers', [(len(r), r[0], r[-1]) for r in rivers])

half, step, rows, pond = survey['half'], survey['step'], survey['rows'], survey['pond']
last = len(rows) - 1


def raw(x, z):
    fx = min(max((x + half) / step, 0), last - .001)
    fz = min(max((z + half) / step, 0), last - .001)
    ix, iz = int(fx), int(fz)
    w = lambda t: ((1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6)
    wx, wz = w(fx - ix), w(fz - iz)
    return sum(wz[j] * wx[i] * rows[min(last, max(0, iz + j - 1))][min(last, max(0, ix + i - 1))] for j in range(4) for i in range(4))


cos, sin = math.cos(.58), math.sin(.58)
square = raw(-3 + 36 * cos + 12 * sin, 43 - 36 * sin + 12 * cos)
dam = [[-111, 628], [-98, 610], [-85, 592], [-70, 568]]
crest = [[-116, 576], [-70, 568], [-111, 628], [-150, 684], [-177, 657]]
wet = [[a[0] + (b[0] - a[0]) * k / 40, a[1] + (b[1] - a[1]) * k / 40] for a, b in zip(pond, pond[1:]) if math.dist(a, b) < 800 for k in range(40)]
wet = [p for p in wet if abs(p[0] - CX) < HALF + 60 and abs(p[1] - CZ) < HALF + 60]


def shape(x, z):
    h = raw(x, z)
    if h < SHORE + 14:
        if inside(x, z, pond):
            return SHORE - .7 - square
        if min((math.hypot(p[0] - x, p[1] - z) for p in wet), default=99) < 90:
            h = min(h, SHORE + .4 + gap(x, z, pond) * .3)
    on_dam = gap(x, z, dam)
    floor = RIVER + .3 if z > 480 and x > -95 else SHORE + .35
    h = max(h, floor)
    if z > 480 and x > -130 and on_dam > 9:
        for ring in rivers:
            if inside(x, z, ring):
                return RIVER - .8 - square
            near = gap(x, z, ring + ring[:1])
            if near < 30:
                h = min(h, RIVER + .35 + near * (.42 if on_dam > 14 else 1.6))
    if on_dam < 9 or inside(x, z, crest):
        h = max(h, 228.8)
    dx, dz = x + 3, z - 43
    u, v = dx * cos - dz * sin, dx * sin + dz * cos
    away = math.hypot(max(0, -10 - u, u - 82), max(0, -48 - v, v - 33))
    t = min(1, away / 45)
    t = t * t * (3 - 2 * t)
    return h * t + square * (1 - t) - square


n = 2 * HALF // STEP + 1
grid = [[shape(CX - HALF + i * STEP, CZ - HALF + j * STEP) for i in range(n)] for j in range(n)]


def sample(x, z):
    fx, fz = min(max((x - CX + HALF) / STEP, 0), n - 1.001), min(max((z - CZ + HALF) / STEP, 0), n - 1.001)
    i, j = int(fx), int(fz)
    a, b = fx - i, fz - j
    return (grid[j][i] * (1 - a) + grid[j][i + 1] * a) * (1 - b) + (grid[j + 1][i] * (1 - a) + grid[j + 1][i + 1] * a) * b


level = {}
for r in data['roads']:
    if r['kind'] in ('footway', 'path', 'steps') or not any(abs(p[0] - CX) < HALF and abs(p[1] - CZ) < HALF for p in r['pts']):
        continue
    line = []
    for a, b in zip(r['pts'], r['pts'][1:]):
        count = max(1, round(math.dist(a, b) / 2))
        line += [[a[0] + (b[0] - a[0]) * k / count, a[1] + (b[1] - a[1]) * k / count] for k in range(count)]
    line.append(r['pts'][-1])
    ys = [sample(*p) for p in line]
    smooth = [sum(ys[max(0, k - 5):k + 6]) / len(ys[max(0, k - 5):k + 6]) for k in range(len(ys))]
    reach = r['width'] / 2 + 1.5
    for p, y in zip(line, smooth):
        for j in range(math.ceil((p[1] - reach - 6 - CZ + HALF) / STEP), int((p[1] + reach + 6 - CZ + HALF) / STEP) + 1):
            for i in range(math.ceil((p[0] - reach - 6 - CX + HALF) / STEP), int((p[0] + reach + 6 - CX + HALF) / STEP) + 1):
                if 0 <= i < n and 0 <= j < n:
                    d = math.hypot(CX - HALF + i * STEP - p[0], CZ - HALF + j * STEP - p[1])
                    if d < reach + 6 and d < level.get((i, j), (99,))[0]:
                        level[i, j] = (d, y, max(0, min(1, (reach + 6 - d) / 6)))
for (i, j), (_, y, k) in level.items():
    if grid[j][i] > SHORE - .5 - square or CZ - HALF + j * STEP > 480 and grid[j][i] > RIVER - square:
        k = k * k * (3 - 2 * k)
        grid[j][i] += (y - grid[j][i]) * k
low = min(map(min, grid))
print('heights', low, max(map(max, grid)), 'square', square)
(ROOT / 'public/land.bin').write_bytes(struct.pack(f'<{n * n}H', *(round((v - low) * 1000) for row in grid for v in row)))

tile = 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/121032312.tif'


def fetch(a, b):
    return urllib.request.urlopen(urllib.request.Request(tile, headers={'Range': f'bytes={a}-{b}', 'User-Agent': 'chm-read/1.0'}), timeout=100).read()


head = fetch(0, 1053100)
offsets, counts = struct.unpack('<65536Q', head[524660:524660 + 524288]), struct.unpack('<65536Q', head[372:372 + 524288])
scale, tie = struct.unpack('<3d', head[1049016:1049040]), struct.unpack('<6d', head[1049040:1049088])


def pixel(x, z):
    lon, lat = LON + x / EAST, LAT - z / NORTH
    return (6378137 * math.radians(lon) - tie[3]) / scale[0], (tie[4] - 6378137 * math.asinh(math.tan(math.radians(lat)))) / scale[1]


x0, x1, z0, z1 = CX - HALF, CX + HALF, CZ - HALF, CZ + HALF
(c0, r0), (c1, r1) = pixel(x0, z0), pixel(x1, z1)
c1, r0, r1 = int(c1) + 2, int(r0) - 1, int(r1) + 2
blob, lines = fetch(offsets[r0], offsets[r1] + counts[r1]), {}
for r in range(r0, r1 + 1):
    row = bytearray(zlib.decompress(blob[offsets[r] - offsets[r0]:offsets[r] - offsets[r0] + counts[r]]))
    total = 0
    for i in range(c1 + 1):
        total = (total + row[i]) & 255
        row[i] = total
    lines[r] = row


def crown(x, z):
    c, r = pixel(x, z)
    return lines[int(r)][int(c)]


boxes = [(min(p[0] for p in b['pts']) - 3, max(p[0] for p in b['pts']) + 3, min(p[1] for p in b['pts']) - 3, max(p[1] for p in b['pts']) + 3, b['pts']) for b in data['buildings']]
blocked = set()
for r in data['roads']:
    if r['kind'] in ('footway', 'path', 'steps'):
        continue
    for a, b in zip(r['pts'], r['pts'][1:]):
        w = r['width'] / 2 + .5
        for z in range(int(min(a[1], b[1]) - w), int(max(a[1], b[1]) + w) + 2):
            for x in range(int(min(a[0], b[0]) - w), int(max(a[0], b[0]) + w) + 2):
                if foot(x, z, a, b)[0] < w:
                    blocked.add((x, z))
for bx0, bx1, bz0, bz1, ring in boxes:
    if bx1 < x0 or bx0 > x1 or bz1 < z0 or bz0 > z1:
        continue
    for z in range(int(bz0), int(bz1) + 2):
        for x in range(int(bx0), int(bx1) + 2):
            if any(inside(x + u, z + v, ring) for u, v in ((0, 0), (1.5, 0), (-1.5, 0), (0, 1.5), (0, -1.5))):
                blocked.add((x, z))
trees = [t for t in json.loads((ROOT / 'src/trees.json').read_text()) if abs(t[0]) < 327 and abs(t[1]) < 327]
tops = sorted(((crown(x, z), (x * 7919 + z * 104729) % 997, x, z) for z in range(z0 + 4, z1 - 3) for x in range(x0 + 4, x1 - 3) if (abs(x) > 326 or abs(z) > 326) and (x, z) not in blocked and crown(x, z) >= 3), reverse=True)
seen = {}
for h, _, x, z in tops:
    room = 2.4 + h * .3
    if any((x - a) ** 2 + (z - b) ** 2 < room * room for i in range(x // 6 - 1, x // 6 + 2) for j in range(z // 6 - 1, z // 6 + 2) for a, b in seen.get((i, j), ())):
        continue
    if sample(x, z) < SHORE - .2 - square and (inside(x, z, pond) or any(inside(x, z, r) for r in rivers)):
        continue
    seen.setdefault((x // 6, z // 6), []).append((x, z))
    trees.append([x, z, h])
print('trees', len(trees))
(ROOT / 'src/trees.json').write_text(json.dumps(trees, separators=(',', ':')))

walls, points = [], []
for e in extra:
    t = e.get('tags', {})
    if e['type'] == 'way' and t.get('barrier') in ('fence', 'wall', 'retaining_wall'):
        line = local(e['geometry'])
        if any(abs(p[0] - CX) < HALF and abs(p[1] - CZ) < HALF for p in line):
            walls.append({'kind': t['barrier'], 'pts': line})
    if e['type'] == 'node' and t.get('highway') in ('crossing', 'traffic_signals', 'bus_stop'):
        points.append([t['highway'], *local([e])[0], t.get('name', '')])
(ROOT / 'src/land.json').write_text(json.dumps({'low': low, 'rivers': rivers, 'river': RIVER - square, 'walls': walls, 'points': points}, separators=(',', ':'), ensure_ascii=False))
print('walls', len(walls), 'points', len(points))
