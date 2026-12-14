// Based on joshey40's Custom Marvel Snap Card Maker (MIT): https://github.com/joshey40/joshey40.github.io
// The editor, popups, import/export and drag & drop follow his code; the card itself is drawn by
// ../scripts/render.js from layers extracted from the Origins TCG client.
import { render, gameAsset, loadTextSprites, RULES_COLORS, drawFinishPreview, isHexColor, FRAME_COLORS, FRAME_FINISHES, FINISH_STRENGTH, finishStrength, LAYOUT_NAMES, gradeName, cardRarity } from "../scripts/render.js";


// Stores the image sources for the card: data URLs from uploads (the starting art is Dracula's
// base image from the game, with no frame break or nameplate)
let imagesBase64 = {
  mainImage: gameAsset("cards/C00118_V00000_bg.webp"),  // Main image of the card
  foregroundImage: null,                                 // Retained for older .origcard files
  frameBreakImage: null,                                 // Drawn over the frame
  titleImage: null,                                      // Name artwork
};


// Offset for positioning the main image on the card (in card pixels)
var offsetX = 0;
var offsetY = 0;

// Global state for card settings (passed straight to render())
let cardSettings = {
  frameColor: document.getElementById("frameColor").defaultValue,
  frameColor2: document.getElementById("frameColor2").defaultValue, // two-tone: black = one colour
  frameFinish: "plain",
  finishStrength: FINISH_STRENGTH.plain, // the Strength slider; reset to the finish's default when it changes
  slabCaseColor: document.getElementById("slabCaseColor").defaultValue, // set when the picker closes
};

// For change detection and rendering the card
let lastRenderedSettings = null; // Last rendered settings
let imagesVersion = 0;           // goes up whenever an image changes (the images aren't in the change check)
let isRendering = false;         // Is currently rendering?
let pendingRender = false;       // Is another render pending?

const $ = (id) => document.getElementById(id);



// Updates the settings based on the current input values and requests a new render
function updateResult() {
  // the Grade label box shows the game's name for the grade until something is typed in it
  $("gradeLabel").placeholder = `Auto (${gradeName($("grade").value) || "none"})`;
  // the Rarity label box shows the card's rarity until something is typed in it
  const autoTier = cardRarity({ rarity: $("rarity").value, legendary: $("legendary").checked });
  $("tierLabel").placeholder = `Auto (${autoTier[0].toUpperCase()}${autoTier.slice(1)})`;
  const power = $("power").value;
  const health = $("health").value;
  Object.assign(cardSettings, {
    name: $("name").value,
    nameColor: $("nameColor").value,
    nameOutlineColor: $("nameOutlineColor").value,
    nameFont: $("fontSelect").value,
    nameZoom: $("nameZoom").value / 100,
    nameOffsetY: $("nameOffsetY").value * 2,
    cost: $("cost").value,
    power,
    health,
    // Like the original: no Power (and no Health) turns the card into a Spell
    type: power === "" && health === "" ? "spell" : "unit",
    showStats: true, // the Info form always shows the mana gem and stats; the Art form never does
    description: $("description").value,
    alignment: $("alignment").value,
    legendary: $("legendary").checked,
    zoom: 1 + $("imageZoom").value / 100,
    offsetX,
    offsetY,
    backgroundColor: $("transparentBg").checked ? $("backgroundColor").value : "transparent",
    slab: $("slab").checked,
    slabInfo: $("slabInfo").checked,
    illustrator: $("illustrator").value,
    setLine: $("setLine").value,
    cardSetLine: $("cardSetLine").value,
    serial: $("serial").value,
    gradeLabel: $("gradeLabel").value,
    tierLabel: $("tierLabel").value,
    grade: $("grade").value,
    footer: $("footer").value,
    edition: $("edition").value,
    showEdition: $("showEdition").checked,
    showEditionInfo: $("showEditionInfo").checked,
    slabLabel: $("slabLabel").value,
    slabCase: $("slabCase").value,
    slabCaseColor: cardSettings.slabCaseColor,
    infoPanel: true,
    border: $("border").value,
    layout: $("layout").value,
    frameBreak: $("frameBreak").checked,
    frameBreakArt: $("frameBreakArt").checked,
    form: $("cardForm").value,
    rarity: $("rarity").value,
    panelOpacity: $("panelOpacity").value / 100,
    panelColor: $("panelColor").value,
  });
  Object.assign(cardSettings, imagesBase64);
  const defaultArtColor = cardSettings.border === "thin" ? "#ffffff" : "#16141a";
  $("artFooterColor").value = cardSettings.artFooterColor ?? defaultArtColor;
  // keep the switches by the card in step with the settings
  const art = cardSettings.form === "art";
  const both = showBothForms();
  $("formSwitch").checked = art;
  $("formSwitch").closest(".form-switch").classList.toggle("is-art", art);
  document.querySelector(".card-controls").classList.toggle("is-art", art);
  document.querySelector(".card-column").classList.toggle("both", both);
  $("sideBySideToggle").checked = sideBySide;
  $("sideBySideToggle").closest(".slab-switch").classList.toggle("is-on", sideBySide);
  // a slabbed card is taller: let the card boxes shrink so it still fits the window
  const slabShown = both ? cardSettings.slab || cardSettings.slabInfo : art ? cardSettings.slab : cardSettings.slabInfo;
  document.querySelector(".card-pair").classList.toggle("has-slab", slabShown);
  const sync = (selector, value) => document.querySelectorAll(selector).forEach((t) => {
    const on = !!value();
    t.checked = on;
    t.closest(".slab-switch").classList.toggle("is-on", on);
  });
  sync(".slab-toggle", () => cardSettings.slab); // one switch for both forms
  sync(".break-toggle", () => cardSettings.frameBreak);
  requestRender();
}

