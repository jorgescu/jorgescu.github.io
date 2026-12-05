import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  age,
  fresh,
  govern,
  status,
  defaults,
  scenarios,
  usage,
  tariff,
  search,
  capacity,
  relations,
  topology,
  closure,
} from "../engine.mjs";
import {
  parse,
  canonical,
  diff,
  digest,
  verifySource,
  planChanges,
} from "../catalog.mjs";
import { Recorder, Budget, filterRuns } from "../observe.mjs";
import { simulate, faults, policies } from "../resilience.mjs";

const data = (file) =>
  JSON.parse(
    readFileSync(new URL("../data/" + file + ".json", import.meta.url)),
  );
const plans = data("plans"),
  p = Object.fromEntries(plans.map((s) => [s.id, s]));
const now = Date.parse(plans[0].verified),
  find = (overrides = {}, services = p, clock = now) =>
    search({ ...defaults, ...overrides }, services, clock);
const kv = find()[1].ids;
test("real pinned snapshots: totals, changes and references", () => {
  const pins = data("pins"),
    cat = data("catalog");
  for (let [i, c] of cat.entries()) {
    assert.equal(c.blob, pins[i].blob);
    assert.match(c.sha, /^[a-f0-9]{40}$/);
    assert.match(c.sha256, /^[a-f0-9]{64}$/);
    assert.equal(
      Object.values(c.counts).reduce((a, b) => a + b, 0),
      c.total,
    );
    for (let r of c.rows)
      assert.ok(c.counts[r.category] && r.line > 0 && !r.raw);
  }
  assert.equal(cat[1].total, 1418);
  assert.equal(cat[1].duplicateGroups, 11);
  assert.deepEqual(cat[1].changes, {
    added: ["fasthook.io"],
    removed: [],
    changed: [],
  });
  assert.equal(Object.keys(p).length, plans.length);
  for (let s of plans) {
    if (s.listing) assert.ok(cat.at(-1).rows.some((r) => r.id === s.listing));
    for (const u of s.refs) assert.equal(new URL(u).protocol, "https:");
    for (const k of s.alternatives || []) assert.ok(p[k]);
    for (const limit of Object.values(s.quotas || {}))
      assert.ok(Number.isFinite(limit) && limit >= 0);
  }
});
test("inventory provenance and safe structure", () => {
  const all = data("inventory");
  assert(all.length >= 13);
  for (const r of all) {
    assert.match(r.sha, /^[0-9a-f]{40}$/);
    assert.equal(r.cost, null);
    assert(Number.isFinite(Date.parse(r.observed)));
    for (const d of r.dependencies) assert.ok(r.manifests[d.source]);
    for (const v of r.runs) assert(Number.isInteger(v.id));
  }
});
// All rows, dates and events below are synthetic test vectors unless loaded above.
test("parse nesting, reject non-http links, track duplicate membership", () => {
  const s =
    "# contents\n * [T](#x)\n## Major Cloud Providers\n  * [A](https://www.example.org)\n    * [B](https://b.example.org)\n## Tools\n * [B](http://b.example.org/?r=t)\n * [bad](javascript:bad)";
  const a = parse(s);
  assert.equal(a.rows[1].provider, "example.org");
  assert.deepEqual(a.duplicates[0][1], [5, 7]);
  assert.deepEqual(a.skipped, [8]);
  assert.equal(canonical(a.rows[1], "rev").card, null);
  assert.deepEqual(
    diff(a.rows, parse(s.replace("Tools", "Tech")).rows).changed,
    ["b.example.org"],
  );
});
test("field diffs never backdate terms", () => {
  assert.deepEqual(
    planChanges([{ id: "a" }], [{ id: "a", card: true }]).fields,
    [["a", ["card"]]],
  );
  assert.equal(find({}, p, now - 1).filter((z) => z.within).length, 0);
});
test("digest mismatch and empty sources rejected", async () => {
  await assert.rejects(verifySource(new Uint8Array([1]), { sha256: "wrong" }));
  const empty = new Uint8Array();
  await assert.rejects(verifySource(empty, { sha256: await digest(empty) }));
});
test("unknown is distinct from stale or failed", () => {
  assert.ok(!fresh("invalid"));
  assert(age("2100-01-01", now) < 0);
  let run = { head_sha: "x", conclusion: "success" },
    d = plans[0].verified;
  assert.equal(status(run, "a", d, now), "UNKNOWN");
  assert.equal(status(null, "x", d, now), "UNKNOWN");
  assert.equal(status(run, "x", d, now + 8 * 86400000), "STALE");
  assert.equal(
    status({ ...run, conclusion: "failure" }, "x", d, now),
    "DEGRADED",
  );
});
test("stock, periods and unit mismatches", () => {
  const q = { unit: "rows", window: "day", n: 100 };
  for (const z of [{ unit: "keys" }, { window: "month" }, { n: NaN }])
    assert.equal(usage({ ...q, ...z }, q), null);
  assert.equal(usage({ ...q, n: 200 }, q).hours, 12);
  assert.equal(
    usage({ ...q, window: "stock" }, { ...q, window: "stock" }).hours,
    null,
  );
});
test("piecewise fees, decimal values and budget equality", () => {
  assert.equal(tariff(30, 10, 0.25, 1), 22.5);
  const o = { transfer: 100, rate: 0.25, second: 1, budget: 22.5 };
  assert.equal(find(o)[0].total, 22.5);
  assert.equal(find({ ...o, budget: 22.49 })[0].total, null);
});
test("maximum integer capacity and exact boundaries", () => {
  assert.equal(capacity(defaults, kv, p, now), 1000);
  assert.ok(find()[1].within);
  assert.ok(!find({ users: 1001 })[1].within);
  assert.ok(find({ users: 10000 })[0].within);
  assert.ok(!find({ users: 10001 })[0].within);
  assert.ok(find({ storage: 500 })[0].within);
  assert.ok(!find({ storage: 501 })[0].within);
  assert.ok(find({ scenario: "agent", neurons: 1 })[0].within);
  assert.ok(!find({ scenario: "agent", neurons: 1.1 })[0].within);
});
test("sampling, retirement, caching and inactivity", () => {
  const z = find({ log: 1, sample: 100, days: 2, cache: 50 })[0];
  const n = (k) => z.limits.find((v) => v.name === k).n;
  assert.equal(n("Writes"), 21000);
  assert.equal(n("Reads"), 10000);
  assert.equal(n("Retained data"), 120);
  assert.ok(!find({ quota: 0 }).some((a) => a.within));
  assert.match(p.supabase.inactivity, /inactive/);
});
test("infeasible, uncertain and invalid cases", () => {
  for (const req of [
    { strict: "SLA" },
    { outage: "Cloudflare" },
    { peak: 20 },
    { scenario: "event" },
  ])
    assert.ok(find(req).every((z) => !z.within));
  for (const req of [
    { cache: 101 },
    { users: 2.5 },
    { reads: NaN },
    { users: -1 },
  ])
    assert.throws(() => find(req));
  assert(!find({}, p, now + 31 * 86400000).some((a) => a.within));
  for (const freeTierType of [
    null,
    "Trial",
    "Promotional credit",
    "OSS only",
    "Paid",
  ]) {
    assert(
      !find({}, { ...p, worker: { ...p.worker, freeTierType } }).some(
        (a) => a.within,
      ),
    );
  }
  assert(!find({}, { ...p, worker: null }).some((a) => a.within));
  assert(!find({}, { ...p, d1: { ...p.d1, quotas: {} } })[0].within);
});
test("Pareto tie and trade-off", () => {
  assert.deepEqual(
    find().map((r) => r.pareto),
    [true, false, true, false],
  );
  assert.ok(!find({ outage: "d1" })[0].pareto);
});
test("graph closure, typed evidence and cycle detection", () => {
  assert.throws(() =>
    closure("a", [
      ["a", "b"],
      ["b", "a"],
    ]),
  );
  for (const scenario of Object.keys(scenarios))
    for (const r of find({ scenario })) {
      assert.deepEqual(
        closure("application", topology(r.ids)).sort(),
        [...r.ids].sort(),
      );
    }
  for (const s of plans)
    for (let e of relations(s, plans))
      assert(e[3] && e[4] && (!e[5] || p[e[5]]));
});
test("deny by default and stop on rate limit", () => {
  for (const name of ["billing", "provision", "unknown"])
    assert.equal(govern(name, 100), "DENY");
  const b = new Budget(2);
  b.take();
  b.receive({ status: 403, headers: new Headers() }, true);
  assert.throws(() => b.take(true));
  b.take();
  assert.throws(() => b.take());
});
test("CI adapter rejects PR evidence and redacts bodies", () => {
  assert.throws(() => filterRuns(null));
  let r = {
    id: 1,
    head_branch: "main",
    head_sha: "f".repeat(40),
    path: ".github/workflows/ci.yml",
    event: "push",
    message: "PRIVATE",
  };
  const result = filterRuns([r, { ...r, event: "pull_request" }]);
  assert.equal(result.length, 1);
  assert(!JSON.stringify(result).includes("PRIVATE"));
});
test("OTLP hierarchy, inherited sampling and error redaction", async () => {
  const t = new Recorder();
  const run = () =>
    t.run("probe", (s) =>
      t.run(
        "http.read",
        () => {
          throw Error("PRIVATE");
        },
        s,
      ),
    );
  await assert.rejects(run());
  const [child, parent] = t.batch().resourceSpans[0].scopeSpans[0].spans;
  assert.equal(child.traceId, parent.traceId);
  assert.equal(child.parentSpanId, parent.spanId);
  assert.match(child.spanId, /^[0-9a-f]{16}$/);
  assert.equal(parent.status.code, 2);
  assert(BigInt(child.endTimeUnixNano) >= BigInt(child.startTimeUnixNano));
  assert(!JSON.stringify(t.batch()).includes("PRIVATE"));
  t.sample = 0;
  await assert.rejects(run());
  assert.equal(t.spans.length, 2);
});
test("deterministic simulations conserve calls and bound retries", () => {
  for (let f of Object.keys(faults))
    for (let opts of [
      {},
      Object.fromEntries(Object.keys(policies).map((k) => [k, true])),
    ]) {
      let z = simulate(f, opts, 13);
      assert.deepEqual(z, simulate(f, opts, 13));
      assert.equal(z.success + z.degraded + z.failed, 48);
      assert(z.attempts <= 192 && z.peak <= 5);
      assert(z.events.every((e, i) => !i || e.t >= z.events[i - 1].t));
    }
});
test("post-commit retry duplicates disappear with idempotency", () => {
  assert(simulate("timeout").duplicates > 0);
  assert.equal(simulate("timeout", { idempotent: true }).duplicates, 0);
});

test("denied paid scenario matches the published 15M Workers example", async () => {
  const { paidExposure } = await import("../engine.mjs");
  const r = find({ scenario: "api", users: 50000, cpu: 7 })[0],
    b = paidExposure(r, p, now);
  assert.equal(b.subtotal, 8);
  assert.equal(b.policy, "DENY");
  assert(!r.within);
  assert.equal(paidExposure(r, p, now + 31 * 86400000), null);
  assert.equal(paidExposure(r, { ...p, worker: {} }, now), null);
});
test("paid daily neuron excess and monthly KV / D1 pools stay separate", async () => {
  const { paidExposure: price } = await import("../engine.mjs");
  const z = find({ scenario: "agent", neurons: 2, writes: 10, storage: 2000 });
  assert.equal(price(z[0], p, now).subtotal, 8.3);
  assert.equal(price(z[1], p, now).subtotal, 18.8);
});
