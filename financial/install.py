"""Install only the static read-only projection. Preserve editorial order."""

from pathlib import Path
from build import ROOT, APP, build
from artifacts import sha
import json
import shutil
import re
import os
import subprocess
from html.parser import HTMLParser
from urllib.parse import urlparse

site = Path("site")
out = site / "financial"
assert __debug__
expected = json.loads((ROOT / "release.json").read_text())
for p, signature in expected.items():
    assert (ROOT / p).resolve().is_relative_to(ROOT) and sha(ROOT / p) == signature, p
    if not p.endswith((".gz", ".webp")):
        assert not re.search(
            rb"gh[pousr]_[a-zA-Z0-9]{28}|AKIA[0-9A-Z]{16}|sk-[a-zA-Z0-9_-]{30}|-----BEGIN (?:RSA |OPENSSH )?PRIVATE KEY-----\s+[A-Za-z0-9+/=]{16}",
            (ROOT / p).read_bytes(),
        ), p
assert sha(ROOT / "web/ids.css") == sha(Path("brand/ids/generated/portfolio.css"))
build(out)
for p in ("app.js", "math.js"):
    subprocess.run(["node", "--check", str(out / p)], check=True)
subprocess.run(["node", str(ROOT / "tests.js"), str(out)], check=True)
rev = os.getenv("GITHUB_SHA", "main")
repo = f"https://github.com/jorgescu/jorgescu.github.io/tree/{rev}/financial"
cards = []
for key, (name, _, intro) in APP.items():
    shutil.copyfile(ROOT / "docs" / f"{key}.webp", out / f"{key}.webp")
    cards.append(
        f'<article><a href="/financial/{key}/"><img width="1020" height="735" loading="lazy" alt="Screenshot of {name}" src="/financial/{key}.webp"><h3>{name} →</h3></a><p>{intro}</p></article>'
    )
panel = (
    '<section class="financial-project"><h2>Financial &amp; Stochastic Observability</h2><div>'
    + "".join(cards)
    + "</div>"
)
panel += f'<p>Simulation only · historical reference rates and labeled synthetic models · no real money. <a href="{repo}">Source &amp; reproduction</a> · <a href="{repo}/docs/ARCHITECTURE.md">Architecture</a> · <a href="{repo}/docs/EXPERIMENTS.md">Methods &amp; experiments</a> · <a href="{repo}/docs/VERIFICATION.md">Checks</a> · <a href="{repo}/docs/LIMITATIONS.md">Limits</a></p></section>'
css = '<link rel="stylesheet" href="/financial/cards.css">'
(out / "cards.css").write_text(
    ".financial-project{margin:3rem auto;max-width:1200px;border-top:1px solid var(--line);padding-top:2rem}.financial-project>div{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.5rem}.financial-project img{width:100%;height:auto;display:block;border:1px solid var(--line);border-radius:7px}.financial-project h3{font-size:1.3rem;margin:1rem 0 .3rem}.financial-project article a{text-decoration:none}.financial-project p{font-size:1rem}@media(max-width:760px){.financial-project>div{grid-template-columns:1fr}}"
)
for route in ("", "labs", "work"):
    p = site / route / "index.html"
    before = p.read_text()
    assert (
        before.count("</main>") == 1
        and before.count("</head>") == 1
        and panel not in before
    )
    after = before.replace("</main>", panel + "</main>").replace(
        "</head>", css + "</head>"
    )
    assert after.replace(panel, "").replace(css, "") == before
    if not route:
        assert after.index('id="featured-essay-title"') < after.index(panel)
    p.write_text(after)


class Links(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name not in ("src", "href") or value.startswith(("#", "https://")):
                continue
            path = urlparse(value).path
            dest = (site / path[1:]) if path.startswith("/") else page.parent / path
            if path.endswith("/"):
                dest = dest / "index.html"
            assert dest.is_file(), value


page = site / "index.html"
Links().feed(panel + css)
for page in out.rglob("*.html"):
    Links().feed(page.read_text())
(out / "rev.txt").write_text(rev + "\n")
print("Installed financial studies from", rev)
