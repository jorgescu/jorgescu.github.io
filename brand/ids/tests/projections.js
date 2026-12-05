// Optional. Pass the root of a staged portfolio as an absolute path.
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import assert from "node:assert/strict";
import catalog from "../generated/catalog.js";
import { readFileSync } from "node:fs";
const root = process.argv[2],
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  const p = await browser.newPage();
  for (const [route, adapter] of [
    ["instruments/field-lab", "science"],
    ["instruments/paper-lab", "science"],
    ["work/geometry-lab", "spatial"],
  ]) {
    const f = join(root, route, "index.html");
    // Extract the source styles without running any kernels or changing production files.
    const page = readFileSync(f, "utf8");
    const styles =
      adapter === "science"
        ? Array.from(
            page.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g),
            (m) => m[1],
          ).join("\n")
        : readFileSync(join(root, route, "lab.css"), "utf8");
    await p.setContent("<main>Palette test</main>");
    await p.addStyleTag({ content: styles });
    const sample = () =>
      p.evaluate(
        (props) =>
          props.map((k) =>
            getComputedStyle(document.documentElement)
              .getPropertyValue(k)
              .trim()
              .toLowerCase(),
          ),
        Object.keys(catalog.mappings[adapter]),
      );
    const original = await sample();
    assert(original.every(Boolean));
    await p.addStyleTag({ path: "generated/" + adapter + ".css" });
    assert.deepEqual(await sample(), original);
    console.log(route, original.length, "mapped computed colors match");
  }
} finally {
  await browser.close();
}
