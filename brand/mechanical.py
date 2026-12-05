"""Attach a byte-pinned Drum release to the existing Pages distribution."""

from hashlib import sha256
import json

REV = "969516b6e1b87fecd7c6e5083e8a2021cef0feac"
HASH = "7c5f95983bfd39ede5e13aa121c2f89d140339161377bf18a2e4edd25528d2ef"
URL = "/instruments/mechanical/"
AGENT = "https://github.com/jorgescu/agent-trace-lab/tree/main/experiments/geometry"
SOURCE = f"https://github.com/jorgescu/drum-interlock-lab/tree/{REV}/mechanical"


def install(root, brand):
    data = (brand / "mechanical.html").read_bytes()
    assert sha256(data).hexdigest() == HASH
    page = data.decode()
    assert "Escudero" not in page and "Medina" not in page
    dest = root / URL.strip("/")
    dest.mkdir()
    (dest / "index.html").write_bytes(data)
    raw = page.split('<script id="data" type="application/json">', 1)[1].split(
        "</script>", 1
    )[0]
    (dest / "evidence.json").write_bytes(raw.encode())
    samples = json.loads(raw)["cases"][3]["checks"]["poses"]["samples"]
    failures = sum(s["status"] == "FAIL" for s in samples)
    assert failures == 21 and len(samples) == 36
    assert (root / "assets/mechanical.webp").is_file()
    article = f'''<article class="mechanical-work">
      <a class="mechanical-image" href="{URL}" aria-label="Open the 3D workbench">
        <img src="/assets/mechanical.webp" width="1020" height="788" loading="lazy" alt="Cutaway of an eccentric drum with a 0.797 mm gap marked at the housing.">
      </a><div>
      <p class="eyebrow">Drum Interlock Lab · Inspecting physical constraints</p>
      <h3><a href="{URL}">Mechanical Observability</a></h3>
      <p>The controller can enter SPIN while the drum misses its clearance requirement at {failures} of {len(samples)} sampled angles. Rotate the assembly and follow the gap, or move the stop ring into the shaft’s exit path.</p>
      <p class="mechanical-caption">Synthetic meshes · Axial Compute Runout · CPU replay</p>
      <div class="mechanical-links">
      <a href="{URL}">Open 3D workbench →</a>
      <a href="{URL}?case=NOMINAL_ASSEMBLY">Nominal</a>
      <a href="{URL}?case=BLOCKED_DISASSEMBLY">Blocked shaft</a>
      <a href="{URL}#study">Case study</a>
      <a href="{URL}evidence.json" download>Evidence</a>
      <a href="{SOURCE}">Source &amp; reproduction</a>
      <a href="{AGENT}">Geometry agent</a>
      </div></div></article>'''
    for route in (
        "",
        "work",
        "labs",
        "work/drum-telemetry",
        "labs/drum-telemetry",
        "work/agent-trace",
    ):
        target = root / route / "index.html"
        html = target.read_text()
        anchor = '</section><section class="featured-essay"' if not route else "</main>"
        assert html.count(anchor) == 1 and html.count("</head>") == 1
        related = (
            f'<p class="gallery-link"><a href="{AGENT}">Geometry-Constrained Engineering Agent</a>'
            f' · <a href="{URL}">Inspect the drum assembly</a></p>'
        )
        fragment = article if route != "work/agent-trace" else related
        after = html.replace(anchor, fragment + anchor, 1)
        if not route:
            assert (
                after.index('<section class="selection">')
                < after.index(fragment)
                < after.index(anchor)
            )
        assert after.split(anchor)[-1] == html.split(anchor)[-1]
        css = '<link rel="stylesheet" href="/assets/mechanical.css">'
        after = after.replace("</head>", css + "</head>", 1)
        assert after.replace(css, "").replace(fragment, "") == html
        target.write_text(after)
    print(f"Installed Drum Interlock Lab {REV} / {HASH}")
