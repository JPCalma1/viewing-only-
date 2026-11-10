/**
 * Luxon xeokit bid-upload panel.
 *
 * Lets an estimator drag a folder of bid inputs (PDFs, IFC, STEP, BOQ workbooks,
 * etc.) into the viewer and have them uploaded directly to DigitalOcean Spaces
 * via presigned POST URLs minted by OpenClaw. Replaces the historical "drop the
 * files into projects/<bid>/ and git push LFS" workflow, which does not scale
 * past one bid (.git is already 1 GB after one).
 *
 * Architecture (Pattern A in app/docs/XEOKIT_BID_UPLOAD.md):
 *
 *   browser  --POST /v1/uploads/sign-->     OpenClaw  (mints presigned POST per file)
 *   browser  --POST presigned_url-->        Spaces    (direct, no proxy)
 *   browser  --POST /v1/uploads/complete--> OpenClaw  (registers bid + optional publish)
 *
 * Reuses gateway_settings.js so the LLM panel and this panel share one bearer
 * token and one Settings popover. If no gateway is configured, the panel runs
 * in MOCK mode and simulates upload progress so the UX is observable offline.
 *
 * Design constraints (do not relax without security review):
 *   1. Bid prefix is validated client-side AND on the gateway. Reserved
 *      prefixes (_outputs/, _viewer/, _manifests/) are rejected because those
 *      belong to the publish-side write surface. The gateway must enforce the
 *      same allowlist; this client-side check is UX, not security.
 *   2. Per-file size cap defaults to 200 MB but is overridable by the gateway
 *      response (server is authoritative).
 *   3. Content-type allowlist is conservative (PDF, IFC/STEP via octet-stream,
 *      common image and spreadsheet types). Unknown types are flagged and
 *      uploaded only when the user explicitly opts in.
 *   4. Process-after-upload defaults ON so Upload → Openable is the happy
 *      path; estimators can still uncheck to register receipts only.
 */

import { getGatewayConfig, onSettingsChange } from "./gateway_settings.js";
import { activeBidUploadPrefix, placeBidNameBeforeBind } from "./bid_upload_bind_context.js";
import { friendlyErrorLine } from "./error_messages.js";
import * as eventBus from "./event_bus.js";
import { installPanelDropTarget } from "./ui/panel_drop.js";
import { notConnectedStatus } from "./pathway_button.js";
import { applyUploadCompletion } from "./upload_completion_cta.js";
import { storedRowMessage } from "./upload_row_status.js";
import { rememberUploadStatus, loadUploadStatus, syncUploadStatusBanner, uploadStickyNextPanel } from "./upload_status_persist.js";
import { requestSignedPolicies, notifyComplete } from "./bid_upload_api.js";
import { validateBidPrefix } from "./bid_prefix.js";
import { buildBidUploadIngestChrome } from "./ingest_honesty_strip.js";
import {
  BID_NAME_HINT,
  BID_SUMMARY_OUT_LABEL,
  spPulledStatusLine,
  spNothingStagedLine,
  buildBidSummaryArtifact,
  triggerArtifactDownload,
  announceServerTransferred,
  wireSourceSegments,
  screenQueuedFile,
  warnUploadFile,
  warnUploadBatch,
} from "./bid_upload_support.js";
import { attachClimbStrip } from "./climb_strip.js";
import { attachFamilyProposal, refreshRowMeta, sweepQueueFamilies } from "./arrivals_tray.js";
import { inferSourceType } from "./ingest_file_sort.js";

export { validateBidPrefix } from "./bid_prefix.js";
const MAX_CONCURRENT_UPLOADS = 3;
const DEFAULT_PER_FILE_BYTE_CAP = 200 * 1024 * 1024;
const DEFAULT_CONTENT_TYPE = "application/octet-stream";

// Luxos EA Phase 1: every file uploaded through this panel can carry a
// source_type so the publish pipeline routes it to the right APO loader.
// Five families; "auto" is the default and infers per-file from the file
// extension. Mirrors examples/openclaw_sign_upload.py SOURCE_TYPES.
const SOURCE_TYPE_OPTIONS = [
  { id: "auto", label: "Auto (pick by file type)" },
  { id: "intent", label: "Project intent (briefs, RFPs)" },
  { id: "commercial", label: "Commercial (BOQ, rate cards)" },
  { id: "vendor", label: "Vendor (cut sheets, spec PDFs)" },
  { id: "cad", label: "CAD / 3D (IFC, STEP, DXF)" },
  { id: "system", label: "System / project files" },
];

const SOURCE_TYPE_PLAIN = {
  intent: "project intent",
  commercial: "commercial pricing",
  vendor: "vendor references",
  cad: "CAD / 3D",
  system: "system files",
};

const EXTENSION_CONTENT_TYPES = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  csv: "text/csv",
  txt: "text/plain",
  json: "application/json",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  // CAD/BIM formats are not officially registered; fall back to octet-stream
  // and let the gateway's content-type allowlist + size cap gate them.
  ifc: DEFAULT_CONTENT_TYPE,
  step: DEFAULT_CONTENT_TYPE,
  stp: DEFAULT_CONTENT_TYPE,
  stpz: DEFAULT_CONTENT_TYPE,
  dxf: DEFAULT_CONTENT_TYPE,
  dwg: DEFAULT_CONTENT_TYPE,
  rvt: DEFAULT_CONTENT_TYPE,
  zip: "application/zip",
};

