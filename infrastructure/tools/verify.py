"""Verify local distribution, or compare a Pages deployment anonymously to staged bytes."""

import hashlib
import json
import os
import re
import sys
import time
import urllib.request
import urllib.parse
import xml.etree.ElementTree as ET
from pathlib import Path
from html.parser import HTMLParser

root = Path("site")
point = root / "infrastructure"
asset = next(
    p
    for p in point.glob("*/manifest.json")
    if p.parent.name in (point / "atlas/index.html").read_text()
)
manifest = json.loads(asset.read_text())


def dig(b):
    return hashlib.sha256(b).hexdigest()


class Links(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for k, v in attrs:
            if k not in ("href", "src") or not v or v.startswith(("https:", "#")):
                continue
            path = root / urllib.parse.urljoin(
                "/infrastructure/" + app + "/", v
            ).lstrip("/")
            assert path.exists(), path


for app in ("atlas", "lab"):
    Links().feed((point / app / "index.html").read_text())
for filename in ("index.html", "work/index.html", "labs/index.html"):
    text = (root / filename).read_text()
    assert all(
        text.count('href="/infrastructure/' + app + '/"') == 1
        for app in ("atlas", "lab")
    )
home = (root / "index.html").read_text()
assert (
    home.index("Selected work")
    < home.index('class="infra-pair"')
    < home.index('id="featured-essay-title"')
)
files = manifest["files"]
for row in files:
    assert dig((root / row["url"].lstrip("/")).read_bytes()) == row["sha256"]
print("Verified local routes, essay order and", len(files), "distribution digests.")
if "--public" not in sys.argv:
    sys.exit()
assert manifest["sha"] == os.environ["GITHUB_SHA"]
base = "https://inspectable.systems"


def obtain(path, expect):
    # A different revision is a failed observation, never silently accepted.
    url = base + path + "?build=" + manifest["sha"]
    with urllib.request.urlopen(url, timeout=12) as res:
        assert res.status == 200 and res.geturl().startswith(base + "/")
        data = res.read(2000001)
        assert len(data) <= 2000000, path
        actual = dig(data)
        if path.endswith(".mjs"):
            assert "javascript" in res.headers.get("Content-Type", "")
        assert actual == expect, path
        print("Anonymous HTTP 200 + SHA-256", path, actual)


# Verify the staged sitemap itself and every canonical destination. Use the
# local build as the source of expected paths and hashes, never a remote list.
ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
locations = ET.parse(root / "sitemap-0.xml").findall(f"{ns}url/{ns}loc")
paths = set()
for loc in locations:
    assert loc.text and loc.text.startswith(base + "/"), loc.text
    paths.add(loc.text.removeprefix(base))
assert len(paths) == len(locations)
assert {"/", "/work/", "/labs/", "/infrastructure/lab/", "/infrastructure/atlas/",
        "/ecosystem/", "/instruments/workspace/"} <= paths

# The directory also links to independent, non-indexed releases.
directory = (root / "ecosystem/index.html").read_text()
cards = re.findall(r'<h2><a href="([^"]+)">.*?</h2>.*?<code>([0-9a-f]{64})</code>',
                   directory, re.S)
assert len(cards) == len(dict(cards)) == 12
entries = dict(cards)
targets = {}
for path in sorted(paths | entries.keys()):
    assert re.fullmatch(r"/[A-Za-z0-9._/-]*", path) and ".." not in path and "//" not in path
    file = root / path[1:]
    if path.endswith("/"):
        file /= "index.html"
    assert file.resolve().is_relative_to(root.resolve()) and file.is_file(), path
    targets[path] = dig(file.read_bytes())
    if path in entries:
        assert targets[path] == entries[path], path

# Wait for the new version before checking all other pages.
for i in range(4):
    try:
        obtain("/infrastructure/atlas/", targets["/infrastructure/atlas/"])
        break
    except (OSError, AssertionError):
        if i == 3:
            raise
        time.sleep(8)
for path, digest in targets.items():
    if path != "/infrastructure/atlas/":
        obtain(path, digest)
for filename in ("sitemap-index.xml", "sitemap-0.xml", "robots.txt"):
    obtain("/" + filename, dig((root / filename).read_bytes()))
for row in files:
    if not row["url"].endswith("index.html"):
        obtain(row["url"], row["sha256"])
obtain("/" + asset.relative_to(root).as_posix(), dig(asset.read_bytes()))
