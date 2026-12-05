"""Install the Perception Lab standalone builds after the content transforms."""
import json
from hashlib import sha256

STYLE = """<style>
.perception-feature{display:grid;grid-template-columns:1.1fr 1fr;gap:clamp(16px,4vw,52px);align-items:center;border-block:1px solid var(--line);margin:1rem 0 1.8rem;padding:1.3rem 0}
.perception-feature h3{font-size:clamp(1.6rem,3vw,2.5rem);margin:.2rem 0}
.perception-feature p{margin:.35rem 0;max-width:52ch}
.perception-feature h3 a{text-decoration:none}
.perception-links{display:flex;gap:.6em 1.1em;flex-wrap:wrap;font-size:.92rem;margin:.7rem 0}
.perception-feature fieldset{min-width:0;background:#101014;border:1px solid #444;padding:1em;color:#d2cfcc;font:.86rem/1.55 ui-monospace,monospace}
.perception-feature input{accent-color:#ff81b1}
.perception-feature label{cursor:pointer;padding:.45em .3em}
.perception-feature svg{display:block;width:100%;max-height:104px;margin:.75rem 0}
#per-plain:checked ~ .per-inherit,#per-inherit:checked ~ .per-plain{display:none}
@media(max-width:760px){.perception-feature{grid-template-columns:1fr}}
</style>"""

def preview(protocol,r):
    # Geometry comes from the same simulated segments as the Contention station.
    width=390/r["end"]
    svg=['<svg aria-hidden="true" viewBox="0 0 420 90">']
    for i,task in enumerate("HML"):
        fill=("#89d6cc","#dfbafe","#ffc19d")[i]
        y=i*28+6
        svg.append(f'<text x="1" y="{y+16}" font-size="16" fill="{fill}">{task}</text><path stroke="#555" d="M25 {y+11}h390"/>')
        for s in r["segments"]:
            if s["id"]==task:
                svg.append(f'<rect x="{25+s["start"]*width:g}" y="{y}" width="{(s["end"]-s["start"])*width:g}" height="21" rx="3" fill="{fill}"/>')
    svg.append(f'<path stroke="#ff81b1" stroke-width="2" stroke-dasharray="4 2" d="M{25+r["deadline"]*width:g} 0v90"/></svg>')
    status="late" if r['finish']>r['deadline'] else "on time"
    return (f'<div class="per-{protocol}">'+"".join(svg)+
        f'Simulation · H finishes at tick {r["finish"]} ({status}). Dashed line marks its deadline at {r["deadline"]}.</div>')

def install(root,brand):
    src=brand/"perception"
    pin=json.loads((src/"manifest.json").read_text())
    files={}
    for name,expected in pin["sha256"].items():
        raw=(src/name).read_bytes()
        assert sha256(raw).hexdigest()==expected, name
        files[name]=raw
    lab="/instruments/perception-lab/"
    host="/instruments/chronos-perception/"
    for route,name in ((lab,"perception.html"),(host,"chronos.html")):
        dest=root/route.strip("/")
        dest.mkdir(parents=True,exist_ok=False)
        (dest/"index.html").write_bytes(files[name])
        (dest/"manifest.json").write_text(json.dumps(pin))
    d=root/lab.strip("/")
    for name in ("inspectable-ui.js","tokens.css","BENCHO-LICENSE"):
        (d/name).write_bytes(files[name])
    source=f'https://github.com/jorgescu/chronos-lab/tree/{pin["commit"]}/inspectable-ui'
    docs=source.replace('/tree/','/blob/')+'/docs/'
    related=f'<p><a href="{host}">Chronos with Perceptual Inspector</a> · <a href="{lab}">Perception Lab</a></p>'
    traces=json.loads(files["preview.json"])
    card=f"""<article class="perception-feature">
    <div><small>Perceptual observability · Inspectable UI</small>
    <h3><a href="{lab}">Perception Lab</a></h3>
    <p>Can a lower-priority task help a blocked job meet its deadline? Switch the protocol here, then follow each handoff in the lab. Inspect the record behind each mark and optional sound.</p>
    <div class="perception-links"><a href="{lab}">Open lab →</a><a href="{lab}#contention">Trace this case</a><a href="{source}">Source &amp; guides</a></div>
    <details><summary>Engineering evidence</summary><div class="perception-links"><a href="{docs}ARCHITECTURE.md">Architecture</a><a href="{docs}VERIFICATION.md">Verification</a><a href="{host}">Chronos workbench</a></div></details></div>
    <fieldset><legend>Mutex protocol</legend>
    <input id="per-plain" name="perception" type="radio" checked><label for="per-plain">Plain</label>
    <input id="per-inherit" name="perception" type="radio"><label for="per-inherit">Inherit priority</label>
    {preview('plain',traces['plain'])}{preview('inherit',traces['inherit'])}</fieldset></article>"""
    for route in ("", "work","labs","work/chronos","labs/chronos"):
        p=root/route/"index.html"
        s=p.read_text()
        if not route:
            pos=s.index('<div class="cards">',s.index('<section class="selection">'))
        elif route.endswith("chronos"):
            pos=s.index('</header>',s.index('<h1'))+len('</header>') if '</header>' in s[s.index('<h1'):] else s.index('</main>')
        else:
            pos=s.index('</main>')
        part=related if route.endswith("chronos") else card
        result=(s[:pos]+part+s[pos:]).replace("</head>",STYLE+"</head>",1)
        assert result.replace(part,"",1).replace(STYLE,"",1)==s
        if not route:
            assert result.index('Selected work')<result.index(card)<result.index('id="featured-essay-title"')
        p.write_text(result)
    print('Installed Perception Lab from',pin['commit'])
