"""Run from the repository root with python3 -m unittest discover -s portal."""

from pathlib import Path
import tempfile
import unittest
import xml.etree.ElementTree as ET

import discovery as seo

PAGE = (b'<html><head><title>Test &amp; share</title>'
        b'<meta name="description" content="Compare &quot;A&quot; and B">'
        b'</head><body>Unchanged</body></html>')


class DiscoveryTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.site = Path(tmp.name)
        self.image = self.write("/assets/social-c2a.png", b"fixture")

    def write(self, route, data):
        file = self.site / route.lstrip("/")
        if route.endswith("/"):
            file /= "index.html"
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(data)
        return file

    def test_share_before_hashing(self):
        page = seo.share(PAGE, "/instruments/workspace/")
        self.assertIn(b'content="Test &amp; share"', page)
        self.assertIn(b'content="Compare &quot;A&quot; and B"', page)
        self.assertIn(b'name="twitter:card" content="summary_large_image"', page)
        self.assertTrue(page.endswith(b"</head><body>Unchanged</body></html>"))
        with self.assertRaises(ValueError):
            seo.share(page, "/instruments/workspace/")

    def test_reject_stale_broken_or_duplicate_urls(self):
        page = seo.share(PAGE, "/")
        for bad in (page.replace(b"inspectable.systems", b"jorgescu.github.io"),
                    page.replace(b"social-c2a.png", b"../other.png"),
                    page.replace(b"social-c2a.png", b"missing.png"),
                    page.replace(b"</head>", b'<link rel="canonical" href="/"></head>'),
                    page.replace(b'property="og:url" content="https://', b'property="og:url" content="https://other.')):
            self.write("/", bad)
            with self.assertRaises(ValueError):
                seo.canonical_urls(self.site)

    def test_only_exact_archived_images(self):
        meta = b'<meta property="og:image" content="https://jorgescu.github.io/assets/social-c2a.png">'
        self.write("/instruments/mechanical/", meta)
        self.assertEqual(seo.canonical_urls(self.site), [])
        self.write("/instruments/another/", meta)
        with self.assertRaises(ValueError):
            seo.canonical_urls(self.site)
        self.write("/instruments/another/", b"")
        self.image.unlink()
        with self.assertRaises(ValueError):
            seo.canonical_urls(self.site)

    def test_sitemaps_and_crawl_rules(self):
        routes = ["/", "/work/", "/labs/", "/ecosystem/", "/instruments/workspace/",
                  "/infrastructure/atlas/", "/infrastructure/lab/", "/writing/"]
        for route in routes:
            self.write(route, seo.share(PAGE, route))
        self.write("/alias/", seo.share(PAGE, "/writing/"))
        self.write("/404/", seo.share(PAGE, "/404/").replace(
            b"</head>", b'<meta name="robots" content="NOINDEX, follow"></head>'))
        self.write("/old/", seo.share(PAGE, "/old/").replace(
            b"</head>", b'<meta http-equiv="refresh" content="0;url=/writing/"></head>'))
        index = self.write("/sitemap-index.xml", b"<feed/>")
        pages = self.write("/sitemap-0.xml", b"<feed/>")
        robots = self.write("/robots.txt", b"User-agent: *\nDisallow: /hidden/\n")
        for _ in range(2):
            seo.publish(self.site)
            root = ET.parse(index).getroot()
            self.assertEqual(root.tag, f"{{{seo.NAMESPACE}}}sitemapindex")
            self.assertEqual(root.findtext("{*}sitemap/{*}loc"), seo.ORIGIN + "/sitemap-0.xml")
            root = ET.parse(pages).getroot()
            self.assertEqual(root.tag, f"{{{seo.NAMESPACE}}}urlset")
            self.assertEqual([x.text for x in root.findall("{*}url/{*}loc")],
                             sorted(seo.ORIGIN + route for route in routes))
            self.assertEqual(robots.read_text(), "User-agent: *\nDisallow: /hidden/\n"
                             f"Sitemap: {seo.ORIGIN}/sitemap-index.xml\n")


if __name__ == "__main__":
    unittest.main()
