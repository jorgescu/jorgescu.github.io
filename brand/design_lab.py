"""Stage Design Lab from an explicit manifest after the brand transform."""
import json
import os
import re
from pathlib import Path
from shutil import copyfile
import subprocess

def install(root, brand):
    src = brand / "ids"
    subprocess.run(["node", "scripts/generate.js", "--check"], cwd=src, check=True)
    subprocess.run(["node", "--test", "tests/core.test.js"], cwd=src, check=True)
    path = "/instruments/design-lab/"
    target = root / path.strip("/")
    target.mkdir(exist_ok=False)
    for name in json.loads((src / "scripts/public.json").read_text()):
        file = src / name
        if not re.fullmatch(r"(?:[a-z]+/)*[a-zA-Z0-9.-]+\.(?:js|html|css|svg|png)", name) or not file.resolve().is_relative_to(src.resolve()):
            raise ValueError(name)
        dest = target / name
        dest.parent.mkdir(exist_ok=True, parents=True)
        copyfile(file, dest)
    sha = os.environ.get("GITHUB_SHA", "main")
    project = "https://github.com/jorgescu/jorgescu.github.io/tree/" + sha + "/brand/ids"
    (target / "lab/release.js").write_text("export default " + json.dumps({"root":project,"revision":sha if sha!="main" else "Local checkout"}) + "\n")
    copyfile(src / "docs/desktop.png", target / "preview.png")
    copyfile(src / "LICENSE", target / "LICENSE.txt")
    copyfile(src / "references/VoltAgent-LICENSE",target / "VoltAgent-LICENSE.txt")
    panel = f'''<section class="design-project">
      <div><small>Inspectable Interfaces</small><h2><a href="{path}">Design Lab</a></h2>
      <p>Follow a design decision from its source to a running interface. Edit a token, compare the same Chronos trace in two views and check what changed in the layout and contrast.</p>
      <p>The Inspectable Design System resolves typed references, generates local styles and connects each decision to a test and a source.</p>
      <div><a href="{path}">Open Design Lab →</a><a href="{project}">IDS on GitHub</a>
      <a href="{project}/docs/case-study.md">Case study</a><a href="{project}/docs/verification.md">Verification</a></div></div>
      <a href="{path}"><img width="1440" height="1137" loading="lazy" src="{path}preview.png" alt="Design Lab showing the brand token, its consumers and two traces"></a>
      </section>'''
    for prefix in ("", "labs", "work"):
        page = root / prefix / "index.html"
        s = page.read_text()
        if prefix=="labs":
            pos=s.index("</header>",s.index("<main"))+len("</header>")
        elif prefix=="work":
            pos=s.index("</main>")
        else:
            pos=s.index("</section>",s.index('id="featured-essay-title"'))+len("</section>")
        assert path not in s
        page.write_text(s[:pos]+panel+s[pos:])
