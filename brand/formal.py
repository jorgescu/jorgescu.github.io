"""Install an immutable Proof Lab CI build after the portfolio identity transforms."""
from hashlib import sha256
import json
from shutil import copyfile

ROUTE = '/instruments/proof-lab/'
SOURCE = '27559c5cd9237cbd37b122143852d9379212c3a5'
PAYLOAD = '77b6fb3442f4e5e712d7e4fc6d59b50743a4f50100db8ac853fda0a6199047b8'


def install(root, brand):
    src = brand/'proof-lab'
    out = root/'instruments'/'proof-lab'
    out.mkdir(parents=True,exist_ok=False)
    sums = {name: checksum for checksum,name in
            (row.split() for row in (src/'SHA256SUMS').read_text().splitlines())}
    assert set(sums)=={'index.html','evidence.json'}
    for name,expected in sums.items():
        assert sha256((src/name).read_bytes()).hexdigest()==expected
    e=json.loads((src/'evidence.json').read_text())
    assert e['sourceCommit']==SOURCE and e['sha256']==PAYLOAD
    body={k:v for k,v in e.items() if k!='sha256'}
    assert sha256(json.dumps(body,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()==PAYLOAD
    data=(src/'index.html').read_text().split('<script id="artifact" type="application/json">',1)[1].split('</script>',1)[0]
    assert json.loads(data)['e']==e and e['formal']['status']=='machine_checked'
    for name in (*sums,'SHA256SUMS','replay-1280.png','replay-390.png'):
        copyfile(src/name,out/name)
    repo='https://github.com/'+e['sourceRepo']+'/tree/'+SOURCE+'/'+e['sourcePath']
    css='''<style>
    .proof-project{display:grid;grid-template-columns:minmax(190px,1fr) 2fr;align-items:center;gap:clamp(1rem,4vw,4rem);padding:2.2rem 0;border-top:1px solid #363636}
    .proof-project small{color:#ff81af;font:0.8rem monospace;letter-spacing:.08em;text-transform:uppercase}
    .proof-project h3{margin:.45rem 0;font-size:2rem}
    .proof-project p{max-width:65ch}
    .proof-links{display:flex;gap:1.1rem;flex-wrap:wrap}
    .proof-links a{font-size:1rem;text-underline-offset:.23em}
    .proof-project svg{display:block;width:100%;max-width:400px}
    @media(max-width:640px){.proof-project{grid-template-columns:1fr}}
    </style>'''
    # Draw both ownership lanes directly from the checked three-tick witness.
    witness=e['testing']['witness']
    diagram='<svg role="img" aria-label="Three ticks. B A B becomes B B A when the first release of A is ignored." viewBox="0 0 300 120">'
    for y,stream in ((8,witness['cpu']),(78,witness['bad'])):
        for i,owner in enumerate(stream):
            x=i*97+6
            shade=['#e04b85','#939ed0'][owner]
            label=['A','B'][owner]
            diagram+=f'<rect x="{x}" y="{y}" width="94" height="34" rx="4" fill="{shade}"/><text x="{x+47}" y="{y+22}" text-anchor="middle" font-family="monospace" font-size="17" fill="#131015">{label}</text>'
    diagram+='<path d="M53 42V78 M150 42C150 64 247 56 247 78 M247 42C247 64 150 56 150 78" fill="none" stroke="#c2bbcd" stroke-width="1.5"/></svg>'
    card=f'''<article class="proof-project">
    <a href="{ROUTE}#witness" aria-label="Replay the first divergent tick">{diagram}</a>
    <div><small>Formal methods · Lean 4</small><h3><a href="{ROUTE}">Proof Lab</a></h3>
    <p>Skip one arrival and the same three ticks of work produce a different deadline outcome. Inspect the counterexample, then follow the proof of when a scheduler can safely jump ahead.</p>
    <div class="proof-links"><a href="{ROUTE}">Compare the traces →</a><a href="{ROUTE}#dispatch_trace">Follow the proof</a><a href="{repo}">Source</a></div></div></article>'''
    for page in ('','labs','work','releases','work/chronos','labs/chronos'):
        target=root/page/'index.html'
        before=target.read_text()
        mark='</main>' if page else '</section><section class="featured-essay"'
        assert before.count(mark)==1 and before.count('</head>')==1 and 'class="proof-project"' not in before
        after=before.replace('</head>',css+'</head>').replace(mark,card+mark)
        assert after.replace(css,'').replace(card,'')==before
        target.write_text(after)
    print('Installed Proof Lab',SOURCE,PAYLOAD)
