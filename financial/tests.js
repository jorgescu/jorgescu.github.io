const assert = require("node:assert/strict");
const { simulate, models, geometry, reconcile } = require("./web/math.js");
const d = JSON.parse(
  require("node:fs").readFileSync(process.argv[2] + "/results.json", "utf8"),
);
for (const r of [
  ...Object.values(d.E10),
  ...d.E07.flatMap((f) => [f.selected, f.benchmark]),
])
  reconcile(r);
const bad = structuredClone(d.E10.sma);
bad.rows[10].cash++;
assert.throws(() => reconcile(bad));
for (const model of Object.keys(models)) {
  const o = {
    seed: 35,
    n: 128,
    H: 52,
    vol: 0.25,
    drift: 0.05,
    rho: 0.4,
    lambda: 4,
    severity: 0.3,
    model,
  };
  const a = simulate(o);
  assert.deepEqual(a, simulate(o));
  assert.notDeepEqual(a.paths, simulate({ ...o, seed: 36 }).paths);
  for (const [j, s] of a.stats.entries()) {
    assert.ok(s.es + 1e-9 >= s.v);
    assert.ok(a.bands.every((b, i) => !i || b[j] >= a.bands[i - 1][j]));
  }
  assert.throws(() => simulate({ ...o, n: 1e8 }));
}
for (const rho of [-1, -0.2, 0, 0.6, 0.999, 1]) {
  for (const cap of [0.5, 0.7, 1]) {
    const g = geometry([0.08, 0.1], [0.04, 0.06], rho, cap, 0.25);
    assert.ok(g.min.w >= g.lo && g.min.w <= g.hi);
    for (let i = 0; i <= 200; i++)
      assert.ok(
        g.min.risk <= g.point(g.lo + ((g.hi - g.lo) * i) / 200).risk + 1e-8,
      );
    assert.ok(Math.abs(g.parity.w * 0.08 - (1 - g.parity.w) * 0.1) < 1e-12);
  }
}
console.log(
  "17 accounts, tamper control, 8 seeded models, 18 constrained frontiers checked.",
);
const { sensitivity } = require("./web/math.js");
for (const [k, w] of [
  ["mom", 8],
  ["hold", 0],
]) {
  const ref = d.E10[k],
    x = sensitivity(ref.rows, w, 2, 3);
  x.rows.forEach((r, i) => assert.ok(Math.abs(r.nav - ref.rows[i].nav) < 1e-7));
}
for (const vol of [1, 8, 20]) sensitivity(d.E10.hold.rows, 4, 20, 20, vol);
assert.throws(() => sensitivity(d.E07[4].selected.rows, 8, 2, 3));
