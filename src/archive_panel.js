/**
 * Archive panel -- PRD §21 Phase 2.5.
 *
 * Drag-and-drop UI for historical project Excel / commercial workbooks.
 * Uploads land under ``costing-reference/raw/<batch>/<filename>`` via the
 * gateway endpoints:
 *
 *   POST /v1/reference/uploads/sign       -> presigned POSTs per file
 *   POST /v1/reference/uploads/complete   -> append _reference_manifest.jsonl
 *   GET  /v1/reference/uploads            -> persisted batches (Feedback 5.0)
 *
 * This panel is INTENTIONALLY simpler than the Bids panel:
 *   - no "publish after upload" toggle (archive never triggers a publish)
 *   - no per-file status fanciness (just done / error / pending)
 *   - explicit "Archive" labelling everywhere so an operator can never
 *     confuse a historical upload with an active bid
 *
 * Shared with bid_upload: gateway URL + bearer read from
 * sessionStorage via gateway_settings.js. Same security boundary.
 */

import {
  gatewayUrl,
  getGatewayConfig,
  onSettingsChange,
  resolveGatewayAuth,
} from "./gateway_settings.js";
import { installPanelDropTarget } from "./ui/panel_drop.js";
import { notConnectedStatus, pathwayButton } from "./pathway_button.js";
import { showNextStep } from "./next_steps/index.js";
import { paintSignedInLoadFailure } from "./gateway_connect_reason.js";
import {
  keyForRetryableWrite,
  settleRetryableWrite,
  withIdempotencyKey,
} from "./idempotency_header.js";
import { fetchFailureText, fetchWithDeadline } from "./fetch_deadline.js";

/**
 * @param {{ panelEl: HTMLElement, toggleBtn: HTMLElement | null, onBackToIngest?: () => void }} opts
 */
