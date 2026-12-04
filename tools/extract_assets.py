"""
Extract card-maker assets from a local Origins TCG (Koin Games) Steam install.

Usage (from this project folder):
    python3 -m venv .venv && .venv/bin/pip install UnityPy
    .venv/bin/python tools/extract_assets.py [path/to/Origins TCG]
    .venv/bin/python tools/extract_assets.py --art-masks    (only the art layout masks)

Only what is needed to render the cards people make is extracted (no game card art except the
starting image):
    frames/   art layout masks + the edition badge (the border itself: tools/render_frames.py)
    core/     mana gem, power / health icons, separator, Good / Evil tags
    icons/    rarity symbols
    fonts/    the name fonts loaded by css/fonts.css
    textsprites/ inline rules-text icons (<sprite name=...>) + index.json with their metrics
    cards/    C00118_V00000_bg.webp only: Dracula's base image, the art a new card starts with

All extracted files are (c) Koin Games. They are for personal fan use.
"""
import json
import os
import re
import struct
import sys
from pathlib import Path

import texture2ddecoder
import UnityPy
from PIL import Image, ImageChops

DEFAULT_INSTALL = Path.home() / "Library/Application Support/Steam/steamapps/common/Origins TCG"
OUT = Path(__file__).resolve().parent.parent / "res" / "game"
ART_SIZE = 1024  # art layers are 2048px in game; 1024 is plenty for a 1000px card

args = [a for a in sys.argv[1:] if not a.startswith("--")]
install = Path(args[0]) if args else DEFAULT_INSTALL
data_dir = next(install.rglob("Resources/Data"), None) or next(install.rglob("*_Data"), None)
if not data_dir:
    sys.exit(f"Could not find the Unity Data folder under {install}")
bundles = list((data_dir / "StreamingAssets").rglob("*.bundle"))


def bundle(prefix):
    return [b for b in bundles if b.name.startswith(prefix)]


def mkdir(*parts):
    p = OUT.joinpath(*parts)
    p.mkdir(parents=True, exist_ok=True)
    return p


def objects(paths, types):
    for p in paths:
        env = UnityPy.load(str(p))
        for o in env.objects:
            if o.type.name in types:
                try:
                    yield env, o, o.read()
                except Exception:
                    pass


# ---------- frames ----------
def extract_frames():
    """The edition badge sprite and the art masks (the border is rendered by tools/render_frames.py)."""
    out = mkdir("frames")
    for _, o, d in objects(bundle("cardframeskinparts"), ("Sprite",)):
        if d.m_Name == "Edition_Badge":
            d.image.save(out / f"{d.m_Name}.png")
    extract_art_masks()


def extract_art_masks():
    """The art shader's _FrameArray mask of the bordered base cards, in the art layer's UV space
    (the square art quad). R = art window, G = everything above the panel line (frame break), B = info panel.
      Art form (inspect): art = R
      Info form (hand):   art = R minus B, the panel (chamfered top corners) drawn over the rest
    Legendary cards (MC / SC) have their own, slightly larger masks (FrameMask_*_Legendary).
    Full-art (borderless) cards use FrameMask_*_LowProfile, whose R ends at the bottom plate.
    The card maker's other styles get <type>_<layout>, e.g. unit_ghost, spell_noframe.
    Every mask is saved as five views:
      inspect = R, info = R - B, break = G, panel = B (the info panel shape, drawn over the art on
      full-art layouts), infobreak = G - B (frame break on the Info form, never over the panel)"""
    out = mkdir("frames")
    wanted = {
        "FrameMask_Minion": "unit", "FrameMask_Spell": "spell",
        "FrameMask_Minion_Legendary": "unit_legendary", "FrameMask_Spell_Legendary": "spell_legendary",
        # borderless (full art) cards: R stops at the bottom plate, which stays dark
        "FrameMask_Minion_LowProfile": "unit_full", "FrameMask_Spell_LowProfile": "spell_full",
    }
    # the other styles' art layouts; the game has no FrameMask_Spell_Alt
    for suffix in ("Ghost", "NoFrame", "Alt"):
        for game, kind in (("Minion", "unit"), ("Spell", "spell")):
            if (game, suffix) != ("Spell", "Alt"):
                wanted[f"FrameMask_{game}_{suffix}"] = f"{kind}_{suffix.lower()}"
    for pre in ("generated_pack", "cardskinparts"):
        if not wanted:
            break
        for _, o, d in objects(bundle(pre), ("Texture2D",)):
            if d.m_Name in wanted:
                kind = wanted.pop(d.m_Name)
                r, g, b = d.image.convert("RGB").split()
                a = Image.new("L", r.size, 255)
                # break = G: where the character layers may show past the window (frame break)
                views = (("inspect", r), ("info", ImageChops.subtract(r, b)), ("break", g),
                         ("panel", b), ("infobreak", ImageChops.subtract(g, b)))
                for view, ch in views:
                    Image.merge("RGBA", (a, a, a, ch)).save(out / f"{kind}_{view}_artmask.png")
            if not wanted:
                break
    print("art masks missing:", list(wanted) or "none")