// Text box colour back to the game's dark purple
function resetPanelColor() {
  $("panelColor").value = $("panelColor").defaultValue;
  updateResult();
}

// Frame break switches by the cards: one setting for both forms, so swapping Info / Art keeps it
// (hidden #frameBreak and #frameBreakArt stay in step; saved files keep both fields)
function setFrameBreak(on) {
  $("frameBreak").checked = on;
  $("frameBreakArt").checked = on;
  updateResult();
}

// Slab switches by the cards: one setting for both forms, so swapping Info / Art keeps it
// (hidden #slab and #slabInfo stay in step; saved files keep both fields)
function setSlab(on) {
  $("slab").checked = on;
  $("slabInfo").checked = on;
  updateResult();
}

// Info / Art switch next to the card
function setForm(form) {
  $("cardForm").value = form === "art" ? "art" : "info";
  updateResult();
}


// Requests rendering of the card if no rendering is currently running
function requestRender() {
  if (isRendering) {
    pendingRender = true;
    return;
  }
  renderCard();
}


// One card, picked with the Info / Art switch, on every screen. With the Side by side switch on and
// room for two cards next to the editor (two 460px cards + the 320px editor), the Info and Art forms
// are shown next to each other instead. Same breakpoint as in cardmaker.css. The choice is remembered.
const wideScreen = window.matchMedia("(min-width: 1280px)");
let sideBySide = false;
try { sideBySide = localStorage.getItem("sideBySide") === "1"; } catch {}
const showBothForms = () => sideBySide && wideScreen.matches;
wideScreen.addEventListener("change", () => updateResult()); // re-renders (the layout is part of the change check)
function setSideBySide(on) {
  sideBySide = !!on;
  try { localStorage.setItem("sideBySide", sideBySide ? "1" : "0"); } catch {}
  updateResult();
  requestAnimationFrame(() => { fitEditor(); dockSlabPopup(); });
}

// On computers (wide screens, one card or both side by side), scale the editor so it fits the
// window's height next to the card(s), like the cards do: smaller laptop screens get smaller controls.
// It keeps the size the CSS gives it on computers (zoom 1.3) when that fits, and never goes below 70%;
// on smaller windows and phones it keeps its CSS size.
const EDITOR_MIN_SCALE = 0.7;
function fitEditor() {
  const editor = document.querySelector(".editor-div");
  if (!editor) return;
  editor.style.zoom = "";
  if (!wideScreen.matches) return;
  const cssScale = parseFloat(getComputedStyle(editor).zoom) || 1; // the CSS size for this window width
  const natural = editor.getBoundingClientRect().height / cssScale; // on-screen height at 100%
  // the window's height, minus the space above the editor and the Credits / Tutorial links below it
  const links = document.querySelector(".page-links");
  const top = editor.getBoundingClientRect().top + window.scrollY;
  const room = window.innerHeight - top - (links ? links.getBoundingClientRect().height + 16 : 0) - 10;
  const scale = Math.min(cssScale, Math.max(EDITOR_MIN_SCALE, room / natural));
  if (scale < cssScale) editor.style.zoom = scale.toFixed(3);
}
window.addEventListener("resize", fitEditor);
wideScreen.addEventListener("change", fitEditor);
if (document.readyState === "complete") requestAnimationFrame(fitEditor);
else window.addEventListener("load", fitEditor);
document.fonts?.ready.then(fitEditor);

// Copies a rendered card onto a preview canvas
function paint(id, canvas) {
  const target = $(id);
  if (target.width !== canvas.width || target.height !== canvas.height) {
    target.width = canvas.width;
    target.height = canvas.height;
  }
  const ctx = target.getContext("2d");
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(canvas, 0, 0);
}

