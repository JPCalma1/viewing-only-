/**
 * All-Ingest Tracker (UI sprint Box B).
 *
 * Read-only table of artifacts under the active project/bid, backed by
 * ``GET /v1/projects/{p}/bids/{b}/ingest``.
 */

import { hostCurrentBid } from "./bid_prefix.js";
import { gatewayUrl, resolveGatewayAuth } from "./gateway_settings.js";
import { fetchWithDeadline } from "./fetch_deadline.js";
import { notifyComplete } from "./bid_upload_api.js";
import { ingestInFlightStatus, isPublishInFlightDetail } from "./upload_inflight_ux.js";
import { pathwayButton } from "./pathway_button.js";
import { showNextStep } from "./next_steps/index.js";
import { tr } from "./i18n.js";
import { formatBytes, mountAllIngestReceipts } from "./all_ingest_receipts.js";
import { paintAsk, disarmAsk } from "./ui/ask.js";
import { followPanelBidEvents } from "./panel_bid_events.js";
import { prefixFromBidContext } from "./open_stamps.js";

const INGEST_TONES = new Set(["staged", "received", "parsed", "published", "failed"]);

/**
 * Pure: the gateway request that re-publishes an existing bid prefix
 * without new uploads. Mirrors the documented smoke / re-publish call
 * (`POST /v1/uploads/complete` with an empty `files[]` and
 * `publish_after: true`), so an operator never has to run
 * `run_full_loop.py` in a terminal.
 *
 * @param {string} keyPrefix  e.g. "luxon-bids/{project}/{bid}"
 * @returns {{ path: string, body: { key_prefix: string, files: never[], publish_after: boolean } }}
 */
export function buildPublishRequest(keyPrefix) {
  return {
    path: "/v1/uploads/complete",
    body: {
      key_prefix: String(keyPrefix || "").trim(),
      files: [],
      publish_after: true,
    },
  };
}

/**
 * Pure: a stable identity for an ingest row, used to tell genuinely-new rows
 * apart from rows we have already seen across refreshes. The gateway has no
 * single id field, so we fingerprint the fields that together identify an
 * artifact event.
 * @param {Record<string, unknown>|null|undefined} row
 * @returns {string}
 */
export function ingestRowKey(row) {
  if (!row || typeof row !== "object") return "";
  const parts = [row.sourceKind, row.filename, row.ingestUtc, row.sizeBytes].map(
    (x) => String(x == null ? "" : x),
  );
  // A row with no identifying fields is not a publishable ingest event.
  if (parts.every((p) => p === "")) return "";
  return parts.join("|");
}

/**
 * Pure: given the keys we have already seen and a fresh batch of items,
 * return the rows whose key is new plus the updated seen-set. The DFMA
 * timeline + nanostores read-model consume one `ingest:row_added` per new
 * row; this is the flood-safe diff the panel publishes from.
 * @param {Set<string>|Iterable<string>} seenKeys
 * @param {Array<Record<string, unknown>>} items
 * @returns {{ newRows: Array<Record<string, unknown>>, seenKeys: Set<string> }}
 */
export function diffNewIngestRows(seenKeys, items) {
  const next = new Set(seenKeys instanceof Set ? seenKeys : seenKeys || []);
  const newRows = [];
  for (const row of Array.isArray(items) ? items : []) {
    const k = ingestRowKey(row);
    if (!k) continue;
    if (!next.has(k)) {
      next.add(k);
      newRows.push(row);
    }
  }
  return { newRows, seenKeys: next };
}

/**
 * Pure: status after a client-local stage. Image-bank rows have no upload
 * path — they stay on this device — so the line must not promise publish.
 * SharePoint / computer stages still "publish to the server on upload".
 *
 * @param {Array<Record<string, unknown>>} localItems
 * @param {Array<Record<string, unknown>>} allItems
 * @returns {string}
 */
export function stagedLocalStatus(localItems, allItems) {
  const staged = Array.isArray(localItems) ? localItems.length : 0;
  const serverN = Array.isArray(allItems) ? allItems.length : 0;
  const server = serverN ? ` · ${serverN} on server` : "";
  const imageOnly =
    staged > 0 &&
    localItems.every((r) => String(r.source || "").toLowerCase() === "image");
  if (imageOnly) {
    return `${staged} staged locally this session${server} — not published; use Add Files to put files on the bid.`;
  }
  return `${staged} staged locally${server} — publishes to the server on upload.`;
}

