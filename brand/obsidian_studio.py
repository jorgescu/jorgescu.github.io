"""Build independent Obsidian A presentation copies without rewriting release evidence."""
from pathlib import Path
import base64, hashlib, html, json, re

SOURCES = {
 'chronos-lab': ('Chronos Lab','instruments/chronos/index.html'),
 'machine-room': ('Machine Room','instruments/releases/machine-room/e65002ca19619b00/index.html'),
 'faultline-queue': ('Faultline Queue','instruments/faultline/index.html'),
 'agent-trace-lab': ('Agent Trace Lab','instruments/agent-trace/index.html'),
 'evaluation-lab': ('Evaluation Lab','instruments/releases/evaluation-lab/5cf8e7bf78f2935b/index.html'),
 'drum-interlock-lab': ('Drum Interlock Lab','instruments/releases/drum-interlock/1c55f3b79d8e1a18/index.html'),
 'drum-telemetry': ('Drum Telemetry','instruments/drum-telemetry/index.html'),
}

def sha(s): return hashlib.sha256(s).hexdigest()

def install(root, brand, *, link_portfolio=True):
    root,brand=Path(root),Path(brand)
    palette=(brand/'ids/generated/portfolio.css').read_text(encoding='utf-8')
    mark=base64.b64encode((brand/'assets/transito-b5.svg').read_bytes()).decode('ascii')
    css=palette+'\n:root{--is-mark:url("data:image/svg+xml;base64,'+mark+'")}\n'+(brand/'obsidian-instruments.css').read_text(encoding='utf-8')
    if '</style' in css.lower(): raise ValueError('Unsafe CSS')
    dest=root/'instruments/obsidian'
    dest.mkdir(parents=True,exist_ok=True)
    entries=[]
    for slug,(title,relative) in SOURCES.items():
        src=root/relative; raw=src.read_bytes(); original=raw.decode('utf-8')
        if original.lower().count('</head>')!=1: raise ValueError(relative)
        # Reject non-standalone source builds. Do not silently relocate local dependencies.
        scripts=re.findall(r'<script\b[^>]*>.*?</script\s*>',original,re.I|re.S)
        if any(re.search(r'<script\b[^>]*\bsrc\s*=',s,re.I) for s in scripts): raise ValueError('External script: '+relative)
        projection='<style id="obsidian-presentation">\n'+css+'\n</style>'
        modified=re.sub(r'</head>',lambda m:projection+m[0],original,count=1,flags=re.I)
        assert modified.replace(projection,'',1)==original
        assert re.findall(r'<script\b[^>]*>.*?</script\s*>',modified,re.I|re.S)==scripts
        target=dest/slug/'index.html';target.parent.mkdir(parents=True,exist_ok=True)
        target.write_bytes(modified.encode('utf-8'))
        assert src.read_bytes()==raw
        entries.append({'title':title,'route':slug+'/','source':'/'+relative,'source_sha256':sha(raw),'presentation_sha256':sha(target.read_bytes()),'scripts_preserved':True})
    (dest/'manifest.json').write_text(json.dumps({'design':'Tránsito / Obsidian A · IDS presentation projection','instruments':entries},indent=2)+'\n')
    cards=''.join(f'<a href="{html.escape(e["route"])}"><strong>{html.escape(e["title"])}</strong><span>Open workbench →</span></a>' for e in entries)
    (dest/'index.html').write_text('''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Inspectable Systems · Obsidian instruments</title><style>'''+palette+'''\n*{box-sizing:border-box}body{max-width:1100px;margin:auto;padding:clamp(20px,5vw,70px);background:#000;color:#d2cfcc;font:16px/1.5 system-ui,sans-serif}header{display:flex;gap:12px;align-items:center;border-bottom:1px solid #363636;padding-bottom:20px}header img{width:44px;height:44px}h1{font:400 clamp(2.6rem,6vw,4.8rem)/1.07 Georgia,serif;letter-spacing:-.04em;margin:40px 0 16px;color:#e9e5df}p{color:#b9b6b2;max-width:65ch}nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin:36px 0}nav a{background:#0d0d0d;border:1px solid #363636;border-left:3px solid #c8115c;padding:22px;text-decoration:none;color:#d2cfcc}nav a:hover,nav a:focus-visible{border-color:#ff97b9}nav strong,nav span{display:block}nav span{font-size:.85rem;color:#b9b6b2;margin-top:8px}a{color:#ff97b9}footer{border-top:1px solid #363636;padding-top:20px}</style></head><body><header><img alt="" src="data:image/svg+xml;base64,'''+mark+'''"><b>Inspectable Systems</b></header><main><h1>Obsidian instruments.</h1><p>Interactive workbenches with the current Tránsito identity. The simulation engines and archived evidence remain unchanged.</p><nav aria-label="Workbenches">'''+cards+'''</nav><footer><a href="manifest.json">Presentation provenance</a></footer></main></body></html>''',encoding='utf-8')
    if link_portfolio:
        # Add an explicit link; keep every original source/release link intact.
        links={'index.html':None,'work/index.html':None,'labs/index.html':None,'work/chronos/index.html':'chronos-lab','labs/chronos/index.html':'chronos-lab','work/faultline/index.html':'faultline-queue','labs/faultline/index.html':'faultline-queue','work/agent-trace/index.html':'agent-trace-lab','labs/agent-trace/index.html':'agent-trace-lab','work/drum-telemetry/index.html':'drum-telemetry','labs/drum-telemetry/index.html':'drum-telemetry'}
        for path,slug in links.items():
            page=root/path
            if not page.is_file(): continue
            original=page.read_text(encoding='utf-8')
            route='/instruments/obsidian/'+(slug+'/' if slug else '')
            label='Open Obsidian workbench' if slug else 'Explore the updated Obsidian instruments'
            link='<p class="obsidian-instrument-link" style="border-left:2px solid #c8115c;padding-left:1rem;margin:1.2rem 0"><a href="'+route+'">'+label+' →</a></p>'
            if 'class="obsidian-instrument-link"' in original: continue
            if original.count('</main>')!=1: raise ValueError('Portfolio landmark: '+path)
            result=original.replace('</main>',link+'</main>',1)
            assert result.replace(link,'',1)==original
            page.write_text(result,encoding='utf-8')
    print('Obsidian presentation:',len(entries),'standalone workbenches; original scripts and release bytes preserved')
