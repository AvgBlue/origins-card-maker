// Origins TCG custom card renderer.
//
// The card is built by stacking flat layers rendered from the game's own assets
// (tools/render_frames.py + tools/extract_assets.py) at the positions the game's
// card prefab uses. Positions below are in card units, copied from the prefab:
// x across, y up, (0,0) = card centre. The frame quad spans x ±0.7473, y ±1.

const PX = 1000; // pixels per card unit
const HALF_W = 0.747298;
const PAD = 0.12; // room around the card for parts that overhang it (the winged mana gem)
const OX = PAD * PX;
const QUAD_W = Math.round(HALF_W * 2 * PX); // 1495: the frame quad
const QUAD_H = 2 * PX; // 2000
const CARD_W = QUAD_W + 2 * OX;
const CARD_H = QUAD_H + 2 * OX;
// TMP font size -> card units (calibrated so rules text lines match the game's ~0.06 units)
const PT = 0.08;

const X = (x) => (x + HALF_W) * PX + OX;
const Y = (y) => (1 - y) * PX + OX;
const U = (u) => u * PX;

const GAME = new URL("../res/game/", import.meta.url).href;
export const gameAsset = (p) => GAME + p;

// FrameGradient rows (colour schemes) and finishes rendered by tools/render_frames.py
export const FRAME_COLORS = {
  silver: "#d7dde6", gold: "#c99f3b", brightgold: "#e7d704", purple: "#380f4b",
  blue: "#375795", green: "#3ec41a", red: "#c3192f", grey: "#b1b1b1",
};
export const FRAME_FINISHES = { plain: "Plain", pattern: "Pattern", foil: "Foil", scales: "Scales", webs: "Webs" };

export function isHexColor(value) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

const RARITIES = new Set(["common", "rare", "epic", "legendary"]);

// Good/Evil tag: sprite + label colours from the prefab (SubType-Good / SubType-Evil)
const ALIGNMENTS = {
  good: { label: "Good", sprite: "CardIcon_Good_Minion" },
  evil: { label: "Evil", sprite: "CardIcon_Evil_Minion" },
  both: { label: "Good & Evil", sprite: "CardIcon_GoodEvil_Minion" },
  none: { sprite: null },
};
const GOOD_COLOR = "rgb(29,230,239)";
const EVIL_COLOR = "rgb(239,35,29)";


// _FrameBGColor of the frame materials (the purple behind the rules text)
const FRAME_BG = "rgb(37,15,57)";

// Layout from CardRoot_SkinPart / CF00000 frame skins (card units)
const L = {
  mana: { x: -0.564, y: 0.872, size: 0.384, sizeLegendary: 0.59, font: 3.3 * PT, spacing: -0.05, shadow: 0 },
  power: { icon: { x: -0.21, y: -0.827, w: 0.209, h: 0.2915 }, textRight: -0.33, y: -0.811, font: 3.6 * PT },
  // power / health numbers as the game's TMP material draws them (Montserrat-Bold Atlas Material:
  // _FaceDilate 0.2, _OutlineWidth 0.2, _UnderlayDilate 0.15, _UnderlayOffset 0.7 / -0.6, with
  // _ScaleRatioA 0.952 / C 0.583, _GradientScale 21, 100 texels per em), in em of the number's size,
  // measured out from the plain glyph edge: the white face reaches 0.02, the dark outline 0.06, and
  // the dark underlay (the outlined shape, nearly) 0.058, pushed 0.086 em right and 0.073 em down
  statText: { face: 0.02, outline: 0.06, underlay: 0.058, dx: 0.086, dy: 0.073 },
  health: { icon: { x: 0.23, y: -0.826, w: 0.2244, h: 0.2112 }, textLeft: 0.32, y: -0.811, font: 3.6 * PT },
  name: { y: 0.1, w: 1.22, font: 1.05 * PT, plateW: 1.0 },
  separator: { y: -0.105, w: 1.036, h: 0.0264 },
  subtype: { y: -0.105, w: 1.126, h: 0.088, font: 0.77 * PT, split: 0.25 },
  rules: { y: -0.39, w: 1.15, h: 0.48, font: 0.75 * PT },
  // Full-art variants (e.g. C00118 V00050-54, V00200-203): no art fade; the text sits on a
  // translucent "info square" (_InfoSquare_Width_Height_Radius, _InfoPanelOpacity) that rises from
  // the bottom of the card. Height is from y = -1.
  info: { h: 1.13, opacity: 0.94 },
  // Full art with no stats and no rules text: the card's ArtView, as on the printed promos.
  // Measured from the Alpha Edition Dracula promo; edition badge = prefab SPR_Edition (y -0.81).
  artView: {
    // Positions measured from in-game slab captures of art-view cards (Ali Baba, Heroic Charge).
    nameY: -0.40, plateW: 1.44,
    // The edition badge: one element in the game (the frame skin's SPR_Edition), the same on the Info
    // and Art forms: unit frames x 0, y -0.81 (on Info between power and health, under their icons)
    edition: { x: 0, y: -0.81, w: 0.375, h: 0.094, font: 0.052, spacing: 0.012 },
    // Spells: the frame skins (CF00000_S_* vs CF00000_M_*) move the badge, credits and rarity, on both
    // forms. Their FrameOffset is rotated so the prefab's x is mirrored: SPR_Edition (-0.141, -0.73) is
    // x +0.141 on the card, in the indent at the bottom of the spell text box, right of centre;
    // TMP-CardInfo centre x -0.1, y -0.871 (unit -0.38, -0.9); SPR_Rarity y -0.86 (unit -0.89)
    // (nudged 0.012 up and left by eye: x 0.129, y -0.718)
    spell: { editionX: 0.129, editionY: -0.718, creditsDx: 0.28, creditsDy: 0.029, rarityDy: 0.03 },
    cardInfo: { x: -0.665, y: [-0.825, -0.868, -0.911], font: 0.032 },
    // the art sits inside a thin border that follows the card shape
    border: 0.035,
  },
  // The two looks of a normal (not full-art) card, measured from in-game captures of Robin Hood
  // mapped onto the frame's visible card (quad px x 79-1416, y 51-1983).
  // Hand view: the card in hand / on the board. The art stops at the panel, the name is plain
  // text (Font_Body_Montserrat-Black), never the nameplate logo.
  // rules: the text box and its largest font size, fitted to the capture's line widths and breaks
  // ("On Reveal: Deal 2" / "damage to all" / "enemies."); longer texts shrink to fit, like TMP auto-size
  hand: { panelTop: 0.172, nameY: 0.03, nameFont: 0.111, rules: { y: -0.397, w: 1.0, h: 0.5, font: 0.108, lineEm: 1.046 } },
  // Inspect view: the card zoomed in. The art runs down to the panel (shader _ArtFade_MinMax),
  // the nameplate logo sits on that edge, the panel is empty, and the bottom border carries the
  // credits (left) and the set symbol (right). No gem, stats, tag or rules text.
  inspect: {
    panelTop: -0.41, nameY: -0.342, plateW: 1.227,
    credits: { x: -0.595, y: [-0.871, -0.91, -0.951], font: 0.033, color: "#16141a" },
    // rarity symbol (prefab SPR_Rarity, sprite CardRarity_<Rarity>_Icon), tinted like the credits
    rarity: { x: 0.554, y: -0.893, size: 0.137 },
  },
};
// "game" in the name font list = the game's own title style (Montserrat Black, white, soft shadow)
const GAME_NAME_FONT = "game";

