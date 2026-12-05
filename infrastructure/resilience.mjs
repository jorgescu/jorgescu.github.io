export const faults = {
  outage: "Gateway outage",
  database: "Store outage",
  slow: "Network delay",
  timeout: "Reply lost after commit",
  limit: "Rate limit",
  quota: "Store quota exhausted",
  dependency: "Dependency failure",
  storm: "Retry storm",
  cache: "Cold cache",
  partial: "Partial store outage",
};
export const policies = {
  backoff: "Exponential backoff",
  jitter: "Jitter",
  breaker: "Circuit breaker",
  isolate: "Bulkhead",
  stale: "Stale reads",
  queue: "Backpressure",
  idempotent: "Idempotent writes",
  replica: "Read failover",
  shed: "Load shedding",
};
export function simulate(fault, opts = {}, seed = 42) {
  if (!Object.hasOwn(faults, fault) || !Number.isSafeInteger(seed))
    throw Error("Invalid experiment");
  const originalSeed = seed;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const q = [],
    events = [],
    seen = new Set();
  let seq = 0,
    slots = 0,
    storeSlots = 0,
    streak = 0,
    until = 0,
    bucket = -1,
    count = 0,
    remaining = 6;
  let success = 0,
    failed = 0,
    degraded = 0,
    duplicates = 0,
    attempts = 0,
    peak = 0;
  function at(t, run) {
    q.push({ t, seq: seq++, run });
  }
  function send(id, a, t, wait = 0) {
    const write = id % 3 === 0,
      disturbed = t >= 100 && t < 510;
    const cached = !write && id % 2 === 1 && !(disturbed && fault === "cache");
    const store = !cached;
    function event(layer, msg) {
      events.push({ t, id, a, layer, msg });
    }
    if (!wait) {
      attempts++;
      event("Client", a ? "retry" : "request");
    }
    function reject(code, downstream = false) {
      event(downstream ? "Store" : "Gateway", code);
      if (downstream) {
        if (++streak >= 3 && opts.breaker) {
          until = t + 110;
          streak = 0;
          event("Gateway", "open circuit · 110 ms");
        }
      }
      if (!write && (downstream || code === "circuit open")) {
        if (opts.replica && fault !== "dependency") {
          success++;
          event("Replica", "read served");
          return;
        }
        if (opts.stale) {
          degraded++;
          event("Cache", "stale reply");
          return;
        }
      }
      if (a < 3 && code !== "shed") {
        const delay =
          (opts.backoff ? 40 * 2 ** a : 10) +
          (opts.jitter ? Math.floor(random() * 31) : 0);
        at(t + delay, () => send(id, a + 1, t + delay));
      } else {
        failed++;
        event("Client", "failed");
      }
    }
    if (disturbed && fault === "outage") return reject("offline");
    if (store && opts.breaker && t < until) return reject("circuit open");
    if (slots >= 5 || (opts.isolate && store && storeSlots >= 3)) {
      if (opts.queue && wait < 6) {
        if (!wait) event("Gateway", "defer");
        at(t + 15, () => send(id, a, t + 15, wait + 1));
        return;
      }
      return reject(opts.shed ? "shed" : "busy");
    }
    if (disturbed && fault === "limit") {
      if (bucket !== Math.floor(t / 100)) {
        bucket = Math.floor(t / 100);
        count = 0;
      }
      if (++count > 3) return reject("429");
    }
    slots++;
    if (store) storeSlots++;
    peak = Math.max(peak, slots);
    event("Gateway", cached ? "hit" : "dispatch");
    const hot = disturbed && store;
    const timeout = hot && ["timeout", "slow"].includes(fault);
    const end = t + (cached ? 6 : timeout ? 120 : 40);
    const err =
      store && fault === "quota" && --remaining < 0
        ? "exhausted"
        : hot &&
            (["database", "storm", "dependency"].includes(fault) ||
              (fault === "partial" && id % 2 === 0))
          ? "dependency offline"
          : null;
    at(end, () => {
      t = end;
      slots--;
      if (store) storeSlots--;
      if (err) return reject(err, true);
      if (write && !(timeout && fault === "slow")) {
        if (seen.has(id)) {
          if (opts.idempotent) event("Store", "deduplicated");
          else {
            duplicates++;
            event("Store", "duplicate commit");
          }
        } else {
          seen.add(id);
          event("Store", "commit");
        }
      }
      if (timeout) return reject("timeout", true);
      if (store) streak = 0;
      success++;
      event(cached ? "Cache" : "Store", "ok");
    });
  }
  for (let id = 0; id < 48; id++) {
    let t = fault === "storm" && id >= 10 && id < 34 ? 150 : id * 14;
    at(t, () => send(id, 0, t));
  }
  while (q.length) {
    q.sort((a, b) => a.t - b.t || a.seq - b.seq);
    q.shift().run();
  }
  return {
    kind: "SIMULATED",
    version: 1,
    seed: originalSeed,
    fault,
    opts,
    success,
    failed,
    degraded,
    duplicates,
    attempts,
    peak,
    duration: events.at(-1).t,
    events,
  };
}
