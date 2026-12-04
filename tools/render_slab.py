"""
Render the Origins TCG graded slab (the "CardSlab3D" case from the frame skin parts) to flat 2D layers.

The slab is a set of small 3D meshes (SlabBack, Slab_Insert, SlabFront, Slab_Label, LockTop/Bottom)
textured with CardSlab_D / CardSlab_Label_*. Each mesh is projected straight on (orthographic, front
view) with its own UVs, at the same scale as the card renders (1000 px per card unit), so the card
image drops into the slab at the position the game's prefab puts it.

Usage:
    .venv/bin/python tools/render_slab.py [path/to/Origins TCG] [--grade-foil]
    (--grade-foil writes only grade_foil.png)
Output: res/game/slab/*.png and layout.json
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
import UnityPy
from PIL import Image

DEFAULT_INSTALL = Path.home() / "Library/Application Support/Steam/steamapps/common/Origins TCG"
OUT = Path(__file__).resolve().parent.parent / "res" / "game" / "slab"
PX = 1000  # pixels per card unit, same as the card renderer

ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
install = Path(ARGS[0]) if ARGS else DEFAULT_INSTALL
bundle = next(install.rglob("cardframeskinparts*.bundle"))

MESHES = ["SlabBack", "Slab_Insert_Back", "Slab_Insert", "SlabFront", "Slab_Label", "Slab_Label_Back",
          "LockTop", "LockBottom"]


def quat_mat(q):
    x, y, z, w = q
    return np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ])


def trs(p, q, s):
    m = np.eye(4)
    m[:3, :3] = quat_mat(q) @ np.diag(s)
    m[:3, 3] = p
    return m


# prefab transforms: CF00000_*_SkinPart / CardSlabBase / ExtendedView / CardSlab3D
SLAB_BASE = trs((0, -0.015, 0.082), (0, 0, 0, 1), (0.96, 1, 1))
SLAB_3D = trs((0, 0, 0.056), (0, 1, 0, 0), (1.175, 1.128, 1.1))
SLAB_TO_SKIN = SLAB_BASE @ SLAB_3D


def load():
    env = UnityPy.load(str(bundle))
    meshes, textures = {}, {}
    for o in env.objects:
        if o.type.name == "Mesh":
            d = o.read()
            if d.m_Name in MESHES and d.m_Name not in meshes:
                meshes[d.m_Name] = parse_obj(d.export())
        elif o.type.name == "Texture2D":
            try:
                n = o.peek_name()
            except Exception:
                continue
            if n.startswith("CardSlab") and n not in textures:
                textures[n] = o.read().image.convert("RGBA")
    return meshes, textures


def parse_obj(text):
    v, vt, faces = [], [], []
    for line in text.splitlines():
        p = line.split()
        if not p:
            continue
        if p[0] == "v":
            v.append([float(x) for x in p[1:4]])
        elif p[0] == "vt":
            vt.append([float(x) for x in p[1:3]])
        elif p[0] == "f":
            faces.append([[int(i) - 1 if i else -1 for i in c.split("/")[:2]] for c in p[1:4]])
    v = np.array(v)
    v[:, 0] *= -1  # UnityPy's OBJ export mirrors x; undo it to get Unity's mesh space
    return {"v": v, "vt": np.array(vt), "f": faces}


def to_skin(v):
    h = np.c_[v, np.ones(len(v))]
    return (SLAB_TO_SKIN @ h.T).T[:, :3]


def raster(mesh, texture, bounds, mirror=True, dz=0.0):
    """Orthographic front view of one mesh: screen x = -skin x (the prefab is seen from -y),
    screen up = skin z. Returns RGBA float image and a depth buffer (smaller = nearer)."""
    x0, z1 = bounds["x0"], bounds["z1"]
    W, H = bounds["w"], bounds["h"]
    w = to_skin(mesh["v"])
    w[:, 2] += dz
    sx = ((-w[:, 0] if mirror else w[:, 0]) - x0) * PX
    sy = (z1 - w[:, 2]) * PX
    depth = w[:, 1]
    tex = np.asarray(texture, dtype=np.float32) / 255
    th, tw = tex.shape[:2]
    img = np.zeros((H, W, 4), np.float32)
    zbuf = np.full((H, W), np.inf, np.float32)
    uv = mesh["vt"]
    for f in mesh["f"]:
        (a, ta), (b, tb), (c, tc) = f
        P = np.array([[sx[a], sy[a]], [sx[b], sy[b]], [sx[c], sy[c]]])
        minx, miny = np.floor(P.min(0)).astype(int)
        maxx, maxy = np.ceil(P.max(0)).astype(int)
        minx, miny = max(minx, 0), max(miny, 0)
        maxx, maxy = min(maxx, W - 1), min(maxy, H - 1)
        if maxx < minx or maxy < miny:
            continue
        xs, ys = np.meshgrid(np.arange(minx, maxx + 1) + 0.5, np.arange(miny, maxy + 1) + 0.5)
        d = (P[1, 1] - P[2, 1]) * (P[0, 0] - P[2, 0]) + (P[2, 0] - P[1, 0]) * (P[0, 1] - P[2, 1])
        if abs(d) < 1e-9:
            continue  # edge-on (side wall) triangle
        l0 = ((P[1, 1] - P[2, 1]) * (xs - P[2, 0]) + (P[2, 0] - P[1, 0]) * (ys - P[2, 1])) / d
        l1 = ((P[2, 1] - P[0, 1]) * (xs - P[2, 0]) + (P[0, 0] - P[2, 0]) * (ys - P[2, 1])) / d
        l2 = 1 - l0 - l1
        inside = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
        if not inside.any():
            continue
        z = l0 * depth[a] + l1 * depth[b] + l2 * depth[c]
        yy, xx = np.nonzero(inside)
        Y, X = yy + miny, xx + minx
        zz = z[inside]
        closer = zz < zbuf[Y, X]
        Y, X, zz = Y[closer], X[closer], zz[closer]
        L0, L1, L2 = l0[inside][closer], l1[inside][closer], l2[inside][closer]
        u = L0 * uv[ta, 0] + L1 * uv[tb, 0] + L2 * uv[tc, 0]
        v = L0 * uv[ta, 1] + L1 * uv[tb, 1] + L2 * uv[tc, 1]
        px = np.clip((u % 1) * tw, 0, tw - 1).astype(int)
        py = np.clip((1 - v % 1) * th, 0, th - 1).astype(int)
        img[Y, X] = tex[py, px]
        zbuf[Y, X] = zz
    return img, zbuf


# Output frame (card units): a little margin around SlabFront (x ±0.819, z -1.187..1.463)
BOUNDS = {"x0": -0.84, "x1": 0.84, "z0": -1.21, "z1": 1.49}
BOUNDS["w"] = round((BOUNDS["x1"] - BOUNDS["x0"]) * PX)
BOUNDS["h"] = round((BOUNDS["z1"] - BOUNDS["z0"]) * PX)

# Case colour behind the shells. The shell material (CardArt_FX_Slab_Upgrade) is lit by a matcap and a
# white rim (_RimColor), so in game the clear edge band reads light grey, not dark.
BODY_TINT = (0.40, 0.40, 0.43)
RIM_PX = 5  # the white line the rim light draws along the inside edge of the front shell
INSERT_ALPHA = 1.0  # the Insert materials have _DISABLE_ALPHA_ON (their _Alpha 0.6 is unused): opaque


def over(dst, src, alpha=1.0):
    a = src[..., 3:4] * alpha
    out = dst.copy()
    out[..., :3] = src[..., :3] * a + dst[..., :3] * (1 - a)
    out[..., 3:4] = a + dst[..., 3:4] * (1 - a)
    return out


def save(img, name):
    rgb = np.where(img[..., 3:4] > 0, img[..., :3], 0)
    Image.fromarray((np.clip(np.dstack([rgb, img[..., 3]]), 0, 1) * 255).astype(np.uint8)).save(OUT / name)


def silhouette(meshes):
    """Card-shaped fill of the whole case (union of the front and back shells, holes filled)."""
    m = np.zeros((BOUNDS["h"], BOUNDS["w"]), bool)
    for n in ("SlabFront", "SlabBack"):
        _, z = raster(meshes[n], Image.new("RGBA", (4, 4), "white"), BOUNDS, mirror=False)
        m |= np.isfinite(z)
    rows = np.nonzero(m.any(1))[0]
    for y in rows:  # fill between the outermost pixels of each row
        xs = np.nonzero(m[y])[0]
        m[y, xs[0]: xs[-1] + 1] = True
    return m


def inner_rim(front, sil):
    """A soft white line just inside the front shell's window edge (the shell's rim light)."""
    shell = front[..., 3] > 0.05
    inner = sil.copy()  # keep clear of the outer edge, so the lock tabs get no line
    for _ in range(40):
        g = inner.copy()
        g[1:] &= inner[:-1]; g[:-1] &= inner[1:]; g[:, 1:] &= inner[:, :-1]; g[:, :-1] &= inner[:, 1:]
        inner = g
    hole = inner & ~shell
    near = hole.copy()
    for _ in range(RIM_PX):  # grow the window by RIM_PX pixels into the shell
        g = near.copy()
        g[1:] |= near[:-1]; g[:-1] |= near[1:]; g[:, 1:] |= near[:, :-1]; g[:, :-1] |= near[:, 1:]
        near = g
    line = near & shell
    out = np.zeros_like(front)
    out[line] = (1, 1, 1, 0.85)
    return out


def holo(label, foil_mask, rainbow):
    """Holo label (CardArt_FX_Slab_STier_Label): rainbow lines at -15 deg through the foil mask."""
    h, w = label.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    t = math.radians(-15.23)
    s = (xx * math.cos(t) + yy * math.sin(t)) / w * 2.0  # _Foil_UV_Frequency 2
    ramp = np.asarray(rainbow.convert("RGB"), np.float32)[rainbow.height // 2] / 255
    col = ramp[(np.mod(s, 1) * (len(ramp) - 1)).astype(int)]
    out = label.copy()
    m = foil_mask[..., 3:4] * 0.55
    out[..., :3] = label[..., :3] * (1 - m) + (label[..., :3] * 0.35 + col * 0.65) * m
    return out


def holo_black(label, foil_mask, rainbow):
    """Black Holo label (CardArt_FX_Slab_UpgradeBlack_Label): the black label with its border and icon
    (CardSlab_Label_Black_FoilMask, white where the foil goes) replaced by the rainbow, run straight
    across once (_Foil_UV_LineRotation 0, _Foil_UV_Frequency 1). _Foil_Intensity 2 washes the ramp out
    to the pale pastel seen in game, so it is lifted towards white."""
    h, w = label.shape[:2]
    xx = np.mgrid[0:h, 0:w][1]
    ramp = np.asarray(rainbow.convert("RGB"), np.float32)[rainbow.height // 2] / 255
    col = ramp[(np.mod(xx / w, 1) * (len(ramp) - 1)).astype(int)]
    col = 1 - (1 - col) * 0.5
    out = label.copy()
    m = foil_mask[..., 0:1] * foil_mask[..., 3:4]
    out[..., :3] = label[..., :3] * (1 - m) + col * m
    return out


def save_grade_foil():
    """The rainbow of the foil grade number (TMP-Grade-Foil, material Font_Oswald-Bold_Foil): the middle
    row of Tex-Gradient-Rainbow_01, which the editor spreads over the grade at the material's -41.27 deg."""
    env = UnityPy.load(str(bundle))
    rb = next(o.read().image for o in env.objects if o.type.name == "Texture2D" and o.peek_name() == "Tex-Gradient-Rainbow_01")
    rb = rb.convert("RGB")
    rb.crop((0, rb.height // 2, rb.width, rb.height // 2 + 1)).save(OUT / "grade_foil.png")


def render():
    meshes, tex = load()
    OUT.mkdir(parents=True, exist_ok=True)
    H, W = BOUNDS["h"], BOUNDS["w"]
    R = lambda n, t: raster(meshes[n], tex[t], BOUNDS, mirror=False)[0]

    sil = silhouette(meshes)
    for kind, insert_tex in (("unit", "CardSlab_D"), ("spell", "CardSlab_SpellCard_D")):
        body = np.zeros((H, W, 4), np.float32)
        body[sil] = (*BODY_TINT, 0.92)
        body = over(body, R("SlabBack", "CardSlab_D"))
        body = over(body, R("Slab_Insert", insert_tex), INSERT_ALPHA)
        save(body, f"slab_body_{kind}.png")

    front = np.zeros((H, W, 4), np.float32)
    front = over(front, R("SlabFront", "CardSlab_D"))
    # The lock rails come out of the mesh ~0.17 units inside the case; the game (and the promo
    # renders) show them on the top and bottom edges, so snap each one onto the nearest edge.
    shell = to_skin(meshes["SlabFront"]["v"])[:, 2]
    for n in ("LockTop", "LockBottom"):
        z = to_skin(meshes[n]["v"])[:, 2]
        edge = shell.max() if z.mean() > 0 else shell.min()
        dz = edge - z.mean() - np.sign(z.mean()) * 0.012
        front = over(front, raster(meshes[n], tex["CardSlab_D"], BOUNDS, mirror=False, dz=dz)[0])
    front = over(front, inner_rim(front, sil))
    save(front, "slab_front.png")

    white = R("Slab_Label", "CardSlab_Label_D")
    save(white, "label_white.png")
    save(R("Slab_Label", "CardSlab_Label_Black_D"), "label_black.png")
    # holo: the white label lit through the S-tier foil mask
    rb = Image.open(OUT.parent / "fx" / "Tex-Gradient-Rainbow_02.png") if (OUT.parent / "fx" / "Tex-Gradient-Rainbow_02.png").exists() else None
    if rb is None:
        env = UnityPy.load(str(bundle))
        rb = next(o.read().image for o in env.objects if o.type.name == "Texture2D" and o.peek_name() == "Tex-Gradient-Rainbow_02")
    save(holo(white, R("Slab_Label", "CardSlab_Label_STier_FoilMask"), rb), "label_holo.png")
    black = R("Slab_Label", "CardSlab_Label_Black_D")
    save(holo_black(black, R("Slab_Label", "CardSlab_Label_Black_FoilMask"), rb), "label_blackholo.png")
    save_grade_foil()

    # layout: where the card and the label texts go, in output pixels
    X = lambda x: round((x - BOUNDS["x0"]) * PX)
    Z = lambda z: round((BOUNDS["z1"] - z) * PX)
    base_z, sx = 0.082, 0.96  # CardSlabBase offset / x scale (Label_Info and GradeSection sit under it)
    text = {
        # left-aligned lines: RectTransform right edge 0.363, width 0.988, margin 0.04
        # Heights: the prefab puts the lines at 1.172 / 1.102 / 1.034 (+ base_z), but in-game captures
        # show them spread evenly over the label body (the game's auto-size/margins); use those.
        "name": {"x": X(sx * (0.363 - 0.988 + 0.04)), "y": Z(1.250), "size": 0.49},
        "tier": {"x": X(sx * (0.363 - 0.988 + 0.04)), "y": Z(1.170), "size": 0.49},
        "set": {"x": X(sx * (0.363 - 0.988 + 0.04)), "y": Z(1.090), "size": 0.49},
        "maxWidth": round(sx * (0.988 - 0.08) * PX),
        "grade": {"x": X(sx * 0.556), "y": Z(1.185), "size": 1.45},  # TMP 1.9, sized to the captures
        "gradeLabel": {"x": X(sx * 0.556), "y": Z(1.075), "size": 0.41},
        "serial": {"x": X(sx * 0.376), "y": Z(1.175), "size": 0.38},
    }
    layout = {
        "width": W, "height": H, "pxPerUnit": PX,
        "card": {"cx": X(0), "cy": Z(0)},  # card centre (the frame quad is centred on the prefab origin)
        "text": text,
        "colors": {"ink": "rgb(52,20,101)"},
    }
    (OUT / "layout.json").write_text(json.dumps(layout, indent=1))
    print("slab layers ->", OUT, W, "x", H)


if __name__ == "__main__":
    if "--grade-foil" in sys.argv:  # only the grade rainbow, without re-rendering the slab
        OUT.mkdir(parents=True, exist_ok=True)
        save_grade_foil()
    else:
        render()
