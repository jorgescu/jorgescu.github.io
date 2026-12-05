"""Optional local UI tests. Serve the staged portfolio at 127.0.0.1:8088."""

import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:8088"
axe = os.getenv("AXE")
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM"), args=["--no-sandbox"]
    )
    page = browser.new_page(reduced_motion="reduce")
    page.set_default_timeout(4000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "console",
        lambda m: errors.append(m.text)
        if "Content Security Policy" in m.text
        else None,
    )
    for app, views in [
        ("atlas", ["design", "compare", "catalog"]),
        ("lab", ["release", "resilience", "governance"]),
    ]:
        page.goto(base + "/infrastructure/" + app + "/")
        if axe:
            page.evaluate(Path(axe).read_text())
        for mode in views:
            page.click("#" + mode)
            for w in (1440, 900, 390, 320):
                page.set_viewport_size({"width": w, "height": 940})
                page.wait_for_timeout(75)
                overflow = page.evaluate(
                    "document.documentElement.scrollWidth-innerWidth"
                )
                if overflow:
                    errors.append((mode, w, "overflow", overflow))
                if os.getenv("SHOTS") and w in (1440, 390):
                    page.screenshot(path=f"{mode}-{w}.png")
                if axe and w in (1440, 390):
                    failures = page.evaluate(
                        """async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(x=>[x.id,x.nodes.map(n=>n.target).slice(0,4)])"""
                    )
                    if failures:
                        errors.append((mode, w, failures))
        if app == "atlas":
            if os.getenv("README_FILE"):
                page.set_input_files("#file", os.environ["README_FILE"])
                page.wait_for_selector("#dups")
                page.check("#dups")
                assert "22 matches" in page.inner_text("#records")
                page.uncheck("#dups")
                page.fill("#query", "fasthook")
                assert "1 matches" in page.inner_text("#records")
            page.click("#design")
            page.focus("#scale")
            page.keyboard.press("Enter")
            assert "Writes exceeded" in page.inner_text("#result")
            page.click("#candidate-gh-worker-d1")
            page.click("#inspect-node")
            assert page.input_value("#left") == "d1"
            page.click("#design")
            page.click("#reset")
            page.click("#controls summary")
            page.select_option("#strict", label="EU-only residency")
            assert "0 / 4 within" in page.inner_text("#result")
            page.fill("#users", "")
            assert page.locator("[role=alert]").count()
        else:
            page.click("#manifest")
            page.wait_for_selector('[id^="row-hash-"]')
            page.locator('[id^="row-hash-"] summary').first.click()
            page.locator('[id^="hash-"]').first.click()
            page.get_by_text("MATCH ·", exact=False).first.wait_for()
            page.click("#release")
            page.click("#node-host")
            page.click("#probe")
            page.get_by_text("HTTP failures / probes").wait_for()
            assert "200" in page.inner_text("#view")
            page.context.set_offline(True)
            page.click("#refresh")
            page.get_by_text("no new verification", exact=False).wait_for()
            page.context.set_offline(False)
            page.click("#governance")
            with page.expect_download() as d:
                page.click("#traces")
            spans = json.load(open(d.value.path()))["resourceSpans"][0]["scopeSpans"][
                0
            ]["spans"]
            assert any(s["name"] == "probe" for s in spans) and any(
                s["status"]["code"] == 2 for s in spans
            )
            page.click("#close")
            assert "SNAPSHOT ONLY" in page.inner_text("#view")
            page.click("#resilience")
            page.click("#all")
            page.select_option("#fault", "storm")
            with page.expect_download() as d:
                page.click("#export-run")
            run = json.load(open(d.value.path()))
            assert run["kind"] == "SIMULATED" and run["fault"] == "storm"
    print("Chromium", browser.version, "axe", bool(axe), "findings", errors)
    assert not errors
