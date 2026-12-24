"""Serve the static site on the local preview port assigned by the register."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class PreviewServer(ThreadingHTTPServer):
    # Jumping straight to the map requests all its artwork at once.
    request_queue_size = 128


class PreviewHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("port", type=int)
    public = Path(__file__).resolve().parents[1] / "public"
    handler = partial(PreviewHandler, directory=str(public))
    with PreviewServer(("127.0.0.1", parser.parse_args().port), handler) as server:
        server.serve_forever()
