/**
 * Three-pane Sprint 8 — Middle pane Live Synthesized Result & preview (`THREE_PANE_LAYOUT.md` §17).
 *
 * Renders the active snapshot result strip (`[data-panes-middle-result]`) at the top of the
 * middle pane (`.spine-stages`) and binds Left control filters (`panesLeftScope` / `panes:scope_changed`)
 * + Right AI transformation previews (`panes:transform_preview`) so selecting a filter or previewing
 * a card highlights matching 3D meshes in `#xeokit_canvas` (`highlightSceneTargets`, look-only) and
 * marks matching register rows (`[data-panes-result-match="1"]`) without resizing `#xeokit_canvas` (P7)
 * or mutating committed state.
 */
import * as eventBus from "./event_bus.js";
import { TOPICS } from "./event_topics.js";
import { applyFffLensToScene, getFffLensSpec } from "./fff_isolation_lens.js";
import { tr } from "./i18n.js";
import { stageForForwardStep } from "./journey_evidence_strip.js";
import {
  fetchMaiStepsForPrefix,
  maiStepsStore,
  openMaiStepDoor,
  summarizeMaiStepsForMiddle,
} from "./mai_step_read.js";
import { prefixFromBidContext } from "./open_stamps.js";
import { PROCESS_EXTRACT_SOURCE } from "./process_complete_refresh.js";
import { panesLeftScope, readLeftControlSnapshot, resetPanesLeftScope } from "./panes_left_control.js";
import { paintMiddleHudBar } from "./panes_middle_hud_bar.js";
import {
  fetchPickedEntityDetail,
  paintPickedEntityInspector,
  reconcilePickedEntity,
} from "./panes_pick_inspector.js";
import { applySpatialScopeToScene } from "./panes_spatial_steer.js";
import { diagnoseBoqLines, resolveLiveBoqJoinInputs } from "./boq_join_diagnostics.js";
import { extractManifestPdfBoqAssemblies } from "./pdf_boq_assembly_card.js";
import { bidContext, dfmaState, rcdDescriptor } from "./state/stores.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";
import { CANVAS_PICK_EVENT } from "./viewer_climb_pick.js";
import { highlightSceneTargets } from "./viewer_climb_steer.js";
import { S } from "./viewer_main_state.js";
import { selectBidPrefix } from "./state/prefix_selector.js";

/**
 * Compute the synthesized result summary for the Middle pane.
 * Never invents zero counts when no snapshot is open.
 * @param {object} [state]
 */
