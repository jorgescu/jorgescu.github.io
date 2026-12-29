"""Build two static instruments. Run after the existing portfolio transforms."""

import hashlib
import json
import os
from pathlib import Path
import re
import sys

SRC = Path(__file__).resolve().parents[1]
SITE = Path(sys.argv[1]) if len(sys.argv) > 1 else SRC / "dist"
OUT = SITE / "infrastructure"
OUT.mkdir(exist_ok=True, parents=True)
BASE = "https://inspectable.systems"
REPO = "https://github.com/jorgescu/jorgescu.github.io"
APPS = {
    "atlas": (
        "Infrastructure Resource Atlas",
        "Compare service limits and find where a change in demand breaks a free architecture.",
        "Explore the computational substrate of modern software.",
    ),
    "lab": (
        "Infra Lab",
        "Trace a portfolio release to its build, test results and file hashes. Run a local failure experiment.",
        "The infrastructure that observes itself.",
    ),
}


def load(path):
    return json.loads(path.read_text())


def encode(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), allow_nan=False)


def digest(contents):
    return hashlib.sha256(contents).hexdigest()


def route(path):
    return "/" + path.relative_to(SITE).as_posix()


def file_record(p):
    return dict(url=route(p), sha256=digest(p.read_bytes()), size=p.stat().st_size)


# Read only existing public artifacts. Never execute or modify other instruments.
def evidence(key):
    result = dict(versions=[], benchmarks=[])
    for ix in sorted((SITE / "instruments/releases" / key).glob("*/index.html")):
        rev = re.search(
            r'name="source-revision" content="([0-9a-f]{40})"', ix.read_text()
        )
        folder = ix.parent
        m = folder / "release.json"
        declared = load(m).get("files_sha256", {}) if m.is_file() else {}
        records = [
            dict(**file_record(p), expected=declared.get(p.name))
            for p in sorted(folder.iterdir())
            if p.is_file()
        ]
        result["versions"].append(
            dict(sha=rev[1] if rev else None, key=folder.name, files=records)
        )
    for p in sorted(
        (SITE / "instruments/benchmarks").glob(
            "*/benchmarks/results/" + key + "/*.json"
        )
    ):
        d = load(p)
        if d.get("project") != key:
            continue
        result["benchmarks"].append(
            dict(
                **file_record(p),
                sha=d.get("sha"),
                observed=d.get("startedUTC"),
                seconds=d.get("elapsedSeconds"),
                dataset=d.get("datasetHash"),
                fixture=d.get("fixtureHash"),
                seed=d.get("config", {}).get("seed"),
            )
        )
    if key in ("field-lab", "paper-lab", "drum-interlock", "geometry-lab"):
        slug = "mechanical" if key == "drum-interlock" else key
        target = SITE / "instruments" / slug
        pins = SRC.parent / "science-pages" / "manifest.json"
        info = load(pins).get(slug, {}) if pins.is_file() else {}
        if slug == "mechanical" and (SRC.parent / "brand/mechanical.py").exists():
            lines = (SRC.parent / "brand/mechanical.py").read_text()
            head = re.search(r'^REV = "([a-f0-9]{40})"', lines, re.M)
            expected = re.search(r'^HASH = "([a-f0-9]{64})"', lines, re.M)
            info = {
                "revision": head[1] if head else None,
                "index.html": expected[1] if expected else None,
            }
        if slug == "geometry-lab":
            target = SITE / "work" / slug
            rev = target / "rev.txt"
            info = {"revision": rev.read_text().strip() if rev.is_file() else None}
        if (target / "index.html").is_file():
            rows = [
                dict(**file_record(f), expected=info.get(f.name))
                for f in sorted(target.iterdir())
                if f.name in ("index.html", "preview.png", "evidence.json")
            ]
            result["versions"].append(
                dict(sha=info.get("revision"), key=slug, files=rows)
            )
    return result


data = {
    k: load(SRC / "data" / f"{k}.json")
    for k in ["catalog", "plans", "inventory", "discovery"]
}
if capture := os.getenv("INFRA_CI_SNAPSHOT"):
    # Separate observations from the reviewed manifests, jobs and release history.
    data["ci"] = load(Path(capture))
data["artifacts"] = {r["name"]: evidence(r["key"]) for r in data["inventory"]}
data["additional"] = []
for directory in ("science", "geometry-lab", "mechanical-lab", "assembly-lab"):
    tree = SRC.parent / directory
    if not tree.is_dir():
        continue
    public = []
    for f in sorted(
        [
            *tree.glob("evidence/*.json"),
            *tree.glob("*.schema.json"),
            *tree.glob("studies/*.json"),
        ]
    ):
        if f.is_file() and not f.is_symlink():
            public.append(
                dict(
                    path=f.relative_to(SRC.parent).as_posix(),
                    sha256=digest(f.read_bytes()),
                )
            )
    data["additional"].append(dict(dir=directory, files=public))
sha = os.getenv("GITHUB_SHA")
run = os.getenv("GITHUB_RUN_ID")
data["build"] = {
    "sha": sha if re.fullmatch("[a-f0-9]{40}", sha or "") else None,
    "run": run if (run or "").isdigit() else None,
}
assets = {p.name: p.read_bytes() for p in sorted(SRC.glob("*.mjs"))}
assets.update({k: (SRC / k).read_bytes() for k in ["style.css", "mark.svg"]})
assets["snapshot.mjs"] = ("export default " + encode(data) + ";\n").encode()
revision = digest(encode({k: digest(v) for k, v in assets.items()}).encode())[:16]
folder = OUT / revision
folder.mkdir(exist_ok=True)
for k, b in assets.items():
    (folder / k).write_bytes(b)
