"""Restrict the MP-30 handoff to the exact box convention emitted by this template."""
import hashlib
import json
import sys
import math
import runpy
from pathlib import Path

def validate(data):
    lines = data["obj"].strip().splitlines()
    faces = [x for x in lines if x.startswith("f ")]
    v = [list(map(float, x.split()[1:])) for x in lines if x.startswith("v ")]
    a, _, b = v[6]
    expected = [[x*a,y*a,z*b] for z in (-1,1) for x,y in
                [(-1,-1),(1,-1),(1,1),(-1,1)]]
    if (data["unit"]!="mm" or data["plane"]!="z=0" or
        hashlib.sha256(data["obj"].encode()).hexdigest()!=data["hash"] or
        not 20 <= a <= 38 or not 1 <= b <= 3.5 or v != expected or
        faces!=["f 5 6 7 8","f 1 4 3 2","f 1 2 6 5","f 3 4 8 7","f 4 1 5 8","f 2 3 7 6"]):
        raise ValueError("Only a centered square section is supported")
    return dict(state=data["state"], obj_sha256=data["hash"],unit_m=2*a/1000,
                xy=[1,1], section_mm=0,discarded_depth_mm=2*b,
                grid_mm=[2*a/n for n in (20,40)], boundary_snap_mm=0)

if __name__=="__main__":
    domain=validate(json.loads(Path(sys.argv[1]).read_text()))
    print(domain)
    if len(sys.argv)>2:
        path=Path(sys.argv[2])
        if hashlib.sha256(path.read_bytes()).hexdigest()!="6c6342581875f8f62a1b0c83828c62378a81280cfdd12838b722f9932d629495":
            raise ValueError("MP-30 source changed")
        runpy.run_path(str(path),run_name="__main__")
        output=json.loads(Path("square.json").read_text())
        if not output["passed"] or [r["n"] for r in output["runs"]]!=[20,40]:
            raise ValueError("MP-30 acceptance failed")
        for row in output["runs"]:
            if not math.isfinite(row["frequency"]) or abs(row["frequency"]*math.sqrt(2)-1)>.01:
                raise ValueError("Reference check failed")
        output["geometry"]=domain
        with open("coupled.json","x") as f:
            json.dump(output,f,allow_nan=False)
