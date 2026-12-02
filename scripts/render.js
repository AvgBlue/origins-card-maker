// Origins TCG custom card renderer.
//
// The card is built by stacking flat layers rendered from the game's own assets
// (tools/render_frames.py + tools/extract_assets.py) at the positions the game's
// card prefab uses. Positions below are in card units, copied from the prefab:
// x across, y up, (0,0) = card centre. The frame quad spans x ±0.7473, y ±1.

export const PX = 1000; // pixels per card unit
const HALF_W = 0.747298;
const PAD = 0.12; // room around the card for parts that overhang it (the winged mana gem)
const OX = PAD * PX;
const QUAD_W = Math.round(HALF_W * 2 * PX); // 1495: the frame quad
const QUAD_H = 2 * PX; // 2000
export const CARD_W = QUAD_W + 2 * OX;
export const CARD_H = QUAD_H + 2 * OX;
// TMP font size -> card units (calibrated so rules text lines match the game's ~0.06 units)
const PT = 0.08;
export const SLAB_W = 1860;
export const SLAB_H = 2900;

const X = (x) => (x + HALF_W) * PX + OX;
const Y = (y) => (1 - y) * PX + OX;
const U = (u) => u * PX;

const GAME = new URL("../res/game/", import.meta.url).href;
export const gameAsset = (p) => GAME + p;

// FrameGradient rows (colour schemes) and finishes rendered by tools/render_frames.py
export const FRAME_COLORS = {
  silver: "Silver", gold: "Gold", brightgold: "Bright gold", purple: "Purple",
  blue: "Blue", green: "Green", red: "Red", grey: "Grey",
};
export const FRAME_FINISHES = { plain: "Plain", pattern: "Pattern", foil: "Foil" };

export const RARITIES = {
  common: { label: "Common" }, rare: { label: "Rare" }, epic: { label: "Epic" }, legendary: { label: "Legendary" },
};

// Good/Evil tag: sprite + label colours from the prefab (SubType-Good / SubType-Evil)
export const ALIGNMENTS = {
  good: { label: "Good", sprite: "CardIcon_Good_Minion" },
  evil: { label: "Evil", sprite: "CardIcon_Evil_Minion" },
  both: { label: "Good & Evil", sprite: "CardIcon_GoodEvil_Minion" },
  none: { label: "None", sprite: null },
};
const GOOD_COLOR = "rgb(29,230,239)";
const EVIL_COLOR = "rgb(239,35,29)";

export const GLYPHS = [
  "Deathtouch", "Defender", "DoubleAttack", "FirstStrike", "Move",
  "Rebirth", "Shield", "Snipe", "Stunned", "Trample",
];

// _FrameBGColor of the frame materials (the purple behind the rules text)
const FRAME_BG = "rgb(37,15,57)";

// Layout from CardRoot_SkinPart / CF00000 frame skins (card units)
const L = {
  mana: { x: -0.564, y: 0.872, size: 0.384, sizeLegendary: 0.59, font: 2.5 * PT },
  statBand: { x: 0, y: -0.791, w: 1.271, h: 0.298 },
  power: { icon: { x: -0.21, y: -0.827, w: 0.209, h: 0.2915 }, textRight: -0.33, y: -0.811, font: 3.15 * PT },
  health: { icon: { x: 0.23, y: -0.826, w: 0.2244, h: 0.2112 }, textLeft: 0.32, y: -0.811, font: 3.15 * PT },
  name: { y: 0.1, w: 1.22, font: 1.05 * PT, plateW: 1.0 },
  separator: { y: -0.105, w: 1.036, h: 0.0264 },
  subtype: { y: -0.105, w: 1.126, h: 0.088, font: 0.77 * PT, split: 0.25 },
  rules: { y: -0.39, w: 1.15, h: 0.48, font: 0.75 * PT },
  legendTag: { unit: { x: -0.464, y: 0.547 }, spell: { x: -0.481, y: 0.552 }, w: 0.4944, h: 0.8883 },
  // Hand view: the art shader fades the art out above the info panel (_ArtFade / _Panel_* values)
  artFadeTop: 0.28,
  artFadeBottom: 0.02,
  // Full-art variants (e.g. C00118 V00050-54, V00200-203): no art fade; the text sits on a
  // translucent rounded "info square" (_InfoSquare_Width_Height_Radius, _InfoPanelOpacity)
  // that rises from the bottom of the card. Width is the half-width; height is from y = -1.
  info: { w: 0.6, h: 1.13, r: 0.03, opacity: 0.94 },
  // Full art with no stats and no rules text: the card's ArtView, as on the printed promos.
  // Measured from the Alpha Edition Dracula promo; edition badge = prefab SPR_Edition (y -0.81).
  artView: {
    nameY: -0.344, plateW: 1.44,
    edition: { y: -0.826, w: 0.3, h: 0.075, font: 0.042 },
    cardInfo: { x: -0.62, y: [-0.872, -0.918, -0.964], font: 0.034 },
  },
  trigger: { y: -0.91, size: 0.229 },
};

