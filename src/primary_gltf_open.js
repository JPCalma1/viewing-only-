/**
 * Open a snapshot whose 3D is owner STEP→glTF (no XKT).
 *
 * Manifest contract: `viewer.primaryGltfUrls[]` (HTTPS .glb/.gltf). When
 * Versions → Open soft-opens with empty `primaryXktUrls`, the boot path
 * loads the first glTF into the canvas and marks geometry ready so status
 * is **Loaded**, not **Opened — no 3D**.
 */

import { geometryUrlInScope, manifestScopePrefix } from "./geometry_scope.js";
import { showSceneLoadError, clearSceneLoadError } from "./scene_load_error.js";
import {
  beginSceneLoadMark,
  endSceneLoadMark,
  cancelSceneLoadMark,
} from "./scene/scene_load_timing.js";
import { fitViewerCanvas } from "./viewer_canvas_fit.js";
import { fitGltfModelInView } from "./viewer_gltf_frustum.js";

export { geometryUrlInScope as gltfUrlInScope, manifestScopePrefix } from "./geometry_scope.js";

/**
 * @param {unknown} manifest
 * @returns {string[]}
 */
export function readPrimaryGltfUrls(manifest) {
  const v = manifest && typeof manifest === "object" ? manifest.viewer : null;
  if (!v || typeof v !== "object") return [];
  const urls = Array.isArray(v.primaryGltfUrls) ? v.primaryGltfUrls : [];
  const scope = manifestScopePrefix(manifest);
  return urls
    .map((u) => (typeof u === "string" ? u.trim() : ""))
    .filter((u) => u && geometryUrlInScope(u, scope));
}

/**
 * @param {unknown} manifest
 * @returns {string}
 */
export function readOwnerGltfSkipReason(manifest) {
  const v = manifest && typeof manifest === "object" ? manifest.viewer : null;
  const og = v && typeof v === "object" ? v.ownerGltf : null;
  if (!og || typeof og !== "object") return "";
  return String(og.skipReason || "").trim();
}

/**
 * @param {unknown} manifest
 * @returns {string} leaves_minted | assembly_only | decompose_unavailable | ""
 */
export function readOwnerGltfDecomposeStatus(manifest) {
  const v = manifest && typeof manifest === "object" ? manifest.viewer : null;
  const og = v && typeof v === "object" ? v.ownerGltf : null;
  if (!og || typeof og !== "object") return "";
  return String(og.decomposeStatus || "").trim();
}

/**
 * Closed mint failure/success reason from publish
 * (``viewer.ownerGltf.decomposeReason``).
 * @param {unknown} manifest
 * @returns {string}
 */
export function readOwnerGltfDecomposeReason(manifest) {
  const v = manifest && typeof manifest === "object" ? manifest.viewer : null;
  const og = v && typeof v === "object" ? v.ownerGltf : null;
  if (!og || typeof og !== "object") return "";
  return String(og.decomposeReason || "").trim();
}

/**
 * Process-time assembly probe counts from publish
 * (``viewer.ownerGltf.xcafNodeCount`` / tessellated / uploaded).
 * @param {unknown} manifest
 * @returns {{
 *   xcafNodeCount: number,
 *   tessellatedLeafCount: number,
 *   leafGlbMinted: number,
 *   leafGlbUploaded: number,
 * }}
 */
export function readOwnerGltfDecomposeProbe(manifest) {
  const v = manifest && typeof manifest === "object" ? manifest.viewer : null;
  const og = v && typeof v === "object" ? v.ownerGltf : null;
  const n = (raw) => {
    const v = Number(raw);
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  };
  if (!og || typeof og !== "object") {
    return {
      xcafNodeCount: 0,
      tessellatedLeafCount: 0,
      leafGlbMinted: 0,
      leafGlbUploaded: 0,
    };
  }
  return {
    xcafNodeCount: n(og.xcafNodeCount),
    tessellatedLeafCount: n(og.tessellatedLeafCount),
    leafGlbMinted: n(og.leafGlbMinted),
    leafGlbUploaded: n(og.leafGlbUploaded),
  };
}

/**
 * True when the open snapshot was published BEFORE the leaf-mint / part-split
 * runner fix (pre-`7bd0c46`, ~2026-08-10): geometry exists but there are no
 * leaf rows, no decompose stamps, and all probe counts are zero. Such a
 * snapshot can never mint part_types — the honest fix is Re-Process, not
 * "keep climbing". A post-fix `assembly_only` kit DOES carry stamps and is
 * genuinely unsplittable; do not confuse the two.
 * @param {unknown} manifest
 * @returns {boolean}
 */
