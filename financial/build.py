"""Project the locked reference into three static routes. Standard library only."""

from artifacts import ROOT, dumps
from interop import export
from verify import unpack
from pathlib import Path
import json
import re
import sys
from shutil import copyfile

APP = {
    "quant-lab": (
        "Quant Lab",
        "Inspectable quantitative systems.",
        "Replay seven rules against historic exchange rates. Inspect when each input became available.",
    ),
    "risk-atlas": (
        "Risk Atlas",
        "Making uncertainty visible.",
        "Change a model while holding the shocks fixed. Inspect tail losses, portfolio geometry and options.",
    ),
    "market-intelligence-lab": (
        "Market Intelligence Lab",
        "From information to auditable decisions.",
        "Follow a failed hypothesis through five annual tests and eight recorded research tools.",
    ),
}
STATIC = ("ids.css", "style.css", "mark.svg", "app.js", "math.js", "IDS-LICENSE.txt")


def build(out):
    d, m = unpack(out)
    export(out, d)
    raw = [json.loads(s) for s in (out / "thread.jsonl").read_text().splitlines()]
    payload = dumps(dict(data=d, manifest=m, thread=raw)).replace("<", "\\u003c")
    src = ROOT / "web"
    for file in STATIC:
        copyfile(src / file, out / file)
    for file in ("NOTICE", "LICENSE"):
        copyfile(ROOT / "vendor" / file, out / (file + ".txt"))
    base = (src / "base.html").read_text()
    assert "connect-src 'none'" in base and "form-action 'none'" in base
    assert not re.search(
        r"\b(eval|Function|fetch|WebSocket|XMLHttpRequest|sendBeacon|innerHTML|Worker|importScripts)\b",
        (src / "app.js").read_text() + (src / "math.js").read_text(),
    )
    for key, (name, tag, _) in APP.items():
        (out / key).mkdir()
        page = (
            base.replace("__TITLE__", name)
            .replace("__TAG__", tag)
            .replace("__ROUTE__", key)
        )
        (out / key / "index.html").write_text(page.replace("__DATA__", payload))
    (out / "index.html").write_text(
        '<!doctype html><html lang="en"><title>Financial observability</title><meta http-equiv="refresh" content="0;url=quant-lab/"><a href="quant-lab/">Quant Lab</a></html>'
    )
    print("Static evidence ready", m["events"], "events")


if __name__ == "__main__":
    build(Path(sys.argv[1]))
