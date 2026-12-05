import type { Scenario, Task } from "./types.ts";
export const MAX_JOBS = 1200;
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
function integer(v: unknown, lo: number, hi: number, label: string): number {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < lo || v > hi)
    throw Error(`${label} must be an integer from ${lo} to ${hi}.`);
  return v;
}
function keys(v: Record<string, unknown>, allowed: string[]) {
  for (const name of Object.keys(v))
    if (!allowed.includes(name))
      throw Error("Unknown field: " + name.slice(0, 40));
}
export function validate(input: unknown): Scenario {
  if (!record(input)) throw Error("Expected a scenario object.");
  keys(input, [
    "version",
    "name",
    "policy",
    "horizon",
    "unit",
    "protocol",
    "tasks",
  ]);
  if (input.version !== 1) throw Error("Expected scenario version 1.");
  const { name, unit, policy, protocol } = input;
  if (name !== undefined && (typeof name !== "string" || name.length > 80))
    throw Error("Name must be at most 80 characters.");
  if (unit !== "ticks" && unit !== "us")
    throw Error("Unit must be ticks or us.");
  if (policy !== "FP" && policy !== "RM" && policy !== "EDF")
    throw Error("Choose FP, RM or EDF.");
  if (protocol !== undefined && protocol !== "plain" && protocol !== "inherit")
    throw Error("Unknown mutex protocol.");
  const max = 100_000_000;
  const horizon = integer(input.horizon, 1, max, "Release horizon");
  if (
    !Array.isArray(input.tasks) ||
    !input.tasks.length ||
    input.tasks.length > 12
  )
    throw Error("Enter 1 to 12 tasks.");
  const ids = new Set<string>();
  let count = 0;
  const tasks: Task[] = input.tasks.map((t) => {
    if (!record(t)) throw Error("Expected a task object.");
    keys(t, ["id", "T", "C", "D", "offset", "priority", "jitter", "lock"]);
    if (
      typeof t.id !== "string" ||
      !/^[A-Za-z][A-Za-z0-9_-]{0,11}$/.test(t.id) ||
      ids.has(t.id)
    )
      throw Error(
        "Use unique task IDs of 1–12 ASCII letters, digits, underscores or hyphens, starting with a letter.",
      );
    ids.add(t.id);
    const T = integer(t.T, 1, max, "Period"),
      C = integer(t.C, 1, max, "Execution"),
      D = integer(t.D, 1, max, "Deadline");
    const offset = integer(t.offset, 0, max, "Offset"),
      priority = integer(t.priority, 0, 255, "Priority");
    const task: Task = { id: t.id, T, C, D, offset, priority };
    if (t.jitter !== undefined) {
      if (!Array.isArray(t.jitter) || !t.jitter.length || t.jitter.length > 16)
        throw Error("Jitter must contain 1–16 delays.");
      task.jitter = t.jitter.map((v) =>
        integer(v, 0, Math.min(T, D) - 1, "Release delay"),
      );
    }
    if (t.lock !== undefined) {
      if (!record(t.lock)) throw Error("Expected a lock object.");
      keys(t.lock, ["at", "length"]);
      const at = integer(t.lock.at, 0, C - 1, "Mutex entry");
      task.lock = {
        at,
        length: integer(t.lock.length, 1, C - at, "Critical section"),
      };
    }
    count += Math.max(0, Math.ceil((horizon - offset) / T));
    return task;
  });
  if (count > MAX_JOBS)
    throw Error("Release horizon exceeds the 1,200-job budget.");
  return {
    version: 1,
    ...(name === undefined ? {} : { name }),
    policy,
    horizon,
    unit,
    ...(protocol ? { protocol } : {}),
    tasks,
  };
}
