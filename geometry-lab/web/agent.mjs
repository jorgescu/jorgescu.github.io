import { defaults, validate } from "./model.mjs";
import { compute, diff } from "./compute.mjs";
const plan = (tool, args = {}) => ({ kind: "call", tool, args });
export const example = [
  plan("create_geometry"),
  plan("create_snapshot"),
  plan("modify_geometry", { x: 3 }),
  plan("modify_geometry", { x: -1 }),
  plan("evaluate_constraint"),
  plan("compare_snapshots"),
  plan("inspect_geometry"),
  plan("export_artifact"),
];
const tools = new Set(example.map((x) => x.tool));
export async function agent(k, proposals = example, execute = compute) {
  let accepted, snapshot;
  const ledger = [],
    candidates = [];
  for (const [index, request] of proposals.entries()) {
    const row = { index, request, before: accepted?.hash ?? null };
    ledger.push(row);
    try {
      if (index >= 8) throw Error("budget");
      const { kind, tool, args } = request;
      if (
        kind !== "call" ||
        !tools.has(tool) ||
        Object.keys(request).length !== 3 ||
        !args ||
        Array.isArray(args) ||
        typeof args !== "object"
      )
        throw Error("contract");
      if (tool === "modify_geometry") {
        if (Object.keys(args).join() !== "x")
          throw Error("permission • only offset x is writable");
      } else if (Object.keys(args).length) throw Error("contract");
      if (tool === "create_geometry" ? accepted : !accepted)
        throw Error("state");
      if (tool === "modify_geometry" || tool === "create_geometry") {
        const p = validate({ ...defaults("agent"), ...args });
        const trial = await execute(k, p);
        row.checks = trial.checks;
        row.trial = trial.hash;
        candidates.push({ index, trial });
        if (trial.status !== "Valid") throw Error(trial.status);
        accepted = trial;
      } else if (tool === "create_snapshot") snapshot = accepted;
      else if (tool === "compare_snapshots") {
        if (!snapshot) throw Error("missing snapshot");
        row.delta = diff(snapshot, accepted);
      } else if (tool === "evaluate_constraint") row.checks = accepted.checks;
      else if (tool === "inspect_geometry")
        row.parts = accepted.parts.map((p) => p.id);
      else if (tool === "export_artifact") {
        const { obj, hash } = accepted.parts.find((p) => p.id === "Carriage");
        row.artifact = { obj, hash };
      }
      row.event = "transaction.committed";
    } catch (e) {
      row.event = "transaction.rejected";
      row.reason = e.message;
    }
    row.after = accepted?.hash ?? null;
    if (index >= 8) break;
  }
  return { ledger, candidates, accepted };
}
