import { rgba, link } from "../core.js";
export function exchange(tokens) {
  const doc = Object.create(null);
  for (const k of Object.keys(tokens).sort()) {
    const { type, value, decision } = tokens[k],
      names = k.split("."),
      leaf = names.pop();
    let parent = doc;
    for (const group of names) {
      parent = parent[group] ??= Object.create(null);
      if (parent.$type) throw Error("Ambiguous token path " + k);
    }
    const convert = {
      color: () => ({
        colorSpace: "srgb",
        components: rgba(value).slice(0, 3),
      }),
      opacity: () => Number(value),
      font: () => value.split(",").map((s) => s.trim()),
      length: () => ({
        value: parseFloat(value),
        unit: value.endsWith("px") ? "px" : "rem",
      }),
      duration: () => ({ value: parseFloat(value), unit: "ms" }),
    };
    parent[leaf] = {
      $type:
        { length: "dimension", opacity: "number", font: "fontFamily" }[type] ??
        type,
      $value: link(value) ? value : convert[type](),
      $description: "IDS decision " + decision,
    };
  }
  return doc;
}
