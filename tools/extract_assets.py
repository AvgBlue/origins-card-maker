"""
Extract card-maker assets from a local Origins TCG (Koin Games) Steam install.

Usage (from this project folder):
    python3 -m venv .venv && .venv/bin/pip install UnityPy
    .venv/bin/python tools/extract_assets.py [path/to/Origins TCG] [--no-art]

Writes into res/game/:
    frames/   card shape + border masks (from the game's frame mask textures)
    icons/    mana hex, keyword glyphs, star, Good/Evil art
    fonts/    fonts embedded in the game
    cards/    per-card art: <id>_bg.webp (all layers), <id>_fg.webp (character
              layers only, for frame break), <id>_name.webp (stylized nameplate)
    cards.json index of the extracted cards

All extracted files are (c) Koin Games. They are for personal fan use.
"""
import json
import os
import re
import sys
from pathlib import Path

import texture2ddecoder
import UnityPy
from PIL import Image, ImageChops

DEFAULT_INSTALL = Path.home() / "Library/Application Support/Steam/steamapps/common/Origins TCG"
OUT = Path(__file__).resolve().parent.parent / "res" / "game"
ART_SIZE = 1024  # art layers are 2048px in game; 1024 is plenty for a 1000px card

args = [a for a in sys.argv[1:] if not a.startswith("--")]
SKIP_ART = "--no-art" in sys.argv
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
    out = mkdir("frames")
    wanted = {"Frame_Minion_LowProfile": "unit", "Frame_Spell_Base_Mask": "spell"}
    for _, o, d in objects(bundle("cardframeskinparts"), ("Texture2D",)):
        if d.m_Name not in wanted:
            continue
        img = d.image.convert("RGB")
        r, g, b = img.split()
        bbox = r.point(lambda v: 255 if v > 128 else 0).getbbox()
        r, g, b = (c.crop(bbox) for c in (r, g, b))
        kind = wanted[d.m_Name]
        # R = whole card shape, B = border ring (+ text band on units), G = inner white band
        shape = r
        border = ImageChops.subtract(b, g)
        for name, ch in (("shape", shape), ("border", border)):
            a = Image.new("L", ch.size, 255)
            im = Image.merge("RGBA", (a, a, a, ch))
            im.save(out / f"{kind}_{name}.png")
        print("frame", kind, bbox)
    for _, o, d in objects(bundle("cardframeskinparts"), ("Sprite",)):
        if d.m_Name in ("Frame_Minion_LegendaryTag_Mask", "Edition_Badge"):
            d.image.save(out / f"{d.m_Name}.png")
    fx = mkdir("fx")
    for _, o, d in objects(bundle("cardframeskinparts"), ("Texture2D",)):
        if d.m_Name in ("FoilTex_Wavy01", "Tex-Gradient-Rainbow_01", "FrameNoise_E"):
            d.image.convert("RGB").save(fx / f"{d.m_Name}.webp", quality=85)


# ---------- core card parts (mana gem, stat icons, separator, alignment tags) ----------
CORE_SPRITES = {
    "CardIcon_Mana", "CardIcon_Mana_Legendary", "CardIcon_Power", "CardIcon_Health",
    "CardIcon_Base", "CardInfo_Separator", "CardIcon_Good_Minion", "CardIcon_Evil_Minion",
    "CardIcon_GoodEvil_Minion", "Skull_Icon", "Lightning_Icon",
}


def extract_core():
    out = mkdir("core")
    for _, o, d in objects(bundle("coreskinparts"), ("Sprite",)):
        if d.m_Name in CORE_SPRITES:
            d.image.save(out / f"{d.m_Name}.png")
    print("core sprites:", len(list(out.iterdir())))


# ---------- icons + fonts ----------
ICON_RE = re.compile(
    r"^(TEMP_card_mana_icon|TEMP_card_shield_icon_(green|red)|KG_App_CardInspection_Glyph_\w+"
    r"|KG_App_SharedUI_UI_Star|KG_App_SharedUI_UI_DeckPrize_(Good|Evil)|KG_Battle_Hud_UI_ManaIcon)$"
)


def extract_icons_fonts():
    icons, fonts = mkdir("icons"), mkdir("fonts")
    files = [data_dir / n for n in ("resources.assets", "sharedassets0.assets", "sharedassets2.assets")]
    for _, o, d in objects(files, ("Sprite", "Font")):
        if o.type.name == "Font":
            raw = bytes(d.m_FontData or b"")
            if raw and not d.m_Name.startswith("DEV_"):
                ext = "otf" if raw[:4] == b"OTTO" else "ttf"
                (fonts / f"{d.m_Name.replace('Font_', '')}.{ext}").write_bytes(raw)
        elif ICON_RE.match(d.m_Name):
            name = (
                d.m_Name.replace("KG_App_CardInspection_Glyph_", "glyph_")
                .replace("KG_App_SharedUI_UI_", "")
                .replace("TEMP_card_", "")
            )
            d.image.save(icons / f"{name}.png")
    print("icons:", len(list(icons.iterdir())), "fonts:", [f.name for f in fonts.iterdir()])


# ---------- card art ----------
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


def extract_cards():
    out = mkdir("cards")
    index = {}
    for b in bundle("cardskinparts"):
        env = UnityPy.load(str(b))
        nameplates = {}
        for o in env.objects:
            if o.type.name == "Texture2D":
                try:
                    n = o.peek_name()
                except Exception:
                    n = ""
                if n.endswith("_Nameplate"):
                    nameplates[n[: -len("_Nameplate")]] = o
        for o in env.objects:
            if o.type.name != "Texture2DArray":
                continue
            arr = o.read()
            m = CARD_RE.match(arr.m_Name)
            if not m:
                continue
            key = f"{m['id']}_{m['var']}"
            if key in index:
                continue
            try:
                layers = decode_layers(env, arr)
            except Exception as e:
                print("skip", arr.m_Name, e)
                continue
            full = Image.new("RGBA", layers[0].size)
            for l in layers:
                full.alpha_composite(l)
            fg = Image.new("RGBA", layers[0].size)
            for l in layers[1:]:
                fg.alpha_composite(l)
            full.convert("RGB").save(out / f"{key}_bg.webp", quality=85)
            fg.save(out / f"{key}_fg.webp", quality=85)
            thumb = full.convert("RGB").resize((256, 256), Image.LANCZOS)
            thumb.save(out / f"{key}_thumb.webp", quality=75)
            entry = {
                "id": key,
                "name": m["name"].replace("_", " "),
                "card": m["id"],
                "variant": m["var"],
                "type": "spell" if m["kind"][0] == "S" else "unit",
                "legendary": m["kind"][1] == "C",
            }
            np = nameplates.get(m["name"])
            if np:
                np.read().image.save(out / f"{key}_name.webp", quality=90)
                entry["nameplate"] = True
            index[key] = entry
            print("card", key, entry["name"])
    cards = sorted(index.values(), key=lambda c: (c["name"], c["variant"]))
    (OUT / "cards.json").write_text(json.dumps(cards, indent=1))
    print(len(cards), "cards")


if __name__ == "__main__":
    extract_frames()
    extract_core()
    extract_icons_fonts()
    if not SKIP_ART:
        extract_cards()
