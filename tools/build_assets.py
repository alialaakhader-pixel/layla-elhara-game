#!/usr/bin/env python3
"""Procedural GLB assets for Layla El-Hara (Three.js), pure stdlib + Pillow.
Blender was unavailable in this environment (apt approval timed out), so the
meshes are built in code and written as binary glTF 2.0 by hand.
Units: metres, Y-up, origin at ground centre, front faces +Z.
"""
import io, json, math, struct
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / 'www' / 'props'
OUT.mkdir(parents=True, exist_ok=True)

# ---------- math helpers ----------
def rot_matrix(rx=0.0, ry=0.0, rz=0.0):
    cx, sx, cy, sy, cz, sz = (math.cos(rx), math.sin(rx), math.cos(ry),
                              math.sin(ry), math.cos(rz), math.sin(rz))
    # R = Rz * Ry * Rx
    return [
        [cz*cy, cz*sy*sx - sz*cx, cz*sy*cx + sz*sx],
        [sz*cy, sz*sy*sx + cz*cx, sz*sy*cx - cz*sx],
        [-sy,   cy*sx,            cy*cx],
    ]

def apply(m, v):
    return tuple(sum(m[i][j]*v[j] for j in range(3)) for i in range(3))

def norm(v):
    l = math.sqrt(sum(x*x for x in v)) or 1.0
    return tuple(x/l for x in v)