// Renders the card with the current settings and draws it on the canvas (both forms on computers)
async function renderCard() {
  isRendering = true;
  const both = showBothForms();
  // the images (data URLs, often several MB) are left out of the key: their version stands in for them
  const currentSettings = JSON.stringify(cardSettings, (k, v) => (k in imagesBase64 ? undefined : v)) + imagesVersion + both;
  if (currentSettings !== lastRenderedSettings) {
    lastRenderedSettings = currentSettings;
    try {
      if (both) {
        const [info, art] = await Promise.all([
          render({ ...cardSettings, form: "info" }),
          render({ ...cardSettings, form: "art" }),
        ]);
        paint("cardImage", info);
        paint("cardImageArt", art);
      } else {
        paint("cardImage", await render(cardSettings));
      }
    } catch (error) {
      console.error("Error rendering card:", error);
    }
  }
  isRendering = false;
  if (pendingRender) {
    pendingRender = false;
    renderCard();
  }
}


// Reads an uploaded image file into the given image slot
function imageChange(key) {
  return function (event) {
    const imageFile = event.target.files[0];
    if (!imageFile) return;
    const reader = new FileReader();
    reader.readAsDataURL(imageFile);
    reader.onload = function (e) {
      imagesBase64[key] = e.target.result;
      imagesVersion++;
      event.target.value = "";
      updateResult();
    };
  };
}
const mainImageChange = imageChange("mainImage");
const frameBreakImageChange = imageChange("frameBreakImage");
const titleImageChange = imageChange("titleImage");


// Removes an image from the card
function clearImage(key) {
  return function () {
    imagesBase64[key] = null;
    imagesVersion++;
    updateResult();
  };
}
const clearMainImage = clearImage("mainImage");
const clearFrameBreakImage = clearImage("frameBreakImage");
const clearTitleImage = clearImage("titleImage");



// The game's card styles: each pairs a border with an art layout (paired by matching the frame tiers
// to the art variants: T10/V010 NoInset, T53/V053 Ghost, T54/V054 NoFrame on the "Master" frame, T200/
// V200 NoFrame on the thin frame...). The Style select picks one; border + layout are kept in two hidden
// fields for the renderer and saved files.
const STYLES = {
  standard: ["normal", "standard"], lowprofile: ["thin", "lowprofile"],
  ghost: ["thin", "ghost"], noframe: ["normal", "noframe"], noframethin: ["thin", "noframe"], alt: ["normal", "alt"],
};
// the style for a border + layout pair; a pair the game doesn't use snaps to its layout's style, and a
// layout with no style (NoInset, removed from the picker) falls back to Standard
function styleFor(border, layout) {
  const exact = Object.keys(STYLES).find((k) => STYLES[k][0] === border && STYLES[k][1] === layout);
  return exact || Object.keys(STYLES).find((k) => STYLES[k][1] === layout) || "standard";
}
function setStyle(style, panelOpacity = 0) {
  const [border, layout] = STYLES[style] || STYLES.standard;
  setLayout(border, layout, panelOpacity);
}

// The layout drives the panel slider. Moving off Standard resets it to 0 (no panel, the art shows
// fully); raise it for a see-through panel behind the text. Standard = 0 and greyed out.
// Takes a border + layout pair (picking art, restoring a card) and snaps it to one of the STYLES.
// `panelOpacity` is only passed when restoring a saved card.
function setLayout(border = $("border").value, layout = $("layout").value, panelOpacity = 0) {
  const style = styleFor(border, layout);
  [border, layout] = STYLES[style];
  $("style").value = style;
  const slider = $("panelOpacity");
  const on = layout !== "standard";
  // only reset when the state changes, so picking art on an already full-art card keeps the slider
  if (!on) slider.value = 0;
  else if (slider.disabled) slider.value = panelOpacity;
  $("border").value = border;
  $("layout").value = layout;
  slider.disabled = !on;
  updateResult();
}


// Popups (frame, game art, slab, tutorial)
function openPopup(id) {
  const popup = $(id);
  popup.style.visibility = "visible";
  popup.style.opacity = "1";
}
function closePopup(id) {
  const popup = $(id);
  popup.style.opacity = "0";
  popup.style.visibility = "hidden";
  if (popup.classList.contains("docked")) {
    popup.classList.remove("docked");
    ["position", "left", "top", "width", "height", "transform"].forEach((k) => popup.style.removeProperty(k));
  }
}
document.addEventListener("keyup", (e) => {
  if (e.key === "Escape") document.querySelectorAll(".default-popup").forEach((p) => closePopup(p.id));
});

// Card Details edits the Art form, so on computers (both forms on screen) the popup sits over the
// Info card and leaves the Art card visible. With one card (phones, small windows) it opens centred
// like every other popup.
function selectSlab() {
  openPopup("slabPopup");
  dockSlabPopup();
}
function dockSlabPopup() {
  const popup = $("slabPopup");
  if (popup.style.visibility !== "visible") return;
  if (!showBothForms()) {
    popup.classList.remove("docked");
    ["position", "left", "top", "width", "height", "transform"].forEach((k) => popup.style.removeProperty(k));
    return;
  }
  popup.classList.add("docked");
  const r = $("resultDiv").getBoundingClientRect();
  Object.assign(popup.style, {
    position: "absolute", transform: "none",
    left: `${r.left + scrollX}px`, top: `${r.top + scrollY}px`, width: `${r.width}px`, height: `${r.height}px`,
  });
}
window.addEventListener("resize", dockSlabPopup);
function showTutorialPopup() {
  openPopup("tutorialPopup");
}


