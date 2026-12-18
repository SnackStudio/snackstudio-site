"""Write the crawler indexes from the public pages. Use --check to detect drift."""
import argparse
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree as ET


PUBLIC = Path(__file__).resolve().parents[1] / "public"
ORIGIN = "https://snackstud.io"


class Head(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.meta = {}
        self.canonical = None
        self.feed(page.read_text().partition("</head>")[0])

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "link" and attrs.get("rel") == "canonical":
            self.canonical = attrs["href"]
        if tag == "meta":
            self.meta[attrs.get("name") or attrs.get("property")] = attrs.get("content", "")


def indexes():
    sitemap = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    groups = {"Studio": [], "Projects and guides": [], "Journal articles": []}
    pages = sorted(PUBLIC.rglob("index.html"), key=lambda p: (len(p.parts), p))
    for page in pages:
        route = page.relative_to(PUBLIC).as_posix().removesuffix("index.html")
        if route.startswith("concepts/"):
            continue
        head = Head(page)
        if "noindex" in head.meta.get("robots", "").lower():
            continue
        url = ORIGIN + "/" + route
        if head.canonical != url:
            raise ValueError(f"{page}: expected canonical {url}")
        ET.SubElement(ET.SubElement(sitemap, "url"), "loc").text = url
        group = "Studio"
        if route.count("/") > 1:
            group = "Journal articles" if route.startswith("journal/") else "Projects and guides"
        title = head.meta["og:title"].split(" · ")[0]
        groups[group].append(f"- [{title}]({url}): {head.meta['description']}")
    ET.indent(sitemap)
    directory = ["# Snack Studio", "", "> Interactive production for agencies."]
    for label, links in groups.items():
        directory.extend(["", "## " + label, "", *links])
    return {
        "sitemap.xml": '<?xml version="1.0" encoding="UTF-8"?>\n' + ET.tostring(sitemap, encoding="unicode") + "\n",
        "llms.txt": "\n".join(directory) + "\n",
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    check = parser.parse_args().check
    for filename, content in indexes().items():
        path = PUBLIC / filename
        if check:
            if not path.exists() or path.read_text() != content:
                raise SystemExit(f"Regenerate {filename} with python3 scripts/site-index.py")
        else:
            path.write_text(content)