export function buildMiddleSynthesizedResult(state = {}) {
  const s = state && typeof state === "object" ? state : {};
  const manifest = s.manifest ?? S.manifestData ?? null;
  const ctx = s.bidContext ?? bidContext.get() ?? {};
  const snap = readLeftControlSnapshot(manifest, ctx);
  const rawScope = s.scope ?? panesLeftScope.get() ?? { modality: "all", source: "all", place: "all", sheet: "all" };
  const scope = {
    modality: String(rawScope.modality || "all").toLowerCase(),
    source: String(rawScope.source || "all").toLowerCase(),
    place: String(rawScope.place || "all"),
    sheet: String(rawScope.sheet || "all"),
  };
  const preview = s.preview && typeof s.preview === "object" && s.preview.id ? s.preview : null;

  const matchedObjectIds = [];
  const previewIdLists = [preview?.objectIds, preview?.targetIds, preview?.targets];
  for (const list of previewIdLists) {
    if (!Array.isArray(list)) continue;
    for (const id of list) {
      const clean = String(id || "").trim();
      if (clean && !matchedObjectIds.includes(clean)) matchedObjectIds.push(clean);
    }
    if (matchedObjectIds.length) break;
  }

  const scopeBits = [];
  if (scope.modality !== "all") scopeBits.push(scope.modality.toUpperCase());
  if (scope.source !== "all") scopeBits.push(scope.source.toUpperCase());
  if (scope.sheet !== "all") scopeBits.push(scope.sheet);
  const scopeLabel = scopeBits.length ? scopeBits.join(" · ") : tr("All inputs");

  const project = String(ctx?.project || "").trim();
  const bidName = String(ctx?.bid || "").trim();
  const breadcrumb = project && bidName && bidName !== "_legacy"
    ? `${project}/${bidName}`
    : project || (bidName && bidName !== "_legacy" ? bidName : "");
  const scopeFiltered = scope.modality !== "all" || scope.source !== "all" || scope.place !== "all" || scope.sheet !== "all";

  const runId = String(snap.computeRunId || "").trim();
  const hasSnapshot = Boolean(snap.present && runId);
  const line = hasSnapshot
    ? `${tr("Snapshot")} · ${runId} · ${scopeLabel}`
    : `${tr("No snapshot open")} · ${scopeLabel}`;

  const previewLine = preview
    ? `${tr("Preview")}: ${preview.title || preview.label || preview.id}${Number.isFinite(Number(preview.count)) && Number(preview.count) > 0 ? ` (${Number(preview.count)})` : ""}`
    : "";
  const liveJoin = resolveLiveBoqJoinInputs({
    manifest,
    dfma: s.dfma ?? dfmaState.get(),
    boqLines: s.boqLines,
    rooms: s.rooms,
    formMarks: s.formMarks,
  });
  const boqJoin = diagnoseBoqLines(liveJoin.boqLines, {
    rooms: liveJoin.rooms,
    marks: liveJoin.formMarks,
  });

  return {
    hasSnapshot,
    runId,
    bid: String(ctx?.bid || "").trim(),
    breadcrumb,
    scopeFiltered,
    asOf: snap.asOf || "",
    place: String(rawScope.place || "all"),
    sheet: String(rawScope.sheet || "all"),
    maiSummary: summarizeMaiStepsForMiddle(prefixFromBidContext(ctx)),
    scope,
    lens: getFffLensSpec(scope.modality),
    preview,
    fly: Boolean(preview?.fly || s.fly),
    matchedObjectIds,
    line,
    previewLine,
    boqJoin,
    manifest,
  };
}

/**
 * Highlight matching 3D meshes in `#xeokit_canvas` (look-only, never resizes `#xeokit_canvas`)
 * and mark matching register rows (`[data-panes-result-match="1"]`) in the DOM.
 * @param {Document} doc
 * @param {object} summary
 * @param {object|null} [viewer]
 */
