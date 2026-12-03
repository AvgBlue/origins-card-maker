// Based on joshey40's Custom Marvel Snap Card Maker (MIT): https://github.com/joshey40/joshey40.github.io
// The editor, popups, import/export and drag & drop follow his code; the card itself is drawn by
// ../scripts/render.js from layers extracted from the Origins TCG client.
import { render, gameAsset, loadTextSprites, GLYPHS, FRAME_COLORS, FRAME_FINISHES } from "../scripts/render.js";


// Stores the image sources for the card: data URLs from uploads, or game asset URLs from the art picker
let imagesBase64 = {
  mainImage: gameAsset("cards/C00118_V00000_bg.webp"),        // Main image of the card
  foregroundImage: null,                                       // Drawn over the image, inside the frame
  frameBreakImage: gameAsset("cards/C00118_V00000_fg.webp"),  // Drawn over the frame
  titleImage: gameAsset("cards/C00118_V00000_name.webp"),     // Name artwork
};


// Offset for positioning the main image on the card (in card pixels)
var offsetX = 0;
var offsetY = 0;

// Global state for card settings (passed straight to render())
let cardSettings = {
  frameColor: "silver",   // FrameGradient colour scheme
  frameFinish: "plain",   // plain / pattern / foil (default: plain silver, as on the game's base cards)
  glyphs: [],             // keyword glyphs
};

// For change detection and rendering the card
let lastRenderedSettings = null; // Last rendered settings
let isRendering = false;         // Is currently rendering?
let pendingRender = false;       // Is another render pending?

const $ = (id) => document.getElementById(id);


// Updates the settings based on the current input values and requests a new render
function updateResult() {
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
    saga: $("saga").value,
    illustrator: $("illustrator").value,
    setLine: $("setLine").value,
    serial: $("serial").value,
    gradeLabel: $("gradeLabel").value,
    grade: $("grade").value,
    footer: $("footer").value,
    edition: $("edition").value,
    slabLabel: $("slabLabel").value,
    infoPanel: true,
    fullArt: $("fullArt").checked,
    form: $("cardForm").value,
    rarity: $("rarity").value,
    panelOpacity: $("panelOpacity").value / 100,
  });
  Object.assign(cardSettings, imagesBase64);
  // keep the switches by the card in step with the settings
  const art = cardSettings.form === "art";
  $("formSwitch").checked = art;
  $("formSwitch").closest(".form-switch").classList.toggle("is-art", art);
  document.querySelector(".card-controls").classList.toggle("is-art", art);
  // a slabbed card is taller: let the card boxes shrink so it still fits the window
  document.querySelector(".card-pair").classList.toggle("has-slab", cardSettings.slab && (art || showBothForms()));
  document.querySelectorAll(".slab-toggle").forEach((t) => {
    t.checked = cardSettings.slab;
    t.closest(".slab-switch").classList.toggle("is-on", cardSettings.slab);
  });
  requestRender();
}

// Slab switches by the card (same setting as the Slab tick box in the editor)
function setSlab(on) {
  $("slab").checked = on;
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


// With room for two cards next to the editor (two 460px cards + the 320px editor), the Info and
// Art forms are shown side by side; narrower screens (small PC windows, phones) show one card,
// picked with the switch. Same breakpoint as in cardmaker.css.
const wideScreen = window.matchMedia("(min-width: 1280px)");
const showBothForms = () => wideScreen.matches;
wideScreen.addEventListener("change", () => updateResult()); // re-renders (the layout is part of the change check)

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
// skipCheck: If true, renders regardless of changes
async function renderCard(skipCheck = false) {
  isRendering = true;
  const both = showBothForms();
  const currentSettings = JSON.stringify(cardSettings) + both;
  if (currentSettings !== lastRenderedSettings || skipCheck) {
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
      event.target.value = "";
      updateResult();
    };
  };
}
const mainImageChange = imageChange("mainImage");
const foregroundImageChange = imageChange("foregroundImage");
const frameBreakImageChange = imageChange("frameBreakImage");
const titleImageChange = imageChange("titleImage");


// Removes an image from the card
function clearImage(key) {
  return function () {
    imagesBase64[key] = null;
    updateResult();
  };
}
const clearMainImage = clearImage("mainImage");
const clearForegroundImage = clearImage("foregroundImage");
const clearFrameBreakImage = clearImage("frameBreakImage");
const clearTitleImage = clearImage("titleImage");

