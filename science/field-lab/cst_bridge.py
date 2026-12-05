"""Opt-in CST template for a through waveguide. No paper text becomes VBA."""
import datetime, hashlib, json, math, os, platform, re, subprocess, sys, time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
RUNNER='f413b6d7a6a92e6963df491dbf20d884344a7adad042765200770c81b6d53e34'
def probe():
    try:
        from cst import interface
        ok=hasattr(interface,'DesignEnvironment')
    except (ImportError,OSError):
        ok=False
    return dict(system=platform.system(),interface=ok,license='unverified',runner=RUNNER)

def normalize(raw):
    """Caller explicitly declares GHz and dB. No automatic complex-to-dB inference."""
    rows=[]
    for line in raw.decode('utf-8-sig').splitlines():
        if not line.strip() or line.lstrip().startswith('#'):continue
        f,v=map(float,line.split())
        if not (8<=f<=12 and -400<=v<=10 and (not rows or f>rows[-1][0])):
            raise ValueError('Frequency ordering, band, units or magnitude invalid')
        rows.append([f,v])
        if len(rows)>20000:raise ValueError('Too many samples')
    if len(rows)<2:raise ValueError('Incomplete trace')
    return dict(kind='imported',sha256=hashlib.sha256(raw).hexdigest(),units=['GHz','dB'],rows=rows,
        warning='Origin and column interpretation require operator review. A through guide should have little reflection.')

def build(r):
    # WR-90 bore 22.86 x 10.16 mm, PEC walls, two end ports.
    r.add_history('Units','With Units\n .Geometry "mm"\n .Frequency "GHz"\nEnd With')
    r.add_brick('outer',(-1,-1,0),(23.86,11.16,50))
    r.add_brick('bore',(0,0,0),(22.86,10.16,50),'Vacuum')
    r.subtract('outer','bore')
    r.set_background_vacuum(0)
    r.set_boundary(*(['electric']*6))
    r.set_frequency_range(8,12)
    for i,z in enumerate((0,50),1):
        r.add_waveguide_port(i,(0,0,z),(22.86,10.16,z),orientation='zmin' if i==1 else 'zmax',modes=1)
    for field in ('Efield','Hfield'):
        r.add_field_monitor(field,10,field)
    r.rebuild()

def native():
    if os.name!='nt' or not probe()['interface']:raise RuntimeError('Windows CST interface unavailable')
    if hashlib.sha256((ROOT/'vendor/neil/cst_runner.py').read_bytes().replace(b'\r\n',b'\n')).hexdigest()!=RUNNER:
        raise ValueError('CSTRunner revision mismatch')
    sys.path.insert(0,str(ROOT))
    from vendor.neil.cst_runner import CSTRunner
    path=Path.cwd()/'cst-through'
    if not re.fullmatch(r'[A-Za-z]:/[\w./ -]+',path.as_posix()):raise ValueError('Unsafe working directory')
    path.mkdir() # refuse existing project
    r=CSTRunner()
    try:
        r.new_project(path)
        build(r)
        cells=r.update_mesh()
        if not 0<cells<=500000:raise ValueError('Mesh outside budget')
        r.save()
        if not r.run_time_domain_solver():raise RuntimeError('Solver failed')
        raw=path/'Export'/'S11.txt'
        if not r.export_result(r'1D Results\S-Parameters\S1,1',raw) or not 0<raw.stat().st_size<2000000:
            raise RuntimeError('Export failed')
        r.save()
        receipt=dict(**probe(),utc=datetime.datetime.now(datetime.timezone.utc).isoformat(),cells=cells,
            rawSHA256=hashlib.sha256(raw.read_bytes()).hexdigest(),review='Check column units and port mode before importing.')
        (path/'receipt.json').write_text(json.dumps(receipt))
    finally:r.close()

def main(args):
    if args==['detect']:print(json.dumps(probe()))
    elif len(args)==2 and args[0]=='import-ghz-db':
        path=Path(args[1])
        if not path.is_file() or path.stat().st_size>2000000:raise ValueError('File limit')
        print(json.dumps(normalize(path.read_bytes())))
    elif args==['run-licensed']:
        subprocess.run([sys.executable,__file__,'worker'],check=True,timeout=480)
    elif args==['worker']:native()
    else:raise ValueError('Use detect, run-licensed or import-ghz-db FILE')
if __name__=='__main__':
    try:main(sys.argv[1:])
    except Exception as e:
        print(json.dumps(dict(status='FAILED',error=str(e))),file=sys.stderr)
        sys.exit(2)
