/**
 * Post-Open UX for owner STEP: decompose receipt, canvas part chip,
 * auto-open STEP Library. Kept out of main.js / open_snapshot for budget.
 */

import { tr } from "./i18n.js";
import { followRegionDock } from "./layout/region_dock.js";
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import {
  loadPrimaryGltfCanvas,
  probeGltfMeta,
  readOwnerGltfDecomposeProbe,
  readOwnerGltfDecomposeReason,
  readOwnerGltfDecomposeStatus,
  readOwnerGltfFiles,
} from "./primary_gltf_open.js";
import {
  formatOwnerStepDetectLine,
  withDecomposeReason,
} from "./owner_step_decompose_reason.js";
import {
  normalizeOwnerStepFiles,
  orderOwnerStepLibraryEntries,
  unloadOwnerGltfModel,
} from "./owner_step_library_view.js";

const CHIP_STYLE_ID = "luxon-owner-step-chip-styles";
const CHIP_HOST_ID = "luxon_owner_step_chip";
const CHIP_SURFACE_ID = "owner_step_chip";

function followOwnerChip(doc, host) {
  followRegionDock(
    {
      region: "canvas",
      id: CHIP_SURFACE_ID,
      kind: "chip",
      slot: "corner",
      el: host,
      useHidden: false,
      openDatasetKey: "open",
      document: doc,
    },
    host.hidden !== true,
    () => import("./layout/region_manager.js"),
  );
}

/** @type {{ files: ReturnType<typeof normalizeOwnerStepFiles>, index: number }} */
let _session = { files: [], index: 0 };
/** @type {Set<(s: typeof _session) => void>} */
const _listeners = new Set();

/**
 * Short Open receipt — decompose health at a glance.
 * @param {unknown} manifest
 * @returns {string}
 */
export function formatOwnerStepOpenReceipt(manifest) {
  const { assemblies, leaves } = orderOwnerStepLibraryEntries(
    readOwnerGltfFiles(manifest),
  );
  const status = readOwnerGltfDecomposeStatus(manifest);
  const reason = readOwnerGltfDecomposeReason(manifest);
  const detect = formatOwnerStepDetectLine(readOwnerGltfDecomposeProbe(manifest));
  const nLeaf = leaves.length;
  const nAsm = assemblies.length || readOwnerGltfFiles(manifest).length;
  /** @param {string} base */
  const withDetect = (base) => {
    const b = String(base || "").trim();
    if (!detect) return b;
    if (!b) return detect;
    return `${b} · ${detect}`;
  };
  if (nLeaf >= 2 || status === "leaves_minted") {
    return withDetect(
      tr("Open · STEP: full model + {n} parts (browse below)").replace(
        "{n}",
        String(nLeaf || 0),
      ),
    );
  }
  if (status === "decompose_unavailable") {
    return withDetect(
      withDecomposeReason(
        tr("Open · STEP: full model (leaf mint unavailable)"),
        reason || "mint_import_failed",
      ),
    );
  }
  if (nAsm <= 0) return detect || "";
  return withDetect(
    withDecomposeReason(
      tr("Open · STEP: full model (not split into parts)"),
      reason,
    ),
  );
}

export function getOwnerStepBrowseSession() {
  return {
    files: _session.files.slice(),
    index: _session.index,
  };
}

/**
 * @param {{ files?: unknown[], index?: number }} opts
 */
export function setOwnerStepBrowseSession(opts = {}) {
  const files = normalizeOwnerStepFiles(opts.files || []);
  const index = Math.max(
    0,
    Math.min(Math.max(0, files.length - 1), Number(opts.index) || 0),
  );
  _session = { files, index };
  for (const fn of _listeners) {
    try {
      fn(getOwnerStepBrowseSession());
    } catch {
      /* ignore */
    }
  }
}

/** @param {(s: ReturnType<typeof getOwnerStepBrowseSession>) => void} fn */
export function subscribeOwnerStepBrowse(fn) {
  if (typeof fn !== "function") return () => {};
  _listeners.add(fn);
  return () => _listeners.delete(fn);
}

