/**
 * Production viewer static server — own Cache-Control (sustainable CDN hygiene).
 *
 * DigitalOcean static sites force `s-maxage=86400` and cannot disable edge cache.
 * Serving dist from this tiny Node process lets us:
 *   - index.html + version.json → no-store (operators always see the new shell)
 *   - hashed /assets/* → immutable 1y (safe; filename changes every build)
 *
 * Used by App Platform service `xeokit-viewer` (see .do/app.yaml).
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

/** Compressible text-ish types. Binaries (png/jpg/webp/woff/pdf/xkt/glb) stay identity. */
const GZIP_EXT = new Set([".html", ".js", ".css", ".json", ".svg", ".map", ".md"]);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = path.resolve(__dirname, "..", "dist");

/**
 * @param {string} filePath absolute path under root
 * @param {string} root
 * @returns {string}
 */
export function cacheControlFor(filePath, root = DEFAULT_ROOT) {
  const base = path.basename(filePath);
  const rel = path.relative(root, filePath).split(path.sep).join("/");
  if (base === "index.html" || base === "version.json" || base === "notes.html") {
    return "no-cache, no-store, must-revalidate";
  }
  if (rel.startsWith("assets/")) {
    return "public, max-age=31536000, immutable";
  }
  // Brand / manuals / misc — short CDN TTL; still revalidates after deploy.
  return "public, max-age=300, must-revalidate";
}

/**
 * @param {string} urlPath
 * @returns {string}
 */
export function contentTypeFor(urlPath) {
  const ext = path.extname(urlPath).toLowerCase();
  const map = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".map": "application/json",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
    ".pdf": "application/pdf",
  };
  return map[ext] || "application/octet-stream";
}

/** Operator app is `/` + query. Unknown paths are 404, not a fake SPA page. */
const SPA_PATHS = new Set(["/", ""]);

/** Public Field Notes landing — not the operator SPA. */
const PUBLIC_HTML = {
  "/notes": "notes.html",
  "/notes.html": "notes.html",
};

/**
 * Resolve URL path to a file under root.
 * @param {string} urlPath
 * @param {string} root
 * @returns {{ filePath: string, status: number }|null}
 */
export function resolveViewerPath(urlPath, root = DEFAULT_ROOT) {
  let raw = String(urlPath || "/").split("?")[0].split("#")[0];
  try {
    raw = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (!raw.startsWith("/")) raw = `/${raw}`;
  // Block path escape.
  const candidate = path.normalize(path.join(root, raw));
  if (!candidate.startsWith(root)) return null;

  if (SPA_PATHS.has(raw)) {
    const index = path.join(root, "index.html");
    return fs.existsSync(index) ? { filePath: index, status: 200 } : null;
  }

  const publicHtml = PUBLIC_HTML[raw];
  if (publicHtml) {
    const filePath = path.join(root, publicHtml);
    return fs.existsSync(filePath) ? { filePath, status: 200 } : null;
  }

  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return { filePath: candidate, status: 200 };
  }

  const ext = path.extname(raw);
  if (ext && ext !== ".html") return null;

  const notFound = path.join(root, "404.html");
  if (fs.existsSync(notFound) && fs.statSync(notFound).isFile()) {
    return { filePath: notFound, status: 404 };
  }
  return null;
}

/**
 * @param {{ root?: string, port?: number }} [opts]
 * @returns {http.Server}
 */
export function createViewerServer(opts = {}) {
  const root = opts.root || DEFAULT_ROOT;
  const server = http.createServer((req, res) => {
    const method = String(req.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD", "Cache-Control": "no-store" });
      res.end("Method Not Allowed");
      return;
    }

    const resolved = resolveViewerPath(req.url || "/", root);
    if (!resolved) {
      res.writeHead(404, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end("Not Found");
      return;
    }

    const { filePath, status } = resolved;
    const headers = {
      "Content-Type": contentTypeFor(filePath),
      "Cache-Control": cacheControlFor(filePath, root),
      "X-Content-Type-Options": "nosniff",
    };

    if (method === "HEAD") {
      res.writeHead(status, headers);
      res.end();
      return;
    }

    fs.readFile(filePath, (err, buf) => {
      if (err) {
        res.writeHead(500, { "Cache-Control": "no-store" });
        res.end("Error");
        return;
      }
      let body = buf;
      const ext = path.extname(filePath).toLowerCase();
      const accept = String(req.headers["accept-encoding"] || "").toLowerCase();
      if (accept.includes("gzip") && GZIP_EXT.has(ext)) {
        try {
          body = zlib.gzipSync(buf);
          headers["Content-Encoding"] = "gzip";
          headers["Vary"] = "Accept-Encoding";
        } catch {
          body = buf;
        }
      }
      headers["Content-Length"] = String(body.length);
      res.writeHead(status, headers);
      res.end(body);
    });
  });

  if (opts.port != null) {
    server.listen(opts.port);
  }
  return server;
}

function main() {
  const port = Number(process.env.PORT || process.env.HTTP_PORT || 8080);
  const root = process.env.LUXON_VIEWER_ROOT || DEFAULT_ROOT;
  if (!fs.existsSync(root)) {
    process.stderr.write(
      `[serve_viewer] dist missing: ${root} (run npm run build first)\n`,
    );
    process.exit(1);
  }
  const server = createViewerServer({ root });
  server.listen(port, "0.0.0.0", () => {
    process.stderr.write(`[serve_viewer] listening on :${port} root=${root}\n`);
  });
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) main();