export function applyMiddleResultHighlight(doc, summary, viewer = null) {
  if (!doc) return { highlightedMeshes: [], matchedRowCount: 0 };
  const sum = summary && typeof summary === "object" ? summary : buildMiddleSynthesizedResult();
  const v = viewer ?? S._viewer ?? null;

  const targetModality = sum.preview?.modality
    ? String(sum.preview.modality).toLowerCase()
    : sum.scope?.modality || "all";
  const targetSource = sum.preview?.source
    ? String(sum.preview.source).toLowerCase()
    : sum.scope?.source || "all";
  const previewPlace = String(sum.preview?.place || "").trim();
  const targetPlace =
    previewPlace && previewPlace !== "all"
      ? previewPlace
      : String(sum.scope?.place || sum.place || "all");
  const previewSheet = String(sum.preview?.sheet || "").trim();
  const targetSheet =
    previewSheet && previewSheet !== "all"
      ? previewSheet
      : String(sum.scope?.sheet || sum.sheet || "all");
  const explicitIds = Array.isArray(sum.matchedObjectIds) ? sum.matchedObjectIds : [];

  const rowObjectIds = [];
  let matchedRowCount = 0;
  let firstMatchedRow = null;
  const rows = doc.querySelectorAll(
    "#boq_table tbody tr, #scope_table tbody tr, #decision_space_panel [data-decision-row], .spine-pane [data-dfma-modality], .spine-pane [data-source-kind]",
  );
  const filterActive =
    Boolean(sum.preview) ||
    targetModality !== "all" ||
    targetSource !== "all" ||
    targetPlace !== "all" ||
    targetSheet !== "all";

  for (const row of Array.from(rows)) {
    const rowMod = String(
      row.getAttribute("data-dfma-modality") || row.getAttribute("data-modality") || "",
    ).toLowerCase();
    const rowSrc = String(
      row.getAttribute("data-source-kind") || row.getAttribute("data-source") || "",
    ).toLowerCase();
    const rowObj = String(
      row.getAttribute("data-object-id") || row.getAttribute("data-entity-id") || "",
    ).trim();
    const rowPlace = row.getAttribute("data-place") || row.getAttribute("data-volume") || "";
    const rowSheet = row.getAttribute("data-sheet") || "";

    if (!filterActive) {
      row.removeAttribute("data-panes-result-match");
      continue;
    }

    const modMatch = targetModality === "all" || !rowMod || rowMod === targetModality;
    const srcMatch = targetSource === "all" || !rowSrc || rowSrc === targetSource;
    const placeMatch = targetPlace === "all" || !rowPlace || rowPlace === targetPlace;
    const sheetMatch = targetSheet === "all" || !rowSheet || rowSheet === targetSheet;
    const idMatch = !explicitIds.length || (rowObj && explicitIds.includes(rowObj));

    if (modMatch && srcMatch && placeMatch && sheetMatch && idMatch) {
      row.setAttribute("data-panes-result-match", "1");
      if (!firstMatchedRow) firstMatchedRow = row;
      matchedRowCount += 1;
      if (rowObj && !rowObjectIds.includes(rowObj)) rowObjectIds.push(rowObj);
    } else {
      row.removeAttribute("data-panes-result-match");
    }
  }

  if (sum.preview && firstMatchedRow) {
    try {
      scrollIntoViewRespectingMotion(firstMatchedRow, { block: "nearest" });
    } catch {
      /* scrollIntoView is best-effort */
    }
  }

  if (v) {
    try {
      applyFffLensToScene(v, rows, targetModality);
    } catch {
      /* look-only ghost; a scene miss never resizes the canvas */
    }
  }

  const spatialActive = targetPlace !== "all" || targetSheet !== "all";
  let spatial = null;
  if (v && spatialActive) {
    try {
      spatial = applySpatialScopeToScene(
        v,
        sum.manifest ?? S.manifestData ?? null,
        {
          modality: targetModality,
          place: targetPlace,
          sheet: targetSheet,
          fly: sum.fly === true && targetPlace !== "all",
        },
        rows,
      );
    } catch {
      spatial = null;
    }
  }

  const meshTargets = explicitIds.length ? explicitIds : rowObjectIds;
  let steerRes;
  if (spatial && explicitIds.length) {
    const allowed = new Set(spatial.matchedIds || []);
    steerRes = highlightSceneTargets(
      v,
      meshTargets.filter((id) => allowed.has(id)),
    );
  } else if (spatial) {
    steerRes = { targets: spatial.highlighted || [] };
  } else {
    steerRes = highlightSceneTargets(v, filterActive ? meshTargets : []);
  }

  return {
    highlightedMeshes: steerRes.targets || [],
    matchedRowCount,
  };
}

let _activeMiddle = null;

/** Drop the live middle strip. Layout removal and a fresh mount both use this. */
export function unmountPanesMiddleResult() {
  _activeMiddle?.unmount();
}

/**
 * Mount the Live Synthesized Result strip inside `.spine-stages`.
 * Hidden inline so spine is untouched; shown by `PANES_CSS` under `html[data-layout="panes"]` at >=1280px.
 * A second mount replaces the first so step listeners do not stack.
 * @param {Document} [doc]
 * @param {object} [opts]
 */