// ---------- image cache ----------
// Game assets stay cached; uploaded images (data: URLs, often several MB decoded) only the newest few,
// so replacing the art again and again doesn't keep every old upload in memory.
const cache = new Map();
const MAX_DATA_IMAGES = 6;
function loadImage(src) {
  if (!src) return Promise.resolve(null);
  if (!cache.has(src)) {
    if (src.startsWith("data:")) {
      const uploads = [...cache.keys()].filter((k) => k.startsWith("data:"));
      if (uploads.length >= MAX_DATA_IMAGES) cache.delete(uploads[0]);
    }
    cache.set(
      src,
      new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      })
    );
  }
  return cache.get(src);
}

function canvas(w = CARD_W, h = CARD_H) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

// draw an image centred on a card-unit point with a card-unit size
function place(g, img, x, y, w, h) {
  if (img) g.drawImage(img, X(x) - U(w) / 2, Y(y) - U(h) / 2, U(w), U(h));
}

function drawCover(g, img, zoom, ox, oy) {
  const s = Math.max(QUAD_W / img.width, QUAD_H / img.height) * zoom;
  const w = img.width * s;
  const h = img.height * s;
  const r = { x: OX + (QUAD_W - w) / 2 + ox, y: OX + (QUAD_H - h) / 2 + oy, w, h };
  g.drawImage(img, r.x, r.y, r.w, r.h);
  return r;
}

function outlined(g, text, x, y, fill, outline, width) {
  g.lineJoin = "round";
  if (outline && width > 0) {
    g.strokeStyle = outline;
    g.lineWidth = width;
    g.strokeText(text, x, y);
  }
  g.fillStyle = fill;
  g.fillText(text, x, y);
}

// ---------- rules text ----------
// Typeset like the game's TMP-CardDescription: TextMeshPro font asset Font_Body_Montserrat_Regular
// (bold/italic are TMP's synthesized styles of it), character spacing -6, word spacing +12,
// line spacing -10 (TMP units of 1/100 em). Markup: **bold**, *italic*, <b>, <i>, line breaks,
// inline icons as {name} or the game's own <sprite name=name>, and the game's bold coloured
// keywords: !!red!! or <r>red</r>, ^^green^^ or <g>green</g>, ==yellow== or <y>yellow</y> (a legend's
// start-of-game effect), or TMP's <color=#hex>...</color>.
const RULES_FONT = { ascent: 0.968, descent: 0.251, lineHeight: 1.219, charSpacing: -0.06, wordSpacing: 0.12, lineSpacing: -0.1 };
// the game's keyword colours (damage red; heal / gain green; a legend's start-of-game effect yellow)
export const RULES_COLORS = { red: "#ff1a1a", green: "#25dd55", yellow: "#ffd21f" };
const ICON_ALIASES = { attack: "power", cost: "mana", stun: "stunned", doublestrike: "doubleattack", canmove: "move" };

// Inline icons: the game's TMP sprite assets (CardTextSprites, KeywordGlyphSprites), extracted by
// tools/extract_assets.py with their glyph metrics in ems of the rules font.
let textSpritesPromise = null;
export function loadTextSprites() {
  textSpritesPromise ??= fetch(gameAsset("textsprites/index.json"))
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}));
  return textSpritesPromise;
}
const iconKey = (name) => {
  const k = name.toLowerCase().replace(/[^a-z]/g, "");
  return ICON_ALIASES[k] || k;
};

