"""Install only reviewed assets and append links after the existing instruments and essay."""

import hashlib
import json
import re

PARTS = [
    (
        "lab",
        "Research Lab",
        "An inspectable machine learning laboratory for reproducible experiments, algorithmic behavior and scientific evidence.",
        "Compare six CPU studies and download verified runs.",
        "Learned and exact heat profiles for one shifted input.",
    ),
    (
        "atlas",
        "ML Frontier Atlas",
        "An interactive knowledge atlas connecting frontier machine learning research with its mathematical foundations, algorithms and executable experiments.",
        "Trace 48 official task descriptions to concepts and related studies.",
        "Task counts by domain. Raspberry points have a related local study.",
    ),
    (
        "engine",
        "Discovery Engine",
        "An observable research infrastructure for orchestrating hypotheses, experiments, agents, independent evaluation and verifiable evidence.",
        "Audit deterministic jobs, worker replay and separate Harbor controls.",
        "CPU time for every worker, with its repeat below the axis.",
    ),
]
STYLE = """<style>
.science-index{margin:2.3rem 0;padding-top:1.25rem;border-top:1px solid var(--line)}
.science-index>h2{font-size:1.65rem}
.science-index>div{display:grid;gap:1.5rem;grid-template-columns:repeat(3,minmax(0,1fr));margin:1.1rem 0}
.science-index img{display:block;width:100%;height:auto;max-height:120px;background:var(--panel)}
.science-index h3{font-size:1.3rem;margin:.7rem 0}
.science-index a{text-decoration-color:var(--brand);text-underline-offset:.25em}
.science-index p{margin:.45rem 0;line-height:1.5;font-size:.97rem;color:var(--muted)}
.science-index small{font: .83rem/1.6 ui-monospace,monospace}
@media(max-width:820px){.science-index>div{grid-template-columns:1fr}.science-index img{width:32%;float:right;margin:.65rem 0 .6rem 1rem}}
</style>"""


def install(root, sources):
    pins = json.loads((sources / "pins.json").read_text())
    target = root / "instruments/inspectable-science"
    url = "/instruments/inspectable-science/"
    rev = pins["revision"]
    if not re.fullmatch("[a-f0-9]{40}", rev):
        raise ValueError("Invalid revision")
    target.mkdir(parents=True, exist_ok=False)
    repo = "https://github.com/jorgescu/evaluation-lab"
    for name in ("index.html", "lab.svg", "atlas.svg", "engine.svg"):
        content = (sources / name).read_bytes()
        if hashlib.sha256(content).hexdigest() != pins["assets"][name]:
            raise ValueError("Unchecked science asset")
        (target / name).write_bytes(content)
    html = '<section class="science-index" aria-label="Machine learning instruments"><h2>Inspectable Science</h2><p>Follow a research question from a mathematical mechanism to an experiment and its limitations.</p><div>'
    for slug, title, description, case, alt in PARTS:
        anchor = title.lower().replace(" ", "-")
        html += f"""<article>
<img src="{url}{slug}.svg" width="300" height="110" alt="{alt}" loading="lazy">
<h3><a href="{url}#{slug}">{title} →</a></h3><p>{description}</p><p>{case}</p>
<small>Verified explorer · <a href="{repo}/tree/{rev}/science">Source</a> · <a href="{repo}/blob/{rev}/science/README.md#{anchor}">Docs</a></small>
</article>"""
    html += "</div><small>Historical CPU evidence · Local Python execution · No official FantasticML task runs or model scores</small></section>"
    for route in ("", "labs", "work", "releases"):
        page = root / route / "index.html"
        before = page.read_text()
        if (
            before.count("</main>") != 1
            or before.count("</head>") != 1
            or 'class="science-index"' in before
        ):
            raise ValueError("Portfolio landmarks changed")
        after = before.replace("</head>", STYLE + "</head>").replace(
            "</main>", html + "</main>"
        )
        if not route and after.index("featured-essay-title") > after.index(html):
            raise ValueError("Essay position changed")
        if after.replace(STYLE, "").replace(html, "") != before:
            raise ValueError("Existing content changed")
        page.write_text(after)