# ---------- core card parts (mana gem, stat icons, separator, alignment tags) ----------
CORE_SPRITES = {
    "CardIcon_Mana", "CardIcon_Mana_Legendary", "CardIcon_Power", "CardIcon_Health",
    "CardInfo_Separator", "CardIcon_Good_Minion", "CardIcon_Evil_Minion", "CardIcon_GoodEvil_Minion",
}


def extract_core():
    out = mkdir("core")
    for _, o, d in objects(bundle("coreskinparts"), ("Sprite",)):
        if d.m_Name in CORE_SPRITES:
            d.image.save(out / f"{d.m_Name}.png")
    print("core sprites:", len(list(out.iterdir())))


# ---------- fonts ----------
# only the fonts css/fonts.css loads (the name font choices, and Oswald Bold for the slab grade)
FONTS_USED = {"Alphakind", "HyperwaveTwo", "Philly_Sans", "TitilliumWeb-Black", "Helvetica-Condensed-Black", "Oswald-Bold"}


def extract_fonts():
    fonts = mkdir("fonts")
    files = [data_dir / n for n in ("resources.assets", "sharedassets0.assets", "sharedassets2.assets")]
    files += bundle("coreskinparts")  # Font_Oswald-Bold (the slab's TMP-Grade)
    for _, o, d in objects(files, ("Font",)):
        raw = bytes(d.m_FontData or b"")
        name = d.m_Name.replace("Font_", "")
        if raw and name in FONTS_USED:
            ext = "otf" if raw[:4] == b"OTTO" else "ttf"
            (fonts / f"{name}.{ext}").write_bytes(raw)
    print("fonts:", [f.name for f in fonts.iterdir()])


def extract_rarity_icons():
    """Rarity symbols printed on the inspect view's bottom border (prefab SPR_Rarity): a diamond
    with C / R / E / L. White in the files; the card tints them."""
    icons = mkdir("icons")
    for _, o, d in objects(bundle("cardicon_pack"), ("Sprite",)):
        m = re.match(r"^CardRarity_(\w+)_Icon$", d.m_Name)
        if m:
            d.image.save(icons / f"rarity_{m[1].lower()}.png")
            print("rarity icon", m[1])


# ---------- inline text icons (TextMeshPro sprite assets used in rules text) ----------
# CardTextSprites holds <sprite name=power|health|mana>; KeywordGlyphSprites the keyword icons.
# resources.assets has no type trees, so the TMP_SpriteAsset (v1.1.0) is read by hand.
TEXT_SPRITE_ASSETS = ("CardTextSprites", "KeywordGlyphSprites")
# Font_Body_Montserrat_Regular (the rules text font): ascent line / point size. A sprite asset
# with no face info of its own is scaled so its glyph height matches the primary font's ascent.
BODY_ASCENT, BODY_POINT = 123.904, 128.0


class Reader:
    def __init__(self, raw, pos=0):
        self.raw, self.pos = raw, pos

    def u32(self):
        v = int.from_bytes(self.raw[self.pos: self.pos + 4], "little")
        self.pos += 4
        return v

    def i32(self):
        v = self.u32()
        return v - (1 << 32) if v >= 1 << 31 else v

    def f32(self):
        v = struct.unpack_from("<f", self.raw, self.pos)[0]
        self.pos += 4
        return v

    def string(self):
        n = self.u32()
        s = self.raw[self.pos: self.pos + n].decode("utf-8")
        self.pos += (n + 3) & ~3
        return s


def parse_sprite_asset(raw):
    r = Reader(raw, 12 + 4 + 12)  # GameObject PPtr, m_Enabled, m_Script PPtr
    r.string()  # m_Name
    r.string()  # m_Version
    r.i32(), r.string(), r.string()  # m_FaceInfo: index, family, style
    point_size, scale = r.f32(), r.f32()
    r.pos += 4 * 17  # rest of m_FaceInfo
    r.pos += 20  # spriteSheet + material PPtrs / hash codes
    chars = []
    for _ in range(r.u32()):
        r.u32()  # element type
        unicode_, glyph, cscale, name = r.u32(), r.u32(), r.f32(), r.string()
        chars.append((name, glyph, cscale, unicode_))
    glyphs = {}
    for _ in range(r.u32()):
        idx = r.u32()
        w, h, bx, by, adv = (r.f32() for _ in range(5))
        x, y, rw, rh = (r.i32() for _ in range(4))
        gscale = r.f32()
        r.u32()  # atlas index
        r.pos += 12 + 4  # sprite PPtr, class definition type
        assert w > 0 and h > 0, "unexpected TMP_SpriteAsset layout"
        glyphs[idx] = dict(w=w, h=h, bx=bx, by=by, adv=adv, rect=(x, y, rw, rh), scale=gscale)
    return point_size, scale, chars, glyphs


