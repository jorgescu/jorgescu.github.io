"""Verify local distribution, or compare a Pages deployment anonymously to staged bytes."""

import hashlib
import json
import os
import sys
import time
import urllib.request
import urllib.parse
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


for i in range(4):
    try:
        obtain("/infrastructure/atlas/", dig((point / "atlas/index.html").read_bytes()))
        break
    except (OSError, AssertionError):
        if i == 3:
            raise
        time.sleep(8)
for path in ["/", "/work/", "/labs/", "/infrastructure/lab/", "/ecosystem/", "/instruments/workspace/"]:
    obtain(path, dig((root / path.lstrip("/") / "index.html").read_bytes()))
for filename in ("sitemap-index.xml", "sitemap-0.xml", "robots.txt"):
    obtain("/" + filename, dig((root / filename).read_bytes()))
for row in files:
    if not row["url"].endswith("index.html"):
        obtain(row["url"], row["sha256"])
obtain("/" + asset.relative_to(root).as_posix(), dig(asset.read_bytes()))
