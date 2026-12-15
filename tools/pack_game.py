#!/usr/bin/env python3
"""Pack www/game.src.js -> www/game.js.gz.b64 (loader in www/game.js)."""
import gzip, base64, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
src = (root / 'www/game.src.js').read_bytes()
(root / 'www/game.js.gz.b64').write_text(base64.encodebytes(gzip.compress(src, 9)).decode())
print('packed', len(src), '->', (root / 'www/game.js.gz.b64').stat().st_size)
