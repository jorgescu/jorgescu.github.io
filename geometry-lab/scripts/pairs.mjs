import { compute } from "../web/compute.mjs";
import { defaults } from "../web/model.mjs";
import { k } from "./local.mjs";
let pairs = [];
for (const w of [56, 51, 46, 48, 48.00002]) {
  const a = await compute(k, { ...defaults("boundary"), w });
  const parts = ["Carriage", "Right"].map((name) => {
    const { obj, hash, stats } = a.parts.find((p) => p.id === name);
    return { name, obj, hash, bounds: stats.bounds };
  });
  pairs.push({ w, hash: a.hash, engine: a.engine, check: a.checks[1], parts });
}
console.log(JSON.stringify(pairs, null, 2));
