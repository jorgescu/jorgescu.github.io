"""Exercise the reviewed falsification examples and render original comparison data."""
import contextlib, hashlib, io, json, sys, tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from study import verify, read, parse, sha
from vendor.neil import falsify_template as example, paper_compare
import matplotlib.pyplot as plt
from PIL import Image
record=parse(read(ROOT/'evidence/schneider.json'))
verify(record)
out=Path(sys.argv[1])
out.mkdir()
with tempfile.TemporaryDirectory() as d:
    example.OUT_DIR=d
    stream=io.StringIO()
    with contextlib.redirect_stdout(stream):
        ranks=example.experiment_1_literal_implementation()
        counter=example.experiment_2_counterexample()
    import re
    report=dict(exampleRanks=[int(x) for x in re.findall(r'秩=(\d+)',stream.getvalue())],
                divergence='MAJOR' in counter,scope='Upstream synthetic controls only. No verdict on an original publication.')
    samples=record['observations'][:2][::-1]
    images=[]
    for j in (0,1):
        fig,ax=plt.subplots(figsize=(4.5,3))
        for src,key,name in [(j,'expected','Continuum'),(j+3,'expected','Discrete'),(j,'observed','Yee')]:
            ax.plot([10,50],[s['checks'][src][key] for s in samples],
                    linestyle='none',marker={'Yee':'x','Continuum':'s','Discrete':'o'}[name],label=name,
                    markersize=10 if name=='Discrete' else 6,markerfacecolor='none')
        ax.set_xlabel('Vacuum cells per wavelength')
        ax.set_ylabel('Real electric coefficient')
        ax.legend(fontsize=8)
        ax.set_xlim(5,55)
        fig.tight_layout()
        png=Path(d)/f'{j}.png'
        fig.savefig(png,dpi=144)
        images.append(Image.open(png).convert('RGB'))
        plt.close(fig)
    from matplotlib import font_manager
    paper_compare.FONT=font_manager.findfont('DejaVu Sans')
    paper_compare.hconcat(*images,'Reflection','Transmission',out/'comparison.png',target_h=432)
    report.update(source=record['hashes']['payload'],comparison=sha(read(out/'comparison.png')))
    (out/'checks.json').write_text(json.dumps(report,indent=2))
