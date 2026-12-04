# Origins Card Maker

A fan-made custom card maker for **Origins TCG** (Koin Games). Design your own cards in the game's
own frames, finishes and graded slab, then download them as PNG.

**▶ Open it: https://avgblue.github.io/origins-card-maker/**

It runs entirely in the browser: no account, no upload, nothing leaves your computer. Your card is
saved only when you click **Export** (a `.origcard` file you can import again later).

Built on [joshey40's Custom Marvel Snap Card Maker](https://github.com/joshey40/joshey40.github.io)
(MIT, see `LICENSE`). The editor, popups, import/export and drag & drop come from his code; the card
itself is drawn from layers extracted from the Origins TCG client.

## Features
- **Two forms per card, as in the game.** Info has the rules text, stats and Good/Evil tag. Art has the name logo, edition badge, set / illustrator / footer lines and rarity symbol. Flip between them with the Info / Art switch, or turn on **Side by side** on a wide screen to see both.
- **Name** as text (game fonts) or an uploaded logo image, with zoom and height.
- **Mana, Power and Health.** Leave Power and Health empty for a Spell frame.
- **Rules text** in the game's own font and spacing, with:
  - `**bold**` and `*italic*`;
  - the game's bold red and green keywords (`!!4 damage!!`, `^^Heal 4^^`);
  - inline icons (`{power}`, `{health}`, `{mana}` and the keyword icons, or the game's `<sprite name=power>`), with a click-to-insert palette.
- **Good / Evil / Good & Evil tag** and the winged Legendary mana gem.
- **Art and frame break.** Upload the art and a frame-break image (drag the card to move the art, or drop images onto it). One switch makes the character break out of the frame on both forms.
- **Frame colour**, with an optional second colour (two-tone). Five finishes (plain, pattern, foil, scales, webs) with previews and a strength slider.
- **Style:** the game's card styles, each a border (normal or thin) paired with an art layout (Standard, LowProfile, Ghost, NoFrame, NoFrame Thin, Alt). The full-art styles get a see-through text panel.
- **Edition badge** on either form, with your own text.
- **Graded slab** from the game's own slab model:
  - holo, white, black or black holo label;
  - the label shows the card name, tier (from the rarity), set line, a sideways serial and the grade with its name (the game's 1–10 scale, Poor to Pristine; a 10 gets the rainbow foil grade).
- **Background colour**, or keep it transparent.
- **Download** as PNG. **Export / Import** `.origcard` files (a zip with `card.json` and your images).
- Works on phones and computers.

## Run it locally
It is a static site (HTML, CSS and JavaScript modules, no build step), but it has to be served over
HTTP; opening `CardMaker/index.html` as a file will not render cards.

```bash
python3 tools/serve.py
```

Then open http://localhost:8790/CardMaker/. `tools/serve.py` works like `python3 -m http.server` but
tells the browser to always check for newer files, so a normal reload never runs an old copy of the
renderer. Pass a port to use another one: `python3 tools/serve.py 8791`.

## Publishing on GitHub Pages
The site is served straight from the repository, with no build step:

1. On GitHub, open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**, pick `main` and `/ (root)`, and save.
3. After a minute the site is live at `https://<user>.github.io/origins-card-maker/`. The root `index.html` sends visitors on to `CardMaker/`.

Every push to `main` republishes it. `.nojekyll` tells Pages to serve the files as they are.
GitHub Pages on a private repository needs a paid GitHub plan; on the free plan the repository has
to be public.

## Project layout
| Path | What it is |
| --- | --- |
| `CardMaker/` | The editor page: `index.html`, `script.js` (editor, import/export, drag & drop), `cardmaker.css` |
| `scripts/render.js` | The card renderer: draws a card (and the slab) on a canvas from the game layers |
| `css/fonts.css` | The game fonts used for card names |
| `res/game/` | The game files needed to render a card (see below) |
| `res/img/` | Site icons and buttons |
| `tools/` | The local server and the scripts that extract `res/game/` from the game |

## Game assets
`res/game/` holds only the game files needed to render a card (about 5 MB: art masks, grey frame
layers, icons, fonts, rules-text icons, the slab and the starting image). It is included in the repo,
so the card maker works as soon as it is served. To rebuild it from your local Steam install:

```bash
python3 -m venv .venv && .venv/bin/pip install UnityPy numpy texture2ddecoder
.venv/bin/python tools/extract_assets.py            # art masks, icons, fonts, text icons + the starting art
.venv/bin/python tools/render_frames.py             # the grey frame layers (recoloured in the editor)
.venv/bin/python tools/make_finish.py tools/finish_sources/scales.png scales --scale 0.8 --amount 0.45   # extra finishes from images
.venv/bin/python tools/make_finish.py tools/finish_sources/webs.png webs --scale 1.0 --amount 0.6
.venv/bin/python tools/render_slab.py               # graded slab layers + label layout
```

Only what is needed to render your own cards is extracted: no game card art except Dracula's base
image, which a new card starts with.

## Disclaimer
This is an unofficial fan project. It is not affiliated with, endorsed by or sponsored by Koin Games.
Origins TCG and everything in `res/game/` (art, frames, icons and fonts) are © Koin Games or their
respective owners. Cards made with this tool are fan creations, not official cards.

## License
The code is MIT licensed (see `LICENSE`), as is the original card maker it is based on. The MIT
license covers the code only, not the game assets in `res/game/`.