// Resets the background to default
function clearBackground() {
  $("backgroundColor").value = "#10072b";
  $("transparentBg").checked = false;
  updateResult();
}


// Downloads one card as PNG: the Download button under each card on wide screens passes its
// form; the one under a single card (no form given) saves the form that is shown
function downloadCard(form) {
  const name = $("name").value;
  const base = name ? `OriginsCard-${name.replace(/[^a-zA-Z0-9]/g, "_")}` : "OriginsCard";
  const both = showBothForms();
  const shown = both ? (form === "art" ? "art" : "info") : cardSettings.form === "art" ? "art" : "info";
  const id = both && shown === "art" ? "cardImageArt" : "cardImage";
  const suffix = `-${shown}${$(shown === "art" ? "slab" : "slabInfo").checked ? "-slab" : ""}`;
  $(id).toBlob((blob) => {
    if (!blob) {
      alert("Download failed: the card could not be saved as an image.");
      return;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${base}${suffix}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }, "image/png");
}

// --- Export / Import helpers ---
// Custom card archive file extension (a ZIP container, like the original's .cmscard)
const CARD_FILE_EXT = ".origcard";
const GAME_PREFIX = gameAsset("");
/**
 * exportCard
 * Serializes current UI / state into a portable archive (.origcard) which is a ZIP
 * containing:
 *   - card.json  (metadata + references to embedded images)
 *   - images/*   (binaries of any images the user uploaded)
 * Game art is not embedded: it is stored as a "game:" path and loaded from res/game on import.
 */
async function exportCard() {
  try {
    const IMAGE_DIR = "images/";
    const safeNum = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
    const val = (id, fallback = "") => $(id)?.value ?? fallback;
    const chk = (id) => !!$(id)?.checked;
    // data: URL -> file inside the zip; game asset URL -> "game:<path>"
    const imageRef = (src, file) => {
      if (!src) return null;
      if (src.startsWith("data:")) return IMAGE_DIR + file;
      if (src.startsWith(GAME_PREFIX)) return "game:" + src.slice(GAME_PREFIX.length);
      return null;
    };

    const data = {
      version: 1,
      meta: { app: "Origins Card Maker", exportedAt: new Date().toISOString() },
      card: {
        name: {
          text: val("name", ""),
          font: val("fontSelect", "Alphakind"),
          color: val("nameColor", "#ffffff"),
          outlineColor: val("nameOutlineColor", "#000000"),
          zoom: safeNum(val("nameZoom", 100), 100),
          offsetY: safeNum(val("nameOffsetY", 0), 0),
          imageFile: imageRef(imagesBase64.titleImage, "title.png"),
        },
        stats: {
          cost: (() => { const v = val("cost", ""); return v === "" ? null : safeNum(v, null); })(),
          power: (() => { const v = val("power", ""); return v === "" ? null : safeNum(v, null); })(),
          health: (() => { const v = val("health", ""); return v === "" ? null : safeNum(v, null); })(),
          showCostPower: true,
        },
        description: { raw: val("description", "") },
        alignment: val("alignment", "none"),
        legendary: chk("legendary"),
        frame: { color: cardSettings.frameColor, color2: cardSettings.frameColor2, finish: cardSettings.frameFinish, finishStrength: cardSettings.finishStrength, border: val("border", "normal"), layout: val("layout", "standard"), frameBreak: chk("frameBreak"), frameBreakArt: chk("frameBreakArt"), panelColor: val("panelColor", "#250f39"), fullArt: val("border") === "thin" || val("layout") !== "standard", form: val("cardForm", "info"), rarity: val("rarity", "auto"), panelOpacity: safeNum(val("panelOpacity", 70), 70) },
        images: {
          main: {
            file: imageRef(imagesBase64.mainImage, "main.png"),
            zoom: safeNum(val("imageZoom", 0), 0),
            offsetX: safeNum(offsetX, 0),
            offsetY: safeNum(offsetY, 0),
          },
          foreground: { file: imageRef(imagesBase64.foregroundImage, "foreground.png") },
          frameBreak: { file: imageRef(imagesBase64.frameBreakImage, "framebreak.png") },
        },
        background: { transparent: chk("transparentBg"), color: val("backgroundColor", "#10072b") },
        slab: {
          show: chk("slab"),
          showInfo: chk("slabInfo"),
          label: val("slabLabel"), case: val("slabCase"), caseColor: cardSettings.slabCaseColor, illustrator: val("illustrator"), setLine: val("setLine"), cardSetLine: val("cardSetLine"),
          serial: val("serial"), tierLabel: val("tierLabel"), gradeLabel: val("gradeLabel"), grade: val("grade"), footer: val("footer"), edition: val("edition"), showEdition: chk("showEdition"), showEditionInfo: chk("showEditionInfo"),
          artFooterColor: cardSettings.artFooterColor,
        },
      },
    };

    const zip = new JSZip();
    zip.file("card.json", JSON.stringify(data, null, 2));

    // Convert a dataURL image to binary and add to the zip (skip if missing / not data URL)
    const addBase64 = (b64, path) => {
      if (!b64 || typeof b64 !== "string" || !b64.startsWith("data:")) return;
      const comma = b64.indexOf(",");
      if (comma === -1) return;
      try {
        const binary = atob(b64.slice(comma + 1));
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        zip.file(path, bytes);
      } catch (_) {
        // Malformed base64 is ignored intentionally (non-fatal)
      }
    };
    addBase64(imagesBase64.titleImage, IMAGE_DIR + "title.png");
    addBase64(imagesBase64.mainImage, IMAGE_DIR + "main.png");
    addBase64(imagesBase64.foregroundImage, IMAGE_DIR + "foreground.png");
    addBase64(imagesBase64.frameBreakImage, IMAGE_DIR + "framebreak.png");

    const blob = await zip.generateAsync({ type: "blob" });
    const safeName = (data.card.name.text || "card").replace(/[^a-zA-Z0-9_-]+/g, "_");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = safeName + CARD_FILE_EXT;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 800);
  } catch (e) {
    alert("Export failed: " + e.message);
    console.error(e);
  }
}