for app, (title, summary, tag) in APPS.items():
    path = OUT / app / "index.html"
    path.parent.mkdir(exist_ok=True)
    props = dict(
        title=title + " · Inspectable Systems",
        description=summary,
        image=BASE + "/assets/social-c2a.png",
        url=BASE + f"/infrastructure/{app}/",
    )
    meta = "".join(
        f'<meta property="og:{k}" content="{v}"><meta name="twitter:{k}" content="{v}">'
        for k, v in props.items()
    )
    meta += ('<meta property="og:image:alt" content="Inspectable Systems. CPU scheduling trace for jobs A and B.">'
             '<meta name="twitter:image:alt" content="Inspectable Systems. CPU scheduling trace for jobs A and B.">')
    nav = "".join(
        f'<a href="../{a}/" '
        + ('aria-current="page"' if a == app else "")
        + f">{label}</a>"
        for a, label in [("atlas", "Resource Atlas"), ("lab", "Infra Lab")]
    )
    doc = REPO + "/tree/" + (data["build"]["sha"] or "main") + "/infrastructure"
    path.write_text(f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#000000"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self' https://api.github.com https://raw.githubusercontent.com; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>{props["title"]}</title><meta name="description" content="{summary}">
<link rel="canonical" href="{props["url"]}"><meta property="og:type" content="website">{meta}
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../{revision}/mark.svg"><link rel="stylesheet" href="../{revision}/style.css">
<script type="module" src="../{revision}/{app}.mjs"></script></head>
<body><a href="#view" class="skip">Skip to instrument</a><header><a class="brand" href="/"><img width="33" height="33" alt="" src="../{revision}/mark.svg">Inspectable Systems</a>
<nav aria-label="Instruments">{nav}</nav><a href="{doc}" class="src">Source →</a></header>
<main><div class="heading"><div><p class="label">Infrastructure &nbsp; / &nbsp; {"01 &nbsp; Economics" if app == "atlas" else "02 &nbsp; Operations"}</p>
<h1>{title}<i>.</i></h1></div><p>{tag}</p></div>
<nav id="modes" aria-label="Views"></nav><div id="view" tabindex="-1"><p>This instrument needs JavaScript and its bundled snapshot. <a href="{doc}">Browse the evidence files</a>.</p></div>
<p id="announce" role="status"></p></main>
<footer><a href="{doc}">Methods &amp; source →</a><a href="../{revision}/manifest.json">File hashes · {revision[:8]}</a><a href="../{revision}/bom.json">CycloneDX</a><span>Manual probes only · No analytics</span></footer></body></html>""")
files = [
    file_record(p)
    for p in sorted(
        [folder / k for k in assets] + [OUT / k / "index.html" for k in APPS]
    )
]
(folder / "bom.json").write_text(
    encode(
        dict(
            bomFormat="CycloneDX",
            specVersion="1.5",
            version=1,
            metadata={
                "component": {
                    "type": "application",
                    "name": "Inspectable Infrastructure",
                    "version": revision,
                }
            },
            components=[
                {
                    "type": "file",
                    "name": x["url"],
                    "hashes": [{"alg": "SHA-256", "content": x["sha256"]}],
                }
                for x in files
            ],
        )
    )
)
(folder / "manifest.json").write_text(
    encode(dict(**data["build"], files=files + [file_record(folder / "bom.json")]))
)
for p in OUT.rglob("*"):
    if p.is_file() and re.search(
        rb"escudero|medina|gh[pousr]_[\w]{24,}|github_pat_\w{30,}|AKIA[A-Z0-9]{16}|-----BEGIN [A-Z ]*PRIVATE KEY",
        p.read_bytes(),
        re.I,
    ):
        raise ValueError("Unsafe public output")
assert sum(x["size"] for x in files) < 650000
print("Built both instruments", revision, len(files), "files")

if not (SITE / "index.html").is_file():
    sys.exit(0)
links = '<div class="infra-pair" aria-label="Infrastructure instruments" role="group">'
for app, (title, summary, _) in APPS.items():
    links += f'<a href="/infrastructure/{app}/"><strong>{title} →</strong><span>{summary}</span></a>'
links += "</div>"
css = """<style>.infra-pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr));gap:1rem;margin:1.5rem 0 0}.infra-pair a{display:grid;gap:.4rem;border-inline-start:2px solid var(--brand);padding:.6rem 1rem;color:var(--ink);text-decoration:none}.infra-pair span{font-size:.92rem;color:var(--muted);line-height:1.5}.infra-pair a:hover strong,.infra-pair a:focus-visible strong{text-decoration:underline}</style>"""
for page in ("index.html", "work/index.html", "labs/index.html"):
    p = SITE / page
    s = p.read_text()
    if 'class="infra-pair"' in s:
        continue
    if page == "index.html":
        start = s.index('<section class="selection">')
        depth = 0
        for m in re.finditer(r"</?section\b[^>]*>", s[start:]):
            depth += -1 if m[0].startswith("</") else 1
            if depth == 0:
                break
        assert depth == 0
        end = start + m.start()
        assert (
            s.index("Selected work", start) < end < s.index('id="featured-essay-title"')
        )
    else:
        end = s.index("</main>")
    s = (s[:end] + links + s[end:]).replace("</head>", css + "</head>", 1)
    p.write_text(s)
assert sum(p.stat().st_size for p in SITE.rglob("*") if p.is_file()) < 1000000000