function tokenize(text, sprites) {
  const tokens = [];
  let bold = false;
  let italic = false;
  let color = null; // coloured text is always bold, as in the game
  const re = /(\*\*|\*|!!|\^\^|==|<\/?[bigry]>|<color\s*=\s*"?#?\w+"?\s*>|<\/color>|<sprite\s+name\s*=\s*"?[\w ]+"?\s*>|\{[a-z ]+\}|\n| +)/gi;
  let last = 0;
  const push = (t) => t && tokens.push({ type: "word", text: t, bold: bold || !!color, italic, color });
  const toggle = (c) => (color = color === c ? null : c);
  const marks = { "!!": RULES_COLORS.red, "^^": RULES_COLORS.green, "==": RULES_COLORS.yellow };
  for (const m of text.matchAll(re)) {
    const t = m[0];
    // a !!, ^^ or == that opens a colour but is never closed ("Wow!!", "x == y") is plain text, not a colour switch:
    // skip it, so it stays part of the text around it
    if (marks[t] && color !== marks[t] && !text.includes(t, m.index + t.length)) continue;
    push(text.slice(last, m.index));
    last = m.index + m[0].length;
    const tag = t.toLowerCase();
    if (t === "**" || tag === "<b>" || tag === "</b>") bold = tag === "<b>" ? true : tag === "</b>" ? false : !bold;
    else if (t === "*" || tag === "<i>" || tag === "</i>") italic = tag === "<i>" ? true : tag === "</i>" ? false : !italic;
    else if (marks[t]) toggle(marks[t]);
    else if (tag === "<r>" || tag === "<g>" || tag === "<y>") color = RULES_COLORS[{ "<r>": "red", "<g>": "green", "<y>": "yellow" }[tag]];
    else if (tag === "</r>" || tag === "</g>" || tag === "</y>" || tag === "</color>") color = null;
    else if (tag.startsWith("<color")) {
      const v = t.replace(/^<color\s*=\s*"?|"?\s*>$/gi, "");
      color = RULES_COLORS[v.toLowerCase()] || (/^#?[0-9a-f]{3,8}$/i.test(v) ? "#" + v.replace("#", "") : v);
    } else if (t === "\n") tokens.push({ type: "br" });
    else if (!t.trim()) tokens.push({ type: "space" });
    else {
      const name = t.startsWith("{") ? t.slice(1, -1) : t.replace(/^<sprite\s+name\s*=\s*"?|"?\s*>$/gi, "");
      const key = iconKey(name);
      if (sprites[key]) tokens.push({ type: "icon", key });
      else push(t);
    }
  }
  push(text.slice(last));
  return tokens;
}

const ruleFont = (tok, size) => `${tok.italic ? "italic " : ""}${tok.bold ? 700 : 400} ${size}px Montserrat, sans-serif`;

function layoutRules(g, tokens, size, maxW, sprites) {
  const lines = [[]];
  let lineW = 0;
  let space = 0;
  g.letterSpacing = `${RULES_FONT.charSpacing * size}px`;
  g.font = ruleFont({}, size);
  const spaceW = g.measureText(" ").width + RULES_FONT.wordSpacing * size;
  for (const tok of tokens) {
    if (tok.type === "br") {
      lines.push([]);
      lineW = space = 0;
      continue;
    }
    if (tok.type === "space") {
      space = spaceW;
      continue;
    }
    let w;
    if (tok.type === "word") {
      g.font = ruleFont(tok, size);
      w = g.measureText(tok.text).width;
    } else {
      w = (sprites[tok.key].adv + RULES_FONT.charSpacing) * size;
    }
    if (lines.at(-1).length && lineW + space + w > maxW) {
      lines.push([]);
      lineW = space = 0;
    }
    const line = lines.at(-1);
    if (line.length) lineW += space;
    line.push({ ...tok, x: lineW, w });
    lineW += w;
    line.width = lineW;
    space = 0;
  }
  g.letterSpacing = "0px";
  return lines;
}

// outline: dark stroke + soft shadow so the text stays readable straight on the art
// (full art with a faint or no panel)
async function drawRules(g, text, outline = false, R = L.rules) {
  if (!text.trim()) return;
  const sprites = await loadTextSprites();
  const box = { x: X(-R.w / 2), y: Y(R.y + R.h / 2), w: U(R.w), h: U(R.h) };
  const tokens = tokenize(text, sprites);
  const images = Object.fromEntries(
    await Promise.all(
      [...new Set(tokens.filter((t) => t.type === "icon").map((t) => t.key))].map(async (k) => [
        k,
        await loadImage(gameAsset("textsprites/" + sprites[k].file)),
      ])
    )
  );
  const F = RULES_FONT;
  const lineEm = R.lineEm ?? F.lineHeight + F.lineSpacing; // line pitch in ems
  const blockH = (n, size) => (F.ascent + F.descent + (n - 1) * lineEm) * size;
  // shrink until it fits, down to a 30px minimum (then it is drawn at that size, laid out for it)
  let size = U(R.font);
  let lines = layoutRules(g, tokens, size, box.w, sprites);
  while (blockH(lines.length, size) > box.h && size - 2 >= 30) {
    size -= 2;
    lines = layoutRules(g, tokens, size, box.w, sprites);
  }
  const lh = lineEm * size;
  let baseline = box.y + (box.h - blockH(lines.length, size)) / 2 + F.ascent * size;
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  g.fillStyle = "#fff";
  g.letterSpacing = `${F.charSpacing * size}px`;
  for (const line of lines) {
    const x0 = box.x + (box.w - (line.width || 0)) / 2;
    for (const tok of line) {
      if (tok.type === "icon") {
        const m = sprites[tok.key];
        const img = images[tok.key];
        if (!img) continue;
        if (outline) {
          g.shadowColor = "rgba(10,4,20,0.95)";
          g.shadowBlur = size * 0.12;
        }
        g.drawImage(img, x0 + tok.x + m.bx * size, baseline - m.by * size, m.w * size, m.h * size);
        g.shadowColor = "transparent";
      } else {
        g.font = ruleFont(tok, size);
        if (outline) {
          g.lineJoin = "round";
          g.strokeStyle = "#140826";
          g.lineWidth = size * 0.16;
          g.shadowColor = "rgba(0,0,0,0.6)";
          g.shadowBlur = size * 0.15;
          g.strokeText(tok.text, x0 + tok.x, baseline);
          g.shadowColor = "transparent";
        }
        g.fillStyle = tok.color || "#fff";
        g.fillText(tok.text, x0 + tok.x, baseline);
      }
    }
    baseline += lh;
  }
  g.letterSpacing = "0px";
}

// Recolour the grey frame finish around the chosen colour. The frame's own body brightness (the
// median of its opaque pixels) becomes the chosen colour; brighter detail goes toward white and
// darker detail toward black, scaled by the finish's strength (1 = the grey frame's own contrast,
// 2 = the pattern lines stand out clearly on any colour). Each finish has its own: the foil's
// rainbow swirls are already strong, so it is recoloured more gently. Each channel is mapped on its
// own, so the foil keeps its iridescent highlights.
// scales / webs: made from tools/finish_sources/ with tools/make_finish.py (see README)
// Each finish's default; the editor's Strength slider (0-3) starts at it and can change it per card.
export const FINISH_STRENGTH = { plain: 1, pattern: 1.5, foil: 1, scales: 1.5, webs: 1.5 };
const MAX_FINISH_STRENGTH = 3;
// a card's strength: its own value (clamped to 0..3), or the finish's default
export function finishStrength(finish, value) {
  const n = Number(value);
  return value !== undefined && value !== null && value !== "" && Number.isFinite(n)
    ? Math.min(MAX_FINISH_STRENGTH, Math.max(0, Math.round(n * 10) / 10))
    : FINISH_STRENGTH[finish] ?? 1;
}
// The thin outline (stroke) on custom colours: a darker version of the frame colour, 80% see-through
// (over the card's own base).
const STROKE_DARKEN = 0.6; // outline brightness compared to the frame colour
const STROKE_ALPHA = 0.2;  // 20% opaque = 80% transparent
// Tinting reads and writes every pixel of the full-size frame, so the last few results are kept
// (keyed by frame image, colours, strength and size): re-renders for other edits reuse them.
// Two-tone: the frame's darker detail (pattern lines, scale / web outlines, edge shading) fades toward
// the second colour instead of black. Black, the default, is the plain one-colour look.
const tintCache = new Map();
function tintFrame(frame, color, stroke, finish, color2 = "#000000", strengthValue, width = frame.width, height = frame.height) {
  const strength = finishStrength(finish, strengthValue);
  const dark = isHexColor(color2) ? color2 : "#000000";
  const key = `${frame.src}|${color}|${dark}|${stroke ? 1 : 0}|${strength}|${width}x${height}`;
  if (!tintCache.has(key)) {
    tintCache.set(key, tintFramePixels(frame, color, stroke, strength, dark, width, height));
    if (tintCache.size > 8) tintCache.delete(tintCache.keys().next().value);
  }
  return tintCache.get(key);
}
function tintFramePixels(frame, color, stroke, strength, color2, width, height) {
  const tinted = canvas(width, height);
  const ctx = tinted.getContext("2d");
  ctx.drawImage(frame, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, tinted.width, tinted.height);
  const data = pixels.data;
  // the stroke mask (alpha = how much of each pixel is outline), at the same size
  let strokeData = null;
  if (stroke) {
    const sc = canvas(width, height).getContext("2d");
    sc.drawImage(stroke, 0, 0, width, height);
    strokeData = sc.getImageData(0, 0, width, height).data;
  }
  // body brightness: median grey level of the opaque pixels
  const hist = new Uint32Array(256);
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue;
    hist[Math.round((data[i] + data[i + 1] + data[i + 2]) / 3)]++;
    count++;
  }
  let ref = 255;
  for (let v = 0, seen = 0; v < 256; v++) {
    seen += hist[v];
    if (seen * 2 >= count) { ref = v; break; }
  }
  ref /= 255;
  const rgb = [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16));
  const rgb2 = [1, 3, 5].map((offset) => parseInt(color2.slice(offset, offset + 2), 16));
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    // 1 = outline: darker frame colour (boosted so its soft edge against the body leaves no seam)
    const k = strokeData ? Math.min(1, (strokeData[i + 3] / 255) * 4) : 0;
    for (let channel = 0; channel < 3; channel++) {
      const grey = data[i + channel];
      const d = (grey / 255 - ref) * strength;
      const base = rgb[channel];
      // lighter than the body: toward white; darker: toward the second colour (black by default)
      const recoloured = d > 0 ? base + (255 - base) * Math.min(1, d) : base + (rgb2[channel] - base) * Math.min(1, -d);
      data[i + channel] = recoloured * (1 - k) + base * STROKE_DARKEN * k;
    }
    data[i + 3] *= 1 - k * (1 - STROKE_ALPHA);
  }
  ctx.putImageData(pixels, 0, 0);
  return tinted;
}

// every finish is one grey frame, recoloured with the chosen colour (tintFrame)
function loadFrameImage(prefix, finish) {
  return loadImage(gameAsset(`frames/rendered/${prefix}${finish}_grey.png`));
}
// a frame colour as hex: custom colours as they are, the old named colours (silver, gold...) mapped
// to theirs, anything else silver
function frameHex(color) {
  return isHexColor(color) ? color : FRAME_COLORS[Object.hasOwn(FRAME_COLORS, color) ? color : "silver"];
}

