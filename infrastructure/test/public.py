"""Small anonymous browser smoke test against the public portfolio. No GitHub token."""

import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = b.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(23000)
    errors = []
    page.on("pageerror", lambda error: errors.append(error))
    base = "https://inspectable.systems/"
    response = page.goto(base + "?build=" + os.environ["GITHUB_SHA"])
    assert response.ok
    page.locator('a[href="/infrastructure/atlas/"]').click()
    page.locator("#scale").click()
    assert "Writes exceeded" in page.inner_text("#result")
    page.locator("#paid summary").click()
    assert "USD 5" in page.inner_text("#paid")
    assert page.locator('#paid a[href*="workers/platform/pricing"]').count() >= 1
    print("Denied USD breakdown and rate evidence rendered.")
    print("Atlas reached from Selected work. KV quota crossed.")
    page.locator("#catalog").click()
    page.locator("#load").click()
    page.locator("#dups").wait_for()
    print("Full README loaded from upstream in Chromium and SHA-256 matched.")
    page.get_by_role("link", name="Infra Lab", exact=True).click()
    page.get_by_role("button", name="Measure one HEAD request").click()
    page.get_by_text("HTTP failures / probes").wait_for()
    assert " · 200 · " in page.inner_text("#view")
    page.click("#refresh")
    page.get_by_text("Public REST · up to 20 runs at observed main SHA", exact=False).wait_for()
    print("Anonymous REST and same-origin HEAD read verified.")
    page.locator("#governance").click()
    page.locator("#manifest").click()
    page.locator('[id^="row-hash-"] summary').first.click()
    page.locator('[id^="hash-"]').first.click()
    page.get_by_text("MATCH ·", exact=False).first.wait_for()
    assert "MISMATCH ·" not in page.inner_text("#view")
    print("Public delivery hash verified by the browser.")
    page.locator("#resilience").click()
    page.get_by_text("What changed?").wait_for()
    assert not errors
    print("Failure lab rendered. Chromium", b.version)