export function isPreSplitOwnerGltf(manifest) {
  const files = readOwnerGltfFiles(manifest);
  if (!files.length) return false;
  if (files.some((f) => f.kind === "leaf")) return false;
  if (readOwnerGltfDecomposeStatus(manifest)) return false;
  if (readOwnerGltfDecomposeReason(manifest)) return false;
  // A publish that wrote the split probe (even all zeros) came from split-aware code: Re-Process would
  // give the same answer, so it is not "pre-split" (2026-10-28 field loop: Re-Process → Open forever).
  const og = manifest?.viewer?.ownerGltf;
  if (og && typeof og === "object" && "xcafNodeCount" in og) return false;
  const probe = readOwnerGltfDecomposeProbe(manifest);
  return (
    probe.xcafNodeCount === 0 &&
    probe.tessellatedLeafCount === 0 &&
    probe.leafGlbMinted === 0 &&
    probe.leafGlbUploaded === 0
  );
}

/**
 * Owner STEP Library rows from ``viewer.ownerGltf.files`` (or derived from
 * ``primaryGltfUrls`` when files meta is absent — older publishes).
 * @param {unknown} manifest
 * @returns {{ name: string, stem: string, stepRelPath: string, gltfUrl: string, kind: string, parentName: string }[]}
 */
export function readOwnerGltfFiles(manifest) {
  const v = manifest && typeof manifest === "object" ? manifest.viewer : null;
  if (!v || typeof v !== "object") return [];
  const og = v.ownerGltf && typeof v.ownerGltf === "object" ? v.ownerGltf : null;
  const rawFiles = og && Array.isArray(og.files) ? og.files : null;
  if (rawFiles && rawFiles.length) {
    return rawFiles
      .map((f) => {
        if (!f || typeof f !== "object") return null;
        const name = String(f.name || "").trim();
        const gltfUrl = String(f.gltfUrl || "").trim();
        const stepRelPath = String(f.stepRelPath || "").trim();
        const stem =
          String(f.stem || "").trim() ||
          (name ? name.replace(/\.(stp|step)$/i, "") : "part");
        if (!name && !gltfUrl && !stepRelPath) return null;
        if (gltfUrl && !geometryUrlInScope(gltfUrl, manifestScopePrefix(manifest))) return null;
        let kind = String(f.kind || "").trim().toLowerCase();
        if (kind !== "assembly" && kind !== "leaf") {
          kind =
            gltfUrl.includes("_leaves/") || gltfUrl.includes("/leaves/")
              ? "leaf"
              : "assembly";
        }
        return {
          name: name || stepRelPath.split("/").pop() || stem,
          stem,
          stepRelPath,
          gltfUrl,
          kind,
          parentName: String(f.parentName || "").trim(),
        };
      })
      .filter(Boolean);
  }
  return readPrimaryGltfUrls(manifest).map((url) => {
    const leaf = url.split("/").pop() || "part.glb";
    return {
      name: leaf,
      stem: leaf.replace(/\.(glb|gltf)$/i, ""),
      stepRelPath: "",
      gltfUrl: url,
      kind: "assembly",
      parentName: "",
    };
  });
}

/**
 * Timeout for owner STEP→glTF canvas load. Small kits stay snappy; large
 * large-project GLBs (~200 MiB) need minutes on typical office links.
 * @param {number} [contentLengthBytes]
 * @param {{ baseMs?: number, perMbMs?: number, maxMs?: number }} [opts]
 * @returns {number}
 */
export function gltfLoadTimeoutMs(contentLengthBytes = 0, opts = {}) {
  const base = Number(opts.baseMs) > 0 ? Number(opts.baseMs) : 45_000;
  const perMb = Number(opts.perMbMs) > 0 ? Number(opts.perMbMs) : 900;
  const max = Number(opts.maxMs) > 0 ? Number(opts.maxMs) : 300_000;
  const bytes = Number(contentLengthBytes) || 0;
  if (bytes <= 0) return base;
  const mb = bytes / (1024 * 1024);
  return Math.min(max, Math.max(base, Math.ceil(base + mb * perMb)));
}

/**
 * Best-effort HEAD/GET probe before xeokit fetch — CORS / 404 / size honesty.
 * @param {string} url
 * @param {(u: string, init?: RequestInit) => Promise<Response>} [fetchFn]
 * @returns {Promise<{ error: string, contentLength: number }>}
 */
