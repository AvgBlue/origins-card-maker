# Tools

## Local server
```bash
python3 tools/serve.py        # http://localhost:8790/CardMaker/ (pass a port to use another one)
```

## Rebuilding `res/game/` from the game
`res/game/` is extracted from a local Steam install of Origins TCG. Rebuild it after a game update
(run from the project folder):

```bash
python3 -m venv .venv && .venv/bin/pip install UnityPy numpy texture2ddecoder
.venv/bin/python tools/extract_assets.py            # art masks, icons, fonts, text icons + the starting art
.venv/bin/python tools/render_frames.py             # the grey frame layers (recoloured in the editor)
.venv/bin/python tools/make_finish.py tools/finish_sources/scales.png scales --scale 0.8 --amount 0.45   # extra finishes from images
.venv/bin/python tools/make_finish.py tools/finish_sources/webs.png webs --scale 1.0 --amount 0.6
.venv/bin/python tools/render_slab.py               # graded slab layers + label layout
```

`extract_assets.py` takes the game folder as an optional argument if it isn't found on its own.
