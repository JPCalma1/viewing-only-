/**
 * Owner STEP Library bank — list uploaded .stp/.step parts and view
 * one-by-one on the canvas (glTF). Honest geometry bank, not fake BOQ rows.
 */

import { tr } from "./i18n.js";
import { pathwayButton } from "./pathway_button.js";
import {
  isPreSplitOwnerGltf,
  loadPrimaryGltfCanvas,
  probeGltfMeta,
  readOwnerGltfDecomposeProbe,
  readOwnerGltfDecomposeReason,
  readOwnerGltfDecomposeStatus,
  readOwnerGltfFiles,
} from "./primary_gltf_open.js";
import {
  formatOwnerStepDecomposeReasonLabel,
  formatOwnerStepDetectLine,
  withDecomposeReason,
} from "./owner_step_decompose_reason.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import { REPROCESS_IN_VERSIONS_LABEL } from "./opened_climb_pathways.js";
import { viewerNotReadyStatus } from "./owner_step_viewer_ready.js";
import {
  isOwnerGltfMintPending,
  mintPendingLine,
  mintPendingRefreshLabel,
} from "./owner_step_mint_pending.js";
import { refreshOpenSnapshotForMint } from "./owner_step_check_again.js";
import {
  OCC_DROPLET_LINE,
  isOwnerStepOccBlockedFromManifest,
} from "./owner_step_occ_honesty.js";

const STYLE_ID = "luxon-owner-step-library-styles";

/**
 * @param {unknown} file
 * @returns {{ name: string, stem: string, stepRelPath: string, gltfUrl: string, kind: string, parentName: string }}
 */
export function normalizeOwnerStepFile(file) {
  const f = file && typeof file === "object" ? file : {};
  const name = String(f.name || "").trim();
  const gltfUrl = String(f.gltfUrl || "").trim();
  const stepRelPath = String(f.stepRelPath || "").trim();
  const gltfLeaf = gltfUrl ? gltfUrl.split("/").pop() || "" : "";
  const stem =
    String(f.stem || "").trim() ||
    (name ? name.replace(/\.(stp|step)$/i, "") : "") ||
    (gltfLeaf ? gltfLeaf.replace(/\.(glb|gltf)$/i, "") : "") ||
    "part";
  let kind = String(f.kind || "").trim().toLowerCase();
  if (kind !== "assembly" && kind !== "leaf") {
    kind =
      gltfUrl.includes("_leaves/") || gltfUrl.includes("/leaves/")
        ? "leaf"
        : "assembly";
  }
  return {
    name: name || (stepRelPath.split("/").pop() || stem),
    stem,
    stepRelPath,
    gltfUrl,
    kind,
    parentName: String(f.parentName || "").trim(),
  };
}

/**
 * @param {unknown[]} files
 * @returns {ReturnType<typeof normalizeOwnerStepFile>[]}
 */
export function normalizeOwnerStepFiles(files) {
  if (!Array.isArray(files)) return [];
  return files.map(normalizeOwnerStepFile).filter((f) => f.name || f.gltfUrl);
}

/**
 * Pin assemblies as Full model, then leaf parts (browse order).
 * @param {ReturnType<typeof normalizeOwnerStepFile>[]} files
 */
export function orderOwnerStepLibraryEntries(files) {
  const list = normalizeOwnerStepFiles(files);
  const assemblies = list.filter((f) => f.kind !== "leaf");
  const leaves = list.filter((f) => f.kind === "leaf");
  return {
    assemblies,
    leaves,
    ordered: [...assemblies, ...leaves],
  };
}

/**
 * Match leaf.parentName to an assembly name / stem (case-insensitive).
 * @param {ReturnType<typeof normalizeOwnerStepFile>} leaf
 * @param {ReturnType<typeof normalizeOwnerStepFile>} assembly
 */
export function leafBelongsToAssembly(leaf, assembly) {
  const p = String(leaf?.parentName || "")
    .trim()
    .toLowerCase()
    .replace(/\.(stp|step)$/i, "");
  if (!p) return false;
  const name = String(assembly?.name || "")
    .trim()
    .toLowerCase()
    .replace(/\.(stp|step)$/i, "");
  const stem = String(assembly?.stem || "")
    .trim()
    .toLowerCase()
    .replace(/\.(stp|step)$/i, "");
  return Boolean(p && (p === name || p === stem));
}