export function mountPanesMiddleResult(
  doc = typeof document !== "undefined" ? document : null,
  opts = {},
) {
  if (!doc?.body) return { setPreview: () => {}, refresh: () => {}, unmount: () => {} };
  _activeMiddle?.unmount();

  let currentPreview = null;
  let currentPick = null;
  let stripEl = null;
  let disposed = false;
  let pickPayload = null;
  let pickScope = "";

  const pickSources = () => ({
    manifest: typeof opts.getManifest === "function" ? opts.getManifest() : S.manifestData,
    dfma: typeof opts.getDfma === "function" ? opts.getDfma() : dfmaState.get(),
    rcd: typeof opts.getRcd === "function" ? opts.getRcd() : rcdDescriptor.get(),
  });

  const ensureStrip = () => {
    const stages = doc.querySelector('.luxon-shell-root[data-spine="1"] .spine-stages');
    if (!stages) return null;
    const existing = stages.querySelector("[data-panes-middle-result]");
    if (existing) {
      stripEl = existing;
      return existing;
    }
    const el = doc.createElement("div");
    el.setAttribute("data-panes-middle-result", "1");
    el.style.display = "none";
    stages.insertBefore(el, stages.firstChild);
    stripEl = el;
    return el;
  };

  const currentScope = () => JSON.stringify([
    selectBidPrefix(),
    readLeftControlSnapshot(pickSources().manifest, {}).computeRunId,
  ]);

  const render = () => {
    if (disposed) return;
    if (currentPick && pickScope !== currentScope()) currentPick = null;
    const el = ensureStrip();
    const manifest = typeof opts.getManifest === "function" ? opts.getManifest() : S.manifestData;
    const viewer = typeof opts.getViewer === "function" ? opts.getViewer() : S._viewer;
    const summary = buildMiddleSynthesizedResult({
      manifest,
      preview: currentPreview,
      boqLines: typeof opts.getBoqLines === "function" ? opts.getBoqLines() : opts.boqLines,
      rooms: typeof opts.getRooms === "function" ? opts.getRooms() : opts.rooms,
      formMarks: typeof opts.getFormMarks === "function" ? opts.getFormMarks() : opts.formMarks,
    });
    const highlightInfo = applyMiddleResultHighlight(doc, summary, viewer);
    if (!el) return;

    el.textContent = "";
    const assembly = typeof opts.getAssembly === "function" ? opts.getAssembly() : opts.assembly;
    const dfma = typeof opts.getDfma === "function" ? opts.getDfma() : (opts.dfma ?? dfmaState.get());
    const assemblies = extractManifestPdfBoqAssemblies(manifest, dfma, assembly);
    const nextStep = String(summary.maiSummary?.nextStep || "").trim();
    const stage = stageForForwardStep(nextStep);
    const evidencePrefix = selectBidPrefix();
    // Phase 24 S2: the strip paints as one compact line; boqJoin / pdfBoq /
    // journey evidence fold into the Diagnostics (N) pill's flyout.
    paintMiddleHudBar(el, {
      document: doc,
      summary,
      matchedRowCount: highlightInfo.matchedRowCount,
      assemblies,
      evidence: stage && evidencePrefix ? { stage, prefix: evidencePrefix } : null,
      onNextStep: (step) => {
        const bus = doc.defaultView?.eventBus || eventBus;
        openMaiStepDoor(step, (topic, payload) => bus.publish?.(topic, payload));
      },
      onClearPreview: () => {
        currentPreview = null;
        render();
      },
      onResetScope: () => resetPanesLeftScope(doc),
    });

    if (currentPick) {
      const wfCtx = bidContext.get() || {};
      paintPickedEntityInspector(el, currentPick, doc, {
        project: wfCtx.project,
        bid: wfCtx.bid,
        onClear: () => {
          currentPick = null;
          render();
        },
      });
    }
  };

  const chromeBusy = () => {
    if (doc.querySelector(".luxon-drawer-flyout[data-open='true']")) return true;
    if (doc.querySelector("dialog[open], [aria-modal='true']")) return true;
    return false;
  };

  const onKeyDown = (ev) => {
    if (ev.key !== "Escape" || ev.defaultPrevented) return;
    if (!currentPreview && !currentPick) return;
    if (doc.documentElement?.dataset?.layout !== "panes") return;
    if (chromeBusy()) return;
    ev.preventDefault();
    currentPreview = null;
    currentPick = null;
    render();
  };
  // Read the opened snapshot's identity once; never turn a mesh ID into a mark.
  const applyPick = (payload) => {
    pickPayload = payload;
    pickScope = currentScope();
    const scope = pickScope;
    const pick = reconcilePickedEntity(payload || {}, pickSources());
    currentPick = pick.entityId ? pick : null;
    render();
    if (!currentPick) return;
    const [prefix, run_id] = JSON.parse(scope);
    const loadDetail = typeof opts.fetchPickDetail === "function" ? opts.fetchPickDetail : fetchPickedEntityDetail;
    Promise.resolve()
      .then(() => loadDetail({ ...payload, prefix, run_id, mark: pick.mark }))
      .then((detail) => {
        if (!detail || disposed || currentPick !== pick || currentScope() !== scope) return;
        currentPick = reconcilePickedEntity(payload || {}, { ...pickSources(), detail });
        render();
      })
      .catch(() => null);
  };
  const onCanvasPick = (ev) => {
    applyPick(ev?.detail || {});
  };
  const canvas = doc.getElementById("xeokit_canvas");
  canvas?.addEventListener(CANVAS_PICK_EVENT, onCanvasPick);
  doc.addEventListener("keydown", onKeyDown);

  const setPreview = (preview) => {
    currentPreview = preview && typeof preview === "object" && preview.id ? preview : null;
    render();
  };

  const unsubScope = panesLeftScope.listen(render);
  const unsubMaiSteps = maiStepsStore.listen(render);

  const loadMai = typeof opts.fetchMaiSteps === "function" ? opts.fetchMaiSteps : fetchMaiStepsForPrefix;
  const hydrateMaiSteps = (loadOpts) => {
    const prefix = selectBidPrefix();
    if (!prefix) return;
    Promise.resolve()
      .then(() => (loadOpts ? loadMai(prefix, loadOpts) : loadMai(prefix)))
      .catch(() => null);
  };

  const unsubBid = bidContext.listen(() => {
    currentPreview = null;
    currentPick = null;
    hydrateMaiSteps();
    render();
  });

  const bus = doc.defaultView?.eventBus || eventBus;
  const sub = (t, fn) => (typeof bus?.subscribe === "function" ? bus.subscribe(t, fn) : () => {});
  const rereadAfterDecision = new Set([
    "deliverable_approved",
    "sharepoint_returned",
    "po_draft_created",
    "recorded_outcome",
  ]);
  const refreshPick = (payload) => {
    const prefix = String(payload?.prefix || payload?.key_prefix || "");
    if (currentPick && prefix === selectBidPrefix()) applyPick(pickPayload);
  };
  const busUnsubs = [
    sub("workspace:files_pulled", () => hydrateMaiSteps({ force: true })),
    sub("ingest:row_added", (p) => {
      if (String(p?.source || "") === PROCESS_EXTRACT_SOURCE) hydrateMaiSteps({ force: true });
    }),
    sub(TOPICS.BID_EVENT, (p) => {
      if (p?.resync || p?.journeys?.some((j) => ["truth", "decision"].includes(j))) refreshPick(p);
    }),
    sub("decision:row_added", (p) => {
      refreshPick(p);
      if (rereadAfterDecision.has(String(p?.kind || ""))) hydrateMaiSteps({ force: true });
    }),
    sub(TOPICS.PANES_TRANSFORM_PREVIEW, setPreview),
    sub("panes:entity_picked", applyPick),
  ];

  hydrateMaiSteps();
  render();

  const waitObs =
    !stripEl && typeof MutationObserver === "function"
      ? new MutationObserver(() => {
          if (ensureStrip()) {
            waitObs.disconnect();
            render();
          }
        })
      : null;
  waitObs?.observe(doc.body, { childList: true, subtree: true });

  const controller = {
    setPreview,
    refresh: render,
    unmount: () => {
      disposed = true;
      currentPick = null;
      if (_activeMiddle === controller) _activeMiddle = null;
      waitObs?.disconnect();
      doc.removeEventListener("keydown", onKeyDown);
      canvas?.removeEventListener(CANVAS_PICK_EVENT, onCanvasPick);
      unsubScope?.();
      unsubBid?.();
      unsubMaiSteps?.();
      for (const fn of busUnsubs) if (typeof fn === "function") fn();
      stripEl?.remove();
    },
  };
  _activeMiddle = controller;
  return controller;
}
