export const layers = ["primitives", "semantic", "components", "domain"];
export const nameRule = /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/;
export const prop = (k) => "--ids-" + k.replaceAll(".", "-");
export const link = (s) =>
  typeof s === "string" && s.startsWith("{") && s.endsWith("}")
    ? s.slice(1, -1)
    : null;
const numeric = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;
export const rules = {
  color: (v) => /^#[\da-f]{6}$/i.test(v),
  opacity: (v) => numeric.test(v) && +v <= 1,
  font: (v) =>
    /^[a-zA-Z][\w ,\-]*, (sans-serif|serif|monospace)$/.test(v) &&
    !v.split(",").some((k) => !k.trim()),
  length: (v) =>
    /^\d+(\.\d+)?(px|rem)$/.test(v) &&
    parseFloat(v) <= (v.endsWith("px") ? 48 : 3),
  duration: (v) => /^\d+ms$/.test(v) && parseFloat(v) <= 500,
};
export function compile(groups, decisions) {
  const tokens = Object.create(null);
  for (const layer of layers) {
    if (!groups[layer] || !Object.keys(groups[layer]).length)
      throw Error("Empty layer " + layer);
    for (const [name, t] of Object.entries(groups[layer])) {
      if (!nameRule.test(name) || Object.hasOwn(tokens, name))
        throw Error("Invalid or duplicate name " + name);
      if (
        !t ||
        Object.keys(t).sort().join() !== "decision,type,value" ||
        !Object.hasOwn(decisions, t.decision) ||
        !Object.hasOwn(rules, t.type)
      )
        throw Error("Invalid record " + name);
      if ((layer === "primitives") === !!link(t.value))
        throw Error("Expected literal at L0 or alias at L1–3: " + name);
      tokens[name] = { ...t, layer };
    }
  }
  const { issues } = resolve(tokens);
  if (issues.length) throw Error(issues.join("\n"));
  return tokens;
}
// A failed dependency invalidates that branch only. Never emit unresolved CSS.
export function resolve(tokens, edits = {}) {
  const values = Object.create(null),
    errors = Object.create(null),
    stack = [];
  function visit(k) {
    if (Object.hasOwn(values, k)) return values[k];
    if (errors[k]) throw Error(errors[k]);
    if (stack.includes(k)) throw Error("Cycle: " + [...stack, k].join(" → "));
    if (!Object.hasOwn(tokens, k)) throw Error("Unknown token " + k);
    const t = tokens[k],
      e = Object.hasOwn(edits, k) ? edits[k] : t.value,
      ref = link(e);
    stack.push(k);
    try {
      if (e === null) throw Error("Removed " + k);
      if (typeof e !== "string" || e.length > 160 || e !== e.trim())
        throw Error("Invalid value for " + k);
      if (ref) {
        const target = visit(ref);
        if (tokens[ref].type !== t.type)
          throw Error("Type mismatch " + k + " → " + ref);
        if (layers.indexOf(t.layer) < layers.indexOf(tokens[ref].layer))
          throw Error("Upward reference " + k + " → " + ref);
        return (values[k] = target);
      }
      if (!rules[t.type](e)) throw Error("Invalid " + t.type + " for " + k);
      return (values[k] = e);
    } catch (err) {
      errors[k] = err.message;
      throw err;
    } finally {
      stack.pop();
    }
  }
  for (const k of [
    ...new Set([...Object.keys(tokens), ...Object.keys(edits)]),
  ].sort()) {
    try {
      visit(k);
    } catch (e) {
      errors[k] = e.message;
    }
  }
  return { values, errors, issues: [...new Set(Object.values(errors))] };
}
export function rgba(hex) {
  if (!rules.color(hex)) throw Error("Expected opaque sRGB hex");
  return [
    ...hex
      .slice(1)
      .match(/../g)
      .map((s) => parseInt(s, 16) / 255),
    1,
  ];
}
export function luminance(hex) {
  const [r, g, b] = rgba(hex).map((s) =>
    s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const x = luminance(a) + 0.05,
    y = luminance(b) + 0.05;
  return Math.max(x, y) / Math.min(x, y);
}
export const pairs = [
  ...[
    "text.primary",
    "text.secondary",
    "text.muted",
    "text.heading",
    "accent.interactive",
  ].flatMap((a) =>
    ["surface.canvas", "surface.panel", "surface.overlay"].map((b) => [
      a,
      b,
      4.5,
    ]),
  ),
  ...["specimen.ink", "schedule.miss", "state.completed", "text.secondary"].map(
    (a) => [a, "surface.raised", 4.5],
  ),
  ...["schedule.a", "schedule.b", "timeline.outline"].map((a) => [
    a,
    "timeline.track",
    3,
  ]),
  ["specimen.edge", "surface.raised", 3],
  ["border.default", "surface.overlay", 3],
  ["focus.ring", "surface.overlay", 3],
  ["text.primary", "surface.raised", 4.5],
];
export function checkPairs(values) {
  return pairs.map(([a, b, min]) => {
    const ratio =
      values[a] && values[b] ? contrast(values[a], values[b]) : null;
    return { a, b, min, ratio, pass: ratio >= min };
  });
}
// Forward edges point from input to consumer.
export function graph(tokens, edits, uses, mappings) {
  const edges = [],
    add = (from, to, kind) => edges.push({ from, to, kind });
  for (const [k, t] of Object.entries(tokens)) {
    const ref = link(Object.hasOwn(edits, k) ? edits[k] : t.value);
    if (ref) add(ref, k, "alias");
  }
  for (const [part, keys] of Object.entries(uses)) {
    for (const k of keys) add(k, part, "CSS");
    add(
      part,
      part === "Lab controls" ? "Workspace" : "Trace viewer",
      "registered",
    );
  }
  if (uses["Lab controls"]) add("Workspace", "Design Lab", "registered");
  add("Trace viewer", "Design Lab", "registered");
  for (const [map, part, iface, project] of [
    ["portfolio", "Page palette", "Editorial pages", "Portfolio"],
    ["chronos", "Lane palette", "Workbench", "Chronos Lab"],
  ]) {
    for (const k of new Set(Object.values(mappings[map])))
      add(k, part, "adapter");
    add(part, iface, "declared");
    add(iface, project, "declared");
  }
  return edges;
}
export function reachable(edges, start) {
  const found = new Set(start);
  for (const k of found)
    for (const e of edges) if (e.from === k) found.add(e.to);
  return [...found];
}
