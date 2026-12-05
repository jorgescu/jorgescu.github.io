"""Bounded candidate extraction. Source fragments remain local and untrusted."""
import os, re, subprocess, tempfile
from pathlib import Path
from protocol import read, parse, sha

def bounds():
    import resource
    resource.setrlimit(resource.RLIMIT_AS,(512<<20,512<<20))
    resource.setrlimit(resource.RLIMIT_FSIZE,(2<<20,2<<20))
    resource.setrlimit(resource.RLIMIT_CPU,(10,10))

def ingest(path):
    path=Path(path)
    raw=read(path,12<<20)
    doc=dict(sha256=sha(raw),status='INSUFFICIENT INFORMATION',candidates=[])
    if path.suffix.lower()=='.pdf':
        if not raw.startswith(b'%PDF-') or os.name!='posix':raise ValueError('PDF extraction requires POSIX limits and Poppler')
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp)/'source.pdf').write_bytes(raw)
            subprocess.run(['pdftotext','-f','1','-l','80','-layout','source.pdf','text'],cwd=tmp,
                check=True,timeout=12,preexec_fn=bounds,stderr=subprocess.DEVNULL,stdout=subprocess.DEVNULL)
            text=read(Path(tmp)/'text').decode()
        doc['scope']='First 80 pages at most. Text only. Layout and symbols require review.'
    else:
        if len(raw)>2_000_000: raise ValueError('Text limit')
        text=raw.decode()
    if path.suffix=='.json':
        data=parse(text)
        metadata=data.get('message',data)
        doc['metadata']={k:metadata[k] for k in ['title','author','issued','DOI','URL','container-title'] if k in metadata}
        doc['location']='Crossref message keys or root keys'
        return doc
    block=re.search(r'^```model_spec.yaml\s*\n(.*?)^```\s*$',text,re.M|re.S)
    if block:doc['draft']=parse(block[1])
    for page,section in enumerate(text.split('\f'),1):
        for line,v in enumerate(section.splitlines(),1):
            v=v.strip()
            if not v: continue
            if len(doc['candidates'])>=4000: doc['truncated']=True;return doc
            match=re.match(r'^(authors?|title|date|source|doi|equation|claim|fig(?:ure)?|table|parameter|assumption|method|result|limitation)s?\b',v,re.I)
            label=match[1].lower() if match else ('section' if v.startswith('#') else 'doi' if re.search(r'10\.\d{4,9}/',v) else 'equation' if '=' in v else 'text')
            doc['candidates'].append(dict(page=page,line=line,category=label,origin='literal',text=v[:1500],truncated=len(v)>1500))
    return doc
