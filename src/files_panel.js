import { onSettingsChange } from "./gateway_settings.js";
import { bidScopedFetch, noteOpenBid } from "./bid_scoped_fetch.js";
import { paintSignedInLoadFailure, versionsLoadFailure, versionsLoadNeedsRetry } from "./gateway_connect_reason.js";
import {
  coerceBidSlugToAvailable,
  parseBidPrefixForViewer,
} from "./versions_panel.js";
import { pathwayButton } from "./pathway_button.js";
import { showNextStep } from "./next_steps/index.js";
import { filesRowStatusMessage } from "./upload_row_status.js";
import { isPlatformOutcome } from "./file_outcome_label.js";
import {
  spacesKeyForUploadRow,
  openSignedPreview,
  signUploadPreviewUrl,
  uploadRowOpenAffordance,
} from "./files_preview_action.js";
import { openFilePeek } from "./workspace/workspace_file_peek.js";
import { scheduleSignedPrefetch } from "./signed_download.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { followPanelBidEvents } from "./panel_bid_events.js";
import { prefixForSelection } from "./versions_bid_helpers.js";
import { tr } from "./i18n.js";
import * as eventBus from "./event_bus.js";
import { filesBasename, filesRowMatchesName, focusFilesRow } from "./files_focus.js";
import {
  FILES_TABLE_COLSPAN,
  SOURCE_SEAL_COLUMN,
  paintSourceSealCell,
} from "./source_seal_face.js";
import { appendFileDoorChip } from "./door_face.js";
import { refreshCatchJoinOn } from "./tuesday_rail_catch_join.js";
import { filesListPath } from "./files_query.js";
import { snapshotAlreadyOpen } from "./opened_loop_guard.js";

const FILES_EMPTY =
  "No files recorded for this project/bid yet. Upload via Add Files → Live Bid Package.";
const FILES_VERSIONS = "Request reprocess / Open in Versions →";

/**
 * Primary next click from Files — after Versions → Open, do not bounce back
 * to Versions (Files preview ≠ published snapshot Open).
 * @param {boolean} [opened]
 * @returns {{ label: string, panelId: string }}
 */
export function filesPrimaryNextPathway(opened = false) {
  if (opened) {
    return {
      label: "Open Platform Command →",
      panelId: "manufacturing",
    };
  }
  return {
      label: FILES_VERSIONS,
    panelId: "versions",
  };
}

function appendFilesRecovery(parent) {
  if (snapshotAlreadyOpen()) {
    parent.appendChild(pathwayButton(tr("From SharePoint / Add Files →"), { id: "bid_upload" }));
    return;
  }
  parent.appendChild(pathwayButton(tr("Add files →"), { id: "bid_upload" }));
  parent.appendChild(document.createTextNode(" "));
  parent.appendChild(pathwayButton(tr(FILES_VERSIONS), { id: "versions" }));
}

function _bidOptions(sel) {
  return [...(sel?.options || [])].map((o) => o.value).filter(Boolean);
}

/**
 * Group upload-log rows by the first path segment (folder). Pure helper for
 * UAT #17/#18 — turns a flat dump into readable folder sections.
 * @param {Array<{relPath?: string}>} rows
 * @returns {Array<{ folder: string, rows: object[] }>}
 */
export function groupFilesByFolder(rows) {
  const list = Array.isArray(rows) ? rows.slice() : [];
  list.sort((a, b) => String(a?.relPath || "").localeCompare(String(b?.relPath || "")));
  const groups = [];
  let current = null;
  for (const row of list) {
    const path = String(row?.relPath || "").replace(/^\/+/, "");
    const slash = path.indexOf("/");
    const folder = slash > 0 ? path.slice(0, slash) : "· root";
    if (!current || current.folder !== folder) {
      current = { folder, rows: [] };
      groups.push(current);
    }
    current.rows.push(row);
  }
  return groups;
}

/**
 * One-line label for the File column. Folder is already in the section header;
 * showing the full path with word-break:break-all stacked characters vertically.
 * @param {string|undefined|null} relPath
 * @returns {string}
 */
