import { defineConfig } from "vite";
import { execSync } from "node:child_process";

// Build stamp so operators can verify which deploy they are on (ends the
// "is it deployed yet?" back-and-forth without opening DevTools).
function gitShortSha() {
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "";
  }
}

// Source maps are opt-in: they ease debugging but ship readable source and
// bloat the production artifact. Enable locally/staging with VITE_SOURCEMAP=1.
const SOURCEMAP = String(process.env.VITE_SOURCEMAP || "").toLowerCase();
const ENABLE_SOURCEMAP = SOURCEMAP === "1" || SOURCEMAP === "true";

const BUILD_SHA = gitShortSha();
const BUILD_TIME = new Date().toISOString().slice(0, 16) + "Z";

// version.json is fetched with a cache-busting query. Combined with
// serve_viewer.mjs (no-store on index.html + version.json), operators no
// longer wait on a 24h static-site CDN TTL after each push.
/** S1-6 — lab Vite matches serve_viewer PUBLIC_HTML: /notes is Field Notes. */
function fieldNotesPublicPath() {
  const rewrite = (req, _res, next) => {
    const path = String(req.url || "").split("?")[0];
    if (path === "/notes" || path === "/notes/") req.url = "/notes.html";
    next();
  };
  return {
    name: "luxon-field-notes-path",
    configureServer(server) {
      server.middlewares.use(rewrite);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite);
    },
  };
}

function emitVersionJson() {
  return {
    name: "luxon-emit-version-json",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "version.json",
        source: JSON.stringify({ sha: BUILD_SHA, time: BUILD_TIME }),
      });
    },
  };
}

export default defineConfig({
  server: { host: "127.0.0.1", port: 5174, strictPort: false },
  build: {
    outDir: "dist",
    sourcemap: ENABLE_SOURCEMAP,
    // Landing must not modulepreload drawer panel chunks (P5 T3).
    modulePreload: false,
    rollupOptions: {
      output: {
        // Keep the supply-stamp reader off the entry file. Entry gzip never rises.
        manualChunks(id) {
          if (id.replace(/\\/g, "/").endsWith("/snapshot_evidence.js")) return "snapshot_evidence";
          if (id.replace(/\\/g, "/").endsWith("/bid_api_prefix.js")) return "bid_api_prefix";
          // PHASE_40 §4: the open-snapshot state rides the shared state chunk, not the entry.
          if (id.replace(/\\/g, "/").endsWith("/state/open_snapshot.js")) return "bid_api_prefix";
          if (id.replace(/\\/g, "/").endsWith("/state/open_bid.js")) return "bid_api_prefix";
          // NS-61-b: the modality read and the depth model leave the entry.
          if (id.replace(/\\/g, "/").endsWith("/fff_face_read.js")) return "fff_face";
          if (id.replace(/\\/g, "/").endsWith("/fff_depth_stages.js")) return "fff_depth";
        },
      },
    },
  },
  base: "./",
  plugins: [fieldNotesPublicPath(), emitVersionJson()],
  define: {
    __LUXON_BUILD_SHA__: JSON.stringify(BUILD_SHA),
    __LUXON_BUILD_TIME__: JSON.stringify(BUILD_TIME),
  },
});