// A card is two independent choices: the border (normal, or the thin "low profile" one) and the art
// layout, i.e. the game's art mask: how far the art reaches under the border and where the info
// panel sits. Older cards only had "fullArt", which meant thin border + low-profile layout.
const BORDERS = { normal: "Normal", thin: "Thin" };
export const LAYOUT_NAMES = {
  standard: "Standard", noinset: "NoInset", lowprofile: "LowProfile", ghost: "Ghost", noframe: "NoFrame", alt: "Alt",
};
function cardStyle(s) {
  const thin = Object.hasOwn(BORDERS, s.border) ? s.border === "thin" : !!s.fullArt;
  const layout = Object.hasOwn(LAYOUT_NAMES, s.layout) ? s.layout : s.fullArt ? "lowprofile" : "standard";
  return { thin, layout };
}

export async function drawFinishPreview(target, { type, form, frameColor, frameColor2, ...style }, finish) {
  const { thin } = cardStyle(style);
  const prefix = `${type}${thin ? "_full" : ""}_`;
  const [shape, frame, stroke] = await Promise.all([
    loadImage(gameAsset(`frames/rendered/${prefix}shape.png`)),
    loadFrameImage(prefix, finish),
    loadImage(gameAsset(`frames/rendered/${prefix}stroke.png`)),
  ]);
  if (!shape || !frame) return;
  const { width, height } = target;
  const ctx = target.getContext("2d");
  ctx.drawImage(shape, 0, 0, width, height);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = thin && form === "art" ? frameHex(frameColor) : FRAME_BG;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "source-over";
  const layer = tintFrame(frame, frameHex(frameColor), stroke, finish, frameColor2, undefined, width, height);
  ctx.drawImage(layer, 0, 0, width, height);
}

// The set line printed on the Art card (e.g. "M&L #013"); the slab label has its own, longer one
// (setLine, e.g. "Myths & Legends Alpha Edition"). Older cards had only setLine, used for both.
function cardSetLine(s) {
  return (s.cardSetLine ?? s.setLine ?? "").toUpperCase();
}

// the card's rarity: the one picked, or Auto (Legendary cards: legendary, the rest: common)
export function cardRarity(s) {
  return RARITIES.has(s.rarity) ? s.rarity : s.legendary ? "legendary" : "common";
}

