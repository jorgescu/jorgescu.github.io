import { readFileSync } from "node:fs";
import { kernel } from "../web/forma.mjs";
export const bytes = readFileSync(
  process.env.FORMA_WASM ?? "web/local/forma.wasm",
);
export const k = await kernel(bytes);
