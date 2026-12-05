"""Offline study compiler and verifier. Only two fixed templates can execute."""
import argparse, datetime, importlib.metadata, json, platform, subprocess, sys, time, zipfile
from pathlib import Path
from protocol import Study, Evidence, ROOT, read, parse, fixture, canonical, sha, digest
from journal import Journal,verify_trace
from formulas import audit
from ingest import ingest
from vendor.chronos.tests import oracle

limits=parse(read(ROOT/'studies/criteria.json'))
def inputs():
    files=[ROOT/k for k in ('study.py','protocol.py','formulas.py','ingest.py','journal.py',
           'field-lab/run.cjs','field-lab/yee.js','studies/criteria.json','requirements.lock')]
    files+=list(ROOT.glob('studies/*/model_spec.yaml'))
    files+=[p for p in (ROOT/'vendor').rglob('*') if p.suffix in {'.ts','.py','.mjs'}]
    return {p.relative_to(ROOT).as_posix():sha(read(p)) for p in sorted(files)}
def code_commit():
    try:
        return subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,stderr=subprocess.DEVNULL,text=True).strip()
    except (OSError,subprocess.CalledProcessError):
        p=ROOT/'evidence/revision.txt'
        return p.read_text().strip() if p.exists() else 'uncommitted'
def compile_cases(model):
    if model.solver=='yee/1':return [p.model_dump() for p in model.parameters]
    return [oracle.scenario([oracle.task('A',p.periodA,p.costA,priority=2),
            oracle.task('B',p.periodB,p.cost,priority=1)],p.policy,p.horizon) for p in model.parameters]

def evaluate(s,obs,formula):
    em=s.model_spec.solver=='yee/1'
    known=s==Study.model_validate(fixture('schneider' if em else 'liu'))
    gaps=[]
    passed=all(r['passed'] for r in formula)
    for i,r in enumerate(obs):
        r.update(id=f'{s.claim.id}-{i+1}',kind='simulation')
        if em:
            for v in r['checks']:
                if v['passed']:continue
                grid=[a for a in r['checks'] if 'grid' in a['name']]
                match=bool(grid) and all(a['passed'] for a in grid)
                gaps.append(dict(id=r['id'],metric=v['name'],error=v['error'],
                    demonstrated='Recorded residual exceeds its fixed tolerance.',
                    plausible='Finite-grid dispersion and impedance sampling.' if match else 'Windowing or discretization.',
                    unknown='Individual error contributions have not been isolated.'))
                if not (known and i==1 and 'continuum' in v['name']):passed=False
            if 'sweep' in r and not r['sweep']['passed']:
                passed=False
                gaps.append(dict(id=r['id'],metric='order',unknown='Outside target or unresolved.'))
        elif known:
            expected=[False,False,True,False,True,False,True][i]
            r['expectedMiss']=expected
            if expected!=bool(r['result']['misses']):
                passed=False
                gaps.append(dict(id=r['id'],metric='miss',unknown='Mismatch with feasibility pattern.'))
    if not known:
        state='UNEXAMINED'
    elif not passed: state='INCONCLUSIVE'
    else: state='PARTIALLY REPRODUCED' if em else 'REPRODUCED UNDER STATED CONDITIONS'
    return dict(status=state,targets=limits,evidence=['analytical','simulation'],discrepancies=gaps,
        scope=('Selected grid coefficient only. Continuum agreement is assessed separately.' if em else
              'Selected integer cases only. EDF is an extension.') if known else
              'Unregistered claim. Computation checks the template only. No attribution to this source.')
class Rejected(ValueError):
    def __init__(self,error,trace):
        super().__init__(str(error)[:500])
        self.trace=trace
