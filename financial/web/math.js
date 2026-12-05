"use strict";
const sum = (a) => a.reduce((s, x) => s + x, 0);
const avg = (a) => sum(a) / a.length;
const sd = (a) => {
  const m = avg(a);
  return Math.sqrt(sum(a.map((x) => (x - m) ** 2)) / (a.length - 1));
};
const models = {
  GBM: "X′ = X exp((μ − σ²/2)h + σ√h Z). Exact Gaussian step. Constant volatility, positive levels.",
  Brownian:
    "X′ = X + 100(μh + σ√h Z). Arithmetic Brownian motion. Levels can be negative.",
  Walk: "X′ = X + 100(μh + σ√h sign(Z)). Independent two-point shocks.",
  OU: "X′ = 100 + (X−100)e⁻³ʰ + 100σ√((1−e⁻⁶ʰ)/6) Z. Exact mean reversion to 100. Drift input unused.",
  Jumps:
    "GBM × exp(J). One downward jump of fixed log size per step with probability λh. No drift compensation.",
  Regimes:
    "Switch between σ and 2σ before each GBM step with probability .05. Start in the low regime.",
  Student:
    "Arithmetic Brownian step with standardized t(4) shocks in place of Z. Levels can be negative.",
  Correlated:
    "Two GBMs driven by Z and ρZ+√(1−ρ²)Z₂. Trace their equal-unit basket. No rebalancing.",
};
function rng(seed) {
  let x = seed >>> 0;
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296;
  };
}
function simulate({ seed, n, H, vol, drift, rho, lambda, severity, model }) {
  if (
    !Number.isInteger(seed) ||
    seed < 1 ||
    seed > 999999 ||
    ![128, 512, 1024].includes(n) ||
    ![26, 52, 104].includes(H) ||
    !(
      vol >= 0 &&
      vol <= 0.6 &&
      Math.abs(drift) <= 0.2 &&
      Math.abs(rho) <= 1 &&
      lambda >= 0 &&
      lambda <= 6 &&
      severity >= 0 &&
      severity <= 0.5
    ) ||
    !Object.hasOwn(models, model)
  )
    throw Error("Invalid scenario");
  const paths = [],
    h = 1 / 52,
    root = Math.sqrt(h);
  for (let i = 0; i < n; i++) {
    const rand = rng(seed ^ Math.imul(2654435761, i));
    const normal = () =>
      Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());
    let x = 100,
      y = 100,
      high = false;
    const path = [100];
    for (let j = 0; j < H; j++) {
      const z = normal(),
        z2 = normal(),
        u = rand(),
        u2 = rand(),
        u3 = rand();
      if (u < 0.05) high = !high;
      const v = vol * (model === "Regimes" && high ? 2 : 1);
      const step = (a, w) =>
        a * Math.exp((drift - (v * v) / 2) * h + v * root * w);
      if (model === "OU")
        x =
          100 +
          (x - 100) * Math.exp(-3 * h) +
          100 * v * Math.sqrt((1 - Math.exp(-6 * h)) / 6) * z;
      else if (["Brownian", "Walk", "Student"].includes(model)) {
        const shock =
          model === "Walk"
            ? Math.sign(z)
            : model === "Student"
              ? z / Math.sqrt(-Math.log(u2 * u3))
              : z;
        x += 100 * (drift * h + v * root * shock);
      } else {
        x = step(x, z);
        if (model === "Jumps" && u < lambda * h) x *= Math.exp(-severity);
        if (model === "Correlated")
          y = step(y, rho * z + Math.sqrt(1 - rho * rho) * z2);
      }
      path.push(model === "Correlated" ? (x + y) / 2 : x);
    }
    paths.push(path);
  }
  const bands = [0.05, 0.25, 0.5, 0.75, 0.95].map(() => []);
  const stats = [];
  for (let j = 0; j <= H; j++) {
    const a = paths.map((p) => p[j]).sort((a, b) => a - b);
    [0.05, 0.25, 0.5, 0.75, 0.95].forEach((p, i) =>
      bands[i].push(a[Math.ceil(p * n) - 1]),
    );
    const v = bands[0][j];
    stats.push({
      mean: avg(a),
      ci: (1.96 * sd(a)) / Math.sqrt(n),
      v: 100 - v,
      es: 100 - avg(a.filter((x) => x <= v)),
      rare: a.filter((x) => x < 70).length,
      lo: a[0],
      hi: a[n - 1],
    });
  }
  return { paths, bands, stats };
}
function geometry(vol, mu, rho, cap, budget) {
  const [a, b] = vol,
    c = rho * a * b;
  const lo = Math.max(1 - cap, 0.5 - budget),
    hi = Math.min(cap, 0.5 + budget);
  if (!(a > 0 && b > 0 && Math.abs(rho) <= 1 && lo <= hi && lo >= 0 && hi <= 1))
    throw Error("Invalid feasible set");
  const den = a * a + b * b - 2 * c;
  const clip = (w) => Math.max(lo, Math.min(w, hi));
  const point = (w) => ({
    w,
    ret: w * mu[0] + (1 - w) * mu[1],
    risk: Math.sqrt(
      Math.max(0, (w * a) ** 2 + ((1 - w) * b) ** 2 + 2 * w * (1 - w) * c),
    ),
  });
  const min = point(clip(den < 1e-14 ? 0.5 : (b * b - c) / den));
  const parity = point(b / (a + b));
  return {
    lo,
    hi,
    min,
    parity,
    point,
    singular: Math.abs(rho) > 0.98 || den < 1e-14,
  };
}
function reconcile(run) {
  let cash = 10000,
    units = 0;
  const ids = new Set();
  for (const r of run.rows) {
    const plan = [];
    if (r.target && !units)
      plan.push(Math.floor((cash * r.target) / (r.mid * (1 + run.slip / 1e4))));
    if (!r.target && units) plan.push(-units);
    if (r === run.rows.at(-1) && units + sum(plan))
      plan.push(-units - sum(plan));
    if (plan.length !== r.fills.length) throw Error("Order count");
    for (const [i, f] of r.fills.entries()) {
      const px = r.mid * (1 + (Math.sign(f.qty) * run.slip) / 1e4),
        fee = (Math.abs(f.qty) * px * run.fee) / 1e4;
      if (
        ids.has(f.id) ||
        f.qty !== plan[i] ||
        f.requested !== f.qty ||
        Math.abs(f.price - px) > 1e-10 ||
        Math.abs(f.fee - fee) > 1e-8
      )
        throw Error("Fill mismatch");
      ids.add(f.id);
      cash -= f.qty * px + fee;
      units += f.qty;
      if (cash < 0 || units < 0) throw Error("Insolvent");
    }
    if (
      units !== r.qty ||
      Math.abs(cash - r.cash) > 1e-7 ||
      Math.abs(cash + units * r.mid - r.nav) > 1e-7
    )
      throw Error("State mismatch");
  }
  if (units || Math.abs(cash / 10000 - 1 - run.metrics.net) > 1e-10)
    throw Error("Terminal mismatch");
  return ids.size;
}
if (typeof module !== "undefined")
  module.exports = { simulate, models, geometry, reconcile };

