# Custom Origins Card Maker

A fan-made custom card maker for **Origins TCG** (Koin Games), built on
[joshey40's Custom Marvel Snap Card Maker](https://github.com/joshey40/joshey40.github.io) (MIT, see `LICENSE`).
The editor, popups, `.cmscard`-style import/export and drag & drop come from his code; the card
itself is drawn from layers extracted from the Origins TCG client.

Open `CardMaker/index.html` through a local web server: run `python3 tools/serve.py` from this folder, then visit http://localhost:8790/CardMaker/. It works like `python3 -m http.server`, but tells the browser to always check for newer files, so a normal reload never runs an old copy of the renderer.

## Features
- Name as text (game fonts) or an image, with zoom and height
- Mana, Power and Health; leave Power and Health empty for a Spell frame
- Rules text in the game's own font and spacing (Montserrat, as its TMP `Font_Body_Montserrat_Regular`), with `**bold**`, `*italic*` and the game's inline text icons (`{power}`, `{health}`, `{mana}` and the keyword icons, or `<sprite name=power>`), with a click-to-insert icon palette
- Good / Evil / Good & Evil tag and Legendary gem
- Image and frame break uploads; drag the card to move the image, drop images onto it
- Frame colour with an optional second colour (two-tone), previews of the plain, pattern, foil, scales and webs finishes, and a finish strength slider
- Style: the game's card styles, each a border (normal or thin) paired with an art layout (Standard, LowProfile, Ghost, NoFrame, NoFrame Thin, Alt: the game's art masks), with a see-through text panel on the full-art styles, and an optional frame break on the Info form
- Two forms per card, as in the game: Info (rules text, stats, Good/Evil tag) and Art (name logo, edition badge, set / illustrator / footer lines and rarity symbol), shown side by side on wide screens
- Background colour
- Graded slab rendered from the game's own slab model (CardSlab3D): holo, white, black or black holo label with name, tier (from the card's rarity), set, sideways serial and grade with its name (the game's 1-10 scale: Poor to Pristine) (in the game's Oswald Bold; a 10 gets the rainbow foil grade)
- Export / import `.origcard` files (zip with card.json + images), download as PNG

## Game assets
`res/game/` holds only the game files needed to render a card (about 5 MB: art masks, grey frame layers, icons, fonts, rules-text icons, the slab and the starting image). It is included in the repo, so the card maker works as soon as it is served. To rebuild it from your local Steam install:

```bash
python3 -m venv .venv && .venv/bin/pip install UnityPy numpy texture2ddecoder
.venv/bin/python tools/extract_assets.py            # art masks, icons, fonts, text icons + the starting art
.venv/bin/python tools/render_frames.py             # the grey frame layers (recoloured in the editor)
.venv/bin/python tools/make_finish.py tools/finish_sources/scales.png scales --scale 0.8 --amount 0.45   # extra finishes from images
.venv/bin/python tools/make_finish.py tools/finish_sources/webs.png webs --scale 1.0 --amount 0.6
.venv/bin/python tools/render_slab.py               # graded slab layers + label layout
```

Only what is needed to render your own cards is extracted: no game card art except Dracula's base image, which a new card starts with. Everything in `res/game/` is © Koin Games. This project is unofficial and not affiliated with Koin Games.
