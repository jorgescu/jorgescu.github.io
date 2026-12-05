"""Anonymous byte checks after publication. No session, cookies or GitHub credentials."""
from hashlib import sha256
import json
from pathlib import Path
from time import sleep
from urllib.request import urlopen

base = "https://jorgescu.github.io/"
manifest = json.loads(Path("brand/perception/manifest.json").read_text())
lab = "instruments/perception-lab/"
chronos = "instruments/chronos-perception/"

def read(route, attempt):
    with urlopen(base + route + "?revision=" + manifest["commit"] + "&try=" + str(attempt), timeout=12) as r:
        assert r.status == 200
        return r.read()

def verify(attempt):
    assert json.loads(read(lab + "manifest.json", attempt)) == manifest
    for route, name in [(lab,"perception.html"),(chronos,"chronos.html"),
                        (lab+"inspectable-ui.js","inspectable-ui.js"), (lab+"tokens.css","tokens.css")]:
        digest = sha256(read(route, attempt)).hexdigest()
        assert digest == manifest["sha256"][name], name
        print(base+route,digest)
    for route in ("", "work/","labs/","work/chronos/","labs/chronos/"):
        s=read(route,attempt).decode()
        assert lab in s and chronos in s, route
        if not route:
            assert s.index("Selected work") < s.index('<article class="perception-feature"') < s.index('id="featured-essay-title"')
        print(base+route,"links verified")

for i in range(12):
    try:
        verify(i)
        break
    except (OSError, AssertionError, ValueError):
        if i==11:
            raise
        sleep(5)
