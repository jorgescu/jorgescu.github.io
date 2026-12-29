// Take one anonymous sample per lab. Reuse it for both deterministic builds.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { Budget, observeMain } from "../observe.mjs";

export const labs = [
  "chronos-lab", "faultline-queue", "agent-trace-lab", "drum-interlock-lab",
  "evaluation-lab", "machine-room", "field-lab", "paper-lab", "geometry-lab",
];

export async function capture(request = fetch) {
  const snapshot = {};
  const budget = new Budget(2 * labs.length);
  const overall = AbortSignal.timeout(60000);
  async function get(url) {
    budget.take(true);
    const res = await request(url, {
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      headers: { Accept: "application/vnd.github+json", "User-Agent": "inspectable-systems-pages" },
      signal: AbortSignal.any([overall, AbortSignal.timeout(8000)]),
    });
    budget.receive(res, true);
    if (!res.ok) throw Error("No public observation");
    return res.json();
  }
  for (const name of labs) {
    snapshot[name] = null;
    if (budget.remote === 0 || !budget.left || overall.aborted) continue;
    try {
      snapshot[name] = await observeMain(name, get);
    } catch {
      // Do not publish response bodies or assign a new date to old evidence.
    }
  }
  return snapshot;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const inventory = JSON.parse(readFileSync(new URL("../data/inventory.json", import.meta.url)));
  if (!labs.every((name) => inventory.some((r) => r.name === name)))
    throw Error("Check the lab list against the reviewed inventory");
  const snapshot = await capture();
  writeFileSync(process.argv[2], JSON.stringify(snapshot), { flag: "wx" });
  for (const [name, obs] of Object.entries(snapshot)) {
    if (obs) console.log(name, obs.sha, obs.observed, obs.runs.length, "workflow records");
    else console.warn("::warning::" + name + " · no current observation, preserving historical evidence");
  }
}
