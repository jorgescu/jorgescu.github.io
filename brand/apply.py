"""Apply Tránsito to the static portfolio after the Pages content edits."""
from hashlib import sha256
from pathlib import Path
import re
from shutil import copyfile

root = Path("site")
brand = Path(__file__).parent
assets = root / "assets"
for file in (brand / "assets").iterdir():
    copyfile(file, assets / file.name)
copyfile(assets / "transito-n2.svg", assets / "mark.svg")
styles = (brand / "transito.css").read_bytes()
css = f"transito-{sha256(styles).hexdigest()[:12]}.css"
(assets / css).write_bytes(styles)

old_icon = '<link rel="icon" href="/assets/mark.svg" type="image/svg+xml">'
icons = (
    '<link rel="icon" type="image/png" sizes="32x32" href="/assets/icon-n2-32.png">'
    '<link rel="icon" type="image/svg+xml" sizes="any" href="/assets/icon-n2.svg">'
    '<link rel="apple-touch-icon" sizes="180x180" href="/assets/touch-n2.png">'
)
old_mark = '<img src="/assets/mark.svg" width="25" height="25" alt="">'
new_mark = '<img src="/assets/transito-n2.svg" width="36" height="36" alt="">'

images = {
    "/assets/social-jorge.png": "/assets/social-n2.png",
    "/assets/social-chronos-jorge.png": "/assets/chronos-n2.png",
    "/assets/social-faultline-jorge.png": "/assets/faultline-n2.png",
    "/essay-assets/machinery/cover.png": "/assets/machinery-n2.png",
}

# Create separate display versions. The evidence manifest and its original
# media, including the recordings, stay byte-for-byte intact.
diagram_palette = {
    "#f7f5eb": "#25141e", "#252d27": "#f4e8ed", "#49574c": "#d0bec7",
    "#314a3c": "#ff85b6", "#fffaf0": "#13090f", "#94432b": "#ffc19d",
    "#dce6c5": "#443041", "#efe0d5": "#562039", "#bac3af": "#986d80",
    "#25332b": "#2c1723", "#536458": "#82556b", "#d7dfd7": "#d0bec7",
    "#e1edaa": "#ff85b6", "#f2f1e7": "#25141e", "#25342b": "#f4e8ed",
    "#c8ccbf": "#694455", "#426450": "#d9c6d3", "#a74929": "#ff85b6",
    "#ffffff": "#13090f", "#172f27": "#f4e8ed", "#963d22": "#ffc19d",
    "#78361e": "#ffc19d",
}
for diagram in sorted((assets / "diagrams").glob("*.svg")):
    if diagram.stem.endswith("-n2"):
        continue
    colors = diagram_palette.copy()
    svg = diagram.read_text(encoding="utf-8")
    if diagram.stem == "faultline":
        colors["#f7f5eb"] = "#f4e8ed"  # text on an already dark background
    elif diagram.stem == "chronos-comparison":
        colors["#dce6c5"] = "#d9c6d3"
        svg = re.sub(r'fill="#252d27"([^>]*>A[12]</text>)', r'fill="#13090f"\1', svg)
    rendered = re.sub(r"#[0-9a-f]{6}\b", lambda m: colors.get(m[0], m[0]), svg)
    target = diagram.with_stem(diagram.stem + "-n2")
    target.write_text(rendered, encoding="utf-8")
    images["/" + diagram.relative_to(root).as_posix()] = "/" + target.relative_to(root).as_posix()
for path in images.values():
    assert (root / path.lstrip("/")).is_file(), path


def prepare_rings(html):
    # Inline the original geometry so CSS can color the selected lens, even
    # offline or without JavaScript. Keep the reader's accessible title/desc.
    svg = (root / "essay-assets/machinery/diagram-permission.svg").read_text(encoding="utf-8")
    field = svg[svg.index("<defs>"):svg.index("</svg>")]
    for key in ("capability", "legitimacy", "role"):
        field = field.replace(f'<g id="{key}"', f'<g class="ring ring-{key}"')
    for old, new in {
        "#283a32": "#2c1723", "#63735f": "#634553", "#bcc9a9": "#ac8a9c",
        "#23362e": "#13090f", "#f3e8b3": "currentColor",
        "#d4e5ac": "currentColor", "#f3b39a": "currentColor",
    }.items():
        field = field.replace(old, new)
    start = html.index('<use href="/essay-assets/machinery/diagram-permission.svg#field"')
    end = html.index("</svg>", start)
    assert html[start:end].count("<use ") == 4
    return html[:start] + field + html[end:]

updated = set()
for page in root.rglob("*.html"):
    route = page.relative_to(root).as_posix()
    # Independently versioned instrument builds keep their own identities.
    if route.startswith("instruments/") or route == "writing/briefing/index.html":
        continue
    html = page.read_text(encoding="utf-8")
    if route == "writing/the-machinery-of-permission/index.html":
        html = prepare_rings(html)
    for old, new in images.items():
        html = html.replace(old, new)
    html = html.replace("Three intersecting rings on a dark green field",
                        "Three intersecting rings on a black cherry background")
    for old, new in (
        (old_icon, icons),
        (old_mark, new_mark),
        ('<meta name="theme-color" content="#f6f4eb">',
         '<meta name="theme-color" content="#13090f"><meta name="color-scheme" content="dark">'),
        ("</head>", f'<link rel="stylesheet" href="/assets/{css}"></head>'),
    ):
        if html.count(old) != 1:
            raise ValueError(f"{route}: expected one instance of {old}")
        html = html.replace(old, new, 1)
    page.write_text(html, encoding="utf-8")
    updated.add(route)

assert {"index.html", "work/index.html", "labs/index.html", "writing/index.html",
        "writing/the-machinery-of-permission/index.html", "about/index.html"} <= updated
print(f"Applied Tránsito and black cherry to {len(updated)} portfolio pages.")
