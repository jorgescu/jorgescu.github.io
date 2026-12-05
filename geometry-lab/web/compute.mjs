import { sha, revision, digest } from "./forma.mjs";
import { design, validate } from "./model.mjs";
import { mesh, contours } from "./mesh.mjs";
export const engine = {
  name: "Forma WASM",
  revision,
  digest,
  model: "spatial/1",
  units: "mm",
  axes: "XYZ right-handed Z up",
};
export function query(s, code) {
  const result = s
    .eval(code)
    .split("\n")
    .find((x) => x.startsWith("query: "));
  if (!result) throw Error("Unsupported query " + code);
  return result.slice(7);
}
export function decision(expected, measured, minimum, eps, reply) {
  const dist = Number(reply.match(/min_dist=([\d.]+)/)?.[1]);
  const hit = reply.includes("INTERSECTING");
  if (
    !Number.isFinite(measured + dist + expected) ||
    (!hit && !reply.includes("CLEAR ")) ||
    Math.abs(measured - expected) > 1.01e-6
  )
    return "Numerical failure";
  if (
    Math.abs(expected - minimum) <= eps + 1e-12 ||
    Math.abs(expected) <= eps + 1e-12
  )
    return "Inconclusive";
  if (
    (expected > 0 && hit) ||
    (expected < 0 && !hit) ||
    Math.abs(dist - Math.max(expected, 0)) > 5.2e-5
  )
    return "Numerical failure";
  return expected > minimum ? "Valid" : "Invalid";
}
export function combine(statuses) {
  return (
    [
      "Numerical failure",
      "Invalid",
      "Inconclusive",
      "Unsupported",
      "Valid",
    ].find((x) => statuses.includes(x)) ?? "Unsupported"
  );
}
export async function compute(k, request) {
  const start = performance.now(),
    p = validate(request),
    d = design(p);
  const world = k.session((s) => {
    const parts = d.parts.map((part, i) => {
      const tick = performance.now(),
        code = part.id + " = " + part.expr;
      const observation = s.eval(code),
        obj = s.export(part.id);
      const data = mesh(obj);
      const { badEdges, degenerate, volume, components } = data.stats;
      const topology =
        badEdges || degenerate || volume <= 0 || components !== 1
          ? "Invalid"
          : "Valid";
      return {
        ...part,
        operation: i,
        code,
        obj,
        ...data,
        topology,
        observation: observation
          .split("\n")
          .find((x) => x.startsWith("- " + part.id + ":")),
        ms: performance.now() - tick,
      };
    });
    const checks = [];
    if (d.subject) {
      const bounds = (id) => parts.find((a) => a.id === id).stats.bounds;
      for (const side of ["Left", "Right"]) {
        const measured =
          side === "Left"
            ? bounds(d.subject)[0][0] - bounds(side)[1][0]
            : bounds(side)[0][0] - bounds(d.subject)[1][0];
        const expected = (p.w - d.span) / 2 + (side === "Left" ? p.x : -p.x);
        const code = "clearance(" + d.subject + "," + side + ")",
          reply = query(s, code);
        checks.push({
          side,
          subject: d.subject,
          measured,
          expected,
          minimum: d.minimum,
          eps: p.eps,
          code,
          reply,
          status: decision(expected, measured, d.minimum, p.eps, reply),
        });
      }
    }
    return {
      parts,
      checks,
      lint: s.lint(),
      status: combine([
        ...parts.map((a) => a.topology),
        ...checks.map((c) => c.status),
      ]),
    };
  });
  let parent = await sha(JSON.stringify([engine, p]));
  const events = [{ type: "geometry.requested", id: parent, p }];
  for (const part of world.parts) {
    part.hash = await sha(part.obj);
    const id = await sha(parent + part.code + part.hash);
    events.push({
      type: "geometry.created",
      id,
      parent,
      part: part.id,
      code: part.code,
      artifact: part.hash,
      stats: part.stats,
      status: part.topology,
      ms: part.ms,
      observation: part.observation,
    });
    parent = id;
  }
  const hash = await sha(parent + JSON.stringify(world.checks) + world.status);
  events.push({
    type: "constraint.evaluated",
    parent,
    id: hash,
    checks: world.checks,
    status: world.status,
  });
  return { ...world, hash, engine, p, events, ms: performance.now() - start };
}
export function detail(k, part, z, format) {
  return k.session((s) => {
    s.eval(part.code);
    if (format) return s.export(part.id, format);
    return {
      reply: query(s, "section(" + part.id + "," + z + ")"),
      ...contours(part, z),
    };
  });
}
export function diff(a, b) {
  const affected = b.parts.flatMap((n) => {
    const old = a.parts.find((p) => p.id === n.id);
    if (!old) return [{ id: n.id, added: true }];
    return n.hash === old.hash
      ? []
      : [
          {
            id: n.id,
            before: old.stats,
            after: n.stats,
            volumeDelta: n.stats.volume - old.stats.volume,
          },
        ];
  });
  const changes = Object.keys(a.p)
    .filter((k) => b.p[k] !== a.p[k])
    .map((key) => ({ key, from: a.p[key], to: b.p[key] }));
  const constraints = b.checks.map((c, i) => ({
    side: c.side,
    from: a.checks[i]?.status,
    to: c.status,
    delta: c.measured - (a.checks[i]?.measured ?? 0),
  }));
  return {
    baseline: a.hash,
    candidate: b.hash,
    changes,
    affected,
    removed: a.parts
      .filter((o) => !b.parts.some((n) => n.id === o.id))
      .map((o) => o.id),
    constraints,
    introduced: constraints.filter(
      (c) => c.to === "Invalid" && c.from !== "Invalid",
    ),
    resolved: constraints.filter(
      (c) => c.to === "Valid" && c.from === "Invalid",
    ),
  };
}