// ---------- image cache ----------
const cache = new Map();
export function loadImage(src) {
  if (!src) return Promise.resolve(null);
  if (!cache.has(src)) {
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
// and inline icons as {name} or the game's own <sprite name=name>.
const RULES_FONT = { ascent: 0.968, descent: 0.251, lineHeight: 1.219, charSpacing: -0.06, wordSpacing: 0.12, lineSpacing: -0.1 };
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
export const iconKey = (name) => {
  const k = name.toLowerCase().replace(/[^a-z]/g, "");
  return ICON_ALIASES[k] || k;
};

function tokenize(text, sprites) {
  const tokens = [];
  let bold = false;
  let italic = false;
  const re = /(\*\*|\*|<\/?[bi]>|<sprite\s+name\s*=\s*"?[\w ]+"?\s*>|\{[a-z ]+\}|\n| +)/gi;
  let last = 0;
  const push = (t) => t && tokens.push({ type: "word", text: t, bold, italic });
  for (const m of text.matchAll(re)) {
    push(text.slice(last, m.index));
    last = m.index + m[0].length;
    const t = m[0];
    const tag = t.toLowerCase();
    if (t === "**" || tag === "<b>" || tag === "</b>") bold = tag === "<b>" ? true : tag === "</b>" ? false : !bold;
    else if (t === "*" || tag === "<i>" || tag === "</i>") italic = tag === "<i>" ? true : tag === "</i>" ? false : !italic;
    else if (t === "\n") tokens.push({ type: "br" });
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
async function drawRules(g, text, outline = false) {
  if (!text.trim()) return;
  const sprites = await loadTextSprites();
  const box = { x: X(-L.rules.w / 2), y: Y(L.rules.y + L.rules.h / 2), w: U(L.rules.w), h: U(L.rules.h) };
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
  const blockH = (n, size) => (F.ascent + F.descent + (n - 1) * (F.lineHeight + F.lineSpacing)) * size;
  let size = U(L.rules.font);
  let lines;
  for (; size >= 30; size -= 2) {
    lines = layoutRules(g, tokens, size, box.w, sprites);
    if (blockH(lines.length, size) <= box.h) break;
  }
  const lh = (F.lineHeight + F.lineSpacing) * size;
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
        g.fillText(tok.text, x0 + tok.x, baseline);
      }
    }
    baseline += lh;
  }
  g.letterSpacing = "0px";
}

// ---------- the card ----------
export async function renderCard(s) {
  const type = s.type === "spell" ? "spell" : "unit";
  const color = FRAME_COLORS[s.frameColor] ? s.frameColor : "silver";
  const finish = FRAME_FINISHES[s.frameFinish] ? s.frameFinish : "plain";
  const align = ALIGNMENTS[s.alignment] || ALIGNMENTS.none;
  const full = !!s.fullArt;
  const F = (p) => gameAsset("frames/rendered/" + p);
  const FT = full ? `${type}_full_` : `${type}_`;
  const hasText = !!(s.description || "").trim();
  // full art without stats or rules text = the game's ArtView (printed promo look)
  const artView = full && !s.showStats && !hasText;
  const showFrame = !full || s.showStats;
  const C = (p) => gameAsset("core/" + p + ".png");

  const [shape, artMask, frame, legendTag, bg, fgUnder, fg, nameImg, gem, power, health, band, separator, subtype, editionBadge] =
    await Promise.all([
      loadImage(F(`${FT}shape.png`)),
      loadImage(F(`${FT}artmask.png`)),
      showFrame ? loadImage(F(`${FT}${finish}_${color}.png`)) : null,
      s.legendary && showFrame ? loadImage(gameAsset("frames/Frame_Minion_LegendaryTag_Mask.png")) : null,
      loadImage(s.mainImage),
      loadImage(s.foregroundImage),
      loadImage(s.frameBreakImage),
      loadImage(s.titleImage),
      loadImage(C(s.legendary ? "CardIcon_Mana_Legendary" : "CardIcon_Mana")),
      loadImage(C("CardIcon_Power")),
      loadImage(C("CardIcon_Health")),
      loadImage(C("CardIcon_Base")),
      loadImage(C("CardInfo_Separator")),
      align.sprite ? loadImage(C(align.sprite)) : null,
      artView ? loadImage(gameAsset("frames/Edition_Badge.png")) : null,
    ]);
  const glyphs = await Promise.all((s.glyphs || []).map((k) => loadImage(gameAsset(`icons/glyph_${k}.png`))));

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

  // 1. card-shaped base in the frame's background colour
  g.drawImage(shape, OX, OX, QUAD_W, QUAD_H);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = s.panelColor || FRAME_BG;
  g.fillRect(0, 0, CARD_W, CARD_H);
  g.globalCompositeOperation = "source-over";

  // 2. art, clipped to the art window and faded out above the info panel
  //    (full art: no fade, a translucent info square behind the text instead)
  let artRect = null;
  const panelTop = full ? -1 + L.info.h : L.artFadeTop;
  {
    const art = canvas();
    const ag = art.getContext("2d");
    if (bg) artRect = drawCover(ag, bg, s.zoom, s.offsetX, s.offsetY);
    // foreground: extra art drawn over the main image, still inside the frame
    if (fgUnder && artRect) ag.drawImage(fgUnder, artRect.x, artRect.y, artRect.w, artRect.h);
    if (full && hasText && s.infoPanel !== false) {
      ag.globalAlpha = s.panelOpacity ?? L.info.opacity;
      ag.fillStyle = s.panelColor || FRAME_BG;
      ag.beginPath();
      ag.roundRect(X(-L.info.w), Y(panelTop), U(2 * L.info.w), U(L.info.h) + OX, U(L.info.r));
      ag.fill();
      ag.globalAlpha = 1;
    }
    ag.globalCompositeOperation = "destination-in";
    // ArtView has no bottom plate, so the art fills the whole card shape
    ag.drawImage(artView ? shape : artMask, OX, OX, QUAD_W, QUAD_H);
    if (!full && bg && s.infoPanel !== false) {
      const fade = ag.createLinearGradient(0, Y(L.artFadeTop), 0, Y(L.artFadeBottom));
      fade.addColorStop(0, "rgba(0,0,0,1)");
      fade.addColorStop(1, "rgba(0,0,0,0)");
      ag.fillStyle = fade;
      ag.fillRect(0, 0, CARD_W, Y(L.artFadeBottom));
      ag.clearRect(0, Y(L.artFadeBottom), CARD_W, CARD_H);
    }
    g.drawImage(art, 0, 0);
  }

  // 3. border
  if (frame) g.drawImage(frame, OX, OX, QUAD_W, QUAD_H);

  // 4. legendary corner tag
  if (legendTag) {
    const p = L.legendTag[type];
    place(g, legendTag, p.x, p.y, L.legendTag.w, L.legendTag.h);
  }

  // 5. frame break: character layers above the frame, down to the panel
  if (fg) {
    if (!artRect) artRect = { x: OX, y: OX, w: QUAD_W, h: QUAD_H };
    g.save();
    g.beginPath();
    if (artView) g.rect(0, 0, CARD_W, Y(-1)); // nothing to keep clear: only stay inside the card's height
    else g.rect(0, 0, CARD_W, Y(panelTop));
    g.clip();
    g.drawImage(fg, artRect.x, artRect.y, artRect.w, artRect.h);
    g.restore();
  }

  // 6. keyword glyphs down the right edge
  glyphs.filter(Boolean).forEach((img, i) => {
    const size = U(0.15);
    const cx = X(0.56);
    const cy = Y(0.86) + i * size * 1.15;
    const sc = Math.min(size / img.width, size / img.height);
    g.drawImage(img, cx - (img.width * sc) / 2, cy - (img.height * sc) / 2, img.width * sc, img.height * sc);
  });

  // 7. name: the game's nameplate art, or text
  const nameY = (artView ? L.artView.nameY : L.name.y) + s.nameOffsetY / PX;
  const nameScale = artView ? L.artView.plateW / L.name.plateW : 1;
  if (nameImg) {
    const w = U(L.name.plateW) * s.nameZoom * nameScale;
    const h = (nameImg.height / nameImg.width) * w;
    g.drawImage(nameImg, X(0) - w / 2, Y(nameY) - h / 2, w, h);
  } else if (s.name) {
    let size = U(0.2) * s.nameZoom * nameScale;
    g.font = `${size}px "${s.nameFont}"`;
    const mw = g.measureText(s.name).width;
    const maxW = U(artView ? L.artView.plateW : L.name.w);
    if (mw > maxW) size *= maxW / mw;
    g.font = `${size}px "${s.nameFont}"`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.shadowColor = "rgba(0,0,0,0.6)";
    g.shadowBlur = 16;
    g.shadowOffsetY = 6;
    outlined(g, s.name, X(0), Y(nameY), s.nameColor, s.nameOutlineColor, size * 0.18);
    g.shadowColor = "transparent";
    outlined(g, s.name, X(0), Y(nameY), s.nameColor, null, 0);
  }

  // 8. separator, or the Good/Evil tag that sits on it (not in ArtView)
  if (artView) {
    // edition badge + card info block, as on the printed full-art promos
    if (s.edition) {
      const e = L.artView.edition;
      const pill = canvas(U(e.w), U(e.h));
      const pg = pill.getContext("2d");
      if (editionBadge) pg.drawImage(editionBadge, 0, 0, pill.width, pill.height);
      pg.globalCompositeOperation = "source-in";
      pg.fillStyle = "rgba(24,22,30,0.92)";
      pg.fillRect(0, 0, pill.width, pill.height);
      g.drawImage(pill, X(0) - pill.width / 2, Y(e.y) - pill.height / 2);
      g.font = `800 ${U(e.font)}px Montserrat, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#fff";
      g.letterSpacing = `${U(0.006)}px`;
      g.fillText(s.edition.toUpperCase(), X(0), Y(e.y) + U(0.003));
      g.letterSpacing = "0px";
    }
    const ci = L.artView.cardInfo;
    const lines = [
      [s.setLine, s.serial ? `#${s.serial}` : ""].filter(Boolean).join(" "),
      s.illustrator ? `ILLUS // ${s.illustrator}` : "",
      s.footer || "",
    ];
    g.font = `700 ${U(ci.font)}px Montserrat, sans-serif`;
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.shadowColor = "rgba(0,0,0,0.8)";
    g.shadowBlur = U(0.01);
    g.fillStyle = "#fff";
    lines.forEach((t, i) => t && g.fillText(t, X(ci.x), Y(ci.y[i])));
    g.shadowColor = "transparent";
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
  await drawRules(g, s.description || "", full && (s.panelOpacity ?? 0) < 0.6);

  // 10. stats
  if (s.showStats) {
    if (type === "unit") {
      place(g, band, L.statBand.x, L.statBand.y, L.statBand.w, L.statBand.h);
      place(g, power, L.power.icon.x, L.power.icon.y, L.power.icon.w, L.power.icon.h);
      place(g, health, L.health.icon.x, L.health.icon.y, L.health.icon.w, L.health.icon.h);
      g.font = `700 ${U(L.power.font)}px Montserrat, sans-serif`;
      g.textBaseline = "middle";
      g.textAlign = "right";
      outlined(g, String(s.power ?? ""), X(L.power.textRight), Y(L.power.y), "#fff", "#1a0b2b", U(0.03));
      g.textAlign = "left";
      outlined(g, String(s.health ?? ""), X(L.health.textLeft), Y(L.health.y), "#fff", "#1a0b2b", U(0.03));
    }
    const gs = s.legendary ? L.mana.sizeLegendary : L.mana.size;
    place(g, gem, L.mana.x, L.mana.y, gs, gs);
    g.font = `900 ${U(L.mana.font)}px Montserrat, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    outlined(g, String(s.cost ?? ""), X(L.mana.x), Y(L.mana.y) + U(0.008), "#fff", "#1a0b2b", U(0.022));
  }
  return out;
}

// ---------- slab (collector case) ----------
export async function renderSlab(card, s) {
  const out = canvas(SLAB_W, SLAB_H);
  const g = out.getContext("2d");
  const rr = (x, y, w, h, r) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
  };
  rr(0, 0, SLAB_W, SLAB_H, 90);
  const shell = g.createLinearGradient(0, 0, SLAB_W, SLAB_H);
  shell.addColorStop(0, "#fbfbfd");
  shell.addColorStop(0.5, "#d9dbe2");
  shell.addColorStop(1, "#f4f5f8");
  g.fillStyle = shell;
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = "#b9bcc7";
  g.stroke();

  const lx = 100, ly = 100, lw = SLAB_W - 200, lh = 360;
  rr(lx, ly, lw, lh, 36);
  g.fillStyle = s.slabDark ? "#14121c" : "#ffffff";
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = "#c3c6d0";
  g.stroke();
  const ink = s.slabDark ? "#ffffff" : "#16131f";
  const sub = s.slabDark ? "#b7b3c7" : "#5d5a6b";
  g.textBaseline = "alphabetic";
  g.textAlign = "left";
  g.fillStyle = ink;
  g.font = `800 92px Montserrat, sans-serif`;
  fitText(g, (s.name || "Untitled").toUpperCase(), lx + 60, ly + 135, lw - 480);
  g.fillStyle = sub;
  g.font = `600 46px Montserrat, sans-serif`;
  const line2 = [s.saga, (RARITIES[s.rarity] || {}).label, s.type === "spell" ? "Spell" : "Unit"].filter(Boolean).join("  ·  ");
  fitText(g, line2, lx + 60, ly + 215, lw - 480);
  g.font = `600 40px Montserrat, sans-serif`;
  fitText(g, [s.setLine, s.serial ? `#${s.serial}` : ""].filter(Boolean).join("   "), lx + 60, ly + 295, lw - 480);
  const gx = lx + lw - 360, gy = ly + 45, gw = 300, gh = lh - 90;
  rr(gx, gy, gw, gh, 26);
  const gg = g.createLinearGradient(gx, gy, gx, gy + gh);
  gg.addColorStop(0, "#2a1846");
  gg.addColorStop(1, "#120a20");
  g.fillStyle = gg;
  g.fill();
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.font = `700 36px Montserrat, sans-serif`;
  g.fillText(s.gradeLabel || "GEM MINT", gx + gw / 2, gy + 62);
  g.font = `900 170px Montserrat, sans-serif`;
  g.fillText(s.grade || "10", gx + gw / 2, gy + gh - 36);

  const cw = 1560, ch = cw * (CARD_H / CARD_W);
  const cx = (SLAB_W - cw) / 2, cy = 540;
  g.save();
  g.shadowColor = "rgba(0,0,0,0.35)";
  g.shadowBlur = 40;
  g.shadowOffsetY = 14;
  g.drawImage(card, cx, cy, cw, ch);
  g.restore();

  g.textAlign = "left";
  g.fillStyle = "#4a4758";
  g.font = `700 40px Montserrat, sans-serif`;
  const fy = cy + ch + 100;
  if (s.illustrator) g.fillText(`ILLUS // ${s.illustrator}`, cx + 10, fy);
  g.textAlign = "right";
  g.fillText(s.footer || "FAN-MADE CUSTOM CARD", cx + cw - 10, fy);
  return out;
}

function fitText(g, text, x, y, maxW) {
  const w = g.measureText(text).width;
  if (w <= maxW) return g.fillText(text, x, y);
  g.save();
  g.translate(x, y);
  g.scale(maxW / w, 1);
  g.fillText(text, 0, 0);
  g.restore();
}

export async function render(s) {
  await Promise.all(
    [`80px "${s.nameFont}"`, "900 80px Montserrat", "800 80px Montserrat", "700 80px Montserrat", "400 80px Montserrat",
     "italic 400 80px Montserrat", "italic 700 80px Montserrat"].map((f) => document.fonts.load(f).catch(() => {}))
  );
  let card = await renderCard(s);
  if (s.slab) card = await renderSlab(card, s);
  if (!s.backgroundColor || s.backgroundColor === "transparent") return card;
  const out = canvas(card.width, card.height);
  const g = out.getContext("2d");
  g.fillStyle = s.backgroundColor;
  g.fillRect(0, 0, out.width, out.height);
  g.drawImage(card, 0, 0);
  return out;
}
