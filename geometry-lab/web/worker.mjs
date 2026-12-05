import { url, kernel } from "./forma.mjs";
import { compute, detail } from "./compute.mjs";
import { agent } from "./agent.mjs";
let engine;
async function init() {
  const local = ["127.0.0.1", "localhost"].includes(location.hostname);
  const res = await fetch(local ? "./local/forma.wasm" : url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!res.ok) throw Error("Forma HTTP " + res.status);
  return kernel(await res.arrayBuffer());
}
self.onmessage = async ({ data: { id, op, p, part, z, format, bytes } }) => {
  try {
    engine ??= bytes ? kernel(bytes) : init();
    const k = await engine;
    const result =
      op === "agent"
        ? await agent(k)
        : op === "detail"
          ? detail(k, part, z, format)
          : await compute(k, p);
    self.postMessage({ id, result });
  } catch (e) {
    self.postMessage({ id, error: e.message });
  }
};