export function uploadLogDisplayName(relPath) {
  const path = String(relPath || "").replace(/^\/+/, "").trim();
  if (!path) return "—";
  const slash = path.lastIndexOf("/");
  return slash >= 0 ? path.slice(slash + 1) : path;
}

/**
 * Client filter for the upload log (UAT — many STP/PDF/PNG, hard to find).
 * Matches relPath, sourceType, status, request id (case-insensitive).
 * @param {Array<object>} rows
 * @param {string} query
 * @returns {object[]}
 */
export function filterFilesRows(rows, query) {
  const q = String(query || "")
    .trim()
    .toLowerCase();
  const list = Array.isArray(rows) ? rows : [];
  if (!q) return list.slice();
  return list.filter((row) => {
    const hay = [
      row?.relPath,
      row?.sourceType,
      row?.status,
      row?.uploadRequestId,
      row?.message,
      row?.contentType,
      row?.sha256,
    ]
      .map((x) => String(x || "").toLowerCase())
      .join(" ");
    return hay.includes(q);
  });
}

/**
 * @param {{
 *   panelEl: HTMLElement,
 *   toggleBtn: HTMLElement,
 *   getCurrentPrefix: () => string,
 *   onOpenSettings?: () => void,
 *   onOpenAddFiles?: () => void,
 *   onSignDownload?: (spacesKey: string) => Promise<string>,
 * }} opts
 */
