import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { k } from "../scripts/local.mjs";
import { kernel } from "../web/forma.mjs";
import { defaults, modes, validate } from "../web/model.mjs";
import { agent, example } from "../web/agent.mjs";
import { compute, diff, detail, decision } from "../web/compute.mjs";
import { mesh } from "../web/mesh.mjs";
const file = (n) => JSON.parse(readFileSync(n));
const near = (a, b, t = 1e-7) => assert.ok(Math.abs(a - b) < t, [a, b]);
test("reject bad data and binary before evaluation", async () => {
  for (const bad of [
    { x: "12" },
    { w: NaN },
    { t: 1 },
    { turn: 0.1 },
    { name: "eval" },
    { kind: "toString" },
  ])
    assert.throws(() => validate({ ...defaults(), ...bad }));
  await assert.rejects(kernel(new Uint8Array()));
});
test("rigid transform invariants on 30 sizes and quarter-turns", () => {
  for (let i = 1; i <= 30; i++)
    k.session((s) => {
      s.eval("a=box(" + i + ",4,6)");
      const obj = s.export("a");
      s.eval("b=a | move(0,0,0)");
      assert.equal(s.export("b"), obj);
      s.eval("b=a | move(4,0,0) | move(-3,2,0) | rot(0,0,90)");
      const stats = mesh(s.export("b")).stats;
      near(stats.volume, i * 24);
      near(stats.size[0], 4);
      near(stats.size[1], i);
      near(stats.bounds[1][1], 1 + i / 2);
    });
});
test("independent CSG volumes, failed eval and native rollback", () =>
  k.session((s) => {
    s.eval("a=box(6,6,6)");
    const base = s.export("a");
    s.tx("checkpoint", "initial");
    for (const [op, v] of [
      ["cut", 208],
      ["intersect", 8],
      ["add", 224],
    ]) {
      s.eval("b=a | " + op + "(box(4,2,2,at=(3,0,0)))");
      near(mesh(s.export("b")).stats.volume, v);
    }
    assert.throws(() => s.eval("missing = unknown_kernel(8)"));
    s.eval("a = box(9,9,9)");
    s.tx("rollback", "initial");
    assert.equal(s.export("a"), base);
  }));
test("all templates serialize and replay, check topology and section", async () => {
  for (const type of Object.keys(modes)) {
    const a = await compute(k, defaults(type));
    assert.equal(a.status, type === "boundary" ? "Inconclusive" : "Valid");
    assert.equal(
      (await compute(k, JSON.parse(JSON.stringify(a.p)))).hash,
      a.hash,
    );
    a.parts.forEach((p) => assert.equal(p.topology, "Valid"));
  }
  const a = await compute(k, defaults("field"));
  assert.equal(a.hash, file("evidence/domain.json").state);
  const d = detail(k, a.parts[0], 0);
  assert.match(d.reply, /area=3136/);
  assert.equal(d.lines.length, 4);
  assert.ok(detail(k, a.parts[0], 2).ambiguous);
  assert.match(detail(k, a.parts[0], 0, "svg"), /<svg/);
});
test("nonmanifold and collapsed faces are observable", () => {
  const a = mesh("v 0 0 0\nv 1 1 1\nv 2 2 2\nf 1 2 3");
  assert.equal(a.stats.badEdges, 3);
  assert.equal(a.stats.degenerate, 1);
  assert.throws(() => mesh("v NaN 0 0\nf 1 2 3"));
});
test("counterfactual narrowing and recovery", async () => {
  const a = await compute(k, defaults()),
    b = await compute(k, { ...a.p, w: 51 });
  assert.equal(b.status, "Invalid");
  assert.equal(diff(a, b).introduced.length, 2);
  assert.equal(diff(b, a).resolved.length, 2);
  assert.equal(b.checks[0].measured, 1.5);
  assert.equal(diff(a, b).affected.length, 3);
});
test("recompute Runout inputs, refuse near-boundary false success", async () => {
  for (const row of file("web/runout.json").results) {
    const a = await compute(k, { ...defaults("boundary"), w: row.w });
    assert.equal(a.hash, row.state);
    assert.equal(row.decision, a.status);
  }
  assert.equal(
    (await compute(k, { ...defaults("boundary"), eps: 1e-6 })).status,
    "Numerical failure",
  );
  assert.equal(decision(5, 5, 2, 0.001, "unexpected"), "Numerical failure");
});
test("agent rejection, restoration and verified revision", async () => {
  const { ledger } = await agent(k);
  assert.deepEqual(ledger, file("evidence/ledger.json"));
  assert.equal(ledger[2].after, ledger[2].before);
  assert.equal(ledger[2].reason, "Invalid");
  assert.equal(ledger[3].event, "transaction.committed");
});
test("permissions, invalid values, budget and injected exception", async () => {
  const calls = [
    example[0],
    { ...example[2], args: { w: 55 } },
    { ...example[2], args: { x: 30 } },
    example[3],
    ...Array(6).fill(example[4]),
  ];
  const { ledger, accepted } = await agent(k, calls, async (k, p) => {
    if (p.x) throw Error("kernel failed");
    return compute(k, p);
  });
  assert.match(ledger[1].reason, /permission/);
  assert.match(ledger[2].reason, /Invalid/);
  assert.equal(ledger[3].reason, "kernel failed");
  assert.equal(ledger[8].reason, "budget");
  assert.ok(ledger.every((row) => row.after === accepted.hash));
});