// ---------- the card ----------
async function renderCard(s) {
  const type = s.type === "spell" ? "spell" : "unit";
  const customColor = frameHex(s.frameColor);
  const finish = Object.hasOwn(FRAME_FINISHES, s.frameFinish) ? s.frameFinish : "plain";
  const align = ALIGNMENTS[s.alignment] || ALIGNMENTS.none;
  const { thin, layout } = cardStyle(s);
  const F = (p) => gameAsset("frames/rendered/" + p);
  const FT = thin ? `${type}_full_` : `${type}_`;
  // art mask files: <type>[_legendary | _full | _<layout>]_<view>_artmask.png (_full = LowProfile;
  // the game has no Spell Alt mask, so it falls back to LowProfile)
  const maskType = `${type}${
    layout === "standard" ? (s.legendary && !thin ? "_legendary" : "")
    : layout === "lowprofile" || (layout === "alt" && type === "spell") ? "_full"
    : "_" + layout}`;
  const maskFile = (view) => gameAsset(`frames/${maskType}_${view}_artmask.png`);
  const standard = layout === "standard";
  // Four forms, as in the game: every frame skin has an Info view (rules box, stats) and an Art
  // view (nameplate logo, credits, rarity icon), and the border is normal or thin.
  //   info + normal = hand    info + thin = full
  //   art + normal  = inspect art + thin  = artView (printed promo look)
  const artForm = s.form === "art";
  const artView = thin && artForm;
  const inspect = !thin && artForm;
  const hand = !thin && !artForm;
  const stats = s.showStats && !artForm;
  // NoFrame Thin: no border and no frame colour at all, just the art (transparent wherever it ends)
  const bare = thin && layout === "noframe";
  const showFrame = !bare && (!thin || stats || artView);
  // Frame break, each form with its own switch (the Art form's is on unless turned off). Both use the
  // break mask (everything above the bottom plate); on the Info form the text box is drawn again over
  // the character, so it breaks out over the border but stays behind the text box.
  const breakView = (artForm ? s.frameBreakArt !== false : !!s.frameBreak) ? "break" : null;
  const showEditionBadge = (artForm ? s.showEdition !== false : !!s.showEditionInfo) && !!s.edition;
  const C = (p) => gameAsset("core/" + p + ".png");

  const rarity = cardRarity(s);
  const [shape, artMask, inspectMask, infoPanelMask, frame, bg, fgUnder, fg, nameImg, gem, power, health, separator, subtype, editionBadge, rarityIcon, breakMask, strokeMask] =
    await Promise.all([
      loadImage(F(`${FT}shape.png`)),
      loadImage(F(`${FT}artmask.png`)),
      // standard Info form: the window minus the panel (the panel is the card base); every other
      // case: the whole window (R), with the panel mask drawn over it on the Info form
      loadImage(maskFile(standard && !artForm ? "info" : "inspect")),
      // the info panel's shape: drawn see-through over the art on the full-art layouts, and over the
      // frame break on every layout
      !artForm && (!standard || breakView) ? loadImage(maskFile("panel")) : null,
      showFrame ? loadFrameImage(FT, finish) : null,
      loadImage(s.mainImage),
      loadImage(s.foregroundImage),
      breakView ? loadImage(s.frameBreakImage) : null,
      loadImage(s.titleImage),
      loadImage(C(s.legendary ? "CardIcon_Mana_Legendary" : "CardIcon_Mana")),
      loadImage(C("CardIcon_Power")),
      loadImage(C("CardIcon_Health")),
      loadImage(C("CardInfo_Separator")),
      align.sprite ? loadImage(C(align.sprite)) : null,
      showEditionBadge ? loadImage(gameAsset("frames/Edition_Badge.png")) : null,
      artForm ? loadImage(gameAsset(`icons/rarity_${rarity}.png`)) : null,
      breakView && s.frameBreakImage ? loadImage(maskFile(breakView)) : null,
      showFrame ? loadImage(F(`${FT}stroke.png`)) : null,
    ]);

  const panelMask = standard ? null : infoPanelMask;
  const out = canvas();
  const g = out.getContext("2d");
  if (!shape || (showFrame && !frame)) {
    g.fillStyle = "#222";
    g.fillRect(0, 0, CARD_W, CARD_H);
    g.fillStyle = "#fff";
    g.font = "bold 50px sans-serif";
    g.fillText("Game assets missing: run tools/render_frames.py", 60, 1000);
    return out;
  }

  // 1. card-shaped base in the frame's background colour (none for NoFrame Thin: transparent)
  if (!bare) {
    g.drawImage(shape, OX, OX, QUAD_W, QUAD_H);
    g.globalCompositeOperation = "source-in";
    // thin border: the margin around the art window is the frame colour on both forms, so the Info
    // card's border matches the Art card's (normal border: the dark panel colour, as in the game)
    g.fillStyle = thin ? customColor : s.panelColor || FRAME_BG;
    g.fillRect(0, 0, CARD_W, CARD_H);
    g.globalCompositeOperation = "source-over";
  }
  const frameLayer = frame ? tintFrame(frame, customColor, strokeMask, finish, s.frameColor2, s.finishStrength) : frame;
  // The thin (low-profile) frame sits behind the artwork on both forms, so the art covers it where
  // the style's window reaches (Ghost, NoFrame) and both forms show the same border.
  if (thin && frameLayer) g.drawImage(frameLayer, OX, OX, QUAD_W, QUAD_H);

  // the Info form's text box: the panel mask in the text box colour
  let infoPanelLayer = null;
  const infoPanel = () => {
    if (!infoPanelLayer) {
      infoPanelLayer = canvas();
      const pg2 = infoPanelLayer.getContext("2d");
      pg2.drawImage(infoPanelMask, OX + (QUAD_W - QUAD_H) / 2, OX, QUAD_H, QUAD_H);
      pg2.globalCompositeOperation = "source-in";
      pg2.fillStyle = s.panelColor || FRAME_BG;
      pg2.fillRect(0, 0, CARD_W, CARD_H);
    }
    return infoPanelLayer;
  };

  // 2. art, clipped to the art window and faded out above the info panel
  //    (full art: no fade, a translucent info square behind the text instead)
  let artRect = null;
  // where the art stops above the info panel (a hard cut, so the frame break is cut where the art ends)
  const panelTop = thin ? -1 + L.info.h : inspect ? L.inspect.panelTop : L.hand.panelTop;
  {
    const art = canvas();
    const ag = art.getContext("2d");
    if (bg) artRect = drawCover(ag, bg, s.zoom, s.offsetX, s.offsetY);
    // foreground: extra art drawn over the main image, still inside the frame
    if (fgUnder && artRect) ag.drawImage(fgUnder, artRect.x, artRect.y, artRect.w, artRect.h);
    ag.globalCompositeOperation = "destination-in";
    // ArtView: the LowProfile window (R), which stops at the dark bottom plate; if the mask
    // isn't extracted, the art fills the card shape inside a thin border
    if (artView && !inspectMask) {
      const b = U(L.artView.border);
      ag.drawImage(shape, OX + b, OX + b, QUAD_W - 2 * b, QUAD_H - 2 * b);
    } else if (inspectMask) {
      // bordered forms: the art shader's FrameMask, mapped onto the square art quad at its
      // resting place, so it stays put when the image is zoomed or moved. Art form: window
      // (R). Info form: card interior minus the info panel (R - B, panel with chamfered corners).
      ag.drawImage(inspectMask, OX + (QUAD_W - QUAD_H) / 2, OX, QUAD_H, QUAD_H);
    } else ag.drawImage(artMask, OX, OX, QUAD_W, QUAD_H);
    // Info form of the full-art layouts: the game's info panel shape over the art, as see-through as
    // the slider says (from the panel mask, so it is the game's shape for every layout)
    if (panelMask && s.infoPanel !== false) {
      ag.globalCompositeOperation = "source-over";
      ag.globalAlpha = s.panelOpacity ?? L.info.opacity;
      ag.drawImage(infoPanel(), 0, 0);
      ag.globalAlpha = 1;
    }
    if (standard && !inspectMask && bg && s.infoPanel !== false) {
      ag.clearRect(0, Y(panelTop), CARD_W, CARD_H);
    }
    // normal border: no art under the border itself, so its see-through outline (STROKE_ALPHA)
    // shows the card's base, not the artwork running out past the window
    if (!thin && frame) {
      ag.globalCompositeOperation = "destination-out";
      ag.drawImage(frame, OX, OX, QUAD_W, QUAD_H);
    }
    g.drawImage(art, 0, 0);
  }

  // 3. border
  if (!thin && frameLayer) g.drawImage(frameLayer, OX, OX, QUAD_W, QUAD_H);

  // 5. Frame break: the character can extend into the canvas padding (Art form; on the Info form
  //    only if asked, and then never over the info panel).
  if (fg) {
    // in the slab the character may rise past the card's padding up to the top of the case, so it
    // gets extra room above the card (kept on the canvas for renderSlab, which draws it over the label)
    const rise = s.slab ? U(SLAB_RISE) : 0;
    const pop = canvas(CARD_W, CARD_H + rise);
    const pg = pop.getContext("2d");
    pg.translate(0, rise);
    if (artRect) {
      pg.drawImage(fg, artRect.x, artRect.y, artRect.w, artRect.h);
    } else {
      drawCover(pg, fg, s.zoom, s.offsetX, s.offsetY);
    }
    if (breakMask) {
      // The mask protects the bottom plate. Apply it below the top padding so the
      // character can still extend above the card.
      pg.beginPath();
      pg.rect(0, OX, CARD_W, CARD_H - OX);
      pg.clip();
      pg.globalCompositeOperation = "destination-in";
      pg.drawImage(breakMask, OX + (QUAD_W - QUAD_H) / 2, OX, QUAD_H, QUAD_H);
    } else if (inspect) {
      pg.clearRect(0, Y(panelTop), CARD_W, CARD_H);
    }
    // Info form: the text box stays over the character. The break is removed inside the text box's
    // shape (the art under it is already behind the text box, as see-through as the slider says) and,
    // from the row where the text box reaches its full width, across the whole card, so the border
    // beside the text box stays clean (above it, around its chamfered top, it still breaks out)
    if (!artForm && infoPanelMask && s.infoPanel !== false) {
      pg.globalCompositeOperation = "destination-out";
      pg.drawImage(infoPanel(), 0, 0);
      const fullRow = panelFullWidthRow(infoPanelMask);
      if (fullRow != null) pg.fillRect(0, OX + fullRow * QUAD_H, CARD_W, CARD_H);
    }
    pg.globalCompositeOperation = "source-over";
    g.drawImage(pop, 0, -rise);
    if (rise) out.frameBreak = { canvas: pop, rise };
  }

  // 6. mana gem: over the border and the frame break on the Info form (kept for renderSlab, which
  //    draws it over the case where it overhangs the card)
  if (stats) {
    const gemLayer = canvas();
    const gg = gemLayer.getContext("2d");
    const font = L.mana.font;
    const shadow = L.mana.shadow;
    const gs = s.legendary ? L.mana.sizeLegendary : L.mana.size;
    // both gem sprites are 256 x 256 in the game (gs is that square); the extracted PNGs are trimmed
    // to what they draw (the plain gem to 214 x 254, centred), so scale them per source pixel; drawn
    // as a square, the plain gem came out ~19% too wide
    const gp = gs / 256;
    if (gem) place(gg, gem, L.mana.x, L.mana.y, gem.width * gp, gem.height * gp);
    // the cost number as the game draws it (TMP-Mana): Montserrat Black (TMP size 2.5, which with that
    // font asset comes out about half the gem tall: matched by eye to game captures), character spacing
    // -5, white with a thick dark edge (the game's underlay; L.mana.shadow can push it down and to the
    // left, set to 0 by eye against game captures)
    const cost = String(s.cost ?? "");
    const cx = X(L.mana.x), cy = Y(L.mana.y) + U(0.008);
    // a long cost (10 and up) shrinks to fit inside the gem
    let fs = U(font);
    // (fit the drawn number, outline and shadow included, in the inner part of the gem)
    const fit = U((gem ? gem.width * gp : gs) * 0.72);
    const edge = (f) => U(0.045) * (f / U(font)) + U(shadow);
    for (let i = 0; i < 3; i++) {
      gg.font = `900 ${fs}px Montserrat, sans-serif`;
      gg.letterSpacing = `${fs * L.mana.spacing}px`;
      const w = gg.measureText(cost).width + edge(fs);
      if (w > fit) fs *= fit / w;
    }
    const k = fs / U(font); // outline and shadow shrink with the number
    gg.textAlign = "center";
    gg.textBaseline = "middle";
    const sh = U(shadow) * k;
    outlined(gg, cost, cx - sh, cy + sh, "#05000a", "#05000a", U(0.045) * k);
    outlined(gg, cost, cx, cy, "#fff", "#05000a", U(0.02) * k);
    g.drawImage(gemLayer, 0, 0);
    if (s.slab) out.gem = gemLayer;
  }


  // 7. name. Info form (with or without border): the game prints every name the same way, in
  //    the same place and size (Montserrat Black, white, soft shadow), so the title controls
  //    (font, colours, name image, zoom, height) don't apply to it; long names shrink to fit.
  //    Art form: the nameplate logo, or the name as styled text, with those controls.
  if (!artForm) {
    if (s.name) drawGameTitle(g, s.name, U(L.hand.nameFont), L.hand.nameY, U(L.name.w));
  } else {
    const nameY = (artView ? L.artView.nameY : L.inspect.nameY) + s.nameOffsetY / PX;
    const plateW = artView ? L.artView.plateW : L.inspect.plateW;
    const nameScale = plateW / L.name.plateW;
    if (nameImg) {
      const w = U(plateW) * s.nameZoom;
      const h = (nameImg.height / nameImg.width) * w;
      g.drawImage(nameImg, X(0) - w / 2, Y(nameY) - h / 2, w, h);
      // kept for renderSlab, which draws the parts of the logo past the card's edges over the case
      if (s.slab) out.nameLogo = { img: nameImg, x: X(0) - w / 2, y: Y(nameY) - h / 2, w, h };
    } else if (s.name && s.nameFont === GAME_NAME_FONT) {
      drawGameTitle(g, s.name, U(L.hand.nameFont) * s.nameZoom * nameScale, nameY, U(plateW));
    } else if (s.name) {
      let size = U(0.2) * s.nameZoom * nameScale;
      g.font = `${size}px "${s.nameFont}"`;
      const mw = g.measureText(s.name).width;
      if (mw > U(plateW)) size *= U(plateW) / mw;
      g.font = `${size}px "${s.nameFont}"`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.shadowColor = "rgba(0,0,0,0.6)";
      g.shadowBlur = 16;
      g.shadowOffsetY = 6;
      outlined(g, s.name, X(0), Y(nameY), s.nameColor, s.nameOutlineColor, size * 0.18);
      g.shadowColor = "transparent";
      g.shadowBlur = g.shadowOffsetY = 0;
      outlined(g, s.name, X(0), Y(nameY), s.nameColor, null, 0);
    }
  }

  // 8a. edition badge (the game's SPR_Edition pill): one element, at the same place and size on both
  //     forms (each form has its own switch in Card Details); a spell has it in the indent at the
  //     bottom of its text box
  if (editionBadge) {
    const spell = type === "spell" ? L.artView.spell : null;
    const e = L.artView.edition;
    const ex = spell ? spell.editionX : e.x;
    const ey = spell ? spell.editionY : e.y;
    const pill = canvas(U(e.w), U(e.h));
    const pg = pill.getContext("2d");
    pg.drawImage(editionBadge, 0, 0, pill.width, pill.height);
    pg.globalCompositeOperation = "source-in";
    pg.fillStyle = "rgba(24,22,30,0.92)";
    pg.fillRect(0, 0, pill.width, pill.height);
    g.drawImage(pill, X(ex) - pill.width / 2, Y(ey) - pill.height / 2);
    g.font = `800 ${U(e.font)}px Montserrat, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#fff";
    g.letterSpacing = `${U(e.spacing)}px`;
    g.fillText(s.edition.toUpperCase(), X(ex), Y(ey) + U(0.003));
    g.letterSpacing = "0px";
  }

  // 8b. separator, or the Good/Evil tag that sits on it (not in ArtView)
  if (artView) {
    // card info block, as on the printed full-art promos
    const ci = spellCredits(L.artView.cardInfo, type);
    const lines = [
      cardSetLine(s),
      s.illustrator ? `ILLUS // ${s.illustrator}` : "",
      s.footer || "",
    ];
    g.font = `700 ${U(ci.font)}px Montserrat, sans-serif`;
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.shadowColor = "rgba(0,0,0,0.8)";
    g.shadowBlur = U(0.01);
    g.fillStyle = s.artFooterColor ?? "#fff";
    lines.filter(Boolean).forEach((t, i) => g.fillText(t, X(ci.x), Y(ci.y[i]))); // no gaps for empty lines
    drawRarity(g, rarityIcon, g.fillStyle, type);
    g.shadowColor = "transparent";
  } else if (inspect) {
    // credits on the bottom border, set symbol on the right
    const c = spellCredits(L.inspect.credits, type);
    const lines = [cardSetLine(s), s.illustrator ? `ILLUS // ${s.illustrator}` : "", s.footer || ""];
    g.font = `700 ${U(c.font)}px Montserrat, sans-serif`;
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillStyle = s.artFooterColor ?? c.color;
    lines.filter(Boolean).forEach((t, i) => g.fillText(t, X(c.x), Y(c.y[i])));
    drawRarity(g, rarityIcon, g.fillStyle, type);
  } else if (subtype) {
    place(g, subtype, 0, L.subtype.y, L.subtype.w, L.subtype.h);
    g.font = `700 ${U(L.subtype.font)}px Montserrat, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const ty = Y(L.subtype.y) + U(0.004);
    if (s.alignment === "both") {
      outlined(g, "Good", X(-L.subtype.split), ty, GOOD_COLOR, null, 0);
      outlined(g, "Evil", X(L.subtype.split), ty, EVIL_COLOR, null, 0);
    } else {
      outlined(g, align.label, X(0), ty, s.alignment === "good" ? GOOD_COLOR : EVIL_COLOR, null, 0);
    }
  } else if (separator) {
    place(g, separator, 0, L.separator.y, L.separator.w, L.separator.h);
  }

  // 9. rules text
  if (!artForm)
    await drawRules(g, s.description || "", !standard && (s.panelOpacity ?? 0) < 0.6, hand ? L.hand.rules : L.rules);

  // 10. stats (the mana gem is drawn earlier, over the frame break)
  if (stats) {
    if (type === "unit") {
      // no stat band (the purple CardIcon_Base block) on either border: the numbers sit straight on
      // the panel or the art, with their own dark outline
      place(g, power, L.power.icon.x, L.power.icon.y, L.power.icon.w, L.power.icon.h);
      place(g, health, L.health.icon.x, L.health.icon.y, L.health.icon.w, L.health.icon.h);
      // see L.statText: underlay, then outline, then the (slightly bolder) white face
      const em = U(L.power.font), T = L.statText, ink = "#05000a";
      g.font = `700 ${em}px Montserrat, sans-serif`;
      g.textBaseline = "middle";
      const stat = (text, x, y) => {
        outlined(g, text, x + T.dx * em, y + T.dy * em, ink, ink, 2 * T.underlay * em);
        outlined(g, text, x, y, ink, ink, 2 * T.outline * em);
        outlined(g, text, x, y, "#fff", "#fff", 2 * T.face * em);
      };
      g.textAlign = "right";
      stat(String(s.power ?? ""), X(L.power.textRight), Y(L.power.y));
      g.textAlign = "left";
      stat(String(s.health ?? ""), X(L.health.textLeft), Y(L.health.y));
    }
  }
  if (s.slab) out.cardShape = shape; // for renderSlab: the card's own outline, which its overlay leaves alone
  return out;
}

// Where a panel mask reaches its full width (below its chamfered top corners), as a fraction of the
// mask's height (the mask is square and spans the card's height); cached per mask
const panelRows = new Map();
function panelFullWidthRow(mask) {
  if (!panelRows.has(mask.src)) {
    const n = 512;
    const c = canvas(n, n);
    const cg = c.getContext("2d");
    cg.drawImage(mask, 0, 0, n, n);
    const a = cg.getImageData(0, 0, n, n).data;
    const widths = [];
    for (let y = 0; y < n; y++) {
      let left = -1, right = -1;
      for (let x = 0; x < n; x++) if (a[(y * n + x) * 4 + 3] > 127) { if (left < 0) left = x; right = x; }
      widths.push(left < 0 ? 0 : right - left + 1);
    }
    const max = Math.max(...widths);
    const row = max ? widths.findIndex((w) => w >= max * 0.98) : -1;
    panelRows.set(mask.src, row < 0 ? null : row / n);
  }
  return panelRows.get(mask.src);
}

// The game's card-name style (TMP name field, Font_Body_Montserrat-Black): white with a soft
// drop shadow, centred on y, shrunk to fit maxW
function drawGameTitle(g, text, size, y, maxW) {
  g.font = `900 ${size}px Montserrat, sans-serif`;
  const mw = g.measureText(text).width;
  if (mw > maxW) size *= maxW / mw;
  g.font = `900 ${size}px Montserrat, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = "rgba(8,2,16,0.75)";
  g.shadowBlur = size * 0.12;
  g.shadowOffsetY = size * 0.05;
  g.fillStyle = "#fff";
  g.fillText(text, X(0), Y(y));
  g.shadowColor = "transparent";
  g.shadowBlur = g.shadowOffsetY = 0;
}