export function mountArchivePanel({ panelEl, toggleBtn, onBackToIngest }) {
  if (!panelEl) return { dispose: () => {} };

  panelEl.innerHTML = `
    <div class="archive-header-row">
      <h4>Historical Pricing Only</h4>
      ${
        onBackToIngest
          ? '<button type="button" class="archive-clear-btn" data-archive-back title="Back to Add Files route chooser">← Add Files</button>'
          : ""
      }
      <div class="archive-status" data-archive-status>Ready.</div>
    </div>
    <div class="ingest-route-banner ingest-route-archive">
      <strong>Upload path:</strong> Files uploaded here feed pricing history only
      (Suggested rate column). This route never starts a project publish.
    </div>
    <div class="archive-hint">
      Drop old project Excel files and commercial workbooks here. They feed the Suggested rate (history) column in the cost table, and never start a publish. Give each batch a short label, such as 2026-q1.
    </div>
    <label class="archive-field">
      <span>Batch label</span>
      <input type="text" data-archive-batch placeholder="e.g. 2026-q1"
             autocomplete="off" spellcheck="false" />
    </label>
    <div class="archive-dropzone" data-archive-dropzone tabindex="0">
      <div>Drop Excel / CSV / PDF files here</div>
      <div class="archive-dropzone-sub">or click to pick files</div>
      <input type="file" class="archive-file-picker" data-archive-picker multiple />
    </div>
    <div class="archive-scroll">
      <div class="archive-history" data-archive-history></div>
      <div class="archive-file-list" data-archive-list></div>
    </div>
    <div class="archive-actions-row">
      <button type="button" class="archive-upload-btn" data-archive-upload>
        Upload to pricing history
      </button>
      <button type="button" class="archive-clear-btn" data-archive-clear>Clear queue</button>
      <button type="button" class="archive-clear-btn" data-archive-refresh title="Reload saved batches">Refresh</button>
    </div>
  `;

  const statusEl = /** @type {HTMLElement} */ (panelEl.querySelector("[data-archive-status]"));
  const batchEl = /** @type {HTMLInputElement} */ (panelEl.querySelector("[data-archive-batch]"));
  const dropEl = /** @type {HTMLElement} */ (panelEl.querySelector("[data-archive-dropzone]"));
  const pickerEl = /** @type {HTMLInputElement} */ (panelEl.querySelector("[data-archive-picker]"));
  const listEl = /** @type {HTMLElement} */ (panelEl.querySelector("[data-archive-list]"));
  const historyEl = /** @type {HTMLElement} */ (panelEl.querySelector("[data-archive-history]"));
  const uploadBtn = /** @type {HTMLButtonElement} */ (panelEl.querySelector("[data-archive-upload]"));
  const clearBtn = /** @type {HTMLButtonElement} */ (panelEl.querySelector("[data-archive-clear]"));
  const refreshBtn = /** @type {HTMLButtonElement} */ (panelEl.querySelector("[data-archive-refresh]"));
  const backBtn = /** @type {HTMLButtonElement | null} */ (panelEl.querySelector("[data-archive-back]"));

  /** @type {Array<{file: File, rel: string, status: string, message: string}>} */
  const items = [];

  function setStatus(text, cls = "") {
    statusEl.textContent = text;
    statusEl.className = "archive-status" + (cls ? " " + cls : "");
  }

  function renderList() {
    listEl.innerHTML = "";
    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "archive-empty";
      empty.textContent = "No files in the upload queue.";
      listEl.appendChild(empty);
      return;
    }
    for (const it of items) {
      const row = document.createElement("div");
      row.className = `archive-file-row archive-status-${it.status}`;
      const name = document.createElement("span");
      name.className = "archive-row-name";
      name.textContent = it.rel;
      const meta = document.createElement("span");
      meta.className = "archive-row-meta";
      meta.textContent = `${Math.round(it.file.size / 1024)} kB`;
      const status = document.createElement("span");
      status.className = "archive-row-status";
      status.textContent = it.message
        ? `${it.status} · ${it.message}`
        : String(it.status);
      row.append(name, meta, status);
      listEl.appendChild(row);
    }
  }

  function renderHistory(batches) {
    historyEl.innerHTML = "";
    const title = document.createElement("div");
    title.className = "archive-history-title";
    title.textContent = "Saved in pricing history";
    historyEl.appendChild(title);
    if (!Array.isArray(batches) || !batches.length) {
      const empty = document.createElement("div");
      empty.className = "archive-empty";
      empty.textContent = "No saved batches yet — upload below, then Refresh.";
      historyEl.appendChild(empty);
      // No dead ends: the upload surface is this panel's own dropzone
      // (never the live-bid route), so the click opens the file picker.
      historyEl.appendChild(
        pathwayButton("Pick files to upload →", { id: "archive" }, {
          onClick: () => {
            dropEl.scrollIntoView?.({ block: "nearest" });
            pickerEl.click();
          },
        }),
      );
      return;
    }
    for (const batch of batches) {
      const block = document.createElement("div");
      block.className = "archive-history-batch";
      const head = document.createElement("div");
      head.className = "archive-history-batch-head";
      const summary = batch.summary || {};
      head.textContent = `${batch.batch || "?"} · ${summary.done || 0} ok · ${summary.error || 0} errors`;
      block.appendChild(head);
      const files = Array.isArray(batch.files) ? batch.files : [];
      for (const f of files.slice(0, 40)) {
        const row = document.createElement("div");
        row.className = "archive-file-row archive-status-done";
        const name = document.createElement("span");
        name.className = "archive-row-name";
        name.textContent = String(f.rel_path || f.name || "file");
        const status = document.createElement("span");
        status.className = "archive-row-status";
        status.textContent = String(f.status || "stored");
        row.append(name, status);
        block.appendChild(row);
      }
      historyEl.appendChild(block);
    }
  }

  async function loadHistory() {
    const auth = await resolveGatewayAuth();
    if (!auth.configured) {
      renderHistory([]);
      return;
    }
    try {
      const r = await fetchWithDeadline(gatewayUrl("/v1/reference/uploads"), {
        method: "GET",
        mode: "cors",
        cache: "no-store",
        headers: { Authorization: auth.authorization },
      });
      if (r.status === 404) {
        renderHistory([]);
        showNextStep(statusEl, { id: "archive_api_unavailable" });
        return;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const body = await r.json();
      renderHistory(body.batches || []);
    } catch (e) {
      renderHistory([]);
      const msg = fetchFailureText("gateway", e);
      if (/not connected|not configured/i.test(msg)) {
        showNextStep(statusEl, { id: "not_connected", message: msg });
      } else {
        paintSignedInLoadFailure(statusEl, e, () => {
          void loadHistory();
        });
      }
    }
  }

  function addFiles(fileList) {
    for (const f of fileList) {
      const rel = f.webkitRelativePath || f.name;
      items.push({ file: f, rel, status: "pending", message: "" });
    }
    renderList();
  }

  pickerEl.addEventListener("change", () => {
    if (pickerEl.files) addFiles(Array.from(pickerEl.files));
    pickerEl.value = "";
  });
  dropEl.addEventListener("click", () => pickerEl.click());
  dropEl.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      pickerEl.click();
    }
  });
  installPanelDropTarget({
    panelEl,
    dropZone: dropEl,
    draggingClass: "archive-panel-dragging",
    onDrop: (dataTransfer) => {
      if (dataTransfer?.files) addFiles(Array.from(dataTransfer.files));
    },
  });

  clearBtn.addEventListener("click", () => {
    if (uploadBtn.disabled) return;
    items.length = 0;
    renderList();
    setStatus("Upload queue cleared.");
  });
  refreshBtn.addEventListener("click", () => {
    void loadHistory().then(() => {
      if (getGatewayConfig().configured) {
        setStatus("Saved batches refreshed.", "archive-status-live");
      }
    });
  });
  if (backBtn && onBackToIngest) {
    backBtn.addEventListener("click", onBackToIngest);
  }

  uploadBtn.addEventListener("click", () => void send());

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      panelEl.classList.toggle("visible");
      if (panelEl.classList.contains("visible")) {
        void loadHistory();
      }
    });
  }

  onSettingsChange(() => {
    refreshGatewayBadge();
    if (panelEl.classList.contains("visible")) void loadHistory();
  });
  refreshGatewayBadge();
  renderList();
  renderHistory([]);

  function refreshGatewayBadge() {
    const cfg = getGatewayConfig();
    if (!cfg.configured) {
      statusEl.className = "archive-status archive-status-mock";
      notConnectedStatus(
        statusEl,
        "Not connected — open Chat → Settings and set Service URL + access token.",
      );
    } else {
      setStatus("Ready to upload historical pricing files.", "archive-status-live");
    }
  }

  async function send() {
    const auth = await resolveGatewayAuth();
    if (!auth.configured) {
      statusEl.className = "archive-status archive-status-error";
      notConnectedStatus(
        statusEl,
        "Not connected — open Chat → Settings and set Service URL + access token.",
      );
      return;
    }
    const batch = batchEl.value.trim();
    if (!batch) {
      setStatus("Give this batch a short label first (e.g. 2026-q1).", "archive-status-error");
      batchEl.focus();
      return;
    }
    if (!items.length) {
      setStatus("Drop some files first.", "archive-status-error");
      return;
    }
    uploadBtn.disabled = true;
    setStatus(`Preparing to upload ${items.length} files…`);

    const signBody = {
      batch,
      files: items.map((it) => ({
        rel_path: it.rel,
        size: it.file.size,
        content_type: it.file.type || "application/octet-stream",
      })),
    };
    let signResp;
    try {
      const r = await fetchWithDeadline(gatewayUrl("/v1/reference/uploads/sign"), {
        method: "POST",
        mode: "cors",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Authorization: auth.authorization,
        },
        body: JSON.stringify(signBody),
      });
      if (!r.ok) {
        const txt = await r.text();
        throw new Error(`sign HTTP ${r.status}: ${txt.slice(0, 200)}`);
      }
      signResp = await r.json();
    } catch (e) {
      setStatus(`Could not prepare upload: ${fetchFailureText("gateway", e)}`, "archive-status-error");
      uploadBtn.disabled = false;
      return;
    }

    const uploads = Array.isArray(signResp.uploads) ? signResp.uploads : [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const upload = uploads[i];
      if (!upload?.presigned_post) {
        it.status = "error";
        it.message = "no upload slot";
        renderList();
        continue;
      }
      it.status = "uploading";
      renderList();
      try {
        const form = new FormData();
        for (const [k, v] of Object.entries(upload.presigned_post.fields || {})) {
          form.append(k, /** @type {string} */ (v));
        }
        form.append("file", it.file);
        const r = await fetchWithDeadline(upload.presigned_post.url, {
          method: "POST",
          body: form,
          mode: "cors",
        });
        if (r.ok || r.status === 204) {
          it.status = "done";
          it.message = "";
        } else {
          it.status = "error";
          it.message = `HTTP ${r.status}`;
        }
      } catch (e) {
        it.status = "error";
        it.message = fetchFailureText("Spaces", e);
      }
      renderList();
    }

    setStatus("Saving to history…");
    const completeFiles = items.map((it) => ({
      rel_path: it.rel,
      size: it.file.size,
      content_type: it.file.type || "application/octet-stream",
      status: it.status,
      message: it.message,
    }));
    const completeFp = `ref-complete:${batch}:${completeFiles
      .map((f) => `${f.rel_path}|${f.size}|${f.status}`)
      .join(";")}`;
    const idemKey = keyForRetryableWrite(completeFp, `ref-complete:${batch}`);
    try {
      const r = await fetchWithDeadline(gatewayUrl("/v1/reference/uploads/complete"), {
        method: "POST",
        mode: "cors",
        cache: "no-store",
        headers: withIdempotencyKey(
          {
            "Content-Type": "application/json",
            Authorization: auth.authorization,
          },
          idemKey,
        ),
        body: JSON.stringify({
          batch,
          files: completeFiles,
        }),
      });
      settleRetryableWrite(completeFp, r.status);
      if (!r.ok) {
        const txt = await r.text();
        throw new Error(`complete HTTP ${r.status}: ${txt.slice(0, 200)}`);
      }
      const summary = await r.json();
      const s = summary.summary || {};
      setStatus(
        `Batch "${batch}" saved: ${s.done || 0} ok, ${s.error || 0} with errors.`
          + " The history database will refresh on the next nightly job.",
        "archive-status-live",
      );
      items.length = 0;
      renderList();
      await loadHistory();
    } catch (e) {
      setStatus(
        `Could not finish saving: ${fetchFailureText("gateway", e)}`,
        "archive-status-error",
      );
    } finally {
      uploadBtn.disabled = false;
    }
  }

  return {
    open() {
      panelEl.classList.add("visible");
      void loadHistory();
    },
    close() {
      panelEl.classList.remove("visible");
    },
    refresh: loadHistory,
    dispose() {},
  };
}