/**
 * importCardFile
 * Accepts a File (.origcard ZIP), extracts card.json + embedded images,
 * then fills the UI + in-memory state and triggers a render.
 * @param {File} file
 */
async function importCardFile(file) {
  try {
    if (!file.name.toLowerCase().endsWith(CARD_FILE_EXT) && !file.name.toLowerCase().endsWith(".zip")) {
      throw new Error("Unsupported file type. Please select a " + CARD_FILE_EXT + " file.");
    }
    const zip = await JSZip.loadAsync(file);
    const jsonEntry = zip.file("card.json");
    if (!jsonEntry) throw new Error("card.json missing");
    let data;
    try { data = JSON.parse(await jsonEntry.async("string")); } catch { throw new Error("card.json invalid JSON"); }
    if (typeof data.version !== "number") throw new Error("Invalid version");
    if (data.version > 1) console.warn("Newer file version", data.version);

    const card = data.card || {};
    const nameObj = card.name || {};
    const stats = card.stats || {};
    const images = card.images || {};
    const mainImg = images.main || {};
    const background = card.background || {};
    const slab = card.slab || {};
    const frame = card.frame || {};

    // a value missing from the file puts the field back to its default (not what the last card had)
    const setVal = (id, value) => { const el = $(id); if (el != null) el.value = value ?? el.defaultValue; };
    const setChk = (id, value) => { const el = $(id); if (el != null) el.checked = value == null ? el.defaultChecked : !!value; };
    setVal("name", nameObj.text || "");
    setVal("fontSelect", nameObj.font || "Alphakind");
    if ($("fontSelect").selectedIndex === -1) $("fontSelect").value = "game"; // a font this version doesn't have
    setVal("nameColor", nameObj.color || "#ffffff");
    setVal("nameOutlineColor", nameObj.outlineColor || "#000000");
    setVal("nameZoom", nameObj.zoom ?? 100);
    setVal("nameOffsetY", nameObj.offsetY ?? 0);
    setVal("cost", stats.cost ?? "");
    setVal("power", stats.power ?? "");
    setVal("health", stats.health ?? "");
    setVal("description", (card.description || {}).raw || "");
    setVal("alignment", card.alignment || "none");
    setChk("legendary", card.legendary);
    setVal("imageZoom", mainImg.zoom ?? 0);
    setChk("transparentBg", background.transparent);
    setVal("backgroundColor", background.color || "#10072b");
    // one slab switch for both forms: files saved with only one form slabbed show the slab on both
    const slabOn = !!(slab.show || slab.showInfo);
    $("slab").checked = slabOn;
    $("slabInfo").checked = slabOn;
    $("showEditionInfo").checked = !!slab.showEditionInfo; // older files: no badge on Info
    ["illustrator", "setLine", "serial", "tierLabel", "gradeLabel", "grade", "footer", "edition"].forEach((k) => setVal(k, slab[k]));
    setVal("cardSetLine", slab.cardSetLine ?? slab.setLine); // older files: one set line for slab and card
    $("showEdition").checked = slab.showEdition !== false; // older files: on
    setVal("slabLabel", slab.label || (slab.dark ? "black" : "holo")); // older files had a "dark" tick box
    // older files: clear; a "gold" case is now Colour with the gold default
    setVal("slabCase", slab.case === "color" || slab.case === "gold" ? "color" : "clear");
    cardSettings.slabCaseColor = isHexColor(slab.caseColor) ? slab.caseColor : $("slabCaseColor").defaultValue;
    setVal("slabCaseColor", cardSettings.slabCaseColor);
    cardSettings.artFooterColor = [slab.artFooterColor, slab.rarityColor].find(isHexColor);

    offsetX = typeof mainImg.offsetX === "number" ? mainImg.offsetX : 0;
    offsetY = typeof mainImg.offsetY === "number" ? mainImg.offsetY : 0;
    // older files used a named colour (silver, gold...): load it as that colour's hex, so the card
    // gets the same recoloured frame, outline and thin-border look as any custom colour
    const legacyColor = Object.hasOwn(FRAME_COLORS, frame.color);
    cardSettings.frameColor = legacyColor ? FRAME_COLORS[frame.color]
      : isHexColor(frame.color) ? frame.color : $("frameColor").defaultValue;
    setVal("frameColor", cardSettings.frameColor);
    cardSettings.frameColor2 = isHexColor(frame.color2) ? frame.color2 : $("frameColor2").defaultValue; // older files: black
    setVal("frameColor2", cardSettings.frameColor2);
    cardSettings.frameFinish = Object.hasOwn(FRAME_FINISHES, frame.finish) ? frame.finish : "plain";
    setFinishStrength(finishStrength(cardSettings.frameFinish, frame.finishStrength)); // older files: the default
    // older files: "view: inspect", or a full-art card with no stats and no rules text, was the Art form
    const oldArt = frame.view === "inspect" || (frame.fullArt && stats.showCostPower === false && !((card.description || {}).raw || "").trim());
    setVal("cardForm", frame.form === "art" || (!frame.form && oldArt) ? "art" : "info");
    setVal("rarity", frame.rarity || "auto");
    $("panelOpacity").disabled = true; // so the saved slider value is applied below
    // one frame break switch for both forms (older files: the Art form always broke out)
    const breakOn = !!frame.frameBreak || frame.frameBreakArt !== false;
    $("frameBreak").checked = breakOn;
    $("frameBreakArt").checked = breakOn;
    setVal("panelColor", isHexColor(frame.panelColor) ? frame.panelColor : $("panelColor").defaultValue); // older files: the game's purple
    // older files only had "fullArt": thin border + LowProfile layout
    setLayout(
      frame.border === "thin" || (!frame.border && frame.fullArt) ? "thin" : "normal",
      LAYOUT_NAMES[frame.layout] ? frame.layout : frame.fullArt ? "lowprofile" : "standard",
      Number(frame.panelOpacity) || 0,
    );

    // Load an image: "game:" path, or a file inside the zip
    const loadImageFile = async (path) => {
      if (!path) return null;
      if (path.startsWith("game:")) return gameAsset(path.slice(5));
      const entry = zip.file(path) || zip.file(path.split("/").pop());
      if (!entry) return null;
      const blob = await entry.async("blob");
      return new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onerror = () => rej(new Error("Failed reading " + path));
        fr.onload = () => res(fr.result);
        fr.readAsDataURL(blob);
      });
    };
    imagesBase64.titleImage = await loadImageFile(nameObj.imageFile);
    imagesBase64.mainImage = await loadImageFile(mainImg.file);
    imagesBase64.foregroundImage = await loadImageFile((images.foreground || {}).file);
    imagesBase64.frameBreakImage = await loadImageFile((images.frameBreak || {}).file);
    imagesVersion++;

    updateResult();
  } catch (err) {
    alert("Import failed: " + err.message);
    console.error(err);
  }
}