function ensureChipStyles(doc) {
  if (!doc || doc.getElementById(CHIP_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = CHIP_STYLE_ID;
  style.textContent = `
    #${CHIP_HOST_ID} {
      position: fixed;
      left: max(12px, env(safe-area-inset-left, 0px));
      /* Clear the whole bottom stack (strip + Platform Command dock) —
         a hardcoded 72px sat ON the armed dock (field photo 2026-08-27). */
      bottom: max(calc(var(--luxon-shell-bottom-h, 64px) + 8px), env(safe-area-inset-bottom, 0px));
      z-index: 40;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 8px;
      border-radius: 8px;
      border: 1px solid rgba(201, 162, 39, 0.45);
      background: rgba(12, 18, 28, 0.88);
      color: #e8eef8;
      font-size: var(--lux-fs-xs, 0.8rem);
      line-height: 1.3;
      max-width: min(420px, calc(100vw - 24px));
      box-shadow: 0 4px 16px rgba(0,0,0,0.35);
    }
    #${CHIP_HOST_ID}[hidden] { display: none !important; }
    #${CHIP_HOST_ID} .osc-label {
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 240px;
    }
    #${CHIP_HOST_ID} button {
      font-size: var(--lux-fs-xs, 0.8rem);
      padding: 3px 7px;
      border-radius: 5px;
      border: 1px solid #4a5568;
      background: #1a2332;
      color: #e8eef8;
      cursor: pointer;
    }
    #${CHIP_HOST_ID} button:disabled { opacity: 0.4; cursor: default; }
    #${CHIP_HOST_ID} .osc-lib {
      border-color: rgba(201, 162, 39, 0.55);
      color: #f0e6c8;
    }
  `;
  doc.head.appendChild(style);
}

/**
 * @param {{
 *   document?: Document,
 *   getViewer?: () => object|null|undefined,
 *   GLTFLoaderPlugin?: new (viewer: object) => { load: (opts: object) => object },
 *   setStatus?: (s: string) => void,
 *   validateHttpUrl?: (u: string) => string,
 * }} opts
 */
export function mountOwnerStepCanvasChip(opts = {}) {
  const doc = opts.document || document;
  ensureChipStyles(doc);
  let host = doc.getElementById(CHIP_HOST_ID);
  if (!host) {
    host = doc.createElement("div");
    host.id = CHIP_HOST_ID;
    host.dataset.ownerStepChip = "1";
    doc.body.appendChild(host);
  }
  host.replaceChildren();
  host.hidden = true;

  const prev = doc.createElement("button");
  prev.type = "button";
  prev.textContent = "←";
  prev.title = tr("Previous STEP part");
  const label = doc.createElement("span");
  label.className = "osc-label";
  const next = doc.createElement("button");
  next.type = "button";
  next.textContent = "→";
  next.title = tr("Next STEP part");
  const lib = doc.createElement("button");
  lib.type = "button";
  lib.className = "osc-lib";
  lib.textContent = tr("Library");
  host.append(prev, label, next, lib);

  const refresh = () => {
    const { leaves: leafRows, ordered: all } = orderOwnerStepLibraryEntries(
      _session.files,
    );
    if (!all.length) {
      host.hidden = true;
      followOwnerChip(doc, host);
      return;
    }
    host.hidden = false;
    followOwnerChip(doc, host);
    const f = all[Math.min(_session.index, all.length - 1)] || all[0];
    const isLeaf = f?.kind === "leaf";
    if (isLeaf && leafRows.length) {
      const partN =
        leafRows.findIndex(
          (x) => x.gltfUrl === f.gltfUrl && x.name === f.name,
        ) + 1;
      label.textContent = tr("{name} ({n}/{total})")
        .replace("{name}", f.name || f.stem || "part")
        .replace("{n}", String(Math.max(1, partN)))
        .replace("{total}", String(leafRows.length));
      const leafIdx = all.findIndex(
        (x) => x === f || (x.kind === "leaf" && x.gltfUrl === f.gltfUrl),
      );
      const firstLeaf = all.findIndex((x) => x.kind === "leaf");
      const lastLeaf = (() => {
        for (let i = all.length - 1; i >= 0; i--) {
          if (all[i].kind === "leaf") return i;
        }
        return firstLeaf;
      })();
      prev.disabled = leafIdx <= firstLeaf;
      next.disabled = leafIdx >= lastLeaf;
    } else {
      label.textContent = tr("Full model — {name}").replace(
        "{name}",
        f?.name || f?.stem || "assembly",
      );
      const firstLeaf = all.findIndex((x) => x.kind === "leaf" && x.gltfUrl);
      prev.disabled = true;
      next.disabled = firstLeaf < 0;
    }
  };

  const showAt = async (index) => {
    const all = orderOwnerStepLibraryEntries(_session.files).ordered;
    if (!all.length) return;
    const i = Math.max(0, Math.min(all.length - 1, index));
    setOwnerStepBrowseSession({ files: all, index: i });
    const f = all[i];
    if (!f?.gltfUrl) {
      refresh();
      return;
    }
    const viewer =
      typeof opts.getViewer === "function"
        ? opts.getViewer()
        : window.__luxon_viewer__;
    const Plugin = opts.GLTFLoaderPlugin;
    if (!viewer || !Plugin) {
      refresh();
      return;
    }
    opts.setStatus?.(tr("Loading STEP part on canvas…"));
    unloadOwnerGltfModel(viewer);
    const probe = await probeGltfMeta(f.gltfUrl);
    if (probe.error) {
      opts.setStatus?.(
        tr("STEP glTF unavailable — {err}").replace("{err}", probe.error),
      );
      refresh();
      return;
    }
    const leafRows = all.filter((x) => x.kind === "leaf");
    const partIndex =
      f.kind === "leaf"
        ? Math.max(
            0,
            leafRows.findIndex((x) => x.gltfUrl === f.gltfUrl),
          )
        : 0;
    loadPrimaryGltfCanvas({
      viewer,
      GLTFLoaderPlugin: Plugin,
      gltfUrl: f.gltfUrl,
      gltfCount: f.kind === "leaf" ? leafRows.length : 1,
      partIndex,
      partName: f.name || f.stem,
      validateHttpUrl: opts.validateHttpUrl,
      setStatus: opts.setStatus,
      contentLengthBytes: probe.contentLength,
      modelId: "luxonOwnerGltf",
      timingPath: "owner_step",
    });
    refresh();
  };

  prev.addEventListener("click", () => {
    const all = orderOwnerStepLibraryEntries(_session.files).ordered;
    let i = _session.index - 1;
    while (i >= 0 && all[i]?.kind !== "leaf") i -= 1;
    if (i >= 0) void showAt(i);
  });
  next.addEventListener("click", () => {
    const all = orderOwnerStepLibraryEntries(_session.files).ordered;
    if (all[_session.index]?.kind !== "leaf") {
      const firstLeaf = all.findIndex((x) => x.kind === "leaf" && x.gltfUrl);
      if (firstLeaf >= 0) void showAt(firstLeaf);
      return;
    }
    let i = _session.index + 1;
    while (i < all.length && all[i]?.kind !== "leaf") i += 1;
    if (i < all.length) void showAt(i);
  });
  lib.addEventListener("click", () => {
    try {
      eventBus.publish(TOPICS.REQUEST_OPEN_PANEL, {
        id: "components",
        source: "owner_step_chip",
      });
    } catch {
      /* ignore */
    }
  });

  const unsub = subscribeOwnerStepBrowse(refresh);
  refresh();

  return {
    dispose: () => {
      unsub();
      host.hidden = true;
      followOwnerChip(doc, host);
      try {
        host.remove();
      } catch {
        /* ignore */
      }
    },
    showAt,
    refresh,
  };
}

/**
 * After a successful owner-STEP Open: receipt status, chip, open library.
 * @param {{
 *   manifest?: unknown,
 *   viewer?: object,
 *   GLTFLoaderPlugin?: new (viewer: object) => { load: (opts: object) => object },
 *   setStatus?: (s: string) => void,
 *   validateHttpUrl?: (u: string) => string,
 *   openLibrary?: boolean,
 *   document?: Document,
 * }} opts
 */
export function installOwnerStepOpenUx(opts = {}) {
  const files = readOwnerGltfFiles(opts.manifest);
  if (!files.length) return { dispose: () => {} };

  const { assemblies, leaves, ordered } = orderOwnerStepLibraryEntries(files);
  // Match canvas Open (assembly / primary glTF), not first leaf.
  const firstReady = ordered.findIndex((f) => f.gltfUrl);
  const index = Math.max(0, firstReady);
  setOwnerStepBrowseSession({ files: ordered, index });

  const receipt = formatOwnerStepOpenReceipt(opts.manifest);
  const receiptDelay =
    typeof opts.receiptDelayMs === "number" ? opts.receiptDelayMs : 50;
  if (receipt) {
    // After glTF "Loaded…" settles, show decompose health.
    setTimeout(() => {
      try {
        opts.setStatus?.(receipt);
      } catch {
        /* ignore */
      }
    }, receiptDelay);
  }

  const chip = mountOwnerStepCanvasChip({
    document: opts.document,
    getViewer: () => opts.viewer || window.__luxon_viewer__,
    GLTFLoaderPlugin: opts.GLTFLoaderPlugin,
    setStatus: opts.setStatus,
    validateHttpUrl: opts.validateHttpUrl,
  });

  const libraryDelay =
    typeof opts.libraryDelayMs === "number" ? opts.libraryDelayMs : 120;
  if (opts.openLibrary !== false) {
    setTimeout(() => {
      try {
        eventBus.publish(TOPICS.REQUEST_OPEN_PANEL, {
          id: "components",
          source: "owner_step_open",
        });
      } catch {
        /* ignore */
      }
    }, libraryDelay);
  }

  return {
    dispose: () => chip?.dispose?.(),
    receipt,
    leafCount: leaves.length,
    assemblyCount: assemblies.length,
  };
}
