"""Run from the pinned Evaluation Lab checkout with its dependencies installed."""
import datetime, hashlib, json, sys, time, tempfile
from pathlib import Path
from eval_lab.report import write_run
from eval_lab.contracts import Scenario

sys.path.insert(0,str(Path('scripts').resolve()))
from verify_experiment import verify
if not __debug__: raise RuntimeError('Oracle requires assertions')
date=datetime.datetime.now(datetime.timezone.utc).isoformat()
start=time.perf_counter()
# Four-decimal README targets. Allow half one unit in the last printed place.
targets={'random':[.7701,.5791,.1652,.1586],'temporal':[.4876,.4890,.2170,.1497],
         'group':[.6642,.5271,.1677,.1694]}
with tempfile.TemporaryDirectory() as temp:
    path=write_run(Path(temp),Scenario.load(Path('configs/leakage-demo.yaml')))
    check=verify(path)
    manifest=json.loads((path/'manifest.json').read_bytes())
    arms=json.loads((path/'report.json').read_bytes())['arms']
    metrics={}
    deviations={}
    for key,arm in arms.items():
        q=arm['cohorts']
        v=[q['test']['raw']['metrics']['roc_auc'],q['audit']['raw']['metrics']['roc_auc'],
           q['audit']['raw']['metrics']['brier'],q['audit']['calibrated']['metrics']['brier']]
        metrics[key]=v
        deviations[key]=[abs(a['value']-b) for a,b in zip(v,targets[key])]
    passed=all(e<=.00005 for row in deviations.values() for e in row)
    result=dict(kind='synthetic',study='leakage-demo',reference='ce93a8b5dc2c0f2e5efb560b770f641b372db230',
        script=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),started=date,
        seconds=time.perf_counter()-start,verification=check,manifest=manifest,metrics=metrics,
        targets=targets,errors=deviations,tolerance=.00005,passed=passed)
    print(json.dumps(result,allow_nan=False))
