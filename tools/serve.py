"""
Local server for the card maker: like `python3 -m http.server`, but it tells the browser to
check for a newer copy of every file (Cache-Control: no-cache). Without that, a normal reload
can keep running an old scripts/render.js after an edit.

Usage (from this project folder):
    python3 tools/serve.py [port]      (default port 8790)
Then open http://localhost:8790/CardMaker/
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8790
    handler = partial(NoCacheHandler, directory=str(ROOT))
    with ThreadingHTTPServer(("", port), handler) as server:
        print(f"Serving {ROOT} at http://localhost:{port}/CardMaker/")
        server.serve_forever()
