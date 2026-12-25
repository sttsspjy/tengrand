// Serves the built samples on this PC only and opens them in the default browser.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { exec } from "node:child_process"; import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist"), port = 3218;
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".avif": "image/avif", ".mp4": "video/mp4", ".woff2": "font/woff2", ".woff": "font/woff", ".bin": "application/octet-stream" };
const open = () => process.argv.includes("--quiet") || exec(`start "" http://127.0.0.1:${port}/`);
http.createServer((req, res) => {
  const f = path.normalize(path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html")));
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404).end(); return; }
  const size = fs.statSync(f).size, h = { "content-type": types[path.extname(f)] ?? "application/octet-stream", "accept-ranges": "bytes", "cache-control": "no-cache" };
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? "");
  if (m) { const a = +m[1], b = Math.min(m[2] ? +m[2] : size - 1, size - 1); if (a > b) { res.writeHead(416).end(); return; } res.writeHead(206, { ...h, "content-range": `bytes ${a}-${b}/${size}`, "content-length": b - a + 1 }); fs.createReadStream(f, { start: a, end: b }).pipe(res); }
  else { res.writeHead(200, { ...h, "content-length": size }); fs.createReadStream(f).pipe(res); }
}).on("error", (e) => { if (e.code === "EADDRINUSE") { open(); setTimeout(() => process.exit(0), 800); } else throw e; }).listen(port, "127.0.0.1", () => { console.log(`Portfolio samples: http://127.0.0.1:${port}/  (close this window to stop)`); open(); });