/** @typedef {"pending" | "uploading" | "done" | "error" | "cancelled"} FileStatus */
/**
 * @typedef {object} BidFile
 * @property {File} file
 * @property {string} relPath          Path relative to the dropped folder root
 * @property {string} contentType
 * @property {string} sourceType
 * @property {string} sourceTypeLabel
 * @property {FileStatus} status
 * @property {number} progress         0..1
 * @property {string} message          Last status / error string
 * @property {string} etag             ETag returned by Spaces on success
 * @property {HTMLElement} rowEl
 * @property {HTMLElement} progressEl
 * @property {HTMLElement} statusEl
 */

function el(tag, props = {}, children = []) {
  const e = document.createElement(tag);
  Object.assign(e, props);
  for (const c of children) {
    if (c == null) continue;
    e.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return e;
}

function formatBytes(n) {
  if (!Number.isFinite(n) || n < 0) return "?";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(v >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

function inferContentType(name) {
  const ext = (name.split(".").pop() || "").toLowerCase();
  return EXTENSION_CONTENT_TYPES[ext] || DEFAULT_CONTENT_TYPE;
}

/**
 * Walk an HTML5 dropped DataTransferItem tree and collect Files with their
 * relative paths. Falls back to the flat FileList when the API isn't available.
 * @param {DataTransfer} dt
 * @returns {Promise<{file: File, relPath: string}[]>}
 */
async function collectDroppedFiles(dt) {
  const out = [];
  const items = dt.items ? Array.from(dt.items) : [];
  if (items.length && typeof items[0].webkitGetAsEntry === "function") {
    const entries = items
      .map((i) => i.webkitGetAsEntry())
      .filter((e) => e != null);
    await Promise.all(entries.map((e) => walkEntry(e, "", out)));
    return out;
  }
  for (const f of Array.from(dt.files || [])) {
    out.push({ file: f, relPath: f.name });
  }
  return out;
}

/**
 * Recursively walk a FileSystemEntry tree. Skips dotfiles and __MACOSX noise.
 * @param {any} entry
 * @param {string} path
 * @param {{file: File, relPath: string}[]} out
 */
async function walkEntry(entry, path, out) {
  if (!entry) return;
  const name = entry.name;
  if (!name || name.startsWith(".") || name === "__MACOSX") return;
  const here = path ? `${path}/${name}` : name;
  if (entry.isFile) {
    await new Promise((resolve) => {
      entry.file(
        (f) => {
          out.push({ file: f, relPath: here });
          resolve();
        },
        () => resolve(),
      );
    });
    return;
  }
  if (entry.isDirectory) {
    const reader = entry.createReader();
    let chunk;
    do {
      chunk = await new Promise((resolve) => reader.readEntries(resolve, () => resolve([])));
      for (const child of chunk) {
        await walkEntry(child, here, out);
      }
    } while (chunk.length);
  }
}

/**
 * Upload one file with a presigned POST policy. Uses XHR for upload progress
 * events (fetch does not expose progress).
 *
 * @param {{ url: string, fields: Record<string,string> }} signed
 * @param {BidFile} bf
 * @param {(p: number) => void} onProgress
 * @returns {Promise<string>}  ETag from Spaces
 */
function uploadOneViaPresignedPost(signed, bf, onProgress) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(signed.fields || {})) {
      fd.append(k, v);
    }
    fd.append("Content-Type", bf.contentType);
    fd.append("file", bf.file, bf.file.name);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", signed.url, true);
    xhr.upload.addEventListener("progress", (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(Math.min(1, ev.loaded / ev.total));
      }
    });
    xhr.addEventListener("error", () => reject(new Error("upload blocked by storage (CORS or network)")));
    xhr.addEventListener("abort", () => reject(new Error("upload aborted")));
    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const etag = (xhr.getResponseHeader("ETag") || "").replace(/^"|"$/g, "");
        onProgress(1);
        resolve(etag);
      } else {
        reject(new Error(`Spaces HTTP ${xhr.status}: ${(xhr.responseText || "").slice(0, 240)}`));
      }
    });
    xhr.send(fd);
  });
}

/**
 * Run uploads with a small concurrency window. We do not Promise.all() because
 * a folder with 200 PDFs would open 200 sockets and starve everything else.
 *
 * @param {BidFile[]} files
 * @param {{ url: string, fields: Record<string,string> }[]} policies
 */