function importCard() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = CARD_FILE_EXT;
  input.onchange = (e) => {
    const file = e.target.files[0];
    if (file) importCardFile(file);
  };
  input.click();
}

// Editor-only drag & drop (.origcard) setup
(function setupEditorDragAndDrop() {
  const init = () => {
    const editor = document.querySelector(".editor-div");
    if (!editor) return;
    if (getComputedStyle(editor).position === "static") editor.style.position = "relative";
    const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes("Files");
    const clear = () => editor.classList.remove("drop-target");

    editor.addEventListener("dragenter", (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      editor.classList.add("drop-target");
    });
    editor.addEventListener("dragover", (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    });
    editor.addEventListener("dragleave", (e) => {
      if (!hasFiles(e)) return;
      if (!editor.contains(e.relatedTarget)) clear();
    });
    editor.addEventListener("drop", (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      clear();
      const cardFiles = [...e.dataTransfer.files].filter((f) => f.name.toLowerCase().endsWith(CARD_FILE_EXT));
      if (cardFiles.length === 0) return;
      if (cardFiles.length > 1) {
        alert("Please drop only one " + CARD_FILE_EXT + " file at a time.");
        return;
      }
      importCardFile(cardFiles[0]);
    });

    const globalClear = () => clear();
    document.addEventListener("drop", globalClear);
    document.addEventListener("dragend", globalClear);
    document.addEventListener("keyup", (e) => { if (e.key === "Escape") globalClear(); });
    document.addEventListener("dragleave", (e) => {
      if (e.target === document.documentElement && !e.relatedTarget) globalClear();
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();

// Drag & drop images onto the cards (as in the original card maker): three zones over the card area
// (.card-pair: the card shown, or both cards side by side) appear while a file is dragged over it.
// The zone under the pointer is highlighted and gets the image: top = frame break, middle = main
// image, bottom = name image. A dropped .origcard file is imported instead.
(function setupCardImageDrop() {
  const area = document.querySelector(".card-pair");
  const zones = { frameBreakImage: $("frameBreakDropZone"), mainImage: $("mainImageDropZone"), titleImage: $("titleImageDropZone") };
  const handlers = { frameBreakImage: frameBreakImageChange, mainImage: mainImageChange, titleImage: titleImageChange };
  if (!area || Object.values(zones).some((z) => !z)) return;
  const isFileDrag = (e) => Array.from(e.dataTransfer?.types || []).includes("Files");
  let target = null;

  const show = (on) => {
    area.classList.toggle("drop-mode", on);
    Object.values(zones).forEach((z) => z.classList.toggle("active", on));
    if (!on) highlight(null);
  };
  const highlight = (key) => {
    target = key;
    for (const [k, z] of Object.entries(zones)) z.classList.toggle("highlight", k === key);
  };
  // the zone at the pointer's height (the gaps between zones go to the nearest one)
  const zoneAt = (clientY) => {
    let best = null, bestDist = Infinity;
    for (const [k, z] of Object.entries(zones)) {
      const r = z.getBoundingClientRect();
      const d = clientY < r.top ? r.top - clientY : clientY > r.bottom ? clientY - r.bottom : 0;
      if (d < bestDist) { best = k; bestDist = d; }
    }
    return best;
  };

  ["dragenter", "dragover"].forEach((type) =>
    area.addEventListener(type, (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      show(true);
      highlight(zoneAt(e.clientY));
    })
  );
  area.addEventListener("dragleave", (e) => {
    if (!area.contains(e.relatedTarget)) show(false);
  });
  area.addEventListener("drop", (e) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    const key = target || zoneAt(e.clientY);
    show(false);
    const file = e.dataTransfer.files[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith(CARD_FILE_EXT)) importCardFile(file);
    else if (file.type.startsWith("image/")) handlers[key]({ target: { files: [file] } });
  });
  document.addEventListener("dragend", () => show(false));
  document.addEventListener("drop", (e) => { if (!area.contains(e.target)) show(false); });
  document.addEventListener("keyup", (e) => { if (e.key === "Escape") show(false); });
})();

let mouseOverCreditsButton = false;
let mouseOverCreditsPopup = false;

function showCreditsPopup(source) {
  if (source === 1) mouseOverCreditsButton = true;
  else mouseOverCreditsPopup = true;
  $("creditsPopup").style.visibility = "visible";
}

function hideCreditsPopup(source) {
  if (source === 1) mouseOverCreditsButton = false;
  else mouseOverCreditsPopup = false;
  if (mouseOverCreditsButton || mouseOverCreditsPopup) return;
  $("creditsPopup").style.visibility = "hidden";
}

// Drag the card preview to move the image (offsets are in card pixels)
let isDragging = false;
let downPosition = { x: 0, y: 0, ox: 0, oy: 0, scale: 1 };

// scale: canvas pixels per screen pixel of the canvas dragged (the Art canvas is bigger with the slab)
function dragStart(canvas, x, y) {
  isDragging = true;
  downPosition = { x, y, ox: offsetX, oy: offsetY, scale: canvas.width / canvas.getBoundingClientRect().width };
}
function dragMove(x, y) {
  if (!isDragging) return;
  const s = downPosition.scale;
  offsetX = Math.round(downPosition.ox + (x - downPosition.x) * s);
  offsetY = Math.round(downPosition.oy + (y - downPosition.y) * s);
  updateResult();
}
const dragEnd = () => (isDragging = false);

// Mouse and touch events, on both previews (Info and Art)
for (const c of [$("cardImage"), $("cardImageArt")]) {
  c.ondragstart = () => false;
  c.addEventListener("mousedown", (e) => dragStart(c, e.clientX, e.clientY));
  c.addEventListener("mousemove", (e) => dragMove(e.clientX, e.clientY));
  c.addEventListener("mouseup", dragEnd);
  c.addEventListener("mouseleave", dragEnd);
  c.addEventListener("dblclick", () => {
    offsetX = offsetY = 0;
    updateResult();
  });
  c.addEventListener("touchstart", (e) => {
    if (e.touches.length === 1) dragStart(c, e.touches[0].clientX, e.touches[0].clientY);
  });
  c.addEventListener(
    "touchmove",
    (e) => {
      if (isDragging && e.touches.length === 1) {
        dragMove(e.touches[0].clientX, e.touches[0].clientY);
        e.preventDefault(); // Prevent scrolling while dragging
      }
    },
    { passive: false }
  );
  c.addEventListener("touchend", dragEnd);
  c.addEventListener("touchcancel", dragEnd);
}

// Attach to the global window object (used by the inline handlers in index.html)
Object.assign(window, {
  updateResult,
  mainImageChange,
  frameBreakImageChange,
  titleImageChange,
  clearMainImage,
  clearFrameBreakImage,
  clearTitleImage,
  setStyle,
  setForm,
  setSlab,
  setSideBySide,
  setFrameBreak,
  resetPanelColor,
  selectSlab,
  closePopup,
  clearBackground,
  downloadCard,
  exportCard,
  importCard,
  showTutorialPopup,
  showCreditsPopup,
  hideCreditsPopup,
});

$("artFooterColor").addEventListener("input", (event) => {
  cardSettings.artFooterColor = event.target.value;
  updateResult();
});
// "change", not "input": the frame is recoloured pixel by pixel, so it is applied once the colour
// is picked (the picker closes) instead of on every step while dragging
$("frameColor").addEventListener("change", (event) => {
  cardSettings.frameColor = event.target.value;
  updateResult();
});
$("frameColor2").addEventListener("change", (event) => {
  cardSettings.frameColor2 = event.target.value;
  updateResult();
});
// the slab case, the same way: it is recoloured pixel by pixel, so only once the colour is picked
$("slabCaseColor").addEventListener("change", (event) => {
  cardSettings.slabCaseColor = event.target.value;
  $("slabCase").value = "color"; // picking a colour switches the case to Colour
  updateResult();
});

// Finish strength slider: the number follows the slider while dragging, the frame is re-tinted when
// it is let go (re-tinting the full-size frame on every step would stutter)
function setFinishStrength(value) {
  cardSettings.finishStrength = finishStrength(cardSettings.frameFinish, value);
  $("finishStrength").value = cardSettings.finishStrength;
  $("finishStrengthValue").textContent = cardSettings.finishStrength.toFixed(1);
}
$("finishStrength").addEventListener("input", (e) => { $("finishStrengthValue").textContent = Number(e.target.value).toFixed(1); });
$("finishStrength").addEventListener("change", (e) => {
  setFinishStrength(e.target.value);
  updateResult();
});

$("selectFinishButton").addEventListener("click", () => {
  const options = $("finishOptions");
  const settings = { ...cardSettings, frameColor: $("frameColor").value };
  options.replaceChildren();
  for (const [finish, label] of Object.entries(FRAME_FINISHES)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "finish-option";
    button.setAttribute("aria-pressed", String(cardSettings.frameFinish === finish));

    const preview = document.createElement("canvas");
    // drawn at a high resolution so the bigger previews stay sharp
    preview.width = 450;
    preview.height = 600;
    preview.setAttribute("aria-hidden", "true");
    button.append(preview, label);
    button.addEventListener("click", () => {
      cardSettings.frameColor = settings.frameColor;
      cardSettings.frameFinish = finish;
      setFinishStrength(FINISH_STRENGTH[finish]); // a new finish starts at its own default strength
      updateResult();
      closePopup("finishSelectPopup");
    });

    options.appendChild(button);
    drawFinishPreview(preview, settings, finish);
  }
  openPopup("finishSelectPopup");
});


updateResult();

// Rules-text icon palette: the game's inline text sprites (res/game/textsprites)
loadTextSprites().then((sprites) => {
  const box = $("textIcons");
  // red / green / yellow keyword buttons: wrap the selection (or put an empty pair at the cursor)
  for (const [mark, color, label] of [["!!", RULES_COLORS.red, "red"], ["^^", RULES_COLORS.green, "green"], ["==", RULES_COLORS.yellow, "yellow"]]) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "text-icon text-color";
    b.title = `${mark}${label}${mark}`;
    b.style.background = color;
    b.addEventListener("click", () => {
      const ta = $("description");
      const { selectionStart: a, selectionEnd: z, value } = ta;
      ta.value = value.slice(0, a) + mark + value.slice(a, z) + mark + value.slice(z);
      ta.focus();
      ta.selectionStart = a + mark.length;
      ta.selectionEnd = z + mark.length;
      updateResult();
    });
    box.appendChild(b);
  }
  const seen = new Set();
  for (const [key, m] of Object.entries(sprites)) {
    if (seen.has(m.file.toLowerCase()) || ["stun", "doublestrike", "canmove"].includes(key)) continue;
    seen.add(m.file.toLowerCase());
    const b = document.createElement("button");
    b.type = "button";
    b.className = "text-icon";
    b.title = `{${key}}`;
    const img = document.createElement("img");
    img.src = gameAsset("textsprites/" + m.file);
    img.alt = key;
    b.appendChild(img);
    b.addEventListener("click", () => {
      const ta = $("description");
      const tag = `{${key}}`;
      const { selectionStart: a, selectionEnd: z, value } = ta;
      ta.value = value.slice(0, a) + tag + value.slice(z);
      ta.focus();
      ta.selectionStart = ta.selectionEnd = a + tag.length;
      updateResult();
    });
    box.appendChild(b);
  }
});
