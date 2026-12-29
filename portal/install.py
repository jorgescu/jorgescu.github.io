"""Install the public directory and the standalone simulation after existing site gates."""
from hashlib import sha256
from html import escape
from pathlib import Path
import re
import struct

import discovery

ROOT = Path(__file__).resolve().parent
PAGES = ("index.html", "work/index.html", "labs/index.html")
WORKSPACE = "/instruments/workspace/"
PINS = {
    "index.html": "aba73e26b6ea3b63c54c07a12c2f2e2948ac215f8fa2983fae3a49bcdb08505f",
    "LICENSE.txt": "d002e9ab13e0bb60bbac415495f3f56e357078abc1ebba895ce9e034d916fa14",
}
# Public destinations only. A recorded run is distinct from a live service.
ENTRIES = (
    ("Agent Control Plane", WORKSPACE, "jorgescu.github.io/tree/main/portal",
     "Replay three agents writing to one file. Compare parallel writes with file leases.",
     "The session and token budget are simulated. No API key is needed."),
    ("Perception Lab", "/instruments/perception-lab/", "chronos-lab",
     "Switch the mutex protocol and follow the blocked task to its deadline.",
     "The display and optional sounds follow simulated scheduler events."),
    ("Machine Room", "/instruments/releases/machine-room/e65002ca19619b00/index.html", "machine-room",
     "Step through one Reed-8 instruction and undo the change to the registers.",
     "The teaching processor uses an 8-bit instruction set."),
    ("Evaluation Lab", "/instruments/releases/evaluation-lab/5cf8e7bf78f2935b/index.html", "evaluation-lab",
     "Compare validation splits and move the alert threshold to inspect decision costs.",
     "The weekly service forecast uses synthetic machine telemetry."),
    ("Drum Telemetry", "/instruments/drum-telemetry/", "drum-interlock-lab",
     "Disconnect the receiver and compare the last reading with the simulated plant.",
     "The controls drive a simulation. No hardware is connected."),
    ("Agent Trace Lab", "/instruments/agent-trace/", "agent-trace-lab",
     "Follow a proposal through a permission check, tool execution and validation.",
     "The trace inspector plays back recorded scenarios."),
    ("Faultline Queue", "/instruments/faultline/", "faultline-queue",
     "Compare a crash before commit with a crash before acknowledgement. Count attempts and effects.",
     "These are recorded runs. Opening this page does not run a database test."),
    ("Geometry Lab", "/work/geometry-lab/", "geometry-lab",
     "Narrow the frame by 5 mm. Check which clearances fall below the 2 mm requirement.",
     "The public CAD workbench fetches a pinned WASM kernel. Fit checks use a model of the assembly."),
    ("Field Lab", "/instruments/field-lab/", "field-lab",
     "Change the grid and compare the reflected wave with the analytical prediction.",
     "The 1D calculations run in the browser. The 2D results are recordings."),
    ("Paper Lab", "/instruments/paper-lab/", "paper-lab",
     "Change two task priorities and compare the result with an independent tick check.",
     "The two studies illustrate how assumptions affect a simulation."),
    ("Financial observability", "/financial/quant-lab/", "jorgescu.github.io/tree/main/financial",
     "Replay a trading rule and check what data was available when it fired.",
     "Historical reference data and synthetic scenarios illustrate the model. There is no trading account."),
    ("Infrastructure Resource Atlas", "/infrastructure/atlas/", "jorgescu.github.io/tree/main/infrastructure",
     "Increase the workload until the first service limit changes the projected cost.",
     "The catalogue records a snapshot. Check the provider before making a decision."),
)

LANDING = """<section class="is-directory" aria-labelledby="is-directory-title">
<h2 id="is-directory-title">Explore the instruments</h2>
<p>What happens when two agents edit the same file? Replay the incident and compare two ways to coordinate the writes.</p>
<p><a href="/instruments/workspace/">Agent Control Plane</a> <span aria-hidden="true"> · </span>
<a href="/ecosystem/">Browse 12 instruments</a></p></section>"""
STYLE = """<style>.is-directory{margin:2rem auto;padding:1.75rem 0;border-top:1px solid var(--line);max-width:1200px}
.is-directory h2{font-size:clamp(2rem,4vw,3rem);margin:.3rem 0}
.is-directory p{max-width:62ch;line-height:1.55}.is-directory a{display:inline-block;padding:.45rem 0;text-underline-offset:.2em}
.is-directory a:focus-visible{outline:2px solid var(--ink);outline-offset:3px}</style>"""

def need(condition, message):
    if not condition:
        raise ValueError(message)

def view(site, path):
    return site / (path.lstrip("/") + ("index.html" if path.endswith("/") else ""))