export async function probeGltfMeta(url, fetchFn = fetch) {
  const u = String(url || "").trim();
  if (!u) return { error: "missing glTF URL", contentLength: 0 };
  try {
    let r = await fetchFn(u, { method: "HEAD", mode: "cors", cache: "no-store" });
    let ranged = false;
    if (r.status === 405 || r.status === 501) {
      ranged = true;
      r = await fetchFn(u, {
        method: "GET",
        mode: "cors",
        cache: "no-store",
        headers: { Range: "bytes=0-0" },
      });
    }
    // Chromium logs an unread response as aborted (status 0) beside
    // xeokit's own load. Read the empty HEAD / one-byte Range body; a GET
    // that ignored Range (200, whole file) is left for the loader.
    if (!ranged || r.status !== 200) {
      try {
        await r.arrayBuffer?.();
      } catch {
        /* the status and headers already answered */
      }
    }
    const len = Number(r.headers?.get?.("content-length") || 0) || 0;
    // Range responses may expose total size via Content-Range: bytes 0-0/N
    let contentLength = len;
    if (!contentLength) {
      const cr = String(r.headers?.get?.("content-range") || "");
      const m = /\/(\d+)\s*$/.exec(cr);
      if (m) contentLength = Number(m[1]) || 0;
    }
    if (r.ok || r.status === 206) return { error: "", contentLength };
    return { error: `HTTP ${r.status}`, contentLength };
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : String(e || "network error"),
      contentLength: 0,
    };
  }
}

/**
 * Best-effort HEAD/GET probe before xeokit fetch — CORS / 404 honesty.
 * @param {string} url
 * @param {(u: string, init?: RequestInit) => Promise<Response>} [fetchFn]
 * @returns {Promise<string>} empty when ok, else human reason
 */
export async function probeGltfUrl(url, fetchFn = fetch) {
  const meta = await probeGltfMeta(url, fetchFn);
  return meta.error;
}

/**
 * @param {{
 *   viewer: object,
 *   GLTFLoaderPlugin: new (viewer: object) => { load: (opts: object) => object },
 *   gltfUrl: string,
 *   gltfCount?: number,
 *   validateHttpUrl?: (u: string) => string,
 *   markGeometryReady?: () => void,
 *   markGeometryFailed?: () => void,
 *   setStatus?: (s: string) => void,
 *   onRetry?: () => void,
 *   modelId?: string,
 *   contentLengthBytes?: number,
 *   loadTimeoutMs?: number,
 *   timingPath?: "gltf"|"owner_step",
 *   timingId?: string,
 * }} opts
 * @returns {{ model: object|null, gltfUrl: string }}
 */
