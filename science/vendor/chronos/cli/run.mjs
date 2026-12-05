import { readFileSync, statSync } from "node:fs";
import { simulate } from "../packages/scheduler-core/src/simulate.ts";
import { analyze } from "../packages/scheduler-core/src/analysis.ts";
import { validate } from "../packages/scheduler-core/src/validate.ts";
try {
  const batch = process.argv.includes("--batch");
  const path = process.argv.slice(2).find((x) => !x.startsWith("--"));
  const limit = batch ? 8_000_000 : 64_000;
  if (path && statSync(path).size > limit)
    throw Error("File exceeds the input limit.");
  let bytes = 0,
    chunks = [];
  if (!path)
    for await (const chunk of process.stdin) {
      bytes += chunk.length;
      if (bytes > limit) throw Error("Input exceeds the size limit.");
      chunks.push(chunk);
    }
  const input = JSON.parse(
    path ? readFileSync(path, "utf8") : Buffer.concat(chunks).toString("utf8"),
  );
  const one = (v) => ({ ...simulate(v), analysis: analyze(validate(v)) });
  if (batch && (!Array.isArray(input) || input.length > 5000))
    throw Error("Expected up to 5,000 batch cases.");
  if (batch) {
    process.stdout.write("[");
    for (const [i, s] of input.entries())
      process.stdout.write((i ? "," : "") + JSON.stringify(one(s)));
    process.stdout.write("]\n");
  } else console.log(JSON.stringify(one(input), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
