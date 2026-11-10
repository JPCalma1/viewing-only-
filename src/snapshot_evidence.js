/**
 * What one published snapshot actually contains.
 */

import { tr } from "./i18n.js";
import { reasonClause } from "./reason_words.js";
import { gltfUrlInScope, manifestScopePrefix } from "./primary_gltf_open.js";
import { reconstructionBlock, reconstructionSentence } from "./pdf_reconstruction_open.js";

const BEFORE_DISCOVERY = new Set([
  "spaces_helpers_unavailable",
  "spaces_upload_disabled",
  "spaces_config_missing",
]);

const XEOKIT_BEFORE_SCAN = new Set([
  "spaces_config_missing",
  "convert_script_missing",
  "node_not_on_path",
]);

const AFTER_DISCOVERY = new Set([
  "step_extract_failed",
  "gltf_upload_failed",
  "spaces_public_base_unset",
  "leaf_upload_failed",
]);

const RETRY = new Set(["gltf_upload_failed", "leaf_upload_failed", "timeout", "worker_failed"]);

const DEPENDENCY = new Set([
  "mint_import_failed",
  "decompose_unavailable",
  "spaces_public_base_unset",
  "convert_script_missing",
  "node_not_on_path",
  "spaces_helpers_unavailable",
  "spaces_upload_disabled",
  "spaces_config_missing",
]);

