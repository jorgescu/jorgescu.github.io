"""Publish the canonical portfolio pages without rewriting archived instruments."""

from html import escape
from html.parser import HTMLParser
import re
import xml.etree.ElementTree as ET

ORIGIN = "https://inspectable.systems"
NAMESPACE = "http://www.sitemaps.org/schemas/sitemap/0.9"
# Independent releases verified by brand/mechanical.py and science-pages/install.py.
# Only their exact original og:image references may still use the Pages host.
ARCHIVED_IMAGES = {
    "/instruments/field-lab/": "/instruments/field-lab/preview.png",
    "/instruments/paper-lab/": "/instruments/paper-lab/preview.png",
    "/instruments/mechanical/": "/assets/social-c2a.png",
}


class Head(HTMLParser):
    def __init__(self, data):
        super().__init__()
        self.fields = {}
        self.title = ""
        self.in_title = False
        self.feed(data.partition(b"</head>")[0].decode("utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "title":
            self.in_title = True
        if tag == "link" and "canonical" in attrs.get("rel", "").lower().split():
            self.add("canonical", attrs.get("href"))
        if tag == "meta":
            key = (attrs.get("name") or attrs.get("property") or "").lower()
            if key in {"description", "robots", "og:url", "og:image", "twitter:url", "twitter:image"}:
                self.add(key, attrs.get("content"))
            if attrs.get("http-equiv", "").lower() == "refresh":
                self.fields["redirect"] = True

    def add(self, key, value):
        if not value or key in self.fields:
            raise ValueError(f"Empty or duplicate {key} metadata")
        self.fields[key] = value

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False

    def handle_data(self, data):
        if self.in_title:
            self.title += data


def share(data, route):
    """Add social cards before hashing either of the two portal pages."""
    head = Head(data)
    if not head.title or data.count(b"</head>") != 1 or "canonical" in head.fields:
        raise ValueError(f"Unexpected head in {route}")
    url = ORIGIN + route
    fields = {
        "title": head.title,
        "description": head.fields["description"],
        "url": url,
        "image": ORIGIN + "/assets/social-c2a.png",
        "image:alt": "Inspectable Systems. CPU scheduling trace for jobs A and B.",
    }
    tags = [
        f'<link rel="canonical" href="{url}">',
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="Inspectable Systems">',
        '<meta name="twitter:card" content="summary_large_image">',
    ]
    for key, value in fields.items():
        tags.append(f'<meta property="og:{key}" content="{escape(value)}">')
        tags.append(f'<meta name="twitter:{key}" content="{escape(value)}">')
    return data.replace(b"</head>", ("\n".join(tags) + "\n</head>").encode())


def check_target(site, target):
    if not re.fullmatch(r"/[A-Za-z0-9._/-]*", target) or "//" in target or ".." in target:
        raise ValueError(f"Invalid public path {target}")
    file = site / target[1:]
    if target.endswith("/"):
        file /= "index.html"
    if not file.resolve().is_relative_to(site.resolve()) or not file.is_file():
        raise ValueError(f"Missing public target {target}")


def canonical_urls(site):
    urls = []
    for path in sorted(site.rglob("*.html")):
        route = "/" + path.relative_to(site).as_posix()
        if path.name == "index.html":
            route = route.removesuffix("index.html")
        fields = Head(path.read_bytes()).fields
        robots = set(re.split(r"[,\s]+", fields.get("robots", "").lower()))
        excluded = fields.get("redirect") or bool(robots.intersection({"noindex", "none"}))
        canonical = fields.get("canonical")
        for key in ("og:image", "twitter:image"):
            if key in fields:
                image = fields[key]
                if key == "og:image" and route in ARCHIVED_IMAGES and image == (
                    "https://jorgescu.github.io" + ARCHIVED_IMAGES[route]
                ):
                    check_target(site, ARCHIVED_IMAGES[route])
                else:
                    if not image.startswith(ORIGIN + "/"):
                        raise ValueError(f"Unexpected {key} in {route}")
                    check_target(site, image.removeprefix(ORIGIN))
        for key in ("og:url", "twitter:url"):
            if key in fields and fields[key] != canonical:
                raise ValueError(f"{key} differs from canonical in {route}")
        if not canonical:
            if "index" in robots:
                raise ValueError(f"Missing canonical in {route}")
            continue
        # The sealed release pages use root-relative canonicals and noindex.
        if excluded and canonical.startswith("/"):
            check_target(site, canonical)
            continue
        if not canonical.startswith(ORIGIN + "/"):
            raise ValueError(f"Bad canonical origin in {route}")
        check_target(site, canonical.removeprefix(ORIGIN))
        if not excluded and canonical == ORIGIN + route:
            if not all(fields.get(k) for k in ("og:url", "og:image", "twitter:image")):
                raise ValueError(f"Incomplete sharing metadata in {route}")
            urls.append(canonical)
    return sorted(urls)


def sitemap(root, element, urls):
    doc = ET.Element(root, xmlns=NAMESPACE)
    for url in urls:
        ET.SubElement(ET.SubElement(doc, element), "loc").text = url
    ET.indent(doc)
    return ET.tostring(doc, encoding="utf-8", xml_declaration=True) + b"\n"


def publish(site):
    urls = canonical_urls(site)
    for route in ("/", "/work/", "/labs/", "/ecosystem/", "/instruments/workspace/",
                  "/infrastructure/atlas/", "/infrastructure/lab/"):
        if ORIGIN + route not in urls:
            raise ValueError(f"Missing indexable route {route}")
    index = site / "sitemap-index.xml"
    pages = site / "sitemap-0.xml"
    robots = site / "robots.txt"
    for file in (index, pages, robots):
        if file.is_symlink() or not file.is_file():
            raise ValueError(f"Unexpected output path {file}")
    pages.write_bytes(sitemap("urlset", "url", urls))
    index.write_bytes(sitemap("sitemapindex", "sitemap", [ORIGIN + "/" + pages.name]))
    rules = re.sub(r"(?im)^\s*sitemap:.*$", "", robots.read_text(encoding="utf-8")).rstrip()
    robots.write_text(f"{rules}\nSitemap: {ORIGIN}/{index.name}\n", encoding="utf-8")
    print(f"Verified sharing metadata and published {len(urls)} canonical URLs.")
