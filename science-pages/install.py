"""Install two static, digest-checked scientific instruments after applying the brand."""
import hashlib,json,re,shutil
from pathlib import Path
root=Path('site')
sources=Path(__file__).resolve().parent
pins=json.loads((sources/'manifest.json').read_text())
intro='I build systems software, backend services and agent runtimes.'
specs=[
 ('field-lab','Field Lab','Electromagnetic Observability',
  'Explore invisible physical fields through inspectable numerical models, analytical comparisons and reproducible simulations.',
  'A dielectric interface reflects more weakly on a coarse mesh. Compare the discrete prediction with the continuum limit.',
  'JavaScript · Yee FDTD · Meep','Live 1D fields and recorded 2D cavity. Lossless models only.'),
 ('paper-lab','Paper Lab','Scientific &amp; Epistemic Observability',
  'Transform scientific claims into executable experiments, traceable assumptions and inspectable computational evidence.',
  'Reverse two task priorities at 90% utilization. Inspect the missed deadline and the independent tick check.',
  'Python · SymPy · TypeScript · SQLite','Two reviewed reproductions. Simulations cannot establish empirical validity.')]
blocks=[]
for slug,title,axis,detail,case,tools,limit in specs:
    path='/instruments/'+slug+'/'
    target=root/path.strip('/')
    target.mkdir(parents=True,exist_ok=False)
    for file in ('index.html','preview.png'):
        source=sources/slug/file
        if hashlib.sha256(source.read_bytes()).hexdigest()!=pins[slug][file]:raise ValueError('Asset digest mismatch')
        shutil.copyfile(source,target/file)
    repo='https://github.com/jorgescu/'+slug
    blocks.append(f"""<article class="scientific-work">
    <a class="lab-thumb" href="{path}" aria-label="Open {title}"><img src="{path}preview.png" width="1366" height="976" loading="lazy" alt="{title} showing the dielectric interface experiment"></a>
    <div><div class="lab-kicker">{axis}</div><h3><a href="{path}">{title}</a></h3><p>{detail}</p>
    <details><summary>Case &amp; verification</summary><p>{case} {limit}</p><p>{tools}</p>
    <a href="{repo}/actions">Checks</a> · <a href="{repo}/releases">Releases</a></details>
    <div class="lab-links"><a href="{path}">Open lab →</a><a href="{repo}">GitHub ↗</a></div></div></article>""")
markup='<div class="scientific-pair">'+''.join(blocks)+'</div>'
style="""<style>
.scientific-pair{display:grid;grid-template-columns:1fr 1fr;gap:1.75rem;margin:1.6rem 0}
.scientific-work{display:grid;grid-template-columns:30% minmax(0,1fr);gap:1rem;align-items:start;border-top:1px solid var(--line);padding-top:1.25rem}
.scientific-work img{display:block;width:100%;height:auto;border:1px solid var(--line)}
.lab-kicker{font: .78rem/1.5 ui-monospace,monospace;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
.scientific-work h3{margin:.25rem 0;font-size:1.48rem}.scientific-work h3 a{text-decoration:none}
.scientific-work p{font-size:.96rem;line-height:1.5;margin:.4rem 0}
.scientific-work summary{cursor:pointer;color:var(--muted);font-size:.88rem}
.lab-links{display:flex;gap:1rem;flex-wrap:wrap;margin-top:.6rem;font-size:.92rem}
.lab-links a:first-child{text-decoration-color:var(--brand);text-underline-offset:.3em}
@media(max-width:950px){.scientific-pair{grid-template-columns:1fr}}
@media(max-width:520px){.scientific-work{display:block}.lab-thumb{display:block;float:right;width:29%;margin:0 0 .4rem .8rem}}
</style>"""
for route in ('index.html','work/index.html','labs/index.html','releases/index.html'):
    page=root/route
    text=page.read_text().replace('</head>',style+'</head>',1)
    if route=='index.html':
        start=text.index('<section class="selection"')
        depth=0
        for tag in re.finditer(r'</?section\b[^>]*>',text[start:]):
            depth+=-1 if tag.group().startswith('</') else 1
            if depth==0:
                spot=start+tag.start()
                break
        else:raise ValueError('Selected work section missing')
        text=text[:spot]+markup+text[spot:]
        text=text.replace(intro,'I build systems software, backend services, agent runtimes and scientific instruments.')
        assert text.index('Selected work',start)<text.index('scientific-work">',start)<text.index('featured-essay-title',start)
    else:
        text=text.replace('Four experiments in scheduling, delivery, authorization and telemetry.',
            'Experiments in scheduling, delivery, authorization, telemetry, electromagnetism and scientific verification.')
        text=text.replace('Six experiments with a fixed source revision.', 'Experiments with fixed source revisions.')
        text=text.replace('</main>','<section><h2>Scientific instruments</h2>'+markup+'</section></main>',1)
    if text.count('<div class="scientific-pair">')!=1:raise ValueError(route)
    page.write_text(text)

# One independent, digest-checked CPU research explorer.
from machine_learning import install as install_ml
install_ml(root, sources / "inspectable-science")
