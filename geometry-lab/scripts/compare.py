"""Use an unmodified, pinned Runout checkout on PYTHONPATH. No GPU required."""
import hashlib
import json
import sys
import numpy as np
from runout import GpuBvhPart, pair_distance_gpu

def compare(case):
    parts = []
    for payload in case["parts"]:
        raw = payload["obj"].encode()
        assert hashlib.sha256(raw).hexdigest() == payload["hash"]
        p = GpuBvhPart.from_obj(payload["name"], raw, device="cpu", ensure_outward=False)
        assert p.watertight
        np.testing.assert_allclose(
            [p.verts_mm.min(axis=0), p.verts_mm.max(axis=0)],
            payload["bounds"], rtol=0, atol=1e-9
        )
        parts.append(p)
    result = pair_distance_gpu(*parts, exact=True)
    gap = case["w"] / 2 - 24
    assert abs(result.min_distance_mm - max(0, gap)) < 1e-7
    assert bool(result.is_penetrating) == (gap < 0)
    hit = "INTERSECTING" in case["check"]["reply"]
    if abs(gap) > .0001:
        assert hit == result.is_penetrating
    return dict(w=case["w"], state=case["hash"], expected_mm=gap,
                distance_mm=result.min_distance_mm, penetrating=bool(result.is_penetrating),
                forma=case["check"]["reply"], decision=case["check"]["status"])

if __name__ == "__main__":
    cases = json.load(open(sys.argv[1]))
    report = dict(revision="bc1fa5e0d919429add1164e8ed535d0f01096407",
                  backend="CPU", results=[compare(c) for c in cases])
    print(json.dumps(report, indent=2, allow_nan=False))
