import { readFileSync, writeFileSync } from "node:fs";
import { checkPairs, compile, layers, prop, resolve, link } from "../core.js";
import { parts, consumers } from "../components/viewer.js";
const read = (f) => readFileSync(f, "utf8"),
  json = (f) => JSON.parse(read(f + ".json"));
const { version } = json("package");
const decisions = json("references/decisions"),
  mappings = json("adapters/mappings");
const tokens = compile(
  Object.fromEntries(layers.map((n) => [n, json("tokens/" + n)])),
  decisions,
);
const { values } = resolve(tokens);
const failed = checkPairs(values).filter((p) => !p.pass);
if (failed.length) throw Error(JSON.stringify(failed));
const componentCSS = Object.values(parts)
  .map((p) => p.css)
  .join("\n");
const styles = read("lab/style.css") + componentCSS;
if (/#[a-f\d]{3,8}\b|\b(?:rgb|hsl)a?\(/i.test(styles))
  throw Error("Color literal in instrument styles");
for (const name of [...styles.matchAll(/var\(--ids-([\w-]+)/g)]
  .map((m) => m[1].replaceAll("-", "."))
  .concat(...Object.values(mappings).map(Object.values))) {
  if (!tokens[name]) throw Error("Unknown consumer input " + name);
}
function emit(f, data) {
  f = "generated/" + f;
  data += "\n";
  if (process.argv.includes("--check")) {
    if (read(f) !== data) throw Error("Stale " + f);
  } else writeFileSync(f, data);
}
const js = JSON.stringify(values, null, 2);
emit("tokens.json", js);
emit(
  "tokens.ts",
  "export const values = " +
    js +
    " as const\nexport type Token = keyof typeof values",
);
emit("tokens.js", "export const values = " + js);
emit("viewer.css", componentCSS);
const block = (rows) =>
  "/* IDS " + version + " */\n:root {\n" + rows.join("\n") + "\n}";
emit(
  "tokens.css",
  block(
    Object.keys(values)
      .sort()
      .map(
        (k) =>
          "  " +
          prop(k) +
          ": " +
          (link(tokens[k].value)
            ? "var(" + prop(link(tokens[k].value)) + ")"
            : values[k]) +
          ";",
      ),
  ),
);
emit(
  "catalog.js",
  "export default " +
    JSON.stringify({
      version,
      tokens,
      decisions,
      mappings,
      uses: {
        ...consumers(),
        "Lab controls": [
          ...new Set(
            Array.from(
              read("lab/style.css").matchAll(/var\(--ids-([\w-]+)/g),
              (m) => m[1].replaceAll("-", "."),
            ),
          ),
        ],
      },
      trace: json("components/trace"),
    }),
);
for (const [name, map] of Object.entries(mappings)) {
  emit(
    name + ".css",
    block(
      [...new Set(Object.values(map))]
        .map((k) => "  " + prop(k) + ": " + values[k] + ";")
        .concat(
          Object.entries(map).map(
            ([local, k]) => "  " + local + ": var(" + prop(k) + ");",
          ),
        ),
    ),
  );
}
console.log("IDS", version, Object.keys(tokens).length, "tokens");

import { exchange } from "./dtcg.js";
emit("dtcg.json", JSON.stringify(exchange(tokens), null, 2));
