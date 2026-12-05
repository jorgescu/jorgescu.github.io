// Local QA only. Rebuild in memory on refresh and never serve the checkout.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { context } from "esbuild";

if (process.env.NODE_ENV && process.env.NODE_ENV !== "development") {
  throw new Error("Design Lab dev requires NODE_ENV=development or unset");
}
process.env.NODE_ENV = "development";
// These exported Request/Response handlers have no Next.js runtime dependency.
// Import after setting NODE_ENV. Scootch keeps its store under process.cwd().
const notes = await import("scootch/next");
const ctx = await context({
  absWorkingDir: resolve(import.meta.dirname, ".."),
  entryPoints: { app: "dev/entry.jsx" },
  outdir: "dist",
  write: false,
  bundle: true,
  target: "es2022",
  define: { "process.env.NODE_ENV": '"development"' },
});
await ctx.rebuild(); // Fail before listening if the development graph doesn't compile.

import { deliver } from "../scripts/public.js";
async function annotate(req, res, origin) {
  const { method } = req;
  if (!["GET", "POST", "PATCH", "DELETE"].includes(method)) {
    return res.writeHead(405).end();
  }
  let body;
  if (method !== "GET") {
    const chunks = [];
    let length = 0;
    for await (const chunk of req) {
      length += chunk.length;
      if (length > 5_000_000) return res.writeHead(413).end();
      chunks.push(chunk);
    }
    body = Buffer.concat(chunks).toString("utf8");
    let change;
    try {
      change = JSON.parse(body);
    } catch {
      return res.writeHead(400).end();
    }
    // The upstream API can forward notes to arbitrary URLs. Keep QA local.
    if (change?.webhook) return res.writeHead(403).end();
    if (typeof change?.id !== "string" || !change.id)
      return res.writeHead(400).end();
  }

  // Upstream treats unreadable JSON as an empty list. Don't overwrite damaged notes.
  try {
    if (
      !Array.isArray(JSON.parse(await readFile(".notes/notes.json", "utf8")))
    ) {
      throw new Error("Expected an array");
    }
  } catch (error) {
    if (error.code !== "ENOENT")
      return res.writeHead(409).end("Check .notes/notes.json");
  }
  const response = await notes[method](
    new Request(origin + req.url, {
      method,
      headers: req.headers,
      body,
    }),
  );
  res.writeHead(response.status, { "Content-Type": "application/json" });
  res.end(await response.text());
}

const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "frame-ancestors 'none'; connect-src 'self'",
  );
  const host = "127.0.0.1:" + server.address().port;
  const origin = "http://" + host;
  const site = req.headers["sec-fetch-site"];
  if (
    req.headers.host !== host ||
    (req.headers.origin && req.headers.origin !== origin) ||
    (site && site !== "none" && site !== "same-origin")
  ) {
    return res.writeHead(403).end();
  }
  const route = req.url.split("?")[0];
  try {
    if (route === "/api/notes") return await annotate(req, res, origin);
    if (req.method !== "GET") return res.writeHead(405).end();
    if (route !== "/app.js") return await deliver(route, res, true);
    const { outputFiles } = await ctx.rebuild();
    res.setHeader("Content-Type", "text/javascript");
    res.end(
      outputFiles.find((file) => basename(file.path) === route.slice(1))
        .contents,
    );
  } catch {
    res.writeHead(500).end("Check the dev build and local note store.");
  }
});
server.listen(Number(process.env.PORT ?? 5173), "127.0.0.1", () => {
  console.log("Design Lab QA http://127.0.0.1:" + server.address().port);
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    server.close();
    ctx.dispose();
  });
}