export function mountFilesPanel({
  panelEl,
  toggleBtn,
  getCurrentPrefix,
  onOpenSettings,
  onOpenAddFiles,
  onSignDownload,
}) {
  if (!panelEl || !toggleBtn || typeof getCurrentPrefix !== "function") {
    return { dispose: () => {} };
  }

  panelEl.innerHTML = `<div class="versions-header-row"><h4>Upload log</h4><button type="button" data-files-refresh class="versions-refresh-btn">Refresh</button></div><div class="versions-status" data-files-status>—</div><div class="panel-quick-actions" data-files-actions></div><label class="versions-field"><span>Project</span><select data-files-project></select></label><label class="versions-field"><span>Bid</span><select data-files-bid></select></label><label class="versions-field"><span>Filter</span><input type="search" data-files-filter placeholder="name, .pdf, .stp, status…" autocomplete="off" /></label><div class="versions-list-wrap"><h5>Files for this bid (newest first)</h5><table class="versions-table" data-files-table><thead><tr><th>File</th><th>Preview</th><th>Source</th><th>Status</th><th>${SOURCE_SEAL_COLUMN}</th><th>Request</th><th>Time</th></tr></thead><tbody></tbody></table></div>`;

  const statusEl = /** @type {HTMLElement} */ (panelEl.querySelector("[data-files-status]"));
  const projectSel = /** @type {HTMLSelectElement} */ (panelEl.querySelector("[data-files-project]"));
  const bidSel = /** @type {HTMLSelectElement} */ (panelEl.querySelector("[data-files-bid]"));
  const filterInput = /** @type {HTMLInputElement} */ (panelEl.querySelector("[data-files-filter]"));
  const tableBody = /** @type {HTMLElement} */ (panelEl.querySelector("[data-files-table] tbody"));
  const refreshBtn = /** @type {HTMLButtonElement} */ (panelEl.querySelector("[data-files-refresh]"));
  const actionsEl = /** @type {HTMLElement} */ (panelEl.querySelector("[data-files-actions]"));

  /** @type {object[]} */
  let lastRows = [];
  /** @type {Record<string, unknown>} */
  let lastSummary = {};

  function renderActions(mode) {
    if (!actionsEl) return;
    actionsEl.innerHTML = "";
    const mk = (label, cb) => {
      if (typeof cb !== "function") return;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "panel-quick-btn";
      b.textContent = label;
      b.addEventListener("click", cb);
      actionsEl.appendChild(b);
    };
    if (mode === "disconnected") {
      mk("Open Settings", onOpenSettings);
      return;
    }
    mk("Add Files", onOpenAddFiles);
    // Populated list is not a dead end: Process / Open unlocks STEP (UAT July 27).
    // After a real Versions → Open, primary leaves Versions so Files preview
    // cannot restart the Platform ↔ Versions loop.
    const next = filesPrimaryNextPathway(snapshotAlreadyOpen());
    actionsEl.appendChild(
      pathwayButton(tr(next.label), { id: next.panelId }, { primary: true }),
    );
  }

  function setStatus(text, cls = "") {
    statusEl.textContent = text;
    statusEl.className = "versions-status" + (cls ? " " + cls : "");
  }

  async function refreshCatch() {
    return refreshCatchJoinOn(statusEl.parentElement || panelEl, getCurrentPrefix(), {
      id: "luxon-files-catch-join",
      role: "files-catch-join",
    });
  }

  function _filesLive(project, bid) {
    if ((projectSel.value && projectSel.value !== project) || (bidSel.value && bidSel.value !== bid)) return false;
    const p = parseBidPrefixForViewer(getCurrentPrefix());
    return !p || (p.project === project && (p.bid === bid || coerceBidSlugToAvailable(p.bid, _bidOptions(bidSel)) === bid));
  }

  async function gatewayGet(path) {
    noteOpenBid(getCurrentPrefix);
    const resp = await bidScopedFetch(path, { method: "GET" }, getCurrentPrefix, {
      unconfigured: "Not connected — open Chat → Settings and set Service URL + access token.",
    });
    if (!resp.ok) {
      let detail = "";
      try {
        const j = await resp.json();
        detail = String(j?.detail || "");
      } catch {
        // ignore
      }
      throw new Error(`HTTP ${resp.status}${detail ? `: ${detail}` : ""}`);
    }
    return resp.json();
  }

  function formatIso(iso) {
    if (!iso) return "—";
    try {
      return new Date(iso).toISOString().replace("T", " ").replace(/\.\d+Z$/, "Z");
    } catch {
      return iso;
    }
  }

  async function openUploadPreview(row) {
    const project = projectSel.value;
    const bid = bidSel.value;
    const key = spacesKeyForUploadRow(project, bid, row?.relPath, {
      sourceType: row?.sourceType,
      keyPrefix: row?.keyPrefix,
      spacesKey: row?.spacesKey,
    });
    if (!key) {
      setStatus(tr("Could not build preview key for this file."), "versions-status-error");
      return;
    }
    if (typeof onSignDownload !== "function") {
      showNextStep(statusEl, {
        id: "not_connected",
        message: tr(
          "Preview sign-in is not wired — open Chat → Settings, then try again.",
        ),
      });
      return;
    }
    setStatus(tr("Opening preview…"));
    const signed = await signUploadPreviewUrl(onSignDownload, key);
    if (signed.ok && signed.url) {
      const peek = await openFilePeek({
        name: uploadLogDisplayName(row.relPath),
        downloadUrl: signed.url,
      });
      if (peek.ok) {
        setStatus(tr("Peek opened — this device only, not a pull."), "versions-status-ok");
        return;
      }
      try {
        window.open(signed.url, "_blank", "noopener,noreferrer");
        setStatus(tr("Preview opened in a new tab."), "versions-status-ok");
        return;
      } catch {
        /* fall through */
      }
    }
    const result = await openSignedPreview(onSignDownload, key);
    if (result.ok) {
      setStatus(tr("Preview opened in a new tab."), "versions-status-ok");
      return;
    }
    showNextStep(statusEl, {
      id: "could_not_load",
      message: `${tr("Could not open preview")}: ${result.error || signed.error || "unknown"}`,
    });
  }

  function renderPreviewCell(row) {
    const cell = document.createElement("td");
    cell.className = "files-preview-cell";
    const aff = uploadRowOpenAffordance(row);
    if (aff.canOpen) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "panel-quick-btn";
      btn.textContent = tr(aff.buttonLabel);
      btn.title = tr(aff.title);
      btn.addEventListener("click", () => void openUploadPreview(row));
      cell.appendChild(btn);
      return cell;
    }
    if (aff.pathwayId) {
      const wrap = document.createElement("span");
      wrap.title = tr(aff.title);
        const pathBtn = pathwayButton(tr(aff.buttonLabel === "Needs Process" ? "Request reprocess / Open →" : aff.buttonLabel), {
        id: aff.pathwayId,
      });
      pathBtn.title = tr(aff.title);
      wrap.appendChild(pathBtn);
      cell.appendChild(wrap);
      return cell;
    }
    if (aff.kind === "step") {
      const wrap = document.createElement("span");
      wrap.title = tr(aff.title);
      const stepBtn = pathwayButton(tr("Request reprocess / Open →"), { id: "versions" });
      stepBtn.title = tr(aff.title);
      wrap.appendChild(stepBtn);
      cell.appendChild(wrap);
      return cell;
    }
    cell.textContent = tr(aff.buttonLabel);
    cell.title = tr(aff.title);
    return cell;
  }

  function applyFilterAndRender() {
    const q = filterInput?.value || "";
    const filtered = filterFilesRows(lastRows, q);
    renderFiles(filtered, { query: q, total: lastRows.length });
    const summary = lastSummary || {};
    const base = `${summary.filteredCount ?? lastRows.length}/${summary.totalFiles ?? lastRows.length} files · done=${summary.done ?? 0} · error=${summary.error ?? 0}`;
    if (q.trim()) {
      setStatus(`${base} · showing ${filtered.length} match(es)`, "versions-status-ok");
    } else if (lastRows.length) {
      setStatus(base, "versions-status-ok");
    } else {
      setStatus(
        tr(FILES_EMPTY),
        "versions-status-empty",
      );
    }
  }

  function renderFiles(rows, meta = {}) {
    tableBody.innerHTML = "";
    if (!rows.length) {
      const emptyRow = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = FILES_TABLE_COLSPAN;
      const hasFilter = Boolean(String(meta.query || "").trim()) && (meta.total || 0) > 0;
      td.textContent = hasFilter
        ? tr("No files match this filter — clear the search or try .pdf / .stp.")
        : tr(FILES_EMPTY);
      td.appendChild(document.createElement("br"));
      if (!hasFilter) {
        appendFilesRecovery(td);
      } else {
        const clear = document.createElement("button");
        clear.type = "button";
        clear.className = "panel-quick-btn";
        clear.textContent = tr("Clear filter");
        clear.addEventListener("click", () => {
          if (filterInput) filterInput.value = "";
          applyFilterAndRender();
        });
        td.appendChild(clear);
      }
      emptyRow.appendChild(td);
      tableBody.appendChild(emptyRow);
      _tryPendingFilesFocus();
      return;
    }
    const capped = rows.slice(0, 400);
    const project = projectSel.value;
    const bid = bidSel.value;
    /** @type {string[]} */
    const previewKeys = [];
    for (const group of groupFilesByFolder(capped)) {
      const header = document.createElement("tr");
      header.className = "files-folder-header";
      const headerCell = document.createElement("td");
      headerCell.colSpan = FILES_TABLE_COLSPAN;
      headerCell.textContent = group.folder === "· root" ? "· root" : `${group.folder}/`;
      header.appendChild(headerCell);
      tableBody.appendChild(header);

      for (const row of group.rows) {
        const fileRow = document.createElement("tr");
        const fileCell = document.createElement("td");
        fileCell.className = "files-path-cell";
        const fullPath = String(row.relPath || "");
        fileRow.setAttribute("data-files-row", fullPath);
        fileCell.textContent = uploadLogDisplayName(fullPath);
        fileCell.title = fullPath || uploadLogDisplayName(fullPath);
        fileRow.appendChild(fileCell);
        fileRow.appendChild(renderPreviewCell(row));
        if (uploadRowOpenAffordance(row).canOpen) {
          const k = spacesKeyForUploadRow(project, bid, row?.relPath, {
            sourceType: row?.sourceType,
            keyPrefix: row?.keyPrefix,
            spacesKey: row?.spacesKey,
          });
          if (k) previewKeys.push(k);
        }

        const sourceCell = document.createElement("td");
        sourceCell.textContent = String(row.sourceType || "system");
        fileRow.appendChild(sourceCell);

        const statusCell = document.createElement("td");
        statusCell.textContent = filesRowStatusMessage(row);
        fileRow.appendChild(statusCell);

        const sealCell = document.createElement("td");
        paintSourceSealCell(sealCell, row);
        // Reads prove the provenance — which door fed this file (SharePoint · local).
        appendFileDoorChip(sealCell, row);
        fileRow.appendChild(sealCell);

        const reqCell = document.createElement("td");
        reqCell.textContent = String(row.uploadRequestId || "");
        fileRow.appendChild(reqCell);

        const timeCell = document.createElement("td");
        timeCell.textContent = formatIso(String(row.ts || ""));
        fileRow.appendChild(timeCell);

        tableBody.appendChild(fileRow);
      }
    }
    scheduleSignedPrefetch(onSignDownload, previewKeys.slice(0, 20));
    // Sticky pathway under the log — Files is an upload receipt, not STEP library.
    const tip = document.createElement("tr");
    tip.className = "files-next-tip";
    const tipTd = document.createElement("td");
    tipTd.colSpan = FILES_TABLE_COLSPAN;
    const opened = snapshotAlreadyOpen();
    tipTd.textContent = opened
      ? tr(
          "This bid is already open. Preview only looks at the file. Next: continue on Platform Command.",
        )
      : tr(
          "These rows are saved files. Preview opens a PDF or image here. Next: Request reprocess, then Open the version.",
        );
    tipTd.appendChild(document.createElement("br"));
    const next = filesPrimaryNextPathway(opened);
    tipTd.appendChild(
      pathwayButton(tr(next.label), { id: next.panelId }, { primary: true }),
    );
    tipTd.appendChild(document.createTextNode(" "));
    tipTd.appendChild(
      pathwayButton(tr("Open STEP library →"), { id: "components" }),
    );
    tipTd.appendChild(document.createTextNode(" "));
    tipTd.appendChild(
      pathwayButton(tr("Open Understand → Loop Monitor"), { id: "loop_monitor" }, {
        quiet: true,
      }),
    );
    tip.appendChild(tipTd);
    tableBody.appendChild(tip);
    _tryPendingFilesFocus();
  }

  function refuseFilesLoad(e, what, retry) {
    const message = versionsLoadFailure(e, what);
    if (versionsLoadNeedsRetry(e)) {
      setStatus(message, "versions-status-error");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "luxon-pathway-btn";
      btn.textContent = tr("Refresh this list");
      btn.addEventListener("click", () => {
        try {
          retry();
        } catch {
          /* the click is the fix */
        }
      });
      statusEl.appendChild(document.createTextNode(" "));
      statusEl.appendChild(btn);
      return;
    }
    const raw = String(e?.message || e || "");
    if (/not connected|signed out|no gateway session/i.test(raw)) {
      showNextStep(statusEl, { id: "not_connected", message });
    } else {
      paintSignedInLoadFailure(statusEl, e, retry);
    }
  }

  async function loadProjects(preselect) {
    projectSel.innerHTML = "";
    bidSel.innerHTML = "";
    tableBody.innerHTML = "";
    setStatus("Loading projects…");
    let body;
    try {
      body = await gatewayGet("/v1/projects");
    } catch (e) {
      refuseFilesLoad(e, "projects", () => {
        void loadProjects(preselect);
      });
      if (!versionsLoadNeedsRetry(e)) renderActions("disconnected");
      return;
    }
    const projects = Array.isArray(body?.projects) ? body.projects : [];
    if (!projects.length) {
      setStatus(
        tr("No projects published yet. Upload a Live Bid Package via Add Files first."),
        "versions-status-empty",
      );
      renderActions("loaded");
      const emptyRow = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = FILES_TABLE_COLSPAN;
      td.textContent = tr(
        "No projects published yet. Upload a Live Bid Package via Add Files first.",
      );
      td.appendChild(document.createElement("br"));
      appendFilesRecovery(td);
      emptyRow.appendChild(td);
      tableBody.appendChild(emptyRow);
      return;
    }
    renderActions("loaded");
    for (const p of projects) {
      const opt = document.createElement("option");
      opt.value = p.projectSlug;
      opt.textContent = String(p.projectSlug || "");
      projectSel.appendChild(opt);
    }
    if (preselect && projects.some((p) => p.projectSlug === preselect)) {
      projectSel.value = preselect;
    }
    await loadBids(projectSel.value);
  }

  async function loadBids(project, preselectBid) {
    bidSel.innerHTML = "";
    tableBody.innerHTML = "";
    if (!project) return;
    let body;
    try {
      body = await gatewayGet(`/v1/projects/${encodeURIComponent(project)}/bids`);
    } catch (e) {
      refuseFilesLoad(e, "bids", () => {
        void loadBids(project, preselectBid);
      });
      return;
    }
    const bids = Array.isArray(body?.bids) ? body.bids : [];
    if (!bids.length) {
      setStatus(
        tr("No bids yet for this project. Upload via Add Files → Live Bid Package."),
        "versions-status-empty",
      );
      renderActions("loaded");
      const emptyRow = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = FILES_TABLE_COLSPAN;
      td.textContent = tr(
        "No bids yet for this project. Upload via Add Files → Live Bid Package.",
      );
      td.appendChild(document.createElement("br"));
      appendFilesRecovery(td);
      emptyRow.appendChild(td);
      tableBody.appendChild(emptyRow);
      return;
    }
    for (const b of bids) {
      const opt = document.createElement("option");
      opt.value = b.bidSlug;
      opt.textContent = String(b.bidSlug || "");
      bidSel.appendChild(opt);
    }
    if (preselectBid && bids.some((b) => b.bidSlug === preselectBid)) {
      bidSel.value = preselectBid;
    }
    await loadFiles(projectSel.value, bidSel.value);
  }

  let fileRead = 0;
  async function loadFiles(project, bid) {
    const generation = ++fileRead;
    liveUpdates.setMatchChildren(bidSel.value === "_legacy");
    liveUpdates.sync();
    if (!project || !bid) {
      tableBody.innerHTML = "";
      await refreshCatch();
      return;
    }
    if (!_filesLive(project, bid)) return;
    tableBody.innerHTML = "";
    setStatus(`Loading files for ${project}/${bid}…`);
    let body;
    try {
      body = await gatewayGet(filesListPath(project, bid, getCurrentPrefix()));
    } catch (e) {
      if (generation !== fileRead || !_filesLive(project, bid)) return;
      if (versionsLoadNeedsRetry(e)) {
        refuseFilesLoad(e, "files", () => {
          void loadFiles(project, bid);
        });
        return;
      }
      const msg = String(e?.message || e);
      const missing = /404|no bid manifest|not found/i.test(msg);
      const forbidden = /HTTP 401|HTTP 403|insufficient_role/i.test(msg);
      if (forbidden) {
        paintSignedInLoadFailure(statusEl, e, () => {
          void loadFiles(project, bid);
        });
      } else {
        setStatus(
          missing
            ? tr(
                "No upload receipt yet — Add Files, then Register. Refresh here to confirm (not a silent blank).",
              )
            : `${tr("Could not load files")}: ${msg}`,
          missing ? "versions-status-empty" : "versions-status-error",
        );
      }
      tableBody.innerHTML = "";
      const emptyRow = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = FILES_TABLE_COLSPAN;
      td.textContent = missing
        ? tr("Files list is empty until Register finishes — not a duplicate upload.")
        : msg;
      td.appendChild(document.createElement("br"));
      if (!forbidden) {
        appendFilesRecovery(td);
      }
      emptyRow.appendChild(td);
      tableBody.appendChild(emptyRow);
      await refreshCatch();
      return;
    }
    if (generation !== fileRead || !_filesLive(project, bid)) return;
    const files = Array.isArray(body?.files) ? body.files : [];
    const platformRows = files.filter((row) => isPlatformOutcome({ name: row?.relPath }));
    lastRows = files.filter((row) => !isPlatformOutcome({ name: row?.relPath }));
    const summary = body?.summary || {};
    const count = (value, fallback) => {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    lastSummary = {
      totalFiles: Math.max(0, count(summary.totalFiles, files.length) - platformRows.length),
      filteredCount: Math.max(
        0,
        count(summary.filteredCount, files.length) - platformRows.length,
      ),
      done: Math.max(
        0,
        count(
          summary.done,
          files.filter((row) => String(row?.status || "").toLowerCase() === "done").length,
        ) -
          platformRows.filter((row) => String(row?.status || "").toLowerCase() === "done").length,
      ),
      error: Math.max(
        0,
        count(
          summary.error,
          files.filter((row) => String(row?.status || "").toLowerCase() === "error").length,
        ) -
          platformRows.filter((row) => String(row?.status || "").toLowerCase() === "error").length,
      ),
    };
    applyFilterAndRender();
    await refreshCatch();
  }

  projectSel.addEventListener("change", () => loadBids(projectSel.value));
  bidSel.addEventListener("change", () => loadFiles(projectSel.value, bidSel.value));
  filterInput?.addEventListener("input", () => applyFilterAndRender());
  refreshBtn.addEventListener("click", () => {
    const parsed = parseBidPrefixForViewer(getCurrentPrefix());
    void loadProjects(parsed?.project || projectSel.value).then(() => {
      const bid = coerceBidSlugToAvailable(parsed?.bid, _bidOptions(bidSel));
      if (bidSel.value !== bid) {
        bidSel.value = bid;
        void loadFiles(projectSel.value || parsed?.project, bid);
      }
    });
  });

  let syncGen = 0;

  function syncFromHostPrefix() {
    const gen = ++syncGen;
    const parsed = parseBidPrefixForViewer(getCurrentPrefix());
    return loadProjects(parsed?.project).then(() => {
      if (gen !== syncGen) return;
      const now = parseBidPrefixForViewer(getCurrentPrefix());
      if (now && parsed?.project && now.project !== parsed.project) return;
      const bid = now ? coerceBidSlugToAvailable(now.bid, _bidOptions(bidSel)) : bidSel.value;
      if (bid && bidSel.value !== bid) bidSel.value = bid;
      return loadFiles(projectSel.value || now?.project, bidSel.value);
    });
  }

  function open() {
    panelEl.classList.add("visible");
    void syncFromHostPrefix();
  }
  function close() {
    panelEl.classList.remove("visible");
  }

  toggleBtn.addEventListener("click", () => {
    if (panelEl.classList.contains("visible")) close();
    else open();
  });

  const unsub = onSettingsChange(() => {
    if (panelEl.classList.contains("visible")) {
      const parsed = parseBidPrefixForViewer(getCurrentPrefix());
      void loadProjects(parsed?.project);
    }
  });

  // Stale-while-open: host bid switch follows Versions; ingest reloads the
  // list the dropdown is showing (same as a manual Refresh).
  const unsubBid = subscribeBidContext({
    isVisible: () => panelEl.classList.contains("visible"),
    refresh: syncFromHostPrefix,
    also: ["ingest:row_added"],
  });
  const liveUpdates = followPanelBidEvents({ host: panelEl,
    getPrefix: () => projectSel.value && bidSel.value ? prefixForSelection(getCurrentPrefix, projectSel.value, bidSel.value) : "",
    refresh: () => loadFiles(projectSel.value, bidSel.value), isVisible: () => panelEl.classList.contains("visible"),
    matchChildren: bidSel.value === "_legacy" });

  let pendingFocusName = "";
  function _tryPendingFilesFocus() {
    if (!pendingFocusName) return;
    if (focusFilesRow(panelEl, pendingFocusName)) {
      pendingFocusName = "";
      return;
    }
    const hit = lastRows.some((r) => filesRowMatchesName(r.relPath, pendingFocusName));
    if (!hit || !filterInput) return;
    const want = filesBasename(pendingFocusName);
    const q = String(filterInput.value || "").trim();
    if (want && q.toLowerCase() !== want.toLowerCase()) {
      filterInput.value = want;
      applyFilterAndRender();
    }
  }
  const unsubFocus = eventBus.subscribe("request:open_panel", (p) => {
    if (String(p?.id || p?.panel || "") !== "files") return;
    const want = String(p?.filename || p?.fileName || "").trim();
    if (!want) return;
    pendingFocusName = want;
    setTimeout(_tryPendingFilesFocus, 200);
  });

  return {
    dispose: () => {
      fileRead += 1;
      liveUpdates.dispose();
      unsub();
      unsubBid();
      unsubFocus();
      close();
    },
    refresh: () => loadFiles(projectSel.value, bidSel.value),
  };
}
