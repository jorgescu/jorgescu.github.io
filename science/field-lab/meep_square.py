"""Lossless 2D square, Ez(1,1), normalized units, metallic boundaries."""
import datetime, hashlib, json, math, os, sys, time
from pathlib import Path
import meep as mp
import numpy as np

def run(n):
    ref = math.sqrt(2)/2
    start = time.perf_counter()
    sim = mp.Simulation(cell_size=mp.Vector3(1,1), resolution=n, dimensions=2,
        boundary_layers=[], Courant=0.5, sources=[mp.Source(
        mp.GaussianSource(ref, fwidth=0.24), component=mp.Ez, center=mp.Vector3())])
    h = mp.Harminv(mp.Ez, mp.Vector3(), ref, 0.24)
    sim.run(mp.after_sources(h), until_after_sources=60)
    modes = [m for m in h.modes if abs(m.freq-ref)<0.12]
    if not modes:
        raise ValueError('No peak within the declared search window')
    peak = max(modes, key=lambda m: abs(m.amp))
    a=sim.get_array(center=mp.Vector3(),size=mp.Vector3(1,1),component=mp.Ez)
    sim.reset_meep()
    return dict(n=n,reference=ref,frequency=peak.freq,relative=abs(peak.freq/ref-1),
                seconds=time.perf_counter()-start, field=a.tolist())

record = dict(kind="simulation", backend="Meep "+mp.__version__, numpy=np.__version__,
    python=sys.version.split()[0], date=datetime.datetime.now(datetime.timezone.utc).isoformat(),
    source_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
    commit=os.getenv('GITHUB_SHA','local'), tolerance=0.01,
    runs=[run(n) for n in (20,40)])
record["passed"]=all(r['relative']<=record['tolerance'] for r in record['runs'])
with open("square.json","x") as f:
    json.dump(record,f,allow_nan=False)
for r in record['runs']:
    print(r['n'], r['frequency'], r['relative'])
