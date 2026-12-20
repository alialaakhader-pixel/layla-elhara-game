#!/usr/bin/env python3
"""Fetch Poly Haven CC0 PBR maps (1k) for the surfaces Layla uses, then
downscale to the sizes the tablet build streams:
  diff 512 (sRGB), nor 512 (linear), rough 256 (linear), ao 256 (linear)
Output: www/tex2/<slug>_<map>.jpg
"""
import json, os, subprocess, sys, io
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', 'www', 'tex2')
os.makedirs(OUT, exist_ok=True)
SLUGS = [
    # already used by the game (walls / floors / wood / metal / dirt)
    'painted_plaster_wall', 'worn_plaster_wall', 'yellow_plaster', 'red_plaster_weathered',
    'plastered_wall_02', 'concrete_wall_006', 'preconcrete_wall_001', 'rough_plaster_brick',
    'red_bricks_02', 'cobblestone_floor_08', 'stone_floor', 'rusty_metal', 'wood_planks', 'dirt',
    # adopted from the ChatGPT drop (alley.js ASSETS) for cloth / mosque floor / shutters / pavers
    'denim_fabric', 'marble_tiles', 'rusted_shutter', 'marble_mosaic_tiles',
    'interlocking_concrete_pavers', 'red_brick_03', 'damaged_plaster', 'concrete_block_wall',
    'rough_pine_door',
]
SIZES = {'diff': (512, 84), 'nor': (512, 84), 'rough': (256, 80), 'ao': (256, 80)}
API = 'https://api.polyhaven.com/files/{}'

def get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        return True
    r = subprocess.run(['curl', '-sfL', '--max-time', '120', url, '-o', path])
    return r.returncode == 0 and os.path.exists(path) and os.path.getsize(path) > 1000

def main():
    tmp = '/tmp/ph_raw'
    os.makedirs(tmp, exist_ok=True)
    ok, bad = [], []
    for slug in SLUGS:
        try:
            j = json.loads(subprocess.check_output(['curl', '-sfL', '--max-time', '60', API.format(slug)]))
        except Exception as e:
            bad.append((slug, 'api')); continue
        for key, src in (('diff', 'Diffuse'), ('nor', 'nor_gl'), ('rough', 'Rough'), ('ao', 'AO')):
            try:
                url = j[src]['1k']['jpg']['url']
            except KeyError:
                bad.append((slug, src)); continue
            raw = os.path.join(tmp, f'{slug}_{src}.jpg')
            if not get(url, raw):
                bad.append((slug, src)); continue
            size, q = SIZES[key]
            im = Image.open(raw).convert('RGB')
            if im.size != (size, size):
                im = im.resize((size, size), Image.LANCZOS)
            out = os.path.join(OUT, f'{slug}_{key}.jpg')
            im.save(out, 'JPEG', quality=q, optimize=True, progressive=True)
            ok.append(out)
    total = sum(os.path.getsize(f) for f in ok)
    print(f'wrote {len(ok)} files, {total/1048576:.2f} MB, failures {bad}')

main()
