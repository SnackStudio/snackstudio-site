"""Serve the static site on the local preview port assigned by the register."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


class PreviewServer(ThreadingHTTPServer):
    # Jumping straight to the map requests all its artwork at once.
    request_queue_size = 128


class PreviewHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def send_head(self):
        url = urlsplit(self.path)
        if url.path == "/work/bento" or url.path.startswith("/work/bento/"):
            self.send_response(308)
            self.send_header("Location", self.path.replace("/work/bento", "/work/smore", 1))
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        return super().send_head()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("port", type=int)
    public = Path(__file__).resolve().parents[1] / "public"
    handler = partial(PreviewHandler, directory=str(public))
    with PreviewServer(("127.0.0.1", parser.parse_args().port), handler) as server:
        server.serve_forever()
