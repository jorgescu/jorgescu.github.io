"""Exact RGB difference for equal-sized, opaque browser captures. No baseline updates."""
import argparse
import json
from hashlib import sha256
from pathlib import Path
from PIL import Image, ImageChops

def compare(baseline, candidate, output):
    with Image.open(baseline) as a, Image.open(candidate) as b:
        if a.size != b.size:
            raise ValueError("Different capture size. Investigate the layout before comparing.")
        d = ImageChops.difference(a.convert("RGB"), b.convert("RGB"))
        red, green, blue = d.split()
        peak = ImageChops.lighter(ImageChops.lighter(red,green),blue)
        mask = peak.point(lambda c: 255 if c else 0)
        if Path(output).resolve() in [Path(p).resolve() for p in (baseline,candidate)]:
            raise ValueError("Capture is read-only")
        mask.save(output)
        return dict(pixels=mask.histogram()[255], bounds=mask.getbbox(), size=a.size,
                    hashes=[sha256(Path(p).read_bytes()).hexdigest() for p in (baseline,candidate,output)])

if __name__ == "__main__":
    p=argparse.ArgumentParser()
    for arg in ('baseline','candidate','output'):
        p.add_argument(arg)
    p.add_argument('--expect-equal',action='store_true')
    a=p.parse_args()
    result=compare(a.baseline,a.candidate,a.output)
    print(json.dumps(result))
    if a.expect_equal and result['pixels']:
        raise SystemExit(1)

