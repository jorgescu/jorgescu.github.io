"""Browser checks on a built directory or the anonymous Pages deployment."""

from playwright.sync_api import sync_playwright
from pathlib import Path
import sys, os
from build import APP
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


public = sys.argv[1] == "--public"
if public:
    base = "https://jorgescu.github.io/financial/"
else:
    server = ThreadingHTTPServer(
        ("127.0.0.1", 0), partial(Quiet, directory=sys.argv[1])
    )
    Thread(target=server.serve_forever, daemon=True).start()
    base = "http://127.0.0.1:" + str(server.server_port) + "/"
images = Path(sys.argv[2]) if len(sys.argv) > 2 else None
with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.getenv("CHROME", "/usr/bin/chromium")
    )
    page = browser.new_page(reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda e: errors.append(e.text) if e.type == "error" else None)
    page.on(
        "request",
        lambda r: errors.append(r.url)
        if not r.url.startswith(base) or r.method != "GET"
        else None,
    )

    def click(which):
        page.get_by_role("button", name=which, exact=True).click()

    def fit():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (
            app,
            width,
        )

    for width in [390] if public else [320, 390, 820, 1360]:
        page.set_viewport_size(dict(width=width, height=970))
        for app in APP:
            assert page.goto(base + app + "/").status == 200
            assert not errors, errors
            if axe := os.getenv("AXE"):
                page.evaluate(Path(axe).read_text())
                violations = page.evaluate(
                    "async () => (await axe.run({runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa']})).violations.map(x=>x.id)"
                )
                assert not violations, violations
            fit()
            if images and width in (390, 1360):
                page.screenshot(path=str(images / f"{app}-{width}.png"), full_page=True)
            if app == "quant-lab":
                slide = page.get_by_label("Observation", exact=True)
                old = int(slide.input_value())
                click("Step backward")
                assert int(slide.input_value()) == old - 1
                click("Next fill ↦")
                page.get_by_label("Strategy", exact=True).select_option("mom")
                click("Play")
                page.wait_for_timeout(850)
                click("Pause")
                assert int(slide.input_value()) > old
            elif app == "risk-atlas":
                before = page.locator(".stats").first.inner_text()
                click("New seed")
                assert before != page.locator(".stats").first.inner_text()
                for v in ["OU", "Jumps", "Student", "Correlated"]:
                    page.get_by_label("Process", exact=True).select_option(v)
                    fit()
            else:
                page.locator(".dag button").nth(5).click()
                assert "nonpositive" in page.locator(".side").inner_text()
            for tab in page.locator("#tabs button").all():
                tab.click()
                fit()
                for c in page.locator("select").all():
                    c.select_option(index=0)
                for slider in page.locator("input[type=range]").all():
                    slider.focus()
                    page.keyboard.press("ArrowLeft")
                fit()
            for name in ("Inspect", "Mathematics", "Evidence", "Verify"):
                click(name)
                fit()
            click("Run independent checks")
            assert "checks passed" in page.locator("output").inner_text()
            print(app, width, page.locator("output").inner_text())
    assert not errors, errors
    browser.close()
