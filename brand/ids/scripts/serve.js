import { createServer } from "node:http";
import { deliver } from "./public.js";
const server = createServer((req, res) =>
  deliver(req.url.split("?")[0], res).catch(() => res.writeHead(500).end()),
);
server.listen(Number(process.env.PORT ?? 8080), "127.0.0.1", () =>
  console.log("http://127.0.0.1:" + server.address().port),
);
