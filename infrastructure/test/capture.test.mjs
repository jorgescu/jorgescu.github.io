import { test } from "node:test";
import assert from "node:assert/strict";
import { capture, labs } from "../tools/capture.mjs";
import { Budget, observeMain, refreshLabs } from "../observe.mjs";
import { status } from "../engine.mjs";

const sha = "a".repeat(40);
const run = {
  head_branch: "main", head_sha: sha, id: 101, event: "push",
  status: "completed", conclusion: "success", path: ".github/workflows/ci.yml",
  updated_at: "2026-02-01T10:12:34Z", body: "PRIVATE",
};
const branch = { commit: { sha, message: "PRIVATE" } };
const sample = async (rows) => observeMain("chronos-lab", async (url) =>
  url.endsWith("/branches/main") ? branch : { workflow_runs: rows });

test("capture reads nine public heads and records only selected workflow fields", async () => {
  const calls = [];
  const snapshot = await capture(async (url, opts) => {
    calls.push(url);
    assert.equal(opts.redirect, "error");
    assert.equal(opts.credentials, "omit");
    assert(!new Headers(opts.headers).has("authorization"));
    return Response.json(url.endsWith("/branches/main") ? branch : {
      workflow_runs: [run, { ...run, event: "pull_request" },
        { ...run, head_branch: "other" }, { ...run, path: "PRIVATE" }],
    });
  });
  assert.equal(labs.length, 9);
  assert.equal(new Set(calls).size, 18);
  assert.equal(calls.length, 18);
  assert(!JSON.stringify(snapshot).includes("PRIVATE"));
  for (const [i, name] of labs.entries()) {
    const obs = snapshot[name];
    assert.equal(calls[i * 2], "https://api.github.com/repos/jorgescu/" + name + "/branches/main");
    assert.equal(calls[i * 2 + 1], "https://api.github.com/repos/jorgescu/" + name + "/actions/runs?branch=main&head_sha=" + sha + "&per_page=20");
    assert.equal(obs.runs.length, 1);
    assert.equal(obs.runs[0].updated_at, run.updated_at);
    assert.equal(status(obs.runs[0], obs.sha, obs.observed), "OPERATIONAL");
    const now = Date.parse(obs.observed);
    assert.equal(status(obs.runs[0], obs.sha, obs.observed, now + 7 * 86400000 + 1), "STALE");
  }
});

test("a missing or pending check, a changed SHA and an expired run cannot turn green", async () => {
  const rows = [
    [{ ...run, conclusion: "failure" }, "DEGRADED"],
    [{ ...run, status: "in_progress" }, "UNKNOWN"],
    [{ ...run, conclusion: "cancelled" }, "UNKNOWN"],
    [{ ...run, conclusion: "PRIVATE", updated_at: "PRIVATE" }, "UNKNOWN"],
    [{ ...run, head_sha: "b".repeat(40) }, "UNKNOWN"],
    [{ ...run, event: "pull_request" }, "UNKNOWN"],
  ];
  for (const [row, expected] of rows) {
    const obs = await sample([row]);
    assert.equal(status(obs.runs[0], obs.sha, obs.observed), expected);
    assert(!JSON.stringify(obs).includes("PRIVATE"));
  }
  await assert.rejects(observeMain("../other", () => assert.fail()));
  await assert.rejects(observeMain("chronos-lab", async () => ({ commit: { sha: "bad" } })));
  await assert.rejects(sample(null));
});

test("unrelated commits and supply checks cannot obscure the current primary run", async () => {
  const unrelated = { ...run, head_sha: "b".repeat(40) };
  const security = { ...run, path: ".github/workflows/security.yml", id: 102 };
  const current = { ...run, conclusion: "failure" };
  const obs = await sample([unrelated, security, current]);
  const primary = obs.runs.find((r) => r.path === run.path);
  assert.deepEqual(obs.runs.map((r) => r.id), [102, 101]);
  assert.equal(status(primary, obs.sha, obs.observed), "DEGRADED");
  const other = await sample([security, unrelated]);
  assert.equal(status(other.runs.find((r) => r.path === run.path), sha, other.observed), "UNKNOWN");
});

test("preserve missing evidence and stop on denial or exhausted quota", async () => {
  for (const code of [403, 429, 200]) {
    let calls = 0;
    const snapshot = await capture(async () => {
      calls++;
      if (calls === 1) return Response.json(branch);
      return Response.json({ workflow_runs: [run] },
        { status: code, headers: code === 200 ? { "x-ratelimit-remaining": "0" } : {} });
    });
    assert.equal(calls, 2);
    assert.equal(Object.values(snapshot).filter(Boolean).length, code === 200 ? 1 : 0);
    assert.equal(snapshot[labs[1]], null);
  }
  const offline = await capture(async () => { throw Error("offline"); });
  assert.deepEqual(Object.values(offline), Array(9).fill(null));
});

test("manual batch preserves partial results and only keeps drift for the same SHA", async () => {
  const repos = labs.map((name) => ({ name }));
  const first = { sha, drift: ["file"] };
  const old = { ...first, sha: "b".repeat(40) };
  const cache = new Map([[repos[0], first], [repos[1], old], [repos[2], old]]);
  let calls = 0;
  const get = async (_, withDrift) => {
    calls++;
    assert.equal(withDrift, false);
    if (calls === 3) throw Error("blocked");
    return sample([run]);
  };
  assert.equal(await refreshLabs(repos, cache, new Budget(1), get), 0);
  assert.equal(calls, 0);
  assert.equal(await refreshLabs(repos, cache, new Budget(24), get), 2);
  assert.equal(calls, 3);
  assert.deepEqual(cache.get(repos[0]).drift, ["file"]);
  assert.equal(cache.get(repos[1]).drift, undefined);
  assert.equal(cache.get(repos[2]), old);
});
