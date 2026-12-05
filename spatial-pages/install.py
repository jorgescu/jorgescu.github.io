"""Insert the Geometry Lab card without changing the archive or existing projects."""
from pathlib import Path
import shutil
import subprocess

root=Path("site")
target=root/"work/geometry-lab"
subprocess.run(["python3","spatial-src/scripts/stage.py",str(target)],check=True)
assert not (target/"local").exists()
shutil.copyfile("spatial-pages/preview.png",target/"preview.png")
rev=subprocess.check_output(["git","-C","spatial-src","rev-parse","HEAD"],text=True).strip()
(target/"rev.txt").write_text(rev+"\n")
asset=root/"assets/geometry-card.css"
asset.write_text("""
.geometry-project{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.45fr);align-items:center;gap:clamp(18px,4vw,56px);margin:2rem 0 1rem;border-top:1px solid var(--line);padding:1.5rem 0}
.geometry-project img{display:block;width:100%;height:auto;border:1px solid var(--line)}
.geometry-project h3{font-size:clamp(1.6rem,3vw,2.25rem);margin:.2rem 0}
.geometry-project h3 a{text-decoration:none}
.geometry-project small{font:.78rem ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.geometry-project p{margin:.6rem 0;max-width:60ch}
.geometry-project .spatial-links{display:flex;flex-wrap:wrap;gap:1.2rem;font-size:.95rem;text-underline-offset:.25rem}
@media(max-width:640px){.geometry-project{grid-template-columns:1fr}}
""")
card="""<article class="geometry-project">
<a href="/work/geometry-lab/" aria-label="Inspect the motor mount"><img loading="lazy" src="/work/geometry-lab/preview.png" width="853" height="438" alt="Isometric view of a motor on a carriage between two walls"></a>
<div><small>Geometric &amp; spatial observability</small><h3><a href="/work/geometry-lab/">Geometry Lab</a></h3>
<p>Narrow the frame by 5 mm. The carriage still fits, but both gaps fall below the 2 mm requirement. Find the operation that changed the verdict, then replay it.</p>
<div class="spatial-links"><a href="/work/geometry-lab/">Inspect the fit →</a><a href="/work/geometry-lab/?case=drum">Open the drum twin</a><a href="https://github.com/jorgescu/geometry-lab">Source</a></div></div></article>"""
css='<link rel="stylesheet" href="/assets/geometry-card.css">'
for route in ("","work","labs"):
    path=root/route/"index.html"
    before=path.read_text()
    mark="</main>" if route else '</section><section class="featured-essay"'
    assert before.count(mark)==1 and before.count("</head>")==1
    after=before.replace("</head>",css+"</head>").replace(mark,card+mark)
    if not route:
        assert after.index("Selected work",after.index('<section class="selection"'))<after.index(card)<after.index(mark)
    assert after.replace(css,"").replace(card,"")==before
    path.write_text(after)
print("Geometry Lab revision",rev)
