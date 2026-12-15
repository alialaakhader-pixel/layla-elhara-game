#!/usr/bin/env python3
"""Downscale/compress the heaviest textures for mobile (v71).
Idempotent: already-small files stay roughly the same size."""
from PIL import Image
import os
ROOT = os.path.join(os.path.dirname(__file__), '..', 'www')
JOBS = [
    ('room/material_baseColor.jpeg', 1024, 78),
    ('room/material_emissive.jpeg', 512, 75),
    ('mhouse/textures/PrincipledMaterial_baseColor.jpeg', 768, 78),
    ('mhouse/textures/PrincipledMaterial_metallicRoughness.png', 512, None),
    ('kiosk/textures/Metal_rouge_baseColor.png', 512, None),
    ('dumpster/textures/pKovas.001_baseColor.png', 512, None),
]
for rel, maxdim, q in JOBS:
    p = os.path.join(ROOT, rel)
    if not os.path.exists(p):
        continue
    before = os.path.getsize(p)
    im = Image.open(p)
    if max(im.size) > maxdim:
        im.thumbnail((maxdim, maxdim), Image.LANCZOS)
    if p.endswith(('.jpg', '.jpeg')):
        im.convert('RGB').save(p, 'JPEG', quality=q, optimize=True, progressive=True)
    else:
        im.save(p, 'PNG', optimize=True)
    print(rel, before // 1024, 'KB ->', os.path.getsize(p) // 1024, 'KB')
for rel in ['icon-512.png', 'maskable-512.png', 'apple-touch-icon.png', 'icon-192.png']:
    p = os.path.join(ROOT, rel)
    if not os.path.exists(p):
        continue
    before = os.path.getsize(p)
    Image.open(p).convert('RGB').quantize(colors=256, method=Image.MEDIANCUT).save(p, 'PNG', optimize=True)
    print(rel, before // 1024, 'KB ->', os.path.getsize(p) // 1024, 'KB')