const num = (raw) => {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const text = (raw) => String(raw || "").trim();
const asObject = (raw) => (raw && typeof raw === "object" ? raw : null);
const stringList = (raw) => (Array.isArray(raw) ? raw.map((u) => (typeof u === "string" ? u.trim() : "")).filter(Boolean) : []);
const viewerOf = (m) => asObject(asObject(m)?.viewer);
const validationOf = (m) => asObject(asObject(m)?.validation);
const ownerOf = (m) => asObject(viewerOf(m)?.ownerGltf);
const xeokitOf = (m) => asObject(asObject(m)?.xeokit);
const act = (panelId, label, button, signal, detail) => ({ panelId, label, button, signal, detail });
const abs = (kind, message, showStepLibrary, actions) => ({ kind, message, showStepLibrary, actions });

export function geometryUrls(manifest) {
  const viewer = viewerOf(manifest);
  if (!viewer) return [];
  const urls = [...stringList(viewer.primaryXktUrls), ...stringList(viewer.primaryGltfUrls)];
  for (const scene of Array.isArray(viewer.scenes) ? viewer.scenes : []) {
    const row = asObject(scene);
    if (!row) continue;
    for (const f of ["xktUrl", "gltfUrl"]) {
      const url = text(row[f]);
      if (url) urls.push(url);
    }
  }
  for (const file of Array.isArray(ownerOf(manifest)?.files) ? ownerOf(manifest).files : []) {
    const url = text(asObject(file)?.gltfUrl);
    if (url) urls.push(url);
  }
  const scope = manifestScopePrefix(manifest);
  return [...new Set(urls.filter((url) => gltfUrlInScope(url, scope)))];
}

function namedOwnerFiles(manifest) {
  return (Array.isArray(ownerOf(manifest)?.files) ? ownerOf(manifest).files : []).filter((file) => {
    const row = asObject(file);
    return Boolean(row && text(row.name || row.stepRelPath || row.stem));
  });
}

function counts(manifest) {
  const v = validationOf(manifest);
  const x = xeokitOf(manifest);
  const arts = asObject(viewerOf(manifest)?.outputArtifacts);
  const docs = Array.isArray(asObject(manifest)?.documents) ? asObject(manifest).documents.length : 0;
  const refs = Array.isArray(asObject(manifest)?.sourceReferences) ? asObject(manifest).sourceReferences.length : 0;
  return {
    hasValidation: Boolean(v),
    control: v ? num(v.documentControlRowCount) : (text(arts?.documentControlCsv) ? 1 : 0) || docs || refs,
    pages: v ? num(v.pdfPageIndexRowCount) : text(arts?.pdfPageIndexCsv) ? 1 : 0,
    tables: v ? num(v.pdfTableRowsRowCount) : 0,
    boq:
      (v ? num(v.boqLineCount) : 0) ||
      stringList(asObject(manifest)?.boq_source).length ||
      (text(arts?.boqLinesCsv) ? 1 : 0),
    schedule: v ? num(v.quantitiesScheduleRowCount) : 0,
    ifc: v ? num(v.ifcInventoryRowCount) : 0,
    xktUploaded: v ? num(v.xeokitXktUploaded) : num(x?.xktUploaded),
    xktFailures: v ? num(v.xeokitXktFailures) : num(x?.xktFailures),
    tier: text(v?.pdfIntelligenceTier).toLowerCase(),
    ingest: text(v?.pdfIngestEtlStatus).toLowerCase(),
    warnings: Array.isArray(v?.warnings) ? v.warnings.map(String) : [],
  };
}

const usefulDocs = (c) => c.control > 0 || c.pages > 0 || c.tables > 0 || c.boq > 0 || c.schedule > 0;

function bidFromKeyPrefix(prefix) {
  const segs = ownerPrefix(prefix).replace(/^\/+/, "").split("/").filter(Boolean);
  const tail = segs[0] === "luxon" || segs[0] === "luxon-bids" ? segs.slice(1) : segs;
  const bid = tail.length >= 2 ? tail[1] : "";
  return bid && bid !== "_legacy" && !/^luxon-/i.test(bid) ? bid : "";
}

function identityOf(manifest) {
  const root = asObject(manifest) || {};
  const viewer = viewerOf(manifest) || {};
  const canonical = asObject(root.canonicalIds) || asObject(viewer.canonicalIds) || {};
  const spaces = asObject(root.spaces) || {};
  const spacesKeyPrefix = text(spaces.keyPrefix || viewer.spacesKeyPrefix).replace(/\/+$/, "");
  const runId = text(canonical.runId);
  const rawBid = text(canonical.bidSlug);
  const fallbackBid = (runId && runId !== "_legacy" && !/^luxon-/i.test(runId) ? runId : "") || bidFromKeyPrefix(spacesKeyPrefix);
  return {
    project: text(canonical.projectSlug || spaces.projectSlug),
    bid: !rawBid || rawBid === "_legacy" ? fallbackBid || rawBid : rawBid,
    computeRunId: text(root.computeRunId || canonical.computeRunId || viewer.computeRunId),
    runId,
    spacesKeyPrefix,
  };
}

export function modelSupplied(manifest) {
  if (!asObject(manifest)) return null;
  const ownerSkip = text(ownerOf(manifest)?.skipReason);
  const xeokitSkip = text(xeokitOf(manifest)?.skipReason);
  const named = namedOwnerFiles(manifest);
  const c = counts(manifest);
  if (geometryUrls(manifest).length) return true;
  if (ownerSkip === "no_owner_stp" && named.length) return null;
  if (named.length || AFTER_DISCOVERY.has(ownerSkip)) return true;
  const xeokitWork = c.ifc > 0 || c.xktUploaded > 0 || c.xktFailures > 0;
  if (xeokitSkip === "no_ifc_candidates" && xeokitWork) return null;
  if (xeokitWork || (xeokitSkip && xeokitSkip !== "no_ifc_candidates" && !XEOKIT_BEFORE_SCAN.has(xeokitSkip))) {
    return true;
  }
  if (BEFORE_DISCOVERY.has(ownerSkip) || XEOKIT_BEFORE_SCAN.has(xeokitSkip)) return null;
  if (
    (ownerSkip === "no_owner_stp" && xeokitSkip === "no_ifc_candidates" && !xeokitWork && !named.length) ||
    (text(asObject(manifest)?.cadStatus).toLowerCase() === "no_cad_files_staged" && !xeokitWork && !named.length)
  ) {
    return false;
  }
  return null;
}

function affectedSource(manifest) {
  const named = namedOwnerFiles(manifest);
  if (named.length) return text(named[0].name || named[0].stepRelPath || named[0].stem);
  return counts(manifest).ifc > 0 ? "IFC" : "supplied model";
}

function rcdPresent(manifest) {
  const rcd = asObject(viewerOf(manifest)?.rcd);
  return Boolean(
    rcd &&
      Object.values(rcd).some((v) =>
        typeof v === "string"
          ? v.trim().length > 0
          : Array.isArray(v)
            ? v.length > 0
            : v && typeof v === "object"
              ? Object.keys(v).length > 0
              : v != null && v !== false && v !== 0,
      ),
  );
}

function limitationOf(warnings) {
  const blob = warnings.join("\n").toLowerCase();
  return blob.includes("pymupdf") ? "pymupdf" : blob.includes("open_error") ? "open_error" : "";
}

function extractionCause(manifest, c) {
  const owner = ownerOf(manifest);
  const ownerSkip = text(owner?.skipReason);
  const decomposeReason = text(owner?.decomposeReason);
  const decomposeStatus = text(owner?.decomposeStatus);
  const xeokitSkip = text(xeokitOf(manifest)?.skipReason);
  const dependency = [ownerSkip, decomposeReason, decomposeStatus, xeokitSkip].some((k) => DEPENDENCY.has(k));
  const retryReason = RETRY.has(ownerSkip) || RETRY.has(decomposeReason);
  const xktRetry = c.xktFailures > 0 && !DEPENDENCY.has(xeokitSkip);
  const reason = ownerSkip || decomposeReason || (c.xktFailures > 0 ? "xkt_failures" : "") || xeokitSkip || "not recorded";
  let bucket = "inspect";
  if (
    decomposeReason === "occ_missing" ||
    decomposeReason === "mint_import_failed" ||
    decomposeStatus === "decompose_unavailable" ||
    decomposeReason === "decompose_unavailable"
  ) {
    bucket = "occ";
  } else if (ownerSkip === "spaces_public_base_unset") {
    bucket = "public_base";
  } else if (xeokitSkip === "xeokit_not_enabled") {
    bucket = "xkt_off"; // J8: IFC→XKT is switched off on this server, not a missing mesh
  } else if (xeokitSkip === "convert_script_missing" || xeokitSkip === "node_not_on_path") {
    bucket = "xkt_dependency";
  } else if (dependency) {
    bucket = "dependency";
  } else if (ownerSkip === "gltf_upload_failed" || ownerSkip === "leaf_upload_failed" || decomposeReason === "leaf_upload_failed") {
    bucket = "retry_upload";
  } else if (retryReason || xktRetry) {
    bucket = "retry_conversion";
  } else if (ownerSkip === "step_extract_failed" || reason !== "not recorded") {
    bucket = "no_mesh";
  }
  return { reason, bucket, retryCanHelp: bucket === "retry_upload" || bucket === "retry_conversion" };
}

export function readSnapshotEvidence(manifest) {
  const urls = geometryUrls(manifest);
  const supplied = modelSupplied(manifest);
  const c = counts(manifest);
  const docs = usefulDocs(c);
  const cause = extractionCause(manifest, c);
  const owner = ownerOf(manifest);
  const partialDocs = c.tier === "weak" || c.ingest === "fail" || c.xktFailures > 0;
  let kind = "unknown";
  if (supplied === false && docs) kind = "document_only";
  else if (supplied === false) kind = "no_evidence";
  else if (supplied === true && urls.length && docs && partialDocs) kind = "mixed_partial";
  else if (supplied === true && urls.length) kind = "geometry_extracted";
  else if (supplied === true && docs) kind = "mixed_partial";
  else if (supplied === true) kind = "model_extraction_unavailable";
  return {
    kind,
    modelSupplied: supplied,
    geometryReady: urls.length > 0,
    geometryUrls: urls,
    ownerSkip: text(owner?.skipReason),
    xeokitSkip: text(xeokitOf(manifest)?.skipReason),
    decomposeReason: text(owner?.decomposeReason),
    decomposeStatus: text(owner?.decomposeStatus),
    documentControlRows: c.control,
    pdfPageRows: c.pages,
    pdfTableRows: c.tables,
    boqLines: c.boq,
    scheduleRows: c.schedule,
    tier: c.tier,
    ingest: c.ingest,
    warnings: c.warnings,
    limitation: limitationOf(c.warnings),
    hasValidation: c.hasValidation,
    hasRcd: rcdPresent(manifest),
    affectedSource: affectedSource(manifest),
    reason: cause.reason,
    causeBucket: cause.bucket,
    retryCanHelp: supplied === true && !urls.length && cause.retryCanHelp,
    identity: identityOf(manifest),
    reconstruction: reconstructionBlock(manifest),
  };
}

function fill(template, fields) {
  let line = tr(template);
  for (const [k, v] of Object.entries(fields)) line = line.replace(`{${k}}`, String(v));
  return line;
}

function documentStatus(ev) {
  const richTier = ev.tier === "strong" || ev.tier === "partial";
  if (ev.ingest === "fail") {
    return tr(
      "Opened — this snapshot does not include a 3D model. PDF ingest failed. Request reprocess can retry the document parse. It will not create geometry.",
    );
  }
  if (ev.limitation === "pymupdf") {
    return tr(
      "Opened — this snapshot does not include a 3D model. PyMuPDF is missing, so page text was not extracted. Adding a model is optional.",
    );
  }
  if (ev.limitation === "open_error") {
    return tr(
      "Opened — this snapshot does not include a 3D model. A PDF open error is recorded on this snapshot. Adding a model is optional.",
    );
  }
  if (ev.documentControlRows > 0 && richTier) {
    return tr(
      "Opened — this snapshot does not include a 3D model. A drawings list and extracted page text are recorded. Adding a model is optional.",
    );
  }
  if (ev.documentControlRows > 0 && ev.tier === "weak") {
    return tr(
      "Opened — no 3D model on this snapshot. A drawings list is recorded; useful page text was not extracted. Adding a model is optional.",
    );
  }
  if (ev.documentControlRows > 0) {
    return tr(
      "Opened — no 3D model on this snapshot. A drawings list is recorded; page-text extraction is not recorded. Adding a model is optional.",
    );
  }
  if (ev.pdfPageRows > 0 && richTier) {
    return tr(
      "Opened — this snapshot does not include a 3D model. Extracted page text is recorded. Adding a model is optional.",
    );
  }
  if (ev.pdfPageRows > 0 && ev.tier === "weak") {
    return tr(
      "Opened — this snapshot does not include a 3D model. Pages were read but useful text was not extracted. Adding a model is optional.",
    );
  }
  if (ev.pdfPageRows > 0 || ev.pdfTableRows > 0) {
    return tr(
      "Opened — no 3D model on this snapshot. Page rows are recorded; text extraction is not recorded. Adding a model is optional.",
    );
  }
  if (ev.scheduleRows > 0) {
    return tr(
      "Opened — this snapshot does not include a 3D model. Quantity schedule rows are recorded. Adding a model is optional.",
    );
  }
  if (ev.boqLines > 0) {
    return tr(
      "Opened — this snapshot does not include a 3D model. BOQ rows are recorded. Adding a model is optional.",
    );
  }
  return tr(
    "Opened — this snapshot does not include a 3D model. Extracted document rows are recorded. Adding a model is optional.",
  );
}

function extractionStatus(ev) {
  const fields = { source: ev.affectedSource, reason: reasonClause(ev.reason) };
  if (ev.causeBucket === "occ") {
    return fill(
      "Opened — a model was supplied ({source}) but geometry was not extracted ({reason}). OCC / pythonocc-core is missing, so Request reprocess will not produce a mesh until that dependency is on the publish runner.",
      fields,
    );
  }
  if (ev.causeBucket === "public_base") {
    return fill(
      "Opened — a model was supplied ({source}) but geometry URLs were not published because LUXON_SPACES_PUBLIC_BASE is unset ({reason}). Request reprocess will not advertise a mesh until that setting is present.",
      fields,
    );
  }
  if (ev.causeBucket === "xkt_off") {
    return fill(
      "Opened — an IFC was supplied ({source}) but IFC to XKT conversion is switched off on this server (LUXON_XEOKIT_XKT). Request reprocess will not produce XKT until an admin turns it on.",
      fields,
    );
  }
  if (ev.causeBucket === "xkt_dependency" || ev.causeBucket === "dependency") {
    return fill(
      "Opened — a model was supplied ({source}) but XKT conversion did not run ({reason}). Request reprocess will not produce XKT until that dependency is on the publish runner.",
      fields,
    );
  }
  if (ev.causeBucket === "retry_upload") {
    return fill(
      "Opened — a model was supplied ({source}) but geometry was not extracted ({reason}). Request reprocess can retry that upload.",
      fields,
    );
  }
  if (ev.causeBucket === "retry_conversion") {
    return fill(
      "Opened — a model was supplied ({source}) but XKT conversion failed ({reason}). Request reprocess can retry that conversion.",
      fields,
    );
  }
  return fill(
    "Opened — a model was supplied ({source}) but the extractor did not produce a mesh ({reason}). This snapshot does not name a more specific cause. Inspect the manifest in Versions.",
    fields,
  );
}

const dwgStoredWarning = (ev) =>
  (ev?.warnings || []).some((w) => String(w).toLowerCase().includes("dwg stored, not extracted"));

const hasDocumentEvidence = (ev) =>
  Boolean(
    ev &&
      typeof ev === "object" &&
      (ev.documentControlRows > 0 ||
        ev.pdfPageRows > 0 ||
        ev.pdfTableRows > 0 ||
        ev.boqLines > 0 ||
        ev.scheduleRows > 0 ||
        ev.hasRcd),
  );

function unrecordedModelWithDocs(ev, rebuilt = "") {
  if (!ev || ev.kind !== "unknown") return false;
  if ((ev.ownerSkip && ev.ownerSkip !== "no_owner_stp") || (ev.xeokitSkip && ev.xeokitSkip !== "no_ifc_candidates")) {
    return false;
  }
  return Boolean(rebuilt) || hasDocumentEvidence(ev);
}

function documentNextAction(ev, detail) {
  if (ev.documentControlRows > 0) return act("docs", "Review drawings list", "Review drawings list →", "documents", detail);
  if (ev.hasRcd) return act("rcd", "Open RCD", "Open RCD (Design Intent) →", "documents", detail);
  return act("outputs", "Open Outputs", "Open Outputs →", "documents", detail);
}

export function openStatusLine(ev) {
  if (!ev || typeof ev !== "object") {
    return tr("Opened — this snapshot does not record whether a 3D model was supplied. Inspect the manifest in Versions.");
  }
  if (ev.geometryReady) {
    return tr("Opened — this snapshot records a geometry URL, but this Open did not load it. Inspect the manifest in Versions.");
  }
  const rebuilt = reconstructionSentence(ev.reconstruction);
  const docFallback = unrecordedModelWithDocs(ev, rebuilt);
  if (rebuilt && (ev.kind === "document_only" || ev.kind === "no_evidence" || docFallback)) return rebuilt;
  if ((ev.kind === "document_only" || docFallback) && dwgStoredWarning(ev)) {
    return tr(
      "Opened — usable document evidence remains on this snapshot. DWG is stored, not converted — no dwg2dxf or ODA converter on this runner.",
    );
  }
  if (ev.kind === "document_only" || docFallback) return documentStatus(ev);
  if (ev.kind === "no_evidence") {
    return tr("Opened — this snapshot records no supplied 3D model and no extracted document rows. Bring in a bid package.");
  }
  if (ev.kind === "mixed_partial") {
    const fields = { source: ev.affectedSource, reason: reasonClause(ev.reason) };
    if (ev.causeBucket === "occ" && dwgStoredWarning(ev)) {
      return fill(
        "Opened — usable document evidence remains on this snapshot, and geometry was not extracted ({reason}) from {source}. OCC / pythonocc-core is missing, so Request reprocess will not produce a mesh until that dependency is on the publish runner. DWG is stored, not converted — no dwg2dxf or ODA converter on this runner.",
        fields,
      );
    }
    if (ev.causeBucket === "occ") {
      return fill(
        "Opened — usable document evidence remains on this snapshot, and geometry was not extracted ({reason}) from {source}. OCC / pythonocc-core is missing, so Request reprocess will not produce a mesh until that dependency is on the publish runner.",
        fields,
      );
    }
    if (dwgStoredWarning(ev)) {
      return fill(
        "Opened — usable document evidence remains on this snapshot, and geometry was not extracted ({reason}) from {source}. DWG is stored, not converted — no dwg2dxf or ODA converter on this runner.",
        fields,
      );
    }
    return fill(
      "Opened — usable document evidence remains on this snapshot, and geometry was not extracted ({reason}) from {source}.",
      fields,
    );
  }
  if (ev.kind === "model_extraction_unavailable") return extractionStatus(ev);
  const skips = [ev.ownerSkip, ev.xeokitSkip].filter(Boolean).map(reasonClause).join("; ");
  if (skips) {
    return fill(
      "Opened — this snapshot does not record whether a 3D model was supplied ({skips}). Inspect the manifest in Versions.",
      { skips },
    );
  }
  return tr("Opened — this snapshot does not record whether a 3D model was supplied. Inspect the manifest in Versions.");
}

export function nextAction(ev) {
  const detail = openStatusLine(ev);
  const rebuilt = reconstructionSentence(ev?.reconstruction);
  if (
    ev &&
    (ev.kind === "document_only" || unrecordedModelWithDocs(ev, rebuilt) || (ev.kind === "no_evidence" && rebuilt))
  ) {
    return documentNextAction(ev, detail);
  }
  if (!ev || ev.kind === "unknown") {
    return act("versions", "Inspect this snapshot", "Inspect this snapshot in Versions →", "snapshot_unknown", detail);
  }
  if (ev.kind === "no_evidence") {
    return act("bid_upload", "Bring in a bid package", "Bring in bid package →", "no_evidence", detail);
  }
  if (ev.retryCanHelp) {
    return act("versions", "Request reprocess", "Request reprocess in Versions →", "geometry_retry", detail);
  }
  if (ev.kind === "mixed_partial" && (ev.boqLines > 0 || ev.scheduleRows > 0)) {
    return act("outputs", "Open Outputs", "Open Outputs →", "documents", detail);
  }
  if (ev.kind === "mixed_partial" || ev.kind === "model_extraction_unavailable") {
    return act("versions", "Inspect this snapshot", "Inspect this snapshot in Versions →", "geometry_unavailable", detail);
  }
  return act("versions", "Inspect this snapshot", "Inspect this snapshot in Versions →", "snapshot_unknown", detail);
}

const bothConflict = (l, r) => {
  const a = text(l);
  const b = text(r);
  return Boolean(a && b && a !== b);
};

function ownerPrefix(raw) {
  const s = text(raw).replace(/^luxon-bids\//i, "luxon/").replace(/\/+$/, "");
  const cut = s.indexOf("/_dryrun/");
  return cut > 0 ? s.slice(0, cut) : s;
}

export function evidenceAppliesToBid(evidence, bidContext) {
  if (!evidence || !bidContext || typeof bidContext !== "object") return true;
  const id = evidence.identity || {};
  if (bothConflict(bidContext.project, id.project)) return false;
  const prefix = ownerPrefix(bidContext.prefix || bidContext.keyPrefix);
  const rawCtxPrefix = ownerPrefix(
    bidContext.prefix || bidContext.keyPrefix || bidContext.key_prefix || bidContext.spacesKeyPrefix,
  );
  const ctxBid = text(bidContext.bid) === "_legacy" ? (bidFromKeyPrefix(rawCtxPrefix) || "_legacy") : text(bidContext.bid);
  const evBid = id.bid === "_legacy" ? (bidFromKeyPrefix(id.spacesKeyPrefix) || "_legacy") : text(id.bid);
  if (bothConflict(ctxBid, evBid)) return false;
  if (bothConflict(prefix, ownerPrefix(id.spacesKeyPrefix))) return false;
  const ctxRun = text(bidContext.computeRunId);
  if (ctxRun === "opened") return true;
  return !bothConflict(ctxRun, id.computeRunId);
}

export function waitingSliceForOpen(manifest, bidContext) {
  if (!asObject(manifest)) return null;
  const evidence = readSnapshotEvidence(manifest);
  if (!evidenceAppliesToBid(evidence, bidContext)) {
    return {
      label: "Opening this snapshot",
      detail: tr(
        "This snapshot's evidence does not match the bid now showing. Wait for this Open to finish before using the other bid's actions.",
      ),
      pathway: { id: "versions" },
      signal: "snapshot_mismatch",
    };
  }
  if (evidence.geometryReady) return null;
  const action = nextAction(evidence);
  return { label: action.label, detail: action.detail, pathway: { id: action.panelId }, signal: action.signal };
}

export function snapshotCapabilityDelta(openedManifest, newerManifest) {
  const opened = readSnapshotEvidence(openedManifest);
  const newer = readSnapshotEvidence(newerManifest);
  return {
    opened,
    newer,
    newerGeometryNotOnOpened: newer.geometryUrls.filter((u) => !opened.geometryUrls.includes(u)),
    sameSnapshot: Boolean(opened.identity.computeRunId && opened.identity.computeRunId === newer.identity.computeRunId),
  };
}

export function sameSnapshotPrefix(left, right) {
  return text(left).replace(/\/+$/, "") === text(right).replace(/\/+$/, "");
}

export function documentControlAbsence(evidence, httpStatus) {
  const status = Number(httpStatus) || 0;
  const ev = evidence && typeof evidence === "object" ? evidence : readSnapshotEvidence(null);
  const showStep = ev.modelSupplied === true;
  const versAct = [{ label: "Open Versions →", id: "versions" }];
  if (status === 401 || status === 403) {
    return abs(
      "access",
      fill("The drawings list could not be read (HTTP {status}). Sign in with a role that can read this bid.", { status }),
      false,
      [{ label: "Open Chat settings →", id: "chat" }],
    );
  }
  if (status >= 500) {
    return abs(
      "retrieval",
      fill("The drawings list could not be retrieved (HTTP {status}). This is not proof the snapshot has no drawings.", { status }),
      false,
      versAct,
    );
  }
  if (status === 404 && ev.documentControlRows > 0) {
    return abs(
      "retrieval",
      fill("This snapshot recorded {n} drawings but document_control.csv could not be retrieved.", {
        n: ev.documentControlRows,
      }),
      showStep,
      versAct,
    );
  }
  if (status === 404 && ev.ingest === "fail") {
    return abs(
      "processing_failed",
      tr("PDF ingest failed on this snapshot, so the drawings list was not produced. Request reprocess can retry the document parse."),
      showStep,
      [{ label: "Request reprocess / Open in Versions →", id: "versions" }],
    );
  }
  if (status === 404 && ev.hasValidation) {
    const actions = [...versAct];
    if (ev.pdfPageRows > 0 || ev.pdfTableRows > 0 || ev.boqLines > 0) {
      actions.unshift({ label: "Open Outputs →", id: "outputs" });
    }
    if (ev.kind === "document_only") actions.push({ label: "Add a model (optional) →", id: "bid_upload" });
    return abs(
      "not_produced",
      tr("This snapshot did not produce a drawings list. Request reprocess will not invent one."),
      showStep,
      actions,
    );
  }
  return abs(
    "unknown",
    tr("This snapshot does not say whether a drawings list was produced. Inspect the manifest in Versions."),
    false,
    versAct,
  );
}