def extract_text_sprites():
    out = mkdir("textsprites")
    assets, sheets = {}, {}
    env = UnityPy.load(str(data_dir / "resources.assets"))
    for o in env.objects:
        if o.type.name not in ("MonoBehaviour", "Texture2D"):
            continue
        try:
            n = o.peek_name()
        except Exception:
            continue
        if n not in TEXT_SPRITE_ASSETS:
            continue
        if o.type.name == "Texture2D":
            sheets[n] = o.read().image
        else:
            assets[n] = parse_sprite_asset(o.get_raw_data())
    index = {}
    for n in TEXT_SPRITE_ASSETS:
        point_size, fscale, chars, glyphs = assets[n]
        sheet = sheets[n]
        for name, gi, cscale, unicode_ in chars:
            g = glyphs[gi]
            x, y, w, h = g["rect"]
            if w <= 0 or h <= 0 or name.startswith("empty"):
                continue
            # Unity rects are bottom-up
            crop = sheet.crop((x, sheet.height - y - h, x + w, sheet.height - y))
            if not crop.getbbox():
                continue
            file = f"{name}.png"
            crop.save(out / file)
            # metrics in ems of the rules font (TMP: ascent / glyph height when the asset has no point size)
            if point_size > 0:
                k = fscale / point_size
            else:
                k = BODY_ASCENT / BODY_POINT / g["h"]
            k *= g["scale"] * cscale
            index[name.lower()] = {
                "file": file, "sheet": n,
                "w": round(g["w"] * k, 4), "h": round(g["h"] * k, 4),
                "bx": round(g["bx"] * k, 4), "by": round(g["by"] * k, 4), "adv": round(g["adv"] * k, 4),
            }
    (out / "index.json").write_text(json.dumps(index, indent=1))
    print("text sprites:", ", ".join(index))


# ---------- the starting art ----------
CARD_RE = re.compile(r"^(?P<name>.+)_(?P<id>C\d{5})_(?P<kind>[MS][A-Z])_(?P<var>V\d{5})_ArrayPreset$")


def stream_bytes(env, sd):
    fname = sd.path.split("/")[-1]
    for f in env.files.values():
        for k, v in getattr(f, "files", {}).items():
            if k.split("/")[-1] == fname:
                v.Position = sd.offset
                return v.read_bytes(sd.size)
    raise KeyError(fname)


def decode_layers(env, arr):
    data = stream_bytes(env, arr.m_StreamData)
    W, H = arr.m_Width, arr.m_Height
    per = len(data) // arr.m_Depth
    layers = []
    for i in range(arr.m_Depth):
        raw = data[i * per: i * per + W * H]  # mip 0, BC7 = 1 byte per pixel
        rgba = texture2ddecoder.decode_bc7(raw, W, H)
        im = Image.frombytes("RGBA", (W, H), rgba, "raw", "BGRA").transpose(Image.FLIP_TOP_BOTTOM)
        layers.append(im.resize((ART_SIZE, ART_SIZE), Image.LANCZOS))
    return layers


DEFAULT_ART = "C00118_V00000"  # Dracula, base art


def extract_default_art():
    """The art a new card starts with: Dracula's base image (all layers flattened), and nothing else."""
    out = mkdir("cards")
    for b in bundle("cardskinparts"):
        env = UnityPy.load(str(b))
        for o in env.objects:
            if o.type.name != "Texture2DArray":
                continue
            try:
                name = o.peek_name()
            except Exception:
                continue
            m = CARD_RE.match(name or "")
            if not m or f"{m['id']}_{m['var']}" != DEFAULT_ART:
                continue
            layers = decode_layers(env, o.read())
            full = Image.new("RGBA", layers[0].size)
            for l in layers:
                full.alpha_composite(l)
            full.convert("RGB").save(out / f"{DEFAULT_ART}_bg.webp", quality=85)
            print("starting art", DEFAULT_ART)
            return
    print("starting art not found:", DEFAULT_ART)


if __name__ == "__main__":
    if "--art-masks" in sys.argv:  # only the art window masks
        extract_art_masks()
        sys.exit()
    if "--fonts" in sys.argv:  # only the fonts
        extract_fonts()
        sys.exit()
    extract_frames()
    extract_core()
    extract_fonts()
    extract_rarity_icons()
    extract_text_sprites()
    extract_default_art()
