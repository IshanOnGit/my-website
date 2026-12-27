// Local preview: rebuilds when files change. Refresh the browser to see edits.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { watch } from "node:fs";
import path from "node:path";
import { build } from "./build.js";
import { EditorError, handle } from "./lib/editor.js";
import { localStore } from "./lib/local-store.js";

const port = Number(process.env.PORT) || 3000;
const out = path.resolve("dist");
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

await build();

let timer;
const rebuild = () => {
  clearTimeout(timer);
  timer = setTimeout(() => build().catch(console.error), 150);
};
watch("content", { recursive: true }, rebuild);
watch("public", { recursive: true }, rebuild);
watch("site.config.js", rebuild);

// The editor on this computer saves straight to content/, without a login.
const store = localStore(path.resolve("content"));

async function api(req, res, url) {
  const send = (status, data) => {
    res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify(data));
  };
  // Refuse requests that other websites open in your browser could send.
  const local = [`localhost:${port}`, `127.0.0.1:${port}`].includes(req.headers.host);
  if (!local || (req.method !== "GET" && req.headers["x-editor"] !== "1")) return send(403, { error: "Forbidden" });
  try {
    let raw = "";
    req.setEncoding("utf8");
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    send(200, await handle(store, { method: req.method, query: Object.fromEntries(url.searchParams), body }));
  } catch (error) {
    if (!(error instanceof EditorError)) console.error(error);
    send(error.status || 500, { error: error.message });
  }
}

createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/api/content") return api(req, res, url);
  try {
    let file = path.join(out, decodeURIComponent(url.pathname));
    if (file !== out && !file.startsWith(out + path.sep)) throw new Error("outside dist");
    if (!path.extname(file)) file = path.join(file, "index.html");
    const body = await readFile(file);
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404, { "content-type": types[".html"] });
    res.end(await readFile(path.join(out, "404.html")).catch(() => "Not found"));
  }
}).listen(port, "127.0.0.1", () => console.log(`Preview at http://localhost:${port}`));