export function loadPrimaryGltfCanvas(opts = {}) {
  const {
    viewer,
    GLTFLoaderPlugin,
    gltfUrl,
    gltfCount = 1,
    validateHttpUrl,
    markGeometryReady,
    markGeometryFailed,
    setStatus,
    onRetry,
    modelId = "luxonOwnerGltf",
    contentLengthBytes = 0,
    loadTimeoutMs,
    partIndex = 0,
    partName = "",
    timingPath = "gltf",
    timingId = "",
  } = opts;
  if (!viewer || !GLTFLoaderPlugin || !gltfUrl) {
    markGeometryFailed?.();
    return { model: null, gltfUrl: "" };
  }
  let src = String(gltfUrl);
  try {
    if (typeof validateHttpUrl === "function") {
      src = validateHttpUrl(src);
    }
  } catch (e) {
    setStatus?.(
      `glTF URL rejected: ${e instanceof Error ? e.message : String(e)}`,
    );
    markGeometryFailed?.();
    return { model: null, gltfUrl: "" };
  }
  try {
    viewer.__luxonLanding?.dismiss?.();
  } catch {
    /* ignore */
  }
  try {
    document.body.classList.remove("luxon-landing");
  } catch {
    /* ignore */
  }
  try {
    clearSceneLoadError();
  } catch {
    /* ignore */
  }
  try {
    fitViewerCanvas(viewer);
  } catch {
    /* ignore */
  }

  const n = Math.max(1, Number(gltfCount) || 1);
  const idx = Math.max(0, Number(partIndex) || 0);
  const label = String(partName || "").trim();
  const bytes = Number(contentLengthBytes) || 0;
  const mb = bytes > 0 ? bytes / (1024 * 1024) : 0;
  // Canvas load ≠ axonometric BOQ components — STEP Library list still owns nav.
  const loadedMsg =
    n > 1
      ? `Loaded — STEP library · ${label || `part ${idx + 1}`} (${idx + 1} of ${n})`
      : "Loaded — STEP on canvas (glTF)";
  const loadingMsg =
    mb >= 40
      ? `Loading large STEP preview (${Math.round(mb)} MiB) — timing depends on file size…`
      : n > 1
        ? `Loading STEP library · ${label || `part ${idx + 1}`} (${idx + 1} of ${n})…`
        : "Loading STEP preview (glTF)…";
  setStatus?.(loadingMsg);

  const _fit = (m) => {
    const fly = () => {
      try {
        fitViewerCanvas(viewer);
      } catch {
        /* layout is best-effort */
      }
      // mm-scale STEP: expand near/far BEFORE flyTo or the mesh is
      // clipped out and the canvas stays black ("Loaded" but empty).
      try {
        fitGltfModelInView(viewer, m);
      } catch {
        /* ignore */
      }
    };
    try {
      requestAnimationFrame(() => requestAnimationFrame(fly));
    } catch {
      fly();
    }
  };

  // NS-225: one B5 mark per canvas load, load_ms from this load's start.
  const _timingKind = timingPath === "owner_step" ? "owner_step" : "gltf";
  const _timingSceneId =
    String(timingId || "").trim() ||
    src.split("/").pop()?.replace(/\.[^.]+$/, "") ||
    modelId;
  const _finishTiming = () => {
    try {
      const mark = endSceneLoadMark(_timingSceneId, _timingKind);
      if (mark?.consoleLine) console.info(mark.consoleLine);
    } catch {
      /* timing is best-effort */
    }
  };
  const _cancelTiming = () => {
    try {
      cancelSceneLoadMark(_timingSceneId, _timingKind);
    } catch {
      /* timing is best-effort */
    }
  };
  beginSceneLoadMark(_timingSceneId, _timingKind);
  const _fail = (detail, context = null) => {
    _cancelTiming();
    markGeometryFailed?.();
    setStatus?.(`STEP glTF failed to load — ${detail || "try Request reprocess."}`);
    if (!context) {
      // A failed download hides its status; ask the file once, then say the real reason.
      import("./scene_file_probe.js")
        .then((m) => (m.looksLikeDownloadFailure(detail) ? m.probeSceneFile(src) : null))
        .then((found) => found && _fail(detail, found))
        .catch(() => {});
    }
    try {
      showSceneLoadError({
        sceneLabel: "STEP glTF",
        context: context || { status: 0, detail: String(detail || "load failed") },
        onRetry:
          typeof onRetry === "function"
            ? onRetry
            : () => {
                try {
                  window.location.reload();
                } catch {
                  /* ignore */
                }
              },
        onBack: () => {
          try {
            window.eventBus?.publish?.("request:open_panel", { id: "versions" });
          } catch {
            /* ignore */
          }
        },
      });
    } catch {
      /* card is best-effort */
    }
  };

  const GLTF_LOAD_TIMEOUT_MS =
    Number(loadTimeoutMs) > 0
      ? Number(loadTimeoutMs)
      : gltfLoadTimeoutMs(bytes);
  let settled = false;
  let timer = null;
  const _settle = (fn) => {
    if (settled) return;
    settled = true;
    if (timer) {
      try {
        clearTimeout(timer);
      } catch {
        /* ignore */
      }
      timer = null;
    }
    fn();
  };
  timer = setTimeout(() => {
    _settle(() =>
      _fail(
        mb >= 40
          ? `timeout — large model (${Math.round(mb)} MiB) took too long (try Open in new tab on a faster link, or Process a smaller STEP)`
          : "timeout — model took too long (try Request reprocess or Open in new tab)",
      ),
    );
  }, GLTF_LOAD_TIMEOUT_MS);

  try {
    const loader = new GLTFLoaderPlugin(viewer);
    const model = loader.load({ id: modelId, src });
    if (model && typeof model.on === "function") {
      model.on("loaded", () => {
        _settle(() => {
          markGeometryReady?.();
          _fit(model);
          setStatus?.(loadedMsg);
          _finishTiming();
        });
      });
      model.on("error", (err) => {
        _settle(() =>
          _fail(err instanceof Error ? err.message : String(err || "error")),
        );
      });
    } else {
      _settle(() => {
        markGeometryReady?.();
        _fit(model);
        setStatus?.(loadedMsg);
        _finishTiming();
      });
    }
    return { model, gltfUrl: src };
  } catch (e) {
    _settle(() => _fail(e instanceof Error ? e.message : String(e)));
    return { model: null, gltfUrl: src };
  }
}