// The Art card's credits lines, moved for a spell like the game's spell frame skins move them
function spellCredits(c, type) {
  if (type !== "spell") return c;
  const d = L.artView.spell;
  return { ...c, x: c.x + d.creditsDx, y: c.y.map((y) => y + d.creditsDy) };
}

// Rarity symbol of the Art form (prefab SPR_Rarity): the game's white sprite, tinted (a little higher
// on a spell)
function drawRarity(g, icon, color, type) {
  if (!icon) return;
  const r = type === "spell" ? { ...L.inspect.rarity, y: L.inspect.rarity.y + L.artView.spell.rarityDy } : L.inspect.rarity;
  const tint = canvas(U(r.size), U(r.size));
  const tg = tint.getContext("2d");
  tg.drawImage(icon, 0, 0, tint.width, tint.height);
  tg.globalCompositeOperation = "source-in";
  tg.fillStyle = color;
  tg.fillRect(0, 0, tint.width, tint.height);
  g.drawImage(tint, X(r.x) - tint.width / 2, Y(r.y) - tint.height / 2);
}

// ---------- slab (collector case) ----------
// The game's graded slab (CardSlab3D), flattened by tools/render_slab.py into layers:
// slab_body_<type> (back shell + insert, behind the card), label_<style>, slab_front (front
// shell + locks), and layout.json with the card centre and the label text anchors.
// Label text follows the prefab's TextMeshPro objects (TMP- Card Name / Tier / Set / Serial Number,
// TMP-GradeDescriptor): Montserrat Bold, ink rgb(52,20,101), tight letter spacing. The grade number
// (TMP-Grade) is the game's Oswald Bold (font asset Font_Oswald-Bold).
const SLAB_LABELS = new Set(["holo", "white", "black", "blackholo"]);
const SLAB_RISE = 0.5; // room above the card for the frame break in the slab (card units: up to the case top)
const TMP_EM = 0.11; // TMP font size -> em in card units (measured against the Alpha Edition promo slab)

