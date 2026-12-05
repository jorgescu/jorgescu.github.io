import type { Scenario, Task } from "./types.ts";
export function responseTime(
  C: number,
  D: number,
  higher: Pick<Task, "T" | "C">[],
  B = 0,
) {
  let r = C + B;
  const steps: (number | string)[] = [r];
  for (let i = 0; i < 512; i++) {
    if (r > D) return { status: "exceeds" as const, value: r, steps };
    const exact =
      BigInt(C + B) +
      higher.reduce(
        (sum, t) => sum + BigInt(Math.ceil(r / t.T)) * BigInt(t.C),
        0n,
      );
    if (exact > BigInt(Number.MAX_SAFE_INTEGER)) {
      const value = exact.toString();
      steps.push(value);
      return { status: "exceeds" as const, value, steps };
    }
    const next = Number(exact);
    if (next === r) return { status: "within" as const, value: r, steps };
    steps.push(next);
    r = next;
  }
  return { status: "iteration limit" as const, value: r, steps };
}
export function analyze(s: Scenario) {
  const u = s.tasks.reduce((a, t) => a + t.C / t.T, 0);
  let num = 0n,
    den = 1n;
  for (const t of s.tasks) {
    num = num * BigInt(t.T) + BigInt(t.C) * den;
    den *= BigInt(t.T);
  }
  const clean = s.tasks.every((t) => !t.lock && !t.jitter?.some(Boolean));
  const implicit = s.tasks.every((t) => t.D === t.T);
  const key = (t: Task) => (s.policy === "RM" ? t.T : t.priority);
  const sorted = [...s.tasks].sort((a, b) => key(a) - key(b));
  const constrained = s.tasks.every((t) => t.D <= t.T);
  const unique = new Set(sorted.map(key)).size === sorted.length;
  const canRta = clean && constrained && s.policy !== "EDF" && unique;
  const rmBound = s.tasks.length * Math.expm1(Math.LN2 / s.tasks.length);
  const edfTest =
    clean && implicit
      ? num <= den
        ? "feasible"
        : "over capacity"
      : "outside assumptions";
  return {
    utilization: u,
    rmBound,
    rmTest:
      clean && implicit && s.policy === "RM"
        ? u <= rmBound
          ? "sufficient"
          : "inconclusive"
        : "outside assumptions",
    edfTest,
    rta: canRta
      ? sorted.map((t, i) => ({
          id: t.id,
          D: t.D,
          ...responseTime(t.C, t.D, sorted.slice(0, i)),
        }))
      : [],
    rtaNote: canRta
      ? "Independent critical-instant bound; fixed offsets can be less demanding."
      : "Requires fixed, distinct priorities, constrained deadlines, zero jitter and independent tasks.",
  };
}