// Removes all art (image, foreground and frame break)
function clearArt() {
  imagesBase64.mainImage = imagesBase64.foregroundImage = imagesBase64.frameBreakImage = null;
  updateResult();
}


// Full Art drives the panel slider. Turning it on resets the slider to 0 (no panel, the art shows
// fully); raise it for a see-through panel behind the text. Off = 0 and greyed out.
// `panelOpacity` is only passed when restoring a saved card.
function setFullArt(on, panelOpacity = 0) {
  const slider = $("panelOpacity");
  // only reset when the state changes, so picking art on an already full-art card keeps the slider
  if (!on) slider.value = 0;
  else if (slider.disabled) slider.value = panelOpacity;
  $("fullArt").checked = on;
  slider.disabled = !on;
  updateResult();
}


// Popups (frame, game art, keywords, slab, tutorial)
function openPopup(id) {
  const popup = $(id);
  popup.style.visibility = "visible";
  popup.style.opacity = "1";
}
function closePopup(id) {
  const popup = $(id);
  popup.style.opacity = "0";
  popup.style.visibility = "hidden";
}
document.addEventListener("keyup", (e) => {
  if (e.key === "Escape") document.querySelectorAll(".default-popup").forEach((p) => closePopup(p.id));
});

function selectFrame() {
  updateFrameThumbs();
  markSelectedFrame();
  openPopup("frameSelectPopup");
}
async function selectArt() {
  await loadCardsIndex();
  renderArtGrid($("artSearch").value);
  openPopup("artSelectPopup");
  setTimeout(() => $("artSearch").focus(), 50);
}
function selectKeywords() {
  openPopup("keywordSelectPopup");
}
function clearKeywords() {
  cardSettings.glyphs = [];
  document.querySelectorAll(".keyword-choice").forEach((k) => k.classList.remove("selected"));
  updateResult();
}
function selectSlab() {
  openPopup("slabPopup");
}
function showTutorialPopup() {
  openPopup("tutorialPopup");
}
function closeTutorialPopup() {
  closePopup("tutorialPopup");
}


// Resets the background to default
function clearBackground() {
  $("backgroundColor").value = "#10072b";
  $("transparentBg").checked = false;
  updateResult();
}