// Coloured case: the game has no coloured slab texture (every CardSlab_* is clear/silver and every slab
// material is untinted), so the colour is ours: the clear layers' greys mapped by brightness onto a ramp
// built from the one picked colour (shadows darker, highlights towards white). Coloured pixels (the
// magenta trim) keep their colour. Default: gold.
const SLAB_GOLD = "#eeaa2e";
// brightness stop -> [scale of the colour, mix towards white]
const CASE_RAMP = [[0, 0.3, 0], [0.3, 0.82, 0], [0.5, 1, 0], [0.7, 1, 0.4], [0.88, 1, 0.7], [1, 1, 0.9]];
const caseTintCache = new Map(); // "colour" -> Map(img -> tinted canvas); only the newest few colours
function tintLayer(img, hex) {
  if (!img) return img;
  if (!caseTintCache.has(hex)) {
    if (caseTintCache.size >= 4) caseTintCache.delete(caseTintCache.keys().next().value);
    caseTintCache.set(hex, new Map());
  }
  const byImg = caseTintCache.get(hex);
  if (byImg.has(img)) return byImg.get(img);
  const base = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const stops = CASE_RAMP.map(([t, k, w]) => [t, base.map((v) => v * k + (255 - v * k) * w)]);
  const lut = new Uint8ClampedArray(256 * 3); // brightness -> tint
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 1;
    while (k < stops.length - 1 && stops[k][0] < t) k++;
    const [t0, c0] = stops[k - 1], [t1, c1] = stops[k];
    const f = (t - t0) / (t1 - t0);
    for (let j = 0; j < 3; j++) lut[i * 3 + j] = c0[j] + (c1[j] - c0[j]) * f;
  }
  const c = canvas(img.width, img.height);
  const g = c.getContext("2d");
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3]) continue;
    const r = p[i], gg = p[i + 1], b = p[i + 2];
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    const w = Math.max(0, 1 - (mx ? (mx - mn) / mx : 0) * 2.5); // grey: all tint; saturated: untouched
    if (!w) continue;
    const l = Math.min(255, Math.round((0.299 * r + 0.587 * gg + 0.114 * b) * 1.25)); // lift: the clear case is dim
    p[i] = r + (lut[l * 3] - r) * w;
    p[i + 1] = gg + (lut[l * 3 + 1] - gg) * w;
    p[i + 2] = b + (lut[l * 3 + 2] - b) * w;
  }
  g.putImageData(d, 0, 0);
  byImg.set(img, c);
  return c;
}