/**
 * Pure: map an `ingest:row_added` bus event into a "staged" All-Ingest row so
 * Box B reflects **every** ingest path the moment a file enters the bid — not
 * only after a server round-trip. This is the read-side of the contract the
 * operations manual (§4A) states: drag/drop ("From computer") and SharePoint
 * pulls "show up in Box B (All-Ingest)" through the same `ingest` signal.
 *
 * The panel's own server-refresh republish (`source: "all_ingest_panel"`) is
 * intentionally ignored — those rows already arrive from the gateway, so
 * re-staging them would double the table.
 *
 * @param {Record<string, unknown>|null|undefined} evt
 * @returns {Record<string, unknown>|null}
 */
export function ingestEventToStagedRow(evt) {
  if (!evt || typeof evt !== "object") return null;
  const source = String(evt.source || "").trim();
  if (!source || source === "all_ingest_panel") return null;
  const filename = String(evt.filename || "").trim();
  if (!filename) return null;
  const prov =
    evt.provenance && typeof evt.provenance === "object" ? evt.provenance : null;
  let sourceKind;
  if (source === "sharepoint") {
    const lib = prov && prov.library ? String(prov.library) : "";
    sourceKind = lib ? `sharepoint · ${lib}` : "sharepoint";
  } else {
    sourceKind = String(evt.sourceType || evt.sourceKind || source);
  }
  const rev = prov && prov.revision ? String(prov.revision) : "";
  return {
    sourceKind,
    source,
    filename,
    ingestUtc: evt.ingestUtc ? String(evt.ingestUtc) : new Date().toISOString(),
    sizeBytes: null,
    parseStatus: "staged",
    // Surface the SharePoint revision inline so document lineage is visible at
    // a glance; the full provenance is in the expandable detail row below.
    publishRunId: rev ? `rev ${rev}` : "—",
    sourceCsv: prov ? { csv: "workspace provenance", row: prov } : null,
    __stagedRowId: String(evt.rowId || `${source}:${filename}`),
    __staged: true,
  };
}

/**
 * Boxes A–G sprint mount contract (charter §"Opus O"):
 *
 *   import { mountAllIngestPanel } from "./all_ingest_panel.js";
 *   mountAllIngestPanel(rootEl, { eventBus, host });
 *
 * Thin wrapper around `buildAllIngestPanel(...)` — no behavioural
 * change. `buildAllIngestPanel.mount` consumes `host` as the DOM
 * element directly, so the wrapper just forwards `rootEl`.
 *
 * @param {HTMLElement} rootEl
 * @param {{
 *   eventBus?: object,
 *   host?: { currentBid?: object, gatewayConfig?: object },
 *   onSignDownload?: (spacesKey: string) => Promise<string>,
 * }} [opts]
 * @returns {{ id: string, title: string, dispose: () => void }}
 */
export function mountAllIngestPanel(rootEl, opts = {}) {
  const host = opts.host || {};
  const spec = buildAllIngestPanel({
    gatewayConfig: host.gatewayConfig,
    currentBid: () => {
      const bid = hostCurrentBid(host);
      return typeof bid === "function" ? bid() : bid;
    },
    onSignDownload: opts.onSignDownload,
  });
  const handle = spec.mount(rootEl) || { dispose: () => {} };
  let unsubBid = () => {};
  let unsubIngest = () => {};
  if (opts.eventBus?.subscribe && typeof handle.refresh === "function") {
    unsubBid = opts.eventBus.subscribe("bid:context_changed", () => {
      void handle.refresh();
    });
  }
  // Reflect every ingest path (upload / SharePoint pull) in Box B the instant
  // a file enters the bid — the read-side of the manual §4A signal contract.
  // The panel's own server-refresh republish is filtered out in the mapper.
  if (opts.eventBus?.subscribe && typeof handle.addIngestEvent === "function") {
    unsubIngest = opts.eventBus.subscribe("ingest:row_added", (evt) => {
      try {
        handle.addIngestEvent(evt);
      } catch {
        /* staging a row is best-effort */
      }
    });
  }
  const baseDispose = handle.dispose || (() => {});
  const liveUpdates = rootEl && handle.refresh ? followPanelBidEvents({
    host: rootEl, getPrefix: handle.getPrefix, refresh: handle.refresh, bus: opts.eventBus,
    isVisible: () => !rootEl.hidden && !rootEl.closest("[hidden]"),
  }) : null;
  return {
    id: spec.id,
    title: spec.title,
    dispose() {
      liveUpdates?.dispose();
      unsubBid();
      unsubIngest();
      baseDispose();
    },
  };
}

