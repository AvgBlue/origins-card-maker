"""
Extract card-maker assets from a local Origins TCG (Koin Games) Steam install.

Usage (from this project folder):
    python3 -m venv .venv && .venv/bin/pip install UnityPy
    .venv/bin/python tools/extract_assets.py [path/to/Origins TCG] [--no-art]
    .venv/bin/python tools/extract_assets.py --nameplates   (only add missing nameplates + rarity icons)
    .venv/bin/python tools/extract_assets.py --art-masks    (only the art layout masks)
    .venv/bin/python tools/extract_assets.py --card-layouts (only add each card's art layout to cards.json)

Writes into res/game/:
    frames/   card shape + border masks (from the game's frame mask textures)
    icons/    mana hex, keyword glyphs, star, Good/Evil art
    fonts/    fonts embedded in the game
    textsprites/ inline rules-text icons (<sprite name=...>) + index.json with their metrics
    cards/    per-card art: <id>_bg.webp (all layers), <id>_fg.webp (character
              layers only, for frame break), <id>_name.webp (stylized nameplate)
    cards.json index of the extracted cards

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
    extract_art_masks()
    fx = mkdir("fx")
    for _, o, d in objects(bundle("cardframeskinparts"), ("Texture2D",)):
        if d.m_Name in ("FoilTex_Wavy01", "Tex-Gradient-Rainbow_01", "FrameNoise_E"):
            d.image.convert("RGB").save(fx / f"{d.m_Name}.webp", quality=85)


def extract_art_masks():
    """The art shader's _FrameArray mask of the bordered base cards, in the art layer's UV space
    (the square art quad). R = art window, G = everything above the panel line (frame break), B = info panel.
      Art form (inspect): art = R
      Info form (hand):   art = R minus B, the panel (chamfered top corners) drawn over the rest
    Legendary cards (MC / SC) have their own, slightly larger masks (FrameMask_*_Legendary).
    Full-art (borderless) cards use FrameMask_*_LowProfile, whose R ends at the bottom plate.
    The other art layouts (see LAYOUTS) get <type>_<layout>, e.g. unit_noinset, spell_ghost.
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
    # the other art layouts (see LAYOUTS); the game has no FrameMask_Spell_Alt
    for suffix in ("NoInset", "Ghost", "NoFrame", "Alt"):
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


# ---------- art layout per card ----------
# The art material of every card variant points at one FrameMask texture, which sets how far the art
# reaches under the border and where the info panel is. FrameMask_<Minion|Spell><suffix> -> layout:
LAYOUTS = {"": "standard", "_Legendary": "standard", "_NoInset": "noinset", "_LowProfile": "lowprofile",
           "_Ghost": "ghost", "_NoFrame": "noframe", "_Alt": "alt"}
MATERIAL_RE = re.compile(r"^C(?P<id>\d{5})_[MS][A-Z]_(?P<var>V\d{5})_v1_Layer0$")


def extract_card_layouts():
    """Add "layout" (one of LAYOUTS) and "frameBroken" (the character pops out of the frame) to each
    card in cards.json, read from the card's art material (_FrameArray / _cardFrame, _FrameBroken)."""
    cards = json.loads((OUT / "cards.json").read_text())
    by_key = {c["id"]: c for c in cards}
    env = UnityPy.load(*[str(b) for b in bundle("cardskinparts") + bundle("generated_pack")])

    def tex_name(ptr):
        try:
            return ptr.read().m_Name if ptr.m_PathID else None
        except Exception:
            return None

    found = set()
    for o in env.objects:
        if o.type.name != "Material":
            continue
        try:
            m = MATERIAL_RE.match(o.peek_name() or "")
        except Exception:
            continue
        key = m and f"C{m['id']}_{m['var']}"
        if not m or key not in by_key or key in found:
            continue
        mat = o.read()
        tex = {k: tex_name(v.m_Texture) for k, v in mat.m_SavedProperties.m_TexEnvs}
        floats = dict(mat.m_SavedProperties.m_Floats)
        mask = tex.get("_FrameArray") or tex.get("_cardFrame") or ""
        suffix = re.sub(r"^FrameMask_(Minion|Spell)", "", mask) if mask.startswith("FrameMask_") else None
        if suffix not in LAYOUTS:
            continue  # metal / unresolved shaders: leave the card as it was
        by_key[key]["layout"] = LAYOUTS[suffix]
        by_key[key]["frameBroken"] = bool(floats.get("_FrameBroken", floats.get("_IsFrameBroken", 0)))
        found.add(key)
    (OUT / "cards.json").write_text(json.dumps(cards, indent=1))
    print(len(found), "of", len(cards), "cards got an art layout")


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


# Nameplates (<Card_Name>_Nameplate) are not always in the same bundle as the card's art: many
# live in the generated_pack* bundles. Index them across all bundles once, by card name.
NAMEPLATE_BUNDLES = ("cardskinparts", "generated")
_nameplates = None
_envs = {}


def all_nameplates():
    global _nameplates
    if _nameplates is None:
        _nameplates = {}
        for b in [b for pre in NAMEPLATE_BUNDLES for b in bundle(pre)]:
            env = _envs.setdefault(b, UnityPy.load(str(b)))
            for o in env.objects:
                if o.type.name != "Texture2D":
                    continue
                try:
                    n = o.peek_name()
                except Exception:
                    continue
                if n.endswith("_Nameplate"):
                    _nameplates.setdefault(n[: -len("_Nameplate")], o)  # first found wins (cardskinparts first)
    return _nameplates


def extract_missing_nameplates():
    """Fill in <id>_name.webp for cards in cards.json that have none, without re-extracting art."""
    out = mkdir("cards")
    cards = json.loads((OUT / "cards.json").read_text())
    found = 0
    for c in cards:
        if c.get("nameplate"):
            continue
        np = all_nameplates().get(c["name"].replace(" ", "_"))
        if np:
            np.read().image.save(out / f"{c['id']}_name.webp", quality=90)
            c["nameplate"] = True
            found += 1
            print("nameplate", c["id"], c["name"])
    (OUT / "cards.json").write_text(json.dumps(cards, indent=1))
    print(found, "nameplates added;", sum(not c.get("nameplate") for c in cards), "cards still without one")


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
            np = nameplates.get(m["name"]) or all_nameplates().get(m["name"])
            if np:
                np.read().image.save(out / f"{key}_name.webp", quality=90)
                entry["nameplate"] = True
            index[key] = entry
            print("card", key, entry["name"])
    cards = sorted(index.values(), key=lambda c: (c["name"], c["variant"]))
    (OUT / "cards.json").write_text(json.dumps(cards, indent=1))
    print(len(cards), "cards")


if __name__ == "__main__":
    if "--nameplates" in sys.argv:  # only add what an earlier extraction missed
        extract_missing_nameplates()
        extract_rarity_icons()
        sys.exit()
    if "--art-masks" in sys.argv:  # only the art window masks
        extract_art_masks()
        sys.exit()
    if "--card-layouts" in sys.argv:  # only each card's art layout
        extract_card_layouts()
        sys.exit()
    extract_frames()
    extract_core()
    extract_icons_fonts()
    extract_rarity_icons()
    extract_text_sprites()
    if not SKIP_ART:
        extract_cards()
        extract_card_layouts()