async function renderSlab(card, s) {
  const S = (p) => gameAsset("slab/" + p);
  const style = SLAB_LABELS.has(s.slabLabel) ? s.slabLabel : "holo";
  if (!layoutCache) layoutCache = fetch(S("layout.json")).then((r) => r.json()).catch(() => null);
  let [L2, body, label, front] = await Promise.all([
    layoutCache,
    loadImage(S(`slab_body_${s.type === "spell" ? "spell" : "unit"}.png`)),
    loadImage(S(`label_${style}.png`)),
    loadImage(S("slab_front.png")),
  ]);
  if (!L2 || !body) return card; // slab layers not extracted: show the bare card
  if (s.slabCase === "color" || s.slabCase === "gold") {
    const hex = /^#[0-9a-f]{6}$/i.test(s.slabCaseColor || "") ? s.slabCaseColor : SLAB_GOLD;
    body = tintLayer(body, hex);
    front = tintLayer(front, hex);
  }
  const out = canvas(L2.width, L2.height);
  const g = out.getContext("2d");
  g.drawImage(body, 0, 0);
  // the card quad is centred on the prefab origin; the card canvas has OX padding around the quad
  g.drawImage(card, L2.card.cx - QUAD_W / 2 - OX, L2.card.cy - QUAD_H / 2 - OX);
  if (label) g.drawImage(label, 0, 0);

  const T = L2.text;
  const ink = style.startsWith("black") ? "#ffffff" : L2.colors.ink;
  const px = (size) => size * TMP_EM * L2.pxPerUnit;
  g.fillStyle = ink;
  g.textBaseline = "middle";
  const line = (t, a, weight = 700, spacing = -0.08, maxW = T.maxWidth, family = "Montserrat") => {
    if (!t) return;
    let size = px(a.size);
    const set = () => {
      g.font = `${weight} ${size}px ${family}, sans-serif`;
      g.letterSpacing = `${spacing * size}px`;
    };
    set();
    // TMP auto-size: shrink until it fits (down to 40%)
    while (g.measureText(t).width > maxW && size > px(a.size) * 0.4) {
      size *= 0.95;
      set();
    }
    g.fillText(t, a.x, a.y);
  };
  g.textAlign = "left";
  line((s.name || "").toUpperCase(), T.name);
  // the tier line: the text typed in Rarity label, or (left empty) the rarity, as in the game
  line((s.tierLabel?.trim() || cardRarity(s)).toUpperCase(), T.tier);
  line((s.setLine || "").toUpperCase(), T.set);
  g.textAlign = "center";
  const foil = (s.grade || "").trim() === "10" ? await gradeFoil(g, T.grade, px(T.grade.size)) : null;
  if (foil) g.fillStyle = foil;
  line(s.grade || "", T.grade, 700, -0.06, px(T.grade.size) * 2.2, "Oswald"); // TMP spacing -6
  g.fillStyle = ink;
  // the grade name: the text typed in Grade label, or (left empty) the game's name for the grade
  line((s.gradeLabel?.trim() || gradeName(s.grade)).toUpperCase(), T.gradeLabel, 700, -0.08, px(3.9));
  if (s.serial) {
    g.save();
    g.translate(T.serial.x, T.serial.y);
    g.rotate(-Math.PI / 2); // reads bottom to top, like the game's serial number
    line(`#${s.serial}`.toUpperCase(), { ...T.serial, x: 0, y: 0 }, 700, -0.08, 0.27 * L2.pxPerUnit);
    g.restore();
  }
  g.letterSpacing = "0px";
  if (front) g.drawImage(front, 0, 0);
  // frame break and name logo: their parts outside the card (above it or past its sides) go over the
  // label and the case, so the slab doesn't cut them off (on the card itself they stay as drawn there,
  // the logo over the character)
  if (card.frameBreak || card.nameLogo || card.gem) {
    const cardLeft = L2.card.cx - QUAD_W / 2; // the card quad on the slab
    const cardTop = L2.card.cy - QUAD_H / 2;
    const over = canvas(out.width, out.height);
    const og = over.getContext("2d");
    if (card.frameBreak) {
      const { canvas: pop, rise } = card.frameBreak;
      og.drawImage(pop, cardLeft - OX, cardTop - OX - rise);
    }
    if (card.gem) og.drawImage(card.gem, cardLeft - OX, cardTop - OX);
    if (card.nameLogo) {
      const { img, x, y, w, h } = card.nameLogo;
      og.drawImage(img, cardLeft - OX + x, cardTop - OX + y, w, h);
    }
    // everything but the card itself: cut out its real shape (not its rectangle, whose rounded corners
    // and margins hold the case's inner edge)
    og.globalCompositeOperation = "destination-out";
    if (card.cardShape) og.drawImage(card.cardShape, cardLeft, cardTop, QUAD_W, QUAD_H);
    else og.fillRect(cardLeft, cardTop, QUAD_W, QUAD_H);
    g.drawImage(over, 0, 0);
  }
  return out;
}
// The grade's name under the number, from the game's CardGradingConfig (DefaultCardGradingConfig):
// each name starts at its MinimumValue, grades run 1 to 10.
const GRADE_NAMES = [[10, "Pristine"], [9, "Mint"], [8, "Near Mint+"], [7, "Near Mint"], [6, "Excellent"],
  [5, "Very Good"], [4, "Good"], [2, "Fair"], [1, "Poor"]];
export function gradeName(grade) {
  const n = parseFloat(grade);
  return Number.isFinite(n) ? GRADE_NAMES.find(([min]) => n >= min)?.[1] ?? "" : "";
}
let layoutCache = null;

// A 10 shows the game's foil grade instead (TMP-Grade-Foil, material Font_Oswald-Bold_Foil, shader
// Text_Foil in "foil replace" mode): the Tex-Gradient-Rainbow_01 ramp (slab/grade_foil.png) in place
// of the ink, in stripes at _Foil_UV_LineRotation -41.27 deg. The game shifts it as the slab tilts;
// here it is frozen: the cyan -> purple -> pink start of the ramp across most of the number,
// then wrapping round to the ramp's green at the far end.
const FOIL_ANGLE = (-41.27 * Math.PI) / 180;
// [position along the number, position in the ramp]: cyan (0) to pink (0.3), then on to green (0.875)
const FOIL_STOPS = [[0, 0], [0.75, 0.3], [1, 0.875]];
let foilRamp = null;
async function gradeFoil(g, a, size) {
  if (!foilRamp) {
    foilRamp = loadImage(gameAsset("slab/grade_foil.png")).then((img) => {
      if (!img) return null;
      const c = canvas(img.width, 1);
      const cg = c.getContext("2d");
      cg.drawImage(img, 0, 0);
      return cg.getImageData(0, 0, img.width, 1).data;
    });
  }
  const ramp = await foilRamp;
  if (!ramp) return null;
  // stripes run at the line rotation, so the colour changes along the perpendicular
  const half = size * 0.6; // about the reach of the two digits, so every colour lands on them
  const dx = Math.sin(-FOIL_ANGLE) * half, dy = Math.cos(-FOIL_ANGLE) * half;
  const grad = g.createLinearGradient(a.x - dx, a.y - dy, a.x + dx, a.y + dy);
  const n = ramp.length / 4;
  const stop = (pos, t) => {
    const j = Math.min(n - 1, Math.round(t * (n - 1))) * 4;
    grad.addColorStop(pos, `rgb(${ramp[j]},${ramp[j + 1]},${ramp[j + 2]})`);
  };
  // the cyan -> pink stretch follows the ramp closely; the last step blends straight to green
  const [[p0, t0], [p1, t1], [p2, t2]] = FOIL_STOPS;
  for (let i = 0; i <= 12; i++) stop(p0 + (i / 12) * (p1 - p0), t0 + (i / 12) * (t1 - t0));
  stop(p2, t2);
  return grad;
}

export async function render(s) {
  await Promise.all(
    [`80px "${s.nameFont}"`, "700 80px Oswald", "900 80px Montserrat", "800 80px Montserrat", "700 80px Montserrat", "400 80px Montserrat",
     "italic 400 80px Montserrat", "italic 700 80px Montserrat"].map((f) => document.fonts.load(f).catch(() => {}))
  );
  // each form has its own Slab switch: slab (Art form) and slabInfo (Info form)
  const slab = s.form === "art" ? !!s.slab : !!s.slabInfo;
  s = { ...s, slab };
  let card = await renderCard(s);
  if (slab) card = await renderSlab(card, s);
  if (!s.backgroundColor || s.backgroundColor === "transparent") return card;
  const out = canvas(card.width, card.height);
  const g = out.getContext("2d");
  g.fillStyle = s.backgroundColor;
  g.fillRect(0, 0, out.width, out.height);
  g.drawImage(card, 0, 0);
  return out;
}
