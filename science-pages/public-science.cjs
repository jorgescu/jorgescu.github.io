const { chromium } = require("../brand/ids/node_modules/playwright");
const crypto = require("node:crypto");
const path = require("node:path");
const assert = require("node:assert");
const pins = require("./inspectable-science/pins.json");
const base = "https://jorgescu.github.io/";
const prefix = "instruments/inspectable-science/";
const routes = {
  lab: "Research Lab",
  atlas: "ML Frontier Atlas",
  engine: "Discovery Engine",
};
const sleep = (t) => new Promise((ok) => setTimeout(ok, t));
const online = process.env.GITHUB_REF_NAME === "main";
async function read(url) {
  const res = await fetch(base + url + "?v=" + Date.now(), {
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(res.status, 200, url);
  return Buffer.from(await res.arrayBuffer());
}
async function checkSite() {
  for (let tries = 0; tries < 32; tries++) {
    try {
      for (const [name, digest] of Object.entries(pins.assets)) {
        const got = crypto
          .createHash("sha256")
          .update(await read(prefix + name))
          .digest("hex");
        assert.equal(got, digest, name);
      }
      for (const entry of ["", "work/", "labs/", "releases/"]) {
        const page = String(await read(entry));
        for (const route of Object.keys(routes))
          assert(page.includes("/" + prefix + "#" + route));
        if (!entry) {
          assert(page.includes("The Machinery of Permission"));
          assert(
            page.indexOf("featured-essay-title") <
              page.indexOf('class="science-index"'),
          );
        }
      }
      for (const entry of [
        "instruments/field-lab/",
        "instruments/paper-lab/",
        "infrastructure/lab/",
        "work/geometry-lab/",
        "writing/the-machinery-of-permission/",
      ])
        await read(entry);
      console.log(
        "Anonymous HTTP 200, SHA-256 assets and portfolio links verified",
      );
      return;
    } catch (e) {
      if (tries === 31) throw e;
      console.log(e.message.slice(0, 140));
      await sleep(9000);
    }
  }
}
(async () => {
  if (online) await checkSite();
  const entry = online
    ? base + prefix + "?v=" + Date.now()
    : require("node:url").pathToFileURL(
        path.join(__dirname, "inspectable-science/index.html"),
      ).href;
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    const p = await br.newPage({ reducedMotion: "reduce" });
    for (const width of [320, 390, 820, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      for (const [route, title] of Object.entries(routes)) {
        await p.goto(entry + "#" + route);
        await p.getByRole("heading", { level: 1, name: title }).waitFor();
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          title + " width " + width,
        );
        if (!(await p.evaluate(() => !!window.axe)))
          await p.addScriptTag({
            path: require.resolve("../brand/ids/node_modules/axe-core/axe.min.js"),
          });
        const audit = await p.evaluate(
          async () =>
            await axe.run(document, {
              runOnly: {
                type: "tag",
                values: ["wcag2a", "wcag2aa", "wcag21aa"],
              },
            }),
        );
        console.log(
          title,
          width,
          "axe findings",
          audit.violations.map((x) => [x.id, x.nodes[0].target]),
          "incomplete",
          audit.incomplete.map((x) => x.id),
        );
        assert.equal(audit.violations.length, 0);
      }
    }
    await p.goto(entry + "#lab/heat");
    const dl = p.waitForEvent("download");
    await p.getByRole("button", { name: "Download verified ZIP" }).click();
    assert((await dl).suggestedFilename().endsWith(".zip"));
    console.log(
      "Three instruments and verified download passed on " + br.version(),
    );
  } finally {
    await br.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