/**
 * Nest leaves under Full model by parentName; orphans stay flat.
 * Indices are into `ordered` (assemblies first, then leaves).
 * @param {unknown[]} files
 * @returns {{
 *   assemblies: ReturnType<typeof normalizeOwnerStepFile>[],
 *   leaves: ReturnType<typeof normalizeOwnerStepFile>[],
 *   ordered: ReturnType<typeof normalizeOwnerStepFile>[],
 *   groups: Array<{ assembly: ReturnType<typeof normalizeOwnerStepFile>, assemblyIndex: number, children: Array<{ file: ReturnType<typeof normalizeOwnerStepFile>, index: number }> }>,
 *   orphans: Array<{ file: ReturnType<typeof normalizeOwnerStepFile>, index: number }>,
 * }}
 */
export function groupOwnerStepLibraryByParent(files) {
  const { assemblies, leaves, ordered } = orderOwnerStepLibraryEntries(files);
  /** @type {Set<number>} */
  const claimed = new Set();
  const groups = assemblies.map((assembly, assemblyIndex) => {
    /** @type {Array<{ file: ReturnType<typeof normalizeOwnerStepFile>, index: number }>} */
    const children = [];
    leaves.forEach((leaf, li) => {
      const index = assemblies.length + li;
      if (claimed.has(index)) return;
      if (!leafBelongsToAssembly(leaf, assembly)) return;
      claimed.add(index);
      children.push({ file: leaf, index });
    });
    return { assembly, assemblyIndex, children };
  });
  const orphans = leaves
    .map((file, li) => ({ file, index: assemblies.length + li }))
    .filter(({ index }) => !claimed.has(index));
  return { assemblies, leaves, ordered, groups, orphans };
}

/**
 * One-line truth for operators (under a second to read).
 * @param {{ assemblies?: unknown[], leaves?: unknown[], decomposeStatus?: string, decomposeReason?: string }} state
 */
export function formatOwnerStepTruthLine(state = {}) {
  const assemblies = Array.isArray(state.assemblies) ? state.assemblies : [];
  const leaves = Array.isArray(state.leaves) ? state.leaves : [];
  const nAsm = assemblies.length;
  const nLeaf = leaves.length;
  const reason = String(state.decomposeReason || "").trim();
  if (nLeaf >= 2) {
    return tr("Canvas: whole assembly · Library: {n} parts · browse ↓").replace(
      "{n}",
      String(nLeaf),
    );
  }
  if (nAsm <= 1) {
    return withDecomposeReason(
      tr("Canvas: whole assembly · Library: 1 file (not split)"),
      reason,
    );
  }
  return withDecomposeReason(
    tr("Canvas: STEP files · Library: {n} files (not split)").replace(
      "{n}",
      String(nAsm),
    ),
    reason,
  );
}

