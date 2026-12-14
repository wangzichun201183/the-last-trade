"""Build web-only handwriting subsets from the upstream Regular/Medium TTFs.

Usage: python scripts/subset-fonts.py <directory-containing-upstream-fonts>
Requires fonttools and brotli. Re-run after adding new Chinese copy.
Upstream: https://github.com/lxgw/LxgwWenKai
"""
from pathlib import Path
import html
import sys
from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1])
dest = root / 'fonts'
dest.mkdir(exist_ok=True)
text = ''.join(html.unescape(p.read_text(encoding='utf-8'))
               for p in root.iterdir()
               if p.suffix in ('.html', '.js', '.css'))
chars = {ord(c) for c in text if not c.isspace()} | set(range(32, 127))

for upstream, weight in [('Regular', 'regular'), ('Medium', 'medium')]:
    font = TTFont(source / f'LXGWWenKai-{upstream}.ttf')
    missing = chars - set(font.getBestCmap())
    if missing:
        raise ValueError('Missing glyphs: ' + ''.join(chr(c) for c in sorted(missing)))
    options = subset.Options()
    options.flavor = 'woff2'
    options.name_IDs = ['*']
    options.name_languages = ['*']
    options.name_legacy = True
    sub = subset.Subsetter(options=options)
    sub.populate(unicodes=chars)
    sub.subset(font)
    # Give the modified subset its own family name; retain upstream copyright/license.
    names = {1: 'Last Trade Hand', 2: upstream,
             3: f'LastTradeHand-{upstream}-WebSubset',
             4: f'Last Trade Hand {upstream}', 6: f'LastTradeHand-{upstream}',
             16: 'Last Trade Hand', 17: upstream}
    for record in font['name'].names:
        if record.nameID in names:
            record.string = names[record.nameID].encode(record.getEncoding())
    font.flavor = 'woff2'
    target = dest / f'last-trade-hand-{weight}.woff2'
    font.save(target)
    print(f'{target.name}: {target.stat().st_size:,} bytes; {len(chars)} characters covered')
(dest / 'OFL.txt').write_text((source / 'OFL.txt').read_text(encoding='utf-8'), encoding='utf-8')
