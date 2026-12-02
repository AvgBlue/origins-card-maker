# Custom Origins Card Maker

A fan-made custom card maker for **Origins TCG** (Koin Games), built on
[joshey40's Custom Marvel Snap Card Maker](https://github.com/joshey40/joshey40.github.io) (MIT, see `LICENSE`).
The editor, popups, `.cmscard`-style import/export and drag & drop come from his code; the card
itself is drawn from layers extracted from the Origins TCG client.

Open `CardMaker/index.html` through a local web server (for example `python3 -m http.server 8766` from this folder, then visit http://localhost:8766/CardMaker/).

## Features
- Name as text (game fonts) or an image, with zoom and height
- Mana, Power and Health; leave Power and Health empty for a Spell frame
- Rules text with `**bold**`, `*italic*` and `{power} {health} {mana}` icons
- Good / Evil / Good & Evil tag, Legendary gem and corner tag
- Image, foreground and frame break uploads; drag the card to move the image, drop images onto it
- Pick any card art from the game (already split into image, frame break and nameplate)
- Frame picker: 8 colours × plain / pattern / foil, rendered from the game's frame shader inputs
- Keyword glyphs, background colour, optional graded collector slab
- Export / import `.origcard` files (zip with card.json + images), download as PNG

## Game assets
`res/game/` is generated from your local Steam install:

```bash
python3 -m venv .venv && .venv/bin/pip install UnityPy numpy texture2ddecoder
.venv/bin/python tools/extract_assets.py            # everything (~95 MB of card art)
.venv/bin/python tools/extract_assets.py --no-art   # frames, icons, fonts only
.venv/bin/python tools/render_frames.py             # flat frame layers + picker thumbnails
```

Everything in `res/game/` is © Koin Games. This project is unofficial and not affiliated with Koin Games.
