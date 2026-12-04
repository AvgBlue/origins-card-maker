"""
Turn any image into a frame finish for the card maker.

A finish is one grey frame per card shape, which the editor recolours with the chosen frame colour
(see tintFrame in scripts/render.js). This takes the Plain grey frames as the base, keeps their
shape, transparency and shading, and darkens them where the image is dark, so the image's light and
dark parts become lighter and darker shades of the frame colour. The outline is left as it is.

Usage (from this project folder):
    .venv/bin/python tools/make_finish.py <image> <name> [--scale 0.8] [--amount 0.45]

    <image>    any picture; its colours are dropped, only light and dark are used
    <name>     the finish's id, e.g. "scales" -> frames/rendered/<shape>_scales_grey.png
    --scale    size of the image on the card (1 = the image's own pixels on the 1495 x 2000 frame);
               it is repeated, mirrored at the seams, to cover the card
    --amount   how dark the image's darkest parts make the frame (0 = no effect, 1 = black)

Then add the name to FRAME_FINISHES (and FINISH_STRENGTH) in scripts/render.js.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

RENDERED = Path(__file__).resolve().parent.parent / "res" / "game" / "frames" / "rendered"
SHAPES = ("unit_", "spell_", "unit_full_", "spell_full_")


def pattern(src, size, scale):
    """The image in grey (0 = dark, 1 = light), repeated and mirrored to cover `size`."""
    grey = Image.open(src).convert("RGBA")
    flat = Image.new("RGBA", grey.size, (255, 255, 255, 255))  # transparent parts count as light
    flat.alpha_composite(grey)
    tile = ImageOps.grayscale(flat)
    tile = tile.resize((max(1, round(tile.width * scale)), max(1, round(tile.height * scale))), Image.LANCZOS)
    # 2 x 2 block of the tile and its mirror images, so neighbouring copies meet without a seam
    block = Image.new("L", (tile.width * 2, tile.height * 2))
    block.paste(tile, (0, 0))
    block.paste(ImageOps.mirror(tile), (tile.width, 0))
    block.paste(ImageOps.flip(tile), (0, tile.height))
    block.paste(ImageOps.flip(ImageOps.mirror(tile)), (tile.width, tile.height))
    out = Image.new("L", size)
    for y in range(0, size[1], block.height):
        for x in range(0, size[0], block.width):
            out.paste(block, (x, y))
    return np.asarray(out, dtype=np.float32) / 255


def make(src, name, scale, amount):
    for shape in SHAPES:
        base = Image.open(RENDERED / f"{shape}plain_grey.png").convert("RGBA")
        stroke = np.asarray(Image.open(RENDERED / f"{shape}stroke.png").getchannel("A"), dtype=np.float32) / 255
        rgba = np.asarray(base, dtype=np.float32)
        pat = pattern(src, base.size, scale)
        # darken the frame where the image is dark; the outline keeps its own grey
        shade = 1 - amount * (1 - pat) * (1 - stroke)
        rgba[..., :3] *= shade[..., None]
        out = RENDERED / f"{shape}{name}_grey.png"
        Image.fromarray(rgba.clip(0, 255).astype(np.uint8), "RGBA").save(out)
        print("wrote", out.relative_to(RENDERED.parents[3]))


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("image")
    ap.add_argument("name")
    ap.add_argument("--scale", type=float, default=0.8)
    ap.add_argument("--amount", type=float, default=0.45)
    a = ap.parse_args()
    make(a.image, a.name, a.scale, a.amount)