async function runUploadsWithConcurrency(files, policies) {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(MAX_CONCURRENT_UPLOADS, files.length) }, async () => {
    while (true) {
      const i = cursor++;
      if (i >= files.length) return;
      const bf = files[i];
      const signed = policies[i];
      bf.status = "uploading";
      bf.message = "Uploading…";
      renderRow(bf);
      try {
        const etag = await uploadOneViaPresignedPost(signed, bf, (p) => {
          bf.progress = p;
          renderRow(bf);
        });
        bf.etag = etag;
        bf.status = "done";
        // Honest post-PUT copy: Spaces success ≠ processed / openable.
        bf.message = storedRowMessage(bf);
      } catch (e) {
        bf.status = "error";
        bf.message = e instanceof Error ? e.message : String(e);
      }
      renderRow(bf);
    }
  });
  await Promise.all(workers);
}

/**
 * MOCK mode worker: simulate a 1-2s upload per file with progress so the
 * panel UX is observable before any droplet exists.
 * @param {BidFile[]} files
 */
async function runMockUploads(files) {
  for (const bf of files) {
    bf.status = "uploading";
    bf.message = "mock upload";
    renderRow(bf);
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      await new Promise((r) => setTimeout(r, 80));
      bf.progress = i / steps;
      renderRow(bf);
    }
    bf.etag = "mock-etag";
    bf.status = "done";
    bf.message = "[mock] would PUT to Spaces";
    renderRow(bf);
  }
}

function renderRow(bf) {
  if (!bf.rowEl) return;
  bf.progressEl.style.width = `${Math.round((bf.progress || 0) * 100)}%`;
  bf.statusEl.textContent = bf.message || bf.status;
  bf.rowEl.dataset.status = bf.status;
  if (bf.status === "uploading") {
    rememberUploadStatus({
      text: `Uploading ${bf.relPath || bf.file?.name || "file"}… ${Math.round((bf.progress || 0) * 100)}%`,
      kind: "mock",
      uploading: true,
    });
    syncUploadStatusBanner();
  } else if (bf.status === "done" && bf.message) {
    rememberUploadStatus({ text: bf.message, kind: "live", uploading: false });
    syncUploadStatusBanner();
  }
}

/**
 * Announce successfully-uploaded files on the ingest bus.
 *
 * The SharePoint-pull path emits `ingest:row_added` at stage time and the
 * All-Ingest panel emits it on refresh, but a plain drag/drop (or "From
 * computer") upload historically emitted nothing — so a manual-only session
 * left the scorecard "Ingest landed" stage, the first-run coach `upload` step,
 * and the orchestration timeline blind to the most basic ingest action. This
 * closes that gap so EVERY ingest path feeds the same loop signal.
 *
 * SharePoint-staged rows already announced at stage time (skip to avoid a
 * double count); errored rows never reached the bid (skip). Idempotent per
 * file via `ingestAnnounced`. Pure given an injected bus, so it is unit-tested
 * directly without driving the timer-based mock upload.
 *
 * @param {{ publish?: Function }} bus
 * @param {Array<object>} files queued BidFile records
 * @returns {number} count of files newly announced
 */
export function announceUploadedIngest(bus, files) {
  let announced = 0;
  for (const bf of Array.isArray(files) ? files : []) {
    if (!bf || bf.ingestAnnounced) continue;
    if (bf.provenanceSource === "sharepoint") continue;
    if (bf.status === "error") continue;
    bf.ingestAnnounced = true;
    const name = (bf.file && bf.file.name) || bf.relPath || "";
    try {
      bus?.publish?.("ingest:row_added", {
        source: "upload",
        rowId: `upload:${bf.relPath || name}`,
        filename: name,
        sourceType: bf.sourceType || "",
      });
    } catch {
      /* bus publish is best-effort */
    }
    announced += 1;
  }
  return announced;
}

/**
 * Mount the bid upload panel.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.panelEl
 * @param {HTMLButtonElement | null} opts.toggleBtn
 * @param {(() => void)=} opts.onBackToIngest
 * @param {((runId: string, keyPrefix: string) => void)=} opts.onOrchestratorStarted
 * @param {(() => string)=} opts.getWorkspaceSessionId
 * @param {{ open: (onPull: (items: object[]) => void) => void,
 *           sendBack?: (artifact: { name: string, contentText: string }) => Promise<object> }=} opts.workspacePull
 *   When provided (non-guest), renders a "From SharePoint" segment. `open` hands
 *   a pull callback to the host (which opens the lazy picker, fetches content,
 *   and calls back with item descriptors carrying `contentText` + provenance).
 *   `sendBack` performs the mock governed write-back of an AEP AI artefact to the
 *   workspace. Omitted in guest/demo (segment hidden).
 * @returns {{ stageWorkspaceItems: (items: object[]) => number }}
 */
