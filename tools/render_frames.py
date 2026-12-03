"""
Render Origins TCG card borders to flat 2D PNG layers.

In game, the border is a quad drawn with the shader "Koin Games/Cards/Card_FrameArt_FX":
  - _FrameBase      : mask texture. R = card shape, G = border ring + bottom plate,
                      B = G grown by a few pixels (B - G = thin outer stroke)
  - _FrameReColor   : FrameGradient, 256x16 colour ramps (8 schemes x 2 rows)
  - _Frame_Value_Opacity_Stroke_Value_Opacity : ramp positions for stroke and frame
  - _Spec_Height_Width_Power_Rotation : the moving specular highlight band
  - _FrameOverlay_FoilAlpha + _FrameOverlay_Opacity : line pattern overlay
  - _FoilTex + _FoilRGB_* + _FOIL_BLEND_MODE : the iridescent foil (Legendary)
The game moves the highlight and foil with the card's tilt; here they are frozen
at the card's resting pose so they can be stacked as still image layers.

Usage:
    .venv/bin/python tools/render_frames.py [path/to/Origins TCG]
Output: res/game/frames/rendered/<type>_[full_]<finish>_<scheme>.png, <type>_[full_]artmask.png,
        <type>_[full_]shape.png and <type>_[full_]stroke.png (the outer outline only)
"""
import math
import sys
from pathlib import Path

import numpy as np
import UnityPy
from PIL import Image

DEFAULT_INSTALL = Path.home() / "Library/Application Support/Steam/steamapps/common/Origins TCG"
OUT = Path(__file__).resolve().parent.parent / "res" / "game" / "frames" / "rendered"

SPEC_STRENGTH = 0.55  # how bright the frozen highlight band is (the only hand-tuned value)

SCHEMES = ["gold", "purple", "silver", "blue", "green", "red", "brightgold", "grey"]

# type -> finish -> material copied from the game
MATERIALS = {
    "unit": {
        "plain": "CardFrame_Minion_NT",
        "pattern": "CardFrame_Minion_NT_Pattern_A",
        "foil": "CardFrame_Minion_NT_Legendary",
    },
    "spell": {
        "plain": "CardFrame_Spell_NT",
        "pattern": "CardFrame_Spell_NT_Pattern_A",
        "foil": "CardFrame_Spell_NT_Legendary",
    },
}
MASKS = {"unit": "Frame_Minion_Base_Mask", "spell": "Frame_Spell_Base_Mask"}

# Full art: the game's higher frame tiers (CF00000_*_T05/T06, T09-T13, T50-T53, T200) use
# "low profile" masks with no side/top border, so the art runs to the card edge and only
# the bottom stat plate is left. Pattern has no game material on this mask, so it reuses
# the low-profile plain material with the NT pattern overlay.
MATERIALS_FULL = {
    "unit": {
        "plain": "CardFrame_Minion_CT_LowProfile_B",
        "pattern": ("CardFrame_Minion_CT_LowProfile_B", "CardFrame_Minion_NT_Pattern_A"),
        "foil": "CardFrame_Minion_CT_LowProfile_C",
    },
    "spell": {
        "plain": "CardFrame_Spell_CT_LowProfile_A",
        "pattern": ("CardFrame_Spell_CT_LowProfile_A", "CardFrame_Spell_NT_Pattern_A"),
        "foil": "CardFrame_Spell_CT_Enhanced",
    },
}
MASKS_FULL = {"unit": "Frame_Minion_LowProfile", "spell": "Frame_Spell_LowProfile_Mask"}
SETS = [("", MATERIALS, MASKS), ("full_", MATERIALS_FULL, MASKS_FULL)]


def mat_names(m):
    return m if isinstance(m, tuple) else (m,)

install = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_INSTALL
bundles = [b for b in install.rglob("*.bundle") if b.name.startswith(("cardframeskinparts", "generated_pack"))]


