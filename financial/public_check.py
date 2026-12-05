"""Anonymous HTTPS smoke check. Wait briefly for the atomic Pages rollout."""

import os
import time
from urllib.request import urlopen, Request
from urllib.error import URLError
from artifacts import ROOT
from build import APP
from hashlib import sha256
import json

base = "https://jorgescu.github.io/"
expected = os.environ["GITHUB_SHA"]


def read(p):
    req = Request(
        base + p + "?revision=" + expected,
        headers={"User-Agent": "Inspectable-Systems-release-verification/1.0"},
    )
    with urlopen(req, timeout=20) as r:
        if r.status != 200:
            raise RuntimeError(r.status)
        return r.read()


for _ in range(24):
    try:
        if read("financial/rev.txt").decode().strip() == expected:
            break
    except URLError:
        pass
    time.sleep(5)
else:
    raise RuntimeError("No matching deployment")
for route in ("", "labs/", "work/"):
    s = read(route).decode()
    for app in APP:
        assert "/financial/" + app + "/" in s
for key, (title, _, _) in APP.items():
    page = read("financial/" + key + "/").decode()
    assert "<h1>" + title + "</h1>" in page and "connect-src 'none'" in page
m = json.loads(read("financial/manifest.json"))
assert m == json.loads((ROOT / "reference/manifest.json").read_text())
for key, signature in m["files"].items():
    assert sha256(read("financial/" + key)).hexdigest() == signature, key
print("Anonymous public bytes and three landing pages verified.", expected)
