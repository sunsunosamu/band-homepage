"""Write an AVIF next to every site photo (img/*.jpg) and report how close it stays to the JPEG.

The pages serve the AVIF through <picture> and keep the JPEG as the fallback. Re-run after adding or replacing a photo.

usage: python make_avif.py [quality]    (default 60; needs Pillow with AVIF support)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

IMG = Path(__file__).resolve().parent.parent / 'img'
MIN_PSNR = 36.0   # dB against the JPEG; below this the AVIF is visibly different and is not written
# kit CSS that needs a bare <img> child: guitars.jpg is in the picture-develops moment, and the nav cards
# (guitars, hero-mic, drums) use `.panel > .frame__img`; drums.jpg still gets an AVIF for the recruit hero
SKIP = {'guitars.jpg', 'hero-mic.jpg'}


def psnr(a, b):
    mse = np.mean((np.asarray(a, dtype=np.float64) - np.asarray(b, dtype=np.float64)) ** 2)
    return float('inf') if mse == 0 else 10 * np.log10(255 ** 2 / mse)


def main(quality: int = 60):
    photos = sorted(p for p in IMG.glob('*.jpg') if p.name not in SKIP)
    assert photos, f'no photos in {IMG}'
    for jpg in photos:
        src = Image.open(jpg).convert('RGB')
        avif = jpg.with_suffix('.avif')
        src.save(avif, quality=quality, speed=4)
        score = psnr(src, Image.open(avif).convert('RGB'))
        if score < MIN_PSNR:
            avif.unlink()
            print(f'{jpg.name}: skipped, PSNR {score:.1f} dB < {MIN_PSNR}')
            continue
        print(f'{jpg.name}: {jpg.stat().st_size // 1024} KB -> {avif.stat().st_size // 1024} KB avif, PSNR {score:.1f} dB')


if __name__ == '__main__':
    main(*map(int, sys.argv[1:2]))