export function mountBidUploadPanel({
  panelEl,
  toggleBtn,
  onBackToIngest,
  onOrchestratorStarted,
  getWorkspaceSessionId,
  workspacePull,
}) {
  /** @type {BidFile[]} */
  let queue = [];
  // True only while an upload is in flight. Guards the Clear button from
  // swapping the queue out from under the in-flight sign/upload/complete loop
  // (uploadBtn.disabled can't be reused — refreshSummary also toggles it on an
  // empty queue).
  let uploading = false;

  // Assigned to the real implementation when `workspacePull` is wired (below);
  // a no-op otherwise so the returned handle is always callable.
  let _stageWorkspaceItems = () => 0;

  const statusEl = el("div", { className: "bid-status" });
  const headerRow = el(
    "div",
    { className: "bid-header-row" },
    [
      el("h4", { textContent: "Live Bid Package" }),
      onBackToIngest
        ? el(
            "button",
            {
              type: "button",
              className: "bid-clear-btn",
              textContent: "← Add Files",
              title: "Goes back to how files enter this bid. Next: pick Bind the library or add files from this device. Basis: you left that chooser to look at a folder; this does not Bind or Process.",
            },
            [],
          )
        : null,
    ],
  );
  const headerBackBtn = onBackToIngest
    ? headerRow.querySelector("button")
    : null;
  if (headerBackBtn) {
    headerBackBtn.addEventListener("click", onBackToIngest);
  }
  const {
    routeBanner,
    hint,
    honestyHost,
    refreshIngestHonesty,
    dropzoneSub,
  } = buildBidUploadIngestChrome(el);

  const prefixInput = el("input", {
    type: "text",
    className: "bid-prefix-input",
    placeholder: "pilot-1",
    spellcheck: false,
    autocomplete: "off",
  });
  const prefixField = el("label", { className: "bid-field" }, [
    el("span", { textContent: "Bid name (a short name such as pilot-1)" }),
    prefixInput,
    el("span", { className: "bid-field-hint", textContent: BID_NAME_HINT }),
  ]);

  // Luxos EA Phase 1 -- per-batch source-type selector: sets the default for
  // files added after it; "Auto" infers per extension; re-selecting after
  // files are queued retags the queue (correct a wrong default, no re-drop).
  const sourceTypeSelect = document.createElement("select");
  sourceTypeSelect.className = "bid-source-type-select";
  for (const opt of SOURCE_TYPE_OPTIONS) {
    const optionEl = document.createElement("option");
    optionEl.value = opt.id;
    optionEl.textContent = opt.label;
    sourceTypeSelect.appendChild(optionEl);
  }
  const sourceTypeField = el("label", { className: "bid-field" }, [
    el("span", { textContent: "File type (auto-detected unless overridden)" }),
    sourceTypeSelect,
  ]);

  const dropZone = el("div", { className: "bid-dropzone", tabIndex: 0 });
  // Two layers: the idle prompt and a "release" prompt swapped in by CSS while
  // a drag is over the zone or anywhere over the panel (see panel_drop.js).
  dropZone.innerHTML =
    "<div class=\"bid-dropzone-idle\">" +
    "<span class=\"bid-dropzone-icon\" aria-hidden=\"true\">⬆</span>" +
    "<strong>Drag files here, or click to browse</strong>" +
    `<span class="bid-dropzone-sub">${dropzoneSub}</span>` +
    "</div><div class=\"bid-dropzone-active\">Release to add the files</div>";

  // Click-to-pick uses a PLAIN multi-file input so the OS dialog lists files
  // (`webkitdirectory` forces folder-only mode — the "From my computer shows
  // nothing" bug). Whole-folder upload stays on the button + drag-and-drop.
  const filePicker = el("input", {
    type: "file",
    className: "bid-file-picker",
    multiple: true,
  });

  const folderPicker = el("input", {
    type: "file",
    className: "bid-file-picker",
    multiple: true,
  });
  folderPicker.setAttribute("webkitdirectory", "");
  folderPicker.setAttribute("directory", "");

  const folderRow = el("div", { className: "bid-folder-row" });
  const folderBtn = el("button", {
    type: "button",
    className: "bid-folder-btn",
    textContent: "Pick a whole folder instead",
  });
  folderRow.appendChild(folderBtn);
  // Surface the real capacity envelope so non-technical users know what they
  // can throw at it: the per-file cap is the same 200 MB the client and the
  // sign-upload policy both enforce, and a whole folder is fair game (the drop
  // zone and the folder button both recurse into subfolders).
  folderRow.appendChild(
    el("span", {
      className: "bid-capacity-hint",
      textContent:
        "Up to 200 MB per file. Drop a whole folder to bring in every file inside it.",
    }),
  );

  const fileList = el("div", { className: "bid-file-list" });
  const summary = el("div", { className: "bid-summary" });

  const publishCb = el("input", {
    type: "checkbox",
    className: "bid-publish-cb",
    checked: true,
  });
  // Default ON — Bring-in happy path is Upload → Process → Openable snapshot.
  publishCb.checked = true;
  const publishLabel = el("label", { className: "bid-publish-label" }, [
    publishCb,
    " Process after upload (no STEP library file needed first)",
  ]);

  const uploadBtn = el("button", {
    type: "button",
    className: "bid-upload-btn",
    textContent: "Upload & Process",
  });
  const clearBtn = el("button", {
    type: "button",
    className: "bid-clear-btn",
    textContent: "Clear",
  });

  const actionsRow = el("div", { className: "bid-actions-row" }, [uploadBtn, clearBtn]);

  const nextCtaHost = el("div", { className: "bid-upload-next-host" });

  panelEl.appendChild(headerRow);
  panelEl.appendChild(statusEl);
  panelEl.appendChild(nextCtaHost);
  panelEl.appendChild(routeBanner);
  panelEl.appendChild(hint);
  panelEl.appendChild(honestyHost);
  placeBidNameBeforeBind(panelEl, prefixField);
  panelEl.appendChild(sourceTypeField);
  panelEl.appendChild(dropZone);
  panelEl.appendChild(folderRow);
  panelEl.appendChild(filePicker);
  panelEl.appendChild(folderPicker);
  // Actions stay above the (often long) file list so Upload never scrolls away (UAT #29).
  panelEl.appendChild(publishLabel);
  panelEl.appendChild(actionsRow);
  panelEl.appendChild(summary);
  // Census gap 1: climb presence on the busiest door (staged ◌ · seeds · need).
  const climbStrip = attachClimbStrip({ host: panelEl, getPrefix: () => lastValidatedPrefix || activeBidUploadPrefix(panelEl) });
  panelEl.appendChild(fileList);

  let stickyUploadLine = "";
  let lastValidatedPrefix = "";
  /** Keep sticky banner aligned with the in-panel completion CTA (incl. Process-now). */
  function syncStickyFromCompletion(model) {
    stickyUploadLine = String(model?.text || statusEl.textContent || stickyUploadLine).trim();
    const ctaId = model?.cta?.id || "";
    rememberUploadStatus({
      text: stickyUploadLine,
      kind: model?.kind || "live",
      uploading: false,
      nextPanel: uploadStickyNextPanel(ctaId),
      nextCta: ctaId,
      keyPrefix: lastValidatedPrefix || String(prefixInput?.value || "").trim(),
    });
    syncUploadStatusBanner();
  }
  function updateStatus() {
    const cfg = getGatewayConfig();
    // Never wipe an in-flight / completed upload line (settings refresh used to).
    if (uploading || stickyUploadLine) return;
    if (!cfg.configured) {
      notConnectedStatus(statusEl, "Not connected — open Chat → Settings and set Service URL + access token. Then return here to upload.");
      statusEl.className = "bid-status bid-status-mock";
    } else {
      try {
        const u = new URL(cfg.gatewayUrl);
        statusEl.textContent = `Connected to ${u.host}. Ready to upload a live bid package.`;
      } catch {
        notConnectedStatus(statusEl, "Connection address looks wrong. Open Chat → Settings to fix.");
      }
      statusEl.className = "bid-status bid-status-live";
    }
  }
  const prior = loadUploadStatus();
  if (prior?.text && !prior.uploading) {
    stickyUploadLine = prior.text;
    statusEl.textContent = prior.text;
    statusEl.className = `bid-status bid-status-${prior.kind || "live"}`;
  } else {
    updateStatus();
  }
  syncUploadStatusBanner();
  onSettingsChange(updateStatus);

  function refreshSummary() {
    refreshIngestHonesty(queue);
    if (!queue.length) {
      summary.textContent = "No files queued.";
      uploadBtn.disabled = true;
      return;
    }
    const total = queue.reduce((a, b) => a + b.file.size, 0);
    const done = queue.filter((b) => b.status === "done").length;
    const err = queue.filter((b) => b.status === "error").length;
    const warnLine = warnUploadBatch(queue).summaryLine;
    summary.textContent = `${queue.length} files ready · ${formatBytes(total)} total · uploaded ${done} · errors ${err}${warnLine ? ` · ${warnLine}` : ""}`;
    uploadBtn.disabled = false;
  }

  function addFile(file, relPath, provenance = null) {
    // Preflight: size cap + filename screen — one bad file, one named row.
    const skipLine = screenQueuedFile(file, relPath, { byteCap: DEFAULT_PER_FILE_BYTE_CAP, formatBytes });
    if (skipLine) {
      fileList.appendChild(el("div", { className: "bid-file-row bid-skipped", textContent: skipLine }));
      return null;
    }
    const warnLine = warnUploadFile(file, relPath);
    const ct = inferContentType(file.name);
    const selected = sourceTypeSelect.value || "auto";
    const sourceType = selected === "auto" ? inferSourceType(file.name) : selected;
    const sourceTypeLabel = SOURCE_TYPE_PLAIN[sourceType] || sourceType;
    const prov = provenance && typeof provenance === "object" ? provenance : null;
    const metaText = prov
      ? `${formatBytes(file.size)} · ${sourceTypeLabel} · SharePoint${prov.revisionTag ? ` ${prov.revisionTag}` : ""}`
      : `${formatBytes(file.size)} · ${ct} · ${sourceTypeLabel}`;
    /** @type {BidFile} */
    const bf = {
      file,
      relPath,
      contentType: ct,
      sourceType,
      sourceTypeLabel,
      status: "pending",
      progress: 0,
      message: warnLine || "queued",
      warning: warnLine,
      etag: "",
      provenance: prov,
      provenanceSource: prov ? String(prov.source || "") : "",
      rowEl: null,
      progressEl: null,
      statusEl: null,
    };
    const progressEl = el("div", { className: "bid-progress-fill" });
    const progressTrack = el("div", { className: "bid-progress-track" }, [progressEl]);
    const statusCell = el("div", { className: "bid-row-status", textContent: warnLine || "Queued" });
    const row = el(
      "div",
      { className: "bid-file-row" },
      [
        el("div", { className: "bid-row-name", textContent: relPath }),
        el("div", { className: "bid-row-meta", textContent: metaText }),
        progressTrack,
        statusCell,
      ],
    );
    if (warnLine) row.dataset.warning = "1";
    if (bf.provenanceSource) row.dataset.provenanceSource = bf.provenanceSource;
    bf.rowEl = row;
    bf.progressEl = progressEl;
    bf.statusEl = statusCell;
    fileList.appendChild(row);
    queue.push(bf);
    // Arrivals tray: the row carries its PROPOSED storage family.
    attachFamilyProposal(bf, { onChange: (b) => refreshRowMeta(b, formatBytes) });
    return bf;
  }

  async function onDropOrPick(transfer) {
    const files = await collectDroppedFiles(transfer);
    for (const { file, relPath } of files) {
      addFile(file, relPath);
    }
    refreshSummary();
  }

  dropZone.addEventListener("click", () => filePicker.click());
  dropZone.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      filePicker.click();
    }
  });
  // Whole-panel drop target + drag feedback — shared helper (see panel_drop.js).
  installPanelDropTarget({
    panelEl,
    dropZone,
    draggingClass: "bid-panel-dragging",
    onDrop: (dataTransfer) => void onDropOrPick(dataTransfer),
  });

  const ingestPicked = (input) => {
    const files = Array.from(input.files || []);
    for (const f of files) {
      const rel = f.webkitRelativePath || f.name;
      addFile(f, rel);
    }
    input.value = "";
    refreshSummary();
  };
  filePicker.addEventListener("change", () => ingestPicked(filePicker));
  folderPicker.addEventListener("change", () => ingestPicked(folderPicker));
  folderBtn.addEventListener("click", () => folderPicker.click());

  clearBtn.addEventListener("click", () => {
    if (uploading) return; // never reassign the queue mid-upload
    queue = [];
    fileList.innerHTML = "";
    refreshSummary();
  });

  // Retag everything in the queue when the user changes the source-type
  // dropdown after files were already added. Without this, an estimator
  // who realises the default is wrong has to clear + re-drop.
  sourceTypeSelect.addEventListener("change", () => {
    sweepQueueFamilies(queue, sourceTypeSelect.value || "auto", {
      inferSourceType,
      labelFor: (id) => SOURCE_TYPE_PLAIN[id] || id,
      formatBytes,
    });
  });

  uploadBtn.addEventListener("click", async () => {
    if (!queue.length) return;
    let prefix;
    try {
      prefix = validateBidPrefix(activeBidUploadPrefix(panelEl));
      lastValidatedPrefix = prefix;
    } catch (e) {
      statusEl.textContent = e instanceof Error ? e.message : String(e);
      statusEl.className = "bid-status bid-status-error";
      return;
    }

    const cfg = getGatewayConfig();
    uploading = true;
    uploadBtn.disabled = true;
    uploadBtn.textContent = "Uploading…";
    try {
      if (!cfg.configured) {
        await runMockUploads(queue);
        // Mock still exercises the real loop — announce so the scorecard/coach/timeline see the ingest land (mirrors SharePoint pull).
        announceUploadedIngest(eventBus, queue);
      } else {
        const sign = await requestSignedPolicies(prefix, queue);
        const policies = sign.uploads.map((u) => u.presigned_post);
        await runUploadsWithConcurrency(queue, policies);
        try {
          const doneBody = await notifyComplete(
            prefix,
            queue,
            publishCb.checked,
            typeof getWorkspaceSessionId === "function"
              ? String(getWorkspaceSessionId() || "")
              : "",
          );
          // The bid is registered: announce each (non-SharePoint) uploaded file
          // so every ingest path — not just SharePoint-pull — feeds the loop.
          announceUploadedIngest(eventBus, queue);
          climbStrip.refresh(); // the gateway's ingest hook just climbed this bid
          const runId = String(doneBody?.orchestrator?.run_id || "").trim();
          if (runId && typeof onOrchestratorStarted === "function") {
            try {
              onOrchestratorStarted(runId, prefix);
            } catch {
              /* no-op: UI callback is best effort */
            }
          }
          // C15 honesty + UAT #16: status + one primary next CTA (Process / Versions).
          applyUploadCompletion({
            statusEl,
            ctaHost: nextCtaHost,
            doneBody,
            publishChecked: publishCb.checked,
            fileCount: queue.length,
            prefix,
            publishCb,
            notifyComplete,
            getWorkspaceSessionId,
            onOrchestratorStarted,
            onModelChange: syncStickyFromCompletion,
          });
        } catch (e) {
          statusEl.textContent = friendlyErrorLine(e, { action: "finishing the upload" });
          statusEl.className = "bid-status bid-status-error";
          stickyUploadLine = statusEl.textContent;
          rememberUploadStatus({
            text: stickyUploadLine,
            kind: "error",
            uploading: false,
          });
          syncUploadStatusBanner();
          // Spaces PUT may have succeeded — offer Register without re-uploading.
          const doneRows = queue.filter((bf) => bf.status === "done");
          if (doneRows.length > 0) {
            nextCtaHost.replaceChildren();
            const row = document.createElement("div");
            row.className = "bid-upload-next";
            row.dataset.uploadNext = "register_retry";
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "bid-upload-btn bid-upload-next-btn";
            btn.textContent = "Register uploaded files";
            btn.addEventListener("click", async () => {
              btn.disabled = true;
              try {
                const doneBody = await notifyComplete(
                  prefix,
                  doneRows,
                  publishCb.checked,
                  typeof getWorkspaceSessionId === "function"
                    ? String(getWorkspaceSessionId() || "")
                    : "",
                );
                announceUploadedIngest(eventBus, doneRows);
                applyUploadCompletion({
                  statusEl,
                  ctaHost: nextCtaHost,
                  doneBody,
                  publishChecked: publishCb.checked,
                  fileCount: doneRows.length,
                  prefix,
                  publishCb,
                  notifyComplete,
                  getWorkspaceSessionId,
                  onOrchestratorStarted,
                  onModelChange: syncStickyFromCompletion,
                });
              } catch (err) {
                statusEl.className = "bid-status bid-status-error";
                notConnectedStatus(statusEl, friendlyErrorLine(err, { action: "registering the upload" }));
                btn.disabled = false;
              }
            });
            row.appendChild(btn);
            nextCtaHost.appendChild(row);
          }
          refreshSummary();
          return;
        }
      }
    } catch (e) {
      statusEl.className = "bid-status bid-status-error";
      notConnectedStatus(statusEl, friendlyErrorLine(e, { action: "starting the upload" }));
    } finally {
      uploading = false;
      uploadBtn.disabled = false;
      uploadBtn.textContent = "Upload & Process";
      refreshSummary();
      // Keep the terminal "Upload complete …" / error line — don't reset to the idle connection banner (that wiped the only top-of-panel proof of ingest).
    }
  });

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      panelEl.classList.toggle("visible");
    });
  }

  // ---------------------------------------------------------------
  // Workspace integration: a "From SharePoint" SEGMENT (not a new
  // panel/region) that toggles the drop zone for a connect+browse+pull
  // flow. Rendered only when the host wires `workspacePull` — guest/demo
  // omit it — so the UI surface budget + guest posture are untouched.
  // ---------------------------------------------------------------
  if (workspacePull && typeof workspacePull.open === "function") {
    const segComputer = el("button", {
      type: "button",
      className: "bid-seg-btn active",
      textContent: "From my computer",
    });
    segComputer.setAttribute("data-workspace", "segment-computer");
    segComputer.setAttribute("aria-pressed", "true");
    const segSharepoint = el("button", {
      type: "button",
      className: "bid-seg-btn",
      textContent: "From SharePoint",
    });
    segSharepoint.setAttribute("data-workspace", "segment-sharepoint");
    segSharepoint.setAttribute("aria-pressed", "false");
    const segmentRow = el("div", { className: "bid-source-segment" }, [
      segComputer,
      segSharepoint,
    ]);

    const spStatus = el("div", {
      className: "bid-sp-status",
      textContent:
        "SharePoint does not enter the bid through Chat, and clearing data will not connect it. Open my SharePoint to browse, then Pull. If you only see practice files, use From my computer.",
    });
    const browseBtn = el("button", {
      type: "button",
      className: "bid-sp-browse-btn",
      textContent: "Open my SharePoint",
    });
    browseBtn.setAttribute("data-workspace", "browse");
    const spStaged = el("div", { className: "bid-sp-staged" });

    const outLabel = el("div", {
      className: "bid-sp-out-label",
      textContent: BID_SUMMARY_OUT_LABEL,
    });
    const downloadBtn = el("button", {
      type: "button",
      className: "bid-sp-out-btn",
      textContent: "Download from AEP AI",
    });
    downloadBtn.setAttribute("data-workspace", "download");
    const sendBtn = el("button", {
      type: "button",
      className: "bid-sp-out-btn",
      textContent: "Send to SharePoint workspace",
    });
    sendBtn.setAttribute("data-workspace", "push");
    const outRow = el("div", { className: "bid-sp-out-row" }, [downloadBtn, sendBtn]);
    const sharepointSection = el("div", { className: "bid-sharepoint-section" }, [
      spStatus,
      browseBtn,
      spStaged,
      el("div", { className: "bid-sp-divider" }),
      outLabel,
      outRow,
    ]);
    sharepointSection.style.display = "none";

    const buildBidArtifact = () => buildBidSummaryArtifact(activeBidUploadPrefix(panelEl), queue);
    const triggerDownload = (artifact) => triggerArtifactDownload(artifact, panelEl);

    downloadBtn.addEventListener("click", () => {
      const artifact = buildBidArtifact();
      triggerDownload(artifact);
      try {
        eventBus.publish("workspace:files_downloaded", { count: 1, name: artifact.name });
      } catch {
        /* bus best-effort */
      }
      spStatus.textContent = `Downloaded ${artifact.name} — this device only, not a server receipt.`;
    });

    sendBtn.addEventListener("click", () => {
      if (!workspacePull || typeof workspacePull.sendBack !== "function") return;
      const artifact = buildBidArtifact();
      const prevText = sendBtn.textContent;
      sendBtn.disabled = true;
      sendBtn.textContent = "Sending…";
      void Promise.resolve(workspacePull.sendBack(artifact))
        .then((item) => {
          if (!item) {
            spStatus.textContent = "Send to SharePoint canceled — nothing was written.";
            return;
          }
          const where = item.path ? ` (${item.path})` : "";
          const how =
            item.conflictResolved === "overwrite"
              ? " — overwrote the existing file as a new revision"
              : item.conflictResolved === "keep-both"
                ? ` — kept both copies (saved as ${item.name})`
                : "";
          spStatus.textContent = `Sent ${artifact.name} to your SharePoint workspace${where}${how}.`;
        })
        .catch(() => {
          spStatus.textContent = "Could not send to SharePoint workspace.";
        })
        .finally(() => {
          sendBtn.disabled = false;
          sendBtn.textContent = prevText;
        });
    });

    wireSourceSegments({ dropZone, folderRow, sharepointSection, segComputer, segSharepoint });

    _stageWorkspaceItems = (items) => {
      const list = Array.isArray(items) ? items : [];
      // JB-5: server-transferred files skip the local queue — announce + say.
      const transferred = list.filter((it) => it && it.serverTransferred);
      if (transferred.length) {
        spStatus.textContent = announceServerTransferred(list);
        climbStrip.refresh(); // the ingest hook just climbed this bid
        return transferred.length;
      }
      let added = 0;
      let skippedNoContent = 0;
      for (const it of list) {
        if (!it || typeof it !== "object") continue;
        const name = String(it.name || "file");
        const content = it.contentBytes || it.contentText || "";
        if (!content) {
          // JB-4: said, never silently dropped (binaries used to vanish here).
          skippedNoContent += 1;
          continue;
        }
        // Infer from the name like local drag-drop — Graph mimeTypes
        // (model/step …) are not on the sign allowlist.
        const type = inferContentType(name);
        let file;
        try {
          file = new File([content], name, { type });
        } catch {
          // Engines without the File ctor: a named Blob suffices for the mock
          // upload path (it only reads name/size).
          file = new Blob([content], { type });
          try {
            file.name = name;
          } catch {
            /* read-only in some engines; relPath still carries the name */
          }
        }
        const provenance = {
          source: "sharepoint",
          itemId: String(it.id || ""),
          name,
          webUrl: String(it.webUrl || ""),
          revisionTag: String(it.revisionTag || ""),
          eTag: String(it.eTag || ""), cTag: String(it.cTag || ""),
          libraryId: String(it.libraryId || ""),
          path: String(it.path || ""),
          // Lineage for Docs: current vs replaced revision.
          status: String(it.status || ""),
          supersededById: String(it.supersededById || ""),
        };
        const bf = addFile(file, name, provenance);
        if (!bf) continue;
        added += 1;
        // Route through the ingest path: each pulled file is an ingest event,
        // stamped with where it came from so document lineage is real.
        try {
          eventBus.publish("ingest:row_added", {
            source: "sharepoint",
            rowId: `sp:${provenance.itemId || name}`,
            filename: name,
            provenance,
          });
        } catch {
          /* bus is best-effort */
        }
      }
      if (added > 0) {
        try {
          eventBus.publish("workspace:files_pulled", {
            count: added,
            source: "sharepoint",
          });
        } catch {
          /* bus is best-effort */
        }
        const n = queue.filter((b) => b.provenanceSource === "sharepoint").length;
        spStaged.textContent = n
          ? `${n} SharePoint file${n === 1 ? "" : "s"} staged in this bid.`
          : "";
        spStatus.textContent = spPulledStatusLine(added, skippedNoContent, warnUploadBatch(queue).warnings);
        refreshSummary();
        updateStatus();
      } else {
        spStatus.textContent = spNothingStagedLine(skippedNoContent, list.length);
      }
      return added;
    };

    browseBtn.addEventListener("click", () => {
      try {
        // JB-5: the gateway-lane server transfer needs this panel's bid name.
        workspacePull.open((items) => _stageWorkspaceItems(items), {
          getPrefix: () => activeBidUploadPrefix(panelEl),
        });
      } catch {
        /* host opener is best-effort; never break the panel */
      }
    });

    // Place the segment above the drop zone and the SharePoint view just below
    // it, so both share the existing "source" area (no new panel).
    dropZone.before(segmentRow);
    dropZone.after(sharepointSection);
  }

  refreshSummary();

  return {
    /** Stage SharePoint-pulled items (with contentText + provenance) into the
     *  bid queue and announce them on the ingest path. Returns the count added. */
    stageWorkspaceItems: (items) => _stageWorkspaceItems(items),
  };
}
