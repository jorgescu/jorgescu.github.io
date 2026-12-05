import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  mkdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
import runs from "../lab/evidence/runs.js";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
let proc, url;
const scratch = mkdtempSync(join(tmpdir(), "ids-")),
  logs = [];
mkdirSync("reports", { recursive: true });
async function start(script) {
  proc?.kill();
  proc = spawn(process.execPath, [resolve(script)], {
    cwd: scratch,
    env: { ...process.env, PORT: "0" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const [line] = await once(proc.stdout, "data", {
    signal: AbortSignal.timeout(15000),
  });
  url = line.toString().trim().split(" ").at(-1);
}
try {
  await start("scripts/serve.js");
  for (const f of ["/api/notes", "/.notes/notes.json", "/dev/entry.jsx"])
    assert.equal((await fetch(url + f)).status, 404);
  for (const width of [320, 390, 820, 1440]) {
    const p = await browser.newPage({
      viewport: { width, height: 960 },
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
    });
    const errors = [];
    p.on("pageerror", (err) => errors.push(err.message));
    await p.goto(url);
    const id = (n) => p.locator("#" + n),
      tab = async (k) => p.locator("[data-page=" + k + "]").click();
    await p.evaluate(() => document.fonts.ready);
    await expect(id("version")).toHaveText("1.0.0");
    await p.screenshot({
      path: "reports/view-" + width + ".png",
      fullPage: true,
    });
    await p.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
    for (const name of ["tokens", "anatomy", "audit", "diff"]) {
      await tab(name);
      const results = await p.evaluate(async () => {
        const r = await window.axe.run({
          runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        });
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          flags: r.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
          review: r.incomplete.map((x) => x.id),
        };
      });
      console.log(width, name, results);
      logs.push({ width, name, ...results });
      assert(!results.overflow);
      assert.deepEqual(results.flags, []);
    }
    for (const img of await p.locator("#report img").all()) {
      await img.scrollIntoViewIfNeeded();
      await expect
        .poll(() => img.evaluate((n) => n.naturalWidth))
        .toBeGreaterThan(0);
    }
    assert.equal(await p.locator("#report img").count(), runs.length * 3);
    await tab("tokens");
    await id("origin").focus();
    await p.keyboard.press("Enter");
    await expect(id("info")).toBeVisible();
    await p.keyboard.press("Escape");
    await expect(id("origin")).toBeFocused();
    if (width <= 1050) await id("toggle").click();
    await id("search").fill("raspberry");
    await p.locator(".idx").click();
    const capture = () =>
      id("candidate").screenshot({ animations: "disabled" });
    const untouched = await capture();
    await id("val").fill("#00FFFF");
    await id("val").press("Enter");
    const cursor = (k) => p.locator("#" + k + " .cursor").first();
    await expect(cursor("original")).toHaveCSS(
      "background-color",
      "rgb(200, 17, 92)",
    );
    await expect(cursor("candidate")).toHaveCSS(
      "background-color",
      "rgb(0, 255, 255)",
    );
    assert(!untouched.equals(await capture()), "Override had no raster effect");
    await id("reset").click();
    assert(
      untouched.equals(await capture()),
      "Reset did not restore specimen pixels",
    );
    await id("val").fill("#00FFFF");
    await id("val").press("Enter");
    await p.locator("#outputs .node").first().click();
    await id("val").fill("{timeline.cursor}");
    await id("val").press("Enter");
    await expect(id("format")).toContainText("Cycle");
    await id("remove").click();
    await expect(id("format")).toContainText("Removed");
    await id("restore").click();
    await expect(id("format")).not.toContainText("Removed");

    const downloaded = p.waitForEvent("download");
    await id("export").click();
    assert.equal(
      JSON.parse(readFileSync(await (await downloaded).path())).edits[
        "p.raspberry"
      ],
      "#00FFFF",
    );
    await id("reset").click();

    await id("scenario").selectOption("Smaller type");
    await expect(id("candidate")).toHaveCSS("font-size", "12px");
    await tab("anatomy");
    await p.locator("#candidate .now").click();
    await expect(id("part")).toHaveValue("Evidence");
    await tab("audit");
    await expect(id("checks")).toContainText("requested");
    await expect(p.locator("#candidate .verdict")).toHaveCSS(
      "transition-duration",
      "0s",
    );
    await id("vision").selectOption("Deutan");
    await expect(cursor("candidate")).not.toHaveCSS(
      "background-color",
      "rgb(200, 17, 92)",
    );
    await id("gray").check();
    await id("bg").selectOption("accent.brand");
    await expect(id("ratio")).toContainText("1.000:1");
    await id("reset").click();
    await id("policy").selectOption("EDF");
    await expect(p.locator("#candidate .verdict")).toContainText("0 missed");
    await id("rewind").click();
    await id("time").focus();
    await p.keyboard.press("ArrowRight");
    await expect(id("tick")).toHaveText("1 tick");
    await id("play").click();
    await expect(id("time")).not.toHaveValue("1");
    await id("play").click();
    assert.deepEqual(errors, []);
    await p.close();
  }
  writeFileSync(
    "reports/audit.json",
    JSON.stringify({ engine: browser.version(), logs }, null, 2),
  );
  await start("dev/server.js");
  const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  await p.goto(url);
  await p.getByTitle("Scootch. Drag to move").click();
  await p.locator("h1").click();
  const box = p.getByRole("textbox", { name: "Add a note" });
  await box.fill("Check title alignment");
  const post = p.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/api/notes"),
  );
  await box.press("Enter");
  assert.equal((await post).status(), 200);
  const notes = () =>
    JSON.parse(readFileSync(join(scratch, ".notes", "notes.json")));
  const note = notes()[0];
  assert.equal(note.status, "open");
  assert.match(await p.locator(note.path).innerText(), /Design Lab/);
  await start("dev/server.js");
  assert.equal((await fetch(url + "/api/notes")).status, 200);
  assert.equal(notes()[0].id, note.id);
  const res = await fetch(url + "/api/notes", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: note.id,
      status: "resolved",
      reply: "Selection checked in browser",
    }),
  });
  assert.equal(res.status, 200);
  assert.equal(notes()[0].status, "resolved");
  assert.equal((await fetch(url + "/.notes/notes.json")).status, 404);
  console.log(
    "Scootch note created, persisted and resolved in temporary store.",
  );
} finally {
  proc?.kill();
  await browser.close();
  rmSync(scratch, { recursive: true, force: true });
}
