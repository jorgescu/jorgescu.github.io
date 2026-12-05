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
copyfile(assets / "transito-b5.svg", assets / "mark.svg")
styles = (brand / "ids/generated/portfolio.css").read_bytes() + (brand / "transito.css").read_bytes()
css = f"transito-{sha256(styles).hexdigest()[:12]}.css"
(assets / css).write_bytes(styles)

old_icon = '<link rel="icon" href="/assets/mark.svg" type="image/svg+xml">'
icons = (
    '<link rel="icon" type="image/png" sizes="32x32" href="/assets/icon-c2-32.png">'
    '<link rel="icon" type="image/svg+xml" sizes="any" href="/assets/icon-c2.svg">'
    '<link rel="apple-touch-icon" sizes="180x180" href="/assets/touch-c2.png">'
)
old_mark = '<img src="/assets/mark.svg" width="25" height="25" alt="">'
new_mark = '<img src="/assets/transito-b5.svg" width="36" height="36" alt="">'

images = {
    "/assets/social-jorge.png": "/assets/social-c2a.png",
    "/assets/social-chronos-jorge.png": "/assets/chronos-c2a.png",
    "/assets/social-faultline-jorge.png": "/assets/faultline-c2a.png",
    "/essay-assets/machinery/cover.png": "/assets/machinery-c2a.png",
}

# Create separate display versions. The evidence manifest and its original
# media, including the recordings, stay byte-for-byte intact.
diagram_palette = {
    "#f7f5eb": "#101010", "#252d27": "#d2cfcc", "#49574c": "#b9b6b2",
    "#314a3c": "#c8115c", "#fffaf0": "#ffffff", "#94432b": "#ffc19d",
    "#dce6c5": "#2d2d2d", "#efe0d5": "#333333", "#bac3af": "#777777",
    "#25332b": "#0d0d0d", "#536458": "#555555", "#d7dfd7": "#b9b6b2",
    "#e1edaa": "#d2cfcc", "#f2f1e7": "#101010", "#25342b": "#d2cfcc",
    "#c8ccbf": "#4a4a4a", "#426450": "#d2cfcc", "#a74929": "#c8115c",
    "#ffffff": "#ffffff", "#172f27": "#d2cfcc", "#963d22": "#ffc19d",
    "#78361e": "#ffc19d",
}
for diagram in sorted((assets / "diagrams").glob("*.svg")):
    if diagram.stem.endswith(("-c2a", "-c2", "-n2")):
        continue
    colors = diagram_palette.copy()
    svg = diagram.read_text(encoding="utf-8")
    if diagram.stem == "faultline":
        colors["#f7f5eb"] = "#d2cfcc"  # text on an already dark background
    elif diagram.stem == "chronos":
        svg = re.sub(r'fill="#ffffff"([^>]*>A[12]</text>)', r'fill="#000000"\1', svg)
    elif diagram.stem == "chronos-comparison":
        colors["#dce6c5"] = "#d2cfcc"
        svg = re.sub(r'fill="#252d27"([^>]*>A[12]</text>)', r'fill="#000000"\1', svg)
    rendered = re.sub(r"#[0-9a-f]{6}\b", lambda m: colors.get(m[0], m[0]), svg)
    target = diagram.with_stem(diagram.stem + "-c2a")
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
        "#283a32": "#0d0d0d", "#63735f": "#363636", "#bcc9a9": "#b9b6b2",
        "#23362e": "#000000", "#f3e8b3": "currentColor",
        "#d4e5ac": "currentColor", "#f3b39a": "currentColor",
    }.items():
        field = field.replace(old, new)
    start = html.index('<use href="/essay-assets/machinery/diagram-permission.svg#field"')
    end = html.index("</svg>", start)
    assert html[start:end].count("<use ") == 4
    return html[:start] + field + html[end:]

# Add the author's requested social profile to the existing link groups.
# Do not alter archived instruments or their evidence.
instagram = "https://www.instagram.com/jorgescu/"
footer_link = '<a href="https://www.linkedin.com/in/jorgescu/" rel="me">LinkedIn</a></div></footer>'
footer_instagram = f'<a href="{instagram}" rel="me">Instagram</a>'
contact_link = '<a class="textlink" href="https://www.linkedin.com/in/jorgescu/" rel="me">LinkedIn</a>'
contact_instagram = f'<a class="textlink" href="{instagram}" rel="me">Instagram (@jorgescu)</a>'
social_pages = set()

def add_instagram(html, route):
    if footer_link in html:
        assert html.count(footer_link) == 1, route
        html = html.replace(footer_link,
                            footer_link.replace("</div></footer>", footer_instagram + "</div></footer>"), 1)
        social_pages.add(route)
    if route == "about/index.html":
        assert html.count(contact_link) == 1, route
        html = html.replace(contact_link, contact_link + contact_instagram, 1)
        assert html.count(instagram) == 2, route
    return html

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
                        "Three intersecting rings on a black background")
    for old, new in (
        (old_icon, icons),
        (old_mark, new_mark),
        ('<meta name="theme-color" content="#f6f4eb">',
         '<meta name="theme-color" content="#000000"><meta name="color-scheme" content="dark">'),
        ("</head>", f'<link rel="stylesheet" href="/assets/{css}"></head>'),
    ):
        if html.count(old) != 1:
            raise ValueError(f"{route}: expected one instance of {old}")
        html = html.replace(old, new, 1)
    html = add_instagram(html, route)
    page.write_text(html, encoding="utf-8")
    updated.add(route)

assert {"index.html", "work/index.html", "labs/index.html", "writing/index.html",
        "writing/the-machinery-of-permission/index.html", "about/index.html"} <= updated
assert {"index.html", "about/index.html", "work/index.html", "labs/index.html",
        "writing/index.html"} <= social_pages
print(f"Added Instagram to {len(social_pages)} portfolio footers and About contact.")
print(f"Applied Tránsito and Obsidian to {len(updated)} portfolio pages.")

from design_lab import install as install_design_lab
install_design_lab(root, brand)

# Install the pinned independent instrument only after the portfolio transforms.
from mechanical import install
install(root, brand)

from perception import install as install_perception
install_perception(root, brand)

from formal import install as install_formal
install_formal(root, brand)

# Publish presentation-only editions without changing archived instrument bytes.
from obsidian_studio import install as install_obsidian
install_obsidian(root, brand)
