// Node 22+ · one upstream only. Never writes upstream prose.
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  upstream,
  parse,
  diff,
  normalized,
  digest,
  verifySource,
  planChanges,
} from "../catalog.mjs";
const json = async (p) => JSON.parse(await readFile(p));
const args = process.argv.slice(2),
  data = new URL("../data/", import.meta.url);
async function get(url) {
  const res = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw Error("GitHub returned " + res.status);
  const chunks = [];
  let n = 0;
  for await (const c of res.body) {
    n += c.length;
    if (n > 2000000) throw Error("Source too large");
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
const gitHash = (bytes) =>
  createHash("sha1")
    .update("blob " + bytes.length + "\0")
    .update(bytes)
    .digest("hex");
if (args[0] === "--pin") {
  const ref = args[1] || "master";
  if (!/^([a-f0-9]{40}|master)$/.test(ref)) throw Error("Expected commit SHA");
  const api = "https://api.github.com/repos/" + upstream;
  const { sha, commit } = JSON.parse(await get(api + "/commits/" + ref));
  const { sha: blob, content } = JSON.parse(
    await get(api + "/contents/README.md?ref=" + sha),
  );
  const bytes = Buffer.from(content, "base64");
  if (gitHash(bytes) !== blob) throw Error("Blob mismatch");
  console.log(
    JSON.stringify({
      sha,
      date: commit.committer.date,
      blob,
      sha256: await digest(bytes),
    }),
  );
} else if (args[0] === "--terms") {
  console.log(
    JSON.stringify(planChanges(await json(args[1]), await json(args[2]))),
  );
} else {
  const pins = await json(new URL("pins.json", data)),
    plans = await json(new URL("plans.json", data));
  const selected = new Set([...plans.map((x) => x.listing), "fasthook.io"]);
  let last;
  const snapshots = [];
  if (args.length && args.length !== pins.length)
    throw Error("Supply one local README per pin or no arguments");
  for (const [i, pin] of pins.entries()) {
    const bytes = args.length
      ? await readFile(args[i])
      : await get(
          "https://raw.githubusercontent.com/" +
            upstream +
            "/" +
            pin.sha +
            "/README.md",
        );
    if (gitHash(bytes) !== pin.blob) throw Error("Blob mismatch");
    const { rows, counts, duplicates, skipped } = await verifySource(
      bytes,
      pin,
    );
    const record = {
      ...pin,
      counts,
      skipped,
      duplicateGroups: duplicates.length,
      total: rows.length,
      unique: new Set(rows.map((x) => x.id)).size,
      rows: normalized(rows.filter((x) => selected.has(x.id))),
      changes: last ? diff(last, rows) : null,
    };
    if (process.env.LOCAL_INDEX)
      await writeFile(
        process.env.LOCAL_INDEX + "/" + pin.sha + ".json",
        JSON.stringify({ ...record, rows: normalized(rows), duplicates }),
      );
    snapshots.push(record);
    last = rows;
  }
  await writeFile(
    new URL("catalog.json", data),
    JSON.stringify(snapshots, null, 2) + "\n",
  );
}
