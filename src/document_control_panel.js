/**
 * Document Control panel (PRD §10.2 D-6).
 *
 * Surfaces the supersede rule's output: at publish time, which drawings /
 * specifications are CURRENT and which have been SUPERSEDED by newer
 * revisions in the same series. This is the reviewer-facing "is this
 * launch package using the right drawings?" answer.
 *
 * Data is fetched from the OpenClaw gateway endpoint
 * ``GET /v1/document-control?prefix=<bid-prefix>`` (D-4). The response
 * carries the parsed rows + a summary that we render as headline counts.
 *
 * Hard rules (paired with the gateway side):
 *   1. No CSV parsing on the client. The gateway returns JSON.
 *   2. The bearer is read from sessionStorage via gateway_settings.js. The
 *      panel never receives the token through a prop or a URL param.
 *   3. The bid prefix comes from the loaded manifest (viewer.spacesKeyPrefix)
 *      so the panel cannot be tricked into requesting an arbitrary prefix.
 */

import { gatewayUrl, getGatewayConfig, resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { subscribeBidContext } from "./state/bid_sync.js";
import { friendlyErrorLine } from "./error_messages.js";
import { pathwayButton } from "./pathway_button.js";
import { scrollIntoViewRespectingMotion } from "./scroll_into_view.js";
import { openSharePointAddFilesRoute } from "./sharepoint_add_files_route.js";
import { showNextStep } from "./next_steps/index.js";
import { paintSignedInLoadFailure } from "./gateway_connect_reason.js";
import * as eventBus from "./event_bus.js";
import { isStale, readBidPulledManifest, readManifest } from "./workspace/pulled_manifest.js";
import { docIdFromName, indexCatalogue, matchEntry } from "./workspace/parts_bank.js";
import { tr } from "./i18n.js";
import { getOpenManifest } from "./open_manifest_bridge.js";
import { snapshotAlreadyOpen, withoutVersionsOpenLoop } from "./opened_loop_guard.js";
import {
  documentControlAbsence,
  readSnapshotEvidence,
  sameSnapshotPrefix,
} from "./snapshot_evidence.js";
import {
  AGILE_REMINT_PATHWAY_LABEL,
  AGILE_REMINT_STALE_LINE,
} from "./agile_remint_face.js";

/**
 * U3-a — land on one document after a cross-panel deep-link (Image bank
 * "Docs →" chip, Components stale-drawing pill). Scrolls the row into view
 * and flashes it so the operator sees exactly which revision the source
 * panel was talking about.
 * @param {HTMLElement} panelEl
 * @param {string} docId
 * @returns {boolean} true when the row existed and was focused.
 */
export function focusDocRow(panelEl, docId) {
  const id = String(docId || "").trim();
  if (!panelEl || !id) return false;
  const esc =
    typeof CSS !== "undefined" && typeof CSS.escape === "function"
      ? CSS.escape(id)
      : id.replace(/["\\\]]/g, "\\$&");
  const row = /** @type {HTMLElement|null} */ (
    panelEl.querySelector(`tr[data-doc-row="${esc}"]`)
  );
  if (!row) return false;
  try {
    scrollIntoViewRespectingMotion(row, { block: "center" });
  } catch {
    /* older DOM — focus still lands via the flash */
  }
  row.style.outline = "2px solid #6ea8fe";
  row.style.outlineOffset = "-2px";
  setTimeout(() => {
    row.style.outline = "";
    row.style.outlineOffset = "";
  }, 2400);
  return true;
}

/**
 * @param {{
 *   panelEl: HTMLElement,
 *   toggleBtn: HTMLElement,
 *   getPrefix: () => string,
 *   onOpenSettings?: () => void,
 *   onOpenVersions?: () => void,
 *   onOpenComponents?: () => void,
 *   onOpenFiles?: () => void,
 *   onAskChat?: (prompt?: string) => void,
 * }} opts
 */
export function mountDocumentControlPanel({
  panelEl,
  toggleBtn,
  getPrefix,
  onOpenSettings,
  onOpenVersions,
  onOpenComponents,
  onOpenFiles,
  onAskChat,
  onAddToTray,
  getCatalogue,
  // Cross-bank (Image Bank): given a controlling drawing id, resolve the
  // reference imagery paired with it, and jump to the Image Bank filtered to it.
  getImagesForDoc,
  onOpenImages,
  pulledManifestFetch,
}) {
  if (!panelEl || !toggleBtn || typeof getPrefix !== "function") {
    return { dispose: () => {} };
  }

  // Render shell once. Repeated openings just re-fetch into the same table.
  panelEl.innerHTML = `
    <div class="doc-header-row">
      <h4>Drawings &amp; specs</h4>
      <div class="doc-header-actions">
        <label class="doc-current-only">
          <input type="checkbox" data-doc-current-only checked />
          Hide replaced
        </label>
        <button type="button" data-doc-refresh class="doc-refresh-btn">Refresh</button>
      </div>
    </div>
    <section class="doc-lineage" data-doc-lineage hidden>
      <div class="doc-lineage-head">
        <span class="doc-lineage-title">Pulled from your SharePoint</span>
        <span class="doc-lineage-count" data-doc-lineage-count></span>
      </div>
      <ul class="doc-lineage-list" data-doc-lineage-list></ul>
    </section>
    <div class="doc-status" data-doc-status>—</div>
    <div class="panel-quick-actions" data-doc-actions></div>
    <div class="doc-summary" data-doc-summary></div>
    <div class="doc-table-wrap">
      <table class="doc-table" data-doc-table>
        <thead>
          <tr>
            <th>Status</th>
            <th>Doc ID</th>
            <th>Drawing / Spec</th>
            <th>Revision</th>
            <th>Discipline</th>
            <th>Floor / Area</th>
            <th>Replaced by</th>
            <th>Tray</th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>
    </div>
  `;

  const statusEl = /** @type {HTMLElement} */ (panelEl.querySelector("[data-doc-status]"));
  const summaryEl = /** @type {HTMLElement} */ (panelEl.querySelector("[data-doc-summary]"));
  const actionsEl = /** @type {HTMLElement} */ (panelEl.querySelector("[data-doc-actions]"));
  const tableEl = /** @type {HTMLTableElement} */ (panelEl.querySelector("[data-doc-table]"));
  const refreshBtn = /** @type {HTMLButtonElement} */ (panelEl.querySelector("[data-doc-refresh]"));
  const currentOnlyEl = /** @type {HTMLInputElement} */ (
    panelEl.querySelector("[data-doc-current-only]")
  );

  let lastRows = /** @type {Array<Record<string,string>>} */ ([]);
  /** Short TTL — reopen / deep-link must not re-pull CSV every time. */
  const DOC_CACHE_TTL_MS = 60_000;
  /** @type {{ prefix: string, at: number, payload: { rows?: unknown, summary?: unknown }|null }} */
  let docCache = { prefix: "", at: 0, payload: null };

  const lineageEl = /** @type {HTMLElement} */ (
    panelEl.querySelector("[data-doc-lineage]")
  );
  const lineageListEl = /** @type {HTMLElement} */ (
    panelEl.querySelector("[data-doc-lineage-list]")
  );
  const lineageCountEl = /** @type {HTMLElement} */ (
    panelEl.querySelector("[data-doc-lineage-count]")
  );

  let lineageGen = 0;
  async function renderLineage() {
    if (!lineageEl || !lineageListEl) return;
    const gen = ++lineageGen;
    const fetchImpl =
      typeof pulledManifestFetch === "function"
        ? pulledManifestFetch
        : async (path) => {
            const auth = await resolveGatewayAuth();
            return auth.configured
              ? fetchWithDeadline(gatewayUrl(path), { mode: "cors", cache: "no-store", headers: { Authorization: auth.authorization } })
              : { ok: false };
          };
    const fromBid = await readBidPulledManifest({ prefix: String(getPrefix() || "").trim(), fetchImpl });
    if (gen !== lineageGen) return;
    const entries = fromBid.length ? fromBid : readManifest();
    if (!entries.length) {
      lineageEl.hidden = false;
      if (lineageCountEl) {
        lineageCountEl.textContent = tr("None this session");
        lineageCountEl.classList.remove("doc-lineage-count-warn");
      }
      lineageListEl.replaceChildren();
      const empty = document.createElement("li");
      empty.className = "doc-lineage-item";
      empty.setAttribute("data-lineage-empty", "1");
      const body = document.createElement("div");
      body.className = "doc-lineage-body";
      const nameRow = document.createElement("div");
      nameRow.className = "doc-lineage-name";
      nameRow.textContent = tr("No files pulled from SharePoint this session.");
      body.appendChild(nameRow);
      body.appendChild(
        pathwayButton(tr("From SharePoint →"), { id: "bid_upload" }, {
          onClick: () => openSharePointAddFilesRoute(),
        }),
      );
      empty.appendChild(body);
      lineageListEl.appendChild(empty);
      return;
    }
    lineageEl.hidden = false;
    const stale = entries.filter(isStale).length;
    if (lineageCountEl) {
      lineageCountEl.textContent = stale
        ? `${entries.length} pulled · ${stale} replaced`
        : `${entries.length} pulled`;
      lineageCountEl.classList.toggle("doc-lineage-count-warn", stale > 0);
    }
    lineageListEl.replaceChildren();
    for (const e of entries) {
      const stale1 = isStale(e);
      const li = document.createElement("li");
      li.className = `doc-lineage-item${stale1 ? " doc-lineage-item-stale" : ""}`;
      li.setAttribute("data-lineage-item", e.itemId);
      li.setAttribute("data-stale", stale1 ? "1" : "0");

      const badge = statusBadge(stale1 ? "superseded" : "current");
      badge.classList.add("doc-lineage-mark");
      li.appendChild(badge);

      const body = document.createElement("div");
      body.className = "doc-lineage-body";
      const nameRow = document.createElement("div");
      nameRow.className = "doc-lineage-name";
      nameRow.textContent = e.name || e.itemId;
      if (e.revisionTag) {
        const rev = document.createElement("span");
        rev.className = "doc-lineage-rev";
        rev.textContent = e.revisionTag;
        nameRow.appendChild(rev);
      }
      body.appendChild(nameRow);

      const meta = document.createElement("div");
      meta.className = "doc-lineage-meta";
      meta.textContent = e.path || "";
      body.appendChild(meta);

      if (stale1) {
        const warn = document.createElement("div");
        warn.className = "doc-lineage-warn";
        warn.textContent = tr(AGILE_REMINT_STALE_LINE);
        body.appendChild(warn);
        body.appendChild(
          pathwayButton(tr(AGILE_REMINT_PATHWAY_LABEL), { id: "bid_upload" }, {
            onClick: () => openSharePointAddFilesRoute(),
          }),
        );
      }
      li.appendChild(body);

      if (e.webUrl) {
        const link = document.createElement("a");
        link.className = "doc-lineage-link";
        link.href = e.webUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Open in SharePoint";
        li.appendChild(link);
      }
      lineageListEl.appendChild(li);
    }
    void decorateReuse(entries);
    void decorateImages(entries);
  }

  // Image Bank bridge (the visual sibling of the parts-bank reuse chip): tag a
  // pulled drawing that has reference imagery — a render, a detail, a mockup —
  // with a chip that jumps to the Image Bank filtered to that drawing. Advisory
  // + lazy; no resolver wired (or no imagery) means no chip.
  async function decorateImages(entries) {
    if (!lineageListEl || typeof getImagesForDoc !== "function") return;
    if (!Array.isArray(entries) || !entries.length) return;
    for (const e of entries) {
      const docId = docIdFromName(e.name || "");
      if (!docId) continue;
      const li = lineageListEl.querySelector(
        `[data-lineage-item="${cssEscape(e.itemId)}"]`,
      );
      if (!li || li.querySelector(".doc-lineage-images")) continue;
      let imgs = [];
      try {
        imgs = await getImagesForDoc(docId);
      } catch {
        imgs = [];
      }
      if (!Array.isArray(imgs) || !imgs.length) continue;
      // Re-find after the await: a fresh pull may have re-rendered the list.
      const li2 = lineageListEl.querySelector(
        `[data-lineage-item="${cssEscape(e.itemId)}"]`,
      );
      if (!li2 || li2.querySelector(".doc-lineage-images")) continue;
      const body = li2.querySelector(".doc-lineage-body") || li2;
      // Only a button when there's somewhere to go; otherwise an inert chip so
      // the reference-image count still shows without faking a clickable control.
      const canOpen = typeof onOpenImages === "function";
      const chip = document.createElement(canOpen ? "button" : "span");
      if (canOpen) chip.type = "button";
      chip.className = "doc-lineage-images";
      chip.setAttribute("data-images", String(imgs.length));
      chip.setAttribute("data-doc-id", docId);
      chip.textContent = `🖼 ${imgs.length} reference image${imgs.length === 1 ? "" : "s"}`;
      chip.title = canOpen
        ? `Open the Image Bank filtered to ${docId}`
        : `${docId} has ${imgs.length} reference image${imgs.length === 1 ? "" : "s"} in the Image Bank`;
      if (canOpen) {
        chip.addEventListener("click", () => {
          try {
            onOpenImages(docId);
          } catch {
            /* navigation is best-effort */
          }
        });
      }
      body.appendChild(chip);
    }
  }

  // Parts-bank bridge: load the component catalogue once and tag each pulled
  // file that already has a counterpart (a drawing we've priced, a model we've
  // coordinated against) with a reuse chip. The reuse + historical-rate signals
  // are the engine's real ones; advisory + lazy, so no catalogue = no chips.
  let _catalogueIndex = null;
  let _catalogueTried = false;
  async function loadCatalogueIndex() {
    if (_catalogueIndex || _catalogueTried) return _catalogueIndex;
    _catalogueTried = true;
    if (typeof getCatalogue !== "function") return null;
    try {
      const rows = await getCatalogue();
      _catalogueIndex = indexCatalogue(Array.isArray(rows) ? rows : []);
    } catch {
      _catalogueIndex = null;
    }
    return _catalogueIndex;
  }

  async function decorateReuse(entries) {
    if (!lineageListEl || !Array.isArray(entries) || !entries.length) return;
    const index = await loadCatalogueIndex();
    if (!index) return;
    for (const e of entries) {
      const hint = matchEntry(e, index);
      if (!hint.matched) continue;
      const li = lineageListEl.querySelector(
        `[data-lineage-item="${cssEscape(e.itemId)}"]`,
      );
      if (!li || li.querySelector(".doc-lineage-reuse")) continue;
      const body = li.querySelector(".doc-lineage-body") || li;
      const chip = document.createElement("div");
      chip.className = "doc-lineage-reuse doc-lineage-reuse-link";
      chip.setAttribute("data-reuse", "1");
      chip.setAttribute("data-reuse-kind", hint.kind || "");
      if (hint.hasHistoricalRate) {
        chip.textContent = `Reusable — priced before ~₱${formatRate(hint.medianPhp)}${
          hint.matchMethod ? ` (${hint.matchMethod})` : ""
        }`;
      } else if (hint.kind === "model") {
        chip.textContent = `In STEP library — ${hint.componentCount} coordinated component${
          hint.componentCount === 1 ? "" : "s"
        }`;
      } else {
        chip.textContent = `In STEP library — ${hint.componentCount} component${
          hint.componentCount === 1 ? "" : "s"
        }`;
      }
      // The match lives in the Components parts bank — make the chip a path to
      // it instead of an inert label (was a dead-end <div>).
      chip.setAttribute("role", "button");
      chip.setAttribute("tabindex", "0");
      chip.title = "Open the STEP library";
      const openParts = () => {
        try {
          eventBus.publish("request:open_panel", { id: "components" });
        } catch {
          /* deep-link is best-effort */
        }
      };
      chip.addEventListener("click", openParts);
      chip.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          openParts();
        }
      });
      body.appendChild(chip);
      li.setAttribute("data-reuse", "1");
    }
  }

  function cssEscape(s) {
    const str = String(s == null ? "" : s);
    if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
      return CSS.escape(str);
    }
    return str.replace(/["\\\]]/g, "\\$&");
  }

  function formatRate(n) {
    const v = Number(n) || 0;
    return v.toLocaleString("en-PH", { maximumFractionDigits: 0 });
  }

  const unsubPull = eventBus.subscribe("workspace:files_pulled", () => {
    renderLineage();
  });
  const unsubBid = subscribeBidContext({
    isVisible: () => panelEl.classList.contains("visible"),
    refresh: () => {
      docCache = { prefix: "", at: 0, payload: null };
      void fetchDocumentControl({ force: true });
    },
    also: ["ingest:row_added"],
  });

  function renderActions(mode) {
    if (!actionsEl) return;
    actionsEl.innerHTML = "";
    const mkBtn = (label, onClick) => {
      if (typeof onClick !== "function") return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "panel-quick-btn";
      btn.textContent = label;
      btn.addEventListener("click", onClick);
      actionsEl.appendChild(btn);
    };
    if (mode === "disconnected" || mode === "no_bid" || mode === "documents") {
      if (mode !== "documents") {
      // The status line above already carries a pathway button to this exact
      // fix (see fetchDocumentControl) — a second button here would just be
      // the same action twice, so the quick-action row stays empty until
      // there's real data to act on.
        return;
      }
    } else {
      mkBtn("Open STEP library", onOpenComponents);
    }
    mkBtn(
      "Ask AI",
      onAskChat
        ? () =>
            onAskChat(
              "Which drawings were replaced?",
            )
        : null,
    );
    mkBtn("Open Files", onOpenFiles);
  }

  function statusBadge(s) {
    const span = document.createElement("span");
    const kind = s || "unknown";
    span.setAttribute("class", "luxon-pill");
    span.setAttribute("data-doc-rev", kind);
    span.textContent =
      s === "current"
        ? "Current"
        : s === "superseded"
          ? "Replaced"
          : s === "singleton"
            ? "Single revision"
            : s === "needs_review"
              ? "Needs review"
              : s || "—";
    return span;
  }

  function renderSummary(summary) {
    if (!summary) {
      summaryEl.textContent = "";
      return;
    }
    const total = summary.totalDocuments ?? 0;
    const lead = document.createElement("span");
    const strong = document.createElement("strong");
    strong.textContent = String(total);
    lead.append(strong, document.createTextNode(" drawings & specs in this bid"));
    const pills = [
      ["current", `${summary.current ?? 0} current`],
      ["superseded", `${summary.superseded ?? 0} replaced`],
      ["singleton", `${summary.singleton ?? 0} single revision`],
      ["needs-review", `${summary.needsReview ?? 0} needs review`],
    ].map(([kind, text]) => {
      const span = document.createElement("span");
      span.setAttribute("class", "luxon-pill");
      span.setAttribute("data-doc-kind", kind);
      span.textContent = text;
      return span;
    });
    summaryEl.replaceChildren(lead, ...pills);
  }

  function renderRows(rows) {
    const showCurrentOnly = currentOnlyEl.checked;
    const filtered = rows.filter((r) => {
      if (!showCurrentOnly) return true;
      return (r.supersede_status || "").toLowerCase() !== "superseded";
    });
    const tbody = /** @type {HTMLTableSectionElement} */ (tableEl.tBodies[0]);
    tbody.replaceChildren();
    // CSV-sourced fields live in Spaces and are operator-trusted, but we treat
    // them as untrusted third-party data: build cells with textContent so a
    // stray "<" / quote in a doc id, label, or hint can never inject markup.
    const cell = (text, className) => {
      const td = document.createElement("td");
      if (className) td.className = className;
      td.textContent = text == null ? "" : String(text);
      return td;
    };
    for (const r of filtered) {
      const tr = document.createElement("tr");
      const status = (r.supersede_status || "").toLowerCase();
      tr.className = `doc-row doc-row-${status || "unknown"}`;
      if (r.doc_id) tr.setAttribute("data-doc-row", String(r.doc_id));
      const drawing = (r.drawing_label || r.spec_label || r.file_name || "").trim();
      const supBy = (r.superseded_by_doc_id || "").trim();

      const statusTd = document.createElement("td");
      statusTd.appendChild(statusBadge(status));
      tr.appendChild(statusTd);
      tr.appendChild(cell(r.doc_id || "", "doc-mono"));
      tr.appendChild(cell(drawing));
      tr.appendChild(cell(r.revision_label || ""));
      tr.appendChild(cell(r.discipline_hint || ""));
      tr.appendChild(
        cell(
          (r.floor_level_hint || "") +
            (r.room_or_area_hint ? " · " + r.room_or_area_hint : ""),
        ),
      );

      // The superseding drawing is a real row in this same table, so "Replaced
      // by X" jumps to X — an intra-panel row focus (never a toggle that would
      // close the panel) instead of dead-ending as styled text. If a filter is
      // hiding the target, drop the filter and retry so the jump always lands.
      const supTd = document.createElement("td");
      if (supBy) {
        const link = document.createElement("span");
        link.className = "doc-supby doc-supby-link";
        link.setAttribute("data-doc-superseded-by", supBy);
        link.setAttribute("role", "button");
        link.setAttribute("tabindex", "0");
        link.title = `Jump to ${supBy} (the current revision)`;
        link.textContent = supBy;
        const jumpToCurrent = () => {
          if (focusDocRow(panelEl, supBy)) return;
          if (currentOnlyEl.checked) {
            currentOnlyEl.checked = false;
            renderRows(lastRows);
          }
          focusDocRow(panelEl, supBy);
        };
        link.addEventListener("click", jumpToCurrent);
        link.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            jumpToCurrent();
          }
        });
        supTd.appendChild(link);
      }
      tr.appendChild(supTd);

      const trayTd = document.createElement("td");
      if (typeof onAddToTray === "function") {
        const trayBtn = document.createElement("button");
        trayBtn.type = "button";
        trayBtn.className = "panel-quick-btn";
        trayBtn.textContent = "Add";
        trayBtn.title = "Add this revision to deliverables (provenance bundle)";
        trayBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          try {
            onAddToTray({
              type: "provenance_bundle",
              filters: { revision_label: String(r.revision_label || "") },
            });
          } catch {
            /* ignore */
          }
        });
        trayTd.appendChild(trayBtn);
      }
      tr.appendChild(trayTd);
      tbody.appendChild(tr);
    }
    if (!filtered.length) {
      const empty = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 8;
      td.className = "doc-empty";
      td.textContent =
        'No drawings or specs to show. Uncheck "Hide replaced" to see older revisions.';
      empty.appendChild(td);
      tbody.appendChild(empty);
    }
    _tryPendingDocFocus();
  }

  // U3-a — Image bank "Docs →" and the Components stale-drawing pill publish
  // `request:open_panel { id: "docs", docId }`. The shell opens the panel on
  // the same topic; we land the operator on that exact revision once rows
  // exist (fetch is lazy, so the row may render after the event fires).
  let pendingFocusDocId = "";
  function _tryPendingDocFocus() {
    if (!pendingFocusDocId) return;
    if (focusDocRow(panelEl, pendingFocusDocId)) {
      pendingFocusDocId = "";
      return;
    }
    // The linked doc is usually a *replaced* revision — that's why the source
    // panel sent the operator here — so the default "current only" filter
    // would hide it forever. Reveal it instead of failing silently.
    if (
      currentOnlyEl.checked &&
      lastRows.some((r) => String(r.doc_id || "") === pendingFocusDocId)
    ) {
      currentOnlyEl.checked = false;
      renderRows(lastRows);
    }
  }
  const unsubFocus = eventBus.subscribe("request:open_panel", (p) => {
    if (String(p?.id || p?.panel || "") !== "docs") return;
    const want = String(p?.docId || "").trim();
    if (!want) return;
    pendingFocusDocId = want;
    setTimeout(_tryPendingDocFocus, 200);
  });

  /**
   * @param {{ rows?: unknown, summary?: unknown }} payload
   * @param {string} prefix
   */
  function paintDocumentControl(payload, prefix) {
    lastRows = Array.isArray(payload?.rows) ? /** @type {Array<Record<string,string>>} */ (payload.rows) : [];
    statusEl.textContent = `${lastRows.length} drawings & specs on this snapshot.`;
    if (!lastRows.length) {
      if (snapshotAlreadyOpen()) {
        // FE-014: an empty Docs said "Open Outputs →", and Outputs, Platform Command and the
        // STEP library pointed back here. Say what is missing and offer the move that adds it.
        statusEl.textContent = tr("No drawings or specs on this snapshot yet. Pull or add the bid's drawings; Process lists them here.");
        statusEl.appendChild(pathwayButton(tr("Pull or add drawings →"), { id: "bid_upload" }));
      } else {
        statusEl.appendChild(pathwayButton("Request reprocess / Open in Versions →", { id: "versions" }));
        statusEl.appendChild(pathwayButton("Open Live Bid Package →", { id: "bid_upload" }));
      }
    }
    renderSummary(payload?.summary);
    renderRows(lastRows);
    renderActions("loaded");
  }

  /**
   * @param {{ force?: boolean }} [opts]
   */
  async function fetchDocumentControl(opts = {}) {
    const force = Boolean(opts.force);
    const auth = await resolveGatewayAuth();
    if (!auth.configured) {
      statusEl.textContent = "Not connected — open Chat → Settings and set Service URL + access token.";
      statusEl.appendChild(pathwayButton("Open Chat settings →", { id: "chat" }));
      summaryEl.textContent = "";
      tableEl.tBodies[0].innerHTML = "";
      renderActions("disconnected");
      return;
    }
    const prefix = getPrefix();
    if (!prefix) {
      statusEl.textContent = "No snapshot open yet. Open Versions.";
      statusEl.appendChild(pathwayButton("Open Versions →", { id: "versions" }));
      summaryEl.textContent = "";
      tableEl.tBodies[0].innerHTML = "";
      renderActions("no_bid");
      return;
    }
    if (
      !force &&
      docCache.prefix === prefix &&
      docCache.payload &&
      Date.now() - docCache.at < DOC_CACHE_TTL_MS
    ) {
      paintDocumentControl(docCache.payload, prefix);
      return;
    }
    const url = gatewayUrl(`/v1/document-control?prefix=${encodeURIComponent(prefix)}`);
    statusEl.textContent = `Loading drawings & specs for this bid…`;
    try {
      const r = await fetchWithDeadline(url, {
        mode: "cors",
        cache: "no-store",
        headers: { Authorization: auth.authorization },
      });
      if (!sameSnapshotPrefix(getPrefix(), prefix)) return;
      if (r.status === 401 || r.status === 403 || r.status >= 500) {
        docCache = { prefix: "", at: 0, payload: null };
        paintSignedInLoadFailure(statusEl, new Error(`HTTP ${r.status}`), () => {
          void fetchDocumentControl({ force: true });
        });
        summaryEl.textContent = "";
        tableEl.tBodies[0].innerHTML = "";
        renderActions("documents");
        return;
      }
      if (r.status === 404) {
        docCache = { prefix: "", at: 0, payload: null };
        const absence = documentControlAbsence(readSnapshotEvidence(getOpenManifest()), r.status);
        const actions = withoutVersionsOpenLoop(absence.actions, {
          id: "outputs",
          label: "Open Outputs →",
        });
        statusEl.textContent = "";
        statusEl.appendChild(document.createTextNode(absence.message));
        for (const action of actions) {
          statusEl.appendChild(document.createTextNode(" "));
          statusEl.appendChild(pathwayButton(action.label, { id: action.id }));
        }
        summaryEl.textContent = "";
        tableEl.tBodies[0].innerHTML = "";
        renderActions(absence.showStepLibrary ? "loaded" : "documents");
        return;
      }
      if (!r.ok) {
        showNextStep(statusEl, {
          id: "could_not_load",
          message: friendlyErrorLine(`HTTP ${r.status}`, {
            action: "loading the drawings list",
          }),
        });
        return;
      }
      const payload = await r.json();
      if (!sameSnapshotPrefix(getPrefix(), prefix)) return;
      docCache = { prefix, at: Date.now(), payload };
      paintDocumentControl(payload, prefix);
    } catch (e) {
      if (!sameSnapshotPrefix(getPrefix(), prefix)) return;
      const msg = e instanceof Error ? e.message : String(e);
      if (/not connected|not configured/i.test(msg)) {
        showNextStep(statusEl, { id: "not_connected", message: msg });
      } else {
        paintSignedInLoadFailure(statusEl, e instanceof Error ? e : new Error(msg), () => {
          void fetchDocumentControl({ force: true });
        });
      }
      renderActions("loaded");
    }
  }

  // Wire the toolbar toggle. Fetching is lazy: only when the panel becomes
  // visible. Saves a round-trip on every page load.
  let everShown = false;

  function openPanel() {
    panelEl.classList.add("visible");
    renderLineage();
    everShown = true;
    void fetchDocumentControl({ force: false });
  }

  toggleBtn.addEventListener("click", () => {
    panelEl.classList.toggle("visible");
    if (panelEl.classList.contains("visible")) {
      // Lineage is client-side + cheap: refresh it every open so newly pulled
      // files show immediately, even while the gateway table stays lazy.
      renderLineage();
      if (!everShown) {
        everShown = true;
        void fetchDocumentControl({ force: false });
      } else {
        // Re-show: paint warm cache (or no-op if empty) without a full pull.
        void fetchDocumentControl({ force: false });
      }
    }
  });

  // Surface any files already pulled before the panel was first mounted.
  renderLineage();

  refreshBtn.addEventListener("click", () => {
    void fetchDocumentControl({ force: true });
  });

  currentOnlyEl.addEventListener("change", () => {
    renderRows(lastRows);
  });

  return {
    /** Soft open — cache hit skips gateway (forceOpen prefers this). */
    open: openPanel,
    /** Soft re-fetch; pass `{ force: true }` after Process / publish. */
    refresh: (opts = {}) => void fetchDocumentControl(opts),
    /** Re-render the pulled-from-SharePoint lineage (e.g. after a pull). */
    refreshLineage: () => renderLineage(),
    dispose: () => {
      lineageGen += 1;
      try {
        if (typeof unsubPull === "function") unsubPull();
        if (typeof unsubBid === "function") unsubBid();
        if (typeof unsubFocus === "function") unsubFocus();
      } catch {
        /* best-effort */
      }
    },
  };
}
