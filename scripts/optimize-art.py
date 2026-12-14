"""Prepare small web copies of the supplied art; keep originals in source-art.

Optional asset-build step: python scripts/optimize-art.py (requires Pillow).
SVG wrappers retain their original coordinate system, independent of PNG size.
"""
import base64
import io
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
originals = root / 'source-art' / 'user-drawn'
output = root / 'assets' / 'user-drawn'
output.mkdir(parents=True, exist_ok=True)
before = after = 0
for name in ('buyer', 'life', 'seller-neutral', 'seller-happy', 'coin'):
    source = originals / f'{name}.png'
    before += source.stat().st_size
    with Image.open(source) as image:
        image = image.convert('RGBA')
        limit = 192 if name == 'coin' else 512
        image.thumbnail((limit, limit), Image.Resampling.LANCZOS)
        target = output / source.name
        image.save(target, optimize=True, compress_level=9)
        after += target.stat().st_size
        print(f'{target.name}: {image.width}x{image.height}; {target.stat().st_size:,} bytes')

# The browser icon gets its own small raster, not the full scene illustration.
with Image.open(originals / 'buyer.png') as source:
    icon = source.convert('RGBA')
    icon.thumbnail((64, 64), Image.Resampling.LANCZOS)
    data = io.BytesIO()
    icon.save(data, format='PNG', optimize=True)
    encoded = base64.b64encode(data.getvalue()).decode('ascii')
    (root / 'favicon.svg').write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
        f'<image width="64" height="64" href="data:image/png;base64,{encoded}"/>'
        '</svg>', encoding='utf-8')
print(f'Total sprites: {before:,} -> {after:,} bytes ({100 * (1-after/before):.1f}% smaller)')
