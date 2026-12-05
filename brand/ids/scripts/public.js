// The development server and Pages use this same allowlist.
import files from "./public.json" with { type: "json" };
import { readFile } from "node:fs/promises";
const types = {
  html: "text/html",
  css: "text/css",
  js: "text/javascript",
  svg: "image/svg+xml",
  png: "image/png",
};
export async function deliver(route, res, dev = false) {
  const file = route === "/" ? "index.html" : route.slice(1);
  if (!files.includes(file)) return res.writeHead(404).end();
  res.setHeader("Content-Type", types[file.split(".").pop()]);
  const data = await readFile(new URL("../" + file, import.meta.url));
  res.end(
    dev && file === "index.html"
      ? data
          .toString()
          .replace("</body>", '<script defer src="/app.js"></script></body>')
      : data,
  );
}
