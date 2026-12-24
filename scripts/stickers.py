"""Rebuild public/s/*.webp from the finished sticker PNGs: trim the clear edge, fit 760 px."""
import sys
from pathlib import Path
from PIL import Image
store = Path.home() / '.ship/designs/grubonia'
final, cooks, looks = store / 'stickers-20261221T230000/r1', store / 'stickers-20261224T090000/r1', store / 'looks-20261221T223000'
renamed = {'dish-tamales': 'sticker-hz-dish'}
for n in 'dish-tamales cook-linda dish-gyros dish-curry dish-pupusas dish-ramen cook-ellen cook-nora cook-russ cook-ben bike pot thermometer certificate coin-purse flyer grocery-bag clock'.split():
    f = next(looks.rglob(renamed[n] + '.png')) if n in renamed else (cooks if n.startswith('cook-') else final) / ((n if n.startswith(('dish-', 'cook-')) else 'prop-' + n) + '.png')
    a = Image.open(f).convert('RGBA')
    a = a.crop(a.getchannel('A').point(lambda v: 255 if v > 18 else 0).getbbox())
    a.thumbnail((760, 760))
    a.save(Path(__file__).parent.parent / 'public/s' / (n + '.webp'), quality=86)
    print(n, a.size)
