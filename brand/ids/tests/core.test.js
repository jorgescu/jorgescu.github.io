import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync as read } from "node:fs";
import {
  compile,
  resolve,
  contrast,
  graph,
  reachable,
  checkPairs,
  layers,
} from "../core.js";
import { current, consumers } from "../components/viewer.js";
import config from "../generated/catalog.js";
import files from "../scripts/public.json" with { type: "json" };
const { tokens, decisions, trace, mappings } = config;
const base = resolve(tokens);
test("exact brand, overrides propagate transitively without mutating either branch", () => {
  const edit = resolve(tokens, { "p.raspberry": "#111222" });
  assert.equal(edit.values["timeline.cursor"], "#111222");
  assert.equal(resolve(tokens).values["timeline.cursor"], "#C8115C");
  const reached = reachable(graph(tokens, {}, consumers(), mappings), [
    "p.raspberry",
  ]);
  for (const key of ["Timeline", "Evidence", "Portfolio", "Design Lab"])
    assert(reached.includes(key));
  assert(!reached.includes("Chronos Lab"));
});
test("cycles, removal, unknown aliases, wrong type, unsafe literals and prototype keys", () => {
  for (const [k, v, error] of [
    ["accent.brand", "{timeline.cursor}", "Cycle"],
    ["accent.brand", null, "Removed"],
    ["accent.brand", "{p.zz}", "Unknown"],
    ["accent.brand", "{p.rule}", "Type"],
    ["accent.brand", "url(https://example.org)", "Invalid"],
    ["p.fast", "900ms", "Invalid"],
    ["accent.brand", "{constructor}", "Unknown"],
    ["accent.brand", "{timeline.second}", "Upward"],
  ]) {
    const r = resolve(tokens, { [k]: v });
    assert.match(r.issues[0], new RegExp(error));
    assert(!r.values[k]);
    assert(r.values["text.primary"]);
  }
});
test("reject duplicate keys across layers and missing justification", () => {
  const groups = Object.fromEntries(
    layers.map((n) => [n, JSON.parse(read("tokens/" + n + ".json"))]),
  );
  assert.throws(() => compile(groups, {}));
  groups.semantic["p.black"] = groups.primitives["p.black"];
  assert.throws(() => compile(groups, decisions));
});
test("WCAG extrema, actual default pairs and deliberate failure", () => {
  assert.equal(contrast("#FFFFFF", "#000000"), 21);
  assert.equal(contrast("#111111", "#111111"), 1);
  assert(checkPairs(base.values).every((x) => x.pass));
  assert(
    checkPairs(
      resolve(tokens, { "schedule.a": "{timeline.track}" }).values,
    ).some((x) => !x.pass),
  );
});
test("archive consistency, half-open segments, idle and deadlines", () => {
  for (const data of [trace.RM, trace.EDF]) {
    let count = 0;
    for (let t = 0; t < trace.horizon; t++) {
      const hits = data.segments.filter((s) => t >= s.start && t < s.end);
      assert(hits.length < 2);
      count += hits.length;
    }
    assert.equal(count, data.busy);
  }
  assert.equal(current(trace.RM, 2).id, "B");
  assert(!current(trace.RM, 34));
  assert.equal(trace.EDF.misses, 0);
});
test("production boundaries and pinned version", () => {
  assert.equal(config.version, JSON.parse(read("package-lock.json")).version);
  for (const f of files) {
    assert(!/notes|dev\/|node_modules|\.\./.test(f));
    if (!f.endsWith(".png"))
      assert(
        !/scootch\/|\/api\/notes|\.notes\/|react-dom/.test(read(f, "utf8")),
      );
  }
});

import runs from "../lab/evidence/runs.js";
import { createHash } from "node:crypto";
import { exchange } from "../scripts/dtcg.js";
import { model } from "../lab/vision.js";
test("stored captures agree with their declared digests", () => {
  for (const row of runs) {
    for (const [i, key] of ["Baseline", "Candidate", "Difference"].entries()) {
      const file = "lab/evidence/" + row.id + key + ".png";
      assert(files.includes(file));
      assert.equal(
        createHash("sha256").update(read(file)).digest("hex"),
        row.hashes[i],
      );
    }
  }
});
test("nested exchange preserves references, units and opaque sRGB", () => {
  const d = exchange(tokens);
  assert.equal(d.accent.brand.$value, "{p.raspberry}");
  assert.equal(d.p.rule.$type, "dimension");
  assert.equal(d.p.raspberry.$value.components[0], 200 / 255);
  assert.equal(model("#FFFFFF", "Deutan"), "#ffffff");
  assert.equal(model("#000000", "Protan"), "#000000");
});
