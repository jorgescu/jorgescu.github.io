import { govern } from "./engine.mjs";
const hex = (n) =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
const stamp = () =>
  String(
    BigInt(Math.round((performance.timeOrigin + performance.now()) * 1000)) *
      1000n,
  );
// Construct telemetry by allowlist. No arguments, URLs, headers, messages or bodies.
export class Recorder {
  spans = [];
  sample = 1;
  async run(name, fn, parent) {
    if (
      !["evidence", "integrity", "catalog", "http.read", "probe"].includes(name)
    )
      throw Error("Invalid span");
    const traced = parent ? parent.traced : Math.random() < this.sample;
    const s = {
      name,
      traceId: parent?.traceId || hex(16),
      spanId: hex(8),
      kind: name === "http.read" ? 3 : 1,
      startTimeUnixNano: stamp(),
      ...(parent ? { parentSpanId: parent.spanId } : {}),
      status: { code: 1 },
    };
    try {
      return await fn({ ...s, traced });
    } catch (e) {
      s.status.code = 2;
      throw e;
    } finally {
      if (traced) {
        s.endTimeUnixNano = stamp();
        this.spans.push(s);
        if (this.spans.length > 128) this.spans.shift();
      }
    }
  }
  batch() {
    return {
      resourceSpans: [
        {
          resource: {
            attributes: [
              {
                key: "service.name",
                value: { stringValue: "inspectable-infrastructure" },
              },
            ],
          },
          scopeSpans: [
            {
              scope: { name: "manual-probe", version: "1" },
              spans: [...this.spans],
            },
          ],
        },
      ],
    };
  }
}
export class Budget {
  constructor(max = 24) {
    this.left = max;
    this.remote = null;
  }
  take(isGit = false) {
    if (
      govern("read-public", this.left) !== "ALLOW" ||
      (isGit && this.remote === 0)
    )
      throw Error("Request budget closed · snapshot only");
    this.left--;
  }
  receive(res, isGit) {
    if (isGit) {
      const n = res.headers.get("x-ratelimit-remaining");
      if (n !== null && /^\d+$/.test(n)) this.remote = Number(n);
      if ([429, 403].includes(res.status)) this.remote = 0;
    }
    if (res.status === 429) this.left = 0;
  }
}
export const budget = new Budget(),
  trace = new Recorder();
export async function read(url, parent, method = "GET") {
  const u = new URL(url, location.href),
    api = u.origin === "https://api.github.com";
  if (
    u.username ||
    u.password ||
    !(
      u.origin === location.origin ||
      (api && u.pathname.startsWith("/repos/jorgescu/")) ||
      (u.origin === "https://raw.githubusercontent.com" &&
        /^\/ripienaar\/free-for-dev\/[a-f0-9]{40}\/README.md$/.test(u.pathname))
    )
  )
    throw Error("Unapproved endpoint");
  budget.take(api);
  return trace.run(
    "http.read",
    async () => {
      const res = await fetch(u, {
        method,
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(15000),
      });
      budget.receive(res, api);
      if (!res.ok) {
        const e = Error("HTTP " + res.status);
        e.status = res.status;
        throw e;
      }
      return res;
    },
    parent,
  );
}
const sha = (x) => typeof x === "string" && /^[0-9a-f]{40}$/.test(x);
export function filterRuns(runs) {
  if (!Array.isArray(runs)) throw Error("Missing runs");
  return runs
    .filter(
      (x) =>
        Number.isSafeInteger(x.id) && x.id > 0 &&
        sha(x.head_sha) &&
        typeof x.path === "string" &&
        /^\.github\/workflows\/(pages|ci|checks|mechanical|geometry|security|release|benchmarks)\.yml$/.test(
          x.path,
        ) &&
        x.head_branch === "main" &&
        ["push", "workflow_dispatch", "schedule"].includes(x.event),
    )
    .map(({ head_sha, id, status, conclusion, path, updated_at }) => ({
      head_sha,
      id,
      conclusion:
        status === "completed" &&
        ["success", "failure", "timed_out", "skipped", "cancelled", "neutral",
          "action_required", "stale", "startup_failure"].includes(conclusion)
          ? conclusion
          : null,
      path,
      updated_at:
        typeof updated_at === "string" &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(updated_at) &&
        Number.isFinite(Date.parse(updated_at)) ? updated_at : null,
    }));
}
export async function observeMain(name, get) {
  if (!/^[\w.-]+$/.test(name) || name.startsWith(".")) throw Error("Invalid repository");
  const url = "https://api.github.com/repos/jorgescu/" + name;
  const head = (await get(url + "/branches/main")).commit.sha;
  if (!sha(head)) throw Error("No valid revision");
  const observed = new Date().toISOString();
  const runs = filterRuns(
    (await get(url + "/actions/runs?branch=main&head_sha=" + head + "&per_page=20")).workflow_runs,
  ).filter((run) => run.head_sha === head);
  return { sha: head, observed, runs };
}
export async function refresh(r, withDrift = true) {
  return trace.run("evidence", async (parent) => {
    const url = "https://api.github.com/repos/jorgescu/" + r.name;
    const get = async (href) => (await read(href, parent)).json();
    const obs = await observeMain(r.name, get);
    if (!withDrift) return obs;
    let drift = [];
    if (obs.sha !== r.sha) {
      const t = await get(url + "/git/trees/" + obs.sha + "?recursive=1");
      if (t.truncated || !Array.isArray(t.tree)) throw Error("Incomplete tree");
      const map = new Map(t.tree.map((x) => [x.path, x.sha]));
      drift = Object.entries(r.manifests)
        .filter(([p, v]) => map.get(p) !== v)
        .map(([p]) => p);
    }
    return { ...obs, drift };
  });
}

// Batch reads omit the optional tree comparison. Never clear a good observation
// or move its timestamp forward on failure.
export async function refreshLabs(labs, cache, quota = budget, fetchOne = refresh) {
  let updated = 0;
  for (const repo of labs) {
    if (quota.left < 2 || (quota.remote !== null && quota.remote < 2)) break;
    try {
      const obs = await fetchOne(repo, false);
      const previous = cache.get(repo);
      if (previous?.sha === obs.sha && previous.drift) obs.drift = previous.drift;
      cache.set(repo, obs);
      updated++;
    } catch {
      // Stop after a read failure. The UI reports partial coverage.
      break;
    }
  }
  return updated;
}
