import { writeFileSync } from "node:fs";
import { compute } from "../web/compute.mjs";
import { agent } from "../web/agent.mjs";
import { defaults, routes } from "../web/model.mjs";
import { k } from "./local.mjs";
const save = (name, x) =>
  writeFileSync(
    "evidence/" + name + ".json",
    JSON.stringify(x, null, 2) + "\n",
  );
const reed = await compute(k, defaults("reed"));
save("datapath", {
  state: reed.hash,
  routes,
  blocks: reed.parts.map(({ id, v, f, hash }) => ({ id, v, f, hash })),
});
save("ledger", (await agent(k)).ledger);
const a = await compute(k, defaults("field"));
save("domain", {
  state: a.hash,
  hash: a.parts[0].hash,
  obj: a.parts[0].obj,
  unit: "mm",
  plane: "z=0",
});
