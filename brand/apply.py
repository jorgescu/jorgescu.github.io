"""Apply Tránsito to the static portfolio after the Pages content edits."""
from hashlib import sha256
from pathlib import Path
from shutil import copyfile

root = Path("site")
brand = Path(__file__).parent
assets = root / "assets"
for file in (brand / "assets").iterdir():
    copyfile(file, assets / file.name)
copyfile(assets / "transito-b5.svg", assets / "mark.svg")
styles = (brand / "transito.css").read_bytes()
css = f"transito-{sha256(styles).hexdigest()[:12]}.css"
(assets / css).write_bytes(styles)

old_icon = '<link rel="icon" href="/assets/mark.svg" type="image/svg+xml">'
icons = (
    '<link rel="icon" type="image/png" sizes="32x32" href="/assets/icon-b5-32.png">'
    '<link rel="icon" type="image/svg+xml" sizes="any" href="/assets/icon-b5.svg">'
    '<link rel="apple-touch-icon" sizes="180x180" href="/assets/touch-b5.png">'
)
old_mark = '<img src="/assets/mark.svg" width="25" height="25" alt="">'
new_mark = '<img src="/assets/transito-b5.svg" width="36" height="36" alt="">'

updated = set()
for page in root.rglob("*.html"):
    route = page.relative_to(root).as_posix()
    # Independently versioned instrument builds keep their own identities.
    if route.startswith("instruments/") or route == "writing/briefing/index.html":
        continue
    html = page.read_text(encoding="utf-8")
    for old, new in (
        (old_icon, icons),
        (old_mark, new_mark),
        ("</head>", f'<link rel="stylesheet" href="/assets/{css}"></head>'),
    ):
        if html.count(old) != 1:
            raise ValueError(f"{route}: expected one instance of {old}")
        html = html.replace(old, new, 1)
    page.write_text(html, encoding="utf-8")
    updated.add(route)

assert {"index.html", "work/index.html", "labs/index.html", "writing/index.html",
        "writing/the-machinery-of-permission/index.html", "about/index.html"} <= updated
print(f"Applied Tránsito to {len(updated)} portfolio pages.")
