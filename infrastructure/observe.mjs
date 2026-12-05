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
        Number.isSafeInteger(x.id) &&
        sha(x.head_sha) &&
        /^\.github\/workflows\/(pages|ci|checks|mechanical|geometry|security|release|benchmarks)\.yml$/.test(
          x.path,
        ) &&
        x.head_branch === "main" &&
        ["push", "workflow_dispatch", "schedule"].includes(x.event),
    )
    .map(({ head_sha, id, conclusion, path, updated_at }) => ({
      head_sha,
      id,
      conclusion,
      path,
      updated_at,
    }));
}
export async function refresh(r) {
  return trace.run("evidence", async (parent) => {
    const url = "https://api.github.com/repos/jorgescu/" + r.name;
    const get = async (path) => (await read(url + path, parent)).json();
    const head = (await get("/branches/main")).commit.sha;
    if (!sha(head)) throw Error("No valid revision");
    const runs = filterRuns(
      (await get("/actions/runs?branch=main&per_page=20")).workflow_runs,
    );
    let drift = [];
    if (head !== r.sha) {
      const t = await get("/git/trees/" + head + "?recursive=1");
      if (t.truncated || !Array.isArray(t.tree)) throw Error("Incomplete tree");
      const map = new Map(t.tree.map((x) => [x.path, x.sha]));
      drift = Object.entries(r.manifests)
        .filter(([p, v]) => map.get(p) !== v)
        .map(([p]) => p);
    }
    return { sha: head, runs, drift, observed: new Date().toISOString() };
  });
}