def collect():
    want_mat = {n for _, mats, _ in SETS for fin in mats.values() for m in fin.values() for n in mat_names(m)}
    textures, materials = {}, {}
    for b in bundles:
        env = UnityPy.load(str(b))
        for o in env.objects:
            if o.type.name == "Texture2D":
                try:
                    name = o.peek_name()
                except Exception:
                    continue
                if name not in textures:
                    textures[name] = o
            elif o.type.name == "Material":
                d = o.read()
                if d.m_Name in want_mat:
                    sp = d.m_SavedProperties
                    tex = {}
                    for k, te in sp.m_TexEnvs:
                        try:
                            tex[k] = te.m_Texture.read().m_Name if te.m_Texture.m_PathID else None
                        except Exception:
                            tex[k] = None  # stored in another bundle; resolved by name below
                    materials[d.m_Name] = {
                        "c": {k: (v.r, v.g, v.b, v.a) for k, v in sp.m_Colors},
                        "f": dict(sp.m_Floats),
                        "t": tex,
                    }
    missing = want_mat - materials.keys()
    if missing:
        sys.exit(f"Missing materials: {missing}")

    def img(name):
        return np.asarray(textures[name].read().image.convert("RGBA"), dtype=np.float32) / 255

    return img, materials


def resize(a, size, box=None):
    """Resize a float HxWxC (or HxW) array to size=(w, h), optionally from a sub-box."""
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    return np.asarray(im.resize(size, Image.LANCZOS, box=box), dtype=np.float32) / 255


# The frame quad (mesh CardFrame_T1) spans x -0.7473..0.7473, y -1..1 card units and samples
# u 0.12634..0.87354, v 0..1 of the mask. We render it at 1000 px per card unit so every
# other part (gem, stats, text) can be placed with the game's own coordinates.
PX_PER_UNIT = 1000
QUAD_HALF_W = 0.747298
QUAD_U = (0.126342773, 0.873535156)
CANVAS = (round(QUAD_HALF_W * 2 * PX_PER_UNIT), 2 * PX_PER_UNIT)  # 1495 x 2000


def spec_band(w, h, height, width, power, rotation):
    """Frozen highlight band in card UV space (v points up, as in Unity)."""
    u = (np.arange(w) + 0.5) / w - 0.5
    v = 0.5 - (np.arange(h) + 0.5) / h
    uu, vv = np.meshgrid(u, v)
    t = math.radians(rotation)
    d = uu * math.sin(t) + vv * math.cos(t) - height * 0.25
    band = np.clip(1 - np.abs(d) / max(width * 0.25, 1e-3), 0, 1)
    return band ** max(power, 0.01)


def render():
    img, materials = collect()
    OUT.mkdir(parents=True, exist_ok=True)
    for prefix, mats, masks in SETS:
        render_set(img, materials, prefix, mats, masks)


