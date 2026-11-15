import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

async function locate(pathname) {
  const target = resolve(ROOT, `.${decodeURIComponent(pathname)}`);
  if (target !== ROOT && !target.startsWith(ROOT + sep)) {
    return null;
  }
  const info = await stat(target).catch(() => null);
  if (info && info.isDirectory()) {
    const index = join(target, "index.html");
    const indexInfo = await stat(index).catch(() => null);
    return indexInfo ? { file: index, size: indexInfo.size } : null;
  }
  return info && info.isFile() ? { file: target, size: info.size } : null;
}

function plain(response, status, text) {
  response.writeHead(status, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
  response.end(text);
}

export function createStaticServer() {
  return createServer(async (request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      plain(response, 405, "This demo server only serves files. Start the PhoWord API for real answers.");
      return;
    }
    let found = null;
    try {
      found = await locate(new URL(request.url, "http://localhost").pathname);
    } catch (error) {
      found = null;
    }
    if (!found) {
      plain(response, 404, "Not found");
      return;
    }
    response.writeHead(200, {
      "content-type": TYPES[extname(found.file).toLowerCase()] || "application/octet-stream",
      "content-length": found.size,
      "cache-control": "no-store",
    });
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    createReadStream(found.file).pipe(response);
  });
}

export function listen(port = 5173, host = "127.0.0.1") {
  return new Promise((done, fail) => {
    const server = createStaticServer();
    server.once("error", fail);
    server.listen(port, host, () => done(server));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2] || process.env.PORT || 5173);
  const host = process.argv[3] || process.env.HOST || "127.0.0.1";
  try {
    const server = await listen(port, host);
    const shown = host === "0.0.0.0" ? "localhost" : host;
    console.log(`PhoWord is running in demo mode at http://${shown}:${server.address().port}`);
    console.log("Press Ctrl+C to stop.");
  } catch (error) {
    console.error(error.code === "EADDRINUSE" ? `Port ${port} is busy. Try: node tools/serve.mjs ${port + 1}` : error.message);
    process.exit(1);
  }
}