/**
 * @param {{
 *   gatewayConfig?: object,
 *   currentBid?: { project?: string, bid?: string } | null,
 *   onSignDownload?: (spacesKey: string) => Promise<string>,
 * }} opts
 * @returns {{ id: string, title: string, mount: (host: HTMLElement) => { dispose: () => void } }}
 */
export function buildAllIngestPanel({
  gatewayConfig: _gatewayConfig,
  currentBid,
  onSignDownload,
}) {
  const panelId = "all-ingest-tracker";

  return {
    id: panelId,
    title: "All ingest",
    mount(host) {
      if (!host) {
        return { dispose: () => {} };
      }

      host.innerHTML = `
        <div class="ingest-header-row">
          <h4>All ingest</h4>
          <button type="button" data-ingest-publish class="versions-refresh-btn">Re-publish</button>
          <button type="button" data-ingest-refresh class="versions-refresh-btn">Refresh</button>
        </div>
        <div class="versions-status" data-ingest-status>—</div>
        <div data-ingest-receipts class="all-ingest-receipts"></div>
        <label class="ingest-search-field">
          <span>Search</span>
          <input type="search" data-ingest-search placeholder="Filter filename or kind" />
        </label>
        <div class="versions-list-wrap">
          <table class="versions-table ingest-table" data-ingest-table>
            <thead>
              <tr>
                <th></th>
                <th>Kind</th>
                <th>File</th>
                <th>Ingest (UTC)</th>
                <th>Size</th>
                <th>Status</th>
                <th>Publish run</th>
              </tr>
            </thead>
            <tbody></tbody>
          </table>
        </div>
        <button type="button" data-ingest-more class="panel-quick-btn ingest-more-btn" hidden>
          Load more
        </button>
      `;

      const statusEl = host.querySelector("[data-ingest-status]");
      const receiptsHost = /** @type {HTMLElement|null} */ (
        host.querySelector("[data-ingest-receipts]")
      );
      const searchEl = /** @type {HTMLInputElement} */ (host.querySelector("[data-ingest-search]"));
      const tableBody = /** @type {HTMLElement} */ (host.querySelector("[data-ingest-table] tbody"));
      const refreshBtn = /** @type {HTMLButtonElement} */ (host.querySelector("[data-ingest-refresh]"));
      const publishBtn = /** @type {HTMLButtonElement} */ (host.querySelector("[data-ingest-publish]"));
      const moreBtn = /** @type {HTMLButtonElement} */ (host.querySelector("[data-ingest-more]"));

      const receipts = mountAllIngestReceipts({
        host: receiptsHost,
        onSignDownload,
      });

      /** @type {Array<Record<string, unknown>>} */
      let allItems = [];
      // Locally-staged rows from the `ingest:row_added` bus (upload / SharePoint
      // pull). Kept separate from `allItems` so a server refresh never wipes
      // them; merged for display and de-duped once the same file lands server
      // side. Fulfils the manual §4A "shows up in Box B" contract pre-publish.
      /** @type {Array<Record<string, unknown>>} */
      let localItems = [];
      let nextCursor = "";
      let keyPrefix = "";
      let loading = false;
      let pendingRefresh = false;
      let disposed = false;
      let shownBid = "";
      // `ingest:row_added` flood guard: the first full load (and every bid
      // switch) primes the baseline silently; only rows that appear on a
      // later refresh are published as genuinely "added".
      /** @type {Set<string>} */
      let seenIngestKeys = new Set();
      let ingestPrimed = false;
      let lastIngestBidKey = "";

      function setStatus(text, cls = "") {
        if (!statusEl) return;
        statusEl.textContent = text;
        statusEl.className = "versions-status" + (cls ? ` ${cls}` : "");
      }

      function formatUtc(iso) {
        if (!iso) return "—";
        try {
          return new Date(iso).toISOString().replace("T", " ").replace(/\.\d+Z$/, "Z");
        } catch {
          return String(iso);
        }
      }

      function projectBid() {
        const context = typeof currentBid === "function" ? currentBid() : currentBid;
        const project = String(context?.project || "").trim();
        const bid = String(context?.bid || "").trim();
        return { ...context, project, bid };
      }

      async function gatewayGet(path) {
        const auth = await resolveGatewayAuth();
        if (!auth.configured) {
          throw new Error("Not connected — open Chat → Settings and set Service URL + access token.");
        }
        const resp = await fetchWithDeadline(gatewayUrl(path), {
          method: "GET",
          mode: "cors",
          cache: "no-store",
          headers: { Authorization: auth.authorization },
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


      // Staged-local rows first, then server rows; a staged row is dropped once
      // the same filename really lands on the server (it is no longer "staged").
      function mergedItems() {
        if (!localItems.length) return allItems;
        const serverNames = new Set(
          allItems.map((r) => String(r.filename || "").toLowerCase()).filter(Boolean),
        );
        const stagedOnly = localItems.filter(
          (r) => !serverNames.has(String(r.filename || "").toLowerCase()),
        );
        return stagedOnly.concat(allItems);
      }

      function filteredItems() {
        const base = mergedItems();
        const q = String(searchEl?.value || "").trim().toLowerCase();
        if (!q) return base;
        return base.filter((row) => {
          const kind = String(row.sourceKind || "").toLowerCase();
          const name = String(row.filename || "").toLowerCase();
          return kind.includes(q) || name.includes(q);
        });
      }

      // Surface a bus ingest event (upload / SharePoint pull) as a staged row.
      function addIngestEvent(evt) {
        const row = ingestEventToStagedRow(evt);
        if (!row) return;
        // A re-pull of the same file refreshes in place rather than stacking.
        const idx = localItems.findIndex(
          (r) => r.__stagedRowId && r.__stagedRowId === row.__stagedRowId,
        );
        if (idx >= 0) localItems.splice(idx, 1);
        localItems.unshift(row);
        renderTable();
        setStatus(stagedLocalStatus(localItems, allItems));
      }

      function renderTable() {
        if (!tableBody) return;
        tableBody.innerHTML = "";
        const rows = filteredItems();
        if (!rows.length) {
          const emptyTr = document.createElement("tr");
          const td = document.createElement("td");
          td.colSpan = 7;
          td.textContent = tr("No ingest rows.");
          emptyTr.appendChild(td);
          tableBody.appendChild(emptyTr);
          if (statusEl) showNextStep(statusEl, { id: "no_ingest_rows" });
          return;
        }

        for (const row of rows) {
          const tr = document.createElement("tr");
          const status = String(row.parseStatus || "received");
          const tone = INGEST_TONES.has(status) ? status : "received";
          const sourceCsv = row.sourceCsv && typeof row.sourceCsv === "object" ? row.sourceCsv : null;
          const expandId = `ingest-expand-${Math.random().toString(36).slice(2, 9)}`;

          // row.* comes from the gateway/CSV; build cells with textContent so
          // a filename or source kind can never inject markup.
          const mkTd = (text) => {
            const td = document.createElement("td");
            td.textContent = text == null ? "" : String(text);
            return td;
          };
          const expandTd = document.createElement("td");
          const expandBtn = document.createElement("button");
          expandBtn.type = "button";
          expandBtn.className = "ingest-expand-btn";
          expandBtn.setAttribute("aria-expanded", "false");
          expandBtn.setAttribute("aria-controls", expandId);
          expandBtn.setAttribute("data-ingest-expand", "");
          if (!sourceCsv) expandBtn.disabled = true;
          expandBtn.textContent = "▸";
          expandTd.appendChild(expandBtn);
          tr.appendChild(expandTd);
          tr.appendChild(mkTd(row.sourceKind || "—"));
          tr.appendChild(mkTd(row.filename || "—"));
          tr.appendChild(mkTd(formatUtc(row.ingestUtc)));
          tr.appendChild(mkTd(formatBytes(row.sizeBytes)));
          const pillTd = document.createElement("td");
          const pill = document.createElement("span");
          pill.setAttribute("class", "luxon-pill");
          pill.setAttribute("data-ingest", "");
          pill.setAttribute("data-ingest-tone", tone);
          pill.textContent = status;
          pillTd.appendChild(pill);
          tr.appendChild(pillTd);
          tr.appendChild(mkTd(row.publishRunId || "—"));

          if (sourceCsv) {
            const detail = document.createElement("tr");
            detail.id = expandId;
            detail.hidden = true;
            detail.className = "ingest-detail-row";
            const td = document.createElement("td");
            td.colSpan = 7;
            const pre = document.createElement("pre");
            pre.className = "ingest-csv-snippet";
            pre.textContent = `${sourceCsv.csv || "csv"}\\n${JSON.stringify(sourceCsv.row || {}, null, 2)}`;
            td.appendChild(pre);
            detail.appendChild(td);
            tableBody.appendChild(tr);
            tableBody.appendChild(detail);

            const btn = tr.querySelector("[data-ingest-expand]");
            btn?.addEventListener("click", () => {
              const open = detail.hidden;
              detail.hidden = !open;
              btn.setAttribute("aria-expanded", open ? "true" : "false");
              btn.textContent = open ? "▾" : "▸";
            });
          } else {
            tableBody.appendChild(tr);
          }
        }
      }

      async function paintFailure(err, retry) {
        const { paintSignedInLoadFailure } = await import("./gateway_connect_reason.js");
        paintSignedInLoadFailure(statusEl, err, retry);
      }

      async function fetchPage({ append }) {
        if (disposed) return;
        const { project, bid } = projectBid();
        if (shownBid !== `${project}/${bid}`) {
          shownBid = `${project}/${bid}`;
          allItems = []; localItems = []; keyPrefix = ""; nextCursor = "";
          renderTable();
        }
        if (!project || !bid) {
          setStatus("Select a project and bid to load ingest rows.");
          allItems = [];
          nextCursor = "";
          if (moreBtn) moreBtn.hidden = true;
          renderTable();
          try {
            receipts.refresh([], { total: 0 });
          } catch {
            /* strip is best-effort */
          }
          return;
        }
        if (loading) { pendingRefresh ||= !append; return; }
        loading = true;
        setStatus(append ? "Loading more…" : "Loading ingest…");
        try {
          const params = new URLSearchParams({ limit: "50" });
          if (append && nextCursor) params.set("cursor", nextCursor);
          const data = await gatewayGet(
            `/v1/projects/${encodeURIComponent(project)}/bids/${encodeURIComponent(bid)}/ingest?${params}`
          );
          const now = projectBid();
          if (disposed || now.project !== project || now.bid !== bid) return;
          const items = Array.isArray(data.items) ? data.items : [];
          allItems = append ? allItems.concat(items) : items;
          nextCursor = String(data.nextCursor || "");
          keyPrefix = String(data.keyPrefix || keyPrefix || "");
          if (moreBtn) moreBtn.hidden = !nextCursor;
          // Flat `_legacy` may truncate without a composite cursor — say so
          // instead of looking complete (Visibility V2). No fake Load More.
          const truncated = Boolean(data.truncated || data.hasMore) && !nextCursor;
          if (truncated && statusEl) {
            statusEl.className = "versions-status versions-status-empty";
            statusEl.replaceChildren(
              document.createTextNode(
                tr(
                  "Showing first {n} artifacts — flat All-Ingest is truncated. Open a specific bid in Versions for the full list.",
                ).replace("{n}", String(allItems.length)),
              ),
              document.createTextNode(" "),
              pathwayButton(tr("Open Versions →"), { id: "versions" }),
            );
          } else {
            setStatus(`${allItems.length} artifact(s) loaded.`);
          }
          renderTable();
          try {
            receipts.refresh(allItems, {
              total: allItems.length,
              truncated: Boolean(data.truncated || data.hasMore) && !nextCursor,
            });
          } catch {
            /* strip is best-effort */
          }
          // Publish `ingest:row_added` for genuinely-new rows (real call site
          // for the previously-dead cross-box contract). A bid switch or first
          // load primes the baseline silently; paged "load more" results never
          // publish (they are older rows, not new events).
          try {
            const bidKey = `${project}/${bid}`;
            if (!append && bidKey !== lastIngestBidKey) {
              seenIngestKeys = new Set();
              ingestPrimed = false;
              lastIngestBidKey = bidKey;
            }
            const diff = diffNewIngestRows(seenIngestKeys, items);
            seenIngestKeys = diff.seenKeys;
            if (ingestPrimed && !append) {
              for (const row of diff.newRows) {
                window.eventBus?.publish?.("ingest:row_added", {
                  source: "all_ingest_panel",
                  rowId: ingestRowKey(row),
                  filename: row.filename ?? null,
                  sourceKind: row.sourceKind ?? null,
                  parseStatus: row.parseStatus ?? null,
                  ingestUtc: row.ingestUtc ?? null,
                });
              }
            }
            ingestPrimed = true;
          } catch {
            /* telemetry publish is best-effort */
          }
        } catch (err) {
          const now = projectBid();
          if (disposed || now.project !== project || now.bid !== bid) return;
          const msg = String(err?.message || err);
          if (/not connected/i.test(msg) && statusEl) {
            showNextStep(statusEl, { id: "not_connected", message: msg });
          } else if (statusEl) {
            await paintFailure(err, () => {
              void fetchPage({ append: false });
            });
          } else {
            setStatus(msg, "versions-status-error");
          }
        } finally {
          loading = false;
          if (pendingRefresh && !disposed) {
            pendingRefresh = false;
            void fetchPage({ append: false });
          }
        }
      }

      // Re-publish uses paintAsk (two-click, 4s auto-disarm) so a stray
      // click cannot fire a re-publish. Never a blocking dialog.
      let postPublishTimer = null;

      function refusePublish() {
        const { project, bid } = projectBid();
        if (!project || !bid) {
          if (statusEl) {
            showNextStep(statusEl, {
              id: "no_ingest_rows",
              message: "Select a project and bid before publishing.",
            });
          } else {
            setStatus("Select a project and bid before publishing.");
          }
          return true;
        }
        if (!keyPrefix) {
          // Flat `_legacy` aggregates several nested bids — there is no single
          // safe publish prefix, so refuse instead of hitting the bare root.
          if (bid === "_legacy" && statusEl) {
            showNextStep(statusEl, { id: "republish_needs_bid" });
          } else if (statusEl) {
            showNextStep(statusEl, {
              id: "republish_needs_bid",
              message: "Load ingest first so the bid prefix is known.",
            });
          } else {
            setStatus(
              bid === "_legacy"
                ? "Re-publish needs one specific bid — open its snapshot from Versions first."
                : "Load ingest first so the bid prefix is known.",
              "versions-status-error",
            );
          }
          return true;
        }
        return false;
      }

      if (publishBtn) {
        paintAsk({
          el: publishBtn,
          label: "Re-publish",
          readyLabel: "Confirm publish?",
          basis: "honest ask",
          armMs: 4000,
          onClick: () => {
            if (refusePublish()) return false;
            const { project, bid } = projectBid();
            if (publishBtn.getAttribute("data-ask-ready") !== "1") {
              setStatus(`Click Confirm to re-publish ${project} / ${bid} from the current files.`);
            }
          },
          onCommit: async () => {
            publishBtn.disabled = true;
            setStatus("Publishing… this runs in the background; refresh to see status.");
            try {
              const data = await notifyComplete(keyPrefix, [], true);
              const pub = (data && typeof data.publish === "object" && data.publish) || {};
              if (isPublishInFlightDetail(pub.detail)) {
                const view = ingestInFlightStatus();
                if (statusEl) {
                  statusEl.className = `versions-status ${view.cls}`;
                  statusEl.replaceChildren(
                    document.createTextNode(view.text),
                    document.createTextNode(" "),
                    pathwayButton(view.actionLabel, { id: view.pathwayId }),
                  );
                }
                return;
              }
              const st = String(pub.status || "unknown");
              const accepted = st === "accepted";
              setStatus(
                `Publish ${accepted ? "started" : st}.${pub.detail ? ` ${pub.detail}` : ""}`,
                accepted ? "" : "versions-status-error",
              );
              postPublishTimer = setTimeout(() => fetchPage({ append: false }), 1500);
            } catch (err) {
              const msg = String(err?.message || err);
              if (statusEl) {
                if (/not connected/i.test(msg)) {
                  showNextStep(statusEl, { id: "not_connected", message: msg });
                } else {
                  await paintFailure(err, () => {
                    void fetchPage({ append: false });
                  });
                }
              } else {
                setStatus(msg, "versions-status-error");
              }
            } finally {
              publishBtn.disabled = false;
            }
          },
        });
      }

      const onSearch = () => renderTable();
      const onRefresh = () => {
        disarmAsk(publishBtn, "Re-publish");
        fetchPage({ append: false });
      };
      const onMore = () => fetchPage({ append: true });

      searchEl?.addEventListener("input", onSearch);
      refreshBtn?.addEventListener("click", onRefresh);
      moreBtn?.addEventListener("click", onMore);

      fetchPage({ append: false });

      return {
        getPrefix: () => prefixFromBidContext(projectBid()),
        refresh: () => fetchPage({ append: false }),
        addIngestEvent,
        dispose() {
          disposed = true;
          searchEl?.removeEventListener("input", onSearch);
          refreshBtn?.removeEventListener("click", onRefresh);
          moreBtn?.removeEventListener("click", onMore);
          disarmAsk(publishBtn, "Re-publish");
          if (postPublishTimer) clearTimeout(postPublishTimer);
          try {
            receipts.dispose();
          } catch {
            /* ignore */
          }
        },
      };
    },
  };
}
