"""Packs the Blender head for the home page: models/head.bin (geometry) and models/studio.webp (what the chrome and the eyes reflect).

Run it in scene/ after a change to models/alien.glb or models/studio.hdr. It needs NumPy and Pillow:

    python3 pack.py

If the counts it prints have changed, put them in src/home/alien.js.

head.bin is gzipped. Every number is stored as the change from the one before, low bytes first and high bytes after, because
that squeezes well. In order: x, y, z (position / 2), two octahedral normal axes, the rim value, then the triangle corners.
"""
import gzip, json, struct
import numpy as np
from PIL import Image

folder = 'models'
glb = open(f'{folder}/alien.glb', 'rb').read()
size = struct.unpack('<I', glb[12:16])[0]
doc, blob = json.loads(glb[20:20 + size]), glb[28 + size:]

def accessor(k):
    a = doc['accessors'][k]; view = doc['bufferViews'][a['bufferView']]
    width = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; kind = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]
    return np.frombuffer(blob, kind, a['count'] * width, view.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, width).astype(float)

meshes = {m['name']: m['primitives'][0] for m in doc['meshes']}
points, normals, rims, corners, counts, base = [], [], [], [], [], 0
turns = [(y, l) for y in np.linspace(-1.15, 1.15, 9) for l in (-.3, 0, .3)]
for name in ('Head', 'Trim_R', 'Trim_L', 'Eye_R', 'Eye_L', 'Glow_R', 'Glow_L'):
    part = meshes[name]; a = part['attributes']
    p, n = accessor(a['POSITION']), accessor(a['NORMAL'])
    rim = accessor(a['TEXCOORD_0'])[:, 1] if 'TEXCOORD_0' in a else np.zeros(len(p))
    t = accessor(part['indices']).astype(int).reshape(-1, 3)
    # Leave out triangles that face away however far the head turns
    face = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); mid = p[t].mean(1); seen = np.zeros(len(t), bool)
    for y, l in turns:
        eye = np.array([-np.cos(l) * np.sin(y), np.sin(l), np.cos(l) * np.cos(y)]) * 10.9
        seen |= ((eye - mid) * face).sum(1) > 0
    t = t[seen]
    order, first = np.unique(t.ravel(), return_index=True); order = order[np.argsort(first)]
    place = np.zeros(len(p), int); place[order] = np.arange(len(order))
    points.append(p[order]); normals.append(n[order]); rims.append(rim[order]); corners.append(place[t].ravel() + base)
    base += len(order); counts.append(int(t.size))
P, N, R, C = map(np.concatenate, (points, normals, rims, corners))
N /= np.linalg.norm(N, axis=1)[:, None]; O = N / np.abs(N).sum(1)[:, None]
flat = np.where(O[:, 2:] >= 0, O[:, :2], (1 - np.abs(O[:, 1::-1])) * np.where(O[:, :2] >= 0, 1, -1))

def column(v):
    d = np.diff(np.round(v).astype(int), prepend=0) ; z = np.where(d >= 0, d * 2, -d * 2 - 1).astype('<u4')
    assert z.max() < 65536, z.max()
    return (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes()

columns = [P[:, k] / 2 * 8191 for k in range(3)] + [flat[:, k] * 2047 for k in range(2)] + [R * 255, C]
raw = b''.join(map(column, columns)); packed = gzip.compress(raw, 9, mtime=0)
open('models/head.bin', 'wb').write(packed)
print('vertices', len(P), 'corners per part', counts, 'bytes', len(raw), 'packed', len(packed))

# The reflections: the studio as a mirror facing each way would show it, as chrome (left) and as dark glass (right)
d = open(f'{folder}/studio.hdr', 'rb').read(); k = d.index(b'\n\n') + 2; e = d.index(b'\n', k)
h, w = [int(x) for x in d[k:e].split()[1::2]]; at = e + 1; rows = []
for _ in range(h):
    at += 4; row = []
    for _ in range(4):
        r = bytearray()
        while len(r) < w:
            x = d[at]
            if x > 128: r += bytes([d[at + 1]]) * (x - 128); at += 2
            else: r += d[at + 1:at + 1 + x]; at += 1 + x
        row.append(np.frombuffer(bytes(r), np.uint8))
    rows.append(np.stack(row, -1))
hdr = np.stack(rows).astype(float); studio = hdr[..., :3] * np.exp2(hdr[..., 3:] - 136)

def look(D):
    x = (np.arctan2(D[..., 2], D[..., 0]) / (2 * np.pi) + .5) * w - .5
    y = np.clip((.5 - np.arcsin(np.clip(D[..., 1], -1, 1)) / np.pi) * h - .5, 0, h - 1)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    g = lambda a, b: studio[np.clip(b, 0, h - 1), a % w]
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy

s, steps = 512, 3; chrome, glass = np.zeros((s, s, 3)), np.zeros((s, s, 3))
for a in range(steps):
    for c in range(steps):
        X, Y = np.meshgrid((np.arange(s) + (a + .5) / steps) / s * 2 - 1, 1 - (np.arange(s) + (c + .5) / steps) / s * 2)
        r2 = X * X + Y * Y; f = np.where(r2 > .998, np.sqrt(.998 / np.maximum(r2, 1e-9)), 1); X, Y = X * f, Y * f; Z = np.sqrt(1 - X * X - Y * Y)
        light = look(np.stack([2 * Z * X, 2 * Z * Y, 2 * Z * Z - 1], -1)); edge = (1 - Z)[..., None] ** 5
        silver, dark = np.array([.86, .88, .91]), (.9 / 2.9) ** 2
        chrome += light * (silver + (1 - silver) * edge); glass += light * (dark + (1 - dark) * edge)
srgb = lambda a: np.round(255 * np.where((a := np.clip(a / steps ** 2, 0, 1)) <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)).astype(np.uint8)
Image.fromarray(np.concatenate([srgb(chrome), srgb(glass)], 1)).save('models/studio.webp', quality=92, method=6)