function ensureStyles(doc) {
  if (!doc || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .owner-step-lib {
      margin: 0 0 10px;
      padding: 8px 10px;
      border: 1px solid var(--lux-border, #3a3f48);
      border-radius: 8px;
      background: rgba(0, 0, 0, 0.18);
    }
    .owner-step-lib__head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin: 0 0 6px;
    }
    .owner-step-lib__title {
      font-weight: 700;
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #e8eaed;
      margin: 0;
      flex: 1 1 auto;
    }
    .owner-step-lib__nav {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }
    .owner-step-lib__nav button {
      font-size: var(--lux-fs-xs, 0.8rem);
      padding: 4px 8px;
      border-radius: 6px;
      border: 1px solid #4a5568;
      background: #1a2332;
      color: #e8eef8;
      cursor: pointer;
    }
    .owner-step-lib__nav button:disabled {
      opacity: 0.45;
      cursor: default;
    }
    .owner-step-lib__detect {
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #9aa0a6;
      margin: 0 0 6px;
      line-height: 1.35;
    }
    .owner-step-lib__truth {
      font-size: var(--lux-fs-xs, 0.8rem);
      font-weight: 600;
      color: #e8eef8;
      margin: 0 0 6px;
      line-height: 1.35;
    }
    .owner-step-lib__pathway {
      margin: 8px 0 4px;
    }
    .owner-step-lib__who {
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #9aa1ad;
      margin: 0 0 4px;
      line-height: 1.4;
    }
    .owner-step-lib__status {
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #9ab4d8;
      margin: 0 0 6px;
      line-height: 1.4;
    }
    .owner-step-lib__section {
      font-size: var(--lux-fs-xs, 0.8rem);
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #7a8aa0;
      margin: 8px 0 4px;
    }
    .owner-step-lib__list {
      list-style: none;
      margin: 0;
      padding: 0;
      max-height: 220px;
      overflow: auto;
    }
    .owner-step-lib__list li {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 5px 6px;
      border-radius: 6px;
      cursor: pointer;
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #c8d0da;
    }
    .owner-step-lib__list li:hover { background: rgba(255,255,255,0.04); }
    .owner-step-lib__list li.is-active {
      background: rgba(90, 140, 220, 0.18);
      color: #e8eef8;
      font-weight: 600;
    }
    .owner-step-lib__list li.is-disabled { opacity: 0.55; cursor: default; }
    .owner-step-lib__list li.is-full-model { border-left: 2px solid #c9a227; }
    .owner-step-lib__list li.is-part-child {
      padding-left: 18px;
      border-left: 2px solid rgba(122, 138, 160, 0.45);
    }
    .owner-step-lib__section--nested {
      margin: 4px 0 2px 10px;
      font-size: var(--lux-fs-xs, 0.8rem);
      color: #8a9bb0;
    }
    .owner-step-lib__list--nested {
      max-height: 160px;
      margin: 0 0 6px 6px;
    }
  `;
  doc.head.appendChild(style);
}

/**
 * Destroy prior owner glTF model so the next part can load cleanly.
 * @param {object|null|undefined} viewer
 */
export function unloadOwnerGltfModel(viewer) {
  if (!viewer?.scene?.models) return;
  const model = viewer.scene.models.luxonOwnerGltf;
  if (!model) return;
  try {
    model.destroy?.();
  } catch {
    /* ignore */
  }
}

/**
 * @param {HTMLElement} host
 * @param {{
 *   files?: unknown[],
 *   document?: Document,
 *   getViewer?: () => object|null|undefined,
 *   setStatus?: (s: string) => void,
 *   validateHttpUrl?: (u: string) => string,
 *   initialIndex?: number,
 * }} [opts]
 * @returns {{ dispose: () => void, select: (index: number) => Promise<void> }|null}
 */
export function mountOwnerStepLibrary(host, opts = {}) {
  if (!host) return null;
  const doc = opts.document || host.ownerDocument || document;
  ensureStyles(doc);
  const { assemblies, leaves, ordered: files, groups, orphans } =
    groupOwnerStepLibraryByParent(opts.files);
  host.replaceChildren();
  if (!files.length) return null;

  const leafCount = leaves.length;
  const browseStart = assemblies.length; // first leaf index in ordered list
  const browseEnd = files.length - 1;
  const hasParts = leafCount >= 1;

  let active = Math.max(
    0,
    Math.min(files.length - 1, Number(opts.initialIndex) || 0),
  );

  const box = doc.createElement("div");
  box.className = "owner-step-lib";
  box.dataset.ownerStepLibrary = "1";

  const head = doc.createElement("div");
  head.className = "owner-step-lib__head";
  const title = doc.createElement("div");
  title.className = "owner-step-lib__title";
  title.textContent = hasParts
    ? tr("STEP library")
    : tr("STEP files — view on canvas");
  const nav = doc.createElement("div");
  nav.className = "owner-step-lib__nav";
  const prevBtn = doc.createElement("button");
  prevBtn.type = "button";
  prevBtn.dataset.ownerStepPrev = "1";
  prevBtn.textContent = tr("← Prev");
  const nextBtn = doc.createElement("button");
  nextBtn.type = "button";
  nextBtn.dataset.ownerStepNext = "1";
  nextBtn.textContent = tr("Next →");
  const viewBtn = doc.createElement("button");
  viewBtn.type = "button";
  viewBtn.dataset.ownerStepView = "1";
  viewBtn.textContent = tr("View on canvas");
  nav.append(prevBtn, nextBtn, viewBtn);
  head.append(title, nav);

  const truth = doc.createElement("div");
  truth.className = "owner-step-lib__truth";
  truth.dataset.ownerStepTruth = "1";
  const manifestNow = getOpenManifest();
  const decomposeReason =
    String(opts.decomposeReason || "").trim() ||
    readOwnerGltfDecomposeReason(manifestNow);
  truth.textContent = formatOwnerStepTruthLine({
    assemblies,
    leaves,
    decomposeStatus:
      String(opts.decomposeStatus || "").trim() ||
      readOwnerGltfDecomposeStatus(manifestNow),
    decomposeReason,
  });

  const detect = doc.createElement("div");
  detect.className = "owner-step-lib__detect";
  detect.dataset.ownerStepDetect = "1";
  const probe =
    opts.decomposeProbe && typeof opts.decomposeProbe === "object"
      ? opts.decomposeProbe
      : readOwnerGltfDecomposeProbe(manifestNow);
  const detectLine = formatOwnerStepDetectLine(probe);
  if (detectLine) detect.textContent = detectLine;
  else detect.hidden = true;

  const status = doc.createElement("div");
  status.className = "owner-step-lib__status";
  status.dataset.ownerStepStatus = "1";

  /** @type {HTMLElement[]} */
  const items = [];
  /** @type {HTMLElement[]} */
  const clickRoots = [];

  const appendRow = (listEl, f, index, { fullModel = false, nested = false } = {}) => {
    const li = doc.createElement("li");
    li.dataset.index = String(index);
    li.setAttribute("role", "option");
    if (fullModel) li.classList.add("is-full-model");
    if (nested) li.classList.add("is-part-child");
    const label = doc.createElement("span");
    label.textContent = fullModel
      ? tr("Full model — {name}").replace("{name}", f.name || f.stem || "assembly")
      : f.name || f.stem || `Part ${index + 1}`;
    const mark = doc.createElement("span");
    mark.className = "owner-step-lib__mark";
    if (f.kind === "leaf") {
      mark.textContent = f.gltfUrl ? tr("part · ready") : tr("part · listed");
    } else {
      mark.textContent = f.gltfUrl
        ? tr("full model · ready")
        : tr("full model · listed");
    }
    if (!f.gltfUrl) li.classList.add("is-disabled");
    li.append(label, mark);
    listEl.appendChild(li);
    items[index] = li;
  };

  if (assemblies.length) {
    const sec = doc.createElement("div");
    sec.className = "owner-step-lib__section";
    sec.textContent = tr("Full model");
    box.appendChild(sec);

    for (const group of groups) {
      const asmList = doc.createElement("ul");
      asmList.className = "owner-step-lib__list";
      asmList.setAttribute("role", "listbox");
      asmList.dataset.ownerStepAsm = group.assembly.name || group.assembly.stem || "";
      appendRow(asmList, group.assembly, group.assemblyIndex, { fullModel: true });
      box.appendChild(asmList);
      clickRoots.push(asmList);

      if (group.children.length) {
        const nestSec = doc.createElement("div");
        nestSec.className = "owner-step-lib__section owner-step-lib__section--nested";
        nestSec.dataset.ownerStepNestedParts = "1";
        nestSec.textContent = tr("Parts under this model ({n})").replace(
          "{n}",
          String(group.children.length),
        );
        box.appendChild(nestSec);
        const childList = doc.createElement("ul");
        childList.className = "owner-step-lib__list owner-step-lib__list--nested";
        childList.setAttribute("role", "listbox");
        childList.dataset.ownerStepParent =
          group.assembly.name || group.assembly.stem || "";
        for (const child of group.children) {
          appendRow(childList, child.file, child.index, { nested: true });
        }
        box.appendChild(childList);
        clickRoots.push(childList);
      }
    }
  }

  // Orphans (no parentName match) — flat Parts fallback; never drop them.
  if (orphans.length) {
    const sec = doc.createElement("div");
    sec.className = "owner-step-lib__section";
    sec.textContent = assemblies.length
      ? tr("Other parts")
      : tr("Parts");
    box.appendChild(sec);
    const partsList = doc.createElement("ul");
    partsList.className = "owner-step-lib__list";
    partsList.setAttribute("role", "listbox");
    partsList.dataset.ownerStepOrphans = "1";
    for (const row of orphans) {
      appendRow(partsList, row.file, row.index);
    }
    box.appendChild(partsList);
    clickRoots.push(partsList);
  } else if (!assemblies.length) {
    const fullList = doc.createElement("ul");
    fullList.className = "owner-step-lib__list";
    fullList.setAttribute("role", "listbox");
    files.forEach((f, i) => appendRow(fullList, f, i));
    box.appendChild(fullList);
    clickRoots.push(fullList);
  }

  // When not split: mint_pending waits (do not Re-Process). Pre-split snapshots
  // (published before leaf-mint) can never mint types — Re-Process is THE
  // Do-this. Assembly-only kits stay here to mint — preview is not types, so
  // yellow must not bounce to Platform Command.
  if (!hasParts) {
    const pathRow = doc.createElement("div");
    pathRow.className = "owner-step-lib__pathway";
    pathRow.dataset.ownerStepDecomposePathway = "1";
    const mintPending =
      isOwnerGltfMintPending(manifestNow) ||
      String(opts.decomposeStatus || "").trim() === "mint_pending";
    const preSplit = !mintPending && isPreSplitOwnerGltf(manifestNow);
    const who = doc.createElement("p");
    who.className = "owner-step-lib__who";
    if (mintPending) {
      pathRow.dataset.ownerStepMintPending = "1";
      who.textContent = mintPendingLine();
      pathRow.appendChild(who);
      pathRow.appendChild(
        pathwayButton(mintPendingRefreshLabel(), { id: "components" }, {
          next: true,
          primary: true,
          document: doc,
          onClick: () => {
            const remount = () => {
              const fresh = getOpenManifest();
              mountOwnerStepLibrary(host, {
                ...opts,
                files: readOwnerGltfFiles(fresh),
                decomposeStatus: readOwnerGltfDecomposeStatus(fresh),
                decomposeReason: readOwnerGltfDecomposeReason(fresh),
                decomposeProbe: readOwnerGltfDecomposeProbe(fresh),
              });
            };
            remount();
            void refreshOpenSnapshotForMint().then(remount);
          },
        }),
      );
    } else if (isOwnerStepOccBlockedFromManifest(manifestNow)) {
      pathRow.dataset.ownerStepOccBlocked = "1";
      who.textContent = tr(OCC_DROPLET_LINE);
      pathRow.appendChild(who);
      pathRow.appendChild(
        pathwayButton(tr(REPROCESS_IN_VERSIONS_LABEL), { id: "versions" }, {
          next: true,
          primary: true,
          document: doc,
        }),
      );
    } else if (preSplit) {
      pathRow.dataset.ownerStepPreSplit = "1";
      who.textContent = tr(
        "This snapshot was published before the part-split fix. It cannot split into part types. Next: Re-Process this bid in Versions. Uploaded files stay as they are.",
      );
      pathRow.appendChild(who);
      pathRow.appendChild(
        pathwayButton(tr("Reprocess this bid in Versions →"), { id: "versions" }, {
          next: true,
          primary: true,
          document: doc,
        }),
      );
    } else {
      pathRow.dataset.ownerStepEmptyTypes = "1";
      const reasonLabel = formatOwnerStepDecomposeReasonLabel(decomposeReason);
      who.textContent = reasonLabel
        ? tr(
            "The full model is usable. The canvas preview is not part types. {reason}. Next: stay on this list until part types appear. Re-Process only if this snapshot never splits.",
          ).replace("{reason}", reasonLabel)
        : tr(
            "The full model is usable. The canvas preview is not part types. Next: stay on this list until part types appear. Parts appear after Process splits the STEP file.",
          );
      pathRow.appendChild(who);
      pathRow.appendChild(
        pathwayButton(tr(REPROCESS_IN_VERSIONS_LABEL), { id: "versions" }, {
          quiet: true,
          document: doc,
        }),
      );
    }
    box.appendChild(pathRow);
  }

  // Insert head/truth/detect/status at top (sections already appended after).
  box.prepend(status);
  if (detectLine) box.prepend(detect);
  box.prepend(truth);
  box.prepend(head);
  host.appendChild(box);

  const setActiveUi = () => {
    items.forEach((li, i) => {
      if (!li) return;
      li.classList.toggle("is-active", i === active);
      li.setAttribute("aria-selected", i === active ? "true" : "false");
    });
    const f = files[active];
    const onFullModel = f?.kind !== "leaf";
    if (hasParts) {
      // Prev/Next browse parts; from Full model, Next jumps to first part.
      prevBtn.disabled = onFullModel || active <= browseStart;
      nextBtn.disabled = active >= browseEnd;
    } else {
      prevBtn.disabled = active <= 0;
      nextBtn.disabled = active >= files.length - 1;
    }
    viewBtn.disabled = !f?.gltfUrl;
    if (!f) {
      status.textContent = "";
      return;
    }
    if (onFullModel) {
      status.textContent = f.gltfUrl
        ? tr("Full model on canvas — {name}").replace(
            "{name}",
            f.name || f.stem,
          )
        : tr("Full model listed — Process for canvas preview");
      return;
    }
    const partN = active - browseStart + 1;
    status.textContent = f.gltfUrl
      ? tr("Part {n} of {total}: {name}")
          .replace("{n}", String(partN))
          .replace("{total}", String(leafCount))
          .replace("{name}", f.name || f.stem)
      : tr("Part {n} of {total}: {name} — listed (no canvas preview)")
          .replace("{n}", String(partN))
          .replace("{total}", String(leafCount))
          .replace("{name}", f.name || f.stem);
  };

  const select = async (index) => {
    const i = Math.max(0, Math.min(files.length - 1, Number(index) || 0));
    active = i;
    setActiveUi();
    const f = files[active];
    if (!f?.gltfUrl) return;
    const viewer =
      typeof opts.getViewer === "function"
        ? opts.getViewer()
        : window.__luxon_viewer__;
    if (!viewer) {
      viewerNotReadyStatus(status, { document: doc });
      return;
    }
    status.textContent = tr("Loading STEP part on canvas…");
    let GLTFLoaderPlugin = null;
    try {
      ({ GLTFLoaderPlugin } = await import("@xeokit/xeokit-sdk"));
    } catch {
      status.textContent = tr("Could not load 3D engine for STEP preview.");
      return;
    }
    unloadOwnerGltfModel(viewer);
    const probe = await probeGltfMeta(f.gltfUrl);
    if (probe.error) {
      status.textContent = tr("STEP glTF unavailable — {err}").replace(
        "{err}",
        probe.error,
      );
      return;
    }
    const partIndex =
      f.kind === "leaf" ? Math.max(0, active - browseStart) : 0;
    const gltfCount = f.kind === "leaf" ? leafCount : Math.max(1, assemblies.length);
    loadPrimaryGltfCanvas({
      viewer,
      GLTFLoaderPlugin,
      gltfUrl: f.gltfUrl,
      gltfCount,
      partIndex,
      partName: f.name || f.stem,
      validateHttpUrl: opts.validateHttpUrl,
      setStatus: opts.setStatus,
      contentLengthBytes: probe.contentLength,
      modelId: "luxonOwnerGltf",
      timingPath: "owner_step",
    });
    setActiveUi();
    // Keep canvas chip in sync (dynamic import avoids cycle with open UX).
    void import("./owner_step_open_ux.js")
      .then((m) => {
        m.setOwnerStepBrowseSession?.({ files, index: active });
      })
      .catch(() => {});
  };

  prevBtn.addEventListener("click", () => {
    if (hasParts) {
      if (files[active]?.kind !== "leaf") return;
      if (active > browseStart) void select(active - 1);
      return;
    }
    if (active > 0) void select(active - 1);
  });
  nextBtn.addEventListener("click", () => {
    if (hasParts) {
      if (files[active]?.kind !== "leaf") {
        if (browseStart <= browseEnd) void select(browseStart);
        return;
      }
      if (active < browseEnd) void select(active + 1);
      return;
    }
    if (active < files.length - 1) void select(active + 1);
  });
  viewBtn.addEventListener("click", () => {
    void select(active);
  });
  const onListClick = (ev) => {
    const li = ev.target?.closest?.("li[data-index]");
    if (!li) return;
    void select(Number(li.dataset.index));
  };
  for (const root of clickRoots) {
    root.addEventListener("click", onListClick);
  }

  // Prefer first part when minted; else first ready full model.
  const firstPart = files.findIndex((f) => f.kind === "leaf" && f.gltfUrl);
  const firstReady = files.findIndex((f) => f.gltfUrl);
  active = firstPart >= 0 ? firstPart : firstReady >= 0 ? firstReady : 0;
  setActiveUi();

  return {
    dispose: () => {
      host.replaceChildren();
    },
    select,
  };
}