def run(raw):
    clock=time.perf_counter()
    started=datetime.datetime.now(datetime.timezone.utc).isoformat()
    j=Journal(digest(raw))
    step=1
    try:
        s=Study.model_validate(raw)
        em=s.model_spec.solver=='yee/1'
        j.emit(step,'validator','valid_observation')
        step=2
        formula=audit(em)
        j.emit(step,'validator','valid_observation' if all(x['passed'] for x in formula) else 'invalid_observation')
        step=3
        j.emit(step,'runtime','begin_plan')
        cases=compile_cases(s.model_spec)
        step=4
        if not __debug__:raise ValueError('Oracle requires assertions')
        if s.claim.type not in ('mathematical','computational','comparative','methodological'):
            j.emit(step,'policy','deny_capability')
            raise ValueError('No authorized evidence template for this claim type')
        j.emit(step,'policy','allow_read')
        step=5
        j.emit(step,'state','await_tool')
        j.emit(step,'tool','dispatch')
        if em:
            out=subprocess.run(['node','--max-old-space-size=128',str(ROOT/'field-lab/run.cjs')],
                input=canonical(cases),text=True,capture_output=True,timeout=20,check=True)
        else: out=oracle.cli_batch(cases)
        j.emit(step,'state','resume')
        step=6
        obs=parse(out.stdout) if em else [
            dict(workload=w,result=r,oracle=list(oracle.check_trace(w,r))) for w,r in zip(cases,out,strict=True)]
        if len(cases)!=len(obs):raise ValueError('Incomplete batch')
        j.emit(step,'validator','valid_observation')
        step=7
        ver=evaluate(s,obs,formula)
        j.emit(step,'validator','evidence_present')
        step=8
        runtime={'python':platform.python_version(),'node':subprocess.check_output(['node','-v'],text=True).strip(),
                 **{k:importlib.metadata.version(k) for k in ('sympy','pydantic','mpmath')}}
        commit,files=code_commit(),inputs()
        j.emit(step,'state','complete')
        trace=j.export()
    except Exception as e:
        if j.state!='SUCCEEDED':
            j.emit(step,'state','bad_args' if step==1 else 'permission_denied' if step==4 else 'unexpected_failure')
            raise Rejected(e,j.export()) from e
        raise
    finally:j.store.close()
    bundle=dict(study=raw,execution=dict(commit=commit,files=files,runtime=runtime,
        started=started,seconds=time.perf_counter()-clock,seed=None,state='SUCCEEDED',trace=trace),
        observations=obs,formula=formula,verification=ver)
    bundle['hashes']=dict(input=digest(raw),observations=digest(obs),payload=digest(bundle))
    verify(bundle)
    return bundle
def verify(bundle):
    b=Evidence.model_validate(bundle)
    h=b.hashes
    obs=bundle['observations']
    if (h.input!=digest(bundle['study']) or h.input!=b.execution.trace['input'] or
        h.observations!=digest(obs) or h.payload!=digest({k:v for k,v in bundle.items() if k!='hashes'}) or
        b.execution.files!=inputs() or verify_trace(b.execution.trace)!='SUCCEEDED'):
        raise ValueError('Integrity or source mismatch')
    for i,(r,p) in enumerate(zip(obs,compile_cases(b.study.model_spec),strict=True)):
        if r['kind']!='simulation' or r['id']!=f'{b.study.claim.id}-{i+1}' or r.get('p',r.get('workload'))!=p:
            raise ValueError('Orphan observation')
    return h.payload
def science_only(v):
    if isinstance(v,dict):return {k:science_only(x) for k,x in v.items() if k!='ms'}
    if isinstance(v,list):return [science_only(x) for x in v]
    return v
def compare(a,b):
    verify(a)
    verify(b)
    return {k:science_only(a[k])==science_only(b[k]) for k in ('study','observations','formula','verification')}
def save(path,v):
    with open(path,'x',encoding='utf8') as f:json.dump(v,f,indent=2,allow_nan=False)
def main():
    p=argparse.ArgumentParser(description=__doc__)
    actions=p.add_subparsers(dest='cmd',required=True)
    for name in ['ingest','validate','run','verify','compare','reproduce','export']:
        sub=actions.add_parser(name)
        sub.add_argument('file')
        if name in ('run','compare','export','ingest'):sub.add_argument('other')
    args=p.parse_args()
    if args.cmd=='ingest':
        save(args.other,ingest(args.file))
        return
    v=fixture(args.file) if args.file in ('schneider','liu') else parse(read(args.file))
    if args.cmd=='run':save(args.other,run(v))
    elif args.cmd=='validate':print(Study.model_validate(v).claim.id)
    elif args.cmd=='verify':print('Integrity only',verify(v))
    elif args.cmd in ('compare','reproduce'):
        verify(v)
        b=parse(read(args.other)) if args.cmd=='compare' else run(v['study'])
        checks=compare(v,b)
        print(canonical(checks))
        if not all(checks.values()):sys.exit(1)
    elif args.cmd=='export':
        verify(v)
        with zipfile.ZipFile(args.other,'x',compression=zipfile.ZIP_DEFLATED) as z:
            z.writestr('evidence.json',canonical(v))
            z.writestr('model_spec.yaml',canonical(v['study']))
            for name in [*inputs(),'vendor/neil/LICENSE','studies/plan.md','README.md','sep.schema.json']:
                z.write(ROOT/name,name)
            z.writestr('evidence/revision.txt',v['execution']['commit'])
if __name__=='__main__':
    try:main()
    except Exception as exc:
        print(json.dumps(dict(error=type(exc).__name__,detail=str(exc)[:500],trace=getattr(exc,'trace',None))),file=sys.stderr)
        sys.exit(2)