def directory(styles, sources):
    cards = []
    for i, (name, path, repo, action, scope) in enumerate(ENTRIES, 1):
        digest = sha256(sources[path]).hexdigest()
        cards.append(f"""<article class="eco-card">
<p class="num">{i:02d}</p><h2><a href="{escape(path)}">{escape(name)}</a></h2>
<p>{escape(action)}</p><p class="limit">{escape(scope)}</p>
<details><summary>Source and file hash</summary>
<a href="https://github.com/jorgescu/{escape(repo)}">{escape(name)} on GitHub</a>
<p>Entry HTML · SHA-256</p><code>{digest}</code></details></article>""")
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Instrument directory · Inspectable Systems</title>
<meta name="description" content="Explore twelve engineering instruments, from file conflicts to mechanical clearances. Inspect each model and its limits.">
<link rel="icon" href="/assets/icon-c2.svg">{styles}
<style>
body{{margin:0;background:var(--paper);color:var(--ink)}}
main.directory{{box-sizing:border-box;max-width:72rem;width:100%;margin:auto;padding:1.5rem clamp(1rem,4vw,3rem) 4rem}}
.directory nav{{display:flex;justify-content:space-between;flex-wrap:wrap;gap:1rem;font:1rem var(--sans)}}
.directory h1{{font:normal clamp(2.4rem,6.8vw,5.25rem)/1.05 var(--serif);margin:clamp(2rem,6vw,4.5rem) 0 1rem}}
.directory p{{max-width:60ch;font:1rem/1.55 var(--sans);margin:.55rem 0}}
.directory .grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,26rem),1fr));gap:2.25rem 3rem;margin-top:2rem}}
.eco-card{{min-width:0;border-top:1px solid var(--line);padding-top:.75rem;overflow-wrap:anywhere}}
.directory a,.directory summary{{color:var(--ink);text-underline-offset:.22em}}
.directory h2{{font:normal clamp(1.7rem,3.8vw,2.4rem)/1.12 var(--serif);margin:.6rem 0 1rem}}
.directory .num,.directory code{{font:.82rem/1.5 var(--mono);color:var(--muted);overflow-wrap:anywhere}}
.directory .num{{border-inline-start:3px solid var(--brand);padding-inline-start:.5rem}}
.directory .limit{{color:var(--muted);font-size:.94rem}}
.directory summary{{font:1rem/1.5 var(--sans);cursor:pointer;padding:.65rem 0}}
.directory :is(a,summary):focus-visible{{outline:2px solid var(--ink);outline-offset:3px}}
</style></head>
<body><main class="directory">
<nav aria-label="Portfolio"><a href="/">Inspectable Systems</a><a href="/labs/">Labs</a></nav>
<h1>Instrument directory</h1>
<p>Choose a question to test. Each instrument explains what you can change and which results come from a recording or a simulation.</p>
<div class="grid">{''.join(cards)}</div></main></body></html>
"""

def install(site):
    need(site.is_dir() and not site.is_symlink(), "Missing or linked site")
    need(not (site / "work/geometry-lab/local").exists(), "Private CAD cache")
    need(not (site / "revision").exists(), "Private review content")
    need(not (site.parent / "qwen-audit/ecosystem-local-sources.json").exists(), "Local source map")
    need(len(ENTRIES) == len({row[1] for row in ENTRIES}) == 12, "Invalid directory")
    assets = {}
    for filename, digest in PINS.items():
        data = (ROOT / "workspace" / filename).read_bytes()
        need(sha256(data).hexdigest() == digest, filename)
        assets[filename] = data
    assets["index.html"] = discovery.share(assets["index.html"], WORKSPACE)
    sources = {}
    for _, path, *_ in ENTRIES:
        dest = view(site, path)
        need(dest.resolve().is_relative_to(site.resolve()), "Outside site")
        sources[path] = assets["index.html"] if path == WORKSPACE else dest.read_bytes()
        need(sources[path] and b"LOCAL PREVIEW" not in sources[path], path)
    need(b"Perception Lab" in sources["/instruments/perception-lab/"], "Wrong Perception Lab")
    need((site / "assets/icon-c2.svg").is_file(), "Missing icon")
    need((site / "work/geometry-lab/rev.txt").read_text().strip() == "79dd140f80f2e2aa65d97373dfc161a44b797625", "Review changed Geometry pin")
    labs = (site / "labs/index.html").read_text(encoding="utf-8")
    sheets = [tag for tag in re.findall(r"<link\b[^>]*>", labs) if 'rel="stylesheet"' in tag]
    need(sheets, "Missing portfolio styles")
    for link in sheets:
        url = re.search(r'href="([^"]+)"', link)[1]
        need(url.startswith("/") and not url.startswith("//") and view(site, url).is_file(), url)
    hub = directory("".join(sheets), sources).encode()
    new = {view(site, "/ecosystem/"): discovery.share(hub, "/ecosystem/")}
    # Standalone tools without an icon request the conventional root file.
    # Wrap the existing 32 px PNG without re-encoding or shipping another asset.
    png = (site / "assets/icon-c2-32.png").read_bytes()
    need(png.startswith(b"\x89PNG\r\n\x1a\n") and struct.unpack(">II", png[16:24]) == (32, 32), "Invalid icon")
    new[site / "favicon.ico"] = struct.pack("<HHHBBBBHHII", 0, 1, 1, 32, 32, 0, 0, 1, 32, len(png), 22) + png
    for name, data in assets.items():
        new[view(site, WORKSPACE + name)] = data
    for target in new:
        need(not target.exists() and not target.is_symlink() and target.resolve().is_relative_to(site.resolve()), "Expected a fresh build")
    updated = {}
    for file in PAGES:
        target = site / file
        need(not target.is_symlink() and target.resolve().is_relative_to(site.resolve()), file)
        prior = target.read_bytes()
        need(all(prior.count(x) == 1 for x in (b"</main>", b"</head>")), file)
        need(b'/instruments/workspace/' not in prior and b'href="/ecosystem/"' not in prior, file)
        after = prior.replace(b"</head>", STYLE.encode() + b"</head>").replace(b"</main>", LANDING.encode() + b"</main>")
        need(after.replace(STYLE.encode(), b"").replace(LANDING.encode(), b"") == prior, file)
        for link in (WORKSPACE, "/ecosystem/", "/infrastructure/atlas/", "/infrastructure/lab/"):
            need(after.count(f'href="{link}"'.encode()) == 1, file + " " + link)
        updated[target] = after
    for target, body in new.items():
        target.parent.mkdir(exist_ok=True, parents=True)
        with target.open("xb") as f:
            f.write(body)
    for target, body in updated.items():
        target.write_bytes(body)
    discovery.publish(site)
    print("Directory installed. Verified all 12 entry pages and three reversible insertions.")

if __name__ == "__main__":
    install(Path("site"))