def render_set(img, materials, prefix, mats, masks):
    gradient = img("FrameGradient")[..., :3]  # 16 x 256 x 3
    for ftype, finishes in mats.items():
        mask = img(masks[ftype])
        tw = mask.shape[1]
        box = (QUAD_U[0] * tw, 0, QUAD_U[1] * tw, mask.shape[0])
        r, g, b = (resize(mask[..., i], CANVAS, box) for i in range(3))
        h, w = r.shape

        white = np.full((h, w, 3), 255, np.uint8)
        # stroke = the thin outer outline (B - G), outside the border itself; the card maker keeps it
        # a see-through neutral grey instead of recolouring it with a custom frame colour
        for name, m_ in (("artmask", np.clip(r - b, 0, 1)), ("shape", r), ("stroke", np.clip(b - g, 0, 1))):
            Image.fromarray(np.dstack([white, (m_ * 255).astype(np.uint8)])).save(OUT / f"{ftype}_{prefix}{name}.png")

        for finish, mat_ref in finishes.items():
            mat_name, *pattern_from = mat_names(mat_ref)
            m = materials[mat_name]
            if pattern_from:  # borrow the pattern overlay from another material
                pm = materials[pattern_from[0]]
                m = {"c": m["c"], "f": {**m["f"], "_FrameOverlay_Opacity": pm["f"]["_FrameOverlay_Opacity"]},
                     "t": {**m["t"], "_FrameOverlay_FoilAlpha": pm["t"]["_FrameOverlay_FoilAlpha"]}}
            stroke_u, stroke_a, frame_u, frame_a = m["c"]["_Frame_Value_Opacity_Stroke_Value_Opacity"]
            s_h, s_w, s_p, s_r = m["c"]["_Spec_Height_Width_Power_Rotation"]
            stroke_mask = np.clip(b - g, 0, 1) * stroke_a
            frame_mask = g * frame_a
            spec = spec_band(w, h, s_h, s_w, s_p, s_r)[..., None]

            overlay = None
            ov_name = m["t"].get("_FrameOverlay_FoilAlpha")
            if m["f"].get("_FrameOverlay_Opacity", 0) > 0 and ov_name:
                overlay = resize(img(ov_name)[..., 0], (w, h))[..., None] * m["f"]["_FrameOverlay_Opacity"]

            foil = None
            if m["f"].get("_Foil_Setting", 0) >= 1 and m["t"].get("_FoilTex"):
                ft = img(m["t"]["_FoilTex"])[..., :3]
                scale = m["c"]["_FoilUVScale_X_Y_Z_Global"][3] or 1  # global UV scale
                tiles = max(1, round(scale))
                ft = np.tile(ft, (tiles * 2, tiles, 1))  # card is taller than wide
                foil = resize(ft, (w, h))
                foil_alpha = m["f"].get("_FoilRGB_Global_Alpha", 1)
                foil_gain = m["f"].get("_FoilRGB_Brightness_Factor", 1)
                foil_multiply = m["f"].get("_FOIL_BLEND_MODE", 0) == 1

            for i, scheme in enumerate(SCHEMES):
                ramp = gradient[i * 2]

                def col(u):
                    return ramp[min(255, max(0, round(u * 255)))]

                frame = np.broadcast_to(col(frame_u), (h, w, 3)).copy()
                if overlay is not None:
                    # Low-profile materials already use the brightest ramp color.
                    # Use darker contour lines there so the pattern remains visible.
                    pattern_u = frame_u - 0.65 if frame_u >= 0.95 else min(1, frame_u + 0.65)
                    frame = frame * (1 - overlay) + col(pattern_u) * overlay
                if foil is not None:
                    tinted = np.clip(frame * foil * foil_gain, 0, 1) if foil_multiply else np.clip(frame + foil * foil_gain * 0.25, 0, 1)
                    frame = frame * (1 - foil_alpha) + tinted * foil_alpha
                frame = frame + (1 - frame) * spec * SPEC_STRENGTH  # screen-style highlight

                stroke = np.broadcast_to(col(stroke_u), (h, w, 3))
                rgb = stroke * stroke_mask[..., None] * (1 - frame_mask[..., None]) + frame * frame_mask[..., None]
                alpha = np.clip(stroke_mask + frame_mask, 0, 1)
                rgb = np.where(alpha[..., None] > 0, rgb / np.maximum(alpha[..., None], 1e-6), 0)
                out = np.dstack([np.clip(rgb, 0, 1), alpha])
                Image.fromarray((out * 255).astype(np.uint8)).save(OUT / f"{ftype}_{prefix}{finish}_{scheme}.png")
            print(prefix + ftype, finish, mat_name, "spec", (round(s_h, 2), round(s_w, 2), round(s_p, 2), round(s_r, 1)),
                  "overlay", ov_name if overlay is not None else None, "foil", foil is not None)


def make_thumbs(width=220):
    """Small previews of each frame on the card's dark base, for the frame picker."""
    thumbs = OUT.parent / "thumbs"
    thumbs.mkdir(exist_ok=True)
    for prefix, mats, _ in SETS:
        for ftype in mats:
            shape = Image.open(OUT / f"{ftype}_{prefix}shape.png").getchannel("A")
            base = Image.new("RGBA", shape.size, (37, 15, 57, 255))
            base.putalpha(shape)
            size = (width, round(width * shape.height / shape.width))
            for finish in mats[ftype]:
                for scheme in SCHEMES:
                    im = base.copy()
                    im.alpha_composite(Image.open(OUT / f"{ftype}_{prefix}{finish}_{scheme}.png").convert("RGBA"))
                    im.resize(size, Image.LANCZOS).save(thumbs / f"{ftype}_{prefix}{finish}_{scheme}.webp", quality=85)
    print("thumbs ->", thumbs)


if __name__ == "__main__":
    render()
    make_thumbs()