// Downloads the card as PNG: both forms on computers, the shown form on phones
// Downloads one card as PNG: the Download button under each card on wide screens passes its
// form; the one under a single card (no form given) saves the form that is shown
function downloadCard(form) {
  const name = $("name").value;
  const base = name ? `OriginsCard-${name.replace(/[^a-zA-Z0-9]/g, "_")}` : "OriginsCard";
  const both = showBothForms();
  const shown = both ? (form === "art" ? "art" : "info") : cardSettings.form === "art" ? "art" : "info";
  const id = both && shown === "art" ? "cardImageArt" : "cardImage";
  const suffix = shown === "art" ? `-art${$("slab").checked ? "-slab" : ""}` : "-info"; // only the Art form goes in the slab
  $(id).toBlob((blob) => {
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
        frame: { color: cardSettings.frameColor, finish: cardSettings.frameFinish, fullArt: chk("fullArt"), form: val("cardForm", "info"), rarity: val("rarity", "auto"), panelOpacity: safeNum(val("panelOpacity", 70), 70) },
        keywords: [...cardSettings.glyphs],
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
          saga: val("saga"), label: val("slabLabel"), illustrator: val("illustrator"), setLine: val("setLine"),
          serial: val("serial"), gradeLabel: val("gradeLabel"), grade: val("grade"), footer: val("footer"), edition: val("edition"),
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

    const setVal = (id, value) => { const el = $(id); if (el != null && value != null) el.value = value; };
    const setChk = (id, value) => { const el = $(id); if (el != null && value != null) el.checked = !!value; };
    setVal("name", nameObj.text || "");
    setVal("fontSelect", nameObj.font || "Alphakind");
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
    setChk("slab", slab.show);
    ["saga", "illustrator", "setLine", "serial", "gradeLabel", "grade", "footer", "edition"].forEach((k) => setVal(k, slab[k]));
    setVal("slabLabel", slab.label || (slab.dark ? "black" : "holo")); // older files had a "dark" tick box

    offsetX = typeof mainImg.offsetX === "number" ? mainImg.offsetX : 0;
    offsetY = typeof mainImg.offsetY === "number" ? mainImg.offsetY : 0;
    if (FRAME_COLORS[frame.color]) cardSettings.frameColor = frame.color;
    if (FRAME_FINISHES[frame.finish]) cardSettings.frameFinish = frame.finish;
    // older files: "view: inspect", or a full-art card with no stats and no rules text, was the Art form
    const oldArt = frame.view === "inspect" || (frame.fullArt && stats.showCostPower === false && !((card.description || {}).raw || "").trim());
    setVal("cardForm", frame.form === "art" || (!frame.form && oldArt) ? "art" : "info");
    setVal("rarity", frame.rarity || "auto");
    $("panelOpacity").disabled = true; // so the saved slider value is applied below
    setFullArt(!!frame.fullArt, Number(frame.panelOpacity) || 0);
    cardSettings.glyphs = Array.isArray(card.keywords) ? card.keywords.filter((k) => GLYPHS.includes(k)) : [];
    document.querySelectorAll(".keyword-choice").forEach((k) => k.classList.toggle("selected", cardSettings.glyphs.includes(k.dataset.glyph)));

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

    updateResult();
    renderCard(true);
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
const cardCanvas = $("cardImage");
cardCanvas.ondragstart = function () {
  return false;
};
var isDragging = false;
var downPosition = { x: 0, y: 0, ox: 0, oy: 0 };
const canvasScale = () => cardCanvas.width / cardCanvas.getBoundingClientRect().width;

function dragStart(x, y) {
  isDragging = true;
  downPosition = { x, y, ox: offsetX, oy: offsetY };
}
function dragMove(x, y) {
  if (!isDragging) return;
  const s = canvasScale();
  offsetX = Math.round(downPosition.ox + (x - downPosition.x) * s);
  offsetY = Math.round(downPosition.oy + (y - downPosition.y) * s);
  updateResult();
}
const dragEnd = () => (isDragging = false);

// Mouse and touch events, on both previews (Info and Art)
for (const c of [cardCanvas, $("cardImageArt")]) {
  c.ondragstart = () => false;
  c.addEventListener("mousedown", (e) => dragStart(e.clientX, e.clientY));
  c.addEventListener("mousemove", (e) => dragMove(e.clientX, e.clientY));
  c.addEventListener("mouseup", dragEnd);
  c.addEventListener("mouseleave", dragEnd);
  c.addEventListener("dblclick", () => {
    offsetX = offsetY = 0;
    updateResult();
  });
  c.addEventListener("touchstart", (e) => {
    if (e.touches.length === 1) dragStart(e.touches[0].clientX, e.touches[0].clientY);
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
  foregroundImageChange,
  frameBreakImageChange,
  titleImageChange,
  clearMainImage,
  clearForegroundImage,
  clearFrameBreakImage,
  clearTitleImage,
  clearArt,
  setFullArt,
  setForm,
  setSlab,
  selectFrame,
  selectArt,
  selectKeywords,
  clearKeywords,
  selectSlab,
  closePopup,
  clearBackground,
  downloadCard,
  exportCard,
  importCard,
  importCardFile,
  showTutorialPopup,
  closeTutorialPopup,
  showCreditsPopup,
  hideCreditsPopup,
});

// Add frames to frameSelectPopup: one row per finish, one thumbnail per colour.
// The unit or spell shape is picked automatically from the Power/Health fields.
const frameSelectDiv = $("frameSelectDiv");
for (const finish in FRAME_FINISHES) {
  const categoryTitleDividerDiv = document.createElement("div");
  const categoryTitle = document.createElement("h2");
  categoryTitle.textContent = FRAME_FINISHES[finish];
  categoryTitleDividerDiv.appendChild(categoryTitle);
  const categoryDiv = document.createElement("div");
  categoryDiv.className = "frame-category";
  categoryTitleDividerDiv.appendChild(categoryDiv);
  frameSelectDiv.appendChild(categoryTitleDividerDiv);

  for (const color in FRAME_COLORS) {
    const choice = document.createElement("div");
    choice.className = "frame-choice";
    choice.dataset.frame = `${finish}_${color}`;
    const frameImg = document.createElement("img");
    frameImg.dataset.thumb = `${finish}_${color}`;
    frameImg.alt = `${FRAME_FINISHES[finish]} ${FRAME_COLORS[color]}`;
    frameImg.className = "frame-image";
    frameImg.loading = "lazy";
    const label = document.createElement("h3");
    label.textContent = FRAME_COLORS[color];
    choice.append(frameImg, label);
    choice.addEventListener("click", () => {
      cardSettings.frameColor = color;
      cardSettings.frameFinish = finish;
      updateResult();
      closePopup("frameSelectPopup");
    });
    categoryDiv.appendChild(choice);
  }
}
// Thumbnails follow the Full Art toggle
function updateFrameThumbs() {
  const prefix = $("fullArt").checked ? "unit_full_" : "unit_";
  document.querySelectorAll(".frame-choice img[data-thumb]").forEach((img) => {
    img.src = gameAsset(`frames/thumbs/${prefix}${img.dataset.thumb}.webp`);
  });
}
function markSelectedFrame() {
  const current = `${cardSettings.frameFinish}_${cardSettings.frameColor}`;
  document.querySelectorAll(".frame-choice").forEach((c) => c.classList.toggle("selected", c.dataset.frame === current));
}

// Add keyword glyphs to keywordSelectPopup (toggle on click)
const keywordSelectDiv = $("keywordSelectDiv");
for (const glyph of GLYPHS) {
  const choice = document.createElement("div");
  choice.className = "frame-choice keyword-choice";
  choice.dataset.glyph = glyph;
  const img = document.createElement("img");
  img.src = gameAsset(`icons/glyph_${glyph}.png`);
  img.alt = glyph;
  const label = document.createElement("h3");
  label.textContent = glyph.replace(/([a-z])([A-Z])/g, "$1 $2");
  choice.append(img, label);
  choice.addEventListener("click", () => {
    const i = cardSettings.glyphs.indexOf(glyph);
    if (i >= 0) cardSettings.glyphs.splice(i, 1);
    else cardSettings.glyphs.push(glyph);
    choice.classList.toggle("selected", i < 0);
    updateResult();
  });
  keywordSelectDiv.appendChild(choice);
}

// Game art picker (cards extracted by tools/extract_assets.py)
let cardsIndex = null;
async function loadCardsIndex() {
  if (cardsIndex) return cardsIndex;
  try {
    cardsIndex = await (await fetch(gameAsset("cards.json"))).json();
  } catch {
    cardsIndex = [];
  }
  return cardsIndex;
}

function renderArtGrid(filter = "") {
  const q = filter.trim().toLowerCase();
  const list = cardsIndex.filter((c) => !q || c.name.toLowerCase().includes(q));
  $("artSelectDiv").innerHTML = list.length
    ? list
        .map(
          (c) => `<button class="art-tile" data-id="${c.id}">
            <img loading="lazy" src="${gameAsset(`cards/${c.id}_thumb.webp`)}" alt="">
            <span>${c.legendary ? "★ " : ""}${c.name}<small>${c.type === "spell" ? "Spell" : "Unit"} · ${c.variant === "V00000" ? "Base art" : "Variant " + c.variant.slice(-3)}</small></span>
          </button>`
        )
        .join("")
    : `<p>No game art found. Run <code>tools/extract_assets.py</code> to extract it from your install.</p>`;
}

$("artSearch").addEventListener("input", (e) => renderArtGrid(e.target.value));
$("artSelectDiv").addEventListener("click", (e) => {
  const tile = e.target.closest(".art-tile");
  if (!tile) return;
  const c = cardsIndex.find((x) => x.id === tile.dataset.id);
  imagesBase64.mainImage = gameAsset(`cards/${c.id}_bg.webp`);
  imagesBase64.foregroundImage = null;
  imagesBase64.frameBreakImage = gameAsset(`cards/${c.id}_fg.webp`);
  imagesBase64.titleImage = c.nameplate ? gameAsset(`cards/${c.id}_name.webp`) : null;
  $("name").value = c.name;
  $("legendary").checked = c.legendary;
  // Spells have no Power/Health; give units some stats back if they were cleared
  if (c.type === "spell") {
    $("power").value = $("health").value = "";
  } else if ($("power").value === "" && $("health").value === "") {
    $("power").value = 2;
    $("health").value = 2;
  }
  // The game's alternate arts from V00010 up (V0001x, V0005x, V0020x) are its full-art versions
  if (Number(c.variant.slice(1)) >= 10) setFullArt(true);
  $("imageZoom").value = 0;
  offsetX = offsetY = 0;
  closePopup("artSelectPopup");
  updateResult();
});

updateResult();

// Rules-text icon palette: the game's inline text sprites (res/game/textsprites)
loadTextSprites().then((sprites) => {
  const box = $("textIcons");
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
