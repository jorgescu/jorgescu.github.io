export function age(date, now = Date.now()) {
  return (now - Date.parse(date)) / 86400000;
}
export function fresh(date, days = 30, now) {
  let d = age(date, now);
  return Number.isFinite(d) && d >= 0 && d <= days;
}
export function status(run, sha, observed, now) {
  if (!run || !sha || run.head_sha !== sha || !run.conclusion) return "UNKNOWN";
  if (!fresh(observed, 7, now)) return "STALE";
  return (
    {
      success: "OPERATIONAL",
      failure: "DEGRADED",
      timed_out: "DEGRADED",
      skipped: "NOT APPLICABLE",
    }[run.conclusion] ?? "UNKNOWN"
  );
}
export function govern(action, remaining = 0) {
  if (action === "local") return "ALLOW";
  if (action === "read-public")
    return Number.isSafeInteger(remaining) && remaining > 0
      ? "ALLOW"
      : "SNAPSHOT ONLY";
  return "DENY";
}
export const scenarios = {
  portfolio: ["Personal portfolio", false, false, false],
  api: ["API · 10k requests / day", true, false, false],
  data: ["Static app + shared state", true, true, false],
  agent: ["Agent memory + inference", true, true, true],
  registry: ["Experiment registry · SQL metadata", true, true, false],
  iot: ["IoT ingest · HTTPS", true, true, false],
  observability: ["Public evidence archive", false, false, false],
  ml: ["Inference endpoint", true, false, true],
  event: ["Durable event processing", true, true, false],
};
export const defaults = {
  users: 1000,
  requests: 10,
  reads: 2,
  writes: 0.1,
  storage: 100,
  transfer: 25,
  cpu: 5,
  neurons: 1,
  days: 7,
  log: 0,
  sample: 10,
  cache: 0,
  quota: 100,
  budget: 0,
  rate: 0,
  allowance: 10,
  second: 0,
  site: 10,
  peak: 0,
  scenario: "data",
  strict: "none",
  outage: "none",
};
export const labels = {
  users: "Active users / day",
  requests: "Requests / user / day",
  reads: "Units read / request",
  writes: "Units written / request",
  storage: "Base retained MB",
  transfer: "Static kB / request",
  cpu: "CPU ms / invocation",
  neurons: "Neurons / invocation",
  days: "Log retention · days",
  log: "Log kB / sampled API call",
  sample: "Logs sampled · %",
  cache: "Reads cached · %",
  quota: "Free limits remaining · %",
  budget: "Budget · €/30 days",
  rate: "First band · €/GB",
  allowance: "Band width · GB",
  second: "Next band · €/GB",
  site: "Static site · MB",
  peak: "Required guaranteed req/s",
};
export function validate(x) {
  if (!Object.hasOwn(scenarios, x.scenario)) throw Error("Unknown scenario");
  for (const k of Object.keys(labels)) {
    let max = ["cache", "sample", "quota"].includes(k)
      ? 100
      : ["budget", "rate", "second"].includes(k)
        ? 1e5
        : 1e8;
    if (
      !Number.isFinite(x[k]) ||
      x[k] < 0 ||
      x[k] > max ||
      (["users", "days"].includes(k) && !Number.isInteger(x[k]))
    )
      throw Error("Check " + labels[k] + " (0–" + max + ").");
  }
  if (
    x.users * x.requests > 1e10 ||
    x.users * x.requests * Math.max(x.reads, x.writes, x.neurons) > 1e14
  )
    throw Error("Demand exceeds model precision");
}
export function tariff(gb, band, a, b) {
  return Math.min(gb, band) * a + Math.max(0, gb - band) * b;
}
export function usage(demand, quota) {
  if (
    !quota ||
    demand.unit !== quota.unit ||
    demand.window !== quota.window ||
    ![demand.n, quota.n].every((v) => Number.isFinite(v) && v >= 0)
  )
    return null;
  const ratio =
    quota.n > 0 ? demand.n / quota.n : demand.n === 0 ? 0 : Infinity;
  const days = { day: 1, month: 30 }[quota.window];
  return { ratio, hours: days && ratio >= 1 ? (days * 24) / ratio : null };
}
const round = (v) => Number(v.toPrecision(14));
export function evaluate(x, ids, plans, now) {
  const [_, api, db, ai] = scenarios[x.scenario],
    host = ids[0],
    store = ids.find((i) => ["d1", "kv"].includes(i));
  const daily = Math.ceil(round(x.users * x.requests)),
    gb = round((30 * daily * x.transfer) / 1e6),
    q = x.quota / 100;
  const reasons = [],
    limits = [],
    unknown = [];
  for (let i of ids) {
    if (!plans[i]?.refs?.length || !fresh(plans[i]?.verified, 30, now))
      unknown.push(i + " evidence missing, expired or future-dated");
    if (
      ![
        "Public repository eligibility",
        "Renewable",
        "Renewable + stock cap",
      ].includes(plans[i]?.freeTierType) ||
      !plans[i]?.pricing
    )
      unknown.push(i + " has no reviewed free scenario");
    if (x.outage === i || x.outage === plans[i]?.provider)
      reasons.push(i + " unavailable");
  }
  if (!q) reasons.push("Free envelope removed");
  if (x.peak) unknown.push("Guaranteed peak throughput is unknown");
  if (!["none", "sql", "commercial"].includes(x.strict))
    unknown.push(x.strict + " is not established");
  if (x.strict === "commercial") {
    if (host === "gh") reasons.push("Commercial SaaS excluded");
    else unknown.push("Commercial eligibility unverified");
  }
  if ((x.strict === "sql" || x.scenario === "registry") && store !== "d1")
    reasons.push("SQL required");
  if (x.scenario === "event")
    unknown.push("No durable broker in candidate set");
  if (api && x.log * x.days * x.sample > 0 && !db)
    reasons.push("Log retention requires storage");
  function add(id, key, name, n, unit, window) {
    const cap = plans[id]?.quotas?.[key];
    if (!Number.isFinite(cap) || cap < 0) {
      unknown.push(name + " limit unknown");
      return;
    }
    const limit = round(cap * q);
    n = round(n);
    const result = usage({ n, unit, window }, { n: limit, unit, window });
    if (!result) {
      unknown.push(name + " unit error");
      return;
    }
    limits.push({ id, name, n, limit, unit, window, ...result });
    if (n > limit) reasons.push(name + " exceeded");
  }
  if (host === "gh") {
    add(host, "siteMB", "Published size", x.site, "MB", "stock");
    add(host, "transferGBMonth", "Bandwidth guideline", gb, "GB", "month");
  } else {
    add(host, "files", "Static files", 100, "files", "stock");
    add(
      host,
      "fileMiB",
      "Asset size",
      (x.site * 1e6) / 100 / 1048576,
      "MiB",
      "stock",
    );
    add(host, "buildsMonth", "Builds", 30, "builds", "month");
  }
  if (api) {
    add("worker", "requestsDay", "Invocations", daily, "requests", "day");
    add("worker", "cpuMs", "CPU time", x.cpu, "ms", "invocation");
    add("worker", "memoryMB", "Memory", 32, "MB", "isolate");
  }
  if (db) {
    const logs =
      x.log > 0 && x.days > 0 ? Math.ceil(round((daily * x.sample) / 100)) : 0;
    const u = store === "d1" ? "rows" : "keys";
    add(
      store,
      "readsDay",
      "Reads",
      Math.ceil(round((daily * x.reads * (100 - x.cache)) / 100)),
      u,
      "day",
    );
    add(
      store,
      "writesDay",
      "Writes",
      Math.ceil(round(daily * x.writes)) + logs * (store === "d1" ? 2 : 1),
      u,
      "day",
    );
    add(
      store,
      "storageMB",
      "Retained data",
      x.storage + (logs * x.log * x.days) / 1000,
      "MB",
      "stock",
    );
  }
  if (ai)
    add(
      "ai",
      "neuronsDay",
      "Inference",
      Math.ceil(round(daily * x.neurons)),
      "neurons",
      "day",
    );
  const cost = round(tariff(gb, x.allowance, x.rate, x.second));
  if (cost > x.budget) reasons.push("Transfer scenario exceeds budget");
  const domains = ids.map((i) => plans[i]?.provider ?? "?");
  const concentration =
    Math.max(...domains.map((d) => domains.filter((v) => v === d).length)) /
    ids.length;
  const pressure = Math.max(0, ...limits.map((l) => l.ratio));
  const within = !reasons.length && !unknown.length;
  return {
    ids,
    limits,
    daily,
    gb,
    cost,
    pressure,
    concentration,
    domains: new Set(domains).size,
    reasons,
    unknown,
    within,
    total: within ? cost : null,
    state: reasons.length ? "OUTSIDE" : unknown.length ? "UNKNOWN" : "WITHIN",
  };
}
export function search(x, p, now) {
  validate(x);
  const [_, api, db, ai] = scenarios[x.scenario],
    rows = [];
  for (let h of ["gh", "pages"])
    for (let store of db ? ["d1", "kv"] : [null]) {
      const ids = [
        h,
        ...(api ? ["worker"] : []),
        ...(store ? [store] : []),
        ...(ai ? ["ai"] : []),
      ];
      rows.push(evaluate(x, ids, p, now));
    }
  const axes = ["cost", "pressure", "concentration", "domains"];
  for (let r of rows)
    r.pareto =
      r.within &&
      !rows.some(
        (z) =>
          z.within &&
          axes.every((k) => z[k] <= r[k]) &&
          axes.some((k) => z[k] < r[k]),
      );
  return rows;
}
export function capacity(x, ids, p, now) {
  const ok = (n) => evaluate({ ...x, users: n }, ids, p, now).within;
  if (!ok(0)) return null;
  let lo = 0,
    hi = 100000001;
  while (lo + 1 < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (ok(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}
export function closure(start, edges) {
  const done = new Set(),
    active = new Set();
  function visit(n) {
    if (active.has(n)) throw Error("Dependency cycle");
    if (done.has(n)) return;
    active.add(n);
    for (const [a, b] of edges) if (a === n) visit(b);
    active.delete(n);
    done.add(n);
  }
  visit(start);
  done.delete(start);
  return [...done];
}
export function topology(ids) {
  return [
    ["application", ids[0]],
    ...(ids.includes("worker") ? [["application", "worker"]] : []),
    ...ids.slice(2).map((id) => ["worker", id]),
  ];
}
export function relations(s, plans) {
  const source = s.refs[0],
    r = [
      [s.provider, "provides", s.name, "official", source],
      [s.name, "provides", s.capability, "inferred", "functional grouping"],
    ];
  if (s.protocols)
    r.push([
      s.name,
      "compatible_with",
      s.protocols,
      "inferred",
      "documented delivery model",
    ]);
  if (s.quotas)
    for (let [k, n] of Object.entries(s.quotas))
      r.push([
        s.name,
        "constrained_by",
        k + " · " + n,
        "documented",
        s.id === "d1" && k === "storageMB" ? s.refs[1] : source,
      ]);
  if (s.billingUnits)
    r.push([s.name, "billed_by", s.billingUnits, "documented", source]);
  for (let a of plans.filter(
    (v) => v.id !== s.id && v.capability === s.capability,
  )) {
    r.push([
      s.name,
      "competes_with",
      a.name,
      "inferred",
      "shared capability · no parity guarantee",
      a.id,
    ]);
    if (s.alternatives?.includes(a.id))
      r.push([
        s.name,
        s.capability === "Static delivery" ? "substitutes" : "migrates_to",
        a.name,
        "inferred",
        s.capability === "Static delivery"
          ? "copy public files and review routes"
          : "rewrite schema, consistency and bindings",
        a.id,
      ]);
  }
  if (["d1", "kv", "ai"].includes(s.id))
    r.push([
      s.name,
      "complements",
      "Workers",
      "inferred",
      "binding in model",
      "worker",
    ]);
  return r;
}

// Isolated counterfactual. Never an eligible service or an input to the frontier.
export function paidExposure(result, plans, now) {
  if (!result.ids.includes("worker")) return null;
  const rows = [];
  const inputs = {
    Invocations: ["worker", result.daily * 30, "requests", "month"],
  };
  for (const l of result.limits) {
    if (l.name === "CPU time")
      inputs.CPU = ["worker", result.daily * 30 * l.n, "ms", "month"];
    if (l.name === "Inference")
      inputs.Inference = ["ai", l.n, l.unit, l.window];
    if (l.name === "Writes" || l.name === "Reads")
      inputs[l.name] = [l.id, 30 * l.n, l.unit, "month"];
    if (l.name === "Retained data")
      inputs.Storage = [l.id, l.n / 1000, "GB", "month"];
  }
  const count =
    2 +
    (result.ids.includes("ai") ? 1 : 0) +
    (result.ids.some((x) => ["d1", "kv"].includes(x)) ? 3 : 0);
  if (Object.keys(inputs).length !== count) return null;
  const base = plans.worker?.paidUSD?.minimum;
  if (!Number.isFinite(base) || base < 0) return null;
  for (const [name, [id, demand, unit, period]] of Object.entries(inputs)) {
    const plan = plans[id],
      t = plan?.paidUSD?.[name];
    if (
      !fresh(plan?.verified, 30, now) ||
      !plan?.refs?.includes(plan.paidUSD?.evidence) ||
      !t ||
      t.period !== period ||
      t.unit !== unit ||
      ![t.rate, t.included, t.per, demand].every(
        (n) => Number.isFinite(n) && n >= 0,
      ) ||
      !t.per
    )
      return null;
    const excess = Math.max(0, round(demand) - t.included);
    const charge = round(
      (excess / t.per) * t.rate * (t.period === "day" ? 30 : 1),
    );
    rows.push({
      id,
      name,
      ...t,
      demand,
      excess,
      charge,
      source: plan.paidUSD.evidence,
    });
  }
  return {
    currency: "USD",
    base,
    rows,
    subtotal: round(base + rows.reduce((s, r) => s + r.charge, 0)),
    policy: "DENY",
  };
}