// Independent browser sensitivity calculation. The 2025 holdout is excluded.
function sensitivity(history, lookback, fee, slip, targetVol = 0) {
  if (
    !Number.isInteger(lookback) ||
    lookback < 0 ||
    lookback > 26 ||
    !(
      fee >= 0 &&
      fee <= 20 &&
      slip >= 0 &&
      slip <= 20 &&
      targetVol >= 0 &&
      targetVol <= 20
    )
  )
    throw Error("Invalid sensitivity parameters");
  if (
    history.length > 407 ||
    history.some(
      (v) => v.date >= "2025" || !Number.isFinite(v.mid) || v.mid <= 0,
    )
  )
    throw Error("Development rates only");
  let cash = 10000,
    units = 0;
  const rows = history.map(({ date, mid, source }, i) => {
    const signal =
      i > lookback
        ? lookback
          ? history[i - 1].mid / history[i - 1 - lookback].mid - 1
          : 1
        : 0;
    let weight = signal > 0 ? 0.8 : 0;
    if (targetVol && weight) {
      if (i < 14) weight = 0;
      else {
        const sample = history.slice(i - 14, i).map((a) => a.mid);
        const sigma =
          sd(sample.slice(1).map((v, j) => v / sample[j] - 1)) * Math.sqrt(52);
        weight =
          sigma > 1e-10 ? Math.min(weight, (targetVol * 0.01) / sigma) : 0;
      }
    }
    const fills = [];
    function execute(q) {
      const price = mid * (1 + (Math.sign(q) * slip) / 1e4);
      const cost = (Math.abs(q) * price * fee) / 1e4;
      cash -= q * price + cost;
      units += q;
      fills.push({
        id: "preview-" + i + "-" + fills.length,
        qty: q,
        requested: q,
        price,
        fee: cost,
        slippage: q * (price - mid),
      });
    }
    if (weight && !units)
      execute(Math.floor((cash * weight) / (mid * (1 + slip / 1e4))));
    else if (!weight && units) execute(-units);
    if (i === history.length - 1 && units) execute(-units);
    return {
      date,
      source,
      mid,
      score: signal,
      target: weight,
      fills,
      qty: units,
      cash,
      nav: cash + units * mid,
    };
  });
  const run = { rows, metrics: { net: cash / 10000 - 1 }, fee, slip };
  run.metrics.fills = reconcile(run);
  return run;
}
if (typeof module !== "undefined") module.exports.sensitivity = sensitivity;