# ---------- mesh builder ----------
class Builder:
    def __init__(self, materials):
        self.materials = materials          # name -> dict
        self.mat_index = {n: i for i, n in enumerate(materials)}
        self.prims = {n: {"pos": [], "nor": [], "uv": [], "idx": []}
                      for n in materials}
        self.tris = []                      # (verts, colour) for preview

    def _add(self, mat, verts, normals, uvs, faces):
        p = self.prims[mat]
        base = len(p["pos"])
        p["pos"] += verts; p["nor"] += normals; p["uv"] += uvs
        col = self.materials[mat].get("preview", self.materials[mat]["color"][:3])
        for f in faces:
            p["idx"] += [base + i for i in f]
            self.tris.append(([verts[i] for i in f], col))

    def _xform(self, verts, normals, center, rot):
        m = rot_matrix(*rot)
        v = [tuple(a + b for a, b in zip(apply(m, x), center)) for x in verts]
        n = [norm(apply(m, x)) for x in normals]
        return v, n

    def box(self, mat, center, size, rot=(0, 0, 0)):
        x, y, z = (s/2 for s in size)
        faces_def = [  # (normal, 4 corners CCW seen from outside)
            ((0, 0, 1),  [(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]),
            ((0, 0,-1),  [(x,-y,-z),(-x,-y,-z),(-x,y,-z),(x,y,-z)]),
            ((1, 0, 0),  [(x,-y,z),(x,-y,-z),(x,y,-z),(x,y,z)]),
            ((-1, 0, 0), [(-x,-y,-z),(-x,-y,z),(-x,y,z),(-x,y,-z)]),
            ((0, 1, 0),  [(-x,y,z),(x,y,z),(x,y,-z),(-x,y,-z)]),
            ((0,-1, 0),  [(-x,-y,-z),(x,-y,-z),(x,-y,z),(-x,-y,z)]),
        ]
        verts, normals, uvs, faces = [], [], [], []
        for nrm, corners in faces_def:
            b = len(verts)
            verts += corners; normals += [nrm]*4
            uvs += [(0, 1), (1, 1), (1, 0), (0, 0)]
            faces += [(b, b+1, b+2), (b, b+2, b+3)]
        v, n = self._xform(verts, normals, center, rot)
        self._add(mat, v, n, uvs, faces)

    def plane(self, mat, center, size, rot=(0, 0, 0)):
        x, y = size[0]/2, size[1]/2
        verts = [(-x,-y,0), (x,-y,0), (x,y,0), (-x,y,0)]
        v, n = self._xform(verts, [(0, 0, 1)]*4, center, rot)
        self._add(mat, v, n, [(0,1),(1,1),(1,0),(0,0)], [(0,1,2),(0,2,3)])

    def cylinder(self, mat, center, r_bottom, r_top, height, seg=16,
                 rot=(0, 0, 0), cap=True):
        h = height/2
        verts, normals, uvs, faces = [], [], [], []
        slope = (r_bottom - r_top) / height if height else 0
        for i in range(seg + 1):
            a = 2*math.pi*i/seg; ca, sa = math.cos(a), math.sin(a)
            verts += [(r_bottom*ca, -h, r_bottom*sa), (r_top*ca, h, r_top*sa)]
            nrm = norm((ca, slope, sa)); normals += [nrm, nrm]
            uvs += [(i/seg, 1), (i/seg, 0)]
        for i in range(seg):
            b = 2*i
            faces += [(b, b+1, b+3), (b, b+3, b+2)]
        if cap:
            for sign, r in ((1, r_top), (-1, r_bottom)):
                if r <= 1e-6:
                    continue
                b = len(verts)
                verts.append((0, sign*h, 0)); normals.append((0, sign, 0)); uvs.append((.5, .5))
                for i in range(seg):
                    a = 2*math.pi*i/seg
                    verts.append((r*math.cos(a), sign*h, r*math.sin(a)))
                    normals.append((0, sign, 0))
                    uvs.append((.5+.5*math.cos(a), .5+.5*math.sin(a)))
                for i in range(seg):
                    if sign > 0:
                        faces.append((b, b+1+(i+1) % seg, b+1+i))
                    else:
                        faces.append((b, b+1+i, b+1+(i+1) % seg))
        v, n = self._xform(verts, normals, center, rot)
        self._add(mat, v, n, uvs, faces)

    def sphere(self, mat, center, radii, seg=14, rings=9, rot=(0, 0, 0)):
        rx, ry, rz = radii
        verts, normals, uvs, faces = [], [], [], []
        for j in range(rings + 1):
            phi = math.pi*j/rings
            for i in range(seg + 1):
                th = 2*math.pi*i/seg
                d = (math.sin(phi)*math.cos(th), math.cos(phi), math.sin(phi)*math.sin(th))
                verts.append((rx*d[0], ry*d[1], rz*d[2]))
                normals.append(norm((d[0]/rx, d[1]/ry, d[2]/rz)))
                uvs.append((i/seg, j/rings))
        for j in range(rings):
            for i in range(seg):
                a = j*(seg+1)+i; b = a+seg+1
                faces += [(a, b+1, b), (a, a+1, b+1)]
        v, n = self._xform(verts, normals, center, rot)
        self._add(mat, v, n, uvs, faces)

    def torus(self, mat, center, major, minor, seg=22, tube=8, rot=(0, 0, 0)):
        verts, normals, uvs, faces = [], [], [], []
        for i in range(seg + 1):
            a = 2*math.pi*i/seg
            for j in range(tube + 1):
                b = 2*math.pi*j/tube
                cx, cy = major*math.cos(a), major*math.sin(a)
                d = (math.cos(b)*math.cos(a), math.cos(b)*math.sin(a), math.sin(b))
                verts.append((cx + minor*d[0], cy + minor*d[1], minor*d[2]))
                normals.append(d); uvs.append((i/seg, j/tube))
        for i in range(seg):
            for j in range(tube):
                a = i*(tube+1)+j; b = a+tube+1
                faces += [(a, b, b+1), (a, b+1, a+1)]
        v, n = self._xform(verts, normals, center, rot)
        self._add(mat, v, n, uvs, faces)

    # ---------- stats ----------
    def bbox(self):
        pts = [p for prim in self.prims.values() for p in prim["pos"]]
        return ([min(p[i] for p in pts) for i in range(3)],
                [max(p[i] for p in pts) for i in range(3)])

    def tri_count(self):
        return sum(len(p["idx"])//3 for p in self.prims.values())

# ---------- GLB writer ----------
def write_glb(builder, name, images):
    """images: list of PNG bytes; material dicts may carry 'texture': index."""
    blob = bytearray(); views = []; accessors = []
    def add_view(data, target=None):
        while len(blob) % 4:
            blob.append(0)
        off = len(blob); blob.extend(data)
        v = {"buffer": 0, "byteOffset": off, "byteLength": len(data)}
        if target:
            v["target"] = target
        views.append(v); return len(views) - 1
    primitives = []
    for mat_name, prim in builder.prims.items():
        if not prim["idx"]:
            continue
        attrs = {}
        pos = prim["pos"]
        data = b"".join(struct.pack("<3f", *p) for p in pos)
        accessors.append({"bufferView": add_view(data, 34962), "componentType": 5126,
                          "count": len(pos), "type": "VEC3",
                          "min": [min(p[i] for p in pos) for i in range(3)],
                          "max": [max(p[i] for p in pos) for i in range(3)]})
        attrs["POSITION"] = len(accessors) - 1
        for key, vals, typ, fmt in (("NORMAL", prim["nor"], "VEC3", "<3f"),
                                    ("TEXCOORD_0", prim["uv"], "VEC2", "<2f")):
            data = b"".join(struct.pack(fmt, *v) for v in vals)
            accessors.append({"bufferView": add_view(data, 34962),
                              "componentType": 5126, "count": len(vals), "type": typ})
            attrs[key] = len(accessors) - 1
        idx = prim["idx"]
        if max(idx) > 65535:
            data = b"".join(struct.pack("<I", i) for i in idx); ct = 5125
        else:
            data = b"".join(struct.pack("<H", i) for i in idx); ct = 5123
        accessors.append({"bufferView": add_view(data, 34963), "componentType": ct,
                          "count": len(idx), "type": "SCALAR"})
        primitives.append({"attributes": attrs, "indices": len(accessors) - 1,
                           "material": builder.mat_index[mat_name], "mode": 4})
    materials = []
    for mat_name, m in builder.materials.items():
        pbr = {"baseColorFactor": list(m["color"]),
               "roughnessFactor": m.get("rough", 0.85),
               "metallicFactor": m.get("metal", 0.0)}
        if "texture" in m:
            pbr["baseColorTexture"] = {"index": m["texture"]}
        mat = {"name": mat_name, "pbrMetallicRoughness": pbr,
               "doubleSided": m.get("double", False)}
        if m.get("emissive"):
            mat["emissiveFactor"] = list(m["emissive"])
        if m["color"][3] < 1.0:
            mat["alphaMode"] = "BLEND"
        materials.append(mat)
    gltf = {"asset": {"version": "2.0", "generator": "layla-elhara procedural python"},
            "scene": 0, "scenes": [{"nodes": [0], "name": "Scene"}],
            "nodes": [{"mesh": 0, "name": name}],
            "meshes": [{"name": name, "primitives": primitives}],
            "materials": materials, "accessors": accessors, "bufferViews": views,
            "buffers": [{"byteLength": 0}]}  # patched below
    if images:
        gltf["images"] = [{"bufferView": add_view(img), "mimeType": "image/png"}
                          for img in images]
        gltf["textures"] = [{"source": i, "sampler": 0} for i in range(len(images))]
        gltf["samplers"] = [{"magFilter": 9729, "minFilter": 9987,
                             "wrapS": 10497, "wrapT": 10497}]
    gltf["buffers"][0]["byteLength"] = len(blob)
    js = json.dumps(gltf, ensure_ascii=False).encode()
    while len(js) % 4:
        js += b" "
    while len(blob) % 4:
        blob.append(0)
    total = 12 + 8 + len(js) + 8 + len(blob)
    out = struct.pack("<4sII", b"glTF", 2, total)
    out += struct.pack("<I4s", len(js), b"JSON") + js
    out += struct.pack("<I4s", len(blob), b"BIN\x00") + bytes(blob)
    path = OUT / f"{name}.glb"
    path.write_bytes(out)
    return path

# ---------- textures ----------
def arabic_font(size):
    for p in ("/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf",
              "/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf"):
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def sign_texture(text, sub, bg, fg, accent):
    img = Image.new("RGB", (512, 192), bg)
    d = ImageDraw.Draw(img)
    d.rectangle([6, 6, 505, 185], outline=accent, width=6)
    d.rectangle([18, 18, 493, 173], outline=fg, width=2)
    for cx in (42, 470):
        d.ellipse([cx-9, 87, cx+9, 105], fill=accent)
    d.text((256, 78), text, font=arabic_font(74), fill=fg, anchor="mm",
           direction="rtl", language="ar")
    if sub:
        d.text((256, 148), sub, font=arabic_font(34), fill=accent, anchor="mm",
               direction="rtl", language="ar")
    buf = io.BytesIO(); img.save(buf, "PNG", optimize=True)
    return buf.getvalue()

# ---------- preview renderer (painter's algorithm, PIL) ----------
def preview(builder, path, yaw_deg=-32, pitch_deg=16, size=900):
    yaw, pitch = math.radians(yaw_deg), math.radians(pitch_deg)
    def project(p):
        x, y, z = p
        x, z = x*math.cos(yaw) - z*math.sin(yaw), x*math.sin(yaw) + z*math.cos(yaw)
        y, z = y*math.cos(pitch) - z*math.sin(pitch), y*math.sin(pitch) + z*math.cos(pitch)
        return x, y, z
    lo, hi = builder.bbox()
    centre = [(lo[i]+hi[i])/2 for i in range(3)]
    def subdiv(verts, col, depth=0):
        edges = [math.dist(verts[i], verts[(i+1) % 3]) for i in range(3)]
        if depth >= 4 or max(edges) < 0.16:
            yield verts, col; return
        m = [tuple((verts[i][k]+verts[(i+1) % 3][k])/2 for k in range(3))
             for i in range(3)]
        for tri in ((verts[0], m[0], m[2]), (m[0], verts[1], m[1]),
                    (m[2], m[1], verts[2]), (m[0], m[1], m[2])):
            yield from subdiv(list(tri), col, depth+1)
    tris = [t for verts, col in builder.tris for t in subdiv(verts, col)]
    proj = []
    for verts, col in tris:
        pv = [project(tuple(v[i]-centre[i] for i in range(3))) for v in verts]
        # face normal in world space for shading
        u = [verts[1][i]-verts[0][i] for i in range(3)]
        w = [verts[2][i]-verts[0][i] for i in range(3)]
        n = norm((u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]))
        light = norm((-0.45, 0.85, 0.65))
        shade = 0.52 + 0.48*max(0.0, sum(n[i]*light[i] for i in range(3)))
        proj.append((sum(p[2] for p in pv)/3, pv, col, shade))
    xs = [p[0] for _, pv, _, _ in proj for p in pv]
    ys = [p[1] for _, pv, _, _ in proj for p in pv]
    scale = (size*0.86) / max(max(xs)-min(xs), max(ys)-min(ys))
    img = Image.new("RGB", (size, size), (24, 22, 30))
    d = ImageDraw.Draw(img)
    # ground shadow
    gy = size/2 - (project((0, lo[1]-centre[1], 0))[1])*scale
    d.ellipse([size*0.18, gy-16, size*0.82, gy+30], fill=(12, 11, 16))
    for _, pv, col, shade in sorted(proj, key=lambda t: t[0]):
        pts = [(size/2 + p[0]*scale, size/2 - p[1]*scale) for p in pv]
        rgb = tuple(max(0, min(255, int(255*c*shade))) for c in col)
        d.polygon(pts, fill=rgb)
    img.save(path, optimize=True)

# ---------- asset 1: foul cart ----------
def foul_cart():
    M = {
        "wood_dark":  {"color": (0.36, 0.22, 0.12, 1), "rough": .9},
        "wood_light": {"color": (0.62, 0.44, 0.26, 1), "rough": .9},
        "paint_green":{"color": (0.10, 0.42, 0.34, 1), "rough": .7},
        "paint_cream":{"color": (0.92, 0.85, 0.68, 1), "rough": .8},
        "awning_red": {"color": (0.62, 0.16, 0.13, 1), "rough": .95},
        "awning_cream":{"color": (0.93, 0.88, 0.74, 1), "rough": .95},
        "steel":      {"color": (0.72, 0.74, 0.76, 1), "rough": .35, "metal": .9},
        "copper":     {"color": (0.62, 0.33, 0.16, 1), "rough": .4, "metal": .85},
        "iron_dark":  {"color": (0.16, 0.16, 0.18, 1), "rough": .6, "metal": .6},
        "sign":       {"color": (1, 1, 1, 1), "rough": .8, "texture": 0,
                       "preview": (0.10, 0.42, 0.34)},
        "bread":      {"color": (0.78, 0.58, 0.34, 1), "rough": 1},
        "taameya":    {"color": (0.30, 0.38, 0.14, 1), "rough": 1},
        "tomato":     {"color": (0.72, 0.14, 0.10, 1), "rough": .5},
        "jar_red":    {"color": (0.66, 0.20, 0.12, 1), "rough": .4},
        "jar_yellow": {"color": (0.85, 0.62, 0.14, 1), "rough": .4},
        "plate":      {"color": (0.94, 0.93, 0.88, 1), "rough": .35},
        "bulb":       {"color": (1.0, 0.82, 0.45, 1), "rough": .3,
                       "emissive": (1.0, 0.72, 0.30)},
        "gas_blue":   {"color": (0.16, 0.30, 0.52, 1), "rough": .55, "metal": .4},
    }
    b = Builder(M)
    # body + panels + counter
    b.box("wood_dark", (0, 0.78, 0), (1.70, 0.78, 0.86))
    for sx in (-0.56, 0.56):
        b.box("paint_green", (sx*1.18, 0.82, 0.437), (0.30, 0.56, 0.02))
    b.box("paint_cream", (0, 1.13, 0.437), (1.70, 0.07, 0.02))
    b.box("wood_light", (0, 1.20, 0), (1.86, 0.06, 0.98))
    b.box("steel", (0, 1.235, 0.475), (1.86, 0.03, 0.03))
    b.plane("sign", (0, 0.82, 0.452), (1.05, 0.40))
    # legs, axle, wheels, handles
    for sx in (-0.72, 0.72):
        b.box("wood_dark", (sx, 0.20, 0.34), (0.08, 0.40, 0.08))
        b.cylinder("wood_dark", (sx, 0.78, -0.62), 0.03, 0.03, 0.55, 8,
                   rot=(math.radians(72), 0, 0))
    b.cylinder("iron_dark", (0, 0.44, -0.12), 0.035, 0.035, 1.96, 10,
               rot=(0, 0, math.pi/2))
    for sx in (-0.95, 0.95):
        b.torus("iron_dark", (sx, 0.44, -0.12), 0.40, 0.035, 24, 8,
                rot=(0, math.pi/2, 0))
        b.cylinder("wood_dark", (sx, 0.44, -0.12), 0.09, 0.09, 0.09, 12,
                   rot=(0, 0, math.pi/2))
        for k in range(6):
            b.cylinder("wood_light", (sx, 0.44, -0.12), 0.022, 0.022, 0.76, 6,
                       rot=(math.radians(30*k), 0, 0))
    b.cylinder("wood_dark", (0, 0.90, -0.88), 0.03, 0.03, 1.44, 8,
               rot=(0, 0, math.pi/2))
    # canopy posts + striped awning + scalloped edge
    for sx in (-0.84, 0.84):
        for sz in (-0.42, 0.42):
            b.cylinder("iron_dark", (sx, 1.70, sz), 0.028, 0.028, 0.96, 8)
    tilt = math.radians(11)
    for i in range(10):
        mat = "awning_red" if i % 2 == 0 else "awning_cream"
        b.box(mat, (-0.90 + 0.20*i, 2.24, 0), (0.20, 0.035, 1.22), rot=(tilt, 0, 0))
        b.sphere(mat, (-0.90 + 0.20*i, 2.135, 0.585), (0.10, 0.055, 0.03), 10, 6)
    # big qedra (foul pot) + lid + handles
    b.cylinder("copper", (-0.50, 1.46, -0.05), 0.27, 0.30, 0.46, 20)
    b.torus("steel", (-0.50, 1.69, -0.05), 0.30, 0.02, 24, 6, rot=(math.pi/2, 0, 0))
    b.sphere("steel", (-0.50, 1.70, -0.05), (0.29, 0.13, 0.29), 18, 8)
    b.sphere("iron_dark", (-0.50, 1.845, -0.05), (0.045,)*3, 10, 7)
    for sx in (-0.83, -0.17):
        b.torus("iron_dark", (sx, 1.52, -0.05), 0.07, 0.016, 14, 6,
                rot=(0, math.pi/2, 0))
    # small pot, taameya pan + balls
    b.cylinder("steel", (0.02, 1.36, -0.22), 0.15, 0.17, 0.26, 16)
    b.sphere("steel", (0.02, 1.49, -0.22), (0.16, 0.07, 0.16), 14, 7)
    b.cylinder("iron_dark", (0.48, 1.28, 0.12), 0.24, 0.26, 0.09, 18)
    b.cylinder("iron_dark", (0.78, 1.30, 0.12), 0.025, 0.025, 0.34, 8,
               rot=(0, 0, math.pi/2))
    for dx, dz in ((-0.12,-0.08),(0,-0.12),(0.12,-0.06),(-0.07,0.06),
                   (0.06,0.05),(0.14,0.10),(-0.14,0.10)):
        b.sphere("taameya", (0.48+dx, 1.345, 0.12+dz), (0.045, 0.032, 0.045), 10, 7)
    # plates, bread, jars, tomatoes crate on counter
    for i in range(4):
        b.cylinder("plate", (0.12, 1.25 + 0.022*i, 0.28), 0.11, 0.13, 0.02, 16)
    for i in range(4):
        b.sphere("bread", (-0.08, 1.26 + 0.035*i, 0.30),
                 (0.13, 0.022, 0.13), 14, 7, rot=(0, 0.4*i, 0))
    for x, mat in ((0.70, "jar_red"), (0.86, "jar_yellow")):
        b.cylinder(mat, (x, 1.33, -0.30), 0.055, 0.055, 0.20, 12)
        b.cylinder("iron_dark", (x, 1.445, -0.30), 0.06, 0.06, 0.03, 12)
    b.box("wood_light", (-0.68, 1.29, 0.30), (0.34, 0.12, 0.26))
    for dx in (-0.10, 0, 0.10):
        for dz in (-0.06, 0.06):
            b.sphere("tomato", (-0.68+dx, 1.375, 0.30+dz), (0.045,)*3, 10, 7)
    # gas cylinder + hanging bulb
    b.cylinder("gas_blue", (0.68, 0.30, 0.30), 0.15, 0.15, 0.52, 16)
    b.sphere("gas_blue", (0.68, 0.56, 0.30), (0.15, 0.08, 0.15), 14, 7)
    b.cylinder("iron_dark", (0.68, 0.66, 0.30), 0.035, 0.035, 0.08, 8)
    b.cylinder("iron_dark", (0, 2.05, 0.30), 0.008, 0.008, 0.22, 6)
    b.sphere("bulb", (0, 1.90, 0.30), (0.045, 0.06, 0.045), 12, 8)
    tex = sign_texture("فول وطعمية", "عربية الحارة", (13, 74, 60),
                       (245, 234, 200), (222, 164, 60))
    return b, [tex]

# ---------- asset 2: old street lamp ----------
def street_lamp():
    M = {
        "cast_iron": {"color": (0.14, 0.24, 0.20, 1), "rough": .62, "metal": .55},
        "iron_dark": {"color": (0.13, 0.13, 0.15, 1), "rough": .6, "metal": .6},
        "rust":      {"color": (0.42, 0.22, 0.11, 1), "rough": 1},
        "glass":     {"color": (1.0, 0.78, 0.42, 0.45), "rough": .15, "metal": 0,
                      "emissive": (0.55, 0.34, 0.10), "double": True,
                      "preview": (0.95, 0.72, 0.35)},
        "bulb":      {"color": (1.0, 0.85, 0.50, 1), "rough": .3,
                      "emissive": (1.0, 0.74, 0.32)},
        "plaque":    {"color": (1, 1, 1, 1), "rough": .7, "texture": 0,
                      "preview": (0.13, 0.30, 0.42)},
        "stone":     {"color": (0.42, 0.40, 0.38, 1), "rough": 1},
    }
    b = Builder(M)
    b.cylinder("stone", (0, 0.06, 0), 0.42, 0.38, 0.12, 8)
    b.cylinder("cast_iron", (0, 0.22, 0), 0.30, 0.20, 0.22, 16)
    b.torus("cast_iron", (0, 0.36, 0), 0.19, 0.035, 20, 8, rot=(math.pi/2, 0, 0))
    b.cylinder("cast_iron", (0, 0.55, 0), 0.17, 0.11, 0.34, 16)
    b.torus("rust", (0, 0.46, 0), 0.145, 0.018, 18, 6, rot=(math.pi/2, 0, 0))
    # tapered pole + collars + ladder bar
    b.cylinder("cast_iron", (0, 1.72, 0), 0.075, 0.048, 2.05, 14)
    for y, r in ((0.78, 0.095), (1.55, 0.082), (2.42, 0.072)):
        b.torus("cast_iron", (0, y, 0), r, 0.028, 18, 8, rot=(math.pi/2, 0, 0))
    b.cylinder("rust", (0, 1.10, 0), 0.066, 0.062, 0.10, 14)
    b.cylinder("iron_dark", (0, 2.28, 0), 0.02, 0.02, 0.72, 8, rot=(0, 0, math.pi/2))
    for sx in (-0.36, 0.36):
        b.sphere("cast_iron", (sx, 2.28, 0), (0.04,)*3, 10, 7)
    # decorative scrolls
    for sx in (-0.20, 0.20):
        b.torus("cast_iron", (sx, 2.52, 0), 0.13, 0.02, 20, 6)
    # plaque with street name
    b.box("iron_dark", (0, 1.95, 0.075), (0.52, 0.20, 0.025))
    b.plane("plaque", (0, 1.95, 0.09), (0.50, 0.185))
    # lantern head: tray, tapered 4-sided glass, frame, cap, finial
    b.cylinder("cast_iron", (0, 2.80, 0), 0.13, 0.24, 0.10, 4, rot=(0, math.pi/4, 0))
    b.cylinder("glass", (0, 3.08, 0), 0.235, 0.175, 0.48, 4,
               rot=(0, math.pi/4, 0), cap=False)
    b.sphere("bulb", (0, 3.08, 0), (0.075, 0.11, 0.075), 14, 10)
    b.cylinder("iron_dark", (0, 2.93, 0), 0.03, 0.045, 0.10, 10)
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.box("cast_iron", (0.148*sx, 3.08, 0.148*sz), (0.035, 0.52, 0.035),
                  rot=(math.radians(-7*sz), 0, math.radians(7*sx)))
    b.cylinder("cast_iron", (0, 3.36, 0), 0.27, 0.20, 0.09, 4, rot=(0, math.pi/4, 0))
    b.cylinder("cast_iron", (0, 3.52, 0), 0.30, 0.03, 0.26, 4, rot=(0, math.pi/4, 0))
    b.cylinder("rust", (0, 3.42, 0), 0.245, 0.21, 0.035, 4, rot=(0, math.pi/4, 0))
    b.sphere("cast_iron", (0, 3.70, 0), (0.05,)*3, 12, 8)
    b.cylinder("cast_iron", (0, 3.80, 0), 0.012, 0.0, 0.14, 8)
    tex = sign_texture("حارة النور", "", (24, 52, 78), (245, 240, 220),
                       (222, 164, 60))
    return b, [tex]

def main():
    report = {}
    for name, fn, yaw in (("foul-cart", foul_cart, -32),
                          ("street-lamp", street_lamp, -28)):
        builder, images = fn()
        path = write_glb(builder, name, images)
        preview(builder, Path(__file__).resolve().parent / f"{name}-preview.png", yaw_deg=yaw)
        lo, hi = builder.bbox()
        report[name] = {
            "file": path.name, "bytes": path.stat().st_size,
            "triangles": builder.tri_count(),
            "dimensions_m": [round(hi[i]-lo[i], 3) for i in range(3)],
            "bbox_min": [round(v, 3) for v in lo],
            "bbox_max": [round(v, 3) for v in hi],
        }
        print(name, json.dumps(report[name], ensure_ascii=False))
    (Path(__file__).resolve().parent / "assets-report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

if __name__ == "__main__":
    main()
