"""Strict release integrity. Compare independent runs without assuming identical clocks."""

from artifacts import ROOT, sha, revision, package
import gzip
import json
import math
from pathlib import Path
import sys

REF = ROOT / "reference"


def check(out):
    if not __debug__:
        raise RuntimeError("Assertions disabled")
    m = json.loads((out / "manifest.json").read_text())
    assert m["code_sha256"] == revision()
    for name, digest in m["files"].items():
        assert Path(name).name == name and sha(out / name) == digest, name
    return m


def compare(x, y, path=""):
    if isinstance(x, dict):
        assert set(x) == set(y), path
        for k in x:
            if k not in ("elapsed_ms", "timestamp"):
                compare(x[k], y[k], path + "/" + k)
    elif isinstance(x, list):
        assert len(x) == len(y), path
        for i, (a, b) in enumerate(zip(x, y)):
            compare(a, b, f"{path}/{i}")
    elif isinstance(x, float):
        assert math.isclose(x, y, rel_tol=1e-9, abs_tol=1e-8), (path, x, y)
    else:
        assert x == y, (path, x, y)


def unpack(out):
    out.mkdir(parents=True)
    m = json.loads((REF / "manifest.json").read_text())
    d = json.loads(gzip.decompress((REF / "results.json.gz").read_bytes()))
    (out / "thread.jsonl").write_bytes((REF / "thread.jsonl").read_bytes())
    package(out, d, m["environment"])
    assert check(out) == m, "Reference changed"
    for p, item in json.loads((ROOT / "vendor.json").read_text())["files"].items():
        assert sha(ROOT / "vendor" / p) == item["sha256"], p
    return d, m


if __name__ == "__main__":
    import tempfile
    from research import replay

    fresh = Path(sys.argv[1])
    with tempfile.TemporaryDirectory() as tmp:
        d, m = unpack(Path(tmp) / "ref")
        other = check(fresh)
        assert (
            m["experiments"] == other["experiments"] and other["events"] == m["events"]
        )
        compare(d, json.loads((fresh / "results.json").read_text()))
        for a, b in zip(
            replay(REF / "thread.jsonl"), replay(fresh / "thread.jsonl"), strict=True
        ):
            a.pop("ts")
            b.pop("ts")
            if a["type"] == "tool_result":
                a["content"] = json.loads(a["content"])
                b["content"] = json.loads(b["content"])
            compare(a, b)
    print("Reproduction matches frozen reference.")
